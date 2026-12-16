// ===================================================================
// PROFILE — the regional views: the RPMO municipality directory, the
// activity matrix and the swimlane.
// ===================================================================

// ---- Municipality directory (RPMO): a sortable table, one row per municipality.
var PROFILE_DIR = { search: '', sort: 'province', dir: 1, view: 'matrix', format: 'frac', order: 'rank', scope: 'all', mshow: 'all', msort: 'high', animate: true, viewLoaded: false };
var PROFILE_DIR_COLUMNS = [['name', 'Municipality'], ['province', 'Province'], ['barangays', 'Barangays'], ['progress', 'Fully complete'], ['encoded', 'Encoded'], ['attendees', 'With attendees'], ['movs', 'MOVs submitted'], ['quorum', 'HH quorum'], ['brest', 'BResT'], ['mrest', 'MResT'], ['backlog', 'Attendance due'], ['movDue', 'MOV due']];
function profileDirectoryRows() {
  var ix = profileIndex(), stage = PROFILE_STATE.stage;
  return ix.base.muniList.map(function (m) {
    var key = m.province + '|' + m.municipality, model = profileModel(key); if (!model) return null;
    var acts = profileStageActivities(model), mix = profileMixSum(acts.map(function (a) { return profileMix(model, a); }));
    var t = activityProgressSum(acts.map(function (a) { return a.tally; }));
    return { key: key, model: model, mix: mix, tally: t, kpi: profileKpis(model), backlog: acts.reduce(function (s, a) { return s + a.tally.backlog; }, 0),
      movDue: profileSequenceActivities(model).reduce(function (s, a) { return s + profileMovDue(a); }, 0), pct: mix.total ? mix.complete / mix.total : 0, stage: stage };
  }).filter(Boolean);
}
function profileDirKpiCells(k) {
  var q = k.quorums[0], dim = '<span class="muted">—</span>';
  function rate(v, good, warn) { return v === null ? dim : '<span class="' + (v >= good ? 'pok' : v >= warn ? 'pwarn' : 'pdue') + '">' + pctText(v) + '</span>'; }
  var ms = k.mrest && k.mrest.status;
  return '<td class="num">' + (k.assessed && q ? rate(q.rate, PROFILE_QUORUM, 0.5) : dim) + '</td><td class="num">' + (k.volunteersLoaded ? rate(k.brest.rate, 1, 0.5) : dim) + '</td>' +
    '<td class="num">' + (k.volunteersLoaded ? '<span class="' + (ms === 'complete' ? 'pok' : ms === 'incomplete' ? 'pwarn' : 'pdue') + '">' + esc(profileMrestLabel(k)) + '</span>' : dim) + '</td>';
}
function profileDirectorySort(rows, sort, dir) {
  function value(r) {
    return { name: r.model.municipality, province: r.model.province, barangays: r.model.barangays.length, progress: r.pct, encoded: r.tally.encoded / Math.max(1, r.tally.expected),
      attendees: r.tally.complete / Math.max(1, r.tally.expected), movs: r.tally.movSubmitted / Math.max(1, r.tally.movRequired), backlog: r.backlog, movDue: r.movDue,
      quorum: r.kpi.quorums[0] && r.kpi.quorums[0].rate !== null ? r.kpi.quorums[0].rate : -1, brest: r.kpi.brest.rate === null ? -1 : r.kpi.brest.rate,
      mrest: !r.kpi.mrest ? -1 : r.kpi.mrest.status === 'complete' ? (r.kpi.mrestVerified ? 3 : 2) : r.kpi.mrest.status === 'incomplete' ? 1 : 0 }[sort];
  }
  return rows.slice().sort(function (a, b) {
    var x = value(a), y = value(b), c = typeof x === 'string' ? x.localeCompare(y) : x - y;
    return c * dir || a.model.province.localeCompare(b.model.province) || a.model.municipality.localeCompare(b.model.municipality);
  });
}
function profileDirectoryHtml() {
  if (typeof isPublishedMode === 'function' && isPublishedMode() && typeof pubSnapshots === 'function' && !pubSnapshots().length && typeof pubEmptyNoticeHtml === 'function') {
    return pubEmptyNoticeHtml('Municipality Profile');
  }
  var stage = PROFILE_STATE.stage, q = normSearch(PROFILE_DIR.search), tracker = typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker;
  var all = profileDirectoryRows(), movs = all.length && all[0].model.movImported && movStageAssessed(stage);
  var rows = profileDirectorySort(all.filter(function (c) { return !q || normSearch(c.model.municipality + ' ' + c.model.province).indexOf(q) !== -1; }), PROFILE_DIR.sort, PROFILE_DIR.dir);
  function frac(v, t, assessed) { return assessed ? '<b>' + n(v) + '</b><span class="muted">/' + n(t) + '</span>' : '<span class="muted">—</span>'; }
  var head = '<tr>' + PROFILE_DIR_COLUMNS.map(function (c) {
    var sorted = PROFILE_DIR.sort === c[0];
    return '<th scope="col" aria-sort="' + (sorted ? (PROFILE_DIR.dir > 0 ? 'ascending' : 'descending') : 'none') + '"' + (['name', 'province', 'progress'].indexOf(c[0]) === -1 ? ' class="num"' : '') + '><button type="button" class="pdir-sort" data-act="profile-dir-sort" data-v="' + c[0] + '">' + esc(c[1]) + '<span aria-hidden="true">' + (sorted ? (PROFILE_DIR.dir > 0 ? ' ▲' : ' ▼') : '') + '</span></button></th>';
  }).join('') + '<th><span class="sr-only">Open</span></th></tr>';
  var body = rows.map(function (c) {
    var m = c.model, t = c.tally;
    return '<tr class="pdir-row" data-act="profile-open-muni" data-v="' + attr(c.key) + '"><th scope="row"><button type="button" class="profile-cell-button" data-act="profile-open-muni" data-v="' + attr(c.key) + '">' + esc(m.municipality) + '</button></th><td>' + esc(m.province) + '</td><td class="num">' + n(m.barangays.length) + '</td>' +
      '<td class="pdir-progress">' + (tracker ? '<span class="pdir-pct">' + profilePct(c.mix.complete, c.mix.total) + '</span>' : '') + profileStack(c.mix, { tracker: tracker, size: 'sm' }) + '</td>' +
      '<td class="num">' + frac(t.encoded, t.expected, tracker) + '</td><td class="num">' + frac(t.complete, t.expected, tracker) + '</td><td class="num" title="' + attr(movs ? 'Required MOV forms submitted; ' + n(t.movsReady) + ' of ' + n(t.expected) + ' activities have every required MOV' : '') + '">' + frac(t.movSubmitted, t.movRequired, movs) + '</td>' + profileDirKpiCells(c.kpi) +
      '<td class="num">' + (tracker ? (c.backlog ? '<span class="pdue">' + n(c.backlog) + '</span>' : '0') : '—') + '</td><td class="num">' + (tracker && movs ? (c.movDue ? '<span class="pdue">' + n(c.movDue) + '</span>' : '0') : '—') + '</td><td class="pseq-go">Open →</td></tr>';
  }).join('');
  var region = profileMixSum(all.map(function (c) { return c.mix; }));
  profileDirLoadView();
  var matrix = PROFILE_DIR.view === 'matrix', swimlane = PROFILE_DIR.view === 'swimlane';
  var tabs = [['matrix', 'Activity & MOV checklist', 'grid'], ['list', 'Municipalities', 'building-2'], ['swimlane', 'Activity swimlane', 'map-pin']].map(function (t) {
    var on = PROFILE_DIR.view === t[0];
    return '<button type="button" role="tab" class="sub-nav-btn' + (on ? ' active' : '') + '" id="profile-dir-tab-' + t[0] + '" data-act="profile-dir-view" data-v="' + t[0] + '" aria-selected="' + on + '" tabindex="' + (on ? '0' : '-1') + '">' + icon(t[2]) + '<span>' + esc(t[1]) + '</span></button>';
  }).join('');
  var actions = matrix ? '<div class="pdm-format" role="group" aria-label="Show values as">' +
      [['frac', 'x/y'], ['pct', '%']].map(function (f) { return '<button type="button" data-act="profile-dir-format" data-v="' + f[0] + '" aria-pressed="' + (PROFILE_DIR.format === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      profileButton('profile-dir-matrix-print', 'Print report') + profileButton('profile-dir-matrix-export', 'Export checklist') : swimlane ? '<div class="pdm-format" role="group" aria-label="Course">' +
      [['all', 'All stages'], ['stage', 'Stage ' + stage + ' only']].map(function (f) { return '<button type="button" data-act="profile-race-scope" data-v="' + f[0] + '" aria-pressed="' + ((PROFILE_DIR.scope === 'stage' ? 'stage' : 'all') === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      '<div class="pdm-format" role="group" aria-label="Lane order">' +
      [['rank', 'Leaders first'], ['province', 'By province']].map(function (f) { return '<button type="button" data-act="profile-race-order" data-v="' + f[0] + '" aria-pressed="' + ((PROFILE_DIR.order === 'province' ? 'province' : 'rank') === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      profileButton('profile-race-replay', 'Replay race') : '';
  // The tab row carries the search and the view's own controls, so the content starts right under it.
  var search = '<label class="field psearch"><span class="sr-only">Find municipality</span><input id="profile-dir-search" type="search" value="' + attr(PROFILE_DIR.search) + '" placeholder="Find municipality or province…" aria-label="Find municipality or province"></label>';
  return '<h1 class="sr-only">Municipality profiles, Stage ' + stage + ', ' + all.length + ' monitored municipalities</h1>' +
    '<div class="profile-controls profile-tabbar pdir-tabbar"><div class="sub-nav-tabs profile-home-tabs" role="tablist" aria-label="Municipality view">' + tabs + '</div><div class="row-actions">' + search + actions + '</div></div>' +
    (typeof lostRegionHtml === 'function' ? lostRegionHtml(stage) : '') +
    (!swimlane && !matrix ? '<div class="pdir-region"><span class="eyebrow">Region-wide progress · Stage ' + stage + ' · ' + all.length + ' municipalities</span>' + profileStack(region, { tracker: tracker, head: true }) + '</div>' : '') +
    (swimlane ? profileSwimlaneHtml(rows, all) : matrix ? profileDirMatrixHtml(rows.slice().sort(function (a, b) { return a.model.province.localeCompare(b.model.province) || a.model.municipality.localeCompare(b.model.municipality); }), all) :
      profileLegend(movs, region.cvs) + (rows.length ? '<div class="table-wrap pdir-wrap"><table class="grid pdir-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' : '<div class="msg info">No municipalities match “' + esc(PROFILE_DIR.search) + '”.</div>'));
}

// Actual End is the swimlane's conduct measure; attendance/MOV tallies elsewhere stay independent.
// The course is one stage's activities, or with 'all' every stage's in sequence.
function profileRaceActivities(model, stage) {
  return stage === 'all' ? model.activities.filter(function (a) { return !a.appraisal; }).sort(function (a, b) { return a.stage - b.stage; }) : profileStageActivities(model, stage);
}
function profileRaceScope() { return PROFILE_DIR.scope === 'stage' ? PROFILE_STATE.stage : 'all'; }
function profileSwimlaneData(model, stage) {
  var cells = profileRaceActivities(model, stage).map(function (a) {
    var expected = a.rows.filter(function (r) { return r.expected; });
    var completed = model.trackerImported ? expected.filter(function (r) { return r.attendance && trackerIsDate(r.attendance.dateEnd); }).length : 0;
    return { activity: a, target: expected.length, completed: completed,
      status: !expected.length ? 'na' : !model.trackerImported ? 'unassessed' : completed === expected.length ? 'complete' : completed ? 'partial' : 'none' };
  });
  var applicable = cells.filter(function (c) { return c.target > 0; });
  var first = applicable.filter(function (c) { return c.status !== 'complete'; })[0];
  return { cells: cells, current: model.trackerImported && first ? first.activity.code : '',
    status: !model.trackerImported ? 'unassessed' : !applicable.length ? 'na' : first ? 'active' : 'complete' };
}
function profileSwimmerIcon() {
  return '<svg class="psw-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="17" cy="6" r="2"/><path d="m4 12 5-5 5 4 3 2M9 7l3-4 3 1M2 17q2-2 4 0t4 0t4 0t4 0t4 0M2 21q2-2 4 0t4 0t4 0t4 0t4 0"/></svg>';
}
function profileOrdinal(v) { var t = v % 100; return v + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][v % 10] || 'th'); }
// Race position: the activities cleared before the first gap, plus the share of that activity's locations already
// completed. Later completions count toward the overall share, which only breaks ties.
function profileRaceStanding(data) {
  var cells = data.cells, done = 0, target = 0, at = cells.length, share = 0;
  cells.forEach(function (c, i) { done += c.completed; target += c.target; if (c.activity.code === data.current) { at = i; share = c.target ? c.completed / c.target : 0; } });
  var racing = data.status === 'active' || data.status === 'complete';
  return { racing: racing, at: at, share: share, position: racing ? at + share : -1, done: done, target: target, overall: target ? done / target : 0 };
}
/** Every lane with its standing; equal positions share a place and the next place follows without a gap (1, 2, 2, 3). */
function profileRaceField(rows, stage) {
  var field = rows.map(function (entry) { var data = profileSwimlaneData(entry.model, stage); return { entry: entry, data: data, standing: profileRaceStanding(data), rank: 0 }; });
  function gap(a, b) { return b.standing.position - a.standing.position || b.standing.overall - a.standing.overall; }
  var order = field.filter(function (f) { return f.standing.racing; }).sort(function (a, b) {
    return gap(a, b) || a.entry.model.province.localeCompare(b.entry.model.province) || a.entry.model.municipality.localeCompare(b.entry.model.municipality);
  });
  order.forEach(function (f, i) { f.rank = !i ? 1 : order[i - 1].rank + (Math.abs(gap(order[i - 1], f)) < 1e-9 ? 0 : 1); });
  return field;
}
/**
 * A short code for each municipality, unique across the list: initials for a name of several words (LN, GL), the
 * first three letters for a single word (BAC). Names that would share a code are told apart by their consonants
 * (TBY, TBJ) or by their last word (SMI, SMO); the same name in two provinces takes its province's initial.
 */
function profileMuniCodes(models) {
  function options(m) {
    var words = String(m.municipality).replace(/[^A-Za-zÀ-ɏ ]+/g, ' ').trim().split(/\s+/).filter(Boolean), one = words.join(''), list = [];
    if (!one) return ['?'];
    if (words.length > 1) {
      var last = words[words.length - 1];
      list.push(words.map(function (w) { return w.charAt(0); }).join('').slice(0, 3), words[0].charAt(0) + last.slice(0, 2), words[0].slice(0, 2) + last.charAt(0));
    } else {
      list.push(one.slice(0, 3), (one.charAt(0) + one.slice(1).replace(/[aeiou]/gi, '')).slice(0, 3), one.slice(0, 2) + one.slice(-1));
    }
    var province = String(m.province).replace(/[^A-Za-zÀ-ɏ ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    list.push(one.slice(0, 2) + (province[0] || '').charAt(0), one.charAt(0) + province.map(function (w) { return w.charAt(0); }).join(''));
    return list.map(function (c) { return c.toUpperCase(); }).filter(function (c, i, a) { return a.indexOf(c) === i; });
  }
  var items = models.map(function (m) { return { key: m.key, options: options(m), level: 0 }; }), moved = true;
  while (moved) {
    moved = false;
    var taken = {};
    items.forEach(function (it) { var c = it.options[it.level]; (taken[c] = taken[c] || []).push(it); });
    Object.keys(taken).forEach(function (c) {
      if (taken[c].length < 2) return;
      taken[c].forEach(function (it) { if (it.level < it.options.length - 1) { it.level++; moved = true; } });
    });
  }
  // Nothing left to tell two names apart: number them.
  var codes = {}, seen = {};
  items.forEach(function (it) { var c = it.options[it.level]; seen[c] = (seen[c] || 0) + 1; codes[it.key] = seen[c] > 1 ? c + seen[c] : c; });
  return codes;
}
// "Where the field is": the conduct of the activities at a glance. A marker for every municipality, carrying its
// initials, stacked over the activity it is conducting now (the first not yet completed in all of its locations).
// It sits above the Activity & MOV checklist, which adds the outputs (MOVs) to the same activities.
function profileFieldHtml(rows, all) {
  if (!(typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker) || !rows.length) return '';
  var scope = profileRaceScope(), whole = scope === 'all', acts = profileRaceActivities(rows[0].model, scope);
  if (!acts.length) return '';
  var done = whole ? 'All stages complete' : 'Stage complete', everyone = all && all.length ? all : rows;
  var legs = [], legStart = {}; acts.forEach(function (a, i) { var last = legs[legs.length - 1]; if (last && last.stage === a.stage) last.count++; else { legs.push({ stage: a.stage, count: 1 }); if (i) legStart[a.code] = true; } });
  // Initials and places are decided against every monitored municipality, so a search never changes them.
  var codes = profileMuniCodes(everyone.map(function (r) { return r.model; })), shown = {}; rows.forEach(function (r) { shown[r.key] = true; });
  var racers = profileRaceField(everyone, scope).filter(function (f) { return shown[f.entry.key] && f.standing.racing; }).sort(function (a, b) { return a.rank - b.rank || a.entry.model.municipality.localeCompare(b.entry.model.municipality); });
  if (!racers.length) return '';
  var buckets = acts.map(function () { return []; }), home = [];
  racers.forEach(function (f) { (f.data.status === 'complete' ? home : buckets[f.standing.at]).push(f); });
  var most = Math.max.apply(null, buckets.map(function (b) { return b.length; }));
  var dots = function (list) {
    return list.map(function (f) {
      var m = f.entry.model, label = m.municipality + ', ' + m.province + ' · ' + profileOrdinal(f.rank) + ' place · show its row in the checklist';
      return '<button type="button" class="psw-dot' + (f.rank < 4 ? ' psw-rank-' + f.rank : '') + '" data-act="profile-race-focus" data-v="' + attr(m.key) + '" title="' + attr(label) + '" aria-label="' + attr(label) + '">' + esc(codes[m.key]) + '</button>';
    }).join('');
  };
  var strip = acts.map(function (a, i) {
    var list = buckets[i];
    return '<div class="psw-field-col' + (legStart[a.code] ? ' psw-leg-start' : '') + (most > 1 && list.length === most ? ' psw-busiest' : '') + '" title="' + attr('Activity ' + a.seq + ' · ' + a.label + ' · ' + list.length + ' here') + '"><div class="psw-dots">' + dots(list) + '</div><b>' + (list.length || '') + '</b><span>' + esc(a.seq) + '</span><em>' + esc(a.label) + '</em></div>';
  }).join('') + '<div class="psw-field-col psw-field-fin" title="' + attr(done + ' · ' + home.length) + '"><div class="psw-dots">' + dots(home) + '</div><b>' + (home.length || '') + '</b><span>Finish</span><em>' + done + '</em></div>';
  var legRow = whole && legs.length > 1 ? legs.map(function (l, i) { return '<span class="psw-field-leg' + (i ? ' psw-leg-start' : '') + '" style="grid-column:span ' + l.count + '">Stage ' + esc(l.stage) + '</span>'; }).join('') + '<span class="psw-field-leg psw-field-leg-fin"></span>' : '';
  var provinces = [], byProvince = {};
  everyone.slice().sort(function (a, b) { return a.model.province.localeCompare(b.model.province) || a.model.municipality.localeCompare(b.model.municipality); }).forEach(function (r) {
    if (!byProvince[r.model.province]) { byProvince[r.model.province] = []; provinces.push(r.model.province); }
    byProvince[r.model.province].push('<span><b>' + esc(codes[r.key]) + '</b> ' + esc(r.model.municipality) + '</span>');
  });
  var key = '<details class="pdm-help psw-key"><summary>Key to the initials</summary><dl>' + provinces.map(function (p) { return '<div><dt>' + esc(p) + '</dt><dd>' + byProvince[p].join('') + '</dd></div>'; }).join('') + '</dl></details>';
  var stage = PROFILE_STATE.stage;
  return '<section class="psw-fieldcard" aria-label="Where the field is"><div class="psw-fieldcard-head"><div><h2>Where the field is <small>Conduct of the CRIP activities</small></h2>' +
    '<p class="tiny muted">Each marker is a municipality, placed over the activity it is conducting now: the first one not yet completed in all of its locations. Gold, silver and bronze mark the three places in front. Select a marker to find its row in the checklist.</p></div>' +
    '<div class="pdm-format" role="group" aria-label="Course">' + [['all', 'All stages'], ['stage', 'Stage ' + stage + ' only']].map(function (f) { return '<button type="button" data-act="profile-race-scope" data-v="' + f[0] + '" aria-pressed="' + ((whole ? 'all' : 'stage') === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div></div>' +
    '<div class="psw-field-scroll"><div class="psw-field" style="--n:' + acts.length + '">' + strip + legRow + '</div></div>' + key + '</section>';
}
function profileSwimlaneHtml(rows, all) {
  if (isMunicipalUser()) return '';
  var scope = profileRaceScope(), whole = scope === 'all';
  var intro = '<section class="psw-section" aria-label="Activity swimlane">';
  var help = '<details class="pdm-help"><summary>How the race works</summary><p class="tiny muted">' + (whole ? 'Every municipality swims its own lane through every stage, from the first Stage 1 activity to the last of the final stage.' : 'Every municipality swims its own lane through Stage ' + PROFILE_STATE.stage + '.') + ' The swimmer is in the first unfinished activity, moved along by the share of its locations already completed. A location is completed when its Activity Tracker record has a valid Actual End date. Later completions remain visible. Select a checkpoint to open that activity.</p></details>';
  var legend = '<div class="psw-legend" aria-label="Swimlane legend"><span class="psw-complete">✓ Completed</span><span class="psw-partial">◐ Partially completed</span><span class="psw-none">○ No completion recorded</span><span>' + profileSwimmerIcon() + ' Current position and place</span></div>';
  if (!rows.length) return intro + legend + '<div class="msg info">No municipalities match “' + esc(PROFILE_DIR.search) + '”.</div></section>';
  var acts = profileRaceActivities(rows[0].model, scope);
  if (!acts.length) return intro + legend + '<div class="msg info">No activities are configured for this stage.</div></section>';
  var done = whole ? 'All stages complete' : 'Stage complete';
  // The first activity of each later stage starts a new leg of the course.
  var legs = [], legStart = {}; acts.forEach(function (a, i) { var last = legs[legs.length - 1]; if (last && last.stage === a.stage) last.count++; else { legs.push({ stage: a.stage, count: 1 }); if (i) legStart[a.code] = true; } });
  // Places are decided against every monitored municipality, so a search never changes anyone's place.
  var shown = {}; rows.forEach(function (r) { shown[r.key] = true; });
  var field = profileRaceField(all && all.length ? all : rows, scope).filter(function (f) { return shown[f.entry.key]; });
  var byRank = PROFILE_DIR.order !== 'province';
  field.sort(function (a, b) {
    var place = byRank ? (a.rank || 1e9) - (b.rank || 1e9) : 0;
    return place || a.entry.model.province.localeCompare(b.entry.model.province) || a.entry.model.municipality.localeCompare(b.entry.model.municipality);
  });
  var count = { finished: 0, swimming: 0, blocks: 0, out: 0 };
  field.forEach(function (f) { count[f.data.status === 'complete' ? 'finished' : !f.standing.racing ? 'out' : f.standing.done ? 'swimming' : 'blocks']++; });
  var leader = field.filter(function (f) { return f.rank; }).sort(function (a, b) { return a.rank - b.rank; })[0];
  var trackerOn = typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker;
  var summary = !trackerOn ? '' : '<div class="psw-summary" aria-label="Race summary"><span><b>' + n(count.finished) + '</b> finished</span><span><b>' + n(count.swimming) + '</b> swimming</span><span><b>' + n(count.blocks) + '</b> on the blocks</span>' +
    (count.out ? '<span><b>' + n(count.out) + '</b> not in the race</span>' : '') + (leader ? '<span class="psw-lead">In front: <b>' + esc(leader.entry.model.municipality) + '</b></span>' : '') + '</div>';
  // Race board: the three leaders. "Where the field is" sits above the Activity & MOV checklist (profileFieldHtml).
  var racers = field.filter(function (f) { return f.standing.racing; }).sort(function (a, b) { return a.rank - b.rank; }), board = '';
  if (trackerOn && racers.length) {
    var podium = racers.slice(0, 3).map(function (f) {
      var m = f.entry.model, st = f.standing, cur = f.data.cells[st.at];
      var where = f.data.status === 'complete' ? done : 'Activity ' + esc(cur.activity.seq) + ' · ' + esc(cur.activity.label) + ' · ' + cur.completed + '/' + cur.target;
      return '<li><span class="psw-rank psw-rank-' + f.rank + '">' + f.rank + '</span><div>' + profileButton('profile-open-muni', m.municipality, m.key) +
        '<span class="psw-note">' + esc(m.province) + ' · ' + where + '</span><span class="psw-meter" aria-hidden="true"><i style="width:' + Math.round(st.position / acts.length * 100) + '%"></i></span></div></li>';
    }).join('');
    board = '<div class="psw-board psw-board-solo"><div class="psw-board-part"><h3>Leaders</h3><ol class="psw-podium">' + podium + '</ol></div></div>';
  }
  var head = '<div class="psw-head"><div class="psw-name">Municipality</div><div class="psw-track">' +
    (whole ? legs.map(function (l, i) { return '<span class="psw-leg' + (i ? ' psw-leg-start' : '') + '" style="grid-column:span ' + l.count + '">Stage ' + esc(l.stage) + '</span>'; }).join('') + '<span class="psw-leg psw-fin"></span>' : '') +
    acts.map(function (a) {
      return '<span' + (legStart[a.code] ? ' class="psw-leg-start"' : '') + '><span class="psw-seq">Activity ' + esc(a.seq) + '</span>' + esc(a.label) + '</span>';
    }).join('') + '<span class="psw-fin"><span class="psw-seq">Finish</span>' + done + '</span></div></div>';
  var animate = PROFILE_DIR.animate !== false; PROFILE_DIR.animate = false;
  var province = null, body = field.map(function (f, index) {
    var m = f.entry.model, data = f.data, st = f.standing, group = '';
    if (!byRank && province !== m.province) { province = m.province; group = '<div class="psw-province"><span>' + esc(province) + '</span></div>'; }
    var place = f.rank ? profileOrdinal(f.rank) : '';
    var note = data.status === 'unassessed' ? 'Not assessed' : data.status === 'na' ? 'No applicable activities' : data.status === 'complete' ? done : n(st.done) + '/' + n(st.target) + ' · ' + profilePct(st.done, st.target);
    var cells = data.cells.map(function (c) {
      var current = data.current === c.activity.code;
      var label = { na: '— No target', unassessed: '— Not assessed', complete: '✓ Completed', partial: '◐ Partially completed', none: '○ No completion recorded' }[c.status];
      var tally = c.target && m.trackerImported ? c.completed + '/' + c.target : '';
      var full = m.municipality + ', ' + m.province + ' · ' + (whole ? 'Stage ' + c.activity.stage + ' · ' : '') + c.activity.label + ' · ' + label + (tally ? ' · ' + tally + (c.activity.level === 'Municipal' ? ' municipality completed' : ' barangays completed') : '') + (current ? ' · First unfinished activity' + (place ? ' · ' + place + ' place' : '') : '');
      return '<button type="button" class="psw-cell psw-' + c.status + (current ? ' psw-current' : '') + (legStart[c.activity.code] ? ' psw-leg-start' : '') + '" data-act="profile-dir-cell" data-v="' + attr(m.key) + '" data-code="' + attr(c.activity.code) + '" title="' + attr(full) + '" aria-label="' + attr(full) + '"' + (current ? ' aria-current="step"' : '') + '>' +
        '<span class="psw-state" aria-hidden="true">' + label.charAt(0) + '</span>' + (tally ? '<span class="psw-count">' + tally + '</span>' : '') + '</button>';
    }).join('');
    var finish = data.status === 'complete' ? '<button type="button" class="psw-finished-marker" data-act="profile-dir-cell" data-v="' + attr(m.key) + '" data-code="' + attr(data.cells.filter(function (c) { return c.target; }).slice(-1)[0].activity.code) + '" aria-label="' + attr(m.municipality + ', ' + m.province + ' · ' + done + ' · Open last applicable activity') + '">✓ Finished</button>' : '';
    var swimmer = st.racing ? '<span class="psw-wake" aria-hidden="true"></span><span class="psw-swimmer" aria-hidden="true"><span class="psw-marker">' + profileSwimmerIcon() + '<strong>' + place + '</strong></span></span>' : '';
    return group + '<div class="psw-lane psw-is-' + data.status + '" role="listitem" data-key="' + attr(m.key) + '" style="--i:' + Math.min(index, 24) + '">' +
      '<div class="psw-name">' + (f.rank ? '<span class="psw-rank' + (f.rank < 4 ? ' psw-rank-' + f.rank : '') + '" title="' + place + ' place">' + f.rank + '</span>' : '<span class="psw-rank" aria-hidden="true">—</span>') +
      '<div>' + profileButton('profile-open-muni', m.municipality, m.key) + '<span class="psw-note">' + (byRank ? esc(m.province) + ' · ' : '') + note + '</span></div></div>' +
      '<div class="psw-track' + (data.status === 'complete' ? ' psw-done' : '') + '" style="--at:' + (st.racing ? st.at : 0) + ';--f:' + (Math.round(st.share * 1000) / 1000) + '">' + cells + '<div class="psw-fin' + (data.status === 'complete' ? ' psw-complete' : '') + '">' + finish + '</div>' + swimmer + '</div></div>';
  }).join('');
  return intro + summary + board + legend + (!(typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker) ? '<div class="msg info">Import Activity Tracker to assess conduct dates and position the municipalities.</div>' : '') +
    '<div class="psw-wrap" role="region" tabindex="0" aria-label="' + (whole ? 'All stages' : 'Stage ' + PROFILE_STATE.stage) + ' municipality activity swimlane, ' + (byRank ? 'leaders first' : 'grouped by province') + '; scroll to view more activities">' +
    '<div class="psw-race' + (animate ? ' psw-go' : '') + (acts.length > 10 ? ' psw-long' : '') + '" style="--n:' + acts.length + '">' + head + '<div role="list" aria-label="Lanes">' + body + '</div></div></div>' + help + '</section>';
}

// ---- Municipal Activity & MOV checklist: the manager's overview. Municipalities are rows; each activity is a
// column group of Encoded, With attendees and MOVs (required MOV forms submitted), shown as x/y or as a percentage.
function profileDirLoadView() {
  if (PROFILE_DIR.viewLoaded) return;
  PROFILE_DIR.viewLoaded = true;
  var saved = (prefs().profileDirectory) || {};
  // The checklist opens first unless the user previously selected another directory view.
  PROFILE_DIR.view = ['list', 'swimlane'].indexOf(saved.view) !== -1 ? saved.view : 'matrix';
  PROFILE_DIR.format = saved.format === 'pct' ? 'pct' : 'frac';
  PROFILE_DIR.order = saved.order === 'province' ? 'province' : 'rank';
  PROFILE_DIR.scope = saved.scope === 'stage' ? 'stage' : 'all';
  PROFILE_DIR.mshow = saved.mshow === 'behind' ? 'behind' : 'all';
  PROFILE_DIR.msort = profileDirMatrixOrder(saved.checklistOrder);
}
function profileDirSaveView() { var p = prefs(); p.profileDirectory = { view: PROFILE_DIR.view, format: PROFILE_DIR.format, order: PROFILE_DIR.order, scope: PROFILE_DIR.scope, mshow: PROFILE_DIR.mshow, checklistOrder: profileDirMatrixOrder(PROFILE_DIR.msort) }; savePrefs(p); }
/** The checklist's row order: highest Overall first unless another order was chosen. */
function profileDirMatrixOrder(value) { return value === 'low' || value === 'province' ? value : 'high'; }
var PROFILE_DIR_OVERALL = '__overall';
/** The column groups: Overall (one combined percentage), then each activity of the stage in sequence with the measures it has. */
function profileDirMatrixColumns(models) {
  var model = models[0]; if (!model) return [];
  var stage = PROFILE_STATE.stage, acts = profileStageActivities(model, stage);
  if (!acts.length) return [];
  // [key, full label, short header label]
  // withCv: true for Overall (one CV part), or the activity code whose team groups become columns.
  function measures(withMovs, withCv) {
    // Activity checks first (encoding, attendees, the volunteer teams the activity forms), then the MOVs.
    return [['encoded', 'Encoded', 'Enc'], ['attendees', 'With attendees', 'Att']]
      .concat(withCv === true ? [['cv', 'Volunteer teams encoded', 'CV']] : withCv && PROFILE_CV_GROUPS[withCv] ? PROFILE_CV_GROUPS[withCv].map(function (g) { return [g.key, g.label, g.short]; }) : [])
      .concat(withMovs ? [['movs', 'MOVs', 'MOV']] : []);
  }
  var overall = { act: { code: PROFILE_DIR_OVERALL, label: 'Overall', seq: 'Stage ' + stage, level: '', overall: true, requirements: [] },
    measures: [['overall', 'Overall', '%'], ['complete', 'Fully complete', 'Done']], parts: measures(acts.some(function (a) { return a.requirements.length; }), acts.some(function (a) { return PROFILE_CV_OUTPUT[a.code]; })) };
  return [overall].concat(acts.map(function (a) { return { act: a, measures: measures(a.requirements.length > 0, PROFILE_CV_OUTPUT[a.code] ? a.code : false) }; }));
}
// ---- Community volunteer outputs: the teams an activity produces, encoded in KCIS.
// MResT at the MResT Organizational Meeting (one per municipality); BResT and SFMSC at the 1st BA; the CSPMC and
// its sub-committees at the 2nd BA (one of each per barangay where the assembly is expected).
var PROFILE_CV_OUTPUT = { MREST: 'mrest', BA1: 1, BA2: 2 };
function profileCvLoaded() { return typeof pubHas === 'function' ? pubHas('volunteers') : !!LOADED.volunteers; }
/**
 * A team counts once it has members encoded in KCIS, whether or not it meets its composition rules (Chairperson,
 * minimum members, MResT composition): those depend on the LGU and community, not on the encoding team.
 */
function profileCvEncoded(status) { return status === 'Encoded' || status === 'Needs fixing'; }
function profileCvOutput(model, code) {
  if (model && model.published && typeof pubProfileCvOutput === 'function') return pubProfileCvOutput(model, code);
  var kind = PROFILE_CV_OUTPUT[code]; if (!kind) return null;
  var assessed = profileCvLoaded(), out = { v: 0, t: 0, assessed: assessed, teams: [] };
  if (kind === 'mrest') {
    var m = null;
    try { m = assessed && typeof mrestStatusOf === 'function' ? mrestStatusOf(model.province, model.municipality) : null; } catch (e) { m = null; }
    out.t = 1; out.v = m && (m.status === 'complete' || m.status === 'incomplete') ? 1 : 0;
    out.teams.push({ place: model.municipality + ' (municipal)', body: 'MResT', status: !assessed ? 'Not assessed' : m && m.status === 'complete' ? 'Encoded' : m && m.status === 'incomplete' ? 'Needs fixing' : 'Not encoded',
      reasons: m && m.gaps ? m.gaps : [] });
    return out;
  }
  var bodies = profileCvBodies(kind);
  var ppl = assessed ? profileCvPeople(model) : { barangays: {} };
  model.barangays.forEach(function (b) {
    var row = model.rows[profileKey(b) + '|' + code]; if (!row || !row.expected) return;
    var p = ppl.barangays[profileKey(b)] || { all: [], untagged: 0, byBody: {} };
    bodies.forEach(function (body) {
      var c = assessed ? profileCvCell(model, b, body, p, kind) : { status: 'Not assessed', reasons: [] };
      out.t++; if (profileCvEncoded(c.status)) out.v++;
      out.teams.push({ place: b.barangay, key: profileKey(b), body: body.short, status: c.status, reasons: c.reasons || [], members: c.members || 0 });
    });
  });
  return out;
}
/**
 * The volunteer-team measures each activity shows: the MResT and the 1st BA's BResT and SFMSC each get their own,
 * the 2nd BA's CSPMC and sub-committees one together. bodies null = every team the activity forms.
 */
var PROFILE_CV_GROUPS = {
  MREST: [{ key: 'cv:MResT', short: 'MResT', label: 'MResT encoded', bodies: ['MResT'] }],
  BA1: [{ key: 'cv:BResT', short: 'BResT', label: 'BResT encoded', bodies: ['BResT'] }, { key: 'cv:SFMSC', short: 'SFMSC', label: 'SFMSC encoded', bodies: ['SFMSC'] }],
  BA2: [{ key: 'cv', short: 'CV', label: 'CSPMC and sub-committees encoded', bodies: null }]
};
function profileIsCvKey(k) { return k === 'cv' || String(k).indexOf('cv:') === 0; }
/** A group's count among an activity's teams, optionally for one place (a barangay key, or the municipality). */
function profileCvGroupCount(out, group, placeKey) {
  var x = { v: 0, t: 0, assessed: !!(out && out.assessed), members: 0, teams: [] };
  if (!out) return x;
  out.teams.forEach(function (tm) {
    if (group.bodies && group.bodies.indexOf(tm.body) === -1) return;
    if (placeKey !== undefined && tm.key !== undefined && tm.key !== placeKey) return;
    x.t++; x.teams.push(tm); x.members += tm.members || 0; if (profileCvEncoded(tm.status)) x.v++;
  });
  return x;
}
/** One activity's figures, or all of the stage's activities added up: { encoded, attendees, movs, cv } as { v, t, assessed }. */
function profileDirMatrixParts(model, code) {
  var tracker = !!model.trackerImported, movs = !!model.movImported && movStageAssessed(PROFILE_STATE.stage), t, hasMovs;
  if (code === PROFILE_DIR_OVERALL) {
    var acts = profileStageActivities(model, PROFILE_STATE.stage);
    t = activityProgressSum(acts.map(function (a) { return a.tally; }));
    hasMovs = acts.some(function (a) { return a.requirements.length; });
  } else {
    var a = model.byCode[code]; t = a ? a.tally : null; hasMovs = !!(a && a.requirements.length);
  }
  if (!t) return null;
  var cvCodes = code === PROFILE_DIR_OVERALL ? acts.map(function (a) { return a.code; }) : [code], cv = { v: 0, t: 0, assessed: false };
  var groups = {};
  cvCodes.forEach(function (c) {
    var o = profileCvOutput(model, c); if (!o) return;
    cv.v += o.v; cv.t += o.t; cv.assessed = cv.assessed || o.assessed;
    if (code !== PROFILE_DIR_OVERALL) (PROFILE_CV_GROUPS[c] || []).forEach(function (g) { var x = profileCvGroupCount(o, g); groups[g.key] = { v: x.v, t: x.t, assessed: x.assessed }; });
  });
  var out = { encoded: { v: t.encoded, t: t.expected, assessed: tracker }, attendees: { v: t.complete, t: t.expected, assessed: tracker }, cv: cv,
    movs: { v: t.movSubmitted || 0, t: t.movRequired || 0, assessed: movs && hasMovs } };
  Object.keys(groups).forEach(function (k) { if (k !== 'cv') out[k] = groups[k]; });
  return out;
}
/**
 * Overall: the Encoded, With attendees and MOVs rates averaged with equal weight, so the many MOV forms do not
 * outweigh the two attendance measures. Only measures that are assessed and have a target take part.
 */
function profileDirCombine(parts, keys) {
  var used = keys.map(function (k) { return parts && parts[k]; }).filter(function (x) { return x && x.assessed && x.t; });
  if (!used.length) return { rate: null, assessed: false, parts: parts, keys: keys };
  return { rate: used.reduce(function (s, x) { return s + x.v / x.t; }, 0) / used.length, assessed: true, parts: parts, keys: keys, used: used.length };
}
/**
 * Fully complete: activity targets where everything is done at once — encoded, with attendees, every required
 * MOV attached and (for MREST, BA1, BA2 once the Volunteer List is imported) every required volunteer team
 * encoded in KCIS, matching PEA Clearance. All-or-nothing per target, so it means the same thing for every
 * municipality and can be ranked. Overall beside it is an average of rates, which gives partial credit and
 * averages a different number of measures where a municipality has no MOV or volunteer target. The two are not
 * interchangeable.
 */
function profileDirStrict(model) {
  var acts = profileStageActivities(model, PROFILE_STATE.stage);
  var mix = profileMixSum(acts.map(function (a) { return profileMix(model, a); }));
  return { v: mix.complete, t: mix.total, assessed: !!model.trackerImported };
}
function profileDirMatrixValues(model, code) {
  var parts = profileDirMatrixParts(model, code); if (!parts) return null;
  if (code !== PROFILE_DIR_OVERALL) return parts;
  var keys = ['encoded', 'attendees'].concat(parts.movs.assessed ? ['movs'] : []).concat(parts.cv.assessed && parts.cv.t ? ['cv'] : []);
  return { overall: profileDirCombine(parts, keys), complete: profileDirStrict(model) };
}
/** Overall's cells are set apart, with a heavier divider after its last column. */
function profileDirOverallCss(col, i) { return col.act.overall ? ' pdm-overall' + (i === col.measures.length - 1 ? ' pdm-overall-end' : '') : ''; }
function profileDirMatrixText(x, format) {
  if (!x || !x.assessed) return '—';
  if (x.rate !== undefined) return profilePctInt(x.rate) + '%';   // Overall is always a percentage
  if (!x.t) return format === 'pct' ? 'N/A' : '0/0';
  return format === 'pct' ? profilePctInt(x.v / x.t) + '%' : n(x.v) + '/' + n(x.t);
}
/** Fully complete reads as a figure, not a drill-down: the segmented bar on the municipality's page is its breakdown. */
function profileDirStrictCount(x) {
  if (!x || !x.assessed) return 'not assessed';
  if (!x.t) return 'no target for this stage';
  return n(x.v) + ' of ' + n(x.t) + ' activity targets complete';
}
function profileDirStrictTitle(x) {
  var c = profileDirStrictCount(x);
  return x && x.assessed && x.t ? c + ' (' + profilePctInt(x.v / x.t) + '%)' : c;
}
function profileDirStrictCell(x, who, format, cls) {
  var t = who + ' · Fully complete: ' + profileDirStrictTitle(x);
  return '<td class="pdm-cell pdm-strict ' + profileDirMatrixCss(x) + (cls || '') + '" title="' + attr(t) + '" aria-label="' + attr(t) + '">' + profileDirMatrixText(x, format) + '</td>';
}
function profileDirMatrixCss(x) {
  if (!x || !x.assessed) return 'pdm-na';
  var r = x.rate !== undefined ? x.rate : (x.t ? x.v / x.t : null);
  if (r === null) return 'pdm-na';
  return r >= 1 - 1e-9 ? 'pdm-ok' : r >= 0.5 ? 'pdm-mid' : 'pdm-low';
}
/** "Encoded 100% · With attendees 58% · MOVs 19%" behind an Overall figure. */
function profileDirOverallTitle(x) {
  if (!x || !x.assessed) return 'not assessed';
  var labels = { encoded: 'Encoded', attendees: 'With attendees', movs: 'MOVs', cv: 'Volunteer teams' };
  return profilePctInt(x.rate) + '%, the average of ' + x.keys.filter(function (k) { var p = x.parts[k]; return p && p.assessed && p.t; }).map(function (k) {
    var p = x.parts[k]; return labels[k] + ' ' + profilePctInt(p.v / p.t) + '% (' + n(p.v) + ' of ' + n(p.t) + ')';
  }).join(', ');
}
/** One summary tile: a rate with its counts and a meter, coloured like the cells below it. */
var PROFILE_DIR_STRICT_NOTE = 'Activity targets where everything is done: encoded, with attendees, every required MOV attached and (once the Volunteer List is imported) required volunteer teams encoded (MResT, BResT, SFMSC, CSPMC & sub-committees) — the same rule as PEA Clearance, so this is the figure to compare.';
var PROFILE_DIR_NAMES = { encoded: 'Encoded', attendees: 'With attendees', movs: 'MOVs submitted', cv: 'Volunteer teams encoded' };
var PROFILE_DIR_NOUN = { encoded: 'activity targets', attendees: 'activity targets', movs: 'required MOV forms', cv: 'required volunteer teams' };
/** "Average of Encoded, With attendees and MOVs submitted": what an Overall figure is made of. */
function profileDirAvgNote(x) {
  var labels = PROFILE_DIR_NAMES;
  var used = x && x.keys ? x.keys.filter(function (k) { var p = x.parts[k]; return p && p.assessed && p.t; }).map(function (k) { return labels[k]; }) : [];
  return used.length ? 'Average of ' + (used.length > 1 ? used.slice(0, -1).join(', ') + ' and ' + used[used.length - 1] : used[0]) : '';
}
var PROFILE_DIR_TILE_NAMES = { encoded: 'Encoded', attendees: 'With attendees', movs: 'MOVs', cv: 'Volunteer teams' };
var PROFILE_DIR_TILE_NOUN = { encoded: 'targets', attendees: 'targets', movs: 'forms', cv: 'teams' };
function profileDirTile(label, x, note, main, tip) {
  var assessed = x && x.assessed && (x.rate !== undefined ? x.rate !== null : x.t > 0), rate = !assessed ? 0 : x.rate !== undefined ? x.rate : x.v / x.t;
  var titleAttr = tip ? ' title="' + attr(tip) + '"' : '';
  return '<div class="pdm-tile' + (main ? ' pdm-tile-main' : '') + ' ' + profileDirMatrixCss(assessed ? x : null) + '"' + titleAttr + '><span class="pdm-tile-label">' + esc(label) + '</span>' +
    '<strong>' + (assessed ? profilePctInt(rate) + '%' : '—') + '</strong>' +
    '<small>' + (assessed ? note : 'Not assessed') + '</small>' +
    '<span class="pdm-meter" aria-hidden="true"><i style="width:' + profilePctInt(rate) + '%"></i></span></div>';
}
/**
 * The checklist's figures, worked out once for the screen and the printed report: columns, each municipality's
 * values, the totals, and the rows shown (Below 100% filter and order applied).
 */
function profileDirMatrixModel(rows, all) {
  var cols = profileDirMatrixColumns(all.map(function (c) { return c.model; }));
  if (!cols.length || !rows.length) return { cols: cols, empty: true };
  var tracker = typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker, movs = all[0].model.movImported && movStageAssessed(PROFILE_STATE.stage);
  // Without a MOV import the MOV columns would be a third of the table saying nothing, so they are left out; so are
  // the CV columns without a Volunteer List.
  var cvs = profileCvLoaded();
  cols = cols.map(function (c) { return c.act.overall ? c : { act: c.act, measures: c.measures.filter(function (m) { return (m[0] !== 'movs' || movs) && (!profileIsCvKey(m[0]) || cvs); }) }; });
  var hasMovCols = cols.some(function (c) { return c.measures.some(function (m) { return m[0] === 'movs'; }); });
  var hasCvCols = cols.some(function (c) { return c.measures.some(function (m) { return profileIsCvKey(m[0]); }); });
  // Every municipality's figures are worked out once, then summed for the tiles and again for the rows shown.
  var lines = rows.map(function (c) {
    var vals = {}; cols.forEach(function (col) { vals[col.act.code] = profileDirMatrixValues(c.model, col.act.code); });
    var o = vals[PROFILE_DIR_OVERALL] && vals[PROFILE_DIR_OVERALL].overall;
    var k = vals[PROFILE_DIR_OVERALL] && vals[PROFILE_DIR_OVERALL].complete;
    // Ranked on Fully complete, not on Overall: Overall gives partial credit and averages a different number of
    // measures per municipality, so ordering by it would put two unlike figures in one list.
    return { c: c, vals: vals, overall: o, complete: k, rate: k && k.assessed && k.t ? k.v / k.t : null,
      orate: o && o.assessed ? o.rate : -1 };
  });
  // Totals add counts and targets, so each percentage is the region's own rate, not an average of municipal rates.
  // Overall's region figure combines the region's own Encoded, With attendees and MOVs rates the same way.
  function sum(list) {
    var totals = {};
    function add(k, x) { if (x && x.assessed) { totals[k] = totals[k] || { v: 0, t: 0, assessed: true }; totals[k].v += x.v; totals[k].t += x.t; } }
    list.forEach(function (l) {
      cols.forEach(function (col) {
        if (col.act.overall) {
          if (l.overall) l.overall.keys.forEach(function (k) { add(PROFILE_DIR_OVERALL + '|' + k, l.overall.parts[k]); });
          add(PROFILE_DIR_OVERALL + '|complete', l.complete);
        }
        else col.measures.forEach(function (ms) { add(col.act.code + '|' + ms[0], l.vals[col.act.code] && l.vals[col.act.code][ms[0]]); });
      });
    });
    return totals;
  }
  function overallOf(totals) {
    var keys = cols[0].parts.map(function (p) { return p[0]; }), parts = {};
    keys.forEach(function (k) { parts[k] = totals[PROFILE_DIR_OVERALL + '|' + k]; });
    return profileDirCombine(parts, keys.filter(function (k) { return parts[k]; }));
  }
  var region = sum(lines);
  var behind = lines.filter(function (l) { return l.rate !== null && l.rate < 1 - 1e-9; }), full = lines.filter(function (l) { return l.rate !== null && l.rate >= 1 - 1e-9; }).length;
  var show = PROFILE_DIR.mshow === 'behind' ? 'behind' : 'all', sort = profileDirMatrixOrder(PROFILE_DIR.msort), ranked = sort !== 'province';
  var shown = show === 'behind' ? behind : lines;
  // Ranked either way, a municipality that is not assessed stays at the bottom.
  if (ranked) shown = shown.slice().sort(function (a, b) {
    if ((a.rate === null) !== (b.rate === null)) return a.rate === null ? 1 : -1;
    // Many municipalities sit at nothing fully complete early in a stage; Overall separates them without
    // deciding the order, so the list still reads from furthest ahead to furthest behind.
    return (sort === 'low' ? a.rate - b.rate : b.rate - a.rate) ||
      (sort === 'low' ? a.orate - b.orate : b.orate - a.orate) ||
      a.c.model.municipality.localeCompare(b.c.model.municipality);
  });
  var totals = shown === lines ? region : sum(shown);
  return { cols: cols, tracker: tracker, movs: movs, cvs: cvs, hasMovCols: hasMovCols, hasCvCols: hasCvCols, lines: lines, whole: rows.length === all.length, region: region, regionOverall: overallOf(region),
    behind: behind, full: full, show: show, sort: sort, ranked: ranked, shown: shown, totals: totals, totalsOverall: overallOf(totals),
    regionComplete: region[PROFILE_DIR_OVERALL + '|complete'], totalsComplete: totals[PROFILE_DIR_OVERALL + '|complete'], allCount: all.length };
}
function profileDirMatrixHtml(rows, all) {
  var format = PROFILE_DIR.format, mx = profileDirMatrixModel(rows, all), cols = mx.cols;
  if (!cols.length) return '<div class="msg info">No activities are configured for this stage.</div>';
  if (!rows.length) return '<div class="msg info">No municipalities match “' + esc(PROFILE_DIR.search) + '”.</div>';
  var tracker = mx.tracker, movs = mx.movs, hasMovCols = mx.hasMovCols;
  // Overall is a single column, so its heading spans both header rows like the Municipality heading.
  var head1 = '<tr><th scope="col" rowspan="2" class="pdm-name">Municipality</th>' + cols.map(function (c) {
    if (c.act.overall) return '<th scope="col" rowspan="2" class="pdm-act pdm-overall pdm-first" title="' + attr('Average of ' + c.parts.map(function (p) { return p[1]; }).join(', ') + ' across all Stage ' + PROFILE_STATE.stage + ' activities') + '"><span class="pdm-seq">' + esc(c.act.seq) + '</span><span class="pdm-label">Overall</span></th>' +
      '<th scope="col" rowspan="2" class="pdm-act pdm-overall pdm-overall-end" title="' + attr(PROFILE_DIR_STRICT_NOTE) + '"><span class="pdm-seq">Strict</span><span class="pdm-label">Fully complete</span></th>';
    return '<th scope="colgroup" colspan="' + c.measures.length + '" class="pdm-act" title="' + attr(c.act.label) + '"><span class="pdm-seq">Activity ' + esc(c.act.seq) + (c.act.level === 'Municipal' ? ' · Municipal' : '') + '</span><span class="pdm-label">' + esc(c.act.label) + '</span></th>';
  }).join('') + '</tr>';
  var head2 = '<tr>' + cols.filter(function (c) { return !c.act.overall; }).map(function (c) { return c.measures.map(function (m, i) { return '<th scope="col" class="pdm-measure' + (i === 0 ? ' pdm-first' : '') + '" title="' + attr(m[1]) + '"><abbr title="' + attr(m[1]) + '" aria-label="' + attr(m[1]) + '">' + esc(m[2]) + '</abbr></th>'; }).join(''); }).join('') + '</tr>';
  var lines = mx.lines, whole = mx.whole, region = mx.region, regionOverall = mx.regionOverall, behind = mx.behind, full = mx.full;
  var tNames = PROFILE_DIR_TILE_NAMES, tNoun = PROFILE_DIR_TILE_NOUN;
  var strictNote = mx.regionComplete && mx.regionComplete.assessed && mx.regionComplete.t
    ? n(mx.regionComplete.v) + ' / ' + n(mx.regionComplete.t) + ' · ' + n(full) + '/' + n(lines.length) + ' at 100%'
    : profileDirStrictCount(mx.regionComplete);
  var strictTip = profileDirStrictCount(mx.regionComplete) + ' · ' + n(full) + ' of ' + n(lines.length) + ' municipalities at 100%. ' + PROFILE_DIR_STRICT_NOTE;
  var avgCount = regionOverall && regionOverall.used ? regionOverall.used : 0;
  var avgShort = avgCount ? 'Avg. of ' + avgCount + ' measure' + (avgCount === 1 ? '' : 's') : '';
  var summary = '<div class="pdm-summary" aria-label="' + (whole ? 'Region' : 'Shown municipalities') + ' summary, Stage ' + PROFILE_STATE.stage + '">' +
    profileDirTile('Fully complete', mx.regionComplete, strictNote, true, strictTip) +
    profileDirTile('Overall avg', regionOverall, avgShort, false, profileDirAvgNote(regionOverall)) +
    cols[0].parts.filter(function (p) { return (p[0] !== 'movs' || movs) && (p[0] !== 'cv' || mx.cvs); }).map(function (p) {
      var x = region[PROFILE_DIR_OVERALL + '|' + p[0]];
      var shortNote = x ? n(x.v) + ' / ' + n(x.t) + ' ' + tNoun[p[0]] : '';
      var fullTip = x ? PROFILE_DIR_NAMES[p[0]] + ': ' + n(x.v) + ' of ' + n(x.t) + ' ' + PROFILE_DIR_NOUN[p[0]] : '';
      return profileDirTile(tNames[p[0]], x, shortNote, false, fullTip);
    }).join('') + '</div>';
  var show = mx.show, sort = mx.sort, ranked = mx.ranked;
  function seg(label, act, options, current) {
    return '<div class="pdm-format" role="group" aria-label="' + label + '">' + options.map(function (o) { return '<button type="button" data-act="' + act + '" data-v="' + o[0] + '" aria-pressed="' + (current === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>';
  }
  var toolbar = '<div class="pdm-toolbar"><div class="pmap-legend pdm-legend" aria-label="Checklist legend"><span><i class="pdm-swatch pdm-ok"></i>100%</span><span><i class="pdm-swatch pdm-mid"></i>50–99%</span><span><i class="pdm-swatch pdm-low"></i>Below 50%</span><span><i class="pdm-swatch pdm-na"></i>Not assessed or no target</span></div>' +
    '<div class="pdm-tools">' + seg('Show municipalities', 'profile-dir-matrix-show', [['all', 'All <b>' + n(lines.length) + '</b>'], ['behind', 'Below 100% <b>' + n(behind.length) + '</b>']], show) +
    seg('Order', 'profile-dir-matrix-sort', [['high', 'Most complete first'], ['low', 'Least complete first'], ['province', 'By province']], sort) + '</div></div>';
  var shown = mx.shown;
  var perProvince = {}; shown.forEach(function (l) { perProvince[l.c.model.province] = (perProvince[l.c.model.province] || 0) + 1; });
  var province = null, span = 1 + cols.reduce(function (t, c) { return t + c.measures.length; }, 0);
  var body = shown.map(function (l) {
    var c = l.c, m = c.model, out = '';
    if (sort === 'province' && m.province !== province) { province = m.province; out += '<tr class="pdm-prov"><th scope="rowgroup" colspan="' + span + '"><span>' + esc(province) + ' <small>' + n(perProvince[province]) + '</small></span></th></tr>'; }
    out += '<tr data-key="' + attr(c.key) + '"><th scope="row" class="pdm-name"><button type="button" class="profile-cell-button" data-act="profile-open-muni" data-v="' + attr(c.key) + '">' + esc(m.municipality) + '</button>' + (ranked ? '<span class="pdm-sub">' + esc(m.province) + '</span>' : '') + '</th>' + cols.map(function (col) {
      var vals = l.vals[col.act.code];
      if (col.act.overall) {
        var o = l.overall, ot = m.municipality + ' · Overall: ' + profileDirOverallTitle(o);
        return '<td class="pdm-cell ' + profileDirMatrixCss(o) + ' pdm-first' + profileDirOverallCss(col, 0) + '"><button type="button" data-act="profile-dir-cell" data-v="' + attr(c.key) + '" data-code="" title="' + attr(ot) + '" aria-label="' + attr(ot) + '">' + profileDirMatrixText(o, format) + (l.rate !== null ? '<i class="pdm-bar" aria-hidden="true"><b style="width:' + profilePctInt(l.rate) + '%"></b></i>' : '') + '</button></td>' +
          profileDirStrictCell(l.complete, m.municipality, format, profileDirOverallCss(col, 1));
      }
      return col.measures.map(function (ms, i) {
        var x = vals && vals[ms[0]];
        var title = m.municipality + ' · ' + col.act.label + ' · ' + ms[1] + ': ' + (x && x.assessed ? n(x.v) + ' of ' + n(x.t) + (ms[0] === 'movs' ? ' required MOV forms' : profileIsCvKey(ms[0]) ? ' required volunteer teams encoded' : '') : 'not assessed');
        return '<td class="pdm-cell ' + profileDirMatrixCss(x) + (i === 0 ? ' pdm-first' : '') + '"><button type="button" data-act="profile-dir-cell" data-v="' + attr(c.key) + '" data-code="' + attr(col.act.code) + '" title="' + attr(title) + '" aria-label="' + attr(title) + '">' + profileDirMatrixText(x, format) + '</button></td>';
      }).join('');
    }).join('') + '</tr>';
    return out;
  }).join('');
  var totals = mx.totals;
  var foot = '<tr class="pdm-total"><th scope="row" class="pdm-name">' + (shown.length === all.length ? 'Region total' : 'Total shown') + '</th>' + cols.map(function (col) {
    if (col.act.overall) {
      var o = mx.totalsOverall;
      return '<td class="pdm-cell ' + profileDirMatrixCss(o) + ' pdm-first' + profileDirOverallCss(col, 0) + '" title="' + attr('Overall: ' + profileDirOverallTitle(o)) + '">' + profileDirMatrixText(o, format) + '</td>' +
        profileDirStrictCell(mx.totalsComplete, mx.shown.length === mx.allCount ? 'Region total' : 'Total shown', format, profileDirOverallCss(col, 1));
    }
    return col.measures.map(function (ms, i) { var x = totals[col.act.code + '|' + ms[0]]; return '<td class="pdm-cell ' + profileDirMatrixCss(x) + (i === 0 ? ' pdm-first' : '') + '">' + profileDirMatrixText(x, format) + '</td>'; }).join('');
  }).join('') + '</tr>';
  var notes = (!tracker ? '<div class="msg info">Import Activity Tracker to assess encoding and attendance.</div>' : '') +
    (movStageAssessed(PROFILE_STATE.stage) && !movs ? '<div class="msg warn">Import KCIS MOV attachments to assess MOV submission. The MOV columns appear once they are imported.</div>' : '');
  var help = '<details class="pdm-help"><summary>How these figures are counted</summary><p class="tiny muted"><b>Enc</b> Encoded and <b>Att</b> With attendees count against each activity\'s target (barangays, or the municipality for municipal activities).' + (hasMovCols ? ' <b>MOV</b> counts the required MOV forms submitted.' : '') + (mx.hasCvCols ? ' <b>MResT</b> (activity 1), <b>BResT</b> and <b>SFMSC</b> (1st BA, one each per barangay) and <b>CV</b> (2nd BA: the CSPMC and its sub-committees per barangay) count the volunteer teams that have members encoded in KCIS; composition rules are not applied here.' : '') +
    ' <b>Fully complete</b> counts an activity target only when it is encoded, has attendees, has every required MOV attached' + (mx.hasCvCols ? ' and has all required volunteer teams encoded in KCIS (the same rule as PEA Clearance)' : '') + '. <b>Overall</b> is one percentage per municipality: the average of its Encoded, With attendees, MOVs and CV rates across all of the stage\'s activities (hover it for the parts). Totals add counts and targets, so a total is the region\'s own rate. Click a figure to open that activity in the municipality profile.</p></details>';
  var title = '<h2 class="pdm-title">Activity &amp; MOV checklist <small>Stage ' + PROFILE_STATE.stage + ' · Conduct, MOVs &amp; volunteer teams</small></h2>';
  return notes + profileFieldHtml(rows, all) + title + summary + toolbar +
    (shown.length ? '<div class="table-wrap pdm-wrap"><table class="grid pdm-table' + (ranked ? ' pdm-ranked' : '') + '"><thead>' + head1 + head2 + '</thead><tbody>' + body + '</tbody><tfoot>' + foot + '</tfoot></table></div>' :
      '<div class="msg info">Every municipality shown is at 100%.</div>') + help;
}
