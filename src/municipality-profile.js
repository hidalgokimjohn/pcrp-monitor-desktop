// ===================================================================
// MUNICIPALITY PROFILE — the page itself: what it draws, and its events.
// ===================================================================

function renderMunicipalityProfile() {
  var body = $('profile-body'); if (!body) return;
  if (!PROFILE_ENTERING) profileCaptureScroll();
  PROFILE_ENTERING = false;
  var model = profileValidate(), context, position;
  if (!model) {
    profileClosePanel(true);
    if (isMunicipalUser()) { body.innerHTML = '<div class="msg info">Choose your municipality in Settings &amp; Setup to open its profile.</div>'; return; }
    context = 'directory|' + PROFILE_STATE.stage; position = PROFILE_SCROLL[context] || { page: 0, side: 0, left: 0, top: 0 };
    body.innerHTML = profileDirectoryHtml(); body.setAttribute('data-profile-context', context);
    bindSearch('profile-dir-search', function (value) { PROFILE_DIR.search = value; renderMunicipalityProfile(); });
    refreshIcons(body); profilePersist(); profileRestoreScroll(body, position); return;
  }
  var brgy = PROFILE_STATE.barangay ? profileBarangayModel(model, PROFILE_STATE.barangay) : null;
  // The activities view always shows a step: default to the first activity with outstanding work.
  if (!brgy && PROFILE_STATE.home === 'sequence' && !PROFILE_STATE.activity) PROFILE_STATE.activity = profileDefaultActivity(model);
  var activity = PROFILE_STATE.activity && model.byCode[PROFILE_STATE.activity];
  context = model.key + '|' + PROFILE_STATE.stage + '|' + (brgy ? 'b:' + brgy.key : PROFILE_STATE.home + '|' + PROFILE_STATE.activity + '|' + PROFILE_STATE.view);
  var sameMunicipality = !brgy && (body.getAttribute('data-profile-context') || '').indexOf(model.key + '|') === 0 && (body.getAttribute('data-profile-context') || '').indexOf('|b:') === -1;
  position = PROFILE_SCROLL[context] || { page: sameMunicipality ? window.scrollY || 0 : 0, side: sameMunicipality && body.querySelector('.pstepper-scroll') ? body.querySelector('.pstepper-scroll').scrollLeft : 0, left: 0, top: 0 };
  var crumbs = '<nav class="profile-breadcrumb" aria-label="Profile breadcrumb">' + (isMunicipalUser() ? '' : profileButton('profile-directory', '← All municipalities') + '<span>/</span>') +
    (brgy ? profileButton('profile-barangay', model.municipality, '') + '<span>/</span><strong>' + esc(brgy.name) + '</strong>' :
      '<strong>' + esc(model.municipality) + '</strong>' + (activity && PROFILE_STATE.home === 'sequence' ? '<span>/</span><span>' + esc(activity.label) + '</span>' : '')) + '</nav>';
  var main = brgy ? profileBarangayHtml(model, brgy) : profileBandHtml(model) + (typeof lostMuniHtml === 'function' ? lostMuniHtml(model) : '') + kpiPageLink('activities', model.key) + profileControlsHtml(model) + (PROFILE_STATE.home === 'movmap' ? profileMovMapHtml(model) : PROFILE_STATE.home === 'cvmap' ? profileCvMapHtml(model) :
    profileStepperHtml(model) + (activity ? '<section class="profile-main" aria-live="polite">' + profileActivityHtml(model, activity) + '</section>' : '<div class="msg info">No activities are configured for this stage.</div>'));
  body.innerHTML = crumbs + main;
  body.setAttribute('data-profile-context', context);
  var current = body.querySelector('.pstep.selected'), scroller = body.querySelector('.pstepper-scroll');
  bindSearch('profile-search', function (value) { profileFilters().search = value; profilePersist(); renderMunicipalityProfile(); });
  bindSearch('profile-map-search', function (value) { profileMapFilters().search = value; renderMunicipalityProfile(); });
  bindSearch('profile-cv-search', function (value) { profileCvFilters().search = value; profilePersist(); renderMunicipalityProfile(); });
  refreshIcons(body); profilePersist();
  if (PROFILE_STATE.panel) profileRenderPanel(); else profileClosePanel(true);
  profileRestoreScroll(body, position);
  if (current && scroller && !PROFILE_SCROLL[context] && !sameMunicipality) scroller.scrollLeft = Math.max(0, current.offsetLeft - scroller.clientWidth / 2 + current.offsetWidth / 2);
}

function profilePanelRow() {
  var model = profileValidate(), selection = PROFILE_STATE.panel;
  return model && selection && profilePanelAllowed(model, selection.row) ? { model: model, row: model.rows[selection.row], selection: selection } : null;
}
function profileClosePanel(keepSelection) {
  var dialog = $('profile-evidence-dialog');
  if (dialog && dialog.open) dialog.close();
  if ($('profile-panel-body')) $('profile-panel-body').innerHTML = '';
  if (!keepSelection) { PROFILE_STATE.panel = null; profilePersist(); }
  if (!keepSelection && PROFILE_PANEL_FOCUS) {
    var target = $(PROFILE_PANEL_FOCUS); if (target) target.focus({ preventScroll: true });
  }
}
function profileRenderPanel() {
  var context = profilePanelRow(), dialog = $('profile-evidence-dialog'), body = $('profile-panel-body');
  if (!context || !dialog || !body || STATE.page !== 'profile') { profileClosePanel(true); return; }
  var row = context.row, model = context.model, selection = context.selection;
  var scroll = body.scrollTop, focused = dialog.contains(document.activeElement) ? document.activeElement.id : '';
  var group = row.group, editor = '';
  if (selection.kind === 'movs' && group) {
    if (model.published) {
      var list = (group.requirements || []).map(function (req) {
        var isSel = req.id === selection.requirement;
        var st = req.status || 'Pending activity';
        var cls = st === 'Submitted' ? 'good' : st === 'Lacking' ? 'bad' : 'idle';
        var glyph = st === 'Submitted' ? '✓ ' : st === 'Lacking' ? '✗ ' : st === 'Not applicable' ? '– ' : '○ ';
        return '<li style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid var(--border-subtle);' + (isSel ? 'background:var(--bg-soft);padding-inline:8px;' : '') + '">' +
          '<span><strong>' + esc(req.name) + '</strong></span>' +
          '<span class="pill ' + cls + '">' + glyph + esc(st) + '</span></li>';
      }).join('');
      editor = '<div class="msg info" style="margin-bottom:12px">Published official MOV summary: attachment file paths remain offline on local PCs.</div>' +
        '<ul style="list-style:none;margin:0;padding:0">' + (list || '<li class="muted">No MOV requirements configured for this activity.</li>') + '</ul>';
    } else {
      if (!group.requirements.some(function (r) { return r.id === selection.requirement; })) selection.requirement = '';
      MOV_UI.municipality = model.key; MOV_UI.requirement = selection.requirement;
      editor = movRenderGroup(model.mov, group);
    }
  } else if (selection.kind === 'cv') {
    editor = profileCvPanelHtml(model, row);
  } else editor = profileAttendanceHtml(model, row) + (group ? profileButton('profile-panel-movs', 'Inspect MOV checklist →') : '<p class="muted">MOV requirements are not configured for this stage.</p>');
  body.innerHTML = '<header class="profile-panel-head"><div><span class="eyebrow">' + esc(model.municipality + ' · ' + model.province) + '</span><h2 id="profile-panel-title">' + esc(row.name) + '</h2><p>' + esc(model.byCode[row.code].label) + '</p></div><button type="button" class="btn ghost icon-btn" data-act="profile-panel-close" aria-label="Close evidence panel">' + icon('x') + '</button></header>' +
    '<div class="profile-panel-content">' + (selection.kind === 'movs' ? '' : profileScopeNote(row)) + editor + '</div>';
  if (!dialog.open) dialog.showModal();
  body.scrollTop = scroll;
  if (focused && $(focused)) $(focused).focus({ preventScroll: true });
  refreshIcons(body);
}
function profileSelectActivity(code) {
  var model = profileValidate(), act = model && model.byCode[code];
  if (code && (!act || act.stage !== PROFILE_STATE.stage)) return;
  profileClosePanel(false); PROFILE_STATE.activity = code || ''; PROFILE_STATE.view = 'status'; if (code) PROFILE_STATE.home = 'sequence'; PROFILE_STATE.barangay = '';
  profilePersist(); renderMunicipalityProfile();
  var title = $('profile-body').querySelector('.profile-main-title h2'); if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
}
function profileOpenHealth() {
  var model = profileValidate(), act = model && model.byCode[PROFILE_STATE.activity]; if (!model || !act) return;
  S.healthScope = 'm:' + model.key; S.healthView = 'check'; S.healthSearch = act.code; S.healthOpen = {};
  go('health');
}
function profileAlert(kind) {
  var model = profileValidate(); if (!model) return;
  var acts = profileStageActivities(model).concat(PROFILE_STATE.stage === 1 ? [model.byCode.APPRAISAL] : []);
  var found = acts.filter(function (a) { return a.rows.some(function (r) { return kind === 'attendance' ? r.attendanceBacklog : r.group && r.group.lacking; }); })[0];
  if (!found) return;
  profileSelectActivity(found.code);
  PROFILE_STATE.filters[found.code] = profileDefaults();
  var f = profileFilters();
  // Attendance backlog is its own filter, distinct from simply zero attendance.
  profileApplyQuick(f, kind === 'attendance' ? 'backlog' : 'movdue');
  profilePersist(); renderMunicipalityProfile();
}
function profileAddReturnLink(page) {
  var ids = { health: 'he-body', volunteers: 'vol-body', mrest: 'mrt-body' }, body = $(ids[page]);
  if (!body || !PROFILE_STATE.returnLink || !profileModel(PROFILE_STATE.municipality)) return;
  if (!body.querySelector('.profile-return-link')) body.insertAdjacentHTML('afterbegin', '<div class="msg info profile-return-link">' + profileButton('profile-return', '← Return to ' + PROFILE_STATE.municipality.split('|')[1] + ' profile') + '</div>');
}
// The pages a profile can send you to, which then offer the way back. Each of
// them calls afterPageRender() at the end of its own render, so the link is
// re-added when the page re-renders itself too (the Health page does that from
// a dozen of its own controls). This used to reassign window.renderHealth and
// friends; reaching through the global object to wrap another module's function
// is what a bundler cannot follow.
var PROFILE_RETURN_PAGES = ['health', 'volunteers', 'mrest'];
onAfterPageRender(function (page) {
  if (page === 'status') {
    if ($('profile-nav-label')) $('profile-nav-label').textContent = isMunicipalUser() ? 'My Municipality' : 'Municipality Profile';
    return;
  }
  if (PROFILE_RETURN_PAGES.indexOf(page) !== -1) profileAddReturnLink(page);
});
registerActions('municipality-profile.js', {
  owns: ['profile-'],
  click: profileClickAction,
  change: profileChangeAction
});
registerPage('profile', { owner: 'municipality-profile.js', render: function () { renderMunicipalityProfile(); } });

function profileClickAction(action, value, button, event) {
  value = value || '';
  try {
    if (action === 'profile-activity') profileSelectActivity(value);
    else if (action === 'profile-view') { PROFILE_STATE.view = value === 'checklist' ? 'checklist' : 'status'; profilePersist(); renderMunicipalityProfile(); }
    else if (action === 'profile-cell') {
      var model = profileValidate(), row = model && model.rows[button.getAttribute('data-row')];
      if (!row || !profilePanelAllowed(model, row.key)) return;
      PROFILE_PANEL_FOCUS = button.id; var req = button.getAttribute('data-requirement') || '', kind = button.getAttribute('data-kind') || (req ? 'movs' : 'attendance');
      PROFILE_STATE.panel = { row: row.key, requirement: req, kind: kind };
      profilePersist(); profileRenderPanel();
    } else if (action === 'profile-panel-close') profileClosePanel(false);
    else if (action === 'profile-panel-movs' || action === 'profile-panel-attendance') { if (PROFILE_STATE.panel) { PROFILE_STATE.panel.kind = action === 'profile-panel-movs' ? 'movs' : 'attendance'; profileRenderPanel(); profilePersist(); } }
    else if (action === 'profile-alert') profileAlert(value);
    else if (action === 'profile-export') {
      var model = profileValidate(), act = model && model.byCode[PROFILE_STATE.activity]; if (!act) return;
      downloadCsv('PCRP_' + model.municipality.replace(/[^a-z0-9]+/gi, '_') + '_' + act.code + '_' + PROFILE_STATE.view + '.csv', csvOf(profileExportRows(model, act, profileFilters(), PROFILE_STATE.view)));
    } else if (action === 'profile-dqa') profileOpenHealth();
    else if (action === 'profile-return') { PROFILE_STATE.returnLink = false; go('profile'); }
    else if (action === 'profile-open-muni') { if (openMunicipalityProfile(value) && STATE.page === 'profile') window.scrollTo(0, 0); }
    else if (action === 'profile-directory') {
      if (isMunicipalUser()) return;
      profileClosePanel(false); PROFILE_STATE.municipality = ''; PROFILE_STATE.barangay = ''; PROFILE_STATE.activity = ''; PROFILE_STATE.filters = {};
      profilePersist(); renderMunicipalityProfile();
    } else if (action === 'profile-home') {
      profileClosePanel(false); PROFILE_STATE.home = value === 'movmap' || value === 'cvmap' ? value : 'sequence'; PROFILE_STATE.barangay = ''; if (PROFILE_STATE.home !== 'sequence') PROFILE_STATE.activity = '';
      profilePersist(); renderMunicipalityProfile();
      var activeTab = $('profile-tab-' + PROFILE_STATE.home); if (activeTab && button.getAttribute('role') === 'tab') activeTab.focus({ preventScroll: true });
    } else if (action === 'profile-barangay') {
      profileClosePanel(false); PROFILE_STATE.barangay = value; profilePersist(); renderMunicipalityProfile();
      if (value) window.scrollTo(0, 0);
    } else if (action === 'profile-print') profilePrintReport();
    else if (action === 'profile-go') { if (!isMunicipalUser()) { STATE.muni = PROFILE_STATE.municipality; if (value === 'mrest' && typeof MRT_STATE !== 'undefined') MRT_STATE.muni = PROFILE_STATE.municipality; } go(value); }
    else if (action === 'profile-cv-cell') { profileClosePanel(false); profileOpenVolunteers(value, button.getAttribute('data-body') || '', button.getAttribute('data-position') || ''); }
    else if (action === 'profile-cv-export') {
      var cvModel = profileValidate(); if (!cvModel) return;
      downloadCsv('PCRP_' + cvModel.municipality.replace(/[^a-z0-9]+/gi, '_') + '_Stage' + PROFILE_STATE.stage + '_Community_Volunteer_checklist.csv', csvOf(profileCvExportRows(cvModel)));
    }
    else if (action === 'profile-quick') { profileApplyQuick(profileFilters(), value); profilePersist(); renderMunicipalityProfile(); }
    else if (action === 'profile-dir-view') {
      profileDirLoadView(); PROFILE_DIR.view = ['list', 'swimlane'].indexOf(value) !== -1 ? value : 'matrix'; PROFILE_DIR.animate = true; profileDirSaveView(); renderMunicipalityProfile();
      var dirTab = $('profile-dir-tab-' + PROFILE_DIR.view); if (dirTab && button.getAttribute('role') === 'tab') dirTab.focus({ preventScroll: true });
    }
    else if (action === 'profile-race-order') { profileDirLoadView(); PROFILE_DIR.order = value === 'province' ? 'province' : 'rank'; PROFILE_DIR.animate = true; profileDirSaveView(); renderMunicipalityProfile(); }
    else if (action === 'profile-race-scope') { profileDirLoadView(); PROFILE_DIR.scope = value === 'stage' ? 'stage' : 'all'; PROFILE_DIR.animate = true; profileDirSaveView(); renderMunicipalityProfile(); }
    else if (action === 'profile-race-focus') {
      var raceLane = Array.prototype.filter.call(document.querySelectorAll('.psw-lane, .pdm-table tr[data-key]'), function (lane) { return lane.getAttribute('data-key') === value; })[0];
      if (!raceLane) openMunicipalityProfile(value);
      else {
        raceLane.scrollIntoView({ block: 'center', behavior: 'smooth' }); raceLane.classList.add('psw-flash');
        setTimeout(function () { raceLane.classList.remove('psw-flash'); }, 2600);
        var laneButton = raceLane.querySelector('.psw-name button, .pdm-name button'); if (laneButton) laneButton.focus({ preventScroll: true });
      }
    }
    else if (action === 'profile-race-replay') { PROFILE_DIR.animate = true; renderMunicipalityProfile(); }
    else if (action === 'profile-dir-matrix-show') { profileDirLoadView(); PROFILE_DIR.mshow = value === 'behind' ? 'behind' : 'all'; profileDirSaveView(); renderMunicipalityProfile(); }
    else if (action === 'profile-dir-matrix-sort') { profileDirLoadView(); PROFILE_DIR.msort = profileDirMatrixOrder(value); profileDirSaveView(); renderMunicipalityProfile(); }
    else if (action === 'profile-dir-format') { profileDirLoadView(); PROFILE_DIR.format = value === 'pct' ? 'pct' : 'frac'; profileDirSaveView(); renderMunicipalityProfile(); }
    else if (action === 'profile-dir-cell') openMunicipalityProfile(value, button.getAttribute('data-code') || '');
    else if (action === 'profile-dir-matrix-print') profileDirMatrixPrint();
    else if (action === 'profile-dir-matrix-export') downloadCsv('PCRP_Stage' + PROFILE_STATE.stage + '_Municipal_Activity_MOV_checklist.csv', csvOf(profileDirMatrixExportRows()));
    else if (action === 'profile-dir-sort') { PROFILE_DIR.dir = PROFILE_DIR.sort === value ? -PROFILE_DIR.dir : (['name', 'province'].indexOf(value) === -1 ? -1 : 1); PROFILE_DIR.sort = value; renderMunicipalityProfile(); }
    else if (action === 'profile-map-export') {
      var exportModel = profileValidate(); if (!exportModel) return;
      downloadCsv('PCRP_' + exportModel.municipality.replace(/[^a-z0-9]+/gi, '_') + '_Stage' + PROFILE_STATE.stage + '_Activity_MOV_checklist.csv', csvOf(profileMapExportRows(exportModel)));
    }
  } catch (error) { toast(error.message); console.error(error); }
}

function profileChangeAction(action, value, el, event) {
  if (action === 'profile-municipality') openMunicipalityProfile(el.value);
  else if (action === 'profile-barangay-select') { profileClosePanel(false); PROFILE_STATE.barangay = el.value; profilePersist(); renderMunicipalityProfile(); }
}
// Profile view tabs: arrow keys, Home and End move between tabs and open them.
document.addEventListener('keydown', function (event) {
  var tab = event.target.closest && event.target.closest('.profile-home-tabs [role="tab"]'); if (!tab) return;
  var tabs = Array.prototype.slice.call(tab.parentNode.querySelectorAll('[role="tab"]')), at = tabs.indexOf(tab);
  var next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  tabs[(next + tabs.length) % tabs.length].click();
});
// The profile's filter selects key on their own data-profile-* attributes rather
// than data-act, so they are not the dispatcher's business; the two that do use
// data-act moved to profileChangeAction above.
document.addEventListener('change', function (event) {
  var field = event.target.getAttribute('data-profile-filter');
  if (field && Object.prototype.hasOwnProperty.call(profileDefaults(), field)) { profileFilters()[field] = event.target.value; profilePersist(); renderMunicipalityProfile(); }
  else if (event.target.getAttribute('data-profile-cv-filter')) { profileCvFilters()[event.target.getAttribute('data-profile-cv-filter')] = event.target.value; profilePersist(); renderMunicipalityProfile(); }
  else if (event.target.getAttribute('data-profile-map-filter')) { profileMapFilters()[event.target.getAttribute('data-profile-map-filter')] = event.target.value; renderMunicipalityProfile(); }
});
var profileDialog = $('profile-evidence-dialog');
if (profileDialog) {
  profileDialog.addEventListener('cancel', function (event) { event.preventDefault(); profileClosePanel(false); });
  profileDialog.addEventListener('click', function (event) { if (event.target === profileDialog) { var r = profileDialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right) profileClosePanel(false); } });
}
