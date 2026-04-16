const pool = require('../config/db');
const { logAction } = require('../middleware/auth');

// GET /api/inventory  - All inventory with low stock flag
const getInventory = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT p.product_id, p.product_name, p.barcode, p.quantity, p.reorder_level,
             p.price, p.cost_price, c.name AS category, s.name AS supplier,
             (p.quantity <= p.reorder_level) AS is_low_stock
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.category_id
      LEFT JOIN suppliers s ON p.supplier_id = s.supplier_id
      WHERE p.is_active = TRUE
      ORDER BY is_low_stock DESC, p.product_name ASC
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/inventory/adjust  - Manual stock adjustment
const adjustInventory = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const { product_id, adjustment_type, quantity_change, notes } = req.body;
    if (!product_id || !adjustment_type || quantity_change === undefined)
      return res.status(400).json({ success: false, message: 'product_id, adjustment_type, quantity_change required.' });

    const [pRows] = await conn.query('SELECT quantity FROM products WHERE product_id=? FOR UPDATE', [product_id]);
    if (!pRows.length) return res.status(404).json({ success: false, message: 'Product not found.' });

    const prev = pRows[0].quantity;
    const newQty = prev + parseInt(quantity_change);
    if (newQty < 0) return res.status(400).json({ success: false, message: 'Stock cannot go below zero.' });

    await conn.query('UPDATE products SET quantity=? WHERE product_id=?', [newQty, product_id]);
    await conn.query(
      'INSERT INTO inventory_adjustments (product_id,user_id,adjustment_type,quantity_change,previous_qty,new_qty,notes) VALUES (?,?,?,?,?,?,?)',
      [product_id, req.user.user_id, adjustment_type, quantity_change, prev, newQty, notes||null]
    );

    await conn.commit();
    await logAction(req.user.user_id, 'ADJUST_INVENTORY', 'INVENTORY', `Product ${product_id}: ${prev} -> ${newQty}`, req.ip);
    res.json({ success: true, message: 'Stock adjusted.', previous_qty: prev, new_qty: newQty });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

// GET /api/inventory/adjustments - Adjustment history
const getAdjustments = async (req, res) => {
  try {
    const { product_id, limit = 100 } = req.query;
    let query = `
      SELECT ia.*, p.product_name, u.full_name AS adjusted_by
      FROM inventory_adjustments ia
      JOIN products p ON ia.product_id = p.product_id
      JOIN users u ON ia.user_id = u.user_id
      WHERE 1=1
    `;
    const params = [];
    if (product_id) { query += ' AND ia.product_id=?'; params.push(product_id); }
    query += ' ORDER BY ia.created_at DESC LIMIT ?';
    params.push(parseInt(limit));
    const [rows] = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/inventory/low-stock
const getLowStock = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT p.*, c.name AS category, s.name AS supplier, s.phone AS supplier_phone
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.category_id
      LEFT JOIN suppliers s ON p.supplier_id = s.supplier_id
      WHERE p.is_active = TRUE AND p.quantity <= p.reorder_level
      ORDER BY p.quantity ASC
    `);
    res.json({ success: true, count: rows.length, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/inventory/suppliers
const getSuppliers = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM suppliers ORDER BY name');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/inventory/suppliers
const createSupplier = async (req, res) => {
  try {
    const { name, contact_name, phone, email, address } = req.body;
    const [result] = await pool.query(
      'INSERT INTO suppliers (name,contact_name,phone,email,address) VALUES (?,?,?,?,?)',
      [name, contact_name||null, phone||null, email||null, address||null]
    );
    res.status(201).json({ success: true, supplier_id: result.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getInventory, adjustInventory, getAdjustments, getLowStock, getSuppliers, createSupplier };
