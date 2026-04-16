/* ============================================================
   PAYSTACK PAYMENT CONTROLLER
   Handles: Card, Mobile Money (MTN/Vodafone/AirtelTigo)
   Flows:   Initialize → Verify → Webhook confirm
   ============================================================ */

const https   = require('https');
const crypto  = require('crypto');
const pool    = require('../config/db');
const { logAction } = require('../middleware/auth');

const PAYSTACK_SECRET = process.env.PAYSTACK_SECRET_KEY;
const PAYSTACK_BASE   = 'api.paystack.co';

// ── Internal HTTPS helper ─────────────────────────────────────
function paystackRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: PAYSTACK_BASE,
      port: 443,
      path,
      method,
      headers: {
        Authorization: `Bearer ${PAYSTACK_SECRET}`,
        'Content-Type': 'application/json',
        ...(payload && { 'Content-Length': Buffer.byteLength(payload) }),
      },
    };
    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(new Error('Invalid Paystack response')); }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

// ── Generate unique POS reference ────────────────────────────
const generateRef = () =>
  `POS-${Date.now()}-${Math.random().toString(36).slice(2,7).toUpperCase()}`;

/* ============================================================
   POST /api/payments/initialize
   Body: { sale_id, email, amount, payment_type, currency? }
   Starts a Paystack transaction for card payments (popup flow)
============================================================ */
const initializePayment = async (req, res) => {
  try {
    const { sale_id, email, amount, currency = 'GHS', metadata = {} } = req.body;

    if (!sale_id || !email || !amount)
      return res.status(400).json({ success: false, message: 'sale_id, email and amount required.' });

    if (!PAYSTACK_SECRET)
      return res.status(500).json({ success: false, message: 'Paystack secret key not configured.' });

    // Verify sale exists and is not already paid
    const [saleRows] = await pool.query(
      'SELECT * FROM sales WHERE sale_id = ?', [sale_id]
    );
    if (!saleRows.length)
      return res.status(404).json({ success: false, message: 'Sale not found.' });

    const sale = saleRows[0];
    if (sale.sale_status === 'paid')
      return res.status(400).json({ success: false, message: 'Sale already paid.' });

    const reference = generateRef();
    const amountKobo = Math.round(parseFloat(amount) * 100); // Paystack uses smallest currency unit

    const paystackPayload = {
      email,
      amount: amountKobo,
      currency,
      reference,
      metadata: {
        sale_id,
        pos_user_id: req.user.user_id,
        pos_username: req.user.username,
        ...metadata,
      },
      channels: ['card', 'bank', 'ussd', 'qr', 'mobile_money', 'bank_transfer'],
    };

    const response = await paystackRequest('POST', '/transaction/initialize', paystackPayload);

    if (!response.status)
      return res.status(400).json({ success: false, message: response.message });

    // Store pending payment record
    await pool.query(
      `INSERT INTO payment_transactions
       (sale_id, reference, gateway, method, amount, currency, status, gateway_response)
       VALUES (?,?,?,?,?,?,?,?)`,
      [sale_id, reference, 'paystack', 'card', amount, currency, 'pending', JSON.stringify(response.data)]
    );

    await logAction(req.user.user_id, 'PAYMENT_INIT', 'PAYMENT',
      `Initialized Paystack payment ref ${reference} for sale ${sale_id}`, req.ip);

    res.json({
      success:           true,
      reference,
      authorization_url: response.data.authorization_url,
      access_code:       response.data.access_code,
      public_key:        process.env.PAYSTACK_PUBLIC_KEY,
    });

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/* ============================================================
   POST /api/payments/mobile-money/charge
   Body: { sale_id, phone, provider, amount, email }
   Sends a Mobile Money prompt to customer's phone
============================================================ */
const chargeMobileMoney = async (req, res) => {
  try {
    const { sale_id, phone, provider, amount, email, currency = 'GHS' } = req.body;

    // provider: 'mtn', 'vod' (Vodafone), 'tgo' (AirtelTigo)
    const validProviders = { mtn: 'MTN Mobile Money', vod: 'Vodafone Cash', tgo: 'AirtelTigo Money' };
    if (!validProviders[provider])
      return res.status(400).json({ success: false, message: 'Invalid provider. Use: mtn, vod, tgo' });

    if (!sale_id || !phone || !amount || !email)
      return res.status(400).json({ success: false, message: 'sale_id, phone, provider, amount, email required.' });

    if (!PAYSTACK_SECRET)
      return res.status(500).json({ success: false, message: 'Paystack secret key not configured.' });

    const [saleRows] = await pool.query('SELECT * FROM sales WHERE sale_id = ?', [sale_id]);
    if (!saleRows.length)
      return res.status(404).json({ success: false, message: 'Sale not found.' });

    const reference  = generateRef();
    const amountKobo = Math.round(parseFloat(amount) * 100);

    // Step 1: Charge the mobile money number
    const chargePayload = {
      email,
      amount:    amountKobo,
      currency,
      reference,
      mobile_money: { phone, provider },
      metadata: { sale_id, pos_user_id: req.user.user_id },
    };

    const chargeResp = await paystackRequest('POST', '/charge', chargePayload);

    if (!chargeResp.status)
      return res.status(400).json({ success: false, message: chargeResp.message });

    // Store pending transaction
    await pool.query(
      `INSERT INTO payment_transactions
       (sale_id, reference, gateway, method, amount, currency, status, gateway_response, provider)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [sale_id, reference, 'paystack', 'mobile_money', amount, currency,
       'pending', JSON.stringify(chargeResp.data), validProviders[provider]]
    );

    await logAction(req.user.user_id, 'MOMO_CHARGE', 'PAYMENT',
      `Mobile money charge ref ${reference} to ${phone} (${provider})`, req.ip);

    // chargeResp.data.status can be: 'send_otp', 'pay_offline', 'pending', 'success'
    res.json({
      success:   true,
      reference,
      status:    chargeResp.data.status,
      message:   chargeResp.data.display_text || `Payment prompt sent to ${phone}`,
      data:      chargeResp.data,
    });

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/* ============================================================
   POST /api/payments/mobile-money/submit-otp
   Body: { otp, reference }
   Submits OTP if Paystack requested one
============================================================ */
const submitOTP = async (req, res) => {
  try {
    const { otp, reference } = req.body;
    if (!otp || !reference)
      return res.status(400).json({ success: false, message: 'otp and reference required.' });

    const response = await paystackRequest('POST', '/charge/submit_otp', { otp, reference });

    res.json({
      success: response.status,
      status:  response.data?.status,
      message: response.data?.display_text || response.message,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/* ============================================================
   GET /api/payments/verify/:reference
   Verifies a Paystack transaction and marks sale as paid
============================================================ */
const verifyPayment = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { reference } = req.params;

    // Check local record
    const [txRows] = await conn.query(
      'SELECT * FROM payment_transactions WHERE reference = ?', [reference]
    );
    if (!txRows.length)
      return res.status(404).json({ success: false, message: 'Transaction not found.' });

    const tx = txRows[0];

    // Already confirmed?
    if (tx.status === 'success') {
      await conn.commit();
      return res.json({ success: true, status: 'success', message: 'Already confirmed.', sale_id: tx.sale_id });
    }

    // Ask Paystack
    const response = await paystackRequest('GET', `/transaction/verify/${reference}`);

    if (!response.status)
      return res.status(400).json({ success: false, message: response.message });

    const ps = response.data;
    const newStatus = ps.status === 'success' ? 'success' : ps.status === 'failed' ? 'failed' : 'pending';

    // Update local transaction record
    await conn.query(
      `UPDATE payment_transactions
       SET status = ?, gateway_response = ?, paid_at = ?
       WHERE reference = ?`,
      [newStatus, JSON.stringify(ps), ps.paid_at || null, reference]
    );

    if (newStatus === 'success') {
      // Update the sale payment record
      await conn.query(
        `UPDATE payments SET status = 'confirmed', reference_no = ?
         WHERE sale_id = ? AND method IN ('credit_card','debit_card','mobile_money')
         LIMIT 1`,
        [reference, tx.sale_id]
      );

      // Update sale status
      await conn.query(
        `UPDATE sales SET payment_status = 'paid', payment_reference = ? WHERE sale_id = ?`,
        [reference, tx.sale_id]
      );

      await logAction(req.user?.user_id, 'PAYMENT_VERIFIED', 'PAYMENT',
        `Payment verified ref ${reference} sale ${tx.sale_id} amount ${tx.amount}`, req.ip);
    }

    await conn.commit();
    res.json({
      success:   true,
      status:    newStatus,
      reference,
      amount:    ps.amount / 100,
      currency:  ps.currency,
      channel:   ps.channel,
      paid_at:   ps.paid_at,
      sale_id:   tx.sale_id,
      message:   newStatus === 'success' ? 'Payment confirmed!' : `Payment ${newStatus}`,
    });

  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

/* ============================================================
   POST /api/payments/webhook
   Paystack calls this URL on payment events (no auth header)
============================================================ */
const webhook = async (req, res) => {
  try {
    // Verify webhook signature
    const hash = crypto
      .createHmac('sha512', PAYSTACK_SECRET)
      .update(JSON.stringify(req.body))
      .digest('hex');

    if (hash !== req.headers['x-paystack-signature']) {
      return res.status(401).send('Invalid signature');
    }

    const { event, data } = req.body;
    res.sendStatus(200); // Acknowledge immediately

    // Process asynchronously
    if (event === 'charge.success') {
      const reference = data.reference;
      const [txRows] = await pool.query(
        'SELECT * FROM payment_transactions WHERE reference = ?', [reference]
      );
      if (!txRows.length) return;

      const tx = txRows[0];
      if (tx.status === 'success') return; // already processed

      await pool.query(
        `UPDATE payment_transactions SET status = 'success', gateway_response = ?, paid_at = NOW()
         WHERE reference = ?`,
        [JSON.stringify(data), reference]
      );

      await pool.query(
        `UPDATE payments SET status = 'confirmed', reference_no = ?
         WHERE sale_id = ? LIMIT 1`,
        [reference, tx.sale_id]
      );

      await pool.query(
        `UPDATE sales SET payment_status = 'paid', payment_reference = ? WHERE sale_id = ?`,
        [reference, tx.sale_id]
      );

      await logAction(null, 'WEBHOOK_PAYMENT', 'PAYMENT',
        `Webhook confirmed ref ${reference} sale ${tx.sale_id}`, 'paystack');
    }

    if (event === 'charge.failed') {
      const reference = data.reference;
      await pool.query(
        `UPDATE payment_transactions SET status = 'failed', gateway_response = ?
         WHERE reference = ?`,
        [JSON.stringify(data), reference]
      );
    }

  } catch (err) {
    console.error('Webhook error:', err.message);
  }
};

/* ============================================================
   GET /api/payments/history?sale_id=&status=
   Lists payment transactions
============================================================ */
const getPaymentHistory = async (req, res) => {
  try {
    const { sale_id, status, limit = 50 } = req.query;
    let query = `
      SELECT pt.*, s.transaction_no, u.full_name AS processed_by
      FROM payment_transactions pt
      JOIN sales s ON pt.sale_id = s.sale_id
      LEFT JOIN users u ON pt.initiated_by = u.user_id
      WHERE 1=1
    `;
    const params = [];
    if (sale_id) { query += ' AND pt.sale_id = ?';  params.push(sale_id); }
    if (status)  { query += ' AND pt.status = ?';   params.push(status); }
    query += ' ORDER BY pt.created_at DESC LIMIT ?';
    params.push(parseInt(limit));

    const [rows] = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

/* ============================================================
   POST /api/payments/cash
   Records a manual cash payment (no gateway)
============================================================ */
const recordCashPayment = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { sale_id, amount, amount_tendered, notes } = req.body;

    if (!sale_id || !amount)
      return res.status(400).json({ success: false, message: 'sale_id and amount required.' });

    const [saleRows] = await conn.query('SELECT * FROM sales WHERE sale_id = ?', [sale_id]);
    if (!saleRows.length)
      return res.status(404).json({ success: false, message: 'Sale not found.' });

    const change = (parseFloat(amount_tendered) || 0) - parseFloat(amount);

    // Update payments table
    await conn.query(
      `UPDATE payments SET status = 'confirmed', reference_no = ?
       WHERE sale_id = ? AND method = 'cash' LIMIT 1`,
      [`CASH-${Date.now()}`, sale_id]
    );

    // Update sale payment status
    await conn.query(
      `UPDATE sales SET payment_status = 'paid' WHERE sale_id = ?`,
      [sale_id]
    );

    // Store in payment_transactions for audit
    await conn.query(
      `INSERT INTO payment_transactions
       (sale_id, reference, gateway, method, amount, currency, status, notes, initiated_by)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [sale_id, `CASH-${Date.now()}`, 'cash', 'cash', amount, 'GHS', 'success',
       notes || null, req.user.user_id]
    );

    await conn.commit();
    await logAction(req.user.user_id, 'CASH_PAYMENT', 'PAYMENT',
      `Cash payment GHS ${amount} for sale ${sale_id}`, req.ip);

    res.json({
      success: true,
      message: 'Cash payment recorded.',
      change:  Math.max(0, change).toFixed(2),
    });

  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

module.exports = {
  initializePayment,
  chargeMobileMoney,
  submitOTP,
  verifyPayment,
  webhook,
  getPaymentHistory,
  recordCashPayment,
};
