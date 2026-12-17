// ===================================================================
// MOTION — the GSAP animation layer. Degrades to no animation when
// GSAP is absent or the user asks for reduced motion.
// ===================================================================

// ---- GSAP Motion Engine -----------------------------------------------------
var prefersReducedMotion = false;
if (window.matchMedia) {
  var _mql = window.matchMedia('(prefers-reduced-motion: reduce)');
  prefersReducedMotion = _mql.matches;
  if (_mql.addEventListener) {
    _mql.addEventListener('change', function (e) { prefersReducedMotion = e.matches; });
  }
}

function hasGsap() {
  return typeof gsap !== 'undefined' && !prefersReducedMotion;
}

var toastTimer = null;
function toast(msg) {
  var t = $('toast');
  if (!t) return;
  t.textContent = msg;
  t.hidden = false;
  if (hasGsap()) {
    gsap.killTweensOf(t);
    gsap.fromTo(t,
      { autoAlpha: 0, y: 22, scale: 0.94 },
      { autoAlpha: 1, y: 0, scale: 1, duration: 0.28, ease: 'back.out(1.6)', clearProps: 'transform' }
    );
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      gsap.to(t, {
        autoAlpha: 0,
        y: -10,
        duration: 0.22,
        ease: 'power2.in',
        onComplete: function () {
          t.hidden = true;
          gsap.set(t, { clearProps: 'all' });
        }
      });
    }, 4000);
  } else {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 4200);
  }
}

function animatePageIn(pageEl) {
  if (!pageEl || !hasGsap()) return;
  gsap.killTweensOf(pageEl);
  gsap.fromTo(pageEl,
    { autoAlpha: 0, y: 10 },
    { autoAlpha: 1, y: 0, duration: 0.28, ease: 'power2.out', clearProps: 'transform,opacity,visibility' }
  );

  var cards = pageEl.querySelectorAll('.kpi, .role-card, .brest-card, .mrest-hero, .step-card');
  if (cards.length && cards.length <= 24) {
    gsap.from(cards, {
      autoAlpha: 0,
      y: 12,
      duration: 0.32,
      stagger: 0.035,
      ease: 'power1.out',
      clearProps: 'transform,opacity,visibility'
    });
  }

  animateCounters(pageEl);
}

function animateCounters(container) {
  if (!hasGsap()) return;
  var els = (container || document).querySelectorAll('.kpi-num, .kpi-value, .stat-tile .num, .mrest-val');
  Array.prototype.forEach.call(els, function (el) {
    if (el.getAttribute('data-animated')) return;
    var rawText = (el.innerText || '').trim();
    if (!rawText || rawText === '—' || rawText === 'None') return;
    var isPct = rawText.indexOf('%') !== -1;
    var isFraction = rawText.indexOf('/') !== -1;
    if (isFraction) {
      var parts = rawText.split('/');
      var n1 = parseFloat(parts[0].replace(/[^0-9.-]/g, ''));
      var n2 = parseFloat(parts[1].replace(/[^0-9.-]/g, ''));
      if (!isNaN(n1) && !isNaN(n2)) {
        el.setAttribute('data-animated', 'true');
        var obj = { v: 0 };
        gsap.to(obj, {
          v: n1,
          duration: 0.5,
          ease: 'power2.out',
          onUpdate: function () {
            el.innerHTML = Math.round(obj.v) + ' <span class="tiny">/ ' + n2 + '</span>';
          }
        });
      }
      return;
    }
    var num = parseFloat(rawText.replace(/,/g, '').replace(/%/g, ''));
    if (isNaN(num) || num === 0) return;
    el.setAttribute('data-animated', 'true');
    var o = { v: 0 };
    gsap.to(o, {
      v: num,
      duration: 0.5,
      ease: 'power2.out',
      onUpdate: function () {
        if (isPct) {
          el.innerText = o.v.toFixed(0) + '%';
        } else if (num % 1 === 0) {
          el.innerText = Math.round(o.v).toLocaleString();
        } else {
          el.innerText = o.v.toFixed(1);
        }
      }
    });
  });
}

function openModalAnimated(dlg) {
  if (!dlg) return;
  dlg.showModal();
  refreshIcons(dlg);
  if (hasGsap()) {
    gsap.killTweensOf(dlg);
    gsap.fromTo(dlg,
      { autoAlpha: 0, scale: 0.94, y: 14 },
      { autoAlpha: 1, scale: 1, y: 0, duration: 0.26, ease: 'power3.out', clearProps: 'transform,opacity,visibility' }
    );
  }
}

function openLackingModal(bkey, customFindings, customTitle, customSub) {
  var dlg = $('lacking-dialog');
  if (!dlg) return;
  var titleEl = $('lacking-dialog-title');
  var subEl = $('lacking-dialog-sub');
  var bodyEl = $('lacking-dialog-body');
  var copyBtn = $('lacking-copy');

  var findings = customFindings || [];
  var brgyRow = null;
  if (!customFindings && bkey) {
    brgyRow = (SNAP.barangayRows || []).filter(function (x) {
      return (x.province + '|' + x.municipality + '|' + x.barangay) === bkey;
    })[0];
    if (brgyRow) {
      findings = brgyRow.todo || [];
    }
  }

  var title = customTitle || (brgyRow ? brgyRow.barangay + ' · Lacking Findings' : 'Lacking Findings');
  var sub = customSub || (brgyRow ? brgyRow.municipality + ', ' + brgyRow.province + ' · ' + findings.length + ' lacking finding' + (findings.length === 1 ? '' : 's') : (findings.length + ' item' + (findings.length === 1 ? '' : 's')));

  if (titleEl) titleEl.textContent = title;
  if (subEl) subEl.textContent = sub;

  if (!findings || findings.length === 0) {
    bodyEl.innerHTML =
      '<div class="empty-state" style="padding:28px 16px;text-align:center;">' +
        '<div style="font-size:32px;margin-bottom:8px">🎉</div>' +
        '<strong>No lacking findings!</strong>' +
        '<div class="muted tiny" style="margin-top:4px">All monitored activities have reported attendance.</div>' +
      '</div>';
    if (copyBtn) copyBtn.style.display = 'none';
  } else {
    var itemsHtml = findings.map(function (f, idx) {
      var parts = String(f).split(': ');
      var actPart = parts.length > 1 ? parts[0] : '';
      var issuePart = parts.length > 1 ? parts.slice(1).join(': ') : String(f);
      var isWarn = issuePart.toLowerCase().indexOf('window') !== -1 || issuePart.toLowerCase().indexOf('reasons') !== -1;
      return '<div class="lacking-item-card' + (isWarn ? ' warn' : '') + '">' +
        '<div class="lacking-item-head">' +
          '<span class="lacking-item-title">' + icon(isWarn ? 'alert-triangle' : 'alert-circle') + ' ' +
            esc(actPart ? actPart : ('Finding #' + (idx + 1))) +
          '</span>' +
          '<span class="pill ' + (isWarn ? 'warn' : 'bad') + ' tiny">' + (isWarn ? 'Attention' : 'Lacking') + '</span>' +
        '</div>' +
        '<div class="lacking-item-desc">' + esc(issuePart) + '</div>' +
      '</div>';
    }).join('');

    bodyEl.innerHTML = '<div class="lacking-list">' + itemsHtml + '</div>';

    if (copyBtn) {
      copyBtn.style.display = '';
      copyBtn.onclick = function () {
        var textToCopy = title + '\n' + sub + '\n\n' + findings.map(function (f, i) {
          return (i + 1) + '. ' + f;
        }).join('\n');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(textToCopy).then(function () {
            toast('Copied ' + findings.length + ' findings to clipboard.');
          });
        } else {
          toast('Copied to clipboard.');
        }
      };
    }
  }

  openModalAnimated(dlg);
}

// Crisp offline SVG icon paths matching Lucide icon names used across Data Health and the app shell.
var ICON_SVG = {
  'check': '<path d="M20 6 9 17l-5-5"/>',
  'check-circle-2': '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  'download': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  'upload-cloud': '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M12 12v9"/><path d="m16 16-4-4-4 4"/>',
  'file-text': '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  'lock': '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  'info': '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  'map-pin': '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  'map-pin-off': '<path d="M5.43 5.43A8.06 8.06 0 0 0 4 10c0 6 8 12 8 12a29.94 29.94 0 0 0 5-5"/><path d="M19.18 13.52A8.66 8.66 0 0 0 20 10a8 8 0 0 0-8-8 7.88 7.88 0 0 0-3.52.82"/><path d="M9.13 9.13A2.99 2.99 0 0 0 9 10a3 3 0 0 0 3 3c.3 0 .59-.04.87-.13"/><line x1="2" x2="22" y1="2" y2="22"/>',
  'list-checks': '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
  'building-2': '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
  'help-circle': '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  'scale': '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
  'git-merge': '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 21V9a9 9 0 0 0 9 9"/>',
  'user-round-x': '<path d="M2 21a8 8 0 0 1 11.873-7"/><circle cx="10" cy="8" r="5"/><path d="m17 17 5 5"/><path d="m22 17-5 5"/>',
  'user-x': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="17" x2="22" y1="8" y2="13"/><line x1="22" x2="17" y1="8" y2="13"/>',
  'copy': '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  'image': '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  'git-compare': '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><path d="M11 18H8a2 2 0 0 1-2-2V9"/>',
  'user-plus': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
  'users-round': '<path d="M18 21a8 8 0 0 0-16 0"/><circle cx="10" cy="8" r="5"/><path d="M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3"/>',
  'users': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  'tag': '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
  'clipboard-x': '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m15 11-6 6"/><path d="m9 11 6 6"/>',
  'clipboard-check': '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  'clipboard': '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
  'search': '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  'x': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  'alert-triangle': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  'external-link': '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  'clock-alert': '<path d="M12 6v6l4 2"/><path d="M16 21.16a10 10 0 1 1 5-8.66"/><path d="M20 15v4"/><path d="M20 21h.01"/>',
  'clock': '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  'calendar-x': '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/><path d="m14 14-4 4"/><path d="m10 14 4 4"/>',
  'calendar-range': '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="M17 14h-6"/><path d="M13 18H7"/>',
  'files': '<path d="M20 7h-3a2 2 0 0 1-2-2V2"/><path d="M9 18a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h7l4 4v10a2 2 0 0 1-2 2Z"/><path d="M3 7.6v12.8A1.6 1.6 0 0 0 4.6 22h9.8"/>',
  'spell-check': '<path d="m6 16 6-12 6 12"/><path d="M8 12h8"/><path d="m16 20 2 2 4-4"/>',
  'cake': '<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8"/><path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1"/><path d="M2 21h20"/><path d="M7 8v3"/><path d="M12 8v3"/><path d="M17 8v3"/>',
  'gauge': '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  'list-todo': '<rect x="3" y="5" width="6" height="6" rx="1"/><path d="m3 17 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
  'target': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  'repeat': '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  'crosshair': '<circle cx="12" cy="12" r="10"/><line x1="22" x2="18" y1="12" y2="12"/><line x1="6" x2="2" y1="12" y2="12"/><line x1="12" x2="12" y1="6" y2="2"/><line x1="12" x2="12" y1="22" y2="18"/>',
  'shield-check': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  'circle-alert': '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
  'layout-dashboard': '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  'settings': '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  'sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  'moon': '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  'trash-2': '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>',
  'database': '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
  'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  'arrow-up': '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  'arrow-down': '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  'chevrons-up-down': '<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>',
  'rotate-ccw': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  'calendar': '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  'calendar-check': '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="m9 16 2 2 4-4"/>',
  'home': '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  'shield': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  'award': '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
  'user-check': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/>',
  'layers': '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  'message-square': '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  'grid': '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  'trending-up': '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  'user': '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'
};

var ICON_GLYPH = {
  'check': '✓', 'check-circle-2': '✓', 'chevron-down': '⌄', 'download': '⤓', 'file-text': '▤', 'lock': '🔒', 'info': 'ⓘ',
  'map-pin': '⌖', 'map-pin-off': '⌖', 'list-checks': '☰', 'building-2': '▦', 'help-circle': '?', 'scale': '⚖', 'git-merge': '⇵',
  'user-round-x': '✕', 'user-x': '✕', 'copy': '⧉', 'git-compare': '⇆', 'user-plus': '+', 'users-round': '☷', 'tag': '#',
  'clipboard-x': '✕', 'search': '⌕', 'x': '✕', 'alert-triangle': '⚠', 'external-link': '↗',
  'clock-alert': '⏱', 'calendar-x': '✕', 'files': '⧉', 'users': '☷', 'spell-check': 'Aa', 'cake': '✱', 'gauge': '◔',
  'list-todo': '☑', 'target': '◎', 'repeat': '↻', 'crosshair': '⌖', 'clock': '⏱', 'shield-check': '✓', 'circle-alert': '!', 'clipboard-check': '☑', 'clipboard': '☐',
  'arrow-up': '▲', 'arrow-down': '▼', 'chevrons-up-down': '↕', 'calendar': '📅', 'calendar-check': '☑', 'home': '⌂', 'shield': '⛊', 'award': '★', 'user-check': '✓', 'layers': '≡', 'grid': '▦', 'trending-up': '↗', 'user': '☺'
};

function icon(name, extraClass) {
  var body = ICON_SVG[name] || ICON_SVG['info'];
  return '<span class="ico' + (extraClass ? ' ' + extraClass : '') + '" aria-hidden="true"><svg viewBox="0 0 24 24">' + body + '</svg></span>';
}

function refreshIcons(root) {
  Array.prototype.forEach.call((root && root.querySelectorAll ? root : document).querySelectorAll('i[data-lucide]'), function (el) {
    var name = el.getAttribute('data-lucide');
    var cls = el.getAttribute('class') || '';
    var s = document.createElement('span');
    s.className = ('ico ' + cls).trim();
    s.setAttribute('aria-hidden', 'true');
    if (ICON_SVG[name]) {
      s.innerHTML = '<svg viewBox="0 0 24 24">' + ICON_SVG[name] + '</svg>';
    } else {
      s.textContent = ICON_GLYPH[name] || '•';
    }
    el.replaceWith(s);
  });
}

// Theme management: supports explicit user choice ('light' | 'dark') or system default
function applyTheme() {
  var p = prefs();
  var mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  var isDark = p.theme ? p.theme === 'dark' : !!(mq && mq.matches);
  document.documentElement.classList.toggle('dark', isDark);
  var btn = $('btn-theme');
  if (btn) {
    btn.innerHTML = icon(isDark ? 'sun' : 'moon');
    btn.title = isDark ? 'Switch to light mode' : 'Switch to dark mode';
  }
}
function toggleTheme() {
  var isDark = document.documentElement.classList.contains('dark');
  var p = prefs();
  p.theme = isDark ? 'light' : 'dark';
  savePrefs(p);
  applyTheme();
  toast((p.theme === 'dark' ? 'Dark' : 'Light') + ' theme active.');
}
(function () {
  var mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  applyTheme();
  if (mq && mq.addEventListener) mq.addEventListener('change', applyTheme);
})();
