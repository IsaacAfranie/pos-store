const pool = require('../config/db');
const { logAction } = require('../middleware/auth');

// GET /api/products
const getProducts = async (req, res) => {
  try {
    const { search, category_id, low_stock } = req.query;
    let query = `
      SELECT p.*, c.name AS category_name, s.name AS supplier_name
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.category_id
      LEFT JOIN suppliers s ON p.supplier_id = s.supplier_id
      WHERE p.is_active = TRUE
    `;
    const params = [];
    if (search) { query += ' AND (p.product_name LIKE ? OR p.barcode LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
    if (category_id) { query += ' AND p.category_id = ?'; params.push(category_id); }
    if (low_stock === 'true') { query += ' AND p.quantity <= p.reorder_level'; }
    query += ' ORDER BY p.product_name ASC';
    const [rows] = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/products/:id
const getProduct = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.*, c.name AS category_name, s.name AS supplier_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.category_id
       LEFT JOIN suppliers s ON p.supplier_id = s.supplier_id
       WHERE p.product_id = ?`, [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Product not found.' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/products/barcode/:barcode
const getByBarcode = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.*, c.name AS category_name FROM products p
       LEFT JOIN categories c ON p.category_id = c.category_id
       WHERE p.barcode = ? AND p.is_active = TRUE`, [req.params.barcode]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Product not found.' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/products
const createProduct = async (req, res) => {
  try {
    const { product_name, category_id, supplier_id, price, cost_price, quantity, reorder_level, barcode, description } = req.body;
    if (!product_name || !price) return res.status(400).json({ success: false, message: 'Name and price required.' });
    const [result] = await pool.query(
      'INSERT INTO products (product_name,category_id,supplier_id,price,cost_price,quantity,reorder_level,barcode,description) VALUES (?,?,?,?,?,?,?,?,?)',
      [product_name, category_id||null, supplier_id||null, price, cost_price||0, quantity||0, reorder_level||10, barcode||null, description||null]
    );
    await logAction(req.user.user_id, 'CREATE_PRODUCT', 'PRODUCTS', `Created product ${product_name}`, req.ip);
    res.status(201).json({ success: true, message: 'Product created.', product_id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'Barcode already exists.' });
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/products/:id
const updateProduct = async (req, res) => {
  try {
    const fields = ['product_name','category_id','supplier_id','price','cost_price','quantity','reorder_level','barcode','description','is_active'];
    const updates = []; const values = [];
    fields.forEach(f => { if (req.body[f] !== undefined) { updates.push(`${f}=?`); values.push(req.body[f]); } });
    if (!updates.length) return res.status(400).json({ success: false, message: 'No fields to update.' });
    values.push(req.params.id);
    await pool.query(`UPDATE products SET ${updates.join(',')} WHERE product_id=?`, values);
    await logAction(req.user.user_id, 'UPDATE_PRODUCT', 'PRODUCTS', `Updated product ${req.params.id}`, req.ip);
    res.json({ success: true, message: 'Product updated.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// DELETE /api/products/:id (soft delete)
const deleteProduct = async (req, res) => {
  try {
    await pool.query('UPDATE products SET is_active=FALSE WHERE product_id=?', [req.params.id]);
    await logAction(req.user.user_id, 'DELETE_PRODUCT', 'PRODUCTS', `Deleted product ${req.params.id}`, req.ip);
    res.json({ success: true, message: 'Product deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/products/categories
const getCategories = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM categories ORDER BY name');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/products/categories
const createCategory = async (req, res) => {
  try {
    const { name, description } = req.body;
    const [result] = await pool.query('INSERT INTO categories (name, description) VALUES (?,?)', [name, description||null]);
    res.status(201).json({ success: true, category_id: result.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getProducts, getProduct, getByBarcode, createProduct, updateProduct, deleteProduct, getCategories, createCategory };
