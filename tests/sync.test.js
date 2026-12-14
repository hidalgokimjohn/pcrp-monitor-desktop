const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');

function makeContext(overrides = {}) {
  const c = {
    console,
    document: { addEventListener() {}, getElementById: () => null },
    window: { location: { protocol: 'https:' } },
    navigator: { onLine: true },
    fetch: () => Promise.resolve({ ok: true, status: 200, headers: { get: () => '' }, json: () => Promise.resolve({}) }),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    STATE: { page: 'trends', stage: 1, computed: true },
    LOADED: { activityTracker: { file: 'tracker.xlsx', rows: 120 }, movs: { file: 'movs.xlsx', rows: 80 } },
    SNAP: { findings: [{ province: 'Agusan del Norte', municipality: 'Las Nieves' }] },
    APP_VERSION: '2.17.0',
    prefs: () => ({ evalDate: '2026-12-14' }),
    today: () => '2026-12-14',
    esc: s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    attr: s => String(s == null ? '' : s),
    n: v => String(v == null ? '' : v),
    pct: v => v == null ? '—' : (Math.round(v * 1000) / 10).toFixed(1) + '%',
    icon: () => '<span class="ico"></span>',
    $: () => null,
    isMunicipalUser: () => false,
    homeKey: () => '',
    baselineMunis: () => [{ province: 'Agusan del Norte', municipality: 'Las Nieves', barangays: 2 }],
    profileModel: () => ({
      movImported: true,
      activities: [{
        code: 'BA1', stage: 1, appraisal: false, households: true,
        requirements: [{ id: 'r1' }],
        rows: [
          { expected: true, encoded: true, withAttendees: true, attendanceBacklog: false, group: { ready: true, required: 1, submitted: 1, lacking: 0 }, hh: { listed: 100, present: 80, rate: 0.8, status: 'met' } },
          { expected: true, encoded: true, withAttendees: false, attendanceBacklog: true, group: { ready: false, required: 1, submitted: 0, lacking: 1 }, hh: { listed: 100, present: 50, rate: 0.5, status: 'below' } }
        ]
      }]
    }),
    ...overrides
  };
  vm.createContext(c);
  ['src/router.js', 'src/actions.js', 'src/sync.js', 'src/trends.js'].forEach(f =>
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f })
  );
  return c;
}

test('sync stays safely disabled on file:// and when offline', () => {
  const fileCtx = makeContext({ window: { location: { protocol: 'file:' } } });
  assert.equal(fileCtx.syncCanReachApi(), false);
  const offlineCtx = makeContext({ navigator: { onLine: false } });
  assert.equal(offlineCtx.syncCanReachApi(), false);
  const onlineCtx = makeContext();
  assert.equal(onlineCtx.syncCanReachApi(), true);
});

test('syncBuildPublishBundle extracts compact PII-free municipal snapshots and stage trend points', () => {
  const c = makeContext();
  const bundle = c.syncBuildPublishBundle({ isOfficialCutoff: true });
  assert.equal(bundle.pullDate, '2026-12-14');
  assert.equal(bundle.isOfficialCutoff, true);
  assert.equal(bundle.municipalities.length, 1);
  const m = bundle.municipalities[0];
  assert.equal(m.muniKey, 'Agusan del Norte|Las Nieves');
  assert.deepEqual(Array.from(m.exportKinds), ['activityTracker', 'movs']);
  const st1 = m.trends[0];
  assert.equal(st1.stage, 1);
  assert.equal(st1.expected_slots, 2);
  assert.equal(st1.encoded_slots, 2);
  assert.equal(st1.attendee_slots, 1);
  assert.equal(st1.fully_complete_slots, 1);
  assert.equal(st1.fully_complete_pct, 0.5);
  assert.equal(st1.mov_backlog, 1);
  assert.equal(st1.dqa_open, 1);
  assert.equal(st1.zero_att_past_3d, 1);
  assert.equal(st1.hh_brgys_assessed, 2);
  assert.equal(st1.hh_brgys_met, 1);
  assert.equal(st1.hh_brgys_below_70, 1);
});

test('trends aggregates multi-municipality points by pull_date and renders inline SVG charts', () => {
  const c = makeContext();
  const series = c.trendsAggregateByDate([
    { muni_key: 'A|M1', pull_date: '2026-12-01', source_scope: 'pea', expected_slots: 10, encoded_slots: 8, attendee_slots: 6, team_slots: 6, mov_ready_slots: 4, fully_complete_slots: 4, mov_backlog: 12, dqa_open: 5, hh_brgys_assessed: 10, hh_brgys_met: 6, mrest_formed: true, mrest_kpi110_met: false },
    { muni_key: 'A|M2', pull_date: '2026-12-01', source_scope: 'rpmo', is_official_cutoff: true, expected_slots: 10, encoded_slots: 10, attendee_slots: 10, team_slots: 10, mov_ready_slots: 8, fully_complete_slots: 8, mov_backlog: 4, dqa_open: 2, hh_brgys_assessed: 10, hh_brgys_met: 8, mrest_formed: true, mrest_kpi110_met: true },
    { muni_key: 'A|M1', pull_date: '2026-12-10', source_scope: 'pea', expected_slots: 10, encoded_slots: 10, attendee_slots: 9, team_slots: 9, mov_ready_slots: 8, fully_complete_slots: 8, mov_backlog: 3, dqa_open: 1, hh_brgys_assessed: 10, hh_brgys_met: 9, mrest_formed: true, mrest_kpi110_met: true }
  ], '');
  assert.equal(series.length, 2);
  assert.equal(series[0].pullDate, '2026-12-01');
  assert.equal(series[0].fullyPct, 12 / 20);
  assert.equal(series[0].movBacklog, 16);
  assert.equal(series[0].cutoff, true);
  assert.equal(series[0].mrestKpi110Pct, 0.5);
  assert.equal(series[1].pullDate, '2026-12-10');
  assert.equal(series[1].fullyPct, 0.8);

  const svg = c.trendsSvgLineChart(
    [{ label: 'Fully Complete %', color: '#1d7a46', values: series.map(s => s.fullyPct) }],
    series.map(s => s.pullDate),
    { isPct: true, targetValue: 0.7, targetLabel: 'Target 70%' }
  );
  assert.match(svg, /<svg /);
  assert.match(svg, /<polyline /);
  assert.match(svg, /Target 70%/);
  assert.ok(c.pageFor('trends'), 'trends page is registered in router');
});
