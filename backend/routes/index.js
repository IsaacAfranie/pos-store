const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth');

// Controllers
const authCtrl      = require('../controllers/authController');
const productCtrl   = require('../controllers/productController');
const inventoryCtrl = require('../controllers/inventoryController');
const salesCtrl     = require('../controllers/salesController');
const customerCtrl  = require('../controllers/customerController');
const reportCtrl    = require('../controllers/reportController');
const receiptCtrl   = require('../controllers/receiptController');
const discountCtrl  = require('../controllers/discountController');
const paystackCtrl  = require('../controllers/paystackController');

// ── AUTH ──────────────────────────────────────────────────────────────────────
router.post('/auth/login', authCtrl.login);
router.get ('/auth/me',                       authenticate, authCtrl.getMe);
router.get ('/auth/users',                    authenticate, authorize('admin','manager'), authCtrl.getUsers);
router.post('/auth/register',                 authenticate, authorize('admin'), authCtrl.register);
router.put ('/auth/users/:id',                authenticate, authorize('admin'), authCtrl.updateUser);

// ── PRODUCTS ──────────────────────────────────────────────────────────────────
router.get ('/products',                      authenticate, productCtrl.getProducts);
router.get ('/products/categories',           authenticate, productCtrl.getCategories);
router.post('/products/categories',           authenticate, authorize('admin','manager'), productCtrl.createCategory);
router.get ('/products/barcode/:barcode',     authenticate, productCtrl.getByBarcode);
router.get ('/products/:id',                  authenticate, productCtrl.getProduct);
router.post('/products',                      authenticate, authorize('admin','manager'), productCtrl.createProduct);
router.put ('/products/:id',                  authenticate, authorize('admin','manager'), productCtrl.updateProduct);
router.delete('/products/:id',               authenticate, authorize('admin'), productCtrl.deleteProduct);

// ── INVENTORY ─────────────────────────────────────────────────────────────────
router.get ('/inventory',                     authenticate, inventoryCtrl.getInventory);
router.get ('/inventory/low-stock',           authenticate, inventoryCtrl.getLowStock);
router.get ('/inventory/adjustments',         authenticate, inventoryCtrl.getAdjustments);
router.post('/inventory/adjust',              authenticate, authorize('admin','manager'), inventoryCtrl.adjustInventory);
router.get ('/inventory/suppliers',           authenticate, inventoryCtrl.getSuppliers);
router.post('/inventory/suppliers',           authenticate, authorize('admin','manager'), inventoryCtrl.createSupplier);

// ── SALES ─────────────────────────────────────────────────────────────────────
router.post('/sales',                         authenticate, salesCtrl.createSale);
router.get ('/sales',                         authenticate, salesCtrl.getSales);
router.get ('/sales/:id',                     authenticate, salesCtrl.getSale);
router.put ('/sales/:id/void',               authenticate, authorize('admin','manager'), salesCtrl.voidSale);

// ── CUSTOMERS ─────────────────────────────────────────────────────────────────
router.get ('/customers',                     authenticate, customerCtrl.getCustomers);
router.get ('/customers/:id',                 authenticate, customerCtrl.getCustomer);
router.post('/customers',                     authenticate, customerCtrl.createCustomer);
router.put ('/customers/:id',                 authenticate, customerCtrl.updateCustomer);
router.delete('/customers/:id',              authenticate, authorize('admin'), customerCtrl.deleteCustomer);

// ── REPORTS ───────────────────────────────────────────────────────────────────
router.get('/reports/dashboard',              authenticate, authorize('admin','manager'), reportCtrl.dashboardStats);
router.get('/reports/daily',                  authenticate, authorize('admin','manager'), reportCtrl.dailySalesReport);
router.get('/reports/weekly',                 authenticate, authorize('admin','manager'), reportCtrl.weeklySalesReport);
router.get('/reports/products',               authenticate, authorize('admin','manager'), reportCtrl.productSalesReport);
router.get('/reports/inventory',              authenticate, authorize('admin','manager'), reportCtrl.inventoryReport);
router.get('/reports/cashier',                authenticate, authorize('admin','manager'), reportCtrl.cashierReport);

// ── DISCOUNTS ─────────────────────────────────────────────────
router.get   ('/discounts',        authenticate, discountCtrl.getDiscounts);
router.post  ('/discounts',        authenticate, authorize('admin','manager'), discountCtrl.createDiscount);
router.put   ('/discounts/:id',    authenticate, authorize('admin','manager'), discountCtrl.updateDiscount);
router.delete('/discounts/:id',    authenticate, authorize('admin'), discountCtrl.deleteDiscount);

// ── RECEIPTS ──────────────────────────────────────────────────────────────────
router.get('/receipts/:sale_id',              authenticate, receiptCtrl.getReceipt);

// ── PAYMENTS (Paystack) ───────────────────────────────────────────────────────
// Webhook: no auth (Paystack calls this directly — uses signature verification)
router.post('/payments/webhook',              paystackCtrl.webhook);

// All other payment routes require authentication
router.post('/payments/initialize',           authenticate, paystackCtrl.initializePayment);
router.post('/payments/mobile-money/charge',  authenticate, paystackCtrl.chargeMobileMoney);
router.post('/payments/mobile-money/otp',     authenticate, paystackCtrl.submitOTP);
router.get ('/payments/verify/:reference',    authenticate, paystackCtrl.verifyPayment);
router.post('/payments/cash',                 authenticate, paystackCtrl.recordCashPayment);
router.get ('/payments/history',              authenticate, authorize('admin','manager'), paystackCtrl.getPaymentHistory);

module.exports = router;
