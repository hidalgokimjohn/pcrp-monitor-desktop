const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');

function context() {
  const c = { console, document: { addEventListener() {}, getElementById: () => null },
    attr: s => String(s == null ? '' : s), esc: s => String(s == null ? '' : s),
    STATE: { computed: false, page: 'settings' }, LOADED: {}, PROFILE_STATE: { municipality: '' },
    CLEARANCE_UI: { result: null }, went: [], printed: [], toasted: [] };
  c.window = c;
  c.go = page => { c.went.push(page); c.STATE.page = page; };
  c.toast = m => c.toasted.push(m);
  c.profileModel = key => key ? { municipality: key.split('|')[1] } : null;
  c.profilePrintReport = () => c.printed.push('municipality');
  c.profileDirMatrixPrint = () => c.printed.push('matrix');
  c.kpiPrintHouseholds = () => c.printed.push('households');
  c.mrestPrintChecklist = () => c.printed.push('mrest');
  c.clearancePrint = () => c.printed.push('clearance');
  vm.createContext(c);
  ['src/router.js', 'src/actions.js', 'src/reports.js'].forEach(f =>
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f }));
  return c;
}
function byId(c, id) { return c.REPORTS.filter(r => r.id === id)[0]; }

test('every printable report is listed once, with where it lives and what it is', () => {
  const c = context();
  assert.deepEqual(Array.from(c.REPORTS, r => r.id), ['municipality', 'matrix', 'households', 'mrest', 'sfm', 'clearance']);
  const seen = new Set();
  c.REPORTS.forEach(r => {
    assert.ok(r.title && r.title.length > 3, r.id + ' has a title');
    assert.ok(r.where && r.where.indexOf('\u00b7') !== -1, r.id + ' says which page and which view');
    assert.ok(r.blurb && r.blurb.length > 40, r.id + ' says what the report contains');
    assert.equal(typeof r.need, 'function');
    assert.equal(typeof r.open, 'function');
    assert.ok(!seen.has(r.id), 'ids are unique'); seen.add(r.id);
  });
  // Each one in the menu must be a report the module can actually open.
  const src = fs.readFileSync(path.join(ROOT, 'src/reports.js'), 'utf8');
  assert.match(src, /registerActions\('reports\.js', \{ owns: \['rep-'\]/);
});

test('a report that cannot be printed yet says why, naming what is missing', () => {
  const c = context();
  // Nothing imported: everything that needs the findings says so.
  assert.match(byId(c, 'municipality').need(), /Build the findings first/);
  assert.match(byId(c, 'matrix').need(), /Build the findings first/);
  assert.match(byId(c, 'households').need(), /Build the findings first/);
  assert.match(byId(c, 'mrest').need(), /Import the KCIS MResT Profile/);
  assert.match(byId(c, 'clearance').need(), /Pick a volunteer/);
  // Findings built, but nothing else.
  c.STATE.computed = true;
  assert.equal(byId(c, 'matrix').need(), '');
  assert.match(byId(c, 'municipality').need(), /Open a municipality/);
  assert.match(byId(c, 'households').need(), /Activity Tracker/);
  // With the imports and a municipality open, they are ready.
  c.LOADED.activityTracker = { rows: 10 };
  c.LOADED.mrest = { rows: 40 };
  c.PROFILE_STATE.municipality = 'Agusan del Norte|Las Nieves';
  ['municipality', 'matrix', 'households', 'mrest'].forEach(id => assert.equal(byId(c, id).need(), '', id + ' is ready'));
  // The MResT checklist also reads from the volunteer list when the profile export is missing.
  c.LOADED.mrest = null; c.LOADED.volunteers = { rows: 5 };
  assert.equal(byId(c, 'mrest').need(), '');
  // The SFM report is always filled on its own page, so it always points there.
  assert.match(byId(c, 'sfm').need(), /SFM page/);
});

test('opening a ready report prints it; one that is not ready goes to the page that makes it ready', () => {
  const c = context();
  c.STATE.computed = true; c.LOADED.activityTracker = { rows: 10 }; c.LOADED.mrest = { rows: 40 };
  c.PROFILE_STATE.municipality = 'Agusan del Norte|Las Nieves';
  c.reportsOpen('matrix');
  c.reportsOpen('households');
  c.reportsOpen('mrest');
  c.reportsOpen('municipality');
  assert.deepEqual(Array.from(c.printed), ['matrix', 'households', 'mrest', 'municipality']);
  assert.deepEqual(Array.from(new Set(c.went)), ['profile', 'kpis'], 'and each one lands on its own page first');
  // Not ready: it navigates and says what to do, rather than doing nothing.
  const d = context();
  d.reportsOpen('clearance');
  assert.deepEqual(Array.from(d.printed), []);
  assert.deepEqual(Array.from(d.went), ['clearance']);
  assert.match(d.toasted[0], /Pick a volunteer/);
  d.reportsOpen('sfm');
  assert.equal(d.STATE.page, 'sfm');
  // An unknown id does nothing at all.
  d.reportsOpen('nope');
  assert.deepEqual(Array.from(d.printed), []);
});

test('the menu lists every report and marks the ones that are not ready', () => {
  const c = context();
  let html = '';
  c.document.getElementById = id => id === 'reports-menu' ? { set innerHTML(v) { html = v; } } : null;
  c.renderReportsMenu();
  c.REPORTS.forEach(r => assert.ok(html.indexOf(r.title) !== -1, r.id + ' is in the menu'));
  assert.equal((html.match(/is-blocked/g) || []).length, 6, 'with nothing imported, every one is blocked');
  assert.match(html, /data-act="rep-open" data-v="households"/);
  assert.match(html, /everything this tool can print or save as PDF/);
  c.STATE.computed = true; c.LOADED.activityTracker = { rows: 1 }; c.LOADED.mrest = { rows: 1 };
  c.PROFILE_STATE.municipality = 'P|M';
  c.renderReportsMenu();
  assert.equal((html.match(/is-blocked/g) || []).length, 2, 'only the two filled in on their own page stay blocked');
  assert.ok(html.indexOf(c.REPORTS[0].blurb) !== -1, 'a ready report shows what it contains, not a warning');
});
