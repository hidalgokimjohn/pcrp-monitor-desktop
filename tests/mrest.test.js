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
  ['vendor/monitor/Code.js', 'vendor/monitor/Store.js', 'vendor/monitor/WebApp.js', 'src/runtime.js', 'src/activity-tracker.js', 'src/mov-core.js', 'src/people.js', 'src/verify.js', 'src/saved.js']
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

test('the community share counts principals with an office; no office is a note, not a gap', () => {
  const c = context();
  const m = (position) => ({ position, committee: 'MResT' });
  const team = [m('Municipal Mayor'), m('MPDC'), m('ME'), m('MSWDO'), m('MENRO'), m('MBO'),
    m('Punong Barangay'), m('Punong Barangay'), m('NGO/CSO Representative'), m('IPMR'), m('IPMR - Alternate'), m('MPDC - Alternate'), m('')];
  const s = c.getMrestTriageSummary(team, 2);
  assert.equal(s.internalTotal, 10);       // 13 less two alternates and one with no office
  assert.equal(s.communityCount, 4);
  assert.equal(s.unsetCount, 1);
  assert.equal(s.alternateCount, 2);
  let comp = c.mrestComposition(s);
  assert.equal(comp.status, 'incomplete');
  assert.match(comp.gaps.join(';'), /community wing at 40%/);
  assert.equal(comp.note, '1 member has no MResT position in KCIS');
  team.push(m('Punong Barangay'), m('NGO/CSO Representative'));
  comp = c.mrestComposition(c.getMrestTriageSummary(team, 2));
  assert.equal(comp.status, 'complete');
  assert.ok(c.mrestStatusPill(comp).includes('no MResT position in KCIS'));
  comp = c.mrestComposition(c.getMrestTriageSummary([m(''), m('Member')], 2));
  assert.equal(comp.status, 'incomplete');
  assert.deepEqual(Array.from(comp.gaps), ['no MResT position encoded in KCIS for any of the 2 members']);
});
