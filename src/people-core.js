// ===================================================================
// PEOPLE — who is behind the numbers: attendees, volunteers and
// committees, with a profile for any name; and the household participation
// (K2) scorecard, read from the counts in the snapshot.
//
// Rows are matched to barangays and activities with the monitor's own
// functions (buildColumnIndex, classify, buildBaseline, volunteerColumnIndex,
// cvCommitteeKind), so a person counted on the other pages is the person
// listed here. Names are compared after normAlpha (case, spacing,
// punctuation, accents). Everything stays on this computer.
// ===================================================================

var PEOPLE = null;      // the index, rebuilt after every computation
var PEOPLE_PAGE = 100;

function personName(first, middle, last) {
  return [first, middle, last].map(normText).filter(Boolean).join(' ');
}
function personKey(first, middle, last) {
  var f = normAlpha(first), l = normAlpha(last);
  return f || l ? f + ' ' + normAlpha(middle) + ' ' + l : '';
}
function looseKey(first, last) {
  var f = normAlpha(first), l = normAlpha(last);
  return f && l ? f + ' ' + l : '';
}

// ===================================================================
// STAGE 2 COMMITTEES SPECIFICATION (2nd Barangay Assembly / BA2)
// Per SM1 Section 4.2 (pp. 20-25 & Annex 4) & SM7 Section 1.5.1 (p. 15)
// ===================================================================

var STAGE2_BODIES = [
  // minMembers: SM1 para. 43, each sub-committee has at least three CVs. CSPMC is Chairperson-only (no Member position required); the Bookkeeper is one person.
  { id: 'CSPMC', short: 'CSPMC', name: 'Community Sub-Project Management Committee', label: 'CSPMC Chairperson', desc: 'CSPMC Chairperson (sub-committee members belong to their respective sub-committees)', chairRequired: true, chairOnly: true },
  { id: 'CMSC', short: 'CMSC', name: 'Community Monitoring Sub-Committee', label: 'CMSC (Monitoring)', desc: 'Independent community monitoring & safeguards (min. 3 CVs, BResT provenance encouraged)', chairRequired: true, minMembers: 3 },
  { id: 'PPSC', short: 'PPSC', name: 'Proposal Preparation Sub-Committee', label: 'PPSC (Proposal)', desc: 'Prepares detailed sub-project proposal, engineering & cost estimates', chairRequired: true, minMembers: 3 },
  { id: 'PSC', short: 'PSC / BASC', name: 'Procurement & Bids/Awards Sub-Committee', label: 'PSC / BASC (Procurement)', desc: 'Community procurement, canvassing & contracting', chairRequired: true, minMembers: 3 },
  { id: 'PIT', short: 'SPISC / PIT', name: 'Sub-Project Implementation Team', label: 'SPISC / PIT (Implementation)', desc: 'Supervises civil works, materials and community labor', chairRequired: true, minMembers: 3 },
  { id: 'MISC', short: 'MISC', name: 'Monitoring & Inspection Sub-Committee', label: 'MISC (Inspection)', desc: 'Quality inspection of delivered materials & construction', chairRequired: true, minMembers: 3 },
  { id: 'AISC', short: 'AISC / AIT', name: 'Audit & Inventory Sub-Committee', label: 'AISC / AIT (Audit)', desc: 'Audits vouchers, books, disbursements and warehouse inventory', chairRequired: true, minMembers: 3 },
  { id: 'OMSC', short: 'O&MSC / OMT', name: 'Operations & Maintenance Sub-Committee', label: 'O&MSC / OMT (O&M)', desc: 'Formulates O&M Plan & organizes community user group', chairRequired: true, minMembers: 3 },
  { id: 'BOOKKEEPER', short: 'Bookkeeper', name: 'Community Bookkeeper / Assistant', label: 'Community Bookkeeper', desc: 'Custody of financial journals and books of accounts', chairRequired: false }
];

var STAGE2_BODY_MAP = {};
STAGE2_BODIES.forEach(function (b) { STAGE2_BODY_MAP[b.id] = b; });

function classifyStage2Committee(committee, position) {
  var c = normAlpha(committee || '');
  var p = normAlpha(position || '');
  var text = (c + ' ' + p).trim();
  if (!text) return null;

  // Exclude Stage 1 & Municipal bodies (BResT, SFMSC, SFMC Municipal, MResT)
  if (
    c.indexOf('barangayresilienceteam') !== -1 || c === 'brest' ||
    c.indexOf('municipalresilienceteam') !== -1 || c.indexOf('mrest') !== -1 ||
    c.indexOf('sfmsc') !== -1 || c.indexOf('sfm') !== -1 ||
    c.indexOf('feedbackmechanism') !== -1
  ) {
    return null;
  }

  // Tokenize preserving CamelCase and punctuation word boundaries so short acronyms
  // like 'bac' never match inside words like 'feedback'
  var raw = String(committee || '') + ' ' + String(position || '');
  var words = raw
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/);
  var hasWord = function (w) { return words.indexOf(w) !== -1; };
  var hasAnyWord = function (arr) { return arr.some(hasWord); };

  // 1. CMSC: Community Monitoring Sub-Committee
  if (hasWord('cmsc') || text.indexOf('communitymonitoring') !== -1 || (text.indexOf('monitoring') !== -1 && text.indexOf('inspection') === -1)) return 'CMSC';

  // 2. MISC: Monitoring and Inspection Sub-Committee
  if (hasWord('misc') || (text.indexOf('monitoring') !== -1 && text.indexOf('inspection') !== -1) || text.indexOf('inspection') !== -1) return 'MISC';

  // 3. PPSC: Proposal Preparation Sub-Committee
  if (hasWord('ppsc') || text.indexOf('proposalpreparation') !== -1 || text.indexOf('projectpreparation') !== -1 || text.indexOf('proposal') !== -1) return 'PPSC';

  // 4. PSC / BASC: Procurement & Bids/Awards Sub-Committee
  if (hasAnyWord(['psc', 'basc', 'bac']) || text.indexOf('procurement') !== -1 || text.indexOf('bidsandawards') !== -1 || text.indexOf('canvass') !== -1) return 'PSC';

  // 5. SPISC / PIT: Sub-Project Implementation Sub-Committee / Project Implementation Team
  if (hasAnyWord(['spisc', 'pit']) || text.indexOf('subprojectimplementation') !== -1 || text.indexOf('projectimplementation') !== -1 || text.indexOf('implementation') !== -1) return 'PIT';

  // 6. AISC / AIT: Audit and Inventory Sub-Committee
  if (hasAnyWord(['aisc', 'ait']) || text.indexOf('auditandinventory') !== -1 || text.indexOf('inventory') !== -1 || text.indexOf('audit') !== -1) return 'AISC';

  // 7. O&MSC / OMT: Operations and Maintenance Sub-Committee / Group
  if (hasAnyWord(['omsc', 'omg', 'omt']) || (hasWord('o') && hasWord('m')) || text.indexOf('operationandmaintenance') !== -1 || text.indexOf('operationsandmaintenance') !== -1 || text.indexOf('maintenance') !== -1) return 'OMSC';

  // 8. Bookkeeper: Community Bookkeeper / Assistant Bookkeeper
  if (text.indexOf('bookkeeper') !== -1 || text.indexOf('bookkeeping') !== -1) return 'BOOKKEEPER';

  // 9. Generic CSPMC / Officers
  if (hasWord('cspmc') || text.indexOf('subprojectmanagement') !== -1 || text.indexOf('communitysubproject') !== -1) return 'CSPMC';

  return null;
}

function evaluateCspmcBarangay(b, s2Vols) {
  var vols = s2Vols || [];
  var bodies = {};
  STAGE2_BODIES.forEach(function (body) { bodies[body.id] = []; });
  vols.forEach(function (v) {
    if (v.stage2Body && bodies[v.stage2Body]) {
      bodies[v.stage2Body].push(v);
    }
  });

  var cmscVols = bodies.CMSC || [];
  var cmscCount = cmscVols.length;
  var hasCmscLead = cmscVols.some(function (v) { return v.chair; });
  var cmscBrestAlum = cmscVols.filter(function (v) { return v.wasBrest; }).length;

  var cspmcVols = bodies.CSPMC || [];
  var hasCspmcLead = cspmcVols.some(function (v) { return v.chair; }) || vols.some(function (v) { return v.chair; });

  var women = vols.filter(function (v) { return v.sex === 'female'; }).length;
  var marg = vols.filter(function (v) { return v.sex === 'female' || v.ip || v.pwd; }).length;
  var womenPct = vols.length ? Math.round(women / vols.length * 100) : 0;
  var margPct = vols.length ? Math.round(marg / vols.length * 100) : 0;

  var activeBodies = STAGE2_BODIES.filter(function (body) {
    return bodies[body.id] && bodies[body.id].length > 0;
  });

  var reasons = [];
  if (vols.length === 0) {
    reasons.push('No Stage 2 (CSPMC & Sub-Committees) volunteers encoded in KCIS');
  } else {
    // 1. CMSC quorum check: min 3 CVs (SM7 Section 1.5.1 p. 15)
    if (cmscCount < 3) {
      reasons.push('CMSC quorum lacking: requires at least 3 Community Volunteers (currently has ' + cmscCount + ')');
    }
    // 2. CMSC leadership check: elected Chairperson/Lead
    if (cmscCount > 0 && !hasCmscLead) {
      reasons.push('CMSC has no designated Chairperson / Lead');
    }
    // 3. CSPMC leadership check: Chairperson/Lead (SM1 Section 4.2)
    if (!hasCspmcLead) {
      reasons.push('CSPMC has no designated Chairperson / Lead');
    }
    // 4. Women quota check: min 30%
    if (womenPct < 30) {
      reasons.push('Women representation is ' + womenPct + '% (minimum 30% required across Stage 2)');
    }
  }

  var status = vols.length === 0 ? 'Not encoded' : (reasons.length === 0 ? 'Encoded' : 'Needs fixing');

  return {
    b: b,
    vols: vols,
    bodies: bodies,
    activeBodies: activeBodies,
    cmscCount: cmscCount,
    hasCmscLead: hasCmscLead,
    cmscBrestAlum: cmscBrestAlum,
    hasCspmcLead: hasCspmcLead,
    women: women,
    womenPct: womenPct,
    marg: marg,
    margPct: margPct,
    reasons: reasons,
    status: status
  };
}

/** Index named volunteer and committee records, matched to a monitored location. */
function buildPeopleIndex() {
  var acts = readActivities(), index = buildActivityIndex(acts), bl = readBaseline();
  var base = buildBaseline(bl.rows, bl.monitored);
  var actByCode = {};
  acts.forEach(function (a) { actByCode[a.code] = a; });
  var muniByKey = {}, muniNoProv = {};
  base.muniList.forEach(function (m) {
    var k = normKey(m.province) + '|' + normKey(m.municipality);
    muniByKey[k] = m;
    muniNoProv['|' + normKey(m.municipality)] = muniNoProv.hasOwnProperty('|' + normKey(m.municipality)) ? null : m;
  });

  function brgyOf(row, C) {
    var psgc = C.psgcBrgy !== undefined && hasValue(row[C.psgcBrgy]) ? normKey(row[C.psgcBrgy]) : '';
    if (psgc && base.psgcToBrgy[psgc]) return base.psgcToBrgy[psgc];
    var pk = normKey(row[C.province]), mk = normKey(row[C.muni]), bk = normKey(row[C.brgy]);
    return base.brgyRowByKey[pk + '|' + mk + '|' + bk] || base.brgyNoProv['|' + mk + '|' + bk] || null;
  }
  function muniOf(row, C) {
    var pc = C.psgcCity !== undefined && hasValue(row[C.psgcCity]) ? normKey(row[C.psgcCity]) : '';
    if (pc && base.psgcCityToMuni[pc]) return base.psgcCityToMuni[pc];
    var pk = normKey(row[C.province]), mk = normKey(row[C.muni]);
    return muniByKey[pk + '|' + mk] || muniNoProv['|' + mk] || null;
  }
  var dateMemo = {};
  function dateOf(v) {
    if (!hasValue(v)) return '';
    var k = typeof v + ':' + v;
    if (dateMemo[k] === undefined) dateMemo[k] = formatDateVal(v) || normText(v);
    return dateMemo[k];
  }
  function place(p, brgy) {
    return { province: p.province, municipality: p.municipality, barangay: brgy || '' };
  }

  var out = { attendees: [], volunteers: [], mrest: [], unmatched: { attendees: 0, volunteers: 0 } };

  // Attendance is summarized in SNAP.attendanceRows; named records come only from volunteers.
  // ---- volunteers ----
  var V = readRawTable(SHEETS.VOLUNTEERS);
  if (V.rows.length) {
    var CV = volunteerColumnIndex(V.headers);
    V.rows.forEach(function (row) {
      if (!row.some(function (v) { return hasValue(v); })) return;
      var p = brgyOf(row, CV);
      if (!p) { out.unmatched.volunteers++; return; }
      var first = row[CV.first], middle = row[CV.middle], last = row[CV.last];
      var kind = cvCommitteeKind(row[CV.committee]);
      var s2Body = (kind === 'BREST' || kind === 'SFMSC' || kind === 'SEQ1') ? null : classifyStage2Committee(row[CV.committee], row[CV.position]);
      var r = place(p, p.barangay);
      r.type = 'volunteer'; r.kind = kind;
      r.committee = normText(row[CV.committee]);
      r.position = normText(row[CV.position]);
      r.chair = /^chair/i.test(normAlpha(row[CV.position])) || /lead/i.test(normAlpha(row[CV.position]));
      if (s2Body) {
        r.isStage2 = true;
        r.stage2Body = s2Body;
        r.stage2BodyLabel = STAGE2_BODY_MAP[s2Body] ? STAGE2_BODY_MAP[s2Body].label : s2Body;
        r.body = r.stage2BodyLabel;
      } else {
        r.isStage2 = false;
        r.stage2Body = '';
        r.stage2BodyLabel = '';
        r.body = kind === 'BREST' ? 'BResT' : kind === 'SFMSC' ? 'SFMSC' : '';
      }
      r.name = personName(first, middle, last); r.key = personKey(first, middle, last); r.loose = looseKey(first, last);
      r.sex = normText(row[CV.sex]).toLowerCase();
      r.ip = CV.ip !== undefined && isTrue(row[CV.ip]);
      r.pwd = CV.pwd.some(function (i) { return isTrue(row[i]); });
      r.fisher = CV.fisher !== undefined && (isTrue(row[CV.fisher]) || Number(row[CV.fisher]) > 0);
      r.start = CV.start !== undefined ? dateOf(row[CV.start]) : '';
      out.volunteers.push(r);
    });
  }

  // ---- mrest (Municipal Resilience Team) ----
  out.mrest = (typeof vfMrestRows === 'function' ? vfMrestRows() : []) || [];

  // ---- cross-references ------------------------------------------------------------
  var bk = function (r) { return r.province + '|' + r.municipality + '|' + (r.barangay || ''); };
  // Map BResT volunteers to check BResT provenance of Stage 2 volunteers (SM7 p. 15 recommendation)
  var brestKeys = {};
  out.volunteers.forEach(function (v) {
    if (v.kind === 'BREST' && v.key) {
      brestKeys[bk(v) + '|' + v.key] = true;
      if (v.loose) brestKeys[bk(v) + '|~' + v.loose] = true;
    }
  });

  out.volunteers.forEach(function (v) {
    if (v.isStage2) {
      var k = bk(v) + '|' + v.key;
      var lk = bk(v) + '|~' + v.loose;
      v.wasBrest = !!(brestKeys[k] || (v.loose && brestKeys[lk]));
    }
  });

  var seenVolunteer = {};
  out.volunteers.forEach(function (v) {
    v.flags = [];
    if (!v.key) { v.flags.push('noname'); return; }
    // The same person for the same committee in the same barangay: the export repeated the row.
    var at = bk(v) + '|' + v.key + '|' + normAlpha(v.committee);
    if (seenVolunteer[at]) v.flags.push('duplicate');
    seenVolunteer[at] = true;
    if (v.kind === 'NONE') v.flags.push('nocommittee');
    else if (v.kind !== 'BREST' && v.kind !== 'SFMSC' && !v.isStage2) v.flags.push('otherbody');
    if (v.wasBrest) v.flags.push('frombrest');
    // Summary counts cannot establish whether this named volunteer attended.
    v.attendanceCheck = 'Unavailable: Activity Tracker contains totals, not attendee names';
    if (v.sex !== 'male' && v.sex !== 'female') v.flags.push('nosex');
  });
  var seenMrest = {};
  out.mrest.forEach(function (m) {
    m.flags = [];
    if (!m.key) m.flags.push('noname');
    else {
      var mk = m.province + '|' + m.municipality + '|' + m.key;
      if (seenMrest[mk]) m.flags.push('duplicate');
      seenMrest[mk] = true;
    }
    if (m.sex !== 'male' && m.sex !== 'female') m.flags.push('nosex');
    if (typeof classifyMrestRole === 'function' && classifyMrestRole(m.position, m.committee) === 'UNSET') m.flags.push('noposition');
  });

  // search text, computed once
  ['volunteers', 'mrest'].forEach(function (k) {
    (out[k] || []).forEach(function (r) {
      r.q = normSearch([r.name, r.barangay, r.municipality, r.actLabel, r.committee, r.position].filter(Boolean).join(' '));
    });
  });

  // name -> records, for profiles
  out.byKey = {}; out.byLoose = {};
  ['volunteers', 'mrest'].forEach(function (k) {
    (out[k] || []).forEach(function (r) {
      if (r.key) (out.byKey[r.key] = out.byKey[r.key] || []).push(r);
      if (r.loose) (out.byLoose[r.loose] = out.byLoose[r.loose] || []).push(r);
    });
  });
  return out;
}

function people() {
  if (!PEOPLE) {
    var t0 = Date.now();
    PEOPLE = buildPeopleIndex();
    PEOPLE.ms = Date.now() - t0;
  }
  return PEOPLE;
}

// ---- views --------------------------------------------------------------------------

// ---- views & flags ------------------------------------------------------------------

var PEOPLE_FLAGS = {
  volunteers: [
    { id: 'all', label: 'All Volunteers' },
    { id: 'BREST', label: 'BResT (Stage 1)', test: function (r) { return r.kind === 'BREST'; } },
    { id: 'SFMSC', label: 'SFMSC (Stage 1/2)', test: function (r) { return r.kind === 'SFMSC'; } },
    { id: 'STAGE2', label: 'All Stage 2 (CSPMC & Sub-Committees)', test: function (r) { return r.isStage2; } },
    { id: 'CMSC', label: 'CMSC (Community Monitoring)', test: function (r) { return r.stage2Body === 'CMSC'; } },
    { id: 'CSPMC', label: 'CSPMC Officers', test: function (r) { return r.stage2Body === 'CSPMC'; } },
    { id: 'PSC', label: 'Procurement (PSC / BASC)', test: function (r) { return r.stage2Body === 'PSC'; } },
    { id: 'PIT', label: 'Implementation (SPISC / PIT)', test: function (r) { return r.stage2Body === 'PIT'; } },
    { id: 'AISC', label: 'Audit & Inventory (AISC)', test: function (r) { return r.stage2Body === 'AISC'; } },
    { id: 'MISC', label: 'Inspection (MISC)', test: function (r) { return r.stage2Body === 'MISC'; } },
    { id: 'PPSC', label: 'Proposal Prep (PPSC)', test: function (r) { return r.stage2Body === 'PPSC'; } },
    { id: 'OMSC', label: 'O&M (O&MSC / OMT)', test: function (r) { return r.stage2Body === 'OMSC'; } },
    { id: 'chair', label: 'Chairpersons / Leads', test: function (r) { return r.chair; } },
    { id: 'frombrest', label: 'From BResT (Alum)', test: function (r) { return r.wasBrest; } },
    { id: 'women', label: 'Women', test: function (r) { return r.sex === 'female'; } },
    { id: 'ippwd', label: 'IP or PWD', test: function (r) { return r.ip || r.pwd; } },
    { id: 'nocommittee', label: 'No committee' },
    { id: 'otherbody', label: 'Other activity committee' },
    { id: 'nosex', label: 'Sex not recorded' },
    { id: 'duplicate', label: 'Listed more than once' }
  ]
};

var FLAG_TEXT = {
  noname: ['bad', 'No name'],
  nocommittee: ['warn', 'No committee'], otherbody: ['warn', 'Other activity\'s committee'],
  frombrest: ['good', '✓ From BResT'], nosex: ['idle', 'Sex not recorded'], duplicate: ['warn', 'Listed more than once'],
  noposition: ['warn', 'No MResT position']
};

function pScopeTest(overrideMuni) {
  if (typeof isMunicipalUser === 'function' && isMunicipalUser()) {
    var key = homeKey();
    return function (r) { return r && (r.province + '|' + r.municipality === key); };
  }
  var target = overrideMuni || '';
  if (target) return function (r) { return r && (r.province + '|' + r.municipality === target); };
  if (typeof STATE !== 'undefined' && STATE.prov) {
    return function (r) { return r && (r.province === STATE.prov); };
  }
  return function () { return true; };
}

function flagPills(r) {
  return (r.flags || []).map(function (f) { var t = FLAG_TEXT[f]; return t ? '<span class="pill ' + t[0] + '">' + esc(t[1]) + '</span>' : ''; }).join(' ');
}
function nameCell(r) {
  if (!r.key) return '<span class="tiny">(no name)</span>';
  return '<button class="link" data-act="person" data-v="' + attr(r.key) + '">' + esc(r.name) + '</button>';
}
function placeCell(r) {
  return esc(r.barangay || '— municipal —') + (isRegionalUser() ? '<div class="tiny">' + esc(r.municipality) + '</div>' : '');
}
function yesNo(v) { return v ? '<span class="pill good">Yes</span>' : '<span class="tiny">No</span>'; }

var VOL_STATE = { muni: '', brgy: '', body: 'all', position: 'all', sex: 'all', marg: 'all', flag: 'all', search: '', limit: 100, sortCol: 'name', sortDir: 'asc' };
var BRT_STATE = { muni: '', brgy: '', status: 'all', search: '', sortCol: 'brgy', sortDir: 'asc', teamSortCol: 'brgy', teamSortDir: 'asc' };
var MRT_STATE = { muni: '', search: '', clusterFilter: 'all', showOrgChart: false, viewMode: 'org', sortCol: 'name', sortDir: 'asc', matrixFilter: 'all' };
// ===================================================================
// Household counts per assembly (used by the Municipality Profile and DQA)
// ===================================================================

/** The household counts of one assembly in a barangay row (the BA1 copy on the row itself for older rows). */
function hhOf(b, asm) {
  var a = b && b.activities && b.activities[asm || 'BA1'];
  return a || ((asm || 'BA1') === 'BA1' ? b || {} : {});
}

/** met | below | incomplete | noreport, for one assembly in a barangay. */
function hhStatus(h) {
  if (h.hhListed > 0) return h.hhRate >= 0.7 ? 'met' : 'below';
  return h.hhIncomplete ? 'incomplete' : 'noreport';
}

/** 4Ps / IP / SLP households represented, from the optional breakdown columns. */
function hhSectorCell(d) {
  if (!d || (d.hh4Ps === null && d.hhIp === null && d.hhSlp === null)) return '<span class="tiny text-muted">—</span>';
  var v = function (x) { return x === null ? '—' : n(x); };
  return '<span class="tiny" title="' + attr('4Ps families ' + v(d.fam4Ps) + ' · SLP families ' + v(d.famSlp)) + '">' +
    '4Ps <strong>' + v(d.hh4Ps) + '</strong> · IP <strong>' + v(d.hhIp) + '</strong> · SLP <strong>' + v(d.hhSlp) + '</strong></span>';
}

/** Individuals present by sex, from the optional breakdown columns. */
function hhIndividualsCell(d) {
  if (!d || (d.indivTotal === null && d.indivFemale === null && d.indivMale === null)) return '<span class="tiny text-muted">—</span>';
  var v = function (x) { return x === null ? '—' : n(x); };
  return '<span class="tiny"><strong>' + v(d.indivTotal) + '</strong> · ' + v(d.indivFemale) + ' F · ' + v(d.indivMale) + ' M</span>';
}

/** The assemblies that carry household counts (BA1, BA2, BA3). */
function hhAssemblies() {
  var list = ((typeof SNAP !== 'undefined' && SNAP && SNAP.pipeline) || []).filter(function (p) { return p.households; });
  return list.length ? list.map(function (p) { return { code: p.code, label: p.label }; }) : [{ code: 'BA1', label: '1st Barangay Assembly' }];
}

// ===================================================================
