// Official PCRP KPIs only: SM7 section 2.4, Results Matrix and Indicator Documentation.
var KPI_UI = { scope: '', stage: 1, section: 'households', hhView: '', hhSort: '', hhDir: 1, hhSearch: '', hhBelow: false,
  mrView: false, mrSearch: '', mrSort: '', mrDir: 1, mrFilter: '' };
var KPI_HH_VIEWS = { municipal: 'Municipal level', barangay: 'Barangay level' };
var KPI_RESTORED = false;
var KPI_SECTIONS = { households: 'Household participation', mrest: 'MResTs (KPI 1.10, institutionalization)' };
function kpiSection(section) { return section === 'mrest' || section === 'volunteers' ? 'mrest' : 'households'; }
function kpiScope() {
  if (isMunicipalUser()) return homeKey() ? 'm:' + homeKey() : 'unassigned';
  var scope = KPI_UI.scope || '', munis = baselineMunis();
  if (!scope || munis.some(function (m) { return scope === 'm:' + m.province + '|' + m.municipality || scope === 'p:' + m.province; })) return scope;
  return '';
}
function kpiInScope(p, scope) {
  if (!scope) return true;
  if (scope.indexOf('m:') === 0) return p.province + '|' + p.municipality === scope.slice(2);
  if (scope.indexOf('p:') === 0) return p.province === scope.slice(2);
  return false;
}
function kpiRestore() {
  if (KPI_RESTORED) return;
  KPI_RESTORED = true;
  var saved = prefs().kpiDashboard || {};
  ['scope', 'section'].forEach(function (k) { if (typeof saved[k] === 'string') KPI_UI[k] = saved[k]; });
  KPI_UI.stage = normStage(saved.stage);
  KPI_UI.section = kpiSection(KPI_UI.section);
  KPI_UI.hhView = KPI_HH_VIEWS.hasOwnProperty(saved.hhView) ? saved.hhView : '';
  // The sort is remembered (an unknown key falls back to the default order); the search starts empty each session.
  KPI_UI.hhSort = typeof saved.hhSort === 'string' && /^(name|province|BA\d+)?$/.test(saved.hhSort) ? saved.hhSort : '';
  KPI_UI.hhDir = saved.hhDir === -1 ? -1 : 1;
  KPI_UI.mrView = saved.mrView === true;
  // The checklist sort is remembered; its search and chip start clear each session, as the breakdown's do.
  KPI_UI.mrSort = typeof saved.mrSort === 'string' ? saved.mrSort : '';
  KPI_UI.mrDir = saved.mrDir === -1 ? -1 : 1;
}
function kpiPersist() { var p = prefs(); p.kpiDashboard = Object.assign({}, KPI_UI); delete p.kpiDashboard.hhSearch; delete p.kpiDashboard.hhBelow; delete p.kpiDashboard.mrSearch; delete p.kpiDashboard.mrFilter; savePrefs(p); }
function openKpiPage(section, municipality, scope) {
  kpiRestore();
  KPI_UI.section = kpiSection(section);
  if (scope !== undefined) KPI_UI.scope = scope;
  else if (municipality !== undefined) KPI_UI.scope = municipality ? 'm:' + municipality : '';
  KPI_UI.stage = typeof PROFILE_STATE !== 'undefined' ? normStage(PROFILE_STATE.stage) : 1;
  KPI_UI.scope = kpiScope(); kpiPersist(); go('kpis');
}
function kpiPageLink(section, municipality) {
  if (['activities', 'households', 'mrest'].indexOf(section) === -1) return '';
  return '<div class="kpi-page-link"><button type="button" class="link" data-act="kpi-context" data-section="' + attr(section) + '" data-scope="' + attr(municipality ? 'm:' + municipality : '') + '">View PCRP KPIs →</button></div>';
}
function kpiCollect(scope, stage) {
  scope = isMunicipalUser() ? (homeKey() ? 'm:' + homeKey() : 'unassigned') : scope || '';
  stage = normStage(stage);
  var scopeMunis = typeof pubMunis === 'function' ? pubMunis() : baselineMunis();
  var models = scopeMunis.filter(function (m) { return kpiInScope(m, scope); }).map(function (m) { return profileModel(m.province + '|' + m.municipality); }).filter(Boolean);
  var tracker = (typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker) && (typeof pubComputed === 'function' ? pubComputed() : STATE.computed);
  var cards = profileQuorumCodes(stage).map(function (code) {
    var q = models.reduce(function (t, m) {
      var a = profileQuorum(m, code);
      ['listed', 'present', 'reporting', 'barangays'].forEach(function (k) { t[k] += a[k]; });
      return t;
    }, { listed: 0, present: 0, reporting: 0, barangays: 0 });
    // The rate uses the barangays that reported; a partial denominator is computed but noted.
    var assessed = tracker && q.listed > 0, missing = Math.max(0, q.barangays - q.reporting);
    return { id: 'quorum-' + code, label: 'Household participation in barangay assemblies · ' + code,
      value: assessed ? kpiHhPct(q.present / q.listed) : null,
      note: assessed && missing > 0 ? 'Partial: computed from ' + q.reporting + ' of ' + q.barangays + ' barangays. ' + missing + (missing === 1 ? ' barangay has' : ' barangays have') + ' no complete household counts and ' + (missing === 1 ? 'is' : 'are') + ' not in the rate.' : '',
      detail: tracker ? q.present + '/' + q.listed + ' reported households · ' + q.reporting + '/' + q.barangays + ' barangays reporting · 70% target · ' + profileAssemblySource() : 'Import the Activity Tracker and the BA Household Participation export',
      source: 'SM7 §2.4, p. 27; Results Matrix, p. 56; Indicator Documentation, p. 68' };
  });
  return { scope: scope, stage: stage, models: models, groups: [
    { id: 'households', label: 'Household participation in barangay assemblies for community resilience planning', target: 'profile', cards: cards,
      empty: cards.length ? '' : 'Stage ' + stage + ' holds no barangay assembly, so it has no household participation rate. Switch to Stage 1 (1st BA) or Stage 2 (2nd and 3rd BA).' },
    { id: 'mrest', label: 'Institutional support for local resilience', target: 'mrest', cards: [
      kpiWomenCard(scope),
      { id: 'mrestInstitutionalized', label: 'Municipalities with institutionalized Municipal Resilience Teams', value: null,
        detail: 'Requires Municipal Council resolutions and LDC meeting records confirming MResTs as regular Local Development Council members. Current imports do not capture this evidence.',
        source: 'SM7 §2.4, p. 27; Results Matrix, p. 59; Indicator Documentation, p. 79' }
    ] }
  ] };
}
/**
 * KPI 1.10 Women's representation and leadership in MResTs, for the area: municipalities with at least 40% women
 * members of whom at least 30% are leaders. Assessed for every MResT with members in KCIS, formed or not (tracking).
 */
function kpiWomenCard(scope) {
  var card = { id: 'mrestWomen', label: 'KPI 1.10 · Women’s representation and leadership in MResTs', value: null, note: '',
    source: 'SM7 §2.4, p. 27 (Component 1, indicator 9); Results Matrix, p. 57; Indicator Documentation, p. 75–76' };
  var hasMr = typeof pubHas === 'function' ? (pubHas('mrest') || pubHas('volunteers')) : !!(LOADED.mrest || LOADED.volunteers);
  if (!hasMr || typeof mrestChecklist !== 'function') {
    card.detail = 'Import the KCIS MResT Profile to assess it.'; return card;
  }
  var all = (typeof isPublishedMode === 'function' && isPublishedMode()) ? [] : (people().mrest || []);
  var scopeMunis = typeof pubMunis === 'function' ? pubMunis() : baselineMunis();
  var rows = scopeMunis.filter(function (m) { return kpiInScope(m, scope); }).map(function (m) { return mrestChecklist(m, all); });
  var t = mrestChecklistTotals(rows);
  if (!t.inKcis) { card.detail = 'No MResT member in KCIS for this area. Target ' + Math.round(t.target * 100) + '% of municipalities.'; return card; }
  card.value = pctText(t.rate);
  card.note = 'Tracking: every MResT with members in KCIS is assessed, formed or not. Of the ' + n(t.formed) + ' formed, ' + n(t.formedMet) + (t.formedMet === 1 ? ' meets it.' : ' meet it.');
  card.detail = mrestWomenKpiText(t) + ' · women ' + pctText(t.members ? t.women / t.members : 0) + ' of members (' + n(t.women) + ' of ' + n(t.members) + '), ' + n(t.leaders) + ' women leaders' + (t.altLeaders ? ' (' + n(t.altLeaders) + ' alternates)' : '') + (t.noSex ? ' · ' + n(t.noSex) + ' members with no sex in KCIS' : '') + ' · ' + mrestAltLeaderText(t.altRule);
  return card;
}
/**
 * A household participation rate with two decimals ("69.99%"). Cut, not rounded, so a rate just under the
 * 70% target never reads as 70.00% beside a below-target mark. The small nudge absorbs floating-point error
 * (0.29 * 10000 is 2899.9999...).
 */
function kpiHhPct(v) {
  if (v === null || v === undefined || isNaN(v)) return '\u2014';
  return (Math.floor(Number(v) * 10000 + 1e-6) / 100).toFixed(2) + '%';
}
// Household participation by assembly: every barangay assembly in the activity model (all stages), per
// municipality and per barangay. Each value is households represented ÷ households listed; the target is 70%.
function kpiHouseholdData(models) {
  var assemblies = [];
  models.forEach(function (m) {
    m.activities.forEach(function (a) {
      if (a.households && !assemblies.some(function (x) { return x.code === a.code; })) assemblies.push({ code: a.code, label: a.label, stage: a.stage });
    });
  });
  var munis = models.map(function (m) { return { model: m, cells: assemblies.map(function (a) { return m.byCode[a.code] ? profileQuorum(m, a.code) : null; }) }; });
  var total = assemblies.map(function (a, i) {
    var t = munis.reduce(function (s, r) {
      var q = r.cells[i]; if (q) ['listed', 'present', 'reporting', 'met', 'barangays'].forEach(function (k) { s[k] += q[k]; });
      return s;
    }, { listed: 0, present: 0, reporting: 0, met: 0, barangays: 0 });
    t.rate = t.listed ? t.present / t.listed : null; return t;
  });
  return { assemblies: assemblies, munis: munis, total: total };
}
/** One barangay's result for one assembly: rate, status and whether the barangay is in that assembly's target. */
function kpiHouseholdCell(model, code, index) {
  var act = model.byCode[code], r = act && act.rows[index];
  if (!r || !r.hh) return null;
  return { expected: r.expected, status: r.hh.status, rate: r.hh.rate, present: r.hh.present, listed: r.hh.listed, conflict: r.hh.conflict };
}
function kpiHhAreaCell(q, tracker, print) {
  if (!tracker || !q) return '<td class="kpi-hh is-none">—</td>';
  if (q.rate === null) {
    if (!q.barangays) return '<td class="kpi-hh is-na" title="No target barangays for this assembly"><div class="kpi-hh-in"><b>–</b><span class="kpi-hh-brgy"></span><span></span></div></td>';
    return '<td class="kpi-hh is-none" title="' + attr('0 of ' + n(q.barangays) + ' target barangays reported complete household counts') + '"><div class="kpi-hh-in"><b>○</b><span class="kpi-hh-brgy">0/' + n(q.barangays) + ' brgy</span><span></span></div></td>';
  }
  var partial = q.barangays > 0 && q.reporting < q.barangays;
  return '<td class="kpi-hh ' + (q.rate >= PROFILE_QUORUM ? 'is-met' : 'is-below') + (partial ? ' is-partial' : '') + '" title="' + attr(n(q.present) + ' of ' + n(q.listed) + ' households · ' + n(q.reporting) + ' of ' + n(q.barangays) + ' barangays reporting, ' + n(q.met) + ' at 70% or more' + (partial ? ' · Partial (' + n(q.barangays - q.reporting) + ' without complete household counts)' : '')) + '"><div class="kpi-hh-in"><b>' + kpiHhPct(q.rate) + '</b><span class="kpi-hh-brgy">' + n(q.reporting) + '/' + n(q.barangays) + ' brgy</span>' +
    (partial ? '<em class="kpi-hh-partial">Partial</em>' : '<span></span>') +
    (print ? '<small>' + n(q.present) + '/' + n(q.listed) + '</small>' : '') + '</div></td>';
}
function kpiHhBarangayCell(cell, tracker, name, print) {
  var who = name ? name + ' · ' : '';
  if (!cell) return '<td class="kpi-hh is-na">–</td>';
  if (!tracker) return '<td class="kpi-hh is-none">—</td>';
  if (cell.status === 'met' || cell.status === 'below') {
    return '<td class="kpi-hh ' + (cell.status === 'met' ? 'is-met' : 'is-below') + (cell.expected ? '' : ' is-outside') + '" title="' + attr(who + kpiHhPct(cell.rate) + ' · ' + n(cell.present) + ' of ' + n(cell.listed) + ' households' + (cell.conflict ? ' · repeated records report different counts' : '') + (cell.expected ? '' : ' · outside this assembly’s target')) + '"><b>' + kpiHhPct(cell.rate) + (cell.conflict ? ' ⚠' : '') + '</b>' + (print ? '<small>' + n(cell.present) + '/' + n(cell.listed) + '</small>' : '') + '</td>';
  }
  if (!cell.expected) return '<td class="kpi-hh is-na" title="' + attr(who + 'not in this assembly’s target') + '">–</td>';
  return '<td class="kpi-hh is-none" title="' + attr(who + PROFILE_QUORUM_LABEL[cell.status]) + '">' + (cell.status === 'incomplete' ? '◐' : '○') + '</td>';
}
/** Compact checklist as in the printed report: places down the side, one column per assembly. */
function kpiHhRow(name, cells, css) { return '<tr' + (css ? ' class="' + css + '"' : '') + '><th scope="row">' + name + '</th>' + cells.join('') + '</tr>'; }
function kpiScopeLabel(scope) { return !scope ? 'Whole region' : scope.indexOf('p:') === 0 ? 'All of ' + scope.slice(2) : scope.slice(2).split('|').reverse().join(', '); }
function kpiHouseholdView(data, view) {
  var hh = kpiHouseholdData(data.models), tracker = (typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker) && (typeof pubComputed === 'function' ? pubComputed() : STATE.computed);
  var tabs = Object.keys(KPI_HH_VIEWS).map(function (k) { return '<button type="button" class="btn ghost btn-sm" data-act="kpi-hh-view" data-v="' + k + '" aria-pressed="' + (view === k) + '">' + esc(KPI_HH_VIEWS[k]) + '</button>'; }).join('');
  var html = '<section class="kpi-hh-view" id="kpi-hh-view" aria-label="Household participation by assembly">' +
    '<div class="kpi-hh-head"><h3>Household participation by assembly · ' + esc(kpiScopeLabel(data.scope)) + '</h3><div class="profile-view-tabs" role="group" aria-label="Level">' + tabs + '</div>' +
    '<div class="row-actions"><button type="button" class="btn ghost btn-sm" data-act="kpi-hh-print">Print report</button><button type="button" class="btn ghost btn-sm" data-act="kpi-hh-export"' + (tracker ? '' : ' disabled') + '>Export this table</button><button type="button" class="btn ghost btn-sm" data-act="kpi-hh-view" data-v="">Close</button></div></div>' +
    '<p class="tiny muted">All barangay assemblies, all stages. Values are % of households represented (represented ÷ listed); green meets the 70% target. Totals pool the households of the reporting barangays (“x/y brgy” = reporting of target barangays; Partial = not all target barangays have complete household counts yet). ○ no household counts · ◐ incomplete counts · – not in the assembly’s target (the 2nd and 3rd BA cover Stage 2 prioritized barangays). Hover a cell for the counts. ' + esc(profileAssemblySource()) + '.</p>';
  if (!tracker) return html + '<div class="msg info">Import the Activity Tracker and the BA Household Participation export to see the rates.</div></section>';
  if (!hh.assemblies.length || !hh.munis.length) return html + '<div class="msg info">No barangay assembly or municipality in this area.</div></section>';
  var opts = kpiHhOptions(), layout = kpiHouseholdLayout(hh, view, opts), what = view === 'municipal' ? 'municipalities' : 'barangays';
  var tools = '<div class="kpi-hh-tools"><label class="field psearch"><span class="sr-only">Find in this table</span><input id="kpi-hh-search" type="search" value="' + attr(opts.search) + '" placeholder="' + (view === 'municipal' ? 'Find municipality or province…' : 'Find barangay, municipality or province…') + '" aria-label="Find in this table"></label>' +
    (view === 'barangay' ? profileChip('kpi-hh-below', opts.below ? '' : '1', 'Below 70% only', kpiHouseholdLayout(hh, view, Object.assign({}, opts, { below: true })).shown, opts.below) : '') +
    '<span class="tiny muted" aria-live="polite">' + (opts.search || (opts.below && view === 'barangay') ? n(layout.shown) + ' of ' + n(layout.total) + ' ' + what + ' shown' : n(layout.total) + ' ' + what) + '</span>' +
    (opts.sort ? '<button type="button" class="link" data-act="kpi-hh-sort" data-v="">Default order</button>' : '<span class="tiny muted">Select a column heading to sort.</span>') + '</div>';
  return html + tools + '<div class="table-wrap kpi-hh-wrap"><table class="kpi-hh-table">' + kpiHouseholdTable(data, hh, view, tracker, false, opts) + '</table></div></section>';
}
/** Redraws only the breakdown (search and sort), leaving the cards and the page scroll alone. */
function kpiRefreshHouseholdView() {
  var el = $('kpi-hh-view'); if (!el || !KPI_UI.hhView) return;
  var wrap = el.querySelector('.kpi-hh-wrap'), left = wrap ? wrap.scrollLeft : 0;
  el.outerHTML = kpiHouseholdView(kpiCollect(kpiScope(), KPI_UI.stage), KPI_UI.hhView);
  wrap = document.querySelector('#kpi-hh-view .kpi-hh-wrap'); if (wrap) wrap.scrollLeft = left;
  kpiBindHouseholdSearch();
}
/** Redraws only the MResT checklist (its search), leaving the cards and the page scroll alone. */
function kpiRefreshMrestView() {
  var el = $('kpi-mr-view'); if (!el || !KPI_UI.mrView || typeof mrestChecklistView !== 'function') return;
  el.outerHTML = mrestChecklistView(kpiScope(), KPI_UI.mrSearch, KPI_UI.mrFilter, KPI_UI.mrSort, KPI_UI.mrDir);
  refreshIcons($('kpi-mr-view')); kpiBindMrestSearch();
}
function kpiBindMrestSearch() { if (typeof bindSearch === 'function') bindSearch('kpi-mr-search', function (value) { KPI_UI.mrSearch = value; kpiRefreshMrestView(); }); }
function kpiBindHouseholdSearch() { if (typeof bindSearch === 'function') bindSearch('kpi-hh-search', function (value) { KPI_UI.hhSearch = value; kpiRefreshHouseholdView(); }); }
function kpiSortLabel(hh, sort) {
  if (sort === 'name') return 'name'; if (sort === 'province') return 'province';
  var a = hh.assemblies.filter(function (x) { return x.code === sort; })[0];
  return a ? a.label.replace(/\s*\(.*\)$/, '') + ' rate' : '';
}
/** Search and sort chosen on the page; the table, the printed report and the CSV all follow them. */
/** below: barangay level only, the barangays with at least one assembly under the 70% target. */
function kpiHhOptions() { return { search: KPI_UI.hhSearch || '', sort: KPI_UI.hhSort || '', dir: KPI_UI.hhDir === -1 ? -1 : 1, below: !!KPI_UI.hhBelow }; }
function kpiHhBelow(rates) { return rates.some(function (r) { return r !== null && r < PROFILE_QUORUM; }); }
/** Orders places by name, province or one assembly's rate; places without a rate always go last. */
function kpiHhOrder(items, opts, codes) {
  var sort = opts.sort, dir = opts.dir, i = codes.indexOf(sort);
  if (!sort || (i === -1 && sort !== 'name' && sort !== 'province')) return items;
  return items.slice().sort(function (a, b) {
    var byName = a.name.localeCompare(b.name);
    if (i === -1) return ((sort === 'province' ? a.province.localeCompare(b.province) : 0) || byName) * dir;
    var x = a.rates[i], y = b.rates[i];
    if (x === null || y === null) return x === y ? byName : x === null ? 1 : -1;
    return (x - y) * dir || byName;
  });
}
/**
 * The rows to show, after search and sort. Municipal level: one item per municipality.
 * Barangay level: one group per municipality (all of it when the municipality or province matches the search,
 * otherwise only the matching barangays), barangays sorted inside each group.
 */
function kpiHouseholdLayout(hh, view, opts) {
  var q = normSearch(opts.search), codes = hh.assemblies.map(function (a) { return a.code; });
  function has(text) { return !q || normSearch(text).indexOf(q) !== -1; }
  if (view === 'municipal') {
    var items = hh.munis.filter(function (r) { return has(r.model.municipality + ' ' + r.model.province); }).map(function (r) {
      return { r: r, name: r.model.municipality, province: r.model.province, rates: r.cells.map(function (c) { return c && c.rate !== null ? c.rate : null; }) };
    });
    return { items: kpiHhOrder(items, opts, codes), shown: items.length, total: hh.munis.length };
  }
  var shown = 0, total = 0;
  var groups = hh.munis.map(function (r) {
    var m = r.model, whole = has(m.municipality + ' ' + m.province);
    total += m.barangays.length;
    var items = m.barangays.map(function (b, j) {
      return { b: b, j: j, name: b.barangay, province: m.province, rates: hh.assemblies.map(function (a) { var c = kpiHouseholdCell(m, a.code, j); return c && (c.status === 'met' || c.status === 'below') ? c.rate : null; }) };
    }).filter(function (it) { return (whole || has(it.name)) && (!opts.below || kpiHhBelow(it.rates)); });
    shown += items.length;
    return { r: r, name: m.municipality, province: m.province, items: kpiHhOrder(items, opts, codes) };
  }).filter(function (g) { return g.items.length; });
  if (opts.sort === 'province') groups = kpiHhOrder(groups.map(function (g) { g.rates = []; return g; }), opts, codes);
  return { groups: groups, shown: shown, total: total };
}
/** The breakdown's header and bodies, shared by the page and the printed report (print adds the counts under each rate). */
function kpiHouseholdTable(data, hh, view, tracker, print, opts) {
  opts = opts || kpiHhOptions();
  var many = hh.munis.length > 1, municipal = view === 'municipal', layout = kpiHouseholdLayout(hh, view, opts), span = hh.assemblies.length + (municipal ? 2 : 1);
  // On screen each heading sorts the table: a second click reverses it.
  function th(key, label, css, sub) {
    var on = opts.sort === key, sub2 = sub ? '<span>' + sub + '</span>' : '', cls = css ? ' class="' + css + '"' : '';
    if (print) return '<th' + cls + '>' + label + sub2 + '</th>';
    return '<th scope="col"' + cls + ' aria-sort="' + (on ? (opts.dir === 1 ? 'ascending' : 'descending') : 'none') + '"><button type="button" class="kpi-hh-sort" data-act="kpi-hh-sort" data-v="' + key + '" title="Sort by this column">' + label +
      '<i aria-hidden="true">' + (on ? (opts.dir === 1 ? ' ▲' : ' ▼') : '') + '</i>' + sub2 + '</button></th>';
  }
  var head = '<tr>' + (municipal ? th('province', 'Province', 'kpi-hh-prov') + th('name', 'Municipality') : th('name', 'Barangay')) +
    hh.assemblies.map(function (a) { return th(a.code, esc(a.label), 'kpi-hh-col', 'Stage ' + a.stage); }).join('') + '</tr>';
  function areaCells(cells) { return cells.map(function (q) { return kpiHhAreaCell(q, tracker, print); }); }
  var body;
  if (municipal) {
    body = '<tbody>' + layout.items.map(function (it, i) {
      var m = it.r.model, name = isMunicipalUser() || print ? esc(m.municipality) : '<button type="button" class="link" data-act="kpi-hh-muni" data-v="' + attr(m.key) + '" title="Show this municipality’s barangays">' + esc(m.municipality) + '</button>';
      return '<tr' + ((i + 1) % 5 === 0 ? ' class="kpi-hh-5"' : '') + '><td class="kpi-hh-prov">' + esc(m.province) + '</td><th scope="row">' + name + '</th>' + areaCells(it.r.cells).join('') + '</tr>';
    }).join('') + (many ? '<tr class="kpi-hh-total"><td class="kpi-hh-prov"></td><th scope="row">' + esc(kpiScopeLabel(data.scope)) + '</th>' + areaCells(hh.total).join('') + '</tr>' : '') + '</tbody>';
  } else {
    // One body per municipality: its heading, its barangays (a rule after every fifth), then its pooled total.
    body = layout.groups.map(function (g) {
      var m = g.r.model;
      return '<tbody>' + (many ? '<tr class="kpi-hh-group"><th colspan="' + span + '">' + esc(m.municipality) + ', ' + esc(m.province) + '</th></tr>' : '') +
        g.items.map(function (it, k) {
          return kpiHhRow(esc(it.name), hh.assemblies.map(function (a) { return kpiHhBarangayCell(kpiHouseholdCell(m, a.code, it.j), tracker, it.name, print); }), (k + 1) % 5 === 0 ? 'kpi-hh-5' : '');
        }).join('') +
        kpiHhRow(esc(m.municipality) + ' (municipal)', areaCells(g.r.cells), 'kpi-hh-total') + '</tbody>';
    }).join('');
  }
  if (!layout.shown) body = '<tbody><tr><td class="kpi-hh-empty" colspan="' + span + '">' + (!municipal && opts.below
    ? 'No barangay' + (opts.search ? ' matching “' + esc(opts.search) + '”' : '') + ' is below 70% in any assembly.'
    : 'No ' + (municipal ? 'municipality or province' : 'barangay, municipality or province') + ' matches “' + esc(opts.search) + '”.') + '</td></tr></tbody>';
  return '<thead>' + head + '</thead>' + body;
}
/** Printed household participation report: the open level of the breakdown for the area chosen on the KPI page. */
function kpiHouseholdReportHtml(data, view, opts) {
  opts = opts || kpiHhOptions();
  var hh = kpiHouseholdData(data.models), tracker = (typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker) && (typeof pubComputed === 'function' ? pubComputed() : STATE.computed), scope = kpiScopeLabel(data.scope);
  var baOn = typeof pubHas === 'function' ? pubHas('baParticipation') : !!LOADED.baParticipation;
  var pullStr = typeof pubPullDate === 'function' ? pubPullDate('') : (prefs().evalDate || today());
  var stamp = typeof pubOfficialStamp === 'function' ? pubOfficialStamp('') : null;
  var layout = kpiHouseholdLayout(hh, view, opts), sorted = kpiSortLabel(hh, opts.sort);
  var below = opts.below && view === 'barangay';
  var shaped = (opts.search || below ? ' · Filtered' + (below ? ' to barangays below 70% in at least one assembly' : '') + (opts.search ? (below ? ' and' : ' by') + ' “' + esc(opts.search) + '”' : '') + ': ' + n(layout.shown) + ' of ' + n(layout.total) + (view === 'municipal' ? ' municipalities' : ' barangays') : '') +
    (sorted ? ' · Sorted by ' + esc(sorted) + (opts.dir === 1 ? ', ascending' : ', descending') : '');
  var strip = hh.assemblies.map(function (a, i) {
    var q = hh.total[i], off = !tracker || q.rate === null, partial = !off && q.barangays > 0 && q.reporting < q.barangays;
    return profileReportCell(esc(a.label.replace(/\s*\(.*\)$/, '')) + ' · Stage ' + a.stage, off ? '—' : kpiHhPct(q.rate),
      off ? (tracker && q.barangays ? '0/' + n(q.barangays) + ' barangays reporting' : 'No household counts') : (partial ? 'Partial · ' : '') + n(q.present) + ' of ' + n(q.listed) + ' households · ' + n(q.reporting) + '/' + n(q.barangays) + ' barangays reporting, ' + n(q.met) + ' at 70% or more', !off && q.rate < PROFILE_QUORUM ? 'prep-warn' : '');
  }).join('');
  var table = !tracker ? '<p>Import the Activity Tracker and the BA Household Participation export to see the rates.</p>'
    : !hh.assemblies.length || !hh.munis.length ? '<p>No barangay assembly or municipality in this area.</p>'
    : '<table class="prep-table prep-hh">' + kpiHouseholdTable(data, hh, view, tracker, true, opts) + '</table>' +
      '<p class="prep-legend"><b>Key</b> Rate = households represented ÷ households listed (count under each rate); green meets the 70% target. Totals pool the households of the reporting barangays; Partial = not all target barangays have complete household counts yet. ○ no household counts · ◐ incomplete counts · – not in the assembly’s target (the 2nd and 3rd BA cover Stage 2 prioritized barangays).</p>';
  return '<article class="prep">' +
    '<header class="prep-head"><div>' +
      '<p class="prep-eyebrow">' + (stamp ? '<span class="prep-official-flag">' + esc(stamp.badge) + '</span> ' : '') + 'PCRP · KALAHI-CIDSS · Household participation report</p>' +
      '<h1>Household participation in barangay assemblies</h1>' +
      '<p class="prep-meta">' + esc(scope) + ' · ' + esc(KPI_HH_VIEWS[view]) + ' · Pull date ' + esc(pullStr) + ' · Printed ' + esc(today()) + shaped + '</p>' +
    '</div><div class="prep-sources">' + (stamp ? stamp.sourcesHtml : '<p' + (tracker ? '' : ' class="prep-muted"') + '>Activity Tracker · ' + (tracker ? 'imported' : 'not imported') + '</p><p' + (baOn ? '' : ' class="prep-muted"') + '>BA Household Participation · ' + (baOn ? 'imported' : 'not imported') + '</p>') + '</div></header>' +
    '<section class="prep-strip">' + strip + '</section>' +
    '<section class="prep-section"><h2>' + (view === 'municipal' ? 'By municipality' : 'By barangay') + ' · all barangay assemblies</h2>' + table + '</section>' +
    '<footer class="prep-foot"><span>Barangays without complete household counts are left out of the totals, not counted as zero. Household counts come from the assembly records as encoded; they are not verified against the household roster.</span><span class="prep-foot-id">PCRP Household Participation · ' + esc(scope) + '</span></footer>' +
  '</article>';
}
function kpiPrintHouseholds() {
  var view = KPI_UI.hhView || 'municipal', data = kpiCollect(kpiScope(), KPI_UI.stage), opts = kpiHhOptions();
  profileOpenPreview({ label: 'Household participation · ' + kpiScopeLabel(data.scope) + ' · ' + KPI_HH_VIEWS[view], prefKey: 'kpiHouseholdPrint', orient: 'portrait',
    render: function () { return kpiHouseholdReportHtml(data, view, opts); },
    title: 'PCRP Household Participation - ' + kpiScopeLabel(data.scope) + ' - ' + KPI_HH_VIEWS[view] + ' - ' + (typeof pubPullDate === 'function' ? pubPullDate('') : (prefs().evalDate || today())),
    summary: function () { return kpiHouseholdEmailSummary(data, view, opts); } });
}
/** The email message's figures: each assembly's pooled rate for the area, and any filter on the table. */
function kpiHouseholdEmailSummary(data, view, opts) {
  if (!((typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker) && (typeof pubComputed === 'function' ? pubComputed() : STATE.computed))) return ['Activity Tracker not imported: household participation is not assessed.'];
  var hh = kpiHouseholdData(data.models), layout = kpiHouseholdLayout(hh, view, opts || kpiHhOptions());
  var lines = hh.assemblies.map(function (a, i) {
    var q = hh.total[i], partial = q.rate !== null && q.barangays > 0 && q.reporting < q.barangays;
    return '- ' + a.label.replace(/\s*\(.*\)$/, '') + ' (Stage ' + a.stage + '): ' + (q.rate === null ? 'no household counts' + (q.barangays ? ' (0/' + n(q.barangays) + ' barangays reporting)' : '') :
      kpiHhPct(q.rate) + ' (' + (partial ? 'partial; ' : '') + n(q.present) + ' of ' + n(q.listed) + ' households; ' + n(q.reporting) + '/' + n(q.barangays) + ' barangays reporting, ' + n(q.met) + ' at 70% or more)');
  });
  lines.push('Target: 70% of households represented.');
  if (opts && opts.below && view === 'barangay') lines.push('The table lists the ' + n(layout.shown) + ' of ' + n(layout.total) + ' barangays below 70% in at least one assembly' + (opts.search ? ', matching “' + opts.search + '”' : '') + '.');
  else if (opts && opts.search) lines.push('The table lists ' + n(layout.shown) + ' of ' + n(layout.total) + (view === 'municipal' ? ' municipalities' : ' barangays') + ' matching “' + opts.search + '”.');
  return lines;
}
/** CSV of the table as shown: the same search and order, with the household counts behind each rate. */
function kpiHouseholdRows(data, view, opts) {
  var hh = kpiHouseholdData(data.models), layout = kpiHouseholdLayout(hh, view, opts || kpiHhOptions()), head = view === 'municipal' ? ['Province', 'Municipality'] : ['Province', 'Municipality', 'Barangay'];
  function rate(v) { return v === null ? '' : kpiHhPct(v); }
  hh.assemblies.forEach(function (a) {
    head.push(a.label + ' · HH participation');
    if (view === 'municipal') head.push(a.label + ' · barangays reporting');
    head.push(a.label + ' · households represented', a.label + ' · households listed');
  });
  var rows = [head];
  if (view === 'municipal') {
    layout.items.forEach(function (it) {
      var m = it.r.model, line = [m.province, m.municipality];
      it.r.cells.forEach(function (q) {
        if (q) {
          var rep = q.reporting + '/' + q.barangays + (q.rate !== null && q.barangays > 0 && q.reporting < q.barangays ? ' (Partial)' : '');
          line.push(q.rate === null ? 'No household counts' : rate(q.rate), rep, q.present, q.listed);
        } else line.push('Not applicable', '', '', '');
      });
      rows.push(line);
    });
    return rows;
  }
  layout.groups.forEach(function (g) {
    var m = g.r.model;
    g.items.forEach(function (it) {
      var cells = [m.province, m.municipality, it.name];
      hh.assemblies.forEach(function (a) {
        var c = kpiHouseholdCell(m, a.code, it.j);
        if (c && (c.status === 'met' || c.status === 'below')) cells.push(rate(c.rate), c.present, c.listed);
        else if (!c || !c.expected) cells.push('Not in target', '', '');
        else cells.push(PROFILE_QUORUM_LABEL[c.status], '', '');
      });
      rows.push(cells);
    });
  });
  return rows;
}
function kpiVisibleGroups(data, section) {
  return data.groups.filter(function (g) { return g.id === kpiSection(section); });
}
function kpiExportRows(data, section) {
  var rows = [['Area', 'Stage / form scope', 'Section', 'Indicator', 'Value', 'Details', 'Manual reference']];
  kpiVisibleGroups(data, section).forEach(function (g) {
    if (g.empty) rows.push([data.scope || 'Whole region', data.stage, g.label, 'Household participation in barangay assemblies', 'Not applicable', g.empty, 'SM7 §2.4, p. 27']);
    g.cards.forEach(function (c) { rows.push([data.scope || 'Whole region', g.id === 'households' ? data.stage : 'All stages', g.label, c.label, c.value === null ? 'Not assessed' : c.value, (c.note ? c.note + ' ' : '') + c.detail, c.source]); });
  });
  return rows;
}
function kpiOpenTarget(target) {
  var scope = kpiScope(), key = scope.indexOf('m:') === 0 ? scope.slice(2) : '';
  if (scope.indexOf('p:') === 0) {
    PROFILE_STATE.municipality = ''; PROFILE_STATE.stage = KPI_UI.stage; PROFILE_DIR.search = scope.slice(2);
    profilePersist(); go('profile'); return;
  }
  if (target === 'profile') {
    STATE.stage = KPI_UI.stage; PROFILE_STATE.stage = KPI_UI.stage;
    if (key) openMunicipalityProfile(key); else { PROFILE_STATE.municipality = ''; profilePersist(); go('profile'); }
  } else if (target === 'mrest') { MRT_STATE.muni = key; MRT_STATE.brgy = ''; MRT_STATE.search = ''; go('mrest'); }
}
function renderKpis() {
  var body = $('kpi-body'); if (!body) return;
  if (typeof isPublishedMode === 'function' && isPublishedMode() && typeof pubSnapshots === 'function' && !pubSnapshots().length && typeof pubEmptyNoticeHtml === 'function') {
    body.innerHTML = pubEmptyNoticeHtml('KPI Dashboard');
    return;
  }
  kpiRestore(); KPI_UI.scope = kpiScope();
  KPI_UI.stage = normStage(STATE.stage);   // the header's global stage switch
  KPI_UI.section = kpiSection(KPI_UI.section);
  if (KPI_UI.scope === 'unassigned') { body.innerHTML = '<div class="msg info">Choose your municipality in Settings &amp; Setup to view its KPIs.</div>'; return; }
  var scope = KPI_UI.scope, muniOptions = movOption('', 'Whole region', !scope), province = '';
  (typeof pubMunis === 'function' ? pubMunis() : baselineMunis()).forEach(function (m) {
    if (province !== m.province) { if (province) muniOptions += '</optgroup>'; province = m.province; muniOptions += '<optgroup label="' + attr(province) + '">' + movOption('p:' + province, 'All of ' + province, scope === 'p:' + province); }
    var key = 'm:' + m.province + '|' + m.municipality; muniOptions += movOption(key, m.municipality, scope === key);
  });
  if (province) muniOptions += '</optgroup>';
  var area = isMunicipalUser() ? '<span class="pill idle">' + esc(homeLabel()) + ' · assigned scope</span>' : '<label class="field"><span>Area</span><select data-act="kpi-scope">' + muniOptions + '</select></label>';
  var data = kpiCollect(scope, KPI_UI.stage);
  var pullStr = typeof pubPullDate === 'function' ? pubPullDate('') : (prefs().evalDate || today());
  body.innerHTML = '<h1 class="sr-only">KPI: PCRP indicators from the SM7 Monitoring and Evaluation manual</h1>' +
    '<div class="kpi-controls">' + area +
    '<span class="tiny muted">Pull date: ' + esc(pullStr) + '</span><button class="btn ghost btn-sm kpi-export" data-act="kpi-export">Export this section</button></div><p class="tiny muted">The Stage switch in the header selects the household participation breakdown by assembly. The MResT KPIs apply across stages. These assembly rates are not a cumulative annual result.</p>' +
    '<nav class="kpi-section-tabs" aria-label="KPI sections">' + Object.keys(KPI_SECTIONS).map(function (k) { return '<button type="button" class="btn ghost" data-act="kpi-section" data-v="' + k + '" aria-pressed="' + (KPI_UI.section === k) + '">' + esc(KPI_SECTIONS[k]) + '</button>'; }).join('') + '</nav>' +
    kpiVisibleGroups(data, KPI_UI.section).map(function (g) {
      var households = g.id === 'households', mrest = g.id === 'mrest' && typeof mrestChecklistView === 'function';
      var mrButton = '<button type="button" class="btn ghost btn-sm kpi-card-view" data-act="kpi-mr-view" aria-expanded="' + !!KPI_UI.mrView + '" aria-controls="kpi-mr-view">' + (KPI_UI.mrView ? 'Hide checklist' : 'MResT checklist per municipality') + '</button>';
      // The breakdown opens at barangay level for one municipality, at municipal level for a province or the region.
      var viewButton = '<button type="button" class="btn ghost btn-sm kpi-card-view" data-act="kpi-hh-view" data-v="' + (KPI_UI.hhView ? '' : scope.indexOf('m:') === 0 ? 'barangay' : 'municipal') + '" aria-expanded="' + !!KPI_UI.hhView + '" aria-controls="kpi-hh-view">' + (KPI_UI.hhView ? 'Hide breakdown' : 'View by municipality &amp; barangay') + '</button>';
      var content = '<div class="kpi-group-heading"><h2>' + esc(g.label) + '</h2><button class="btn ghost btn-sm" data-act="kpi-target" data-v="' + g.target + '">' + (scope.indexOf('p:') === 0 ? 'Choose municipality →' : 'Open monitoring →') + '</button></div>' + (g.empty ? '<div class="msg info">' + esc(g.empty) + (households ? ' ' + viewButton : '') + '</div>' : '') + '<div class="grid-kpi kpi-dashboard-grid">' + g.cards.map(function (c) {
        return '<article class="kpi kpi-dashboard-card' + (c.value === null ? ' is-unassessed' : '') + (c.note ? ' is-partial' : '') + '" data-metric="' + c.id + '"><h3 class="kpi-label">' + esc(c.label) + '</h3><div class="kpi-value">' + (c.value === null ? 'Not assessed' : esc(typeof c.value === 'number' ? n(c.value) : c.value)) + '</div>' + (c.note ? '<p class="kpi-note" role="note">⚠ ' + esc(c.note) + '</p>' : '') + '<p class="kpi-sub">' + esc(c.detail) + '</p><p class="tiny muted">' + esc(c.source) + '</p>' + (households ? viewButton : '') + (mrest && c.id === 'mrestWomen' ? mrButton : '') + '</article>';
      }).join('') + '</div>' + (households && KPI_UI.hhView ? kpiHouseholdView(data, KPI_UI.hhView) : '') + (mrest && KPI_UI.mrView ? mrestChecklistView(scope, KPI_UI.mrSearch, KPI_UI.mrFilter, KPI_UI.mrSort, KPI_UI.mrDir) : '');
      return '<section class="kpi-group">' + content + '</section>';
    }).join('');
  kpiPersist(); refreshIcons(body); kpiBindHouseholdSearch(); kpiBindMrestSearch();
}
registerActions('kpis.js', { owns: ['kpi-'], click: kpiClickAction, change: kpiChangeAction });
registerPage('kpis', { owner: 'kpis.js', render: function () { renderKpis(); } });

function kpiClickAction(action, value, el, event) {
  if (action === 'kpi-context') openKpiPage(el.getAttribute('data-section'), undefined, el.getAttribute('data-scope') || '');
  else if (action === 'kpi-section') { KPI_UI.section = value; kpiPersist(); renderKpis(); }
  else if (action === 'kpi-target') kpiOpenTarget(value);
  else if (action === 'kpi-hh-view' || action === 'kpi-hh-muni') {
    if (action === 'kpi-hh-muni') { KPI_UI.scope = 'm:' + value; value = 'barangay'; }
    KPI_UI.hhView = KPI_HH_VIEWS.hasOwnProperty(value) ? value : '';
    kpiPersist(); renderKpis();
    var view = $('kpi-hh-view'); if (view && view.scrollIntoView) view.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  else if (action === 'kpi-hh-sort') {
    // Rates sort highest first, names A–Z; a second click on the same heading reverses it.
    if (value && KPI_UI.hhSort === value) KPI_UI.hhDir = KPI_UI.hhDir === -1 ? 1 : -1;
    else { KPI_UI.hhSort = value || ''; KPI_UI.hhDir = value && value !== 'name' && value !== 'province' ? -1 : 1; }
    kpiPersist(); kpiRefreshHouseholdView();
    var again = document.querySelector('[data-act="kpi-hh-sort"][data-v="' + (value || '') + '"]'); if (again && value) again.focus({ preventScroll: true });
  }
  else if (action === 'kpi-mr-view') {
    KPI_UI.mrView = !KPI_UI.mrView; kpiPersist(); renderKpis();
    var mv = $('kpi-mr-view'); if (mv && mv.scrollIntoView) mv.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  else if (action === 'kpi-mr-open') {
    // From the MResT page: the KPI page's MResT section with the checklist open.
    kpiRestore(); KPI_UI.mrView = true; openKpiPage('mrest');
    var open = $('kpi-mr-view'); if (open && open.scrollIntoView) open.scrollIntoView({ block: 'start' });
  }
  else if (action === 'kpi-hh-below') { KPI_UI.hhBelow = value === '1'; kpiRefreshHouseholdView(); }
  else if (action === 'kpi-hh-print') kpiPrintHouseholds();
  else if (action === 'kpi-hh-export') {
    var data = kpiCollect(kpiScope(), KPI_UI.stage);
    downloadCsv('PCRP_KPI_household_participation_' + (KPI_UI.hhView || 'municipal') + (KPI_UI.hhBelow && KPI_UI.hhView === 'barangay' ? '_below70' : '') + '_' + stamp() + '.csv', csvOf(kpiHouseholdRows(data, KPI_UI.hhView || 'municipal')));
  }
  else if (action === 'kpi-export') downloadCsv('PCRP_KPI_' + KPI_UI.section + '_' + stamp() + '.csv', csvOf(kpiExportRows(kpiCollect(kpiScope(), KPI_UI.stage), KPI_UI.section)));
}

function kpiChangeAction(action, value, el, event) {
  if (action === 'kpi-scope') KPI_UI.scope = el.value;
  else return;
  kpiPersist(); renderKpis();
}
