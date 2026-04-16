const pool = require('../config/db');

// GET /api/customers
const getCustomers = async (req, res) => {
  try {
    const { search } = req.query;
    let query = 'SELECT * FROM customers WHERE 1=1';
    const params = [];
    if (search) { query += ' AND (full_name LIKE ? OR phone LIKE ? OR email LIKE ?)'; params.push(`%${search}%`,`%${search}%`,`%${search}%`); }
    query += ' ORDER BY full_name ASC';
    const [rows] = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/customers/:id
const getCustomer = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM customers WHERE customer_id=?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Customer not found.' });
    const [history] = await pool.query(
      'SELECT sale_id, transaction_no, total_amount, payment_method, created_at FROM sales WHERE customer_id=? ORDER BY created_at DESC LIMIT 20',
      [req.params.id]
    );
    res.json({ success: true, data: { ...rows[0], purchase_history: history } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/customers
const createCustomer = async (req, res) => {
  try {
    const { full_name, phone, email, address } = req.body;
    if (!full_name) return res.status(400).json({ success: false, message: 'Full name required.' });
    const [result] = await pool.query(
      'INSERT INTO customers (full_name,phone,email,address) VALUES (?,?,?,?)',
      [full_name, phone||null, email||null, address||null]
    );
    res.status(201).json({ success: true, customer_id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'Phone already registered.' });
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/customers/:id
const updateCustomer = async (req, res) => {
  try {
    const { full_name, phone, email, address, loyalty_points } = req.body;
    const updates = []; const values = [];
    if (full_name) { updates.push('full_name=?'); values.push(full_name); }
    if (phone !== undefined) { updates.push('phone=?'); values.push(phone); }
    if (email !== undefined) { updates.push('email=?'); values.push(email); }
    if (address !== undefined) { updates.push('address=?'); values.push(address); }
    if (loyalty_points !== undefined) { updates.push('loyalty_points=?'); values.push(loyalty_points); }
    values.push(req.params.id);
    await pool.query(`UPDATE customers SET ${updates.join(',')} WHERE customer_id=?`, values);
    res.json({ success: true, message: 'Customer updated.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// DELETE /api/customers/:id
const deleteCustomer = async (req, res) => {
  try {
    await pool.query('DELETE FROM customers WHERE customer_id=?', [req.params.id]);
    res.json({ success: true, message: 'Customer deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getCustomers, getCustomer, createCustomer, updateCustomer, deleteCustomer };
