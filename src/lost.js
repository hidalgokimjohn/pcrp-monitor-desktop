// ===================================================================
// LOST SINCE THE LAST PULL — what was in KCIS at an earlier pull and is
// gone from the newer export: an activity no longer encoded, attendees
// removed, an MOV form no longer attached, a volunteer team with no
// members left.
//
// At every "Show findings" the app keeps one compact record per pull date
// in this browser: for each activity target, whether it was encoded and
// had attendees, which MOV forms were attached and which volunteer teams
// were encoded. Places and form names only, never the people. The newest
// record is compared with the latest one from an earlier pull date.
// ===================================================================

var LOST_KEEP = 3;   // pull dates kept: the one on screen and two before it
var LOST = { pulls: [], loaded: null, cache: null };

/** The kinds of loss, in the order a row lists them. */
var LOST_KINDS = {
  encoding: 'Activity no longer encoded',
  attendees: 'Attendees no longer encoded',
  mov: 'MOVs no longer attached',
  team: 'Volunteer teams no longer encoded'
};

/** Teams of one activity row that are encoded (members in KCIS), as profileRowCvMissing finds the missing ones. */
function lostRowTeams(cvOut, activity, r) {
  if (!cvOut || !cvOut.assessed || typeof profileCvEncoded !== 'function') return [];
  var municipal = (activity && activity.level === 'Municipal') || !(r.place && r.place.barangay);
  var key = typeof profileKey === 'function' ? profileKey(r.place) : '';
  return cvOut.teams.filter(function (t) {
    return (t.key === undefined ? municipal : !municipal && t.key === key) && profileCvEncoded(t.status);
  }).map(function (t) { return t.body; });
}

/**
 * One municipality as it stands: per activity target ('CODE|Barangay', '' for municipal), [encoded, attendees]
 * and, when there are any, the attached MOV form names and the encoded teams.
 */
function lostFingerprint(model) {
  var out = { acts: {}, t: {} };
  (model.activities || []).forEach(function (a) {
    if (a.appraisal) return;
    out.acts[a.code] = [a.seq, a.label, a.stage || 1];
    var cvOut = typeof profileActivityCv === 'function' ? profileActivityCv(model, a) : null;
    (a.rows || []).forEach(function (r) {
      if (!r.expected) return;
      var forms = model.movImported && r.group ? (r.group.requirements || []).filter(function (q) { return q.status === 'Submitted'; }).map(function (q) { return q.name; }) : [];
      var teams = lostRowTeams(cvOut, a, r);
      var e = [r.encoded ? 1 : 0, r.withAttendees ? 1 : 0];
      out.t[a.code + '|' + (r.place && r.place.barangay || '')] = forms.length || teams.length ? e.concat([forms, teams]) : e;
    });
  });
  return out;
}

/** The record of the pull on screen, for every municipality in scope. Null in published mode or before findings. */
function lostSnapshot() {
  if (typeof STATE === 'undefined' || !STATE.computed) return null;
  if (typeof isPublishedMode === 'function' && isPublishedMode()) return null;
  if (typeof profileIndex !== 'function' || typeof profileModel !== 'function') return null;
  var munis = {}, flags = { tracker: false, movs: false, cvs: typeof profileCvLoaded === 'function' && profileCvLoaded() };
  profileIndex().base.muniList.forEach(function (m) {
    var key = m.province + '|' + m.municipality, model = profileModel(key);
    if (!model) return;
    if (model.trackerImported) flags.tracker = true;
    if (model.movImported) flags.movs = true;
    munis[key] = lostFingerprint(model);
  });
  return { pullDate: typeof pullDate === 'function' ? pullDate() : today(), dataStamp: (typeof SAVED !== 'undefined' && SAVED.dataStamp) || '', savedAt: new Date().toISOString(), flags: flags, munis: munis };
}

/** Adds the record of this pull: it replaces one with the same pull date, and only LOST_KEEP dates are kept. */
function lostAddPull(pulls, snap) {
  var kept = (pulls || []).filter(function (p) { return p.pullDate !== snap.pullDate; }).concat([snap]);
  kept.sort(function (a, b) { return a.pullDate < b.pullDate ? -1 : a.pullDate > b.pullDate ? 1 : 0; });
  return kept.slice(-LOST_KEEP);
}

/** The pull on screen and the latest one from an earlier date, or null when there is nothing to compare with. */
function lostPair(pulls, onScreen) {
  var list = pulls || [], cur = list.filter(function (p) { return p.pullDate === onScreen; })[0];
  if (!cur) return null;
  var prev = list.filter(function (p) { return p.pullDate < onScreen; }).pop();
  return prev ? { prev: prev, cur: cur } : null;
}

/**
 * Everything one municipality had at the earlier pull that the newer one no longer has. A target that is no longer
 * expected is not a loss. MOVs and teams are compared only when both pulls had those exports.
 */
function lostCompare(prevFp, curFp, flags) {
  var items = [];
  if (!prevFp || !curFp) return items;
  Object.keys(prevFp.t).forEach(function (k) {
    var p = prevFp.t[k], c = curFp.t[k];
    if (!c) return;
    var bar = k.indexOf('|'), code = k.slice(0, bar), place = k.slice(bar + 1);
    var act = curFp.acts[code] || prevFp.acts[code] || [code, code, 1];
    var base = { code: code, seq: act[0], label: act[1], stage: act[2], place: place };
    if (flags.tracker) {
      if (p[0] && !c[0]) items.push(Object.assign({ kind: 'encoding', what: [] }, base));
      else if (p[1] && !c[1]) items.push(Object.assign({ kind: 'attendees', what: [] }, base));
    }
    var gone = function (a, b) { return (a || []).filter(function (x) { return (b || []).indexOf(x) === -1; }); };
    if (flags.movs) {
      var forms = gone(p[2], c[2]);
      if (forms.length) items.push(Object.assign({ kind: 'mov', what: forms }, base));
    }
    if (flags.cvs) {
      var teams = gone(p[3], c[3]);
      if (teams.length) items.push(Object.assign({ kind: 'team', what: teams }, base));
    }
  });
  return items.sort(function (a, b) {
    return (a.stage - b.stage) || String(a.seq).localeCompare(String(b.seq), undefined, { numeric: true }) || a.place.localeCompare(b.place);
  });
}

/** What each municipality lost between the two pulls, worked out once per pull on screen. */
function lostReport() {
  var onScreen = typeof pullDate === 'function' ? pullDate() : '';
  var pair = lostPair(LOST.pulls, onScreen);
  if (!pair) return null;
  var key = pair.prev.pullDate + '>' + pair.cur.pullDate + '>' + pair.cur.savedAt;
  if (LOST.cache && LOST.cache.key === key) return LOST.cache.report;
  var flags = { tracker: pair.prev.flags.tracker && pair.cur.flags.tracker, movs: pair.prev.flags.movs && pair.cur.flags.movs, cvs: pair.prev.flags.cvs && pair.cur.flags.cvs };
  var byMuni = {};
  Object.keys(pair.cur.munis).forEach(function (k) {
    if (!pair.prev.munis[k]) return;
    var items = lostCompare(pair.prev.munis[k], pair.cur.munis[k], flags);
    if (items.length) byMuni[k] = items;
  });
  var report = { prevDate: pair.prev.pullDate, curDate: pair.cur.pullDate, flags: flags, byMuni: byMuni };
  LOST.cache = { key: key, report: report };
  return report;
}
function lostItemsFor(muniKey, stage) {
  var r = lostReport(), items = r && r.byMuni[muniKey] || [];
  return stage ? items.filter(function (it) { return it.stage === stage; }) : items;
}

/** Brings back the records kept in this browser. Every caller waits on the same promise. */
function lostLoad() {
  if (LOST.loaded) return LOST.loaded;
  LOST.loaded = (typeof savedGet === 'function' ? savedGet('pulls') : Promise.resolve(null)).then(function (v) {
    LOST.pulls = Array.isArray(v) ? v : [];
  }).catch(function () { LOST.pulls = []; });
  return LOST.loaded;
}
/** Called when findings are ready: keep this pull's record, then redraw what shows the comparison. */
function lostRecordPull() {
  return lostLoad().then(function () {
    var snap = lostSnapshot(); if (!snap) return;
    LOST.pulls = lostAddPull(LOST.pulls, snap);
    LOST.cache = null;
    if (typeof savedPut === 'function') savedPut('pulls', LOST.pulls).catch(function () {});
    if (typeof STATE !== 'undefined' && STATE.page === 'profile' && typeof renderMunicipalityProfile === 'function') renderMunicipalityProfile();
  });
}

// ---------------- On screen ----------------

function lostItemText(it) {
  return LOST_KINDS[it.kind] + (it.what.length ? ': ' + it.what.join('; ') : '');
}
function lostPlace(it, model) { return it.place || (model ? model.municipality : '') + ' (municipal)'; }

/** The municipality page: a card listing what was lost in this stage, folded when there is nothing. */
function lostMuniHtml(model) {
  if (!model || model.published) return '';
  var r = lostReport(); if (!r) return '';
  var stage = typeof PROFILE_STATE !== 'undefined' ? PROFILE_STATE.stage : 1;
  var all = r.byMuni[model.key] || [], items = all.filter(function (it) { return it.stage === stage; }), others = all.length - items.length;
  var span = 'since the ' + esc(r.prevDate) + ' pull';
  if (!items.length) {
    return '<p class="tiny muted lost-none">' + icon('check') + ' Nothing lost ' + span + ' in Stage ' + stage + (others ? '; ' + n(others) + ' item' + (others === 1 ? '' : 's') + ' lost in other stages' : '') + '.</p>';
  }
  var rows = items.map(function (it) {
    return '<tr><td>' + esc(lostPlace(it, model)) + '</td><td class="num">' + esc(it.seq) + '</td><td>' + esc(it.label) + '</td><td class="lost-what lost-' + it.kind + '">' + esc(lostItemText(it)) + '</td></tr>';
  }).join('');
  return '<details class="card lost-card" id="lost-card"' + (items.length <= 8 ? ' open' : '') + '><summary><h2>Lost ' + span + '</h2><span class="pill bad">' + n(items.length) + '</span>' +
    '<span class="tiny muted">In KCIS on ' + esc(r.prevDate) + ', gone from the ' + esc(r.curDate) + ' export' + (others ? ' · ' + n(others) + ' more in other stages' : '') + '</span></summary>' +
    '<p class="tiny muted">Check each in KCIS: a file deleted by mistake, a record unencoded, or attendees removed. ' + lostScopeNote(r) + '</p>' +
    '<div class="table-wrap"><table class="grid lost-table"><thead><tr><th>Barangay</th><th class="num">Seq</th><th>Activity</th><th>What was lost</th></tr></thead><tbody>' + rows + '</tbody></table></div></details>';
}
/** Says which comparisons were left out because an export was missing from one of the two pulls. */
function lostScopeNote(r) {
  var off = [];
  if (!r.flags.movs) off.push('MOVs');
  if (!r.flags.cvs) off.push('volunteer teams');
  return off.length ? 'Not compared: ' + off.join(' and ') + ', since that export was not in both pulls.' : '';
}

/** The region views: one line naming each municipality that lost something in this stage. */
function lostRegionHtml(stage) {
  var r = lostReport(); if (!r) return '';
  var list = Object.keys(r.byMuni).map(function (k) {
    var items = r.byMuni[k].filter(function (it) { return it.stage === stage; });
    return { key: k, name: k.split('|')[1] || k, count: items.length };
  }).filter(function (x) { return x.count; }).sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name); });
  if (!list.length) return '<p class="tiny muted lost-none">' + icon('check') + ' Nothing lost since the ' + esc(r.prevDate) + ' pull in Stage ' + stage + '.</p>';
  var total = list.reduce(function (s, x) { return s + x.count; }, 0);
  return '<div class="msg warn lost-region" role="status"><div><strong>' + n(total) + ' item' + (total === 1 ? '' : 's') + ' lost since the ' + esc(r.prevDate) + ' pull</strong> in ' + n(list.length) + ' municipalit' + (list.length === 1 ? 'y' : 'ies') +
    ': in KCIS then, gone from the ' + esc(r.curDate) + ' export. Open one to see what.</div>' +
    '<div class="lost-region-list">' + list.map(function (x) {
      return '<button type="button" class="pchip" data-act="profile-open-muni" data-v="' + attr(x.key) + '">' + esc(x.name) + ' <b>' + n(x.count) + '</b></button>';
    }).join('') + '<button type="button" class="btn ghost btn-sm" data-act="lost-csv">' + icon('download') + ' <span>Export CSV</span></button></div></div>';
}
function lostCsvRows() {
  var r = lostReport(); if (!r) return [];
  var head = ['Province', 'Municipality', 'Barangay', 'Stage', 'Seq', 'Activity', 'What was lost', 'Detail', 'In KCIS on', 'Gone from the export of'];
  var rows = [];
  Object.keys(r.byMuni).sort().forEach(function (k) {
    var parts = k.split('|');
    r.byMuni[k].forEach(function (it) {
      rows.push([parts[0], parts[1], it.place || '(municipal)', it.stage, it.seq, it.label, LOST_KINDS[it.kind], it.what.join('; '), r.prevDate, r.curDate]);
    });
  });
  return [head].concat(rows);
}

registerActions('lost.js', {
  owns: ['lost-'],
  click: function (act) {
    if (act === 'lost-csv') {
      var r = lostReport(); if (!r) return;
      downloadCsv('PCRP_lost_since_' + r.prevDate + '_' + stamp() + '.csv', csvOf(lostCsvRows()));
    }
  }
});
