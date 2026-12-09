// MODULE 4: BResT (Barangay Resilience Team Dedicated Module)
// ===================================================================

function quotaMiniProgressBar(count, total, targetRate, targetLabel) {
  if (!total || total <= 0) {
    return '<span class="tiny text-muted">—</span>';
  }
  var rate = count / total;
  var pct = Math.max(0, Math.min(100, Math.round(rate * 100)));
  var isMet = rate >= targetRate;
  var statusCls = isMet ? 'is-met' : 'is-below';
  var colorVar = isMet ? 'var(--good-text)' : 'var(--warn-text)';
  var targetPct = Math.round(targetRate * 100);

  return (
    '<div class="quota-mini-cell" title="' + attr(n(count) + ' of ' + n(total) + ' (' + pct + '%). ' + targetLabel) + '">' +
      '<div class="quota-label-row">' +
        '<strong style="color:' + colorVar + '">' + n(count) + ' <span class="tiny" style="font-size:10.5px">(' + pct + '%)</span></strong>' +
        '<span class="tiny muted" style="font-size:9.5px">' + targetPct + '% req</span>' +
      '</div>' +
      '<div class="quota-progress-wrap">' +
        '<div class="quota-progress-bar ' + statusCls + '" style="width:' + pct + '%;' + (isMet ? 'background:var(--good);' : 'background:var(--warn);') + '"></div>' +
        '<div class="quota-threshold-marker" style="left:' + targetPct + '%;" title="Target: ' + targetPct + '%"></div>' +
      '</div>' +
    '</div>'
  );
}

function getBrestTriageSummary(brgys, brestVols) {
  var bList = brgys || [];
  var vList = brestVols || [];
  var totalBrgys = bList.length;
  var encodedBrgys = 0;
  var needsFixBrgys = 0;
  var notEncodedBrgys = 0;
  var totalVols = vList.length;
  var womenVols = vList.filter(function (v) { return v.sex === 'female'; }).length;
  var margVols = vList.filter(function (v) { return v.sex === 'female' || v.ip || v.pwd; }).length;
  var totalIssues = 0;

  bList.forEach(function (b) {
    var st = b.volunteers && b.volunteers.BREST ? b.volunteers.BREST.status : 'Not encoded';
    if (st === 'Encoded') {
      encodedBrgys++;
    } else if (st === 'Needs fixing') {
      needsFixBrgys++;
      var reasons = (b.volunteers && b.volunteers.BREST && b.volunteers.BREST.reasons) || [];
      totalIssues += reasons.length;
    } else {
      notEncodedBrgys++;
    }
  });

  var womenRate = totalVols > 0 ? (womenVols / totalVols) : 0;
  var margRate = totalVols > 0 ? (margVols / totalVols) : 0;
  var formationRate = totalBrgys > 0 ? ((encodedBrgys + needsFixBrgys) / totalBrgys) : 0;

  return {
    totalBrgys: totalBrgys,
    encodedBrgys: encodedBrgys,
    needsFixBrgys: needsFixBrgys,
    notEncodedBrgys: notEncodedBrgys,
    totalVols: totalVols,
    womenVols: womenVols,
    margVols: margVols,
    womenRate: womenRate,
    margRate: margRate,
    formationRate: formationRate,
    totalIssues: totalIssues
  };
}

function renderBrestTriageTray(summary) {
  var isAllGood = summary.encodedBrgys === summary.totalBrgys && summary.totalBrgys > 0;
  var items = [];

  // 1. All Barangays
  items.push(
    '<button type="button" class="triage-item' + (BRT_STATE.status === 'all' ? ' active-triage' : '') + '" data-act="brt-triage" data-v="all" title="View all monitored barangay teams">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + n(summary.totalBrgys) + '</span>' +
        '<span class="triage-item-label">Monitored Barangays</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  // 2. Fully Compliant Teams
  items.push(
    '<button type="button" class="triage-item triage-good' + (BRT_STATE.status === 'encoded' ? ' active-triage' : '') + '" data-act="brt-triage" data-v="encoded" title="Filter fully compliant BResT teams">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + n(summary.encodedBrgys) + '</span>' +
        '<span class="triage-item-label">Compliant Teams</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  // 3. Needs Attention / Validation Gaps
  if (summary.needsFixBrgys > 0) {
    items.push(
      '<button type="button" class="triage-item triage-warn' + (BRT_STATE.status === 'needs_fixing' ? ' active-triage' : '') + '" data-act="brt-triage" data-v="needs_fixing" title="Filter teams requiring corrections or missing members">' +
        '<div class="triage-item-info">' +
          '<span class="triage-item-count">' + n(summary.needsFixBrgys) + '</span>' +
          '<span class="triage-item-label">Needs Attention</span>' +
        '</div>' +
        '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
      '</button>'
    );
  }

  // 4. Not Yet Encoded
  if (summary.notEncodedBrgys > 0) {
    items.push(
      '<button type="button" class="triage-item triage-bad' + (BRT_STATE.status === 'not_encoded' ? ' active-triage' : '') + '" data-act="brt-triage" data-v="not_encoded" title="Filter barangays with pending BResT formation">' +
        '<div class="triage-item-info">' +
          '<span class="triage-item-count">' + n(summary.notEncodedBrgys) + '</span>' +
          '<span class="triage-item-label">Not Yet Encoded</span>' +
        '</div>' +
        '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
      '</button>'
    );
  }

  // 5. Marginalized Inclusion Rate (Women, IP, PWD)
  var margGood = summary.margRate >= 0.3;
  items.push(
    '<button type="button" class="triage-item ' + (margGood ? 'triage-good' : 'triage-warn') + '" data-act="brt-triage" data-v="all" title="Marginalized volunteer inclusion rate across BResT (Target ≥30%)">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + pctText(summary.margRate) + ' <span class="tiny">(' + n(summary.margVols) + ')</span></span>' +
        '<span class="triage-item-label">Marginalized (≥30% Target)</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  return (
    '<div class="triage-tray">' +
      '<div class="triage-header">' +
        '<div class="triage-title">' +
          icon('shield') + ' <span>BResT Formation Action Center</span>' +
        '</div>' +
        '<div class="triage-status ' + (isAllGood ? 'status-good' : 'status-warn') + '">' +
          icon(isAllGood ? 'check-circle-2' : 'alert-circle') +
          '<span>' + (isAllGood ? 'All Teams Fully Organized &amp; Compliant' : (summary.needsFixBrgys + ' teams need attention · ' + summary.notEncodedBrgys + ' pending')) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="triage-grid">' +
        items.join('') +
      '</div>' +
    '</div>'
  );
}

function renderBrest() {
  var body = $('brt-body');
  if (!body) return;
  if (!STATE.computed) { body.innerHTML = '<div class="card"><p class="muted">Load the Community Volunteer List first.</p></div>'; return; }
  var P = people(), isMuni = isMunicipalUser(), key = homeKey();
  var activeMuni = isMuni ? key : (BRT_STATE.muni || key || '');
  var brgys = (SNAP.barangayRows || []).filter(function (b) { return !activeMuni || b.province + '|' + b.municipality === activeMuni; });
  var brestVols = P.volunteers.filter(function (v) {
    if (v.kind !== 'BREST') return false;
    return !activeMuni || (v.province + '|' + v.municipality === activeMuni);
  });

  // KPIs & Triage Summary
  var summary = getBrestTriageSummary(brgys, brestVols);
  var totalBrgys = summary.totalBrgys;
  var encodedBrgys = summary.encodedBrgys;
  var needsFixBrgys = summary.needsFixBrgys;
  var notEncodedBrgys = summary.notEncodedBrgys;

  // Filter cards by status
  var filteredBrgys = brgys.filter(function (b) {
    var st = b.volunteers && b.volunteers.BREST ? b.volunteers.BREST.status : 'Not encoded';
    if (BRT_STATE.status === 'encoded' && st !== 'Encoded') return false;
    if (BRT_STATE.status === 'needs_fixing' && st !== 'Needs fixing') return false;
    if (BRT_STATE.status === 'not_encoded' && st !== 'Not encoded') return false;
    if (BRT_STATE.search) {
      var q = normSearch(BRT_STATE.search);
      if (normSearch(b.barangay + ' ' + b.municipality).indexOf(q) === -1) return false;
    }
    return true;
  });

  // Section 1: Barangay Teams Tabular Matrix
  var curTeamCol = BRT_STATE.teamSortCol || 'brgy';
  var curTeamDir = BRT_STATE.teamSortDir || 'asc';
  var selectedBkey = BRT_STATE.brgy;

  var teamItems = filteredBrgys.map(function (b) {
    var bkey = b.province + '|' + b.municipality + '|' + b.barangay;
    var bVols = brestVols.filter(function (v) { return v.barangay === b.barangay && v.municipality === b.municipality; });
    var st = b.volunteers && b.volunteers.BREST ? b.volunteers.BREST.status : 'Not encoded';
    var reasons = (b.volunteers && b.volunteers.BREST && b.volunteers.BREST.reasons) || [];
    var women = bVols.filter(function (v) { return v.sex === 'female'; }).length;
    var marg = bVols.filter(function (v) { return v.sex === 'female' || v.ip || v.pwd; }).length;
    var sectors = [];
    bVols.forEach(function (v) {
      var p = v.position ? v.position.trim() : '';
      if (p && sectors.indexOf(p) === -1) sectors.push(p);
    });
    return {
      b: b,
      bkey: bkey,
      bVols: bVols,
      st: st,
      reasons: reasons,
      women: women,
      marg: marg,
      sectors: sectors,
      womenPct: bVols.length ? Math.round(women / bVols.length * 100) : 0,
      margPct: bVols.length ? Math.round(marg / bVols.length * 100) : 0
    };
  });

  var teamExt = {
    brgy: function (t) { return t.b.barangay; },
    muni: function (t) { return t.b.municipality; },
    members: function (t) { return t.bVols.length; },
    women: function (t) { return t.women; },
    womenPct: function (t) { return t.bVols.length ? t.women / t.bVols.length : -1; },
    marg: function (t) { return t.bVols.length ? t.marg / t.bVols.length : -1; },
    sectors: function (t) { return t.sectors.length; },
    status: function (t) { return t.st === 'Encoded' ? 2 : (t.st === 'Needs fixing' ? 1 : 0); },
    issues: function (t) { return t.reasons.length; }
  };

  var sortedTeams = tblSort(teamItems, curTeamCol, curTeamDir, teamExt);

  var teamTh = function (col, label, num, sub, title, sticky, extraClass, term, tooltip) {
    return sortTh({
      col: col,
      curCol: curTeamCol,
      dir: curTeamDir,
      label: label,
      num: num,
      sub: sub,
      title: title,
      sticky: sticky,
      act: 'brt-team-sort',
      extraClass: extraClass,
      term: term,
      tooltip: tooltip
    });
  };

  var teamRowsHtml = sortedTeams.map(function (item) {
    var b = item.b;
    var bkey = item.bkey;
    var bVols = item.bVols;
    var st = item.st;
    var reasons = item.reasons;
    var isSelected = selectedBkey === bkey;

    var statusPill = st === 'Encoded'
      ? '<span class="pill good">✓ Compliant</span>'
      : (st === 'Needs fixing' ? '<span class="pill warn">⚠ Needs Attention</span>' : '<span class="pill bad">○ Not Encoded</span>');

    var issuesCell = reasons.length > 0
      ? '<button type="button" class="btn bad btn-xs lacking-btn" data-act="open-brest-issues" data-brgy="' + attr(bkey) + '" title="Click to view all ' + reasons.length + ' validation issues">' +
          icon('alert-circle') + ' <span>' + n(reasons.length) + ' lacking</span>' +
        '</button>'
      : '<span class="pill good tiny" title="No validation issues">✓ None</span>';

    var sectorsHtml = item.sectors.length
      ? '<span title="' + attr(item.sectors.join(', ')) + '">' + esc(item.sectors.slice(0, 2).join(', ')) + (item.sectors.length > 2 ? ' <span class="tiny muted">+' + (item.sectors.length - 2) + ' more</span>' : '') + '</span>'
      : '<span class="tiny muted">No roles tagged</span>';

    var womenMini = quotaMiniProgressBar(item.women, item.bVols.length, 0.5, 'Target ≥50% Women representation');
    var margMini = quotaMiniProgressBar(item.marg, item.bVols.length, 0.3, 'Target ≥30% Marginalized representation (Women, IP, PWD)');

    return '<tr class="' + (isSelected ? 'active-row ' : '') + (st === 'Needs fixing' ? 'row-warn' : '') + '">' +
      '<td class="sticky"><strong>' + esc(b.barangay) + '</strong>' +
        (isSelected ? ' <span class="pill good tiny">Viewing</span>' : '') +
      '</td>' +
      (!isMuni ? '<td>' + esc(b.municipality) + '</td>' : '') +
      '<td class="num"><strong>' + n(bVols.length) + '</strong></td>' +
      '<td class="num">' + womenMini + '</td>' +
      '<td class="num">' + margMini + '</td>' +
      '<td>' + sectorsHtml + '</td>' +
      '<td>' + statusPill + '</td>' +
      '<td>' + issuesCell + '</td>' +
      '<td><button type="button" class="btn ghost btn-xs" data-act="brt-pick-brgy" data-v="' + attr(bkey) + '" title="Filter members directory below to ' + esc(b.barangay) + '">' +
        icon('users') + ' <span>' + (isSelected ? 'Selected' : 'Inspect (' + n(bVols.length) + ')') + '</span>' +
      '</button></td>' +
    '</tr>';
  }).join('');

  // Section 2: Members Directory Table
  var displayVols = brestVols.filter(function (v) {
    if (selectedBkey && (v.province + '|' + v.municipality + '|' + v.barangay !== selectedBkey)) return false;
    if (BRT_STATE.search) {
      var q = normSearch(BRT_STATE.search);
      if (v.q.indexOf(q) === -1) return false;
    }
    return true;
  });

  var curCol = BRT_STATE.sortCol || 'brgy';
  var curDir = BRT_STATE.sortDir || 'asc';
  var brtExt = {
    brgy: function (v) { return v.barangay; },
    muni: function (v) { return v.municipality; },
    name: function (v) { return v.name; },
    position: function (v) { return v.chair ? 2 : (v.position ? 1 : 0); },
    sex: function (v) { return v.sex; },
    ippwd: function (v) { return [v.ip ? 'IP' : '', v.pwd ? 'PWD' : ''].filter(Boolean).join(', '); },
    start: function (v) { return v.start || ''; }
  };
  var sortedVols = tblSort(displayVols, curCol, curDir, brtExt);

  var memberRows = sortedVols.map(function (v) {
    return '<tr>' +
      '<td><strong>' + esc(v.barangay) + '</strong></td>' +
      (!isMuni ? '<td>' + esc(v.municipality) + '</td>' : '') +
      '<td>' + nameCell(v) + '</td>' +
      '<td>' + (v.chair ? '<span class="pill good">👑 ' + esc(v.position) + '</span>' : esc(v.position || 'Member')) + '</td>' +
      '<td>' + esc(v.sex || '—') + '</td>' +
      '<td>' + (v.ip ? '<span class="pill idle">IP</span> ' : '') + (v.pwd ? '<span class="pill idle">PWD</span>' : (!v.ip ? '—' : '')) + '</td>' +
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
      act: 'brt-sort',
      extraClass: extraClass,
      term: term,
      tooltip: tooltip
    });
  };

  var bq = normSearch(BRT_STATE.search.trim());
  var baseBrgys = bq ? brgys.filter(function (b) {
    return normSearch(b.barangay + ' ' + b.municipality).indexOf(bq) !== -1;
  }) : brgys;
  var cTotal = baseBrgys.length;
  var cEnc = baseBrgys.filter(function (b) { return b.volunteers && b.volunteers.BREST && b.volunteers.BREST.status === 'Encoded'; }).length;
  var cFix = baseBrgys.filter(function (b) { return b.volunteers && b.volunteers.BREST && b.volunteers.BREST.status === 'Needs fixing'; }).length;
  var cNot = cTotal - cEnc - cFix;

  var quickBrestChips = '<div class="quick-filter-bar">' +
    '<span class="tiny text-muted" style="font-weight:700;margin-right:4px;">BResT Presets:</span>' +
    '<button type="button" class="quick-filter-chip' + (BRT_STATE.status === 'all' ? ' active' : '') + '" data-act="brt-status" data-v="all">' +
      '<span>All Teams</span> <span class="tiny" style="opacity:0.85">(' + n(cTotal) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip chip-good' + (BRT_STATE.status === 'encoded' ? ' active' : '') + '" data-act="brt-status" data-v="encoded">' +
      '<span>✓ Compliant</span> <span class="tiny" style="opacity:0.85">(' + n(cEnc) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip chip-warn' + (BRT_STATE.status === 'needs_fixing' ? ' active' : '') + '" data-act="brt-status" data-v="needs_fixing">' +
      '<span>⚠️ Needs Attention</span> <span class="tiny" style="opacity:0.85">(' + n(cFix) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip chip-bad' + (BRT_STATE.status === 'not_encoded' ? ' active' : '') + '" data-act="brt-status" data-v="not_encoded">' +
      '<span>○ Not Encoded</span> <span class="tiny" style="opacity:0.85">(' + n(cNot) + ')</span>' +
    '</button>' +
    (selectedBkey ? '<button type="button" class="quick-filter-chip active chip-good" data-act="brt-pick-brgy" data-v="" title="Clear barangay selection and show all teams">' +
      '<span>Selected: ' + esc(selectedBkey.split('|')[2] || selectedBkey) + '</span> <span class="tiny">✕ Clear</span>' +
    '</button>' : '') +
  '</div>';

  var bOpts = '<option value="">All Barangays</option>' + brgys.map(function (b) {
    var v = b.province + '|' + b.municipality + '|' + b.barangay;
    return '<option value="' + attr(v) + '"' + (selectedBkey === v ? ' selected' : '') + '>' + esc(b.barangay) + '</option>';
  }).join('');

  var subNav = '<div class="sub-nav-tabs">' +
    '<button type="button" class="sub-nav-btn" data-go="volunteers">' + icon('users') + ' <span>Community Volunteers</span></button>' +
    '<button type="button" class="sub-nav-btn active">' + icon('shield') + ' <span>BResT Teams</span></button>' +
    '<button type="button" class="sub-nav-btn" data-go="cspmc">' + icon('layers') + ' <span>CSPMC &amp; Sub-Committees (Stage 2)</span></button>' +
  '</div>';

  body.innerHTML = subNav + (typeof renderDqaBreadcrumb === 'function' ? renderDqaBreadcrumb() : '') +
    '<div class="card">' +
      '<div class="card-head">' +
        '<div>' +
          '<div class="head-line"><h2>Barangay Resilience Team (BResT) Management</h2><details class="head-info"><summary title="About this page" aria-label="About this page">i</summary>' +
          '<div class="muted head-info-body">' + (isMuni ? 'Monitoring BResT formation for <strong>' + esc(home().municipality) + '</strong>.' : 'Region-wide BResT compliance monitor.') + ' Evaluates volunteer team formation, sectoral purok coverage, and marginalized representation (&ge;30%) under Stage 1.</div></details></div>' +
        '</div>' +
        '<div class="row-actions" style="margin:0">' +
          '<button class="btn ghost btn-sm" data-act="brt-teams-export">' + icon('download') + ' <span>Export Teams CSV</span></button>' +
          '<button class="btn ghost btn-sm" data-act="brt-export">' + icon('download') + ' <span>Export Members CSV</span></button>' +
        '</div>' +
      '</div>' +
      kpiPageLink('brest', activeMuni) +
      '<div class="toolbar-row" style="margin-top:14px;margin-bottom:8px">' +
        quickBrestChips +
        '<label class="field" style="min-width:240px"><span>Search Barangay / Volunteer</span><input type="search" id="brt-search" value="' + attr(BRT_STATE.search) + '" placeholder="Search…"></label>' +
        (BRT_STATE.status !== 'all' || BRT_STATE.brgy || BRT_STATE.search ? '<button type="button" class="btn ghost btn-sm" data-act="brt-reset">' + icon('rotate-ccw') + ' <span>Reset</span></button>' : '') +
      '</div>' +
      '<div class="table-wrap" style="margin-top:12px"><table class="grid"><thead><tr>' +
        teamTh('brgy', 'Barangay (' + sortedTeams.length + ')', false, null, 'Barangay of team jurisdiction', true) +
        (!isMuni ? teamTh('muni', 'Municipality', false, null, 'Local Government Unit') : '') +
        teamTh('members', 'Members', true, null, null, false, '', null, 'Total community volunteers encoded in BResT') +
        teamTh('women', 'Women Rep.', true, 'Quota ≥50%', null, false, '', 'femaleratio', 'Women representation quota (GSI target ≥50%)') +
        teamTh('marg', 'Marginalized', true, 'Quota ≥30%', null, false, '', 'marginalized', 'Marginalized representation quota (Women, IP, PWD; Stage 1 target ≥30%)') +
        teamTh('sectors', 'Sectors / Purok Roles', false, 'Sitios & Groups', null, false, '', null, 'Coverage across sectoral representatives and sitios/puroks') +
        teamTh('status', 'Compliance', false, null, null, false, '', 'brest', 'BResT formation compliance per SM1/SM7 criteria') +
        teamTh('issues', 'Lacking / Issues', false, null, null, false, '', null, 'Validation warnings against BResT formation policy (minimum size, 30% marginalized quota, chairperson rule)') +
        '<th>Actions</th>' +
      '</tr></thead><tbody>' + (teamRowsHtml || '<tr><td colspan="9" class="empty-state">No barangays match this status filter.</td></tr>') + '</tbody></table></div>' +
      '<hr style="border:0;border-top:1px solid var(--border-subtle);margin:24px 0 16px">' +
      '<div class="card-head" style="margin-bottom:8px">' +
        '<div><h3>BResT Member Directory</h3><div class="tiny">' + (selectedBkey ? 'Showing members for selected barangay: <strong>' + esc(selectedBkey.split('|')[2] || selectedBkey) + '</strong>' : 'All encoded BResT members across monitored barangays') + '</div></div>' +
        '<div class="filters" style="margin:0"><label class="field"><span>Barangay</span><select data-act="brt-brgy">' + bOpts + '</select></label></div>' +
      '</div>' +
      '<div class="table-wrap"><table class="grid"><thead><tr>' +
        th('brgy', 'Barangay', false, null, 'Barangay of residence') +
        (!isMuni ? th('muni', 'Municipality', false, null, 'Local Government Unit') : '') +
        th('name', 'Member Name', false, null, 'Volunteer name recorded in KCIS') +
        th('position', 'Position', false, null, 'Role or committee designation') +
        th('sex', 'Sex', false, null, null, false, '', 'femaleratio', 'Gender / Sex') +
        th('ippwd', 'IP / PWD', false, null, null, false, '', 'marginalized', 'Sectoral tagging') +
        th('start', 'Term Start', false, null, 'Election or start date') +
        '<th>Cross-check</th>' +
      '</tr></thead><tbody>' + (memberRows || '<tr><td colspan="8" class="empty-state">No BResT members encoded for this selection.</td></tr>') + '</tbody></table></div>' +
    '</div>';

  bindSearch('brt-search', function (v) { BRT_STATE.search = v; renderBrest(); });
  refreshIcons($('brt-body'));
}

// ===================================================================

function exportBrestTeamsCsv() {
  var P = people(), isMuni = isMunicipalUser(), key = homeKey();
  var activeMuni = isMuni ? key : (BRT_STATE.muni || key || '');
  var brgys = (SNAP.barangayRows || []).filter(function (b) { return !activeMuni || b.province + '|' + b.municipality === activeMuni; });
  var brestVols = P.volunteers.filter(function (v) {
    if (v.kind !== 'BREST') return false;
    return !activeMuni || (v.province + '|' + v.municipality === activeMuni);
  });
  var head = ['Barangay', 'Municipality', 'Province', 'Sectors / Purok Roles', 'Members Count', 'Women Count', 'Women Pct', 'Marginalized Count', 'Marginalized Pct', 'Compliance Status', 'Validation Issues'];
  var rows = brgys.map(function (b) {
    var bVols = brestVols.filter(function (v) { return v.barangay === b.barangay && v.municipality === b.municipality; });
    var sectors = [];
    bVols.forEach(function (v) {
      var p = v.position ? v.position.trim() : '';
      if (p && sectors.indexOf(p) === -1) sectors.push(p);
    });
    var st = b.volunteers && b.volunteers.BREST ? b.volunteers.BREST.status : 'Not encoded';
    var reasons = (b.volunteers && b.volunteers.BREST && b.volunteers.BREST.reasons) || [];
    var women = bVols.filter(function (v) { return v.sex === 'female'; }).length;
    var marg = bVols.filter(function (v) { return v.sex === 'female' || v.ip || v.pwd; }).length;
    var womenPct = bVols.length ? Math.round(women / bVols.length * 100) + '%' : '0%';
    var margPct = bVols.length ? Math.round(marg / bVols.length * 100) + '%' : '0%';
    return [
      b.barangay,
      b.municipality,
      b.province,
      sectors.length ? sectors.join('; ') : 'No roles tagged',
      bVols.length,
      women,
      womenPct,
      marg,
      margPct,
      st,
      reasons.join('; ')
    ];
  });
  downloadCsv('PCRP_BResT_teams_' + (activeMuni ? activeMuni.replace(/[^A-Za-z0-9]+/g, '_') : 'region') + '_' + stamp() + '.csv', csvOf([head].concat(rows)));
}

function exportBrestCsv() {
  var P = people(), isMuni = isMunicipalUser(), key = homeKey();
  var activeMuni = isMuni ? key : (BRT_STATE.muni || key || '');
  var list = P.volunteers.filter(function (v) {
    if (v.kind !== 'BREST') return false;
    return !activeMuni || (v.province + '|' + v.municipality === activeMuni);
  });
  var head = ['Barangay', 'Municipality', 'Province', 'Volunteer Name', 'Position', 'Is Chair', 'Sex', 'IP', 'PWD', 'Term Start', 'Cross-check Flags'];
  var rows = list.map(function (v) {
    return [v.barangay, v.municipality, v.province, v.name, v.position, v.chair ? 'Yes' : 'No', v.sex, v.ip ? 'Yes' : 'No', v.pwd ? 'Yes' : 'No', v.start, (v.flags || []).join('; ')];
  });
  downloadCsv('PCRP_BResT_directory_' + (activeMuni ? activeMuni.replace(/[^A-Za-z0-9]+/g, '_') : 'region') + '_' + stamp() + '.csv', csvOf([head].concat(rows)));
}

// ---- events ---------------------------------------------------------
registerActions('brest.js', {
  owns: ['brt-', 'open-brest-issues'],
  click: brestClickAction,
  change: brestChangeAction
});
registerPage('brest', { owner: 'brest.js', render: function () { renderBrest() } });

function brestClickAction(act, v, t, ev) {
  if (t.tagName === 'SELECT') return;

  if (act === 'brt-triage') {
    BRT_STATE.status = v;
    renderBrest();
  }
  else if (act === 'brt-status') { BRT_STATE.status = v; renderBrest(); }
  else if (act === 'brt-reset') { BRT_STATE.status = 'all'; BRT_STATE.brgy = ''; BRT_STATE.search = ''; renderBrest(); }
  else if (act === 'brt-pick-brgy') {
    BRT_STATE.brgy = (BRT_STATE.brgy === v ? '' : v);
    renderBrest();
  }
  else if (act === 'brt-team-sort') {
    var bCol = t.getAttribute('data-col');
    if (BRT_STATE.teamSortCol === bCol) BRT_STATE.teamSortDir = BRT_STATE.teamSortDir === 'asc' ? 'desc' : 'asc';
    else { BRT_STATE.teamSortCol = bCol; BRT_STATE.teamSortDir = (bCol === 'brgy' || bCol === 'muni') ? 'asc' : 'desc'; }
    renderBrest();
  }
  else if (act === 'open-brest-issues') {
    var bkey = t.getAttribute('data-brgy') || (t.closest('[data-brgy]') && t.closest('[data-brgy]').getAttribute('data-brgy'));
    var b = (SNAP.barangayRows || []).filter(function (x) { return (x.province + '|' + x.municipality + '|' + x.barangay) === bkey; })[0];
    var issues = (b && b.volunteers && b.volunteers.BREST && b.volunteers.BREST.reasons) || [];
    var brgyName = b ? b.barangay : 'Barangay';
    var muniLoc = b ? (b.municipality + ', ' + b.province) : '';
    openLackingModal(bkey, issues, brgyName + ' · BResT Validation Issues', muniLoc + ' · ' + issues.length + ' validation issue' + (issues.length === 1 ? '' : 's'));
  }
  else if (act === 'brt-sort') {
    var bCol = t.getAttribute('data-col');
    if (BRT_STATE.sortCol === bCol) BRT_STATE.sortDir = BRT_STATE.sortDir === 'asc' ? 'desc' : 'asc';
    else { BRT_STATE.sortCol = bCol; BRT_STATE.sortDir = 'asc'; }
    renderBrest();
  }
  else if (act === 'brt-teams-export') exportBrestTeamsCsv();
  else if (act === 'brt-export') exportBrestCsv();

  // CSPMC (Stage 2)
}

function brestChangeAction(act, v, t, ev) {
  if (act === 'brt-brgy') { BRT_STATE.brgy = t.value; renderBrest(); }
}
