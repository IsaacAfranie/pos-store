const pool = require('../config/db');

// GET /api/discounts
const getDiscounts = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM discounts WHERE is_active = TRUE ORDER BY value ASC');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/discounts  (admin/manager)
const createDiscount = async (req, res) => {
  try {
    const { name, type, value } = req.body;
    if (!name || !type || value === undefined)
      return res.status(400).json({ success: false, message: 'name, type, value required.' });
    const [result] = await pool.query(
      'INSERT INTO discounts (name, type, value) VALUES (?,?,?)', [name, type, value]
    );
    res.status(201).json({ success: true, discount_id: result.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/discounts/:id
const updateDiscount = async (req, res) => {
  try {
    const { name, type, value, is_active } = req.body;
    const updates = []; const values = [];
    if (name      !== undefined) { updates.push('name=?');      values.push(name); }
    if (type      !== undefined) { updates.push('type=?');      values.push(type); }
    if (value     !== undefined) { updates.push('value=?');     values.push(value); }
    if (is_active !== undefined) { updates.push('is_active=?'); values.push(is_active); }
    values.push(req.params.id);
    await pool.query(`UPDATE discounts SET ${updates.join(',')} WHERE discount_id=?`, values);
    res.json({ success: true, message: 'Discount updated.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// DELETE /api/discounts/:id
const deleteDiscount = async (req, res) => {
  try {
    await pool.query('UPDATE discounts SET is_active=FALSE WHERE discount_id=?', [req.params.id]);
    res.json({ success: true, message: 'Discount removed.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getDiscounts, createDiscount, updateDiscount, deleteDiscount };
