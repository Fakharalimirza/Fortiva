-- Phase 8 — customer numbers, lifecycle status, audit log.
-- One-shot migration for databases created BEFORE Phase 8 (fresh installs
-- only need db/internal-schema.sql). Every statement is guarded so re-running
-- is harmless. Target: local XAMPP MariaDB 10.11 / fortiva database.

USE fortiva;

-- ---------------------------------------------------------------------------
-- 1. New columns
-- ---------------------------------------------------------------------------
ALTER TABLE internal_customers
  ADD COLUMN IF NOT EXISTS customer_no VARCHAR(16) NULL,
  ADD COLUMN IF NOT EXISTS phone_normalized VARCHAR(64) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS source VARCHAR(32) NOT NULL DEFAULT 'booking',
  ADD COLUMN IF NOT EXISTS notes TEXT NULL,
  ADD COLUMN IF NOT EXISTS created_by VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS updated_by VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS merged_into_id VARCHAR(64) NULL,
  ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1;

ALTER TABLE internal_leads
  ADD COLUMN IF NOT EXISTS converted_customer_id VARCHAR(64) NULL;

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

-- ---------------------------------------------------------------------------
-- 2. Backfill phone_normalized (same rules as src/lib/normalize.ts, best effort)
--    <c> = phone with separators stripped.
-- ---------------------------------------------------------------------------
UPDATE internal_customers
SET phone_normalized = CONCAT('+', CASE
    WHEN REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), ' ', ''), '-', ''), '(', ''), ')', '') LIKE '00%'
      THEN SUBSTRING(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), ' ', ''), '-', ''), '(', ''), ')', ''), 3)
    WHEN REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), ' ', ''), '-', ''), '(', ''), ')', '') LIKE '+%'
      THEN SUBSTRING(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), ' ', ''), '-', ''), '(', ''), ')', ''), 2)
    WHEN REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), ' ', ''), '-', ''), '(', ''), ')', '') LIKE '0%'
      THEN CONCAT('971', SUBSTRING(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), ' ', ''), '-', ''), '(', ''), ')', ''), 2))
    WHEN REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), ' ', ''), '-', ''), '(', ''), ')', '') LIKE '5%'
      AND CHAR_LENGTH(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), ' ', ''), '-', ''), '(', ''), ')', '')) = 9
      THEN CONCAT('971', REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), ' ', ''), '-', ''), '(', ''), ')', ''))
    ELSE REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), ' ', ''), '-', ''), '(', ''), ')', '')
  END)
WHERE phone_normalized = '';

-- ---------------------------------------------------------------------------
-- 3. Backfill customer_no — CUS-<year>-<6 digits>, one sequence per year,
--    oldest row first (gaps are acceptable by design).
-- ---------------------------------------------------------------------------
UPDATE internal_customers c
JOIN (
  SELECT id,
         CONCAT('CUS-', YEAR(created_at), '-',
                LPAD(ROW_NUMBER() OVER (PARTITION BY YEAR(created_at) ORDER BY created_at, id), 6, '0')) AS no
  FROM internal_customers
) ranked ON ranked.id = c.id
SET c.customer_no = ranked.no
WHERE c.customer_no IS NULL OR c.customer_no = '';

-- ---------------------------------------------------------------------------
-- 4. Constraints that could only be added after the backfill
-- ---------------------------------------------------------------------------
ALTER TABLE internal_customers
  MODIFY COLUMN customer_no VARCHAR(16) NOT NULL,
  ADD UNIQUE KEY IF NOT EXISTS uq_customers_no (customer_no);

ALTER TABLE internal_customers
  ADD KEY IF NOT EXISTS idx_customers_phone_normalized (phone_normalized),
  ADD KEY IF NOT EXISTS idx_customers_status (status);

-- Note: no unique constraint on phone or email — shared numbers/emails are a
-- confirmed business rule; the admin warns about duplicates, never blocks them.

-- ---------------------------------------------------------------------------
-- 5. Seed/advance the number counters from the rows that already exist, so the
--    next mint can never collide with a backfilled number. GREATEST keeps
--    re-runs harmless and never rewinds a counter.
-- ---------------------------------------------------------------------------
INSERT INTO internal_counters (counter_key, counter_value)
SELECT SUBSTRING_INDEX(customer_no, '-', 2),
       MAX(CAST(SUBSTRING_INDEX(customer_no, '-', -1) AS UNSIGNED))
  FROM internal_customers
 WHERE customer_no REGEXP '^CUS-[0-9]{4}-[0-9]+$'
 GROUP BY SUBSTRING_INDEX(customer_no, '-', 2)
ON DUPLICATE KEY UPDATE counter_value = GREATEST(counter_value, VALUES(counter_value));

INSERT INTO internal_counters (counter_key, counter_value)
SELECT SUBSTRING_INDEX(reference, '-', 2),
       MAX(CAST(SUBSTRING_INDEX(reference, '-', -1) AS UNSIGNED))
  FROM internal_service_requests
 WHERE reference REGEXP '^ISS-[0-9]{4}-[0-9]+$'
 GROUP BY SUBSTRING_INDEX(reference, '-', 2)
ON DUPLICATE KEY UPDATE counter_value = GREATEST(counter_value, VALUES(counter_value));
