/* ============================================================
   POS SYSTEM — Payment Module
   Flows: Cash | Paystack Card (inline popup) | Mobile Money
   ============================================================ */

/* ------------------------------------------------------------------
   ENTRY POINT — called from checkout.js instead of old processCheckout
   ------------------------------------------------------------------ */
async function openPaymentGateway(saleData) {
  // saleData = { sale_id, transaction_no, total_amount, tax_amount, discount_amount }
  const amount = parseFloat(saleData.total_amount).toFixed(2);

  openModal('', buildPaymentModalHTML(saleData, amount), '');

  // Inject Paystack inline script if not loaded
  if (!window.PaystackPop) {
    await loadScript('https://js.paystack.co/v1/inline.js');
  }
}

function buildPaymentModalHTML(saleData, amount) {
  return `
  <div class="pay-modal">
    <!-- Header -->
    <div class="pay-header">
      <button class="pay-close" onclick="closeModal()">✕</button>
      <div class="pay-store-icon">⬡</div>
      <h2 class="pay-title">Complete Payment</h2>
      <div class="pay-amount">GHS ${amount}</div>
      <div class="pay-txn">TXN: ${saleData.transaction_no}</div>
    </div>

    <!-- Method tabs -->
    <div class="pay-tabs">
      <button class="pay-tab active" data-tab="cash" onclick="switchPayTab('cash',this)">
        <span class="pay-tab-icon">💵</span>
        <span>Cash</span>
      </button>
      <button class="pay-tab" data-tab="card" onclick="switchPayTab('card',this)">
        <span class="pay-tab-icon">💳</span>
        <span>Card</span>
      </button>
      <button class="pay-tab" data-tab="momo" onclick="switchPayTab('momo',this)">
        <span class="pay-tab-icon">📱</span>
        <span>Mobile Money</span>
      </button>
    </div>

    <!-- CASH PANEL -->
    <div id="pay-panel-cash" class="pay-panel active">
      <div class="pay-panel-inner">
        <div class="cash-display">
          <div class="cash-due">
            <span class="cash-label">Amount Due</span>
            <span class="cash-val">GHS ${amount}</span>
          </div>
        </div>
        <div class="form-group">
          <label>Amount Tendered (GHS)</label>
          <input id="cash-tendered" type="number" step="0.01" min="${amount}"
            placeholder="0.00" oninput="calcChange(${amount})" class="cash-input">
        </div>
        <div class="change-display" id="change-display" style="display:none">
          <span class="change-label">Change</span>
          <span class="change-val" id="change-val">GHS 0.00</span>
        </div>

        <!-- Quick cash buttons -->
        <div class="quick-cash">
          ${generateQuickCash(parseFloat(amount)).map(v =>
            `<button class="quick-btn" onclick="setTendered(${v}, ${amount})">GHS ${v}</button>`
          ).join('')}
        </div>

        <div id="cash-notes-group" class="form-group" style="margin-top:8px">
          <label>Notes (optional)</label>
          <input id="cash-notes" type="text" placeholder="e.g. Customer paid exact">
        </div>

        <div id="cash-error" class="pay-error" style="display:none"></div>
        <button class="pay-confirm-btn" onclick="confirmCash('${saleData.sale_id}', ${amount})">
          ✓ Confirm Cash Payment
        </button>
      </div>
    </div>

    <!-- CARD PANEL (Paystack Popup) -->
    <div id="pay-panel-card" class="pay-panel">
      <div class="pay-panel-inner">
        <div class="card-info-box">
          <div class="card-info-icon">🔒</div>
          <div>
            <strong>Secure Card Payment via Paystack</strong>
            <p>Accepts Visa, Mastercard & Verve. Your card data is encrypted end-to-end.</p>
          </div>
        </div>

        <div class="form-group">
          <label>Customer Email *</label>
          <input id="card-email" type="email" placeholder="customer@email.com">
        </div>

        <div class="paystack-badges">
          <span class="ps-badge">VISA</span>
          <span class="ps-badge">Mastercard</span>
          <span class="ps-badge">Verve</span>
          <span class="ps-badge ps-badge-secure">🔒 Secured by Paystack</span>
        </div>

        <div id="card-error" class="pay-error" style="display:none"></div>
        <button class="pay-confirm-btn pay-confirm-btn-card"
                onclick="confirmCardPayment('${saleData.sale_id}', ${amount}, '${saleData.transaction_no}')">
          💳 Pay GHS ${amount} with Card
        </button>
      </div>
    </div>

    <!-- MOBILE MONEY PANEL -->
    <div id="pay-panel-momo" class="pay-panel">
      <div class="pay-panel-inner">

        <!-- Provider selector -->
        <div class="provider-grid">
          <button class="provider-btn active" data-provider="mtn" onclick="selectProvider('mtn', this)">
            <div class="provider-logo mtn-logo">MTN</div>
            <span>MTN MoMo</span>
          </button>
          <button class="provider-btn" data-provider="vod" onclick="selectProvider('vod', this)">
            <div class="provider-logo vod-logo">VOD</div>
            <span>Vodafone Cash</span>
          </button>
          <button class="provider-btn" data-provider="tgo" onclick="selectProvider('tgo', this)">
            <div class="provider-logo tgo-logo">TGO</div>
            <span>AirtelTigo</span>
          </button>
        </div>

        <div id="momo-form">
          <div class="form-group">
            <label>Customer Phone Number *</label>
            <div style="display:flex;gap:8px;align-items:center">
              <span style="color:var(--text-2);font-size:0.9rem;white-space:nowrap">+233</span>
              <input id="momo-phone" type="tel" placeholder="XX XXX XXXX" maxlength="10">
            </div>
          </div>
          <div class="form-group">
            <label>Customer Email (for receipt)</label>
            <input id="momo-email" type="email" placeholder="customer@email.com">
          </div>

          <div class="momo-info">
            📲 The customer will receive a payment prompt on their phone to approve GHS ${amount}.
          </div>

          <div id="momo-error" class="pay-error" style="display:none"></div>
          <div id="momo-otp-section" style="display:none">
            <div class="form-group">
              <label>Enter OTP sent to phone</label>
              <input id="momo-otp" type="text" placeholder="Enter OTP" maxlength="10">
            </div>
            <button class="pay-confirm-btn" onclick="submitMomoOTP()">Submit OTP</button>
          </div>

          <button id="momo-submit-btn" class="pay-confirm-btn pay-confirm-btn-momo"
                  onclick="confirmMomoPayment('${saleData.sale_id}', ${amount})">
            📱 Send Payment Prompt
          </button>
        </div>

        <!-- Polling status -->
        <div id="momo-status" style="display:none" class="momo-status-box">
          <div class="momo-spinner"></div>
          <div id="momo-status-text">Waiting for customer to approve payment…</div>
          <div id="momo-ref" style="font-size:0.75rem;color:var(--text-3);margin-top:4px"></div>
          <button class="btn btn-sm btn-secondary" style="margin-top:12px"
                  onclick="checkMomoStatus()">🔄 Check Status</button>
        </div>
      </div>
    </div>
  </div>`;
}

/* ------------------------------------------------------------------
   TAB SWITCHER
------------------------------------------------------------------ */
function switchPayTab(tab, btn) {
  document.querySelectorAll('.pay-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.pay-panel').forEach(p => p.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById(`pay-panel-${tab}`).classList.add('active');
}

/* ------------------------------------------------------------------
   CASH FLOW
------------------------------------------------------------------ */
function generateQuickCash(due) {
  const base = Math.ceil(due / 10) * 10;
  const opts = [base, base + 10, base + 20, base + 50].filter(v => v >= due);
  return [...new Set([base, ...opts])].slice(0, 4);
}

function setTendered(val, due) {
  document.getElementById('cash-tendered').value = val;
  calcChange(due);
}

function calcChange(due) {
  const tendered = parseFloat(document.getElementById('cash-tendered').value) || 0;
  const change   = tendered - parseFloat(due);
  const display  = document.getElementById('change-display');
  const valEl    = document.getElementById('change-val');
  if (tendered > 0) {
    display.style.display = 'flex';
    valEl.textContent     = `GHS ${Math.max(0, change).toFixed(2)}`;
    valEl.style.color     = change >= 0 ? 'var(--green)' : 'var(--red)';
  } else {
    display.style.display = 'none';
  }
}

async function confirmCash(saleId, amount) {
  const tendered = parseFloat(document.getElementById('cash-tendered').value) || 0;
  const errEl    = document.getElementById('cash-error');

  if (tendered < parseFloat(amount)) {
    showPayError('cash', `Amount tendered (GHS ${tendered.toFixed(2)}) is less than total (GHS ${amount}).`);
    return;
  }

  const btn = document.querySelector('#pay-panel-cash .pay-confirm-btn');
  btn.disabled = true;
  btn.textContent = 'Processing…';

  try {
    const notes = document.getElementById('cash-notes').value;
    const result = await api.post('/payments/cash', {
      sale_id: parseInt(saleId),
      amount,
      amount_tendered: tendered,
      notes,
    });

    closeModal();
    showPaymentSuccess({
      method: 'Cash',
      amount,
      change: result.change,
      sale_id: saleId,
    });
    clearCart();
    await fetchPOSProducts();
  } catch (e) {
    showPayError('cash', e.message);
    btn.disabled = false;
    btn.textContent = '✓ Confirm Cash Payment';
  }
}

/* ------------------------------------------------------------------
   CARD FLOW (Paystack Inline Popup)
------------------------------------------------------------------ */
async function confirmCardPayment(saleId, amount, txnNo) {
  const email = document.getElementById('card-email').value.trim();
  if (!email || !email.includes('@')) {
    showPayError('card', 'Please enter a valid customer email.'); return;
  }

  const btn = document.querySelector('#pay-panel-card .pay-confirm-btn');
  btn.disabled = true;
  btn.textContent = 'Initialising…';

  try {
    // Get access_code + public_key from our backend
    const init = await api.post('/payments/initialize', {
      sale_id: parseInt(saleId),
      email,
      amount,
    });

    btn.disabled = false;
    btn.textContent = `💳 Pay GHS ${amount} with Card`;

    if (!window.PaystackPop) {
      showPayError('card', 'Paystack script not loaded. Check internet connection.'); return;
    }

    const handler = window.PaystackPop.setup({
      key:          init.public_key,
      email,
      amount:       Math.round(parseFloat(amount) * 100),
      currency:     'GHS',
      ref:          init.reference,
      label:        `Payment for ${txnNo}`,
      onClose: () => {
        toast('Payment window closed', 'info');
      },
      callback: async (response) => {
        // response.reference is the Paystack reference
        toast('Verifying payment…', 'info');
        try {
          const verify = await api.get(`/payments/verify/${response.reference}`);
          if (verify.status === 'success') {
            closeModal();
            showPaymentSuccess({
              method:    'Card (Paystack)',
              amount,
              reference: response.reference,
              sale_id:   saleId,
            });
            clearCart();
            await fetchPOSProducts();
          } else {
            showPayError('card', `Payment not confirmed: ${verify.message}`);
          }
        } catch (e) {
          showPayError('card', `Verification failed: ${e.message}`);
        }
      },
    });

    handler.openIframe();

  } catch (e) {
    showPayError('card', e.message);
    btn.disabled = false;
    btn.textContent = `💳 Pay GHS ${amount} with Card`;
  }
}

/* ------------------------------------------------------------------
   MOBILE MONEY FLOW
------------------------------------------------------------------ */
let _momoProvider    = 'mtn';
let _momoReference   = null;
let _momoSaleId      = null;
let _momoPollingLoop = null;

function selectProvider(provider, btn) {
  _momoProvider = provider;
  document.querySelectorAll('.provider-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}

async function confirmMomoPayment(saleId, amount) {
  const phone = document.getElementById('momo-phone').value.replace(/\s/g,'');
  const email = document.getElementById('momo-email').value.trim() || 'noemail@pos.local';

  if (!phone || phone.length < 9) {
    showPayError('momo', 'Enter a valid phone number (9–10 digits).'); return;
  }

  // Prefix with +233 country code
  const fullPhone = phone.startsWith('0')
    ? `+233${phone.slice(1)}`
    : phone.startsWith('+') ? phone : `+233${phone}`;

  const btn = document.getElementById('momo-submit-btn');
  btn.disabled = true;
  btn.textContent = 'Sending prompt…';

  try {
    const result = await api.post('/payments/mobile-money/charge', {
      sale_id:  parseInt(saleId),
      phone:    fullPhone,
      provider: _momoProvider,
      amount,
      email,
    });

    _momoReference = result.reference;
    _momoSaleId    = saleId;

    if (result.status === 'send_otp') {
      // Paystack needs OTP
      document.getElementById('momo-submit-btn').style.display  = 'none';
      document.getElementById('momo-otp-section').style.display = 'block';
      showPayError('momo', '');
      toast('OTP sent to customer phone', 'info');
    } else {
      // Show polling UI
      document.getElementById('momo-form').style.display   = 'none';
      document.getElementById('momo-status').style.display = 'block';
      document.getElementById('momo-ref').textContent      = `Ref: ${_momoReference}`;
      document.getElementById('momo-status-text').textContent =
        result.message || 'Waiting for customer to approve payment on their phone…';

      // Start polling every 5 seconds
      startMomoPolling(amount);
    }

  } catch (e) {
    showPayError('momo', e.message);
    btn.disabled = false;
    btn.textContent = '📱 Send Payment Prompt';
  }
}

async function submitMomoOTP() {
  const otp = document.getElementById('momo-otp').value.trim();
  if (!otp) { showPayError('momo', 'Enter the OTP'); return; }

  try {
    const result = await api.post('/payments/mobile-money/otp', { otp, reference: _momoReference });
    if (result.status === 'success') {
      await handleMomoSuccess();
    } else {
      document.getElementById('momo-form').style.display   = 'none';
      document.getElementById('momo-status').style.display = 'block';
      document.getElementById('momo-status-text').textContent = result.message || 'Processing payment…';
      startMomoPolling();
    }
  } catch (e) {
    showPayError('momo', e.message);
  }
}

function startMomoPolling(amount) {
  let attempts = 0;
  const MAX    = 24; // 2 minutes max (24 × 5s)

  _momoPollingLoop = setInterval(async () => {
    attempts++;
    try {
      const verify = await api.get(`/payments/verify/${_momoReference}`);
      if (verify.status === 'success') {
        clearInterval(_momoPollingLoop);
        closeModal();
        showPaymentSuccess({
          method:    `Mobile Money (${_momoProvider.toUpperCase()})`,
          amount,
          reference: _momoReference,
          sale_id:   _momoSaleId,
        });
        clearCart();
        await fetchPOSProducts();
      } else if (verify.status === 'failed') {
        clearInterval(_momoPollingLoop);
        document.getElementById('momo-status-text').textContent = '❌ Payment failed. Please try again.';
      }
    } catch (_) {}

    if (attempts >= MAX) {
      clearInterval(_momoPollingLoop);
      document.getElementById('momo-status-text').textContent =
        'Timed out. Click Check Status or try again.';
    }
  }, 5000);
}

async function checkMomoStatus() {
  if (!_momoReference) return;
  try {
    const verify = await api.get(`/payments/verify/${_momoReference}`);
    document.getElementById('momo-status-text').textContent =
      verify.status === 'success' ? '✅ Payment confirmed!' :
      verify.status === 'failed'  ? '❌ Payment failed.'    :
      '⏳ Still pending. Ask customer to approve on their phone.';

    if (verify.status === 'success') {
      clearInterval(_momoPollingLoop);
      setTimeout(async () => {
        closeModal();
        showPaymentSuccess({
          method:    'Mobile Money',
          amount:    verify.amount,
          reference: _momoReference,
          sale_id:   _momoSaleId,
        });
        clearCart();
        await fetchPOSProducts();
      }, 1200);
    }
  } catch (e) {
    toast(e.message, 'error');
  }
}

async function handleMomoSuccess() {
  clearInterval(_momoPollingLoop);
  closeModal();
  showPaymentSuccess({ method: 'Mobile Money', sale_id: _momoSaleId });
  clearCart();
  await fetchPOSProducts();
}

/* ------------------------------------------------------------------
   PAYMENT SUCCESS MODAL
------------------------------------------------------------------ */
function showPaymentSuccess({ method, amount, change, reference, sale_id }) {
  const changeRow = change && parseFloat(change) > 0
    ? `<div class="success-row"><span>Change</span><span class="success-val">GHS ${parseFloat(change).toFixed(2)}</span></div>` : '';
  const refRow = reference
    ? `<div class="success-row"><span>Reference</span><span class="success-val mono" style="font-size:0.75rem">${reference}</span></div>` : '';

  openModal('', `
    <div class="pay-success">
      <div class="success-anim">✓</div>
      <h2 class="success-title">Payment Successful!</h2>
      <p class="success-sub">Transaction complete</p>
      <div class="success-details">
        <div class="success-row"><span>Method</span><span class="success-val">${method}</span></div>
        ${amount ? `<div class="success-row"><span>Amount Paid</span><span class="success-val">GHS ${parseFloat(amount).toFixed(2)}</span></div>` : ''}
        ${changeRow}
        ${refRow}
      </div>
      <div style="display:flex;gap:8px;margin-top:20px">
        <button class="pay-confirm-btn" style="background:var(--green)" onclick="printReceiptFromSuccess(${sale_id})">
          🖨 Print Receipt
        </button>
        <button class="btn btn-secondary btn-full" onclick="closeModal()">
          Done
        </button>
      </div>
    </div>`, '');
}

async function printReceiptFromSuccess(saleId) {
  closeModal();
  if (saleId) await showReceiptModal(saleId);
}

/* ------------------------------------------------------------------
   HELPERS
------------------------------------------------------------------ */
function showPayError(panel, msg) {
  const el = document.getElementById(`${panel}-error`);
  if (!el) return;
  if (msg) { el.textContent = msg; el.style.display = 'block'; }
  else      { el.textContent = ''; el.style.display = 'none'; }
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = reject;
    document.head.appendChild(s);
  });
}

/* ------------------------------------------------------------------
   OVERRIDE checkout.js processCheckout to use payment gateway
------------------------------------------------------------------ */
async function processCheckout() {
  if (!cart.length) { toast('Cart is empty', 'error'); return; }

  const discSel    = document.getElementById('discount-select');
  const discountId = discSel?.value ? parseInt(discSel.value) : null;

  const btn = document.getElementById('checkout-btn');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner"></div> Creating sale…';

  try {
    // Create the sale record first (status: unpaid)
    const result = await api.post('/sales', {
      customer_id:    checkoutCustomer,
      items:          cart.map(i => ({ product_id: i.product_id, quantity: i.qty })),
      discount_id:    discountId,
      payment_method: 'cash', // placeholder — updated after payment
    });

    btn.disabled = false;
    btn.innerHTML = '✓ Process Payment';

    // Now open the payment gateway modal
    openPaymentGateway(result.data);

  } catch (e) {
    toast(e.message, 'error');
    btn.disabled = false;
    btn.innerHTML = '✓ Process Payment';
  }
}
