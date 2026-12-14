// ===================================================================
// SYNC — Offline-first workspace + Publish-on-Ready to Neon Postgres
// via Vercel Functions (/api/*) and Google Sign-In (basic OIDC scopes).
//
// Works silently when opened offline or via file://: local imports,
// IndexedDB and .pcrp sessions stay 100% unaffected.
// ===================================================================

var SYNC_CACHE_KEY = 'pcrp-sync-cache:v1';
var SYNC_STATE = {
  checked: false,
  configured: false,
  googleClientId: '',
  user: null,             // { id, email, displayName, role, muniKey }
  busy: false,
  mode: 'local',          // 'local' | 'published'
  monitoring: null,       // { etag, fetchedAt, scope, snapshots }
  trends: null,           // { etag, stage, cutoffOnly, scope, points, freshness }
  dryRun: null,           // last dry-run response
  pendingBundle: null,    // last built publish payload
  overrideOlder: false,
  isOfficialCutoff: false,
  adminUsers: null,
  lastError: ''
};

function syncCanReachApi() {
  if (typeof window === 'undefined' || !window.location) return false;
  if (window.location.protocol === 'file:') return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  return typeof fetch === 'function';
}

function syncCacheRead(subKey) {
  try {
    var raw = localStorage.getItem(SYNC_CACHE_KEY + ':' + subKey);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function syncCacheWrite(subKey, val) {
  try { localStorage.setItem(SYNC_CACHE_KEY + ':' + subKey, JSON.stringify(val)); } catch (e) {}
}

function syncCacheClear() {
  try {
    Object.keys(localStorage).forEach(function (k) {
      if (k.indexOf(SYNC_CACHE_KEY + ':') === 0) localStorage.removeItem(k);
    });
  } catch (e) {}
}

function syncApi(path, opts) {
  var o = Object.assign({ credentials: 'same-origin', headers: {} }, opts || {});
  if (o.body && typeof o.body !== 'string') {
    o.headers['Content-Type'] = 'application/json';
    o.body = JSON.stringify(o.body);
  }
  return fetch(path, o).then(function (res) {
    if (res.status === 304) return { notModified: true, etag: res.headers.get('ETag') || '' };
    return res.json().catch(function () { return {}; }).then(function (data) {
      if (!res.ok) {
        var err = new Error((data && data.error) || ('Request failed (' + res.status + ')'));
        err.status = res.status;
        throw err;
      }
      return data;
    });
  });
}

// ---- Pure snapshot & trend extractor (reads existing computed models) -------

function syncRound4(v) {
  if (v === null || v === undefined || isNaN(Number(v))) return null;
  return Math.round(Number(v) * 10000) / 10000;
}

function syncComputeStageTrend(model, stage, mKey, extras) {
  var acts = (model.activities || []).filter(function (a) { return !a.appraisal && (a.stage || 1) === stage; });
  var expected = 0, encoded = 0, attendees = 0, teams = 0, movReady = 0, fully = 0;
  var movReq = 0, movSub = 0, movBack = 0, zeroAttPast3d = 0;
  var hhAssessed = 0, hhMet = 0, hhBelow = 0, hhRateSum = 0;

  acts.forEach(function (a) {
    var cvOut = typeof profileActivityCv === 'function' ? profileActivityCv(model, a) : null;
    (a.rows || []).forEach(function (r) {
      if (!r.expected) return;
      expected++;
      if (r.encoded) encoded++;
      if (r.withAttendees) attendees++;
      if (r.attendanceBacklog) zeroAttPast3d++;
      var hasReqMov = !!(a.requirements && a.requirements.length);
      var movOk = !hasReqMov || (model.movImported && r.group && r.group.ready);
      if (movOk) movReady++;
      if (model.movImported && r.group && hasReqMov) {
        movReq += r.group.required || 0;
        movSub += r.group.submitted || 0;
        movBack += r.group.lacking || 0;
      }
      var missingCv = (cvOut && typeof profileRowCvMissing === 'function') ? profileRowCvMissing(cvOut, a, r) : [];
      var teamOk = !missingCv.length;
      if (teamOk) teams++;
      if (r.encoded && r.withAttendees && teamOk && movOk) fully++;

      if (a.households && r.hh && r.hh.listed > 0) {
        hhAssessed++;
        hhRateSum += r.hh.rate || 0;
        if (r.hh.status === 'met') hhMet++;
        else if (r.hh.status === 'below') hhBelow++;
      }
    });
  });

  var overallNum = encoded + attendees + teams + movReady;
  var overallDen = expected * 4;

  return {
    stage: stage,
    expected_slots: expected,
    encoded_slots: encoded,
    attendee_slots: attendees,
    team_slots: teams,
    mov_ready_slots: movReady,
    fully_complete_slots: fully,
    fully_complete_pct: expected ? syncRound4(fully / expected) : null,
    overall_pct: overallDen ? syncRound4(overallNum / overallDen) : null,
    mov_required: movReq,
    mov_submitted: movSub,
    mov_backlog: movBack,
    dqa_open: extras.dqaOpen || 0,
    dqa_new: extras.dqaNew || 0,
    dqa_still_open: extras.dqaStillOpen || 0,
    dqa_resolved: extras.dqaResolved || 0,
    zero_att_past_3d: zeroAttPast3d,
    hh_brgys_assessed: hhAssessed,
    hh_brgys_met: hhMet,
    hh_brgys_below_70: hhBelow,
    hh_avg_rate: hhAssessed ? syncRound4(hhRateSum / hhAssessed) : null,
    mrest_formed: extras.mrestFormed,
    mrest_kpi110_met: extras.mrestKpi110Met,
    mrest_women_share: extras.mrestWomenShare,
    mrest_leader_share: extras.mrestLeaderShare,
    mrest_blank_sex: extras.mrestBlankSex || 0,
    brest_formed_pct: extras.brestFormedPct,
    cspmc_compliant_pct: extras.cspmcCompliantPct,
    verify_precision_pct: extras.verifyPrecisionPct,
    verify_coverage_pct: extras.verifyCoveragePct,
    sfm_open: extras.sfmOpen || 0,
    sfm_overdue_eodb: extras.sfmOverdue || 0,
    sfm_resolved_pct: extras.sfmResolvedPct,
    sfm_gaps: extras.sfmGaps || 0,
    clearance_cleared: extras.clearanceCleared || 0,
    clearance_not_cleared: extras.clearanceNotCleared || 0
  };
}

function syncExtractMuniExtras(m) {
  var mKey = m.province + '|' + m.municipality;
  var out = {
    dqaOpen: 0, dqaNew: 0, dqaStillOpen: 0, dqaResolved: 0,
    mrestFormed: null, mrestKpi110Met: null, mrestWomenShare: null, mrestLeaderShare: null, mrestBlankSex: 0,
    brestFormedPct: null, cspmcCompliantPct: null,
    verifyPrecisionPct: null, verifyCoveragePct: null,
    sfmOpen: 0, sfmOverdue: 0, sfmResolvedPct: null, sfmGaps: 0,
    clearanceCleared: 0, clearanceNotCleared: 0
  };

  // DQA findings from SNAP (if computed)
  if (typeof SNAP !== 'undefined' && SNAP && Array.isArray(SNAP.findings)) {
    var muniFindings = SNAP.findings.filter(function (f) {
      return (f.province === m.province && f.municipality === m.municipality) || f.muniKey === mKey;
    });
    out.dqaOpen = muniFindings.length;
  }

  // MResT & KPI 1.10
  if (typeof mrestChecklist === 'function' && typeof people === 'function' && (LOADED.mrest || LOADED.volunteers)) {
    try {
      var ck = mrestChecklist(m, people().mrest || []);
      if (ck && ck.vols && ck.vols.length) {
        out.mrestFormed = ck.comp && ck.comp.status === 'complete';
        out.mrestKpi110Met = !!(ck.women && ck.women.met);
        out.mrestWomenShare = syncRound4(ck.women && ck.women.share);
        out.mrestLeaderShare = syncRound4(ck.women && ck.women.leaderShare);
        out.mrestBlankSex = (ck.women && ck.women.noSex) || 0;
      }
    } catch (e) {}
  }

  // SFM summary (when loaded)
  if (typeof TABS !== 'undefined' && TABS && TABS.Raw_SFM && typeof sfmBuild === 'function') {
    try {
      var sfmData = sfmBuild(TABS.Raw_SFM, { scopeMuni: mKey });
      if (sfmData && sfmData.entries) {
        var ents = sfmData.entries.filter(function (e) { return e.muniKey === mKey || e.municipality === m.municipality; });
        var openEnts = ents.filter(function (e) { return e.isOpen; });
        var overdue = openEnts.filter(function (e) { return e.eodbOverdue; });
        out.sfmOpen = openEnts.length;
        out.sfmOverdue = overdue.length;
        out.sfmResolvedPct = ents.length ? syncRound4((ents.length - openEnts.length) / ents.length) : null;
        out.sfmGaps = ents.reduce(function (s, e) { return s + ((e.flags && e.flags.length) || 0); }, 0);
      }
    } catch (e) {}
  }

  // Verification precision summary
  if (typeof getVerifyTriageSummary === 'function' && typeof vfRecords === 'function') {
    try {
      var recs = vfRecords().filter(function (r) { return r.municipality === m.municipality && r.province === m.province; });
      if (recs.length) {
        var vs = getVerifyTriageSummary(recs);
        out.verifyPrecisionPct = syncRound4(vs.agreementRate);
        out.verifyCoveragePct = syncRound4(vs.verifyRate);
      }
    } catch (e) {}
  }

  return out;
}

/**
 * Builds the compact, PII-free publish payload from the user's current local computation.
 * For PEA / MDM: emits only their assigned municipality.
 * For RPMO: emits every monitored municipality present in the local computation.
 */
function syncBuildPublishBundle(opts) {
  var o = opts || {};
  var pullDate = (typeof prefs === 'function' && prefs().evalDate) || (typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10));
  var exportKinds = ['activityTracker', 'movs', 'baParticipation', 'volunteers', 'mrest', 'sfm'].filter(function (k) {
    return typeof LOADED !== 'undefined' && !!LOADED[k];
  });
  var exportsMeta = {};
  exportKinds.forEach(function (k) {
    exportsMeta[k] = { file: LOADED[k].file || '', rows: LOADED[k].rows || 0 };
  });

  var munis = typeof baselineMunis === 'function' ? baselineMunis() : [];
  if (o.muniKey) {
    munis = munis.filter(function (m) { return (m.province + '|' + m.municipality) === o.muniKey; });
  } else if (typeof isMunicipalUser === 'function' && isMunicipalUser() && typeof homeKey === 'function' && homeKey()) {
    var hk = homeKey();
    munis = munis.filter(function (m) { return (m.province + '|' + m.municipality) === hk; });
  }

  var built = [];
  munis.forEach(function (m) {
    var mKey = m.province + '|' + m.municipality;
    var model = typeof profileModel === 'function' ? profileModel(mKey) : null;
    if (!model) return;
    var extras = syncExtractMuniExtras(m);
    var trends = [1, 2, 3].map(function (st) { return syncComputeStageTrend(model, st, mKey, extras); });
    // Skip empty municipalities during a partial regional upload unless explicitly targeted
    var hasAny = trends.some(function (t) { return t.encoded_slots > 0 || t.mov_submitted > 0; }) || extras.mrestFormed !== null || extras.sfmOpen > 0;
    if (!hasAny && !o.muniKey && munis.length > 1) return;

    var payload = {
      muniKey: mKey,
      province: m.province,
      municipality: m.municipality,
      barangays: m.barangays || 0,
      pullDate: pullDate,
      exports: exportsMeta,
      stages: { 1: trends[0], 2: trends[1], 3: trends[2] },
      movSummary: exportKinds.indexOf('movs') !== -1 ? {
        required: trends[0].mov_required + trends[1].mov_required,
        submitted: trends[0].mov_submitted + trends[1].mov_submitted,
        backlog: trends[0].mov_backlog + trends[1].mov_backlog
      } : null,
      mrestSummary: extras.mrestFormed !== null ? {
        formed: extras.mrestFormed,
        kpi110Met: extras.mrestKpi110Met,
        womenShare: extras.mrestWomenShare,
        leaderShare: extras.mrestLeaderShare,
        blankSex: extras.mrestBlankSex
      } : null,
      sfmSummary: exportKinds.indexOf('sfm') !== -1 ? {
        open: extras.sfmOpen,
        overdueEodb: extras.sfmOverdue,
        resolvedPct: extras.sfmResolvedPct,
        gaps: extras.sfmGaps
      } : null
    };

    built.push({
      muniKey: mKey,
      province: m.province,
      municipality: m.municipality,
      pullDate: pullDate,
      exportKinds: exportKinds,
      exports: exportsMeta,
      payload: payload,
      trends: trends
    });
  });

  return {
    appVersion: typeof APP_VERSION !== 'undefined' ? APP_VERSION : '',
    pullDate: pullDate,
    isOfficialCutoff: !!o.isOfficialCutoff,
    overrideOlder: !!o.overrideOlder,
    municipalities: built
  };
}

/** Collects local compliance records (verification tags, MResT EO checks) for separate sync. */
function syncCollectComplianceRecords(allowedMuniKey) {
  var out = [];
  if (typeof VERIFY !== 'undefined' && VERIFY && VERIFY.tags && VERIFY.tags.records) {
    Object.keys(VERIFY.tags.records).forEach(function (rk) {
      var rec = VERIFY.tags.records[rk];
      if (!rec) return;
      var mk = rec.muniKey || allowedMuniKey || (typeof homeKey === 'function' ? homeKey() : '');
      if (!mk) return;
      if (allowedMuniKey && mk !== allowedMuniKey) return;
      out.push({ muniKey: mk, recordType: 'verify_tag', recordKey: rk, payload: rec });
    });
  }
  var p = typeof prefs === 'function' ? prefs() : {};
  if (p && p.mrestEo && typeof p.mrestEo === 'object') {
    Object.keys(p.mrestEo).forEach(function (mk) {
      if (allowedMuniKey && mk !== allowedMuniKey) return;
      out.push({ muniKey: mk, recordType: 'mrest_eo', recordKey: 'eo', payload: p.mrestEo[mk] });
    });
  }
  return out;
}

// ---- Cloud session, Google Sign-In & data fetches ---------------------------

function syncInit() {
  // Hydrate cached monitoring/trends for instant offline viewing
  SYNC_STATE.monitoring = syncCacheRead('monitoring');
  SYNC_STATE.trends = syncCacheRead('trends:1:0:');
  syncRenderHeader();

  if (!syncCanReachApi()) {
    SYNC_STATE.checked = true;
    SYNC_STATE.configured = false;
    syncRenderHeader();
    return Promise.resolve();
  }
  return syncApi('/api/auth/me').then(function (data) {
    SYNC_STATE.checked = true;
    SYNC_STATE.configured = !!(data && data.configured);
    SYNC_STATE.googleClientId = (data && data.googleClientId) || '';
    SYNC_STATE.user = (data && data.user) || null;
    syncRenderHeader();
    if (typeof STATE !== 'undefined' && STATE.page === 'trends' && typeof renderTrends === 'function') {
      renderTrends();
    }
  }).catch(function () {
    SYNC_STATE.checked = true;
    SYNC_STATE.configured = false;
    syncRenderHeader();
  });
}

function syncEnsureGsi() {
  return new Promise(function (resolve, reject) {
    if (typeof window !== 'undefined' && window.google && window.google.accounts && window.google.accounts.id) {
      resolve(window.google);
      return;
    }
    var existing = document.getElementById('gsi-client-script');
    if (existing) {
      existing.addEventListener('load', function () { resolve(window.google); });
      existing.addEventListener('error', function () { reject(new Error('Could not load Google Sign-In.')); });
      return;
    }
    var s = document.createElement('script');
    s.id = 'gsi-client-script';
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.onload = function () { resolve(window.google); };
    s.onerror = function () { reject(new Error('Could not load Google Sign-In. Check your internet connection.')); };
    document.head.appendChild(s);
  });
}

function syncHandleGoogleCredential(resp) {
  if (!resp || !resp.credential) return;
  SYNC_STATE.busy = true;
  SYNC_STATE.lastError = '';
  syncRenderAuthDialog();
  syncApi('/api/auth/google', { method: 'POST', body: { credential: resp.credential } }).then(function (data) {
    SYNC_STATE.busy = false;
    SYNC_STATE.user = data.user;
    syncCloseDialog();
    syncRenderHeader();
    if (typeof toast === 'function') toast('Signed in as ' + data.user.displayName + ' (' + (data.user.role === 'rpmo' ? 'RPMO' : data.user.muniKey || data.user.role) + ').');
    if (typeof STATE !== 'undefined' && STATE.page === 'trends' && typeof renderTrends === 'function') {
      syncFetchTrends(STATE.stage || 1, false, '');
    }
  }).catch(function (err) {
    SYNC_STATE.busy = false;
    SYNC_STATE.lastError = err.message || 'Sign-in failed.';
    syncRenderAuthDialog();
  });
}

function syncLogout() {
  syncApi('/api/auth/logout', { method: 'POST' }).catch(function () {}).then(function () {
    SYNC_STATE.user = null;
    SYNC_STATE.mode = 'local';
    SYNC_STATE.adminUsers = null;
    syncCacheClear();
    syncRenderHeader();
    syncCloseDialog();
    if (typeof toast === 'function') toast('Signed out of cloud sync. Local offline workspace is unchanged.');
    if (typeof STATE !== 'undefined' && STATE.page === 'trends' && typeof renderTrends === 'function') renderTrends();
  });
}

function syncFetchMonitoring(force) {
  if (!SYNC_STATE.user || !syncCanReachApi()) return Promise.resolve(SYNC_STATE.monitoring);
  var cached = syncCacheRead('monitoring');
  var headers = {};
  if (!force && cached && cached.etag) headers['If-None-Match'] = cached.etag;
  return syncApi('/api/monitoring', { headers: headers }).then(function (res) {
    if (res && res.notModified && cached) {
      SYNC_STATE.monitoring = cached;
      return cached;
    }
    SYNC_STATE.monitoring = res;
    syncCacheWrite('monitoring', res);
    return res;
  });
}

function syncFetchTrends(stage, cutoffOnly, muniKey, force) {
  var st = stage || 1;
  var key = 'trends:' + st + ':' + (cutoffOnly ? '1' : '0') + ':' + (muniKey || '');
  var cached = syncCacheRead(key);
  if (!SYNC_STATE.user || !syncCanReachApi()) {
    SYNC_STATE.trends = cached;
    if (typeof renderTrends === 'function') renderTrends();
    return Promise.resolve(cached);
  }
  var headers = {};
  if (!force && cached && cached.etag) headers['If-None-Match'] = cached.etag;
  var qs = '?stage=' + encodeURIComponent(st) + (cutoffOnly ? '&cutoffOnly=1' : '') + (muniKey ? '&muni=' + encodeURIComponent(muniKey) : '');
  return syncApi('/api/trends' + qs, { headers: headers }).then(function (res) {
    if (res && res.notModified && cached) {
      SYNC_STATE.trends = cached;
    } else {
      SYNC_STATE.trends = res;
      syncCacheWrite(key, res);
    }
    if (typeof renderTrends === 'function') renderTrends();
    return SYNC_STATE.trends;
  }).catch(function (err) {
    if (cached) SYNC_STATE.trends = cached;
    if (typeof toast === 'function') toast(err.message || 'Could not refresh trends.');
    if (typeof renderTrends === 'function') renderTrends();
    return SYNC_STATE.trends;
  });
}

// ---- Publish modal (pre-flight dry-run + commit) ----------------------------

function syncOpenPublish() {
  if (!SYNC_STATE.configured) {
    if (typeof toast === 'function') toast('Cloud database is not configured on this build.');
    return;
  }
  if (!SYNC_STATE.user) { syncOpenAuthDialog(); return; }
  if (SYNC_STATE.user.role === 'viewer') {
    if (typeof toast === 'function') toast('Viewer accounts cannot publish data.');
    return;
  }
  if (typeof STATE === 'undefined' || !STATE.computed) {
    if (typeof toast === 'function') toast('Import your KCIS exports and click Show findings before publishing.');
    return;
  }
  SYNC_STATE.overrideOlder = false;
  SYNC_STATE.isOfficialCutoff = false;
  SYNC_STATE.lastError = '';
  syncRunDryRun();
}

function syncRunDryRun() {
  var targetMuni = SYNC_STATE.user && SYNC_STATE.user.role === 'pea_mdm' ? SYNC_STATE.user.muniKey : '';
  var bundle = syncBuildPublishBundle({
    muniKey: targetMuni,
    overrideOlder: SYNC_STATE.overrideOlder,
    isOfficialCutoff: SYNC_STATE.isOfficialCutoff
  });
  SYNC_STATE.pendingBundle = bundle;
  if (!bundle.municipalities.length) {
    if (typeof toast === 'function') toast('No computed municipal findings found to publish for your assigned scope.');
    return;
  }
  SYNC_STATE.busy = true;
  SYNC_STATE.dryRun = null;
  syncRenderPublishDialog();
  syncApi('/api/publish?dryRun=1', { method: 'POST', body: bundle }).then(function (res) {
    SYNC_STATE.busy = false;
    SYNC_STATE.dryRun = res;
    syncRenderPublishDialog();
  }).catch(function (err) {
    SYNC_STATE.busy = false;
    SYNC_STATE.lastError = err.message || 'Dry-run check failed.';
    syncRenderPublishDialog();
  });
}

function syncConfirmPublish() {
  if (!SYNC_STATE.pendingBundle || SYNC_STATE.busy) return;
  SYNC_STATE.pendingBundle.overrideOlder = SYNC_STATE.overrideOlder;
  SYNC_STATE.pendingBundle.isOfficialCutoff = SYNC_STATE.isOfficialCutoff;
  SYNC_STATE.busy = true;
  SYNC_STATE.lastError = '';
  syncRenderPublishDialog();
  syncApi('/api/publish', { method: 'POST', body: SYNC_STATE.pendingBundle }).then(function (res) {
    var targetMuni = SYNC_STATE.user && SYNC_STATE.user.role === 'pea_mdm' ? SYNC_STATE.user.muniKey : '';
    var comp = syncCollectComplianceRecords(targetMuni);
    var compPr = comp.length ? syncApi('/api/compliance', { method: 'POST', body: { records: comp } }).catch(function () {}) : Promise.resolve();
    return compPr.then(function () { return res; });
  }).then(function (res) {
    SYNC_STATE.busy = false;
    syncCacheClear();
    syncCloseDialog();
    var c = res.counts || {};
    var parts = [];
    if (c.advance) parts.push(c.advance + ' advanced');
    if (c.merge) parts.push(c.merge + ' merged');
    if (c.override) parts.push(c.override + ' overridden');
    if (c.skip) parts.push(c.skip + ' kept newer');
    if (typeof toast === 'function') toast('Published to monitoring: ' + (parts.join(', ') || 'done') + '.');
    if (typeof STATE !== 'undefined' && STATE.page === 'trends') {
      syncFetchTrends(STATE.stage || 1, false, '', true);
    }
  }).catch(function (err) {
    SYNC_STATE.busy = false;
    SYNC_STATE.lastError = err.message || 'Publish failed.';
    syncRenderPublishDialog();
  });
}

// ---- Header & Dialog UI -----------------------------------------------------

function syncRenderHeader() {
  var wrap = document.getElementById('sync-header-wrap');
  if (!wrap) return;
  if (!SYNC_STATE.configured) {
    wrap.hidden = true;
    wrap.innerHTML = '';
    return;
  }
  wrap.hidden = false;
  var u = SYNC_STATE.user;
  if (!u) {
    wrap.innerHTML = '<button class="btn ghost" type="button" data-act="sync-open-auth" title="Sign in with your approved Google account to publish or view live monitoring">' +
      icon('user') + ' <span>Sign in</span></button>';
    return;
  }
  var canPub = u.role === 'pea_mdm' || u.role === 'rpmo';
  wrap.innerHTML =
    (canPub ? '<button class="btn ghost" type="button" data-act="sync-publish" title="Publish your local findings to the shared monitoring database">' +
      icon('upload-cloud') + ' <span>Publish</span></button>' : '') +
    '<button class="btn ghost" type="button" data-act="sync-open-auth" title="' + attr(u.email + ' · ' + (u.role === 'rpmo' ? 'RPMO Region-wide' : u.muniKey || u.role)) + '">' +
      '<span class="sync-dot"></span> <span>' + esc((u.displayName || u.email).split(' ')[0]) + '</span></button>';
}

function syncDialogEl() { return document.getElementById('sync-dialog'); }
function syncCloseDialog() {
  var d = syncDialogEl();
  if (d && d.open) d.close();
}

function syncOpenAuthDialog() {
  SYNC_STATE.lastError = '';
  syncRenderAuthDialog();
}

function syncRenderAuthDialog() {
  var dlg = syncDialogEl(), body = document.getElementById('sync-dialog-body');
  if (!dlg || !body) return;
  var u = SYNC_STATE.user;
  if (!u) {
    body.innerHTML =
      '<div class="dialog-head"><div><h2>Sign in to Cloud Monitoring</h2>' +
      '<div class="tiny">Offline local processing never requires sign-in. Sign in with your approved Google account to publish findings or view live regional trends.</div></div>' +
      '<button class="btn ghost icon-btn" type="button" data-act="sync-close" aria-label="Close">' + icon('x') + '</button></div>' +
      (SYNC_STATE.lastError ? '<div class="msg bad" style="margin:12px 0">' + esc(SYNC_STATE.lastError) + '</div>' : '') +
      '<div id="sync-gsi-btn" style="margin:18px 0;display:flex;justify-content:center;min-height:44px"></div>' +
      '<p class="tiny muted">Only your verified email and name (basic Google sign-in) are checked against the RPMO allowlist. No Drive or Gmail permissions are requested.</p>';
    if (!dlg.open) dlg.showModal();
    if (SYNC_STATE.googleClientId) {
      syncEnsureGsi().then(function (g) {
        g.accounts.id.initialize({ client_id: SYNC_STATE.googleClientId, callback: syncHandleGoogleCredential });
        var slot = document.getElementById('sync-gsi-btn');
        if (slot) g.accounts.id.renderButton(slot, { theme: 'outline', size: 'large', width: 280 });
      }).catch(function (e) {
        var slot = document.getElementById('sync-gsi-btn');
        if (slot) slot.innerHTML = '<div class="msg warn">' + esc(e.message) + '</div>';
      });
    }
    return;
  }

  body.innerHTML =
    '<div class="dialog-head"><div><h2>Cloud Sync Account</h2>' +
    '<div class="tiny">' + esc(u.displayName) + ' · ' + esc(u.email) + '</div></div>' +
    '<button class="btn ghost icon-btn" type="button" data-act="sync-close" aria-label="Close">' + icon('x') + '</button></div>' +
    '<div class="card" style="margin:12px 0;padding:12px 14px">' +
      '<div><strong>Role:</strong> ' + esc(u.role === 'rpmo' ? 'RPMO (Region-wide)' : u.role === 'pea_mdm' ? 'PEA / MDM' : 'Viewer (Read-only)') + '</div>' +
      (u.muniKey ? '<div style="margin-top:4px"><strong>Assigned Municipality:</strong> ' + esc(u.muniKey.replace('|', ' · ')) + '</div>' : '') +
    '</div>' +
    '<div class="row-actions" style="justify-content:space-between;margin-top:14px">' +
      '<span style="display:flex;gap:8px;flex-wrap:wrap">' +
        (u.role === 'rpmo' ? '<button type="button" class="btn ghost btn-sm" data-act="sync-admin-open">Manage Allowlist</button>' : '') +
        (u.role !== 'viewer' ? '<button type="button" class="btn primary btn-sm" data-act="sync-publish">Publish Local Findings</button>' : '') +
      '</span>' +
      '<button type="button" class="btn ghost btn-sm" data-act="sync-logout">Sign out</button>' +
    '</div>';
  if (!dlg.open) dlg.showModal();
}

function syncRenderPublishDialog() {
  var dlg = syncDialogEl(), body = document.getElementById('sync-dialog-body');
  if (!dlg || !body) return;
  var dr = SYNC_STATE.dryRun, u = SYNC_STATE.user, b = SYNC_STATE.pendingBundle;
  var html = '<div class="dialog-head"><div><h2>Publish to Live Monitoring</h2>' +
    '<div class="tiny">Pull date: <strong>' + esc(b ? b.pullDate : '') + '</strong> · ' +
    (u && u.role === 'rpmo' ? 'RPMO Region-wide Upload' : esc((u && u.muniKey || '').replace('|', ' · '))) + '</div></div>' +
    '<button class="btn ghost icon-btn" type="button" data-act="sync-close" aria-label="Close">' + icon('x') + '</button></div>';

  if (SYNC_STATE.lastError) html += '<div class="msg bad" style="margin:12px 0">' + esc(SYNC_STATE.lastError) + '</div>';
  if (SYNC_STATE.busy && !dr) {
    html += '<p class="muted" style="margin:18px 0">Checking against published monitoring snapshots…</p>';
  } else if (dr) {
    var c = dr.counts || {};
    html += '<div class="sync-summary-grid">' +
      '<div><strong>' + (c.advance || 0) + '</strong><span>Will advance</span></div>' +
      '<div><strong>' + (c.merge || 0) + '</strong><span>Same-day merge</span></div>' +
      '<div><strong>' + (c.skip || 0) + '</strong><span>Newer PEA kept</span></div>' +
      (c.override ? '<div><strong>' + c.override + '</strong><span>Override</span></div>' : '') +
    '</div>';

    if (u && u.role === 'rpmo') {
      html += '<label class="sync-check"><input type="checkbox" data-act="sync-opt-cutoff"' + (SYNC_STATE.isOfficialCutoff ? ' checked' : '') + '> <span>Mark as <strong>Official Regional Cut-off</strong> (for apples-to-apples regional trend reports)</span></label>';
      if ((c.skip || 0) > 0 || SYNC_STATE.overrideOlder) {
        html += '<label class="sync-check"><input type="checkbox" data-act="sync-opt-override"' + (SYNC_STATE.overrideOlder ? ' checked' : '') + '> <span>Override municipalities that already have a newer PEA pull</span></label>';
      }
    }

    html += '<div style="max-height:220px;overflow:auto;margin:10px 0;border:1px solid var(--border-subtle);border-radius:6px"><table class="grid" style="margin:0"><thead><tr><th>Municipality</th><th>Current</th><th>Action</th></tr></thead><tbody>' +
      (dr.results || []).map(function (r) {
        var pill = r.action === 'advance' ? 'good' : r.action === 'merge' ? 'idle' : r.action === 'override' ? 'warn' : 'bad';
        return '<tr><td><strong>' + esc(r.municipality) + '</strong><div class="tiny">' + esc(r.province) + '</div></td>' +
          '<td>' + esc(r.currentPullDate || 'None') + '</td>' +
          '<td><span class="pill ' + pill + '">' + esc(r.action) + '</span><div class="tiny">' + esc(r.reason) + '</div></td></tr>';
      }).join('') + '</tbody></table></div>';

    html += '<p class="tiny muted">Only computed summaries, counts, and verification tags are published. Raw KCIS rows and personal rosters stay on your PC.</p>';
    var actionable = (c.advance || 0) + (c.merge || 0) + (c.override || 0);
    html += '<div class="row-actions" style="justify-content:flex-end;margin-top:12px">' +
      '<button type="button" class="btn ghost" data-act="sync-close">Cancel</button>' +
      '<button type="button" class="btn primary" data-act="sync-confirm-publish"' + (SYNC_STATE.busy || !actionable ? ' disabled' : '') + '>' +
        (SYNC_STATE.busy ? 'Publishing…' : 'Confirm & Publish (' + actionable + ')') + '</button></div>';
  }
  body.innerHTML = html;
  if (!dlg.open) dlg.showModal();
}

function syncOpenAdmin() {
  if (!SYNC_STATE.user || SYNC_STATE.user.role !== 'rpmo') return;
  SYNC_STATE.busy = true;
  SYNC_STATE.lastError = '';
  syncRenderAdminDialog();
  syncApi('/api/admin/users').then(function (data) {
    SYNC_STATE.busy = false;
    SYNC_STATE.adminUsers = data.users || [];
    syncRenderAdminDialog();
  }).catch(function (err) {
    SYNC_STATE.busy = false;
    SYNC_STATE.lastError = err.message || 'Could not load allowlist.';
    syncRenderAdminDialog();
  });
}

function syncRenderAdminDialog() {
  var dlg = syncDialogEl(), body = document.getElementById('sync-dialog-body');
  if (!dlg || !body) return;
  var munis = typeof baselineMunis === 'function' ? baselineMunis() : [];
  var muniOpts = '<option value="">— Municipality (for PEA / MDM) —</option>' + munis.map(function (m) {
    var k = m.province + '|' + m.municipality;
    return '<option value="' + attr(k) + '">' + esc(m.municipality + ' (' + m.province + ')') + '</option>';
  }).join('');

  var rows = (SYNC_STATE.adminUsers || []).map(function (u) {
    return '<tr><td><strong>' + esc(u.email) + '</strong><div class="tiny">' + esc(u.display_name || '') + '</div></td>' +
      '<td>' + esc(u.role) + '</td><td>' + esc((u.muni_key || 'Region-wide').replace('|', ' · ')) + '</td>' +
      '<td><button type="button" class="btn ghost btn-sm" data-act="sync-admin-toggle" data-v="' + attr(u.email) + '" data-active="' + (u.active ? '1' : '0') + '">' +
        (u.active ? 'Deactivate' : 'Reactivate') + '</button></td></tr>';
  }).join('');

  body.innerHTML =
    '<div class="dialog-head"><div><h2>Approved Google Accounts (Allowlist)</h2>' +
    '<div class="tiny">Only listed emails can sign in with Google and publish or view live monitoring.</div></div>' +
    '<button class="btn ghost icon-btn" type="button" data-act="sync-close" aria-label="Close">' + icon('x') + '</button></div>' +
    (SYNC_STATE.lastError ? '<div class="msg bad" style="margin:10px 0">' + esc(SYNC_STATE.lastError) + '</div>' : '') +
    '<div class="sync-admin-form">' +
      '<input type="email" id="sync-adm-email" placeholder="user@dswd.gov.ph or gmail.com">' +
      '<input type="text" id="sync-adm-name" placeholder="Name (optional)">' +
      '<select id="sync-adm-role"><option value="pea_mdm">PEA / MDM</option><option value="rpmo">RPMO</option><option value="viewer">Viewer</option></select>' +
      '<select id="sync-adm-muni">' + muniOpts + '</select>' +
      '<button type="button" class="btn primary btn-sm" data-act="sync-admin-add">Add / Update</button>' +
    '</div>' +
    '<div style="max-height:260px;overflow:auto;margin-top:10px;border:1px solid var(--border-subtle);border-radius:6px"><table class="grid" style="margin:0"><thead><tr><th>Email</th><th>Role</th><th>Scope</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" class="muted">' + (SYNC_STATE.busy ? 'Loading…' : 'No accounts yet.') + '</td></tr>') +
    '</tbody></table></div>';
  if (!dlg.open) dlg.showModal();
}

registerActions('sync.js', {
  owns: ['sync-'],
  click: function (act, v, el) {
    if (act === 'sync-open-auth') syncOpenAuthDialog();
    else if (act === 'sync-close') syncCloseDialog();
    else if (act === 'sync-logout') syncLogout();
    else if (act === 'sync-publish') syncOpenPublish();
    else if (act === 'sync-confirm-publish') syncConfirmPublish();
    else if (act === 'sync-admin-open') syncOpenAdmin();
    else if (act === 'sync-admin-add') {
      var email = (document.getElementById('sync-adm-email') || {}).value || '';
      var name = (document.getElementById('sync-adm-name') || {}).value || '';
      var role = (document.getElementById('sync-adm-role') || {}).value || 'pea_mdm';
      var muniKey = (document.getElementById('sync-adm-muni') || {}).value || '';
      syncApi('/api/admin/users', { method: 'POST', body: { email: email, displayName: name, role: role, muniKey: muniKey } }).then(function () {
        if (typeof toast === 'function') toast('Saved ' + email + ' to allowlist.');
        syncOpenAdmin();
      }).catch(function (err) {
        SYNC_STATE.lastError = err.message;
        syncRenderAdminDialog();
      });
    }
    else if (act === 'sync-admin-toggle') {
      var active = el.getAttribute('data-active') !== '1';
      syncApi('/api/admin/users', { method: 'PATCH', body: { email: v, active: active } }).then(function () {
        syncOpenAdmin();
      }).catch(function (err) {
        SYNC_STATE.lastError = err.message;
        syncRenderAdminDialog();
      });
    }
  },
  change: function (act, v, el) {
    if (act === 'sync-opt-cutoff') { SYNC_STATE.isOfficialCutoff = !!el.checked; syncRunDryRun(); }
    else if (act === 'sync-opt-override') { SYNC_STATE.overrideOlder = !!el.checked; syncRunDryRun(); }
  }
});
