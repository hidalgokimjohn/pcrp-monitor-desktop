const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');

function context() {
  const menu = { hidden: true, innerHTML: '' };
  const c = { console, preferences: {}, LOADED: {}, KIND_INFO: { activityTracker: { label: 'Activity Tracker' }, movs: { label: 'MOV attachments' } },
    document: { addEventListener() {}, getElementById: id => id === 'guide-menu' ? menu : null, querySelector: () => null },
    window: { addEventListener() {}, removeEventListener() {} }, setInterval, clearInterval,
    esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), attr: s => String(s == null ? '' : s), today: () => '2026-12-10' };
  c.prefs = () => c.preferences; c.savePrefs = p => { c.preferences = p; };
  vm.createContext(c);
  ['src/router.js', 'src/actions.js', 'src/tour.js']
    .forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f }));
  c.menu = menu;
  return c;
}

test('the import guide walks scope, files, pull date, findings and saving, each step with a title and text', () => {
  const c = context(), g = c.GUIDES.import;
  assert.deepEqual(Array.from(c.GUIDE_ORDER), ['import', 'region', 'profile', 'kpi', 'clearance']);
  assert.equal(g.steps.length, 10);
  g.steps.forEach((s, i) => { assert.ok(s.title, 'step ' + (i + 1) + ' has a title'); assert.ok(c.guideText(s.body).length > 40, 'step ' + (i + 1) + ' explains something'); });
  assert.deepEqual(Array.from(g.steps, s => typeof s.target === 'string' ? s.target : s.target ? 'fn' : ''),
    ['', '#btn-import-top', '#home-card', '#drop', '#import-list .import-grid', '[data-act="im-evaldate"]', '#btn-compute', 'fn', '#btn-clear', '']);
  // The export list names what is required, and says which files are already in.
  let kinds = c.guideImportKinds();
  assert.match(kinds, /<b>Activity Tracker<\/b> <span class="guide-req">Required<\/span>/);
  assert.match(kinds, /<b>MOV attachments<\/b> <span class="guide-req">Required<\/span>/);
  assert.match(kinds, /<b>sfm<\/b> <span class="guide-opt">Optional<\/span>/);
  assert.doesNotMatch(kinds, /✓ loaded/);
  c.LOADED.activityTracker = { file: 'x.xlsx' };
  assert.match(c.guideImportKinds(), /Activity Tracker<\/b> <span class="guide-req">Required<\/span> <span class="guide-ok">✓ loaded<\/span>/);
  // The pull-date step explains where the box is until the Activity Tracker is loaded.
  assert.doesNotMatch(c.guideText(g.steps[5].body), /appears under the file cards/);
  c.LOADED = {};
  assert.match(c.guideText(g.steps[5].body), /appears under the file cards once the Activity Tracker is loaded/);
});

test('the card sits below the highlight when it fits, else above, beside, or centred with no highlight', () => {
  const c = context(), card = { w: 380, h: 200 }, view = { w: 1200, h: 800 };
  const box = (top, left, width, height) => ({ top, left, width, height, bottom: top + height, right: left + width });
  assert.deepEqual(JSON.parse(JSON.stringify(c.guidePlace(null, card, view))), { top: 300, left: 410, side: 'center' });
  let p = c.guidePlace(box(100, 500, 200, 40), card, view);
  assert.equal(p.side, 'below'); assert.equal(p.top, 154); assert.equal(p.left, 410);
  assert.equal(c.guidePlace(box(600, 500, 200, 100), card, view).side, 'above');
  assert.equal(c.guidePlace(box(10, 20, 300, 780), card, view).side, 'right');
  assert.equal(c.guidePlace(box(10, 800, 390, 780), card, view).side, 'left');
  assert.equal(c.guidePlace(box(10, 0, 1200, 780), card, view).side, 'over');
  // Never off the edge of the screen (horizontally or vertically, including targets scrolled off-screen).
  p = c.guidePlace(box(100, 1150, 40, 40), card, view);
  assert.equal(p.left, 1200 - 380 - 12);
  assert.equal(c.guidePlace(box(100, 0, 20, 20), card, view).left, 12);
  p = c.guidePlace(box(-300, 500, 200, 40), card, view);
  assert.ok(p.top >= 12 && p.top + card.h <= view.h - 12, 'scrolled above viewport stays on screen');
  p = c.guidePlace(box(1000, 500, 200, 40), card, view);
  assert.ok(p.top >= 12 && p.top + card.h <= view.h - 12, 'scrolled below viewport stays on screen');
  p = c.guidePlace(box(-300, 0, 1200, 40), card, view);
  assert.equal(p.top, 12);
  p = c.guidePlace(box(1000, 0, 1200, 40), card, view);
  assert.equal(p.top, view.h - card.h - 12);
});

test('guide lifecycle cleans up, updates dynamic step bodies live, and guards keyboard shortcuts', () => {
  const created = [], removed = [];
  let timerId = 0, clearedTimer = null, openDialog = null;
  const makeEl = () => {
    const el = {
      className: '', hidden: false, innerHTML: '', style: {}, attrs: {}, offsetWidth: 380, offsetHeight: 200,
      setAttribute(k, v) { this.attrs[k] = v; },
      querySelector(sel) { return sel === '.guide-body' ? bodySlot : null; },
      parentNode: { removeChild(node) { removed.push(node); } }
    };
    return el;
  };
  const bodySlot = { innerHTML: '' };
  const btn = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, focus() {} };
  const menu = { hidden: true, innerHTML: '', style: {}, getBoundingClientRect: () => ({ left: -35, right: 305, width: 340 }) };
  const docListeners = {}, winListeners = {};
  const c = {
    console, preferences: {}, LOADED: {}, KIND_INFO: { activityTracker: { label: 'Activity Tracker' }, movs: { label: 'MOV attachments' } },
    document: {
      body: { appendChild(n) { created.push(n); } },
      createElement: () => makeEl(),
      addEventListener(t, fn) { (docListeners[t] = docListeners[t] || []).push(fn); },
      removeEventListener(t, fn) { docListeners[t] = (docListeners[t] || []).filter(x => x !== fn); },
      getElementById: id => id === 'guide-menu' ? menu : id === 'btn-guides' ? btn : null,
      querySelector: sel => sel === 'dialog[open]' ? openDialog : null
    },
    window: {
      innerWidth: 1200, innerHeight: 800,
      addEventListener(t, fn) { (winListeners[t] = winListeners[t] || []).push(fn); },
      removeEventListener(t, fn) { winListeners[t] = (winListeners[t] || []).filter(x => x !== fn); }
    },
    setInterval: () => ++timerId,
    clearInterval: id => { clearedTimer = id; },
    esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
    attr: s => String(s == null ? '' : s),
    today: () => '2026-12-10'
  };
  c.prefs = () => c.preferences; c.savePrefs = p => { c.preferences = p; };
  vm.createContext(c);
  ['src/router.js', 'src/actions.js', 'src/tour.js']
    .forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f }));

  c.guideStart('import');
  assert.equal(c.GUIDE_RUN.i, 0);
  // Modified arrow keys and open modal dialogs do not hijack navigation or close the guide.
  c.guideKey({ key: 'ArrowRight', altKey: true, preventDefault() {} });
  assert.equal(c.GUIDE_RUN.i, 0);
  c.guideKey({ key: 'ArrowRight', target: { tagName: 'DIV', isContentEditable: true }, preventDefault() {} });
  assert.equal(c.GUIDE_RUN.i, 0);
  openDialog = {};
  c.guideKey({ key: 'Escape', preventDefault() {} });
  assert.ok(c.GUIDE_RUN, 'Escape while a modal dialog is open leaves the guide alone');
  openDialog = null;

  // Dynamic step body (step 5: exports list) refreshes on guidePosition when files are loaded mid-step.
  c.guideShow(4);
  assert.doesNotMatch(c.GUIDE_RUN.bodyHtml, /✓ loaded/);
  c.LOADED.activityTracker = { file: 'x.xlsx' };
  c.guidePosition();
  assert.match(bodySlot.innerHTML, /✓ loaded/);

  // Opening the Guides menu closes an active guide and shifts right so it does not clip past the left edge.
  c.guideMenuToggle(true);
  assert.equal(c.GUIDE_RUN, null);
  assert.equal(clearedTimer, 1);
  assert.equal(removed.length, 3);
  assert.equal(menu.style.right, '-47px');
});

test('finishing a guide is remembered on this PC and shown in the Guides menu', () => {
  const c = context();
  assert.equal(c.guideDone('import'), false);
  c.renderGuideMenu();
  assert.match(c.menu.innerHTML, /data-act="guide-start" data-v="import"><b>How to import KCIS exports<\/b><span>.* · 10 steps<\/span>/);
  assert.match(c.menu.innerHTML, /Guides for the other modules are coming/);
  c.guideMarkDone('import');
  assert.equal(c.preferences.guides.import, '2026-12-10');
  assert.ok(c.guideDone('import'));
  c.renderGuideMenu();
  assert.match(c.menu.innerHTML, /How to import KCIS exports <span class="guide-ok">✓ done<\/span>/);
});

test('the app loads the guides and offers them in the header and the import card', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src/app.html'), 'utf8'), build = fs.readFileSync(path.join(ROOT, 'build.js'), 'utf8');
  assert.match(html, /id="btn-guides"[^>]*aria-haspopup="menu"/);
  assert.match(html, /id="guide-menu" role="menu" hidden/);
  assert.match(html, /data-act="guide-start" data-v="import">New here\? Follow the import guide →/);
  assert.match(html, /\/\*@@TOUR@@\*\//); assert.match(build, /'\/\*@@TOUR@@\*\/'.*tour\.js/);
});

// Both profile guides point at the page's own markup, so a renamed class or id fails here
// rather than leaving a step highlighting nothing.
const PROFILE_SOURCES = ['src/app.html', 'src/profile-core.js', 'src/profile-views.js', 'src/profile-checklists.js',
  'src/profile-directory.js', 'src/municipality-profile.js', 'src/kpis.js', 'src/mrest.js', 'src/clearance.js'].map(f => fs.readFileSync(path.join(ROOT, f), 'utf8')).join(' ');
function emitted(selector) {
  if (selector.charAt(0) === '#') return PROFILE_SOURCES.includes('id="' + selector.slice(1) + '"');
  if (selector.charAt(0) === '.') return PROFILE_SOURCES.includes(selector.slice(1));
  if (selector.slice(0, 14) === '[data-metric="') return PROFILE_SOURCES.includes("'" + selector.slice(14, -2) + "'");
  if (selector.slice(0, 11) === '[data-act="') {
    const act = selector.slice(11, -2);
    return PROFILE_SOURCES.includes('data-act="' + act + '"') || PROFILE_SOURCES.includes("profileButton('" + act + "'");
  }
  return false;
}
function targetsOf(g) { return Array.from(g.steps, s => typeof s.target === 'string' ? s.target : s.target ? 'fn' : ''); }
function checkSteps(c, g, name) {
  g.steps.forEach((s, i) => {
    assert.ok(s.title, name + ' step ' + (i + 1) + ' has a title');
    assert.ok(c.guideText(s.body).length > 40, name + ' step ' + (i + 1) + ' explains something');
    if (typeof s.target === 'string' && s.target) assert.ok(emitted(s.target), name + ' step ' + (i + 1) + ' target ' + s.target + ' is drawn by the page');
    if (s.fallback) assert.ok(emitted(s.fallback), name + ' step ' + (i + 1) + ' fallback ' + s.fallback + ' is drawn by the page');
  });
}

test('the municipality guide walks one municipality, its activities, barangays and evidence', () => {
  const c = context(), g = c.GUIDES.profile;
  assert.equal(g.steps.length, 12);
  checkSteps(c, g, 'profile');
  assert.deepEqual(targetsOf(g),
    ['', '#tab-profile', '.profile-band', '.profile-home-tabs', '.pstepper-card', '.profile-view-tabs', '.pchips',
      '[data-act="profile-cell"]', '[data-act="profile-barangay"]', '[data-act="profile-dqa"]', '[data-act="profile-print"]', '']);
  // It stays inside one municipality, and hands the region-wide views to the other guide.
  assert.ok(c.guideText(g.steps[0].body).includes('How to read the region-wide views'), 'the intro points at the companion guide');
});

test('the region guide walks the matrix, the list and the swimlane, and is hidden from a municipal scope', () => {
  const c = context(), g = c.GUIDES.region;
  assert.equal(g.steps.length, 10);
  checkSteps(c, g, 'region');
  assert.deepEqual(targetsOf(g),
    ['', '.pdir-tabbar', '.psw-fieldcard', '.pdm-summary', '.pdm-tools', '.pdm-table', '[data-act="profile-dir-matrix-print"]',
      '.pdir-region', '.psw-section', '']);
  // Only a regional scope sees the region-wide views, so only it is offered the guide.
  assert.ok(g.when());
  c.isMunicipalUser = () => true;
  assert.ok(!g.when());
  assert.deepEqual(Array.from(c.guideMenuIds()), ['import', 'profile', 'kpi', 'clearance']);
  c.isMunicipalUser = () => false;
  assert.deepEqual(Array.from(c.guideMenuIds()), ['import', 'region', 'profile', 'kpi', 'clearance']);
});

test('the region guide switches the view as it walks and puts the original one back', () => {
  const c = context();
  let renders = 0;
  c.STATE = { page: 'profile' };
  c.PROFILE_DIR = { view: 'swimlane' };
  c.PROFILE_STATE = { municipality: '', stage: 1 };
  c.profileDirLoadView = () => {}; c.profileDirSaveView = () => {}; c.renderMunicipalityProfile = () => { renders++; };
  // Reading does not switch; switching reports the view it replaced.
  assert.equal(c.guideDirView(), 'swimlane');
  assert.equal(renders, 0);
  assert.equal(c.guideDirView('matrix'), 'swimlane');
  assert.equal(c.PROFILE_DIR.view, 'matrix');
  assert.equal(renders, 1);
  // enter remembers, the walk switches, leave restores.
  c.PROFILE_DIR.view = 'list';
  c.GUIDES.region.enter();
  c.guideGoDirectory('swimlane');
  assert.equal(c.PROFILE_DIR.view, 'swimlane');
  c.GUIDES.region.leave();
  assert.equal(c.PROFILE_DIR.view, 'list');
  assert.equal(c.GUIDE_DIR_VIEW, '');
  // A municipality the user has open is never closed to show the directory.
  c.PROFILE_STATE.municipality = 'Agusan del Norte|Las Nieves';
  c.guideGoDirectory('matrix');
  assert.equal(c.PROFILE_DIR.view, 'list');
});

test('the guides adapt to the scope, to findings not yet built, and to what is missing', () => {
  const c = context();
  c.STATE = { page: 'settings', computed: false };
  assert.ok(c.guideProfileWhere().includes('tabs stay disabled until you import the Activity Tracker'));
  assert.ok(c.guideProfileWhere().includes('<b>Municipality Profile</b>'));
  c.STATE.computed = true;
  assert.ok(c.guideProfileWhere().includes('brings you straight here'));
  // No municipality open: the band step says how to get one, differently per scope.
  assert.ok(c.guideProfileBand().includes('Pick one from the list or the checklist matrix'));
  c.isMunicipalUser = () => true;
  assert.ok(c.guideProfileBand().includes('Choose yours in <b>Settings &amp; Setup</b>'));
  assert.ok(c.guideProfileWhere().includes('<b>My Municipality</b>'));
  c.document.querySelector = sel => sel === '.profile-band' ? {} : null;
  assert.ok(!c.guideProfileBand().includes('No municipality is open'));
  // The region step names the three views, and the way back when a municipality is open.
  assert.ok(c.guideRegionViews().includes('All municipalities</b> in the breadcrumb'));
  ['Activity &amp; MOV checklist', 'Municipalities', 'Activity swimlane'].forEach(v => assert.ok(c.guideRegionViews().includes(v)));
  c.document.querySelector = () => null;
  assert.ok(!c.guideRegionViews().includes('All municipalities</b> in the breadcrumb'));
  // MOV columns: nothing imported, a stage with no requirements, then a configured stage.
  c.PROFILE_STATE = { stage: 3, activity: '' };
  assert.ok(c.guideProfileMovNote().includes('until the <b>MOVs attachment</b> export is imported'));
  c.LOADED.movs = { file: 'movs.xlsx' };
  c.movStageAssessed = stage => stage === 1 || stage === 2;
  assert.ok(c.guideProfileMovNote().includes('configured for Stages 1 and 2. On Stage 3'));
  c.PROFILE_STATE.stage = 1;
  assert.equal(c.guideProfileMovNote(), '');
  // A municipal activity has no barangay table, so the steps that describe it say so.
  c.profileValidate = () => ({ byCode: { MREST: { label: 'MResT formation', level: 'Municipal' }, BA1: { label: '1st Barangay Assembly', level: 'Barangay' } } });
  c.PROFILE_STATE.activity = 'MREST';
  assert.ok(c.guideProfileLevelNote().includes('<b>MResT formation</b> open, a municipal activity'));
  c.PROFILE_STATE.activity = 'BA1';
  assert.equal(c.guideProfileLevelNote(), '');
  // The steps carrying those notes are evaluated per render, not frozen at load.
  const g = c.GUIDES.profile.steps;
  [5, 6, 7].forEach(i => assert.equal(typeof g[i].body, 'function', 'profile step ' + (i + 1) + ' body is dynamic'));
  assert.equal(typeof c.GUIDES.region.steps[1].body, 'function');
});

// A step that highlights nothing is the failure this guards: every step with a target must say
// what it needs on screen, because the page it describes has several states.
function profileContext() {
  const c = context();
  c.STATE = { page: 'profile', computed: true };
  c.PROFILE_STATE = { municipality: '', home: 'movmap', activity: '', barangay: '', stage: 1, view: 'status' };
  c.renders = 0;
  c.profilePersist = () => {};
  c.renderMunicipalityProfile = () => { c.renders++; };
  c.profileIndex = () => ({ base: { muniList: [{ province: 'Agusan del Norte', municipality: 'Las Nieves' }, { province: 'Surigao del Sur', municipality: 'Lianga' }] } });
  c.openMunicipalityProfile = key => {
    c.PROFILE_STATE.municipality = key; c.PROFILE_STATE.barangay = ''; c.renders++; return true;
  };
  c.ACTS = { MREST: { code: 'MREST', label: 'MResT formation', level: 'Municipal', rows: [1] },
    BA1: { code: 'BA1', label: '1st Barangay Assembly', level: 'Barangay', rows: [1, 2] } };
  c.profileValidate = () => c.PROFILE_STATE.municipality ? { byCode: c.ACTS } : null;
  c.profileStageActivities = () => [c.ACTS.MREST, c.ACTS.BA1];
  c.profileSelectActivity = code => {
    c.PROFILE_STATE.activity = code; c.PROFILE_STATE.home = 'sequence'; c.PROFILE_STATE.barangay = ''; c.PROFILE_STATE.view = 'status'; c.renders++;
  };
  return c;
}

test('every guide step with a target says what it needs on screen first', () => {
  const c = context();
  ['region', 'profile', 'kpi', 'clearance'].forEach(id => {
    const steps = c.GUIDES[id].steps;
    steps.forEach((s, i) => {
      if (!s.target) return;   // the intro and the closing card are centred on purpose
      assert.equal(typeof s.before, 'function', id + ' step ' + (i + 1) + ' must set its view up');
    });
  });
});

test('the municipality guide opens a municipality, leaves a barangay, and picks a barangay-level activity', () => {
  const c = profileContext();
  // Nothing open: it opens the first monitored municipality rather than describing an empty page.
  c.guideOpenMunicipality();
  assert.equal(c.PROFILE_STATE.municipality, 'Agusan del Norte|Las Nieves');
  // One already open is left alone.
  c.PROFILE_STATE.municipality = 'Surigao del Sur|Lianga';
  c.guideOpenMunicipality();
  assert.equal(c.PROFILE_STATE.municipality, 'Surigao del Sur|Lianga');
  // A barangay drill-down hides the municipality views, so it steps back out.
  c.PROFILE_STATE.barangay = 'surigao del sur|lianga|poblacion';
  c.guideOpenMunicipality();
  assert.equal(c.PROFILE_STATE.barangay, '');
  // The sequence steps need the Activities view.
  c.PROFILE_STATE.home = 'cvmap';
  c.guideSequenceView();
  assert.equal(c.PROFILE_STATE.home, 'sequence');
  // The barangay table needs a barangay-level activity: a municipal one is swapped out.
  c.PROFILE_STATE.activity = 'MREST';
  c.guideBarangayActivity();
  assert.equal(c.PROFILE_STATE.activity, 'BA1');
  // One that is already barangay-level is kept.
  c.guideBarangayActivity();
  assert.equal(c.PROFILE_STATE.activity, 'BA1');
});

test('the municipality guide puts the user back where they were', () => {
  const c = profileContext();
  c.PROFILE_STATE = { municipality: 'Surigao del Sur|Lianga', home: 'cvmap', activity: 'MREST', barangay: 'x', stage: 1, view: 'checklist' };
  const g = c.GUIDES.profile;
  g.enter();
  // The walk moves them about.
  c.guideBarangayActivity();
  assert.equal(c.PROFILE_STATE.home, 'sequence');
  assert.equal(c.PROFILE_STATE.activity, 'BA1');
  assert.equal(c.PROFILE_STATE.barangay, '');
  g.leave();
  assert.deepEqual({ m: c.PROFILE_STATE.municipality, h: c.PROFILE_STATE.home, a: c.PROFILE_STATE.activity, b: c.PROFILE_STATE.barangay, v: c.PROFILE_STATE.view },
    { m: 'Surigao del Sur|Lianga', h: 'cvmap', a: 'MREST', b: 'x', v: 'checklist' });
  assert.equal(c.GUIDE_PROFILE_AT, null);
  // Nothing imported yet: it changes nothing rather than throwing.
  const empty = profileContext();
  empty.profileIndex = () => ({ base: { muniList: [] } });
  empty.guideOpenMunicipality();
  assert.equal(empty.PROFILE_STATE.municipality, '');
});

test('a highlight that has drifted wholly out of view counts as off-screen, a tall one does not', () => {
  const c = context();
  c.window.innerHeight = 768;
  const box = (top, bottom) => ({ getBoundingClientRect: () => ({ top, bottom, height: bottom - top, width: 200 }) });
  assert.equal(c.guideOffScreen(box(-300, -50)), true, 'scrolled above the viewport');
  assert.equal(c.guideOffScreen(box(900, 950)), true, 'scrolled below the viewport');
  assert.equal(c.guideOffScreen(box(700, 900)), false, 'partly visible at the bottom');
  assert.equal(c.guideOffScreen(box(-100, 200)), false, 'partly visible at the top');
  assert.equal(c.guideOffScreen(box(-300, 1200)), false, 'a section taller than the viewport');
  assert.equal(c.guideOffScreen({ getBoundingClientRect: () => ({ top: 0, bottom: 0, height: 0, width: 0 }) }), false, 'an element with no box');
});

test('the KPI guide walks both sections, the household breakdown and the MResT checklist', () => {
  const c = context();
  const g = c.GUIDES.kpi;
  assert.equal(g.title, 'How to read the KPI page');
  assert.equal(g.steps.length, 15);
  checkSteps(c, g, 'kpi');
  assert.deepEqual(Array.from(targetsOf(g)), [
    '', '#tab-kpis', '.kpi-controls', '#stage-switch', '.kpi-section-tabs', '.kpi-dashboard-card',
    '[data-act="kpi-target"]', '[data-act="kpi-hh-view"]', '.kpi-hh-head', '.kpi-hh-tools', '.kpi-hh-wrap',
    '[data-act="kpi-hh-print"]', '[data-metric="mrestWomen"]', '#kpi-mr-view', ''
  ]);
  // Every user has KPIs, municipal scope included.
  assert.equal(g.when, undefined);
  assert.ok(Array.from(c.guideMenuIds()).includes('kpi'));
  assert.deepEqual(Array.from(c.GUIDE_ORDER), ['import', 'region', 'profile', 'kpi', 'clearance']);
});

test('the KPI guide opens the section and table each step describes, and puts the page back', () => {
  const c = context();
  c.STATE = { page: 'kpis', computed: true, stage: 1 };
  c.KPI_UI = { scope: 'p:Surigao del Sur', section: 'mrest', hhView: '', mrView: false, hhSearch: 'lianga', hhBelow: true };
  c.renders = 0;
  c.kpiPersist = () => {};
  c.renderKpis = () => { c.renders++; };
  c.kpiSection = x => (x === 'mrest' || x === 'volunteers' ? 'mrest' : 'households');
  const g = c.GUIDES.kpi;
  g.enter();
  // The household steps bring that section and its breakdown forward.
  c.guideKpiSection('households', 'barangay');
  assert.equal(c.KPI_UI.section, 'households');
  assert.equal(c.KPI_UI.hhView, 'barangay');
  assert.ok(c.renders > 0);
  // The MResT steps open the checklist; the breakdown is left as it is.
  c.guideKpiSection('mrest', undefined, true);
  assert.equal(c.KPI_UI.section, 'mrest');
  assert.equal(c.KPI_UI.mrView, true);
  assert.equal(c.KPI_UI.hhView, 'barangay');
  g.leave();
  assert.deepEqual({ s: c.KPI_UI.section, h: c.KPI_UI.hhView, m: c.KPI_UI.mrView, sc: c.KPI_UI.scope, q: c.KPI_UI.hhSearch, b: c.KPI_UI.hhBelow },
    { s: 'mrest', h: '', m: false, sc: 'p:Surigao del Sur', q: 'lianga', b: true });
  assert.equal(c.GUIDE_KPI_AT, null);
});

test('the KPI guide says what is missing: no imports, and a stage with no assembly', () => {
  const c = context();
  c.STATE = { page: 'kpis', computed: false, stage: 3 };
  c.LOADED = {};
  c.isMunicipalUser = () => false;
  c.profileQuorumCodes = stage => (stage === 3 ? [] : ['BA1']);
  // The tab is off and the rates are blank until the findings are built.
  assert.ok(c.guideKpiWhere().includes('Show findings'));
  assert.ok(c.guideKpiDataNote().includes('Not assessed'));
  // Stage 3 holds no barangay assembly.
  assert.ok(c.guideKpiStageNote().includes('Stage 3'));
  // With the imports in and a stage that has one, neither note appears.
  c.STATE = { page: 'kpis', computed: true, stage: 1 };
  c.LOADED = { activityTracker: { rows: 10 } };
  assert.equal(c.guideKpiDataNote(), '');
  assert.equal(c.guideKpiStageNote(), '');
  assert.ok(!c.guideKpiWhere().includes('Show findings'));
  // A municipal scope is told its area is fixed, not that it can choose one.
  c.isMunicipalUser = () => true;
  assert.ok(c.guideKpiScope().includes('fixed to your own municipality'));
});

test('the clearance guide walks the form, the three roles, the result and the rules', () => {
  const c = context();
  const g = c.GUIDES.clearance;
  assert.equal(g.title, 'How to generate a clearance');
  assert.equal(g.steps.length, 15);
  checkSteps(c, g, 'clearance');
  assert.deepEqual(Array.from(targetsOf(g)), [
    '', '#tab-clearance', '.clr-rule', '#clr-name', '.clr-role-tabs', '[data-act="clr-muni"]', '.clr-brgys',
    '[data-act="clr-generate"]', '#clr-result', '.clr-table', '[data-act="clr-exclude"]', '[data-act="clr-print"]',
    '#clr-rules', '#clr-staff', ''
  ]);
  // Every scope can sign clearances, a municipal one included.
  assert.equal(g.when, undefined);
  // Each role says what it answers for, and the closing card gives the steps for all three.
  const roles = c.guideText(g.steps[4].body), last = c.guideText(g.steps[14].body);
  ['<b>CEF</b>', '<b>AC</b>', '<b>PEA</b>'].forEach(r => { assert.ok(roles.includes(r)); assert.ok(last.includes(r)); });
  assert.match(roles, /BResT and SFMSC, and the CSPMC/);
  assert.match(last, /tick the assigned barangays/);
});

test('the clearance guide sets up the form it describes without generating, and puts it back', () => {
  const c = context();
  c.STATE = { page: 'kpis', computed: true };
  c.go = p => { c.STATE.page = p; };
  c.renders = 0;
  c.renderClearance = () => { c.renders++; };
  c.clearanceMunis = () => [{ province: 'Agusan del Norte', municipality: 'Las Nieves' }];
  c.CLEARANCE_UI = { name: 'Juan', role: 'AC', muni: '', brgys: ['Ata-atahon'], brgyQ: 'at', result: null, rulesOpen: false, pnOpen: false };
  const g = c.GUIDES.clearance;
  g.enter();
  // The barangay step needs a CEF with a municipality, so it chooses both.
  g.steps[6].before();
  assert.equal(c.STATE.page, 'clearance');
  assert.equal(c.CLEARANCE_UI.role, 'CEF');
  assert.equal(c.CLEARANCE_UI.muni, 'Agusan del Norte|Las Nieves');
  assert.equal(c.CLEARANCE_UI.brgys.length, 0);
  // The rules step opens the Covered activities card.
  g.steps[12].before();
  assert.equal(c.CLEARANCE_UI.rulesOpen, true);
  // Nothing was generated: no result, nothing saved.
  assert.equal(c.CLEARANCE_UI.result, null);
  assert.deepEqual(c.preferences, {});
  g.leave();
  assert.deepEqual({ r: c.CLEARANCE_UI.role, m: c.CLEARANCE_UI.muni, b: Array.from(c.CLEARANCE_UI.brgys), q: c.CLEARANCE_UI.brgyQ, o: c.CLEARANCE_UI.rulesOpen },
    { r: 'AC', m: '', b: ['Ata-atahon'], q: 'at', o: false });
  assert.equal(c.GUIDE_CLR_AT, null);
});

test('the clearance guide says what is missing: files, findings, a municipality and a result', () => {
  const c = context();
  c.STATE = { page: 'clearance', computed: false };
  c.KIND_INFO.volunteers = { label: 'Volunteer List' };
  c.CLEARANCE_UI = { role: 'CEF', muni: '', brgys: [], result: null };
  let data = c.guideClrDataNote();
  assert.match(data, /<b>Activity Tracker<\/b> <span class="guide-opt">Not loaded<\/span>/);
  assert.match(data, /<b>Volunteer List<\/b> <span class="guide-opt">Not loaded<\/span><br><span>a PEA only/);
  c.LOADED = { activityTracker: {}, movs: {}, volunteers: {} };
  data = c.guideClrDataNote();
  assert.equal((data.match(/✓ loaded/g) || []).length, 3);
  assert.ok(c.guideClrWhere().includes('Show findings'));
  assert.ok(c.guideClrCefNote().includes('No municipality'));
  assert.ok(c.guideClrResultNote().includes('generate one'));
  // With the findings built, a municipality chosen and a result on screen, the notes go.
  c.STATE.computed = true;
  c.CLEARANCE_UI = { role: 'CEF', muni: 'A|B', brgys: [], result: { verdict: 'sign' } };
  assert.ok(!c.guideClrWhere().includes('Show findings'));
  assert.equal(c.guideClrCefNote(), '');
  assert.equal(c.guideClrResultNote(), '');
  // A municipal scope is told its municipality is fixed.
  c.isMunicipalUser = () => true;
  assert.ok(c.guideText(c.GUIDES.clearance.steps[5].body).includes('already chosen'));
});
