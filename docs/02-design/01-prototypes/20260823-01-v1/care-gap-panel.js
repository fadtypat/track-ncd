/**
 * แผง care gap รายผู้ป่วย (FR-21–FR-23, ฟีเจอร์ 10, Journey 1 ขั้นตอน 14-15) — ใช้ร่วมกันระหว่าง
 * patient-detail-risk.html และ patient-detail-normal.html
 *
 * เป็นการจำลองล้วน: ข้อมูลทั้งหมดในไฟล์นี้เป็นข้อมูลสมมติ ไม่เรียก backend (OP-22 ยังไม่ถูก implement)
 * และไม่ใช้ข้อมูลผู้ป่วยจริง — แผงนี้ "เรียกแยก" หลังผลประเมินความเสี่ยงแสดงแล้ว (OP-22 แยกจาก OP-07)
 * จึงมีสถานะ loading/error ของตัวเอง แผงใดล้มต้องไม่ทำให้อีกแผงหาย
 *
 * หน้า risk  = ตัวอย่างที่ต้องแสดงป้ายเตือน uPCR (ชุดเกณฑ์ยังไม่มีบันทึกยืนยันค่าเทียบ)
 * หน้า normal = ตัวอย่างที่ป้ายเตือนหาย (ชุดเกณฑ์มีบันทึกยืนยันครบและตรงกับค่าเทียบที่ใช้)
 */
(function () {
  var card = document.getElementById('care-gap-card');
  if (!card) return;
  var scenario = card.getAttribute('data-scenario') || 'warning';

  var STATUS = {
    gap: { label: 'ขาด', cls: 'badge-risk-critical' },
    ok: { label: 'ปกติ', cls: 'badge-risk-safe' },
    unknown: { label: 'ไม่ทราบ', cls: 'badge-risk-caution' },
    not_applicable: { label: 'ไม่เข้าข่าย', cls: 'badge-neutral' }
  };

  var DATA = {
    warning: {
      setCode: 'draft-ตัวอย่าง (ยังไม่มีบันทึกยืนยันค่าเทียบ uPCR)',
      warning: true,
      items: [
        ['HbA1c', 'ok', 'พบผล HbA1c ใน 12 เดือน'],
        ['Creatinine/eGFR', 'ok', 'พบผล Creatinine/eGFR ใน 12 เดือน'],
        ['UACR (ใช้ uPCR แทน)', 'ok', 'พบผล uPCR (ใช้แทน UACR) ใน 12 เดือน'],
        ['ไขมัน (LDL/Total cholesterol)', 'ok', 'พบผลไขมัน (LDL/Total cholesterol) ใน 12 เดือน'],
        ['คัดกรองตา', 'gap', 'ไม่พบการคัดกรองตาใน 12 เดือน'],
        ['คัดกรองเท้า', 'gap', 'ไม่พบการคัดกรองเท้าใน 12 เดือน'],
        ['Statin', 'unknown', 'ไม่ทราบอายุ จึงตัดสินเงื่อนไขอายุขั้นต่ำไม่ได้ (ไม่เดา)'],
        ['ACEi/ARB', 'gap', 'uPCR 300 mg/g (≥ 150 ใช้แทน UACR ≥ 30) และไม่ได้รับ ACEi/ARB'],
        ['SGLT2i', 'gap', 'eGFR 45 (20–59) และไม่ได้รับ SGLT2i'],
        ['การมาตามนัด', 'not_applicable', 'มีนัดที่ครบกำหนดแล้วน้อยกว่า 2 ครั้ง']
      ]
    },
    confirmed: {
      setCode: 'draft-ตัวอย่าง (มีบันทึกยืนยันค่าเทียบ uPCR ครบ)',
      warning: false,
      confirmation: 'ค่าเทียบ uPCR 150 mg/g ยืนยันโดย "นพ.ตัวอย่าง" เมื่อ 2026-12-20 ตรงกับค่าเทียบที่ชุดเกณฑ์ใช้ (ข้อมูลสมมติ)',
      items: [
        ['HbA1c', 'ok', 'พบผล HbA1c ใน 12 เดือน'],
        ['Creatinine/eGFR', 'ok', 'พบผล Creatinine/eGFR ใน 12 เดือน'],
        ['UACR (ใช้ uPCR แทน)', 'ok', 'พบผล uPCR (ใช้แทน UACR) ใน 12 เดือน'],
        ['ไขมัน (LDL/Total cholesterol)', 'ok', 'พบผลไขมัน (LDL/Total cholesterol) ใน 12 เดือน'],
        ['คัดกรองตา', 'ok', 'พบการคัดกรองตาใน 12 เดือน'],
        ['คัดกรองเท้า', 'gap', 'ไม่พบการคัดกรองเท้าใน 12 เดือน'],
        ['Statin', 'ok', 'มีการจ่าย statin ภายใน 180 วัน'],
        ['ACEi/ARB', 'ok', 'uPCR 80 mg/g (< 150) ไม่เข้าเงื่อนไข UACR ≥ 30'],
        ['SGLT2i', 'ok', 'eGFR 88 และ uPCR 80 mg/g ไม่เข้าเงื่อนไข'],
        ['การมาตามนัด', 'ok', 'ไม่ได้ขาด 2 นัดล่าสุดติดกัน']
      ]
    }
  };

  var els = {
    loading: document.getElementById('care-gap-loading'),
    error: document.getElementById('care-gap-error'),
    body: document.getElementById('care-gap-body'),
    summary: document.getElementById('care-gap-summary'),
    warning: document.getElementById('care-gap-warning'),
    confirmed: document.getElementById('care-gap-confirmed'),
    list: document.getElementById('care-gap-list'),
    set: document.getElementById('care-gap-set')
  };

  function esc(s) {
    var d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  }

  function showOnly(which) {
    els.loading.style.display = which === 'loading' ? 'block' : 'none';
    els.error.style.display = which === 'error' ? 'block' : 'none';
    els.body.style.display = which === 'body' ? 'block' : 'none';
  }

  function render() {
    var d = DATA[scenario];
    var gap = 0, unknown = 0;
    d.items.forEach(function (it) {
      if (it[1] === 'gap') gap++;
      if (it[1] === 'unknown') unknown++;
    });
    /* "ไม่ทราบ" ไม่นับเป็นขาดหรือปกติ — แสดงแยกเสมอ (FR-22) */
    els.summary.innerHTML = 'พบ <b>' + gap + '</b> รายการที่ขาด · <b>' + unknown + '</b> รายการที่ไม่ทราบ (ข้อมูลไม่พอ ไม่นับเป็นขาดหรือปกติ)';
    els.set.textContent = 'ชุดเกณฑ์ที่ใช้: ' + d.setCode;
    els.warning.style.display = d.warning ? 'block' : 'none';
    els.confirmed.style.display = d.warning ? 'none' : 'block';
    els.confirmed.textContent = d.confirmation || '';
    els.list.innerHTML = d.items.map(function (it) {
      var s = STATUS[it[1]];
      return '<tr><td>' + esc(it[0]) + '</td><td><span class="badge ' + s.cls + '">' + s.label + '</span></td><td>' + esc(it[2]) + '</td></tr>';
    }).join('');
    showOnly('body');
  }

  var timer = null;
  function load() {
    showOnly('loading');
    if (timer) clearTimeout(timer);
    /* จำลองการเรียกแยกหลังผลประเมินความเสี่ยงแสดงแล้ว (OP-22) */
    timer = setTimeout(render, 900);
  }

  function fail(msg) {
    if (timer) clearTimeout(timer);
    els.error.textContent = '✕ ' + msg;
    showOnly('error');
  }

  window.cgSimulate = function (mode) {
    if (mode === 'reload') return load();
    if (mode === 'warning' || mode === 'confirmed') { scenario = mode; return render(); }
    if (mode === 'hosxp') return fail('ไม่สามารถเชื่อมต่อฐานข้อมูล HosXP เพื่อดึงข้อมูลสำหรับประเมิน care gap ได้ในขณะนี้ (NFR-08) — ผลประเมินความเสี่ยงด้านบนยังแสดงตามปกติ');
    if (mode === 'noset') return fail('ไม่มีชุดเกณฑ์ ncd_* สถานะรับรองแล้ว จึงยังประเมิน care gap ไม่ได้ (NFR-04) — ผลประเมินความเสี่ยงด้านบนยังแสดงตามปกติ');
    if (mode === 'notfound') return fail('ไม่พบผู้ป่วยที่ต้องการประเมิน care gap');
  };

  load();
})();
