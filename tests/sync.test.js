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
    SNAP: { health: {} },
    // The monitor's Fix list: one finding new since the previous pull, one still open, one resolved, one elsewhere.
    apiFixList: () => ({
      previous: '2026-12-10',
      items: [
        { province: 'Agusan del Norte', municipality: 'Las Nieves', status: 'new' },
        { province: 'AGUSAN DEL NORTE', municipality: 'Las Nieves ', status: 'open' },
        { province: 'Agusan del Norte', municipality: 'Jabonga', status: 'new' }
      ],
      resolved: [{ province: 'Agusan del Norte', municipality: 'Las Nieves', status: 'resolved' }]
    }),
    historyDates: () => ['2026-12-10', '2026-12-14'],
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
  ['src/router.js', 'src/actions.js', 'src/sync.js', 'src/published.js', 'src/trends.js'].forEach(f =>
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
  // Open DQA comes from the Fix list (it used to read SNAP.findings, which never exists, so it was always 0).
  assert.equal(st1.dqa_open, 2);
  assert.equal(st1.dqa_new, 1);
  assert.equal(st1.dqa_still_open, 1);
  assert.equal(st1.dqa_resolved, 1);
  assert.equal(st1.dqa_counted, true);
  // No findings computed: published as not counted, never as a counted zero.
  const none = makeContext({ SNAP: null }).syncBuildPublishBundle({}).municipalities[0].trends[0];
  assert.equal(none.dqa_open, 0);
  assert.equal(none.dqa_counted, null);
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

test('account avatar renders Google photo with initials fallback, and rejects non-https URLs', () => {
  const c = makeContext();
  assert.equal(c.syncInitials('Kim John Hidalgo', 'k@gmail.com'), 'KH');
  assert.equal(c.syncInitials('Admin', 'a@gmail.com'), 'AD');
  assert.equal(c.syncInitials('', 'juan.dela@dswd.gov.ph'), 'JD');

  const withPhoto = c.syncAvatarHtml({ displayName: 'Kim John Hidalgo', email: 'k@gmail.com', avatarUrl: 'https://lh3.googleusercontent.com/a/photo' }, 'lg');
  assert.match(withPhoto, /sync-avatar-lg/);
  assert.match(withPhoto, />KH<\/span>/);
  assert.match(withPhoto, /<img src="https:\/\/lh3\.googleusercontent\.com\/a\/photo"/);
  assert.match(withPhoto, /onerror="this\.remove\(\)"/);

  const noPhoto = c.syncAvatarHtml({ displayName: 'Kim John Hidalgo', email: 'k@gmail.com', avatarUrl: '' }, 'sm');
  assert.doesNotMatch(noPhoto, /<img /);
  assert.match(noPhoto, />KH<\/span>/);

  const unsafePhoto = c.syncAvatarHtml({ displayName: 'Kim', email: 'k@gmail.com', avatarUrl: 'javascript:alert(1)' }, 'sm');
  assert.doesNotMatch(unsafePhoto, /<img /);
});

test('enhanced Cloud Sync Account modal shows avatar, position, editable profile fields and workspace status', () => {
  const body = { innerHTML: '' }, dlg = { open: false, showModal() { this.open = true; } };
  const c = makeContext({
    document: {
      addEventListener() {},
      getElementById: id => id === 'sync-dialog' ? dlg : id === 'sync-dialog-body' ? body : null
    }
  });
  c.SYNC_STATE.configured = true;
  c.SYNC_STATE.user = {
    email: 'kimpoyhidalgo@gmail.com',
    displayName: 'Kim John Hidalgo',
    position: 'PEO III',
    avatarUrl: '',
    role: 'rpmo',
    muniKey: null
  };
  c.syncRenderAuthDialog();
  assert.equal(dlg.open, true);
  assert.match(body.innerHTML, /sync-profile-hero/);
  assert.match(body.innerHTML, />KH<\/span>/);
  assert.match(body.innerHTML, /PEO III/);
  assert.match(body.innerHTML, /id="sync-prof-pos"/);
  assert.match(body.innerHTML, /data-act="sync-save-profile"/);
  assert.match(body.innerHTML, /Findings ready to publish/);
  assert.match(body.innerHTML, /bgv-eyebrow/);
  assert.match(body.innerHTML, /bgv-flag/);
  assert.match(body.innerHTML, /bgv-btn-solid/);
  assert.match(body.innerHTML, /bgv-arrow-link/);
  assert.match(body.innerHTML, /bgv-input/);

  const trendsRoot = { innerHTML: '' };
  const signedOutCtx = makeContext({
    $: id => id === 'trends-body' ? trendsRoot : null
  });
  signedOutCtx.SYNC_STATE.configured = true;
  signedOutCtx.SYNC_STATE.user = null;
  signedOutCtx.renderTrends();
  assert.match(trendsRoot.innerHTML, /bgv-notice/);
  assert.match(trendsRoot.innerHTML, /bgv-eyebrow/);
});

test('v2 official payload extracts full checklists/MResT/SFM with ZERO PII and hydrates cleanly', () => {
  const secretPii = ['Juan Dela Cruz', 'Maria Santos', 'Mayor Jose Rizal', 'Officer Pedro Reyes', 'Complainant narrative text'];
  let altLeader = true;
  const c = makeContext({
    normKey: s => String(s || '').trim().toLowerCase(),
    readBaseline: () => ({
      monitored: ['Las Nieves'],
      rows: [
        { province: 'Agusan del Norte', municipality: 'Las Nieves', barangay: 'Brgy One', stage2Prio: true },
        { province: 'Agusan del Norte', municipality: 'Las Nieves', barangay: 'Brgy Two', stage2Prio: false }
      ]
    }),
    buildBaseline: (rows) => ({
      rows,
      muniList: [{ province: 'Agusan del Norte', municipality: 'Las Nieves', barangays: 2 }]
    }),
    readActivities: () => [
      { code: 'MREST', seq: '1', label: 'MResT Org Meeting', level: 'Municipal', stage: 1, requirements: [] },
      { code: 'BA1', seq: '2', label: '1st BA', level: 'Barangay', stage: 1, households: true, requirements: [{ id: 'minutes', name: 'Minutes' }, { id: 'attendance', name: 'Attendance' }] }
    ],
    MOV_CATALOG: { BA1: [{ id: 'minutes', name: 'Minutes' }, { id: 'attendance', name: 'Attendance' }] },
    LOADED: {
      activityTracker: { file: 'tracker.xlsx', rows: 10 },
      movs: { file: 'movs.xlsx', rows: 5 },
      volunteers: { file: 'vols.xlsx', rows: 12 },
      mrest: { file: 'mrest.xlsx', rows: 8 },
      sfm: { file: 'sfm.xlsx', rows: 3 }
    },
    TABS: { Raw_SFM: { headers: [], rows: [] } },
    profileKey: p => [p.province, p.municipality, p.barangay || ''].map(x => String(x || '').trim().toLowerCase()).join('|'),
    profileModel: () => ({
      key: 'Agusan del Norte|Las Nieves',
      province: 'Agusan del Norte',
      municipality: 'Las Nieves',
      trackerImported: true,
      movImported: true,
      barangays: [
        { province: 'Agusan del Norte', municipality: 'Las Nieves', barangay: 'Brgy One' },
        { province: 'Agusan del Norte', municipality: 'Las Nieves', barangay: 'Brgy Two' }
      ],
      activities: [{
        code: 'BA1', seq: '2', level: 'Barangay', stage: 1, appraisal: false, households: true,
        requirements: [{ id: 'minutes' }, { id: 'attendance' }],
        rows: [
          {
            place: { province: 'Agusan del Norte', municipality: 'Las Nieves', barangay: 'Brgy One' },
            expected: true, encoded: true, withAttendees: true, attendanceBacklog: false,
            attendance: { participants: { male: 12, female: 18, unspecified: 0, total: 30 }, personVolunteers: { male: 2, female: 3, unspecified: 0, total: 5 }, dateStart: '2026-12-01', dateEnd: '2026-12-01' },
            group: { ready: true, required: 2, submitted: 2, lacking: 0, requirements: [{ id: 'minutes', status: 'Submitted' }, { id: 'attendance', status: 'Submitted' }] },
            hh: { listed: 100, present: 80, rate: 0.8, status: 'met' }
          },
          {
            place: { province: 'Agusan del Norte', municipality: 'Las Nieves', barangay: 'Brgy Two' },
            expected: true, encoded: true, withAttendees: false, attendanceBacklog: true,
            attendance: { participants: { male: 0, female: 0, unspecified: 0, total: 0 }, personVolunteers: { male: 0, female: 0, unspecified: 0, total: 0 }, dateStart: '2026-12-05', dateEnd: '2026-12-05' },
            group: { ready: false, required: 2, submitted: 0, lacking: 2, requirements: [{ id: 'minutes', status: 'Lacking' }, { id: 'attendance', status: 'Lacking' }] },
            hh: { listed: 100, present: 55, rate: 0.55, status: 'below' }
          }
        ]
      }]
    }),
    profileCvData: (model, st) => st === 1 ? ({
      bodies: [{ id: 'BREST' }, { id: 'SFMSC' }],
      municipal: { sfmc: [{ name: 'Juan Dela Cruz' }] },
      lines: [
        { name: 'Brgy One', total: 6, women: 4, untagged: 1, cells: [{ status: 'Encoded', members: 4, chairs: 0, memberRole: 4, reasons: [] }, { status: 'Needs fixing', members: 2, chairs: 0, memberRole: 2, reasons: ['no Chairperson'] }] },
        { name: 'Brgy Two', total: 0, women: 0, untagged: 0, cells: [{ status: 'Not encoded', members: 0, chairs: 0, memberRole: 0, reasons: [] }, { status: 'Not encoded', members: 0, chairs: 0, memberRole: 0, reasons: [] }] }
      ]
    }) : ({ bodies: [], municipal: {}, lines: [] }),
    people: () => ({
      mrest: [
        { province: 'Agusan del Norte', municipality: 'Las Nieves', name: 'Mayor Jose Rizal', position: 'Municipal Mayor', committee: 'MResT', sex: 'male' },
        { province: 'Agusan del Norte', municipality: 'Las Nieves', name: 'Maria Santos', position: 'MPDC - Alternate', committee: 'MResT', sex: 'female' }
      ]
    }),
    getMrestTriageSummary: () => ({
      totalMembers: 2, totalBrgys: 2, captainsCount: 0, captainsQuotaMet: false,
      communityCount: 0, internalTotal: 2, communityPct: 0, isQuorumMet: false,
      hasLce: true, lceName: 'Mayor Jose Rizal', leadsCount: 1, infraCount: 0, socialCount: 0,
      climateCount: 0, financeCount: 0, keyOfficesCount: 0, csoCount: 0, ipmrCount: 0,
      sbCount: 0, actCount: 0, otherCount: 0, unsetCount: 0, alternateCount: 1,
      altOrphans: [{ label: 'MPDC', hasPrincipal: false }]
    }),
    mrestComposition: () => ({ status: 'incomplete', gaps: ['All Punong Barangays'], members: 2, unset: 0, note: '', altNote: '1 alternate' }),
    mrestEoState: () => ({ verified: true, attached: true, ok: true, count: 2 }),
    mrestWomenKpi: (vols, rule) => ({
      members: 2, women: 1, leaders: rule ? 1 : 0, altLeaders: rule ? 1 : 0, noSex: 0,
      share: 0.5, leaderShare: rule ? 1 : 0, assessed: true, shareMet: true, leadersMet: !!rule, met: !!rule, status: rule ? 'met' : 'below'
    }),
    mrestLeaders: (vols, rule) => rule ? [vols[0], vols[1]] : [vols[0]],
    mrestAlternates: vols => [{ member: vols[1], office: 'mpdc', label: 'MPDC', hasPrincipal: false }],
    mrestMemberId: v => v.name + '|' + v.position,
    mrestTagOf: v => v.committee,
    classifyMrestRole: p => /mayor/i.test(p) ? 'LCE' : 'LEAD',
    mrestIsAlternateMember: v => /alternate/i.test(v.position),
    mrestAltLeaderOn: () => altLeader,
    MREST_CK_ITEMS: [['members', 'In KCIS', 'In KCIS'], ['women', 'Women >=40%', 'Women'], ['leaders', 'Leaders >=30%', 'Leaders']],
    SFM_FIELDS: { category: 'Category', sex: 'Sex', filing: 'Filing' },
    SFM_CHECKS: [{ id: 'open', sev: 'act', short: 'Open', label: 'Open', why: 'Why', todo: 'Todo' }],
    sfmBuild: () => ({
      asOf: '2026-12-14',
      summary: { total: 2, resolved: 1, open: 1, overdue: 0, oldestOpen: 4, typeA: 1, typeB: 1, typeC: 0, rated: 1, satisfied: 1, act: 1, toFix: 0, review: 1, dated: 1, first: '2026-12-01', last: '2026-12-10' },
      checks: [{ id: 'open', count: 1 }, { id: 'self', count: 1 }],
      entries: [
        { ref: 'SFM-001', barangay: 'Brgy One', level: 'Barangay', intake: '2026-12-10', encoded: '2026-12-11', lag: 1, eodb: 'Simple', type: 'B', nature: 'Type B', category: 'Procurement', status: 'Open', open: true, age: 4, flags: ['open', 'self'], complainant: 'Juan Dela Cruz', officer: 'Officer Pedro Reyes', narrative: 'Complainant narrative text', resolution: 'Private resolution' },
        { ref: 'SFM-002', barangay: 'Brgy Two', level: 'Barangay', intake: '2026-12-01', encoded: '2026-12-01', lag: 0, eodb: 'Simple', type: 'A', nature: 'Type A', category: 'Delay', status: 'Resolved', open: false, age: null, flags: [], complainant: 'Maria Santos', officer: 'Officer Pedro Reyes', narrative: 'Other private text', resolution: 'Done' }
      ],
      has: () => true
    }),
    sfmTally: (ents, f) => f === 'category' ? [['Procurement', 1], ['Delay', 1]] : [['Female', 1], ['Male', 1]],
    sfmGroups: () => [{ name: 'Brgy One', n: 1, open: 1, bc: 1, noDate: 0, fix: 0, dup: 0, latest: '2026-12-10', lags: [1] }],
    sfmMedian: arr => arr.length ? arr[0] : null
  });

  const bundle = c.syncBuildPublishBundle({});
  const json = JSON.stringify(bundle);
  for (const pii of secretPii) {
    assert.equal(json.includes(pii), false, 'Published bundle MUST NOT contain PII: ' + pii);
  }

  const snap = bundle.municipalities[0];
  assert.ok(snap.payload.official.tracker, 'official.tracker present');
  assert.ok(snap.payload.official.mov, 'official.mov present');
  assert.ok(snap.payload.official.cv, 'official.cv present');
  assert.ok(snap.payload.official.mrest, 'official.mrest present');
  assert.ok(snap.payload.official.sfm, 'official.sfm present');

  // Switch to Published Official mode and test hydrators
  c.SYNC_STATE.mode = 'published';
  c.SYNC_STATE.monitoring = {
    etag: 'W/"test1"',
    snapshots: [
      { muniKey: 'Agusan del Norte|Las Nieves', province: 'Agusan del Norte', municipality: 'Las Nieves', latestPullDate: '2026-12-14', isOfficialCutoff: true, sourceScope: 'rpmo', publishedBy: 'Kim John Hidalgo · PEO III', exports: snap.exports, payload: snap.payload },
      { muniKey: 'Agusan del Norte|Jabonga', province: 'Agusan del Norte', municipality: 'Jabonga', latestPullDate: '2026-12-12', isOfficialCutoff: false, sourceScope: 'pea', publishedBy: 'PEA Jabonga', exports: {}, payload: {} }
    ]
  };
  c.pubInvalidate();

  const ix = c.pubProfileIndex();
  assert.equal(ix.published, true);
  assert.equal(ix.attendance['agusan del norte|las nieves|brgy one|BA1'].participants.total, 30);
  assert.equal(ix.barangays['agusan del norte|las nieves|brgy one'].activities.BA1.hhListed, 100);
  assert.equal(ix.barangays['agusan del norte|las nieves|brgy one'].volunteers.BREST.status, 'Encoded');
  assert.equal(ix.mov.byKey['agusan del norte|las nieves|brgy one|BA1'].ready, true);
  assert.equal(ix.mov.byKey['agusan del norte|las nieves|brgy two|BA1'].lacking, true);

  // KPI 1.10 toggles properly with mrestAltLeaderOn()
  altLeader = true;
  assert.equal(c.pubMrestChecklist({ province: 'Agusan del Norte', municipality: 'Las Nieves', barangays: 2 }).women.met, true);
  altLeader = false;
  assert.equal(c.pubMrestChecklist({ province: 'Agusan del Norte', municipality: 'Las Nieves', barangays: 2 }).women.met, false);

  // SFM hydrator reconstructs summary, tallies, and PII-free action items
  const pubSfm = c.pubSfmData({});
  assert.equal(pubSfm.summary.total, 2);
  assert.equal(pubSfm.summary.open, 1);
  assert.equal(pubSfm.entries.length, 1);
  assert.equal(pubSfm.entries[0].ref, 'SFM-001');
  assert.equal(pubSfm.entries[0].complainant, '');
  assert.equal(pubSfm.entries[0].narrative, '');

  // Official Cut-off filter narrows snapshots cleanly
  c.SYNC_STATE.publishedCutoffOnly = true;
  c.pubInvalidate();
  assert.equal(c.pubSnapshots().length, 1);
  assert.equal(c.pubSnapshots()[0].muniKey, 'Agusan del Norte|Las Nieves');
});

test('decluttered masthead places mode switcher in utility row and only shows Publish when local findings are computed', () => {
  const els = {
    'sync-header-wrap': { hidden: true, innerHTML: '' },
    'sync-mode-wrap': { hidden: true, innerHTML: '' },
    'masthead-offline-note': { hidden: false, textContent: 'Files stay on this PC' },
    'masthead-mode-note': { textContent: 'Offline field console' }
  };
  const c = makeContext({
    STATE: { page: 'settings', stage: 1, computed: false },
    document: { addEventListener() {}, getElementById: id => els[id] || null }
  });
  c.SYNC_STATE.configured = true;
  c.SYNC_STATE.user = { email: 'kimpoyhidalgo@gmail.com', displayName: 'Kim John', position: 'PEO III', role: 'rpmo' };
  c.SYNC_STATE.mode = 'local';

  // Local draft with no computed files: mode switch in utility bar, Publish hidden from header
  c.syncRenderHeader();
  assert.equal(els['sync-mode-wrap'].hidden, false);
  assert.match(els['sync-mode-wrap'].innerHTML, /pub-mode-switch/);
  assert.equal(els['masthead-offline-note'].hidden, true);
  assert.doesNotMatch(els['sync-header-wrap'].innerHTML, /pub-mode-switch/);
  assert.doesNotMatch(els['sync-header-wrap'].innerHTML, /data-act="sync-publish"/);
  assert.match(els['sync-header-wrap'].innerHTML, /sync-account-btn/);

  // Once local findings are computed: Publish appears in header
  c.STATE.computed = true;
  c.syncRenderHeader();
  assert.match(els['sync-header-wrap'].innerHTML, /data-act="sync-publish"/);

  // In Published Official mode: Publish hides again and mode note updates
  c.SYNC_STATE.mode = 'published';
  c.syncRenderHeader();
  assert.equal(els['masthead-mode-note'].textContent, 'Published Official · Read-only');
  assert.doesNotMatch(els['sync-header-wrap'].innerHTML, /data-act="sync-publish"/);
});

test('trends carry each municipality forward, so a date pulled by one municipality still covers the region', () => {
  const c = makeContext();
  const pt = (k, d, fully, extra) => Object.assign({ muni_key: k, pull_date: d, expected_slots: 10, encoded_slots: 10, attendee_slots: 10, team_slots: 10, mov_ready_slots: fully, fully_complete_slots: fully, mov_backlog: 10 - fully }, extra || {});
  const series = c.trendsAggregateByDate([pt('A|M1', '2026-12-01', 2), pt('A|M2', '2026-12-01', 6), pt('A|M1', '2026-12-08', 4)], '');
  assert.equal(series.length, 2);
  // Dec 8: M1's new pull plus M2 carried from Dec 1, not M1 alone.
  assert.equal(series[1].munis, 2);
  assert.equal(series[1].fresh, 1);
  assert.equal(series[1].fullyPct, 10 / 20);
  assert.equal(series[1].movBacklog, 6 + 4);
  // One municipality on its own: only its own pulls.
  const m2 = c.trendsAggregateByDate([pt('A|M1', '2026-12-01', 2), pt('A|M2', '2026-12-01', 6), pt('A|M1', '2026-12-08', 4)], 'A|M2');
  assert.equal(m2.length, 1);
  assert.equal(m2[0].fullyPct, 0.6);
  // Two pulls on one day: the one published last stands.
  const same = c.trendsAggregateByDate([pt('A|M1', '2026-12-01', 2, { published_at: '2026-12-01T09:00:00Z' }), pt('A|M1', '2026-12-01', 5, { published_at: '2026-12-01T15:00:00Z' })], '');
  assert.equal(same[0].fullyPct, 0.5);
});

test('the trend chart spaces pulls by date and labels them with month names', () => {
  const c = makeContext();
  const svg = c.trendsSvgLineChart([{ label: 'Fully', color: 'var(--positive)', values: [0.1, 0.2, 0.5] }], ['2026-12-01', '2026-12-02', '2026-12-11'], { isPct: true });
  const xs = [...svg.matchAll(/<circle cx="([\d.]+)"/g)].map(m => Number(m[1]));
  // Dec 2 sits a tenth of the way along, not halfway.
  assert.ok(Math.abs((xs[1] - xs[0]) / (xs[2] - xs[0]) - 0.1) < 0.001, 'spaced by date: ' + xs.join(','));
  assert.match(svg, />Dec 1, 2026</);
  assert.match(svg, />Dec 11, 2026</);
  // The hover readout lists every line at the date under the pointer.
  const id = svg.match(/data-chart="(trdc\d+)"/)[1];
  assert.deepEqual(Array.from(c.trendsTipRows(c.TRENDS_CHARTS[id], 1, '')).map(r => r.label + ' ' + r.value), ['Fully 20.0%']);
  assert.equal(c.trendsShortDate('2026-01-05'), 'Jan 5');
});

test('municipality progress ranks each municipality, with its change since its own previous pull', () => {
  const c = makeContext();
  const pt = (k, prov, muni, d, fully, backlog) => ({ muni_key: k, province: prov, municipality: muni, pull_date: d, expected_slots: 20, encoded_slots: 20, attendee_slots: 20, team_slots: 20, mov_ready_slots: fully, fully_complete_slots: fully, mov_backlog: backlog });
  const mp = c.trendsMuniProgress([
    pt('ADN|Tubay', 'Agusan del Norte', 'Tubay', '2026-12-14', 4, 30), pt('ADN|Tubay', 'Agusan del Norte', 'Tubay', '2026-12-16', 6, 25),
    pt('ADS|Loreto', 'Agusan del Sur', 'Loreto', '2026-12-14', 10, 5), pt('ADS|Loreto', 'Agusan del Sur', 'Loreto', '2026-12-16', 8, 9),
    pt('SDS|Lianga', 'Surigao del Sur', 'Lianga', '2026-12-14', 2, 12), pt('SDS|Lianga', 'Surigao del Sur', 'Lianga', '2026-12-16', 2, 12),
    pt('SDN|Alegria', 'Surigao del Norte', 'Alegria', '2026-12-16', 1, 3)
  ]);
  assert.deepEqual(Array.from(mp.dates), ['2026-12-14', '2026-12-16']);
  const row = k => mp.rows.find(r => r.key === k);
  assert.equal(row('ADN|Tubay').trend, 'up');
  assert.ok(Math.abs(row('ADN|Tubay').change - 0.1) < 1e-9);
  assert.equal(row('ADN|Tubay').backlogChange, -5);
  assert.equal(row('ADS|Loreto').trend, 'down');
  assert.equal(row('SDS|Lianga').trend, 'flat');
  assert.equal(row('SDN|Alegria').trend, 'new');
  assert.equal(row('SDN|Alegria').change, null);
  assert.deepEqual(Array.from(row('SDN|Alegria').spark), [null, 0.05]);
  // Default order: Fully complete, highest first. Chips and search narrow it.
  assert.deepEqual(Array.from(c.trendsMpRows(mp.rows, '', '', '', -1), r => r.municipality), ['Loreto', 'Tubay', 'Lianga', 'Alegria']);
  assert.deepEqual(Array.from(c.trendsMpRows(mp.rows, '', 'down', '', -1), r => r.municipality), ['Loreto']);
  assert.deepEqual(Array.from(c.trendsMpRows(mp.rows, 'agusan', '', 'name', 1), r => r.municipality), ['Tubay', 'Loreto']);
  // Sorting by change puts a first pull (no change yet) last, either way round.
  assert.deepEqual(Array.from(c.trendsMpRows(mp.rows, '', '', 'change', -1), r => r.municipality), ['Tubay', 'Lianga', 'Loreto', 'Alegria']);
  assert.deepEqual(Array.from(c.trendsMpRows(mp.rows, '', '', 'change', 1), r => r.municipality), ['Loreto', 'Lianga', 'Tubay', 'Alegria']);
  // A falling backlog reads as good, a falling rate as bad.
  assert.match(c.trendsDeltaHtml(-5, 'count', false), /trd-good">▼ 5</);
  assert.match(c.trendsDeltaHtml(-0.1, 'pct', true), /trd-bad">▼ 10\.0 pts</);
  assert.match(c.trendsDeltaHtml(0, 'pct', true), /No change/);
  // The table and the CSV follow the same rows.
  c.profileChip = (act, v, label, count, on) => '<button data-act="' + act + '" data-v="' + v + '">' + label + ' ' + count + '</button>';
  c.TRENDS_UI.mpFilter = 'up';
  const html = c.trendsMpView(mp);
  assert.match(html, /id="trd-mp"/);
  assert.match(html, /data-act="trd-mp-open" data-v="ADN\|Tubay"/);
  assert.doesNotMatch(html, /data-v="ADS\|Loreto"/);
  assert.match(html, />Improved 1</);
  assert.match(html, /First pull 1/);
  const csv = c.trendsMpCsv(mp);
  assert.equal(csv.length, 2);
  assert.deepEqual(Array.from(csv[1]).slice(0, 8), ['Agusan del Norte', 'Tubay', '2026-12-16', '2026-12-14', '30.0', 6, 20, '10.0']);
});

test('trends pace: points a day over the recent pulls and the date it lands at that pace', () => {
  const c = makeContext();
  const pts = (vals, start) => vals.map((v, i) => ({ date: c.trendsIsoPlus(start || '2026-12-14', i), v }));
  // Region, 14 to 16 Dec: 31.0% → 37.7% is 3.35 pts a day; 62.3 pts left is 19 days, so Jan 4.
  const fp = c.trendsPace(pts([0.31, 0.351, 0.377]), 1);
  assert.equal(fp.status, 'on');
  assert.equal(fp.from, '2026-12-14');
  assert.equal(fp.days, 2);
  assert.ok(Math.abs(fp.perDay - 0.0335) < 1e-9);
  assert.equal(fp.daysLeft, 19);
  assert.equal(fp.finish, '2027-01-04');
  // A backlog heads for zero: 2129 → 1931 is 99 a day, 1931 left is 20 days.
  const bp = c.trendsPace(pts([2129, 2029, 1931]), 0);
  assert.equal(bp.status, 'on');
  assert.equal(bp.perDay, -99);
  assert.equal(bp.finish, '2027-01-05');
  assert.equal(c.trendsPace(pts([0.5, 0.5, 0.5]), 1).status, 'stalled');
  assert.equal(c.trendsPace(pts([0.5, 0.4]), 1).status, 'away');
  assert.equal(c.trendsPace(pts([0.4]), 1).status, 'one');
  assert.equal(c.trendsPace(pts([0.9, 1]), 1).status, 'done');
  assert.equal(c.trendsPace(pts([0, null]), 1).status, 'one', 'a missing value is not a pull');
  // Only the last 14 days count: a fast start a month ago does not flatter today's pace.
  const win = c.trendsPace([{ date: '2026-11-01', v: 0 }, { date: '2026-12-02', v: 0.5 }, { date: '2026-12-16', v: 0.52 }], 1);
  assert.equal(win.from, '2026-12-02');
  assert.equal(win.days, 14);
  // Very slow: no date, said as over a year.
  const slow = c.trendsPace(pts([0.1, 0.1001, 0.1006]), 1);
  assert.equal(slow.status, 'on');
  assert.equal(slow.finish, '');
});

test('trends: DQA not counted reads as not recorded, and data changes are flagged instead of passed off as progress', () => {
  const c = makeContext();
  const pt = (k, d, extra) => Object.assign({ muni_key: k, province: 'P', municipality: k.split('|')[1], pull_date: d, expected_slots: 10, encoded_slots: 9, attendee_slots: 8, team_slots: 9, mov_ready_slots: 4, fully_complete_slots: 4, mov_required: 50, mov_backlog: 20, dqa_open: 0, hh_brgys_assessed: 10, hh_brgys_met: 9 }, extra || {});
  const points = [
    pt('P|A', '2026-12-14', { mrest_formed: true, mrest_kpi110_met: false }), pt('P|B', '2026-12-14'), pt('P|C', '2026-12-14'),
    pt('P|A', '2026-12-15', { mrest_formed: true, mrest_kpi110_met: false }), pt('P|B', '2026-12-15', { mrest_formed: true, mrest_kpi110_met: true }), pt('P|C', '2026-12-15', { mrest_formed: false, mrest_kpi110_met: true }),
    pt('P|A', '2026-12-16', { mrest_formed: true, dqa_counted: true, dqa_open: 7 }), pt('P|B', '2026-12-16', { dqa_counted: true, dqa_open: 3 }), pt('P|C', '2026-12-16')
  ];
  const s = c.trendsAggregateByDate(points, '');
  assert.equal(s[0].dqaOpen, null, 'never counted: not recorded, not zero');
  assert.equal(s[2].dqaOpen, 10);
  assert.equal(s[2].dqaMunis, 2);
  assert.equal(s[0].mrestInKcis, 1);
  assert.equal(s[1].mrestInKcis, 3);
  assert.equal(s[1].mrestKpi110Pct, 2 / 3);
  assert.equal(s[0].attendeesPct, 0.8);
  assert.equal(s[0].teamsPct, 0.9);
  const notes = c.trendsDataNotes(s, false);
  const kpi = notes.find(x => x.tile === 'kpi110');
  assert.equal(kpi.date, '2026-12-15');
  assert.deepEqual(Array.from(kpi.tabs), ['kpi']);
  assert.match(kpi.text, /MResT data covers 3 municipalities, up from 1 on Dec 14/);
  assert.match(kpi.text, /not from field work/);
  const dqa = notes.find(x => x.tile === 'dqa');
  assert.equal(dqa.date, '2026-12-16');
  // Small moves in coverage are not flagged; nothing else changed here.
  assert.equal(notes.length, 3, notes.map(x => x.text).join(' | '));
  assert.ok(notes.some(x => x.date === '2026-12-16' && x.tile === 'kpi110'), 'MResT coverage 3 to 2 is a change too');
  assert.equal(c.trendsBigShift(100, 115), false);
  assert.equal(c.trendsBigShift(0, 4), true);
  // The four parts, largest shortfall first: MOVs here.
  const gaps = c.trendsGaps(s[0]);
  assert.equal(gaps[0].part.key, 'movReady');
  assert.equal(gaps[0].missing, 18);
  assert.ok(Math.abs(gaps[0].share - 0.6) < 1e-9);
  const parts = c.trendsPartsView(s, s.map(x => x.pullDate), []);
  assert.match(parts, /MOVs ready<\/b> is the largest gap: 18 of 30 activity targets \(60\.0%\) do not yet have every required MOV/);
  assert.match(parts, /Fully complete/);
  assert.match(parts, /stroke-dasharray="6 4"/);
  // Markers sit on the chart at their dates.
  const svg = c.trendsSvgLineChart([{ label: 'X', color: 'red', values: [0.1, 0.2, 0.3] }], ['2026-12-14', '2026-12-15', '2026-12-16'], { isPct: true, markers: [{ date: '2026-12-15', n: 2, title: 'MResT data added' }] });
  assert.match(svg, /class="trd-marker"><title>Dec 15, 2026: MResT data added<\/title>/);
  assert.match(svg, />2<\/text><\/g>/);
});

test('municipality progress flags stalled municipalities, the main gap and the finish at their pace', () => {
  const c = makeContext();
  const pt = (k, d, fully, movs, backlog) => ({ muni_key: k, province: 'P', municipality: k.split('|')[1], pull_date: d, expected_slots: 20, encoded_slots: 20, attendee_slots: 18, team_slots: 20, mov_ready_slots: movs, fully_complete_slots: fully, mov_backlog: backlog });
  const mp = c.trendsMuniProgress([
    pt('P|Flat', '2026-12-14', 5, 6, 30), pt('P|Flat', '2026-12-15', 5, 6, 30), pt('P|Flat', '2026-12-16', 5, 6, 30),
    pt('P|Once', '2026-12-15', 5, 6, 30), pt('P|Once', '2026-12-16', 5, 6, 30),
    pt('P|Up', '2026-12-14', 4, 6, 30), pt('P|Up', '2026-12-16', 8, 10, 20),
    ...['2026-12-14', '2026-12-15', '2026-12-16'].map(d => Object.assign(pt('P|Done', d, 20, 20, 0), { attendee_slots: 20 }))
  ]);
  const row = k => mp.rows.find(r => r.key === k);
  assert.equal(row('P|Flat').stalled, true);
  assert.equal(row('P|Flat').stalledSince, '2026-12-14');
  assert.equal(row('P|Flat').pace.status, 'stalled');
  assert.equal(row('P|Once').stalled, false, 'one unchanged pull is not yet stalled');
  assert.equal(row('P|Once').trend, 'flat');
  assert.equal(row('P|Done').stalled, false, 'a finished municipality is not stalled');
  assert.equal(row('P|Done').pace.status, 'done');
  assert.equal(row('P|Done').gap, null);
  assert.equal(row('P|Flat').gap.part.key, 'movReady');
  assert.equal(row('P|Flat').gap.missing, 14);
  // Up: 20% → 40% in 2 days is 10 pts a day, 60 pts left is 6 days.
  assert.equal(row('P|Up').pace.finish, '2026-12-22');
  assert.equal(c.trendsFinishText(row('P|Up')), 'Dec 22');
  assert.equal(c.trendsFinishText(row('P|Flat')), 'No movement');
  // The Stalled chip and sorting by finish: done first, then the soonest date, then no date.
  assert.deepEqual(Array.from(c.trendsMpRows(mp.rows, '', 'stalled', '', -1), r => r.municipality), ['Flat']);
  assert.deepEqual(Array.from(c.trendsMpRows(mp.rows, '', '', 'finish', 1), r => r.municipality), ['Done', 'Up', 'Flat', 'Once']);
  c.profileChip = (act, v, label, count) => '<button data-act="' + act + '" data-v="' + v + '">' + label + ' ' + count + '</button>';
  c.TRENDS_UI.mpFilter = '';
  const html = c.trendsMpView(mp);
  assert.match(html, />Stalled 1</);
  assert.match(html, /No movement since Dec 14/);
  assert.match(html, /<strong>Dec 22<\/strong><div class="tiny">in 6 days, 10\.0 pts a day/);
  assert.match(html, /trd-gap-tag[^>]*><i style="background:var\(--warning\)"><\/i>MOVs</);
  const csv = c.trendsMpCsv(mp);
  assert.deepEqual(Array.from(csv[0]).slice(-5), ['Stalled since', 'Main gap', 'Main gap ready %', 'Pace (pts a day)', 'At this pace']);
  const up = csv.find(r => r[1] === 'Up');
  assert.deepEqual(Array.from(up).slice(-5), ['', 'MOVs ready', '50.0', '10.0', '2026-12-22']);
});

test('the Trends page shows the pace, the Breakdown tab, data-change notes and DQA as not recorded', () => {
  const root = { innerHTML: '' };
  const c = makeContext({ $: id => id === 'trends-body' ? root : null, profileChip: () => '' });
  c.SYNC_STATE.configured = true;
  const pt = (k, d, fully, extra) => Object.assign({ muni_key: k, province: 'P', municipality: k.split('|')[1], pull_date: d, expected_slots: 100, encoded_slots: 95, attendee_slots: 90, team_slots: 92, mov_ready_slots: 45, fully_complete_slots: fully, mov_required: 300, mov_backlog: 200 - fully, hh_brgys_assessed: 10, hh_brgys_met: 9 }, extra || {});
  c.SYNC_STATE.trends = {
    stage: 1, cutoffOnly: false, freshness: [],
    points: [pt('P|A', '2026-12-14', 31), pt('P|B', '2026-12-14', 31, { mrest_formed: true, mrest_kpi110_met: false }),
      pt('P|A', '2026-12-15', 35, { mrest_formed: true, mrest_kpi110_met: true }), pt('P|B', '2026-12-15', 35, { mrest_formed: true, mrest_kpi110_met: false })]
  };
  c.renderTrends();
  assert.match(root.innerHTML, /Pace and projected finish/);
  assert.match(root.innerHTML, /<b>Fully complete<\/b> rose 4\.0 points in 1 day \(Dec 14 to Dec 15\)/);
  assert.match(root.innerHTML, /less than a week of pulls/);
  assert.match(root.innerHTML, /Not recorded/);
  assert.match(root.innerHTML, /data-act="trd-tab" data-v="parts"/);
  assert.match(root.innerHTML, /Changes in the data, not in field work/);
  assert.match(root.innerHTML, /Data changed Dec 15, see note 1/);
  assert.match(root.innerHTML, /class="trd-note-off"/, 'a KPI note is listed but not marked on the Compliance chart');
  c.TRENDS_UI.metric = 'parts';
  c.renderTrends();
  assert.match(root.innerHTML, /What holds Fully complete back, Dec 15, 2026/);
  c.TRENDS_UI.metric = 'kpi';
  c.renderTrends();
  assert.match(root.innerHTML, /class="trd-marker"/);
  c.TRENDS_UI.metric = 'progress';
});

test('Trends: the Province filter scopes the page, and By municipality draws one line each with pins that keep their colour', () => {
  const root = { innerHTML: '' };
  const c = makeContext({ $: id => id === 'trends-body' ? root : null, profileChip: () => '' });
  c.SYNC_STATE.configured = true;
  const pt = (prov, m, d, fully, extra) => Object.assign({ muni_key: prov + '|' + m, province: prov, municipality: m, pull_date: d, expected_slots: 100, encoded_slots: 95, attendee_slots: 90, team_slots: 92, mov_ready_slots: 45, fully_complete_slots: fully, mov_required: 300, mov_backlog: 200 - fully }, extra || {});
  c.SYNC_STATE.trends = {
    stage: 1, cutoffOnly: false,
    freshness: [{ muniKey: 'North|Alpha', province: 'North', municipality: 'Alpha', latestPullDate: '2026-12-15', sourceScope: 'kcis', publishedBy: 'x' },
      { muniKey: 'North|Loreto', province: 'North', municipality: 'Loreto', latestPullDate: '2026-12-15', sourceScope: 'kcis', publishedBy: 'x' },
      { muniKey: 'South|Loreto', province: 'South', municipality: 'Loreto', latestPullDate: '2026-12-15', sourceScope: 'kcis', publishedBy: 'x' }],
    points: [pt('North', 'Alpha', '2026-12-14', 20), pt('North', 'Alpha', '2026-12-15', 40),
      pt('North', 'Loreto', '2026-12-14', 10), pt('North', 'Loreto', '2026-12-15', 12),
      pt('South', 'Loreto', '2026-12-14', 60), pt('South', 'Loreto', '2026-12-15', 70)]
  };
  assert.deepEqual(Array.from(c.trendsProvinces(c.SYNC_STATE.trends.points)), ['North', 'South']);

  // Every province: the area figures cover all three.
  c.renderTrends();
  assert.match(root.innerHTML, /data-act="trd-prov"/);
  assert.match(root.innerHTML, /All provinces \(2\)/);
  assert.match(root.innerHTML, /data-chart="trdc\d+"/, 'charts carry the hover readout');
  assert.match(root.innerHTML, /40\.7%/, 'fully complete across all three: (40+12+70)/300');

  // One province: figures, municipality list and table cover it alone.
  c.TRENDS_UI.prov = 'North';
  c.renderTrends();
  assert.match(root.innerHTML, /26\.0%/, 'fully complete in North: (40+12)/200');
  assert.match(root.innerHTML, /All of North \(2 published\)/);
  assert.doesNotMatch(root.innerHTML, /data-v="South\|Loreto"/);

  // By municipality: one grey line each, the area as a dashed reference, ranked highest first.
  c.TRENDS_UI.prov = '';
  c.TRENDS_UI.metric = 'munis';
  c.renderTrends();
  const html = root.innerHTML;
  assert.match(html, /data-act="trd-tab" data-v="munis"/);
  assert.equal((html.match(/class="trd-rank-row" role="listitem"/g) || []).length, 3, 'Ranking: one row per municipality');
  assert.match(html, /class="trd-rank-start"/, 'a hollow dot marks the first pull');
  assert.match(html, /data-act="trd-rank-open"/);
  assert.match(html, /Caraga Region, all in view/);
  assert.match(html, /Loreto \(South\)[\s\S]*Alpha[\s\S]*Loreto \(North\)/, 'a repeated name carries its province, ranked by the latest figure');
  assert.match(html, /data-act="trd-muni" disabled/);

  // Pins: first free colour, kept when another is unpinned and when the province changes.
  assert.equal(c.trendsPinToggle('North|Alpha'), true);
  assert.equal(c.trendsPinToggle('South|Loreto'), true);
  assert.equal(c.trendsPinToggle('North|Alpha'), true);
  assert.equal(c.TRENDS_UI.pinSlot['South|Loreto'], 1, 'the survivor keeps its colour');
  c.trendsPinToggle('North|Loreto');
  assert.equal(c.TRENDS_UI.pinSlot['North|Loreto'], 0, 'a new pin takes the first free colour');
  c.TRENDS_UI.cmpView = 'lines';
  c.renderTrends();
  assert.equal((root.innerHTML.match(/class="trd-mline/g) || []).length, 2, 'Over time draws the pinned municipalities only');
  assert.match(root.innerHTML, /class="trd-mline trd-pinned" data-k="North\|Loreto"[^>]*>[\s\S]*?stroke="var\(--trd-s1\)"/);
  assert.match(root.innerHTML, /<text[^>]*>Loreto \(North\)<\/text>/, 'up to four pinned lines are named at their ends');
  c.TRENDS_UI.cmpMetric = 'backlog';
  c.renderTrends();
  assert.doesNotMatch(root.innerHTML, /all in view/, 'a count has no area rate to compare with');
  for (let i = 0; i < 9; i++) c.TRENDS_UI.pins.length < 8 && c.trendsPinToggle('X|' + i);
  assert.equal(c.trendsPinToggle('X|overflow'), false, 'at most eight pinned');

  // The readout: pinned lines plus the one under the pointer, highest first, then the area line.
  const chart = { kind: 'munis', isPct: true, labels: ['a'], series: [
    { key: 'k1', label: 'One', muted: true, values: [0.2] }, { key: 'k2', label: 'Two', values: [0.5], color: 'c2' },
    { key: 'k3', label: 'Three', muted: true, values: [0.9] }, { ref: true, label: 'Area', values: [0.4], color: 'r' }] };
  const rows = Array.from(c.trendsTipRows(chart, 0, 'k1')).map(r => r.label + ' ' + (r.value || ''));
  assert.deepEqual(rows, ['Two 50.0%', 'One 20.0%', 'Area 40.0%']);
  const all = Array.from(c.trendsTipRows(chart, 0, '')).map(r => r.label);
  assert.deepEqual(all, ['Two', 'Area']);
  c.TRENDS_UI.metric = 'progress'; c.TRENDS_UI.pins = []; c.TRENDS_UI.pinSlot = {}; c.TRENDS_UI.cmpMetric = 'fully'; c.TRENDS_UI.cmpView = 'rank';
});

test('Trends: every chart has Save as image, titled for what it shows and where', () => {
  const root = { innerHTML: '' };
  const c = makeContext({ $: id => id === 'trends-body' ? root : null, profileChip: () => '' });
  c.SYNC_STATE.configured = true;
  c.SYNC_STATE.trends = { stage: 1, cutoffOnly: false, freshness: [], points: [{ muni_key: 'North|Alpha', province: 'North', municipality: 'Alpha', pull_date: '2026-12-14', expected_slots: 10, fully_complete_slots: 2 }] };
  c.renderTrends();
  assert.match(root.innerHTML, /data-act="trd-shot"[^>]*>.*Save as image/);
  assert.deepEqual({ ...c.trendsShotTitle() }, { title: 'Compliance progress', scope: 'Caraga Region' });
  c.TRENDS_UI.metric = 'munis'; c.TRENDS_UI.prov = 'North'; c.TRENDS_UI.cmpMetric = 'movReady';
  assert.deepEqual({ ...c.trendsShotTitle() }, { title: 'MOVs ready by municipality', scope: 'North' });
  c.TRENDS_UI.cmpView = 'lines';
  assert.equal(c.trendsShotTitle().title, 'MOVs ready over time, pinned municipalities');
  c.TRENDS_UI.metric = 'kpi'; c.TRENDS_UI.muni = 'North|Alpha';
  assert.deepEqual({ ...c.trendsShotTitle() }, { title: 'SM7 KPIs', scope: 'Alpha, North' });
  Object.assign(c.TRENDS_UI, { metric: 'progress', muni: '', prov: '', cmpMetric: 'fully', cmpView: 'rank' });
});
