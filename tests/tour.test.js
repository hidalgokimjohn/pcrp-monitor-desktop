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
  // Never off the edge of the screen.
  p = c.guidePlace(box(100, 1150, 40, 40), card, view);
  assert.equal(p.left, 1200 - 380 - 12);
  assert.equal(c.guidePlace(box(100, 0, 20, 20), card, view).left, 12);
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
