const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');

function context(extra) {
  const store = {};
  const c = Object.assign({
    console,
    document: { addEventListener() {} },
    STATE: { page: 'settings', computed: true },
    SAVED: { dataStamp: 's1' },
    esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;'),
    attr: s => String(s == null ? '' : s),
    n: v => String(v),
    icon: () => '<svg></svg>',
    today: () => '2026-12-16',
    savedGet: k => Promise.resolve(store[k]),
    savedPut: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); return Promise.resolve(); },
    profileKey: p => p.province + '|' + p.municipality + '|' + (p.barangay || ''),
    profileCvEncoded: s => s === 'Encoded' || s === 'Needs fixing',
    profileCvLoaded: () => true
  }, extra || {});
  c.store = store;
  vm.createContext(c);
  ['src/router.js', 'src/actions.js', 'src/lost.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f }));
  return c;
}

// One municipality, two barangays and a municipal activity, built the way profileModel shapes it.
function model(opts) {
  const o = Object.assign({ ataEncoded: true, ataAttendees: true, ataForms: ['Attendance sheet', 'Minutes'], linEncoded: true, mrestTeam: 'Encoded', movImported: true, brestAta: 'Encoded' }, opts || {});
  const place = b => ({ province: 'ADN', municipality: 'Tubay', barangay: b });
  const group = forms => ({ requirements: ['Attendance sheet', 'Minutes', 'Photos'].map(name => ({ name, status: forms.indexOf(name) !== -1 ? 'Submitted' : 'Lacking' })) });
  return {
    key: 'ADN|Tubay', municipality: 'Tubay', province: 'ADN', movImported: o.movImported, trackerImported: true,
    activities: [
      { code: 'MREST', seq: '1', label: 'MResT organisational meeting', stage: 1, level: 'Municipal', rows: [
        { expected: true, place: place(''), encoded: true, withAttendees: true, group: group(['Minutes']) }] },
      { code: 'BA1', seq: '2', label: '1st Barangay Assembly', stage: 1, level: 'Barangay', rows: [
        { expected: true, place: place('Ata-atahon'), encoded: o.ataEncoded, withAttendees: o.ataAttendees, group: group(o.ataForms) },
        { expected: true, place: place('Lingayao'), encoded: o.linEncoded, withAttendees: o.linEncoded, group: group([]) },
        { expected: false, place: place('Tagpangahoy'), encoded: false, withAttendees: false, group: group([]) }] },
      { code: 'BA2', seq: '10', label: '2nd Barangay Assembly', stage: 2, level: 'Barangay', rows: [
        { expected: true, place: place('Ata-atahon'), encoded: true, withAttendees: true, group: group(['Photos']) }] },
      { code: 'APPRAISAL', appraisal: true, rows: [] }
    ],
    teams: { MREST: [{ body: 'MResT', status: o.mrestTeam }], BA1: [{ key: 'ADN|Tubay|Ata-atahon', body: 'BResT', status: o.brestAta }] }
  };
}
function withModel(c, m) {
  c.profileActivityCv = (mm, a) => mm.teams[a.code] ? { assessed: true, teams: mm.teams[a.code] } : null;
  c.profileIndex = () => ({ base: { muniList: [{ province: 'ADN', municipality: 'Tubay' }] } });
  c.profileModel = () => m;
}

test('a pull is kept as places and form names only, one line per expected target', () => {
  const c = context();
  withModel(c, model());
  const fp = c.lostFingerprint(model());
  assert.deepEqual(Object.keys(fp.t).sort(), ['BA1|Ata-atahon', 'BA1|Lingayao', 'BA2|Ata-atahon', 'MREST|']);
  assert.deepEqual(JSON.parse(JSON.stringify(fp.t['BA1|Ata-atahon'])), [1, 1, ['Attendance sheet', 'Minutes'], ['BResT']]);
  assert.deepEqual(JSON.parse(JSON.stringify(fp.t['BA1|Lingayao'])), [1, 1]);
  assert.deepEqual(JSON.parse(JSON.stringify(fp.t['MREST|'])), [1, 1, ['Minutes'], ['MResT']]);
  assert.deepEqual(JSON.parse(JSON.stringify(fp.acts.BA1)), ['2', '1st Barangay Assembly', 1]);
  const snap = c.lostSnapshot();
  assert.equal(snap.pullDate, '2026-12-16');
  assert.deepEqual(JSON.parse(JSON.stringify(snap.flags)), { tracker: true, movs: true, cvs: true });
  assert.ok(!JSON.stringify(snap).match(/participant|name"/i), 'no people in the record');
});

test('what was there before and is gone now is listed by kind; a target no longer expected is not a loss', () => {
  const c = context();
  withModel(c, model());
  const before = c.lostFingerprint(model());
  const after = c.lostFingerprint(model({ ataAttendees: false, ataForms: ['Minutes'], linEncoded: false, mrestTeam: 'Not encoded', brestAta: 'Needs fixing' }));
  const items = c.lostCompare(before, after, { tracker: true, movs: true, cvs: true });
  const lines = Array.from(items, it => it.place + ' · ' + it.code + ' · ' + it.kind + ' · ' + Array.from(it.what).join('; '));
  assert.deepEqual(lines, [
    ' · MREST · team · MResT',
    'Ata-atahon · BA1 · attendees · ',
    'Ata-atahon · BA1 · mov · Attendance sheet',
    'Lingayao · BA1 · encoding · '
  ]);
  // "Needs fixing" still has members, so the BResT is not lost. Unencoding covers its attendees, so only one line.
  assert.ok(!lines.some(l => l.includes('BResT')));
  assert.equal(lines.filter(l => l.startsWith('Lingayao')).length, 1);
  // Gains are not losses, and an export missing from either pull is not compared.
  assert.equal(c.lostCompare(after, before, { tracker: true, movs: true, cvs: true }).length, 0);
  assert.deepEqual(Array.from(c.lostCompare(before, after, { tracker: true, movs: false, cvs: false }), it => it.kind), ['attendees', 'encoding']);
});

test('pulls are kept by date: a re-import replaces its own date, the newest is compared with the latest earlier one', () => {
  const c = context();
  let pulls = [];
  ['2026-12-10', '2026-12-14', '2026-12-15'].forEach(d => { pulls = c.lostAddPull(pulls, { pullDate: d, munis: {}, flags: {} }); });
  pulls = c.lostAddPull(pulls, { pullDate: '2026-12-16', munis: {}, flags: {}, savedAt: 'a' });
  assert.deepEqual(Array.from(pulls, p => p.pullDate), ['2026-12-14', '2026-12-15', '2026-12-16']);
  pulls = c.lostAddPull(pulls, { pullDate: '2026-12-16', munis: {}, flags: {}, savedAt: 'b' });
  assert.equal(pulls.length, 3);
  assert.equal(pulls[2].savedAt, 'b');
  assert.equal(c.lostPair(pulls, '2026-12-16').prev.pullDate, '2026-12-15');
  assert.equal(c.lostPair(pulls, '2026-12-14'), null);
  assert.equal(c.lostPair(pulls, '2026-12-20'), null);
});

test('recording two pulls shows the loss on the municipality page, the region views and the CSV', async () => {
  const c = context({ prefs: () => ({ evalDate: '2026-12-15' }), PROFILE_STATE: { stage: 1 } });
  c.pullDate = () => c.prefs().evalDate;
  c.downloadCsv = () => {}; c.csvOf = r => r; c.stamp = () => 'x';
  withModel(c, model());
  await c.lostRecordPull();
  // No earlier pull yet: nothing is shown and nothing is published as a count.
  assert.equal(c.lostReport(), null);
  assert.equal(c.lostMuniHtml(model()), '');
  assert.equal(c.lostRegionHtml(1), '');
  c.prefs = () => ({ evalDate: '2026-12-16' });
  withModel(c, model({ ataForms: ['Minutes'] }));
  await c.lostRecordPull();
  assert.equal(c.store.pulls.length, 2);
  const r = c.lostReport();
  assert.equal(r.prevDate, '2026-12-15');
  assert.equal(c.lostItemsFor('ADN|Tubay', 1).length, 1);
  assert.equal(c.lostItemsFor('ADN|Tubay', 2).length, 0);
  const card = c.lostMuniHtml(model());
  assert.match(card, /Lost since the 2026-12-15 pull/);
  assert.match(card, /Ata-atahon<\/td><td class="num">2<\/td><td>1st Barangay Assembly<\/td><td class="lost-what lost-mov">MOVs no longer attached: Attendance sheet/);
  assert.match(c.lostRegionHtml(1), /1 item lost since the 2026-12-15 pull<\/strong> in 1 municipality/);
  assert.match(c.lostRegionHtml(1), /data-act="profile-open-muni" data-v="ADN\|Tubay">Tubay <b>1<\/b>/);
  assert.match(c.lostRegionHtml(2), /Nothing lost since the 2026-12-15 pull in Stage 2/);
  c.PROFILE_STATE.stage = 2;
  assert.match(c.lostMuniHtml(model()), /Nothing lost .* in Stage 2; 1 item lost in other stages/);
  const csv = c.lostCsvRows();
  assert.deepEqual(Array.from(csv[1]), ['ADN', 'Tubay', 'Ata-atahon', 1, '2', '1st Barangay Assembly', 'MOVs no longer attached', 'Attendance sheet', '2026-12-15', '2026-12-16']);
  // A published profile is someone else's pull: no comparison there.
  assert.equal(c.lostMuniHtml(Object.assign(model(), { published: true })), '');
});

test('the lost count is published with each trend point and shown in Trends', () => {
  const sync = fs.readFileSync(path.join(ROOT, 'src/sync.js'), 'utf8'), pub = fs.readFileSync(path.join(ROOT, 'api/publish.js'), 'utf8');
  const schema = fs.readFileSync(path.join(ROOT, 'db/schema.sql'), 'utf8'), trends = fs.readFileSync(path.join(ROOT, 'src/trends.js'), 'utf8');
  assert.match(sync, /lost_items: typeof lostReport === 'function' && lostReport\(\) \? lostItemsFor\(mKey, stage\)\.length : null/);
  assert.match(pub, /ALTER TABLE trend_points ADD COLUMN IF NOT EXISTS lost_items INTEGER/);
  assert.match(pub, /clearance_not_cleared, lost_items,\s*dqa_counted\s*\) VALUES/);
  assert.match(pub, /lost_items = EXCLUDED\.lost_items/);
  assert.match(schema, /ALTER TABLE trend_points ADD COLUMN IF NOT EXISTS lost_items INTEGER;/);
  assert.match(trends, /th\('lost', 'Lost', 'num'\)/);
  const build = fs.readFileSync(path.join(ROOT, 'build.js'), 'utf8'), html = fs.readFileSync(path.join(ROOT, 'src/app.html'), 'utf8');
  assert.match(build, /'\/\*@@LOST@@\*\/', \(\) => readSrc\('lost\.js'\)/);
  assert.match(html, /\/\*@@LOST@@\*\//);
});
