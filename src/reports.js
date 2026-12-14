// Every printable report in one place. Each one lives behind a page, a view and a state, so the
// header menu names them all, says what each needs, and takes you there when it is not ready yet.
var REPORTS = [
  { id: 'municipality', title: 'Municipality report', where: 'Municipality Profile \u00b7 one municipality',
    blurb: 'Where the municipality stands, the activities of the stage, and the outstanding work per barangay.',
    need: function () {
      if (!reportsComputed()) return 'Build the findings first, on Import &amp; Data.';
      return reportsMuniOpen() ? '' : 'Open a municipality on the Municipality Profile first.';
    },
    open: function () {
      if (!reportsMuniOpen()) { reportsGo('profile'); return false; }
      profilePrintReport(); return true;
    } },
  { id: 'matrix', title: 'Activity &amp; MOV checklist', where: 'Municipality Profile \u00b7 region-wide',
    blurb: 'Every monitored barangay against every requirement of the stage, all municipalities on one grid.',
    need: function () { return reportsComputed() ? '' : 'Build the findings first, on Import &amp; Data.'; },
    open: function () { reportsGo('profile'); profileDirMatrixPrint(); return true; } },
  { id: 'households', title: 'Household participation', where: 'KPI \u00b7 household participation',
    blurb: 'Each barangay assembly against the 70% target, by municipality or by barangay, for the area you chose.',
    need: function () {
      if (!reportsComputed()) return 'Build the findings first, on Import &amp; Data.';
      return (typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker) ? '' : 'Import the Activity Tracker and the BA Household Participation export.';
    },
    open: function () { reportsGo('kpis'); kpiPrintHouseholds(); return true; } },
  { id: 'mrest', title: 'MResT checklist and KPI 1.10', where: 'KPI \u00b7 MResTs',
    blurb: 'Composition, encoding in KCIS and women\u2019s representation, one row per municipality, with what to complete.',
    need: function () {
      var hasMr = typeof pubHas === 'function' ? (pubHas('mrest') || pubHas('volunteers')) : !!(LOADED.mrest || LOADED.volunteers);
      return hasMr ? '' : 'Import the KCIS MResT Profile.';
    },
    open: function () { reportsGo('kpis'); mrestPrintChecklist(); return true; } },
  { id: 'sfm', title: 'SFM narrative report', where: 'SFM \u00b7 report form',
    blurb: 'The Social Facilitation and Monitoring write-up: purpose, status of entries and the basis of the figures.',
    need: function () {
      if (typeof isPublishedMode === 'function' && isPublishedMode()) {
        return (typeof pubHas === 'function' && pubHas('sfm')) ? '' : 'No SFM summary has been published yet.';
      }
      return 'Fill the report form on the SFM page, then print it, save it for Word or copy it.';
    },
    open: function () {
      if (typeof isPublishedMode === 'function' && isPublishedMode()) {
        if (!(typeof pubHas === 'function' && pubHas('sfm'))) return false;
        if (typeof SFM_UI !== 'undefined') SFM_UI.view = 'report';
        reportsGo('sfm');
        return true;
      }
      reportsGo('sfm'); return false;
    } },
  { id: 'clearance', title: 'ACT clearance and promissory note', where: 'Clearance \u00b7 one volunteer',
    blurb: 'The clearance for one ACT member, and the note committing to finish what is lacking by a date.',
    need: function () {
      if (typeof isPublishedMode === 'function' && isPublishedMode()) return 'Switch to Local Draft to generate individual ACT clearance (requires local KCIS files).';
      return reportsClearanceReady() ? '' : 'Pick a volunteer on Clearance and generate the result first.';
    },
    open: function () {
      if (typeof isPublishedMode === 'function' && isPublishedMode()) return false;
      if (!reportsClearanceReady()) { reportsGo('clearance'); return false; }
      clearancePrint(); return true;
    } }
];
function reportsComputed() {
  if (typeof pubComputed === 'function') return pubComputed();
  return typeof STATE !== 'undefined' && !!STATE.computed;
}
function reportsMuniOpen() {
  return typeof PROFILE_STATE !== 'undefined' && !!PROFILE_STATE && !!(typeof profileModel === 'function' && profileModel(PROFILE_STATE.municipality));
}
function reportsClearanceReady() { return typeof CLEARANCE_UI !== 'undefined' && !!CLEARANCE_UI && !!CLEARANCE_UI.result; }
function reportsGo(page) { if (typeof STATE !== 'undefined' && STATE.page !== page && typeof go === 'function') go(page); }
function renderReportsMenu() {
  var menu = document.getElementById('reports-menu'); if (!menu) return;
  var pubFlag = (typeof isPublishedMode === 'function' && isPublishedMode()) ? ' <span class="bgv-flag bgv-flag-navy" style="margin-left:6px">PUBLISHED OFFICIAL</span>' : '';
  menu.innerHTML = '<div class="guide-menu-head">Reports' + pubFlag + ' <span>everything this tool can print or save as PDF</span></div>' +
    REPORTS.map(function (r) {
      var need = r.need();
      return '<button type="button" class="guide-menu-item reports-item' + (need ? ' is-blocked' : '') + '" role="menuitem" data-act="rep-open" data-v="' + attr(r.id) + '">' +
        '<b>' + r.title + '</b><span class="reports-where">' + r.where + '</span>' +
        '<span>' + (need ? '\u26a0 ' + need : r.blurb) + '</span></button>';
    }).join('') +
    '<p class="guide-menu-more">Each one opens a preview first, where you can set the paper and margins, print, save as PDF or email it.</p>';
}
function reportsMenuToggle(open) {
  var menu = document.getElementById('reports-menu'), btn = document.getElementById('btn-reports'); if (!menu || !btn) return;
  var show = open === undefined ? menu.hidden : open;
  if (show) { if (typeof guideMenuToggle === 'function') guideMenuToggle(false); renderReportsMenu(); }
  menu.hidden = !show; btn.setAttribute('aria-expanded', String(show));
  if (show && menu.style && menu.getBoundingClientRect) {
    menu.style.right = ''; menu.style.maxHeight = '';
    var r = menu.getBoundingClientRect();
    if (r.left < 12) menu.style.right = Math.round(r.left - 12) + 'px';
    // Six reports are taller than a short screen, so the menu is capped where it actually starts.
    var room = (window.innerHeight || 0) - r.top - 16;
    if (room > 160 && r.height > room) menu.style.maxHeight = Math.round(room) + 'px';
  }
}
function reportsOpen(id) {
  var r = REPORTS.filter(function (x) { return x.id === id; })[0]; if (!r) return;
  reportsMenuToggle(false);
  // A report that is not ready takes you to the page that makes it ready, rather than doing nothing.
  if (!r.open() && typeof toast === 'function') toast(String(r.need()).replace(/&amp;/g, '&').replace(/<[^>]+>/g, ''));
}
registerActions('reports.js', { owns: ['rep-'], click: function (act, v) { if (act === 'rep-open') reportsOpen(v); } });

// The Reports button and closing the menu by clicking away are not data-act controls.
document.addEventListener('click', function (e) {
  var menu = document.getElementById('reports-menu');
  if (menu && !menu.hidden && !(e.target.closest && e.target.closest('#reports-menu, #btn-reports'))) reportsMenuToggle(false);
  if (e.target.closest && e.target.closest('#btn-reports')) reportsMenuToggle();
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') reportsMenuToggle(false); });
