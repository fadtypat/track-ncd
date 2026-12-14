-- ข้อมูลเกณฑ์วิเคราะห์ความเสี่ยงโรคแทรกซ้อน NCDs ฉบับร่าง (ดู ncd-risk-criteria-schema.sql)
-- คัดจากเอกสาร ณ วันที่ 2026-12-09 ทุกแถวอยู่ในชุดเกณฑ์สถานะ draft (ยังไม่ผ่านการยืนยันจากทีมแพทย์)
-- รันผ่าน scripts/load-ncd-risk-criteria.ts (ลบและโหลดชุด draft ใหม่ทั้งชุด; ปฏิเสธถ้าชุดนี้ certified แล้ว)

DELETE FROM ncd_criteria_sets WHERE code = 'draft-2026-12-09';

INSERT INTO ncd_criteria_sets (code, name, source_url, source_note, status)
VALUES (
  'draft-2026-12-09',
  'เกณฑ์ทางคลินิกตรวจจับความเสี่ยงโรคแทรกซ้อน NCDs (เบาหวาน/ความดัน) ฉบับร่าง',
  'https://claude.ai/artifact/XhbvePuqooFNZsmWPqNAg3',
  'ร่างแรกโดย Claude 2026-12-09 ตรงกับ ncd_risk_02_rules.sql อ้างอิงปิงปองจราจร 7 สี แนวทางเวชปฏิบัติโรคเบาหวาน พ.ศ. 2566 แนวทางโรคความดันโลหิตสูงของสมาคมความดันโลหิตสูงแห่งประเทศไทย KDIGO และ Thai CV Risk Score ตัวเลขเขียนจากความรู้ทั่วไป ยังไม่ได้เทียบกับแนวทางฉบับล่าสุด และยังไม่ผ่านการยืนยันจากทีมแพทย์',
  'draft'
);
SET @set_id = LAST_INSERT_ID();

-- ---------------------------------------------------------------------------------------------
-- ปิงปองจราจร (เอกสารตั้งหัวข้อว่า 7 สี แต่ตารางระบุไว้ 5 สี: เขียวเข้ม เหลือง ส้ม แดง ดำ — เก็บตามตาราง)
-- ---------------------------------------------------------------------------------------------
INSERT INTO ncd_traffic_light_bands
  (set_id, band_code, name_th, severity_rank, sys_from, sys_to, dia_from, dia_to,
   hba1c_from, hba1c_to, fbs_from, fbs_to, bp_text, hba1c_text, fbs_text, note)
VALUES
  (@set_id, 'dark_green', 'เขียวเข้ม', 1, NULL, 140, NULL, 90,  NULL, 7,    NULL, 126, '< 140/90',               '< 7',   '< 126',   NULL),
  (@set_id, 'yellow',     'เหลือง',     2, 140,  160, 90,   100, 7,    8,    126,  155, '140–159 หรือ 90–99',     '7–7.9', '126–154', NULL),
  (@set_id, 'orange',     'ส้ม',        3, 160,  180, 100,  110, 8,    9,    155,  183, '160–179 หรือ 100–109',   '8–8.9', '155–182', NULL),
  (@set_id, 'red',        'แดง',        4, 180,  NULL, 110, NULL, 9,   NULL, 183,  NULL, '≥ 180 หรือ ≥ 110',     '≥ 9',   '≥ 183',   NULL),
  (@set_id, 'black',      'ดำ',         5, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL,
     'มีภาวะแทรกซ้อนหัวใจ สมอง ไต ตา หรือเท้า (ดูนิยาม ICD-10)', NULL, NULL,
     'ถ้ามีภาวะแทรกซ้อนแล้วเป็นสีดำทันที ดู ncd_complication_definitions (makes_black = 1)');

-- ---------------------------------------------------------------------------------------------
-- เป้าหมายการควบคุม (ใช้ตัดสินว่า "คุมไม่ได้")
-- ---------------------------------------------------------------------------------------------
INSERT INTO ncd_control_targets
  (set_id, indicator, population_th, age_min, condition_th, comparator, target_value, target_value_secondary, unit, basis_th)
VALUES
  (@set_id, 'HBA1C',   'ทุกราย',                  NULL, NULL,                              'lt', 7,   NULL, '%',     'ค่าล่าสุดใน 12 เดือน'),
  (@set_id, 'HBA1C',   'อายุ ≥ 65 ปี',            65,   NULL,                              'lt', 8,   NULL, '%',     'ค่าล่าสุดใน 12 เดือน'),
  (@set_id, 'BP',      'ผู้ป่วยเบาหวาน',           NULL, NULL,                              'lt', 130, 80,   'mmHg',  'เฉลี่ย 3 ครั้งล่าสุด'),
  (@set_id, 'BP',      'ความดันอย่างเดียว',        NULL, NULL,                              'lt', 140, 90,   'mmHg',  'เฉลี่ย 3 ครั้งล่าสุด'),
  (@set_id, 'LDL',     'ทุกราย',                  NULL, NULL,                              'lt', 100, NULL, 'mg/dL', 'ค่าล่าสุดใน 12 เดือน'),
  (@set_id, 'LDL',     'มีโรคหัวใจ สมอง หรือ PAD', NULL, 'มีโรคหัวใจ สมอง หรือ PAD',        'lt', 70,  NULL, 'mg/dL', 'ค่าล่าสุดใน 12 เดือน');

-- ---------------------------------------------------------------------------------------------
-- ความเสี่ยงรายระบบ
-- ---------------------------------------------------------------------------------------------
INSERT INTO ncd_organ_risk_rules (set_id, organ, organ_name_th, risk_level, eval_order, applies_to, summary_th) VALUES
  (@set_id, 'kidney',       'ไต',                          'very_high', 1, 'all',      'eGFR ล่าสุด < 30'),
  (@set_id, 'kidney',       'ไต',                          'high',      2, 'all',      'ข้อใดข้อหนึ่ง'),
  (@set_id, 'kidney',       'ไต',                          'low',       3, 'all',      'ไม่เข้าเงื่อนไขข้างต้น'),
  (@set_id, 'kidney',       'ไต',                          'unknown',   4, 'all',      'ไม่มีผล Creatinine ใน 3 ปี'),
  (@set_id, 'cardio',       'หัวใจและหลอดเลือดสมอง',       'high',      1, 'all',      'Thai CV Risk ≥ 20% หรือมีปัจจัยเสี่ยงสูงทันทีข้อใดข้อหนึ่ง'),
  (@set_id, 'cardio',       'หัวใจและหลอดเลือดสมอง',       'moderate',  2, 'all',      'Thai CV Risk 10–19.9%'),
  (@set_id, 'cardio',       'หัวใจและหลอดเลือดสมอง',       'low',       3, 'all',      'Thai CV Risk < 10%'),
  (@set_id, 'cardio',       'หัวใจและหลอดเลือดสมอง',       'unknown',   4, 'all',      'ไม่มีค่าความดันหรือ Total cholesterol'),
  (@set_id, 'eye',          'ตา',                          'high',      1, 'diabetes', 'มีรหัสเบาหวานขึ้นจอประสาทตา หรือผลคัดกรองพบ'),
  (@set_id, 'eye',          'ตา',                          'moderate',  2, 'diabetes', 'มีปัจจัยเสี่ยง ≥ 2 ข้อจาก 4'),
  (@set_id, 'eye',          'ตา',                          'low',       3, 'diabetes', 'ปัจจัยเสี่ยง 0–1 ข้อ'),
  (@set_id, 'foot',         'เท้า',                        'high',      1, 'diabetes', 'เคยมีแผลที่เท้าหรือตัดนิ้ว/ขา หรือมีแผลขณะตรวจ'),
  (@set_id, 'foot',         'เท้า',                        'moderate',  2, 'diabetes', 'มีข้อใดข้อหนึ่ง'),
  (@set_id, 'foot',         'เท้า',                        'low',       3, 'diabetes', 'คัดกรองใน 12 เดือนแล้วปกติ'),
  (@set_id, 'foot',         'เท้า',                        'unknown',   4, 'diabetes', 'ยังไม่ได้คัดกรองใน 12 เดือน'),
  (@set_id, 'hypoglycemia', 'น้ำตาลต่ำรุนแรง',              'low',       1, 'diabetes', 'ไม่ได้ใช้ insulin หรือยากลุ่ม sulfonylurea'),
  (@set_id, 'hypoglycemia', 'น้ำตาลต่ำรุนแรง',              'high',      2, 'diabetes', 'ใช้ยาดังกล่าว และเคยเกิดน้ำตาลต่ำใน 2 ปี หรือมีปัจจัย ≥ 2 ข้อ'),
  (@set_id, 'hypoglycemia', 'น้ำตาลต่ำรุนแรง',              'moderate',  3, 'diabetes', 'ใช้ยาดังกล่าว แต่ปัจจัยไม่ถึงเกณฑ์สูง');

-- เงื่อนไขย่อย: ไต
INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, v.seq, v.d, v.m, v.c, v.t, v.u, v.dd
FROM ncd_organ_risk_rules r
JOIN (
  SELECT 1 seq, 'eGFR ล่าสุด < 30' d, 'egfr_latest' m, 'lt' c, 30 t, 'mL/min/1.73m2' u, NULL dd
) v
WHERE r.set_id = @set_id AND r.organ = 'kidney' AND r.risk_level = 'very_high';

INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, v.seq, v.d, v.m, v.c, v.t, v.u, v.dd
FROM ncd_organ_risk_rules r
JOIN (
  SELECT 1 seq, 'eGFR < 60 ต่อเนื่อง ≥ 90 วัน' d, 'egfr' m, 'lt' c, 60 t, 'mL/min/1.73m2' u, 90 dd
  UNION ALL SELECT 2, 'eGFR ลดลง ≥ 5 หน่วย/ปี (ต้องมีผล ≥ 3 ครั้ง ห่างกัน ≥ 1 ปี)', 'egfr_decline_per_year', 'gte', 5, 'mL/min/1.73m2', NULL
  UNION ALL SELECT 3, 'eGFR ลดลง ≥ 25% และเปลี่ยนระยะ', 'egfr_decline_pct', 'gte', 25, '%', NULL
  UNION ALL SELECT 4, 'UACR ≥ 30 mg/g', 'uacr', 'gte', 30, 'mg/g', NULL
  UNION ALL SELECT 5, 'มีรหัสโรคไต', NULL, NULL, NULL, NULL, NULL
) v
WHERE r.set_id = @set_id AND r.organ = 'kidney' AND r.risk_level = 'high';

INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, 1, 'ไม่เข้าเงื่อนไขข้างต้น', NULL, NULL, NULL, NULL, NULL
FROM ncd_organ_risk_rules r WHERE r.set_id = @set_id AND r.organ = 'kidney' AND r.risk_level = 'low';

INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, 1, 'ไม่มีผล Creatinine ใน 3 ปี', 'creatinine_count_3y', 'eq', 0, NULL, 1095
FROM ncd_organ_risk_rules r WHERE r.set_id = @set_id AND r.organ = 'kidney' AND r.risk_level = 'unknown';

-- เงื่อนไขย่อย: หัวใจและหลอดเลือดสมอง
INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, v.seq, v.d, v.m, v.c, v.t, v.u, v.dd
FROM ncd_organ_risk_rules r
JOIN (
  SELECT 1 seq, 'Thai CV Risk ≥ 20%' d, 'thai_cv_risk' m, 'gte' c, 20 t, '%' u, NULL dd
  UNION ALL SELECT 2, 'เคยเป็นโรคหัวใจขาดเลือด อัมพาต/TIA', NULL, NULL, NULL, NULL, NULL
  UNION ALL SELECT 3, 'AF', NULL, NULL, NULL, NULL, NULL
  UNION ALL SELECT 4, 'โรคหัวใจจากความดัน (ใช้รหัส I11 แทน LVH)', NULL, NULL, NULL, NULL, NULL
  UNION ALL SELECT 5, 'ความดันล่าสุด ≥ 180/110', 'bp_latest_systolic', 'gte', 180, 'mmHg', NULL
  UNION ALL SELECT 6, 'LDL ≥ 190', 'ldl', 'gte', 190, 'mg/dL', NULL
  UNION ALL SELECT 7, 'สูบบุหรี่ร่วมกับเบาหวาน', NULL, NULL, NULL, NULL, NULL
  UNION ALL SELECT 8, 'eGFR < 45', 'egfr_latest', 'lt', 45, 'mL/min/1.73m2', NULL
) v
WHERE r.set_id = @set_id AND r.organ = 'cardio' AND r.risk_level = 'high';

INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, 1, 'Thai CV Risk 10–19.9%', 'thai_cv_risk', 'gte', 10, '%', NULL
FROM ncd_organ_risk_rules r WHERE r.set_id = @set_id AND r.organ = 'cardio' AND r.risk_level = 'moderate';

INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, 1, 'Thai CV Risk < 10%', 'thai_cv_risk', 'lt', 10, '%', NULL
FROM ncd_organ_risk_rules r WHERE r.set_id = @set_id AND r.organ = 'cardio' AND r.risk_level = 'low';

INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, 1, 'ไม่มีค่าความดันหรือ Total cholesterol', NULL, NULL, NULL, NULL, NULL
FROM ncd_organ_risk_rules r WHERE r.set_id = @set_id AND r.organ = 'cardio' AND r.risk_level = 'unknown';

-- เงื่อนไขย่อย: ตา
INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, v.seq, v.d, NULL, NULL, NULL, NULL, NULL
FROM ncd_organ_risk_rules r
JOIN (
  SELECT 1 seq, 'มีรหัสเบาหวานขึ้นจอประสาทตา' d
  UNION ALL SELECT 2, 'ผลคัดกรองพบเบาหวานขึ้นจอประสาทตา'
) v
WHERE r.set_id = @set_id AND r.organ = 'eye' AND r.risk_level = 'high';

INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, v.seq, v.d, v.m, v.c, v.t, v.u, NULL
FROM ncd_organ_risk_rules r
JOIN (
  SELECT 1 seq, 'มีปัจจัยเสี่ยง ≥ 2 ข้อจาก 4 ข้อ (ข้อ 2-5)' d, 'risk_factor_count' m, 'gte' c, 2 t, 'ข้อ' u
  UNION ALL SELECT 2, 'ปัจจัยที่ 1: เป็นเบาหวาน ≥ 10 ปี', 'diabetes_years', 'gte', 10, 'ปี'
  UNION ALL SELECT 3, 'ปัจจัยที่ 2: HbA1c ≥ 8%', 'hba1c', 'gte', 8, '%'
  UNION ALL SELECT 4, 'ปัจจัยที่ 3: ความดันเกินเป้า', NULL, NULL, NULL, NULL
  UNION ALL SELECT 5, 'ปัจจัยที่ 4: eGFR < 60 หรือ UACR ≥ 30', NULL, NULL, NULL, NULL
) v
WHERE r.set_id = @set_id AND r.organ = 'eye' AND r.risk_level = 'moderate';

INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, 1, 'ปัจจัยเสี่ยง 0–1 ข้อ', 'risk_factor_count', 'lte', 1, 'ข้อ', NULL
FROM ncd_organ_risk_rules r WHERE r.set_id = @set_id AND r.organ = 'eye' AND r.risk_level = 'low';

-- เงื่อนไขย่อย: เท้า
INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, v.seq, v.d, NULL, NULL, NULL, NULL, NULL
FROM ncd_organ_risk_rules r
JOIN (
  SELECT 1 seq, 'เคยมีแผลที่เท้า' d
  UNION ALL SELECT 2, 'เคยตัดนิ้วหรือขา'
  UNION ALL SELECT 3, 'มีแผลขณะตรวจ'
) v
WHERE r.set_id = @set_id AND r.organ = 'foot' AND r.risk_level = 'high';

INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, v.seq, v.d, v.m, v.c, v.t, v.u, NULL
FROM ncd_organ_risk_rules r
JOIN (
  SELECT 1 seq, 'monofilament ผิดปกติ' d, NULL m, NULL c, NULL t, NULL u
  UNION ALL SELECT 2, 'ABI < 0.9', 'abi', 'lt', 0.9, NULL
  UNION ALL SELECT 3, 'เท้าผิดรูป', NULL, NULL, NULL, NULL
  UNION ALL SELECT 4, 'มีรหัสปลายประสาทเสื่อม', NULL, NULL, NULL, NULL
  UNION ALL SELECT 5, 'มีรหัส PAD', NULL, NULL, NULL, NULL
) v
WHERE r.set_id = @set_id AND r.organ = 'foot' AND r.risk_level = 'moderate';

INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, 1, 'คัดกรองใน 12 เดือนแล้วปกติ', NULL, NULL, NULL, NULL, 365
FROM ncd_organ_risk_rules r WHERE r.set_id = @set_id AND r.organ = 'foot' AND r.risk_level = 'low';

INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, 1, 'ยังไม่ได้คัดกรองใน 12 เดือน', NULL, NULL, NULL, NULL, 365
FROM ncd_organ_risk_rules r WHERE r.set_id = @set_id AND r.organ = 'foot' AND r.risk_level = 'unknown';

-- เงื่อนไขย่อย: น้ำตาลต่ำรุนแรง
INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, 1, 'ไม่ได้ใช้ insulin หรือยากลุ่ม sulfonylurea', NULL, NULL, NULL, NULL, NULL
FROM ncd_organ_risk_rules r WHERE r.set_id = @set_id AND r.organ = 'hypoglycemia' AND r.risk_level = 'low';

INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, v.seq, v.d, v.m, v.c, v.t, v.u, v.dd
FROM ncd_organ_risk_rules r
JOIN (
  SELECT 1 seq, 'ใช้ insulin/sulfonylurea และเคยเกิดน้ำตาลต่ำใน 2 ปี' d, NULL m, NULL c, NULL t, NULL u, 730 dd
  UNION ALL SELECT 2, 'ใช้ insulin/sulfonylurea และมีปัจจัย ≥ 2 ข้อจาก 3 ข้อ (ข้อ 3-5)', 'risk_factor_count', 'gte', 2, 'ข้อ', NULL
  UNION ALL SELECT 3, 'ปัจจัยที่ 1: อายุ ≥ 65 ปี', 'age', 'gte', 65, 'ปี', NULL
  UNION ALL SELECT 4, 'ปัจจัยที่ 2: HbA1c < 6.5%', 'hba1c', 'lt', 6.5, '%', NULL
  UNION ALL SELECT 5, 'ปัจจัยที่ 3: eGFR < 45', 'egfr_latest', 'lt', 45, 'mL/min/1.73m2', NULL
) v
WHERE r.set_id = @set_id AND r.organ = 'hypoglycemia' AND r.risk_level = 'high';

INSERT INTO ncd_organ_risk_conditions (rule_id, seq, description_th, metric, comparator, threshold, unit, duration_days)
SELECT r.id, 1, 'ใช้ยาดังกล่าว แต่ปัจจัยไม่ถึงเกณฑ์สูง', NULL, NULL, NULL, NULL, NULL
FROM ncd_organ_risk_rules r WHERE r.set_id = @set_id AND r.organ = 'hypoglycemia' AND r.risk_level = 'moderate';

-- ---------------------------------------------------------------------------------------------
-- นิยามภาวะแทรกซ้อนด้วย ICD-10 (E1x หมายถึง E10–E14 ขยายเป็น prefix ครบทุกตัว)
-- ---------------------------------------------------------------------------------------------
INSERT INTO ncd_complication_definitions
  (set_id, code, name_th, source_type, makes_black, counted_in, lookback_months, codes_text, note) VALUES
  (@set_id, 'IHD',                'หัวใจขาดเลือด',                          'icd10',     1, NULL,          NULL, 'I20–I25',                  NULL),
  (@set_id, 'STROKE_TIA',         'หลอดเลือดสมอง / TIA',                     'icd10',     1, NULL,          NULL, 'I60–I64, I69, G45',        NULL),
  (@set_id, 'HEART_FAILURE',      'หัวใจล้มเหลว',                            'icd10',     1, NULL,          NULL, 'I50',                      NULL),
  (@set_id, 'PAD',                'หลอดเลือดแดงส่วนปลาย (PAD)',              'icd10',     1, NULL,          NULL, 'I70.2, I73.9',             NULL),
  (@set_id, 'CKD',                'ไตเรื้อรัง / ไตจากเบาหวานหรือความดัน',    'icd10',     1, NULL,          NULL, 'N18, E1x.2, I12, I13',     NULL),
  (@set_id, 'ESRD',               'ไตวายระยะสุดท้าย / ฟอกไต',                'icd10',     1, NULL,          NULL, 'N18.5, Z99.2, Z49',        NULL),
  (@set_id, 'DM_RETINOPATHY',     'เบาหวานขึ้นจอประสาทตา',                   'icd10',     1, NULL,          NULL, 'E1x.3, H36.0',             NULL),
  (@set_id, 'FOOT_ULCER_AMPUT',   'แผลที่เท้า / ตัดขา',                      'icd10',     1, NULL,          NULL, 'E1x.5, L97, Z89.4–Z89.7',  NULL),
  (@set_id, 'NEUROPATHY',         'ปลายประสาทเสื่อม',                        'icd10',     0, 'foot_risk',   NULL, 'E1x.4, G63.2',             'ไม่นับเป็นสีดำ นับในความเสี่ยงเท้า (ประเด็นตัดสินใจ #9)'),
  (@set_id, 'AF',                 'AF',                                      'icd10',     0, 'cardio_risk', NULL, 'I48',                      'ไม่นับเป็นสีดำ นับในความเสี่ยงหัวใจ'),
  (@set_id, 'HYPERTENSIVE_HEART', 'โรคหัวใจจากความดัน',                      'icd10',     0, 'cardio_risk', NULL, 'I11',                      'ไม่นับเป็นสีดำ นับในความเสี่ยงหัวใจ (ใช้แทน LVH)'),
  (@set_id, 'HYPOGLYCEMIA',       'น้ำตาลต่ำ',                               'icd10',     0, 'hypoglycemia_risk', 24, 'E16.0–E16.2',          'ภายใน 2 ปี ไม่นับเป็นสีดำ นับในความเสี่ยงน้ำตาลต่ำ'),
  (@set_id, 'LAB_EGFR_LT60_90D',  'eGFR < 60 ต่อเนื่อง ≥ 90 วัน',            'lab',       1, NULL,          NULL, NULL,                       'นอกจากรหัสโรค ผู้ป่วยเป็นสีดำเมื่อเข้าเงื่อนไขนี้ (ประเด็นตัดสินใจ #4)'),
  (@set_id, 'SCREEN_RETINOPATHY', 'ผลคัดกรองตาพบเบาหวานขึ้นจอประสาทตา',      'screening', 1, NULL,          NULL, NULL,                       'นอกจากรหัสโรค ผู้ป่วยเป็นสีดำเมื่อผลคัดกรองตาพบ');

INSERT INTO ncd_complication_icd10_codes (definition_id, icd10_prefix)
SELECT d.id, c.prefix
FROM ncd_complication_definitions d
JOIN (
  SELECT 'IHD' code, 'I20' prefix UNION ALL SELECT 'IHD','I21' UNION ALL SELECT 'IHD','I22' UNION ALL SELECT 'IHD','I23'
  UNION ALL SELECT 'IHD','I24' UNION ALL SELECT 'IHD','I25'
  UNION ALL SELECT 'STROKE_TIA','I60' UNION ALL SELECT 'STROKE_TIA','I61' UNION ALL SELECT 'STROKE_TIA','I62'
  UNION ALL SELECT 'STROKE_TIA','I63' UNION ALL SELECT 'STROKE_TIA','I64' UNION ALL SELECT 'STROKE_TIA','I69'
  UNION ALL SELECT 'STROKE_TIA','G45'
  UNION ALL SELECT 'HEART_FAILURE','I50'
  UNION ALL SELECT 'PAD','I702' UNION ALL SELECT 'PAD','I739'
  UNION ALL SELECT 'CKD','N18' UNION ALL SELECT 'CKD','E102' UNION ALL SELECT 'CKD','E112' UNION ALL SELECT 'CKD','E122'
  UNION ALL SELECT 'CKD','E132' UNION ALL SELECT 'CKD','E142' UNION ALL SELECT 'CKD','I12' UNION ALL SELECT 'CKD','I13'
  UNION ALL SELECT 'ESRD','N185' UNION ALL SELECT 'ESRD','Z992' UNION ALL SELECT 'ESRD','Z49'
  UNION ALL SELECT 'DM_RETINOPATHY','E103' UNION ALL SELECT 'DM_RETINOPATHY','E113' UNION ALL SELECT 'DM_RETINOPATHY','E123'
  UNION ALL SELECT 'DM_RETINOPATHY','E133' UNION ALL SELECT 'DM_RETINOPATHY','E143' UNION ALL SELECT 'DM_RETINOPATHY','H360'
  UNION ALL SELECT 'FOOT_ULCER_AMPUT','E105' UNION ALL SELECT 'FOOT_ULCER_AMPUT','E115' UNION ALL SELECT 'FOOT_ULCER_AMPUT','E125'
  UNION ALL SELECT 'FOOT_ULCER_AMPUT','E135' UNION ALL SELECT 'FOOT_ULCER_AMPUT','E145' UNION ALL SELECT 'FOOT_ULCER_AMPUT','L97'
  UNION ALL SELECT 'FOOT_ULCER_AMPUT','Z894' UNION ALL SELECT 'FOOT_ULCER_AMPUT','Z895' UNION ALL SELECT 'FOOT_ULCER_AMPUT','Z896'
  UNION ALL SELECT 'FOOT_ULCER_AMPUT','Z897'
  UNION ALL SELECT 'NEUROPATHY','E104' UNION ALL SELECT 'NEUROPATHY','E114' UNION ALL SELECT 'NEUROPATHY','E124'
  UNION ALL SELECT 'NEUROPATHY','E134' UNION ALL SELECT 'NEUROPATHY','E144' UNION ALL SELECT 'NEUROPATHY','G632'
  UNION ALL SELECT 'AF','I48'
  UNION ALL SELECT 'HYPERTENSIVE_HEART','I11'
  UNION ALL SELECT 'HYPOGLYCEMIA','E160' UNION ALL SELECT 'HYPOGLYCEMIA','E161' UNION ALL SELECT 'HYPOGLYCEMIA','E162'
) c ON c.code = d.code
WHERE d.set_id = @set_id;

-- ---------------------------------------------------------------------------------------------
-- Care gap 10 รายการ (รายการละ 1 คะแนน)
-- ---------------------------------------------------------------------------------------------
INSERT INTO ncd_care_gaps (set_id, code, name_th, missing_condition_th, applies_to, lookback_months, age_min, points) VALUES
  (@set_id, 'HBA1C',          'ตรวจ HbA1c',           'ไม่ได้ตรวจใน 12 เดือน',                                       'diabetes', 12,   NULL, 1),
  (@set_id, 'EGFR',           'ตรวจ Creatinine/eGFR', 'ไม่ได้ตรวจใน 12 เดือน',                                       'all',      12,   NULL, 1),
  (@set_id, 'UACR',           'ตรวจ UACR',            'ไม่ได้ตรวจใน 12 เดือน',                                       'diabetes', 12,   NULL, 1),
  (@set_id, 'LIPID',          'ตรวจไขมัน',            'ไม่มี LDL หรือ Total cholesterol ใน 12 เดือน',                'all',      12,   NULL, 1),
  (@set_id, 'EYE_SCREEN',     'คัดกรองตา',            'ไม่ได้คัดกรองใน 12 เดือน',                                    'diabetes', 12,   NULL, 1),
  (@set_id, 'FOOT_SCREEN',    'คัดกรองเท้า',          'ไม่ได้คัดกรองใน 12 เดือน',                                    'diabetes', 12,   NULL, 1),
  (@set_id, 'STATIN',         'Statin',               'อายุ ≥ 40 ปี และไม่ได้รับ statin',                            'diabetes', NULL, 40,   1),
  (@set_id, 'ACEI_ARB',       'ACEi/ARB',             'UACR ≥ 30 และไม่ได้รับ ACEi/ARB',                             'all',      NULL, NULL, 1),
  (@set_id, 'SGLT2I',         'SGLT2i',               'eGFR 20–59 หรือ UACR ≥ 30 หรือหัวใจล้มเหลว และไม่ได้รับ SGLT2i', 'diabetes', NULL, NULL, 1),
  (@set_id, 'APPT_ADHERENCE', 'การมาตามนัด',          'ขาด 2 นัดล่าสุดติดกัน (ไม่มาภายใน ±7 วันจากวันนัด)',          'all',      NULL, NULL, 1);

-- ค่านิยามตัวเลขของ care gap ที่ระบบใช้ประเมิน (แพทย์ตรวจและรับรองไปพร้อมชุด — ไม่ฝังในโค้ด)
-- ยังไม่มีบันทึกการยืนยันค่าเทียบ uPCR ≥ 150 mg/g แทน UACR ≥ 30 จากแพทย์ (upcr_confirmed_* เป็น NULL) ระบบจึงแสดงป้ายเตือน
INSERT INTO ncd_care_gap_params
  (set_id, lookback_months, med_window_days, appt_grace_days, statin_age_min, upcr_equivalent_mg_per_g,
   upcr_confirmed_by, upcr_confirmed_at, upcr_confirmed_value)
VALUES (@set_id, 12, 180, 7, 40, 150, NULL, NULL, NULL);

-- ---------------------------------------------------------------------------------------------
-- ระดับความเสี่ยงรวม (ตรวจจากบนลงล่าง เข้าเงื่อนไขแรกที่ตรง)
-- ---------------------------------------------------------------------------------------------
INSERT INTO ncd_overall_risk_levels (set_id, risk_level, eval_order, proposed_action_th) VALUES
  (@set_id, 'very_high', 1, 'พบแพทย์หรือส่งต่อ ติดตามใกล้ชิด'),
  (@set_id, 'high',      2, 'ปรับการรักษา นัดถี่ขึ้น'),
  (@set_id, 'moderate',  3, 'ตามตรวจที่ขาด ให้ความรู้'),
  (@set_id, 'low',       4, 'ติดตามตามปกติ');

INSERT INTO ncd_overall_risk_conditions (level_id, seq, description_th, min_count)
SELECT l.id, v.seq, v.d, v.n
FROM ncd_overall_risk_levels l
JOIN (
  SELECT 'very_high' lv, 1 seq, 'กลุ่มสีดำ' d, NULL n
  UNION ALL SELECT 'very_high', 2, 'eGFR < 30', NULL
  UNION ALL SELECT 'very_high', 3, 'ความเสี่ยงหัวใจระดับสูง', NULL
  UNION ALL SELECT 'very_high', 4, 'ความเสี่ยงเท้าระดับสูง', NULL
  UNION ALL SELECT 'high', 1, 'ส้ม/แดงต่อเนื่อง (ความดันระดับส้มขึ้นไป 2 ครั้งล่าสุด หรือ HbA1c ≥ 8% ทั้ง 2 ครั้งล่าสุด)', NULL
  UNION ALL SELECT 'high', 2, 'eGFR ลดเร็ว', NULL
  UNION ALL SELECT 'high', 3, 'UACR ≥ 30', NULL
  UNION ALL SELECT 'high', 4, 'ความเสี่ยงหัวใจระดับปานกลาง', NULL
  UNION ALL SELECT 'high', 5, 'ความเสี่ยงน้ำตาลต่ำระดับสูง', NULL
  UNION ALL SELECT 'high', 6, 'Potassium > 5.5 mmol/L ใน 12 เดือน', NULL
  UNION ALL SELECT 'moderate', 1, 'สีเหลือง', NULL
  UNION ALL SELECT 'moderate', 2, 'care gap ≥ 2 รายการ', 2
  UNION ALL SELECT 'low', 1, 'ไม่เข้าเงื่อนไขข้างต้น', NULL
) v ON v.lv = l.risk_level
WHERE l.set_id = @set_id;

-- ---------------------------------------------------------------------------------------------
-- กลุ่มผู้ป่วยและแหล่งข้อมูล
-- ---------------------------------------------------------------------------------------------
INSERT INTO ncd_data_windows (set_id, data_item_th, window_th, window_days, hosxp_tables) VALUES
  (@set_id, 'ความดัน น้ำหนัก ส่วนสูง รอบเอว', '12 เดือน (ความดันใช้ค่าล่าสุด และค่าเฉลี่ย 3 ครั้งล่าสุด)', 365,  'opdscreen'),
  (@set_id, 'ผลแล็บ',                          '3 ปี (ใช้คำนวณแนวโน้ม eGFR)',                              1095, 'lab_head, lab_order'),
  (@set_id, 'การวินิจฉัย ICD-10',              'ทั้งหมดในระบบ',                                            NULL, 'ovstdiag, iptdiag'),
  (@set_id, 'ยาที่ยังใช้อยู่',                  'จ่ายภายใน 180 วัน',                                        180,  'opitemrece'),
  (@set_id, 'การนัดและการขาดนัด',               '12 เดือน',                                                 365,  'oapp, ovst'),
  (@set_id, 'ผลคัดกรองตาและเท้า',               'ล่าสุด',                                                   NULL, 'นำเข้าจากระบบคัดกรอง');

INSERT INTO ncd_criteria_notes (set_id, topic, note_th) VALUES
  (@set_id, 'population',           'ระบบประเมินผู้ป่วยที่มีรหัสเบาหวาน E10–E14 หรือความดัน I10–I15 (หรืออยู่ในทะเบียนคลินิก DM/HT) และมารับบริการภายใน 2 ปี โดยประเมิน ณ วันที่รันระบบ'),
  (@set_id, 'egfr_formula',         'eGFR คำนวณจาก Creatinine ด้วยสูตร CKD-EPI 2009'),
  (@set_id, 'data_quality',         'ค่าที่เป็นไปไม่ได้ถูกตัดออก เช่น ความดันนอกช่วง 60–300/30–200 หรือ HbA1c นอกช่วง 3–20%'),
  (@set_id, 'text_lab_results',     'ผลแล็บที่เป็นข้อความ เช่น "<30" จะนับเป็นไม่มีผล'),
  (@set_id, 'traffic_light_logic',  'ผู้ป่วยแต่ละรายได้สีเดียว คือสีที่แย่ที่สุดระหว่างความดันครั้งล่าสุดกับระดับน้ำตาล (เฉพาะเบาหวาน) ถ้ามีภาวะแทรกซ้อนแล้วเป็นสีดำทันที ระดับน้ำตาลใช้ HbA1c ถ้าไม่มี HbA1c ใน 12 เดือนจึงใช้ FBS'),
  (@set_id, 'sustained_orange_red', 'ส้มหรือแดงต่อเนื่อง หมายถึงความดันระดับส้มขึ้นไป 2 ครั้งล่าสุด หรือ HbA1c ≥ 8% ทั้ง 2 ครั้งล่าสุด'),
  (@set_id, 'organ_risk_logic',     'แต่ละระบบได้ระดับความเสี่ยงของตัวเอง ตรวจจากบนลงล่าง (eval_order) เข้าเงื่อนไขแรกที่ตรงก็จัดระดับนั้น'),
  (@set_id, 'ckd_stages',           'ระยะ CKD: G1 ≥ 90, G2 60–89, G3a 45–59, G3b 30–44, G4 15–29, G5 < 15'),
  (@set_id, 'albuminuria_stages',   'ระดับ albuminuria: A1 < 30, A2 30–300, A3 > 300 mg/g'),
  (@set_id, 'potassium',            'Potassium > 5.5 mmol/L ใน 12 เดือนถูกนับเป็นปัจจัยเสี่ยงสูงในระดับรวม'),
  (@set_id, 'thai_cv_risk',         'Thai CV Risk คำนวณจากอายุ เพศ ความดันตัวบนเฉลี่ย 3 ครั้ง เบาหวาน Total cholesterol และการสูบบุหรี่ สูตรออกแบบสำหรับอายุ 35–70 ปี ถ้าไม่มีข้อมูลการสูบบุหรี่ ระบบจะคิดเหมือนไม่สูบ'),
  (@set_id, 'explanation',          'ระบบแสดงเหตุผลของแต่ละรายเป็นข้อความ เช่น "eGFR ลดลง 16 หน่วย/ปี; UACR 120 mg/g (A2); ขาดการดูแล 6 รายการ: …" เพื่อให้ทีมคลินิกตรวจสอบได้ว่าทำไมผู้ป่วยถูกจัดระดับนั้น'),
  (@set_id, 'data_availability',    'ฐานข้อมูล trackncd ในเครื่องนี้ยังไม่มีตาราง ovstdiag, iptdiag, opitemrece และไม่มีผลคัดกรองตา/เท้า — เกณฑ์ในชุดนี้บางข้อจึงยังประเมินจากฐานข้อมูลนี้ไม่ได้');

-- ---------------------------------------------------------------------------------------------
-- ประเด็นที่ต้องการให้ทีมแพทย์ตัดสินใจ (สถานะตามเอกสาร ณ 2026-12-09)
-- ---------------------------------------------------------------------------------------------
INSERT INTO ncd_decision_items (set_id, item_no, topic_th, draft_value_th, alternative_th, decision, note_th) VALUES
  (@set_id, 1,  'เป้าความดันผู้ป่วยความดันอย่างเดียว', '< 140/90',                                   '< 130/80 ตามแนวทางใหม่หลายฉบับ',             'ใช้ตามร่าง', NULL),
  (@set_id, 2,  'เป้า HbA1c ที่ผ่อนลง',               'อายุ ≥ 65 ปี ใช้ < 8%',                       'ใช้ภาวะเปราะบางหรือโรคร่วมแทนอายุ',           'ใช้ตามร่าง', NULL),
  (@set_id, 3,  'สีปิงปองจากความดัน',                 'ค่าครั้งล่าสุดครั้งเดียว',                    'ค่าเฉลี่ย 2–3 ครั้งล่าสุด',                   'ใช้ตามร่าง', NULL),
  (@set_id, 4,  'eGFR < 60 ต่อเนื่อง ≥ 90 วัน',       'นับเป็นภาวะแทรกซ้อน (สีดำ)',                  'นับเฉพาะ eGFR < 45 หรือมีรหัสโรคไต',          'ใช้ตามร่าง',
     'มีคอมเมนต์ค้างในเอกสาร: ข้อนี้มีผลต่อจำนวนผู้ป่วยกลุ่มสีดำมากที่สุด ทีมแพทย์ต้องตอบว่าจะนับ CKD ระยะ G3a (eGFR 45–59) เป็นภาวะแทรกซ้อนแล้ว หรือเริ่มนับที่ G3b — ยังไม่มีคำตอบ'),
  (@set_id, 5,  'สูบบุหรี่ร่วมกับเบาหวาน',            'ความเสี่ยงหัวใจสูงทันที (ระดับรวมสูงมาก)',    'ใช้เฉพาะในสูตร Thai CV Risk',                 'ใช้ตามร่าง', NULL),
  (@set_id, 6,  'ภาวะหัวใจโต (LVH)',                  'ใช้รหัส I11 แทน',                             'ดึงผลอ่าน ECG ถ้ามีในระบบ',                   'ใช้ตามร่าง', NULL),
  (@set_id, 7,  'สูตร eGFR',                          'CKD-EPI 2009',                                'CKD-EPI 2021 หรือใช้ค่าที่ห้องแล็บรายงาน',    'ใช้ตามร่าง', NULL),
  (@set_id, 8,  'Care gap statin',                    'เบาหวานอายุ ≥ 40 ปีทุกราย',                   'เพิ่มเงื่อนไข LDL หรือยกเว้นผู้ที่มีข้อห้าม',  'ใช้ตามร่าง', NULL),
  (@set_id, 9,  'ปลายประสาทเสื่อม',                   'ไม่นับเป็นสีดำ นับในความเสี่ยงเท้าระดับปานกลาง', 'นับเป็นสีดำ',                              'ใช้ตามร่าง', NULL),
  (@set_id, 10, 'แหล่งผลคัดกรองตาและเท้า',            'นำเข้าจากระบบคัดกรองแยก',                     'ระบุโมดูลใน HOSxP ที่โรงพยาบาลใช้จริง',       'แก้ไขแล้ว',
     'เอกสารตั้งสถานะเป็น "แก้ไขแล้ว" แต่ข้อความในคอลัมน์ค่าในร่างและทางเลือกอื่นยังเป็นเหมือนเดิม — ไม่ทราบว่าแก้เป็นอะไร ควรสอบถามทีมแพทย์');
