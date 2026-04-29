-- =====================================================================
-- Holter ECG Analysis Software - Database Setup Script
-- =====================================================================
-- Run this script to create all required databases.
-- The tables are auto-created by Spring Boot JPA (ddl-auto: update).
-- =====================================================================

CREATE DATABASE IF NOT EXISTS holter_user_db;
CREATE DATABASE IF NOT EXISTS holter_ecg_db;
CREATE DATABASE IF NOT EXISTS holter_report_db;

-- Grant privileges (adjust user/password as needed)
-- GRANT ALL PRIVILEGES ON holter_user_db.* TO 'root'@'localhost';
-- GRANT ALL PRIVILEGES ON holter_ecg_db.* TO 'root'@'localhost';
-- GRANT ALL PRIVILEGES ON holter_report_db.* TO 'root'@'localhost';
-- FLUSH PRIVILEGES;

-- =====================================================================
-- Migration: Add patient & device metadata columns to ecg_records table
-- Run this ONLY if the table already exists (first-time: JPA auto-creates)
-- =====================================================================
USE holter_ecg_db;

ALTER TABLE ecg_records
  ADD COLUMN IF NOT EXISTS device_number      VARCHAR(100)  DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS patient_name       VARCHAR(255)  DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS patient_dob        VARCHAR(20)   DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS recording_start_time DATETIME   DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS recording_end_time   DATETIME   DEFAULT NULL;

-- =====================================================================
-- Useful diagnostic queries
-- =====================================================================
-- Check ECG records:
--   SELECT id, patient_name, device_number, duration_seconds, status FROM ecg_records;
-- Check reports:
--   SELECT * FROM reports;
