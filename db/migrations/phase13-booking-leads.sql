-- Phase 13 — booking submissions land as leads first (nothing direct).
-- Booking details are stored on the lead so converting the lead to a
-- customer can auto-create the service request from them.
-- Apply with: mysql -u root fortiva < db/migrations/phase13-booking-leads.sql

ALTER TABLE internal_leads
  ADD COLUMN sub_service_label VARCHAR(255) NULL,
  ADD COLUMN contact_method VARCHAR(16) NULL;
