// MODULE 6: MResT (Municipal Resilience Team Dedicated Module)
// Per SM1 Section 3.1 (pp. 13-15) & SM7 Section 1.5.1
// Mandates: Mayor Chair, MPDC/MDRRMO Leads, All Barangay Captains
// with Community Wing comprising not less than 50% of membership.
// ===================================================================

var MREST_CLUSTERS = [
  { id: 'CAPTAINS', name: 'Barangay Captains (Punong Barangays)', short: 'Punong Barangays', desc: 'All Barangay Captains in the municipality (mandated ≥50% of MResT quorum per SM1 Para 13)', wing: 'community', isCommunity: true },
  { id: 'IPMR', name: 'Indigenous Peoples Mandatory Rep', short: 'IPMR', desc: 'Mandatory representation for ancestral domains & IP communities', wing: 'community', isCommunity: true },
  { id: 'CSO', name: 'Civil Society & NGOs', short: 'CSO / NGO', desc: 'Accredited CSOs, NGOs, and Peoples Organizations (min. 2 reps)', wing: 'community', isCommunity: true },
  { id: 'INFRA', name: 'Engineering & Infrastructure', short: 'Engineering (MEO)', desc: 'Municipal Engineering Office, technical inspections, & sub-project design review', wing: 'technical', isCommunity: false },
  { id: 'SOCIAL', name: 'Social Protection & Health', short: 'Social & Health', desc: 'MSWDO & Municipal Health Office (MHO) ensuring community safeguards', wing: 'technical', isCommunity: false },
  { id: 'CLIMATE', name: 'Environment & Agriculture', short: 'Climate & Agri', desc: 'MENRO (climate action/forestry) and MAO (agriculture & food resilience)', wing: 'technical', isCommunity: false },
  { id: 'FINANCE', name: 'Finance, Budget & Enterprise', short: 'Finance & Budget', desc: 'MBO, Municipal Accountant, MTO, MEEDO, and PESO for LCC counterparting', wing: 'technical', isCommunity: false }
];
var MREST_CLUSTER_MAP = {};
MREST_CLUSTERS.forEach(function (c) { MREST_CLUSTER_MAP[c.id] = c; });

/** The MResT member's KCIS tag: the Mrest Designation Name when it adds to the position (MResT Profile), else the committee. */
function mrestTagOf(r) {
  if (r.source === 'profile') return r.designation && normAlpha(r.designation) !== normAlpha(r.position) ? r.designation : '';
  return r.committee || 'MResT';
}

/** Whether an MResT position names an alternate ("ME - Alternate", "ALTERNATE-MENRO"): it stands in for the principal of that office. */
function mrestIsAlternate(pos) { return /alternate/.test(normAlpha(pos || '')); }
/** A member is an alternate when KCIS says so in the position or the designation ("MAO" / "MAO - Alternate"). */
function mrestIsAlternateMember(v) { return mrestIsAlternate(v.position) || mrestIsAlternate(v.designation); }

/**
 * The office a position names, as one key, so an alternate can be matched to its principal:
 * "ME - Alternate", "Municipal Engineer" and "MUNIICPAL ENGINEER" are all 'me'. Unknown offices keep their own text.
 */
function mrestOfficeKey(text) {
  var a = normAlpha(text || '').replace(/alternate/g, '').replace(/^oic/, '').replace(/head$/, '');
  if (!a || a === 'member' || a === 'mrestmember' || a === 'members') return '';
  var has = function (s) { return a.indexOf(s) !== -1; };
  if (has('vicemayor')) return 'vicemayor';
  if (has('mayor')) return 'mayor';
  if (has('mswd') || has('socialwelfare')) return 'mswdo';
  if (has('mnao') || has('nutrition')) return 'mnao';
  if (has('mho') || has('healthofficer') || has('municipalhealth')) return 'mho';
  if (has('menro') || has('environment')) return 'menro';
  if (has('mao') || has('agricultur')) return 'mao';
  if (has('mbo') || has('budget')) return 'mbo';
  if (a === 'ma' || has('accountant')) return 'ma';
  if (has('meedo') || has('enterprise')) return 'meedo';
  if (has('peso') || has('employment')) return 'peso';
  if (has('mpdc') || has('mpdo') || has('planning')) return 'mpdc';
  if (has('drrm') || has('disaster')) return 'mdrrmo';
  if (a === 'me' || a === 'meo' || has('engineer') || has('enginer') || has('engineeer')) return 'me';
  if (has('mlgoo') || has('dilg')) return 'mlgoo';
  if (has('ipmr') || has('indigenous')) return 'ipmr';
  if (has('cso') || has('ngo') || has('civilsociety')) return 'cso';
  if (has('masso') || has('assessor')) return 'assessor';
  if (has('treasur') || a === 'mto') return 'mto';
  if (a === 'mio' || has('informationofficer')) return 'mio';
  if (has('nurse')) return 'nurse';
  if (has('liga') || a === 'abc' || has('abcpresident')) return 'abc';
  if (has('punongbarangay') || has('captain')) return 'pb';
  if (has('sbrepresentative') || has('sangguniang') || has('councilor') || a === 'sb' || has('sbfor') || has('sbcommittee')) return 'sb';
  return a;
}

/** Each alternate of a municipality's MResT, its office, and whether a principal of that office is encoded. */
function mrestAlternates(vols) {
  var principals = {};
  vols.forEach(function (v) {
    if (mrestIsAlternateMember(v)) return;
    [v.position, v.designation].forEach(function (t) { var k = mrestOfficeKey(t); if (k) principals[k] = true; });
  });
  return vols.filter(mrestIsAlternateMember).map(function (v) {
    var office = mrestOfficeKey(mrestIsAlternate(v.position) ? v.position : v.designation) || mrestOfficeKey(v.position);
    return { member: v, office: office, label: mrestOfficeLabel(v), hasPrincipal: !!(office && principals[office]) };
  });
}
/** The office an alternate stands in for, as written in KCIS without the word "Alternate". */
function mrestOfficeLabel(v) {
  var t = mrestIsAlternate(v.position) ? v.position : (v.designation || v.position);
  return String(t || '').replace(/\s*-?\s*alternate\s*-?\s*/i, ' ').replace(/^[\s-]+|[\s-]+$/g, '') || 'unknown office';
}
/** "ME, MSWDO" — the offices whose alternate has no principal encoded. */
// ---- KPI 1.10: women's representation and leadership in MResTs --------------------------------------
// SM7 §2.4 (Component 1, indicator 9, p. 27); Results Matrix p. 57; Indicator Documentation p. 75–76.
// A municipality meets it when women are at least 40% of the MResT members and at least 30% of those women are leaders.
var MREST_WOMEN_SHARE = 0.4, MREST_WOMEN_LEADERS = 0.3;
var MREST_WOMEN_TARGETS = { 2026: 0.3, 2027: 0.6, 2028: 0.7, 2029: 0.8, 2030: 0.9 };

/**
 * Whether a member is a leader per the SM7 list (Indicator Documentation p. 76), from the office in KCIS:
 * the Mayor, Vice Mayor and SB members (the IPMR sits in the SB); Punong Barangays and the Liga president;
 * LGU department heads (division chiefs); CSO representatives (as CSO officers). Alternates, MLGOO (DILG, not
 * the LGU), nurses and staff, ACT/MCT and members with no office in KCIS are not counted as leaders.
 */
function mrestIsLeader(v) {
  if (mrestIsAlternateMember(v)) return false;
  var role = classifyMrestRole(v.position, v.committee), office = mrestOfficeKey(v.position);
  if (role === 'UNSET' || role === 'ACT_MCT' || role === 'OTHER') return false;
  if (office === 'mlgoo' || office === 'nurse' || office === 'mnao' || office === 'mio') return false;
  if (/staff|aide|secretariat|assistant|clerk/.test(normAlpha(v.position || ''))) return false;
  return true;
}

/**
 * NPMO advisory: an alternate counts as a leader when the principal of the office is a leader, whatever the
 * alternate's own position. On unless the user turns it off on the MResT checklist.
 */
function mrestAltLeaderOn() { return prefs().mrestAltLeader !== false; }
function mrestAltLeaderText(on) {
  return on ? 'Alternates count as leaders when their principal is a leader (NPMO advisory)'
    : 'Alternates are not counted as leaders';
}

/**
 * The women leaders of one MResT. With the NPMO rule, an alternate whose office has a principal who is a leader
 * is a leader too; an alternate with no principal encoded is not, since the office cannot be confirmed.
 */
function mrestLeaders(list, altRule) {
  var leadOffice = {};
  if (altRule) list.forEach(function (v) {
    if (!mrestIsAlternateMember(v) && mrestIsLeader(v)) [v.position, v.designation].forEach(function (t) { var k = mrestOfficeKey(t); if (k) leadOffice[k] = true; });
  });
  var altOffice = {};
  if (altRule) mrestAlternates(list).forEach(function (a) { altOffice[mrestMemberId(a.member)] = a.office; });
  return list.filter(function (v) {
    if (!mrestIsAlternateMember(v)) return mrestIsLeader(v);
    var office = altOffice[mrestMemberId(v)];
    return !!(altRule && office && leadOffice[office]);
  });
}

/**
 * KPI 1.10 for one MResT, whatever its composition: members (ACT/MCT left out; alternates in), women, women leaders,
 * and the two tests. Members with no sex in KCIS are not counted as women: the share can only rise once they are encoded.
 * altRule: count alternates as leaders when their principal is one (default: the saved setting, on).
 */
function mrestWomenKpi(vols, altRule) {
  if (altRule === undefined) altRule = mrestAltLeaderOn();
  var list = (vols || []).filter(function (v) { return classifyMrestRole(v.position, v.committee) !== 'ACT_MCT'; });
  var women = list.filter(function (v) { return v.sex === 'female'; });
  var leaderIds = {};
  mrestLeaders(list, altRule).forEach(function (v) { leaderIds[mrestMemberId(v)] = true; });
  var leaders = women.filter(function (v) { return leaderIds[mrestMemberId(v)]; });
  var altLeaders = leaders.filter(mrestIsAlternateMember).length;
  var r = { members: list.length, women: women.length, leaders: leaders.length, altLeaders: altLeaders, altRule: !!altRule,
    noSex: list.filter(function (v) { return v.sex !== 'male' && v.sex !== 'female'; }).length,
    share: list.length ? women.length / list.length : null, leaderShare: women.length ? leaders.length / women.length : null };
  r.assessed = list.length > 0;
  r.shareMet = r.assessed && r.share >= MREST_WOMEN_SHARE;
  r.leadersMet = r.women > 0 && r.leaderShare >= MREST_WOMEN_LEADERS;
  r.met = r.shareMet && r.leadersMet;
  r.status = !r.assessed ? 'none' : r.met ? 'met' : 'below';
  return r;
}
/** The KPI 1.10 target for the pull date's year (Results Matrix p. 57); the 2030 target after that. */
function mrestWomenTarget(dateText) {
  var y = Number(String(dateText || '').slice(0, 4)) || new Date().getFullYear();
  return MREST_WOMEN_TARGETS[Math.min(Math.max(y, 2026), 2030)];
}

/** A member's identity inside one MResT: name and office, since one person may hold two seats. */
function mrestMemberId(v) { return (v.key || '') + '|' + (v.position || '') + '|' + (v.designation || ''); }
/** The member table's tag on an alternate: whether the principal of the office is in the MResT. */
function mrestAltPill(v, altByKey) {
  var a = altByKey[mrestMemberId(v)];
  if (!a) return '';
  return a.hasPrincipal ? ' <span class="pill idle tiny" title="Alternate: the principal ' + attr(a.label) + ' is encoded">Alternate</span>'
    : ' <span class="pill warn tiny" title="No principal ' + attr(a.label) + ' is encoded in this MResT">⚠ Alternate · principal not encoded</span>';
}
function mrestOrphanText(alts) {
  var seen = {}, out = [];
  alts.forEach(function (a) { if (!a.hasPrincipal && !seen[a.office]) { seen[a.office] = true; out.push(a.label); } });
  return out.join(', ');
}

/** Whether a member counts in the community-wing share: anyone with an office encoded, alternates included, except ACT/MCT linkages. */
function mrestCountsInShare(v) {
  var role = classifyMrestRole(v.position, v.committee);
  return role !== 'ACT_MCT' && role !== 'UNSET';
}

/**
 * The cluster of an MResT member from the office in KCIS. 'UNSET' when KCIS has no office for them
 * (no position, or only "Member" / "MResT Member"). An alternate takes the cluster of the office it stands in for.
 */
function classifyMrestRole(pos, com) {
  var p = normAlpha(pos || '').replace(/^alternate|alternate$/, '');
  if (!p || p === 'member' || p === 'mrestmember' || p === 'members') return 'UNSET';
  if (p === 'ma') return 'FINANCE';                                   // KCIS position code: Municipal Accountant
  if (p.indexOf('vicemayor') !== -1) return 'SB_DILG';                 // presiding officer of the Sangguniang Bayan

  // 1. Local Chief Executive / Mayor
  if (p.indexOf('mayor') !== -1 || p.indexOf('lce') !== -1 || p.indexOf('localchiefexecutive') !== -1) {
    if (p.indexOf('vice') === -1) return 'LCE';
  }
  if ((p === 'chair' || p === 'chairperson' || p === 'chairman' || p === 'head') && p.indexOf('vice') === -1 && p.indexOf('co') === -1) {
    return 'LCE';
  }

  // 2. Planning & Operational Lead (Co-Chair)
  if (p.indexOf('mpdc') !== -1 || p.indexOf('mpdo') !== -1 || p.indexOf('planninganddevelopment') !== -1 || p.indexOf('planningcoordinator') !== -1 || p.indexOf('cochair') !== -1 || p.indexOf('vicechair') !== -1) {
    return 'LEAD';
  }
  if (p.indexOf('mdrrm') !== -1 || p.indexOf('disaster') !== -1) {
    return 'LEAD';
  }

  // 3. Barangay Captains (Punong Barangays)
  if (p.indexOf('captain') !== -1 || p.indexOf('punongbarangay') !== -1 || p.indexOf('pb') !== -1 || p.indexOf('brgycaptain') !== -1 || p.indexOf('barangaychair') !== -1 || p.indexOf('liga') !== -1 || p.indexOf('lnb') !== -1 || p.indexOf('abc') !== -1) {
    return 'CAPTAINS';
  }

  // 4. Legislative & DILG Oversight
  if (p.indexOf('sangguniangbayan') !== -1 || p.indexOf('sbmember') !== -1 || p.indexOf('sb') !== -1 || p.indexOf('councilor') !== -1 || p.indexOf('mlgoo') !== -1 || p.indexOf('dilg') !== -1) {
    return 'SB_DILG';
  }

  // 5. Indigenous Peoples Mandatory Representative
  if (p.indexOf('ipmr') !== -1 || p.indexOf('indigenous') !== -1 || p.indexOf('tribal') !== -1) {
    return 'IPMR';
  }

  // 6. Engineering & Infrastructure
  if (p.indexOf('engineer') !== -1 || p.indexOf('meo') !== -1 || p.indexOf('building') !== -1 || p.indexOf('infra') !== -1 || p === 'me') {
    return 'INFRA';
  }

  // 7. Social Protection & Health
  if (p.indexOf('mswdo') !== -1 || p.indexOf('socialwelfare') !== -1 || p.indexOf('socialworker') !== -1 || p.indexOf('health') !== -1 || p.indexOf('mho') !== -1 || p.indexOf('doctor') !== -1 || p.indexOf('nurse') !== -1 || p.indexOf('rhu') !== -1 || p.indexOf('nutrition') !== -1 || p.indexOf('mnao') !== -1) {
    return 'SOCIAL';
  }

  // 8. Environment & Agriculture
  if (p.indexOf('menro') !== -1 || p.indexOf('environment') !== -1 || p.indexOf('naturalresource') !== -1 || p.indexOf('mao') !== -1 || p.indexOf('agricultur') !== -1 || p.indexOf('fisher') !== -1) {
    return 'CLIMATE';
  }

  // 9. Finance, Budget, Accounting & Enterprise
  if (p.indexOf('budget') !== -1 || p.indexOf('mbo') !== -1 || p.indexOf('account') !== -1 || p.indexOf('treasur') !== -1 || p.indexOf('mto') !== -1 || p.indexOf('meedo') !== -1 || p.indexOf('enterprise') !== -1 || p.indexOf('peso') !== -1 || p.indexOf('employment') !== -1 || p.indexOf('assessor') !== -1) {
    return 'FINANCE';
  }

  // 10. Civil Society & Non-Government Organizations
  if (p.indexOf('cso') !== -1 || p.indexOf('ngo') !== -1 || p.indexOf('civilsociety') !== -1 || p.indexOf('po') !== -1 || p.indexOf('peoplesorg') !== -1 || p.indexOf('private') !== -1 || p.indexOf('sector') !== -1) {
    return 'CSO';
  }

  // 11. External Technical Linkage (ACT / MCT)
  if (p.indexOf('act') !== -1 || p.indexOf('mct') !== -1 || p.indexOf('areacoordinator') !== -1 || p.indexOf('communityfacilitator') !== -1 || p.indexOf('facilitator') !== -1) {
    return 'ACT_MCT';
  }

  return 'OTHER';
}

function buildMrestOrgChartHtml(muniName, provName, muniVols, totalBarangays, eoTag, isVerified, eoCount) {
  var byRole = {
    LCE: [], LEAD: [], SB_DILG: [], ACT_MCT: [],
    CAPTAINS: [], IPMR: [], CSO: [],
    INFRA: [], SOCIAL: [], CLIMATE: [], FINANCE: [], OTHER: []
  };

  muniVols.forEach(function (v) {
    var r = classifyMrestRole(v.position, v.committee);
    if (!byRole[r]) byRole[r] = [];
    byRole[r].push(v);
  });

  var communityVols = byRole.CAPTAINS.concat(byRole.IPMR).concat(byRole.CSO);
  var technicalVols = byRole.INFRA.concat(byRole.SOCIAL).concat(byRole.CLIMATE).concat(byRole.FINANCE);
  var shareSummary = getMrestTriageSummary(muniVols, totalBarangays);
  var internalTotal = shareSummary.internalTotal;
  var communityPct = shareSummary.communityPct;
  var isQuorumMet = communityPct >= 50;

  var mayorVols = byRole.LCE;
  var leadVols = byRole.LEAD;
  var sbVols = byRole.SB_DILG;
  var actVols = byRole.ACT_MCT;
  var captains = byRole.CAPTAINS;

  function renderMemberStack(list) {
    if (!list || !list.length) return '<div class="tiny muted" style="margin-top:2px">No members encoded</div>';
    return '<div class="org-member-stack">' + list.map(function (v) {
      var rowTag = (eoTag && eoTag.rows && eoTag.rows[v.key]) || null;
      var tagPill = !rowTag ? '' : (rowTag.s === 'match' ? ' <span class="pill good tiny" title="Verified against Mayor\'s EO">✓ EO</span>' : ' <span class="pill warn tiny" title="Differs from Mayor\'s EO">⚠ EO</span>');
      return '<div class="org-member-row">' +
        '<span>' + nameCell(v) + tagPill + '</span>' +
        '<span class="tiny muted">' + esc(v.position || 'Member') + '</span>' +
      '</div>';
    }).join('') + '</div>';
  }

  function renderClusterBox(clusterId, title, desc, vols, req) {
    var isFilterActive = MRT_STATE.clusterFilter === clusterId;
    var count = vols.length;
    var ok = req ? count >= req : count > 0;
    var accent = count === 0 ? 'accent-idle' : (ok ? 'accent-good' : 'accent-warn');
    return '<div class="org-node clickable ' + accent + (isFilterActive ? ' active-filter' : '') + '" data-act="mrt-cluster" data-v="' + attr(isFilterActive ? 'all' : clusterId) + '" title="Click to filter member roster by ' + attr(title) + '">' +
      '<div class="org-node-top">' +
        '<span class="org-node-code">' + esc(title) + '</span>' +
        '<span class="pill ' + (ok ? 'good' : (count > 0 ? 'warn' : 'idle')) + ' tiny">' + n(count) + ' in KCIS</span>' +
      '</div>' +
      '<div class="org-node-mandate">' + esc(desc) + '</div>' +
      renderMemberStack(vols) +
    '</div>';
  }

  // Punong Barangays Stack
  var captainsRosterHtml = '';
  if (captains.length > 0) {
    captainsRosterHtml = '<div class="mrest-captains-roster">' +
      captains.map(function (v) {
        var rowTag = (eoTag && eoTag.rows && eoTag.rows[v.key]) || null;
        var tagPill = !rowTag ? '' : (rowTag.s === 'match' ? ' <span class="pill good tiny">✓ EO</span>' : ' <span class="pill warn tiny">⚠ EO</span>');
        var posLabel = v.position ? esc(v.position) : 'Punong Barangay';
        return '<div class="mrest-captain-card">' +
          '<div>' + nameCell(v) + tagPill + '</div>' +
          '<div class="tiny"><span class="mrest-pb-badge">PB</span> <span class="muted">' + posLabel + '</span></div>' +
        '</div>';
      }).join('') +
    '</div>';
  } else {
    captainsRosterHtml = '<div class="tiny warn-text" style="margin-top:6px;line-height:1.4">' +
      '⚠ No Punong Barangays encoded in KCIS yet. SM1 Section 3.1 mandates that all Barangay Captains (or cluster reps if &gt;30 brgys) must participate and comprise ≥50% of MResT.' +
    '</div>';
  }

  var isCaptainsFilter = MRT_STATE.clusterFilter === 'CAPTAINS';
  var captainsNode = '<div class="org-node clickable ' + (captains.length > 0 ? 'accent-good' : 'accent-warn') + (isCaptainsFilter ? ' active-filter' : '') + '" data-act="mrt-cluster" data-v="' + attr(isCaptainsFilter ? 'all' : 'CAPTAINS') + '" title="Click to filter roster for Barangay Captains">' +
    '<div class="org-node-top">' +
      '<span class="org-node-code">ALL BARANGAY CAPTAINS (PUNONG BARANGAYS)</span>' +
      '<span class="pill ' + (captains.length >= totalBarangays && totalBarangays > 0 ? 'good' : (captains.length > 0 ? 'warn' : 'bad')) + ' tiny">' +
        n(captains.length) + ' / ' + n(totalBarangays) + ' Barangays' +
      '</span>' +
    '</div>' +
    '<div class="org-node-name">Direct Barangay &amp; Community Executive Representation</div>' +
    '<div class="org-node-mandate">Mandated by SM1 Section 3.1: All Punong Barangays represent their communities in municipal risk profiling, PRVA integration, and LCC prioritization.' + (totalBarangays > 30 ? ' (Eligible for ecosystem clustering per SM1 Para 12).' : '') + '</div>' +
    captainsRosterHtml +
  '</div>';

  var mayorContent = mayorVols.length > 0
    ? renderMemberStack(mayorVols)
    : '<div class="org-lead-box"><span class="org-lead-label">Municipal Mayor / LCE</span><span class="tiny warn-text">⚠ No Mayor designated in KCIS</span></div>';

  var leadContent = leadVols.length > 0
    ? renderMemberStack(leadVols)
    : '<div class="org-lead-box"><span class="org-lead-label">MPDC &amp; MDRRMO Leads</span><span class="tiny warn-text">⚠ No Planning / DRRM lead tagged</span></div>';

  var sbContent = sbVols.length > 0
    ? renderMemberStack(sbVols)
    : '<div class="tiny muted" style="margin-top:4px">Sangguniang Bayan &amp; MLGOO (DILG)</div>';

  var actContent = actVols.length > 0
    ? renderMemberStack(actVols)
    : '<div class="tiny muted" style="margin-top:4px">DSWD Kalahi-CIDSS Area Coordinating Team (ACT) &amp; Municipal Coordinating Team (MCT) Operations Support</div>';

  // The community share is shown for information: it does not decide whether the MResT is formed.
  var communityQuotaBadge = '<span class="pill idle" title="PBs, IPMR and CSOs among members with an office">' + communityPct + '% community share</span>';

  return '<div class="cspmc-org-wrap">' +
    '<div class="cspmc-org-legend">' +
      '<div><strong>' + esc(muniName) + ' · Municipal Resilience Team (MResT) Co-Governance Chart</strong> <span class="muted">(Province of ' + esc(provName) + ' · Organized via Mayor\'s Executive Order per SM1 Section 3.1)</span></div>' +
      '<div class="cspmc-org-legend-items">' +
        (MRT_STATE.clusterFilter !== 'all' ? '<button type="button" class="btn ghost btn-xs" data-act="mrt-cluster" data-v="all">' + icon('x') + ' Clear Filter (' + esc(MRT_STATE.clusterFilter) + ')</button>' : '') +
        '<span><span class="org-legend-dot" style="background:var(--primary)"></span>Executive Core</span>' +
        '<span><span class="org-legend-dot" style="background:var(--good)"></span>Community Wing (≥50% Mandate)</span>' +
        '<span><span class="org-legend-dot" style="background:#6366f1"></span>MLGU Technical Wing</span>' +
      '</div>' +
    '</div>' +
    '<div class="cspmc-org-inner">' +
      '<!-- Tier 1 Apex: Office of the Municipal Mayor -->' +
      '<div class="org-tier-apex">' +
        '<div class="org-node-apex">' +
          '<div class="org-node-apex-title">' + icon('award') + ' <span>OFFICE OF THE MUNICIPAL MAYOR (CHAIRPERSON)</span></div>' +
          '<div class="org-node-apex-sub">Local Chief Executive · Legally Convenes MResT via Executive Order (EO)</div>' +
          mayorContent +
        '</div>' +
      '</div>' +
      '<div class="org-stem-down"></div>' +
      '<!-- Tier 2 Middle: Legislative Oversight, Operational Steering, Technical Link -->' +
      '<div class="org-tier-middle">' +
        '<div class="org-mid-col side-left">' +
          '<div class="org-connector-tag">Legislative &amp; DILG Oversight (Reports to SB/Mayor)</div>' +
          '<div class="org-node accent-idle" data-act="mrt-cluster" data-v="' + attr(MRT_STATE.clusterFilter === 'SB_DILG' ? 'all' : 'SB_DILG') + '" style="cursor:pointer">' +
            '<div class="org-node-top"><span class="org-node-code">SB &amp; MLGOO (DILG)</span><span class="pill ' + (sbVols.length >= 2 ? 'good' : 'idle') + ' tiny">' + n(sbVols.length) + ' in KCIS</span></div>' +
            '<div class="org-node-mandate">SB Committee on Appropriations &amp; Social Welfare; MLGOO ensuring local policy alignment</div>' +
            sbContent +
          '</div>' +
        '</div>' +
        '<div class="org-mid-col center-core">' +
          '<div class="org-connector-tag">Operational Steering &amp; Secretariat</div>' +
          '<div class="org-node accent-exec" data-act="mrt-cluster" data-v="' + attr(MRT_STATE.clusterFilter === 'LEAD' ? 'all' : 'LEAD') + '" style="cursor:pointer">' +
            '<div class="org-node-top"><span class="org-node-code">MPDC &amp; MDRRMO LEADS</span><span class="pill ' + (leadVols.length > 0 ? 'good' : 'warn') + ' tiny">' + (leadVols.length > 0 ? '✓ Designated' : 'Pending') + '</span></div>' +
            '<div class="org-node-mandate">Designated Co-Chairpersons · Steers CRIP, MRP Workshop, and Inter-Departmental Work</div>' +
            leadContent +
          '</div>' +
        '</div>' +
        '<div class="org-mid-col side-right">' +
          '<div class="org-connector-tag">Field Technical Guidance &amp; Coaching</div>' +
          '<div class="org-node accent-idle">' +
            '<div class="org-node-top"><span class="org-node-code">DSWD KALAHI-CIDSS</span><span class="pill idle tiny">Field Support</span></div>' +
            '<div class="org-node-mandate">Area Coordinating Team (ACT) &amp; Municipal Coordinating Team (MCT) technical facilitators</div>' +
            actContent +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="org-stem-down"></div>' +
      '<div class="org-connector-tag" style="margin-bottom:6px">Balanced Co-Governance Architecture: Community Voice &amp; MLGU Technical Operations</div>' +
      '<!-- Tier 3 Dual Wings: Community (≥50%) vs MLGU Technical Departments -->' +
      '<div class="mrest-dual-wings">' +
        '<!-- Left Wing: Community & Barangay Leadership Wing -->' +
        '<div class="mrest-wing-box community-wing">' +
          '<div class="mrest-wing-head">' +
            '<div>' +
              '<div class="mrest-wing-title">' + icon('users') + ' <span>Community &amp; Barangay Leadership Wing</span></div>' +
              '<div class="mrest-wing-sub">Mandated by SM1 Section 3.1 Para 13 to comprise not less than 50% of MResT membership</div>' +
            '</div>' +
            '<div>' + communityQuotaBadge + '</div>' +
          '</div>' +
          captainsNode +
          '<div class="mrest-sub-grid">' +
            renderClusterBox('IPMR', 'IP MANDATORY REP (IPMR)', 'Representation for Ancestral Domains and Indigenous Communities per IPRA', byRole.IPMR, 0) +
            renderClusterBox('CSO', 'ACCREDITED CSOS / NGOS', 'Civil Society, NGOs, &amp; Sectoral PO Leaders (min. 2 reps per SM1 Para 11)', byRole.CSO, 2) +
          '</div>' +
        '</div>' +
        '<!-- Right Wing: MLGU Technical & Sectoral Wing -->' +
        '<div class="mrest-wing-box technical-wing">' +
          '<div class="mrest-wing-head">' +
            '<div>' +
              '<div class="mrest-wing-title">' + icon('building-2') + ' <span>MLGU Technical &amp; Sectoral Wing</span></div>' +
              '<div class="mrest-wing-sub">Hazard integration, technical review, engineering verification, &amp; LCC budgeting</div>' +
            '</div>' +
            '<div><span class="pill idle tiny">' + n(technicalVols.length) + ' in KCIS</span></div>' +
          '</div>' +
          '<div class="mrest-sub-grid">' +
            renderClusterBox('INFRA', 'ENGINEERING (MEO)', 'Municipal Engineering Office, technical inspections, &amp; sub-project feasibility', byRole.INFRA, 1) +
            renderClusterBox('SOCIAL', 'SOCIAL WELFARE &amp; HEALTH', 'MSWDO &amp; Municipal Health Office (MHO) ensuring community safeguards', byRole.SOCIAL, 1) +
            renderClusterBox('CLIMATE', 'ENVIRONMENT &amp; AGRI', 'MENRO (climate resilience) &amp; MAO (food security/fisherfolk)', byRole.CLIMATE, 1) +
            renderClusterBox('FINANCE', 'FINANCE &amp; ENTERPRISE', 'Budget (MBO), Accountant, Treasury (MTO), MEEDO, &amp; PESO for LCC counterparting', byRole.FINANCE, 1) +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

// ===================================================================
// MREST CO-GOVERNANCE TRIAGE & SUMMARY HELPERS
// ===================================================================

function getMrestTriageSummary(muniVols, totalBarangays, allMrest, munis, isMuni, eoTag) {
  var list = muniVols || [];
  var totalMembers = list.length;
  var totalBrgys = totalBarangays || 0;

  var captainsCount = 0;
  var ipmrCount = 0;
  var csoCount = 0;
  var infraCount = 0;
  var socialCount = 0;
  var climateCount = 0;
  var financeCount = 0;
  var leadsCount = 0;
  var sbCount = 0;
  var actCount = 0;
  var otherCount = 0;
  var unsetCount = 0, alternateCount = 0, shareTotal = 0, shareCommunity = 0;
  var lceVols = [];

  list.forEach(function (v) {
    var role = classifyMrestRole(v.position, v.committee);
    if (mrestIsAlternateMember(v)) alternateCount++;
    if (mrestCountsInShare(v)) { shareTotal++; if (role === 'CAPTAINS' || role === 'IPMR' || role === 'CSO') shareCommunity++; }
    if (role === 'UNSET') unsetCount++;
    else if (role === 'LCE') lceVols.push(v);
    else if (role === 'LEAD') leadsCount++;
    else if (role === 'CAPTAINS') captainsCount++;
    else if (role === 'IPMR') ipmrCount++;
    else if (role === 'CSO') csoCount++;
    else if (role === 'INFRA') infraCount++;
    else if (role === 'SOCIAL') socialCount++;
    else if (role === 'CLIMATE') climateCount++;
    else if (role === 'FINANCE') financeCount++;
    else if (role === 'SB_DILG') sbCount++;
    else if (role === 'ACT_MCT') actCount++;
    else otherCount++;
  });

  var hasLce = lceVols.length > 0;
  var lceName = hasLce ? lceVols[0].name : '';

  // Community Wing: Captains, IPMR, CSO (SM1 Section 3.1 Para 13). The share counts the members with an office
  // in KCIS, alternates included (they are named in the EO): not ACT/MCT linkages, not members with no office encoded.
  var communityCount = shareCommunity;
  var internalTotal = shareTotal;
  var communityPct = internalTotal > 0 ? Math.round(communityCount / internalTotal * 100) : 0;
  var isQuorumMet = communityPct >= 50;

  var captainsQuotaMet = totalBrgys > 0 ? (captainsCount >= totalBrgys) : false;

  // 4 Core Technical Departments (MEO, MSWDO/MHO, MENRO/MAO, MBO/MTO)
  var keyOfficesCount = (infraCount > 0 ? 1 : 0) + (socialCount > 0 ? 1 : 0) + (climateCount > 0 ? 1 : 0) + (financeCount > 0 ? 1 : 0);

  // EO Verification
  var isVerified = eoTag && eoTag.rows && Object.keys(eoTag.rows).length > 0;
  var eoCount = eoTag && typeof eoTag.formCount === 'number' ? eoTag.formCount : null;

  return {
    totalMembers: totalMembers,
    totalBrgys: totalBrgys,
    captainsCount: captainsCount,
    captainsQuotaMet: captainsQuotaMet,
    communityCount: communityCount,
    internalTotal: internalTotal,
    communityPct: communityPct,
    isQuorumMet: isQuorumMet,
    hasLce: hasLce,
    lceName: lceName,
    leadsCount: leadsCount,
    infraCount: infraCount,
    socialCount: socialCount,
    climateCount: climateCount,
    financeCount: financeCount,
    keyOfficesCount: keyOfficesCount,
    csoCount: csoCount,
    ipmrCount: ipmrCount,
    sbCount: sbCount,
    actCount: actCount,
    otherCount: otherCount,
    unsetCount: unsetCount,
    alternateCount: alternateCount,
    altOrphans: mrestAlternates(list).filter(function (a) { return !a.hasPrincipal; }),
    isVerified: isVerified,
    eoCount: eoCount
  };
}

/**
 * Whether an MResT is formed per its composition (SM1 Section 3.1): the Mayor
 * as chair, an MPDC / MDRRMO co-lead, all Punong Barangays, a community wing of
 * at least 50%, and the 4 core LGU offices. Members in KCIS alone do not make
 * it formed. summary: getMrestTriageSummary(). Returns
 *   { status: 'none' (no member in KCIS) | 'incomplete' | 'complete', gaps: [what is missing], members }
 */
function mrestComposition(summary) {
  var s = summary || {};
  if (!s.totalMembers) return { status: 'none', gaps: [], members: 0 };
  // No office in KCIS for anyone: the composition cannot be read at all, so name that and nothing else.
  if (s.unsetCount && s.unsetCount === s.totalMembers) return { status: 'incomplete', gaps: ['no MResT position encoded in KCIS for any of the ' + s.totalMembers + ' members'], members: s.totalMembers, unset: s.unsetCount, note: '', altNote: s.altOrphans && s.altOrphans.length ? mrestAltNote(s.altOrphans) : '' };
  var gaps = [];
  if (!s.hasLce) gaps.push('Mayor as chair');
  if (!s.leadsCount) gaps.push('MPDC / MDRRMO co-lead');
  if (s.totalBrgys > 0 && !s.captainsQuotaMet) gaps.push((s.totalBrgys - s.captainsCount) + ' of ' + s.totalBrgys + ' Punong Barangays');
  if (s.keyOfficesCount < 4) gaps.push((4 - s.keyOfficesCount) + ' of 4 core LGU offices');
  // Members with no office in KCIS do not block it: they are an encoding gap, named in the note.
  return { status: gaps.length ? 'incomplete' : 'complete', gaps: gaps, members: s.totalMembers, unset: s.unsetCount || 0,
    note: s.unsetCount ? s.unsetCount + ' member' + (s.unsetCount === 1 ? ' has' : 's have') + ' no MResT position in KCIS' : '',
    altNote: s.altOrphans && s.altOrphans.length ? mrestAltNote(s.altOrphans) : '' };
}

/** "2 alternates have no principal encoded (ME, MSWDO)": an alternate stands in for a principal, who must be in the MResT too. */
function mrestAltNote(orphans) {
  if (!orphans || !orphans.length) return '';
  return orphans.length + (orphans.length === 1 ? ' alternate has' : ' alternates have') + ' no principal encoded (' + mrestOrphanText(orphans) + ')';
}

/** mrestComposition() of one municipality, from the MResT rows of the people index. */
/**
 * Whether the Executive Order is attached in KCIS as the MResT organisational meeting's MOV
 * ("Executive Order expanding the MResT members, including all PBs"): true, false, or null when MOVs are not imported.
 */
function mrestEoAttached(province, municipality) {
  if (typeof profileModel !== 'function') return null;
  var model = profileModel(province + '|' + municipality);
  if (!model || !model.movImported) return null;
  var a = model.byCode && model.byCode.MREST, r = a && a.rows[0];
  return r ? profileRequirementStatus(model, r, 'eo') === 'Submitted' : null;
}
/** The EO for one municipality: checked against the members on this PC, and/or attached in KCIS. */
function mrestEoState(province, municipality) {
  if (typeof isPublishedMode === 'function' && isPublishedMode() && typeof pubMrestEoState === 'function') {
    return pubMrestEoState(province, municipality);
  }
  var tag = typeof vfTag === 'function' ? vfTag('mrest|' + province + '|' + municipality + '||MREST') : null;
  var verified = !!(tag && tag.rows && Object.keys(tag.rows).length), attached = mrestEoAttached(province, municipality);
  return { verified: verified, attached: attached, ok: verified || attached === true, count: tag && typeof tag.formCount === 'number' ? tag.formCount : null };
}
function mrestEoPill(e) {
  return e.verified ? '<span class="pill good">✓ EO verified</span>' : e.attached ? '<span class="pill good" title="Attached in KCIS as the MResT organisational meeting MOV">✓ EO attached</span>' : '<span class="pill idle">Pending EO</span>';
}
function mrestStatusOf(province, municipality) {
  if (typeof isPublishedMode === 'function' && isPublishedMode() && typeof pubMrestStatusOf === 'function') {
    return pubMrestStatusOf(province, municipality);
  }
  var vols = (people().mrest || []).filter(function (r) { return r.province === province && r.municipality === municipality; });
  var m = baselineMunis().filter(function (x) { return x.province === province && x.municipality === municipality; })[0];
  return mrestComposition(getMrestTriageSummary(vols, m ? m.barangays : 0));
}

/** A status pill: Formed / Incomplete (what is missing in its tooltip) / Not in KCIS. */
function mrestStatusPill(c) {
  if (c.status === 'complete') return '<span class="pill good" title="' + attr('Formed per SM1 Section 3.1 composition' + (c.note ? '. ' + c.note + '.' : '') + (c.altNote ? ' ' + c.altNote + '.' : '')) + '">✓ Formed (' + n(c.members) + ')' + (c.note || c.altNote ? ' *' : '') + '</span>';
  if (c.status === 'incomplete') {
    return '<span class="pill warn" title="' + attr('Missing: ' + c.gaps.join('; ') + (c.note ? '. Also: ' + c.note + '.' : '') + (c.altNote ? ' ' + c.altNote + '.' : '')) + '">⚠ Incomplete (' + n(c.members) + ' in KCIS)</span>';
  }
  return '<span class="pill bad">○ Not in KCIS</span>';
}

// ---- MResT checklist per municipality (composition, encoding, KPI 1.10) ------------------------------
// One row per municipality. Each item is ok, a gap, pending (EO verification) or not assessed (no member in KCIS).
// The KPI 1.10 items are assessed whatever the composition, for tracking.
var MREST_CK_ITEMS = [
  ['members', 'In KCIS', 'MResT members encoded in KCIS'],
  ['chair', 'Mayor', 'Municipal Mayor as chair'],
  ['lead', 'Co-lead', 'MPDC or MDRRMO as co-lead'],
  ['pbs', 'PBs', 'All Punong Barangays are members'],
  ['offices', '4 offices', 'The 4 core LGU offices: engineering, social welfare or health, environment or agriculture, finance'],
  ['positions', 'Positions', 'Every member has an MResT position in KCIS'],
  ['alternates', 'Alternates', 'Every alternate has its principal encoded'],
  ['sex', 'Sex', 'Sex recorded for every member (a warning only: update it in KCIS)'],
  ['women', 'Women ≥40%', 'KPI 1.10 test 1: women are at least 40% of the members'],
  ['leaders', 'Leaders ≥30%', 'KPI 1.10 test 2: at least 30% of the women are leaders'],
  ['eo', 'EO', 'Executive Order attached in KCIS (MResT organisational meeting MOV), or the members checked against it']
];

/** One municipality's checklist: { m, vols, summary, comp, women, alts, items: { id: { s, v, why } }, gaps } */
function mrestChecklist(m, allMrest) {
  if (typeof isPublishedMode === 'function' && isPublishedMode() && typeof pubMrestChecklist === 'function') {
    return pubMrestChecklist(m);
  }
  var vols = (allMrest || people().mrest || []).filter(function (r) { return r.province === m.province && r.municipality === m.municipality; });
  var s = getMrestTriageSummary(vols, m.barangays), comp = mrestComposition(s), w = mrestWomenKpi(vols), alts = mrestAlternates(vols);
  var eo = mrestEoState(m.province, m.municipality), verified = eo.verified;
  var none = !vols.length, allUnset = s.unsetCount && s.unsetCount === s.totalMembers, it = {};
  function set(id, ok, v, why) { it[id] = none ? { s: 'na', v: '—', why: 'No MResT member in KCIS' } : { s: ok ? 'ok' : 'gap', v: v, why: why || '' }; }
  function pct(x) { return x === null ? '—' : Math.round(x * 100) + '%'; }
  set('members', true, n(vols.length), n(vols.length) + ' members');
  // With no office encoded for anyone, the composition items cannot be read: they show the encoding gap instead.
  if (allUnset) ['chair', 'lead', 'pbs', 'offices'].forEach(function (id) { it[id] = { s: 'na', v: '?', why: 'No MResT position encoded in KCIS' }; });
  else {
    set('chair', s.hasLce, s.hasLce ? '✓' : '✗', s.hasLce ? s.lceName : 'No Municipal Mayor encoded');
    set('lead', s.leadsCount > 0, s.leadsCount ? '✓' : '✗', s.leadsCount ? s.leadsCount + ' MPDC / MDRRMO' : 'No MPDC or MDRRMO encoded');
    set('pbs', s.totalBrgys > 0 && s.captainsQuotaMet, s.captainsCount + '/' + s.totalBrgys, s.captainsCount + ' of ' + s.totalBrgys + ' Punong Barangays');
    set('offices', s.keyOfficesCount === 4, s.keyOfficesCount + '/4', [['engineering', s.infraCount], ['social welfare / health', s.socialCount], ['environment / agriculture', s.climateCount], ['finance', s.financeCount]]
      .filter(function (x) { return !x[1]; }).map(function (x) { return 'no ' + x[0]; }).join(', ') || 'All 4 offices');
  }
  set('positions', !s.unsetCount, s.unsetCount ? s.unsetCount + ' missing' : '✓', s.unsetCount ? s.unsetCount + ' with no MResT position' : 'All have a position');
  var orphans = alts.filter(function (a) { return !a.hasPrincipal; });
  it.alternates = none ? { s: 'na', v: '—', why: 'No MResT member in KCIS' } : !alts.length ? { s: 'ok', v: '0', why: 'No alternates' }
    : { s: orphans.length ? 'gap' : 'ok', v: orphans.length ? orphans.length + '/' + alts.length : alts.length + ' ✓', why: orphans.length ? 'No principal for: ' + mrestOrphanText(orphans) : alts.length + ' alternates, each with its principal' };
  // Blank sex is an encoding warning, not a gap: the members count, and KCIS should be updated.
  it.sex = none ? { s: 'na', v: '—', why: 'No MResT member in KCIS' } : w.noSex ? { s: 'warn', v: w.noSex + ' blank', why: w.noSex + ' with no sex in KCIS: update it in KCIS' } : { s: 'ok', v: '✓', why: 'All recorded' };
  set('women', w.shareMet, pct(w.share), w.women + ' women of ' + w.members + ' members' + (w.noSex ? ' (' + w.noSex + ' with no sex in KCIS not counted)' : ''));
  set('leaders', w.leadersMet, pct(w.leaderShare), w.women ? w.leaders + ' of ' + w.women + ' women are leaders' + (w.altLeaders ? ' (' + w.altLeaders + (w.altLeaders === 1 ? ' alternate' : ' alternates') + ' of a leader principal)' : '') : 'No women members');
  it.eo = eo.ok ? { s: 'ok', v: '✓', why: [eo.attached ? 'EO attached in KCIS (MResT organisational meeting MOV)' : '', verified ? 'members checked against the EO' : ''].filter(Boolean).join('; ') }
    : none ? { s: 'na', v: '—', why: 'No MResT member in KCIS' }
    : { s: 'pending', v: 'Pending', why: eo.attached === null ? 'Import the MOV attachments to see whether the EO is attached in KCIS' : 'EO not yet attached in KCIS (MResT organisational meeting MOV)' };
  // With no position for anyone, the positions gap stands for the composition items it hides.
  var gaps = MREST_CK_ITEMS.filter(function (x) { return it[x[0]].s === 'gap'; }).map(function (x) { return x[2] + ': ' + it[x[0]].why; });
  return { m: m, vols: vols, summary: s, comp: comp, women: w, alts: alts, items: it, gaps: gaps, verified: verified, eo: eo };
}
/** The checklists for an area of the KPI page ('' region, 'p:' province, 'm:' municipality), narrowed by a municipality search. */
function mrestChecklistRows(scope, search) {
  var pub = typeof isPublishedMode === 'function' && isPublishedMode();
  var all = pub ? [] : (people().mrest || []), q = normSearch((search || '').trim());
  if (isMunicipalUser()) scope = homeKey() ? 'm:' + homeKey() : 'unassigned';
  var munis = typeof pubMunis === 'function' ? pubMunis() : baselineMunis();
  return munis.filter(function (m) {
    return kpiInScope(m, scope || '') && (!q || normSearch(m.municipality + ' ' + m.province).indexOf(q) !== -1);
  }).map(function (m) { return mrestChecklist(m, all); });
}
/** The region (or shown) figures: formed MResTs, and KPI 1.10 among the MResTs with members in KCIS. */
function mrestChecklistTotals(rows) {
  var t = { munis: rows.length, inKcis: 0, formed: 0, met: 0, formedMet: 0, members: 0, women: 0, leaders: 0, altLeaders: 0, noSex: 0, altRule: mrestAltLeaderOn() };
  rows.forEach(function (r) {
    if (!r.vols.length) return;
    t.inKcis++; if (r.comp.status === 'complete') t.formed++;
    if (r.women.met) { t.met++; if (r.comp.status === 'complete') t.formedMet++; }
    t.members += r.women.members; t.women += r.women.women; t.leaders += r.women.leaders; t.altLeaders += r.women.altLeaders; t.noSex += r.women.noSex;
  });
  t.rate = t.inKcis ? t.met / t.inKcis : null;
  t.target = mrestWomenTarget(typeof pubPullDate === 'function' ? pubPullDate('') : (prefs().evalDate || today()));
  return t;
}
function mrestCkCss(x) { return x.s === 'ok' ? 'pdm-ok' : x.s === 'gap' ? 'pdm-low' : x.s === 'pending' || x.s === 'warn' ? 'pdm-mid' : 'pdm-na'; }
/** Warning, not a gap: MResTs with members whose sex is blank in KCIS. They count as members but not as women. */
function mrestNoSexWarning(rows, print) {
  var hit = rows.filter(function (r) { return r.women.noSex; });
  if (!hit.length) return '';
  var total = hit.reduce(function (t, r) { return t + r.women.noSex; }, 0);
  var list = hit.map(function (r) { return esc(r.m.municipality) + ' (' + n(r.women.noSex) + ')'; }).join(', ');
  var text = '<b>Sex is blank in KCIS for ' + n(total) + (total === 1 ? ' member' : ' members') + '</b> in ' + n(hit.length) + (hit.length === 1 ? ' MResT' : ' MResTs') + ': ' + list +
    '. Update their sex in KCIS. This does not change whether an MResT is formed; until it is updated they count as members but not as women, so KPI 1.10 may be understated.';
  return print ? '<p class="prep-note prep-warn">⚠ ' + text + '</p>' : '<div class="msg warn mrest-nosex"><span>⚠ ' + text + '</span></div>';
}
function mrestCkStatusText(r) {
  return r.comp.status === 'complete' ? 'Formed' : r.comp.status === 'incomplete' ? 'Incomplete' : 'Not in KCIS';
}
/** Severity order for sorting a column: the work to do first, then what cannot be assessed yet. */
function mrestCkRank(s) { return s === 'gap' ? 0 : s === 'na' ? 1 : s === 'pending' || s === 'warn' ? 2 : 3; }
function mrestCkRowStatus(r) { return r.comp.status === 'complete' ? 'ok' : r.comp.status === 'incomplete' ? 'gap' : 'na'; }
function mrestCkRowKpi(r) { return !r.women.assessed ? 'na' : r.women.met ? 'ok' : 'gap'; }
/** The quick filters over the checklist, each shown with its own count so the work is visible before the click. */
var MREST_CK_FILTERS = [
  ['met', 'KPI 1.10 met', function (r) { return r.women.assessed && r.women.met; }],
  ['notmet', 'Not met', function (r) { return r.women.assessed && !r.women.met; }],
  ['incomplete', 'Not formed', function (r) { return !!r.vols.length && r.comp.status !== 'complete'; }],
  ['nokcis', 'Not in KCIS', function (r) { return !r.vols.length; }],
  ['nosex', 'Sex blank', function (r) { return r.women.noSex > 0; }]
];
function mrestCkFilterDef(id) { return MREST_CK_FILTERS.filter(function (x) { return x[0] === id; })[0] || null; }
function mrestCkFilterLabel(id) { var f = mrestCkFilterDef(id); return f ? f[1] : ''; }
function mrestCkFilter(rows, id) { var f = mrestCkFilterDef(id); return f ? rows.filter(f[2]) : rows; }
/** Names sort as text; every other column sorts by how much work it needs, so a click lists the gaps first. */
function mrestCkSortValue(r, key) {
  if (key === 'name') return r.m.municipality.toLowerCase();
  if (key === 'province') return r.m.province.toLowerCase() + '|' + r.m.municipality.toLowerCase();
  if (key === 'status') return mrestCkRank(mrestCkRowStatus(r));
  if (key === 'kpi') return mrestCkRank(mrestCkRowKpi(r));
  var c = r.items[key];
  return c ? mrestCkRank(c.s) : 9;
}
function mrestCkOrder(rows, sort, dir) {
  if (!sort) return rows;
  var d = dir === -1 ? -1 : 1;
  return rows.slice().sort(function (a, b) {
    var x = mrestCkSortValue(a, sort), y = mrestCkSortValue(b, sort);
    if (x < y) return -d;
    if (x > y) return d;
    // Ties keep the province order, so an equal column never shuffles the table.
    return (a.m.province + '|' + a.m.municipality).localeCompare(b.m.province + '|' + b.m.municipality);
  });
}
/** The rows as the page is showing them: the area, the search, the chip and the sort. Print and CSV use it too. */
function mrestCkShownRows(scope, search, filter, sort, dir) {
  return mrestCkOrder(mrestCkFilter(mrestChecklistRows(scope, search), filter), sort, dir);
}
/** The checklist table, on screen (sortable, links to each MResT) or for print. */
function mrestChecklistTable(rows, print, opts) {
  var sort = opts && opts.sort ? opts.sort : '', dir = opts && opts.dir === -1 ? -1 : 1;
  // Sorted by anything but the province, the table is one list and the province moves beside the name.
  var grouped = !sort || sort === 'province';
  function th(key, label, css, title) {
    if (print) return '<th' + (css ? ' class="' + css + '"' : '') + (title ? ' title="' + attr(title) + '"' : '') + '>' + esc(label) + '</th>';
    var on = sort === key;
    return '<th scope="col" class="is-sortable' + (css ? ' ' + css : '') + '" aria-sort="' + (on ? (dir === 1 ? 'ascending' : 'descending') : 'none') + '">' +
      '<button type="button" class="kpi-hh-sort" data-act="mrt-ck-sort" data-v="' + attr(key) + '" title="' + attr((title ? title + ' \u00b7 ' : '') + 'Sort by this column') + '">' +
      esc(label) + '<i aria-hidden="true">' + (on ? (dir === 1 ? ' \u25b2' : ' \u25bc') : '') + '</i></button></th>';
  }
  var head = '<tr>' + th('name', 'Municipality', 'prep-pdm-name') + th('status', 'MResT', '') + th('kpi', 'KPI 1.10', '', 'KPI 1.10: both tests met') +
    MREST_CK_ITEMS.map(function (x) { return th(x[0], x[1], '', x[2]); }).join('') + '</tr>';
  var province = null;
  var body = rows.map(function (r) {
    var m = r.m, out = '';
    if (grouped && m.province !== province) { province = m.province; out += '<tr class="prep-group"><th colspan="' + (MREST_CK_ITEMS.length + 3) + '">' + esc(province) + '</th></tr>'; }
    var name = print ? esc(m.municipality) : '<button type="button" class="link" data-act="mrt-pick-muni" data-v="' + attr(m.province + '|' + m.municipality) + '" title="Open this MResT">' + esc(m.municipality) + '</button>';
    if (!grouped) name += ' <small class="muted">' + esc(m.province) + '</small>';
    var st = { s: mrestCkRowStatus(r) };
    var kpi = { s: mrestCkRowKpi(r) };
    return out + '<tr><th scope="row">' + name + '</th>' +
      '<td class="' + mrestCkCss(st) + '" title="' + attr(r.comp.gaps.join('; ')) + '">' + mrestCkStatusText(r) + '</td>' +
      '<td class="' + mrestCkCss(kpi) + '">' + (!r.women.assessed ? '\u2014' : r.women.met ? 'Met' : 'Not met') + '</td>' +
      MREST_CK_ITEMS.map(function (x) { var c = r.items[x[0]]; return '<td class="' + mrestCkCss(c) + '" title="' + attr(x[2] + ': ' + c.why) + '">' + esc(c.v) + '</td>'; }).join('') + '</tr>';
  }).join('');
  return '<thead>' + head + '</thead><tbody>' + body + '</tbody>';
}
/** The KPI 1.10 line: municipalities meeting it among those with members in KCIS, against the year's target. */
function mrestWomenKpiText(t) {
  return n(t.met) + ' of ' + n(t.inKcis) + ' MResTs in KCIS meet both tests' + (t.rate === null ? '' : ' (' + pctText(t.rate) + ')') + ' · target ' + Math.round(t.target * 100) + '% of municipalities';
}
/** The NPMO alternate rule as two radio buttons; the choice is saved on this PC and applies to the checklist, the report and the KPI page. */
function mrestAltLeaderRadios() {
  var on = mrestAltLeaderOn();
  return '<fieldset class="mrest-ck-rule"><legend>Alternates as leaders (KPI 1.10 test 2)</legend>' +
    '<label><input type="radio" name="mrest-alt-leader" data-act="mrt-alt-leader" value="on"' + (on ? ' checked' : '') + '> Count an alternate as a leader when the principal is a leader, whatever the alternate’s position <span class="tiny muted">(NPMO advisory · default)</span></label>' +
    '<label><input type="radio" name="mrest-alt-leader" data-act="mrt-alt-leader" value="off"' + (on ? '' : ' checked') + '> Do not count alternates as leaders</label></fieldset>';
}
/** KPI page: the MResT checklist per municipality for the area chosen there, with its search, chips and sort. */
function mrestChecklistView(scope, search, filter, sort, dir) {
  var base = mrestChecklistRows(scope, search), all = search ? mrestChecklistRows(scope, '') : base;
  filter = filter || ''; sort = sort || ''; dir = dir === -1 ? -1 : 1;
  var rows = mrestCkOrder(mrestCkFilter(base, filter), sort, dir);
  // The figures above the table are the area's, so a chip narrows the table without moving the KPI.
  var t = mrestChecklistTotals(base);
  var chips = MREST_CK_FILTERS.map(function (f) {
    return profileChip('mrt-ck-filter', filter === f[0] ? '' : f[0], f[1], base.filter(f[2]).length, filter === f[0]);
  }).join('');
  var shown = search || filter ? n(rows.length) + ' of ' + n(all.length) + ' municipalities shown' : n(rows.length) + (rows.length === 1 ? ' municipality' : ' municipalities');
  var tools = isMunicipalUser() ? '' : '<div class="kpi-hh-tools mrest-ck-tools">' +
    '<label class="field psearch"><span class="sr-only">Find municipality</span><input id="kpi-mr-search" type="search" value="' + attr(search || '') + '" placeholder="Find municipality or province…"></label>' +
    '<div class="pchips">' + chips + '</div>' +
    '<span class="tiny muted" aria-live="polite">' + shown + '</span>' +
    (sort ? '<button type="button" class="link" data-act="mrt-ck-sort" data-v="">Default order</button>' : '<span class="tiny muted">Select a column heading to sort.</span>') + '</div>';
  var empty = '<tbody><tr><td class="empty-state">' + (filter && search
    ? 'No municipality matches “' + esc(search) + '” under <b>' + esc(mrestCkFilterLabel(filter)) + '</b>.'
    : filter ? 'No municipality matches <b>' + esc(mrestCkFilterLabel(filter)) + '</b>.'
    : 'No municipality matches “' + esc(search || '') + '”.') + '</td></tr></tbody>';
  return '<section class="kpi-mr-view mrest-ck-card" id="kpi-mr-view" aria-label="MResT checklist per municipality">' +
    '<div class="card-head"><div><h3>MResT checklist per municipality · ' + esc(kpiScopeLabel(isMunicipalUser() ? 'm:' + homeKey() : scope)) + '</h3><div class="tiny">Composition (SM1 Section 3.1), encoding in KCIS, and KPI 1.10 Women’s Representation and Leadership. KPI 1.10 is assessed for every MResT with members in KCIS, formed or not, for tracking. Hover a cell for the details.</div></div>' +
      '<div class="row-actions"><button type="button" class="btn ghost btn-sm" data-act="mrt-ck-print">' + icon('file-text') + ' <span>Print report</span></button><button type="button" class="btn ghost btn-sm" data-act="mrt-ck-export">' + icon('download') + ' <span>Export CSV</span></button></div></div>' +
    mrestAltLeaderRadios() +
    '<div class="mrest-ck-kpis">' +
      '<div><span>MResTs formed</span><strong>' + n(t.formed) + ' of ' + n(t.munis) + '</strong><small>' + n(t.inKcis) + ' with members in KCIS</small></div>' +
      '<div><span>KPI 1.10 · Women’s representation &amp; leadership</span><strong>' + (t.rate === null ? 'Not assessed' : pctText(t.rate)) + '</strong><small>' + esc(mrestWomenKpiText(t)) + '</small></div>' +
      '<div><span>Women members</span><strong>' + (t.members ? pctText(t.women / t.members) : '—') + '</strong><small>' + n(t.women) + ' of ' + n(t.members) + ' members · ' + n(t.leaders) + ' women leaders' + (t.altLeaders ? ' (' + n(t.altLeaders) + ' alternates)' : '') + (t.noSex ? ' · ' + n(t.noSex) + ' with no sex in KCIS' : '') + '</small></div>' +
    '</div>' +
    mrestNoSexWarning(base, false) + tools + '<div class="table-wrap"><table class="grid mrest-ck">' + (rows.length ? mrestChecklistTable(rows, false, { sort: sort, dir: dir }) : empty) + '</table></div>' +
    '<p class="tiny muted" style="margin-top:8px"><span class="mrest-ck-key pdm-ok">✓ ok</span> <span class="mrest-ck-key pdm-low">gap</span> <span class="mrest-ck-key pdm-mid">pending</span> <span class="mrest-ck-key pdm-na">— not assessed</span> ' +
      'Leaders per SM7 (Indicator Documentation, p. 76): Mayor, Vice Mayor, SB members and the IPMR, Punong Barangays and the Liga president, LGU department heads, and CSO representatives (as CSO officers). MLGOO, nurses, staff and members with no position are not counted as leaders. ' + esc(mrestAltLeaderText(mrestAltLeaderOn())) + '. Members with no sex in KCIS are not counted as women.</p>' +
  '</section>';
}
/** Printed MResT checklist: KPI 1.10 and composition figures, the matrix, then what is missing per municipality. */
function mrestChecklistReportHtml(area, search, filter, sort, dir) {
  filter = filter || '';
  var rows = mrestCkShownRows(area, search, filter, sort, dir);
  // The report prints what the page is showing, and its heading says how it was narrowed.
  var t = mrestChecklistTotals(rows), scope = esc(kpiScopeLabel(isMunicipalUser() ? 'm:' + homeKey() : area)) +
    (search ? ' · matching “' + esc(search) + '”' : '') + (filter ? ' · ' + esc(mrestCkFilterLabel(filter)) : '');
  var src = (typeof isPublishedMode === 'function' && isPublishedMode()) ? 'Published Official Monitoring Database'
    : (LOADED.mrest ? 'MResT Profile · ' + esc(LOADED.mrest.file) : LOADED.volunteers ? 'Community Volunteer List (MResT rows)' : 'not imported');
  var stamp = typeof pubOfficialStamp === 'function' ? pubOfficialStamp('') : null;
  var pullStr = typeof pubPullDate === 'function' ? pubPullDate('') : (prefs().evalDate || today());
  var strip = '<section class="prep-strip">' +
    profileReportCell('KPI 1.10 · Women’s representation &amp; leadership', t.rate === null ? '—' : pctText(t.rate), esc(mrestWomenKpiText(t)), t.rate !== null && t.rate < t.target ? 'prep-warn' : '') +
    profileReportCell('MResTs formed', n(t.formed) + ' of ' + n(t.munis), n(t.inKcis) + ' with members in KCIS', '') +
    profileReportCell('Women members', t.members ? pctText(t.women / t.members) : '—', n(t.women) + ' of ' + n(t.members) + ' members · ' + n(t.leaders) + ' women leaders' + (t.altLeaders ? ' (' + n(t.altLeaders) + ' alternates)' : ''), '') +
    profileReportCell('Formed and meeting KPI 1.10', n(t.formedMet) + ' of ' + n(t.formed), 'Official denominator: organized MResTs', '') + '</section>';
  var followups = rows.filter(function (r) { return r.vols.length && (r.gaps.length || r.women.noSex); }).map(function (r) {
    return '<li><b>' + esc(r.m.municipality) + '</b> <small>' + esc(r.m.province) + '</small><ul>' + r.gaps.map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') +
      (r.women.noSex ? '<li class="prep-warn">Warning: sex is blank in KCIS for ' + n(r.women.noSex) + (r.women.noSex === 1 ? ' member' : ' members') + ': update it in KCIS</li>' : '') + '</ul></li>';
  }).join('');
  var missing = rows.filter(function (r) { return !r.vols.length; }).map(function (r) { return esc(r.m.municipality); });
  return '<article class="prep">' +
    '<header class="prep-head"><div><p class="prep-eyebrow">' + (stamp ? '<span class="prep-official-flag">' + esc(stamp.badge) + '</span> ' : '') + 'PCRP · KALAHI-CIDSS · MResT checklist</p><h1>MResT checklist and KPI 1.10</h1>' +
      '<p class="prep-meta">' + scope + ' · ' + n(rows.length) + ' municipalities · Pull date ' + esc(pullStr) + ' · Printed ' + esc(today()) + '</p></div>' +
      '<div class="prep-sources">' + (stamp ? stamp.sourcesHtml : '<p' + (LOADED.mrest || LOADED.volunteers ? '' : ' class="prep-muted"') + '>' + src + '</p>') + '</div></header>' +
    strip +
    '<section class="prep-section"><h2>Checklist per municipality</h2><table class="prep-table prep-pdm mrest-ck-print">' + mrestChecklistTable(rows, true, { sort: sort, dir: dir }) + '</table>' + mrestNoSexWarning(rows, true) +
      '<p class="prep-legend"><b>Key</b> <span class="prep-pdm-key pdm-ok">ok</span> <span class="prep-pdm-key pdm-low">gap</span> <span class="prep-pdm-key pdm-mid">pending</span> <span class="prep-pdm-key pdm-na">—</span> no MResT member in KCIS; ? no MResT position encoded. ' +
      MREST_CK_ITEMS.map(function (x) { return '<b>' + esc(x[1]) + '</b> ' + esc(x[2]); }).join(' · ') + '.</p></section>' +
    '<section class="prep-section prep-checklist-sec"><h2>What to complete, per municipality</h2>' +
      (followups ? '<ul class="mrest-ck-followups">' + followups + '</ul>' : '<p>No gaps in the MResTs with members in KCIS.</p>') +
      (missing.length ? '<p><b>No MResT member in KCIS:</b> ' + missing.join(', ') + '.</p>' : '') + '</section>' +
    '<footer class="prep-foot"><span>KPI 1.10 (SM7 §2.4, Component 1 indicator 9; Indicator Documentation p. 75–76): at least 40% women members, and at least 30% of the women in leadership roles. Assessed here for every MResT with members in KCIS, formed or not, for tracking; the official denominator is municipalities with organized MResTs. Membership is as encoded in KCIS, not yet checked against each Executive Order. Leaders: Mayor, Vice Mayor, SB members and the IPMR, Punong Barangays and the Liga president, LGU department heads and CSO representatives. ' + esc(mrestAltLeaderText(t.altRule)) + '.</span><span class="prep-foot-id">PCRP MResT checklist · ' + esc(scope) + '</span></footer>' +
  '</article>';
}
function mrestChecklistEmailSummary(area, search, filter, sort, dir) {
  var t = mrestChecklistTotals(mrestCkShownRows(area, search, filter, sort, dir));
  return ['- KPI 1.10 Women’s representation and leadership: ' + mrestWomenKpiText(t) + '.',
    '- MResTs formed: ' + n(t.formed) + ' of ' + n(t.munis) + ' (' + n(t.inKcis) + ' with members in KCIS).',
    '- Women members: ' + (t.members ? pctText(t.women / t.members) : 'not assessed') + ' (' + n(t.women) + ' of ' + n(t.members) + '); ' + n(t.leaders) + ' women leaders.',
    '- ' + mrestAltLeaderText(t.altRule) + '.'];
}
function mrestPrintChecklist() {
  var area = kpiScope(), search = KPI_UI.mrSearch || '', label = kpiScopeLabel(area);
  var filter = KPI_UI.mrFilter || '', sort = KPI_UI.mrSort || '', dir = KPI_UI.mrDir;
  profileOpenPreview({ label: 'MResT checklist and KPI 1.10 · ' + label, prefKey: 'mrestChecklistPrint', orient: 'landscape',
    render: function () { return mrestChecklistReportHtml(area, search, filter, sort, dir); },
    title: 'PCRP MResT Checklist and KPI 1.10 - ' + label + ' - ' + (typeof pubPullDate === 'function' ? pubPullDate('') : (prefs().evalDate || today())),
    summary: function () { return mrestChecklistEmailSummary(area, search, filter, sort, dir); } });
}
function mrestChecklistCsvRows(area, search, filter, sort, dir) {
  var head = ['Province', 'Municipality', 'MResT status', 'KPI 1.10', 'Members', 'Women', 'Women share', 'Women leaders', 'Leaders share of women'];
  MREST_CK_ITEMS.forEach(function (x) { head.push(x[2]); });
  head.push('What to complete');
  // As it is on screen: the chip and the sort, not just the area and the search.
  return [head].concat(mrestCkShownRows(area, search, filter, sort, dir).map(function (r) {
    var w = r.women, line = [r.m.province, r.m.municipality, mrestCkStatusText(r), !w.assessed ? 'Not assessed' : w.met ? 'Met' : 'Not met',
      w.members, w.women, w.share === null ? '' : pctText(w.share), w.leaders, w.leaderShare === null ? '' : pctText(w.leaderShare)];
    MREST_CK_ITEMS.forEach(function (x) { var c = r.items[x[0]]; line.push(c.s === 'na' ? 'Not assessed' : c.v + ' (' + c.why + ')'); });
    line.push(r.gaps.join('; '));
    return line;
  }));
}

function renderMrestTriageTray(summary) {
  var isAllGood = summary.totalMembers > 0 && summary.isQuorumMet && summary.hasLce && summary.leadsCount > 0 && summary.keyOfficesCount === 4;
  var items = [];

  // 1. Total Roster
  items.push(
    '<button type="button" class="triage-item' + (MRT_STATE.clusterFilter === 'all' ? ' active-triage' : '') + '" data-act="mrt-triage" data-v="all" title="View all encoded MResT roster members">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + n(summary.totalMembers) + '</span>' +
        '<span class="triage-item-label">Total MResT Roster</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  // 2. Community Wing Quota (≥50%)
  var commClass = summary.isQuorumMet ? 'triage-good' : 'triage-warn';
  items.push(
    '<button type="button" class="triage-item ' + commClass + (MRT_STATE.clusterFilter === 'COMMUNITY_WING' ? ' active-triage' : '') + '" data-act="mrt-triage" data-v="COMMUNITY_WING" title="SM1 Section 3.1: Community representation quota (≥50% mandate)">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + summary.communityPct + '% <span class="tiny">(' + n(summary.communityCount) + ' CVs)</span></span>' +
        '<span class="triage-item-label">Community Wing (&ge;50%)</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  // 3. Barangay Captains
  var pbStatusClass = summary.captainsQuotaMet ? 'triage-good' : (summary.captainsCount > 0 ? 'triage-warn' : 'triage-bad');
  items.push(
    '<button type="button" class="triage-item ' + pbStatusClass + (MRT_STATE.clusterFilter === 'CAPTAINS' ? ' active-triage' : '') + '" data-act="mrt-triage" data-v="CAPTAINS" title="All Punong Barangays must participate in MResT per SM1 Section 3.1">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + n(summary.captainsCount) + ' <span class="tiny">/ ' + n(summary.totalBrgys) + ' PBs</span></span>' +
        '<span class="triage-item-label">Barangay Captains</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  // 4. Executive Steering (Mayor & Leads)
  var steerOk = summary.hasLce && summary.leadsCount > 0;
  items.push(
    '<button type="button" class="triage-item ' + (steerOk ? 'triage-good' : 'triage-warn') + (MRT_STATE.clusterFilter === 'STEERING' ? ' active-triage' : '') + '" data-act="mrt-triage" data-v="STEERING" title="Executive Steering: Municipal Mayor (LCE) + MPDC & MDRRMO operational co-leads">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + (summary.hasLce ? '✓ Mayor' : '⚠ No Mayor') + '</span>' +
        '<span class="triage-item-label">' + (summary.leadsCount ? n(summary.leadsCount) + ' Co-Lead(s)' : 'Pending Leads') + '</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  // 5. Core LGU Offices (4 Depts: Engineering, Social/Health, Environment/Agri, Finance/Budget)
  var lguOk = summary.keyOfficesCount === 4;
  items.push(
    '<button type="button" class="triage-item ' + (lguOk ? 'triage-good' : 'triage-warn') + (MRT_STATE.clusterFilter === 'TECHNICAL_WING' ? ' active-triage' : '') + '" data-act="mrt-triage" data-v="TECHNICAL_WING" title="Core Technical LGU Offices: MEO, MSWDO/MHO, MENRO/MAO, MBO/MTO">' +
      '<div class="triage-item-info">' +
        '<span class="triage-item-count">' + summary.keyOfficesCount + ' / 4 <span class="tiny">Depts</span></span>' +
        '<span class="triage-item-label">Core LGU Offices</span>' +
      '</div>' +
      '<span class="triage-item-arrow">' + icon('arrow-right') + '</span>' +
    '</button>'
  );

  return (
    '<div class="triage-tray">' +
      '<div class="triage-header">' +
        '<div class="triage-title">' +
          icon('award') + ' <span>Municipal Resilience Team (MResT) Co-Governance Action Center</span>' +
        '</div>' +
        '<div class="triage-status ' + (isAllGood ? 'status-good' : 'status-warn') + '">' +
          icon(isAllGood ? 'check-circle-2' : 'alert-circle') +
          '<span>' + (isAllGood ? 'MResT Roster Fully Formed &amp; Quota Compliant' : (summary.communityPct < 50 ? 'Community Wing below 50% quota' : (summary.captainsCount < summary.totalBrgys ? 'Missing Punong Barangays in roster' : 'Steering or LGU departments pending'))) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="triage-grid">' +
        items.join('') +
      '</div>' +
    '</div>'
  );
}

/** Wrapped for the same reason as renderVolunteers: the return link has to survive
 *  the empty states too. */
function renderMrest() {
  var result = renderMrestBody();
  afterPageRender('mrest');
  return result;
}
function renderMrestPublishedBody(body) {
  if (typeof pubSnapshots === 'function' && !pubSnapshots().length && typeof pubEmptyNoticeHtml === 'function') {
    body.innerHTML = pubEmptyNoticeHtml('Municipal Resilience Team (MResT)');
    return;
  }
  var munis = typeof pubMunis === 'function' ? pubMunis() : baselineMunis();
  if (!munis.length) { body.innerHTML = '<div class="card"><p class="muted">No published municipalities yet.</p></div>'; return; }
  var activeMuni = (MRT_STATE.muni && munis.some(function (m) { return m.province + '|' + m.municipality === MRT_STATE.muni; }))
    ? MRT_STATE.muni : (munis[0].province + '|' + munis[0].municipality);
  MRT_STATE.muni = activeMuni;
  var parts = activeMuni.split('|'), provName = parts[0], muniName = parts[1];
  var muniBase = munis.filter(function (m) { return m.province === provName && m.municipality === muniName; })[0];
  var ck = pubMrestChecklist(muniBase || { province: provName, municipality: muniName, barangays: 0 });
  var totalBarangays = (muniBase && muniBase.barangays) || (ck.summary && ck.summary.totalBrgys) || 0;
  var summary = ck.summary || { totalMembers: 0, totalBrgys: totalBarangays, communityCount: 0, internalTotal: 0, communityPct: 0, isQuorumMet: false, captainsCount: 0, captainsQuotaMet: false, hasLce: false, leadsCount: 0, keyOfficesCount: 0 };
  var comp = ck.comp || { status: 'none', gaps: [] };
  var eo = ck.eo || { verified: false, attached: null, ok: false, count: null };
  var offices = ck.offices || [];
  var w = ck.women || {};
  var communityPct = summary.communityPct || 0;

  var q = normSearch((MRT_STATE.search || '').trim());
  var filteredOffices = offices.filter(function (o) {
    if (MRT_STATE.clusterFilter && MRT_STATE.clusterFilter !== 'all') {
      if (MRT_STATE.clusterFilter === 'COMMUNITY_WING' && ['CAPTAINS', 'IPMR', 'CSO'].indexOf(o.cluster) === -1) return false;
      else if (MRT_STATE.clusterFilter === 'TECHNICAL_WING' && ['INFRA', 'SOCIAL', 'CLIMATE', 'FINANCE'].indexOf(o.cluster) === -1) return false;
      else if (MRT_STATE.clusterFilter === 'STEERING' && ['LCE', 'LEAD'].indexOf(o.cluster) === -1) return false;
      else if (['COMMUNITY_WING', 'TECHNICAL_WING', 'STEERING'].indexOf(MRT_STATE.clusterFilter) === -1 && o.cluster !== MRT_STATE.clusterFilter) return false;
    }
    if (q && normSearch((o.position || '') + ' ' + (o.designation || '') + ' ' + (o.cluster || '')).indexOf(q) === -1) return false;
    return true;
  });

  var altRule = mrestAltLeaderOn();
  var officeRows = filteredOffices.map(function (o) {
    var clusterObj = MREST_CLUSTER_MAP[o.cluster] || null;
    var clusterName = clusterObj ? clusterObj.short : (o.cluster === 'LCE' ? 'Municipal Mayor' : (o.cluster === 'LEAD' ? 'Operational Lead' : (o.cluster === 'SB_DILG' ? 'SB & DILG' : (o.cluster === 'UNSET' ? 'No position in KCIS' : 'Other Member'))));
    var isLead = altRule ? o.isLeaderDefault : o.isLeaderStrict;
    var roleTags = [];
    if (isLead) roleTags.push('<span class="pill good tiny">Leader</span>');
    if (o.isAlternate) roleTags.push('<span class="pill ' + (o.hasPrincipal ? 'idle' : 'warn') + ' tiny">' + (o.hasPrincipal ? 'Alternate' : 'Alternate · no principal') + '</span>');
    return '<tr><td><strong>' + esc(o.position || 'Member') + '</strong></td>' +
      '<td><span class="pill idle tiny">' + esc(clusterName) + '</span></td>' +
      '<td><span class="tiny">' + esc(o.designation || '—') + '</span></td>' +
      '<td>' + esc(o.sex ? (o.sex.charAt(0).toUpperCase() + o.sex.slice(1)) : 'Blank') + '</td>' +
      '<td>' + (roleTags.join(' ') || '<span class="tiny muted">Member</span>') + '</td>' +
      '<td class="num"><strong>' + n(o.count || 1) + '</strong></td></tr>';
  }).join('');

  var mq = normSearch((MRT_STATE.search || '').trim());
  var baseMunis = munis.filter(function (m) { return !mq || normSearch(m.municipality + ' ' + m.province).indexOf(mq) !== -1; });
  var mFilter = MRT_STATE.matrixFilter || 'all';
  var compOf = {}, eoOf = {};
  baseMunis.forEach(function (m) {
    var mk = m.province + '|' + m.municipality;
    var ckm = pubMrestChecklist(m);
    compOf[mk] = ckm.comp;
    eoOf[mk] = ckm.eo;
  });
  var cMuniFormed = baseMunis.filter(function (m) { return compOf[m.province + '|' + m.municipality].status === 'complete'; }).length;
  var cMuniIncomplete = baseMunis.filter(function (m) { return compOf[m.province + '|' + m.municipality].status === 'incomplete'; }).length;
  var cMuniVer = baseMunis.filter(function (m) { return eoOf[m.province + '|' + m.municipality].ok; }).length;
  var matrixCards = [
    ['all', 'All Published Municipalities', baseMunis.length, ''],
    ['formed', 'Formed (composition complete)', cMuniFormed, 'fc-good'],
    ['incomplete', 'Composition incomplete', cMuniIncomplete, 'fc-warn'],
    ['verified', 'EO attached or verified', cMuniVer, 'fc-good'],
    ['pending', 'Pending EO', baseMunis.length - cMuniVer, 'fc-warn']
  ].map(function (x) {
    return '<button type="button" class="filter-card' + (x[3] ? ' ' + x[3] : '') + (mFilter === x[0] ? ' active' : '') + '" data-act="mrt-matrix-filter" data-v="' + x[0] + '">' +
      '<span class="fc-label">' + esc(x[1]) + '</span><span class="fc-count">' + n(x[2]) + '</span></button>';
  }).join('');

  var filteredMunis = baseMunis.filter(function (m) {
    var mk = m.province + '|' + m.municipality;
    var mStatus = compOf[mk].status, mVer = eoOf[mk].ok;
    if (mFilter === 'formed' && mStatus !== 'complete') return false;
    if (mFilter === 'incomplete' && mStatus !== 'incomplete') return false;
    if (mFilter === 'verified' && !mVer) return false;
    if (mFilter === 'pending' && mVer) return false;
    return true;
  });

  var matrixRowsHtml = filteredMunis.map(function (m) {
    var mk = m.province + '|' + m.municipality;
    var ckm = pubMrestChecklist(m);
    var sm = ckm.summary || {};
    var mPbBar = quotaMiniProgressBar(sm.captainsCount || 0, m.barangays || 0, 1.0, 'Mandatory: All Punong Barangays');
    return '<tr class="' + (activeMuni === mk ? 'active' : '') + '">' +
      '<td><strong>' + esc(m.municipality) + '</strong></td><td>' + esc(m.province) + '</td>' +
      '<td>' + mrestStatusPill(compOf[mk]) + '</td>' +
      '<td>' + (sm.hasLce ? '<span class="pill good">✓ Mayor encoded</span>' : '<span class="tiny text-dim">Not encoded</span>') + '</td>' +
      '<td>' + mPbBar + '</td>' +
      '<td>' + mrestEoPill(eoOf[mk]) + '</td>' +
      '<td><button type="button" class="btn ghost btn-sm" data-act="mrt-pick-muni" data-v="' + attr(mk) + '">' + icon('award') + ' <span>View MResT ›</span></button></td></tr>';
  }).join('');

  var mOpts = munis.map(function (m) {
    var v = m.province + '|' + m.municipality;
    return '<option value="' + attr(v) + '"' + (activeMuni === v ? ' selected' : '') + '>' + esc(m.municipality) + ' (' + esc(m.province) + ' · ' + m.barangays + ' brgys)</option>';
  }).join('');

  body.innerHTML =
    '<div class="card">' +
      '<div class="card-head">' +
        '<div><span class="bgv-eyebrow bgv-eyebrow-navy">Published Official Summary · RA 10173 Compliant</span>' +
          '<h2 style="margin-top:4px">Municipal Resilience Team (MResT)</h2></div>' +
        '<div class="row-actions" style="margin:0">' +
          '<button type="button" class="bgv-btn bgv-btn-solid" data-act="mrt-ck-print">' + icon('file-text') + ' <span>Print Official MResT Report</span></button>' +
          '<button type="button" class="bgv-btn bgv-btn-subtle" data-act="mrt-ck-export">' + icon('download') + ' <span>Export Official Checklist CSV</span></button>' +
        '</div>' +
      '</div>' +
      kpiPageLink('mrest', activeMuni) +
      '<div class="mrest-hero" style="margin-top:16px">' +
        '<div class="mrest-hero-info"><h3>' + esc(muniName) + ' Municipal Resilience Team</h3>' +
          '<div class="muted">Province of ' + esc(provName) + ' · ' + n(totalBarangays) + ' Participating Barangays · Pull date ' + esc(pubPullDate(activeMuni)) + '</div></div>' +
        '<div class="mrest-hero-badges">' +
          (comp.status === 'complete' ? '<span class="pill good" style="font-size:13px;padding:4px 10px">✓ Formed · ' + n(summary.totalMembers) + ' Members</span>'
            : (comp.status === 'incomplete' ? '<span class="pill warn" style="font-size:13px;padding:4px 10px" title="' + attr('Missing: ' + comp.gaps.join('; ')) + '">⚠ Composition Incomplete · ' + n(summary.totalMembers) + ' in KCIS</span>'
            : '<span class="pill bad" style="font-size:13px;padding:4px 10px">○ Not Encoded in KCIS</span>')) +
          '<span class="pill idle" style="font-size:13px;padding:4px 10px">' + communityPct + '% community share</span>' +
          mrestEoPill(eo) +
        '</div>' +
      '</div>' +
      '<div class="bgv-notice" style="margin:12px 0"><span class="bgv-eyebrow bgv-eyebrow-navy">Anonymized Official Roster Summary</span>' +
      '<p>For Data Privacy Act compliance on shared official links, member composition is shown grouped by LGU office, functional cluster, and sex. Individual person names stay in the local offline workspace.</p></div>' +
      (w.noSex ? '<div class="msg warn mrest-nosex" style="margin:8px 0"><span>⚠ Sex is blank in KCIS for ' + n(w.noSex) + (w.noSex === 1 ? ' member' : ' members') + '.</span></div>' : '') +
      '<div class="toolbar-row"><div class="filters" style="margin:0">' +
        '<label class="field" style="margin:0"><span>Active Municipality</span><select data-act="mrt-muni">' + mOpts + '</select></label>' +
        '<label class="field" style="min-width:260px;flex:1"><span>Filter Office / Cluster</span><input type="search" id="mrt-search" value="' + attr(MRT_STATE.search) + '" placeholder="Search office, designation, cluster…"></label>' +
        (MRT_STATE.clusterFilter !== 'all' || MRT_STATE.search ? '<button type="button" class="btn ghost btn-sm" data-act="mrt-reset">' + icon('rotate-ccw') + ' <span>Clear filters</span></button>' : '') +
      '</div></div>' +
      '<div class="table-wrap" style="margin-top:12px"><table class="grid"><thead><tr>' +
        '<th>LGU Office / Position</th><th>Functional Cluster</th><th>KCIS Designation</th><th>Sex</th><th>KPI 1.10 Role / Status</th><th class="num">Members</th>' +
      '</tr></thead><tbody>' + (officeRows || '<tr><td colspan="6" class="empty-state">No office composition published for ' + esc(muniName) + '.</td></tr>') + '</tbody></table></div>' +
      '<div class="msg info mrt-ck-moved">KPI 1.10 women’s representation and the full municipality checklist can also be filtered on the KPI page. <button type="button" class="link" data-act="kpi-mr-open">Open the MResT checklist →</button></div>' +
      '<div class="card" style="margin-top:16px">' +
        '<div class="card-head"><div><h3>Published Regional MResT Compliance Matrix</h3><div class="tiny">Cross-municipality official comparison across ' + n(baseMunis.length) + ' published municipalities</div></div></div>' +
        '<div class="filter-cards" style="margin-bottom:12px">' + matrixCards + '</div>' +
        '<div class="table-wrap"><table class="grid"><thead><tr><th>Municipality</th><th>Province</th><th>MResT Status</th><th>Mayor / Chair</th><th>Barangay Captains</th><th>Executive Order</th><th>Action</th></tr></thead>' +
        '<tbody>' + (matrixRowsHtml || '<tr><td colspan="7" class="empty-state">No municipalities match these filters.</td></tr>') + '</tbody></table></div>' +
      '</div>' +
    '</div>';
  bindSearch('mrt-search', function (v) { MRT_STATE.search = v; renderMrest(); });
  refreshIcons($('mrt-body'));
}

function renderMrestBody() {
  var body = $('mrt-body');
  if (!body) return;
  if (typeof isPublishedMode === 'function' && isPublishedMode() && typeof pubMrestChecklist === 'function') {
    return renderMrestPublishedBody(body);
  }
  if (!STATE.computed) { body.innerHTML = '<div class="card"><p class="muted">Load the Activity Tracker, then the KCIS MResT Profile (or the Community Volunteer List).</p></div>'; return; }
  var P = people(), isMuni = isMunicipalUser(), key = homeKey();
  var allMrest = P.mrest || [];
  var munis = baselineMunis();

  var activeMuni = isMuni ? key : (MRT_STATE.muni || key || (munis.length ? munis[0].province + '|' + munis[0].municipality : ''));
  var parts = activeMuni ? activeMuni.split('|') : ['', ''];
  var provName = parts[0], muniName = parts[1];

  var muniBase = munis.filter(function (m) { return m.province === provName && m.municipality === muniName; })[0];
  var totalBarangays = muniBase ? muniBase.barangays : 0;

  var muniVols = allMrest.filter(function (r) {
    return r.province === provName && r.municipality === muniName;
  });

  // Verification against Mayor's Executive Order
  var recKey = 'mrest|' + provName + '|' + muniName + '||MREST';
  var eoTag = (typeof vfTag === 'function') ? vfTag(recKey) : null;
  var isVerified = eoTag && eoTag.rows && Object.keys(eoTag.rows).length > 0;
  var eoCount = eoTag && typeof eoTag.formCount === 'number' ? eoTag.formCount : null;
  var eoAttached = mrestEoAttached(provName, muniName), noSex = mrestWomenKpi(muniVols).noSex;

  // Triage & summary metrics
  var summary = getMrestTriageSummary(muniVols, totalBarangays, allMrest, munis, isMuni, eoTag);
  var communityCount = summary.communityCount;
  var internalTotal = summary.internalTotal;
  var communityPct = summary.communityPct;
  var isQuorumMet = summary.isQuorumMet;
  var captainsCount = summary.captainsCount;

  // Filter volunteers by cluster
  var communityVols = muniVols.filter(function (v) {
    var r = classifyMrestRole(v.position, v.committee);
    return r === 'CAPTAINS' || r === 'IPMR' || r === 'CSO';
  });
  var captainsVols = muniVols.filter(function (v) {
    return classifyMrestRole(v.position, v.committee) === 'CAPTAINS';
  });

  // KPIs: formed only when the composition is complete, not when members are merely in KCIS
  var comp = mrestComposition(summary);
  var chair = muniVols.filter(function (r) { return classifyMrestRole(r.position, r.committee) === 'LCE'; })[0];
  var leads = muniVols.filter(function (r) { return classifyMrestRole(r.position, r.committee) === 'LEAD'; });

  // RPMO Regional Comparison Matrix
  var matrixHtml = '';
  if (!isMuni) {
    var mq = normSearch(MRT_STATE.search.trim());
    var baseMunis = munis.filter(function (m) {
      if (mq && normSearch(m.municipality + ' ' + m.province).indexOf(mq) === -1) return false;
      return true;
    });

    var mFilter = MRT_STATE.matrixFilter || 'all';
    var cMuniAll = baseMunis.length;
    var compOf = {};   // municipality -> mrestComposition()
    baseMunis.forEach(function (m) { compOf[m.province + '|' + m.municipality] = mrestStatusOf(m.province, m.municipality); });
    var cMuniFormed = baseMunis.filter(function (m) { return compOf[m.province + '|' + m.municipality].status === 'complete'; }).length;
    var cMuniIncomplete = baseMunis.filter(function (m) { return compOf[m.province + '|' + m.municipality].status === 'incomplete'; }).length;
    var eoOf = {};   // municipality -> mrestEoState(): checked against the EO, or the EO attached in KCIS
    baseMunis.forEach(function (m) { eoOf[m.province + '|' + m.municipality] = mrestEoState(m.province, m.municipality); });
    var cMuniVer = baseMunis.filter(function (m) { return eoOf[m.province + '|' + m.municipality].ok; }).length;
    var cMuniPend = cMuniAll - cMuniVer;

    var matrixCards = [
      ['all', 'All Municipalities', cMuniAll, ''],
      ['formed', 'Formed (composition complete)', cMuniFormed, 'fc-good'],
      ['incomplete', 'Composition incomplete', cMuniIncomplete, 'fc-warn'],
      ['verified', 'EO attached or verified', cMuniVer, 'fc-good'],
      ['pending', 'Pending EO', cMuniPend, 'fc-warn']
    ].map(function (x) {
      return '<button type="button" class="filter-card' + (x[3] ? ' ' + x[3] : '') + (mFilter === x[0] ? ' active' : '') + '" data-act="mrt-matrix-filter" data-v="' + x[0] + '">' +
        '<span class="fc-label">' + esc(x[1]) + '</span>' +
        '<span class="fc-count">' + n(x[2]) + '</span>' +
      '</button>';
    }).join('');

    var filteredMunis = baseMunis.filter(function (m) {
      var mVols = allMrest.filter(function (r) { return r.province === m.province && r.municipality === m.municipality; });
      var mRecKey = 'mrest|' + m.province + '|' + m.municipality + '||MREST';
      var mTag = (typeof vfTag === 'function') ? vfTag(mRecKey) : null;
      var mVer = eoOf[m.province + '|' + m.municipality].ok;
      var mStatus = compOf[m.province + '|' + m.municipality].status;
      if (mFilter === 'formed' && mStatus !== 'complete') return false;
      if (mFilter === 'incomplete' && mStatus !== 'incomplete') return false;
      if (mFilter === 'verified' && !mVer) return false;
      if (mFilter === 'pending' && mVer) return false;
      return true;
    });

    var matrixRowsHtml = filteredMunis.map(function (m) {
      var mKey = m.province + '|' + m.municipality;
      var mVols = allMrest.filter(function (r) { return r.province === m.province && r.municipality === m.municipality; });
      var mChair = mVols.filter(function (r) { return classifyMrestRole(r.position, r.committee) === 'LCE'; })[0];
      var mCaptains = mVols.filter(function (r) { return classifyMrestRole(r.position, r.committee) === 'CAPTAINS'; });
      var mRecKey = 'mrest|' + m.province + '|' + m.municipality + '||MREST';
      var mTag = (typeof vfTag === 'function') ? vfTag(mRecKey) : null;
      var mVer = mTag && mTag.rows && Object.keys(mTag.rows).length > 0;
      var mPbBar = quotaMiniProgressBar(mCaptains.length, m.barangays, 1.0, 'Mandatory: All Punong Barangays');

      return '<tr class="' + (activeMuni === mKey ? 'active' : '') + '">' +
        '<td><strong>' + esc(m.municipality) + '</strong></td>' +
        '<td>' + esc(m.province) + '</td>' +
        '<td>' + mrestStatusPill(compOf[mKey]) + '</td>' +
        '<td>' + (mChair ? esc(mChair.name) : '<span class="tiny text-dim">No lead tagged</span>') + '</td>' +
        '<td>' + mPbBar + '</td>' +
        '<td>' + mrestEoPill(eoOf[mKey]) + '</td>' +
        '<td><button type="button" class="btn ghost btn-sm" data-act="mrt-pick-muni" data-v="' + attr(mKey) + '">' + icon('award') + ' <span>View MResT ›</span></button></td>' +
      '</tr>';
    }).join('');

    matrixHtml = '<div class="card" style="margin-top:16px">' +
      '<div class="card-head"><div><h3>Regional MResT Compliance Matrix</h3><div class="tiny">Cross-municipality comparison of Executive Order &amp; MResT formation across Caraga Region</div></div></div>' +
      '<div class="filter-cards" style="margin-bottom:12px">' + matrixCards + '</div>' +
      '<div class="table-wrap"><table class="grid"><thead><tr>' +
        '<th>Municipality</th><th>Province</th><th>MResT Status</th><th>Designated Lead</th><th>Barangay Captains</th><th>Executive Order</th><th>Action</th>' +
      '</tr></thead><tbody>' + (matrixRowsHtml || '<tr><td colspan="7" class="empty-state">No municipalities match these filters.</td></tr>') + '</tbody></table></div></div>';
  }

  // Filter Roster by search and cluster
  var q = normSearch(MRT_STATE.search.trim());
  var filteredRoster = muniVols.filter(function (r) {
    if (MRT_STATE.clusterFilter !== 'all') {
      var role = classifyMrestRole(r.position, r.committee);
      if (MRT_STATE.clusterFilter === 'COMMUNITY_WING') {
        if (role !== 'CAPTAINS' && role !== 'IPMR' && role !== 'CSO') return false;
      } else if (MRT_STATE.clusterFilter === 'TECHNICAL_WING') {
        if (role !== 'INFRA' && role !== 'SOCIAL' && role !== 'CLIMATE' && role !== 'FINANCE') return false;
      } else if (MRT_STATE.clusterFilter === 'STEERING') {
        if (role !== 'LCE' && role !== 'LEAD') return false;
      } else if (role !== MRT_STATE.clusterFilter) {
        return false;
      }
    }
    if (q && normSearch(r.name + ' ' + r.position + ' ' + (r.committee || '')).indexOf(q) === -1) return false;
    return true;
  });

  var curCol = MRT_STATE.sortCol || 'name';
  var curDir = MRT_STATE.sortDir || 'asc';
  var mExt = {
    name: function (r) { return r.name; },
    sex: function (r) { return r.sex; },
    position: function (r) { return r.position || ''; },
    cluster: function (r) { return classifyMrestRole(r.position, r.committee); },
    committee: function (r) { return mrestTagOf(r); },
    eo: function (r) {
      var rowTag = (eoTag && eoTag.rows && eoTag.rows[r.key]) || null;
      return !rowTag ? 0 : (rowTag.s === 'match' ? 2 : 1);
    }
  };
  var sortedRoster = tblSort(filteredRoster, curCol, curDir, mExt);
  var altByKey = {};
  mrestAlternates(muniVols).forEach(function (a) { altByKey[mrestMemberId(a.member)] = a; });

  var rosterRows = sortedRoster.map(function (r) {
    var role = classifyMrestRole(r.position, r.committee);
    var clusterObj = MREST_CLUSTER_MAP[role] || null;
    var clusterName = clusterObj ? clusterObj.short : (role === 'LCE' ? 'Municipal Mayor' : (role === 'LEAD' ? 'Operational Lead' : (role === 'SB_DILG' ? 'SB & DILG' : (role === 'UNSET' ? 'No position in KCIS' : 'Other Member'))));
    var rowTag = (eoTag && eoTag.rows && eoTag.rows[r.key]) || null;
    var tagPill = !rowTag ? '<span class="tiny muted">Not verified</span>' : (rowTag.s === 'match' ? '<span class="pill good">✓ Matches EO</span>' : '<span class="pill warn">⚠ Differs from EO</span>');
    var isPB = role === 'CAPTAINS';

    return '<tr>' +
      '<td>' + nameCell(r) + (isPB ? ' <span class="mrest-pb-badge">Punong Barangay</span>' : '') + '</td>' +
      '<td>' + esc(r.sex || '—') + '</td>' +
      '<td><strong>' + esc(r.position || 'Member') + '</strong>' + mrestAltPill(r, altByKey) + '</td>' +
      '<td><span class="pill idle tiny">' + esc(clusterName) + '</span></td>' +
      '<td><span class="tiny">' + esc(mrestTagOf(r) || '—') + '</span></td>' +
      '<td>' + tagPill + '</td>' +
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
      act: 'mrt-sort',
      extraClass: extraClass,
      term: term,
      tooltip: tooltip
    });
  };

  // Municipalities dropdown (for RPMO)
  var mOpts = '<option value="">Select Municipality</option>';
  munis.forEach(function (m) {
    var v = m.province + '|' + m.municipality;
    mOpts += '<option value="' + attr(v) + '"' + (activeMuni === v ? ' selected' : '') + '>' + esc(m.municipality) + ' (' + esc(m.province) + ' · ' + m.barangays + ' brgys)</option>';
  });

  var scopeBanner = isMuni
    ? '<div class="static-val">' + icon('map-pin') + ' <span>Municipality: <strong>' + esc(muniName) + '</strong> (' + esc(provName) + ') · <strong>' + n(totalBarangays) + ' Barangays</strong></span></div>'
    : '<label class="field" style="margin:0"><span>Active Municipality</span><select data-act="mrt-muni">' + mOpts + '</select></label>';

  // Build Org Chart section if enabled
  var orgChartHtml = '';
  if (MRT_STATE.showOrgChart) {
    orgChartHtml = buildMrestOrgChartHtml(muniName, provName, muniVols, totalBarangays, eoTag, isVerified, eoCount);
  }

  // One functional-cluster filter, beside the municipality and the search.
  var clusterChoices = [
    ['all', 'All members', muniVols.length],
    ['STEERING', 'Steering (Mayor & leads)', (chair ? 1 : 0) + leads.length],
    ['LEAD', 'MPDC & MDRRMO leads', leads.length],
    ['CAPTAINS', 'Punong Barangays', captainsVols.length],
    ['COMMUNITY_WING', 'Community wing (PBs, IPMR, CSOs)', communityVols.length],
    ['TECHNICAL_WING', 'Technical wing (LGU offices)', summary.infraCount + summary.socialCount + summary.climateCount + summary.financeCount],
    ['INFRA', 'Engineering (MEO)', summary.infraCount],
    ['SOCIAL', 'Social & Health', summary.socialCount],
    ['CLIMATE', 'Climate & Agri', summary.climateCount],
    ['FINANCE', 'Finance & Budget', summary.financeCount],
    ['CSO', 'CSOs & NGOs', summary.csoCount],
    ['SB_DILG', 'SB & DILG', summary.sbCount]
  ];
  // The org chart can filter on a cluster this list does not name: keep it selectable.
  if (!clusterChoices.some(function (c) { return c[0] === MRT_STATE.clusterFilter; })) clusterChoices.push([MRT_STATE.clusterFilter, MRT_STATE.clusterFilter, null]);
  var clusterSelect = '<label class="field mrt-cluster-field"><span>Functional cluster</span><select data-act="mrt-cluster-select">' + clusterChoices.map(function (c) {
    return '<option value="' + attr(c[0]) + '"' + (MRT_STATE.clusterFilter === c[0] ? ' selected' : '') + '>' + esc(c[1]) + (c[2] === null ? '' : ' (' + n(c[2]) + ')') + '</option>';
  }).join('') + '</select></label>';

  var commQuotaBar = quotaMiniProgressBar(summary.communityCount, internalTotal, 0.5, 'SM1 Para 13: ≥50% Community Voice');
  var pbQuotaBar = quotaMiniProgressBar(captainsVols.length, totalBarangays, 1.0, 'SM1 Section 3.1: All Punong Barangays');

  body.innerHTML =
    '<div class="card">' +
      '<div class="card-head">' +
        '<div>' +
          '<div class="head-line"><h2>Municipal Resilience Team (MResT)</h2><details class="head-info"><summary title="About this page" aria-label="About this page">i</summary>' +
          '<div class="muted head-info-body">Tracks the multi-sectoral LGU and community co-governance team organized under the Mayor\'s Executive Order for <strong>' + esc(muniName) + ' (' + esc(provName) + ')</strong> per SM1 Section 3.1.</div></details></div>' +
        '</div>' +
        '<div class="row-actions" style="margin:0">' +
          '<button type="button" class="btn ' + (MRT_STATE.showOrgChart ? 'primary' : 'ghost') + ' btn-sm" data-act="mrt-toggle-org">' + icon('layers') + ' <span>' + (MRT_STATE.showOrgChart ? 'Hide Org Chart' : 'Show Org Chart') + '</span></button>' +
          '<button class="btn ghost btn-sm" data-act="mrt-export">' + icon('download') + ' <span>Export MResT Roster CSV</span></button>' +
        '</div>' +
      '</div>' +
      kpiPageLink('mrest', activeMuni) +
      '<div class="mrest-hero" style="margin-top:16px">' +
        '<div class="mrest-hero-info">' +
          '<h3>' + esc(muniName) + ' Municipal Resilience Team</h3>' +
          '<div class="muted">Province of ' + esc(provName) + ' · ' + n(totalBarangays) + ' Participating Barangays · Kalahi-CIDSS PCRP LGU Operations</div>' +
        '</div>' +
        '<div class="mrest-hero-badges">' +
          (comp.status === 'complete' ? '<span class="pill good" style="font-size:13px;padding:4px 10px">✓ Formed · ' + n(muniVols.length) + ' Members</span>'
            : (comp.status === 'incomplete' ? '<span class="pill warn" style="font-size:13px;padding:4px 10px" title="' + attr('Missing: ' + comp.gaps.join('; ')) + '">⚠ Composition Incomplete · ' + n(muniVols.length) + ' in KCIS</span>'
            : '<span class="pill bad" style="font-size:13px;padding:4px 10px">○ Not Encoded in KCIS</span>')) +
          '<span class="pill idle" style="font-size:13px;padding:4px 10px" title="PBs, IPMR and CSOs among members with an office; for information, not a formation condition">' + communityPct + '% community share</span>' +
          (isVerified ? '<span class="pill good" style="font-size:13px;padding:4px 10px">✓ EO Verified (' + (eoCount !== null ? eoCount + ' on paper' : 'verified') + ')</span>'
            : eoAttached ? '<span class="pill good" style="font-size:13px;padding:4px 10px" title="Attached in KCIS as the MResT organisational meeting MOV">✓ EO attached in KCIS</span>'
            : '<span class="pill idle" style="font-size:13px;padding:4px 10px">Pending EO</span>') +
        '</div>' +
      '</div>' +
      (noSex ? '<div class="msg warn mrest-nosex" style="margin:8px 0"><span>⚠ Sex is blank in KCIS for ' + n(noSex) + (noSex === 1 ? ' member' : ' members') + '. Update it in KCIS. This does not change whether the MResT is formed; until then they count as members but not as women for KPI 1.10.</span></div>' : '') +
      (comp.status === 'incomplete' || comp.note || comp.altNote ? '<p class="tiny" style="margin:6px 0 10px">' +
        (comp.status === 'incomplete' ? '<strong>Missing:</strong> ' + esc(comp.gaps.join('; ')) + '. ' : '') +
        (comp.note ? '<strong>Encoding:</strong> ' + esc(comp.note) + ', so ' + (comp.note.indexOf('1 member has') === 0 ? 'that office is' : 'their offices are') + ' not counted. Ask the municipality to encode the Mrest Position in KCIS. ' : '') +
        (comp.altNote ? '<strong>Alternates:</strong> ' + esc(comp.altNote) + '. Encode the principal member of that office, or check whether the alternate is the principal. ' : '') +
        (LOADED.mrest ? ' <span class="muted">Source: ' + esc(LOADED.mrest.file) + '.</span>' : '') + '</p>' : '') +
      orgChartHtml +
      '<div class="toolbar-row"><div class="filters" style="margin:0">' +
        scopeBanner + clusterSelect +
        '<label class="field" style="min-width:260px;flex:1"><span>Search Member / Office / Committee</span><input type="search" id="mrt-search" value="' + attr(MRT_STATE.search) + '" placeholder="Search…"></label>' +
        (MRT_STATE.clusterFilter !== 'all' || MRT_STATE.search ? '<button type="button" class="btn ghost btn-sm" data-act="mrt-reset">' + icon('rotate-ccw') + ' <span>Clear filters</span></button>' : '') +
      '</div></div>' +
      '<div class="table-wrap" style="margin-top:12px"><table class="grid"><thead><tr>' +
        th('name', 'Name (' + sortedRoster.length + ')', false, null, null, false, '', null, 'Full name and profile link of MResT member') +
        th('sex', 'Sex', false, null, null, false, '', null, 'Sex / Gender representation') +
        th('position', 'Position / Office in LGU', false, null, null, false, '', null, 'Designated office or role in MLGU or community') +
        th('cluster', 'Functional Cluster', false, null, null, false, '', 'mrest', 'Assigned co-governance cluster per SM1 Section 3.1') +
        th('committee', LOADED.mrest ? 'KCIS Designation' : 'Committee Tag', false, null, null, false, '', null, LOADED.mrest ? 'Mrest Designation Name in the KCIS MResT Profile, where it adds to the position' : 'KCIS committee tag') +
        th('eo', 'EO Verification', false, null, null, false, '', null, 'Validation status against physical Executive Order signed by Mayor') +
      '</tr></thead><tbody>' + (rosterRows || '<tr><td colspan="6" class="empty-state">No MResT members match this filter for ' + esc(muniName) + '.</td></tr>') + '</tbody></table></div>' +
      '<div class="msg info mrt-ck-moved">The MResT checklist per municipality and KPI 1.10 are on the KPI page. <button type="button" class="link" data-act="kpi-mr-open">Open the MResT checklist →</button></div>' +
      matrixHtml +
    '</div>';

  bindSearch('mrt-search', function (v) { MRT_STATE.search = v; renderMrest(); });
  refreshIcons($('mrt-body'));
}


// ===================================================================

function exportMrestCsv() {
  var P = people(), isMuni = isMunicipalUser(), key = homeKey();
  var activeMuni = isMuni ? key : (MRT_STATE.muni || key || '');
  var parts = activeMuni ? activeMuni.split('|') : ['', ''];
  var list = (P.mrest || []).filter(function (r) {
    return !activeMuni || (r.province === parts[0] && r.municipality === parts[1]);
  });
  var head = ['Municipality', 'Province', 'Member Name', 'Sex', 'Position / Office in LGU', 'Committee'];
  var rows = list.map(function (r) {
    return [r.municipality, r.province, r.name, r.sex, r.position, r.committee];
  });
  downloadCsv('PCRP_MResT_roster_' + (activeMuni ? activeMuni.replace(/[^A-Za-z0-9]+/g, '_') : 'region') + '_' + stamp() + '.csv', csvOf([head].concat(rows)));
}

// Global click & change delegates for the 6 modules
// The four people pages and everything they draw.

// ---- events ---------------------------------------------------------
registerActions('mrest.js', {
  owns: ['mrt-'],
  click: mrestClickAction,
  change: mrestChangeAction
});
registerPage('mrest', { owner: 'mrest.js', render: function () { renderMrest() } });

function mrestClickAction(act, v, t, ev) {
  if (t.tagName === 'SELECT') return;

  if (act === 'mrt-triage') {
    MRT_STATE.clusterFilter = v;
    renderMrest();
  }
  else if (act === 'mrt-chip') {
    MRT_STATE.clusterFilter = (MRT_STATE.clusterFilter === v ? 'all' : v);
    renderMrest();
  }
  else if (act === 'mrt-matrix-filter') { MRT_STATE.matrixFilter = v; renderMrest(); }
  else if (act === 'mrt-pick-muni') { MRT_STATE.muni = v; if (STATE.page !== 'mrest') { go('mrest'); return; } renderMrest(); var mb = $('mrt-body'); if (mb && mb.scrollIntoView) mb.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  else if (act === 'mrt-ck-print') mrestPrintChecklist();
  else if (act === 'mrt-ck-sort') {
    // Names sort A–Z, every other column lists its gaps first; a second click on the same heading reverses it.
    if (v && KPI_UI.mrSort === v) KPI_UI.mrDir = KPI_UI.mrDir === -1 ? 1 : -1;
    else { KPI_UI.mrSort = v || ''; KPI_UI.mrDir = 1; }
    kpiPersist(); kpiRefreshMrestView();
    var th = v && document.querySelector('[data-act="mrt-ck-sort"][data-v="' + v + '"]');
    if (th) th.focus({ preventScroll: true });
  }
  else if (act === 'mrt-ck-filter') { KPI_UI.mrFilter = v || ''; kpiRefreshMrestView(); }
  else if (act === 'mrt-ck-export') downloadCsv('PCRP_MResT_checklist' + (KPI_UI.mrFilter ? '_' + KPI_UI.mrFilter : '') + '_' + stamp() + '.csv', csvOf(mrestChecklistCsvRows(kpiScope(), KPI_UI.mrSearch, KPI_UI.mrFilter, KPI_UI.mrSort, KPI_UI.mrDir)));
  else if (act === 'mrt-toggle-org') { MRT_STATE.showOrgChart = !MRT_STATE.showOrgChart; renderMrest(); }
  else if (act === 'mrt-cluster') { MRT_STATE.clusterFilter = v; renderMrest(); }
  else if (act === 'mrt-reset') { MRT_STATE.clusterFilter = 'all'; MRT_STATE.search = ''; renderMrest(); }
  else if (act === 'mrt-sort') {
    var mCol = t.getAttribute('data-col');
    if (MRT_STATE.sortCol === mCol) MRT_STATE.sortDir = MRT_STATE.sortDir === 'asc' ? 'desc' : 'asc';
    else { MRT_STATE.sortCol = mCol; MRT_STATE.sortDir = 'asc'; }
    renderMrest();
  }
  else if (act === 'mrt-export') exportMrestCsv();
}

function mrestChangeAction(act, v, t, ev) {
  if (act === 'mrt-muni') { MRT_STATE.muni = t.value; renderMrest(); }
  else if (act === 'mrt-cluster-select') { MRT_STATE.clusterFilter = t.value || 'all'; renderMrest(); }
  else if (act === 'mrt-alt-leader') {
    var p = prefs(); p.mrestAltLeader = t.value !== 'off'; savePrefs(p);
    var y = window.scrollY; if (STATE.page === 'kpis') renderKpis(); else renderMrest(); window.scrollTo(0, y);
    toast(mrestAltLeaderText(p.mrestAltLeader) + '.');
  }
}
