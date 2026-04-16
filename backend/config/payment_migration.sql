-- ============================================================
--  PAYSTACK PAYMENT INTEGRATION — Migration
--  Run this against your existing pos_system database
-- ============================================================

USE pos_system;

-- ── 1. Add payment_status + reference to sales table ────────
ALTER TABLE sales
  ADD COLUMN IF NOT EXISTS payment_status    ENUM('unpaid','paid','refunded') DEFAULT 'unpaid' AFTER sale_status,
  ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(100) NULL AFTER payment_status;

-- ── 2. Full payment_transactions audit table ─────────────────
CREATE TABLE IF NOT EXISTS payment_transactions (
    txn_id           INT AUTO_INCREMENT PRIMARY KEY,
    sale_id          INT NOT NULL,
    reference        VARCHAR(100) UNIQUE NOT NULL,
    gateway          ENUM('paystack','cash','manual') NOT NULL DEFAULT 'paystack',
    method           ENUM('card','mobile_money','bank_transfer','ussd','cash') NOT NULL,
    provider         VARCHAR(50) NULL COMMENT 'MTN Mobile Money / Vodafone Cash / AirtelTigo',
    amount           DECIMAL(10,2) NOT NULL,
    currency         VARCHAR(10) DEFAULT 'GHS',
    status           ENUM('pending','success','failed','abandoned') DEFAULT 'pending',
    gateway_response JSON NULL,
    notes            TEXT NULL,
    initiated_by     INT NULL COMMENT 'user_id of cashier',
    paid_at          TIMESTAMP NULL,
    created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (sale_id)      REFERENCES sales(sale_id) ON DELETE CASCADE,
    FOREIGN KEY (initiated_by) REFERENCES users(user_id) ON DELETE SET NULL,
    INDEX idx_reference (reference),
    INDEX idx_sale_id   (sale_id),
    INDEX idx_status    (status)
);

-- ── 3. Extend existing payments method enum ──────────────────
ALTER TABLE payments
  MODIFY COLUMN method ENUM(
    'cash','mobile_money','credit_card','debit_card',
    'paystack_card','paystack_momo','bank_transfer'
  ) NOT NULL;

-- ── 4. Verify migration ──────────────────────────────────────
SELECT 'Migration complete.' AS status;
SELECT TABLE_NAME, TABLE_ROWS
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'pos_system'
ORDER BY TABLE_NAME;
