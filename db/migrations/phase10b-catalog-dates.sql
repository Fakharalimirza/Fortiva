-- Phase 10b — service catalog (reusable lines for quotations/invoices) +
-- optional invoice due/supply dates. Apply with:
--   mysql -u root fortiva < db/migrations/phase10b-catalog-dates.sql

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

-- Due/supply dates are optional (blank by default in the builders).
ALTER TABLE internal_invoices MODIFY due_date DATE NULL;
ALTER TABLE internal_invoices MODIFY supply_date DATE NULL;
