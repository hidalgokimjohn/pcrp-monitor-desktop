const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');

function loadChangelogData() {
  const src = fs.readFileSync(path.join(ROOT, 'vendor', 'monitor', 'JS_Modals.html'), 'utf8');
  const start = src.indexOf('var CHANGELOG_DATA = [');
  const end = start === -1 ? -1 : src.indexOf('\n];', start);
  assert.notEqual(end, -1, 'JS_Modals.html defines CHANGELOG_DATA');
  return src.slice(start, end + 3);
}

function makeContext(overrides = {}) {
  const saved = {};
  const dlg = { open: false, showModal() { this.open = true; }, close() { this.open = false; }, addEventListener() {} };
  const body = { innerHTML: '' };
  const dot = { hidden: true };
  const ver = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).version;
  const c = {
    console,
    BUILT_IN: { monitorVersion: ver },
    prefs: () => saved,
    savePrefs: p => Object.assign(saved, p),
    esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    icon: () => '<i></i>',
    document: {
      addEventListener() {},
      getElementById: id => id === 'changelog-dialog' ? dlg : id === 'changelog-dialog-body' ? body : id === 'chg-dot' ? dot : null
    },
    _dlg: dlg,
    _body: body,
    _dot: dot,
    _saved: saved,
    ...overrides
  };
  vm.createContext(c);
  vm.runInContext(loadChangelogData(), c, { filename: 'vendor/monitor/JS_Modals.html' });
  ['src/actions.js', 'src/changelog.js'].forEach(f =>
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f })
  );
  return c;
}

test('Updates button sits next to Guides in masthead and build ships CHANGELOG_DATA with changelog.js', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'app.html'), 'utf8');
  const build = fs.readFileSync(path.join(ROOT, 'build.js'), 'utf8');
  assert.ok(html.includes('id="btn-guides"'));
  assert.ok(html.includes('id="btn-changelog"'));
  assert.ok(html.indexOf('id="btn-guides"') < html.indexOf('id="btn-changelog"'), 'Updates button appears right after Guides');
  assert.ok(html.includes('id="changelog-dialog"'));
  assert.ok(html.includes('/*@@CHANGELOG@@*/'));
  assert.ok(build.includes("'changelog.js'"));
  assert.ok(build.includes('var CHANGELOG_DATA = ['));
});

test('changelog reads CHANGELOG_DATA, filters by kind, and tracks unread dot state', () => {
  const c = makeContext();
  const ver = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).version;
  const releases = c.changelogReleases();
  assert.ok(releases.length > 0);
  assert.equal(c.changelogLatestId(), ver, 'latest changelog id matches version.json');
  assert.equal(c.actionOwnerFor('chg-open').owner, 'changelog.js');
  assert.equal(c.changelogHasUnread(), true);
  c.changelogSyncDot();
  assert.equal(c._dot.hidden, false, 'unread dot shows before first view');

  c.changelogOpen();
  assert.equal(c._dlg.open, true);
  assert.equal(c.changelogHasUnread(), false);
  assert.equal(c._dot.hidden, true, 'unread dot clears once viewed');
  assert.equal(c._saved.changelogSeen, ver);
  assert.ok(c._body.innerHTML.includes(releases[0].date));
  assert.ok(c._body.innerHTML.includes(releases[0].version));
  assert.ok(c._body.innerHTML.includes(releases[0].items[0].title));

  // Filter to "fixed" shows only Fixed items and omits New items
  const sampleFix = releases.flatMap(r => r.items).find(it => it.kind === 'fixed');
  const sampleNew = releases.flatMap(r => r.items).find(it => it.kind === 'new');
  assert.ok(sampleFix && sampleNew, 'CHANGELOG_DATA has both fix and feature entries');
  c.changelogClickAction('chg-filter', 'fixed');
  assert.ok(c._body.innerHTML.includes(c.esc(sampleFix.title)));
  assert.ok(!c._body.innerHTML.includes(c.esc(sampleNew.title)));

  c.changelogClose();
  assert.equal(c._dlg.open, false);
});
