// ACT Clearance: whether a CEF or an AC can be signed off, read from the same checks as the Municipality
// Profile's Activity & MOV checklist (profileModel rows: encoded, withAttendees, group.ready).
// Agreed rule (ACT meeting, Dec 2026): MResT Organizational Meeting (seq 1) to MResT Technical Desk Review (seq 10).
// Seq 1–9 need basic details, attendees and every required MOV; the MTDR needs basic details only. The RPMO's
// MRP Appraisal is not the ACT's and is never checked. A CEF answers for the barangay activities of the assigned
// barangays; an AC for every barangay of the municipality plus the municipal activities. A covered activity
// not yet encoded blocks signing. Staff names stay in this PC's preferences only.

var CLEARANCE_MODES = [['full', 'Complete', 'Basic details, attendees and MOVs'], ['basic', 'Basic details only', 'Encoded in KCIS'], ['off', 'Not covered', 'Not checked']];
var CLEARANCE_DEFAULT_FULL = ['MREST', 'BA1', 'PROFILE', 'WALK', 'MAP', 'FGD', 'BPRVA', 'MRP', 'BDC', 'BA2', 'TR_CSPMC', 'SPDW', 'BA3'];
var CLEARANCE_DEFAULT_BASIC = ['TDR'];
var CLEARANCE_VERDICT = {
  sign: { label: 'SIGN', text: 'All covered activities are complete.', css: 'good' },
  'do-not-sign': { label: 'DO NOT SIGN', text: 'Some covered activities are lacking.', css: 'bad' },
  'cannot-assess': { label: 'CANNOT ASSESS', text: '', css: 'warn' }
};

function clearanceDefaultMode(code) {
  if (CLEARANCE_DEFAULT_FULL.indexOf(code) !== -1) return 'full';
  if (CLEARANCE_DEFAULT_BASIC.indexOf(code) !== -1) return 'basic';
  return 'off';
}
function clearanceValidMode(m) { return m === 'full' || m === 'basic' || m === 'off'; }
/** The rule per activity code: saved choices over the agreed defaults. APPRAISAL is never covered. */
function clearanceRules(saved) {
  var s = saved || (((typeof prefs === 'function' ? prefs() : {}) || {}).clearance || {}).rules || {}, out = {}, codes = Object.keys(s);
  DEFAULT_ACTIVITIES.forEach(function (a) { codes.push(a.code); });
  try { if (typeof readActivities === 'function') readActivities().forEach(function (a) { codes.push(a.code); }); } catch (e) {}
  codes.forEach(function (code) { out[code] = clearanceValidMode(s[code]) ? s[code] : clearanceDefaultMode(code); });
  out.APPRAISAL = 'off';
  return out;
}
function clearanceRuleSummary(rules, acts) {
  var on = acts.filter(function (a) { return rules[a.code] !== 'off'; });
  if (!on.length) return 'No activities covered';
  var basic = on.filter(function (a) { return rules[a.code] === 'basic'; });
  return 'Seq ' + on[0].seq + ' (' + on[0].label + ') to seq ' + on[on.length - 1].seq + ' (' + on[on.length - 1].label + ')' +
    (basic.length ? ' · basic details only: ' + basic.map(function (a) { return a.label; }).join(', ') : '');
}

/**
 * Pure check of one staff member against a municipality model (profileModel shape).
 * person: { name, role: 'CEF'|'AC'|'PEA', barangays: [names] }. Returns the verdict, every gap and every row passed.
 * cv (PEA only): { assessed, byCode: { MREST|BA1|BA2: [{ place, body, status, reasons }] } }, the volunteer teams each
 * activity forms, as profileCvOutput gives them. A PEA (encoder) also answers for those teams being encoded: a team
 * with members in KCIS counts whatever its composition ('Encoded' or 'Needs fixing'); only 'Not encoded' is lacking.
 */
function clearanceEvaluate(model, person, rules, asOf, cv) {
  var cef = person.role === 'CEF', pea = person.role === 'PEA', pick = Object.create(null), found = Object.create(null);
  (person.barangays || []).forEach(function (b) { pick[normKey(b)] = true; });
  var res = { person: person, municipality: model.municipality, province: model.province, asOf: asOf || '', verdict: '', reason: '',
    checked: 0, passedCount: 0, notApplicable: 0, failed: [], passed: [], activities: [], unknownBarangays: [], usesFull: false, usesBasic: false, usesVolunteers: false };
  (model.activities || []).forEach(function (a) {
    if (a.appraisal || a.code === 'APPRAISAL') return;
    var mode = rules[a.code];
    if (!clearanceValidMode(mode) || mode === 'off') return;
    var municipal = a.level === 'Municipal';
    if (municipal && cef) return;
    var tally = { code: a.code, seq: a.seq, label: a.label, level: a.level, mode: mode, checked: 0, passed: 0, notApplicable: 0 };
    (a.rows || []).forEach(function (r) {
      var brgy = r.place && r.place.barangay || '';
      if (!municipal && cef) { if (!pick[normKey(brgy)]) return; found[normKey(brgy)] = true; }
      if (!r.expected) { tally.notApplicable++; res.notApplicable++; return; }
      if (mode === 'full') res.usesFull = true; else res.usesBasic = true;
      var gaps = [];
      if (!r.encoded) gaps.push({ kind: 'encoding', text: 'Basic details not encoded' });
      if (mode === 'full') {
        if (r.encoded && !r.withAttendees) gaps.push({ kind: 'attendees', text: 'No attendees encoded' });
        if (model.movImported && r.group && !r.group.ready) {
          var forms = (r.group.requirements || []).filter(function (q) { return q.status !== 'Submitted' && q.status !== 'Not applicable'; }).map(function (q) { return q.name; });
          gaps.push({ kind: 'movs', text: 'Missing MOVs: ' + (forms.length ? forms.join('; ') : 'not all attached'), forms: forms });
        }
      }
      var teams = pea && cv && cv.assessed && cv.byCode && cv.byCode[a.code];
      if (teams) {
        res.usesVolunteers = true;
        var lacking = teams.filter(function (t) { return (municipal || normKey(t.place) === normKey(brgy)) && t.status === 'Not encoded'; });
        if (lacking.length) gaps.push({ kind: 'volunteers', text: 'Volunteer teams not encoded: ' + lacking.map(function (t) { return t.body; }).join(', '), teams: lacking.map(function (t) { return t.body; }) });
      }
      var item = { code: a.code, seq: a.seq, label: a.label, mode: mode, municipal: municipal, place: municipal ? model.municipality + ' (municipal)' : brgy, gaps: gaps };
      tally.checked++; res.checked++;
      if (gaps.length) res.failed.push(item); else { tally.passed++; res.passedCount++; res.passed.push(item); }
    });
    res.activities.push(tally);
  });
  if (cef) res.unknownBarangays = (person.barangays || []).filter(function (b) { return !found[normKey(b)]; });
  if (!model.trackerImported) { res.verdict = 'cannot-assess'; res.reason = 'Import the KCIS Activity Tracker export first: encoding and attendees come from it.'; }
  else if (pea && !(cv && cv.assessed)) { res.verdict = 'cannot-assess'; res.reason = 'Import the KCIS Volunteer List export first: the BResT, SFMSC, MResT and CSPMC committees come from it.'; }
  else if (res.usesFull && !model.movImported) { res.verdict = 'cannot-assess'; res.reason = 'Import the KCIS MOVs attachment export first: the covered activities need their MOVs checked.'; }
  else if (!res.checked) { res.verdict = 'cannot-assess'; res.reason = cef && !(person.barangays || []).length ? 'Choose the barangays assigned to this CEF.' : 'No covered activity applies to this assignment.'; }
  else res.verdict = res.failed.length ? 'do-not-sign' : 'sign';
  return res;
}

// ---------------- Promissory note ----------------
// When a clearance cannot be signed yet, the staff member may commit to complete the lacking items by a date.
var CLEARANCE_PN_DAYS = 7;
function clearanceRoleTitle(role) { return role === 'AC' ? 'Area Coordinator' : role === 'PEA' ? 'PEA (Encoder)' : 'Community Empowerment Facilitator'; }
function clearanceAddDays(iso, days) {
  var d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10);
}
function clearanceNiceDate(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return iso || '';
  var m = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var p = iso.split('-'); return m[Number(p[1]) - 1] + ' ' + Number(p[2]) + ', ' + p[0];
}
/** The undertaking, as plain text: who, where, how many items, by when. Pure, so it can be tested. */
function clearancePromissoryText(res, due) {
  var p = res.person, area = p.role !== 'CEF' ? 'the Municipality of ' + res.municipality + ', ' + res.province
    : (p.barangays.length === 1 ? 'Barangay ' : 'Barangays ') + p.barangays.join(', ') + ', ' + res.municipality + ', ' + res.province;
  var count = res.failed.length, kinds = {};
  res.failed.forEach(function (f) { f.gaps.forEach(function (g) { kinds[g.kind] = true; }); });
  var todo = [kinds.encoding ? 'encode the basic details' : '', kinds.attendees ? 'encode the attendees' : '', kinds.movs ? 'upload the required MOVs' : '', kinds.volunteers ? 'encode the volunteer teams' : ''].filter(Boolean);
  todo = todo.length > 1 ? todo.slice(0, -1).join(', ') + ' and ' + todo[todo.length - 1] : todo[0] || 'complete them';
  return 'I, ' + p.name + ', ' + clearanceRoleTitle(p.role) + ' assigned to ' + area + ', acknowledge that the ' + (count === 1 ? 'item' : count + ' items') +
    ' listed below, required for my ACT clearance, ' + (count === 1 ? 'is' : 'are') + ' not yet complete in KCIS as of ' + clearanceNiceDate(res.asOf) + '. ' +
    'I promise to ' + todo + ' in KCIS on or before ' + clearanceNiceDate(due) + '. I understand that my clearance will be signed only once these items are complete in KCIS.';
}
function clearanceSources(res) { return 'KCIS Activity Tracker, MOV attachments' + (res.person.role === 'PEA' ? ' and Volunteer List' : ''); }
// Printed header shared by the clearance slip and the promissory note: the issuing office is the M&E Unit.
function clearancePrintHead(title, sources) {
  return '<header class="prep-head"><div><p class="prep-eyebrow">PCRP · KALAHI-CIDSS · Caraga</p><p class="clr-p-office">Monitoring and Evaluation Unit</p><h1>' + esc(title) + '</h1></div>' +
    '<div class="prep-sources">' + sources.map(function (s) { return '<p>' + esc(s) + '</p>'; }).join('') + '</div></header>';
}
/** The staff member as labelled form fields (not a subtitle): name, position, municipality, area, then any extras. */
function clearanceFieldsHtml(res, extra) {
  var p = res.person, area = p.role !== 'CEF' ? 'Whole municipality (all barangays and municipal activities)' : (p.barangays.length === 1 ? 'Barangay ' : 'Barangays ') + p.barangays.join(', ');
  var fields = [['Name', p.name], ['Position', clearanceRoleTitle(p.role)], ['Municipality', res.municipality + ', ' + res.province], ['Area of assignment', area]].concat(extra || []);
  return '<section class="clr-p-fields">' + fields.map(function (f) { return '<div><span>' + esc(f[0]) + '</span><b>' + esc(f[1]) + '</b></div>'; }).join('') + '</section>';
}
function clearancePromissoryHtml(res, pn) {
  var p = res.person;
  var head = clearancePrintHead('Promissory Note', ['Data as of ' + res.asOf, clearanceSources(res)]) +
    clearanceFieldsHtml(res, [['Date', clearanceNiceDate(pn.issued)], ['Complete by', clearanceNiceDate(pn.due)]]);
  var body = '<section class="clr-pn-body"><p>' + esc(clearancePromissoryText(res, pn.due)) + '</p></section>';
  var gaps = '<h2>Items to complete</h2><table class="prep-table"><thead><tr><th>Barangay</th><th>Seq</th><th>Activity</th><th>What is lacking</th></tr></thead><tbody>' +
    res.failed.map(function (it) { return '<tr><td>' + esc(it.place) + '</td><td>' + esc(it.seq) + '</td><td>' + esc(it.label) + '</td><td>' + it.gaps.map(function (g) { return esc(g.text); }).join('<br>') + '</td></tr>'; }).join('') + '</tbody></table>';
  var remarks = pn.remarks ? '<section class="clr-pn-remarks"><b>Remarks:</b> ' + esc(pn.remarks) + '</section>' : '';
  var sign = '<section class="clr-p-sign">' + [['Promisor', p.name], ['Noted by', ''], ['Approved by', '']].map(function (s) {
    return '<div><span>' + s[0] + ':</span><i></i>' + (s[1] ? '<b class="clr-pn-name">' + esc(s[1]) + '</b>' : '') + '<small>Signature over printed name · Date</small></div>';
  }).join('') + '</section>';
  return '<article class="prep clr-print">' + head + body + gaps + remarks + sign + '<footer class="prep-foot"><span>Items read from the KCIS exports of ' + esc(res.asOf) + ' by the PCRP Monitor.</span><span class="prep-foot-id">ACT Promissory Note</span></footer></article>';
}

// ---------------- Page ----------------
var CLEARANCE_UI = { name: '', role: 'CEF', muni: '', brgys: [], brgyQ: '', result: null, rulesOpen: false, pnOpen: false, pn: { due: '', remarks: '' } };

function clearanceStore() {
  var p = prefs(), c = p.clearance || {};
  return { rules: c.rules || {}, staff: Array.isArray(c.staff) ? c.staff : [] };
}
function clearanceSaveStore(c) { var p = prefs(); p.clearance = { rules: c.rules || {}, staff: c.staff || [] }; savePrefs(p); }
function clearanceAsOf() { return prefs().evalDate || today(); }
function clearanceMunis() {
  var ix = profileIndex();
  return ix.base.muniList.filter(function (m) { return profileAllowed(m.province + '|' + m.municipality); })
    .slice().sort(function (a, b) { return a.province.localeCompare(b.province) || a.municipality.localeCompare(b.municipality); });
}
function clearanceActs() { return profileIndex().acts.filter(function (a) { return a.code !== 'APPRAISAL'; }); }

function renderClearance() {
  var body = $('clr-body'); if (!body) return;
  if (!STATE.computed) { body.innerHTML = '<div class="card"><p class="muted">Import the KCIS Activity Tracker (and the MOVs attachment export) in Settings &amp; Setup first.</p></div>'; return; }
  if (isMunicipalUser() && homeKey()) CLEARANCE_UI.muni = homeKey();
  var munis = clearanceMunis();
  if (CLEARANCE_UI.muni && !munis.some(function (m) { return m.province + '|' + m.municipality === CLEARANCE_UI.muni; })) CLEARANCE_UI.muni = '';
  if (!CLEARANCE_UI.muni && munis.length === 1) CLEARANCE_UI.muni = munis[0].province + '|' + munis[0].municipality;
  body.innerHTML = '<h1 class="sr-only">ACT Clearance</h1>' + clearanceFormCard(munis) + clearanceResultCard() + clearanceRulesCard() + clearanceStaffCard();
  refreshIcons(body);
}

function clearanceFormCard(munis) {
  var u = CLEARANCE_UI, rules = clearanceRules(clearanceStore().rules), acts = clearanceActs();
  var opts = '<option value="">Choose a municipality…</option>', prov = '';
  munis.forEach(function (m) {
    if (m.province !== prov) { opts += (prov ? '</optgroup>' : '') + '<optgroup label="' + attr(m.province) + '">'; prov = m.province; }
    var k = m.province + '|' + m.municipality;
    opts += '<option value="' + attr(k) + '"' + (k === u.muni ? ' selected' : '') + '>' + esc(m.municipality) + '</option>';
  });
  if (prov) opts += '</optgroup>';
  // The app's toggle style (KPI section tabs, profile view tabs): outlined buttons, the chosen one filled.
  var role = function (v, label, hint) { return '<button type="button" class="btn ghost" data-act="clr-role" data-v="' + v + '" aria-pressed="' + (u.role === v) + '" title="' + attr(hint) + '"><b>' + v + '</b> <span>' + esc(label) + '</span></button>'; };
  return '<div class="card"><div class="card-head"><div><div class="head-line"><h2>ACT Clearance</h2><details class="head-info"><summary title="About this page" aria-label="About this page">i</summary>' +
    '<div class="muted head-info-body">Tells you whether to sign a CEF’s, AC’s or PEA’s clearance. A CEF answers for the barangay activities of the assigned barangays; an AC for every barangay of the municipality plus the municipal activities. A PEA (encoder) answers for the same as an AC, and also for the volunteer teams being encoded: the MResT, each barangay’s BResT and SFMSC, and the CSPMC and its sub-committees. Prioritized-only activities (BDC, 2nd and 3rd BA) count only in Stage 2 prioritized barangays.</div></details></div>' +
    '<p class="tiny muted clr-rule">Covered: ' + esc(clearanceRuleSummary(rules, acts)) + ' · <button type="button" class="link" data-act="clr-goto-rules">change</button></p></div></div>' +
    '<div class="clr-form">' +
      '<label class="field clr-name"><span>Staff name</span><input type="text" id="clr-name" value="' + attr(u.name) + '" placeholder="e.g. Juan Dela Cruz" autocomplete="off"></label>' +
      '<div class="field clr-roles"><span id="clr-role-label">Role</span><div class="clr-role-tabs" role="group" aria-labelledby="clr-role-label">' +
        role('CEF', 'Assigned barangays', 'Community Empowerment Facilitator: barangay activities of the assigned barangays') +
        role('AC', 'Whole municipality', 'Area Coordinator: every barangay plus the municipal activities') +
        role('PEA', 'Encoder', 'PEA (Encoder): every barangay plus the municipal activities, and the BResT, SFMSC, MResT and CSPMC committees encoded') + '</div></div>' +
      '<label class="field clr-muni"><span>Municipality</span><select data-act="clr-muni"' + (isMunicipalUser() ? ' disabled' : '') + '>' + opts + '</select></label>' +
    '</div>' + (u.role === 'CEF' && u.muni ? clearanceBrgyPicker() : '') +
    '<div class="row-actions clr-go"><button type="button" class="btn primary" data-act="clr-generate">' + icon('clipboard-check') + ' <span>Generate clearance</span></button>' +
    '<span class="tiny muted">Data as of ' + esc(clearanceAsOf()) + '</span></div></div>';
}
function clearanceBrgyPicker() {
  var u = CLEARANCE_UI, model = profileModel(u.muni); if (!model) return '';
  var chosen = Object.create(null); u.brgys.forEach(function (b) { chosen[normKey(b)] = true; });
  var list = model.barangays.slice().sort(function (a, b) { return a.barangay.localeCompare(b.barangay); }).map(function (b) {
    var hidden = u.brgyQ && normSearch(b.barangay).indexOf(normSearch(u.brgyQ)) === -1;
    return '<label class="clr-brgy"' + (hidden ? ' hidden' : '') + ' data-name="' + attr(normSearch(b.barangay)) + '"><input type="checkbox" data-act="clr-brgy" value="' + attr(b.barangay) + '"' + (chosen[normKey(b.barangay)] ? ' checked' : '') + '> ' +
      esc(b.barangay) + (b.stage2Prio === true ? ' <span class="pill idle clr-prio" title="Stage 2 prioritized">Prio</span>' : '') + '</label>';
  }).join('');
  return '<div class="clr-brgys"><div class="clr-brgys-head"><strong>Assigned barangays</strong> <span class="tiny muted" id="clr-brgy-count">' + n(u.brgys.length) + ' of ' + n(model.barangays.length) + ' chosen</span>' +
    '<label class="field clr-brgy-search"><span class="sr-only">Find a barangay</span><input type="search" id="clr-brgy-q" value="' + attr(u.brgyQ) + '" placeholder="Find a barangay…"></label>' +
    '<button type="button" class="btn ghost btn-sm" data-act="clr-brgy-all">Select all</button><button type="button" class="btn ghost btn-sm" data-act="clr-brgy-none">Clear</button></div>' +
    '<div class="clr-brgy-grid">' + list + '</div></div>';
}

function clearanceGapRows(items) {
  return items.map(function (it) {
    return '<tr><td>' + esc(it.place) + '</td><td class="num">' + esc(it.seq) + '</td><td>' + esc(it.label) + (it.mode === 'basic' ? ' <span class="tiny muted">(basic only)</span>' : '') + '</td><td>' +
      (it.gaps.length ? '<ul class="clr-gaps">' + it.gaps.map(function (g) { return '<li class="clr-gap-' + g.kind + '">' + esc(g.text) + '</li>'; }).join('') + '</ul>' : '<span class="clr-ok">Complete</span>') + '</td></tr>';
  }).join('');
}
function clearanceResultCard() {
  var r = CLEARANCE_UI.result; if (!r) return '';
  var v = CLEARANCE_VERDICT[r.verdict];
  var head = '<div class="clr-banner clr-' + v.css + '" role="status"><div class="clr-verdict">' + v.label + '</div><div><strong>' + esc(r.person.name) + '</strong> · ' + esc(r.person.role) + ' · ' + esc(r.municipality) + ', ' + esc(r.province) +
    '<div class="tiny">' + esc(r.verdict === 'cannot-assess' ? r.reason : v.text) + '</div></div></div>';
  var summary = '<p class="clr-summary">Checked <strong>' + n(r.checked) + '</strong> activity-' + (r.person.role !== 'CEF' ? 'places' : 'barangays') + ' · <strong>' + n(r.passedCount) + '</strong> complete · <strong>' + n(r.failed.length) + '</strong> lacking' +
    (r.notApplicable ? ' · ' + n(r.notApplicable) + ' not applicable (not prioritized)' : '') + ' · data as of ' + esc(r.asOf) + '</p>';
  var unknown = r.unknownBarangays.length ? '<div class="msg warn">Not found in ' + esc(r.municipality) + ': ' + esc(r.unknownBarangays.join(', ')) + '</div>' : '';
  var table = function (items) { return '<div class="table-wrap"><table class="grid clr-table"><thead><tr><th>Barangay</th><th class="num">Seq</th><th>Activity</th><th>What is lacking</th></tr></thead><tbody>' + clearanceGapRows(items) + '</tbody></table></div>'; };
  return '<div class="card" id="clr-result"><div class="card-head"><h2>Result</h2><div class="row-actions" style="margin:0">' +
    (r.verdict === 'do-not-sign' ? '<button type="button" class="btn ghost btn-sm" data-act="clr-pn-open" aria-expanded="' + !!CLEARANCE_UI.pnOpen + '">' + icon('file-text') + ' <span>Promissory note</span></button>' : '') +
    (r.verdict !== 'cannot-assess' ? '<button type="button" class="btn ghost btn-sm" data-act="clr-print">' + icon('file-text') + ' <span>Print clearance</span></button>' : '') + '</div></div>' +
    head + summary + unknown + (r.verdict === 'do-not-sign' && CLEARANCE_UI.pnOpen ? clearancePnPanel() : '') + (r.failed.length ? '<h3 class="clr-h3">Lacking (' + n(r.failed.length) + ')</h3>' + table(r.failed) : '') +
    (r.passed.length ? '<details class="clr-passed"><summary>Complete (' + n(r.passed.length) + ')</summary>' + table(r.passed) + '</details>' : '') + '</div>';
}
function clearancePnPanel() {
  var pn = CLEARANCE_UI.pn;
  return '<div class="clr-pn" id="clr-pn"><div class="clr-pn-head"><strong>Promissory note</strong><span class="tiny muted">The ' + n(CLEARANCE_UI.result.failed.length) + ' lacking items below go into the note. Print it for signing.</span></div>' +
    '<div class="clr-pn-fields"><label class="field"><span>Complete by</span><input type="date" id="clr-pn-due" value="' + attr(pn.due) + '" min="' + attr(today()) + '"></label>' +
    '<label class="field clr-pn-remarks-field"><span>Remarks (optional)</span><input type="text" id="clr-pn-remarks" value="' + attr(pn.remarks) + '" placeholder="e.g. MOVs to follow after the 3rd BA"></label>' +
    '<button type="button" class="btn primary" data-act="clr-pn-print">' + icon('file-text') + ' <span>Preview &amp; print note</span></button></div></div>';
}
function clearanceRulesCard() {
  var saved = clearanceStore().rules, rules = clearanceRules(saved);
  var rows = clearanceActs().map(function (a) {
    var sel = '<select data-act="clr-rule" data-code="' + attr(a.code) + '" aria-label="' + attr('Rule for ' + a.label) + '">' + CLEARANCE_MODES.map(function (m) {
      return '<option value="' + m[0] + '"' + (rules[a.code] === m[0] ? ' selected' : '') + '>' + esc(m[1]) + '</option>';
    }).join('') + '</select>';
    return '<tr class="' + (rules[a.code] === 'off' ? 'clr-off' : '') + '"><td class="num">' + esc(a.seq) + '</td><td>' + esc(a.label) + '</td><td>' + esc(a.level) + (a.prioOnly ? ' · prioritized only' : '') + '</td><td>Stage ' + esc(a.stage) + '</td><td>' + sel + '</td></tr>';
  }).join('');
  return '<details class="card clr-rules" id="clr-rules"' + (CLEARANCE_UI.rulesOpen ? ' open' : '') + '><summary><h2>Covered activities</h2><span class="tiny muted">Complete = basic details, attendees and MOVs · Basic details only = encoded in KCIS · saved on this PC</span></summary>' +
    '<div class="table-wrap"><table class="grid"><thead><tr><th class="num">Seq</th><th>Activity</th><th>Level</th><th>Stage</th><th>Rule</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<div class="row-actions"><button type="button" class="btn ghost btn-sm" data-act="clr-rules-reset">' + icon('rotate-ccw') + ' <span>Reset to agreed rule (MO to MTDR)</span></button></div></details>';
}
function clearanceStaffCard() {
  var staff = clearanceStore().staff;
  if (!staff.length) return '';
  var rows = staff.slice().sort(function (a, b) { return a.municipality.localeCompare(b.municipality) || a.name.localeCompare(b.name); }).map(function (s) {
    var v = CLEARANCE_VERDICT[s.verdict] || null;
    return '<tr><td>' + esc(s.name) + '</td><td>' + esc(s.role) + '</td><td>' + esc(s.municipality) + '</td><td>' + esc(s.role !== 'CEF' ? 'Whole municipality' : s.barangays.join(', ')) + '</td>' +
      '<td>' + (v ? '<span class="pill ' + v.css + '">' + v.label + '</span>' : '—') +
        (s.pn && s.verdict === 'do-not-sign' ? '<div class="tiny ' + (s.pn.due < today() ? 'clr-pn-late' : 'muted') + '">Promissory note · complete by ' + esc(s.pn.due) + (s.pn.due < today() ? ' (overdue)' : '') + '</div>' : '') + '</td>' +
        '<td>' + esc(s.checkedOn || '') + '</td>' +
      '<td class="clr-actions"><button type="button" class="btn ghost btn-sm" data-act="clr-staff-run" data-v="' + attr(s.id) + '">' + icon('rotate-ccw') + ' <span>Run again</span></button>' +
      '<button type="button" class="btn ghost btn-sm icon-btn" data-act="clr-staff-del" data-v="' + attr(s.id) + '" aria-label="' + attr('Remove ' + s.name) + '" title="Remove">' + icon('trash-2') + '</button></td></tr>';
  }).join('');
  return '<div class="card"><div class="card-head"><div><h2>Saved staff</h2><p class="tiny muted">Kept on this PC only. Each clearance you generate is saved here with its last result.</p></div></div>' +
    '<div class="table-wrap"><table class="grid"><thead><tr><th>Name</th><th>Role</th><th>Municipality</th><th>Area</th><th>Last result</th><th>Checked</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
}

function clearanceGenerate() {
  var u = CLEARANCE_UI, name = String(u.name || '').trim();
  if (!name) { toast('Type the staff member’s name.'); var f = $('clr-name'); if (f) f.focus(); return; }
  if (!u.muni) { toast('Choose the municipality.'); return; }
  if (u.role === 'CEF' && !u.brgys.length) { toast('Choose the barangays assigned to this CEF.'); return; }
  var model = profileModel(u.muni); if (!model) { toast('That municipality is outside your scope.'); return; }
  var person = { name: name, role: u.role, province: model.province, municipality: model.municipality, barangays: u.role === 'CEF' ? u.brgys.slice() : [] };
  var res = clearanceEvaluate(model, person, clearanceRules(clearanceStore().rules), clearanceAsOf(), clearanceCvFor(model, person));
  u.result = res;
  var c = clearanceStore(), id = [normKey(name), u.role, normKey(model.province), normKey(model.municipality)].join('|');
  var prev = c.staff.filter(function (s) { return s.id === id; })[0];
  // A promissory note stays on record while the clearance is still lacking; it opens with its earlier date.
  var pn = prev && prev.pn && res.verdict === 'do-not-sign' ? prev.pn : null;
  u.pnOpen = false; u.pn = { due: pn ? pn.due : clearanceAddDays(today(), CLEARANCE_PN_DAYS), remarks: pn ? pn.remarks || '' : '' };
  c.staff = c.staff.filter(function (s) { return s.id !== id; });
  c.staff.push({ id: id, name: name, role: u.role, province: model.province, municipality: model.municipality, barangays: person.barangays, verdict: res.verdict, checkedOn: res.asOf, pn: pn });
  clearanceSaveStore(c);
  renderClearance();
  var card = $('clr-result'); if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
/** The volunteer teams each covered activity forms, for a PEA (encoder) only. */
function clearanceCvFor(model, person) {
  if (person.role !== 'PEA' || typeof profileCvOutput !== 'function') return null;
  var byCode = {}, assessed = profileCvLoaded();
  Object.keys(PROFILE_CV_OUTPUT).forEach(function (code) { var o = profileCvOutput(model, code); if (o) byCode[code] = o.teams; });
  return { assessed: assessed, byCode: byCode };
}
function clearanceRunSaved(id) {
  var s = clearanceStore().staff.filter(function (x) { return x.id === id; })[0]; if (!s) return;
  var key = s.province + '|' + s.municipality;
  if (!profileAllowed(key)) { toast('That municipality is outside your scope.'); return; }
  CLEARANCE_UI.name = s.name; CLEARANCE_UI.role = s.role; CLEARANCE_UI.muni = key; CLEARANCE_UI.brgys = s.barangays.slice(); CLEARANCE_UI.brgyQ = '';
  clearanceGenerate();
}
function clearanceSetRule(code, mode) {
  var c = clearanceStore(); c.rules = Object.assign({}, c.rules);
  if (mode === clearanceDefaultMode(code)) delete c.rules[code]; else c.rules[code] = mode;
  clearanceSaveStore(c); clearanceRerun();
}
function clearanceRerun() {
  var r = CLEARANCE_UI.result;
  if (r) { var model = profileModel(r.person.province + '|' + r.person.municipality); if (model) CLEARANCE_UI.result = clearanceEvaluate(model, r.person, clearanceRules(clearanceStore().rules), clearanceAsOf(), clearanceCvFor(model, r.person)); }
  CLEARANCE_UI.rulesOpen = true; renderClearance();
}

// ---------------- Printed clearance slip ----------------
function clearancePrintHtml() {
  var r = CLEARANCE_UI.result, v = CLEARANCE_VERDICT[r.verdict], rules = clearanceRules(clearanceStore().rules);
  var covered = clearanceActs().filter(function (a) { return rules[a.code] !== 'off' && (r.person.role !== 'CEF' || a.level !== 'Municipal'); });
  var head = clearancePrintHead('ACT Clearance', ['Data as of ' + r.asOf, clearanceSources(r)]) +
    clearanceFieldsHtml(r, [['Date', clearanceNiceDate(today())]]);
  var verdict = '<section class="clr-p-verdict clr-' + v.css + '"><span>' + v.label + '</span><p>' + esc(v.text) + ' ' + n(r.passedCount) + ' of ' + n(r.checked) + ' complete; ' + n(r.failed.length) + ' lacking.</p></section>';
  var scope = '<section class="clr-p-scope"><p><b>Covered:</b> ' + covered.map(function (a) { return esc('Seq ' + a.seq + ' ' + a.label) + (rules[a.code] === 'basic' ? ' (basic details only)' : ''); }).join('; ') + '.</p>' +
    '<p><b>Complete means</b> basic details encoded, attendees encoded and every required MOV attached in KCIS' +
    (r.person.role === 'PEA' ? ', and the volunteer teams the activity forms encoded: the MResT (seq 1), each barangay’s BResT and SFMSC (1st BA) and the CSPMC and its sub-committees (2nd BA)' : '') + '.</p></section>';
  var gaps = r.failed.length ? '<h2>Lacking items</h2><table class="prep-table"><thead><tr><th>Barangay</th><th>Seq</th><th>Activity</th><th>What is lacking</th></tr></thead><tbody>' +
    r.failed.map(function (it) { return '<tr><td>' + esc(it.place) + '</td><td>' + esc(it.seq) + '</td><td>' + esc(it.label) + '</td><td>' + it.gaps.map(function (g) { return esc(g.text); }).join('<br>') + '</td></tr>'; }).join('') + '</tbody></table>'
    : '<p class="clr-p-none">No lacking items.</p>';
  var sign = '<section class="clr-p-sign">' + ['Prepared by', 'Reviewed by', 'Approved by'].map(function (t) { return '<div><span>' + t + ':</span><i></i><small>Signature over printed name · Date</small></div>'; }).join('') + '</section>';
  return '<article class="prep clr-print">' + head + verdict + scope + gaps + sign + '<footer class="prep-foot"><span>Generated by the PCRP Monitor from KCIS exports. Prioritized-only activities count only in Stage 2 prioritized barangays.</span><span class="prep-foot-id">ACT Clearance</span></footer></article>';
}
function clearancePnPrint() {
  var r = CLEARANCE_UI.result, pn = CLEARANCE_UI.pn; if (!r || r.verdict !== 'do-not-sign') return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pn.due || '')) { toast('Choose the date the items will be complete by.'); var f = $('clr-pn-due'); if (f) f.focus(); return; }
  if (pn.due < today()) { toast('The complete-by date cannot be in the past.'); return; }
  var note = { due: pn.due, remarks: String(pn.remarks || '').trim(), issued: today() };
  var c = clearanceStore(), id = [normKey(r.person.name), r.person.role, normKey(r.province), normKey(r.municipality)].join('|');
  c.staff.forEach(function (s) { if (s.id === id) s.pn = note; });
  clearanceSaveStore(c);
  profileOpenPreview({ label: 'Promissory note · ' + r.person.name, prefKey: 'clearancePrint', orient: 'portrait',
    render: function () { return clearancePromissoryHtml(r, note); },
    title: 'ACT Promissory Note - ' + r.person.name + ' - ' + r.municipality + ' - ' + note.due,
    summary: function () { return [r.person.name + ' commits to complete ' + n(r.failed.length) + ' lacking items by ' + clearanceNiceDate(note.due) + '.']; } });
  renderClearance();
}
function clearancePrint() {
  var r = CLEARANCE_UI.result; if (!r) return;
  profileOpenPreview({ label: 'ACT Clearance · ' + r.person.name, prefKey: 'clearancePrint', orient: 'portrait',
    render: function () { return clearancePrintHtml(); },
    title: 'ACT Clearance - ' + r.person.name + ' - ' + r.municipality + ' - ' + r.asOf,
    summary: function () { return [CLEARANCE_VERDICT[r.verdict].label + ': ' + n(r.passedCount) + ' of ' + n(r.checked) + ' complete, ' + n(r.failed.length) + ' lacking.']; } });
}

// ---------------- Events ----------------
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('click', function (event) {
    var el = event.target.closest && event.target.closest('[data-act^="clr-"]'); if (!el) return;
    var act = el.getAttribute('data-act'), v = el.getAttribute('data-v');
    if (act === 'clr-generate') clearanceGenerate();
    else if (act === 'clr-role') { if (CLEARANCE_UI.role !== v) { CLEARANCE_UI.role = v; renderClearance(); var b = document.querySelector('[data-act="clr-role"][data-v="' + v + '"]'); if (b) b.focus(); } }
    else if (act === 'clr-print') clearancePrint();
    else if (act === 'clr-pn-open') { CLEARANCE_UI.pnOpen = !CLEARANCE_UI.pnOpen; renderClearance(); var due = $('clr-pn-due'); if (due) due.focus(); }
    else if (act === 'clr-pn-print') clearancePnPrint();
    else if (act === 'clr-goto-rules') { CLEARANCE_UI.rulesOpen = true; var d = $('clr-rules'); if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth' }); } }
    else if (act === 'clr-brgy-all' || act === 'clr-brgy-none') {
      var model = profileModel(CLEARANCE_UI.muni); if (!model) return;
      CLEARANCE_UI.brgys = act === 'clr-brgy-all' ? model.barangays.map(function (b) { return b.barangay; }) : [];
      renderClearance();
    }
    else if (act === 'clr-staff-run') clearanceRunSaved(v);
    else if (act === 'clr-staff-del') {
      var c = clearanceStore(), s = c.staff.filter(function (x) { return x.id === v; })[0];
      if (!s || !window.confirm('Remove ' + s.name + ' from the saved staff on this PC?')) return;
      c.staff = c.staff.filter(function (x) { return x.id !== v; }); clearanceSaveStore(c); renderClearance();
    }
    else if (act === 'clr-rules-reset') { var cr = clearanceStore(); cr.rules = {}; clearanceSaveStore(cr); clearanceRerun(); toast('Covered activities reset to MO to MTDR.'); }
  });
  document.addEventListener('change', function (event) {
    var el = event.target, act = el.getAttribute && el.getAttribute('data-act'); if (!act || act.indexOf('clr-') !== 0) return;
    if (act === 'clr-muni') { CLEARANCE_UI.muni = el.value; CLEARANCE_UI.brgys = []; CLEARANCE_UI.brgyQ = ''; renderClearance(); }
    else if (act === 'clr-brgy') {
      var list = CLEARANCE_UI.brgys.filter(function (b) { return normKey(b) !== normKey(el.value); });
      if (el.checked) list.push(el.value);
      CLEARANCE_UI.brgys = list;
      var count = $('clr-brgy-count'), model = profileModel(CLEARANCE_UI.muni);
      if (count && model) count.textContent = n(list.length) + ' of ' + n(model.barangays.length) + ' chosen';
    }
    else if (act === 'clr-rule') clearanceSetRule(el.getAttribute('data-code'), el.value);
  });
  document.addEventListener('input', function (event) {
    var el = event.target;
    if (el.id === 'clr-name') CLEARANCE_UI.name = el.value;
    else if (el.id === 'clr-pn-due') CLEARANCE_UI.pn.due = el.value;
    else if (el.id === 'clr-pn-remarks') CLEARANCE_UI.pn.remarks = el.value;
    else if (el.id === 'clr-brgy-q') {
      CLEARANCE_UI.brgyQ = el.value; var q = normSearch(el.value);
      Array.prototype.forEach.call(document.querySelectorAll('.clr-brgy'), function (l) { l.hidden = !!q && l.getAttribute('data-name').indexOf(q) === -1; });
    }
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && event.target && event.target.id === 'clr-name') { event.preventDefault(); clearanceGenerate(); }
  });
  document.addEventListener('toggle', function (event) { if (event.target && event.target.id === 'clr-rules') CLEARANCE_UI.rulesOpen = event.target.open; }, true);
}
