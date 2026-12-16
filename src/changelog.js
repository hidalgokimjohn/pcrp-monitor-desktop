// ===================================================================
// CHANGELOG — What's New / App Updates modal next to Guides.
// ===================================================================

// The release notes are CHANGELOG_DATA in vendor/monitor/JS_Modals.html, the one list the build checks against
// version.json: add a release there, not here. This window only reads it, newest release first.
var CHANGELOG_KIND_OF = { feature: 'new', enhancement: 'improved', fix: 'fixed' };
function changelogReleases() {
  var data = typeof CHANGELOG_DATA !== 'undefined' && CHANGELOG_DATA ? CHANGELOG_DATA : [];
  // Older entries carry &amp; for &; the text is escaped when shown, so turn it back first.
  var plain = function (s) { return String(s || '').replace(/&amp;/g, '&'); };
  return data.map(function (rel) {
    return { id: rel.version, version: 'v' + rel.version, date: rel.date, summary: rel.tag || '',
      items: (rel.items || []).map(function (it) { return { kind: CHANGELOG_KIND_OF[it.type] || 'improved', title: plain(it.label), text: plain(it.text) }; }) };
  });
}

var CHANGELOG_UI = { filter: 'all' };
var CHANGELOG_KIND_LABEL = { new: 'New', improved: 'Improved', fixed: 'Fixed' };
var CHANGELOG_KIND_CSS = { new: 'bgv-flag-sage', improved: 'bgv-flag-navy', fixed: 'bgv-flag-outline' };

function changelogLatestId() {
  var r = changelogReleases(); return r.length ? r[0].id : '';
}

function changelogHasUnread() {
  try {
    var p = typeof prefs === 'function' ? prefs() : {};
    return !!changelogLatestId() && p.changelogSeen !== changelogLatestId();
  } catch (e) { return false; }
}

function changelogMarkSeen() {
  try {
    if (typeof prefs !== 'function' || typeof savePrefs !== 'function') return;
    var p = prefs();
    if (p.changelogSeen !== changelogLatestId()) {
      p.changelogSeen = changelogLatestId();
      savePrefs(p);
    }
  } catch (e) {}
  changelogSyncDot();
}

function changelogSyncDot() {
  if (typeof document === 'undefined' || !document.getElementById) return;
  var dot = document.getElementById('chg-dot');
  if (dot) dot.hidden = !changelogHasUnread();
}

function changelogDialogEl() {
  return typeof document !== 'undefined' && document.getElementById ? document.getElementById('changelog-dialog') : null;
}

function changelogRenderHtml(filter) {
  var f = filter || CHANGELOG_UI.filter || 'all';
  var ver = typeof BUILT_IN !== 'undefined' && BUILT_IN && BUILT_IN.monitorVersion ? 'v' + BUILT_IN.monitorVersion : '';
  var filters = [['all', 'All updates'], ['new', 'New'], ['improved', 'Improved'], ['fixed', 'Fixed']].map(function (t) {
    return '<button type="button" class="chg-filter-btn' + (f === t[0] ? ' active' : '') + '" data-act="chg-filter" data-v="' + t[0] + '" aria-pressed="' + (f === t[0]) + '">' + esc(t[1]) + '</button>';
  }).join('');

  var releases = changelogReleases();
  var groups = releases.map(function (rel) {
    var items = f === 'all' ? rel.items : rel.items.filter(function (it) { return it.kind === f; });
    if (!items.length) return '';
    return '<section class="chg-release">' +
      '<div class="chg-release-head">' +
        '<div><h3>' + esc(rel.date) + '</h3>' + (rel.summary ? '<p class="tiny muted chg-release-sub">' + esc(rel.summary) + '</p>' : '') + '</div>' +
        '<span class="bgv-flag bgv-flag-outline chg-ver">' + esc(rel.version) + '</span>' +
      '</div>' +
      '<ul class="chg-list">' + items.map(function (it) {
        var lbl = CHANGELOG_KIND_LABEL[it.kind] || it.kind;
        var cls = CHANGELOG_KIND_CSS[it.kind] || 'bgv-flag-outline';
        return '<li class="chg-item">' +
          '<span class="bgv-flag ' + cls + ' chg-tag">' + esc(lbl) + '</span>' +
          '<div class="chg-item-body"><strong>' + esc(it.title) + '</strong><p>' + esc(it.text) + '</p></div>' +
        '</li>';
      }).join('') + '</ul>' +
    '</section>';
  }).filter(Boolean).join('');

  return '<div class="sync-dlg-head"><div>' +
      '<span class="bgv-eyebrow bgv-eyebrow-navy">CARAGA PCRP MONITOR · RELEASE NOTES' + (ver ? ' · ' + esc(ver) : '') + '</span>' +
      '<h2>What’s New &amp; App Updates</h2>' +
    '</div><button class="btn ghost icon-btn" type="button" data-act="chg-close" aria-label="Close">' + (typeof icon === 'function' ? icon('x') : '×') + '</button></div>' +
    '<div class="chg-toolbar" role="group" aria-label="Filter updates">' + filters + '</div>' +
    '<div class="chg-body">' + (groups || '<p class="muted">No updates match this filter.</p>') + '</div>' +
    '<div class="sync-account-foot" style="justify-content:space-between">' +
      '<span class="tiny muted">Latest update: ' + esc(releases[0] ? releases[0].date : '') + '</span>' +
      '<button type="button" class="bgv-btn bgv-btn-subtle" data-act="chg-close">Close</button>' +
    '</div>';
}

function changelogOpen() {
  var dlg = changelogDialogEl();
  var body = typeof document !== 'undefined' && document.getElementById ? document.getElementById('changelog-dialog-body') : null;
  if (!dlg || !body) return;
  if (!dlg._chgBound && dlg.addEventListener) {
    dlg._chgBound = true;
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) changelogClose(); });
  }
  changelogMarkSeen();
  body.innerHTML = changelogRenderHtml(CHANGELOG_UI.filter);
  if (typeof refreshIcons === 'function') refreshIcons(body);
  if (!dlg.open && dlg.showModal) dlg.showModal();
}

function changelogClose() {
  var dlg = changelogDialogEl();
  if (dlg && dlg.open && dlg.close) dlg.close();
}

function changelogClickAction(act, v) {
  if (act === 'chg-open') { CHANGELOG_UI.filter = 'all'; changelogOpen(); }
  else if (act === 'chg-close') changelogClose();
  else if (act === 'chg-filter') {
    CHANGELOG_UI.filter = v || 'all';
    var body = typeof document !== 'undefined' && document.getElementById ? document.getElementById('changelog-dialog-body') : null;
    if (body) {
      body.innerHTML = changelogRenderHtml(CHANGELOG_UI.filter);
      if (typeof refreshIcons === 'function') refreshIcons(body);
    }
  }
}

registerActions('changelog.js', { owns: ['chg-'], click: changelogClickAction });

if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('DOMContentLoaded', function () { changelogSyncDot(); });
}
