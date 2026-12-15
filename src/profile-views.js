// ===================================================================
// PROFILE — one municipality: the barangay list and its filters, the
// operational summaries, the compact header and the barangay profile.
// ===================================================================

// ---- Barangay list filters: a search box and quick-filter chips over the same filter fields.
var PROFILE_QUICK = [['', 'All', {}], ['missing', 'Not encoded', { encoding: 'missing' }], ['zero', 'No attendees', { attendance: 'zero' }], ['backlog', 'Attendance due', { backlog: 'due' }],
  ['below', 'Below 70% quorum', { quorum: 'below' }], ['nohh', 'No household counts', { quorum: 'missing' }],
  ['nocv', 'Volunteer teams missing', { cv: 'missing' }],
  ['incomplete', 'MOVs incomplete', { mov: 'incomplete' }], ['movdue', 'MOV due', { mov: 'due' }], ['additional', 'Outside target', { scope: 'additional' }]];
var PROFILE_QUICK_FIELDS = ['encoding', 'attendance', 'mov', 'cv', 'scope', 'backlog', 'quorum'];
function profileQuickActive(f) {
  var hit = PROFILE_QUICK.filter(function (q) { return PROFILE_QUICK_FIELDS.every(function (k) { return (f[k] || '') === (q[2][k] || ''); }); })[0];
  return hit ? hit[0] : null;
}
function profileApplyQuick(f, key) {
  var q = PROFILE_QUICK.filter(function (x) { return x[0] === key; })[0] || PROFILE_QUICK[0];
  if (profileQuickActive(f) === key) q = PROFILE_QUICK[0];
  PROFILE_QUICK_FIELDS.forEach(function (k) { f[k] = q[2][k] || ''; });
  return f;
}
function profileFiltersHtml(model, activity, f) {
  var active = profileQuickActive(f), movs = model.movImported && activity.requirements.length, cvs = !!profileActivityCv(model, activity);
  var chips = PROFILE_QUICK.filter(function (q) {
    if (q[2].quorum) return model.trackerImported && activity.households;
    if (q[2].cv) return cvs;
    if (q[2].mov) return movs && (q[0] !== 'movdue' || model.trackerImported);
    if (q[2].encoding || q[2].attendance || q[2].backlog) return model.trackerImported;
    if (q[2].scope) return activity.rows.some(function (r) { return !r.expected; });
    return true;
  });
  return '<div class="pfilters"><label class="field psearch"><span>Find barangay</span><input id="profile-search" type="search" value="' + attr(f.search) + '" placeholder="Search barangay…"></label>' +
    '<div class="pchips" role="group" aria-label="Quick filters">' + chips.map(function (q) { return profileChip('profile-quick', q[0], q[1], profileFilterRows(model, activity, Object.assign({ search: f.search }, q[2])).length, active === q[0]); }).join('') + '</div>' +
    '<label class="field"><span>Sort</span><select data-profile-filter="sort">' + [['name', 'Barangay A–Z'], ['attendance', 'Most participants'], ['mov', 'Fewest MOVs submitted']].concat(activity.households ? [['quorum', 'Lowest household quorum']] : []).map(function (o) { return movOption(o[0], o[1], f.sort === o[0]); }).join('') + '</select></label></div>';
}
function profileCellButton(r, req, html) {
  var id = 'profile-cell-' + encodeURIComponent(r.key + '|' + (req || 'attendance'));
  return '<button type="button" id="' + attr(id) + '" class="profile-cell-button" data-act="profile-cell" data-row="' + attr(r.key) + '" data-requirement="' + attr(req || '') + '" aria-label="' + attr(r.name + (req ? ' · ' + req : ' · attendance and source records')) + '">' + html + '</button>';
}
function profileMovDots(model, r) {
  if (!model.movImported) return profilePill('Not assessed');
  var s = profileGroupState(model, r);
  return '<span class="pdots" aria-hidden="true">' + r.group.requirements.map(function (q) { return '<i class="pt-' + profileReqCss(q.status) + '" title="' + attr(q.name + ': ' + q.status) + '"></i>'; }).join('') + '</span>' +
    '<span class="pdots-text"><b>' + esc(s.text) + '</b> ' + esc(s.label) + '</span>';
}
function profileStatusTable(model, activity, rows) {
  var cvGroups = PROFILE_CV_GROUPS[activity.code] || [], cvOut = cvGroups.length ? profileCvOutput(model, activity.code) : null;
  return '<div class="profile-grid-wrap"><table class="grid profile-monitor-grid"><thead><tr><th>Barangay</th><th>Encoding</th><th>Attendees</th>' + cvGroups.map(function (g) { return '<th title="' + attr(g.label + ' in KCIS (Volunteer List)') + '">' + esc(g.bodies ? g.short : 'CSPMC &amp; committees') + '</th>'; }).join('') + (activity.households ? '<th>Household quorum</th>' : '') + '<th>MOV checklist</th><th>Actual dates</th><th>Follow-up</th></tr></thead><tbody>' + rows.map(function (r) {
    var a = r.attendance, p = a && a.participants, flags = '';
    if (model.trackerImported && r.attendanceBacklog) flags += profileFlag('bad', 'Attendance due');
    if (model.trackerImported && model.movImported && r.group && r.group.lacking) flags += profileFlag('bad', 'MOV due');
    var missingCv = cvOut && cvOut.assessed ? profileRowCvMissing(cvOut, activity, r) : [];
    if (missingCv.length) flags += profileFlag('warn', profileCvMissingLabel(missingCv));
    var attendees = !model.trackerImported ? '<span class="muted">Not assessed</span>' : !a ? '<span class="muted">—</span>' :
      profileCountLine(p);
    return '<tr><th scope="row">' + profileBarangayLink(r) + profileScopeNote(r) + '</th><td>' + profilePill(profileEncodingLabel(model, r)) + '</td><td>' + (a ? profileCellButton(r, '', attendees) : attendees) + '</td>' + cvGroups.map(function (g) { return '<td>' + profileCvStatusCell(cvOut, g, activity, r) + '</td>'; }).join('') + (activity.households ? '<td>' + profileQuorumCell(model, r) + '</td>' : '') + '<td>' +
      (r.group ? profileCellButton(r, profileFirstOpenReq(r), profileMovDots(model, r)) : '<span class="tiny muted">Not configured for this stage</span>') + '</td><td class="tiny">' + esc(a ? (a.dateStart || 'Missing start') + ' → ' + (a.dateEnd || 'Missing end') : '—') +
      '</td><td><span class="pseq-flags">' + (flags || '<span class="muted">—</span>') + '</span></td></tr>';
  }).join('') + '</tbody></table></div>';
}
// Activity-level MOV checklist: one row per MOV form, one column per barangay shown.
function profileChecklistGrid(model, activity, rows) {
  var head = '<tr><th scope="col" class="pmap-corner">Activity check / MOV form</th>' + rows.map(function (r) {
    var s = profileGroupState(model, r);
    return profileLocationHead(r.name, profileKey(r.place), s && s.text ? s.text : '—');
  }).join('') + '<th scope="col" class="pmap-corner pmap-endcol">Total shown</th></tr>';
  var body = profileCheckRows(model, rows, activity) + profileCvRows(model, activity, rows, rows.map(function (r) { return profileCvLine(activity, r); })) + activity.requirements.map(function (def) {
    var submitted = 0, applicable = 0;
    var cells = rows.map(function (r) {
      var status = profileRequirementStatus(model, r, def.id);
      if (model.movImported && status !== 'Not applicable') { applicable++; if (status === 'Submitted') submitted++; }
      return '<td>' + profileReqTile(r, def, status, r.expected || r.appraisal ? '' : 'outside') + '</td>';
    }).join('');
    return '<tr><th scope="row" class="pmap-form">' + esc(def.name) + '</th>' + cells + '<td class="pmap-total">' + (model.movImported ? '<b>' + submitted + '</b>/' + applicable : '—') + '</td></tr>';
  }).join('');
  return (activity.requirements.length && !model.movImported ? '<div class="msg warn">Import the KCIS MOV attachments export to assess MOV submission.</div>' : '') +
    (activity.requirements.length ? profileTileLegend(['ok', 'due', 'pending', 'na']) : '<div class="msg info">MOV requirements are not configured for this stage.</div>') + '<p class="tiny muted">Click a mark for details. Dashed marks are outside the activity target. Totals use the barangays shown.</p>' +
    '<div class="profile-grid-wrap pmap-wrap checklist"><table class="pmap pmap-flip pcheck-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
}
function profileAttendanceHtml(model, row) {
  var a = row.attendance;
  if (row.appraisal) return '<div class="msg info">RPMO appraisal is a MOV follow-up, with MRP actual end as its due-date trigger. It has no attendance activity or target.</div>';
  if (!model.trackerImported) return '<div class="msg info">Import Activity Tracker to assess encoding, attendance and conduct dates.</div>';
  if (!a) return '<div class="msg warn">No Activity Tracker record is encoded for this location and activity.</div>';
  function breakdown(label, p) { return '<tr><th scope="row">' + label + '</th><td>' + n(p.male) + '</td><td>' + n(p.female) + '</td><td>' + n(p.unspecified) + '</td><td>' + n(p.total) + '</td></tr>'; }
  var hh = row.hh ? '<h3>Household quorum</h3><div class="pquorum-panel">' + profileQuorumCell(model, row) + '</div>' + (row.hh.detail && typeof hhSectorCell === 'function' ? '<p class="tiny">Represented households by sector: ' + hhSectorCell(row.hh.detail) + '</p><p class="tiny">Individuals present: ' + hhIndividualsCell(row.hh.detail) + '</p>' : '') + '<p class="tiny muted">Target: at least 70% of listed households represented. Counts come from the Activity Tracker household columns.</p>' : '';
  return '<div class="profile-attendance"><h3>Reported attendance</h3><p class="tiny muted">Reported totals include repeated source records. These are not unique-person totals.</p>' +
    '<div class="table-wrap"><table class="grid"><thead><tr><th>Counts</th><th>Male</th><th>Female</th><th>Unspecified</th><th>Total</th></tr></thead><tbody>' + breakdown('Participants', a.participants) + breakdown('Person Volunteers', a.personVolunteers) + '</tbody></table></div>' +
    hh + '<dl class="profile-dates"><div><dt>Target dates</dt><dd>' + esc((a.targetStart || '—') + ' → ' + (a.targetEnd || '—')) + '</dd></div><div><dt>Actual dates</dt><dd>' + esc((a.dateStart || 'Missing start') + ' → ' + (a.dateEnd || 'Missing end')) + '</dd></div></dl>' +
    '<details><summary>' + (a.published ? 'Published official summary · individual source rows stay offline' : a.sourceRows.length + ' source records' + (a.repeated ? ' · repeated records included' : '')) + '</summary>' + (a.sourceRows || []).map(function (s) {
      return '<article class="profile-source"><strong>Row ' + n(s.sourceRow) + ' · ' + esc(s.title || 'Untitled activity') + '</strong><div>Target: ' + esc((s.targetStart || '—') + ' → ' + (s.targetEnd || '—')) + '</div><div>Actual: ' + esc((s.actualStart || '—') + ' → ' + (s.actualEnd || '—')) + '</div><div>Participants M/F/U/Total: ' + [s.participants.male, s.participants.female, s.participants.unspecified, s.participants.total].map(n).join(' / ') + '</div></article>';
    }).join('') + '</details></div>';
}
// One circular progress ring per measure: count of target, with the percentage in the middle.
function profileDonut(label, short, count, total, css, assessed) {
  var pct = assessed && total ? Math.round(count / total * 100) : 0, r = 14, c = 2 * Math.PI * r;
  var title = label + ': ' + (assessed ? n(count) + ' of ' + n(total) + (total ? ' (' + pct + '%)' : '') : 'not assessed');
  return '<span class="pdonut ' + css + (assessed ? '' : ' idle') + '" role="img" aria-label="' + attr(title) + '" title="' + attr(title) + '">' +
    '<svg viewBox="0 0 36 36" aria-hidden="true"><circle class="pdonut-track" cx="18" cy="18" r="' + r + '"></circle>' +
    (pct ? '<circle class="pdonut-fill" cx="18" cy="18" r="' + r + '" stroke-dasharray="' + (c * pct / 100).toFixed(2) + ' ' + c.toFixed(2) + '"></circle>' : '') + '</svg>' +
    '<b>' + (assessed && total ? pct + '%' : '—') + '</b><small>' + esc(short) + '</small></span>';
}
// Encoded and with attendees against the activity target; MOV as the share of required MOV forms submitted,
// so each upload moves it rather than only a fully complete checklist.
function profileDonuts(model, a) {
  var m = profileMix(model, a), t = a.tally, tracker = model.trackerImported;
  return '<span class="pdonuts">' + profileDonut('Encoded', 'Encoded', t.encoded, t.expected, 'enc', tracker) +
    profileDonut('With attendees', 'Attendees', t.complete, t.expected, 'att', tracker) +
    profileDonut('MOV forms submitted', 'MOV', t.movSubmitted, t.movRequired, 'done', m.movs) + '</span>';
}
function profileDonutLegend(movs) {
  return '<div class="pstack-legend pdonut-legend" aria-hidden="true"><span><i class="enc"></i>Encoded</span><span><i class="att"></i>With attendees</span><span><i class="done"></i>' +
    (movs ? 'MOV (required forms submitted)' : 'MOV (not assessed)') + '</span></div>';
}
// "Total: 100 (M: 50, F: 50, U: 0)" on one line.
function profileCountLine(p, extraClass) {
  return '<span class="patt-line' + (p.total ? '' : ' zero') + (extraClass ? ' ' + extraClass : '') + '">Total: <b>' + n(p.total) + '</b> (M: ' + n(p.male) + ', F: ' + n(p.female) + ', U: ' + n(p.unspecified) + ')</span>';
}
function profileDateRange(start, end, missing) {
  if (!start && !end) return missing || '—';
  return start && end && start !== end ? esc(start) + ' → ' + esc(end) : esc(start || end);
}
// Municipal activities: dates first, then the attendance breakdown, then the required MOVs as small file cards.
function profileMunicipalHtml(model, activity) {
  var row = activity.rows[0], a = row.attendance, html = '';
  if (activity.appraisal) html += '<div class="msg info">RPMO appraisal is a MOV follow-up, with MRP actual end as its due-date trigger. It has no attendance activity or target.</div>';
  else {
    var body = !model.trackerImported ? '<div class="msg info">Import Activity Tracker to assess encoding, attendance and conduct dates.</div>' :
      !a ? '<div class="msg warn">No Activity Tracker record is encoded for this municipal activity.</div>' :
      '<div class="pmuni-dates"><div><span class="eyebrow">Target date</span><strong>' + profileDateRange(a.targetStart, a.targetEnd, 'Not set') + '</strong></div>' +
      '<div><span class="eyebrow">Actual date</span><strong>' + profileDateRange(a.dateStart, a.dateEnd, 'Not recorded') + '</strong></div></div>' +
      '<div class="pmuni-counts"><div><span>Participants</span>' + profileCountLine(a.participants) + '</div><div><span>Person Volunteers</span>' + profileCountLine(a.personVolunteers) + '</div></div>' +
      (a.repeated ? '<p class="tiny muted">Includes repeated source records, so these are not unique-person totals.</p>' : '');
    html += '<div class="card pmuni-att"><h3>Municipal attendance</h3>' + body + '</div>';
  }
  var cvGroups = PROFILE_CV_GROUPS[activity.code] || [];
  if (cvGroups.length) {
    var cvOut = profileCvOutput(model, activity.code);
    html += '<div class="card pmuni-cv"><h3>Volunteer team</h3>' + cvGroups.map(function (g) {
      return '<div class="pmuni-counts"><div><span>' + esc(g.label) + '</span>' + profileCvStatusCell(cvOut, g, activity, row) + '</div></div>';
    }).join('') + '</div>';
  }
  var reqs = activity.requirements, submitted = reqs.filter(function (d) { return profileRequirementStatus(model, row, d.id) === 'Submitted'; }).length;
  html += '<div class="card"><div class="pfiles-head"><h3>Required MOVs</h3><span class="tiny muted">' + (!reqs.length ? '' : model.movImported ? submitted + ' of ' + reqs.length + ' submitted' : 'Not assessed') + '</span></div>' +
    (!reqs.length ? '<p class="muted">MOV requirements are not configured for this stage.</p>' : '<div class="pfiles">' + reqs.map(function (def) {
      var status = profileRequirementStatus(model, row, def.id), css = profileReqCss(status);
      return '<button type="button" id="' + attr('profile-cell-' + encodeURIComponent(row.key + '|' + def.id)) + '" class="pfile pf-' + css + '" data-act="profile-cell" data-row="' + attr(row.key) + '" data-requirement="' + attr(def.id) + '" title="' + attr(def.name + ': ' + status + '. Click to inspect evidence.') + '">' +
        '<span class="pfile-icon">' + icon('file-text') + '</span><span class="pfile-body"><span class="pfile-name">' + esc(def.name) + '</span><span class="pfile-status">' + PROFILE_GLYPH[css] + ' ' + esc(status) + '</span></span></button>';
    }).join('') + '</div>') + '</div>';
  return html;
}
/** Where assembly attendance and household counts come from, in a few words. */
function profileAssemblySource() {
  if (typeof isPublishedMode === 'function' && isPublishedMode()) {
    return (typeof pubHas === 'function' && pubHas('baParticipation'))
      ? 'Source: Published Official Summary (BA Household Participation)'
      : 'Source: Published Official Summary (Activity Tracker)';
  }
  return LOADED.baParticipation ? 'Source: BA Household Participation export' : 'Source: Activity Tracker (BA Household Participation export not imported)';
}
function profileActivityHtml(model, activity) {
  var rows = profileFilterRows(model, activity, profileFilters());
  var html = '<div class="profile-main-title"><div><span class="eyebrow">' + (activity.appraisal ? 'Municipal MOV follow-up' : 'Sequence ' + esc(activity.seq) + ' · ' + esc(activity.level) + ' activity') + '</span><h2>' + esc(activity.label) + '</h2></div><div class="row-actions">' + profileButton('profile-export', 'Export this view') + profileButton('profile-dqa', 'DQA findings', '', model.trackerImported && !model.published ? '' : ' disabled title="' + (model.published ? 'Row-level DQA audit requires local KCIS exports (Local Draft mode)' : 'Import Tracker to open DQA findings') + '"') + '</div></div>';
  // The step's donuts above already chart this activity's progress, so only the counts are repeated here.
  if (!activity.appraisal) html += '<div class="profile-activity-progress">' + profileMeasures(model, activity.tally, activity.stage) + (activity.households && model.trackerImported ? profileQuorumSummary(model, activity.code) : '') + '<p class="tiny muted">Full activity target. Filtering the list below does not change these totals.' +
    (activity.households ? ' Attendees and household counts: ' + profileAssemblySource().replace(/^Source: /, '') + '.' : '') + '</p></div>';
  else html += '<p class="muted">MRP follow-up trigger: ' + esc(activity.rows[0].group && activity.rows[0].group.dateEnd || 'No MRP actual end recorded') + '</p>';
  if (activity.level === 'Municipal') return html + profileMunicipalHtml(model, activity);
  html += '<div class="card profile-activity-card"><div class="profile-view-tabs" role="group" aria-label="Activity view">' +
    profileButton('profile-view', 'Barangay Encoding Status', 'status', ' aria-pressed="' + (PROFILE_STATE.view === 'status') + '"') + profileButton('profile-view', 'Activity & MOV checklist', 'checklist', ' aria-pressed="' + (PROFILE_STATE.view === 'checklist') + '"') + '</div>' + profileFiltersHtml(model, activity, profileFilters()) +
    '<p class="tiny muted">Showing ' + rows.length + ' of ' + activity.rows.length + ' monitored barangays. Outside-target barangays retain their applicable MOV obligations.</p>';
  if (!rows.length) html += '<div class="msg info">No barangays match these filters.</div>';
  else html += PROFILE_STATE.view === 'checklist' ? profileChecklistGrid(model, activity, rows) : profileStatusTable(model, activity, rows);
  return html + '</div>';
}
// ---- Municipality operational summaries and household participation.
function profileQuorum(model, code) {
  var ix = profileIndex(), act = model.byCode[code];
  var targetBrgys = act && act.rows ? act.rows.filter(function (r) { return r.expected; }).length : model.barangays.length;
  var q = { code: code, label: act ? act.label : code, reporting: 0, listed: 0, present: 0, met: 0, barangays: targetBrgys };
  model.barangays.forEach(function (b) {
    var r = ix.barangays[profileKey(b)], a = r && r.activities[code];
    if (a && a.hhListed > 0) { q.reporting++; q.listed += a.hhListed; q.present += a.hhPresent; if (a.hhRate >= PROFILE_QUORUM) q.met++; }
  });
  q.rate = q.listed ? q.present / q.listed : null;
  return q;
}
// Stage 3 holds no barangay assembly, so it has no household quorum (the 4th BA is Stage 4).
var PROFILE_QUORUM_CODES = { 1: ['BA1'], 2: ['BA2', 'BA3'], 3: [] };
function profileQuorumCodes(stage) { return PROFILE_QUORUM_CODES[normStage(stage || PROFILE_STATE.stage)]; }
function profileKpis(model, stage) {
  var ix = profileIndex(), brgys = model.barangays.map(function (b) { return ix.barangays[profileKey(b)]; }).filter(Boolean);
  var acts = profileStageActivities(model, stage), t = activityProgressSum(acts.map(function (a) { return a.tally; }));
  var quorums = profileQuorumCodes(stage).filter(function (c) { return model.byCode[c]; }).map(function (c) { return profileQuorum(model, c); });
  var volunteersLoaded = typeof pubHas === 'function' ? pubHas('volunteers') : !!LOADED.volunteers, vols = [], mrest = null, mrestVerified = false;
  var mrestLoaded = volunteersLoaded || (typeof pubHas === 'function' ? pubHas('mrest') : !!LOADED.mrest);
  try {
    if (!model.published && volunteersLoaded && typeof people === 'function') vols = people().volunteers.filter(function (v) { return v.province === model.province && v.municipality === model.municipality && v.key && (v.flags || []).indexOf('duplicate') === -1; });
    if (mrestLoaded && typeof mrestStatusOf === 'function') mrest = mrestStatusOf(model.province, model.municipality);
    var eoSt = model.published && typeof pubMrestEoState === 'function' ? pubMrestEoState(model.province, model.municipality) : null;
    var tag = !model.published && typeof vfTag === 'function' ? vfTag('mrest|' + model.province + '|' + model.municipality + '||MREST') : null;
    mrestVerified = eoSt ? !!eoSt.verified : !!(tag && tag.rows && Object.keys(tag.rows).length);
  } catch (e) { vols = []; mrest = null; }
  var brest = { encoded: 0, fixing: 0, total: brgys.length };
  brgys.forEach(function (b) { var s = b.volunteers && b.volunteers.BREST && b.volunteers.BREST.status; if (s === 'Encoded') brest.encoded++; else if (s === 'Needs fixing') brest.fixing++; });
  brest.rate = brest.total ? brest.encoded / brest.total : null;
  var women = vols.filter(function (v) { return v.sex === 'female'; }).length;
  var inclusion = { total: vols.length, women: women, marginalized: vols.filter(function (v) { return v.sex === 'female' || v.ip || v.pwd; }).length, chairs: vols.filter(function (v) { return v.chair; }).length };
  inclusion.rate = vols.length ? women / vols.length : null;
  var assessed = !!model.trackerImported;
  return { quorums: quorums, brest: brest, inclusion: inclusion, mrest: mrest, mrestVerified: mrestVerified, volunteersLoaded: volunteersLoaded, assessed: assessed,
    pipeline: { complete: t.complete, expected: t.expected, rate: t.expected ? t.complete / t.expected : null } };
}
function profileMrestLabel(k) {
  if (!k.volunteersLoaded) return 'Not assessed';
  if (!k.mrest) return '—';
  return k.mrest.status === 'complete' ? (k.mrestVerified ? 'Formed · EO verified' : 'Formed') : k.mrest.status === 'incomplete' ? 'Incomplete' : 'Not in KCIS';
}
function profileQuorumSummary(model, code) {
  var q = profileQuorum(model, code);
  return '<div class="pmeasures pquorum"><span>Household quorum <b>' + (q.rate === null ? 'No counts' : pctText(q.rate)) + '</b></span><span><b>' + n(q.present) + '/' + n(q.listed) + '</b> households represented</span><span><b>' + n(q.met) + '/' + n(q.barangays) + '</b> barangays ≥70%</span><span><b>' + n(Math.max(0, q.barangays - q.reporting)) + '</b> without household counts</span></div>';
}
function profileQuorumCell(model, r) {
  if (!r.hh) return '';
  if (!model.trackerImported) return '<span class="muted">Not assessed</span>';
  var h = r.hh;
  if (h.status === 'noreport' || h.status === 'incomplete') return '<span class="pill idle">○ ' + esc(PROFILE_QUORUM_LABEL[h.status]) + '</span>';
  return '<span class="pill ' + (h.status === 'met' ? 'good">✓ ' : 'warn">⚠ ') + pctText(h.rate) + '</span>' + (h.conflict ? ' <span class="pill bad" title="Repeated records report different household counts">⚠ Conflicting</span>' : '') +
    '<div class="tiny muted">' + n(h.present) + ' of ' + n(h.listed) + ' households</div>';
}
// ---- Compact header: identity, overall progress and the backlog shortcuts in one band.
function profileBacklogs(model) {
  var acts = profileStageActivities(model), all = profileSequenceActivities(model), movStage = movStageAssessed(PROFILE_STATE.stage);
  return { attendance: model.trackerImported ? acts.reduce(function (s, a) { return s + a.tally.backlog; }, 0) : null,
    movDue: model.trackerImported && model.movImported && movStage ? all.reduce(function (s, a) { return s + profileMovDue(a); }, 0) : null };
}
function profileBacklogChips(model) {
  var b = profileBacklogs(model), out = '';
  function chip(kind, css, value, label) { return value ? '<button type="button" class="pflag pflag-btn ' + css + '" data-act="profile-alert" data-v="' + kind + '" title="Open the first affected activity">! ' + n(value) + ' ' + label + '</button>' : ''; }
  out = chip('attendance', 'bad', b.attendance, 'attendance due') + chip('due', 'bad', b.movDue, 'MOV due');
  return out || (b.attendance !== null ? profileFlag('ok', 'No backlog') : '');
}
function profileBandHtml(model, opts) {
  var acts = profileStageActivities(model), totals = activityProgressSum(acts.map(function (a) { return a.tally; }));
  var mix = profileMixSum(acts.map(function (a) { return profileMix(model, a); }));
  var pullStr = typeof pubPullDate === 'function' ? pubPullDate(model.key) : (prefs().evalDate || today());
  var pubNote = model.published && typeof pubOfficialStamp === 'function' ? pubOfficialStamp(model.key) : null;
  return '<header class="profile-band"><div class="profile-band-id"><div class="profile-monogram sm" aria-hidden="true">' + esc(model.municipality.slice(0, 2).toUpperCase()) + '</div><div><span class="eyebrow">' + (pubNote ? esc(pubNote.badge + ' · ' + model.province) : 'Municipality profile · ' + esc(model.province)) + '</span><h1>' + esc(model.municipality) + '</h1>' +
    '<p class="tiny muted">' + model.barangays.length + ' monitored barangays' + (model.batch ? ' · ' + esc(/^batch/i.test(model.batch) ? model.batch : 'Batch ' + model.batch) : '') + (model.focalArea ? ' · Focal area: ' + esc(model.focalArea) : '') + ' · Pull date ' + esc(pullStr) + (pubNote ? ' · ' + esc(pubNote.scopeInfo) : '') + '</p></div></div>' +
    '<div class="profile-band-progress"><span class="eyebrow">Stage ' + PROFILE_STATE.stage + ' · all activities</span>' + profileStack(mix, { tracker: model.trackerImported, head: true }) + profileMeasures(model, totals, PROFILE_STATE.stage) + '<div class="pseq-flags">' + profileBacklogChips(model) + '</div></div></header>';
}
// The three municipality views as tabs, with the municipality picker (regional users only) and Print at the right.
var PROFILE_HOME_TABS = [['sequence', 'Activities', 'list-todo'], ['movmap', 'Activity & MOV checklist', 'grid'], ['cvmap', 'Volunteer checklist', 'users']];
function profileControlsHtml(model) {
  var municipalitySelect = isMunicipalUser() ? '' : '<label class="field"><span class="sr-only">Municipality</span><select data-act="profile-municipality" aria-label="Municipality">' + profileIndex().base.muniList.map(function (m) { var key = m.province + '|' + m.municipality; return movOption(key, m.municipality + ' · ' + m.province, key === model.key); }).join('') + '</select></label>';
  var tabs = PROFILE_HOME_TABS.map(function (t) {
    var on = PROFILE_STATE.home === t[0] && !PROFILE_STATE.barangay;
    return '<button type="button" role="tab" class="sub-nav-btn' + (on ? ' active' : '') + '" id="profile-tab-' + t[0] + '" data-act="profile-home" data-v="' + t[0] + '" aria-selected="' + on + '" tabindex="' + (on ? '0' : '-1') + '">' + icon(t[2]) + '<span>' + esc(t[1]) + '</span></button>';
  }).join('');
  return '<div class="profile-controls profile-tabbar">' +
    '<div class="sub-nav-tabs profile-home-tabs" role="tablist" aria-label="Profile view">' + tabs + '</div>' +
    '<div class="row-actions">' + municipalitySelect + profileButton('profile-print', 'Print report') + '</div></div>';
}

// ---- Barangay profile: one barangay's activities in sequence, with encoding, attendees and each MOV document.
function profileBarangayPlace(model, key) { return model.barangays.filter(function (b) { return profileKey(b) === key; })[0] || null; }
function profileBarangayLink(r, label) { return '<button type="button" class="profile-cell-button" data-act="profile-barangay" data-v="' + attr(profileKey(r.place)) + '" title="Open barangay profile">' + (label || esc(r.name)) + '</button>'; }
function profileBarangayModel(model, key) {
  var place = profileBarangayPlace(model, key); if (!place) return null;
  var items = profileStageActivities(model).filter(function (a) { return a.level !== 'Municipal'; }).map(function (a) {
    var r = model.rows[key + '|' + a.code] || null;
    return { act: a, row: r, mix: profileMix(model, { code: a.code, level: a.level, rows: r ? [r] : [], requirements: a.requirements }) };
  });
  var rows = items.map(function (i) { return i.row; }).filter(Boolean);
  return { key: key, place: place, name: place.barangay, items: items, mix: profileMixSum(items.map(function (i) { return i.mix; })), tally: profileTally(rows),
    attendanceDue: rows.filter(function (r) { return r.attendanceBacklog; }), movDue: rows.filter(function (r) { return r.group && r.group.lacking; }) };
}
function profileItemState(model, item) {
  if (!item.row) return { css: 'idle', label: 'Not configured' };
  if (!item.row.expected) return { css: 'outside', label: 'Outside target' };
  if (!model.trackerImported) return { css: 'idle', label: 'Not assessed' };
  var m = item.mix, seg = profileSegments(m).filter(function (s) { return m[s.key]; })[0];
  return seg ? { css: seg.key, label: seg.label } : { css: 'idle', label: '—' };
}
function profileBarangayHtml(model, b) {
  var list = model.barangays.slice().sort(function (x, y) { return x.barangay.localeCompare(y.barangay); }), at = list.indexOf(b.place);
  var prev = list[at - 1], next = list[at + 1], movs = model.movImported && movStageAssessed(PROFILE_STATE.stage), flags = '';
  if (model.trackerImported && b.attendanceDue.length) flags += profileFlag('bad', b.attendanceDue.length + ' attendance due');
  if (model.trackerImported && model.movImported && b.movDue.length) flags += profileFlag('bad', b.movDue.length + ' MOV due');
  if (!flags && model.trackerImported) flags = profileFlag('ok', 'No backlog');
  var brestRow = profileIndex().barangays[b.key], brest = brestRow && brestRow.volunteers && brestRow.volunteers.BREST && brestRow.volunteers.BREST.status;
  if (typeof pubHas === 'function' ? pubHas('volunteers') : !!LOADED.volunteers) flags += profileFlag(brest === 'Encoded' ? 'ok' : 'warn', 'BResT: ' + (brest === 'Encoded' ? 'compliant' : brest === 'Needs fixing' ? 'needs fixing' : 'not encoded'));
  b.items.forEach(function (i) { if (i.row && i.row.hh && model.trackerImported && i.row.hh.status === 'below') flags += profileFlag('warn', i.act.label.replace('Barangay Assembly', 'BA') + ' quorum ' + pctText(i.row.hh.rate)); });
  var pullStr = typeof pubPullDate === 'function' ? pubPullDate(model.key) : (prefs().evalDate || today());
  var header = '<header class="profile-band"><div class="profile-band-id"><div class="profile-monogram sm brgy" aria-hidden="true">' + esc(b.name.slice(0, 2).toUpperCase()) + '</div><div><span class="eyebrow">Barangay profile · ' + esc(model.municipality + ', ' + model.province) + '</span><h1>' + esc(b.name) + '</h1>' +
    '<p class="tiny muted">' + (b.place.stage2Prio === true ? 'Stage 2 prioritized' : 'Not Stage 2 prioritized') + ' · ' + b.items.length + ' barangay-level activities · Pull date ' + esc(pullStr) + '</p></div></div>' +
    '<div class="profile-band-progress"><span class="eyebrow">Stage ' + PROFILE_STATE.stage + ' · this barangay</span>' + profileStack(b.mix, { tracker: model.trackerImported, head: true }) + profileMeasures(model, b.tally, PROFILE_STATE.stage) + '<div class="pseq-flags">' + flags + '</div></div></header>';
  var controls = '<div class="profile-controls">' + profileButton('profile-barangay', '← ' + model.municipality + ' activities', '') +
    '<div class="row-actions">' + (prev ? profileButton('profile-barangay', '← ' + prev.barangay, profileKey(prev)) : '') +
    '<label class="field"><span class="sr-only">Barangay</span><select data-act="profile-barangay-select" aria-label="Barangay">' + list.map(function (p) { return movOption(profileKey(p), p.barangay, p === b.place); }).join('') + '</select></label>' +
    (next ? profileButton('profile-barangay', next.barangay + ' →', profileKey(next)) : '') + '</div></div>';
  var rows = b.items.map(function (item) {
    var a = item.act, r = item.row, st = profileItemState(model, item);
    if (!r) return '';
    var att = r.attendance, p = att && att.participants, rowFlags = '';
    if (model.trackerImported && r.attendanceBacklog) rowFlags += profileFlag('bad', 'Attendance due');
    if (model.trackerImported && model.movImported && r.group && r.group.lacking) rowFlags += profileFlag('bad', 'MOV due');
    var rowCv = profileActivityCv(model, a), missingCv = rowCv ? profileRowCvMissing(rowCv, a, r) : [];
    if (missingCv.length) rowFlags += profileFlag('warn', profileCvMissingLabel(missingCv));
    var attendees = !model.trackerImported ? '<span class="muted">Not assessed</span>' : !att ? '<span class="muted">—</span>' :
      profileCellButton(r, '', profileCountLine(p));
    var docs = !a.requirements.length ? '<span class="tiny muted">Not configured for this stage</span>' :
      '<div class="pdoc-row">' + a.requirements.map(function (def) { return profileReqTile(r, def, profileRequirementStatus(model, r, def.id), r.expected ? '' : 'outside'); }).join('') +
      '<span class="pdots-text">' + (movs ? '<b>' + esc(profileGroupState(model, r).text) + '</b>' : 'Not assessed') + '</span></div>';
    return '<tr><td class="pseq-no">' + esc(a.seq) + '</td><th scope="row"><button type="button" class="profile-cell-button" data-act="profile-activity" data-v="' + attr(a.code) + '" title="Open this activity for all barangays">' + esc(a.label) + '</button>' + profileScopeNote(r) + '</th>' +
      '<td><span class="pstate"><i class="seg-' + st.css + '"></i>' + esc(st.label) + '</span></td><td>' + profilePill(profileEncodingLabel(model, r)) + '</td><td>' + attendees + (r.hh ? '<div class="pquorum-cell">' + profileQuorumCell(model, r) + '</div>' : '') + '</td>' +
      '<td class="tiny">' + esc(att ? (att.dateStart || 'Missing start') + ' → ' + (att.dateEnd || 'Missing end') : '—') + '</td><td>' + docs + '</td><td><span class="pseq-flags">' + (rowFlags || '<span class="muted">—</span>') + '</span></td></tr>';
  }).join('');
  return header + controls + '<div class="card pbrgy-card"><div class="pseq-head"><div><h3>Activities in sequence</h3><p class="tiny muted">Click a MOV mark to inspect evidence, attendees to see source records, or an activity to compare all barangays.</p></div>' + profileTileLegend(['ok', 'due', 'pending', 'na']) + '</div>' +
    '<div class="table-wrap"><table class="grid pbrgy-table"><thead><tr><th>Seq</th><th>Activity</th><th>Progress</th><th>Encoding</th><th>Attendees</th><th>Actual dates</th><th>MOV documents</th><th>Follow-up</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
}
