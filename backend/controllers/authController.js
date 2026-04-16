const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { logAction } = require('../middleware/auth');

// POST /api/auth/login
const login = async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password)
      return res.status(400).json({ success: false, message: 'Username and password required.' });

    const [rows] = await pool.query(
      'SELECT * FROM users WHERE username = ? AND is_active = TRUE', [username]
    );
    if (!rows.length)
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });

    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid)
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });

    const token = jwt.sign(
      { user_id: user.user_id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    await logAction(user.user_id, 'LOGIN', 'AUTH', `User ${username} logged in`, req.ip);

    res.json({
      success: true,
      token,
      user: { user_id: user.user_id, username: user.username, full_name: user.full_name, role: user.role }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// POST /api/auth/register  (admin only)
const register = async (req, res) => {
  try {
    const { username, full_name, email, password, role } = req.body;
    if (!username || !full_name || !email || !password)
      return res.status(400).json({ success: false, message: 'All fields required.' });

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (username, full_name, email, password_hash, role) VALUES (?,?,?,?,?)',
      [username, full_name, email, hash, role || 'cashier']
    );
    await logAction(req.user.user_id, 'CREATE_USER', 'AUTH', `Created user ${username}`, req.ip);
    res.status(201).json({ success: true, message: 'User created.', user_id: result.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY')
      return res.status(409).json({ success: false, message: 'Username or email already exists.' });
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/auth/users  (admin/manager)
const getUsers = async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT user_id, username, full_name, email, role, is_active, created_at FROM users ORDER BY created_at DESC'
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// PUT /api/auth/users/:id  (admin)
const updateUser = async (req, res) => {
  try {
    const { full_name, email, role, is_active, password } = req.body;
    const updates = [];
    const values = [];
    if (full_name) { updates.push('full_name=?'); values.push(full_name); }
    if (email)     { updates.push('email=?');     values.push(email); }
    if (role)      { updates.push('role=?');      values.push(role); }
    if (is_active !== undefined) { updates.push('is_active=?'); values.push(is_active); }
    if (password)  { updates.push('password_hash=?'); values.push(await bcrypt.hash(password, 10)); }
    values.push(req.params.id);
    await pool.query(`UPDATE users SET ${updates.join(',')} WHERE user_id=?`, values);
    await logAction(req.user.user_id, 'UPDATE_USER', 'AUTH', `Updated user ${req.params.id}`, req.ip);
    res.json({ success: true, message: 'User updated.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/auth/me
const getMe = async (req, res) => {
  res.json({ success: true, user: req.user });
};

module.exports = { login, register, getUsers, updateUser, getMe };
