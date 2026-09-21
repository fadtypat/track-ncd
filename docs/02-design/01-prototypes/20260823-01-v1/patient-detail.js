/**
 * ใช้ร่วมกันระหว่าง patient-detail-risk.html และ patient-detail-normal.html — ทั้งสองหน้ามี
 * โครงสร้าง element ID เดียวกัน (patient-name, trend-head/body, visit-tabs/panels, risk-summary-card
 * ฯลฯ) จึงแชร์ไฟล์นี้ได้ อ่าน HN จาก ?hn= แล้วดึงข้อมูลจริงจาก backend GET /patients/:hn (OP-06)
 * แล้วเรียก GET /patients/:hn/visits/:vn/risk-assessment (OP-07) ต่อสำหรับ visit ล่าสุด เพื่อแสดงผล
 * วิเคราะห์ความเสี่ยงโรคแทรกซ้อนจริง — เกณฑ์ที่ใช้เปรียบเทียบมาจาก seed script ตัวอย่าง (ดู
 * backend/scripts/seed-clinical-criteria.ts) ยังไม่ผ่านการรับรองจริงจากบุคลากรทางการแพทย์
 *
 * ตั้งใจไม่แสดง cc/hpi/pmh/symptom (บันทึกอาการแบบ free-text) — ดูเหตุผลที่
 * backend/src/repositories/hosxpPatients.repository.ts (พบชื่อคนจริงหลงเหลืออยู่บางแถวแม้ข้อมูล
 * ผู้ป่วยหลักจะ anonymize แล้วก็ตาม) endpoint จึงไม่ส่งฟิลด์เหล่านี้มาตั้งแต่ต้น
 */
(function () {
  var API_BASE = 'http://localhost:8080';

  /* OP-04: ทุก fetch ไปยัง /patients/:hn* ต้องแนบ Authorization: Bearer <idToken> จาก session ที่
     login.html เก็บไว้ใน localStorage ตอน login สำเร็จ — ไม่มี session เลย = ยังไม่ได้ login เลย
     ให้เด้งกลับไปหน้า login ทันที (ไม่ fetch อะไรเลย) */
  function getSession() {
    try { return JSON.parse(localStorage.getItem('ncdSession') || 'null'); } catch (e) { return null; }
  }

  function authHeaders(session) {
    return { Authorization: 'Bearer ' + session.idToken };
  }

  function qs(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  function escapeHtml(str) {
    var div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  function fmtNum(v) {
    return v == null ? '—' : String(v);
  }

  window.openOtherHN = function () {
    var input = document.getElementById('other-hn-input');
    var hn = input && input.value.trim();
    if (!hn) return;
    window.location.href = window.location.pathname + '?hn=' + encodeURIComponent(hn);
  };

  window.showVisit = function (n) {
    document.querySelectorAll('.visit-panel').forEach(function (panel) {
      panel.classList.toggle('active', panel.getAttribute('data-index') === String(n));
    });
    document.querySelectorAll('.visit-tab').forEach(function (tab) {
      tab.classList.toggle('active', tab.getAttribute('data-index') === String(n));
    });
  };

  window.simulateHosxpDownDetail = function () {
    var banner = document.getElementById('banner-hosxp-down-detail');
    if (banner) {
      banner.textContent = '✕ ไม่สามารถเชื่อมต่อฐานข้อมูล HosXP เพื่อดึงข้อมูล visit/ผลแล็บล่าสุดได้ในขณะนี้ (NFR-08) — กรุณาลองใหม่ภายหลัง หรือติดต่อผู้ดูแลระบบ';
      banner.classList.add('show');
    }
    var section = document.getElementById('clinical-data-section');
    var unavailable = document.getElementById('clinical-data-unavailable');
    if (section) section.style.display = 'none';
    if (unavailable) unavailable.style.display = 'block';
  };

  function showError(message) {
    var banner = document.getElementById('banner-hosxp-down-detail');
    if (banner) {
      banner.textContent = '✕ ' + message;
      banner.classList.add('show');
    }
    var section = document.getElementById('clinical-data-section');
    var unavailable = document.getElementById('clinical-data-unavailable');
    if (section) section.style.display = 'none';
    if (unavailable) unavailable.style.display = 'block';
  }

  function renderHeader(patient) {
    document.title = patient.fullName + ' — ระบบ NCDs';

    var nameEl = document.getElementById('patient-name');
    if (nameEl) nameEl.textContent = patient.fullName;

    var metaEl = document.getElementById('patient-meta-line');
    if (metaEl) {
      metaEl.textContent = 'HN ' + patient.hn + ' · ' + patient.sex + ' · อายุ ' +
        (patient.age == null ? 'ไม่ทราบ' : patient.age + ' ปี');
    }

    var tagsEl = document.getElementById('patient-tags');
    if (tagsEl) {
      var latest = patient.visits[0];
      var html = latest
        ? latest.diagnosisCodes.map(function (c) {
            return '<span class="badge badge-disease">' + escapeHtml(c) + '</span>';
          }).join('')
        : '';
      if (patient.drugAllergy) {
        html += '<span class="badge badge-neutral">แพ้ยา: ' + escapeHtml(patient.drugAllergy) + '</span>';
      }
      tagsEl.innerHTML = html || '<span class="text-muted">ไม่มีรหัสวินิจฉัย</span>';
    }

    var otherHnInput = document.getElementById('other-hn-input');
    if (otherHnInput) otherHnInput.placeholder = 'เช่น ' + patient.hn;
  }

  function renderTrendTable(visitsNewestFirst) {
    var head = document.getElementById('trend-head');
    var body = document.getElementById('trend-body');
    if (!head || !body) return;

    var chron = visitsNewestFirst.slice().reverse(); // ตารางแนวโน้มเรียงเก่า -> ใหม่ (ซ้าย -> ขวา)

    head.innerHTML = '<tr><th>พารามิเตอร์</th>' +
      chron.map(function (v, i) {
        return '<th>VISIT ' + (i + 1) + '<span class="visit-date">' + escapeHtml(v.date || '—') + '</span></th>';
      }).join('') +
      '<th>แนวโน้ม</th></tr>';

    var vitalRows = [
      { label: 'น้ำหนัก (kg)', get: function (v) { return v.weight; } },
      { label: 'BMI', get: function (v) { return v.bmi; } },
      { label: 'รอบเอว (cm)', get: function (v) { return v.waist; } },
      { label: 'SBP (mmHg)', get: function (v) { return v.bpSystolic; } },
      { label: 'DBP (mmHg)', get: function (v) { return v.bpDiastolic; } },
    ];

    var labNames = [];
    chron.forEach(function (v) {
      v.labResults.forEach(function (r) {
        if (labNames.indexOf(r.name) === -1) labNames.push(r.name);
      });
    });

    function labValueFor(visit, name) {
      for (var i = 0; i < visit.labResults.length; i++) {
        if (visit.labResults[i].name === name) return visit.labResults[i].value;
      }
      return null;
    }

    function rowHtml(label, values) {
      return '<tr><td class="param-name">' + escapeHtml(label) + '</td>' +
        values.map(function (v) { return '<td class="val">' + (v == null ? '—' : escapeHtml(v)) + '</td>'; }).join('') +
        '<td class="trend">—</td></tr>';
    }

    var rowsHtml = '';
    vitalRows.forEach(function (row) {
      var values = chron.map(row.get);
      if (values.every(function (v) { return v == null; })) return;
      rowsHtml += rowHtml(row.label, values);
    });
    labNames.forEach(function (name) {
      rowsHtml += rowHtml(name, chron.map(function (v) { return labValueFor(v, name); }));
    });

    body.innerHTML = rowsHtml || '<tr><td colspan="' + (chron.length + 2) + '" class="text-muted">ไม่มีข้อมูล</td></tr>';
  }

  function renderVisitTabsAndPanels(visitsNewestFirst) {
    var tabsEl = document.getElementById('visit-tabs');
    var panelsEl = document.getElementById('visit-panels');
    if (!tabsEl || !panelsEl) return;

    if (!visitsNewestFirst.length) {
      tabsEl.innerHTML = '';
      panelsEl.innerHTML = '<p class="text-muted">ไม่มีข้อมูล visit สำหรับผู้ป่วยรายนี้</p>';
      return;
    }

    var tabsHtml = '';
    var panelsHtml = '';
    visitsNewestFirst.forEach(function (v, i) {
      var idx = i + 1;
      var active = i === 0 ? ' active' : '';

      tabsHtml += '<button type="button" class="visit-tab' + active + '" data-index="' + idx + '" onclick="showVisit(' + idx + ')">' +
        '<span class="vt-title">visit ' + idx + '</span><span class="vt-date">' + escapeHtml(v.date || '—') + '</span></button>';

      var labChips = v.labResults.map(function (r) {
        return '<div class="lab-chip" style="border-color: var(--border);"><span class="lv">' + escapeHtml(r.value) +
          '</span><span class="lk">' + escapeHtml(r.name) + (r.unit ? ' ' + escapeHtml(r.unit) : '') + '</span></div>';
      }).join('') || '<p class="text-muted">ไม่มีผลแล็บใน visit นี้</p>';

      var dxRows = v.diagnosisCodes.map(function (c) {
        return '<div class="dx-row"><span><span class="icd-chip">' + escapeHtml(c) + '</span></span></div>';
      }).join('') || '<p class="text-muted">ไม่มีรหัสวินิจฉัย</p>';

      var weightHeight = (v.weight == null ? '—' : v.weight + ' kg') + (v.height == null ? '' : ' / ' + v.height + ' cm');
      var bp = (v.bpSystolic == null && v.bpDiastolic == null) ? '—' : (fmtNum(v.bpSystolic) + '/' + fmtNum(v.bpDiastolic) + ' mmHg');

      panelsHtml += '<div class="visit-panel' + active + '" data-index="' + idx + '" id="visit-' + idx + '">' +
        '<div class="visit-detail-grid">' +
          '<div>' +
            '<h3 class="text-h2">ข้อมูลคลินิก (visit ' + idx + ')</h3>' +
            '<div class="kv-row"><span class="text-secondary">VN</span><span>' + escapeHtml(v.vn) + '</span></div>' +
            '<div class="kv-row"><span class="text-secondary">วันที่</span><span>' + escapeHtml(v.date || '—') + '</span></div>' +
            '<div class="kv-row"><span class="text-secondary">แพทย์ (รหัส)</span><span>' + escapeHtml(v.doctor || '—') + '</span></div>' +
            '<div class="kv-row"><span class="text-secondary">น้ำหนัก/ส่วนสูง</span><span>' + weightHeight + '</span></div>' +
            '<div class="kv-row"><span class="text-secondary">BMI</span><span>' + fmtNum(v.bmi) + '</span></div>' +
            '<div class="kv-row"><span class="text-secondary">รอบเอว</span><span>' + (v.waist == null ? '—' : v.waist + ' cm') + '</span></div>' +
            '<div class="kv-row"><span class="text-secondary">BP</span><span>' + bp + '</span></div>' +
          '</div>' +
          '<div>' +
            '<h3 class="text-h2">ผลแล็บ</h3>' +
            '<div class="lab-grid">' + labChips + '</div>' +
          '</div>' +
          '<div>' +
            '<h3 class="text-h2">การวินิจฉัย (ICD-10)</h3>' +
            dxRows +
            '<h3 class="text-h2" style="margin-top: var(--sp-5);">ยาที่ได้รับ</h3>' +
            '<p class="text-muted">ไม่มีข้อมูลยาในชุดข้อมูลนี้ (ไม่ได้ import ตารางยาจาก trackncd.sql)</p>' +
          '</div>' +
        '</div>' +
      '</div>';
    });

    tabsEl.innerHTML = tabsHtml;
    panelsEl.innerHTML = panelsHtml;
  }

  var STATUS_LABEL = {
    at_risk: 'เข้าเกณฑ์ความเสี่ยง',
    not_at_risk: 'ไม่เข้าเกณฑ์',
    insufficient_data: 'ข้อมูลไม่เพียงพอสำหรับประเมิน',
  };
  var STATUS_TONE = {
    at_risk: 'critical',
    not_at_risk: 'safe',
    insufficient_data: 'unknown',
  };
  var OPERATOR_SYMBOL = { gt: '>', lt: '<', gte: '≥', lte: '≤' };

  function renderRiskSummary(results) {
    var levelEl = document.getElementById('risk-summary-level');
    var lineEl = document.getElementById('risk-summary-line');
    var cardEl = document.getElementById('risk-summary-card');
    if (!levelEl || !lineEl || !cardEl) return;

    var atRisk = results.filter(function (r) { return r.status === 'at_risk'; });
    var insufficient = results.filter(function (r) { return r.status === 'insufficient_data'; });

    cardEl.classList.remove('level-critical', 'level-safe');
    if (atRisk.length > 0) {
      cardEl.classList.add('level-critical');
      levelEl.textContent = 'พบความเสี่ยง ' + atRisk.length + ' รายการ';
      lineEl.textContent = atRisk.map(function (r) { return r.relatedComplicationName; }).join(', ');
    } else if (results.length === 0) {
      levelEl.textContent = 'ไม่มีเกณฑ์ที่เกี่ยวข้อง';
      lineEl.textContent = 'ไม่พบ ClinicalCriteria สถานะ "รับรองแล้ว" ที่ตรงกับกลุ่มโรค NCDs ของผู้ป่วยรายนี้ (ไม่ใช่ error — ตาม api-spec.md § OP-07)';
    } else {
      cardEl.classList.add('level-safe');
      levelEl.textContent = 'ไม่พบความเสี่ยง';
      lineEl.textContent = 'ค่าผล lab ของ visit นี้อยู่ในเกณฑ์ปกติเทียบกับเกณฑ์ที่รับรองแล้ว';
    }
    if (insufficient.length > 0) {
      lineEl.textContent += (lineEl.textContent ? ' — ' : '') + insufficient.length + ' เกณฑ์ข้อมูลไม่เพียงพอสำหรับประเมิน';
    }
  }

  function renderRiskDetailBody(results) {
    var bodyEl = document.getElementById('risk-detail-body');
    if (!bodyEl) return;

    if (!results.length) {
      bodyEl.innerHTML = '<p class="text-muted">ไม่มี ClinicalCriteria สถานะ "รับรองแล้ว" ที่เกี่ยวข้องกับกลุ่มโรค NCDs ของผู้ป่วยรายนี้</p>';
      return;
    }

    bodyEl.innerHTML = results.map(function (r) {
      var tone = STATUS_TONE[r.status];
      var detail = r.status === 'at_risk'
        ? 'ค่า lab: <b>' + escapeHtml(r.causingLabValue) + ' ' + escapeHtml(r.unit) + '</b> (เกณฑ์: ' +
          escapeHtml(r.labParameter) + ' ' + OPERATOR_SYMBOL[r.comparisonOperator] + ' ' + escapeHtml(r.thresholdValue) + ' ' + escapeHtml(r.unit) + ')'
        : 'พารามิเตอร์: ' + escapeHtml(r.labParameter) + ' (เกณฑ์: ' + OPERATOR_SYMBOL[r.comparisonOperator] + ' ' + escapeHtml(r.thresholdValue) + ' ' + escapeHtml(r.unit) + ')';

      return '<div class="risk-meter">' +
        '<div class="rm-head"><span class="name">' + escapeHtml(r.relatedComplicationName || r.labParameter) + '</span>' +
        '<span class="pct ' + tone + '">' + STATUS_LABEL[r.status] + '</span></div>' +
        '<p class="text-muted" style="margin:0 0 var(--sp-3) 0; font-size: var(--text-label);">' + detail + '</p>' +
        '</div>';
    }).join('');
  }

  function loadAndRenderRiskAssessment(hn, vn, session) {
    fetch(API_BASE + '/patients/' + encodeURIComponent(hn) + '/visits/' + encodeURIComponent(vn) + '/risk-assessment', {
      headers: authHeaders(session)
    })
      .then(function (res) {
        if (!res.ok) throw new Error('backend ตอบกลับ HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        renderRiskSummary(data.results);
        renderRiskDetailBody(data.results);
      })
      .catch(function (err) {
        var levelEl = document.getElementById('risk-summary-level');
        if (levelEl) levelEl.textContent = 'วิเคราะห์ไม่สำเร็จ';
        var lineEl = document.getElementById('risk-summary-line');
        if (lineEl) lineEl.textContent = err.message;
      });
  }

  function init() {
    var session = getSession();
    if (!session) {
      window.location.href = 'login.html';
      return;
    }

    var hn = qs('hn');
    if (!hn) {
      var nameEl = document.getElementById('patient-name');
      if (nameEl) nameEl.textContent = 'ยังไม่ได้ระบุ HN';
      var metaEl = document.getElementById('patient-meta-line');
      if (metaEl) metaEl.textContent = 'เปิดหน้านี้ผ่านปุ่ม "ดูประวัติ" ในหน้ารายชื่อผู้ป่วย หรือเติม ?hn=<HN จริง> ต่อท้าย URL';
      showError('ไม่ได้ระบุ HN ใน URL');
      return;
    }

    /* OP-04: 401 = session หมดอายุ/ไม่ถูกต้อง -> เด้งกลับไป login (แก้ไขเมื่อ 2026-09-13: NFR-02
       ผ่อนคลายแล้ว — แพทย์/พยาบาล/ผู้ดูแลระบบที่ login อยู่เห็นข้อมูลผู้ป่วยได้ทุกคนเสมอ ไม่มี
       PatientAccessGrant มาเกี่ยวข้องกับ endpoint นี้อีกต่อไป จึง backend จะไม่ตอบ 403 จากเส้นทางนี้
       แล้ว — คงการจัดการ 403 ไว้เป็น fallback เผื่ออนาคตเท่านั้น ไม่ใช่ path ที่ใช้งานจริงแล้ว) */
    fetch(API_BASE + '/patients/' + encodeURIComponent(hn), { headers: authHeaders(session) })
      .then(function (res) {
        if (res.status === 401) {
          localStorage.removeItem('ncdSession');
          window.location.href = 'login.html';
          throw new Error('session หมดอายุ');
        }
        if (res.status === 403) {
          window.location.href = 'access-denied.html?hn=' + encodeURIComponent(hn);
          throw new Error('ไม่มีสิทธิ์เข้าถึง');
        }
        if (res.status === 404) throw new Error('ไม่พบผู้ป่วย HN ' + hn + ' ใน Firestore');
        if (!res.ok) throw new Error('backend ตอบกลับ HTTP ' + res.status);
        return res.json();
      })
      .then(function (patient) {
        renderHeader(patient);
        renderTrendTable(patient.visits);
        renderVisitTabsAndPanels(patient.visits);
        if (patient.visits.length > 0) {
          loadAndRenderRiskAssessment(patient.hn, patient.visits[0].vn, session);
        } else {
          renderRiskSummary([]);
          renderRiskDetailBody([]);
        }
      })
      .catch(function (err) {
        showError('โหลดข้อมูลผู้ป่วยไม่สำเร็จ (' + err.message + ') — ตรวจสอบว่ารัน `npm run dev` ใน backend/ อยู่ที่ http://localhost:8080 หรือไม่');
      });
  }

  init();
})();
