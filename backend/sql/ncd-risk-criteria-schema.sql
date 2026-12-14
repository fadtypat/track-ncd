-- ตารางเกณฑ์วิเคราะห์ความเสี่ยงโรคแทรกซ้อน NCDs (เบาหวาน/ความดัน) ในฐานข้อมูล trackncd
-- ที่มา: เอกสาร "เกณฑ์ทางคลินิกตรวจจับความเสี่ยงโรคแทรกซ้อน NCDs (เบาหวาน/ความดัน)"
--        https://claude.ai/artifact/XhbvePuqooFNZsmWPqNAg3
--
-- ทุกแถวผูกกับชุดเกณฑ์ (ncd_criteria_sets) ซึ่งมีสถานะ draft/certified — ชุดที่เป็น draft ยังไม่ผ่าน
-- การยืนยันจากทีมแพทย์ ห้ามใช้วิเคราะห์ผู้ป่วยจริง (NFR-04) ลบชุดเกณฑ์ = ลบลูกทั้งหมดตาม (CASCADE)
-- รันซ้ำได้ปลอดภัย (CREATE TABLE IF NOT EXISTS)
--
-- ช่วงตัวเลข (_from/_to) เป็นแบบครึ่งเปิด [from, to) และ NULL = ไม่จำกัดด้านนั้น
-- รหัส ICD-10 เก็บแบบ prefix ไม่มีจุด (เช่น E119 ตรงกับ prefix E11) ให้ตรงกับรูปแบบใน vn_stat

CREATE TABLE IF NOT EXISTS ncd_criteria_sets (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  code         VARCHAR(50)  NOT NULL UNIQUE,
  name         VARCHAR(250) NOT NULL,
  source_url   VARCHAR(500) NULL,
  source_note  TEXT         NULL,
  status       ENUM('draft','certified') NOT NULL DEFAULT 'draft',
  certified_by VARCHAR(128) NULL,
  certified_at DATETIME     NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ปิงปองจราจร: ผู้ป่วยได้สีที่แย่ที่สุดระหว่างความดัน (ตัวบนหรือตัวล่างตัวใดตัวหนึ่ง) กับน้ำตาล
CREATE TABLE IF NOT EXISTS ncd_traffic_light_bands (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  set_id        INT NOT NULL,
  band_code     VARCHAR(20) NOT NULL,
  name_th       VARCHAR(50) NOT NULL,
  severity_rank TINYINT NOT NULL,
  sys_from      SMALLINT NULL, sys_to   SMALLINT NULL,
  dia_from      SMALLINT NULL, dia_to   SMALLINT NULL,
  hba1c_from    DECIMAL(4,1) NULL, hba1c_to DECIMAL(4,1) NULL,
  fbs_from      SMALLINT NULL, fbs_to   SMALLINT NULL,
  bp_text       VARCHAR(100) NULL,
  hba1c_text    VARCHAR(100) NULL,
  fbs_text      VARCHAR(100) NULL,
  note          TEXT NULL,
  UNIQUE KEY uq_band (set_id, band_code),
  CONSTRAINT fk_band_set FOREIGN KEY (set_id) REFERENCES ncd_criteria_sets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ncd_control_targets (
  id                     INT AUTO_INCREMENT PRIMARY KEY,
  set_id                 INT NOT NULL,
  indicator              VARCHAR(30) NOT NULL,
  population_th          VARCHAR(100) NOT NULL,
  age_min                TINYINT NULL,
  condition_th           VARCHAR(250) NULL,
  comparator             ENUM('lt','lte') NOT NULL DEFAULT 'lt',
  target_value           DECIMAL(6,1) NOT NULL,
  target_value_secondary DECIMAL(6,1) NULL,
  unit                   VARCHAR(20) NOT NULL,
  basis_th               VARCHAR(100) NOT NULL,
  CONSTRAINT fk_target_set FOREIGN KEY (set_id) REFERENCES ncd_criteria_sets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ความเสี่ยงรายระบบ: ตรวจตาม eval_order จากน้อยไปมาก เข้าเงื่อนไขแรกที่ตรงก็จัดระดับนั้น
CREATE TABLE IF NOT EXISTS ncd_organ_risk_rules (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  set_id        INT NOT NULL,
  organ         VARCHAR(30) NOT NULL,
  organ_name_th VARCHAR(100) NOT NULL,
  risk_level    ENUM('very_high','high','moderate','low','unknown') NOT NULL,
  eval_order    TINYINT NOT NULL,
  applies_to    ENUM('all','diabetes') NOT NULL DEFAULT 'all',
  summary_th    VARCHAR(250) NULL,
  UNIQUE KEY uq_organ_rule (set_id, organ, risk_level),
  CONSTRAINT fk_organ_set FOREIGN KEY (set_id) REFERENCES ncd_criteria_sets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- เงื่อนไขย่อยของแต่ละระดับ (ข้อใดข้อหนึ่งตรงก็เข้าระดับนั้น เว้นแต่ description ระบุเป็นอย่างอื่น)
CREATE TABLE IF NOT EXISTS ncd_organ_risk_conditions (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  rule_id        INT NOT NULL,
  seq            TINYINT NOT NULL,
  description_th TEXT NOT NULL,
  metric         VARCHAR(40) NULL,
  comparator     VARCHAR(5) NULL,
  threshold      DECIMAL(8,2) NULL,
  unit           VARCHAR(20) NULL,
  duration_days  INT NULL,
  CONSTRAINT fk_organ_cond_rule FOREIGN KEY (rule_id) REFERENCES ncd_organ_risk_rules(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- นิยามภาวะแทรกซ้อน: เคยมีรหัสเหล่านี้ใน OPD/IPD อย่างน้อย 1 ครั้ง (ยกเว้นมี lookback_months)
CREATE TABLE IF NOT EXISTS ncd_complication_definitions (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  set_id          INT NOT NULL,
  code            VARCHAR(40) NOT NULL,
  name_th         VARCHAR(150) NOT NULL,
  source_type     ENUM('icd10','lab','screening') NOT NULL DEFAULT 'icd10',
  makes_black     TINYINT(1) NOT NULL,
  counted_in      VARCHAR(30) NULL,
  lookback_months SMALLINT NULL,
  codes_text      VARCHAR(100) NULL,
  note            VARCHAR(250) NULL,
  UNIQUE KEY uq_comp_def (set_id, code),
  CONSTRAINT fk_comp_set FOREIGN KEY (set_id) REFERENCES ncd_criteria_sets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ncd_complication_icd10_codes (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  definition_id INT NOT NULL,
  icd10_prefix  VARCHAR(8) NOT NULL,
  KEY idx_prefix (icd10_prefix),
  CONSTRAINT fk_comp_code_def FOREIGN KEY (definition_id) REFERENCES ncd_complication_definitions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ncd_care_gaps (
  id                   INT AUTO_INCREMENT PRIMARY KEY,
  set_id               INT NOT NULL,
  code                 VARCHAR(30) NOT NULL,
  name_th              VARCHAR(100) NOT NULL,
  missing_condition_th VARCHAR(250) NOT NULL,
  applies_to           ENUM('all','diabetes') NOT NULL,
  lookback_months      SMALLINT NULL,
  age_min              TINYINT NULL,
  points               TINYINT NOT NULL DEFAULT 1,
  UNIQUE KEY uq_care_gap (set_id, code),
  CONSTRAINT fk_gap_set FOREIGN KEY (set_id) REFERENCES ncd_criteria_sets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ค่านิยามตัวเลขของ care gap ต่อชุดเกณฑ์ (1 แถวต่อชุด) + บันทึกการยืนยันค่าเทียบ uPCR โดยแพทย์ (db-spec § 2.7)
-- เป็นส่วนหนึ่งของชุดที่แพทย์รับรอง ไม่ฝังค่าในโค้ด; ชุดที่ certified แล้วห้ามแก้ — เปลี่ยนค่า/เพิ่มบันทึกยืนยัน = ชุดใหม่ที่รับรองใหม่
-- upcr_confirmed_* เป็น NULL ทั้งก้อน = ยังไม่ยืนยัน (ระบบแสดงป้ายเตือน); ผู้ยืนยันเป็นข้อความ ไม่ผูกกับบัญชีผู้ใช้
CREATE TABLE IF NOT EXISTS ncd_care_gap_params (
  set_id                   INT PRIMARY KEY,
  lookback_months          SMALLINT NOT NULL,
  med_window_days          SMALLINT NOT NULL,
  appt_grace_days          SMALLINT NOT NULL,
  statin_age_min           TINYINT NOT NULL,
  upcr_equivalent_mg_per_g DECIMAL(7,1) NOT NULL,
  upcr_confirmed_by        VARCHAR(150) NULL,
  upcr_confirmed_at        DATETIME NULL,
  upcr_confirmed_value     DECIMAL(7,1) NULL,
  CONSTRAINT fk_gap_params_set FOREIGN KEY (set_id) REFERENCES ncd_criteria_sets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ncd_overall_risk_levels (
  id                 INT AUTO_INCREMENT PRIMARY KEY,
  set_id             INT NOT NULL,
  risk_level         ENUM('very_high','high','moderate','low') NOT NULL,
  eval_order         TINYINT NOT NULL,
  proposed_action_th VARCHAR(250) NOT NULL,
  UNIQUE KEY uq_overall (set_id, risk_level),
  CONSTRAINT fk_overall_set FOREIGN KEY (set_id) REFERENCES ncd_criteria_sets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ncd_overall_risk_conditions (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  level_id       INT NOT NULL,
  seq            TINYINT NOT NULL,
  description_th VARCHAR(250) NOT NULL,
  min_count      SMALLINT NULL,
  CONSTRAINT fk_overall_cond_level FOREIGN KEY (level_id) REFERENCES ncd_overall_risk_levels(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ncd_data_windows (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  set_id        INT NOT NULL,
  data_item_th  VARCHAR(150) NOT NULL,
  window_th     VARCHAR(150) NOT NULL,
  window_days   INT NULL,
  hosxp_tables  VARCHAR(100) NOT NULL,
  CONSTRAINT fk_window_set FOREIGN KEY (set_id) REFERENCES ncd_criteria_sets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ncd_criteria_notes (
  id      INT AUTO_INCREMENT PRIMARY KEY,
  set_id  INT NOT NULL,
  topic   VARCHAR(40) NOT NULL,
  note_th TEXT NOT NULL,
  KEY idx_note_topic (set_id, topic),
  CONSTRAINT fk_note_set FOREIGN KEY (set_id) REFERENCES ncd_criteria_sets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ncd_decision_items (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  set_id         INT NOT NULL,
  item_no        TINYINT NOT NULL,
  topic_th       VARCHAR(150) NOT NULL,
  draft_value_th VARCHAR(250) NOT NULL,
  alternative_th VARCHAR(250) NOT NULL,
  decision       VARCHAR(30) NOT NULL,
  note_th        TEXT NULL,
  UNIQUE KEY uq_decision (set_id, item_no),
  CONSTRAINT fk_decision_set FOREIGN KEY (set_id) REFERENCES ncd_criteria_sets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
