// ===================================================================
// APP — import, pages and export. All figures come from the monitor's own
// functions (apiOverview, apiMatrix, barangay rows, Data Health checks).
// ===================================================================

var PREFS_KEY = 'pcrp-desktop:v1';
var LOADED = {};          // kind -> { file, sheet, rows }
var IMPORT_ERRORS = [];   // { file, error }
var STATE = { page: 'settings', stage: 1, prov: '', muniSearch: '', muniFilter: 'all', muniSort: { col: 'muni', dir: 'asc' }, muni: '', brgySearch: '', brgyFilter: 'all', brgySort: { col: 'brgy', dir: 'asc' }, ovSearch: '', ovSort: { col: 'seq', dir: 'asc' }, ovFilter: 'all', ovSeqFilter: '', settingsSearch: '', settingsSort: { col: 'seq', dir: 'asc' }, computed: false, computedAt: null, ms: 0, dqaOrigin: null };
var FIELD_VALUES = ['Not started', 'On-going', 'Completed'];

var APP_VERSION = '@@VERSION@@';
var DEFAULT_UPDATE_URL = 'https://raw.githubusercontent.com/hidalgokimjohn/pcrp-monitor-desktop/main/version.json';
var UPDATE_STATE = {
  checking: false,
  downloading: false,
  downloadProgress: '',
  result: null,
  error: null,
  lastChecked: null
};

function compareVersions(v1, v2) {
  if (!v1 || !v2) return 0;
  var parse = function (v) {
    return String(v).replace(/^v/i, '').split('.').map(function (x) { return parseInt(x, 10) || 0; });
  };
  var a = parse(v1), b = parse(v2);
  var len = Math.max(a.length, b.length);
  for (var i = 0; i < len; i++) {
    var p1 = a[i] || 0, p2 = b[i] || 0;
    if (p1 > p2) return 1;
    if (p1 < p2) return -1;
  }
  return 0;
}

function renderBrandUpdateStatus() {
  var el = $('brand-update-status');
  if (!el) return;

  if (UPDATE_STATE.checking) {
    el.innerHTML = '<span class="brand-status-chip checking" title="Checking GitHub feed for latest version…">' +
      '<span class="status-pulse-dot spin"></span>' +
      '<span>Checking updates…</span>' +
    '</span>';
    return;
  }

  if (UPDATE_STATE.result && UPDATE_STATE.result.updateAvailable) {
    var v = UPDATE_STATE.result.remote ? UPDATE_STATE.result.remote.version : '';
    el.innerHTML = '<button type="button" class="brand-status-chip has-update" data-act="open-updates" title="New version v' + esc(v) + ' available! Click to view release notes and download.">' +
      '<span class="status-pulse-dot alert"></span>' +
      '<span>🎉 Update available: <strong>v' + esc(v) + '</strong></span>' +
      '<span class="brand-status-arrow">↗</span>' +
    '</button>';
    return;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    el.innerHTML = '<span class="brand-status-chip offline" title="Working offline (100% field ready). Connect to internet to check for updates.">' +
      '<span class="status-pulse-dot idle"></span>' +
      '<span>Field Offline</span>' +
    '</span>';
    return;
  }

  // Default / up to date
  el.innerHTML = '<span class="brand-status-chip up-to-date" data-act="update-check" title="Your app is up to date (v' + esc(APP_VERSION) + '). Click to check for updates now.">' +
    '<span class="status-pulse-dot good"></span>' +
    '<span>Your app is up to date!</span>' +
  '</span>';
}

function checkForUpdates(manual) {
  if (UPDATE_STATE.checking) return;

  var p = prefs();
  var feedUrl = (p.updateUrl || DEFAULT_UPDATE_URL).trim();

  if (!navigator.onLine) {
    UPDATE_STATE.checking = false;
    UPDATE_STATE.error = 'You are currently offline. Connect to Wi-Fi or mobile data to check for updates.';
    if (manual) toast(UPDATE_STATE.error);
    renderSettings();
    renderBrandUpdateStatus();
    return;
  }

  UPDATE_STATE.checking = true;
  UPDATE_STATE.error = null;
  renderSettings();
  renderBrandUpdateStatus();

  var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  var timer = controller ? setTimeout(function () { controller.abort(); }, 8000) : null;
  var opts = { cache: 'no-store' };
  if (controller) opts.signal = controller.signal;

  fetch(feedUrl, opts)
    .then(function (res) {
      if (timer) clearTimeout(timer);
      if (!res.ok) {
        if (res.status === 404) {
          throw new Error('Update feed (version.json) was not found on GitHub (HTTP 404). It has not been committed & pushed to the main branch yet.');
        }
        throw new Error('Server returned HTTP ' + res.status);
      }
      return res.json();
    })
    .then(function (data) {
      UPDATE_STATE.checking = false;
      var now = new Date();
      UPDATE_STATE.lastChecked = now;
      // Re-read: settings saved while the check was in flight (e.g. a clearance staff entry) must not be overwritten.
      var latest = prefs();
      latest.lastUpdateCheck = now.toISOString();
      savePrefs(latest);

      if (!data || !data.version) {
        throw new Error('Invalid update feed format (missing version).');
      }

      var isNewer = compareVersions(data.version, APP_VERSION) > 0;
      UPDATE_STATE.result = {
        updateAvailable: isNewer,
        remote: data
      };

      if (isNewer) {
        toast('Update available: v' + data.version + '! Click the update badge in the header to view.');
      } else {
        if (manual) toast('You are on the latest version (v' + APP_VERSION + ').');
      }
      renderSettings();
      updateTabBadges();
      renderStatus();
      renderBrandUpdateStatus();
    })
    .catch(function (err) {
      if (timer) clearTimeout(timer);
      UPDATE_STATE.checking = false;
      var msg = err.name === 'AbortError'
        ? 'Connection timed out. Please check your internet connection.'
        : ('Could not check for updates: ' + (err.message || 'Network error'));
      UPDATE_STATE.error = msg;
      if (manual) toast(msg);
      renderSettings();
      renderBrandUpdateStatus();
    });
}

function downloadAppUpdate() {
  if (!UPDATE_STATE.result || !UPDATE_STATE.result.remote) return;
  var remote = UPDATE_STATE.result.remote;
  var url = remote.downloadUrl;
  if (!url) {
    if (remote.releaseUrl) window.open(remote.releaseUrl, '_blank');
    return;
  }

  if (UPDATE_STATE.downloading) return;
  UPDATE_STATE.downloading = true;
  UPDATE_STATE.downloadProgress = 'Downloading v' + remote.version + '…';
  renderSettings();
  toast('Starting download of v' + remote.version + '…');

  fetch(url)
    .then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status + ' downloading update');
      return res.blob();
    })
    .then(function (blob) {
      UPDATE_STATE.downloading = false;
      UPDATE_STATE.downloadProgress = '';
      var filename = 'Caraga_PCRP_Progress_Tracker_Tool_v' + remote.version + '.html';
      saveBlob(blob, filename);
      toast('Update downloaded! Open the new file from your Downloads folder.');
      renderSettings();
    })
    .catch(function (err) {
      UPDATE_STATE.downloading = false;
      UPDATE_STATE.downloadProgress = '';
      toast('Direct download failed: ' + err.message + '. Opening download page…');
      if (remote.releaseUrl) {
        window.open(remote.releaseUrl, '_blank');
      } else {
        window.open(url, '_blank');
      }
      renderSettings();
    });
}

// ---- small helpers ---------------------------------------------------------

// Settings are remembered in browser storage when it is available; otherwise
// (blocked storage, some locked-down PCs) they are kept in memory for this
// window, so the app never gets stuck.
var MEM_PREFS = null, PREFS_WARNED = false;
function prefs() {
  try {
    var s = localStorage.getItem(PREFS_KEY);
    if (s !== null) return JSON.parse(s);
  } catch (e) { /* storage blocked */ }
  return MEM_PREFS ? clone(MEM_PREFS) : {};
}
function savePrefs(p) {
  MEM_PREFS = clone(p);
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); }
  catch (e) {
    if (!PREFS_WARNED) { PREFS_WARNED = true; toast('This browser blocks saved settings: they apply until this window is closed.'); }
  }
}
function clone(x) { return JSON.parse(JSON.stringify(x)); }
function attr(s) { return esc(s).replace(/'/g, '&#39;'); }
function pctOf(a, b) { return b ? a / b : null; }
function pctText(v) { return v === null || v === undefined ? '—' : (Math.round(v * 1000) / 10).toFixed(1) + '%'; }
function today() { return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10); }

function bindSearch(id, fn) {
  var el = $(id);
  if (!el) return;
  el.addEventListener('input', function () {
    var v = el.value, pos = el.selectionStart;
    fn(v);
    var again = $(id);
    if (again) { again.focus({ preventScroll: true }); try { again.setSelectionRange(pos, pos); } catch (e) {} }
  });
}

function cmpValues(a, b) {
  if (a === b) return 0;
  var aEmpty = a === null || a === undefined || a === '' || a === '—';
  var bEmpty = b === null || b === undefined || b === '' || b === '—';
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;
  if (typeof a === 'number' && typeof b === 'number') {
    if (isNaN(a)) return 1;
    if (isNaN(b)) return -1;
    return a - b;
  }
  var na = Number(a), nb = Number(b);
  if (!isNaN(na) && !isNaN(nb) && typeof a !== 'boolean' && typeof b !== 'boolean') {
    return na - nb;
  }
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

function tblSort(list, col, dir, extractors) {
  var ext = (extractors && extractors[col]) || (typeof col === 'function' ? col : function (r) { return r ? r[col] : undefined; });
  var mult = dir === 'desc' ? -1 : 1;
  return list.slice().sort(function (a, b) {
    var va = ext(a), vb = ext(b);
    var aEmpty = va === null || va === undefined || va === '' || va === '—';
    var bEmpty = vb === null || vb === undefined || vb === '' || vb === '—';
    if (aEmpty && bEmpty) return 0;
    if (aEmpty) return 1;
    if (bEmpty) return -1;
    return cmpValues(va, vb) * mult;
  });
}

// ===================================================================
// FLOATING HELPER TOOLTIP POPOVER SYSTEM & PCRP GLOSSARY
// ===================================================================

var PCRP_GLOSSARY = {
  'k2': {
    title: 'BA HH Rate (Barangay Assembly Household Participation Rate)',
    badge: 'Quorum Target: ≥70%',
    desc: 'Barangay Assembly Household Participation Rate: The percentage of all listed households in the barangay present at the assembly. Kalahi-CIDSS policy requires at least 70% household representation for a valid quorum. Calculated as: Total Households Represented ÷ Total Households in Barangay.',
    ref: 'SM1 §4.2 · Household Quorum'
  },
  'k2_ba2': {
    title: 'BA HH Rate · 2nd BA Quorum (Selection of CSPMC & Sub-Projects)',
    badge: 'Quorum Target: ≥70%',
    desc: '2nd Barangay Assembly Household Participation Rate: Selection of CSPMC, Planning for SP Implementation & Concept Note. Kalahi-CIDSS policy requires at least 70% household representation for a valid assembly quorum.',
    ref: 'SM1 §5.1 · 2nd BA Quorum'
  },
  'k2_ba3': {
    title: 'BA HH Rate · 3rd BA Quorum (Sub-Project Proposal Approval)',
    badge: 'Quorum Target: ≥70%',
    desc: '3rd Barangay Assembly Household Participation Rate: Presentation and Approval of Community Resilience Sub-Project Proposal. Kalahi-CIDSS policy requires at least 70% household representation for proposal approval.',
    ref: 'SM1 §5.4 · 3rd BA Quorum'
  },
  'lacking': {
    title: 'Activity Backlog (Unencoded / Attendance Not Encoded)',
    badge: 'Field Compliance',
    desc: 'Activities conducted in the field with missing KCIS records or zero reported participants after the existing encoding window. Review the source records.',
    ref: 'SM7 §4 · Encoding Timeliness'
  },
  'sfmsc': {
    title: 'Stakeholder & Feedback Mechanism Sub-Committee (SFMSC)',
    badge: 'Stage 1 Body',
    desc: 'Community volunteer sub-committee elected during the 1st Barangay Assembly to handle community transparency, grievance handling, and citizen feedback.',
    ref: 'SM1 §4.1 · Governance'
  },
  'brest': {
    title: 'Barangay Resilience Team (BResT)',
    badge: 'Stage 1 Body',
    desc: 'Community volunteer team formed in the 1st BA to lead disaster risk assessment, hazard spot mapping, and resilience planning. Must include at least 30% marginalized representation (women, IP, PWD). No chairperson needed.',
    ref: 'SM1 §3.1 & BResT Policy'
  },
  'cspmc': {
    title: 'CSPMC (CRSPMC)',
    badge: 'Stage 2 Body',
    desc: 'Community Resilience Sub-Project Management Committee: Community body executing and managing sub-projects, comprising 8 specialized sub-committees (PIT, PT, AIT, O&MT, CMSC, etc.).',
    ref: 'SM1 §5 · Sub-Project Dev.'
  },
  'mrest': {
    title: 'Municipal Resilience Team (MResT)',
    badge: 'LGU Executive Body',
    desc: 'Municipal multi-sectoral body established via Mayor\'s Executive Order (EO) to coordinate, review, and support community resilience projects across all barangays.',
    ref: 'SM1 §2.3 · Municipal EO'
  },
  'prva': {
    title: 'PRVA (Risk Assessment)',
    badge: 'Stage 1 Milestone',
    desc: 'Participatory Risk & Vulnerability Assessment: Community-driven hazard identification, spot mapping, and vulnerability profiling conducted by the BResT with community sectors.',
    ref: 'SM1 §4.3 · PRVA Workshop'
  },
  'dqa': {
    title: 'Data Quality Assessment (DQA)',
    badge: 'SM7 Table 8',
    desc: 'Verification of electronic KCIS data against physical paper source forms across 6 dimensions: Accuracy, Reliability, Completeness, Precision, Timeliness, and Integrity.',
    ref: 'SM7 §6 · M&E Verification'
  },
  'kcis': {
    title: 'KCIS Management System',
    badge: 'Core Database',
    desc: 'KALAHI-CIDSS Comprehensive Information System: National online repository for recording participant attendance, household profiles, volunteer registries, and sub-projects.',
    ref: 'MIS Operational Guidelines'
  },
  'crip': {
    title: 'CRIP Operational Cycle',
    badge: '4-Stage Process',
    desc: 'Community Resilience Implementation Process: Stage 1 (Assessment & Planning), Stage 2 (Sub-Project Development), Stage 3 (Community Implementation), and Stage 4 (Monitoring & Accountability).',
    ref: 'Program Operations Manual'
  },
  'ba1': {
    title: '1st Barangay Assembly (BA1)',
    badge: 'Orientation & Selection',
    desc: 'First community assembly: Project orientation, formation of the Barangay Resilience Team (BResT), and election of the Stakeholder & Feedback Mechanism Sub-Committee (SFMSC).',
    ref: 'SM1 §4.1 · BA1 Guidelines'
  },
  'ba2': {
    title: '2nd Barangay Assembly (BA2)',
    badge: 'PRVA Validation',
    desc: 'Community assembly where the BResT presents PRVA findings and spot maps to the community for validation and committee formation.',
    ref: 'SM1 §4.4 · BA2 Guidelines'
  },
  'ba3': {
    title: '3rd Barangay Assembly (BA3)',
    badge: 'Sub-Project Approval',
    desc: 'Stage 2 community assembly convened to review and formally approve the community resilience sub-project proposal before technical review.',
    ref: 'SM1 §5.3 · BA3 Guidelines'
  },
  'ba4': {
    title: '4th Barangay Assembly (BA4)',
    badge: 'Accountability Reporting',
    desc: 'Final assembly (Barangay Accountability Reporting / BAR): Community volunteers report on completed sub-projects, financial audits, physical turnover, and O&M plans.',
    ref: 'SM1 §6.2 · Accountability'
  },
  'cmsc': {
    title: 'Community Monitoring Sub-Committee (CMSC)',
    badge: 'Independent Oversight',
    desc: 'Independent committee under CSPMC that inspects civil works, monitors procurement, and verifies labor payments. Policy encourages inclusion of Stage 1 BResT alumni.',
    ref: 'SM7 p. 15 · Annex L'
  },
  'pit': {
    title: 'Project Implementation Team (PIT)',
    badge: 'CSPMC Sub-Committee',
    desc: 'Technical sub-committee supervising daily construction, managing on-site materials, maintaining labor logs, and reporting physical milestones.',
    ref: 'SM1 §5.2 · Technical Execution'
  },
  'pt': {
    title: 'Community Procurement Team (PT)',
    badge: 'CSPMC Sub-Committee',
    desc: 'Sub-committee handling canvassing, public bidding, quotation evaluations, and purchase orders in strict accordance with community procurement guidelines.',
    ref: 'Community Procurement Manual'
  },
  'ait': {
    title: 'Audit & Inventory Team (AIT)',
    badge: 'CSPMC Sub-Committee',
    desc: 'Independent oversight body reviewing cash vouchers, bank reconciliations, inventory deliveries, and warehouse stock records.',
    ref: 'Financial Management Manual'
  },
  'omt': {
    title: 'Operations & Maintenance Team (O&MT)',
    badge: 'Sustainability Body',
    desc: 'Community team creating the upkeep schedule, collecting maintenance funds, and preserving sub-project functionality after formal turnover.',
    ref: 'O&M Sustainability Guidelines'
  },
  'sfmsc': {
    title: 'Stakeholder & Feedback Mechanism (SFMSC)',
    badge: 'Grievance Redress',
    desc: 'Sub-committee managing the Grievance Redress System (GRS): installs suggestion boxes, records community concerns, logs feedback, and facilitates resolution.',
    ref: 'SM1 §4.1 · GRS Framework'
  },
  'spdw': {
    title: 'Sub-Project Development Workshop (SPDW)',
    badge: 'Stage 2 Workshop',
    desc: 'Technical workshop where volunteers and technical facilitators formulate Detailed Engineering Designs (DED), Program of Works (POW), and procurement plans.',
    ref: 'SM1 §5.1 · SPDW Manual'
  },
  '7day': {
    title: '7-Day Encoding Rule',
    badge: 'Timeliness Standard',
    desc: 'Data Health standard: field activity proceedings and attendance sheets must be encoded into the KCIS within 7 calendar days of the event conduct date.',
    ref: 'SM7 §4 · Encoding Timeliness'
  },
  'marginalized': {
    title: 'Marginalized Sector Quota',
    badge: 'Policy: ≥30% Target',
    desc: 'Affirmative action requirement: at least 30% of volunteer committee members must be from vulnerable sectors (Indigenous Peoples, PWD, solo parents, elderly).',
    ref: 'BResT Composition Policy'
  },
  'femaleratio': {
    title: 'Gender Inclusion Target',
    badge: 'Target: ≥50% Women',
    desc: 'Promotes women\'s leadership and active participation, aiming for at least 50% female representation in community assemblies and committees.',
    ref: 'Gender & Development (GAD)'
  },
  'lacking': {
    title: 'Lacking Encoding Status',
    badge: 'Field Compliance',
    desc: 'Activity marked as Completed in field conduct but missing from the KCIS database, or past the permissible encoding window.',
    ref: 'Encoding Pipeline Rules'
  },
  'nosheet': {
    title: 'Attendance Encoding Status',
    badge: 'Zero Reported Participants',
    desc: 'Activity Tracker reports zero participants. This does not establish whether a signed attendance sheet is attached.',
    ref: 'Data Health Validation'
  }
};

function helper(termKey, text, extraClass) {
  var t = PCRP_GLOSSARY[termKey];
  if (!t) return text || '';
  return '<span class="helper-term' + (extraClass ? ' ' + extraClass : '') + '" data-term="' + attr(termKey) + '">' +
    (text || esc(t.title)) + '</span>';
}

var _activeTooltipTarget = null;
var _tooltipHideTimer = null;

function showAppTooltip(target) {
  var tip = $('app-tooltip');
  if (!tip || !target) return;

  var term = target.getAttribute('data-term');
  var tipText = target.getAttribute('data-tooltip') || target.dataset.popoverTitle || target.getAttribute('title');
  var tipTitle = target.getAttribute('data-tooltip-title') || '';
  var tipBadge = target.getAttribute('data-tooltip-badge') || '';
  var tipRef = target.getAttribute('data-tooltip-ref') || '';

  // If term matches glossary, enrich it
  if (term && PCRP_GLOSSARY[term]) {
    var g = PCRP_GLOSSARY[term];
    tipTitle = tipTitle || g.title;
    tipBadge = tipBadge || g.badge;
    tipText = tipText || g.desc;
    tipRef = tipRef || g.ref;
  } else if (!tipTitle && tipText) {
    // If tipText mentions a known glossary keyword as standalone or prefix
    var lowerText = tipText.toLowerCase().trim();
    for (var k in PCRP_GLOSSARY) {
      if (lowerText === k || lowerText.indexOf(k + ' ') === 0 || lowerText === PCRP_GLOSSARY[k].title.toLowerCase()) {
        tipTitle = PCRP_GLOSSARY[k].title;
        tipBadge = PCRP_GLOSSARY[k].badge;
        tipRef = PCRP_GLOSSARY[k].ref;
        break;
      }
    }
  }

  if (!tipText && !tipTitle) return;

  if (_activeTooltipTarget && _activeTooltipTarget !== target && _activeTooltipTarget.dataset.popoverTitle) {
    _activeTooltipTarget.setAttribute('title', _activeTooltipTarget.dataset.popoverTitle);
    delete _activeTooltipTarget.dataset.popoverTitle;
  }

  var html = '';
  if (tipTitle) {
    html += '<div class="app-tooltip-header">' +
      '<span class="app-tooltip-title">' + esc(tipTitle) + '</span>' +
      (tipBadge ? '<span class="app-tooltip-badge">' + esc(tipBadge) + '</span>' : '') +
    '</div>';
  }
  if (tipText) {
    html += '<div class="app-tooltip-body">' + esc(tipText) + '</div>';
  }
  if (tipRef) {
    html += '<div class="app-tooltip-footer"><span class="app-tooltip-footer-icon">📖</span> ' + esc(tipRef) + '</div>';
  }

  tip.innerHTML = '<div class="app-tooltip-arrow" id="app-tooltip-arrow"></div><div class="app-tooltip-content">' + html + '</div>';

  _activeTooltipTarget = target;
  if (_tooltipHideTimer) { clearTimeout(_tooltipHideTimer); _tooltipHideTimer = null; }

  tip.style.visibility = 'hidden';
  tip.style.display = 'block';
  tip.classList.add('is-visible');

  positionAppTooltip(target, tip);
  tip.style.visibility = 'visible';

  if (typeof gsap !== 'undefined' && !prefersReducedMotion) {
    gsap.killTweensOf(tip);
    gsap.fromTo(tip, { opacity: 0, scale: 0.95 }, { opacity: 1, scale: 1, duration: 0.15, ease: 'power2.out' });
  }
}

function positionAppTooltip(target, tip) {
  var tRect = target.getBoundingClientRect();
  var tipRect = tip.getBoundingClientRect();
  var arrow = $('app-tooltip-arrow');

  var pad = 8;
  var top = tRect.top - tipRect.height - pad;
  var placement = 'top';

  if (top < 10) {
    top = tRect.bottom + pad;
    placement = 'bottom';
  }

  var left = tRect.left + (tRect.width / 2) - (tipRect.width / 2);
  var maxLeft = window.innerWidth - tipRect.width - 12;
  var minLeft = 12;
  left = Math.max(minLeft, Math.min(left, maxLeft));

  tip.style.top = Math.round(top) + 'px';
  tip.style.left = Math.round(left) + 'px';

  tip.classList.remove('placement-top', 'placement-bottom');
  tip.classList.add('placement-' + placement);

  if (arrow) {
    var targetCenterX = tRect.left + (tRect.width / 2);
    var arrowLeft = targetCenterX - left - 4;
    arrowLeft = Math.max(10, Math.min(arrowLeft, tipRect.width - 18));
    arrow.style.left = Math.round(arrowLeft) + 'px';
  }
}

function hideAppTooltip() {
  var tip = $('app-tooltip');
  if (!tip) return;
  if (_activeTooltipTarget && _activeTooltipTarget.dataset.popoverTitle) {
    _activeTooltipTarget.setAttribute('title', _activeTooltipTarget.dataset.popoverTitle);
    delete _activeTooltipTarget.dataset.popoverTitle;
  }
  _activeTooltipTarget = null;
  tip.classList.remove('is-visible');
  tip.style.display = 'none';
}

function initTooltipEngine() {
  if ($('app-tooltip')) return;
  var tip = document.createElement('div');
  tip.id = 'app-tooltip';
  tip.className = 'app-tooltip';
  tip.setAttribute('role', 'tooltip');
  tip.setAttribute('aria-hidden', 'true');
  tip.style.display = 'none';
  document.body.appendChild(tip);

  document.addEventListener('mouseover', function (e) {
    if (e.target.closest('nav.tabs, .tabs, .nav-tab-group, .nav-tab-dropdown, header.top, .top-actions, .settings-menu, .sub-nav-tabs')) {
      hideAppTooltip();
      return;
    }

    var target = e.target.closest('[data-term], [data-tooltip], [data-helper], [title], .helper-term');
    if (!target) return;

    if (target.hasAttribute('title')) {
      target.dataset.popoverTitle = target.getAttribute('title');
      target.removeAttribute('title');
    }

    showAppTooltip(target);
  }, { passive: true });

  document.addEventListener('mouseout', function (e) {
    var target = e.target.closest('[data-term], [data-tooltip], [data-helper], [data-popover-title], .helper-term');
    if (!target) return;
    if (_tooltipHideTimer) clearTimeout(_tooltipHideTimer);
    _tooltipHideTimer = setTimeout(function () {
      hideAppTooltip();
    }, 60);
  }, { passive: true });

  window.addEventListener('scroll', function () {
    if (_activeTooltipTarget) hideAppTooltip();
  }, { passive: true });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && _activeTooltipTarget) hideAppTooltip();
  });
}

function sortTh(opts) {
  var isSorted = opts.curCol === opts.col;
  var ariaSort = isSorted ? (opts.dir === 'asc' ? 'ascending' : 'descending') : 'none';
  var cls = ['sortable'];
  if (opts.num) cls.push('num');
  if (opts.sticky) cls.push('sticky');
  if (opts.extraClass) cls.push(opts.extraClass);
  if (isSorted) cls.push(opts.dir === 'asc' ? 'sorted-asc' : 'sorted-desc');
  var icoName = isSorted ? (opts.dir === 'asc' ? 'arrow-up' : 'arrow-down') : 'chevrons-up-down';
  return '<th class="' + cls.join(' ') + '" data-act="' + attr(opts.act) + '" data-col="' + attr(opts.col) + '"' +
    ' tabindex="0" role="button" aria-sort="' + ariaSort + '"' +
    (opts.title ? ' title="' + attr(opts.title) + '"' : '') +
    (opts.tooltip ? ' data-tooltip="' + attr(opts.tooltip) + '"' : '') +
    (opts.term ? ' data-term="' + attr(opts.term) + '"' : '') +
    (opts.tooltipTitle ? ' data-tooltip-title="' + attr(opts.tooltipTitle) + '"' : '') +
    (opts.tooltipBadge ? ' data-tooltip-badge="' + attr(opts.tooltipBadge) + '"' : '') +
    (opts.tooltipRef ? ' data-tooltip-ref="' + attr(opts.tooltipRef) + '"' : '') + '>' +
    '<div class="th-content">' +
      '<span class="th-label">' + opts.label + (opts.sub ? '<div class="tiny" style="text-transform:none">' + opts.sub + '</div>' : '') + '</span>' +
      '<span class="sort-ico">' + icon(icoName) + '</span>' +
    '</div></th>';
}

// ---- reference tables (baseline, activities) -------------------------------

function loadReferenceTables() {
  var p = prefs();
  TABS.Baseline = p.baseline ? p.baseline.table : clone(BUILT_IN.Baseline);
  TABS.Activities = p.activities ? p.activities.table : clone(BUILT_IN.Activities);
  if (p.field) {
    var seen = {};
    TABS.Activities.rows.forEach(function (r) {
      var code = String(r[1] || '').trim();
      seen[code] = true;
      if (p.field[code]) r[6] = p.field[code];
    });
    // An activity missing from the tab (readActivities falls back to its default)
    // gets a row, so its field conduct setting still applies.
    DEFAULT_ACTIVITIES.forEach(function (d) {
      if (!seen[d.code] && p.field[d.code]) {
        TABS.Activities.rows.push([d.seq, d.code, d.name, d.label, d.level, d.households ? 'Yes' : 'No', p.field[d.code], d.stage || 1, d.prioOnly ? 'Yes' : 'No']);
      }
    });
  }
}

function baselineSummary() {
  var b = readBaseline();
  var munis = {};
  b.rows.forEach(function (r) { if (b.monitored.indexOf(r.municipality) !== -1) munis[r.province + '|' + r.municipality] = true; });
  var monitoredBrgys = b.rows.filter(function (r) { return b.monitored.indexOf(r.municipality) !== -1; }).length;
  return { rows: b.rows.length, munis: Object.keys(munis).length, brgys: monitoredBrgys };
}

// ---- your municipality ---------------------------------------------------------
// The users are MDMs and PEAs: each works one municipality. It is chosen once,
// before import, and every page, the memo and the export open on it. RPMO
// staff can choose "All municipalities" for the regional view.

// ---- role & municipality scoping ------------------------------------------------
// PEA and MDM work strictly on their assigned municipality. When PEA/MDM mode is
// active, all data, dropdowns, barangay lists, and exports from other municipalities
// are removed from their view. Regional Project Evaluation Officers (RPMO) retain
// full region-wide oversight, cross-municipality comparison, and provincial filters.

/** User role: 'pea_mdm' (Municipal Field Staff) or 'rpmo' (Regional Project Evaluation Officer). */
function userRole() {
  var p = prefs();
  if (p.role) return p.role;
  return (p.home && p.home.region) ? 'rpmo' : 'pea_mdm';
}
function isRegionalUser() {
  return userRole() === 'rpmo';
}
function isMunicipalUser() {
  return !isRegionalUser();
}

/** { province, municipality } | { region: true } | null when not chosen yet. */
function home() { return prefs().home || null; }
function homeKey() { var h = home(); return h && !h.region ? h.province + '|' + h.municipality : ''; }
function homeLabel() {
  var h = home();
  if (!h) return '';
  if (isRegionalUser()) return 'RPMO Regional View (All Municipalities)';
  return h.municipality + ' (' + h.province + ')';
}
function homeRoleBadge() {
  return isRegionalUser()
    ? '<span class="role-badge region">RPMO Regional</span>'
    : '<span class="role-badge field">PEA / MDM</span>';
}

/** Monitored municipalities from the baseline loaded now, by province. */
function baselineMunis() {
  var b = readBaseline(), seen = {}, out = [];
  b.rows.forEach(function (r) {
    if (b.monitored.indexOf(r.municipality) === -1) return;
    var k = r.province + '|' + r.municipality;
    if (!seen[k]) { seen[k] = { province: r.province, municipality: r.municipality, barangays: 0 }; out.push(seen[k]); }
    seen[k].barangays++;
  });
  return out.sort(function (a, b) { return a.province.localeCompare(b.province) || a.municipality.localeCompare(b.municipality); });
}

function renderHome() {
  var h = home(), card = $('home-card');
  if (h && !STATE.editHome) {
    var list = baselineMunis();
    var mInfo = !h.region ? list.filter(function (m) { return m.province === h.province && m.municipality === h.municipality; })[0] : null;
    card.innerHTML = '<div class="home-set"><div>' +
      '<div class="tiny"><span class="step-no done">✓</span> Section 1 · Municipal Scope &amp; Role</div>' +
      '<div class="home-name" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0">' +
        homeRoleBadge() + ' <span>' + esc(homeLabel()) + '</span>' +
        (mInfo ? ' <span class="pill idle">' + n(mInfo.barangays) + ' monitored barangays</span>' : ' <span class="pill good">516 monitored barangays</span>') +
      '</div>' +
      '<div class="muted">' + (isRegionalUser()
        ? 'Regional RPMO oversight: full access to every monitored municipality, cross-LGU comparisons, and provincial filters.'
        : 'Dedicated PEA / MDM workspace: scoped strictly to <strong>' + esc(h.municipality) + '</strong>. All other municipalities are excluded from your view.') + '</div>' +
      '</div>' +
      '<div class="row-actions" style="margin:0"><button class="btn ghost" data-act="home-edit">' + icon('map-pin') + ' <span>Switch Role / Municipality</span></button></div></div>';
  } else {
    var curRole = STATE.pendingRole || userRole() || 'pea_mdm';
    var curKey = STATE.pendingMuni !== undefined ? STATE.pendingMuni : homeKey();
    var list2 = baselineMunis(), opts = '<option value="">Select your assigned municipality…</option>', prov = '';
    list2.forEach(function (m) {
      if (m.province !== prov) { opts += (prov ? '</optgroup>' : '') + '<optgroup label="' + attr(m.province) + '">'; prov = m.province; }
      var v = m.province + '|' + m.municipality;
      opts += '<option value="' + attr(v) + '"' + (curKey === v ? ' selected' : '') + '>' + esc(m.municipality) + ' (' + m.barangays + ' barangays)</option>';
    });
    opts += (prov ? '</optgroup>' : '');

    card.innerHTML = '<h2><span class="step-no">1</span> Select your Role &amp; Municipality</h2>' +
      '<p class="muted">Tailors the dashboard and data access to your assigned duties. PEA &amp; MDM staff work exclusively in their assigned municipality; RPMO officers have region-wide access.</p>' +
      '<div class="role-grid">' +
        '<div class="role-card' + (curRole === 'pea_mdm' ? ' active' : '') + '" data-act="role-pick" data-v="pea_mdm" role="button" tabindex="0">' +
          '<div class="role-card-head"><span class="role-card-title">' + icon('map-pin') + ' PEA / MDM Workspace</span><span class="role-badge field">Municipal Field</span></div>' +
          '<div class="role-card-desc">For Project Evaluation Assistants &amp; Municipal Data Monitors. Scopes the entire tool strictly to your municipality; removes all other LGUs from your view.</div>' +
        '</div>' +
        '<div class="role-card' + (curRole === 'rpmo' ? ' active' : '') + '" data-act="role-pick" data-v="rpmo" role="button" tabindex="0">' +
          '<div class="role-card-head"><span class="role-card-title">' + icon('building-2') + ' Regional RPMO</span><span class="role-badge region">Regional Oversight</span></div>' +
          '<div class="role-card-desc">For Regional Monitoring &amp; Evaluation Officers. Full region-wide access, cross-municipality comparison matrix, and provincial filters.</div>' +
        '</div>' +
      '</div>' +
      (curRole === 'pea_mdm' ?
        '<div class="filters" style="margin-bottom:12px"><label class="field" style="min-width:320px;flex:1"><span>Your Municipality</span><select id="home-select">' + opts + '</select></label></div>'
        : '<div class="msg ok" style="margin-bottom:12px">' + icon('check-circle-2') + ' <div><strong>Regional RPMO mode selected</strong>: All 516 monitored barangays across Caraga Region will be visible with full comparison analytics.</div></div>') +
      '<div class="row-actions" style="margin:0">' +
        '<button class="btn primary" data-act="home-save">' + icon('check') + ' <span>Save Workspace &amp; Proceed</span></button>' +
        (h ? '<button class="btn ghost" data-act="home-cancel">Cancel</button>' : '') +
      '</div>';
  }
  var chip = $('home-chip');
  if (chip) {
    chip.hidden = !h;
    if (h) {
      chip.innerHTML = (isRegionalUser() ? icon('building-2') : icon('map-pin')) + ' ' + homeRoleBadge() + ' <span>' + esc(homeLabel()) + '</span>';
      chip.title = 'Click to switch role or change municipality scope';
    }
  }
  var footerPill = $('footer-scope-pill');
  if (footerPill) {
    if (h) {
      footerPill.innerHTML = '<button type="button" class="footer-scope-btn" data-act="open-scope" title="Active Scope: ' + esc(homeLabel()) + '. Click to switch scope.">' +
        (isRegionalUser() ? '<span class="role-badge region">' + icon('building-2') + ' RPMO Regional</span>' : '<span class="role-badge field">' + icon('map-pin') + ' PEA / MDM Scope</span>') +
        ' <span style="font-family:var(--font-mono);font-size:11px;font-weight:600;color:var(--text-main);">' + esc(isRegionalUser() ? 'Caraga Region' : h.municipality) + '</span>' +
      '</button><span class="brand-sep" aria-hidden="true">·</span>';
      footerPill.hidden = false;
    } else {
      footerPill.hidden = true;
    }
  }
}

function openScopeDialog() {
  var dlg = $('scope-dialog'), body = $('scope-dialog-body');
  if (!dlg || !body) return;
  var curRole = userRole(), curKey = homeKey();
  var list = baselineMunis(), opts = '<option value="">Select your assigned municipality…</option>', prov = '';
  list.forEach(function (m) {
    if (m.province !== prov) { opts += (prov ? '</optgroup>' : '') + '<optgroup label="' + attr(m.province) + '">'; prov = m.province; }
    var v = m.province + '|' + m.municipality;
    opts += '<option value="' + attr(v) + '"' + (curKey === v ? ' selected' : '') + '>' + esc(m.municipality) + ' (' + m.barangays + ' barangays)</option>';
  });
  opts += (prov ? '</optgroup>' : '');

  body.innerHTML = '<div class="role-grid">' +
      '<div class="role-card' + (curRole === 'pea_mdm' ? ' active' : '') + '" data-act="dlg-role-pick" data-v="pea_mdm" role="button" tabindex="0">' +
        '<div class="role-card-head"><span class="role-card-title">' + icon('map-pin') + ' PEA / MDM</span><span class="role-badge field">Municipal</span></div>' +
        '<div class="role-card-desc">Restricted view: assigned municipality only.</div>' +
      '</div>' +
      '<div class="role-card' + (curRole === 'rpmo' ? ' active' : '') + '" data-act="dlg-role-pick" data-v="rpmo" role="button" tabindex="0">' +
        '<div class="role-card-head"><span class="role-card-title">' + icon('building-2') + ' Regional RPMO</span><span class="role-badge region">Regional</span></div>' +
        '<div class="role-card-desc">Full region view &amp; comparison matrix.</div>' +
      '</div>' +
    '</div>' +
    '<div id="dlg-muni-wrap" style="' + (curRole === 'pea_mdm' ? '' : 'display:none;') + 'margin-bottom:14px">' +
      '<label class="field" style="width:100%"><span>Municipality</span><select id="dlg-home-select">' + opts + '</select></label>' +
    '</div>' +
    '<div class="row-actions dialog-foot">' +
      '<button class="btn primary" type="button" id="dlg-scope-save">' + icon('check') + ' <span>Apply Workspace Scope</span></button>' +
      '<button class="btn ghost" type="button" value="close" onclick="$(\'scope-dialog\').close()">Cancel</button>' +
    '</div>';

  openModalAnimated(dlg);

  var cards = dlg.querySelectorAll('.role-card');
  Array.prototype.forEach.call(cards, function (c) {
    c.addEventListener('click', function () {
      var r = c.getAttribute('data-v');
      Array.prototype.forEach.call(cards, function (x) { x.classList.toggle('active', x === c); });
      if (hasGsap()) gsap.fromTo(c, { scale: 0.97 }, { scale: 1, duration: 0.22, ease: 'back.out(2)', clearProps: 'transform' });
      $('dlg-muni-wrap').style.display = r === 'pea_mdm' ? '' : 'none';
    });
  });

  $('dlg-scope-save').onclick = function () {
    var activeCard = dlg.querySelector('.role-card.active');
    var selectedRole = activeCard ? activeCard.getAttribute('data-v') : 'pea_mdm';
    if (selectedRole === 'pea_mdm') {
      var selVal = $('dlg-home-select').value;
      if (!selVal) { toast('Please choose your assigned municipality.'); return; }
      saveHome(selVal, 'pea_mdm');
    } else {
      saveHome('REGION', 'rpmo');
    }
    dlg.close();
  };
}

function saveHome(v, forceRole) {
  var p = prefs();
  var role = forceRole || STATE.pendingRole || userRole() || 'pea_mdm';
  if (role === 'pea_mdm') {
    if (!v) { toast('Choose your municipality first.'); return; }
    var parts = v.split('|');
    p.role = 'pea_mdm';
    p.home = { province: parts[0], municipality: parts[1] };
  } else {
    p.role = 'rpmo';
    p.home = { region: true };
  }
  savePrefs(p);
  STATE.editHome = false;
  STATE.pendingRole = null;
  STATE.pendingMuni = null;
  applyHomeScope();
  renderHome();
  if (STATE.computed) {
    renderPage();
    renderStatus();
    updateTabBadges();
  }
  toast(isRegionalUser() ? 'Role set to Regional RPMO oversight.' : 'Municipality set: ' + homeLabel() + ' (PEA/MDM view).');
}

/** Point every page at the chosen municipality or regional scope. */
function applyHomeScope() {
  var h = home(), key = homeKey();
  STATE.muni = key || STATE.muni;
  STATE.prov = h && !h.region ? h.province : '';
  S.healthScope = key ? 'm:' + key : '';
  S.healthPage = {};
}

/** How much of the chosen municipality the Activity Tracker covers. */
function homeCoverage() {
  var key = homeKey();
  if (!key || !SNAP) return null;
  var brs = SNAP.barangayRows.filter(function (b) { return b.province + '|' + b.municipality === key; });
  var enc = brs.filter(function (b) {
    return Object.keys(b.activities).some(function (k) { var s = b.activities[k].status; return s === 'Complete' || s === 'No Attendees'; });
  }).length;
  return { barangays: brs.length, encoded: enc };
}

function coverageBanner() {
  var c = homeCoverage();
  if (!c) return '';
  if (!c.encoded) {
    return '<div class="msg warn">' + icon('alert-triangle') + ' <div>The Activity Tracker has <strong>no records for ' + esc(homeLabel()) + '</strong>. Check that it is the right export, or that your municipality is set correctly (<button class="link" data-act="home-edit">Import › Change</button>).</div></div>';
  }
  return '';
}

// ---- navigation & live tab badges --------------------------------------------

function updateTabBadges() {
  var setBadge = function (id, text, cls) {
    var el = $('badge-' + id) || $(id);
    if (!el) return;
    if (!text && text !== 0) { el.hidden = true; el.textContent = ''; el.className = 'tab-badge'; return; }
    el.hidden = false;
    el.textContent = text;
    el.className = 'tab-badge' + (cls ? ' ' + cls : '');
  };
  var loadedCount = ['activityTracker', 'baParticipation', 'volunteers', 'movs'].filter(function (k) { return !!LOADED[k]; }).length;
  setBadge('import', loadedCount ? loadedCount + '/4' : '', loadedCount === 4 ? 'good' : '');
  setBadge('sni-badge-import', loadedCount ? loadedCount + '/4' : '', loadedCount === 4 ? 'good' : '');
  // The SFM Masterlist stands on its own: its badge does not wait for the Activity Tracker.
  try { var sfmB = typeof sfmBadge === 'function' ? sfmBadge() : null; setBadge('sfm', sfmB ? sfmB.text : '', sfmB ? sfmB.cls : ''); } catch (e) { setBadge('sfm', ''); }

  if (!STATE.computed || !S.overview || !SNAP) {
    ['volunteers', 'brest', 'mrest', 'verify', 'health', 'group-volunteers'].forEach(function (id) { setBadge(id, ''); });
    return;
  }
  var key = homeKey();
  var brgysInScope = (SNAP.barangayRows || []).filter(function (b) { return !key || (b.province + '|' + b.municipality === key); });

  try {
    var P = people(), inScope = pScopeTest();
    var volCount = P.volunteers.filter(inScope).length;
    setBadge('volunteers', volCount ? n(volCount) : '');

    var brestEncoded = brgysInScope.filter(function (b) { return b.volunteers && b.volunteers.BREST && b.volunteers.BREST.status === 'Encoded'; }).length;
    var brestIssues = brgysInScope.filter(function (b) { return b.volunteers && b.volunteers.BREST && b.volunteers.BREST.status === 'Needs fixing'; }).length;
    setBadge('brest', brestIssues ? brestIssues + ' to fix' : (brestEncoded ? brestEncoded + '/' + brgysInScope.length : ''), brestIssues ? 'warn' : 'good');

    var s2Vols = P.volunteers.filter(function (v) { return v.isStage2 && inScope(v); });
    var s2Formed = 0, s2Issues = 0;
    brgysInScope.forEach(function (b) {
      var bv = s2Vols.filter(function (v) { return v.barangay === b.barangay && v.municipality === b.municipality; });
      if (!bv.length) return;
      var cmsc = bv.filter(function (v) { return v.stage2Body === 'CMSC'; });
      var cmscChair = cmsc.filter(function (v) { return v.chair; })[0];
      var cspmcChair = bv.filter(function (v) { return (v.stage2Body === 'CSPMC' && v.chair) || (v.chair && !v.stage2Body); })[0];
      if (!cspmcChair || cmsc.length < 3 || !cmscChair) s2Issues++;
      else s2Formed++;
    });
    setBadge('cspmc', s2Issues ? s2Issues + ' to fix' : (s2Formed ? s2Formed + '/' + brgysInScope.length : (s2Vols.length ? n(s2Vols.length) : '')), s2Issues ? 'warn' : (s2Formed ? 'good' : ''));

    var totalIssues = brestIssues + s2Issues;
    if (totalIssues) {
      setBadge('group-volunteers', totalIssues + ' to fix', 'warn');
    } else if (volCount) {
      setBadge('group-volunteers', n(volCount), '');
    } else {
      setBadge('group-volunteers', '');
    }

    var mrestRows = P.mrest || [];
    var mrestInScope = mrestRows.filter(inScope);
    setBadge('mrest', mrestInScope.length ? '✓ ' + mrestInScope.length : '○');
  } catch (e) {}

  if (typeof VERIFY !== 'undefined' && VERIFY.tags && VERIFY.tags.records) {
    var vCnt = Object.keys(VERIFY.tags.records).length;
    setBadge('verify', vCnt ? n(vCnt) : '', vCnt ? 'good' : '');
  }
  try {
    var keep = S.healthScope;
    S.healthScope = key ? 'm:' + key : (STATE.prov ? 'p:' + STATE.prov : '');
    var evs = dhEvaluateAll(S.overview, '').filter(function (e) { return !e.outOfScope; });
    S.healthScope = keep;
    var crit = evs.filter(function (e) { return e.status === 'critical'; }).length;
    var ver = evs.filter(function (e) { return e.status === 'verify'; }).length;
    var openTot = crit + ver;
    setBadge('health', openTot ? n(openTot) : '✓', crit ? 'bad' : (ver ? 'warn' : 'good'));
    setBadge('group-dqa', openTot ? openTot + ' to fix' : '✓', openTot ? (crit ? 'bad' : 'warn') : 'good');
  } catch (e) {}

  if (UPDATE_STATE.result && UPDATE_STATE.result.updateAvailable) {
    setBadge('settings', 'Update', 'good');
    setBadge('sni-badge-updates', 'Update', 'good');
  } else {
    setBadge('settings', loadedCount ? loadedCount + '/4' : '', loadedCount === 4 ? 'good' : '');
    setBadge('sni-badge-updates', '');
  }
  renderBrandUpdateStatus();
}

function go(page) {
  if (page === 'import') page = 'settings';
  if (page === 'dqa' || page === 'data-health' || page === 'movs') page = 'health';
  if (page === 'kpisummary') page = 'kpis';
  // Operational summaries remain in the Municipality Profile; aggregate cards live on KPI.
  if (['overview', 'munis', 'brgys', 'attendees', 'households', 'people'].indexOf(page) !== -1) page = 'profile';
  if (typeof profileBeforeNavigate === 'function') profileBeforeNavigate(page);
  STATE.page = page;
  try {
    sessionStorage.setItem('pcrp_active_page', page);
    localStorage.setItem('pcrp_active_page', page);
  } catch (e) {}
  Array.prototype.forEach.call(document.querySelectorAll('#tabs button:not([data-act="global-stage"])'), function (b) {
    var on = b.getAttribute('data-page') === page;
    b.classList.toggle('on', on); b.setAttribute('aria-selected', on);
    if (on && hasGsap()) {
      gsap.fromTo(b, { scale: 0.94 }, { scale: 1, duration: 0.22, ease: 'back.out(2)', clearProps: 'transform' });
    }
  });

  var btnSettingsTop = $('btn-import-top');
  if (btnSettingsTop) {
    var isSettings = (page === 'settings');
    btnSettingsTop.classList.toggle('on', isSettings);
    btnSettingsTop.setAttribute('aria-selected', isSettings);
    if (isSettings && hasGsap()) {
      gsap.fromTo(btnSettingsTop, { scale: 0.94 }, { scale: 1, duration: 0.22, ease: 'back.out(2)', clearProps: 'transform' });
    }
  }

  // Highlight parent group triggers if active page is inside group
  var isVolunteersGroup = (page === 'volunteers' || page === 'brest' || page === 'cspmc');
  var isDqaGroup = (page === 'health' || page === 'verify');
  var grpVol = $('tab-group-volunteers');
  if (grpVol) grpVol.classList.toggle('on', isVolunteersGroup);
  var grpDqa = $('tab-group-dqa');
  if (grpDqa) grpDqa.classList.toggle('on', isDqaGroup);

  // Close open dropdowns
  Array.prototype.forEach.call(document.querySelectorAll('.nav-tab-group.open'), function (g) {
    g.classList.remove('open');
  });

  Array.prototype.forEach.call(document.querySelectorAll('.page'), function (s) { s.classList.toggle('on', s.id === 'page-' + page); });
  renderPage();
  updateTabBadges();
  window.scrollTo(0, 0);
  animatePageIn($('page-' + page));
}

// ---- The activity stage: one switch in the header for every stage-aware page (Municipality Profile, KPI).
var STAGE_PAGES = ['profile', 'kpis'];
function syncStageSwitch() {
  var wrap = $('stage-switch'); if (!wrap) return;
  var applies = STAGE_PAGES.indexOf(STATE.page) !== -1, stage = normStage(STATE.stage);
  Array.prototype.forEach.call(wrap.querySelectorAll('button'), function (b) {
    var on = Number(b.getAttribute('data-v')) === stage;
    b.setAttribute('aria-pressed', on); b.classList.toggle('on', on); b.disabled = !applies;
  });
  wrap.classList.toggle('is-idle', !applies);
  var dock = wrap.closest('.stage-dock'); if (dock) dock.classList.toggle('is-idle', !applies);   // the narrow-screen floating dock hides when idle
  wrap.title = applies ? 'Activity stage shown on the Municipality Profile and KPI pages' : 'This page covers every stage. The stage applies to the Municipality Profile and KPI pages.';
}
function setGlobalStage(stage) {
  stage = normStage(stage);
  if (typeof profileRestore === 'function') profileRestore();
  if (typeof kpiRestore === 'function') kpiRestore();
  STATE.stage = stage;
  if (typeof PROFILE_STATE !== 'undefined' && PROFILE_STATE.stage !== stage) {
    profileClosePanel(false); PROFILE_STATE.stage = stage;
    profileMapFilters().show = ''; profileCvFilters().show = '';
    profilePersist();
  }
  if (typeof KPI_UI !== 'undefined') { KPI_UI.stage = stage; kpiPersist(); }
  var p = prefs(); p.stage = stage; savePrefs(p);
  renderPage(); updateTabBadges();
}
function restoreGlobalStage() {
  var p = prefs(), saved = p.stage || (p.municipalityProfile && p.municipalityProfile.stage) || (p.kpiDashboard && p.kpiDashboard.stage);
  STATE.stage = normStage(saved);
}

function renderPage() {
  try { renderPageBody(); } finally { syncStageSwitch(); }   // a deep link can change the stage while rendering
}
function renderPageBody() {
  var def = pageFor(STATE.page);
  if (def) def.render();
}

// The shell's own pages. Every other page is claimed by the module that draws
// it; see registerPage in router.js.
registerPage('settings', { owner: 'app.js', render: function () { renderSettings(); } });
registerPage('import', { owner: 'app.js', render: function () { renderSettings(); } });
// The Data Health page comes from the monitor layer, which is not a module here.
registerPage('health', { owner: 'app.js (vendor/monitor/JS_Health.html)', render: function () { renderHealth(); } });

function setTabsEnabled(on) {
  // The stage switch sits in the tab band but is not a page tab; syncStageSwitch owns its state.
  Array.prototype.forEach.call(document.querySelectorAll('#tabs button:not([data-act="global-stage"])'), function (b) {
    var p = b.getAttribute('data-page');
    if (p !== 'import' && p !== 'settings') b.disabled = !on;
  });
  var grpVol = $('tab-group-volunteers');
  if (grpVol) grpVol.disabled = !on;
  var grpDqa = $('tab-group-dqa');
  if (grpDqa) grpDqa.disabled = !on;
  $('btn-export').disabled = !on || !LOADED.activityTracker;
}

// Hooks the Data Health page calls.
function openMuni(mKey) { openMunicipalityProfile(mKey); }
function openPasskeyModal() {}

function renderDqaBreadcrumb() {
  if (!STATE.dqaOrigin) return '';
  var orig = STATE.dqaOrigin;
  var bName = orig.bkey ? (orig.bkey.split('|')[2] || orig.bkey) : '';
  return '<div class="dqa-nav-breadcrumb msg info" style="margin-bottom:14px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap">' +
    '<div style="display:flex;align-items:center;gap:8px">' +
      icon('info') +
      '<div>Inspecting records from <strong>DQA Audit: ' + esc(orig.label) + '</strong>' +
        (bName ? ' · <span>' + esc(bName) + '</span>' : '') +
        (orig.count ? ' <span class="pill warn tiny" style="font-weight:700">' + n(orig.count) + ' items</span>' : '') +
      '.</div>' +
    '</div>' +
    '<button type="button" class="btn ghost btn-sm" data-act="dqa-return">' +
      icon('arrow-left') + ' <span>Return to DQA Audit</span>' +
    '</button>' +
  '</div>';
}

function renderExecutiveMemoHtml(text) {
  if (!text) return '<p class="muted">No memo text available.</p>';
  var lines = text.split('\n');
  var out = [];
  var inSummary = false;
  var inActionItems = false;
  var currentAction = false;
  var footerLines = [];
  var headerTitle = '';
  var headerDate = '';

  for (var h = 0; h < Math.min(lines.length, 10); h++) {
    var hl = lines[h].trim();
    if (hl.indexOf('DATA QUALITY') !== -1) headerTitle = hl;
    if (hl.indexOf('Date of audit:') !== -1) headerDate = hl;
  }
  if (!headerTitle) headerTitle = 'Data Quality Assessment (DQA) Audit Memo';
  out.push('<div style="text-align:center;padding-bottom:12px;margin-bottom:12px;border-bottom:1px solid var(--border-subtle);">' +
    '<div class="tiny text-muted" style="text-transform:uppercase;font-weight:700;letter-spacing:0.04em">DSWD Field Office Caraga · Kalahi-CIDSS PCRP</div>' +
    '<h2 style="margin:4px 0 2px;font-size:16px;color:var(--text-main);">' + esc(headerTitle) + '</h2>' +
    (headerDate ? '<div class="tiny text-muted">' + esc(headerDate) + '</div>' : '') +
  '</div>');

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line || line.indexOf('====') === 0) continue;

    if (line.indexOf('DSWD FIELD OFFICE') !== -1 || line.indexOf('DATA QUALITY') !== -1 || line.indexOf('Date of audit:') !== -1) {
      continue;
    }

    if (line.indexOf('I. SUMMARY') === 0) {
      inSummary = true;
      inActionItems = false;
      out.push('<h3>I. Audit Summary</h3><ul class="memo-summary-list">');
      continue;
    }
    if (line.indexOf('II. ACTION ITEMS') === 0) {
      if (inSummary) { out.push('</ul>'); inSummary = false; }
      inActionItems = true;
      out.push('<h3>II. Priority Action Items</h3><div class="memo-action-items">');
      continue;
    }

    if (inSummary) {
      if (line.indexOf('• Status:') === 0) {
        var isGood = line.indexOf('All checks passed') !== -1;
        var isCrit = line.indexOf('Needs attention') !== -1;
        var badgeCls = isGood ? 'pill good' : (isCrit ? 'pill bad' : 'pill warn');
        out.push('<li><strong>Overall Status:</strong> <span class="' + badgeCls + ' text-[10px] font-bold">' + esc(line.replace('• Status:', '').trim()) + '</span></li>');
      } else if (line.indexOf('• ') === 0) {
        out.push('<li>' + esc(line.slice(2)) + '</li>');
      }
      continue;
    }

    if (inActionItems) {
      if (/^\[\d+\]/.test(line)) {
        if (currentAction) out.push('</div>');
        var isCrit = line.indexOf('Critical') !== -1;
        out.push('<div class="memo-action-box' + (isCrit ? ' critical' : '') + '">' +
          '<div style="font-weight:700;font-size:13px;display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;">' +
            '<span>' + esc(line) + '</span>' +
            '<span class="pill ' + (isCrit ? 'bad' : 'warn') + ' text-[10px] font-bold">' + (isCrit ? 'CRITICAL' : 'TO VERIFY') + '</span>' +
          '</div>');
        currentAction = true;
      } else if (line.indexOf('What to do:') === 0) {
        out.push('<div style="font-size:12px;margin:4px 0 6px;color:var(--text-main);"><strong>SOP Guidance:</strong> ' + esc(line.replace('What to do:', '').trim()) + '</div>');
      } else if (line.indexOf('- ') === 0) {
        out.push('<div class="tiny muted" style="padding-left:12px;margin-bottom:2px;">• ' + esc(line.slice(2)) + '</div>');
      } else if (line.indexOf('… and') === 0) {
        out.push('<div class="tiny text-dim" style="padding-left:12px;font-style:italic;">' + esc(line) + '</div>');
      } else if (line.indexOf('No open items') !== -1) {
        out.push('<div class="p-3 text-good"><i data-lucide="check-circle-2"></i> All checks passed! No open action items.</div>');
      } else {
        footerLines.push(line);
      }
      continue;
    }

    footerLines.push(line);
  }

  if (inSummary) out.push('</ul>');
  if (inActionItems && currentAction) out.push('</div></div>');
  if (footerLines.length) {
    out.push('<div style="margin-top:16px;padding-top:10px;border-top:1px solid var(--border-subtle);font-size:11.5px;color:var(--text-muted);font-style:italic;">' +
      footerLines.map(esc).join('<br>') + '</div>');
  }

  return out.join('');
}

function openHealthMemoModal() {
  var text = (typeof dhMemoText === 'function') ? dhMemoText() : 'No memo available.';
  var ta = $('memo-text');
  if (ta) ta.value = text;
  var prevEl = $('memo-preview');
  if (prevEl) prevEl.innerHTML = renderExecutiveMemoHtml(text);
  var tabPrev = $('memo-tab-preview'), tabRaw = $('memo-tab-raw');
  if (tabPrev && tabRaw && ta && prevEl) {
    tabPrev.classList.add('active');
    tabRaw.classList.remove('active');
    prevEl.style.display = 'block';
    ta.style.display = 'none';
  }
  openModalAnimated($('memo-dialog'));
  refreshIcons($('memo-dialog'));
}

// ---- scope helpers ---------------------------------------------------------

function actSeqNum(s) {
  if (typeof s === 'number') return s;
  var n = parseFloat(s);
  return isNaN(n) ? 999 : n;
}

function stageActs() {
  var list = (S.overview && S.overview.activities ? S.overview.activities : []).filter(function (a) {
    return (a.stage || 1) === STATE.stage;
  });
  return list.slice().sort(function (a, b) {
    return actSeqNum(a.seq) - actSeqNum(b.seq);
  });
}
function matrixRows() {
  if (isMunicipalUser()) {
    var key = homeKey();
    return (S.matrix.rows || []).filter(function (r) { return r.province + '|' + r.municipality === key; });
  }
  return (S.matrix.rows || []).filter(function (r) { return !STATE.prov || r.province === STATE.prov; });
}
/** The rows the Overview and the export summarise: the chosen municipality, else the province filter. */
function overviewRows() {
  if (isMunicipalUser()) {
    var key = homeKey();
    return (S.matrix.rows || []).filter(function (r) { return r.province + '|' + r.municipality === key; });
  }
  var key = homeKey();
  return key ? (S.matrix.rows || []).filter(function (r) { return r.province + '|' + r.municipality === key; }) : matrixRows();
}
function inOverviewScope(p) {
  if (isMunicipalUser()) {
    var key = homeKey();
    return p.province + '|' + p.municipality === key;
  }
  var key = homeKey();
  return key ? p.province + '|' + p.municipality === key : (!STATE.prov || p.province === STATE.prov);
}

/** Activity tallies for the Overview scope, from the matrix rows. */
function scopedPipeline() {
  var rows = overviewRows();
  return stageActs().map(function (a) {
    var t = { expected: 0, complete: 0, noAttendees: 0, notEncoded: 0, backlog: 0, attendees: 0, attendanceEncoded: 0 };
    rows.forEach(function (r) {
      var c = r.cells[a.code];
      if (!c) return;
      t.expected += c.expected || 0; t.complete += c.complete || 0; t.noAttendees += c.noAttendees || 0;
      t.encoded = (t.encoded || 0) + (c.encoded || 0); t.movsReady = (t.movsReady || 0) + (c.movsReady || 0); t.movBacklog = (t.movBacklog || 0) + (c.movBacklog || 0); t.attendanceEncoded += c.attendanceEncoded || 0;
      t.notEncoded += c.notEncoded || 0; t.backlog += c.backlog || 0; t.attendees += c.attendees || 0;
    });
    return Object.assign({ a: a }, t);
  });
}
function progressBar(ok, warn, total) {
  var w = function (v) { return total ? Math.max(0, Math.min(100, v / total * 100)).toFixed(1) : 0; };
  return '<span class="bar" role="img" aria-label="' + attr(ok + ' compliant, ' + warn + ' needing review, of ' + total) + '">' +
    (ok ? '<i class="ok" style="width:' + w(ok) + '%"></i>' : '') + (warn ? '<i class="warn" style="width:' + w(warn) + '%"></i>' : '') + '</span>';
}

function activityProgressSum(items) {
  return items.reduce(function (t, x) {
    ['expected', 'encoded', 'complete', 'movsReady', 'movSubmitted', 'movRequired', 'movBacklog'].forEach(function (k) { t[k] += x[k] || 0; });
    return t;
  }, { expected: 0, encoded: 0, complete: 0, movsReady: 0, movSubmitted: 0, movRequired: 0, movBacklog: 0 });
}
function activityProgressBars(t, stage) {
  t = t || {}; stage = stage || STATE.stage;
  var target = t.expected || 0, tracker = !!LOADED.activityTracker, mov = !!(SNAP && SNAP.movs && SNAP.movs.imported);
  var rows = [{ label: 'Encoded', count: t.encoded || 0, assessed: tracker, css: 'encoding' },
    { label: 'With attendees', count: t.complete || 0, assessed: tracker, css: 'attendance' },
    { label: 'MOVs ready', count: t.movsReady || 0, assessed: movStageAssessed(stage) && mov, css: 'movs', reason: !movStageAssessed(stage) ? 'Not assessed for this stage' : 'Not assessed' }];
  return '<div class="activity-progress-stack">' + rows.map(function (r) {
    var rate = target ? Math.max(0, Math.min(100, r.count / target * 100)) : 0;
    var value = r.assessed ? n(r.count) + '/' + n(target) + ' · ' + (target ? rate.toFixed(1).replace(/\.0$/, '') + '%' : 'N/A') : r.reason || 'Not assessed';
    return '<div class="activity-progress-row ' + r.css + '"><div class="activity-progress-label"><span>' + r.label + '</span><span>' + value + '</span></div>' +
      '<div class="activity-progress-track" role="img" aria-label="' + attr(r.label + ': ' + value) + '"><i style="width:' + (r.assessed ? rate : 0) + '%"></i></div></div>';
  }).join('') + '</div>';
}
// ---- CRIP activity map (KCIS prerequisites) ----------------------------------
// From the KCIS activity library export of 4 Dec 2026 (PCRP activity class): each activity's
// KCIS ID, level and Prerequisite Ids. KCIS lists the prerequisites but does not enforce them.
var CRIP_KCIS = {
  1: { name: 'MResT organizational meeting', level: 'M', pre: [] },
  2: { name: '1st BA', level: 'B', pre: [1] },
  16: { name: 'PRVA – Community profiling', level: 'B', pre: [2, 1] },
  17: { name: 'PRVA – Community walk-through', level: 'B', pre: [16, 2, 1] },
  18: { name: 'PRVA – Community mapping', level: 'B', pre: [17, 16, 2, 1] },
  19: { name: 'PRVA – FGD', level: 'B', pre: [18, 17, 16, 2, 1] },
  3: { name: 'BRVA workshop', level: 'B', pre: [19, 18, 17, 16, 2, 1] },
  4: { name: 'Municipal resilience planning', level: 'M', pre: [3, 19, 18, 17, 16, 2, 1] },
  5: { name: 'BDC meeting: MRP feedback', level: 'B', pre: [4, 3, 19, 18, 17, 16, 2, 1] },
  50: { name: 'MRP appraisal (RPMO)', level: 'R', pre: [] },
  6: { name: '2nd BA', level: 'B', pre: [5, 4, 3, 19, 18, 17, 16, 2, 1] },
  7: { name: 'CSPMC training', level: 'M', pre: [6, 5, 4, 3, 19, 18, 17, 16, 2, 1] },
  8: { name: 'SP development workshop', level: 'M', pre: [7, 6, 5, 4, 3, 19, 18, 17, 16, 2, 1] },
  9: { name: '3rd BA', level: 'B', pre: [8, 7, 6, 5, 4, 3, 19, 18, 17, 16, 2, 1] },
  10: { name: 'MResT Technical Desk Review', level: 'M', pre: [9, 8, 7, 6, 5, 4, 3, 19, 18, 17, 16, 2, 1] },
  11: { name: 'Formation of O&M groups', level: 'B', pre: [10, 9, 8, 7, 6, 5, 4, 3, 19, 18, 17, 16, 2, 1] },
  12: { name: 'Community finance training', level: 'M', pre: [10, 9, 8, 7, 6, 5, 4, 3, 19, 18, 17, 16, 2, 1] },
  13: { name: 'Community infrastructure training', level: 'M', pre: [10, 9, 8, 7, 6, 5, 4, 3, 19, 18, 17, 16, 2, 1] },
  14: { name: 'Community procurement training', level: 'M', pre: [10, 9, 8, 7, 6, 5, 4, 3, 19, 18, 17, 16, 2, 1] },
  20: { name: 'O&M workshop (barangay)', level: 'B', pre: [1, 2, 16, 17, 18, 19, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] },
  48: { name: 'O&M workshop (municipal)', level: 'M', pre: [] },
  21: { name: 'BDC meeting: 2nd and final tranche', level: 'B', pre: [1, 2, 16, 17, 18, 19, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 20] },
  15: { name: 'Barangay accountability reporting', level: 'B', pre: [1, 2, 16, 17, 18, 19, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 20, 21] },
  22: { name: 'Functionality audit', level: 'B', pre: [1, 2, 16, 17, 18, 19, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 20, 21, 15] },
  23: { name: 'Project turnover', level: 'B', pre: [1, 2, 16, 17, 18, 19, 3, 4, 5, 6, 8, 7, 9, 10, 11, 12, 13, 14, 20, 21, 15, 22] },
  24: { name: '4th BA: final feedbacking and reporting', level: 'B', pre: [1, 2, 16, 17, 18, 19, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 20, 21, 15, 22, 23] },
  25: { name: 'Municipal sustainability and accountability reporting (year 3)', level: 'M', pre: [1, 2, 16, 17, 18, 19, 3, 5, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 20, 21, 15, 22, 23, 24] }
};
// The CRIP stages as chains of direct prerequisites; `fork` steps run side by side, and `side` ones have none set in KCIS.
var CRIP_STAGES = [
  { stage: 1, title: 'PRVA and resilience planning', chain: [1, 2, 16, 17, 18, 19, 3, 4, 5], side: [50] },
  { stage: 2, title: 'Sub-project development', chain: [6, 7, 8, 9, 10], fork: [11, 12, 13, 14],
    forkNote: 'After the Technical Desk Review these four can run side by side; each needs only steps 1–10. The three community trainings are Stage 3 (SM7 Annex K item 14).' },
  { stage: 3, title: 'Sub-project implementation', from: 'All of 11–14', chain: [20, 21], side: [48] },
  { stage: 4, title: 'Accountability and closing', chain: [15, 22, 23, 24, 25] }
];
var CRIP_LEVELS = { M: 'Municipal', B: 'Barangay', R: 'Regional (RPMO)' };
/** One step of the map: its KCIS ID, name, level, its KCIS prerequisites, and the field conduct this tool has for it. */
function cripStep(id, byCode) {
  var k = CRIP_KCIS[id], code = typeof MOV_ACTIVITY_IDS !== 'undefined' ? MOV_ACTIVITY_IDS[String(id)] : '', a = code && byCode[code];
  var field = a ? a.field : '', fieldCss = field === 'Completed' ? 'done' : field === 'On-going' ? 'now' : field ? 'later' : 'none';
  var needs = k.pre.length ? 'Needs, per KCIS: ' + k.pre.map(function (p) { return p + ' ' + CRIP_KCIS[p].name; }).join('; ') : 'No prerequisite set in KCIS';
  var title = 'KCIS activity ' + id + ' · ' + CRIP_LEVELS[k.level] + ' · ' + (field ? 'Field conduct: ' + field : 'No field conduct set in this tool') + '\n' + needs;
  return '<li class="crip-step crip-' + k.level.toLowerCase() + (k.pre.length ? '' : ' crip-nopre') + '" title="' + attr(title) + '">' +
    '<span class="crip-id">' + id + '</span><span class="crip-name">' + esc(k.name) + '</span>' +
    '<span class="crip-field crip-f-' + fieldCss + '">' + esc(field || 'No field conduct') + '</span></li>';
}
function cripMapHtml(acts) {
  var byCode = {}; (acts || []).forEach(function (a) { byCode[a.code] = a; });
  var arrow = '<li class="crip-arrow" aria-hidden="true">→</li>';
  var stages = CRIP_STAGES.map(function (s) {
    var chain = s.chain.map(function (id) { return cripStep(id, byCode); }).join(arrow);
    return '<section class="crip-stage" aria-label="Stage ' + s.stage + '"><h3>Stage ' + s.stage + ' · ' + esc(s.title) + '</h3>' +
      '<ol class="crip-chain">' + (s.stage > 1 ? '<li class="crip-from">' + esc(s.from || 'After Stage ' + (s.stage - 1)) + '</li>' + arrow : '') + chain + '</ol>' +
      (s.fork ? '<p class="crip-note">' + esc(s.forkNote) + '</p><ul class="crip-fork">' + s.fork.map(function (id) { return cripStep(id, byCode); }).join('') + '</ul>' : '') +
      (s.side ? '<ul class="crip-side">' + s.side.map(function (id) { return cripStep(id, byCode); }).join('') + '</ul>' : '') + '</section>';
  }).join('');
  return '<div class="card crip-card">' +
    '<div class="card-head" style="margin-bottom:8px"><div><h2>CRIP Activity Map</h2>' +
      '<div class="muted">Every PCRP activity in KCIS in prerequisite order, from the KCIS activity library (4 Dec 2026), with the field conduct set above. Hover a step for its KCIS prerequisites.</div></div></div>' +
    '<div class="crip-legend"><span><i class="crip-key crip-m"></i>Municipal</span><span><i class="crip-key crip-b"></i>Barangay</span><span><i class="crip-key crip-nopre"></i>No prerequisite set in KCIS</span><span>Number = KCIS activity ID</span></div>' +
    stages +
    '<ul class="crip-notes">' +
      '<li>KCIS lists these prerequisites but does not enforce them, so an activity can be encoded out of order; the tool’s sequence check flags it.</li>' +
      '<li>The MRP appraisal (50) and the municipal O&amp;M workshop (48) have no prerequisite set in KCIS. SM1 para. 38 places the appraisal before the 2nd BA.</li>' +
      '<li>Stage 3 in this tool still follows SM7 Annex K: one training workshop for CVs, Community Procurement and Sub-Project Implementation. KCIS has three community trainings (12–14), and procurement and SP implementation are not KCIS activities.</li>' +
    '</ul></div>';
}


// ---- events -------------------------------------------------------------------

// The shell's own controls. These are the unprefixed names: the app frame owns
// them, every page module namespaces its own (see registerActions in actions.js).
registerActions('app.js', {
  owns: ['baseline-reset', 'dqa-jump', 'dqa-return', 'evaldate-clear', 'field', 'go', 'health-open',
    'home-cancel', 'home-edit', 'home-save', 'im-evaldate', 'muni', 'open-lacking', 'open-updates',
    'p-open', 'prov', 'prov-select', 'role-pick', 'sec-', 'st-reset', 'st-sort', 'stage', 'update-'],
  // Handled by a listener on their own container, not by the dispatcher:
  // the role cards inside the scope dialog, the stage switch in the tab band,
  // and the scope pill in the footer.
  scoped: ['dlg-role-pick', 'global-stage', 'open-scope'],
  click: appClickAction,
  change: appChangeAction
});

function appClickAction(act, v, t, ev) {
  if (t.tagName === 'SELECT') return;
  if (act === 'stage') { STATE.stage = Number(v); renderPage(); }
  else if (act === 'prov') { STATE.prov = v || ''; renderPage(); updateTabBadges(); }
  else if (act === 'go') go(v);
  else if (act === 'muni') openMuni(v);
  else if (act === 'health-open') {
    S.healthOpen = {}; S.healthOpen[v] = true;
    S.healthScope = homeKey() ? 'm:' + homeKey() : (STATE.prov ? 'p:' + STATE.prov : '');
    S.healthView = 'check'; S.healthSeverity = 'all'; go('health');
  }
  else if (act === 'home-edit') { openScopeDialog(); }
  else if (act === 'home-cancel') { STATE.editHome = false; renderHome(); }
  else if (act === 'role-pick') { STATE.pendingRole = v; renderHome(); }
  else if (act === 'home-save') {
    var sel = $('home-select');
    var r = STATE.pendingRole || userRole() || 'pea_mdm';
    if (r === 'pea_mdm') {
      saveHome(sel ? sel.value : '', 'pea_mdm');
    } else {
      saveHome('REGION', 'rpmo');
    }
  }
  else if (act === 'p-open') {
    var parts = (v || '').split('#');
    var targetTab = parts[0] || 'attendees';
    var bkey = parts[1] || '';
    var sub = parts[2] || '';
    if (targetTab === 'attendees' || targetTab === 'households') {
      profileOpenLocation(bkey, sub, !!sub);
    } else if (targetTab === 'volunteers') {
      if (sub === 'BREST') {
        if (typeof BRT_STATE !== 'undefined') { BRT_STATE.brgy = bkey; }
        go('brest');
      } else if (sub === 'CSPMC' || sub === 'CMSC' || sub === 'STAGE2') {
        if (typeof CSPMC_STATE !== 'undefined') { CSPMC_STATE.brgy = bkey; }
        go('cspmc');
      } else {
        if (typeof VOL_STATE !== 'undefined') { VOL_STATE.brgy = bkey; VOL_STATE.body = sub || 'all'; }
        go('volunteers');
      }
    } else {
      go(targetTab);
    }
  }
  else if (act === 'dqa-jump') {
    var checkId = t.getAttribute('data-check') || '';
    var bkey = t.getAttribute('data-brgy') || '';
    var muniKey = t.getAttribute('data-muni') || '';
    var actCode = t.getAttribute('data-actcode') || '';
    var nameVal = t.getAttribute('data-name') || t.getAttribute('data-search') || '';
    var source = t.getAttribute('data-source') || '';
    var bodyVal = t.getAttribute('data-body') || '';
    var problem = t.getAttribute('data-problem') || '';
    var count = t.getAttribute('data-count') || '';

    var checkLabel = (typeof DH_SHORT !== 'undefined' && DH_SHORT[checkId]) ? DH_SHORT[checkId] : checkId;
    STATE.dqaOrigin = {
      checkId: checkId,
      bkey: bkey,
      muniKey: muniKey,
      label: checkLabel,
      count: count
    };

    if (checkId === 'quorum' || checkId === 'hhcounts' || checkId === 'hhattendance') {
      profileOpenLocation(bkey || muniKey, actCode || 'BA1', !!bkey);
    } else if (checkId === 'activityrepeat' || checkId === 'summaryfigures' || checkId === 'late' || checkId === 'dates' || checkId === 'multidate' || checkId === 'attdup' || checkId === 'sex' || checkId === 'unmapped') {
      // The profile's attendance panel shows the source rows, dates and counts behind these findings.
      profileOpenLocation(bkey || muniKey, actCode, !!actCode);
    } else if (checkId === 'names') {
      if (source === 'Volunteers') {
        if (typeof VOL_STATE !== 'undefined') {
          if (bkey) VOL_STATE.brgy = bkey;
        }
        go('volunteers');
      } else profileOpenLocation(bkey || muniKey, actCode, !!actCode);
    } else if (checkId === 'sequence') {
      profileOpenLocation(bkey || muniKey, '', false);
    } else if (checkId === 'cv_missing') {
      if (typeof BRT_STATE !== 'undefined' && bkey) {
        BRT_STATE.brgy = bkey;
        BRT_STATE.status = 'all';
      }
      go('brest');
    } else if (checkId === 'cv_sfmsc' || checkId === 'cv_tagging' || checkId === 'cv_gaps') {
      if (typeof VOL_STATE !== 'undefined') {
        if (bkey) VOL_STATE.brgy = bkey;
        if (bodyVal) VOL_STATE.body = bodyVal;
        if (problem === 'No committee') VOL_STATE.flag = 'nocommittee';
        else if (problem && problem.indexOf('Tagged to') !== -1) VOL_STATE.flag = 'otherbody';
        else if (problem === 'No name') VOL_STATE.flag = 'noname';
        else if (problem === 'Sex not recorded') VOL_STATE.flag = 'nosex';
        else if (problem === 'Listed more than once') VOL_STATE.flag = 'duplicate';
        else if (problem) VOL_STATE.flag = 'has_flags';
      }
      go('volunteers');
    } else if (checkId === 'baseline') {
      go('settings');
      var sec = $('sec-baseline');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      go('health');
    }
    toast('Inspecting findings from DQA Audit (' + checkLabel + ').');
  }
  else if (act === 'dqa-return') {
    var orig = STATE.dqaOrigin;
    STATE.dqaOrigin = null;
    go('health');
    if (orig && orig.checkId && typeof S !== 'undefined') {
      S.healthOpen = S.healthOpen || {};
      S.healthOpen[orig.checkId] = true;
      if (typeof renderHealth === 'function') renderHealth();
      setTimeout(function () {
        var el = document.querySelector('.dh-check.sev-critical.is-open, .dh-check.sev-verify.is-open, .dh-check.is-open');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    }
  }
  else if (act === 'st-sort') {
    var col = t.getAttribute('data-col');
    if (STATE.settingsSort.col === col) {
      STATE.settingsSort.dir = STATE.settingsSort.dir === 'asc' ? 'desc' : 'asc';
    } else {
      STATE.settingsSort.col = col;
      STATE.settingsSort.dir = 'asc';
    }
    renderSettings();
  }
  else if (act === 'st-reset') { STATE.settingsSearch = ''; renderSettings(); }
  else if (act === 'baseline-reset') { var p = prefs(); delete p.baseline; savePrefs(p); toast('Using the built-in baseline.'); afterSettingsChange(); }
  else if (act === 'evaldate-clear') { var q = prefs(); delete q.evalDate; delete q.evalDateFromSave; savePrefs(q); afterSettingsChange(); }
  else if (act === 'update-check') { checkForUpdates(true); }
  else if (act === 'update-download') { downloadAppUpdate(); }
  else if (act === 'open-updates') {
    go('settings');
    setTimeout(function () {
      var sec = $('sec-updates');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }
  else if (act === 'update-feed-toggle') {
    var cfg = $('update-feed-config');
    if (cfg) cfg.style.display = cfg.style.display === 'none' ? 'block' : 'none';
  }
  else if (act === 'update-feed-save') {
    var inp = $('st-update-url');
    if (inp) {
      var p = prefs();
      p.updateUrl = inp.value.trim();
      savePrefs(p);
      toast('Update feed URL saved.');
      renderSettings();
    }
  }
  else if (act === 'update-feed-reset') {
    var p = prefs();
    delete p.updateUrl;
    savePrefs(p);
    toast('Reset to official update feed.');
    renderSettings();
  }
  else if (act === 'update-demo') {
    UPDATE_STATE.checking = false;
    UPDATE_STATE.error = null;
    UPDATE_STATE.result = {
      updateAvailable: true,
      remote: {
        version: '2.17.0',
        releaseDate: today(),
        title: 'Caraga PCRP Progress Tracker Tool v2.17.0',
        fileSize: '1125 KB',
        notes: [
          'Preview simulation: next-generation real-time multi-user telemetry and export sync',
          'Automated data validation rules for Stage 3 community procurement sub-projects'
        ],
        downloadUrl: 'https://raw.githubusercontent.com/hidalgokimjohn/pcrp-monitor-desktop/main/dist/PCRP%20Encoding%20and%20Data%20Quality%20Assessment%20Tool.html',
        releaseUrl: 'https://github.com/hidalgokimjohn/pcrp-monitor-desktop'
      }
    };
    toast('Simulated v2.17.0 update available!');
    renderSettings();
    updateTabBadges();
    renderStatus();
    renderBrandUpdateStatus();
  }
  else if (act === 'sec-lock-now') {
    if (typeof PCRP_CRYPTO !== 'undefined') PCRP_CRYPTO.lockSession('Manual lock triggered by user.');
  }
  else if (act === 'sec-setup-pin' || act === 'sec-change-pin') {
    var p1 = prompt('Enter a 4-to-8 digit PIN to protect this workstation session:');
    if (!p1) return;
    if (p1.length < 4) { alert('PIN must be at least 4 digits.'); return; }
    var p2 = prompt('Confirm your 4-to-8 digit PIN:');
    if (p1 !== p2) { alert('PIN confirmation did not match.'); return; }
    PCRP_CRYPTO.setPin(p1).then(function () {
      toast('Workstation security PIN enabled (AES-GCM-256 active).');
      renderSettings();
    }).catch(function (e) { toast(e.message); });
  }
  else if (act === 'sec-disable') {
    if (confirm('Disable PIN lock and storage encryption for this browser?')) {
      PCRP_CRYPTO.disableSecurity();
      toast('PIN lock disabled.');
      renderSettings();
    }
  }
  else if (act === 'open-lacking') {
    var bkey = t.getAttribute('data-brgy') || (t.closest('[data-brgy]') && t.closest('[data-brgy]').getAttribute('data-brgy'));
    openLackingModal(bkey);
  }
}
document.addEventListener('keydown', function (ev) {
  if (ev.key === 'Enter' && ev.target && ev.target.id === 'lock-pin-input') {
    var btn = $('btn-unlock-session');
    if (btn) btn.click();
    return;
  }
  if (ev.key === 'Enter' || ev.key === ' ') {
    var th = ev.target && ev.target.closest && ev.target.closest('th.sortable');
    if (th) { ev.preventDefault(); th.click(); return; }
  }
});
function appChangeAction(act, v, t, ev) {
  if (act === 'prov-select') { STATE.prov = t.value; renderPage(); updateTabBadges(); }
  else if (act === 'im-evaldate') {
    var q = prefs(); q.evalDate = t.value || ''; delete q.evalDateFromSave; savePrefs(q);
    if (STATE.computed) computeAndShow(null); else renderImport();
  }
  else if (act === 'field') {
    var p = prefs(); p.field = p.field || {}; p.field[t.getAttribute('data-v')] = t.value; savePrefs(p);
    toast('Field conduct saved' + (STATE.computed ? '; recomputing.' : '.')); afterSettingsChange();
  }
}

// Close <dialog> when clicking its backdrop
['memo-dialog', 'person-dialog', 'scope-dialog', 'delta-dialog', 'lacking-dialog'].forEach(function (id) {
  var dlg = $(id);
  if (dlg) dlg.addEventListener('click', function (ev) {
    if (ev.target === dlg) dlg.close();
  });
});

if ($('btn-theme')) $('btn-theme').addEventListener('click', toggleTheme);
// Masthead utility row: today's date, as in the Apps Script UI kit.
if ($('masthead-date')) $('masthead-date').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
// The sticky tab band wraps to two rows on narrower laptops: publish its real height
// (--band-h) so the sticky Settings sidebar and section anchors clear it.
if (typeof ResizeObserver === 'function' && $('tabs')) {
  new ResizeObserver(function () { document.documentElement.style.setProperty('--band-h', $('tabs').offsetHeight + 'px'); }).observe($('tabs'));
}
$('tabs').addEventListener('click', function (ev) {
  var trigger = ev.target.closest('.tab-group-trigger');
  if (trigger && !trigger.disabled) {
    var group = trigger.closest('.nav-tab-group');
    if (group) {
      var wasOpen = group.classList.contains('open');
      Array.prototype.forEach.call(document.querySelectorAll('.nav-tab-group.open'), function (g) {
        g.classList.remove('open');
      });
      if (!wasOpen) group.classList.add('open');
    }
    return;
  }
  var b = ev.target.closest('button[data-page]');
  if (b && !b.disabled) {
    Array.prototype.forEach.call(document.querySelectorAll('.nav-tab-group.open'), function (g) {
      g.classList.remove('open');
    });
    go(b.getAttribute('data-page'));
  }
});

document.addEventListener('click', function (ev) {
  // Close nav-tab-group dropdowns if clicking outside
  if (!ev.target.closest('.nav-tab-group')) {
    Array.prototype.forEach.call(document.querySelectorAll('.nav-tab-group.open'), function (g) {
      g.classList.remove('open');
    });
  }
  // In-page sub-navigation tabs quick switch
  var subBtn = ev.target.closest('.sub-nav-btn[data-go]');
  if (subBtn) {
    var target = subBtn.getAttribute('data-go');
    if (target) go(target);
    return;
  }
  // Settings sidebar menu anchor links
  var navItem = ev.target.closest('.settings-nav-item, a[data-target^="sec-"]');
  if (navItem) {
    var targetId = navItem.getAttribute('data-target') || (navItem.getAttribute('href') || '').replace('#', '');
    var targetSec = targetId ? $(targetId) : null;
    if (targetSec) {
      ev.preventDefault();
      Array.prototype.forEach.call(document.querySelectorAll('.settings-nav-item'), function (el) {
        var match = el === navItem || el.getAttribute('data-target') === targetId;
        el.classList.toggle('active', match);
      });
      targetSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  // Unlock workspace button in lock overlay
  if (ev.target && (ev.target.id === 'btn-unlock-session' || ev.target.closest('#btn-unlock-session'))) {
    var inp = $('lock-pin-input');
    var pin = inp ? inp.value.trim() : '';
    if (!pin) return;
    if (typeof PCRP_CRYPTO !== 'undefined') {
      PCRP_CRYPTO.unlockSession(pin).then(function (ok) {
        if (ok) {
          toast('Workspace unlocked.');
          var err = $('lock-error');
          if (err) err.style.display = 'none';
          if (typeof savedRestore === 'function') {
            savedRestore().then(function (restored) {
              if (restored && SAVED.current) {
                setTimeout(function () {
                  toast('Opened the data saved on this PC: as of ' + SAVED.current.pullDate + '.');
                }, 600);
              }
            });
          }
        } else {
          var err2 = $('lock-error');
          if (err2) {
            err2.textContent = 'Incorrect PIN. Please try again.';
            err2.style.display = 'block';
          }
          if (inp) { inp.value = ''; inp.focus(); }
        }
      });
    }
    return;
  }
});
$('btn-import-top').addEventListener('click', function () { go('settings'); });
restoreGlobalStage(); syncStageSwitch();
$('stage-switch').addEventListener('click', function (event) {
  var b = event.target.closest('button[data-act="global-stage"]');
  if (b && !b.disabled && Number(b.getAttribute('data-v')) !== STATE.stage) setGlobalStage(b.getAttribute('data-v'));
});
$('btn-export').addEventListener('click', exportExcel);
$('btn-compute').addEventListener('click', function () { computeAndShow('profile'); });
var btnComputeSide = $('btn-compute-side');
if (btnComputeSide) btnComputeSide.addEventListener('click', function () { computeAndShow('profile'); });
$('btn-clear').addEventListener('click', function () {
  delete TABS.Raw_SFM; if (typeof SFM_CACHE !== 'undefined') SFM_CACHE = null;
  delete TABS.Raw_BA_Participation;
  delete TABS.Raw_MOVs; MOV_CACHE = null; delete TABS.Raw_Activity_Tracker; delete TABS.Raw_Participants; delete TABS.Raw_HH_Participation; delete TABS.Raw_Volunteers;
  LOADED = {}; IMPORT_ERRORS = []; STATE.computed = false; SNAP = null; S.overview = null; S.matrix = null; PEOPLE = null;
  // The saved exports go too; earlier pulls and verification tags stay until "Forget saved data".
  SAVED.current = null;
  if (typeof savedTx === 'function') savedTx('readwrite', function (s) { s.delete('current'); }).then(renderSavedBar).catch(function () {});
  try {
    localStorage.removeItem('pcrp_save_current');
    sessionStorage.removeItem('pcrp_save_current');
  } catch (e) {}
  setTabsEnabled(false); renderStatus(); renderImport(); updateTabBadges();
});
$('file-input').addEventListener('change', function () { handleFiles(this.files); this.value = ''; });
var drop = $('drop');
['dragenter', 'dragover'].forEach(function (e) {
  drop.addEventListener(e, function (ev) {
    ev.preventDefault();
    drop.classList.add('over');
    if (hasGsap()) gsap.to(drop, { scale: 1.012, duration: 0.2, ease: 'power1.out' });
  });
});
['dragleave', 'drop'].forEach(function (e) {
  drop.addEventListener(e, function (ev) {
    ev.preventDefault();
    drop.classList.remove('over');
    if (hasGsap()) gsap.to(drop, { scale: 1, duration: 0.2, ease: 'power1.out', clearProps: 'transform' });
  });
});
drop.addEventListener('drop', function (ev) { handleFiles(ev.dataTransfer && ev.dataTransfer.files); });
// a file dropped anywhere on the window should not open in the browser
['dragover', 'drop'].forEach(function (e) { window.addEventListener(e, function (ev) { ev.preventDefault(); }); });
$('memo-copy').addEventListener('click', function () {
  var ta = $('memo-text'); ta.select();
  (navigator.clipboard ? navigator.clipboard.writeText(ta.value) : Promise.reject()).then(function () { toast('Memo copied.'); })
    .catch(function () { document.execCommand('copy'); toast('Memo copied.'); });
});
$('memo-save').addEventListener('click', function () {
  saveBlob(new Blob([$('memo-text').value], { type: 'text/plain;charset=utf-8' }), 'PCRP_data_health_memo_' + stamp() + '.txt');
});

var tabPrev = $('memo-tab-preview'), tabRaw = $('memo-tab-raw'), pnlPrev = $('memo-preview'), taText = $('memo-text');
if (tabPrev && tabRaw && pnlPrev && taText) {
  tabPrev.addEventListener('click', function () {
    tabPrev.classList.add('active');
    tabRaw.classList.remove('active');
    pnlPrev.style.display = 'block';
    taText.style.display = 'none';
  });
  tabRaw.addEventListener('click', function () {
    tabRaw.classList.add('active');
    tabPrev.classList.remove('active');
    pnlPrev.style.display = 'none';
    taText.style.display = 'block';
    taText.select();
  });
}
var btnPrint = $('memo-print');
if (btnPrint) {
  btnPrint.addEventListener('click', function () {
    window.print();
  });
}

var homeChip = $('home-chip');
if (homeChip) {
  homeChip.addEventListener('click', function () { openScopeDialog(); });
}
var footerScopePill = $('footer-scope-pill');
if (footerScopePill) {
  footerScopePill.addEventListener('click', function (ev) {
    if (ev.target.closest('[data-act="open-scope"]')) openScopeDialog();
  });
}

function initSettingsScrollSpy() {
  if (typeof IntersectionObserver === 'undefined') return;
  var sections = document.querySelectorAll('.settings-section');
  if (!sections.length) return;
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        var id = entry.target.id;
        Array.prototype.forEach.call(document.querySelectorAll('.settings-nav-item'), function (item) {
          item.classList.toggle('active', item.getAttribute('data-target') === id);
        });
      }
    });
  }, {
    rootMargin: '-15% 0px -60% 0px'
  });
  sections.forEach(function (sec) { observer.observe(sec); });

  window.addEventListener('scroll', function () {
    if (STATE.page !== 'settings') return;
    if ((window.innerHeight + window.scrollY) >= (document.documentElement.scrollHeight - 48)) {
      Array.prototype.forEach.call(document.querySelectorAll('.settings-nav-item'), function (item) {
        item.classList.toggle('active', item.getAttribute('data-target') === 'sec-about');
      });
    }
  }, { passive: true });
}

// ---- start ----------------------------------------------------------------------
refreshIcons(document);
applyTheme();
loadReferenceTables();
applyHomeScope();
renderSettings();
renderStatus();
updateTabBadges();
renderBrandUpdateStatus();
initSettingsScrollSpy();
initTooltipEngine();
var secPrefs = typeof PCRP_CRYPTO !== 'undefined' ? PCRP_CRYPTO.getSecurityPrefs() : null;
if (secPrefs && secPrefs.enabled && secPrefs.pinHash) {
  PCRP_CRYPTO.lockSession('Workstation session protected by PIN.');
}
// after the computation's own 'Findings ready' message, so this one is the one left on screen
savedRestore().then(function (restored) {
  if (restored === true) {
    setTimeout(function () {
      toast('Opened the data saved on this PC: as of ' + (SAVED.current ? SAVED.current.pullDate : '') + '. Drop newer exports to replace it.');
    }, 800);
  }
});

// Auto-flush pending data when navigating away or refreshing
window.addEventListener('beforeunload', function () {
  if (typeof savedSaveCurrent === 'function') savedSaveCurrent();
});
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState === 'hidden' && typeof savedSaveCurrent === 'function') {
    savedSaveCurrent();
  }
});

// Network listeners for offline/online transitions and background update check
window.addEventListener('online', function () {
  toast('Internet connection detected.');
  var badge = $('net-status-badge');
  if (badge) {
    badge.className = 'pill good';
    badge.innerHTML = '<span class="status-dot" style="background:#16a34a"></span> Online';
  }
  renderBrandUpdateStatus();
  checkForUpdates(false);
});

window.addEventListener('offline', function () {
  toast('Offline mode active (field ready).');
  var badge = $('net-status-badge');
  if (badge) {
    badge.className = 'pill idle';
    badge.innerHTML = '<span class="status-dot" style="background:var(--idle-text)"></span> Offline (Field Mode)';
  }
  renderBrandUpdateStatus();
});

// Always check for updates on startup when online
if (typeof navigator !== 'undefined' && navigator.onLine) {
  setTimeout(function () {
    checkForUpdates(false);
  }, 1200);
}

// Background poll: automatically check for new modules/versions every 30 minutes when online
setInterval(function () {
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    checkForUpdates(false);
  }
}, 30 * 60 * 1000);
