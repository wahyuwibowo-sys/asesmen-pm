import { AssessmentPackage, SchoolSettings, Subject } from '../types';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function downloadStandaloneAssessmentHtml(
  pkg: AssessmentPackage,
  subject: Subject | undefined,
  teacherName: string,
  school: SchoolSettings
): void {
  const configMapel = {
    schoolName: school.schoolName,
    academicYear: school.academicYear,
    semester: school.semester,
    subjectName: subject?.name || 'Mata Pelajaran',
    subjectCode: subject?.code || '-',
    teacherName,
    kelasTarget: pkg.kelasTarget,
    topic: pkg.topic,
    learningObjectives: pkg.learningObjectives,
    durationMinutes: pkg.durationMinutes,
    token: pkg.token,
  };

  const payload = {
    CONFIG_MAPEL: configMapel,
    BANK_AWAL: {
      questions: pkg.initialQuestions,
      readinessRule: pkg.readinessRule,
    },
    MODUL_FORMATIF: pkg.formative,
    BANK_SUMATIF: pkg.sumatifQuestions,
  };

  // Safely serialize JSON for inline <script>
  const serializedPayload = JSON.stringify(payload).replace(/</g, '\\u003c');

  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(pkg.topic)} — ${escapeHtml(school.schoolName)}</title>
  <style>
    :root {
      --navy: #0f2942;
      --navy-light: #163a5c;
      --teal: #0d9488;
      --bg: #f8fafc;
      --card: #ffffff;
      --border: #e2e8f0;
      --text: #0f172a;
      --muted: #64748b;
      --danger: #dc2626;
      --success: #059669;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .header {
      background: var(--navy);
      color: #fff;
      padding: 18px 24px;
    }
    .header-inner {
      max-width: 960px;
      margin: 0 auto;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .header small { color: #5eead4; font-weight: 600; display: block; }
    .header h1 { margin: 4px 0 0; font-size: 1.25rem; }
    .container { max-width: 960px; margin: 24px auto; padding: 0 16px 64px; }
    .tabs {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 8px;
      margin-bottom: 20px;
    }
    @media (max-width: 720px) {
      .tabs { grid-template-columns: repeat(2, 1fr); }
    }
    .tab-btn {
      padding: 10px 12px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: #fff;
      font-weight: 600;
      font-size: 0.82rem;
      cursor: pointer;
      color: var(--muted);
    }
    .tab-btn.active {
      background: var(--navy);
      color: #fff;
      border-color: var(--navy);
    }
    .tab-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 24px;
      margin-bottom: 16px;
    }
    .label { display: block; font-size: 0.82rem; font-weight: 600; margin-bottom: 6px; color: #334155; }
    input[type="text"], textarea, select {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      font-size: 0.92rem;
      font-family: inherit;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 10px 18px;
      border-radius: 10px;
      border: none;
      font-weight: 600;
      font-size: 0.88rem;
      cursor: pointer;
      background: var(--navy);
      color: #fff;
    }
    .btn-teal { background: var(--teal); }
    .btn-outline { background: #fff; color: var(--text); border: 1px solid #cbd5e1; }
    .opt-box {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 12px;
      border: 1px solid var(--border);
      border-radius: 10px;
      margin-top: 8px;
      cursor: pointer;
    }
    .opt-box:hover { background: #f1f5f9; }
    .alert {
      padding: 14px 16px;
      border-radius: 12px;
      margin-bottom: 16px;
      font-size: 0.88rem;
    }
    .alert-info { background: #f0fdfa; border: 1px solid #99f6e4; color: #115e59; }
    .alert-danger { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; }
    .timer-bar {
      position: sticky;
      top: 8px;
      z-index: 20;
      background: var(--navy);
      color: #fff;
      padding: 12px 16px;
      border-radius: 12px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      font-family: ui-monospace, monospace;
    }
    .hidden { display: none !important; }
    @media print {
      .no-print { display: none !important; }
      .card { border: 1px solid #94a3b8; }
    }
  </style>
</head>
<body>
  <header class="header no-print">
    <div class="header-inner">
      <div>
        <small>${escapeHtml(school.schoolName)} · ${escapeHtml(configMapel.subjectName)} · ${escapeHtml(pkg.kelasTarget)}</small>
        <h1>${escapeHtml(pkg.topic)}</h1>
      </div>
      <div style="font-size:0.82rem;opacity:0.9;">Pengampu: ${escapeHtml(teacherName)}</div>
    </div>
  </header>

  <main class="container">
    <div class="tabs no-print" id="tabNav">
      <button type="button" class="tab-btn active" onclick="goTab('identitas')">1. Identitas</button>
      <button type="button" class="tab-btn" id="btnTabAwal" disabled onclick="goTab('awal')">2. Asesmen Awal</button>
      <button type="button" class="tab-btn" id="btnTabFormatif" disabled onclick="goTab('formatif')">3. Formatif & Refleksi</button>
      <button type="button" class="tab-btn" id="btnTabSumatif" disabled onclick="goTab('sumatif')">4. Sumatif</button>
      <button type="button" class="tab-btn" id="btnTabRekap" disabled onclick="goTab('rekap')">5. Rekap Hasil</button>
    </div>

    <section id="tab-identitas" class="card">
      <h2 style="margin-top:0;">Identitas Murid & Tujuan Pembelajaran</h2>
      <p style="font-size:0.9rem;color:#475569;">${escapeHtml(pkg.learningObjectives || 'Ikuti seluruh rangkaian asesmen pembelajaran mendalam secara berurutan.')}</p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:16px;">
        <div>
          <label class="label">Nama Lengkap Murid</label>
          <input type="text" id="inpNama" placeholder="Nama lengkap sesuai absen" />
        </div>
        <div>
          <label class="label">Kelas / Kompetensi</label>
          <input type="text" id="inpKelas" value="${escapeHtml(pkg.kelasTarget)}" />
        </div>
        <div>
          <label class="label">NISN / Nomor Absen</label>
          <input type="text" id="inpNisn" placeholder="Contoh: 0084512901" />
        </div>
      </div>
      <div style="margin-top:18px;">
        <button type="button" class="btn btn-teal" onclick="submitIdentitas()">Mulai Tahap 1: Asesmen Awal</button>
      </div>
    </section>

    <section id="tab-awal" class="card hidden"></section>
    <section id="tab-formatif" class="card hidden"></section>
    <section id="tab-sumatif" class="card hidden"></section>
    <section id="tab-rekap" class="card hidden"></section>
  </main>

  <script>
    const DATA = ${serializedPayload};
    const STORAGE_KEY = 'deep_assessment_standalone_' + ${JSON.stringify(pkg.id)};
    let state = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') || {
      student: { nama: '', kelas: DATA.CONFIG_MAPEL.kelasTarget, nisn: '' },
      awalAnswers: {},
      awalResult: null,
      formatif: { caseAnalysis: '', checkedIds: [], reflections: {}, questionAnswers: {} },
      formatifDone: false,
      formatifResult: null,
      sumatifStarted: false,
      sumatifDone: false,
      sumatifAnswers: {},
      sumatifResult: null,
      tabViolations: 0,
      violationLogs: []
    };
    if (!state.formatif.questionAnswers) state.formatif.questionAnswers = {};
    let timerHandle = null;
    let secondsLeft = DATA.CONFIG_MAPEL.durationMinutes * 60;
    let lastViolationTs = 0;

    function esc(s) {
      return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    function saveState() {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }

    function syncTabs() {
      document.getElementById('btnTabAwal').disabled = !state.student.nama;
      document.getElementById('btnTabFormatif').disabled = !state.awalResult;
      document.getElementById('btnTabSumatif').disabled = !state.formatifDone;
      document.getElementById('btnTabRekap').disabled = !state.sumatifDone;
    }

    function goTab(name) {
      const names = ['identitas', 'awal', 'formatif', 'sumatif', 'rekap'];
      names.forEach((n, idx) => {
        document.getElementById('tab-' + n).classList.toggle('hidden', n !== name);
        document.getElementById('tabNav').children[idx].classList.toggle('active', n === name);
      });
      if (name === 'awal') renderAwal();
      if (name === 'formatif') renderFormatif();
      if (name === 'sumatif') renderSumatif();
      if (name === 'rekap') renderRekap();
    }

    function submitIdentitas() {
      const nama = document.getElementById('inpNama').value.trim();
      const kelas = document.getElementById('inpKelas').value.trim();
      const nisn = document.getElementById('inpNisn').value.trim();
      if (!nama) { alert('Mohon isi nama lengkap terlebih dahulu.'); return; }
      state.student = { nama, kelas, nisn };
      saveState();
      syncTabs();
      goTab('awal');
    }

    function getMapByName(mapName) {
      if (mapName === 'awal') return state.awalAnswers;
      if (mapName === 'formatif') return state.formatif.questionAnswers;
      return state.sumatifAnswers;
    }

    function setSingleAns(mapName, qId, val) {
      getMapByName(mapName)[qId] = val;
      saveState();
    }

    function togglePgkAns(mapName, qId, optId) {
      const map = getMapByName(mapName);
      const arr = Array.isArray(map[qId]) ? map[qId] : [];
      const i = arr.indexOf(optId);
      if (i >= 0) arr.splice(i, 1); else arr.push(optId);
      map[qId] = arr;
      saveState();
    }

    function setBsmAns(mapName, qId, stId, val) {
      const map = getMapByName(mapName);
      if (!map[qId] || typeof map[qId] !== 'object' || Array.isArray(map[qId])) map[qId] = {};
      if (val === 'true') map[qId][stId] = true;
      else if (val === 'false') map[qId][stId] = false;
      else delete map[qId][stId];
      saveState();
    }

    function setJodohAns(mapName, qId, pairId, val) {
      const map = getMapByName(mapName);
      if (!map[qId] || typeof map[qId] !== 'object' || Array.isArray(map[qId])) map[qId] = {};
      if (val) map[qId][pairId] = val;
      else delete map[qId][pairId];
      saveState();
    }

    function shuffleMatching(qId, pairs) {
      const list = (pairs || []).map(p => ({ pairId: p.id, text: p.rightText }));
      if (list.length <= 1) return list;
      let seed = 0;
      for (let i = 0; i < String(qId).length; i++) {
        seed = (seed * 31 + String(qId).charCodeAt(i)) >>> 0;
      }
      for (let i = list.length - 1; i > 0; i--) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const j = seed % (i + 1);
        const tmp = list[i];
        list[i] = list[j];
        list[j] = tmp;
      }
      if (list.every((item, idx) => item.pairId === pairs[idx].id)) {
        const first = list.shift();
        list.push(first);
      }
      return list;
    }

    function isAnswered(q, val) {
      const qType = q.type || 'pg';
      if (val === undefined || val === null) return false;
      if (qType === 'pg' || qType === 'uraian') return typeof val === 'string' && val.trim().length > 0;
      if (qType === 'pgk') return Array.isArray(val) && val.length > 0;
      if (qType === 'bsm') {
        if (typeof val !== 'object' || Array.isArray(val)) return false;
        const need = (q.statements || []).length;
        return need > 0 ? Object.keys(val).length >= need : Object.keys(val).length > 0;
      }
      if (qType === 'jodoh') {
        if (typeof val !== 'object' || Array.isArray(val)) return false;
        const pairs = q.matchingPairs || [];
        const filled = Object.values(val).filter(v => typeof v === 'string' && v.trim().length > 0).length;
        return pairs.length > 0 ? filled >= pairs.length : filled > 0;
      }
      return false;
    }

    function scoreQuestion(q, ans, allowWeightedPg) {
      const qType = q.type || 'pg';
      if (qType === 'pg' && allowWeightedPg && !q.correctOptionId) {
        const picked = (q.options || []).find(o => o.id === ans);
        return picked && typeof picked.score === 'number' ? picked.score : 0;
      }
      const pts = q.points || 10;
      if (qType === 'pg') return ans === q.correctOptionId ? pts : 0;
      if (qType === 'pgk' && Array.isArray(ans)) {
        const c = q.correctOptionIds || [];
        if (c.length === 0) return 0;
        const hits = ans.filter(x => c.includes(x)).length;
        const bad = ans.filter(x => !c.includes(x)).length;
        if (hits === c.length && bad === 0) return pts;
        return Math.max(0, Math.round(((hits / Math.max(1, c.length)) - bad / Math.max(1, (q.options||[]).length - c.length)) * pts));
      }
      if (qType === 'bsm' && ans && typeof ans === 'object' && !Array.isArray(ans)) {
        const sts = q.statements || [];
        if (sts.length === 0) return 0;
        const ok = sts.filter(s => ans[s.id] === s.isTrue).length;
        return Math.round((ok / sts.length) * pts);
      }
      if (qType === 'jodoh' && ans && typeof ans === 'object' && !Array.isArray(ans)) {
        const pairs = q.matchingPairs || [];
        if (pairs.length === 0) return 0;
        const ok = pairs.filter(p => ans[p.id] === p.id).length;
        return Math.round((ok / pairs.length) * pts);
      }
      if (qType === 'uraian' && typeof ans === 'string') {
        const kws = (q.keywords || []).map(k => k.toLowerCase()).filter(Boolean);
        const lower = ans.toLowerCase();
        if (kws.length === 0) return ans.trim().length >= 20 ? pts : Math.round(pts * 0.5);
        return Math.round((kws.filter(k => lower.includes(k)).length / kws.length) * pts);
      }
      return 0;
    }

    function renderQuestionControls(q, mapName) {
      const qType = q.type || 'pg';
      const curVal = getMapByName(mapName)[q.id];
      let out = '';
      if (qType === 'pg') {
        (q.options || []).forEach(o => {
          const chk = curVal === o.id ? 'checked' : '';
          out += '<label class="opt-box"><input type="radio" name="' + mapName + '_' + q.id + '" ' + chk + ' onchange="setSingleAns(\\'' + mapName + '\\',\\'' + q.id + '\\',\\'' + o.id + '\\')" /><span>' + esc(o.text) + '</span></label>';
        });
      } else if (qType === 'pgk') {
        const cur = Array.isArray(curVal) ? curVal : [];
        (q.options || []).forEach(o => {
          const chk = cur.includes(o.id) ? 'checked' : '';
          out += '<label class="opt-box"><input type="checkbox" ' + chk + ' onchange="togglePgkAns(\\'' + mapName + '\\',\\'' + q.id + '\\',\\'' + o.id + '\\')" /><span>' + esc(o.text) + '</span></label>';
        });
      } else if (qType === 'bsm') {
        const cur = curVal && typeof curVal === 'object' && !Array.isArray(curVal) ? curVal : {};
        (q.statements || []).forEach((s, idx) => {
          out += '<div style="margin-top:8px;padding:10px;border:1px solid #e2e8f0;border-radius:10px;">' +
            '<div>' + (idx+1) + '. ' + esc(s.text) + '</div>' +
            '<select style="max-width:180px;margin-top:6px;" onchange="setBsmAns(\\'' + mapName + '\\',\\'' + q.id + '\\',\\'' + s.id + '\\',this.value)">' +
            '<option value="">-- Pilih --</option>' +
            '<option value="true" ' + (cur[s.id]===true?'selected':'') + '>Benar</option>' +
            '<option value="false" ' + (cur[s.id]===false?'selected':'') + '>Salah</option></select></div>';
        });
      } else if (qType === 'jodoh') {
        const cur = curVal && typeof curVal === 'object' && !Array.isArray(curVal) ? curVal : {};
        const pairs = q.matchingPairs || [];
        const choices = shuffleMatching(q.id, pairs);
        pairs.forEach((p, idx) => {
          let optsHtml = '<option value="">-- Pilih pasangan --</option>';
          choices.forEach((c, cIdx) => {
            const sel = cur[p.id] === c.pairId ? 'selected' : '';
            optsHtml += '<option value="' + esc(c.pairId) + '" ' + sel + '>' + String.fromCharCode(65 + cIdx) + '. ' + esc(c.text) + '</option>';
          });
          out += '<div style="margin-top:8px;padding:10px;border:1px solid #e2e8f0;border-radius:10px;display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:center;">' +
            '<div>' + (idx+1) + '. ' + esc(p.leftText) + '</div>' +
            '<select onchange="setJodohAns(\\'' + mapName + '\\',\\'' + q.id + '\\',\\'' + p.id + '\\',this.value)">' + optsHtml + '</select></div>';
        });
      } else {
        const val = typeof curVal === 'string' ? curVal : '';
        out += '<textarea rows="4" oninput="setSingleAns(\\'' + mapName + '\\',\\'' + q.id + '\\',this.value)">' + esc(val) + '</textarea>';
      }
      return out;
    }

    function renderAwal() {
      const el = document.getElementById('tab-awal');
      if (state.awalResult) {
        el.innerHTML = '<h2 style="margin-top:0;">Hasil Pemetaan Kesiapan Awal</h2>' +
          '<div class="alert alert-info"><strong>Kategori Kesiapan: ' + state.awalResult.level + ' (' + state.awalResult.percent + '%)</strong><br/>' + esc(state.awalResult.feedback) + '</div>' +
          '<button class="btn btn-teal" onclick="goTab(\\'formatif\\')">Lanjut ke Tahap 2: Formatif & Refleksi</button>';
        return;
      }
      let html = '<h2 style="margin-top:0;">Tahap 1: Asesmen Awal (Pemetaan Kesiapan)</h2>';
      DATA.BANK_AWAL.questions.forEach((q, i) => {
        const qType = (q.type || 'pg').toUpperCase();
        html += '<div style="margin-bottom:18px;padding-bottom:14px;border-bottom:1px solid #e2e8f0;"><p><strong>' + (i+1) + '. [' + qType + ']</strong><br/>' + esc(q.prompt).replace(/\\n/g, '<br/>') + '</p>' +
          renderQuestionControls(q, 'awal') + '</div>';
      });
      html += '<button class="btn" onclick="submitAwal()">Simpan & Lihat Pemetaan Awal</button>';
      el.innerHTML = html;
    }

    function submitAwal() {
      const qs = DATA.BANK_AWAL.questions;
      for (const q of qs) {
        if (!isAnswered(q, state.awalAnswers[q.id])) {
          alert('Lengkapi seluruh pertanyaan asesmen awal.');
          return;
        }
      }
      let score = 0, maxScore = 0;
      qs.forEach(q => {
        const qType = q.type || 'pg';
        if (qType === 'pg' && !q.correctOptionId && (q.options || []).some(o => typeof o.score === 'number')) {
          maxScore += Math.max(...q.options.map(o => o.score || 1), 0);
        } else {
          maxScore += q.points || 10;
        }
        score += scoreQuestion(q, state.awalAnswers[q.id], true);
      });
      const percent = maxScore > 0 ? Math.round((score / maxScore) * 100) : 100;
      const rule = DATA.BANK_AWAL.readinessRule;
      const level = percent <= rule.dasarMaxPercent ? 'Dasar' : percent <= rule.menengahMaxPercent ? 'Menengah' : 'Lanjut';
      const feedback = level === 'Dasar' ? rule.dasarFeedback : level === 'Menengah' ? rule.menengahFeedback : rule.lanjutFeedback;
      state.awalResult = { score, maxScore, percent, level, feedback };
      saveState();
      syncTabs();
      renderAwal();
    }

    function renderFormatif() {
      const el = document.getElementById('tab-formatif');
      const f = DATA.MODUL_FORMATIF;
      const fQuestions = f.questions || [];
      let html = '<h2 style="margin-top:0;">Tahap 2: Asesmen Formatif & Refleksi</h2>';

      if (fQuestions.length > 0) {
        html += '<h3>Latihan Formatif Terstruktur</h3>';
        fQuestions.forEach((fq, i) => {
          html += '<div style="margin-bottom:18px;padding-bottom:14px;border-bottom:1px solid #e2e8f0;"><p><strong>' + (i+1) + '. [' + fq.type.toUpperCase() + ' · ' + fq.points + ' poin]</strong><br/>' + esc(fq.prompt).replace(/\\n/g, '<br/>') + '</p>' +
            renderQuestionControls(fq, 'formatif') + '</div>';
        });
      }

      if ((f.caseScenario || '').trim() || (f.casePrompt || '').trim()) {
        html += '<div class="alert alert-info"><strong>' + esc(f.caseTitle) + '</strong><p style="margin-bottom:0;">' + esc(f.caseScenario) + '</p></div>' +
          '<label class="label">' + esc(f.casePrompt) + '</label>' +
          '<textarea id="txtCase" rows="4" oninput="state.formatif.caseAnalysis=this.value;saveState();">' + esc(state.formatif.caseAnalysis || '') + '</textarea>';
      }

      if ((f.checklistItems || []).length > 0) {
        html += '<h3>Ceklis Penilaian Diri</h3>';
        f.checklistItems.forEach(c => {
          const chk = state.formatif.checkedIds.includes(c.id) ? 'checked' : '';
          html += '<label class="opt-box"><input type="checkbox" ' + chk + ' onchange="toggleCheck(\\'' + c.id + '\\')" /><span>' + esc(c.text) + '</span></label>';
        });
      }

      if ((f.reflectionQuestions || []).length > 0) {
        html += '<h3>Jurnal Refleksi</h3>';
        f.reflectionQuestions.forEach((r, i) => {
          const val = state.formatif.reflections[r.id] || '';
          html += '<div style="margin-bottom:12px;"><label class="label">' + (i+1) + '. ' + esc(r.question) + '</label>' +
            '<textarea rows="2" oninput="state.formatif.reflections[\\'' + r.id + '\\']=this.value;saveState();">' + esc(val) + '</textarea></div>';
        });
      }

      html += '<button class="btn btn-teal" onclick="submitFormatif()">Simpan Formatif & Buka Sumatif</button>';
      el.innerHTML = html;
    }

    function toggleCheck(id) {
      const arr = state.formatif.checkedIds;
      const idx = arr.indexOf(id);
      if (idx >= 0) arr.splice(idx, 1); else arr.push(id);
      saveState();
    }

    function submitFormatif() {
      const f = DATA.MODUL_FORMATIF;
      const fQuestions = f.questions || [];
      for (const fq of fQuestions) {
        if (!isAnswered(fq, state.formatif.questionAnswers[fq.id])) {
          alert('Lengkapi seluruh soal latihan formatif.');
          return;
        }
      }
      if (((f.caseScenario || '').trim() || (f.casePrompt || '').trim()) && (state.formatif.caseAnalysis || '').trim().length < 10) {
        alert('Isi analisis studi kasus terlebih dahulu.');
        return;
      }
      let pScore = 0, pMax = 0;
      fQuestions.forEach(fq => {
        pMax += fq.points || 0;
        pScore += scoreQuestion(fq, state.formatif.questionAnswers[fq.id], false);
      });
      state.formatifResult = fQuestions.length > 0 ? { score: pScore, maxScore: pMax } : null;
      state.formatifDone = true;
      saveState();
      syncTabs();
      goTab('sumatif');
    }

    function renderSumatif() {
      const el = document.getElementById('tab-sumatif');
      if (state.sumatifDone) {
        el.innerHTML = '<h2 style="margin-top:0;">Asesmen Sumatif Telah Selesai</h2><button class="btn btn-teal" onclick="goTab(\\'rekap\\')">Buka Rekap Hasil</button>';
        return;
      }
      if (!state.sumatifStarted) {
        el.innerHTML = '<h2 style="margin-top:0;">Gerbang Asesmen Sumatif Bertoken</h2>' +
          '<p>Masukkan Token Ujian dari guru (' + DATA.CONFIG_MAPEL.durationMinutes + ' menit). Perpindahan tab akan dicatat otomatis.</p>' +
          '<input type="text" id="inpToken" placeholder="Masukkan token ujian..." style="max-width:300px;text-transform:uppercase;font-family:monospace;font-weight:700;" />' +
          '<div style="margin-top:14px;"><button class="btn" onclick="startSumatif()">Verifikasi Token & Mulai Ujian</button></div>';
        return;
      }
      let html = '<div class="timer-bar"><span>Sisa Waktu: <strong id="timerTxt"></strong></span><span>Pelanggaran Tab: <strong id="vioTxt">' + state.tabViolations + 'x</strong></span></div>';
      html += '<div id="vioAlert" class="alert alert-danger hidden">Peringatan: Anda terdeteksi berpindah tab/jendela! Aktivitas tercatat.</div>';
      DATA.BANK_SUMATIF.forEach((q, i) => {
        html += '<div style="margin-bottom:22px;padding-bottom:16px;border-bottom:1px solid #e2e8f0;">' +
          '<p><strong>' + (i+1) + '. [' + q.type.toUpperCase() + ' · ' + q.points + ' poin]</strong><br/>' + esc(q.prompt).replace(/\\n/g, '<br/>') + '</p>' +
          renderQuestionControls(q, 'sumatif') + '</div>';
      });
      html += '<button class="btn btn-teal" onclick="finishSumatif()">Kumpulkan Jawaban Sumatif</button>';
      el.innerHTML = html;
      updateTimerDisplay();
    }

    function startSumatif() {
      const inp = document.getElementById('inpToken').value.trim().toUpperCase();
      if (inp !== DATA.CONFIG_MAPEL.token.toUpperCase()) { alert('Token ujian tidak valid.'); return; }
      state.sumatifStarted = true;
      saveState();
      try { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {}
      renderSumatif();
      timerHandle = setInterval(() => {
        secondsLeft--;
        updateTimerDisplay();
        if (secondsLeft <= 0) { clearInterval(timerHandle); finishSumatif(true); }
      }, 1000);
      document.addEventListener('visibilitychange', onTabLeave);
      window.addEventListener('blur', onTabLeave);
    }

    function onTabLeave() {
      if (!state.sumatifStarted || state.sumatifDone) return;
      if (document.hidden || document.hasFocus && !document.hasFocus()) {
        const now = Date.now();
        if (now - lastViolationTs < 1200) return;
        lastViolationTs = now;
        state.tabViolations++;
        state.violationLogs.push(new Date().toLocaleTimeString('id-ID'));
        saveState();
        const vt = document.getElementById('vioTxt');
        const va = document.getElementById('vioAlert');
        if (vt) vt.textContent = state.tabViolations + 'x';
        if (va) va.classList.remove('hidden');
      }
    }

    function updateTimerDisplay() {
      const el = document.getElementById('timerTxt');
      if (!el) return;
      const m = Math.floor(secondsLeft / 60);
      const s = secondsLeft % 60;
      el.textContent = String(m).padStart(2,'0') + ':' + String(s).padStart(2,'0');
    }

    function finishSumatif() {
      if (timerHandle) clearInterval(timerHandle);
      let score = 0, maxScore = 0;
      DATA.BANK_SUMATIF.forEach(q => {
        maxScore += q.points;
        score += scoreQuestion(q, state.sumatifAnswers[q.id], false);
      });
      state.sumatifDone = true;
      state.sumatifResult = { score, maxScore, finishedAt: new Date().toLocaleString('id-ID') };
      saveState();
      syncTabs();
      goTab('rekap');
    }

    function renderRekap() {
      const el = document.getElementById('tab-rekap');
      const r = state.sumatifResult || { score: 0, maxScore: 0, finishedAt: '-' };
      const fExtra = state.formatifResult ? ' (Latihan: ' + state.formatifResult.score + '/' + state.formatifResult.maxScore + ')' : '';
      el.innerHTML = '<h2 style="margin-top:0;">Rekap Hasil Pembelajaran Mendalam</h2>' +
        '<p><strong>Sekolah:</strong> ' + esc(DATA.CONFIG_MAPEL.schoolName) + '<br/>' +
        '<strong>Murid:</strong> ' + esc(state.student.nama) + ' (' + esc(state.student.kelas) + ' · NISN ' + esc(state.student.nisn || '-') + ')<br/>' +
        '<strong>Mata Pelajaran / Topik:</strong> ' + esc(DATA.CONFIG_MAPEL.subjectName) + ' — ' + esc(DATA.CONFIG_MAPEL.topic) + '</p>' +
        '<div class="alert alert-info"><strong>Tahap 1 (Asesmen Awal):</strong> ' + (state.awalResult ? state.awalResult.level + ' (' + state.awalResult.percent + '%)' : '-') + '<br/>' +
        '<strong>Tahap 2 (Formatif & Refleksi):</strong> ' + (state.formatifDone ? 'Tuntas' + fExtra : 'Belum') + '<br/>' +
        '<strong>Tahap 3 (Sumatif):</strong> ' + r.score + ' / ' + r.maxScore + ' · Pelanggaran Tab: ' + state.tabViolations + 'x</div>' +
        '<div class="no-print" style="display:flex;gap:10px;flex-wrap:wrap;">' +
        '<button class="btn" onclick="window.print()">Cetak / Unduh PDF</button>' +
        '<button class="btn btn-outline" onclick="if(confirm(\\'Reset sesi pengerjaan di browser ini?\\')){localStorage.removeItem(STORAGE_KEY);location.reload();}">Reset Pengerjaan</button>' +
        '</div>';
    }

    // Init
    document.getElementById('inpNama').value = state.student.nama || '';
    document.getElementById('inpKelas').value = state.student.kelas || DATA.CONFIG_MAPEL.kelasTarget;
    document.getElementById('inpNisn').value = state.student.nisn || '';
    syncTabs();
  </script>
</body>
</html>`;

  const slug = pkg.topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `satu_berkas_asesmen_${slug}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
