const pool = require('../config/db');
const { logAction } = require('../middleware/auth');

// Generate unique transaction number
const generateTransactionNo = () => {
  const date = new Date();
  const d = date.toISOString().slice(0,10).replace(/-/g,'');
  const rand = Math.floor(Math.random() * 10000).toString().padStart(4,'0');
  return `TXN-${d}-${rand}`;
};

// POST /api/sales  - Create a new sale
const createSale = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { customer_id, items, discount_id, payment_method, payment_splits, notes } = req.body;

    if (!items || !items.length) return res.status(400).json({ success: false, message: 'Cart items required.' });
    if (!payment_method)        return res.status(400).json({ success: false, message: 'Payment method required.' });

    // Validate and calculate totals
    let subtotal = 0;
    const enrichedItems = [];
    for (const item of items) {
      const [pRows] = await conn.query('SELECT * FROM products WHERE product_id=? AND is_active=TRUE FOR UPDATE', [item.product_id]);
      if (!pRows.length) throw new Error(`Product ${item.product_id} not found.`);
      const product = pRows[0];
      if (product.quantity < item.quantity) throw new Error(`Insufficient stock for ${product.product_name}.`);
      const itemSubtotal = parseFloat(product.price) * item.quantity;
      subtotal += itemSubtotal;
      enrichedItems.push({ ...item, unit_price: product.price, subtotal: itemSubtotal, product_name: product.product_name });
    }

    // Apply discount
    let discountAmount = 0;
    if (discount_id) {
      const [dRows] = await conn.query('SELECT * FROM discounts WHERE discount_id=? AND is_active=TRUE', [discount_id]);
      if (dRows.length) {
        const d = dRows[0];
        discountAmount = d.type === 'percentage' ? (subtotal * d.value / 100) : parseFloat(d.value);
      }
    }

    // Tax
    const taxRate = parseFloat(process.env.TAX_RATE || 0);
    const taxableAmount = subtotal - discountAmount;
    const taxAmount = taxableAmount * taxRate;
    const totalAmount = taxableAmount + taxAmount;

    // Create sale record
    const transactionNo = generateTransactionNo();
    const [saleResult] = await conn.query(
      'INSERT INTO sales (transaction_no,user_id,customer_id,subtotal,discount_id,discount_amount,tax_rate,tax_amount,total_amount,payment_method,notes) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      [transactionNo, req.user.user_id, customer_id||null, subtotal, discount_id||null, discountAmount, taxRate*100, taxAmount, totalAmount, payment_method, notes||null]
    );
    const saleId = saleResult.insertId;

    // Insert sale items & deduct stock
    for (const item of enrichedItems) {
      await conn.query(
        'INSERT INTO sale_items (sale_id,product_id,quantity,unit_price,subtotal) VALUES (?,?,?,?,?)',
        [saleId, item.product_id, item.quantity, item.unit_price, item.subtotal]
      );
      await conn.query('UPDATE products SET quantity = quantity - ? WHERE product_id=?', [item.quantity, item.product_id]);
      // Inventory log
      const [prevQty] = await conn.query('SELECT quantity FROM products WHERE product_id=?', [item.product_id]);
      await conn.query(
        'INSERT INTO inventory_adjustments (product_id,user_id,adjustment_type,quantity_change,previous_qty,new_qty,notes) VALUES (?,?,?,?,?,?,?)',
        [item.product_id, req.user.user_id, 'restock', -item.quantity, prevQty[0].quantity + item.quantity, prevQty[0].quantity, `Sale ${transactionNo}`]
      );
    }

    // Record payment(s)
    if (payment_method === 'split' && payment_splits) {
      for (const split of payment_splits) {
        await conn.query('INSERT INTO payments (sale_id,method,amount,reference_no) VALUES (?,?,?,?)',
          [saleId, split.method, split.amount, split.reference_no||null]);
      }
    } else {
      await conn.query('INSERT INTO payments (sale_id,method,amount) VALUES (?,?,?)', [saleId, payment_method, totalAmount]);
    }

    // Update loyalty points
    if (customer_id) {
      const points = Math.floor(totalAmount / 10);
      await conn.query('UPDATE customers SET loyalty_points = loyalty_points + ? WHERE customer_id=?', [points, customer_id]);
    }

    await conn.commit();
    await logAction(req.user.user_id, 'CREATE_SALE', 'SALES', `Sale ${transactionNo} - GHS ${totalAmount}`, req.ip);

    res.status(201).json({
      success: true, message: 'Sale completed.',
      data: { sale_id: saleId, transaction_no: transactionNo, total_amount: totalAmount, tax_amount: taxAmount, discount_amount: discountAmount }
    });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

// GET /api/sales
const getSales = async (req, res) => {
  try {
    const { start_date, end_date, user_id, limit = 50, offset = 0 } = req.query;
    let query = `
      SELECT s.*, u.full_name AS cashier_name, c.full_name AS customer_name
      FROM sales s
      JOIN users u ON s.user_id = u.user_id
      LEFT JOIN customers c ON s.customer_id = c.customer_id
      WHERE 1=1
    `;
    const params = [];
    if (start_date) { query += ' AND DATE(s.created_at) >= ?'; params.push(start_date); }
    if (end_date)   { query += ' AND DATE(s.created_at) <= ?'; params.push(end_date); }
    if (user_id)    { query += ' AND s.user_id = ?'; params.push(user_id); }
    query += ' ORDER BY s.created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));
    const [rows] = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/sales/:id - Full sale detail with items
const getSale = async (req, res) => {
  try {
    const [saleRows] = await pool.query(
      `SELECT s.*, u.full_name AS cashier_name, c.full_name AS customer_name, c.phone AS customer_phone
       FROM sales s JOIN users u ON s.user_id=u.user_id LEFT JOIN customers c ON s.customer_id=c.customer_id
       WHERE s.sale_id=?`, [req.params.id]
    );
    if (!saleRows.length) return res.status(404).json({ success: false, message: 'Sale not found.' });
    const [itemRows] = await pool.query(
      `SELECT si.*, p.product_name, p.barcode FROM sale_items si JOIN products p ON si.product_id=p.product_id WHERE si.sale_id=?`,
      [req.params.id]
    );
    const [payRows] = await pool.query('SELECT * FROM payments WHERE sale_id=?', [req.params.id]);
    res.json({ success: true, data: { ...saleRows[0], items: itemRows, payments: payRows } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/sales/:id/void  (manager/admin)
const voidSale = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [saleRows] = await conn.query('SELECT * FROM sales WHERE sale_id=?', [req.params.id]);
    if (!saleRows.length) return res.status(404).json({ success: false, message: 'Sale not found.' });
    if (saleRows[0].sale_status !== 'completed') return res.status(400).json({ success: false, message: 'Only completed sales can be voided.' });
    await conn.query('UPDATE sales SET sale_status=? WHERE sale_id=?', ['void', req.params.id]);
    const [items] = await conn.query('SELECT * FROM sale_items WHERE sale_id=?', [req.params.id]);
    for (const item of items) {
      await conn.query('UPDATE products SET quantity = quantity + ? WHERE product_id=?', [item.quantity, item.product_id]);
    }
    await conn.commit();
    await logAction(req.user.user_id, 'VOID_SALE', 'SALES', `Voided sale ${req.params.id}`, req.ip);
    res.json({ success: true, message: 'Sale voided and stock restored.' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

module.exports = { createSale, getSales, getSale, voidSale };
