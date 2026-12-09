// MODULE 3: COMMUNITY VOLUNTEERS
// ===================================================================

function getVolunteersTriageSummary(list) {
  var l = list || [];
  var total = l.length;
  var women = l.filter(function (v) { return v.sex === 'female'; }).length;
  var men = l.filter(function (v) { return v.sex === 'male'; }).length;
  var chairs = l.filter(function (v) { return v.chair; }).length;
  var ipCount = l.filter(function (v) { return v.ip; }).length;
  var pwdCount = l.filter(function (v) { return v.pwd; }).length;
  var marg = l.filter(function (v) { return v.sex === 'female' || v.ip || v.pwd; }).length;
  var brestCount = l.filter(function (v) { return v.kind === 'BREST'; }).length;
  var stage2Count = l.filter(function (v) { return v.isStage2; }).length;
  var sfmscCount = l.filter(function (v) { return v.kind === 'SFMSC'; }).length;
  var flagged = l.filter(function (v) { return v.flags && v.flags.length > 0; }).length;
  var womenRate = total > 0 ? (women / total) : 0;
  var margRate = total > 0 ? (marg / total) : 0;

  return {
    total: total,
    women: women,
    men: men,
    womenRate: womenRate,
    chairs: chairs,
    ipCount: ipCount,
    pwdCount: pwdCount,
    marg: marg,
    margRate: margRate,
    brestCount: brestCount,
    stage2Count: stage2Count,
    sfmscCount: sfmscCount,
    flagged: flagged
  };
}

function renderVolunteersTriageTray(summary) {
  var isAllGood = summary.womenRate >= 0.5 && summary.flagged === 0;
  var items = [];

  // 1. All Volunteers
  items.push(
    '<button type="button" class="triage-item' + (VOL_STATE.body === 'all' && VOL_STATE.position === 'all' && VOL_STATE.sex === 'all' && VOL_STATE.marg === 'all' && VOL_STATE.flag === 'all' ? ' active-triage' : '') + '" data-act="vol-triage" data-v="all" title="View all encoded community volunteers">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + n(summary.total) + '</span>' +
        '<span class="triage-item-label">Total Encoded Volunteers</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  // 2. Women Representation (>=50%)
  var womenGood = summary.womenRate >= 0.5;
  items.push(
    '<button type="button" class="triage-item ' + (womenGood ? 'triage-good' : 'triage-warn') + (VOL_STATE.sex === 'female' || VOL_STATE.marg === 'women' ? ' active-triage' : '') + '" data-act="vol-triage" data-v="women" title="Filter female volunteers (GSI Target ≥50%)">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + pctText(summary.womenRate) + ' <span class="tiny">(' + n(summary.women) + ')</span></span>' +
        '<span class="triage-item-label">Women (≥50% Target)</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  // 3. Committee Chairs & Leads
  items.push(
    '<button type="button" class="triage-item triage-good' + (VOL_STATE.position === 'chair' ? ' active-triage' : '') + '" data-act="vol-triage" data-v="chair" title="Filter committee chairpersons and sub-committee team leads">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + n(summary.chairs) + '</span>' +
        '<span class="triage-item-label">Chairs &amp; Team Leads</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  // 4. Marginalized Volunteers (Women, IP, PWD)
  items.push(
    '<button type="button" class="triage-item triage-good' + (VOL_STATE.marg === 'ippwd' ? ' active-triage' : '') + '" data-act="vol-triage" data-v="marginalized" title="Filter IP or PWD community volunteers">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + n(summary.ipCount + summary.pwdCount) + '</span>' +
        '<span class="triage-item-label">IP &amp; PWD Volunteers</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  // 5. Cross-check Flags / Review
  if (summary.flagged > 0) {
    items.push(
      '<button type="button" class="triage-item triage-bad' + (VOL_STATE.flag === 'has_flags' ? ' active-triage' : '') + '" data-act="vol-triage" data-v="flagged" title="Filter volunteers with data anomalies or policy flags">' +
        '<div class="triage-item-info">' +
          '<span class="triage-item-count">' + n(summary.flagged) + '</span>' +
          '<span class="triage-item-label">Cross-check Flags</span>' +
        '</div>' +
        '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
      '</button>'
    );
  }

  return (
    '<div class="triage-tray">' +
      '<div class="triage-header">' +
        '<div class="triage-title">' +
          icon('users') + ' <span>Community Volunteers Action Center</span>' +
        '</div>' +
        '<div class="triage-status ' + (isAllGood ? 'status-good' : 'status-warn') + '">' +
          icon(isAllGood ? 'check-circle-2' : 'alert-circle') +
          '<span>' + (isAllGood ? 'Inclusive Quorum Met (≥50% Women)' : (summary.womenRate < 0.5 ? 'Women quota under 50% target' : 'Review ' + summary.flagged + ' flagged records')) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="triage-grid">' +
        items.join('') +
      '</div>' +
    '</div>'
  );
}

/** The hook must run on every exit of the render, empty states included: arriving
 *  here from a municipality profile with no Community Volunteer List loaded still
 *  needs its way back. Hence a wrapper rather than a call at the tail. */
function renderVolunteers() {
  var result = renderVolunteersBody();
  afterPageRender('volunteers');
  return result;
}
function renderVolunteersBody() {
  var body = $('vol-body');
  if (!body) return;
  if (!LOADED.volunteers) { body.innerHTML = '<div class="card"><p class="muted">Load the Community Volunteer List first.</p></div>'; return; }
  var P = people(), isMuni = isMunicipalUser(), key = homeKey();
  var activeMuni = isMuni ? key : (VOL_STATE.muni || key || '');
  var inScope = pScopeTest(activeMuni);
  var list = P.volunteers.filter(inScope);

  // Municipalities dropdown (for RPMO)
  var munis = baselineMunis();
  var mOpts = '<option value="">All Municipalities</option>';
  munis.forEach(function (m) {
    var v = m.province + '|' + m.municipality;
    mOpts += '<option value="' + attr(v) + '"' + (activeMuni === v ? ' selected' : '') + '>' + esc(m.municipality) + ' (' + esc(m.province) + ')</option>';
  });

  // Barangays in scope
  var brgys = ((SNAP && SNAP.barangayRows) || readBaseline().rows).filter(function (b) { return !activeMuni || b.province + '|' + b.municipality === activeMuni; })
    .sort(function (a, b) { return a.municipality.localeCompare(b.municipality) || a.barangay.localeCompare(b.barangay); });
  var bOpts = '<option value="">All Barangays</option>' + brgys.map(function (b) {
    var v = b.province + '|' + b.municipality + '|' + b.barangay;
    return '<option value="' + attr(v) + '"' + (VOL_STATE.brgy === v ? ' selected' : '') + '>' + esc(b.barangay) + '</option>';
  }).join('');

  // Filtering
  var q = normSearch(VOL_STATE.search.trim());
  var filtered = list.filter(function (v) {
    if (VOL_STATE.brgy && (v.province + '|' + v.municipality + '|' + v.barangay !== VOL_STATE.brgy)) return false;
    if (VOL_STATE.body === 'BREST' && v.kind !== 'BREST') return false;
    if (VOL_STATE.body === 'SFMSC' && v.kind !== 'SFMSC') return false;
    if (VOL_STATE.body === 'STAGE2' && !v.isStage2) return false;
    if (VOL_STATE.body === 'CMSC' && v.stage2Body !== 'CMSC') return false;
    if (VOL_STATE.body === 'CSPMC' && v.stage2Body !== 'CSPMC') return false;
    if (VOL_STATE.body === 'OTHER' && (v.kind === 'BREST' || v.kind === 'SFMSC' || v.isStage2)) return false;
    if (VOL_STATE.position === 'chair' && !v.chair) return false;
    if (VOL_STATE.position === 'member' && v.chair) return false;
    if (VOL_STATE.sex !== 'all' && v.sex !== VOL_STATE.sex) return false;
    if (VOL_STATE.marg === 'women' && v.sex !== 'female') return false;
    if (VOL_STATE.marg === 'ip' && !v.ip) return false;
    if (VOL_STATE.marg === 'pwd' && !v.pwd) return false;
    if (VOL_STATE.marg === 'ippwd' && !v.ip && !v.pwd) return false;
    if (VOL_STATE.flag === 'has_flags') {
      if (!v.flags || v.flags.length === 0) return false;
    } else if (VOL_STATE.flag && VOL_STATE.flag !== 'all') {
      var fDef = PEOPLE_FLAGS.volunteers.filter(function (f) { return f.id === VOL_STATE.flag; })[0];
      if (fDef) {
        if (typeof fDef.test === 'function') {
          if (!fDef.test(v)) return false;
        } else if ((v.flags || []).indexOf(VOL_STATE.flag) === -1) {
          return false;
        }
      }
    }
    if (q && v.q.indexOf(q) === -1) return false;
    return true;
  });

  // KPIs & Summary
  var summary = getVolunteersTriageSummary(list);
  var totalVol = list.length;
  var womenCount = summary.women;
  var margCount = summary.marg;
  var chairCount = summary.chairs;
  var brgysWithVol = {};
  list.forEach(function (v) { brgysWithVol[v.province + '|' + v.municipality + '|' + v.barangay] = true; });

  // Sorting
  var curCol = VOL_STATE.sortCol || 'name';
  var curDir = VOL_STATE.sortDir || 'asc';
  var vExt = {
    name: function (v) { return v.name; },
    sex: function (v) { return v.sex; },
    ippwd: function (v) { return [v.ip ? 'IP' : '', v.pwd ? 'PWD' : ''].filter(Boolean).join(', '); },
    committee: function (v) { return v.body || v.committee; },
    position: function (v) { return v.chair ? 2 : (v.position ? 1 : 0); },
    brgy: function (v) { return v.barangay; },
    muni: function (v) { return v.municipality; },
    start: function (v) { return v.start || ''; },
    flags: function (v) { return (v.flags || []).join(' '); }
  };
  var sorted = tblSort(filtered, curCol, curDir, vExt);
  var shown = sorted.slice(0, VOL_STATE.limit);

  var rowsHtml = shown.map(function (v) {
    return '<tr>' +
      '<td class="sticky"><strong>' + nameCell(v) + '</strong></td>' +
      '<td>' + esc(v.sex || '—') + '</td>' +
      '<td>' + (v.ip ? '<span class="pill idle">IP</span> ' : '') + (v.pwd ? '<span class="pill idle">PWD</span>' : (!v.ip ? '—' : '')) + '</td>' +
      '<td>' + (v.body ? '<strong>' + esc(v.body) + '</strong>' : esc(v.committee || '—')) + '</td>' +
      '<td>' + (v.chair ? '<span class="pill good">👑 ' + esc(v.position) + '</span>' : esc(v.position || '—')) + '</td>' +
      '<td>' + placeCell(v) + '</td>' +
      (!isMuni ? '<td>' + esc(v.municipality) + '</td>' : '') +
      '<td>' + esc(v.start || '—') + '</td>' +
      '<td>' + flagPills(v) + '</td>' +
    '</tr>';
  }).join('');

  var th = function (col, label, num, sub, title, sticky, extraClass, term, tooltip) {
    return sortTh({
      col: col,
      curCol: curCol,
      dir: curDir,
      label: label,
      num: num,
      sub: sub,
      title: title,
      sticky: sticky,
      act: 'vol-sort',
      extraClass: extraClass,
      term: term,
      tooltip: tooltip
    });
  };

  var vq = normSearch(VOL_STATE.search.trim());
  var baseVols = list.filter(function (r) {
    if (VOL_STATE.brgy && (r.province + '|' + r.municipality + '|' + r.barangay !== VOL_STATE.brgy)) return false;
    if (vq && r.q.indexOf(vq) === -1) return false;
    return true;
  });

  var bodyMatches = function (r, code) {
    if (code === 'all') return true;
    if (code === 'BREST') return r.kind === 'BREST';
    if (code === 'SFMSC') return r.kind === 'SFMSC';
    if (code === 'STAGE2') return !!r.isStage2;
    if (code === 'CMSC') return r.stage2Body === 'CMSC';
    if (code === 'OTHER') return r.kind !== 'BREST' && r.kind !== 'SFMSC' && !r.isStage2;
    return true;
  };

  var bodyCards = [
    ['all', 'All Committees'],
    ['BREST', 'BResT (Stage 1)'],
    ['STAGE2', 'CSPMC & Sub-Comms'],
    ['CMSC', 'CMSC (Monitoring)'],
    ['SFMSC', 'SFMSC'],
    ['OTHER', 'Other Bodies']
  ].map(function (b) {
    var cnt = baseVols.filter(function (r) {
      if (!bodyMatches(r, b[0])) return false;
      if (VOL_STATE.position === 'chair' && !r.chair) return false;
      if (VOL_STATE.position === 'member' && r.chair) return false;
      return true;
    }).length;
    return '<button type="button" class="filter-card' + (VOL_STATE.body === b[0] ? ' active' : '') + '" data-act="vol-body" data-v="' + b[0] + '">' +
      '<span class="fc-label">' + esc(b[1]) + '</span>' +
      '<span class="fc-count">' + n(cnt) + '</span>' +
    '</button>';
  }).join('');

  var posCards = [
    ['all', 'All Roles'],
    ['chair', 'Chairpersons / Leads'],
    ['member', 'Members']
  ].map(function (p) {
    var cnt = baseVols.filter(function (r) {
      if (!bodyMatches(r, VOL_STATE.body)) return false;
      if (p[0] === 'chair' && !r.chair) return false;
      if (p[0] === 'member' && r.chair) return false;
      return true;
    }).length;
    var col = p[0] === 'chair' ? 'fc-good' : '';
    return '<button type="button" class="filter-card' + (col ? ' ' + col : '') + (VOL_STATE.position === p[0] ? ' active' : '') + '" data-act="vol-pos" data-v="' + p[0] + '">' +
      '<span class="fc-label">' + esc(p[1]) + '</span>' +
      '<span class="fc-count">' + n(cnt) + '</span>' +
    '</button>';
  }).join('');

  var quickVolunteerChips = '<div class="quick-filter-bar">' +
    '<span class="tiny text-muted" style="font-weight:700;margin-right:4px;">Quick Presets:</span>' +
    '<button type="button" class="quick-filter-chip' + (VOL_STATE.body === 'all' && VOL_STATE.position === 'all' && VOL_STATE.sex === 'all' && VOL_STATE.marg === 'all' && VOL_STATE.flag === 'all' ? ' active' : '') + '" data-act="vol-chip" data-type="body" data-v="all">' +
      '<span>All Volunteers</span> <span class="tiny" style="opacity:0.85">(' + n(baseVols.length) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip' + (VOL_STATE.body === 'BREST' ? ' active' : '') + '" data-act="vol-chip" data-type="body" data-v="BREST">' +
      '<span>BResT (Stage 1)</span> <span class="tiny" style="opacity:0.85">(' + n(baseVols.filter(function (r) { return r.kind === 'BREST'; }).length) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip' + (VOL_STATE.body === 'STAGE2' ? ' active' : '') + '" data-act="vol-chip" data-type="body" data-v="STAGE2">' +
      '<span>CSPMC &amp; Sub-Comms</span> <span class="tiny" style="opacity:0.85">(' + n(baseVols.filter(function (r) { return r.isStage2; }).length) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip' + (VOL_STATE.body === 'SFMSC' ? ' active' : '') + '" data-act="vol-chip" data-type="body" data-v="SFMSC">' +
      '<span>SFMSC</span> <span class="tiny" style="opacity:0.85">(' + n(baseVols.filter(function (r) { return r.kind === 'SFMSC'; }).length) + ')</span>' +
    '</button>' +
    '<span style="color:var(--border-strong);margin:0 2px">|</span>' +
    '<button type="button" class="quick-filter-chip chip-good' + (VOL_STATE.position === 'chair' ? ' active' : '') + '" data-act="vol-chip" data-type="pos" data-v="chair">' +
      '<span>👑 Chairs / Leads</span> <span class="tiny" style="opacity:0.85">(' + n(baseVols.filter(function (r) { return r.chair; }).length) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip chip-good' + (VOL_STATE.sex === 'female' ? ' active' : '') + '" data-act="vol-chip" data-type="sex" data-v="female">' +
      '<span>👩 Women</span> <span class="tiny" style="opacity:0.85">(' + n(baseVols.filter(function (r) { return r.sex === 'female'; }).length) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip' + (VOL_STATE.marg === 'ippwd' ? ' active' : '') + '" data-act="vol-chip" data-type="marg" data-v="ippwd">' +
      '<span>👥 IP / PWD</span> <span class="tiny" style="opacity:0.85">(' + n(baseVols.filter(function (r) { return r.ip || r.pwd; }).length) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip chip-warn' + (VOL_STATE.flag === 'has_flags' ? ' active' : '') + '" data-act="vol-chip" data-type="flag" data-v="has_flags">' +
      '<span>⚠️ Flags</span> <span class="tiny" style="opacity:0.85">(' + n(baseVols.filter(function (r) { return r.flags && r.flags.length > 0; }).length) + ')</span>' +
    '</button>' +
  '</div>';

  var scopeBanner = isMuni
    ? '<div class="static-val">' + icon('map-pin') + ' <span>Municipality: <strong>' + esc(home().municipality) + '</strong> (' + esc(home().province) + ')</span></div>'
    : '<label class="field"><span>Municipality</span><select data-act="vol-muni">' + mOpts + '</select></label>';

  var subNav = '<div class="sub-nav-tabs">' +
    '<button type="button" class="sub-nav-btn active">' + icon('users') + ' <span>Community Volunteers</span></button>' +
    '<button type="button" class="sub-nav-btn" data-go="brest">' + icon('shield') + ' <span>BResT Teams</span></button>' +
    '<button type="button" class="sub-nav-btn" data-go="cspmc">' + icon('layers') + ' <span>CSPMC &amp; Sub-Committees (Stage 2)</span></button>' +
  '</div>';

  body.innerHTML = subNav + (typeof renderDqaBreadcrumb === 'function' ? renderDqaBreadcrumb() : '') +
    '<div class="card">' +
      '<div class="card-head">' +
        '<div>' +
          '<div class="head-line"><h2>Community Volunteers &amp; Committees</h2><details class="head-info"><summary title="About this page" aria-label="About this page">i</summary>' +
          '<div class="muted head-info-body">' + (isMuni ? 'Dedicated volunteer directory for <strong>' + esc(home().municipality) + '</strong>.' : 'Region-wide community volunteer rosters.') + ' Tracks BResT, SFMSC, Stage 2 committees, GSI inclusion metrics (≥50% women), and committee chairpersons. Individual attendance cross-checks are unavailable from Activity Tracker summaries.</div></details></div>' +
        '</div>' +
        '<div class="row-actions" style="margin:0"><button class="btn ghost btn-sm" data-act="vol-export">' + icon('download') + ' <span>Export Volunteers CSV</span></button></div>' +
      '</div>' +
      kpiPageLink('volunteers', activeMuni) +
      '<div class="toolbar-row"><div class="filters" style="margin:0;flex:1">' +
        scopeBanner +
        '<label class="field"><span>Barangay</span><select data-act="vol-brgy">' + bOpts + '</select></label>' +
        '<label class="field" style="flex:1"><span>Search</span><input type="search" id="vol-search" value="' + attr(VOL_STATE.search) + '" placeholder="Volunteer name, committee, position…"></label>' +
        (VOL_STATE.muni || VOL_STATE.brgy || VOL_STATE.body !== 'all' || VOL_STATE.position !== 'all' || VOL_STATE.sex !== 'all' || VOL_STATE.marg !== 'all' || VOL_STATE.flag !== 'all' || VOL_STATE.search ? '<button type="button" class="btn ghost btn-sm" data-act="vol-reset">' + icon('rotate-ccw') + ' <span>Reset</span></button>' : '') +
      '</div><span class="tiny">Showing <strong>' + n(shown.length) + '</strong> of <strong>' + n(sorted.length) + '</strong></span></div>' +
      quickVolunteerChips +
      '<div class="filter-cards" style="margin-top:10px;margin-bottom:12px">' + bodyCards + '<span class="sep" style="margin:0 4px;color:var(--border-strong)">|</span>' + posCards + '</div>' +
      '<div class="table-wrap"><table class="grid"><thead><tr>' +
        th('name', 'Volunteer Name', false, null, 'Official volunteer name in KCIS Community Volunteers list', true) +
        th('sex', 'Sex', false, null, null, false, '', 'femaleratio', 'Gender / Sex. GSI policy targets at least 50% female participation') +
        th('ippwd', 'IP / PWD', false, null, null, false, '', 'marginalized', 'Sectoral tags: Indigenous Peoples or Persons with Disability') +
        th('committee', 'Committee', false, null, 'Designated community body or sub-committee') +
        th('position', 'Position', false, null, 'Elected or designated role within committee') +
        th('brgy', 'Barangay', false, null, 'Barangay of volunteer service') +
        (!isMuni ? th('muni', 'Municipality', false, null, 'Local Government Unit') : '') +
        th('start', 'Term Start', false, null, 'Start date or election date recorded') +
        th('flags', 'Cross-check Flags', false, null, 'Volunteer profile and committee checks; individual attendance is unavailable') +
      '</tr></thead><tbody>' + (rowsHtml || '<tr><td colspan="10" class="empty-state">No volunteers match these filters.</td></tr>') + '</tbody></table></div>' +
      (shown.length < sorted.length ? '<div class="row-actions" style="margin-top:12px"><button class="btn ghost btn-sm" data-act="vol-more">Show ' + Math.min(100, sorted.length - shown.length) + ' more</button><span class="tiny">Showing ' + n(shown.length) + ' of ' + n(sorted.length) + '</span></div>' : '') +
    '</div>';

  bindSearch('vol-search', function (v) { VOL_STATE.search = v; VOL_STATE.limit = 100; renderVolunteers(); });
  refreshIcons($('vol-body'));
}

// ===================================================================

function exportVolunteersCsv() {
  var P = people(), isMuni = isMunicipalUser(), key = homeKey();
  var activeMuni = isMuni ? key : (VOL_STATE.muni || key || '');
  var list = P.volunteers.filter(pScopeTest(activeMuni));
  var head = ['Name', 'Sex', 'IP', 'PWD', 'Committee Body', 'Committee Full', 'Position', 'Is Chair', 'Barangay', 'Municipality', 'Province', 'Term Start', 'Flags'];
  var rows = list.map(function (v) {
    return [v.name, v.sex, v.ip ? 'Yes' : 'No', v.pwd ? 'Yes' : 'No', v.body, v.committee, v.position, v.chair ? 'Yes' : 'No', v.barangay, v.municipality, v.province, v.start, (v.flags || []).join('; ')];
  });
  downloadCsv('PCRP_volunteers_' + (activeMuni ? activeMuni.replace(/[^A-Za-z0-9]+/g, '_') : 'region') + '_' + stamp() + '.csv', csvOf([head].concat(rows)));
}

// ---- events ---------------------------------------------------------
registerActions('volunteers.js', {
  owns: ['vol-'],
  click: volunteersClickAction,
  change: volunteersChangeAction
});
registerPage('volunteers', { owner: 'volunteers.js', render: function () { renderVolunteers() } });

function volunteersClickAction(act, v, t, ev) {
  if (t.tagName === 'SELECT') return;

  if (act === 'vol-triage') {
    if (v === 'all') {
      VOL_STATE.body = 'all'; VOL_STATE.position = 'all'; VOL_STATE.sex = 'all'; VOL_STATE.marg = 'all'; VOL_STATE.flag = 'all'; VOL_STATE.search = '';
    } else if (v === 'women') {
      VOL_STATE.sex = 'female'; VOL_STATE.position = 'all'; VOL_STATE.marg = 'all'; VOL_STATE.flag = 'all';
    } else if (v === 'chair') {
      VOL_STATE.position = 'chair'; VOL_STATE.sex = 'all'; VOL_STATE.marg = 'all'; VOL_STATE.flag = 'all';
    } else if (v === 'marginalized') {
      VOL_STATE.marg = 'ippwd'; VOL_STATE.sex = 'all'; VOL_STATE.position = 'all'; VOL_STATE.flag = 'all';
    } else if (v === 'flagged') {
      VOL_STATE.flag = 'has_flags'; VOL_STATE.sex = 'all'; VOL_STATE.position = 'all'; VOL_STATE.marg = 'all';
    }
    VOL_STATE.limit = 100;
    renderVolunteers();
  }
  else if (act === 'vol-chip') {
    var cType = t.getAttribute('data-type');
    if (cType === 'body') { VOL_STATE.body = v; }
    else if (cType === 'pos') { VOL_STATE.position = (VOL_STATE.position === v ? 'all' : v); }
    else if (cType === 'sex') { VOL_STATE.sex = (VOL_STATE.sex === v ? 'all' : v); }
    else if (cType === 'marg') { VOL_STATE.marg = (VOL_STATE.marg === v ? 'all' : v); }
    else if (cType === 'flag') { VOL_STATE.flag = (VOL_STATE.flag === v ? 'all' : v); }
    VOL_STATE.limit = 100;
    renderVolunteers();
  }
  else if (act === 'vol-body') { VOL_STATE.body = v; VOL_STATE.limit = 100; renderVolunteers(); }
  else if (act === 'vol-pos') { VOL_STATE.position = v; VOL_STATE.limit = 100; renderVolunteers(); }
  else if (act === 'vol-sort') {
    var vCol = t.getAttribute('data-col');
    if (VOL_STATE.sortCol === vCol) VOL_STATE.sortDir = VOL_STATE.sortDir === 'asc' ? 'desc' : 'asc';
    else { VOL_STATE.sortCol = vCol; VOL_STATE.sortDir = 'asc'; }
    renderVolunteers();
  }
  else if (act === 'vol-reset') { VOL_STATE.brgy = ''; VOL_STATE.body = 'all'; VOL_STATE.position = 'all'; VOL_STATE.sex = 'all'; VOL_STATE.marg = 'all'; VOL_STATE.flag = 'all'; VOL_STATE.search = ''; renderVolunteers(); }
  else if (act === 'vol-more') { VOL_STATE.limit += 100; renderVolunteers(); }
  else if (act === 'vol-export') exportVolunteersCsv();

  // BResT
}

function volunteersChangeAction(act, v, t, ev) {
  if (act === 'vol-muni') { VOL_STATE.muni = t.value; VOL_STATE.brgy = ''; renderVolunteers(); }
  else if (act === 'vol-brgy') { VOL_STATE.brgy = t.value; renderVolunteers(); }
}
