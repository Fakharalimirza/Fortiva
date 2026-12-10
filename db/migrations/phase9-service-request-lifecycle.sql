-- Phase 9 — service-request lifecycle, internal notes, comments and customer actions.
-- Adds the editable staff scratchpad + optimistic version to requests, the
-- append-only comment thread (internal vs customer-visible) and the metadata for
-- files a customer uploads in answer to an action request. File bytes still live
-- on disk in INTERNAL_UPLOAD_DIR under a server-generated UUID name and are
-- served only through the protected admin download route.
-- Safe to re-run (IF NOT EXISTS / MODIFY). Target: XAMPP MariaDB 10.11.

USE fortiva;

ALTER TABLE internal_service_requests
  ADD COLUMN IF NOT EXISTS internal_notes TEXT NULL,
  ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1;

-- Millisecond precision: several writes can land in the same second and the
-- public "Last update" / thread ordering must move reliably.
ALTER TABLE internal_service_requests
  MODIFY COLUMN updated_at DATETIME(3) NOT NULL;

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
