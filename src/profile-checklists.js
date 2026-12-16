// ===================================================================
// PROFILE — the two checklists: required MOV documents per activity, and
// the community volunteer committees per barangay.
// ===================================================================

// ---- Municipality-wide MOV checklist: one column per required document, grouped under its activity.
function profileMapFilters() { return PROFILE_STATE.filters.__map || (PROFILE_STATE.filters.__map = { search: '', show: '', sort: 'name' }); }
function profileMapLine(model, place, name, acts, municipal) {
  var line = { name: name, key: profileKey(place), municipal: municipal, groups: [], submitted: 0, required: 0, due: false, ready: 0, total: 0, notEncoded: false, noAttendees: false };
  acts.forEach(function (a) {
    var r = model.rows[profileKey(place) + '|' + a.code] || null, state = r ? profileGroupState(model, r) : null;
    var cells = a.requirements.map(function (def) { return { def: def, status: r ? profileRequirementStatus(model, r, def.id) : '' }; });
    if (r) {
      if (model.trackerImported && r.expected) {
        if (!r.encoded) line.notEncoded = true;
        if (!r.withAttendees) line.noAttendees = true;
      }
      line.total++; if (state && state.css === 'ok') line.ready++;
      cells.forEach(function (c) {
        if (c.status === 'Not applicable' || !model.movImported) return;
        line.required++; if (c.status === 'Submitted') line.submitted++;
        if (c.status === 'Lacking') line.due = true;
      });
    }
    line.groups.push({ act: a, row: r, state: state, cells: cells });
  });
  return line;
}
function profileMapData(model, includeActivities) {
  var acts = profileSequenceActivities(model).filter(function (a) { return includeActivities || a.requirements.length; });
  var brgyActs = acts.filter(function (a) { return a.level !== 'Municipal'; }), muniActs = acts.filter(function (a) { return a.level === 'Municipal'; });
  return { acts: acts, brgyActs: brgyActs, muniActs: muniActs,
    muni: profileMapLine(model, { province: model.province, municipality: model.municipality, barangay: '' }, model.municipality, muniActs, true),
    lines: model.barangays.map(function (b) { return profileMapLine(model, b, b.barangay, brgyActs, false); }) };
}
function profileMapShow(l, show) { return !show || show === 'attention' && (l.due || l.notEncoded || l.noAttendees) || show === 'notEncoded' && l.notEncoded || show === 'noAttendees' && l.noAttendees || show === 'due' && l.due || show === 'complete' && l.required > 0 && l.submitted === l.required; }
function profileMapLines(data, f) {
  var q = normSearch(f.search);
  return data.lines.filter(function (l) { return (!q || normSearch(l.name).indexOf(q) !== -1) && profileMapShow(l, f.show); }).sort(function (a, b) {
    if (f.sort === 'ready') return (a.submitted / Math.max(1, a.required)) - (b.submitted / Math.max(1, b.required)) || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name);
  });
}
// Column head for one location in a flipped checklist: rotated name (opens the barangay profile) and its submitted count.
function profileLocationHead(name, placeKey, stat) {
  return '<th scope="col" class="pmap-bcol" title="' + attr(name) + '">' + (placeKey ? '<button type="button" class="pmap-colhead" data-act="profile-barangay" data-v="' + attr(placeKey) + '" title="Open ' + attr(name) + ' barangay profile"><span class="pmap-vert">' + esc(name) + '</span></button>' : '<span class="pmap-vert">' + esc(name) + '</span>') +
    '<span class="pmap-colstat">' + stat + '</span></th>';
}
// Activity status checks precede the individual MOV forms.
var PROFILE_CHECKS = [['encoding', 'Encoding'], ['attendees', 'With attendees']];
function profileCheck(model, row, kind) {
  if (!row) return { text: '—', label: 'Not applicable', css: 'na', value: 'Not applicable' };
  if (kind === 'movs') {
    var state = profileGroupState(model, row);
    if (!state) return { text: '—', label: 'MOV requirements not configured for this stage', css: 'na', value: 'Not configured' };
    return { text: model.movImported ? state.text : '—', label: state.label + (model.movImported ? ' · ' + state.text + ' requirements submitted' : ''),
      css: state.css, value: model.movImported ? state.text + ' · ' + state.label : 'Not assessed', req: profileFirstOpenReq(row) };
  }
  if (row.appraisal) return { text: 'N/A', label: 'Not an attendance activity', css: 'na', value: 'Not an attendance activity' };
  if (!model.trackerImported) return { text: '—', label: 'Import Activity Tracker', css: 'none', value: 'Not assessed' };
  if (kind === 'encoding') return { text: row.encoded ? '✓' : '○', label: profileEncodingLabel(model, row), css: row.encoded ? 'ok' : 'pending', value: profileEncodingLabel(model, row) };
  return { text: row.withAttendees ? '✓' : row.encoded ? '○' : '—',
    label: row.withAttendees ? 'With attendees' : row.encoded ? 'No reported attendees' : 'Not encoded',
    css: row.withAttendees ? 'ok' : 'pending', value: row.encoded ? (row.withAttendees ? 'With attendees' : 'No reported attendees') : 'Not encoded' };
}
function profileCheckTotal(model, rows, kind) {
  rows = rows.filter(function (r) { return r && (kind === 'movs' ? !!r.group : r.expected && !r.appraisal); });
  if (!rows.length) return 'N/A';
  if (!(kind === 'movs' ? model.movImported : model.trackerImported)) return 'Not assessed';
  var numerator = rows.reduce(function (t, r) { return t + (kind === 'movs' ? r.group.submitted : kind === 'encoding' ? +r.encoded : +r.withAttendees); }, 0);
  var denominator = kind === 'movs' ? rows.reduce(function (t, r) { return t + r.group.required; }, 0) : rows.length;
  return numerator + '/' + denominator;
}
function profileCheckRows(model, rows, activity) {
  return PROFILE_CHECKS.map(function (check) {
    var kind = check[0];
    var cells = rows.map(function (r) {
      var item = profileCheck(model, r, kind);
      var title = (r ? r.name + ' · ' : '') + activity.label + ' · ' + check[1] + ': ' + item.label + (r && !r.expected && !r.appraisal ? ' · Outside activity target' : '');
      var content = esc(item.text), css = 'pcheck-cell pt-' + item.css + (r && !r.expected && !r.appraisal ? ' outside' : '');
      if (r && item.css !== 'na') content = '<button type="button" id="' + attr('profile-check-' + encodeURIComponent(r.key + '|' + kind)) + '" class="' + css + '" data-act="profile-cell" data-row="' + attr(r.key) + '" data-requirement="' + attr(item.req || '') + '" title="' + attr(title) + '" aria-label="' + attr(title) + '">' + content + '</button>';
      else content = '<span class="' + css + '" title="' + attr(title) + '">' + content + '</span>';
      return '<td>' + content + '</td>';
    }).join('');
    return '<tr class="pcheck-row' + (kind === 'attendees' && !PROFILE_CV_GROUPS[activity.code] ? ' pcheck-divider' : '') + '"><th scope="row" class="pmap-form">' + check[1] + '</th>' + cells + '<td class="pmap-total">' + esc(profileCheckTotal(model, rows, kind)) + '</td></tr>';
  }).join('');
}
/**
 * The volunteer teams an activity forms, one row per team group (MResT; BResT and SFMSC; the 2nd BA's CSPMC and
 * sub-committees), one cell per location. A team counts once it has members encoded in KCIS.
 */
function profileCvCellState(out, group, line, row) {
  if (!row || (!row.expected && !row.appraisal)) return { text: '—', css: 'na', label: 'Not part of this activity’s target', value: 'Not applicable' };
  if (!out.assessed) return { text: '—', css: 'none', label: 'Import the Volunteer List', value: 'Not assessed' };
  var x = profileCvGroupCount(out, group, line.municipal ? undefined : line.key);
  if (!x.t) return { text: '—', css: 'na', label: 'No team expected', value: 'Not applicable' };
  var label = x.teams.map(function (tm) { return tm.body + ': ' + (profileCvEncoded(tm.status) ? (tm.members ? n(tm.members) + ' members encoded' : 'encoded') : 'not encoded'); }).join(' · ');
  if (x.t === 1) return { text: x.v ? '✓' : '○', css: x.v ? 'ok' : 'pending', label: label, value: x.v ? 'Encoded' : 'Not encoded', x: x };
  return { text: x.v + '/' + x.t, css: x.v === x.t ? 'ok' : x.v ? 'review' : 'pending', label: label, value: x.v + ' of ' + x.t + ' encoded', x: x };
}
/** An activity row as a checklist location: the municipality for a municipal activity, else its barangay. */
function profileCvLine(activity, r) { return { municipal: activity.level === 'Municipal', key: profileKey(r.place), name: r.name }; }
/** Barangay Encoding Status cell: Encoded (members) or Not encoded, as a pill. Multi-committee cells open a modal. */
function profileCvStatusCell(out, group, activity, r) {
  var s = profileCvCellState(out, group, profileCvLine(activity, r), r);
  if (s.css === 'na' || s.css === 'none') return '<span class="muted" title="' + attr(s.label) + '">' + (s.css === 'none' ? 'Not assessed' : '—') + '</span>';
  var x = s.x, text = x.t === 1 ? (x.v ? 'Encoded' + (x.members ? ' · ' + n(x.members) + (x.members === 1 ? ' member' : ' members') : '') : 'Not encoded') : x.v + ' of ' + x.t + ' encoded';
  var pill = '<span class="pill ' + (s.css === 'ok' ? 'good' : s.css === 'review' ? 'warn' : 'bad') + '" title="' + attr(s.label) + '">' + esc(text) + (x.t > 1 ? ' <span class="pcv-caret" aria-hidden="true">▾</span>' : '') + '</span>';
  if (x.t > 1 && r && r.key) {
    var id = 'profile-cell-' + encodeURIComponent(r.key + '|cv');
    return '<button type="button" id="' + attr(id) + '" class="profile-cell-button profile-cv-btn" data-act="profile-cell" data-row="' + attr(r.key) + '" data-kind="cv" title="' + attr(s.label + '. Click to inspect sub-committees.') + '" aria-label="' + attr(r.name + ' · ' + group.label + ': ' + text + '. Click to inspect sub-committees') + '">' + pill + '</button>';
  }
  return pill;
}
/** Modal body for an activity's multi-committee volunteer output (Stage 2 BA2: CSPMC & all sub-committees). */
function profileCvPanelHtml(model, row) {
  var kind = PROFILE_CV_OUTPUT[row.code];
  if (!kind || kind === 'mrest') return '<div class="msg info">No barangay sub-committees are configured for this activity.</div>';
  if (model && model.published) {
    var bodies = profileCvBodies(kind), out = profileCvOutput(model, row.code);
    if (!out || !out.assessed) return '<div class="msg info">Volunteer team summaries are not published yet for this municipality.</div>';
    var placeKey = profileKey(row.place), pubData = typeof pubProfileCvData === 'function' ? pubProfileCvData(model, kind) : null;
    var bLine = pubData && pubData.lines ? pubData.lines.filter(function (l) { return l.key === placeKey; })[0] : null;
    var rowsHtml = bodies.map(function (b, idx) {
      var c = bLine && bLine.cells[idx] ? bLine.cells[idx] : { status: 'Not encoded', members: 0, chairs: 0, others: 0, reasons: [] };
      var pillCls = c.status === 'Encoded' ? 'good' : c.status === 'Needs fixing' ? 'warn' : 'bad';
      var pillIcon = c.status === 'Encoded' ? '✓ ' : c.status === 'Needs fixing' ? '⚠ ' : '○ ';
      var membersText = c.members ? '<b>' + n(c.members) + '</b>' + (b.chairRequired ? '<div class="tiny muted">' + n(c.chairs) + ' Chair · ' + n(c.others) + ' Member' + (c.others === 1 ? '' : 's') + '</div>' : '') : '<span class="muted">0</span>';
      var note = c.status === 'Encoded' ? '<span class="tiny muted">Meets rules</span>' : c.status === 'Needs fixing' ? '<span class="tiny">' + esc((c.reasons || []).join('; ')) + '</span>' : '<span class="tiny muted">Not in KCIS</span>';
      return '<tr><th scope="row"><strong>' + esc(b.short) + '</strong><div class="tiny muted">' + esc(b.label) + '</div></th>' +
        '<td><span class="pill ' + pillCls + '">' + pillIcon + esc(c.status) + '</span></td>' +
        '<td class="num">' + membersText + '</td><td>' + note + '</td><td><span class="tiny muted">PII-free summary</span></td></tr>';
    }).join('');
    var encCnt = bodies.filter(function (_, idx) { var c = bLine && bLine.cells[idx]; return c && profileCvEncoded(c.status); }).length;
    var totMem = bodies.reduce(function (s, _, idx) { var c = bLine && bLine.cells[idx]; return s + (c ? c.members || 0 : 0); }, 0);
    return '<div class="profile-cv-panel"><h3>' + (kind === 2 ? 'CSPMC &amp; sub-committees' : 'Volunteer committees') + '</h3>' +
      '<div class="pmeasures"><span>Encoded in KCIS <b>' + n(encCnt) + '/' + n(bodies.length) + '</b></span><span>Total members <b>' + n(totMem) + '</b></span></div>' +
      '<p class="tiny muted">Published official summary: counts and composition status only (individual volunteer names remain offline under RA 10173).</p>' +
      '<div class="table-wrap"><table class="grid profile-cv-modal-table"><thead><tr><th>Sub-committee</th><th>Status</th><th class="num">Members</th><th>Notes</th><th>Source</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div></div>';
  }
  if (!profileCvLoaded()) return '<div class="msg info">Import the Community Volunteer List to inspect the sub-committees.</div>';
  var bodies = profileCvBodies(kind), ppl = profileCvPeople(model), place = row.place;
  var p = ppl.barangays[profileKey(place)] || { all: [], untagged: 0, byBody: {} };
  var items = bodies.map(function (body) { return { body: body, c: profileCvCell(model, place, body, p, kind) }; });
  var encoded = items.filter(function (it) { return profileCvEncoded(it.c.status); }).length;
  var totalMembers = items.reduce(function (sum, it) { return sum + it.c.members; }, 0);
  var placeId = profileCvPlace(place);
  var rowsHtml = items.map(function (it) {
    var b = it.body, c = it.c;
    var pillCls = c.status === 'Encoded' ? 'good' : c.status === 'Needs fixing' ? 'warn' : 'bad';
    var pillIcon = c.status === 'Encoded' ? '✓ ' : c.status === 'Needs fixing' ? '⚠ ' : '○ ';
    var membersText = c.members
      ? '<b>' + n(c.members) + '</b>' + (b.chairRequired ? '<div class="tiny muted">' + n(c.chairs) + ' Chair · ' + n(c.others) + ' Member' + (c.others === 1 ? '' : 's') + '</div>' : '')
      : '<span class="muted">0</span>';
    var ruleParts = [];
    if (b.chairRequired) ruleParts.push('Chairperson');
    if (b.minMembers) ruleParts.push('min. ' + b.minMembers + ' CVs');
    var note = c.status === 'Encoded' ? '<span class="tiny muted">Meets rules</span>'
      : c.status === 'Needs fixing' ? '<span class="tiny">' + esc(c.reasons.join('; ')) + '</span><div class="tiny muted">Counted as encoded</div>'
      : '<span class="tiny muted">Not in KCIS' + (ruleParts.length ? ' · ' + esc(ruleParts.join(', ')) : '') + '</span>';
    var action = c.members
      ? '<button type="button" class="btn ghost btn-sm" data-act="profile-cv-cell" data-v="' + attr(placeId) + '" data-body="' + attr(b.id) + '" title="' + attr('View ' + b.short + ' volunteers in ' + row.name) + '">View →</button>'
      : '<span class="tiny muted">—</span>';
    return '<tr><th scope="row"><strong>' + esc(b.short) + '</strong><div class="tiny muted">' + esc(b.label) + '</div></th>' +
      '<td><span class="pill ' + pillCls + '">' + pillIcon + esc(c.status) + '</span></td>' +
      '<td class="num">' + membersText + '</td><td>' + note + '</td><td>' + action + '</td></tr>';
  }).join('');
  return '<div class="profile-cv-panel"><h3>' + (kind === 2 ? 'CSPMC &amp; sub-committees' : 'Volunteer committees') + '</h3>' +
    '<div class="pmeasures"><span>Encoded in KCIS <b>' + n(encoded) + '/' + n(items.length) + '</b></span><span>Total members <b>' + n(totalMembers) + '</b></span></div>' +
    '<p class="tiny muted">A committee counts as encoded for Fully complete and PEA Clearance once at least one member is in KCIS; composition rules appear under Notes.</p>' +
    '<div class="table-wrap"><table class="grid profile-cv-modal-table"><thead><tr><th>Sub-committee</th><th>Status</th><th class="num">Members</th><th>Notes</th><th><span class="sr-only">Inspect</span></th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>' +
    '<div class="row-actions pcv-panel-actions">' + profileButton('profile-home', 'Open Volunteer checklist →', 'cvmap') +
    (row.group ? profileButton('profile-panel-movs', 'Inspect MOV checklist →') : '') + '</div></div>';
}
function profileCvRows(model, activity, rows, lines) {
  var groups = PROFILE_CV_GROUPS[activity.code]; if (!groups) return '';
  var out = profileCvOutput(model, activity.code);
  return groups.map(function (g, gi) {
    var v = 0, t = 0, last = gi === groups.length - 1;
    var cells = lines.map(function (l, i) {
      var s = profileCvCellState(out, g, l, rows[i]);
      if (s.x) { v += s.x.v; t += s.x.t; }
      var title = l.name + ' · ' + activity.label + ' · ' + g.label + ': ' + s.label;
      if (s.x && s.x.t > 1 && rows[i] && rows[i].key) {
        var id = 'profile-check-' + encodeURIComponent(rows[i].key + '|cv');
        return '<td><button type="button" id="' + attr(id) + '" class="pcheck-cell pt-' + s.css + '" data-act="profile-cell" data-row="' + attr(rows[i].key) + '" data-kind="cv" title="' + attr(title + '. Click to inspect sub-committees.') + '" aria-label="' + attr(title + '. Click to inspect sub-committees') + '">' + esc(s.text) + '</button></td>';
      }
      return '<td><span class="pcheck-cell pt-' + s.css + '" title="' + attr(title) + '" aria-label="' + attr(title) + '">' + esc(s.text) + '</span></td>';
    }).join('');
    return '<tr class="pcheck-row pcheck-cv' + (last ? ' pcheck-divider' : '') + '"><th scope="row" class="pmap-form" title="' + attr(g.label + ' in KCIS (Volunteer List)') + '">' + esc(g.label) + '</th>' + cells +
      '<td class="pmap-total">' + (out.assessed ? v + '/' + t : 'Not assessed') + '</td></tr>';
  }).join('');
}
// Combined checklist: activities in sequence, one column per location.
// Municipality MOV checklist: one row per activity (sequence) and MOV form under it, one column per location.
function profileReqTable(model, acts, lines) {
  var head = '<tr><th scope="col" class="pmap-corner">Activity · check</th>' + lines.map(function (l) {
    return profileLocationHead(l.municipal ? l.name + ' (municipal)' : l.name, l.municipal ? '' : l.key, model.movImported && l.required ? l.submitted + '/' + l.required : '—');
  }).join('') + '<th scope="col" class="pmap-corner pmap-endcol">Total shown</th></tr>';
  var body = acts.map(function (a, i) {
    var ready = 0, total = 0;
    lines.forEach(function (l) { var g = l.groups[i]; if (g.row) { total++; if (g.state && g.state.css === 'ok') ready++; } });
    var group = '<tr class="pmap-grouprow"><th scope="rowgroup"><button type="button" class="pmap-colhead left" data-act="profile-activity" data-v="' + attr(a.code) + '" title="Open ' + attr(a.label) + '"><span class="pmap-seq">' + (a.appraisal ? 'Follow-up' : 'Seq ' + esc(a.seq)) + '</span>' + esc(a.label) + '</button>' +
      '<span class="pmap-colstat">' + (a.requirements.length ? (model.movImported ? ready + ' of ' + total + ' MOV-ready' : 'MOVs not assessed') : 'MOVs not configured') + '</span></th><td colspan="' + (lines.length + 1) + '"></td></tr>';
    return group + profileCheckRows(model, lines.map(function (l) { return l.groups[i].row; }), a) + profileCvRows(model, a, lines.map(function (l) { return l.groups[i].row; }), lines) + a.requirements.map(function (def, j) {
      var submitted = 0, applicable = 0;
      var cells = lines.map(function (l) {
        var g = l.groups[i], c = g.cells[j];
        if (!g.row) return '<td><span class="pmap-void" title="Not configured"></span></td>';
        if (model.movImported && c.status !== 'Not applicable') { applicable++; if (c.status === 'Submitted') submitted++; }
        return '<td>' + profileReqTile(g.row, c.def, c.status, g.row.expected || g.row.appraisal ? '' : 'outside') + '</td>';
      }).join('');
      return '<tr><th scope="row" class="pmap-form">' + esc(def.name) + '</th>' + cells + '<td class="pmap-total">' + (model.movImported ? '<b>' + submitted + '</b>/' + applicable : '—') + '</td></tr>';
    }).join('');
  }).join('');
  return '<div class="profile-grid-wrap pmap-wrap"><table class="pmap pmap-flip pcheck-table' + (lines.length < 4 ? ' pmap-narrow' : '') + '"><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
}
function profileMovMapHtml(model) {
  var data = profileMapData(model, true), f = profileMapFilters();
  if (!data.acts.length) return '<div class="msg info">No activities are configured for this stage.</div>';
  var hasMovs = data.acts.some(function (a) { return a.requirements.length; });
  var lines = profileMapLines(data, f), chips = [['', 'All barangays'], ['attention', 'Needs follow-up'], ['notEncoded', 'Not encoded'], ['noAttendees', 'Without attendees']];
  if (hasMovs) chips = chips.concat([['due', 'MOV due'], ['complete', 'All MOVs submitted']]);
  return '<div class="card pmap-card"><div class="pseq-head"><div><h3>Activity &amp; MOV checklist</h3><p class="tiny muted">Encoding, attendance and each MOV form by barangay. Click a mark for details.</p></div><div class="row-actions">' +
    profileButton('profile-map-export', 'Export checklist') + '</div></div>' +
    (!model.trackerImported ? '<div class="msg info">Import Activity Tracker to assess encoding and attendance.</div>' : '') +
    (hasMovs && !model.movImported ? '<div class="msg warn">Import KCIS MOV attachments to assess MOV submission.</div>' : '') +
    (!hasMovs ? '<div class="msg info">Encoding and attendance are available for this stage. MOV requirements are not configured.</div>' : '') +
    '<div class="pfilters"><label class="field psearch"><span>Find barangay</span><input id="profile-map-search" type="search" value="' + attr(f.search) + '" placeholder="Search barangay…"></label>' +
    '<label class="field"><span>Show</span><select data-profile-map-filter="show" aria-label="Show barangays">' + chips.map(function (c) { return movOption(c[0], c[1], f.show === c[0]); }).join('') + '</select></label>' +
    '<label class="field"><span>Sort</span><select data-profile-map-filter="sort">' + movOption('name', 'Barangay A–Z', f.sort === 'name') + (hasMovs ? movOption('ready', 'Least MOVs submitted first', f.sort === 'ready') : '') + '</select></label></div>' +
    '<details class="pcheck-help"><summary>Legend &amp; counting rules</summary><p class="tiny muted">Activity checks: ✓ yes · ○ no · — not assessed or not encoded · N/A not an attendance activity. Click a mark to inspect its records.</p>' +
    (hasMovs ? profileTileLegend(['ok', 'due', 'pending', 'na', 'none']) : '') +
    '<p class="tiny muted">Totals use the locations shown. Activity totals use expected locations. MOV totals include applicable outside-target obligations (dashed marks). Municipal activities are listed separately.</p></details>' +
    (data.brgyActs.length ? '<h4 class="pmap-section">Barangay activities <span class="tiny muted">' + lines.length + ' of ' + data.lines.length + ' barangays</span></h4>' +
      (lines.length ? profileReqTable(model, data.brgyActs, lines) : '<div class="msg info">No barangays match these filters.</div>') : '') +
    (data.muniActs.length ? '<h4 class="pmap-section">Municipal activities &amp; follow-up</h4>' + profileReqTable(model, data.muniActs, [data.muni]) : '') + '</div>';
}
function profileMapExportRows(model) {
  if (!model || !profileAllowed(model.key)) return [];
  // Same orientation as the checklist: one row per activity and MOV form, one column per location.
  var data = profileMapData(model, true), lines = [data.muni].concat(profileMapLines(data, profileMapFilters()));
  var head = ['Province', 'Municipality', 'Seq', 'Activity', 'Check / MOV form'].concat(lines.map(function (l) { return l.municipal ? l.name + ' (municipal level)' : l.name; })).concat(['Total shown']);
  var out = [head];
  data.acts.forEach(function (a) {
    var checkRows = lines.map(function (l) { var g = l.groups.filter(function (x) { return x.act === a; })[0]; return g && g.row; });
    PROFILE_CHECKS.forEach(function (check) {
      out.push([model.province, model.municipality, a.appraisal ? 'Follow-up' : a.seq, a.label, check[1]].concat(checkRows.map(function (r) { return r ? profileCheck(model, r, check[0]).value : ''; })).concat([profileCheckTotal(model, checkRows, check[0])]));
    });
    if (PROFILE_CV_GROUPS[a.code]) {
      var cvOut = profileCvOutput(model, a.code);
      PROFILE_CV_GROUPS[a.code].forEach(function (g) {
        var v = 0, t = 0;
        var values = lines.map(function (l, i) { var s = profileCvCellState(cvOut, g, l, checkRows[i]); if (s.x) { v += s.x.v; t += s.x.t; } return checkRows[i] ? s.value : ''; });
        out.push([model.province, model.municipality, a.seq, a.label, g.label].concat(values).concat([cvOut.assessed ? v + '/' + t : 'Not assessed']));
      });
    }
    a.requirements.forEach(function (def) {
      var submitted = 0, applicable = 0;
      var values = lines.map(function (l) {
        var g = l.groups.filter(function (x) { return x.act === a; })[0];
        if (!g || !g.row) return '';
        var status = g.cells.filter(function (x) { return x.def === def; })[0].status;
        if (model.movImported && status !== 'Not applicable') { applicable++; if (status === 'Submitted') submitted++; }
        return status;
      });
      out.push([model.province, model.municipality, a.appraisal ? 'Follow-up' : a.seq, a.label, def.name].concat(values).concat([model.movImported ? submitted + '/' + applicable : 'Not assessed']));
    });
  });
  return out;
}
// ---- Community Volunteer checklist: one row per barangay, one column per committee of the stage.
// Stage 1 reads the BResT and SFMSC status the DQA uses (volunteerSnapshot); Stage 2 counts the CSPMC
// and sub-committee members against each body's rule (Chairperson, minimum members).
var PROFILE_CV_ASSEMBLY = { 1: 'BA1', 2: 'BA2' };
var PROFILE_CV_LABEL = { ok: 'Meets the rules', review: 'Needs fixing', due: 'Not encoded · assembly encoded', pending: 'Not encoded · assembly not yet encoded', none: 'Not assessed' };
function profileCvFilters() { return PROFILE_STATE.filters.__cv || (PROFILE_STATE.filters.__cv = { search: '', show: '', sort: 'name' }); }
function profileCvBodies(stage) {
  if (stage === 3) return [];   // Stage 3 forms no committee: the Stage 2 CSPMC and sub-committees implement the sub-projects
  if (stage === 2) return (typeof STAGE2_BODIES !== 'undefined' ? STAGE2_BODIES : []).map(function (b) {
    return { id: b.id, short: b.short, label: b.name, chairRequired: !!b.chairRequired, chairOnly: !!b.chairOnly, minMembers: b.minMembers || 0, chairRule: b.chairRequired ? 'atLeast1' : 'none', memberMin: 0 };
  });
  // BResT: no size or Chairperson rule (SM1 paras 19–22). SFMSC: exactly one Chairperson and at least two Members
  // (RPMO rule), which also gives the three CVs SM1 para. 43 requires of every CSPMC sub-committee.
  return [{ id: 'BREST', short: 'BResT', label: 'Barangay Resilience Team', snapshot: true, chairRule: 'none', memberMin: 0 },
          { id: 'SFMSC', short: 'SFMSC', label: 'Stakeholder and Feedback Mechanism Sub-Committee', snapshot: true, chairRule: 'exact1', memberMin: 2 }];
}
// The Chairperson and Member halves of a committee mark, each judged against the committee's own rule.
function profileCvRoleCss(body, c, role) {
  if (!c.members) return c.css;
  if (role === 'chair') {
    if (body.chairRule === 'exact1') return c.chairs === 1 ? 'ok' : 'review';
    if (body.chairRule === 'atLeast1') return c.chairs >= 1 ? 'ok' : 'review';
    return 'na';           // no Chairperson rule: an encoded Chairperson is shown, never credited
  }
  if (body.chairOnly) return 'na';
  if (body.memberMin) return c.memberRole >= body.memberMin ? 'ok' : 'review';
  if (body.minMembers) return c.members >= body.minMembers ? 'ok' : 'review';
  return c.others ? 'ok' : 'na';
}
function profileCvChair(v) { return !!v.chair; }
// Named volunteers of the municipality per barangay, each person once (repeated rows are left out).
function profileCvPeople(model) {
  var by = Object.create(null), muni = { sfmc: [] }, list = [];
  try { list = LOADED.volunteers && typeof people === 'function' ? people().volunteers : []; } catch (e) { list = []; }
  list.forEach(function (v) {
    if (v.province !== model.province || v.municipality !== model.municipality) return;
    if (!v.key || (v.flags || []).indexOf('duplicate') !== -1) return;
    var k = profileKey(v), b = by[k] || (by[k] = { all: [], untagged: 0, byBody: {} });
    b.all.push(v);
    if (v.kind === 'NONE') b.untagged++;
    var body = v.kind === 'BREST' || v.kind === 'SFMSC' ? v.kind : v.isStage2 ? v.stage2Body : '';
    if (body) (b.byBody[body] = b.byBody[body] || []).push(v);
    var a = normAlpha(v.committee);
    if (v.kind === 'SEQ1' && a.indexOf('mrest') === -1 && a.indexOf('municipalresilienceteam') === -1) muni.sfmc.push(v);
  });
  return { barangays: by, municipal: muni };
}
function profileCvCell(model, place, body, ppl, stage) {
  var assembly = model.rows[profileKey(place) + '|' + PROFILE_CV_ASSEMBLY[stage]], held = !!(model.trackerImported && assembly && assembly.encoded);
  var list = (ppl && ppl.byBody[body.id]) || [], members = list.length, chairs = list.filter(profileCvChair).length, memberRole = members - chairs, status, reasons = [];
  if (!LOADED.volunteers) return { status: 'Not assessed', css: 'none', chairCss: 'none', memberCss: 'none', members: 0, chairs: 0, memberRole: 0, others: 0, noPosition: 0, reasons: [], held: held };
  if (body.snapshot) {
    var snapRow = profileIndex().barangays[profileKey(place)], s = snapRow && snapRow.volunteers && snapRow.volunteers[body.id];
    status = s ? s.status : 'Not encoded'; reasons = s ? s.reasons || [] : [];
    if (s) { members = s.members; chairs = s.chairs; memberRole = s.memberRole; }
  } else if (!members) status = 'Not encoded';
  else {
    if (body.chairRequired && !chairs) reasons.push('no Chairperson');
    if (body.minMembers && members < body.minMembers) reasons.push(members + ' of ' + body.minMembers + ' minimum members');
    status = reasons.length ? 'Needs fixing' : 'Encoded';
  }
  var css = status === 'Encoded' ? 'ok' : status === 'Needs fixing' ? 'review' : held ? 'due' : 'pending';
  // "Member" counts everyone who is not a Chairperson; noPosition is the part of it with no position encoded.
  var c = { status: status, css: css, members: members, chairs: chairs, memberRole: memberRole, others: Math.max(0, members - chairs), noPosition: Math.max(0, members - chairs - memberRole), reasons: reasons, held: held };
  c.chairCss = profileCvRoleCss(body, c, 'chair'); c.memberCss = profileCvRoleCss(body, c, 'member');
  return c;
}
function profileCvData(model, stage) {
  if (model && model.published && typeof pubProfileCvData === 'function') return pubProfileCvData(model, stage);
  stage = stage || PROFILE_STATE.stage;
  var bodies = profileCvBodies(stage), ppl = profileCvPeople(model);
  var lines = model.barangays.map(function (b) {
    var p = ppl.barangays[profileKey(b)] || { all: [], untagged: 0, byBody: {} };
    var cells = bodies.map(function (body) { return profileCvCell(model, b, body, p, stage); });
    // Stage 1 counts every named 1st BA volunteer (untagged ones too); Stage 2 only the CSPMC and its sub-committees.
    var vols = stage === 2 ? p.all.filter(function (v) { return v.isStage2; }) : p.all.filter(function (v) { return !v.isStage2; });
    var women = vols.filter(function (v) { return v.sex === 'female'; }).length;
    return { name: b.barangay, key: profileKey(b), place: b, cells: cells, total: vols.length, women: women, untagged: p.untagged,
      ok: cells.filter(function (c) { return c.css === 'ok'; }).length, due: cells.some(function (c) { return c.css === 'due'; }),
      review: cells.some(function (c) { return c.css === 'review'; }), missing: cells.some(function (c) { return c.css === 'due' || c.css === 'pending'; }) };
  });
  return { stage: stage, bodies: bodies, lines: lines, municipal: ppl.municipal, loaded: !!LOADED.volunteers };
}
function profileCvShow(l, show) {
  return !show || show === 'attention' && (l.ok < l.cells.length || l.untagged > 0) || show === 'due' && l.due || show === 'review' && l.review ||
    show === 'missing' && l.missing || show === 'untagged' && l.untagged > 0 || show === 'complete' && l.ok === l.cells.length;
}
function profileCvLines(data, f) {
  var q = normSearch(f.search);
  return data.lines.filter(function (l) { return (!q || normSearch(l.name).indexOf(q) !== -1) && profileCvShow(l, f.show); }).sort(function (a, b) {
    if (f.sort === 'least') return a.ok - b.ok || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name);
  });
}
var PROFILE_CV_ROLE = { chair: 'Chairperson', member: 'Member' };
function profileCvRuleText(body, role) {
  if (role === 'chair') return body.chairRule === 'exact1' ? 'exactly 1 Chairperson' : body.chairRule === 'atLeast1' ? 'a Chairperson' : body.id === 'BREST' ? 'no Chairperson required, SM1 paras 19–22' : 'no Chairperson rule';
  if (body.chairOnly) return 'Chairperson only · no Member position required';
  return body.memberMin ? 'at least ' + body.memberMin + ' Members' : body.minMembers ? 'at least ' + body.minMembers + ' CVs in all, SM1 para. 43' : 'no Member rule';
}
function profileCvTitle(l, body, c, role) {
  var count = role === 'chair' ? c.chairs : c.others, css = role === 'chair' ? c.chairCss : c.memberCss;
  var text = l.name + ' · ' + body.short + ' ' + PROFILE_CV_ROLE[role] + ': ';
  if (c.css === 'none') return text + 'Not assessed';
  if (!c.members) return text + 'committee not encoded' + (c.held ? ' (assembly encoded)' : '');
  text += count + ' ' + (role === 'chair' ? 'Chairperson' + (count === 1 ? '' : 's') : 'Member' + (count === 1 ? '' : 's')) + ' · ' + (css === 'ok' ? 'meets the rule' : css === 'review' ? 'needs fixing' : 'not required') + ' (' + profileCvRuleText(body, role) + ')';
  if (role === 'member' && c.noPosition) text += ' · ' + c.noPosition + ' with no position encoded';
  return text;
}
function profileCvPlace(p) { return p.province + '|' + p.municipality + '|' + (p.barangay || ''); }
function profileCvCellHtml(l, body, c, role, published) {
  var css = role === 'chair' ? c.chairCss : c.memberCss, count = role === 'chair' ? c.chairs : c.others;
  var title = profileCvTitle(l, body, c, role), glyph = css === 'review' ? '!' : PROFILE_GLYPH[css];
  if (css === 'none' || published) return '<span class="pcv-cell pt-' + css + '" title="' + attr(title + (published ? ' · Published official count (names stay offline)' : '')) + '">' + glyph + (c.members ? '<b>' + n(count) + '</b>' : '') + '</span>';
  return '<button type="button" class="pcv-cell pt-' + css + '" data-act="profile-cv-cell" data-v="' + attr(profileCvPlace(l.place)) + '" data-body="' + attr(body.id) + '" data-position="' + role + '" title="' + attr(title + '. Click to list them.') + '" aria-label="' + attr(title) + '">' +
    '<span aria-hidden="true">' + glyph + '</span>' + (c.members ? '<b>' + n(count) + '</b>' : '') + '</button>';
}
function profileCvTable(data, lines) {
  var stage1 = data.stage === 1, pub = !!data.published, okIn = function (i) { return lines.filter(function (l) { return l.cells[i].css === 'ok'; }).length; };
  var head = '<tr class="pcv-head1"><th scope="col" rowspan="2" class="pmap-corner">Barangay</th>' + data.bodies.map(function (body, i) {
    var colSpan = body.chairOnly ? 1 : 2;
    var colTitle = body.label + ' · ' + profileCvRuleText(body, 'chair') + (body.chairOnly ? '' : ' · ' + profileCvRuleText(body, 'member'));
    return '<th scope="colgroup" colspan="' + colSpan + '" class="pcv-col pcv-grp" title="' + attr(colTitle) + '"><span class="pcv-colname">' + esc(body.short) + '</span><span class="pmap-colstat">' + (data.loaded ? okIn(i) + '/' + lines.length + ' meet the rules' : '—') + '</span></th>';
  }).join('') + (stage1 ? '<th scope="col" rowspan="2" class="pcv-col pcv-num pcv-grp" title="Named volunteers with no committee tagged in KCIS">No committee</th>' : '') +
    '<th scope="col" rowspan="2" class="pcv-col pcv-num' + (stage1 ? '' : ' pcv-grp') + '" title="Named volunteers, each person counted once">Total CVs</th><th scope="col" rowspan="2" class="pcv-col pcv-num" title="Share of the named volunteers who are women">Women</th>' +
    '<th scope="col" rowspan="2" class="pmap-corner pmap-endcol">Committees</th></tr>' +
    '<tr class="pcv-head2">' + data.bodies.map(function (body) {
      return '<th scope="col" class="pcv-role pcv-grp" title="' + attr(body.short + ': ' + profileCvRuleText(body, 'chair')) + '">Chairperson</th>' +
        (body.chairOnly ? '' : '<th scope="col" class="pcv-role" title="' + attr(body.short + ': ' + profileCvRuleText(body, 'member')) + '">Member</th>');
    }).join('') + '</tr>';
  var body = lines.map(function (l) {
    return '<tr><th scope="row" class="pcv-brgy"><button type="button" class="profile-cell-button" data-act="profile-barangay" data-v="' + attr(l.key) + '" title="Open barangay profile">' + esc(l.name) + '</button></th>' +
      data.bodies.map(function (b, i) {
        return '<td class="pcv-grp">' + profileCvCellHtml(l, b, l.cells[i], 'chair', pub) + '</td>' +
          (b.chairOnly ? '' : '<td>' + profileCvCellHtml(l, b, l.cells[i], 'member', pub) + '</td>');
      }).join('') +
      (stage1 ? '<td class="pcv-num pcv-grp">' + (!data.loaded ? '—' : l.untagged ? (pub ? '<span class="pcv-gap">' + n(l.untagged) + '</span>' : '<button type="button" class="pcv-gap" data-act="profile-cv-cell" data-v="' + attr(profileCvPlace(l.place)) + '" data-body="nocommittee" title="' + attr(l.untagged + ' named volunteer' + (l.untagged === 1 ? '' : 's') + ' with no committee. Click to list them.') + '">' + n(l.untagged) + '</button>') : '<span class="muted">0</span>') + '</td>' : '') +
      '<td class="pcv-num' + (stage1 ? '' : ' pcv-grp') + '">' + (data.loaded ? n(l.total) : '—') + '</td><td class="pcv-num">' + (data.loaded && l.total ? Math.round(l.women / l.total * 100) + '%' : '—') + '</td>' +
      '<td class="pmap-total">' + (data.loaded ? '<b>' + l.ok + '</b>/' + l.cells.length : '—') + '</td></tr>';
  }).join('');
  var sum = function (fn) { return lines.reduce(function (s, l) { return s + fn(l); }, 0); }, total = sum(function (l) { return l.total; }), women = sum(function (l) { return l.women; });
  var foot = '<tr class="pcv-foot"><th scope="row">Total encoded</th>' + data.bodies.map(function (b, i) {
    return '<td class="pcv-num pcv-grp">' + (data.loaded ? n(sum(function (l) { return l.cells[i].chairs; })) : '—') + '</td>' +
      (b.chairOnly ? '' : '<td class="pcv-num">' + (data.loaded ? n(sum(function (l) { return l.cells[i].others; })) : '—') + '</td>');
  }).join('') + (stage1 ? '<td class="pcv-num pcv-grp">' + (data.loaded ? n(sum(function (l) { return l.untagged; })) : '—') + '</td>' : '') +
    '<td class="pcv-num' + (stage1 ? '' : ' pcv-grp') + '">' + (data.loaded ? n(total) : '—') + '</td><td class="pcv-num">' + (data.loaded && total ? Math.round(women / total * 100) + '%' : '—') + '</td>' +
    '<td class="pmap-total">' + (data.loaded ? '<b>' + lines.filter(function (l) { return l.ok === l.cells.length; }).length + '</b> complete' : '—') + '</td></tr>';
  return '<div class="profile-grid-wrap pmap-wrap"><table class="pmap pcv"><thead>' + head + '</thead><tbody>' + body + '</tbody><tfoot>' + foot + '</tfoot></table></div>';
}
function profileCvMunicipalHtml(model, data) {
  if (data.stage !== 1 || !data.loaded) return '';
  var mrest = null;
  try { mrest = typeof mrestStatusOf === 'function' ? mrestStatusOf(model.province, model.municipality) : null; } catch (e) { mrest = null; }
  var none = !mrest || mrest.status === 'none', mCss = none ? 'due' : mrest.status === 'complete' ? 'ok' : 'review';
  var mText = none ? 'Not in KCIS' : mrest.status === 'complete' ? 'Formed' : 'Incomplete';
  var mTitle = 'MResT: ' + mText + (mrest && mrest.gaps && mrest.gaps.length ? ' · missing ' + mrest.gaps.join('; ') : '');
  var sfmc = data.municipal.sfmc.length;
  return '<h4 class="pmap-section">Municipal committees</h4><div class="pcv-muni">' +
    '<button type="button" class="pcv-muni-card pt-' + mCss + '" data-act="profile-go" data-v="mrest" title="' + attr(mTitle + '. Open the MResT module.') + '"><span>MResT</span><strong>' + esc(mText) + '</strong><small>' + n(mrest ? mrest.members || 0 : 0) + ' members in KCIS</small></button>' +
    '<button type="button" class="pcv-muni-card pt-' + (sfmc ? 'ok' : 'pending') + '"' + (data.published ? ' disabled title="Published official SFMC count (member names stay offline)"' : ' data-act="profile-cv-cell" data-v="' + attr(model.province + '|' + model.municipality + '|') + '" data-body="SFMC" title="SFMC (Municipal) members encoded in KCIS. Click to list them."') + '><span>SFMC (Municipal)</span><strong>' + n(sfmc) + '</strong><small>member' + (sfmc === 1 ? '' : 's') + ' in KCIS</small></button></div>';
}
function profileCvMapHtml(model) {
  var data = profileCvData(model), f = profileCvFilters();
  if (!data.bodies.length) return '<div class="msg info">' + (data.stage === 3 ? 'Stage 3 forms no new committees. The CSPMC and sub-committees that carry out the sub-projects are checked on Stage 2.' : 'No committees are configured for this stage.') + '</div>';
  var lines = profileCvLines(data, f), stage1 = data.stage === 1;
  var shows = [['', 'All barangays'], ['attention', 'Needs follow-up'], ['due', 'Not encoded · assembly encoded'], ['missing', 'Any committee not encoded'], ['review', 'Needs fixing']]
    .concat(stage1 ? [['untagged', 'Has volunteers with no committee']] : []).concat([['complete', 'All committees meet the rules']]);
  return '<div class="card pmap-card pcv-card"><div class="pseq-head"><div><h3>Community Volunteer checklist</h3><p class="tiny muted">' + (stage1 ? 'BResT and SFMSC selected at the 1st Barangay Assembly' : 'CSPMC and sub-committees organized at the 2nd Barangay Assembly') + ', by barangay. Click a mark to list its volunteers.</p></div><div class="row-actions">' +
    profileButton('profile-cv-export', 'Export checklist') + '</div></div>' +
    (!data.loaded ? '<div class="msg info">Import the Community Volunteer List to assess the committees.</div>' : '') +
    '<div class="pfilters"><label class="field psearch"><span>Find barangay</span><input id="profile-cv-search" type="search" value="' + attr(f.search) + '" placeholder="Search barangay…"></label>' +
    '<label class="field"><span>Show</span><select data-profile-cv-filter="show" aria-label="Show barangays">' + shows.map(function (c) { return movOption(c[0], c[1], f.show === c[0]); }).join('') + '</select></label>' +
    '<label class="field"><span>Sort</span><select data-profile-cv-filter="sort">' + movOption('name', 'Barangay A–Z', f.sort === 'name') + movOption('least', 'Fewest committees meeting the rules first', f.sort === 'least') + '</select></label></div>' +
    '<details class="pcheck-help"><summary>Legend &amp; counting rules</summary><div class="pmap-legend" aria-label="Committee status legend">' + ['ok', 'review', 'due', 'pending', 'none'].map(function (k) {
      return '<span><i class="pmap-tile pt-' + k + '" aria-hidden="true">' + (k === 'review' ? '!' : PROFILE_GLYPH[k]) + '</i>' + esc(PROFILE_CV_LABEL[k]) + '</span>'; }).join('') + '</div>' +
    '<p class="tiny muted">Each committee has a Chairperson and a Member column (CSPMC is Chairperson-only); the number in a mark is the people encoded in KCIS in that role, each person counted once (Member includes anyone without a Chairperson position). – means the role has no rule for this committee. ' + (stage1 ? 'BResT is encoded once it has a named member; it has no Chairperson (SM1 paras 19–22), so a Chairperson encoded for it shows grey, not ✓. SFMSC needs exactly one Chairperson and at least two Members (RPMO rule; three CVs in all, SM1 para. 43). Not encoded is not the same as not organized.' : 'CSPMC needs a Chairperson (no Member position required); each sub-committee needs a Chairperson and at least 3 CVs (SM1 para. 43; for the CMSC also SM7 Section 1.5.1). The Bookkeeper has no size rule.') + '</p></details>' +
    '<h4 class="pmap-section">Barangay committees <span class="tiny muted">' + lines.length + ' of ' + data.lines.length + ' barangays</span></h4>' +
    (lines.length ? profileCvTable(data, lines) : '<div class="msg info">No barangays match these filters.</div>') + profileCvMunicipalHtml(model, data) + '</div>';
}
function profileCvExportRows(model) {
  if (!model || !profileAllowed(model.key)) return [];
  var data = profileCvData(model), lines = profileCvLines(data, profileCvFilters()), stage1 = data.stage === 1;
  var head = ['Province', 'Municipality', 'Barangay'];
  data.bodies.forEach(function (b) {
    head.push(b.short + ' status', b.short + ' Chairperson');
    if (!b.chairOnly) head.push(b.short + ' Member');
  });
  head = head.concat(stage1 ? ['No committee'] : []).concat(['Total CVs', 'Women', 'Committees meeting the rules']);
  var cellText = function (c, i) {
    var chairOnly = !!(data.bodies[i] && data.bodies[i].chairOnly);
    if (!data.loaded) return chairOnly ? ['Not assessed', ''] : ['Not assessed', '', ''];
    var out = [c.status + (c.reasons.length ? ': ' + c.reasons.join('; ') : ''), c.members ? c.chairs : ''];
    if (!chairOnly) out.push(c.members ? c.others : '');
    return out;
  };
  return [head].concat(lines.map(function (l) {
    return [model.province, model.municipality, l.name].concat([].concat.apply([], l.cells.map(cellText))).concat(stage1 ? [data.loaded ? l.untagged : ''] : [])
      .concat([data.loaded ? l.total : '', data.loaded && l.total ? Math.round(l.women / l.total * 100) + '%' : '', data.loaded ? l.ok + '/' + l.cells.length : '']);
  }));
}
// Open the Volunteers module on one barangay (or the whole municipality) and committee.
function profileOpenVolunteers(place, body, position) {
  var parts = String(place || '').split('|');
  if (typeof VOL_STATE === 'undefined' || parts.length < 3) return;
  VOL_STATE.muni = parts[0] + '|' + parts[1]; VOL_STATE.brgy = parts[2] ? place : '';
  VOL_STATE.body = 'all'; VOL_STATE.position = position === 'chair' || position === 'member' ? position : 'all'; VOL_STATE.sex = 'all'; VOL_STATE.marg = 'all'; VOL_STATE.flag = 'all'; VOL_STATE.search = '';
  if (body === 'BREST' || body === 'SFMSC' || body === 'CMSC' || body === 'CSPMC') VOL_STATE.body = body;
  else if (body === 'nocommittee') VOL_STATE.flag = 'nocommittee';
  else if (body === 'SFMC') VOL_STATE.flag = 'otherbody';
  else if (body) { VOL_STATE.body = 'STAGE2'; if (PEOPLE_FLAGS.volunteers.some(function (f) { return f.id === body; })) VOL_STATE.flag = body; }
  go('volunteers');
}
