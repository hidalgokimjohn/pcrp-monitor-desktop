// ===================================================================
// SETTINGS — the Settings & Setup page: scope, evaluation date, field
// conduct, the PIN lock and the update feed.
// ===================================================================

// ---- settings ----------------------------------------------------------------

function renderSettings() {
  renderImport();

  var p = prefs(), bs = baselineSummary();
  var acts = readActivities();

  // 1. Baseline Reference Masterlist
  var baseEl = $('st-baseline-container');
  if (baseEl) {
    baseEl.innerHTML =
      '<div class="card">' +
        '<div class="card-head" style="margin-bottom:8px">' +
          '<div>' +
            '<h2>Baseline Reference Masterlist</h2>' +
            '<div class="muted">Official masterlist of monitored municipalities and barangays.</div>' +
          '</div>' +
          '<span class="pill good">' + icon('database') + ' Reference Masterlist</span>' +
        '</div>' +
        '<p class="muted">' + (p.baseline ? 'Loaded from <strong>' + esc(p.baseline.file) + '</strong> on ' + esc(new Date(p.baseline.at).toLocaleString()) + '.'
          : 'Built in from <strong>' + esc(BUILT_IN.source) + '</strong> (built ' + esc(new Date(BUILT_IN.builtAt).toLocaleDateString()) + ').') +
        ' ' + n(bs.rows) + ' barangays listed; ' + n(bs.brgys) + ' monitored in ' + n(bs.munis) + ' municipalities.</p>' +
        '<div class="row-actions" style="margin-top:12px">' +
          '<label class="btn ghost">' + icon('upload-cloud') + ' <span>Load a newer baseline…</span><input type="file" id="st-baseline" accept=".xlsx,.csv" hidden></label>' +
          (p.baseline ? '<button class="btn ghost" data-act="baseline-reset">' + icon('rotate-ccw') + ' <span>Use built-in baseline</span></button>' : '') +
        '</div>' +
        '<p class="tiny" style="margin-top:8px">A Baseline file needs Province, Municipality, and Barangay columns (PSGC codes and Monitored are used when present). The monitor workbook works too.</p>' +
      '</div>';

    var bf = $('st-baseline');
    if (bf) bf.addEventListener('change', function () {
      var f = bf.files[0]; if (!f) return;
      readDataFile(f).then(function (found) {
        var b = found.filter(function (x) { return x.kind === 'baseline'; })[0];
        if (!b) throw new Error(f.name + ' has no Baseline (Province, Municipality, Barangay) table.');
        acceptTable(b);
        toast('Baseline loaded: ' + n(b.table.rows.length) + ' barangays.');
        afterSettingsChange();
      }).catch(function (e) { toast(e.message); });
    });
  }

  // 2. Field Conduct Rules
  var condEl = $('st-conduct-container');
  if (condEl) {
    var q = normSearch(STATE.settingsSearch || '');
    var filteredActs = acts.filter(function (a) {
      if (!q) return true;
      return normSearch(a.seq + ' ' + a.code + ' ' + a.label + ' Stage ' + a.stage + ' ' + a.field).indexOf(q) !== -1;
    });
    var curCol = (STATE.settingsSort && STATE.settingsSort.col) || 'seq';
    var curDir = (STATE.settingsSort && STATE.settingsSort.dir) || 'asc';
    var stExtractors = {
      seq: function (a) { return actSeqNum(a.seq); },
      activity: function (a) { return a.label; },
      stage: function (a) { return a.stage || 1; },
      field: function (a) { return a.field; }
    };
    var sortedActs = tblSort(filteredActs, curCol, curDir, stExtractors);
    var th = function (col, label, num) {
      return sortTh({ col: col, curCol: curCol, dir: curDir, label: label, num: num, act: 'st-sort' });
    };
    var actRows = sortedActs.map(function (a) {
      return '<tr><td class="num">' + esc(a.seq) + '</td><td><strong>' + esc(a.label) + '</strong></td><td>Stage ' + esc(a.stage) + '</td><td><select data-act="field" data-v="' + attr(a.code) + '">' +
        FIELD_VALUES.map(function (f) { return '<option' + (a.field === f ? ' selected' : '') + '>' + f + '</option>'; }).join('') + '</select></td></tr>';
    }).join('');

    condEl.innerHTML =
      '<div class="card">' +
        '<div class="card-head" style="margin-bottom:8px">' +
          '<div>' +
            '<h2>Field Conduct Rules per Activity</h2>' +
            '<div class="muted">A record not in KCIS counts as lacking only when its activity is marked <strong>Completed</strong> in the field. ' +
              (p.activities ? 'Taken from <strong>' + esc(p.activities.file) + '</strong>.' : 'Starts from built-in monitor settings.') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="toolbar-row" style="margin-top:10px;margin-bottom:12px"><div class="filters" style="margin:0;flex:1">' +
          '<label class="field" style="flex:1"><span>Filter activities</span><input type="search" id="st-act-search" value="' + attr(STATE.settingsSearch) + '" placeholder="Search sequence, activity name, stage, field conduct…"></label>' +
          (STATE.settingsSearch ? '<button type="button" class="btn ghost btn-sm" data-act="st-reset">' + icon('rotate-ccw') + ' <span>Reset</span></button>' : '') +
        '</div><span class="tiny">Showing <strong>' + n(sortedActs.length) + '</strong> of <strong>' + n(acts.length) + '</strong> activities</span></div>' +
        '<div class="table-wrap"><table class="grid"><thead><tr>' +
          th('seq', 'Seq', true) +
          th('activity', 'Activity') +
          th('stage', 'Stage') +
          th('field', 'Field conduct') +
        '</tr></thead><tbody>' + (actRows || '<tr><td colspan="4" class="empty-state">No activity matches your search.</td></tr>') + '</tbody></table></div>' +
      '</div>';

    bindSearch('st-act-search', function (v) { STATE.settingsSearch = v; renderSettings(); });
  }

  // 2b. CRIP activity map
  var cripEl = $('st-crip-container');
  if (cripEl) cripEl.innerHTML = cripMapHtml(acts);

  // 3. KCIS Pull Date
  var pullEl = $('st-pulldate-container');
  if (pullEl) {
    pullEl.innerHTML =
      '<div class="card">' +
        '<div class="card-head" style="margin-bottom:8px">' +
          '<div>' +
            '<h2>KCIS Pull Date</h2>' +
            '<div class="muted">The date the exports were pulled from KCIS. A record with zero reported participants counts as lacking from the 3rd day after the activity, judged on this date.</div>' +
          '</div>' +
          '<span class="pill neutral">' + icon('calendar') + ' ' + esc(p.evalDate || today()) + '</span>' +
        '</div>' +
        '<div class="filters" style="margin-top:12px">' +
          '<label class="field"><span>Pull date</span><input type="date" id="st-evaldate" value="' + attr(p.evalDate || '') + '"></label>' +
          '<button class="btn ghost" data-act="evaldate-clear">Use today</button>' +
        '</div>' +
      '</div>';

    var ed = $('st-evaldate');
    if (ed) ed.addEventListener('change', function () { var q = prefs(); q.evalDate = ed.value || ''; delete q.evalDateFromSave; savePrefs(q); afterSettingsChange(); });
  }

  // 4. App Version & Semi-Offline Updates
  var updEl = $('st-updates-container');
  if (updEl) {
    var isOnline = typeof navigator !== 'undefined' && navigator.onLine;
    var notesBox = '';
    if (UPDATE_STATE.result && UPDATE_STATE.result.updateAvailable && UPDATE_STATE.result.remote) {
      var rem = UPDATE_STATE.result.remote;
      if (rem.notes && rem.notes.length) {
        notesBox = '<div class="update-notes-box"><div class="update-notes-title">What\'s New in v' + esc(rem.version) + ':</div><ul class="update-notes-list">' +
          rem.notes.map(function (note) { return '<li>' + esc(note) + '</li>'; }).join('') +
        '</ul></div>';
      }
    }
    updEl.innerHTML =
      '<div class="card update-settings-card">' +
        '<div class="card-head" style="margin-bottom:8px">' +
          '<div>' +
            '<h2>App Version &amp; Semi-Offline Updates</h2>' +
            '<div class="muted">Runs 100% offline in field barangays. Connect to Wi-Fi or mobile hotspot when in town to check or download updates.</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:8px">' +
            '<span class="pill ' + (isOnline ? 'good' : 'idle') + '" id="net-status-badge">' +
              '<span class="status-dot" style="background:' + (isOnline ? '#16a34a' : 'var(--idle-text)') + '"></span> ' +
              (isOnline ? 'Online' : 'Offline (Field Mode)') +
            '</span>' +
            '<span class="pill neutral">Installed: v' + APP_VERSION + '</span>' +
          '</div>' +
        '</div>' +

        (UPDATE_STATE.checking ? '<div class="msg info" style="margin:10px 0 0"><span class="spin"></span> <strong>Checking for updates…</strong> Connecting to update server.</div>' : '') +
        (UPDATE_STATE.error ? '<div class="msg warn" style="margin:10px 0 0">' + icon('alert-triangle') + ' <div>' + esc(UPDATE_STATE.error) + '</div></div>' : '') +

        (UPDATE_STATE.result && UPDATE_STATE.result.updateAvailable ? (
          '<div class="update-banner-card">' +
            '<div class="update-banner-head">' +
              '<div class="update-banner-title">' +
                '<span class="pill good" style="font-weight:800;font-size:10px;letter-spacing:0.04em">NEW VERSION AVAILABLE</span>' +
                '<h3 style="margin:6px 0 2px;font-size:16px">' + esc(UPDATE_STATE.result.remote.title || ('v' + UPDATE_STATE.result.remote.version)) + '</h3>' +
                '<div class="tiny muted">Released on ' + esc(UPDATE_STATE.result.remote.releaseDate || 'recently') + (UPDATE_STATE.result.remote.fileSize ? ' · ' + esc(UPDATE_STATE.result.remote.fileSize) : '') + '</div>' +
              '</div>' +
              '<div class="row-actions" style="margin:0">' +
                '<button type="button" class="btn primary" data-act="update-download"' + (UPDATE_STATE.downloading ? ' disabled' : '') + '>' +
                  (UPDATE_STATE.downloading ? '<span class="spin"></span>' : icon('download')) +
                  ' <span>' + (UPDATE_STATE.downloading ? esc(UPDATE_STATE.downloadProgress) : 'Download Update (.html)') + '</span>' +
                '</button>' +
                (UPDATE_STATE.result.remote.releaseUrl ? '<a href="' + attr(UPDATE_STATE.result.remote.releaseUrl) + '" target="_blank" rel="noopener noreferrer" class="btn ghost btn-sm">' + icon('external-link') + ' <span>Release Page</span></a>' : '') +
              '</div>' +
            '</div>' +
            notesBox +
            '<div class="update-banner-tip">' +
              icon('info') +
              '<span><strong>Seamless local data transfer:</strong> All your municipal scopes, verification tags, and saved sessions in IndexedDB are automatically kept when opening the new file on this PC.</span>' +
            '</div>' +
          '</div>'
        ) : (UPDATE_STATE.result && !UPDATE_STATE.result.updateAvailable ? (
          '<div class="msg ok" style="margin:10px 0 0">' + icon('check-circle-2') + ' <div><strong>Your app is up to date!</strong> Version v' + APP_VERSION + ' is the latest release.</div></div>'
        ) : '')) +

        '<div class="row-actions" style="margin-top:14px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px">' +
          '<div style="display:flex;align-items:center;gap:8px">' +
            '<button type="button" class="btn ' + (UPDATE_STATE.result && UPDATE_STATE.result.updateAvailable ? 'ghost' : 'primary') + '" data-act="update-check"' + (UPDATE_STATE.checking ? ' disabled' : '') + '>' +
              (UPDATE_STATE.checking ? '<span class="spin"></span>' : icon('rotate-ccw')) +
              ' <span>' + (UPDATE_STATE.checking ? 'Checking…' : 'Check for updates now') + '</span>' +
            '</button>' +
            '<button type="button" class="btn ghost btn-sm" data-act="update-feed-toggle">' + icon('settings') + ' <span>Feed Server</span></button>' +
          '</div>' +
          '<div class="tiny muted">' +
            (p.lastUpdateCheck ? 'Last checked: ' + new Date(p.lastUpdateCheck).toLocaleString() : 'Never checked') +
          '</div>' +
        '</div>' +

        '<div id="update-feed-config" style="display:none;margin-top:12px;padding-top:12px;border-top:1px dashed var(--border-subtle)">' +
          '<label class="field" style="max-width:100%">' +
            '<span>Update Feed URL (for Regional IT / Custom Server)</span>' +
            '<input type="url" id="st-update-url" value="' + attr(p.updateUrl || DEFAULT_UPDATE_URL) + '" placeholder="https://raw.githubusercontent.com/.../version.json">' +
          '</label>' +
          '<div style="display:flex;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap">' +
            '<button type="button" class="btn ghost btn-sm" data-act="update-feed-save">Save Feed URL</button>' +
            '<button type="button" class="btn ghost btn-sm" data-act="update-feed-reset">Reset to Official Feed</button>' +
            '<button type="button" class="btn ghost btn-sm" data-act="update-demo" title="Preview the update experience with simulated release notes">Preview / Test Update</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  // 5. About & Privacy + Workstation Security (DPA)
  var abtEl = $('st-about-container');
  if (abtEl) {
    var sec = typeof PCRP_CRYPTO !== 'undefined' ? PCRP_CRYPTO.getSecurityPrefs() : { enabled: false };
    abtEl.innerHTML =
      '<div class="card note-card">' +
        '<div class="card-head" style="margin-bottom:8px">' +
          '<div>' +
            '<h3>About &amp; Data Privacy Notice</h3>' +
            '<div class="tiny muted">Local execution &amp; compliance guidelines</div>' +
          '</div>' +
          '<span class="pill good">' + icon('shield-check') + ' Privacy Compliant</span>' +
        '</div>' +
        '<ul style="margin:8px 0 0;padding-left:18px;line-height:1.6">' +
          '<li><strong>Caraga PCRP Progress Tracker Tool</strong> runs the Encoding Monitor v' + esc(BUILT_IN.monitorVersion) + ' rules on this computer. Files are never uploaded.</li>' +
          '<li><strong>Caraga Region Implementation</strong> · Vibe coded by: <strong>kjahidalgo</strong>.</li>' +
          '<li>The loaded exports, the findings of earlier pulls, and the verification tags are kept in this browser until you choose "Forget saved data" on the Import card; settings above are remembered too.</li>' +
          '<li>Attendee and volunteer names appear in the app, as for an editor of the web monitor. Handle the exports and any downloaded file under the Data Privacy Act.</li>' +
        '</ul>' +
      '</div>' +
      '<div class="card" style="margin-top:16px">' +
        '<div class="card-head" style="margin-bottom:8px">' +
          '<div>' +
            '<h2>Workstation Security &amp; Session Lock</h2>' +
            '<div class="muted">Protect sensitive participant and household records on shared LGU field laptops with AES-GCM at-rest encryption.</div>' +
          '</div>' +
          '<span class="pill ' + (sec.enabled ? 'good' : 'idle') + '">' +
            (sec.enabled ? icon('shield-check') + ' PIN Lock Active' : icon('shield') + ' No PIN Set') +
          '</span>' +
        '</div>' +
        '<div class="row-actions" style="margin-top:12px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
          (sec.enabled ? (
            '<button type="button" class="btn primary btn-sm" data-act="sec-lock-now">' + icon('shield') + ' <span>Lock Workspace Now</span></button>' +
            '<button type="button" class="btn ghost btn-sm" data-act="sec-change-pin">' + icon('settings') + ' <span>Change PIN</span></button>' +
            '<button type="button" class="btn ghost btn-sm" data-act="sec-disable">' + icon('trash-2') + ' <span>Disable PIN Lock</span></button>'
          ) : (
            '<button type="button" class="btn primary btn-sm" data-act="sec-setup-pin">' + icon('shield-check') + ' <span>Enable PIN Lock &amp; Encryption</span></button>'
          )) +
        '</div>' +
        '<p class="tiny muted" style="margin-top:8px">When active, the workstation session automatically locks after 15 minutes of inactivity and encrypts saved records at rest using 256-bit AES-GCM.</p>' +
      '</div>';
  }

  refreshIcons($('page-settings'));
}

function afterSettingsChange() {
  loadReferenceTables();
  if (STATE.computed) computeAndShow(null);
  renderSettings();
}
