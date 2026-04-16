const pool = require('../config/db');

// GET /api/receipts/:sale_id  - JSON receipt data
const getReceipt = async (req, res) => {
  try {
    const [saleRows] = await pool.query(`
      SELECT s.*, u.full_name AS cashier_name, c.full_name AS customer_name,
             c.phone AS customer_phone, c.loyalty_points
      FROM sales s
      JOIN users u ON s.user_id=u.user_id
      LEFT JOIN customers c ON s.customer_id=c.customer_id
      WHERE s.sale_id=?`, [req.params.sale_id]);
    if (!saleRows.length) return res.status(404).json({ success: false, message: 'Sale not found.' });
    const [items] = await pool.query(
      'SELECT si.*, p.product_name, p.barcode FROM sale_items si JOIN products p ON si.product_id=p.product_id WHERE si.sale_id=?',
      [req.params.sale_id]
    );
    const [payments] = await pool.query('SELECT * FROM payments WHERE sale_id=?', [req.params.sale_id]);
    const sale = saleRows[0];
    const receipt = {
      store_name:    process.env.STORE_NAME    || 'POS Store',
      store_address: process.env.STORE_ADDRESS || '',
      store_phone:   process.env.STORE_PHONE   || '',
      transaction_no: sale.transaction_no,
      date_time:     sale.created_at,
      cashier:       sale.cashier_name,
      customer:      sale.customer_name || 'Walk-in Customer',
      items: items.map(i => ({
        name: i.product_name, qty: i.quantity,
        unit_price: parseFloat(i.unit_price), subtotal: parseFloat(i.subtotal)
      })),
      subtotal:        parseFloat(sale.subtotal),
      discount_amount: parseFloat(sale.discount_amount),
      tax_rate:        parseFloat(sale.tax_rate),
      tax_amount:      parseFloat(sale.tax_amount),
      total_amount:    parseFloat(sale.total_amount),
      payment_method:  sale.payment_method,
      payments: payments.map(p => ({ method: p.method, amount: parseFloat(p.amount) })),
      loyalty_points: sale.loyalty_points || 0
    };
    res.json({ success: true, data: receipt });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getReceipt };
