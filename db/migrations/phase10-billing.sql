-- Phase 10 — dynamic site settings + billing lifecycle (quotations, invoices,
-- payments, credit notes). Apply with:
--   mysql -u root fortiva < db/migrations/phase10-billing.sql

-- ---------------------------------------------------------------------------
-- Settings (one row per section/key; sections mirror the admin settings tabs)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS internal_settings (
  section VARCHAR(32) NOT NULL,
  setting_key VARCHAR(64) NOT NULL,
  setting_value TEXT NULL,
  updated_by VARCHAR(255) NULL,
  updated_at DATETIME(3) NOT NULL,
  PRIMARY KEY (section, setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Uploaded brand assets (logo / site icon / letterhead). Bytes live privately
-- under INTERNAL_UPLOAD_DIR and are served by the public asset route.
CREATE TABLE IF NOT EXISTS internal_site_assets (
  kind VARCHAR(16) NOT NULL PRIMARY KEY,
  original_name VARCHAR(255) NOT NULL,
  stored_name CHAR(36) NOT NULL,
  mime_type VARCHAR(128) NOT NULL,
  size_bytes BIGINT NOT NULL,
  sha256 CHAR(64) NOT NULL,
  updated_by VARCHAR(255) NOT NULL,
  updated_at DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------------
-- Customer billing profile
-- ---------------------------------------------------------------------------
ALTER TABLE internal_customers
  ADD COLUMN billing_address VARCHAR(500) NULL,
  ADD COLUMN trn VARCHAR(32) NULL,
  ADD COLUMN preferred_locale VARCHAR(5) NOT NULL DEFAULT 'en';

-- ---------------------------------------------------------------------------
-- Quotations
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS internal_quotations (
  id VARCHAR(64) PRIMARY KEY,
  number VARCHAR(32) NOT NULL UNIQUE,
  customer_id VARCHAR(64) NOT NULL,
  request_id VARCHAR(64) NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'draft',
  locale VARCHAR(5) NOT NULL DEFAULT 'en',
  currency CHAR(3) NOT NULL DEFAULT 'AED',
  issue_date DATE NOT NULL,
  valid_until DATE NOT NULL,
  sent_at DATETIME(3) NULL,
  accepted_at DATETIME(3) NULL,
  declined_at DATETIME(3) NULL,
  expired_at DATETIME(3) NULL,
  voided_at DATETIME(3) NULL,
  void_reason TEXT NULL,
  response_name VARCHAR(255) NULL,
  response_note TEXT NULL,
  revision_of_id VARCHAR(64) NULL,
  converted_invoice_id VARCHAR(64) NULL,
  customer_name VARCHAR(255) NOT NULL,
  customer_address VARCHAR(500) NULL,
  customer_trn VARCHAR(32) NULL,
  customer_email VARCHAR(255) NULL,
  customer_phone VARCHAR(64) NULL,
  seller_name VARCHAR(255) NOT NULL,
  seller_trn VARCHAR(32) NULL,
  seller_address VARCHAR(500) NULL,
  seller_email VARCHAR(255) NULL,
  seller_phone VARCHAR(64) NULL,
  notes TEXT NULL,
  terms TEXT NULL,
  lines_json LONGTEXT NOT NULL,
  subtotal_fils BIGINT NOT NULL DEFAULT 0,
  discount_fils BIGINT NOT NULL DEFAULT 0,
  vat_fils BIGINT NOT NULL DEFAULT 0,
  total_fils BIGINT NOT NULL DEFAULT 0,
  created_by VARCHAR(255) NOT NULL,
  updated_by VARCHAR(255) NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  KEY idx_quotations_customer (customer_id, created_at),
  KEY idx_quotations_request (request_id),
  KEY idx_quotations_status (status, valid_until),
  CONSTRAINT chk_quotations_status CHECK (
    status IN ('draft','sent','accepted','declined','expired','void')
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------------
-- Invoices (number is NULL until issue)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS internal_invoices (
  id VARCHAR(64) PRIMARY KEY,
  number VARCHAR(32) NULL UNIQUE,
  customer_id VARCHAR(64) NOT NULL,
  request_id VARCHAR(64) NULL,
  quotation_id VARCHAR(64) NULL UNIQUE,
  status VARCHAR(16) NOT NULL DEFAULT 'draft',
  locale VARCHAR(5) NOT NULL DEFAULT 'en',
  currency CHAR(3) NOT NULL DEFAULT 'AED',
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  supply_date DATE NOT NULL,
  sent_at DATETIME(3) NULL,
  paid_at DATETIME(3) NULL,
  voided_at DATETIME(3) NULL,
  void_reason TEXT NULL,
  customer_name VARCHAR(255) NOT NULL,
  customer_address VARCHAR(500) NULL,
  customer_trn VARCHAR(32) NULL,
  customer_email VARCHAR(255) NULL,
  customer_phone VARCHAR(64) NULL,
  seller_name VARCHAR(255) NOT NULL,
  seller_trn VARCHAR(32) NULL,
  seller_address VARCHAR(500) NULL,
  seller_email VARCHAR(255) NULL,
  seller_phone VARCHAR(64) NULL,
  notes TEXT NULL,
  terms TEXT NULL,
  lines_json LONGTEXT NOT NULL,
  subtotal_fils BIGINT NOT NULL DEFAULT 0,
  discount_fils BIGINT NOT NULL DEFAULT 0,
  vat_fils BIGINT NOT NULL DEFAULT 0,
  total_fils BIGINT NOT NULL DEFAULT 0,
  created_by VARCHAR(255) NOT NULL,
  updated_by VARCHAR(255) NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  KEY idx_invoices_customer (customer_id, created_at),
  KEY idx_invoices_request (request_id),
  KEY idx_invoices_status (status, due_date),
  CONSTRAINT chk_invoices_status CHECK (status IN ('draft','issued','paid','void'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------------
-- Payments and credit notes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS internal_billing_payments (
  id VARCHAR(64) PRIMARY KEY,
  receipt_no VARCHAR(32) NOT NULL UNIQUE,
  invoice_id VARCHAR(64) NOT NULL,
  amount_fils BIGINT NOT NULL,
  method VARCHAR(16) NOT NULL,
  reference VARCHAR(255) NULL,
  paid_at DATE NOT NULL,
  notes TEXT NULL,
  recorded_by VARCHAR(255) NOT NULL,
  voided_at DATETIME(3) NULL,
  voided_by VARCHAR(255) NULL,
  void_reason TEXT NULL,
  created_at DATETIME(3) NOT NULL,
  KEY idx_payments_invoice (invoice_id, paid_at),
  CONSTRAINT chk_payments_method CHECK (
    method IN ('cash','bank_transfer','card','cheque','other')
  ),
  CONSTRAINT chk_payments_amount CHECK (amount_fils > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS internal_credit_notes (
  id VARCHAR(64) PRIMARY KEY,
  number VARCHAR(32) NOT NULL UNIQUE,
  invoice_id VARCHAR(64) NOT NULL,
  customer_id VARCHAR(64) NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'issued',
  locale VARCHAR(5) NOT NULL DEFAULT 'en',
  issue_date DATE NOT NULL,
  reason TEXT NOT NULL,
  description VARCHAR(500) NOT NULL,
  vat_rate_bp INT NOT NULL DEFAULT 500,
  net_fils BIGINT NOT NULL,
  vat_fils BIGINT NOT NULL,
  total_fils BIGINT NOT NULL,
  issued_by VARCHAR(255) NOT NULL,
  voided_at DATETIME(3) NULL,
  voided_by VARCHAR(255) NULL,
  void_reason TEXT NULL,
  created_at DATETIME(3) NOT NULL,
  KEY idx_credit_notes_invoice (invoice_id, issue_date),
  CONSTRAINT chk_credit_notes_status CHECK (status IN ('issued','void'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
