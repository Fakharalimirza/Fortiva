-- Phase 14 — database-backed users & roles (RBAC).
-- Apply with: mysql -u root fortiva < db/migrations/phase14-users.sql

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
  CONSTRAINT chk_users_role CHECK (
    role IN ('super_admin', 'admin', 'accounts', 'customer_service', 'viewer')
  ),
  CONSTRAINT chk_users_status CHECK (status IN ('invited', 'active', 'disabled'))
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
  CONSTRAINT chk_user_tokens_purpose CHECK (purpose IN ('activate', 'reset'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
