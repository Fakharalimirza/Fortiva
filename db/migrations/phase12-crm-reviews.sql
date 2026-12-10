-- Phase 12 — CRM leads + customer feedback/reviews.
-- Apply with: mysql -u root fortiva < db/migrations/phase12-crm-reviews.sql

ALTER TABLE internal_leads
  ADD COLUMN status VARCHAR(16) NOT NULL DEFAULT 'new',
  ADD COLUMN assigned_to VARCHAR(255) NULL,
  ADD COLUMN priority VARCHAR(8) NOT NULL DEFAULT 'normal',
  ADD COLUMN phone VARCHAR(64) NULL,
  ADD COLUMN converted_at DATETIME(3) NULL,
  ADD COLUMN version INT NOT NULL DEFAULT 1;

UPDATE internal_leads
  SET status = 'converted', converted_at = created_at
  WHERE converted_customer_id IS NOT NULL AND status = 'new';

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
