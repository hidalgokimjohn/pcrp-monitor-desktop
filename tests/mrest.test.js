const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');

function context() {
  const c = { console, TextDecoder, TextEncoder, Blob, Response, Date, DataView, Uint8Array, ArrayBuffer, setTimeout, clearTimeout,
    document: { addEventListener() {} }, navigator: {}, STATE: { computed: false, stage: 1 }, S: { overview: null }, LOADED: {}, IMPORT_ERRORS: [],
    n: v => v == null ? '—' : String(v), normSearch: v => String(v || '').trim().toLowerCase(),
    isMunicipalUser: () => false, homeKey: () => '', prefs: () => ({}), savePrefs() {}, today: () => '2026-12-04',
    $: () => null, toast() {}, go() {}, loadReferenceTables() {}, setTabsEnabled() {}, renderStatus() {}, renderImport() {}, updateTabBadges() {},
    BUILT_IN: { monitorVersion: 'test' }, PEOPLE: null };
  c.window = c; vm.createContext(c);
  ['src/router.js', 'src/actions.js', 'vendor/monitor/Code.js', 'vendor/monitor/Store.js', 'vendor/monitor/WebApp.js', 'src/runtime.js', 'src/activity-tracker.js', 'src/mov-core.js', 'src/people-core.js', 'src/volunteers.js', 'src/brest.js', 'src/cspmc.js', 'src/mrest.js', 'src/people.js', 'src/verify.js', 'src/saved.js']
    .forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f }));
  c.attr = c.esc = s => String(s == null ? '' : s);
  c.TABS.Baseline = { headers: ['Province', 'Municipality', 'Barangay', 'Monitored'],
    rows: [['Province A', 'Town A', 'Village A', 'Yes'], ['Province A', 'Town A', 'Village B', 'Yes'], ['Province B', 'Town A', 'Village C', 'Yes']] };
  c.TABS.Activities = { headers: ['Seq', 'Code', 'KCIS Name', 'Label', 'Level', 'Households', 'Field conduct', 'Stage', 'Prioritized'],
    rows: c.DEFAULT_ACTIVITIES.map(a => [a.seq, a.code, a.name, a.label, a.level, a.households ? 'Yes' : 'No', a.field, a.stage, a.prioOnly ? 'Yes' : 'No']) };
  return c;
}
const HEADERS = ['Region Name', 'Province Name', 'City Name', 'Barangay Name', 'Modality Name', 'Cycle Name', 'Activity Category Name', 'Activity Type Name',
  'First Name', 'Middle Name', 'Last Name', 'Gender', 'CRIP_MC09', 'Mrest Position Name', 'Mrest Designation Name'];
function row(prov, city, first, last, sex, pos, des) {
  return ['Region', prov, city, '', 'PCRP', 'Year 1', 'Institutional Development', 'Meeting', first, '', last, sex, 'Organizational Meeting of the MRest', pos, des || ''];
}

test('the KCIS MResT Profile export is recognised as its own import', () => {
  const c = context();
  assert.equal(c.detectKind(HEADERS, ''), 'mrest');
  assert.equal(c.KIND_INFO.mrest.sheet, 'Raw_MResT');
  assert.deepEqual(Array.from(c.checkHeaders(HEADERS, c.MREST_HEADERS)), []);
  assert.ok(c.SAVE_TABLES.includes('Raw_MResT'));
  assert.equal(c.savedBadMrest({ headers: HEADERS, rows: [] }), false);
  assert.equal(c.savedBadMrest({ headers: ['First Name'], rows: [] }), true);
});

test('MResT members come from the profile export, matched by province, with the designation when no position', () => {
  const c = context();
  c.TABS.Raw_MResT = { headers: HEADERS, rows: [
    row('Province A', 'Town A', 'Ana', 'Cruz', 'female', 'Municipal Mayor', 'MResT CHAIRPERSON'),
    row('Province A', 'Town A', 'Ben', 'Diaz', 'male', '', 'MENRO'),
    row('Province A', 'Town A', '', '', '', '', ''),                       // a meeting with no member encoded
    row('Province B', 'Town A', 'Cora', 'Ella', '', 'Punong Barangay', '')
  ] };
  c.LOADED.mrest = { file: 'MREST Profile.xlsx' };
  const rows = c.vfMrestRows();
  assert.equal(rows.length, 3);
  assert.deepEqual(Array.from(rows, r => r.province + '/' + r.position), ['Province A/Municipal Mayor', 'Province A/MENRO', 'Province B/Punong Barangay']);
  assert.equal(rows[0].source, 'profile');
  assert.equal(c.mrestTagOf(rows[0]), 'MResT CHAIRPERSON');
  assert.equal(c.mrestTagOf(rows[1]), '');                               // the designation is already the position
  const recs = c.vfRecords('mrest');
  assert.equal(recs.length, 2);
});

test('MResT roles read the KCIS position codes, alternates and missing offices', () => {
  const c = context(), r = p => c.classifyMrestRole(p);
  assert.equal(r('MA'), 'FINANCE');
  assert.equal(r('MA - Alternate'), 'FINANCE');
  assert.equal(r('ME - Alternate'), 'INFRA');
  assert.equal(r('ALTERNATE-MENRO'), 'CLIMATE');
  assert.equal(r('MNAO- ALTERNATE'), 'SOCIAL');
  assert.equal(r('Municipal Assessor'), 'FINANCE');
  assert.equal(r('VICE MAYOR'), 'SB_DILG');
  assert.equal(r('Municipal Mayor'), 'LCE');
  assert.equal(r(''), 'UNSET');
  assert.equal(r('MResT Member'), 'UNSET');
  assert.equal(r('Member'), 'UNSET');
  assert.ok(c.mrestIsAlternate('ME - Alternate'));
  assert.ok(!c.mrestIsAlternate('MENRO'));
});

test('the community share counts members with an office, alternates included; no office is a note, not a gap', () => {
  const c = context();
  const m = (position) => ({ position, committee: 'MResT' });
  const team = [m('Municipal Mayor'), m('MPDC'), m('ME'), m('MSWDO'), m('MENRO'), m('MBO'),
    m('Punong Barangay'), m('Punong Barangay'), m('NGO/CSO Representative'), m('IPMR'), m('IPMR - Alternate'), m('MPDC - Alternate'), m('')];
  const s = c.getMrestTriageSummary(team, 2);
  assert.equal(s.internalTotal, 12);       // 13 less the one with no office; alternates count
  assert.equal(s.communityCount, 5);       // two PBs, the CSO, the IPMR and the IPMR alternate
  assert.equal(s.unsetCount, 1);
  assert.equal(s.alternateCount, 2);
  assert.equal(s.communityPct, 42);
  // The community share is information: below 50% the MResT is still formed when the composition is there.
  let comp = c.mrestComposition(s);
  assert.equal(comp.status, 'complete');
  assert.doesNotMatch(comp.gaps.join(';'), /community wing/);
  assert.equal(comp.note, '1 member has no MResT position in KCIS');
  team.push(m('Punong Barangay'), m('NGO/CSO Representative'));
  comp = c.mrestComposition(c.getMrestTriageSummary(team, 2));
  assert.equal(comp.status, 'complete');
  assert.ok(c.mrestStatusPill(comp).includes('no MResT position in KCIS'));
  comp = c.mrestComposition(c.getMrestTriageSummary([m(''), m('Member')], 2));
  assert.equal(comp.status, 'incomplete');
  assert.deepEqual(Array.from(comp.gaps), ['no MResT position encoded in KCIS for any of the 2 members']);
});

test('alternates are matched to a principal of the same office', () => {
  const c = context(), m = (position, designation) => ({ key: position + designation, position, designation: designation || '', committee: 'MResT' });
  assert.equal(c.mrestOfficeKey('ME - Alternate'), 'me');
  assert.equal(c.mrestOfficeKey('MUNIICPAL ENGINEER'), 'me');
  assert.equal(c.mrestOfficeKey('ALTERNATE-LDRRMO'), 'mdrrmo');
  assert.equal(c.mrestOfficeKey('MNAO- ALTERNATE'), 'mnao');
  assert.equal(c.mrestOfficeKey('Municipal Accountant'), 'ma');
  assert.equal(c.mrestOfficeKey('MResT Member'), '');
  const team = [m('ME'), m('ME - Alternate'), m('MHO - Alternate'), m('IPMR', 'IPMR - Alternate'), m('MSWDO', 'Member'), m('Member', 'MSWDO - Alternate')];
  const alts = Array.from(c.mrestAlternates(team), a => a.label + ':' + a.hasPrincipal);
  assert.deepEqual(alts, ['ME:true', 'MHO:false', 'IPMR:false', 'MSWDO:true']);
  const s = c.getMrestTriageSummary(team, 0), comp = c.mrestComposition(s);
  assert.equal(comp.altNote, '2 alternates have no principal encoded (MHO, IPMR)');
  assert.ok(c.mrestStatusPill(comp).includes('no principal encoded'));
});

test('KPI 1.10 counts women and SM7 leaders, assessed whatever the composition', () => {
  const c = context();
  c.pctText = v => v === null || v === undefined ? '—' : (Math.round(v * 1000) / 10).toFixed(1) + '%';
  const m = (position, sex, designation) => ({ key: position + sex + (designation || ''), position, sex, designation: designation || '', committee: 'MResT' });
  assert.ok(c.mrestIsLeader(m('Municipal Mayor', 'female')));
  assert.ok(c.mrestIsLeader(m('Punong Barangay', 'female')));
  assert.ok(c.mrestIsLeader(m('MSWDO', 'female')));
  assert.ok(c.mrestIsLeader(m('NGO/CSO Representative', 'female')));
  assert.ok(!c.mrestIsLeader(m('MSWDO - Alternate', 'female')));
  assert.ok(!c.mrestIsLeader(m('MLGOO', 'female')));
  assert.ok(!c.mrestIsLeader(m('Nurse', 'female')));
  assert.ok(!c.mrestIsLeader(m('', 'female')));
  // 10 members, 4 women (40%), of whom 1 leads (25%): test 1 met, test 2 not.
  const team = [m('Municipal Mayor', 'male'), m('MPDC', 'male'), m('ME', 'male'), m('MBO', 'male'), m('MENRO', 'male'), m('Punong Barangay', 'male'),
    m('MSWDO', 'female'), m('MSWDO - Alternate', 'female'), m('Nurse', 'female'), m('', 'female')];
  // Alternates not counted: 1 of 4 women leads (25%), so test 2 is not met.
  let w = c.mrestWomenKpi(team, false);
  assert.deepEqual([w.members, w.women, w.leaders, w.altLeaders, w.shareMet, w.leadersMet, w.met], [10, 4, 1, 0, true, false, false]);
  // NPMO advisory (the default): the MSWDO alternate leads because the MSWDO principal does.
  w = c.mrestWomenKpi(team);
  assert.deepEqual([w.altRule, w.leaders, w.altLeaders, w.leadersMet, w.met], [true, 2, 1, true, true]);
  c.prefs = () => ({ mrestAltLeader: false });
  assert.equal(c.mrestWomenKpi(team).leaders, 1);
  c.prefs = () => ({});
  // An alternate whose principal is not a leader, or not encoded, is not a leader whatever its position.
  const other = [m('Nurse', 'male'), m('Nurse - Alternate', 'female'), m('MHO - Alternate', 'female'), m('Member', 'female', 'Municipal Mayor - Alternate'), m('Municipal Mayor', 'male')];
  w = c.mrestWomenKpi(other, true);
  assert.deepEqual([w.women, w.leaders, w.altLeaders], [3, 1, 1]);
  team[9] = m('Punong Barangay', 'female');
  w = c.mrestWomenKpi(team, false);
  assert.equal(w.leaders, 2); assert.ok(w.met);
  assert.equal(c.mrestWomenKpi(team, true).leaders, 3);
  team.push(m('MHO', ''));                                         // no sex in KCIS: a member, not a woman
  w = c.mrestWomenKpi(team);
  assert.deepEqual([w.members, w.women, w.noSex, w.shareMet], [11, 4, 1, false]);
  assert.equal(c.mrestWomenTarget('2026-12-04'), 0.3);
  assert.equal(c.mrestWomenTarget('2027-01-10'), 0.6);
  assert.equal(c.mrestWomenTarget('2034-01-01'), 0.9);
  // The checklist assesses KPI 1.10 even though this MResT is incomplete.
  const ck = c.mrestChecklist({ province: 'P', municipality: 'T', barangays: 3 }, team.map(v => Object.assign({ province: 'P', municipality: 'T' }, v)));
  assert.equal(ck.comp.status, 'incomplete');
  assert.equal(ck.items.women.s, 'gap'); assert.equal(ck.items.leaders.s, 'ok');
  assert.equal(ck.items.pbs.v, '2/3'); assert.equal(ck.items.sex.v, '1 blank'); assert.equal(ck.items.sex.s, 'warn'); assert.equal(ck.items.eo.s, 'pending');
  assert.ok(!ck.gaps.some(g => /Sex/.test(g)), 'blank sex is a warning, not a gap'); assert.equal(ck.items.community, undefined, 'no 50% item');
  assert.match(c.mrestNoSexWarning([ck]), /Sex is blank in KCIS for 1 member<\/b> in 1 MResT: T \(1\)\. Update their sex in KCIS\. This does not change whether an MResT is formed/);
  assert.ok(ck.gaps.some(g => /women are at least 40%/.test(g)));
  const t = c.mrestChecklistTotals([ck, c.mrestChecklist({ province: 'P', municipality: 'U', barangays: 2 }, [])]);
  assert.deepEqual([t.munis, t.inKcis, t.met, t.rate], [2, 1, 0, 0]);
});test('MResT page: org chart hidden at first, one cluster filter, and the checklist lives on the KPI page', () => {
  const c = context();
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/kpis.js'), 'utf8'), c, { filename: 'src/kpis.js' });
  assert.equal(c.MRT_STATE.showOrgChart, false);
  const src = fs.readFileSync(path.join(ROOT, 'src/mrest.js'), 'utf8');
  assert.match(src, /data-act="mrt-cluster-select"/);
  assert.doesNotMatch(src, /Co-Governance Presets|Filter by Functional Cluster/, 'the duplicate chip and card rows are gone');
  assert.doesNotMatch(src.slice(src.indexOf('function renderMrest()')), /mrestChecklistCard\(|mrestChecklistView\(/, 'the MResT page points to the KPI page instead');
  // The checklist follows the KPI page's area and its municipality search.
  c.people = () => ({ mrest: [] });
  c.baselineMunis = () => [{ province: 'Province A', municipality: 'Town A', barangays: 2 }, { province: 'Province B', municipality: 'Town A', barangays: 1 }];
  c.kpiScopeLabel = c.kpiScopeLabel || (s => s);
  const names = rows => rows.map(r => r.m.province + '|' + r.m.municipality);
  assert.deepEqual(names(c.mrestChecklistRows('', '')), ['Province A|Town A', 'Province B|Town A']);
  assert.deepEqual(names(c.mrestChecklistRows('p:Province B', '')), ['Province B|Town A']);
  assert.deepEqual(names(c.mrestChecklistRows('', 'province a')), ['Province A|Town A']);
  c.isMunicipalUser = () => true; c.homeKey = () => 'Province B|Town A';
  assert.deepEqual(names(c.mrestChecklistRows('', '')), ['Province B|Town A'], 'a municipal user sees only their own');
  c.isMunicipalUser = () => false; c.homeKey = () => '';
  c.icon = () => ''; c.pctText = v => v === null ? '—' : Math.round(v * 100) + '%';
  const view = c.mrestChecklistView('p:Province A', '');
  assert.match(view, /id="kpi-mr-view"/); assert.match(view, /MResT checklist per municipality · All of Province A/);
  assert.match(view, /id="kpi-mr-search"/); assert.match(view, /data-act="mrt-ck-print"/);
  assert.match(c.mrestChecklistView('', 'nowhere'), /No municipality matches “nowhere”/);
  c.profileReportCell = (l, v, s) => l + ' ' + v + ' ' + s; c.homeLabel = () => '';
  assert.match(c.mrestChecklistReportHtml('p:Province B', ''), /All of Province B · 1 municipalities/);
});
test('the EO column is ok once the EO is attached as the MResT organisational meeting MOV', () => {
  const c = context();
  const muni = { province: 'P', municipality: 'T', barangays: 1 }, vols = [{ province: 'P', municipality: 'T', key: 'a', position: 'Municipal Mayor', sex: 'female', committee: 'MResT' }];
  assert.equal(c.mrestChecklist(muni, vols).items.eo.s, 'pending', 'without the MOV import');
  assert.match(c.mrestChecklist(muni, vols).items.eo.why, /Import the MOV attachments/);
  let status = 'Lacking';
  c.profileModel = key => key === 'P|T' ? { movImported: true, byCode: { MREST: { rows: [{ group: {} }] } } } : null;
  c.profileRequirementStatus = (model, r, id) => id === 'eo' ? status : 'Submitted';
  assert.equal(c.mrestChecklist(muni, vols).items.eo.s, 'pending');
  assert.match(c.mrestChecklist(muni, vols).items.eo.why, /EO not yet attached in KCIS/);
  status = 'Submitted';
  const eo = c.mrestChecklist(muni, vols).items.eo;
  assert.deepEqual([eo.s, eo.v], ['ok', '✓']); assert.match(eo.why, /EO attached in KCIS \(MResT organisational meeting MOV\)/);
  assert.match(c.mrestEoPill(c.mrestEoState('P', 'T')), /EO attached/);
  // Attached even before any member is encoded.
  assert.equal(c.mrestChecklist(muni, []).items.eo.s, 'ok');
});
