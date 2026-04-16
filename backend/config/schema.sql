-- ============================================================
--  POS SYSTEM DATABASE SCHEMA
--  MySQL | All 8 modules covered
-- ============================================================

CREATE DATABASE IF NOT EXISTS pos_system;
USE pos_system;

-- -----------------------------------------------------------
-- USERS (Authentication & Role Management)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    user_id       INT AUTO_INCREMENT PRIMARY KEY,
    username      VARCHAR(50) UNIQUE NOT NULL,
    full_name     VARCHAR(100) NOT NULL,
    email         VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role          ENUM('admin','manager','cashier') NOT NULL DEFAULT 'cashier',
    is_active     BOOLEAN DEFAULT TRUE,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- -----------------------------------------------------------
-- CATEGORIES (Product Management)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
    category_id   INT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    description   TEXT,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- -----------------------------------------------------------
-- SUPPLIERS (Inventory Management)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS suppliers (
    supplier_id   INT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    contact_name  VARCHAR(100),
    phone         VARCHAR(20),
    email         VARCHAR(100),
    address       TEXT,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- -----------------------------------------------------------
-- PRODUCTS (Product Management)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
    product_id    INT AUTO_INCREMENT PRIMARY KEY,
    product_name  VARCHAR(150) NOT NULL,
    category_id   INT,
    supplier_id   INT,
    price         DECIMAL(10,2) NOT NULL,
    cost_price    DECIMAL(10,2) DEFAULT 0.00,
    quantity      INT NOT NULL DEFAULT 0,
    reorder_level INT DEFAULT 10,
    barcode       VARCHAR(100) UNIQUE,
    description   TEXT,
    image_url     VARCHAR(255),
    is_active     BOOLEAN DEFAULT TRUE,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE SET NULL,
    FOREIGN KEY (supplier_id) REFERENCES suppliers(supplier_id) ON DELETE SET NULL
);

-- -----------------------------------------------------------
-- CUSTOMERS (Customer Management)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
    customer_id   INT AUTO_INCREMENT PRIMARY KEY,
    full_name     VARCHAR(100) NOT NULL,
    phone         VARCHAR(20) UNIQUE,
    email         VARCHAR(100),
    address       TEXT,
    loyalty_points INT DEFAULT 0,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- -----------------------------------------------------------
-- DISCOUNTS (Sales Processing)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS discounts (
    discount_id   INT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(100) NOT NULL,
    type          ENUM('percentage','fixed') NOT NULL,
    value         DECIMAL(10,2) NOT NULL,
    is_active     BOOLEAN DEFAULT TRUE,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- -----------------------------------------------------------
-- SALES (Sales Processing)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS sales (
    sale_id        INT AUTO_INCREMENT PRIMARY KEY,
    transaction_no VARCHAR(50) UNIQUE NOT NULL,
    user_id        INT NOT NULL,
    customer_id    INT,
    subtotal       DECIMAL(10,2) NOT NULL,
    discount_id    INT,
    discount_amount DECIMAL(10,2) DEFAULT 0.00,
    tax_rate       DECIMAL(5,2) DEFAULT 0.00,
    tax_amount     DECIMAL(10,2) DEFAULT 0.00,
    total_amount   DECIMAL(10,2) NOT NULL,
    payment_method ENUM('cash','mobile_money','credit_card','debit_card','split') NOT NULL,
    sale_status    ENUM('completed','refunded','void') DEFAULT 'completed',
    notes          TEXT,
    created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id),
    FOREIGN KEY (customer_id) REFERENCES customers(customer_id) ON DELETE SET NULL,
    FOREIGN KEY (discount_id) REFERENCES discounts(discount_id) ON DELETE SET NULL
);

-- -----------------------------------------------------------
-- SALES ITEMS (Sales Processing)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS sale_items (
    sale_item_id  INT AUTO_INCREMENT PRIMARY KEY,
    sale_id       INT NOT NULL,
    product_id    INT NOT NULL,
    quantity      INT NOT NULL,
    unit_price    DECIMAL(10,2) NOT NULL,
    subtotal      DECIMAL(10,2) NOT NULL,
    FOREIGN KEY (sale_id) REFERENCES sales(sale_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(product_id)
);

-- -----------------------------------------------------------
-- PAYMENTS (Payment Processing)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
    payment_id    INT AUTO_INCREMENT PRIMARY KEY,
    sale_id       INT NOT NULL,
    method        ENUM('cash','mobile_money','credit_card','debit_card') NOT NULL,
    amount        DECIMAL(10,2) NOT NULL,
    reference_no  VARCHAR(100),
    status        ENUM('confirmed','pending','failed') DEFAULT 'confirmed',
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sale_id) REFERENCES sales(sale_id) ON DELETE CASCADE
);

-- -----------------------------------------------------------
-- INVENTORY ADJUSTMENTS (Inventory Management)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_adjustments (
    adjustment_id INT AUTO_INCREMENT PRIMARY KEY,
    product_id    INT NOT NULL,
    user_id       INT NOT NULL,
    adjustment_type ENUM('restock','damage','correction','return') NOT NULL,
    quantity_change INT NOT NULL,
    previous_qty  INT NOT NULL,
    new_qty       INT NOT NULL,
    notes         TEXT,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products(product_id),
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

-- -----------------------------------------------------------
-- TRANSACTION LOGS (Security)
-- -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS transaction_logs (
    log_id        INT AUTO_INCREMENT PRIMARY KEY,
    user_id       INT,
    action        VARCHAR(100) NOT NULL,
    module        VARCHAR(50),
    details       TEXT,
    ip_address    VARCHAR(45),
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL
);

-- -----------------------------------------------------------
-- SEED DATA
-- -----------------------------------------------------------

-- Default admin user (password: Admin@123)
INSERT INTO users (username, full_name, email, password_hash, role) VALUES
('admin', 'System Administrator', 'admin@posystem.com',
 '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin');

-- Default categories
INSERT INTO categories (name, description) VALUES
('Electronics', 'Electronic gadgets and accessories'),
('Food & Beverage', 'Consumable food and drink items'),
('Clothing', 'Apparel and fashion items'),
('Stationery', 'Office and school supplies'),
('Health & Beauty', 'Personal care and health products');

-- Default discount
INSERT INTO discounts (name, type, value) VALUES
('No Discount', 'percentage', 0),
('5% Off', 'percentage', 5),
('10% Off', 'percentage', 10),
('GHS 5 Off', 'fixed', 5);
