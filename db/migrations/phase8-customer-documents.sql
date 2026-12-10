-- Phase 8.5 — customer documents (multi-file upload).
-- Creates the metadata table for files attached to a customer profile. The file
-- bytes are NOT stored here: they live on disk in INTERNAL_UPLOAD_DIR under a
-- server-generated UUID name (stored_name) and are served only through the
-- protected admin download route.
-- Safe to re-run (CREATE TABLE IF NOT EXISTS + a plain ALTER). Target: XAMPP MariaDB 10.11.

USE fortiva;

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
  created_at DATETIME(3) NOT NULL,
  KEY idx_documents_customer (customer_id, deleted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Databases that ran the first version of this migration have a whole-second
-- column; files of one upload then share a timestamp and sort arbitrarily.
ALTER TABLE internal_customer_documents
  MODIFY COLUMN created_at DATETIME(3) NOT NULL;
