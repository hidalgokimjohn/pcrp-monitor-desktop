const { test } = require('node:test');
const assert = require('node:assert/strict');
const merge = require('../api/_lib/merge');
const auth = require('../api/_lib/auth');

test('evaluateMunicipalPublish enforces date-wins for current state and protects newer PEA pulls from older RPMO uploads', () => {
  // Initial publish
  let r = merge.evaluateMunicipalPublish(null, { pullDate: '2026-12-10' }, { role: 'pea_mdm' });
  assert.equal(r.action, 'advance');

  // RPMO uploads newer pull -> advances smoothly on top of PEA history
  r = merge.evaluateMunicipalPublish({ latestPullDate: '2026-12-10' }, { pullDate: '2026-12-15' }, { role: 'rpmo' });
  assert.equal(r.action, 'advance');

  // Same-day publish -> merges instead of duplicating trend point
  r = merge.evaluateMunicipalPublish({ latestPullDate: '2026-12-15' }, { pullDate: '2026-12-15' }, { role: 'rpmo' });
  assert.equal(r.action, 'merge');

  // Older regional upload when PEA already published a newer pull -> skipped by default
  r = merge.evaluateMunicipalPublish({ latestPullDate: '2026-12-16' }, { pullDate: '2026-12-14' }, { role: 'rpmo' });
  assert.equal(r.action, 'skip');

  // PEA cannot override older even if flag is set
  r = merge.evaluateMunicipalPublish({ latestPullDate: '2026-12-16' }, { pullDate: '2026-12-14' }, { role: 'pea_mdm', overrideOlder: true });
  assert.equal(r.action, 'skip');

  // RPMO with explicit overrideOlder -> override allowed
  r = merge.evaluateMunicipalPublish({ latestPullDate: '2026-12-16' }, { pullDate: '2026-12-14' }, { role: 'rpmo', overrideOlder: true });
  assert.equal(r.action, 'override');
});

test('same-day partial upload (Activity Tracker only) preserves previously published MOV, MResT and SFM data', () => {
  const prevPayload = {
    exports: { activityTracker: { rows: 100 }, movs: { rows: 50 }, mrest: { rows: 30 }, sfm: { rows: 12 } },
    movSummary: { required: 40, submitted: 32, backlog: 8 },
    mrestSummary: { formed: true, kpi110Met: true, womenShare: 0.48, leaderShare: 0.36, blankSex: 0 },
    sfmSummary: { open: 2, overdueEodb: 0, resolvedPct: 0.83, gaps: 1 }
  };
  const nextPayload = {
    exports: { activityTracker: { rows: 105 } },
    movSummary: null,
    mrestSummary: null,
    sfmSummary: null
  };
  const merged = merge.mergeSnapshotPayload(prevPayload, nextPayload, ['activityTracker']);
  assert.equal(merged.exports.activityTracker.rows, 105);
  assert.equal(merged.exports.movs.rows, 50);
  assert.equal(merged.movSummary.backlog, 8);
  assert.equal(merged.mrestSummary.kpi110Met, true);
  assert.equal(merged.sfmSummary.open, 2);

  const prevTp = {
    encoded_slots: 18, mov_required: 40, mov_submitted: 32, mov_backlog: 8,
    mrest_formed: true, mrest_kpi110_met: true, sfm_open: 2
  };
  const nextTp = {
    encoded_slots: 20, mov_required: 0, mov_submitted: 0, mov_backlog: 0,
    mrest_formed: null, mrest_kpi110_met: null, sfm_open: 0
  };
  const mergedTp = merge.mergeTrendPoint(prevTp, nextTp, ['activityTracker']);
  assert.equal(mergedTp.encoded_slots, 20);
  assert.equal(mergedTp.mov_backlog, 8);
  assert.equal(mergedTp.mrest_kpi110_met, true);
  assert.equal(mergedTp.sfm_open, 2);
});

test('authorizePublishTargets enforces municipality lock for PEAs, region access for RPMO, and blocks viewers', () => {
  const pea = { email: 'pea@dswd.gov.ph', role: 'pea_mdm', muniKey: 'Agusan del Norte|Las Nieves' };
  assert.equal(merge.authorizePublishTargets(pea, [{ muniKey: 'Agusan del Norte|Las Nieves' }]).ok, true);
  assert.equal(merge.authorizePublishTargets(pea, [{ muniKey: 'Agusan del Norte|Jabonga' }]).status, 403);

  const rpmo = { email: 'peo3@dswd.gov.ph', role: 'rpmo', muniKey: null };
  assert.equal(merge.authorizePublishTargets(rpmo, [
    { muniKey: 'Agusan del Norte|Las Nieves' },
    { muniKey: 'Agusan del Norte|Jabonga' }
  ]).ok, true);

  const viewer = { email: 'mgr@dswd.gov.ph', role: 'viewer', muniKey: null };
  assert.equal(merge.authorizePublishTargets(viewer, [{ muniKey: 'Agusan del Norte|Las Nieves' }]).status, 403);
});

test('session cookies sign, verify, reject tampering and expire properly', () => {
  const secret = 'test-secret-key-32-chars-minimum!';
  const token = auth.signSession({ email: 'peo3@dswd.gov.ph', role: 'rpmo' }, secret, 1000);
  const ok = auth.verifySession(token, secret, 1010);
  assert.equal(ok.email, 'peo3@dswd.gov.ph');
  assert.equal(ok.role, 'rpmo');
  assert.equal(auth.verifySession(token + 'x', secret, 1010), null);
  assert.equal(auth.verifySession(token, 'wrong-secret', 1010), null);
  assert.equal(auth.verifySession(token, secret, 1000 + 8 * 86400), null);
  const cookie = auth.buildSessionCookie(token, false);
  assert.match(cookie, /pcrp_session=/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);
});

test('every Vercel API endpoint module loads cleanly with valid relative requires', () => {
  const endpoints = [
    '../api/auth/me.js',
    '../api/auth/google.js',
    '../api/auth/logout.js',
    '../api/admin/users.js',
    '../api/publish.js',
    '../api/monitoring.js',
    '../api/trends.js',
    '../api/compliance.js'
  ];
  endpoints.forEach(ep => {
    const fn = require(ep);
    assert.equal(typeof fn, 'function', ep + ' should export a handler function');
  });
});

test('sanitizePublicPublisher strips email brackets while preserving display name and position', () => {
  assert.equal(
    merge.sanitizePublicPublisher('Kim John Hidalgo · PEO III <kimpoyhidalgo@gmail.com>'),
    'Kim John Hidalgo · PEO III'
  );
  assert.equal(merge.sanitizePublicPublisher('RPMO'), 'RPMO');
  assert.equal(merge.sanitizePublicPublisher(''), '');
});

test('same-day partial upload preserves v2 payload.official sections not included in incoming upload', () => {
  const prevPayload = {
    exports: { activityTracker: { rows: 10 }, movs: { rows: 20 }, volunteers: { rows: 30 }, mrest: { rows: 15 }, sfm: { rows: 5 } },
    official: {
      v: 2,
      tracker: { baSource: true, rows: { brgy1: { BA1: [3, 10, 12, 0] } } },
      mov: { reqOrder: { BA1: ['minutes', 'attendance'] }, rows: { brgy1: { BA1: 'SS' } } },
      cv: { sfmc: 2, brgy: { brgy1: { s1: { tot: 5, wom: 3, unt: 0, b: { BREST: ['E', 3, 0, 3, []] } } } } },
      mrest: { summary: { totalMembers: 15, hasLce: true }, comp: { status: 'complete', gaps: [] } },
      sfm: { summary: { total: 5, open: 1 } }
    }
  };
  const nextPayload = {
    exports: { activityTracker: { rows: 12 } },
    official: {
      v: 2,
      tracker: { baSource: false, rows: { brgy1: { BA1: [3, 15, 16, 0] } } },
      dqa: { open: 2 }
    }
  };
  const merged = merge.mergeSnapshotPayload(prevPayload, nextPayload, ['activityTracker']);
  assert.equal(merged.official.tracker.rows.brgy1.BA1[1], 15);
  assert.equal(merged.official.mov.rows.brgy1.BA1, 'SS');
  assert.equal(merged.official.cv.sfmc, 2);
  assert.equal(merged.official.mrest.comp.status, 'complete');
  assert.equal(merged.official.sfm.summary.open, 1);
  assert.equal(merged.official.dqa.open, 2);
});
