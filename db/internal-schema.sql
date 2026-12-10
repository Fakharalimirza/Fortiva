-- Fortiva internal management system — database schema
-- Backing store for the internal dashboard (Phase 6 / XAMPP MySQL).
-- Target database: fortiva (local XAMPP MySQL: 127.0.0.1:3306, user root, empty password)

CREATE DATABASE IF NOT EXISTS fortiva CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE fortiva;

CREATE TABLE IF NOT EXISTS internal_customers (
  id VARCHAR(64) PRIMARY KEY,
  customer_no VARCHAR(16) NOT NULL,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(64) NOT NULL,
  phone_normalized VARCHAR(64) NOT NULL,
  email VARCHAR(255) NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'active',
  source VARCHAR(32) NOT NULL DEFAULT 'booking',
  notes TEXT NULL,
  billing_address VARCHAR(500) NULL,
  trn VARCHAR(32) NULL,
  preferred_locale VARCHAR(5) NOT NULL DEFAULT 'en',
  created_by VARCHAR(255) NULL,
  updated_by VARCHAR(255) NULL,
  merged_into_id VARCHAR(64) NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  UNIQUE KEY uq_customers_no (customer_no),
  KEY idx_customers_phone_normalized (phone_normalized),
  KEY idx_customers_status (status),
  CONSTRAINT chk_customers_status CHECK (status IN ('active', 'inactive', 'archived'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS internal_service_requests (
  id VARCHAR(64) PRIMARY KEY,
  reference VARCHAR(64) NOT NULL UNIQUE,
  customer_id VARCHAR(64) NOT NULL,
  customer_name VARCHAR(255) NOT NULL,
  service VARCHAR(255) NOT NULL,
  status VARCHAR(64) NOT NULL,
  stage VARCHAR(64) NOT NULL,
  description TEXT NULL,
  internal_notes TEXT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL,
  updated_at DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS internal_leads (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  source VARCHAR(64) NOT NULL,
  converted_customer_id VARCHAR(64) NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'new',
  assigned_to VARCHAR(255) NULL,
  priority VARCHAR(8) NOT NULL DEFAULT 'normal',
  phone VARCHAR(64) NULL,
  converted_at DATETIME(3) NULL,
  sub_service_label VARCHAR(255) NULL,
  contact_method VARCHAR(16) NULL,
  version INT NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS internal_counters (
  counter_key VARCHAR(32) PRIMARY KEY,
  counter_value INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Phase 8: who did what, when. Written by the service layer for every
-- customer mutation; shown as the activity timeline on the detail page.
CREATE TABLE IF NOT EXISTS internal_audit_log (
  id VARCHAR(64) PRIMARY KEY,
  entity_type VARCHAR(32) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  action VARCHAR(32) NOT NULL,
  actor VARCHAR(255) NOT NULL,
  detail TEXT NULL,
  created_at DATETIME NOT NULL,
  KEY idx_audit_entity (entity_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Phase 8.5: files attached to a customer profile. Metadata only — the bytes
-- live on disk (INTERNAL_UPLOAD_DIR) under the opaque name in stored_name, and
-- are served only through the protected admin download route.
-- Soft delete only: deleted_at / deleted_by; there is no hard DELETE path.
CREATE TABLE IF NOT EXISTS internal_customer_documents (
  id VARCHAR(64) PRIMARY KEY,
  customer_id VARCHAR(64) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name CHAR(36) NOT NULL,
  mime_type VARCHAR(128) NOT NULL,
  size_bytes BIGINT NOT NULL,
  sha256 CHAR(64) NOT NULL,
  uploaded_by VARCHAR(255) NOT NULL,
  deleted_at DATETIME NULL,
  deleted_by VARCHAR(255) NULL,
  -- DATETIME(3): several files of one upload land in the same second; the
  -- milliseconds keep them in the order they were attached.
  created_at DATETIME(3) NOT NULL,
  KEY idx_documents_customer (customer_id, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Phase 9: append-only comment / action thread on a service request.
-- Visibility `internal` is staff-only; `customer` is shown on /track after the
-- phone check. Replies and uploads are customer-authored rows. Soft delete only.
CREATE TABLE IF NOT EXISTS internal_service_request_comments (
  id VARCHAR(64) PRIMARY KEY,
  request_id VARCHAR(64) NOT NULL,
  body TEXT NOT NULL,
  visibility VARCHAR(16) NOT NULL,
  author_type VARCHAR(16) NOT NULL,
  author VARCHAR(255) NOT NULL,
  requires_action VARCHAR(16) NULL,
  action_status VARCHAR(16) NULL,
  action_completed_at DATETIME(3) NULL,
  action_completed_by VARCHAR(16) NULL,
  reply_to_id VARCHAR(64) NULL,
  created_at DATETIME(3) NOT NULL,
  deleted_at DATETIME NULL,
  deleted_by VARCHAR(255) NULL,
  KEY idx_comments_request (request_id, created_at),
  KEY idx_comments_action (request_id, action_status),
  CONSTRAINT chk_comments_visibility CHECK (visibility IN ('internal', 'customer')),
  CONSTRAINT chk_comments_author CHECK (author_type IN ('staff', 'customer')),
  CONSTRAINT chk_comments_action CHECK (requires_action IS NULL OR requires_action IN ('reply', 'upload')),
  CONSTRAINT chk_comments_action_status CHECK (
    action_status IS NULL OR action_status IN ('pending', 'completed', 'cancelled')
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Phase 9: files a customer uploads in answer to an upload action. Metadata only
-- — the bytes live on disk under stored_name (same storage as documents).
CREATE TABLE IF NOT EXISTS internal_service_request_files (
  id VARCHAR(64) PRIMARY KEY,
  request_id VARCHAR(64) NOT NULL,
  comment_id VARCHAR(64) NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name CHAR(36) NOT NULL,
  mime_type VARCHAR(128) NOT NULL,
  size_bytes BIGINT NOT NULL,
  sha256 CHAR(64) NOT NULL,
  uploaded_by VARCHAR(255) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  deleted_at DATETIME NULL,
  deleted_by VARCHAR(255) NULL,
  KEY idx_request_files (request_id, created_at),
  KEY idx_request_files_comment (comment_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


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
  due_date DATE NULL,
  supply_date DATE NULL,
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

-- Phase 10b: service catalog (categories + reusable items)
CREATE TABLE IF NOT EXISTS internal_service_categories (
  id VARCHAR(64) PRIMARY KEY,
  name_en VARCHAR(255) NOT NULL,
  name_ar VARCHAR(255) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS internal_service_catalog_items (
  id VARCHAR(64) PRIMARY KEY,
  category_id VARCHAR(64) NOT NULL,
  description_en VARCHAR(500) NOT NULL,
  description_ar VARCHAR(500) NULL,
  default_price_fils BIGINT NOT NULL DEFAULT 0,
  vat_rate_bp INT NOT NULL DEFAULT 500,
  created_by VARCHAR(255) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  KEY idx_catalog_items_category (category_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Phase 12: CRM lead notes + customer reviews
CREATE TABLE IF NOT EXISTS internal_lead_notes (
  id VARCHAR(64) PRIMARY KEY,
  lead_id VARCHAR(64) NOT NULL,
  body TEXT NOT NULL,
  author VARCHAR(255) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  KEY idx_lead_notes (lead_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS internal_reviews (
  id VARCHAR(64) PRIMARY KEY,
  customer_id VARCHAR(64) NOT NULL,
  request_id VARCHAR(64) NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'invited',
  rating INT NULL,
  comment TEXT NULL,
  would_recommend TINYINT(1) NULL,
  invited_by VARCHAR(255) NOT NULL,
  invited_at DATETIME(3) NOT NULL,
  submitted_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL,
  KEY idx_reviews_customer (customer_id, created_at),
  KEY idx_reviews_request (request_id),
  CONSTRAINT chk_reviews_status CHECK (status IN ('invited', 'submitted')),
  CONSTRAINT chk_reviews_rating CHECK (rating IS NULL OR rating BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Phase 14: users & RBAC
CREATE TABLE IF NOT EXISTS internal_users (
  id VARCHAR(64) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'customer_service',
  status VARCHAR(16) NOT NULL DEFAULT 'invited',
  password_hash TEXT NULL,
  must_change_password TINYINT(1) NOT NULL DEFAULT 0,
  session_version INT NOT NULL DEFAULT 1,
  last_login_at DATETIME(3) NULL,
  created_by VARCHAR(255) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  KEY idx_users_role (role, status),
  CONSTRAINT chk_users_role CHECK (role IN ('super_admin','admin','accounts','customer_service','viewer')),
  CONSTRAINT chk_users_status CHECK (status IN ('invited','active','disabled'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS internal_user_tokens (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  purpose VARCHAR(16) NOT NULL,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at DATETIME(3) NOT NULL,
  used_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL,
  KEY idx_user_tokens_user (user_id, purpose),
  CONSTRAINT chk_user_tokens_purpose CHECK (purpose IN ('activate','reset'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
