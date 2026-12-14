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
