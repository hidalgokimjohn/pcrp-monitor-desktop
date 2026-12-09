// ---- Guides: step-by-step walkthroughs, one per module ----------------------------------------------
// A guide highlights one part of the page at a time and explains it, with Back / Next. The page stays usable
// underneath, so the user can follow along (drop a file, pick a municipality) while the guide is open.
// Each step: { target: CSS selector or function returning an element (none = a centred card), title, body: HTML
// or function returning HTML, before: optional function run first (open a page, a section) }. A step whose
// target is not on the page falls back to `fallback` (another selector), else to a centred card.

var GUIDES = {
  import: {
    title: 'How to import KCIS exports',
    blurb: 'Set your scope, drop the KCIS exports, set the pull date and show the findings.',
    steps: [
      { title: 'Import KCIS exports, step by step',
        body: '<p>This guide walks through bringing the KCIS exports into the tool, from choosing your municipality to showing the findings.</p>' +
          '<p>The files are read on this PC; nothing is uploaded. You can keep using the page while the guide is open, so drop your files as you go.</p>' +
          '<p class="guide-keys">Use <b>Next</b> and <b>Back</b>, or the ← → keys. <b>Esc</b> closes the guide.</p>' },
      { target: '#btn-import-top', title: 'Everything starts in Settings & Setup',
        body: '<p>The imports live in <b>Settings &amp; Setup</b>. Come back here whenever you have a newer pull from KCIS.</p>' },
      { target: '#home-card', before: function () { guideOpenSettings('sec-scope'); }, title: '1 · Choose your role and municipality',
        body: '<p><b>PEA / MDM:</b> pick your assigned municipality. The whole tool then shows only that municipality.</p>' +
          '<p><b>Regional RPMO:</b> region-wide, with every monitored municipality.</p>' +
          '<p>You can change it later with <b>Switch Role / Municipality</b>.</p>' },
      { target: '#drop', before: function () { guideOpenSettings('sec-import'); }, title: '2 · Drop the KCIS exports here',
        body: '<p>Download the reports from KCIS as <b>.xlsx</b> or <b>.csv</b>, then drop them here, all at once or one by one, or click the box to browse.</p>' +
          '<p>Keep the files as KCIS gives them. The tool recognises each export by its column headings, so file names and column order do not matter.</p>' },
      { target: '#import-list .import-grid', fallback: '#import-list', before: function () { guideOpenSettings('sec-import'); }, title: 'Which exports to import',
        body: function () { return guideImportKinds(); } },
      { target: '[data-act="im-evaldate"]', fallback: '#sec-pulldate', before: function () { guideOpenSettings(document.querySelector('[data-act="im-evaldate"]') ? 'sec-import' : 'sec-pulldate'); },
        title: '3 · Set the KCIS pull date',
        body: function () {
          return '<p>Enter the day the exports were pulled from KCIS. The 3-day attendance window and the Fix list (new, still open, resolved) go by this date.</p>' +
            '<p>Set it again each time you drop a newer pull.</p>' +
            (typeof LOADED !== 'undefined' && LOADED.activityTracker ? '' : '<p class="guide-note">The date box appears under the file cards once the Activity Tracker is loaded. It is also in <b>KCIS Pull Date</b> in the Settings menu.</p>');
        } },
      { target: '#btn-compute', before: function () { guideOpenSettings('sec-import'); }, title: '4 · Show findings',
        body: '<p>Once the <b>Activity Tracker</b> is loaded, click <b>Show findings</b> to build every page: KPI, Municipality Profile, Volunteers, MResT, SFM, Clearance and DQA.</p>' +
          '<p>After dropping a newer pull, click it again (it then reads <b>Recompute findings</b>).</p>' },
      { target: function () { var bar = document.querySelector('#saved-bar .saved-bar, #saved-bar .msg'); return bar || null; }, fallback: '#import-card',
        before: function () { guideOpenSettings('sec-import'); }, title: 'Your data stays on this PC',
        body: function () {
          var hasBar = !!(document.querySelector && document.querySelector('#saved-bar .saved-bar, #saved-bar .msg'));
          return '<p>The exports are kept in this browser, so the tool opens with them next time.</p>' +
            '<p><b>Save to a file (.pcrp)</b> keeps a copy or moves the data to another PC: drop the .pcrp file into the import box to load it back. ' +
            '<b>Forget saved data</b> removes it from this browser.</p>' +
            (hasBar ? '' : '<p class="guide-note">The saved-data bar appears at the top of Settings once your first export is loaded.</p>');
        } },
      { target: '#btn-clear', before: function () { guideOpenSettings('sec-import'); }, title: 'Starting over',
        body: '<p><b>Clear loaded files</b> removes the exports from this session, for example before loading a different pull.</p>' +
          '<p>A file the tool cannot read is listed in red under the file cards, with the reason.</p>' },
      { title: 'You are ready',
        body: '<p>Import, set the pull date, then <b>Show findings</b>. That is the whole routine for each new KCIS pull.</p>' +
          '<p>Open this guide again any time from <b>Guides</b> in the header.</p>' }
    ]
  }
};
var GUIDE_ORDER = ['import'];
var GUIDE_RUN = null;   // { id, i, el: { spot, card, shade }, timer }

function guideDone(id) { var g = (prefs().guides || {}); return !!g[id]; }
function guideMarkDone(id) { var p = prefs(); p.guides = Object.assign({}, p.guides || {}); p.guides[id] = today(); savePrefs(p); }
function guideStep(id, i) { var g = GUIDES[id]; return g && g.steps[i] || null; }
function guideText(v) { return typeof v === 'function' ? v() : v || ''; }

/** Opens Settings & Setup at a section, as its sidebar menu does. */
function guideOpenSettings(section) {
  if (typeof STATE !== 'undefined' && STATE.page !== 'settings' && typeof go === 'function') go('settings');
  var sec = section && document.getElementById(section);
  if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'start' });
}
/** The exports, required first, each with whether it is loaded now. */
function guideImportKinds() {
  var kinds = [['activityTracker', true, 'attendance and household counts of every activity'], ['movs', true, 'the MOV attachments uploaded in KCIS'],
    ['baParticipation', false, 'barangay assembly household participation'], ['volunteers', false, 'BResT, SFMSC and the Stage 2 committees'],
    ['mrest', false, 'MResT members and their offices'], ['sfm', false, 'grievances and PINCOs for the SFM page']];
  var info = typeof KIND_INFO !== 'undefined' ? KIND_INFO : {}, loaded = typeof LOADED !== 'undefined' ? LOADED : {};
  return '<p>Each card is one KCIS export. It turns <b>✓ Loaded</b> with the file name and the number of rows.</p><ul class="guide-list">' + kinds.map(function (k) {
    var label = info[k[0]] && info[k[0]].label || k[0];
    return '<li><b>' + esc(label) + '</b>' + (k[1] ? ' <span class="guide-req">Required</span>' : ' <span class="guide-opt">Optional</span>') + (loaded[k[0]] ? ' <span class="guide-ok">✓ loaded</span>' : '') + '<br><span>' + esc(k[2]) + '</span></li>';
  }).join('') + '</ul>';
}

/**
 * Where the card goes beside a highlighted box: below when it fits, else above, else centred.
 * rect: the target's box; card: { w, h }; view: { w, h }. Returns { top, left, side }.
 */
function guidePlace(rect, card, view) {
  var gap = 14, pad = 12, maxTop = Math.max(pad, view.h - card.h - pad);
  if (!rect) return { top: Math.max(pad, (view.h - card.h) / 2), left: Math.max(pad, (view.w - card.w) / 2), side: 'center' };
  var left = Math.min(Math.max(pad, rect.left + rect.width / 2 - card.w / 2), Math.max(pad, view.w - card.w - pad));
  if (rect.bottom + gap >= pad && rect.bottom + gap + card.h <= view.h - pad) return { top: rect.bottom + gap, left: left, side: 'below' };
  if (rect.top - gap - card.h >= pad && rect.top - gap <= view.h - pad) return { top: rect.top - gap - card.h, left: left, side: 'above' };
  // Tall or scrolled targets: beside them when there is room, else clamped cleanly inside the viewport.
  var clampedTop = Math.min(Math.max(pad, rect.top), maxTop);
  if (rect.right + gap + card.w <= view.w - pad) return { top: clampedTop, left: rect.right + gap, side: 'right' };
  if (rect.left - gap - card.w >= pad) return { top: clampedTop, left: rect.left - gap - card.w, side: 'left' };
  return { top: rect.bottom < pad ? pad : maxTop, left: left, side: 'over' };
}
function guideTarget(step) {
  if (!step) return null;
  var el = typeof step.target === 'function' ? step.target() : step.target ? document.querySelector(step.target) : null;
  if ((!el || !el.getClientRects().length) && step.fallback) el = document.querySelector(step.fallback);
  return el && el.getClientRects().length ? el : null;
}

function guideStart(id) {
  if (!GUIDES[id]) return;
  guideClose(true);
  var shade = document.createElement('div'); shade.className = 'guide-shade';
  var spot = document.createElement('div'); spot.className = 'guide-spot';
  var card = document.createElement('div'); card.className = 'guide-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'false'); card.setAttribute('aria-labelledby', 'guide-title'); card.tabIndex = -1;
  document.body.appendChild(shade); document.body.appendChild(spot); document.body.appendChild(card);
  GUIDE_RUN = { id: id, i: 0, el: { shade: shade, spot: spot, card: card } };
  // Pages redraw under the guide (a file is dropped, a filter changes): keep the highlight on its target.
  GUIDE_RUN.timer = setInterval(guidePosition, 400);
  window.addEventListener('resize', guidePosition); window.addEventListener('scroll', guidePosition, true);
  document.addEventListener('keydown', guideKey, true);
  guideShow(0);
}
function guideShow(i) {
  if (!GUIDE_RUN) return;
  var g = GUIDES[GUIDE_RUN.id], step = g.steps[i]; if (!step) return;
  GUIDE_RUN.i = i;
  if (step.before) { try { step.before(); } catch (e) {} }
  var last = i === g.steps.length - 1, card = GUIDE_RUN.el.card, bodyHtml = guideText(step.body);
  GUIDE_RUN.bodyHtml = bodyHtml;
  card.innerHTML = '<div class="guide-head"><span class="guide-eyebrow">' + esc(g.title) + ' · ' + (i + 1) + ' of ' + g.steps.length + '</span>' +
      '<button type="button" class="guide-x" data-act="guide-close" aria-label="Close the guide">×</button></div>' +
    '<div class="guide-dots" aria-hidden="true">' + g.steps.map(function (s, k) { return '<i class="' + (k === i ? 'on' : k < i ? 'past' : '') + '"></i>'; }).join('') + '</div>' +
    '<h3 id="guide-title">' + esc(step.title) + '</h3><div class="guide-body" aria-live="polite">' + bodyHtml + '</div>' +
    '<div class="guide-foot">' + (last ? '<span></span>' : '<button type="button" class="link" data-act="guide-close">Skip guide</button>') +
      '<span class="guide-nav">' + (i ? '<button type="button" class="btn ghost btn-sm" data-act="guide-back">Back</button>' : '') +
      '<button type="button" class="btn primary btn-sm" data-act="' + (last ? 'guide-finish' : 'guide-next') + '">' + (last ? 'Done' : 'Next') + '</button></span></div>';
  var target = guideTarget(step);
  GUIDE_RUN.target = target;
  if (target && target.scrollIntoView) target.scrollIntoView({ block: 'center', inline: 'nearest' });
  guidePosition();
  var next = card.querySelector('[data-act="guide-next"], [data-act="guide-finish"]'); if (next) next.focus({ preventScroll: true });
}
function guidePosition() {
  if (!GUIDE_RUN) return;
  var step = guideStep(GUIDE_RUN.id, GUIDE_RUN.i), el = GUIDE_RUN.el, target = guideTarget(step);
  if (step && typeof step.body === 'function') {
    var nextHtml = guideText(step.body);
    if (nextHtml !== GUIDE_RUN.bodyHtml) {
      GUIDE_RUN.bodyHtml = nextHtml;
      var bodyEl = el.card.querySelector && el.card.querySelector('.guide-body');
      if (bodyEl) bodyEl.innerHTML = nextHtml;
    }
  }
  if (target && target !== GUIDE_RUN.target) {
    GUIDE_RUN.target = target;
    if (target.scrollIntoView) target.scrollIntoView({ block: 'center', inline: 'nearest' });
  }
  var view = { w: window.innerWidth, h: window.innerHeight }, rect = null;
  if (target) {
    var r = target.getBoundingClientRect(), pad = 6;
    rect = { top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: r.height + pad * 2, bottom: r.bottom + pad, right: r.right + pad };
    el.spot.style.cssText = 'top:' + rect.top + 'px;left:' + rect.left + 'px;width:' + rect.width + 'px;height:' + rect.height + 'px';
  }
  el.spot.hidden = !target; el.shade.hidden = !!target;   // a centred card dims the whole page; a highlight dims around it
  var place = guidePlace(rect, { w: el.card.offsetWidth || 380, h: el.card.offsetHeight || 220 }, view);
  el.card.style.top = Math.round(place.top) + 'px'; el.card.style.left = Math.round(place.left) + 'px';
  el.card.setAttribute('data-side', place.side);
}
function guideKey(e) {
  if (!GUIDE_RUN) return;
  if (document.querySelector && document.querySelector('dialog[open]')) return;
  var tag = (e.target && e.target.tagName || '').toLowerCase();
  if (e.key === 'Escape') { e.preventDefault(); guideClose(); }
  else if (e.altKey || e.ctrlKey || e.metaKey) return;
  else if (tag === 'input' || tag === 'select' || tag === 'textarea' || (e.target && e.target.isContentEditable)) return;   // typing in the page under the guide
  else if (e.key === 'ArrowRight') { e.preventDefault(); guideMove(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); guideMove(-1); }
}
function guideMove(d) {
  if (!GUIDE_RUN) return;
  var n = GUIDE_RUN.i + d, len = GUIDES[GUIDE_RUN.id].steps.length;
  if (n >= len) guideFinish(); else if (n >= 0) guideShow(n);
}
function guideFinish() { if (GUIDE_RUN) guideMarkDone(GUIDE_RUN.id); guideClose(); if (typeof renderGuideMenu === 'function') renderGuideMenu(); }
function guideClose(quiet) {
  if (!GUIDE_RUN) return;
  clearInterval(GUIDE_RUN.timer);
  window.removeEventListener('resize', guidePosition); window.removeEventListener('scroll', guidePosition, true);
  document.removeEventListener('keydown', guideKey, true);
  ['shade', 'spot', 'card'].forEach(function (k) { var x = GUIDE_RUN.el[k]; if (x && x.parentNode) x.parentNode.removeChild(x); });
  GUIDE_RUN = null;
  var btn = !quiet && document.getElementById('btn-guides'); if (btn) btn.focus({ preventScroll: true });
}

// ---- The Guides menu in the header -----------------------------------------------------------------
function renderGuideMenu() {
  var menu = document.getElementById('guide-menu'); if (!menu) return;
  menu.innerHTML = '<div class="guide-menu-head">Guides <span>step by step, per module</span></div>' + GUIDE_ORDER.map(function (id) {
    var g = GUIDES[id], done = guideDone(id);
    return '<button type="button" class="guide-menu-item" role="menuitem" data-act="guide-start" data-v="' + attr(id) + '"><b>' + esc(g.title) + (done ? ' <span class="guide-ok">✓ done</span>' : '') + '</b><span>' + esc(g.blurb) + ' · ' + g.steps.length + ' steps</span></button>';
  }).join('') + '<p class="guide-menu-more">Guides for the other modules are coming.</p>';
}
function guideMenuToggle(open) {
  var menu = document.getElementById('guide-menu'), btn = document.getElementById('btn-guides'); if (!menu || !btn) return;
  var show = open === undefined ? menu.hidden : open;
  if (show && GUIDE_RUN) guideClose(true);
  if (show) renderGuideMenu();
  menu.hidden = !show; btn.setAttribute('aria-expanded', String(show));
  if (show && menu.style && menu.getBoundingClientRect) {
    menu.style.right = '';
    var r = menu.getBoundingClientRect();
    if (r.left < 12) menu.style.right = Math.round(r.left - 12) + 'px';
  }
}
registerActions('tour.js', {
  owns: ['guide-'],
  click: function (act, v, el, e) {
    if (act === 'guide-start') { guideMenuToggle(false); guideStart(el.getAttribute('data-v')); }
    else if (act === 'guide-next') guideMove(1);
    else if (act === 'guide-back') guideMove(-1);
    else if (act === 'guide-finish') guideFinish();
    else if (act === 'guide-close') guideClose();
  }
});

// The Guides button and closing the menu by clicking away are not data-act
// controls, so they keep their own listener.
document.addEventListener('click', function (e) {
  var menu = document.getElementById('guide-menu');
  if (menu && !menu.hidden && !(e.target.closest && e.target.closest('#guide-menu, #btn-guides'))) guideMenuToggle(false);
  var btn = e.target.closest && e.target.closest('#btn-guides');
  if (btn) guideMenuToggle();
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !GUIDE_RUN) guideMenuToggle(false); });
