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
  assert.deepEqual(Array.from(c.GUIDE_ORDER), ['import']);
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
