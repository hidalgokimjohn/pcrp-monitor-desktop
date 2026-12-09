// MODULE 5: CSPMC & Sub-Committees (Stage 2 Dedicated Module)
// Per SM1 Section 4.2 (pp. 20-25 & Annex 4) & SM7 Section 1.5.1 (p. 15)
// Tracks: CSPMC, CMSC, PPSC, PSC, PIT, MISC, AISC, OMSC, Bookkeeper
// ===================================================================

var CSPMC_STATE = {
  muni: '',
  brgy: '',
  search: '',
  status: 'all',        // 'all' | 'encoded' | 'needs_fixing' | 'not_encoded'
  subFilter: 'all',     // 'all' | 'CSPMC' | 'CMSC' | 'PPSC' | 'PSC' | 'PIT' | 'MISC' | 'AISC' | 'OMSC' | 'BOOKKEEPER'
  showOrgChart: true,   // toggle interactive org chart on main CSPMC page
  modalView: 'org',     // 'org' | 'cards' inside the barangay detail modal
  modalBkey: '',
  teamSortCol: 'brgy',
  teamSortDir: 'asc',
  volSortCol: 'brgy',
  volSortDir: 'asc',
  limit: 100
};

function buildBarangayOrgNodeHtml(bodyId, ev, interactive) {
  var body = STAGE2_BODY_MAP[bodyId];
  if (!body) return '';
  var members = (ev && ev.bodies && ev.bodies[bodyId]) || [];
  var isFormed = members.length > 0;
  var leads = members.filter(function (v) { return v.chair; });
  var others = members.filter(function (v) { return !v.chair; });
  var hasLead = leads.length > 0;
  var isCmsc = bodyId === 'CMSC';
  var isExec = bodyId === 'CSPMC';
  var isCmscLacking = isCmsc && (members.length < 3 || !hasLead);
  var isLeadLacking = body.chairRequired && isFormed && !hasLead;

  var accent = !isFormed ? 'accent-idle' : (isCmscLacking || isLeadLacking ? 'accent-warn' : (isExec ? 'accent-exec' : 'accent-good'));
  var isActiveFilter = interactive && CSPMC_STATE.subFilter === bodyId;
  var clickAttrs = interactive
    ? ' data-act="cspmc-sub" data-v="' + attr(CSPMC_STATE.subFilter === bodyId ? 'all' : bodyId) + '" title="Click to filter Volunteer Directory by ' + attr(body.name) + '"'
    : '';

  var statusBadge = !isFormed
    ? '<span class="pill idle tiny">Pending BA2</span>'
    : (isCmscLacking || isLeadLacking
        ? '<span class="pill warn tiny">⚠ ' + n(members.length) + ' CV' + (members.length === 1 ? '' : 's') + '</span>'
        : '<span class="pill good tiny">✓ ' + n(members.length) + ' CV' + (members.length === 1 ? '' : 's') + '</span>');

  var leadHtml = '';
  if (body.chairRequired) {
    if (hasLead) {
      leadHtml = '<div class="org-lead-box">' +
        '<span class="org-lead-label">' + (isExec ? 'CSPMC Chairperson / Lead' : 'Sub-Committee Chair / Lead') + '</span>' +
        leads.map(function (v) {
          var alum = (isCmsc && v.wasBrest) ? ' <span class="pill good tiny" title="Served in Stage 1 BResT">✓ BResT</span>' : '';
          return '<div style="margin-top:2px">' + nameCell(v) + ' <span class="pill good tiny">' + esc(v.position || 'Chair') + '</span>' + alum + '</div>';
        }).join('') +
      '</div>';
    } else if (isFormed) {
      leadHtml = '<div class="org-lead-box" style="border-color:var(--warn)"><span class="org-lead-label" style="color:var(--warn-text)">⚠ No Chair / Lead Designated</span></div>';
    } else {
      leadHtml = '<div class="org-lead-box"><span class="org-lead-label">Chair / Lead</span><span class="tiny muted">Not yet elected</span></div>';
    }
  }

  var rosterList = body.chairRequired ? others : members;
  var membersHtml = '';
  if (rosterList.length > 0) {
    membersHtml = '<div class="org-member-stack">' +
      rosterList.map(function (v) {
        var posLabel = v.position ? esc(v.position) : 'Member';
        var alum = (isCmsc && v.wasBrest) ? '<span class="pill good tiny" title="Served in Stage 1 BResT">✓ BResT</span>' : '';
        return '<div class="org-member-row">' +
          '<span>' + nameCell(v) + '</span>' +
          '<span><span class="tiny muted">' + posLabel + '</span> ' + alum + '</span>' +
        '</div>';
      }).join('') +
    '</div>';
  } else if (!isFormed) {
    membersHtml = '<div class="tiny muted" style="margin-top:2px">No volunteers encoded</div>';
  }

  var warnNote = '';
  if (isCmsc && isFormed && members.length < 3) {
    warnNote = '<div class="tiny" style="color:var(--warn-text);font-weight:700">⚠ Min. 3 CVs required (SM7 p. 15)</div>';
  }

  return '<div class="org-node ' + accent + (interactive ? ' clickable' : '') + (isActiveFilter ? ' active-filter' : '') + '"' + clickAttrs + '>' +
    '<div class="org-node-top">' +
      '<span class="org-node-code">' + esc(body.short) + '</span>' +
      statusBadge +
    '</div>' +
    '<div class="org-node-name">' + esc(body.name) + '</div>' +
    '<div class="org-node-mandate">' + esc(body.desc) + '</div>' +
    leadHtml +
    membersHtml +
    warnNote +
  '</div>';
}

function buildBarangayOrgChartHtml(ev, brgyName, muniLoc, interactive) {
  var operationalIds = ['PPSC', 'PSC', 'PIT', 'MISC', 'AISC', 'OMSC'];
  var subColsHtml = operationalIds.map(function (id) {
    return '<div class="org-sub-col">' + buildBarangayOrgNodeHtml(id, ev, interactive) + '</div>';
  }).join('');

  return '<div class="cspmc-org-wrap">' +
    '<div class="cspmc-org-legend">' +
      '<div><strong>' + esc(brgyName) + ' · Stage 2 Community Organizational Chart</strong> <span class="muted">(' + esc(muniLoc) + ' · Formed at 2nd Barangay Assembly per SM1 Annex 4 &amp; SM7 Sec. 1.5.1)</span></div>' +
      '<div class="cspmc-org-legend-items">' +
        '<span><span class="org-legend-dot" style="background:var(--primary)"></span>Executive Core</span>' +
        '<span><span class="org-legend-dot" style="background:var(--good)"></span>Formed &amp; Compliant</span>' +
        '<span><span class="org-legend-dot" style="background:var(--warn)"></span>Needs Lead / Quorum</span>' +
        '<span><span class="org-legend-dot" style="background:var(--border-strong)"></span>Pending BA2</span>' +
      '</div>' +
    '</div>' +
    '<div class="cspmc-org-inner">' +
      '<div class="org-tier-apex">' +
        '<div class="org-node-apex">' +
          '<div class="org-node-apex-title">' + icon('users') + ' <span>BARANGAY ASSEMBLY (BA)</span></div>' +
          '<div class="org-node-apex-sub">Highest Decision-Making Body of the Community · Elects CSPMC &amp; 8 Specialized Sub-Committees during BA2</div>' +
        '</div>' +
      '</div>' +
      '<div class="org-stem-down"></div>' +
      '<div class="org-tier-middle">' +
        '<div class="org-mid-col side-left">' +
          '<div class="org-connector-tag">Independent M&amp;E &amp; Audit Arm (Reports to BA)</div>' +
          buildBarangayOrgNodeHtml('CMSC', ev, interactive) +
        '</div>' +
        '<div class="org-mid-col center-core">' +
          '<div class="org-connector-tag">Executive Management Body</div>' +
          buildBarangayOrgNodeHtml('CSPMC', ev, interactive) +
        '</div>' +
        '<div class="org-mid-col side-right">' +
          '<div class="org-connector-tag">Financial Records &amp; Books Support</div>' +
          buildBarangayOrgNodeHtml('BOOKKEEPER', ev, interactive) +
        '</div>' +
      '</div>' +
      '<div class="org-stem-down"></div>' +
      '<div class="org-connector-tag" style="margin-bottom:4px">6 Specialized Operational Sub-Committees under CSPMC Supervision</div>' +
      '<div class="org-tier-subcommittees">' +
        subColsHtml +
      '</div>' +
    '</div>' +
  '</div>';
}

function buildAggregateOrgNodeHtml(bodyId, brgys, evalMap, s2Vols) {
  var body = STAGE2_BODY_MAP[bodyId];
  if (!body) return '';
  var totalBrgys = brgys.length;
  var formedBrgys = 0;
  var compliantLeadBrgys = 0;
  var cmscQuorumBrgys = 0;
  var brestAlumCount = 0;

  brgys.forEach(function (b) {
    var bkey = b.province + '|' + b.municipality + '|' + b.barangay;
    var ev = evalMap[bkey];
    if (!ev) return;
    var members = ev.bodies[bodyId] || [];
    if (members.length > 0) {
      formedBrgys++;
      if (members.some(function (v) { return v.chair; })) compliantLeadBrgys++;
    }
    if (bodyId === 'CMSC' && members.length >= 3 && members.some(function (v) { return v.chair; })) {
      cmscQuorumBrgys++;
    }
  });

  var bodyVols = s2Vols.filter(function (v) { return v.stage2Body === bodyId; });
  if (bodyId === 'CMSC') {
    brestAlumCount = bodyVols.filter(function (v) { return v.wasBrest; }).length;
  }
  var pct = totalBrgys > 0 ? Math.round(formedBrgys / totalBrgys * 100) : 0;
  var isExec = bodyId === 'CSPMC';
  var accent = formedBrgys === 0 ? 'accent-idle' : (formedBrgys === totalBrgys ? (isExec ? 'accent-exec' : 'accent-good') : 'accent-warn');
  var isActiveFilter = CSPMC_STATE.subFilter === bodyId;
  var nextFilter = isActiveFilter ? 'all' : bodyId;

  var extraMeta = '';
  if (bodyId === 'CMSC') {
    extraMeta = '<div class="tiny" style="display:flex;justify-content:space-between"><span>Quorum (&ge;3 + Lead):</span><strong>' + n(cmscQuorumBrgys) + '/' + n(totalBrgys) + '</strong></div>' +
      (brestAlumCount > 0 ? '<div class="tiny" style="color:var(--good-text)">✓ ' + n(brestAlumCount) + ' BResT alum(s)</div>' : '');
  } else if (body.chairRequired) {
    extraMeta = '<div class="tiny" style="display:flex;justify-content:space-between"><span>With Elected Lead:</span><strong>' + n(compliantLeadBrgys) + '/' + n(formedBrgys) + '</strong></div>';
  }

  return '<div class="org-node clickable ' + accent + (isActiveFilter ? ' active-filter' : '') + '" data-act="cspmc-sub" data-v="' + attr(nextFilter) + '" title="Click to filter table &amp; volunteers by ' + attr(body.name) + '">' +
    '<div class="org-node-top">' +
      '<span class="org-node-code">' + esc(body.short) + '</span>' +
      '<span class="pill ' + (formedBrgys > 0 ? 'good' : 'idle') + ' tiny">' + n(bodyVols.length) + ' CVs</span>' +
    '</div>' +
    '<div class="org-node-name">' + esc(body.name) + '</div>' +
    '<div class="org-node-mandate">' + esc(body.desc) + '</div>' +
    '<div class="org-agg-stats">' +
      '<div style="display:flex;justify-content:space-between;align-items:center"><span>Brgys Formed:</span><strong>' + n(formedBrgys) + ' / ' + n(totalBrgys) + ' (' + pct + '%)</strong></div>' +
      '<div class="org-agg-bar"><span style="width:' + pct + '%"></span></div>' +
      extraMeta +
    '</div>' +
  '</div>';
}

function buildAggregateOrgChartHtml(brgys, evalMap, s2Vols, scopeTitle) {
  var operationalIds = ['PPSC', 'PSC', 'PIT', 'MISC', 'AISC', 'OMSC'];
  var subColsHtml = operationalIds.map(function (id) {
    return '<div class="org-sub-col">' + buildAggregateOrgNodeHtml(id, brgys, evalMap, s2Vols) + '</div>';
  }).join('');

  return '<div class="cspmc-org-wrap">' +
    '<div class="cspmc-org-legend">' +
      '<div><strong>Stage 2 Organizational Structure (' + esc(scopeTitle) + ')</strong> <span class="muted">· Click any committee box to filter barangays &amp; volunteers below, or select a Barangay to view its live personnel chart.</span></div>' +
      '<div class="cspmc-org-legend-items">' +
        (CSPMC_STATE.subFilter !== 'all' ? '<button type="button" class="btn ghost btn-xs" data-act="cspmc-sub" data-v="all">' + icon('x') + ' Clear Filter (' + esc(CSPMC_STATE.subFilter) + ')</button>' : '') +
        '<span><span class="org-legend-dot" style="background:var(--primary)"></span>Executive Core</span>' +
        '<span><span class="org-legend-dot" style="background:var(--good)"></span>100% Barangays Formed</span>' +
        '<span><span class="org-legend-dot" style="background:var(--warn)"></span>Partial Formation</span>' +
      '</div>' +
    '</div>' +
    '<div class="cspmc-org-inner">' +
      '<div class="org-tier-apex">' +
        '<div class="org-node-apex">' +
          '<div class="org-node-apex-title">' + icon('users') + ' <span>BARANGAY ASSEMBLY (BA) · ' + n(brgys.length) + ' BARANGAY' + (brgys.length === 1 ? '' : 'S') + '</span></div>' +
          '<div class="org-node-apex-sub">Sovereign Community Body · Approves Sub-Project Proposals &amp; Elects CSPMC + 8 Specialized Sub-Committees during 2nd BA</div>' +
        '</div>' +
      '</div>' +
      '<div class="org-stem-down"></div>' +
      '<div class="org-tier-middle">' +
        '<div class="org-mid-col side-left">' +
          '<div class="org-connector-tag">Independent M&amp;E &amp; Audit Arm (Reports to BA)</div>' +
          buildAggregateOrgNodeHtml('CMSC', brgys, evalMap, s2Vols) +
        '</div>' +
        '<div class="org-mid-col center-core">' +
          '<div class="org-connector-tag">Executive Management Body</div>' +
          buildAggregateOrgNodeHtml('CSPMC', brgys, evalMap, s2Vols) +
        '</div>' +
        '<div class="org-mid-col side-right">' +
          '<div class="org-connector-tag">Financial Records &amp; Books Support</div>' +
          buildAggregateOrgNodeHtml('BOOKKEEPER', brgys, evalMap, s2Vols) +
        '</div>' +
      '</div>' +
      '<div class="org-stem-down"></div>' +
      '<div class="org-connector-tag" style="margin-bottom:4px">6 Specialized Operational Sub-Committees under CSPMC Supervision</div>' +
      '<div class="org-tier-subcommittees">' +
        subColsHtml +
      '</div>' +
    '</div>' +
  '</div>';
}

// ===================================================================
// STAGE 2 CSPMC & 8 SUB-COMMITTEES HELPERS
// ===================================================================

function getCspmcTriageSummary(brgys, evalMap, s2Vols) {
  var bList = brgys || [];
  var vList = s2Vols || [];
  var totalBrgys = bList.length;
  var compliantBrgys = 0;
  var needsFixBrgys = 0;
  var notEncodedBrgys = 0;
  var cmscQuorumBrgys = 0;
  var leadMissingBrgys = 0;
  var totalIssues = 0;

  bList.forEach(function (b) {
    var bkey = b.province + '|' + b.municipality + '|' + b.barangay;
    var ev = evalMap ? evalMap[bkey] : null;
    var st = ev ? ev.status : 'Not encoded';
    if (st === 'Encoded') {
      compliantBrgys++;
    } else if (st === 'Needs fixing') {
      needsFixBrgys++;
      if (ev && ev.reasons) totalIssues += ev.reasons.length;
    } else {
      notEncodedBrgys++;
    }

    if (ev && ev.cmscCount >= 3 && ev.hasCmscLead) {
      cmscQuorumBrgys++;
    }
    if (ev && ev.vols.length > 0 && (!ev.hasCspmcLead || !ev.hasCmscLead)) {
      leadMissingBrgys++;
    }
  });

  var totalVols = vList.length;
  var womenVols = vList.filter(function (v) { return v.sex === 'female'; }).length;
  var womenRate = totalVols > 0 ? (womenVols / totalVols) : 0;
  var formationRate = totalBrgys > 0 ? ((compliantBrgys + needsFixBrgys) / totalBrgys) : 0;

  return {
    totalBrgys: totalBrgys,
    compliantBrgys: compliantBrgys,
    needsFixBrgys: needsFixBrgys,
    notEncodedBrgys: notEncodedBrgys,
    cmscQuorumBrgys: cmscQuorumBrgys,
    leadMissingBrgys: leadMissingBrgys,
    totalVols: totalVols,
    womenVols: womenVols,
    womenRate: womenRate,
    formationRate: formationRate,
    totalIssues: totalIssues
  };
}

function renderCspmcTriageTray(summary) {
  var isAllGood = summary.compliantBrgys === summary.totalBrgys && summary.totalBrgys > 0;
  var items = [];

  // 1. All Barangays
  items.push(
    '<button type="button" class="triage-item' + (CSPMC_STATE.status === 'all' && CSPMC_STATE.subFilter === 'all' ? ' active-triage' : '') + '" data-act="cspmc-triage" data-v="all" title="View all monitored Stage 2 barangays">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + n(summary.totalBrgys) + '</span>' +
        '<span class="triage-item-label">Stage 2 Barangays</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  // 2. Compliant Teams
  items.push(
    '<button type="button" class="triage-item triage-good' + (CSPMC_STATE.status === 'encoded' ? ' active-triage' : '') + '" data-act="cspmc-triage" data-v="encoded" title="Filter fully compliant Stage 2 teams (CMSC quorum & elected leads)">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + n(summary.compliantBrgys) + '</span>' +
        '<span class="triage-item-label">Compliant Teams</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  // 3. Needs Attention
  if (summary.needsFixBrgys > 0) {
    items.push(
      '<button type="button" class="triage-item triage-warn' + (CSPMC_STATE.status === 'needs_fixing' ? ' active-triage' : '') + '" data-act="cspmc-triage" data-v="needs_fixing" title="Filter teams with missing leads, lacking CMSC quorum, or quota warnings">' +
        '<div class="triage-item-info">' +
          '<span class="triage-item-count">' + n(summary.needsFixBrgys) + '</span>' +
          '<span class="triage-item-label">Needs Attention</span>' +
        '</div>' +
        '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
      '</button>'
    );
  }

  // 4. CMSC Quorum Gaps (<3 members or no lead)
  var cmscGaps = summary.totalBrgys - summary.cmscQuorumBrgys;
  if (cmscGaps > 0) {
    items.push(
      '<button type="button" class="triage-item triage-warn' + (CSPMC_STATE.subFilter === 'CMSC' ? ' active-triage' : '') + '" data-act="cspmc-triage" data-v="cmsc_filter" title="Filter CMSC Independent Monitoring Teams (SM7 requires ≥3 CVs + Lead)">' +
        '<div class="triage-item-info">' +
          '<span class="triage-item-count">' + n(summary.cmscQuorumBrgys) + ' <span class="tiny">(' + cmscGaps + ' gap)</span></span>' +
          '<span class="triage-item-label">CMSC Quorum (≥3 CVs)</span>' +
        '</div>' +
        '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
      '</button>'
    );
  }

  // 5. Pending BA2 / Not Encoded
  if (summary.notEncodedBrgys > 0) {
    items.push(
      '<button type="button" class="triage-item triage-bad' + (CSPMC_STATE.status === 'not_encoded' ? ' active-triage' : '') + '" data-act="cspmc-triage" data-v="not_encoded" title="Filter barangays pending 2nd Barangay Assembly (BA2) committee organization">' +
        '<div class="triage-item-info">' +
          '<span class="triage-item-count">' + n(summary.notEncodedBrgys) + '</span>' +
          '<span class="triage-item-label">Pending BA2 Formation</span>' +
        '</div>' +
        '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
      '</button>'
    );
  }

  return (
    '<div class="triage-tray">' +
      '<div class="triage-header">' +
        '<div class="triage-title">' +
          icon('layers') + ' <span>Stage 2 CSPMC &amp; Sub-Committees Action Center</span>' +
        '</div>' +
        '<div class="triage-status ' + (isAllGood ? 'status-good' : 'status-warn') + '">' +
          icon(isAllGood ? 'check-circle-2' : 'alert-circle') +
          '<span>' + (isAllGood ? 'All Stage 2 Sub-Committees Fully Organized &amp; Compliant' : (summary.needsFixBrgys + ' barangays require attention · ' + summary.notEncodedBrgys + ' pending BA2')) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="triage-grid">' +
        items.join('') +
      '</div>' +
    '</div>'
  );
}

function renderCspmc() {
  var body = $('cspmc-body');
  if (!body) return;
  if (!STATE.computed) { body.innerHTML = '<div class="card"><p class="muted">Load the Community Volunteer List first.</p></div>'; return; }
  var P = people(), isMuni = isMunicipalUser(), key = homeKey();
  var activeMuni = isMuni ? key : (CSPMC_STATE.muni || key || '');
  var brgys = (SNAP.barangayRows || []).filter(function (b) { return !activeMuni || b.province + '|' + b.municipality === activeMuni; });
  var s2Vols = P.volunteers.filter(function (v) {
    if (!v.isStage2) return false;
    return !activeMuni || (v.province + '|' + v.municipality === activeMuni);
  });

  // Evaluate each barangay in scope
  var evalMap = {};
  brgys.forEach(function (b) {
    var bkey = b.province + '|' + b.municipality + '|' + b.barangay;
    var bv = s2Vols.filter(function (v) { return v.barangay === b.barangay && v.municipality === b.municipality; });
    evalMap[bkey] = evaluateCspmcBarangay(b, bv);
  });

  // Triage Summary
  var summary = getCspmcTriageSummary(brgys, evalMap, s2Vols);
  var totalBrgys = summary.totalBrgys;
  var compliantBrgys = summary.compliantBrgys;
  var needsFixBrgys = summary.needsFixBrgys;
  var notEncodedBrgys = summary.notEncodedBrgys;
  var formedBrgys = compliantBrgys + needsFixBrgys;
  var cmscCompliant = summary.cmscQuorumBrgys;
  var totalBrestAlums = s2Vols.filter(function (v) { return v.stage2Body === 'CMSC' && v.wasBrest; }).length;
  var totalWomen = summary.womenVols;
  var womenPct = Math.round(summary.womenRate * 100);

  // Filter barangays
  var selectedBkey = CSPMC_STATE.brgy;
  var filteredBrgys = brgys.filter(function (b) {
    var bkey = b.province + '|' + b.municipality + '|' + b.barangay;
    var ev = evalMap[bkey];
    var st = ev ? ev.status : 'Not encoded';
    if (CSPMC_STATE.status === 'encoded' && st !== 'Encoded') return false;
    if (CSPMC_STATE.status === 'needs_fixing' && st !== 'Needs fixing') return false;
    if (CSPMC_STATE.status === 'not_encoded' && st !== 'Not encoded') return false;
    if (CSPMC_STATE.subFilter !== 'all') {
      var hasSub = ev && ev.bodies[CSPMC_STATE.subFilter] && ev.bodies[CSPMC_STATE.subFilter].length > 0;
      if (!hasSub) return false;
    }
    if (CSPMC_STATE.search) {
      var q = normSearch(CSPMC_STATE.search);
      var text = b.barangay + ' ' + b.municipality + ' ' + (ev ? ev.vols.map(function (v) { return v.name + ' ' + (v.body || ''); }).join(' ') : '');
      if (normSearch(text).indexOf(q) === -1) return false;
    }
    return true;
  });

  // Section 1: Barangay Teams Tabular Matrix
  var curTeamCol = CSPMC_STATE.teamSortCol || 'brgy';
  var curTeamDir = CSPMC_STATE.teamSortDir || 'asc';

  var teamItems = filteredBrgys.map(function (b) {
    var bkey = b.province + '|' + b.municipality + '|' + b.barangay;
    var ev = evalMap[bkey];
    var cspmcLead = (ev.bodies.CSPMC || []).filter(function (v) { return v.chair; })[0] || ev.vols.filter(function (v) { return v.chair; })[0] || null;
    var cmscLead = (ev.bodies.CMSC || []).filter(function (v) { return v.chair; })[0] || null;
    return {
      b: b,
      bkey: bkey,
      ev: ev,
      cspmcLead: cspmcLead ? cspmcLead.name : '',
      cmscLead: cmscLead ? cmscLead.name : '',
      cmscCount: ev.cmscCount,
      cmscBrestAlum: ev.cmscBrestAlum,
      activeBodiesCount: ev.activeBodies.length,
      membersCount: ev.vols.length,
      womenPct: ev.womenPct,
      status: ev.status,
      reasons: ev.reasons
    };
  });

  var teamExt = {
    brgy: function (t) { return t.b.barangay; },
    muni: function (t) { return t.b.municipality; },
    cspmcLead: function (t) { return t.cspmcLead; },
    cmsc: function (t) { return t.cmscCount; },
    activeBodies: function (t) { return t.activeBodiesCount; },
    members: function (t) { return t.membersCount; },
    womenPct: function (t) { return t.membersCount ? t.womenPct : -1; },
    status: function (t) { return t.status === 'Encoded' ? 2 : (t.status === 'Needs fixing' ? 1 : 0); },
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
      act: 'cspmc-team-sort',
      extraClass: extraClass,
      term: term,
      tooltip: tooltip
    });
  };

  var teamRowsHtml = sortedTeams.map(function (item) {
    var b = item.b;
    var bkey = item.bkey;
    var ev = item.ev;
    var isSelected = selectedBkey === bkey;

    var statusPill = ev.status === 'Encoded'
      ? '<span class="pill good">✓ Compliant</span>'
      : (ev.status === 'Needs fixing' ? '<span class="pill warn">⚠ Needs Attention</span>' : '<span class="pill bad">○ Not Encoded</span>');

    var issuesCell = ev.reasons.length > 0
      ? '<button type="button" class="btn bad btn-xs lacking-btn" data-act="open-cspmc-issues" data-brgy="' + attr(bkey) + '" title="Click to view all ' + ev.reasons.length + ' validation issues">' +
          icon('alert-circle') + ' <span>' + n(ev.reasons.length) + ' lacking</span>' +
        '</button>'
      : '<span class="pill good tiny" title="All Stage 2 requirements met">✓ None</span>';

    var leadCell = item.cspmcLead
      ? '<strong>' + esc(item.cspmcLead) + '</strong> <span class="pill good tiny">Lead</span>'
      : (ev.vols.length ? '<span class="tiny warn-text">⚠ No Lead designated</span>' : '<span class="tiny muted">—</span>');

    var cmscQuota = quotaMiniProgressBar(ev.cmscCount, 3, 1.0, 'Mandatory ≥3 Independent Monitors (SM7 p. 15)');
    var alumBadge = item.cmscBrestAlum ? ' <span class="pill good tiny" title="' + item.cmscBrestAlum + ' member(s) previously served in BResT (encouraged by SM7 p. 15)">✓ ' + item.cmscBrestAlum + ' from BResT</span>' : '';
    var leadInfo = item.cmscLead ? '<div class="tiny muted">Lead: ' + esc(item.cmscLead) + '</div>' : '<div class="tiny warn-text">⚠ No Chair/Lead</div>';
    var cmscCell = '<div>' + cmscQuota + (alumBadge ? '<div style="margin-top:2px">' + alumBadge + '</div>' : '') + leadInfo + '</div>';

    var activeBadges = ev.activeBodies.length
      ? ev.activeBodies.map(function (body) {
          var cnt = (ev.bodies[body.id] || []).length;
          var isFiltered = CSPMC_STATE.subFilter === body.id;
          return '<span class="pill ' + (isFiltered ? 'good' : 'idle') + ' tiny" style="margin:1px 2px" title="' + attr(body.name) + ': ' + cnt + ' member(s)">' + esc(body.short) + ' (' + cnt + ')</span>';
        }).join('')
      : '<span class="tiny muted">No sub-committees encoded</span>';

    var womenMini = quotaMiniProgressBar(ev.women, ev.vols.length, 0.5, 'Target ≥50% Women representation');

    return '<tr class="' + (isSelected ? 'active-row ' : '') + (ev.status === 'Needs fixing' ? 'row-warn' : '') + '">' +
      '<td class="sticky"><strong>' + esc(b.barangay) + '</strong>' +
        (isSelected ? ' <span class="pill good tiny">Viewing</span>' : '') +
      '</td>' +
      (!isMuni ? '<td>' + esc(b.municipality) + '</td>' : '') +
      '<td>' + leadCell + '</td>' +
      '<td>' + cmscCell + '</td>' +
      '<td>' + activeBadges + '</td>' +
      '<td class="num">' + womenMini + '</td>' +
      '<td>' + statusPill + '</td>' +
      '<td>' + issuesCell + '</td>' +
      '<td><div class="row-actions" style="margin:0;gap:4px">' +
        '<button type="button" class="btn ghost btn-xs" data-act="cspmc-pick-brgy" data-v="' + attr(bkey) + '" title="Filter volunteer directory below to ' + esc(b.barangay) + '">' +
          icon('users') + ' <span>' + (isSelected ? 'Selected' : 'CVs (' + n(ev.vols.length) + ')') + '</span>' +
        '</button>' +
        '<button type="button" class="btn ghost btn-xs" data-act="open-cspmc-detail" data-brgy="' + attr(bkey) + '" title="Open Stage 2 Organizational Chart &amp; 8 Sub-Committees">' +
          icon('layers') + ' <span>Org Chart ›</span>' +
        '</button>' +
      '</div></td>' +
    '</tr>';
  }).join('');

  // Section 2: Volunteer Directory for Stage 2
  var displayVols = s2Vols.filter(function (v) {
    if (selectedBkey && (v.province + '|' + v.municipality + '|' + v.barangay !== selectedBkey)) return false;
    if (CSPMC_STATE.subFilter !== 'all' && v.stage2Body !== CSPMC_STATE.subFilter) return false;
    if (CSPMC_STATE.search) {
      var q = normSearch(CSPMC_STATE.search);
      if (v.q.indexOf(q) === -1) return false;
    }
    return true;
  });

  var curVolCol = CSPMC_STATE.volSortCol || 'brgy';
  var curVolDir = CSPMC_STATE.volSortDir || 'asc';
  var s2VolExt = {
    brgy: function (v) { return v.barangay; },
    muni: function (v) { return v.municipality; },
    name: function (v) { return v.name; },
    sub: function (v) { return v.stage2Body || ''; },
    position: function (v) { return v.chair ? 2 : (v.position ? 1 : 0); },
    sex: function (v) { return v.sex; },
    ippwd: function (v) { return [v.ip ? 'IP' : '', v.pwd ? 'PWD' : ''].filter(Boolean).join(', '); },
    frombrest: function (v) { return v.wasBrest ? 1 : 0; },
    start: function (v) { return v.start || ''; }
  };
  var sortedVols = tblSort(displayVols, curVolCol, curVolDir, s2VolExt);
  var shownVols = sortedVols.slice(0, CSPMC_STATE.limit);

  var volRowsHtml = shownVols.map(function (v) {
    var bodyObj = STAGE2_BODY_MAP[v.stage2Body] || null;
    var bodyLabel = bodyObj ? bodyObj.label : (v.body || v.committee);
    var alumBadge = v.wasBrest
      ? '<span class="pill good tiny" title="Volunteer previously served in Barangay Resilience Team (BResT) in Stage 1">✓ From BResT</span>'
      : '<span class="tiny muted">—</span>';

    return '<tr>' +
      '<td class="sticky"><strong>' + esc(v.barangay) + '</strong></td>' +
      (!isMuni ? '<td>' + esc(v.municipality) + '</td>' : '') +
      '<td>' + nameCell(v) + '</td>' +
      '<td><span class="pill idle tiny"><strong>' + esc(v.stage2Body || 'CSPMC') + '</strong></span> <span class="tiny">' + esc(bodyLabel) + '</span></td>' +
      '<td>' + (v.chair ? '<span class="pill good">👑 ' + esc(v.position) + '</span>' : esc(v.position || 'Member')) + '</td>' +
      '<td>' + esc(v.sex || '—') + '</td>' +
      '<td>' + (v.ip ? '<span class="pill idle">IP</span> ' : '') + (v.pwd ? '<span class="pill idle">PWD</span>' : (!v.ip ? '—' : '')) + '</td>' +
      '<td>' + alumBadge + '</td>' +
      '<td>' + esc(v.start || '—') + '</td>' +
      '<td>' + flagPills(v) + '</td>' +
    '</tr>';
  }).join('');

  var volTh = function (col, label, num, sub, title, sticky, extraClass, term, tooltip) {
    return sortTh({
      col: col,
      curCol: curVolCol,
      dir: curVolDir,
      label: label,
      num: num,
      sub: sub,
      title: title,
      sticky: sticky,
      act: 'cspmc-vol-sort',
      extraClass: extraClass,
      term: term,
      tooltip: tooltip
    });
  };

  // Status Filter Cards counts
  var cTotal = brgys.length;
  var cEnc = compliantBrgys;
  var cFix = needsFixBrgys;
  var cNot = notEncodedBrgys;

  var quickCspmcChips = '<div class="quick-filter-bar">' +
    '<span class="tiny text-muted" style="font-weight:700;margin-right:4px;">Governance Presets:</span>' +
    '<button type="button" class="quick-filter-chip' + (CSPMC_STATE.status === 'all' && CSPMC_STATE.subFilter === 'all' ? ' active' : '') + '" data-act="cspmc-chip" data-type="status" data-v="all">' +
      '<span>All Teams</span> <span class="tiny" style="opacity:0.85">(' + n(cTotal) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip chip-good' + (CSPMC_STATE.status === 'encoded' ? ' active' : '') + '" data-act="cspmc-chip" data-type="status" data-v="encoded">' +
      '<span>✓ Compliant</span> <span class="tiny" style="opacity:0.85">(' + n(cEnc) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip chip-warn' + (CSPMC_STATE.status === 'needs_fixing' ? ' active' : '') + '" data-act="cspmc-chip" data-type="status" data-v="needs_fixing">' +
      '<span>⚠️ Needs Attention</span> <span class="tiny" style="opacity:0.85">(' + n(cFix) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip chip-bad' + (CSPMC_STATE.status === 'not_encoded' ? ' active' : '') + '" data-act="cspmc-chip" data-type="status" data-v="not_encoded">' +
      '<span>○ Pending BA2</span> <span class="tiny" style="opacity:0.85">(' + n(cNot) + ')</span>' +
    '</button>' +
    '<span style="color:var(--border-strong);margin:0 2px">|</span>' +
    '<button type="button" class="quick-filter-chip' + (CSPMC_STATE.subFilter === 'CMSC' ? ' active chip-good' : '') + '" data-act="cspmc-chip" data-type="sub" data-v="CMSC">' +
      '<span>CMSC (Monitor)</span> <span class="tiny" style="opacity:0.85">(' + n(s2Vols.filter(function (v) { return v.stage2Body === 'CMSC'; }).length) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip' + (CSPMC_STATE.subFilter === 'CSPMC' ? ' active chip-good' : '') + '" data-act="cspmc-chip" data-type="sub" data-v="CSPMC">' +
      '<span>CSPMC Officers</span> <span class="tiny" style="opacity:0.85">(' + n(s2Vols.filter(function (v) { return v.stage2Body === 'CSPMC'; }).length) + ')</span>' +
    '</button>' +
    '<button type="button" class="quick-filter-chip' + (CSPMC_STATE.subFilter === 'PIT' ? ' active chip-good' : '') + '" data-act="cspmc-chip" data-type="sub" data-v="PIT">' +
      '<span>SPISC / PIT</span> <span class="tiny" style="opacity:0.85">(' + n(s2Vols.filter(function (v) { return v.stage2Body === 'PIT'; }).length) + ')</span>' +
    '</button>' +
    (selectedBkey ? '<button type="button" class="quick-filter-chip active chip-good" data-act="cspmc-pick-brgy" data-v="" title="Clear barangay selection and show all teams">' +
      '<span>Selected: ' + esc(selectedBkey.split('|')[2] || selectedBkey) + '</span> <span class="tiny">✕ Clear</span>' +
    '</button>' : '') +
  '</div>';

  // Sub-committee quick filters
  var subCards = [['all', 'All Bodies', s2Vols.length]].concat(
    STAGE2_BODIES.map(function (body) {
      var cnt = s2Vols.filter(function (v) { return v.stage2Body === body.id; }).length;
      return [body.id, body.short, cnt];
    })
  ).map(function (sb) {
    return '<button type="button" class="filter-card' + (CSPMC_STATE.subFilter === sb[0] ? ' active' : '') + '" data-act="cspmc-sub" data-v="' + sb[0] + '">' +
      '<span class="fc-label">' + esc(sb[1]) + '</span>' +
      '<span class="fc-count">' + n(sb[2]) + '</span>' +
    '</button>';
  }).join('');

  // Municipalities dropdown (for RPMO)
  var munis = baselineMunis();
  var mOpts = '<option value="">All Municipalities</option>';
  munis.forEach(function (m) {
    var v = m.province + '|' + m.municipality;
    mOpts += '<option value="' + attr(v) + '"' + (activeMuni === v ? ' selected' : '') + '>' + esc(m.municipality) + ' (' + esc(m.province) + ')</option>';
  });

  var bOpts = '<option value="">All Barangays</option>' + brgys.map(function (b) {
    var v = b.province + '|' + b.municipality + '|' + b.barangay;
    return '<option value="' + attr(v) + '"' + (selectedBkey === v ? ' selected' : '') + '>' + esc(b.barangay) + '</option>';
  }).join('');

  var subNav = '<div class="sub-nav-tabs">' +
    '<button type="button" class="sub-nav-btn" data-go="volunteers">' + icon('users') + ' <span>Community Volunteers</span></button>' +
    '<button type="button" class="sub-nav-btn" data-go="brest">' + icon('shield') + ' <span>BResT Teams</span></button>' +
    '<button type="button" class="sub-nav-btn active">' + icon('layers') + ' <span>CSPMC &amp; Sub-Committees (Stage 2)</span></button>' +
  '</div>';

  var scopeBanner = isMuni
    ? '<div class="static-val">' + icon('map-pin') + ' <span>Municipality: <strong>' + esc(home().municipality) + '</strong> (' + esc(home().province) + ')</span></div>'
    : '<label class="field"><span>Municipality</span><select data-act="cspmc-muni">' + mOpts + '</select></label>';

  // Build Organizational Chart visualization
  var orgChartSectionHtml = '';
  if (CSPMC_STATE.showOrgChart) {
    if (selectedBkey && evalMap[selectedBkey]) {
      var selParts = selectedBkey.split('|');
      orgChartSectionHtml = buildBarangayOrgChartHtml(evalMap[selectedBkey], selParts[2], selParts[1] + ', ' + selParts[0], true);
    } else {
      var scopeTitle = activeMuni ? activeMuni.split('|')[1] : 'All Monitored Municipalities';
      orgChartSectionHtml = buildAggregateOrgChartHtml(brgys, evalMap, s2Vols, scopeTitle);
    }
  }

  body.innerHTML = subNav + (typeof renderDqaBreadcrumb === 'function' ? renderDqaBreadcrumb() : '') +
    '<div class="card">' +
      '<div class="card-head">' +
        '<div>' +
          '<div class="head-line"><h2>CSPMC &amp; Specialized Sub-Committees (Stage 2)</h2><details class="head-info"><summary title="About this page" aria-label="About this page">i</summary>' +
          '<div class="muted head-info-body">' + (isMuni ? 'Stage 2 committee management for <strong>' + esc(home().municipality) + '</strong>.' : 'Region-wide Stage 2 committee monitoring.') + ' Tracks all 8 specialized sub-committees formed during the 2nd Barangay Assembly (BA2) per Project Manuals (SM1 &amp; SM7).</div></details></div>' +
        '</div>' +
        '<div class="row-actions" style="margin:0">' +
          '<button type="button" class="btn ' + (CSPMC_STATE.showOrgChart ? 'primary' : 'ghost') + ' btn-sm" data-act="cspmc-toggle-org">' + icon('layers') + ' <span>' + (CSPMC_STATE.showOrgChart ? 'Hide Org Chart' : 'Show Org Chart') + '</span></button>' +
          '<button class="btn ghost btn-sm" data-act="cspmc-teams-export">' + icon('download') + ' <span>Export Teams CSV</span></button>' +
          '<button class="btn ghost btn-sm" data-act="cspmc-vols-export">' + icon('download') + ' <span>Export Volunteers CSV</span></button>' +
        '</div>' +
      '</div>' +
      kpiPageLink('cspmc', activeMuni) +
      orgChartSectionHtml +
      '<div class="card-head" style="margin-top:14px;margin-bottom:6px">' +
        '<div><h3 style="margin:0;font-size:13px;text-transform:uppercase;letter-spacing:0.04em;color:var(--text-muted)">Filter by Sub-Committee</h3></div>' +
      '</div>' +
      '<div class="filter-cards" style="margin-bottom:14px">' + subCards + '</div>' +
      '<div class="toolbar-row"><div class="filters" style="margin:0;flex:1">' +
        scopeBanner +
        '<label class="field"><span>Barangay</span><select data-act="cspmc-brgy">' + bOpts + '</select></label>' +
        '<label class="field" style="min-width:240px;flex:1"><span>Search Barangay / Volunteer / Sub-Committee</span><input type="search" id="cspmc-search" value="' + attr(CSPMC_STATE.search) + '" placeholder="Search…"></label>' +
        (CSPMC_STATE.status !== 'all' || CSPMC_STATE.subFilter !== 'all' || CSPMC_STATE.brgy || CSPMC_STATE.search ? '<button type="button" class="btn ghost btn-sm" data-act="cspmc-reset">' + icon('rotate-ccw') + ' <span>Reset</span></button>' : '') +
      '</div></div>' +
      quickCspmcChips +
      '<div class="table-wrap" style="margin-top:12px"><table class="grid"><thead><tr>' +
        teamTh('brgy', 'Barangay (' + sortedTeams.length + ')', false, null, 'Barangay of sub-project implementation', true) +
        (!isMuni ? teamTh('muni', 'Municipality', false, null, 'Local Government Unit') : '') +
        teamTh('cspmcLead', 'CSPMC Lead', false, null, 'Elected head of Community Sub-Project Management Committee') +
        teamTh('cmsc', 'CMSC (Monitoring)', true, 'Min. 3 CVs + Lead', 'Community Monitoring Sub-Committee: independent oversight body reporting to BA') +
        teamTh('activeBodies', 'Active Sub-Committees', true, 'Formed Bodies', 'Number of 8 specialized sub-committees with encoded CVs') +
        teamTh('members', 'Total Members', true, 'Quota ≥50%', 'Total Stage 2 community volunteers and GSI gender balance') +
        teamTh('status', 'Compliance', false, null, 'Stage 2 governance compliance under SM1 §4.2 & SM7 §1.5.1') +
        teamTh('issues', 'Lacking / Issues', false, null, 'Validation warnings for missing leads, quorum deficit, or quotas') +
        '<th>Actions</th>' +
      '</tr></thead><tbody>' + (teamRowsHtml || '<tr><td colspan="9" class="empty-state">No barangays match this filter.</td></tr>') + '</tbody></table></div>' +
      '<hr style="border:0;border-top:1px solid var(--border-subtle);margin:24px 0 16px">' +
      '<div class="card-head" style="margin-bottom:8px">' +
        '<div><h3>Stage 2 Volunteer Directory</h3><div class="tiny">' + (selectedBkey ? 'Showing volunteers for selected barangay: <strong>' + esc(selectedBkey.split('|')[2] || selectedBkey) + '</strong>' : 'All encoded Stage 2 volunteers across monitored barangays') + '</div></div>' +
        '<div class="filters" style="margin:0"><span class="tiny">Showing <strong>' + n(shownVols.length) + '</strong> of <strong>' + n(sortedVols.length) + '</strong></span></div>' +
      '</div>' +
      '<div class="table-wrap"><table class="grid"><thead><tr>' +
        volTh('brgy', 'Barangay', false, null, 'Barangay of residence', true) +
        (!isMuni ? volTh('muni', 'Municipality', false, null, 'Local Government Unit') : '') +
        volTh('name', 'Volunteer Name', false, null, 'Volunteer name recorded in KCIS') +
        volTh('sub', 'Sub-Committee', false, null, 'Assigned Stage 2 Sub-Committee') +
        volTh('position', 'Position', false, null, 'Elected role (Chairperson, Vice-Chair, Member)') +
        volTh('sex', 'Sex', false, null, null, false, '', 'femaleratio', 'Gender / Sex') +
        volTh('ippwd', 'IP / PWD', false, null, null, false, '', 'marginalized', 'Sectoral tags') +
        volTh('frombrest', 'BResT Alum', false, null, 'Whether volunteer transitioned from Stage 1 BResT') +
        volTh('start', 'Term Start', false, null, 'Election or start date') +
        '<th>Cross-check</th>' +
      '</tr></thead><tbody>' + (volRowsHtml || '<tr><td colspan="10" class="empty-state">No Stage 2 volunteers encoded for this selection.</td></tr>') + '</tbody></table></div>' +
      (shownVols.length < sortedVols.length ? '<div class="row-actions" style="margin-top:12px"><button class="btn ghost btn-sm" data-act="cspmc-more">Show ' + Math.min(100, sortedVols.length - shownVols.length) + ' more</button></div>' : '') +
    '</div>';

  bindSearch('cspmc-search', function (v) { CSPMC_STATE.search = v; renderCspmc(); });
  refreshIcons($('cspmc-body'));
}


function openCspmcDetail(bkey) {
  CSPMC_STATE.modalBkey = bkey;
  var parts = bkey.split('|'), P = people();
  var b = (SNAP.barangayRows || []).filter(function (x) { return x.province === parts[0] && x.municipality === parts[1] && x.barangay === parts[2]; })[0];
  var s2Vols = P.volunteers.filter(function (v) { return v.isStage2 && v.province + '|' + v.municipality + '|' + v.barangay === bkey; });
  var ev = evaluateCspmcBarangay(b, s2Vols);

  var statusPill = ev.status === 'Encoded'
    ? '<span class="pill good">✓ Compliant</span>'
    : (ev.status === 'Needs fixing' ? '<span class="pill warn">⚠ Needs Fixing</span>' : '<span class="pill bad">○ Not Encoded</span>');

  var cardsHtml = STAGE2_BODIES.map(function (body) {
    var members = ev.bodies[body.id] || [];
    var isFormed = members.length > 0;
    var hasLead = members.some(function (v) { return v.chair; });
    var isCmsc = body.id === 'CMSC';
    var isCmscLacking = isCmsc && (members.length < 3 || !hasLead);
    var isLeadLacking = body.chairRequired && isFormed && !hasLead;

    var cardAccent = !isFormed ? 'accent-idle' : (isCmscLacking || isLeadLacking ? 'accent-warn' : 'accent-good');
    var badge = isFormed
      ? '<span class="pill good tiny">✓ Formed (' + n(members.length) + ')</span>'
      : '<span class="pill idle tiny">Pending BA2</span>';

    var membersList = members.length
      ? '<ol class="cspmc-member-list">' + members.map(function (v) {
          var alumBadge = (isCmsc && v.wasBrest)
            ? ' <span class="pill good tiny" title="Volunteer previously served in BResT (Stage 1)">✓ From BResT</span>'
            : '';
          return '<li class="cspmc-member-item">' +
            nameCell(v) +
            (v.chair ? ' <span class="pill good tiny">' + esc(v.position) + '</span>' : (v.position ? ' <span class="tiny">' + esc(v.position) + '</span>' : ' <span class="tiny muted">Member</span>')) +
            alumBadge +
          '</li>';
        }).join('') + '</ol>'
      : '<div class="tiny muted" style="margin-top:6px">No volunteer encoded for this sub-committee yet.</div>';

    var warnMsg = '';
    if (isCmsc && isFormed && members.length < 3) {
      warnMsg += '<div class="tiny" style="color:var(--warn-text);font-weight:700;margin-top:4px">⚠ Quorum lacking: SM7 Section 1.5.1 mandates at least 3 CVs (currently has ' + members.length + ').</div>';
    }
    if (body.chairRequired && isFormed && !hasLead) {
      warnMsg += '<div class="tiny" style="color:var(--warn-text);font-weight:700;margin-top:4px">⚠ No designated Chairperson / Lead tagged.</div>';
    }

    return '<div class="cspmc-card ' + (isFormed ? 'formed ' : '') + cardAccent + '">' +
      '<div class="cspmc-card-head">' +
        '<div>' +
          '<div class="cspmc-card-title">' + esc(body.short) + ' · ' + esc(body.name) + '</div>' +
          '<div class="cspmc-card-desc">' + esc(body.desc) + '</div>' +
        '</div>' +
        '<div>' + badge + '</div>' +
      '</div>' +
      warnMsg +
      membersList +
    '</div>';
  }).join('');

  var isOrgView = CSPMC_STATE.modalView !== 'cards';
  var viewContent = isOrgView
    ? buildBarangayOrgChartHtml(ev, parts[2], parts[1] + ', ' + parts[0], false)
    : '<div class="cspmc-grid">' + cardsHtml + '</div>';

  var dlgBody = $('cspmc-dialog-body');
  if (!dlgBody) return;

  dlgBody.innerHTML =
    '<div class="dialog-head">' +
      '<div>' +
        '<h2>' + esc(parts[2]) + ' · Stage 2 CSPMC &amp; Sub-Committees</h2>' +
        '<div class="muted">' + esc(parts[1]) + ', ' + esc(parts[0]) + ' · Kalahi-CIDSS PCRP Stage 2 Organization</div>' +
      '</div>' +
      '<div class="row-actions" style="margin:0">' +
        '<button type="button" class="btn ' + (isOrgView ? 'primary' : 'ghost') + ' btn-xs" data-act="cspmc-modal-view" data-v="org">' + icon('layers') + ' <span>Org Chart</span></button>' +
        '<button type="button" class="btn ' + (!isOrgView ? 'primary' : 'ghost') + ' btn-xs" data-act="cspmc-modal-view" data-v="cards">' + icon('grid') + ' <span>Grid Cards</span></button>' +
        statusPill +
        '<button class="btn ghost icon-btn" value="close" aria-label="Close dialog" title="Close (Esc)">' + icon('x') + '</button>' +
      '</div>' +
    '</div>' +
    (ev.reasons.length ? '<div class="msg warn" style="margin-top:12px">' + icon('alert-triangle') + ' <div><strong>Stage 2 Validation Items</strong><ul style="margin:4px 0 0;padding-left:18px">' + ev.reasons.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul></div></div>' : '') +
    viewContent +
    '<div class="row-actions dialog-foot">' +
      '<button class="btn ghost" value="close">Close</button>' +
    '</div>';

  var dlg = $('cspmc-dialog');
  if (dlg && !dlg.open) {
    if (typeof openModalAnimated === 'function') openModalAnimated(dlg);
    else dlg.showModal();
  }
}

// ===================================================================

function exportCspmcTeamsCsv() {
  var P = people(), isMuni = isMunicipalUser(), key = homeKey();
  var activeMuni = isMuni ? key : (CSPMC_STATE.muni || key || '');
  var brgys = (SNAP.barangayRows || []).filter(function (b) { return !activeMuni || b.province + '|' + b.municipality === activeMuni; });
  var s2Vols = P.volunteers.filter(function (v) {
    if (!v.isStage2) return false;
    return !activeMuni || (v.province + '|' + v.municipality === activeMuni);
  });
  var head = ['Barangay', 'Municipality', 'Province', 'CSPMC Lead', 'CMSC Members', 'CMSC Lead', 'CMSC Quorum Status', 'CMSC BResT Alums', 'Active Sub-Committees', 'Total Members', 'Women Count', 'Women Pct', 'Marginalized Count', 'Marginalized Pct', 'Compliance Status', 'Validation Issues'];
  var rows = brgys.map(function (b) {
    var bv = s2Vols.filter(function (v) { return v.barangay === b.barangay && v.municipality === b.municipality; });
    var ev = evaluateCspmcBarangay(b, bv);
    var cspmcLead = (ev.bodies.CSPMC || []).filter(function (v) { return v.chair; })[0] || ev.vols.filter(function (v) { return v.chair; })[0] || null;
    var cmscLead = (ev.bodies.CMSC || []).filter(function (v) { return v.chair; })[0] || null;
    var activeBodiesStr = ev.activeBodies.map(function (body) { return body.short + ' (' + ev.bodies[body.id].length + ')'; }).join('; ');
    return [
      b.barangay,
      b.municipality,
      b.province,
      cspmcLead ? cspmcLead.name : 'No lead',
      ev.cmscCount,
      cmscLead ? cmscLead.name : 'No lead',
      ev.cmscCount >= 3 ? 'Quorum Met' : 'Lacking (<3)',
      ev.cmscBrestAlum,
      activeBodiesStr || 'None',
      ev.vols.length,
      ev.women,
      ev.womenPct + '%',
      ev.marg,
      ev.margPct + '%',
      ev.status,
      ev.reasons.join('; ')
    ];
  });
  downloadCsv('PCRP_Stage2_CSPMC_teams_' + (activeMuni ? activeMuni.replace(/[^A-Za-z0-9]+/g, '_') : 'region') + '_' + stamp() + '.csv', csvOf([head].concat(rows)));
}

function exportCspmcVolunteersCsv() {
  var P = people(), isMuni = isMunicipalUser(), key = homeKey();
  var activeMuni = isMuni ? key : (CSPMC_STATE.muni || key || '');
  var list = P.volunteers.filter(function (v) {
    if (!v.isStage2) return false;
    return !activeMuni || (v.province + '|' + v.municipality === activeMuni);
  });
  var head = ['Barangay', 'Municipality', 'Province', 'Volunteer Name', 'Sub-Committee Code', 'Sub-Committee Name', 'Position', 'Is Chair', 'Sex', 'IP', 'PWD', 'From BResT Alum', 'Term Start', 'Cross-check Flags'];
  var rows = list.map(function (v) {
    var bodyObj = STAGE2_BODY_MAP[v.stage2Body] || null;
    return [
      v.barangay,
      v.municipality,
      v.province,
      v.name,
      v.stage2Body,
      bodyObj ? bodyObj.name : v.committee,
      v.position,
      v.chair ? 'Yes' : 'No',
      v.sex,
      v.ip ? 'Yes' : 'No',
      v.pwd ? 'Yes' : 'No',
      v.wasBrest ? 'Yes' : 'No',
      v.start,
      (v.flags || []).join('; ')
    ];
  });
  downloadCsv('PCRP_Stage2_CSPMC_volunteers_' + (activeMuni ? activeMuni.replace(/[^A-Za-z0-9]+/g, '_') : 'region') + '_' + stamp() + '.csv', csvOf([head].concat(rows)));
}

// ---- events ---------------------------------------------------------
registerActions('cspmc.js', {
  owns: ['cspmc-', 'open-cspmc-detail', 'open-cspmc-issues'],
  click: cspmcClickAction,
  change: cspmcChangeAction
});
registerPage('cspmc', { owner: 'cspmc.js', render: function () { renderCspmc() } });

function cspmcClickAction(act, v, t, ev) {
  if (t.tagName === 'SELECT') return;

  if (act === 'cspmc-triage') {
    if (v === 'all') { CSPMC_STATE.status = 'all'; CSPMC_STATE.subFilter = 'all'; CSPMC_STATE.brgy = ''; }
    else if (v === 'encoded' || v === 'needs_fixing' || v === 'not_encoded') { CSPMC_STATE.status = v; CSPMC_STATE.subFilter = 'all'; }
    else if (v === 'cmsc_filter') { CSPMC_STATE.subFilter = 'CMSC'; CSPMC_STATE.status = 'all'; }
    renderCspmc();
  }
  else if (act === 'cspmc-chip') {
    var cType = t.getAttribute('data-type');
    if (cType === 'status') { CSPMC_STATE.status = (CSPMC_STATE.status === v && v !== 'all' ? 'all' : v); }
    else if (cType === 'sub') { CSPMC_STATE.subFilter = (CSPMC_STATE.subFilter === v && v !== 'all' ? 'all' : v); }
    renderCspmc();
  }
  else if (act === 'cspmc-pick-brgy') {
    CSPMC_STATE.brgy = (CSPMC_STATE.brgy === v ? '' : v);
    renderCspmc();
  }
  else if (act === 'cspmc-status') { CSPMC_STATE.status = v; renderCspmc(); }
  else if (act === 'cspmc-sub') { CSPMC_STATE.subFilter = v; renderCspmc(); }
  else if (act === 'cspmc-toggle-org') { CSPMC_STATE.showOrgChart = !CSPMC_STATE.showOrgChart; renderCspmc(); }
  else if (act === 'cspmc-modal-view') {
    CSPMC_STATE.modalView = v || 'org';
    if (CSPMC_STATE.modalBkey) openCspmcDetail(CSPMC_STATE.modalBkey);
  }
  else if (act === 'cspmc-reset') { CSPMC_STATE.status = 'all'; CSPMC_STATE.subFilter = 'all'; CSPMC_STATE.brgy = ''; CSPMC_STATE.search = ''; renderCspmc(); }
  else if (act === 'cspmc-team-sort') {
    var cCol = t.getAttribute('data-col');
    if (CSPMC_STATE.teamSortCol === cCol) CSPMC_STATE.teamSortDir = CSPMC_STATE.teamSortDir === 'asc' ? 'desc' : 'asc';
    else { CSPMC_STATE.teamSortCol = cCol; CSPMC_STATE.teamSortDir = (cCol === 'brgy' || cCol === 'muni') ? 'asc' : 'desc'; }
    renderCspmc();
  }
  else if (act === 'cspmc-vol-sort') {
    var vCol = t.getAttribute('data-col');
    if (CSPMC_STATE.volSortCol === vCol) CSPMC_STATE.volSortDir = CSPMC_STATE.volSortDir === 'asc' ? 'desc' : 'asc';
    else { CSPMC_STATE.volSortCol = vCol; CSPMC_STATE.volSortDir = 'asc'; }
    renderCspmc();
  }
  else if (act === 'cspmc-more') { CSPMC_STATE.limit += 100; renderCspmc(); }
  else if (act === 'open-cspmc-detail') {
    var bkey = t.getAttribute('data-brgy') || (t.closest('[data-brgy]') && t.closest('[data-brgy]').getAttribute('data-brgy'));
    if (bkey) openCspmcDetail(bkey);
  }
  else if (act === 'open-cspmc-issues') {
    var bkey = t.getAttribute('data-brgy') || (t.closest('[data-brgy]') && t.closest('[data-brgy]').getAttribute('data-brgy'));
    var b = (SNAP.barangayRows || []).filter(function (x) { return (x.province + '|' + x.municipality + '|' + x.barangay) === bkey; })[0];
    var P = people();
    var bv = P.volunteers.filter(function (v) { return v.isStage2 && (v.province + '|' + v.municipality + '|' + v.barangay === bkey); });
    var evObj = evaluateCspmcBarangay(b, bv);
    var issues = evObj.reasons;
    var brgyName = b ? b.barangay : 'Barangay';
    var muniLoc = b ? (b.municipality + ', ' + b.province) : '';
    openLackingModal(bkey, issues, brgyName + ' · CSPMC & Sub-Committees Issues', muniLoc + ' · ' + issues.length + ' validation issue' + (issues.length === 1 ? '' : 's'));
  }
  else if (act === 'cspmc-teams-export') exportCspmcTeamsCsv();
  else if (act === 'cspmc-vols-export') exportCspmcVolunteersCsv();

  // MResT
}

function cspmcChangeAction(act, v, t, ev) {
  if (act === 'cspmc-muni') { CSPMC_STATE.muni = t.value; CSPMC_STATE.brgy = ''; renderCspmc(); }
  else if (act === 'cspmc-brgy') { CSPMC_STATE.brgy = t.value; renderCspmc(); }
}
