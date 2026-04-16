const pool = require('../config/db');

// GET /api/reports/daily?date=YYYY-MM-DD
const dailySalesReport = async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().slice(0,10);
    const [summary] = await pool.query(`
      SELECT COUNT(*) AS total_transactions, SUM(total_amount) AS total_revenue,
             SUM(discount_amount) AS total_discounts, SUM(tax_amount) AS total_tax,
             AVG(total_amount) AS avg_transaction
      FROM sales WHERE DATE(created_at)=? AND sale_status='completed'`, [date]);
    const [byMethod] = await pool.query(`
      SELECT payment_method, COUNT(*) AS count, SUM(total_amount) AS amount
      FROM sales WHERE DATE(created_at)=? AND sale_status='completed'
      GROUP BY payment_method`, [date]);
    const [byCashier] = await pool.query(`
      SELECT u.full_name, COUNT(*) AS transactions, SUM(s.total_amount) AS revenue
      FROM sales s JOIN users u ON s.user_id=u.user_id
      WHERE DATE(s.created_at)=? AND s.sale_status='completed'
      GROUP BY s.user_id ORDER BY revenue DESC`, [date]);
    res.json({ success: true, date, data: { summary: summary[0], by_payment_method: byMethod, by_cashier: byCashier } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/reports/weekly?start=YYYY-MM-DD
const weeklySalesReport = async (req, res) => {
  try {
    const start = req.query.start || new Date(Date.now() - 7*24*60*60*1000).toISOString().slice(0,10);
    const [rows] = await pool.query(`
      SELECT DATE(created_at) AS date, COUNT(*) AS transactions, SUM(total_amount) AS revenue
      FROM sales WHERE DATE(created_at) >= ? AND sale_status='completed'
      GROUP BY DATE(created_at) ORDER BY date ASC`, [start]);
    res.json({ success: true, start_date: start, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/reports/products?start=YYYY-MM-DD&end=YYYY-MM-DD
const productSalesReport = async (req, res) => {
  try {
    const { start, end, limit = 20 } = req.query;
    let query = `
      SELECT p.product_id, p.product_name, c.name AS category,
             SUM(si.quantity) AS units_sold, SUM(si.subtotal) AS revenue,
             SUM(si.quantity * p.cost_price) AS cost,
             SUM(si.subtotal) - SUM(si.quantity * p.cost_price) AS profit
      FROM sale_items si
      JOIN products p ON si.product_id = p.product_id
      LEFT JOIN categories c ON p.category_id = c.category_id
      JOIN sales s ON si.sale_id = s.sale_id
      WHERE s.sale_status = 'completed'
    `;
    const params = [];
    if (start) { query += ' AND DATE(s.created_at) >= ?'; params.push(start); }
    if (end)   { query += ' AND DATE(s.created_at) <= ?'; params.push(end); }
    query += ' GROUP BY p.product_id ORDER BY revenue DESC LIMIT ?';
    params.push(parseInt(limit));
    const [rows] = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/reports/inventory
const inventoryReport = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT p.product_id, p.product_name, p.barcode, p.quantity, p.reorder_level,
             p.price, p.cost_price, (p.quantity * p.cost_price) AS stock_value,
             c.name AS category, s.name AS supplier,
             (p.quantity <= p.reorder_level) AS is_low_stock
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.category_id
      LEFT JOIN suppliers s ON p.supplier_id = s.supplier_id
      WHERE p.is_active = TRUE ORDER BY is_low_stock DESC, p.product_name
    `);
    const [totals] = await pool.query(`
      SELECT COUNT(*) AS total_products, SUM(quantity * cost_price) AS total_stock_value,
             SUM(quantity <= reorder_level) AS low_stock_count
      FROM products WHERE is_active=TRUE`);
    res.json({ success: true, data: rows, totals: totals[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/reports/cashier?user_id=&start=&end=
const cashierReport = async (req, res) => {
  try {
    const { user_id, start, end } = req.query;
    let query = `
      SELECT u.user_id, u.full_name, COUNT(s.sale_id) AS transactions,
             SUM(s.total_amount) AS revenue, AVG(s.total_amount) AS avg_sale
      FROM sales s JOIN users u ON s.user_id=u.user_id
      WHERE s.sale_status='completed'
    `;
    const params = [];
    if (user_id) { query += ' AND s.user_id=?'; params.push(user_id); }
    if (start)   { query += ' AND DATE(s.created_at)>=?'; params.push(start); }
    if (end)     { query += ' AND DATE(s.created_at)<=?'; params.push(end); }
    query += ' GROUP BY s.user_id ORDER BY revenue DESC';
    const [rows] = await pool.query(query, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET /api/reports/dashboard - Quick stats for admin dashboard
const dashboardStats = async (req, res) => {
  try {
    const today = new Date().toISOString().slice(0,10);
    const [todaySales] = await pool.query(
      "SELECT COUNT(*) AS count, COALESCE(SUM(total_amount),0) AS revenue FROM sales WHERE DATE(created_at)=? AND sale_status='completed'", [today]);
    const [lowStock] = await pool.query("SELECT COUNT(*) AS count FROM products WHERE is_active=TRUE AND quantity <= reorder_level");
    const [totalProducts] = await pool.query("SELECT COUNT(*) AS count FROM products WHERE is_active=TRUE");
    const [totalCustomers] = await pool.query("SELECT COUNT(*) AS count FROM customers");
    const [recentSales] = await pool.query(`
      SELECT s.transaction_no, s.total_amount, s.payment_method, s.created_at, u.full_name AS cashier
      FROM sales s JOIN users u ON s.user_id=u.user_id
      WHERE s.sale_status='completed' ORDER BY s.created_at DESC LIMIT 5`);
    const [monthlyRevenue] = await pool.query(`
      SELECT DATE_FORMAT(created_at,'%Y-%m') AS month, SUM(total_amount) AS revenue
      FROM sales WHERE sale_status='completed' AND created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
      GROUP BY DATE_FORMAT(created_at,'%Y-%m') ORDER BY month ASC`);
    res.json({
      success: true,
      data: {
        today_sales: todaySales[0],
        low_stock_count: lowStock[0].count,
        total_products: totalProducts[0].count,
        total_customers: totalCustomers[0].count,
        recent_sales: recentSales,
        monthly_revenue: monthlyRevenue
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { dailySalesReport, weeklySalesReport, productSalesReport, inventoryReport, cashierReport, dashboardStats };
