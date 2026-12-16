// ===================================================================
// IMPORT — taking KCIS exports in and telling the user what landed.
// ===================================================================

// ---- import --------------------------------------------------------------

function setProgress(msg) {
  var el = $('import-progress');
  el.hidden = !msg;
  el.innerHTML = msg ? '<span class="spin"></span> ' + esc(msg) : '';
}

function acceptTable(item) {
  var info = KIND_INFO[item.kind];
  if (item.missing.length) {
    IMPORT_ERRORS.push({ file: item.file, error: info.label + ' is missing required columns: ' + item.missing.join(', ') + '. Nothing was loaded from it.' });
    return;
  }
  if (item.kind === 'baseline' || item.kind === 'activities') {
    var p = prefs();
    p[item.kind] = { file: item.file, at: new Date().toISOString(), table: item.table };
    if (item.kind === 'activities') delete p.field;   // the workbook's own field conduct
    savePrefs(p);
    loadReferenceTables();
    if (item.kind === 'activities') TABS.Activities = item.table;
    if (item.kind === 'baseline') TABS.Baseline = item.table;
  } else {
    if (item.kind === 'activityTracker') {
      validateTrackerTable(item.table);
      delete TABS.Raw_Participants; delete TABS.Raw_HH_Participation;
      delete LOADED.participants; delete LOADED.households;
    }
    // The SFM Masterlist feeds its own page only: no other index depends on it.
    if (item.kind === 'sfm') { sfmValidateTable(item.table); TABS.Raw_SFM = item.table; SFM_CACHE = null; LOADED.sfm = { file: item.file, sheet: item.sheet, rows: item.table.rows.length }; return; }
    TABS[info.sheet] = item.table;
    PEOPLE = null; VERIFY.cache = null;
    if (typeof MOV_CACHE !== 'undefined') MOV_CACHE = null;
    savedNewExports(item.kind);
  }
  LOADED[item.kind] = { file: item.file, sheet: item.sheet, rows: item.table.rows.length };
}

function handleFiles(fileList) {
  var files = Array.prototype.slice.call(fileList || []);
  if (!files.length) return;
  IMPORT_ERRORS = IMPORT_ERRORS.filter(function (e) { return !files.some(function (f) { return f.name === e.file; }); });
  // A saved .pcrp file is the whole session: open it on its own.
  var save = files.filter(function (f) { return /.pcrp$/i.test(f.name); })[0];
  if (save) {
    setProgress('Opening ' + save.name + '…');
    savedFromFile(save).catch(function (e) { setProgress(''); IMPORT_ERRORS.push({ file: save.name, error: e.message }); renderImport(); });
    return;
  }
  var kinds = {};
  files.reduce(function (pr, f) {
    return pr.then(function () {
      setProgress('Reading ' + f.name + '…');
      return readDataFile(f, setProgress).then(function (found) { found.forEach(function (item) { acceptTable(item); kinds[item.kind] = true; }); })
        .catch(function (e) { IMPORT_ERRORS.push({ file: f.name, error: e.message }); });
    });
  }, Promise.resolve()).then(function () {
    setProgress('');
    renderImport(); renderStatus(); updateTabBadges();
    if (typeof savedSaveCurrent === 'function') savedSaveCurrent();
    // Only the SFM Masterlist was dropped: nothing to recompute, open its page.
    if (kinds.sfm && Object.keys(kinds).length === 1) {
      if (typeof isPublishedMode === 'function' && isPublishedMode() && typeof syncSetMode === 'function') syncSetMode('local', { silent: true });
      setTabsEnabled(true);
      toast('SFM Masterlist loaded: ' + n(LOADED.sfm.rows) + ' entries.');
      go('sfm');
    } else if (LOADED.activityTracker) {
      if (typeof isPublishedMode === 'function' && isPublishedMode() && typeof syncSetMode === 'function') syncSetMode('local', { silent: true });
      computeAndShow(STATE.computed ? null : 'profile');
    } else {
      setTabsEnabled(true);
    }
  });
}

function computeAndShow(thenPage) {
  if (!LOADED.activityTracker) { toast('Load the Activity Tracker first.'); return; }
  if (thenPage && typeof isPublishedMode === 'function' && isPublishedMode() && typeof syncSetMode === 'function') {
    syncSetMode('local', { silent: true });
  }
  setProgress('Computing the findings… (a few seconds for a full regional export)');
  setTimeout(function () {
    try {
      var t0 = Date.now();
      computeAll(prefs().evalDate || '');
      PEOPLE = null;                    // the People index is rebuilt on first use
      S.overview = apiOverview('');
      S.matrix = apiMatrix();
      S.healthOpen = null;
      STATE.computed = true; STATE.computedAt = new Date(); STATE.ms = Date.now() - t0;
      applyHomeScope();
      setProgress('');
      setTabsEnabled(true);
      renderStatus();
      renderImport();   // shows how much of the chosen municipality the export covers
      updateTabBadges();
      if (thenPage) go(thenPage); else renderPage();
      savedAfterCompute();
      if (typeof lostRecordPull === 'function') lostRecordPull();   // keep this pull's items, to show what a later export lost
      var cov = homeCoverage();
      toast(cov && !cov.encoded
        ? 'Findings ready, but the export has no records for ' + homeLabel() + '. Check the file.'
        : 'Findings ready' + (homeLabel() ? ' for ' + homeLabel() : '. Choose your role and municipality in step 1 to see them') + ' (' + (STATE.ms / 1000).toFixed(1) + ' s).');
    } catch (e) {
      setProgress('');
      IMPORT_ERRORS.push({ file: 'Computation', error: e.message });
      renderImport();
      console.error(e);
    }
  }, 30);
}

function renderImport() {
  renderHome();
  renderSavedBar();
  var kinds = [
    { k: 'activityTracker', ico: 'calendar-check', desc: 'Activity attendance summaries and household participation counts in one file.' },
    { k: 'movs', ico: 'files', desc: 'Assessed separately from attendance: uploaded MOV attachment records from KCIS.' },
    { k: 'baParticipation', ico: 'home', desc: 'Barangay assemblies: attendance (individual counts) and household participation. Without it, assemblies use the Activity Tracker.' },
    { k: 'volunteers', ico: 'list-checks', desc: 'Needed for 1st BA BResT / SFMSC and the Stage 2 committees. Also gives MResT members when the MResT Profile is not loaded.' },
    { k: 'mrest', ico: 'shield', desc: 'KCIS MResT Profile report: the members of each MResT with their office, for the MResT page and composition checks.' },
    { k: 'sfm', ico: 'message-square', desc: 'Stakeholders Feedback Mechanism Masterlist: grievances and PINCOs, for the SFM page.' }
  ];
  var p = prefs();
  var cards = kinds.map(function (item) {
    var k = item.k, l = LOADED[k], info = KIND_INFO[k];
    return '<div class="slot-card' + (l ? ' loaded' : '') + '">' +
      '<div class="slot-head">' +
        '<div class="slot-title">' + icon(item.ico) + ' <span>' + esc(info.label) + '</span></div>' +
        '<span class="status-chip ' + (l ? 'ok' : (k === 'activityTracker' ? 'off' : '')) + '">' + (l ? '✓ Loaded' : ((k === 'activityTracker' || k === 'movs') ? 'Required' : 'Optional')) + '</span>' +
      '</div>' +
      '<div class="slot-meta">' + (l
        ? esc(l.file) + (l.sheet && l.sheet !== 'Sheet1' ? ' · sheet ' + esc(l.sheet) : '') + ' · <strong>' + n(l.rows) + ' rows</strong>'
        : esc(item.desc)) + '</div>' +
    '</div>';
  });
  var refs = '<div class="import-item">' +
    '<span class="status-chip ok">✓ ' + (p.baseline ? 'Custom loaded' : 'Built-in') + '</span>' +
    '<div><div class="what">Baseline (monitored barangays)</div><div class="where">' +
    (p.baseline ? esc(p.baseline.file) : 'From ' + esc(BUILT_IN.source)) + ' · configurable in <a class="link" href="#sec-baseline" data-target="sec-baseline">Baseline Masterlist below</a></div></div><span></span></div>';
  var errs = IMPORT_ERRORS.map(function (e) {
    return '<div class="msg bad" style="margin-top:10px;margin-bottom:0">' + icon('alert-triangle') + ' <div><strong>' + esc(e.file) + '</strong>: ' + esc(e.error) + '</div></div>';
  });
  var cov = homeCoverage();
  var covLine = cov ? '<div class="msg ' + (cov.encoded ? 'ok' : 'warn') + '" style="margin-top:10px;margin-bottom:0">' +
    icon(cov.encoded ? 'check-circle-2' : 'alert-triangle') + ' <div>' + (cov.encoded
    ? '<strong>' + esc(homeLabel()) + '</strong>: ' + n(cov.encoded) + ' of ' + n(cov.barangays) + ' monitored barangays have records in this export.'
    : 'This export has <strong>no records for ' + esc(homeLabel()) + '</strong>. Is it the right file, and is your municipality set correctly?') + '</div></div>' : '';
  var pullLine = LOADED.activityTracker ? '<div class="toolbar-row" style="margin-top:12px;margin-bottom:0">' +
    '<label class="field"><span>KCIS pull date of these exports</span><input type="date" data-act="im-evaldate" value="' + attr(p.evalDate || today()) + '"></label>' +
    '<span class="tiny" style="flex:1 1 240px">The day the exports were pulled from KCIS. Set it whenever you drop a newer pull: the 3-day attendance window and the Fix list (new, still open, resolved) go by this date.</span></div>' : '';
  var officialShortcut = (typeof SYNC_STATE !== 'undefined' && SYNC_STATE.configured && !Object.keys(LOADED).length)
    ? '<div class="bgv-notice" style="margin-top:12px">' +
        '<span class="bgv-eyebrow bgv-eyebrow-navy">Published Official Reports</span>' +
        '<p class="bgv-notice-title">Viewing official monitoring without uploading local files?</p>' +
        '<p>Managers and viewers can browse and print verified Caraga municipal checklists, KPIs, MResT composition, and SFM reports directly from the cloud database.</p>' +
        '<div class="row-actions" style="margin-top:10px">' +
          '<button type="button" class="bgv-btn bgv-btn-solid" data-act="pub-mode" data-v="published">Open Published Official Reports →</button>' +
        '</div>' +
      '</div>'
    : '';
  $('import-list').innerHTML = '<div class="import-grid">' + cards.join('') + '</div>' + refs + errs.join('') + covLine + pullLine + officialShortcut;
  var btnCompute = $('btn-compute');
  if (btnCompute) {
    btnCompute.disabled = !LOADED.activityTracker;
    btnCompute.innerHTML = icon('layout-dashboard') + ' <span>' + (STATE.computed ? 'Recompute findings' : 'Show findings') + '</span>';
  }
  var btnComputeSide = $('btn-compute-side');
  if (btnComputeSide) {
    btnComputeSide.disabled = !LOADED.activityTracker;
    btnComputeSide.innerHTML = icon('layout-dashboard') + ' <span>' + (STATE.computed ? 'Recompute findings' : 'Show findings') + '</span>';
  }
}

function renderStatus() {
  if (typeof afterPageRender === 'function') afterPageRender('status');
}
