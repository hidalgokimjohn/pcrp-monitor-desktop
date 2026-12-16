// ===================================================================
// PUBLISHED — PII-free official snapshot extractor, read-only hydrator
// (Municipality Profile, KPI, MResT, SFM, Reports) & mode switcher bar.
//
// Strictly follows RA 10173: NO personal names, complainant details,
// or free-text narratives are ever packaged or displayed in Published
// Official mode. Zero external dependencies; works safely when absent.
// ===================================================================

var PUB_CACHE = null;

function pubTime(iso) { var t = iso ? new Date(iso).getTime() : NaN; return isNaN(t) ? 0 : t; }
/**
 * ", published 3:42 PM" after a pull date: the time the data reached the cloud, in this PC's time zone. When it
 * was published on another day than the pull date, the day is named too.
 */
function pubPublishedSuffix(iso, pullDateIso) {
  var t = pubTime(iso); if (!t) return '';
  var d = new Date(t), pad = function (x) { return (x < 10 ? '0' : '') + x; };
  var day = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  var h = d.getHours(), time = ((h % 12) || 12) + ':' + pad(d.getMinutes()) + ' ' + (h < 12 ? 'AM' : 'PM');
  return ', published ' + (day === pullDateIso ? '' : day + ' ') + time;
}
function isPublishedMode() {
  return typeof SYNC_STATE !== 'undefined' && SYNC_STATE.mode === 'published';
}

function pubInvalidate() {
  PUB_CACHE = null;
  if (typeof PROFILE_CACHE !== 'undefined') PROFILE_CACHE = null;
  if (typeof SFM_CACHE !== 'undefined') SFM_CACHE = null;
  if (typeof SFM_REPORT_CACHE !== 'undefined') SFM_REPORT_CACHE = null;
}

function pubNorm(s) {
  return typeof normKey === 'function' ? normKey(s) : String(s || '').trim().toLowerCase();
}

function pubSnapshots() {
  var list = (typeof SYNC_STATE !== 'undefined' && SYNC_STATE.monitoring && Array.isArray(SYNC_STATE.monitoring.snapshots))
    ? SYNC_STATE.monitoring.snapshots : [];
  if (typeof SYNC_STATE !== 'undefined' && SYNC_STATE.publishedCutoffOnly) {
    return list.filter(function (s) { return !!s.isOfficialCutoff; });
  }
  return list;
}

function pubSnapshotHasKind(snap, kind) {
  if (!snap) return false;
  if (snap.exports && snap.exports[kind]) return true;
  var p = snap.payload || {}, off = p.official || {};
  if (p.exports && p.exports[kind]) return true;
  if (kind === 'activityTracker') return !!(off.tracker || (p.stages && p.stages[1] && p.stages[1].expected_slots > 0));
  if (kind === 'movs') return !!(off.mov || p.movSummary);
  if (kind === 'volunteers') return !!off.cv;
  if (kind === 'mrest') return !!(off.mrest || p.mrestSummary);
  if (kind === 'sfm') return !!(off.sfm || p.sfmSummary);
  if (kind === 'baParticipation') return !!(off.tracker && off.tracker.baSource);
  return false;
}

function pubMeta() {
  var snaps = pubSnapshots();
  var cutoff = typeof SYNC_STATE !== 'undefined' && !!SYNC_STATE.publishedCutoffOnly;
  var etag = (typeof SYNC_STATE !== 'undefined' && SYNC_STATE.monitoring && SYNC_STATE.monitoring.etag) || '';
  if (PUB_CACHE && PUB_CACHE.etag === etag && PUB_CACHE.cutoff === cutoff && PUB_CACHE.count === snaps.length) {
    return PUB_CACHE.meta;
  }
  var byMuni = Object.create(null);
  var dates = [];
  var hasTracker = false, hasMovs = false, hasBa = false, hasVolunteers = false, hasMrest = false, hasSfm = false;
  var cutoffs = 0;

  snaps.forEach(function (s) {
    byMuni[s.muniKey] = s;
    if (s.latestPullDate) dates.push(s.latestPullDate);
    if (s.isOfficialCutoff) cutoffs++;
    if (pubSnapshotHasKind(s, 'activityTracker')) hasTracker = true;
    if (pubSnapshotHasKind(s, 'movs')) hasMovs = true;
    if (pubSnapshotHasKind(s, 'baParticipation')) hasBa = true;
    if (pubSnapshotHasKind(s, 'volunteers')) hasVolunteers = true;
    if (pubSnapshotHasKind(s, 'mrest')) hasMrest = true;
    if (pubSnapshotHasKind(s, 'sfm')) hasSfm = true;
  });

  dates.sort();
  var earliest = dates[0] || '';
  var latest = dates[dates.length - 1] || '';
  // When the newest data reached the cloud: the latest publish among the municipalities at the latest pull date.
  var publishedAt = snaps.reduce(function (best, s) {
    return s.latestPullDate === latest && s.publishedAt && (!best || pubTime(s.publishedAt) > pubTime(best)) ? s.publishedAt : best;
  }, '');
  var baseList = typeof baselineMunis === 'function' ? baselineMunis() : [];
  var pendingMunis = baseList.filter(function (m) { return !byMuni[m.province + '|' + m.municipality]; });

  var meta = {
    count: snaps.length,
    totalBaseline: baseList.length || snaps.length,
    cutoffCount: cutoffs,
    cutoffOnly: cutoff,
    earliestPullDate: earliest,
    latestPullDate: latest,
    pullDateLabel: !latest ? '—' : (earliest && earliest !== latest ? earliest + ' to ' + latest : latest),
    latestPublishedAt: publishedAt,
    asOfLabel: !latest ? '—' : (earliest && earliest !== latest ? earliest + ' to ' + latest : latest) + pubPublishedSuffix(publishedAt, latest),
    hasTracker: hasTracker,
    hasMovs: hasMovs,
    hasBa: hasBa,
    hasVolunteers: hasVolunteers,
    hasMrest: hasMrest,
    hasSfm: hasSfm,
    byMuni: byMuni,
    pendingMunis: pendingMunis
  };
  PUB_CACHE = { etag: etag, cutoff: cutoff, count: snaps.length, meta: meta };
  return meta;
}

function pubHas(kind) {
  if (!isPublishedMode()) return typeof LOADED !== 'undefined' && !!LOADED[kind];
  var m = pubMeta();
  if (!m.count) return false;
  if (kind === 'activityTracker') return m.hasTracker;
  if (kind === 'movs') return m.hasMovs;
  if (kind === 'baParticipation') return m.hasBa;
  if (kind === 'volunteers') return m.hasVolunteers;
  if (kind === 'mrest') return m.hasMrest;
  if (kind === 'sfm') return m.hasSfm;
  return false;
}

function pubComputed() {
  if (!isPublishedMode()) return typeof STATE !== 'undefined' && !!STATE.computed;
  return pubSnapshots().length > 0;
}

function pubPullDate(muniKey) {
  if (!isPublishedMode()) {
    return (typeof prefs === 'function' && prefs().evalDate) || (typeof today === 'function' ? today() : '');
  }
  var m = pubMeta();
  if (muniKey && m.byMuni[muniKey] && m.byMuni[muniKey].latestPullDate) {
    return m.byMuni[muniKey].latestPullDate;
  }
  return m.latestPullDate || (typeof today === 'function' ? today() : '');
}

function pubMunis() {
  var list = typeof baselineMunis === 'function' ? baselineMunis() : [];
  if (!isPublishedMode()) return list;
  var byMuni = pubMeta().byMuni;
  return list.filter(function (m) { return !!byMuni[m.province + '|' + m.municipality]; });
}

function pubOfficialStamp(muniKey) {
  if (!isPublishedMode()) return null;
  var m = pubMeta();
  var snap = muniKey ? m.byMuni[muniKey] : null;
  var isCutoff = snap ? !!snap.isOfficialCutoff : (m.cutoffOnly && m.count > 0);
  var badge = isCutoff ? 'OFFICIAL REGIONAL CUT-OFF' : 'OFFICIAL PUBLISHED DATA';
  var scopeInfo = snap
    ? ('Published by ' + (snap.publishedBy || (snap.sourceScope === 'rpmo' ? 'RPMO' : 'PEA')) + ' · Pull date ' + (snap.latestPullDate || m.pullDateLabel) + pubPublishedSuffix(snap.publishedAt, snap.latestPullDate))
    : (m.count + ' of ' + m.totalBaseline + ' municipalities published · Pull date ' + m.asOfLabel);
  return {
    badge: badge,
    isCutoff: isCutoff,
    scopeInfo: scopeInfo,
    sourcesHtml: '<p>' + esc(badge) + '</p><p>' + esc(scopeInfo) + '</p><p>Published Monitoring Database (PII-free)</p>'
  };
}

function pubEmptyNoticeHtml(pageTitle) {
  var loading = typeof SYNC_STATE !== 'undefined' && SYNC_STATE.monitoringLoading;
  var cutoff = typeof SYNC_STATE !== 'undefined' && SYNC_STATE.publishedCutoffOnly;
  var totalSnaps = (typeof SYNC_STATE !== 'undefined' && SYNC_STATE.monitoring && Array.isArray(SYNC_STATE.monitoring.snapshots))
    ? SYNC_STATE.monitoring.snapshots.length : 0;
  var u = typeof SYNC_STATE !== 'undefined' ? SYNC_STATE.user : null;

  if (loading) {
    return '<div class="bgv-notice" style="margin-bottom:16px">' +
      '<span class="bgv-eyebrow bgv-eyebrow-navy">Published Official Mode</span>' +
      '<p class="bgv-notice-title">Loading published ' + esc(pageTitle || 'monitoring') + ' data…</p>' +
      '<p>Fetching the latest verified regional snapshots from Neon Postgres.</p></div>';
  }
  if (cutoff && totalSnaps > 0) {
    return '<div class="bgv-notice" style="margin-bottom:16px">' +
      '<span class="bgv-eyebrow bgv-eyebrow-navy">Official Regional Cut-Off Filter</span>' +
      '<p class="bgv-notice-title">No Official Regional Cut-Off snapshots are tagged yet</p>' +
      '<p>There ' + (totalSnaps === 1 ? 'is 1 published municipality snapshot' : 'are ' + totalSnaps + ' published municipality snapshots') +
      ' in the database, but none are marked as an Official Regional Cut-off yet.</p>' +
      '<div class="row-actions" style="margin-top:12px">' +
        '<button type="button" class="bgv-btn bgv-btn-solid" data-act="pub-cutoff-off">Show All Published Snapshots</button>' +
        '<button type="button" class="bgv-btn bgv-btn-subtle" data-act="pub-mode" data-v="local">Switch to Local Draft</button>' +
      '</div></div>';
  }
  return '<div class="bgv-notice" style="margin-bottom:16px">' +
    '<span class="bgv-eyebrow bgv-eyebrow-navy">Published Official Mode</span>' +
    '<p class="bgv-notice-title">No published data available yet for ' + esc(pageTitle || 'official reporting') + '</p>' +
    '<p>No municipal findings have been published to the monitoring database yet. PEAs or RPMO officers can import KCIS exports locally and click <strong>Publish</strong> to populate official reporting.</p>' +
    '<div class="row-actions" style="margin-top:12px">' +
      '<button type="button" class="bgv-btn bgv-btn-solid" data-act="pub-refresh">Refresh Published Data</button>' +
      '<button type="button" class="bgv-btn bgv-btn-subtle" data-act="pub-mode" data-v="local">Switch to Local Draft</button>' +
      (!u ? '<button type="button" class="bgv-btn bgv-btn-ghost" data-act="sync-open-auth">Sign in to Publish</button>' : '') +
    '</div></div>';
}

// ===================================================================
// EXTRACTOR: Compact, 100% PII-free v2 official snapshot builder
// ===================================================================

function pubBuildOfficialPayload(m, model, extras, exportKinds) {
  var kinds = exportKinds || [];
  var hasTrackerOrBa = kinds.indexOf('activityTracker') !== -1 || kinds.indexOf('baParticipation') !== -1;
  var hasMovs = kinds.indexOf('movs') !== -1;
  var hasVols = kinds.indexOf('volunteers') !== -1;
  var hasMrest = kinds.indexOf('mrest') !== -1 || hasVols;
  var hasSfm = kinds.indexOf('sfm') !== -1;

  var off = { v: 2 };
  var mKey = m.province + '|' + m.municipality;
  var pullDate = (typeof prefs === 'function' && prefs().evalDate) || (typeof today === 'function' ? today() : '');

  // 1. Tracker + Household Quorum per slot (zero person names)
  if (hasTrackerOrBa && model && Array.isArray(model.activities)) {
    var tRows = Object.create(null);
    model.activities.forEach(function (a) {
      if (a.appraisal) return;
      (a.rows || []).forEach(function (r) {
        var hh = r.hh || null;
        var hasHh = !!(hh && (hh.listed > 0 || hh.status === 'incomplete'));
        if (!r.encoded && !r.withAttendees && !r.attendanceBacklog && !hasHh) return;
        var isMuni = a.level === 'Municipal' || !(r.place && r.place.barangay);
        var pk = isMuni ? '' : pubNorm(r.place.barangay);
        var att = r.attendance || null;
        var pt = (att && att.participants) || { male: 0, female: 0, unspecified: 0 };
        var pM = Number(pt.male) || 0, pF = Number(pt.female) || 0, pU = Number(pt.unspecified) || 0;
        var pTot = Number(pt.total) || 0;
        if (pTot > (pM + pF + pU)) pU += pTot - (pM + pF + pU);
        else if (r.withAttendees && (pM + pF + pU) === 0) pU = 1;
        var pv = (att && att.personVolunteers) || { male: 0, female: 0, unspecified: 0 };
        var vM = Number(pv.male) || 0, vF = Number(pv.female) || 0, vU = Number(pv.unspecified) || 0;
        var vTot = Number(pv.total) || 0;
        if (vTot > (vM + vF + vU)) vU += vTot - (vM + vF + vU);
        var flags = (r.encoded ? 1 : 0) | (r.withAttendees ? 2 : 0) | (r.attendanceBacklog ? 4 : 0);
        var hhChar = !hh ? '' : (hh.status === 'met' ? 'm' : hh.status === 'below' ? 'b' : hh.status === 'incomplete' ? 'i' : 'n');
        if (!tRows[pk]) tRows[pk] = Object.create(null);
        tRows[pk][a.code] = [
          flags,
          pM, pF, pU,
          vM, vF, vU,
          (att && att.dateStart) || '', (att && att.dateEnd) || '',
          (att && att.targetStart) || '', (att && att.targetEnd) || '',
          hh ? (Number(hh.present) || 0) : 0,
          hh ? (Number(hh.listed) || 0) : 0,
          hhChar,
          hh && hh.conflict ? 1 : 0
        ];
      });
    });
    off.tracker = { baSource: kinds.indexOf('baParticipation') !== -1, rows: tRows };
  }

  // 2. MOV submission status per slot (compact 1-char-per-requirement code)
  if (hasMovs && model && model.movImported && Array.isArray(model.activities)) {
    var reqOrder = Object.create(null);
    var mRows = Object.create(null);
    var appraisalEnd = '';
    model.activities.forEach(function (a) {
      var catalog = (typeof MOV_CATALOG !== 'undefined' && MOV_CATALOG[a.code]) || a.requirements || [];
      if (!catalog.length) return;
      reqOrder[a.code] = catalog.map(function (d) { return d.id; });
      (a.rows || []).forEach(function (r) {
        if (!r.group) return;
        var isMuni = a.level === 'Municipal' || !(r.place && r.place.barangay);
        var pk = isMuni ? '' : pubNorm(r.place.barangay);
        var byId = Object.create(null);
        (r.group.requirements || []).forEach(function (q) { byId[q.id] = q.status; });
        var chars = reqOrder[a.code].map(function (id) {
          var st = byId[id] || '';
          return st === 'Submitted' ? 'S' : st === 'Lacking' ? 'L' : st === 'Not applicable' ? 'N' : 'P';
        }).join('');
        if (!mRows[pk]) mRows[pk] = Object.create(null);
        mRows[pk][a.code] = chars;
        if (a.code === 'APPRAISAL' && r.group.dateEnd) appraisalEnd = r.group.dateEnd;
      });
    });
    off.mov = { reqOrder: reqOrder, rows: mRows, appraisalDateEnd: appraisalEnd };
  }

  // 3. Community Volunteer committees per barangay (ZERO personal names)
  if (hasVols && typeof profileCvData === 'function') {
    try {
      var d1 = profileCvData(model, 1);
      var d2 = profileCvData(model, 2);
      var brgyCv = Object.create(null);
      function packLine(line, includeUntagged) {
        var bMap = Object.create(null);
        var bodies = includeUntagged ? (d1 ? d1.bodies : []) : (d2 ? d2.bodies : []);
        (line.cells || []).forEach(function (c, i) {
          var bid = bodies[i] && bodies[i].id;
          if (!bid || !c || c.css === 'none' || !c.members) return;
          var ch = c.status === 'Encoded' ? 'E' : c.status === 'Needs fixing' ? 'F' : 'N';
          bMap[bid] = [ch, c.members || 0, c.chairs || 0, c.memberRole || 0, c.reasons || []];
        });
        var rec = { tot: line.total || 0, wom: line.women || 0, b: bMap };
        if (includeUntagged) rec.unt = line.untagged || 0;
        return rec;
      }
      if (d1 && Array.isArray(d1.lines)) {
        d1.lines.forEach(function (l) {
          var pk = pubNorm(l.name);
          if (!brgyCv[pk]) brgyCv[pk] = {};
          brgyCv[pk].s1 = packLine(l, true);
        });
      }
      if (d2 && Array.isArray(d2.lines)) {
        d2.lines.forEach(function (l) {
          var pk = pubNorm(l.name);
          if (!brgyCv[pk]) brgyCv[pk] = {};
          brgyCv[pk].s2 = packLine(l, false);
        });
      }
      off.cv = {
        sfmc: (d1 && d1.municipal && Array.isArray(d1.municipal.sfmc)) ? d1.municipal.sfmc.length : 0,
        brgy: brgyCv
      };
    } catch (e) {}
  }

  // 4. MResT anonymized office/cluster breakdown + KPI 1.10 (ZERO personal names)
  if (hasMrest && typeof people === 'function' && typeof getMrestTriageSummary === 'function' && typeof mrestComposition === 'function') {
    try {
      var allMr = (people().mrest || []).filter(function (v) {
        return v.province === m.province && v.municipality === m.municipality;
      });
      var recKey = 'mrest|' + m.province + '|' + m.municipality + '||MREST';
      var eoTag = typeof vfTag === 'function' ? vfTag(recKey) : null;
      var s = getMrestTriageSummary(allMr, m.barangays || 0, allMr, [m], false, eoTag);
      var comp = mrestComposition(s);
      var eoState = typeof mrestEoState === 'function'
        ? mrestEoState(m.province, m.municipality)
        : { verified: !!(s.isVerified), attached: null, ok: !!(s.isVerified), count: s.eoCount };

      var wDef = typeof mrestWomenKpi === 'function' ? mrestWomenKpi(allMr, true) : null;
      var wStr = typeof mrestWomenKpi === 'function' ? mrestWomenKpi(allMr, false) : null;
      var pickKpi = function (w) {
        if (!w) return null;
        return {
          members: w.members, women: w.women, leaders: w.leaders, altLeaders: w.altLeaders, noSex: w.noSex,
          share: w.share, leaderShare: w.leaderShare, assessed: !!w.assessed,
          shareMet: !!w.shareMet, leadersMet: !!w.leadersMet, met: !!w.met, status: w.status
        };
      };

      // Anonymized office groups — never copy v.name or v.key
      var leadDefault = {};
      var leadStrict = {};
      if (typeof mrestLeaders === 'function') {
        mrestLeaders(allMr, true).forEach(function (v) { leadDefault[mrestMemberId(v)] = true; });
        mrestLeaders(allMr, false).forEach(function (v) { leadStrict[mrestMemberId(v)] = true; });
      }
      var altMap = {};
      if (typeof mrestAlternates === 'function') {
        mrestAlternates(allMr).forEach(function (a) { altMap[mrestMemberId(a.member)] = a; });
      }
      var offGroups = Object.create(null);
      allMr.forEach(function (v) {
        var pos = String(v.position || '').trim();
        var des = typeof mrestTagOf === 'function' ? String(mrestTagOf(v) || '').trim() : String(v.committee || '').trim();
        var cl = typeof classifyMrestRole === 'function' ? classifyMrestRole(v.position, v.committee) : 'OTHER';
        var sx = v.sex === 'female' ? 'female' : v.sex === 'male' ? 'male' : '';
        var id = typeof mrestMemberId === 'function' ? mrestMemberId(v) : (pos + '|' + des);
        var alt = altMap[id] || null;
        var isAlt = typeof mrestIsAlternateMember === 'function' ? mrestIsAlternateMember(v) : false;
        var hasPrinc = alt ? !!alt.hasPrincipal : true;
        var lDef = !!leadDefault[id];
        var lStr = !!leadStrict[id];
        var gk = [pos, des, cl, sx, isAlt ? 1 : 0, hasPrinc ? 1 : 0, lDef ? 1 : 0, lStr ? 1 : 0].join('\u0001');
        if (!offGroups[gk]) {
          offGroups[gk] = {
            position: pos, designation: des, cluster: cl, sex: sx,
            isAlternate: isAlt, hasPrincipal: hasPrinc,
            isLeaderDefault: lDef, isLeaderStrict: lStr, count: 0
          };
        }
        offGroups[gk].count++;
      });

      off.mrest = {
        source: (typeof LOADED !== 'undefined' && LOADED.mrest) ? 'mrest' : 'volunteers',
        summary: {
          totalMembers: s.totalMembers || 0,
          totalBrgys: s.totalBrgys || (m.barangays || 0),
          captainsCount: s.captainsCount || 0,
          captainsQuotaMet: !!s.captainsQuotaMet,
          communityCount: s.communityCount || 0,
          internalTotal: s.internalTotal || 0,
          communityPct: s.communityPct || 0,
          isQuorumMet: !!s.isQuorumMet,
          hasLce: !!s.hasLce,
          leadsCount: s.leadsCount || 0,
          infraCount: s.infraCount || 0,
          socialCount: s.socialCount || 0,
          climateCount: s.climateCount || 0,
          financeCount: s.financeCount || 0,
          keyOfficesCount: s.keyOfficesCount || 0,
          csoCount: s.csoCount || 0,
          ipmrCount: s.ipmrCount || 0,
          sbCount: s.sbCount || 0,
          actCount: s.actCount || 0,
          otherCount: s.otherCount || 0,
          unsetCount: s.unsetCount || 0,
          alternateCount: s.alternateCount || 0
        },
        altOrphanOffices: (s.altOrphans || []).map(function (a) { return a.label; })
          .filter(function (v, i, arr) { return arr.indexOf(v) === i; }),
        comp: { status: comp.status, gaps: comp.gaps || [], members: comp.members || 0, unset: comp.unset || 0, note: comp.note || '', altNote: comp.altNote || '' },
        eo: { verified: !!eoState.verified, attached: eoState.attached, ok: !!eoState.ok, count: eoState.count },
        womenDefault: pickKpi(wDef),
        womenStrict: pickKpi(wStr),
        offices: Object.keys(offGroups).map(function (k) { return offGroups[k]; })
      };
    } catch (e) {}
  }

  // 5. SFM Official Summary + Memorandum Aggregates (ZERO complainant/officer names, ZERO narrative/resolution text)
  if (hasSfm && typeof TABS !== 'undefined' && TABS && TABS.Raw_SFM && typeof sfmBuild === 'function') {
    try {
      var sfmData = sfmBuild(TABS.Raw_SFM, { munis: [m], home: mKey, today: pullDate });
      var ss = sfmData.summary || {};
      var checksObj = {};
      (sfmData.checks || []).forEach(function (c) {
        if (c.id === 'self') return; // privacy: omit officer=complainant check counts in public payload
        if (c.count) checksObj[c.id] = c.count;
      });
      var monthsObj = {};
      var lags = [];
      var actionItems = [];
      (sfmData.entries || []).forEach(function (e) {
        if (e.intake) { var im = e.intake.slice(0, 7); (monthsObj[im] = monthsObj[im] || [0, 0])[0]++; }
        if (e.encoded) { var em = e.encoded.slice(0, 7); (monthsObj[em] = monthsObj[em] || [0, 0])[1]++; }
        if (e.lag !== null && e.lag !== undefined) lags.push(e.lag);
        if (e.open || e.type === 'B' || e.type === 'C') {
          actionItems.push({
            ref: e.ref || '',
            barangay: e.barangay || '',
            level: e.level || '',
            intake: e.intake || e.intakeRaw || '',
            addressed: e.addressed || '',
            eodb: e.eodb || '',
            type: e.type || '',
            nature: e.nature || '',
            category: e.category || '',
            status: e.status || '',
            open: !!e.open,
            age: e.age !== undefined ? e.age : null,
            flags: (e.flags || []).filter(function (fid) { return fid !== 'self'; })
          });
        }
      });

      var talliesObj = {};
      if (typeof SFM_FIELDS === 'object' && typeof sfmTally === 'function') {
        Object.keys(SFM_FIELDS).forEach(function (field) {
          if (field === 'month') return;
          talliesObj[field] = sfmTally(sfmData.entries || [], field);
        });
      }

      var brgyGroups = typeof sfmGroups === 'function'
        ? sfmGroups(sfmData, 'barangay').map(function (g) {
            return { name: g.name, n: g.n, open: g.open, bc: g.bc, noDate: g.noDate, fix: g.fix, dup: g.dup, latest: g.latest, lags: g.lags || [] };
          }) : [];

      off.sfm = {
        asOf: sfmData.asOf || pullDate,
        first: ss.first || '',
        last: ss.last || '',
        hasSex: typeof sfmData.has === 'function' ? !!sfmData.has('Sex') : true,
        summary: {
          total: ss.total || 0, resolved: ss.resolved || 0, open: ss.open || 0, overdue: ss.overdue || 0,
          oldestOpen: ss.oldestOpen || 0, typeA: ss.typeA || 0, typeB: ss.typeB || 0, typeC: ss.typeC || 0,
          rated: ss.rated || 0, satisfied: ss.satisfied || 0, act: ss.act || 0, toFix: ss.toFix || 0,
          review: ss.review || 0, dated: ss.dated || 0
        },
        lags: lags,
        checks: checksObj,
        months: monthsObj,
        tallies: talliesObj,
        barangays: brgyGroups,
        actionItems: actionItems
      };
    } catch (e) {}
  }

  // 6. DQA finding count only (detail stays local)
  off.dqa = { open: (extras && extras.dqaOpen) || 0 };

  return off;
}

// ===================================================================
// HYDRATORS: Build read-only models from published Neon snapshots
// ===================================================================

var PUB_REQ_CHAR = { S: 'Submitted', L: 'Lacking', P: 'Pending activity', N: 'Not applicable' };
var PUB_HH_CHAR = { m: 'met', b: 'below', i: 'incomplete', n: 'noreport' };
var PUB_CV_CHAR = { E: 'Encoded', F: 'Needs fixing', N: 'Not encoded' };

function pubProfileIndex() {
  var snaps = pubSnapshots();
  var meta = pubMeta();
  var bl = typeof readBaseline === 'function' ? readBaseline() : { rows: [], monitored: [] };
  var allBase = typeof buildBaseline === 'function' ? buildBaseline(bl.rows, bl.monitored) : { rows: [], muniList: [] };

  var publishedMunis = allBase.muniList.filter(function (m) {
    return !!meta.byMuni[m.province + '|' + m.municipality];
  });
  var publishedBrgys = allBase.rows.filter(function (b) {
    return !!meta.byMuni[b.province + '|' + b.municipality];
  });
  var base = Object.assign({}, allBase, { muniList: publishedMunis, rows: publishedBrgys });
  var acts = (typeof readActivities === 'function' ? readActivities() : [])
    .slice().sort(function (a, b) { return Number(a.seq) - Number(b.seq); });

  var mov = { imported: meta.hasMovs, trackerImported: meta.hasTracker, groups: [], byKey: Object.create(null), attachments: [], byAttachmentKey: Object.create(null), byMuni: Object.create(null) };
  var result = {
    snap: { attendanceRows: [], barangayRows: [], municipalRows: [], movs: { imported: meta.hasMovs }, published: true },
    mov: mov,
    baseline: (typeof TABS !== 'undefined' && TABS && TABS.Baseline) || null,
    activities: (typeof TABS !== 'undefined' && TABS && TABS.Activities) || null,
    base: base,
    acts: acts,
    attendance: Object.create(null),
    barangays: Object.create(null),
    municipalities: Object.create(null),
    models: Object.create(null),
    published: true
  };

  snaps.forEach(function (snap) {
    var mKey = snap.muniKey;
    var parts = mKey.split('|');
    var prov = snap.province || parts[0] || '';
    var muni = snap.municipality || parts[1] || '';
    var off = (snap.payload && snap.payload.official) || {};
    var tr = off.tracker || null;
    var mv = off.mov || null;
    var cv = off.cv || null;

    var brgyPlaces = base.rows.filter(function (b) { return b.province === prov && b.municipality === muni; });
    var muniNorm = pubNorm(prov) + '|' + pubNorm(muni) + '|';

    // Municipal activity slots
    var mOwner = { province: prov, municipality: muni, activities: Object.create(null) };
    result.municipalities[mKey] = mOwner;

    if (tr && tr.rows && tr.rows['']) {
      Object.keys(tr.rows['']).forEach(function (code) {
        var slotArr = tr.rows[''][code];
        var fl = Number(slotArr[0]) || 0;
        var fullKey = muniNorm + '|' + code;
        result.attendance[fullKey] = {
          province: prov, municipality: muni, barangay: '', actCode: code,
          participants: { male: slotArr[1] || 0, female: slotArr[2] || 0, unspecified: slotArr[3] || 0, total: (slotArr[1] || 0) + (slotArr[2] || 0) + (slotArr[3] || 0) },
          personVolunteers: { male: slotArr[4] || 0, female: slotArr[5] || 0, unspecified: slotArr[6] || 0, total: (slotArr[4] || 0) + (slotArr[5] || 0) + (slotArr[6] || 0) },
          dateStart: slotArr[7] || '', dateEnd: slotArr[8] || '',
          targetStart: slotArr[9] || '', targetEnd: slotArr[10] || '',
          sourceRows: [], published: true
        };
        if (!(fl & 1)) delete result.attendance[fullKey];
        mOwner.activities[code] = { attendanceBacklog: !!(fl & 4) };
      });
    }

    // Barangay activity slots + CV BResT/SFMSC status for Stage 1 compatibility
    brgyPlaces.forEach(function (b) {
      var bNorm = pubNorm(b.barangay);
      var bFullNorm = pubNorm(prov) + '|' + pubNorm(muni) + '|' + bNorm;
      var bOwner = { province: prov, municipality: muni, barangay: b.barangay, activities: Object.create(null), volunteers: Object.create(null) };
      result.barangays[bFullNorm] = bOwner;

      var tMap = tr && tr.rows && tr.rows[bNorm];
      if (tMap) {
        Object.keys(tMap).forEach(function (code) {
          var a = tMap[code];
          var fl = Number(a[0]) || 0;
          var pk = bFullNorm + '|' + code;
          if (fl & 1) {
            result.attendance[pk] = {
              province: prov, municipality: muni, barangay: b.barangay, actCode: code,
              participants: { male: a[1] || 0, female: a[2] || 0, unspecified: a[3] || 0, total: (a[1] || 0) + (a[2] || 0) + (a[3] || 0) },
              personVolunteers: { male: a[4] || 0, female: a[5] || 0, unspecified: a[6] || 0, total: (a[4] || 0) + (a[5] || 0) + (a[6] || 0) },
              dateStart: a[7] || '', dateEnd: a[8] || '',
              targetStart: a[9] || '', targetEnd: a[10] || '',
              sourceRows: [], published: true
            };
          }
          var hhStatus = PUB_HH_CHAR[a[13]] || '';
          var hhListed = Number(a[12]) || 0;
          var hhPresent = Number(a[11]) || 0;
          bOwner.activities[code] = {
            attendanceBacklog: !!(fl & 4),
            hhListed: hhListed,
            hhPresent: hhPresent,
            hhRate: hhListed ? hhPresent / hhListed : null,
            hhIncomplete: hhStatus === 'incomplete',
            hhConflict: !!a[14]
          };
        });
      }

      if (cv && cv.brgy && cv.brgy[bNorm] && cv.brgy[bNorm].s1 && cv.brgy[bNorm].s1.b) {
        ['BREST', 'SFMSC'].forEach(function (bid) {
          var rec = cv.brgy[bNorm].s1.b[bid];
          if (rec) {
            bOwner.volunteers[bid] = {
              status: PUB_CV_CHAR[rec[0]] || 'Not encoded',
              members: rec[1] || 0,
              chairs: rec[2] || 0,
              memberRole: rec[3] || 0,
              reasons: rec[4] || []
            };
          }
        });
      }
    });

    // MOV groups
    if (mv && mv.rows) {
      var reqOrder = mv.reqOrder || {};
      var expandMov = function (place, code, pk) {
        var chars = mv.rows[pk] && mv.rows[pk][code];
        var catalog = (typeof MOV_CATALOG !== 'undefined' && MOV_CATALOG[code]) || [];
        var orderIds = reqOrder[code] || catalog.map(function (d) { return d.id; });
        var fullKey = [pubNorm(prov), pubNorm(muni), pubNorm(place.barangay || ''), code].join('|');
        var requirements = catalog.map(function (def) {
          var idx = orderIds.indexOf(def.id);
          var ch = idx !== -1 && chars ? chars.charAt(idx) : 'P';
          return Object.assign({}, def, { status: PUB_REQ_CHAR[ch] || 'Pending activity', published: true });
        });
        var submitted = requirements.filter(function (q) { return q.status === 'Submitted'; }).length;
        var required = requirements.filter(function (q) { return q.status !== 'Not applicable'; }).length;
        var ready = requirements.length > 0 && requirements.every(function (q) { return q.status === 'Submitted' || q.status === 'Not applicable'; });
        var trSlot = tr && tr.rows && tr.rows[pk] && tr.rows[pk][code === 'APPRAISAL' ? 'MRP' : code];
        var dateEnd = (trSlot && trSlot[8]) || (code === 'APPRAISAL' ? mv.appraisalDateEnd : '') || '';
        var due = !!(tr && dateEnd && snap.latestPullDate && dateEnd <= snap.latestPullDate);
        var lacking = requirements.some(function (q) { return q.status === 'Lacking'; }) || (due && !ready);
        var grp = {
          key: fullKey, actCode: code, province: prov, municipality: muni, barangay: place.barangay || '',
          requirements: requirements, submitted: submitted, required: required, ready: ready,
          lacking: lacking, due: due, dateEnd: dateEnd, published: true
        };
        mov.byKey[fullKey] = grp;
        mov.groups.push(grp);
      };

      var mPlace = { province: prov, municipality: muni, barangay: '' };
      if (mv.rows['']) {
        Object.keys(mv.rows['']).forEach(function (code) { expandMov(mPlace, code, ''); });
      }
      brgyPlaces.forEach(function (b) {
        var bNorm = pubNorm(b.barangay);
        if (mv.rows[bNorm]) {
          Object.keys(mv.rows[bNorm]).forEach(function (code) { expandMov(b, code, bNorm); });
        }
      });
    }
  });

  return result;
}

function pubMrestSnapshot(mKey) {
  var snap = pubMeta().byMuni[mKey];
  return (snap && snap.payload && snap.payload.official && snap.payload.official.mrest) || null;
}

function pubMrestStatusOf(province, municipality) {
  var mr = pubMrestSnapshot(province + '|' + municipality);
  if (mr && mr.comp) return mr.comp;
  var snap = pubMeta().byMuni[province + '|' + municipality];
  var ms = snap && snap.payload && snap.payload.mrestSummary;
  if (ms && ms.formed === true) return { status: 'complete', gaps: [], members: 0, note: '', altNote: '' };
  if (ms && ms.formed === false) return { status: 'incomplete', gaps: [], members: 0, note: '', altNote: '' };
  return { status: 'none', gaps: [], members: 0 };
}

function pubMrestEoState(province, municipality) {
  var mr = pubMrestSnapshot(province + '|' + municipality);
  if (mr && mr.eo) return mr.eo;
  return { verified: false, attached: null, ok: false, count: null };
}

function pubMrestChecklist(m) {
  var mKey = m.province + '|' + m.municipality;
  var mr = pubMrestSnapshot(mKey);
  var altRule = typeof mrestAltLeaderOn === 'function' ? mrestAltLeaderOn() : true;

  if (!mr) {
    // Fallback for minimal v1 snapshots without official.mrest
    var snap = pubMeta().byMuni[mKey];
    var ms = snap && snap.payload && snap.payload.mrestSummary;
    var emptyIt = {};
    if (typeof MREST_CK_ITEMS !== 'undefined') {
      MREST_CK_ITEMS.forEach(function (x) { emptyIt[x[0]] = { s: 'na', v: '—', why: 'Summary-only snapshot' }; });
    }
    if (ms) {
      var fallbackShare = ms.womenShare !== null && ms.womenShare !== undefined ? ms.womenShare : null;
      var fallbackLeader = ms.leaderShare !== null && ms.leaderShare !== undefined ? ms.leaderShare : null;
      var met = !!ms.kpi110Met;
      return {
        m: m,
        vols: ms.formed === null || ms.formed === undefined ? [] : [{}],
        summary: { totalMembers: 0, totalBrgys: m.barangays || 0 },
        comp: { status: ms.formed ? 'complete' : 'incomplete', gaps: [], members: 0 },
        women: { members: 0, women: 0, leaders: 0, altLeaders: 0, noSex: ms.blankSex || 0, share: fallbackShare, leaderShare: fallbackLeader, assessed: ms.formed !== null, shareMet: fallbackShare !== null && fallbackShare >= 0.4, leadersMet: fallbackLeader !== null && fallbackLeader >= 0.3, met: met, status: met ? 'met' : 'below', altRule: altRule },
        alts: [], items: emptyIt, gaps: [], verified: false, eo: { verified: false, attached: null, ok: false, count: null }, published: true
      };
    }
    return {
      m: m, vols: [], summary: { totalMembers: 0, totalBrgys: m.barangays || 0 },
      comp: { status: 'none', gaps: [], members: 0 },
      women: { members: 0, women: 0, leaders: 0, altLeaders: 0, noSex: 0, share: null, leaderShare: null, assessed: false, shareMet: false, leadersMet: false, met: false, status: 'none', altRule: altRule },
      alts: [], items: emptyIt, gaps: [], verified: false, eo: { verified: false, attached: null, ok: false, count: null }, published: true
    };
  }

  var s = Object.assign({}, mr.summary, {
    lceName: mr.summary && mr.summary.hasLce ? 'Municipal Mayor encoded' : '',
    altOrphans: (mr.altOrphanOffices || []).map(function (lbl) { return { label: lbl, hasPrincipal: false }; })
  });
  var w = Object.assign({}, (altRule ? mr.womenDefault : mr.womenStrict) || mr.womenDefault || {}, { altRule: altRule });
  var comp = Object.assign({}, mr.comp || { status: 'none', gaps: [], members: 0 });
  var eo = mr.eo || { verified: false, attached: null, ok: false, count: null };
  var none = !s.totalMembers;
  var allUnset = s.unsetCount && s.unsetCount === s.totalMembers;
  var it = {};
  function set(id, ok, v, why) { it[id] = none ? { s: 'na', v: '—', why: 'No MResT member in KCIS' } : { s: ok ? 'ok' : 'gap', v: v, why: why || '' }; }
  function ptxt(x) { return x === null || x === undefined ? '—' : Math.round(x * 100) + '%'; }
  set('members', true, n(s.totalMembers), n(s.totalMembers) + ' members');
  if (allUnset) {
    ['chair', 'lead', 'pbs', 'offices'].forEach(function (id) { it[id] = { s: 'na', v: '?', why: 'No MResT position encoded in KCIS' }; });
  } else {
    set('chair', s.hasLce, s.hasLce ? '✓' : '✗', s.hasLce ? 'Municipal Mayor encoded' : 'No Municipal Mayor encoded');
    set('lead', s.leadsCount > 0, s.leadsCount ? '✓' : '✗', s.leadsCount ? s.leadsCount + ' MPDC / MDRRMO' : 'No MPDC or MDRRMO encoded');
    set('pbs', s.totalBrgys > 0 && s.captainsQuotaMet, s.captainsCount + '/' + s.totalBrgys, s.captainsCount + ' of ' + s.totalBrgys + ' Punong Barangays');
    set('offices', s.keyOfficesCount === 4, s.keyOfficesCount + '/4', [['engineering', s.infraCount], ['social welfare / health', s.socialCount], ['environment / agriculture', s.climateCount], ['finance', s.financeCount]]
      .filter(function (x) { return !x[1]; }).map(function (x) { return 'no ' + x[0]; }).join(', ') || 'All 4 offices');
  }
  set('positions', !s.unsetCount, s.unsetCount ? s.unsetCount + ' missing' : '✓', s.unsetCount ? s.unsetCount + ' with no MResT position' : 'All have a position');
  var orphans = mr.altOrphanOffices || [];
  var altTotal = s.alternateCount || 0;
  it.alternates = none ? { s: 'na', v: '—', why: 'No MResT member in KCIS' } : !altTotal ? { s: 'ok', v: '0', why: 'No alternates' }
    : { s: orphans.length ? 'gap' : 'ok', v: orphans.length ? orphans.length + '/' + altTotal : altTotal + ' ✓', why: orphans.length ? 'No principal for: ' + orphans.join(', ') : altTotal + ' alternates, each with its principal' };
  it.sex = none ? { s: 'na', v: '—', why: 'No MResT member in KCIS' } : w.noSex ? { s: 'warn', v: w.noSex + ' blank', why: w.noSex + ' with no sex in KCIS: update it in KCIS' } : { s: 'ok', v: '✓', why: 'All recorded' };
  set('women', w.shareMet, ptxt(w.share), w.women + ' women of ' + w.members + ' members' + (w.noSex ? ' (' + w.noSex + ' with no sex in KCIS not counted)' : ''));
  set('leaders', w.leadersMet, ptxt(w.leaderShare), w.women ? w.leaders + ' of ' + w.women + ' women are leaders' + (w.altLeaders ? ' (' + w.altLeaders + (w.altLeaders === 1 ? ' alternate' : ' alternates') + ' of a leader principal)' : '') : 'No women members');
  it.eo = eo.ok ? { s: 'ok', v: '✓', why: [eo.attached ? 'EO attached in KCIS (MResT organisational meeting MOV)' : '', eo.verified ? 'members checked against the EO' : ''].filter(Boolean).join('; ') }
    : none ? { s: 'na', v: '—', why: 'No MResT member in KCIS' }
    : { s: 'pending', v: 'Pending', why: eo.attached === null ? 'MOV attachments not published yet' : 'EO not yet attached in KCIS (MResT organisational meeting MOV)' };
  var gaps = typeof MREST_CK_ITEMS !== 'undefined' ? MREST_CK_ITEMS.filter(function (x) { return it[x[0]] && it[x[0]].s === 'gap'; }).map(function (x) { return x[2] + ': ' + it[x[0]].why; }) : [];
  // Synthetic anonymized placeholders ONLY so length checks work without personal names
  var volsStub = new Array(s.totalMembers || 0);
  return { m: m, vols: volsStub, summary: s, comp: comp, women: w, alts: [], items: it, gaps: gaps, verified: !!eo.verified, eo: eo, offices: mr.offices || [], published: true };
}

function pubProfileCvOutput(model, code) {
  var kind = typeof PROFILE_CV_OUTPUT !== 'undefined' ? PROFILE_CV_OUTPUT[code] : null;
  if (!kind) return null;
  var snap = pubMeta().byMuni[model.key];
  var off = (snap && snap.payload && snap.payload.official) || {};
  if (kind === 'mrest') {
    var assessedMr = !!(off.mrest || (snap && snap.payload && snap.payload.mrestSummary));
    var ms = assessedMr ? pubMrestStatusOf(model.province, model.municipality) : null;
    var okMr = ms && (ms.status === 'complete' || ms.status === 'incomplete') ? 1 : 0;
    return {
      v: okMr, t: 1, assessed: assessedMr,
      teams: [{ place: model.municipality + ' (municipal)', body: 'MResT', status: !assessedMr ? 'Not assessed' : ms.status === 'complete' ? 'Encoded' : ms.status === 'incomplete' ? 'Needs fixing' : 'Not encoded', reasons: (ms && ms.gaps) || [], members: (ms && ms.members) || 0 }]
    };
  }
  var cv = off.cv;
  var assessed = !!cv;
  var bodies = typeof profileCvBodies === 'function' ? profileCvBodies(kind) : [];
  var out = { v: 0, t: 0, assessed: assessed, teams: [] };
  (model.barangays || []).forEach(function (b) {
    var row = model.rows[profileKey(b) + '|' + code];
    if (!row || !row.expected) return;
    var bRec = cv && cv.brgy && cv.brgy[pubNorm(b.barangay)];
    var stageRec = bRec && (kind === 1 ? bRec.s1 : bRec.s2);
    var bMap = (stageRec && stageRec.b) || {};
    bodies.forEach(function (body) {
      var rec = bMap[body.id];
      var status = !assessed ? 'Not assessed' : (rec ? (PUB_CV_CHAR[rec[0]] || 'Not encoded') : 'Not encoded');
      out.t++;
      if (status === 'Encoded' || status === 'Needs fixing') out.v++;
      out.teams.push({
        place: b.barangay, key: profileKey(b), body: body.short,
        status: status, reasons: (rec && rec[4]) || [], members: (rec && rec[1]) || 0
      });
    });
  });
  return out;
}

function pubProfileCvData(model, stage) {
  stage = stage || (typeof PROFILE_STATE !== 'undefined' ? PROFILE_STATE.stage : 1);
  var bodies = typeof profileCvBodies === 'function' ? profileCvBodies(stage) : [];
  var snap = pubMeta().byMuni[model.key];
  var cv = snap && snap.payload && snap.payload.official && snap.payload.official.cv;
  var loaded = !!cv;
  var lines = (model.barangays || []).map(function (b) {
    var bNorm = pubNorm(b.barangay);
    var stageRec = cv && cv.brgy && cv.brgy[bNorm] && (stage === 1 ? cv.brgy[bNorm].s1 : cv.brgy[bNorm].s2);
    var bMap = (stageRec && stageRec.b) || {};
    var assemblyCode = typeof PROFILE_CV_ASSEMBLY !== 'undefined' ? PROFILE_CV_ASSEMBLY[stage] : 'BA1';
    var assembly = model.rows[profileKey(b) + '|' + assemblyCode];
    var held = !!(model.trackerImported && assembly && assembly.encoded);

    var cells = bodies.map(function (body) {
      if (!loaded) {
        return { status: 'Not assessed', css: 'none', chairCss: 'none', memberCss: 'none', members: 0, chairs: 0, memberRole: 0, others: 0, noPosition: 0, reasons: [], held: held };
      }
      var rec = bMap[body.id];
      var status = rec ? (PUB_CV_CHAR[rec[0]] || 'Not encoded') : 'Not encoded';
      var members = rec ? (rec[1] || 0) : 0;
      var chairs = rec ? (rec[2] || 0) : 0;
      var memberRole = rec ? (rec[3] || 0) : 0;
      var reasons = (rec && rec[4]) || [];
      var css = status === 'Encoded' ? 'ok' : status === 'Needs fixing' ? 'review' : held ? 'due' : 'pending';
      var c = { status: status, css: css, members: members, chairs: chairs, memberRole: memberRole, others: Math.max(0, members - chairs), noPosition: Math.max(0, members - chairs - memberRole), reasons: reasons, held: held };
      if (typeof profileCvRoleCss === 'function') {
        c.chairCss = profileCvRoleCss(body, c, 'chair');
        c.memberCss = profileCvRoleCss(body, c, 'member');
      }
      return c;
    });

    return {
      name: b.barangay, key: profileKey(b), place: b, cells: cells,
      total: stageRec ? (stageRec.tot || 0) : 0,
      women: stageRec ? (stageRec.wom || 0) : 0,
      untagged: stageRec ? (stageRec.unt || 0) : 0,
      ok: cells.filter(function (c) { return c.css === 'ok'; }).length,
      due: cells.some(function (c) { return c.css === 'due'; }),
      review: cells.some(function (c) { return c.css === 'review'; }),
      missing: cells.some(function (c) { return c.css === 'due' || c.css === 'pending'; })
    };
  });
  return {
    stage: stage, bodies: bodies, lines: lines,
    municipal: { sfmc: new Array((cv && cv.sfmc) || 0) },
    loaded: loaded, published: true
  };
}

function pubSfmData(opts) {
  opts = opts || {};
  var meta = pubMeta();
  var snaps = pubSnapshots().filter(function (s) {
    if (opts.home && s.muniKey !== opts.home) return false;
    if (opts.province && s.province !== opts.province) return false;
    return true;
  });

  var scopeMunis = pubMunis().filter(function (m) {
    return (!opts.home || m.province + '|' + m.municipality === opts.home) && (!opts.province || m.province === opts.province);
  });

  var entries = [];
  var allLags = [];
  var checksCount = Object.create(null);
  var months = Object.create(null);
  var tallyMaps = Object.create(null);
  var byMuniGroups = [];
  var byBrgyGroups = [];
  var hasSex = false;
  var asOfDates = [];
  var intakes = [];
  var muniWithEntries = 0;
  var silent = [];
  var tot = { total: 0, resolved: 0, open: 0, overdue: 0, oldestOpen: 0, typeA: 0, typeB: 0, typeC: 0, rated: 0, satisfied: 0, act: 0, toFix: 0, review: 0, dated: 0 };

  snaps.forEach(function (snap) {
    var offSfm = snap.payload && snap.payload.official && snap.payload.official.sfm;
    var sfmSum = snap.payload && snap.payload.sfmSummary;
    if (!offSfm && !sfmSum) return;
    if (snap.latestPullDate) asOfDates.push(snap.latestPullDate);

    if (offSfm) {
      if (offSfm.asOf) asOfDates.push(offSfm.asOf);
      if (offSfm.first) intakes.push(offSfm.first);
      if (offSfm.last) intakes.push(offSfm.last);
      if (offSfm.hasSex) hasSex = true;
      var s = offSfm.summary || {};
      tot.total += s.total || 0;
      tot.resolved += s.resolved || 0;
      tot.open += s.open || 0;
      tot.overdue += s.overdue || 0;
      if ((s.oldestOpen || 0) > tot.oldestOpen) tot.oldestOpen = s.oldestOpen || 0;
      tot.typeA += s.typeA || 0;
      tot.typeB += s.typeB || 0;
      tot.typeC += s.typeC || 0;
      tot.rated += s.rated || 0;
      tot.satisfied += s.satisfied || 0;
      tot.act += s.act || 0;
      tot.toFix += s.toFix || 0;
      tot.review += s.review || 0;
      tot.dated += s.dated || 0;

      if (s.total > 0) muniWithEntries++;
      else silent.push(snap.municipality);

      if (Array.isArray(offSfm.lags)) allLags = allLags.concat(offSfm.lags);

      // Checks
      if (offSfm.checks) {
        Object.keys(offSfm.checks).forEach(function (cid) {
          if (!checksCount[cid]) checksCount[cid] = { count: 0, top: [] };
          checksCount[cid].count += offSfm.checks[cid] || 0;
          if (offSfm.checks[cid]) checksCount[cid].top.push([snap.municipality, offSfm.checks[cid]]);
        });
      }

      // Months
      if (offSfm.months) {
        Object.keys(offSfm.months).forEach(function (ym) {
          var pair = offSfm.months[ym];
          if (!months[ym]) months[ym] = [0, 0];
          months[ym][0] += pair[0] || 0;
          months[ym][1] += pair[1] || 0;
        });
      }

      // Field tallies
      if (offSfm.tallies) {
        Object.keys(offSfm.tallies).forEach(function (fld) {
          if (!tallyMaps[fld]) tallyMaps[fld] = Object.create(null);
          (offSfm.tallies[fld] || []).forEach(function (pair) {
            var val = pair[0] || '';
            tallyMaps[fld][val] = (tallyMaps[fld][val] || 0) + (pair[1] || 0);
          });
        });
      }

      // Municipality row for sfmGroups(data, 'municipality')
      var brgys = offSfm.barangays || [];
      var mNoDate = (offSfm.checks && ((offSfm.checks.no_date || 0) + (offSfm.checks.bad_date || 0))) || 0;
      var mDup = (offSfm.checks && offSfm.checks.duplicate) || 0;
      byMuniGroups.push({
        key: snap.muniKey, name: snap.municipality, province: snap.province, monitored: true,
        n: s.total || 0, open: s.open || 0, bc: (s.typeB || 0) + (s.typeC || 0),
        noDate: mNoDate, fix: s.toFix || 0, dup: mDup,
        lags: offSfm.lags || [],
        medianLag: typeof sfmMedian === 'function' ? sfmMedian(offSfm.lags || []) : null,
        latest: offSfm.last || '',
        barangayCount: brgys.filter(function (g) { return g.n > 0; }).length
      });

      // Barangay rows (when viewing 1 municipality)
      brgys.forEach(function (g) {
        byBrgyGroups.push({
          key: 'b:' + pubNorm(g.name), name: g.name, province: snap.province, monitored: true,
          n: g.n || 0, open: g.open || 0, bc: g.bc || 0, noDate: g.noDate || 0, fix: g.fix || 0, dup: g.dup || 0,
          lags: g.lags || [],
          medianLag: g.medianLag !== undefined ? g.medianLag : (typeof sfmMedian === 'function' ? sfmMedian(g.lags || []) : null),
          latest: g.latest || '', barangayCount: 0
        });
      });

      // PII-free Action items (Open & Type B/C Reference IDs only)
      (offSfm.actionItems || []).forEach(function (a) {
        entries.push({
          i: entries.length, row: 0, ref: a.ref || '',
          intake: a.intake || '', intakeRaw: a.intake || '',
          key: snap.muniKey, province: snap.province, municipality: snap.municipality,
          barangay: a.barangay || '', level: a.level || '',
          eodb: a.eodb || '', type: a.type || '', nature: a.nature || '',
          category: a.category || '', status: a.status || 'Open', open: !!a.open,
          addressed: a.addressed || '', addressedRaw: a.addressed || '',
          age: a.age, flags: a.flags || [],
          sev: (a.flags || []).indexOf('overdue') !== -1 || a.open ? 'act' : 'review',
          complainant: '', officer: '', encodedBy: '', narrative: '', resolution: '', dup: []
        });
      });
    } else if (sfmSum) {
      muniWithEntries++;
      tot.open += sfmSum.open || 0;
      tot.overdue += sfmSum.overdueEodb || 0;
      byMuniGroups.push({
        key: snap.muniKey, name: snap.municipality, province: snap.province, monitored: true,
        n: sfmSum.open || 0, open: sfmSum.open || 0, bc: 0, noDate: 0, fix: sfmSum.gaps || 0, dup: 0,
        lags: [], medianLag: null, latest: snap.latestPullDate || '', barangayCount: 0
      });
    }
  });

  asOfDates.sort();
  intakes.sort();
  var asOf = asOfDates[asOfDates.length - 1] || meta.latestPullDate || '';

  var checks = (typeof SFM_CHECKS !== 'undefined' ? SFM_CHECKS : []).map(function (c) {
    var hit = checksCount[c.id];
    return {
      id: c.id, sev: c.sev, short: c.short, label: c.label, why: c.why, todo: c.todo,
      count: hit ? hit.count : 0,
      top: hit ? hit.top.slice().sort(function (a, b) { return b[1] - a[1]; }).slice(0, 3) : []
    };
  });

  var pubTallies = Object.create(null);
  Object.keys(tallyMaps).forEach(function (fld) {
    pubTallies[fld] = Object.keys(tallyMaps[fld]).map(function (k) { return [k, tallyMaps[fld][k]]; })
      .sort(function (a, b) { return (a[0] === '') - (b[0] === '') || b[1] - a[1] || a[0].localeCompare(b[0]); });
  });

  tot.medianLag = typeof sfmMedian === 'function' ? sfmMedian(allLags) : null;
  tot.monitored = scopeMunis.length;
  tot.municipalities = muniWithEntries;
  tot.silent = silent;
  tot.first = intakes[0] || '';
  tot.last = intakes[intakes.length - 1] || '';

  byMuniGroups.sort(function (a, b) { return a.province.localeCompare(b.province) || a.name.localeCompare(b.name); });
  byBrgyGroups.sort(function (a, b) { return a.name.localeCompare(b.name); });

  return {
    entries: entries,
    all: tot.total,
    checks: checks,
    summary: tot,
    asOf: asOf,
    munis: scopeMunis,
    home: opts.home || '',
    province: opts.province || '',
    from: '',
    to: '',
    has: function (col) {
      if (col === 'Sex') return hasSex;
      return true;
    },
    published: true,
    pubTallies: pubTallies,
    pubMonths: months,
    pubGroups: opts.home ? byBrgyGroups : byMuniGroups
  };
}

// ===================================================================
// PERSISTENT OFFICIAL MODE BANNER & SWITCHER ACTIONS
// ===================================================================

function pubBuildShareUrl() {
  if (typeof window === 'undefined' || !window.location) return '';
  var base = window.location.origin + window.location.pathname;
  var params = new URLSearchParams();
  params.set('view', 'official');
  var page = (typeof STATE !== 'undefined' && STATE.page && STATE.page !== 'settings') ? STATE.page : 'profile';
  params.set('page', page);
  if (typeof STATE !== 'undefined' && STATE.stage && Number(STATE.stage) !== 1) {
    params.set('stage', String(STATE.stage));
  }
  if (typeof SYNC_STATE !== 'undefined' && SYNC_STATE.publishedCutoffOnly) {
    params.set('cutoff', '1');
  }
  if (page === 'profile' && typeof PROFILE_STATE !== 'undefined' && PROFILE_STATE.municipality) {
    params.set('muni', PROFILE_STATE.municipality);
  }
  return base + '?' + params.toString();
}

function pubRenderModeBar() {
  var bar = document.getElementById('pub-mode-bar');
  if (!bar) return;
  if (!isPublishedMode()) {
    bar.hidden = true;
    bar.innerHTML = '';
    return;
  }
  var meta = pubMeta();
  var loading = typeof SYNC_STATE !== 'undefined' && SYNC_STATE.monitoringLoading;
  var cutoff = typeof SYNC_STATE !== 'undefined' && !!SYNC_STATE.publishedCutoffOnly;
  var pendingTip = meta.pendingMunis.length
    ? 'Not yet published (' + meta.pendingMunis.length + '): ' + meta.pendingMunis.slice(0, 12).map(function (m) { return m.municipality; }).join(', ') + (meta.pendingMunis.length > 12 ? '…' : '')
    : 'All monitored municipalities published';

  bar.hidden = false;
  bar.innerHTML =
    '<div class="pub-mode-inner">' +
      '<div class="pub-mode-left">' +
        '<span class="bgv-flag ' + (cutoff ? 'bgv-flag-gold' : 'bgv-flag-navy') + '">' +
          (cutoff ? 'OFFICIAL CUT-OFF' : 'OFFICIAL · READ-ONLY') +
        '</span>' +
        '<span class="pub-mode-stat">' +
          (loading ? 'Loading latest snapshots…'
            : ('<strong>' + n(meta.count) + '</strong> / <strong>' + n(meta.totalBaseline) + '</strong> municipalities · As of <strong>' + esc(meta.asOfLabel) + '</strong>')) +
        '</span>' +
        (meta.pendingMunis.length && !loading ? '<span class="pub-mode-pending tiny" title="' + attr(pendingTip) + '">' + n(meta.pendingMunis.length) + ' pending</span>' : '') +
      '</div>' +
      '<div class="pub-mode-right">' +
        '<label class="pub-cutoff-toggle"><input type="checkbox" data-act="pub-cutoff"' + (cutoff ? ' checked' : '') + '> <span>Cut-offs only</span></label>' +
        '<span class="pub-bar-sep" aria-hidden="true"></span>' +
        '<button type="button" class="pub-bar-btn" data-act="pub-refresh"' + (loading ? ' disabled' : '') + ' title="Refresh published snapshots from cloud">' + icon('rotate-ccw') + ' <span>Refresh</span></button>' +
        '<button type="button" class="pub-bar-btn" data-act="pub-copy-link" title="Copy public read-only link for managers and reviewers">' + icon('copy') + ' <span>Copy link</span></button>' +
      '</div>' +
    '</div>';
  if (typeof refreshIcons === 'function') refreshIcons(bar);
}

registerActions('published.js', {
  owns: ['pub-'],
  click: function (act, v) {
    if (act === 'pub-mode') {
      if (typeof syncSetMode === 'function') syncSetMode(v === 'published' ? 'published' : 'local');
    } else if (act === 'pub-refresh') {
      if (typeof syncFetchMonitoring === 'function') {
        syncFetchMonitoring(true).then(function () {
          if (typeof toast === 'function') toast('Refreshed published monitoring data.');
        });
      }
      if (typeof STATE !== 'undefined' && STATE.page === 'trends' && typeof syncFetchTrends === 'function') {
        syncFetchTrends(STATE.stage || 1, typeof TRENDS_UI !== 'undefined' && TRENDS_UI.cutoffOnly, typeof TRENDS_UI !== 'undefined' ? TRENDS_UI.muni : '', true);
      }
    } else if (act === 'pub-cutoff-off') {
      if (typeof SYNC_STATE !== 'undefined') SYNC_STATE.publishedCutoffOnly = false;
      pubInvalidate();
      pubRenderModeBar();
      if (typeof setTabsEnabled === 'function') setTabsEnabled(true);
      if (typeof renderPage === 'function') renderPage();
    } else if (act === 'pub-copy-link') {
      var url = pubBuildShareUrl();
      if (url && typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () {
          if (typeof toast === 'function') toast('Copied official read-only dashboard link.');
        }).catch(function () {
          if (typeof toast === 'function') toast('Official URL: ' + url);
        });
      } else if (typeof toast === 'function') {
        toast('Official URL: ' + url);
      }
    }
  },
  change: function (act, v, el) {
    if (act === 'pub-cutoff') {
      if (typeof SYNC_STATE !== 'undefined') SYNC_STATE.publishedCutoffOnly = !!el.checked;
      pubInvalidate();
      pubRenderModeBar();
      if (typeof setTabsEnabled === 'function') setTabsEnabled(true);
      if (typeof updateTabBadges === 'function') updateTabBadges();
      if (typeof renderPage === 'function') renderPage();
    }
  }
});
