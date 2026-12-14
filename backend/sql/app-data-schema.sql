-- ตารางข้อมูลของระบบ (Application Data Store) ในฐานข้อมูล trackncd บน localhost — เพิ่มเมื่อ 2026-12-14
-- ย้ายมาจาก Firestore: audit log, session การล็อกอิน, ตัวนับล็อกอิน HOSXP ผิด, กลุ่มโรค NCDGroup
-- (Firestore เหลือเก็บเฉพาะข้อมูลผู้ใช้ collection `users` — ดู docs/02-design/02-technical/technology-stack.md § 2.4)
-- รันซ้ำได้ปลอดภัย (CREATE TABLE IF NOT EXISTS) เวลาเก็บเป็น UTC (pool ตั้ง timezone "Z")
--
-- audit_log_entries เป็น append-only (NFR-05): แอปทำแค่ INSERT — แนะนำให้ user ของแอปไม่มีสิทธิ์ UPDATE/DELETE ตารางนี้
-- ไม่มีคอลัมน์ชื่อ-นามสกุลผู้ป่วยหรือเนื้อหาข้อมูลผู้ป่วย เก็บเฉพาะ HN, ผู้เข้าถึง, เวลา, ผล

CREATE TABLE IF NOT EXISTS ncd_groups (
  id          VARCHAR(50)  NOT NULL PRIMARY KEY,
  name        VARCHAR(250) NOT NULL,
  icd10_range VARCHAR(50)  NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS audit_log_entries (
  id                  BIGINT AUTO_INCREMENT PRIMARY KEY,
  patient_hn          VARCHAR(20)  NULL,
  scope               ENUM('patient','patient_list','dashboard') NOT NULL DEFAULT 'patient',
  accessed_by_user_id VARCHAR(128) NOT NULL,
  accessed_at         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  result              ENUM('success','denied') NOT NULL,
  reason              VARCHAR(500) NULL,
  INDEX idx_audit_patient (patient_hn, accessed_at),
  INDEX idx_audit_user (accessed_by_user_id, accessed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS login_sessions (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id      VARCHAR(128) NOT NULL,
  login_method ENUM('provider_id','hosxp','email_password') NOT NULL,
  logged_in_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  status       ENUM('active','ended') NOT NULL DEFAULT 'active',
  INDEX idx_sessions_user (user_id, logged_in_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS hosxp_login_attempts (
  loginname       VARCHAR(100) NOT NULL PRIMARY KEY,
  failed_attempts INT          NOT NULL DEFAULT 0,
  locked_until    DATETIME(3)  NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------------------------------------------------
-- เพิ่มเมื่อ 2026-12-14: ย้ายบัญชีผู้ใช้/การยืนยันตัวตน/ค่าตั้งค่าระบบออกจาก Firebase (Authentication + Firestore) มาที่ MySQL
-- เพื่อให้ระบบทำงานในเครือข่ายโรงพยาบาลได้โดยไม่พึ่ง Firebase (เว้นการเรียก Health ID ของกระทรวงสาธารณสุขสำหรับ Provider ID)
-- ---------------------------------------------------------------------------------------------------------------

-- บัญชีผู้ใช้ (db-spec.md § 2.1) id = UUID (บัญชีอีเมล) / hosxp_<loginname> / pid_<providerId>
-- password_hash มีเฉพาะบัญชี email/password (scrypt + salt) ไม่ส่งออกทาง API
CREATE TABLE IF NOT EXISTS users (
  id                   VARCHAR(128) NOT NULL PRIMARY KEY,
  full_name            VARCHAR(250) NOT NULL DEFAULT '',
  clinical_role        VARCHAR(250) NOT NULL DEFAULT 'ยังไม่ระบุ',
  provider_id          VARCHAR(100) NULL,
  hosxp_username       VARCHAR(100) NULL,
  account_status       ENUM('active','suspended') NOT NULL DEFAULT 'active',
  user_role            ENUM('clinician','admin') NOT NULL DEFAULT 'clinician',
  email                VARCHAR(254) NULL,
  password_hash        VARCHAR(300) NULL,
  approval_status      ENUM('pending_approval','approved','rejected') NULL,
  rejection_reason     VARCHAR(500) NULL,
  reviewed_by_user_id  VARCHAR(128) NULL,
  reviewed_at          DATETIME(3)  NULL,
  failed_login_attempts INT         NULL,
  locked_until         DATETIME(3)  NULL,
  created_at           DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_provider (provider_id),
  UNIQUE KEY uq_users_hosxp (hosxp_username),
  INDEX idx_users_approval (approval_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- refresh token แบบทึบ (opaque) เก็บเฉพาะค่า hash (SHA-256) ใช้ได้ครั้งเดียวแล้วหมุนเป็นตัวใหม่เสมอ
CREATE TABLE IF NOT EXISTS refresh_tokens (
  token_hash CHAR(64)     NOT NULL PRIMARY KEY,
  user_id    VARCHAR(128) NOT NULL,
  expires_at DATETIME(3)  NOT NULL,
  created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_refresh_user (user_id),
  INDEX idx_refresh_exp (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- state ของ OAuth (กัน CSRF) ใช้ได้ครั้งเดียว อายุ 10 นาที
CREATE TABLE IF NOT EXISTS oauth_states (
  state      CHAR(32)    NOT NULL PRIMARY KEY,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ค่าตั้งค่าระบบจากหน้าเว็บ (เดิม Firestore settings/app) ค่าลับเข้ารหัส AES-256-GCM ที่ระดับแอปก่อนเก็บ
CREATE TABLE IF NOT EXISTS app_settings (
  setting_key   VARCHAR(100) NOT NULL PRIMARY KEY,
  setting_value TEXT         NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
