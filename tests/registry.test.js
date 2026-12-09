const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');

function context() {
  const warnings = [], listeners = {};
  const c = {
    console: { warn: msg => warnings.push(msg), error() {}, log() {} },
    document: { addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); } }
  };
  vm.createContext(c);
  ['src/router.js', 'src/actions.js'].forEach(f =>
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f })
  );
  c.warnings = warnings;
  c.listeners = listeners;
  return c;
}

test('router registers pages, falls back to settings for unknown names, and rejects duplicates', () => {
  const c = context();
  const rendered = [];
  c.registerPage('settings', { owner: 'app.js', render: () => rendered.push('settings') });
  c.registerPage('kpis', { owner: 'kpis.js', render: () => rendered.push('kpis') });
  assert.deepEqual(Array.from(c.registeredPages()), ['kpis', 'settings']);
  c.pageFor('kpis').render();
  c.pageFor('unknown-page').render();
  assert.deepEqual(rendered, ['kpis', 'settings']);
  assert.throws(
    () => c.registerPage('kpis', { owner: 'other.js', render: () => {} }),
    /already registered by kpis\.js/
  );
});

test('actions rejects overlapping owns, scoped, and intra-module patterns', () => {
  const c = context();
  c.registerActions('a.js', { owns: ['kpi-'], scoped: ['global-stage'], click() {} });
  assert.throws(() => c.registerActions('b.js', { owns: ['kpi-sort'], click() {} }), /overlaps|already covers/);
  assert.throws(() => c.registerActions('b.js', { owns: ['kpi-hh-'], click() {} }), /already covers/);
  assert.throws(() => c.registerActions('b.js', { owns: ['global-stage'], click() {} }), /already covers/);
  assert.throws(() => c.registerActions('b.js', { owns: ['global-'], click() {} }), /already covers/);
  assert.throws(() => c.registerActions('b.js', { owns: ['foo-'], scoped: ['foo-bar'], click() {} }), /overlaps its own/);
  // Scoped-only registration is allowed when no owns are needed.
  c.registerActions('c.js', { scoped: ['local-only'] });
  assert.equal(c.actionIsScoped('local-only'), true);
});

test('actions delegates clicks via closest, keeps change/input direct, ignores scoped, and warns once for unowned', () => {
  const c = context();
  const seen = [];
  c.registerActions('kpis.js', {
    owns: ['kpi-'],
    scoped: ['local-pick'],
    click: (act, v) => seen.push(['click', act, v]),
    change: (act, v) => seen.push(['change', act, v]),
    input: (act, v) => seen.push(['input', act, v])
  });

  const makeEl = (act, v, parent) => ({
    getAttribute: k => (k === 'data-act' ? act : k === 'data-v' ? v : null),
    closest(sel) {
      if (sel !== '[data-act]') return null;
      if (act) return this;
      return parent ? parent.closest(sel) : null;
    }
  });

  // Click inside a child icon walks up to the button's data-act.
  const btn = makeEl('kpi-section', 'mrest');
  const iconChild = makeEl(null, null, btn);
  c.dispatchAction('click', { target: iconChild });
  assert.deepEqual(seen, [['click', 'kpi-section', 'mrest']]);

  // Change/input reads data-act directly off target, never walking up to a parent control.
  const nestedInput = makeEl(null, null, btn);
  c.dispatchAction('change', { target: nestedInput });
  c.dispatchAction('input', { target: nestedInput });
  assert.equal(seen.length, 1);

  const directInput = makeEl('kpi-search', 'butuan');
  c.dispatchAction('input', { target: directInput });
  assert.deepEqual(seen[1], ['input', 'kpi-search', 'butuan']);

  // Scoped actions stay silent; unknown actions warn once.
  c.dispatchAction('click', { target: makeEl('local-pick', '1') });
  assert.equal(c.warnings.length, 0);
  c.dispatchAction('click', { target: makeEl('typo-act', '1') });
  c.dispatchAction('click', { target: makeEl('typo-act', '2') });
  assert.equal(c.warnings.length, 1);
  assert.match(c.warnings[0], /No module owns the action "typo-act"/);
});

test('profile nav label updates via onAfterPageRender(status) without monkey-patching renderStatus', () => {
  const label = { textContent: 'Municipality Profile' };
  const c = {
    console, document: { addEventListener() {} }, window: {},
    STATE: { page: 'settings', stage: 1 }, preferences: { role: 'pea_mdm' },
    isMunicipalUser: () => c.preferences.role === 'pea_mdm',
    $: id => (id === 'profile-nav-label' ? label : null)
  };
  c.window = c;
  vm.createContext(c);
  ['src/router.js', 'src/actions.js', 'src/runtime.js', 'src/import.js', 'src/municipality-profile.js'].forEach(f =>
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f })
  );
  c.renderStatus();
  assert.equal(label.textContent, 'My Municipality');
  c.preferences.role = 'rpmo';
  c.renderStatus();
  assert.equal(label.textContent, 'Municipality Profile');
});
