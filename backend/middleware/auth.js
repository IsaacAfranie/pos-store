const jwt = require('jsonwebtoken');
const pool = require('../config/db');

// Verify JWT token
const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const [rows] = await pool.query(
      'SELECT user_id, username, full_name, role, is_active FROM users WHERE user_id = ?',
      [decoded.user_id]
    );
    if (!rows.length || !rows[0].is_active) {
      return res.status(401).json({ success: false, message: 'User not found or deactivated.' });
    }
    req.user = rows[0];
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
};

// Role-based access control
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required roles: ${roles.join(', ')}.`
      });
    }
    next();
  };
};

// Transaction logger
const logAction = async (userId, action, module, details, ipAddress) => {
  try {
    await pool.query(
      'INSERT INTO transaction_logs (user_id, action, module, details, ip_address) VALUES (?,?,?,?,?)',
      [userId, action, module, details, ipAddress]
    );
  } catch (_) {}
};

module.exports = { authenticate, authorize, logAction };
