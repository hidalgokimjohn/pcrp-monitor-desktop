// BACKWARD COMPATIBILITY & SHARED PEOPLE VIEW
// ===================================================================

function committeeCards(bkey) {
  var parts = bkey.split('|'), P = people();
  var b = (SNAP.barangayRows || []).filter(function (x) { return x.province === parts[0] && x.municipality === parts[1] && x.barangay === parts[2]; })[0];
  var list = P.volunteers.filter(function (v) { return v.province + '|' + v.municipality + '|' + v.barangay === bkey; });
  var card = function (code, short, label) {
    var m = list.filter(function (v) { return v.kind === code; }).sort(function (a, c) { return (c.chair - a.chair) || a.name.localeCompare(c.name); });
    var st = b && b.volunteers ? b.volunteers[code] : null;
    var cls = !st ? 'idle' : st.status === 'Encoded' ? 'good' : st.status === 'Needs fixing' ? 'warn' : 'bad';
    var accent = cls === 'good' ? 'accent-good' : (cls === 'warn' ? 'accent-warn' : (cls === 'bad' ? 'accent-bad' : 'accent-idle'));
    var women = m.filter(function (v) { return v.sex === 'female'; }).length, marg = m.filter(function (v) { return v.sex === 'female' || v.ip || v.pwd; }).length;
    return '<div class="committee-detail ' + accent + '"><div class="card-head" style="margin:0 0 6px"><strong>' + esc(label) + '</strong><span class="pill ' + cls + '">' + esc(st ? st.status : '—') + '</span></div>' +
      (st && st.reasons && st.reasons.length ? '<div class="tiny" style="color:var(--warn-text);font-weight:700;margin-bottom:4px">⚠ ' + esc(st.reasons.join(' · ')) + '</div>' : '') +
      (m.length
        ? '<div class="tiny">' + n(m.length) + (m.length === 1 ? ' volunteer · ' : ' volunteers · ') + n(women) + (women === 1 ? ' woman' : ' women') + ' · marginalized (women, IP, PWD) <strong>' + Math.round(marg / m.length * 100) + '%</strong></div>' +
          '<ol style="margin:8px 0 0;padding-left:18px">' + m.map(function (v) {
            return '<li style="margin:3px 0">' + nameCell(v) + (v.chair ? ' <span class="pill good">' + esc(v.position) + '</span>' : (v.position ? ' <span class="tiny">' + esc(v.position) + '</span>' : ' <span class="tiny">no position</span>')) +
              ' <span class="tiny">Individual attendance check unavailable</span></li>';
          }).join('') + '</ol>'
        : '<div class="tiny">No volunteer in KCIS for this body yet. This does not mean it was not organized.</div>') +
    '</div>';
  };
  var s2Vols = list.filter(function (v) { return v.isStage2; });
  var s2Card = '';
  if (s2Vols.length) {
    var s2Ev = evaluateCspmcBarangay(b, s2Vols);
    var s2Cls = s2Ev.status === 'Encoded' ? 'good' : (s2Ev.status === 'Needs fixing' ? 'warn' : 'bad');
    var s2Accent = s2Cls === 'good' ? 'accent-good' : (s2Cls === 'warn' ? 'accent-warn' : 'accent-bad');
    var s2Badges = s2Ev.activeBodies.map(function (body) {
      return '<span class="pill idle tiny" style="margin:2px">' + esc(body.short) + ' (' + s2Ev.bodies[body.id].length + ')</span>';
    }).join(' ');
    s2Card = '<div class="committee-detail ' + s2Accent + '"><div class="card-head" style="margin:0 0 6px"><strong>Stage 2: CSPMC &amp; Sub-Committees</strong><span class="pill ' + s2Cls + '">' + esc(s2Ev.status) + '</span></div>' +
      (s2Ev.reasons.length ? '<div class="tiny" style="color:var(--warn-text);font-weight:700;margin-bottom:4px">⚠ ' + esc(s2Ev.reasons.join(' · ')) + '</div>' : '') +
      '<div class="tiny">' + n(s2Vols.length) + ' volunteers in ' + s2Ev.activeBodies.length + ' sub-committees · women: <strong>' + s2Ev.womenPct + '%</strong>' +
      (s2Ev.cmscBrestAlum ? ' · <strong>' + s2Ev.cmscBrestAlum + ' from BResT</strong>' : '') + '</div>' +
      '<div style="margin:8px 0 6px">' + s2Badges + '</div>' +
      '<button type="button" class="btn ghost btn-xs" data-act="open-cspmc-detail" data-brgy="' + attr(bkey) + '">' + icon('layers') + ' <span>View All 8 Sub-Committees ›</span></button>' +
      '</div>';
  }
  var others = list.filter(function (v) { return v.kind !== 'BREST' && v.kind !== 'SFMSC' && !v.isStage2; });
  return '<h3 style="margin-top:6px">Committees of ' + esc(parts[2]) + '</h3><div class="committee-detail-grid">' +
    card('BREST', 'BResT', 'Barangay Resilience Team (BResT)') + card('SFMSC', 'SFMSC', 'Stakeholder and Feedback Mechanism Sub-Committee (SFMSC)') + s2Card + '</div>' +
    (others.length ? '<p class="tiny">' + n(others.length) + ' more volunteer row' + (others.length === 1 ? '' : 's') + ' in this barangay with no committee, or a committee of another activity (listed below).</p>' : '');
}

// ---- profile ---------------------------------------------------------------------------


function openPerson(key) {
  var P = people(), recs = P.byKey[key] || [];
  if (!recs.length) return;
  var name = recs[0].name, loose = recs[0].loose;
  var initials = name.split(/\s+/).filter(Boolean).map(function (w) { return w.charAt(0).toUpperCase(); }).slice(0, 2).join('') || 'P';
  var looseOnly = loose ? (P.byLoose[loose] || []).filter(function (r) { return r.key !== key; }) : [];
  var att = recs.filter(function (r) { return r.type === 'attendee'; }), vol = recs.filter(function (r) { return r.type === 'volunteer'; });
  var places = {};
  recs.forEach(function (r) { if (r.barangay) places[r.barangay + ', ' + r.municipality] = true; });
  var hint = [];
  var bodies = {}; vol.forEach(function (v) { if (v.body) bodies[v.body + ' · ' + v.barangay] = true; });
  if (Object.keys(bodies).length > 1) hint.push('Sits in ' + Object.keys(bodies).join(' and ') + ' (allowed).');
  att.forEach(function (a) { if (a.flags.indexOf('duplicate') !== -1) hint.push('Listed more than once on the ' + a.actLabel + ' attendance sheet of ' + a.barangay + ' for the same date (' + (a.date || 'unspecified date') + ').'); });
  hint = hint.filter(function (h, i) { return hint.indexOf(h) === i; });

  var table = function (title, list, cols) {
    if (!list.length) return '';
    return '<h3 style="margin-top:16px">' + esc(title) + ' <span class="pill idle">' + list.length + '</span></h3><div class="table-wrap" style="max-height:none"><table class="grid"><thead><tr>' +
      cols.map(function (c) { return '<th>' + c[0] + '</th>'; }).join('') + '</tr></thead><tbody>' +
      list.map(function (r) { return '<tr>' + cols.map(function (c) { return '<td>' + c[1](r) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  };
  var plc = function (r) { return esc(r.barangay || '— municipal —') + ', ' + esc(r.municipality); };
  $('person-body').innerHTML =
    '<div class="dialog-head">' +
      '<div class="person-id">' +
        '<div class="person-avatar" aria-hidden="true">' + esc(initials) + '</div>' +
        '<div><h2 style="margin:0">' + esc(name) + '</h2>' +
          '<div class="muted">' + (Object.keys(places).join(' · ') || 'Municipal level only') + '</div></div>' +
      '</div>' +
      '<div class="person-badges">' +
        '<span class="pill idle">Individual attendance unavailable</span>' +
        '<span class="pill ' + (vol.length ? 'good' : 'idle') + '">' + n(vol.length) + ' Volunteer ' + (vol.length === 1 ? 'role' : 'roles') + '</span>' +
        '<button class="btn ghost icon-btn" value="close" aria-label="Close profile" title="Close (Esc)">' + icon('x') + '</button>' +
      '</div>' +
    '</div>' +
    (hint.length ? '<div class="msg warn" style="margin-top:10px">' + icon('alert-triangle') + ' <div><strong>Items to check</strong><ul style="margin:4px 0 0;padding-left:18px">' + hint.map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul></div></div>' : '') +
    '<p class="tiny">Activity Tracker contains attendance totals. Named attendance cross-checks are unavailable.</p>' +
    table('Volunteer roles', vol, [['Committee', function (r) { return esc(r.committee || '(none)'); }], ['Position', function (r) { return esc(r.position || '—'); }], ['Where', plc], ['Term start', function (r) { return esc(r.start || '—'); }], ['IP / PWD', function (r) { return [r.ip ? 'IP' : '', r.pwd ? 'PWD' : ''].filter(Boolean).join(', ') || '—'; }]]) +
    (looseOnly.length ? '<h3 style="margin-top:16px">Same first and last name, different middle name <span class="pill warn">' + looseOnly.length + '</span></h3>' +
      '<p class="tiny">Possibly the same person encoded with a different or missing middle name.</p><ul style="margin:6px 0 0;padding-left:18px">' +
      Object.keys(looseOnly.reduce(function (m, r) { m[r.key] = r.name; return m; }, {})).map(function (k) {
        var r = looseOnly.filter(function (x) { return x.key === k; });
        return '<li style="margin:4px 0"><button class="link" data-act="person" data-v="' + attr(k) + '">' + esc(r[0].name) + '</button> <span class="tiny">' + r.length + ' record' + (r.length === 1 ? '' : 's') + ' · ' + esc(r.map(function (x) { return x.barangay || x.municipality; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(', ')) + '</span></li>';
      }).join('') + '</ul>' : '');
  var dlg = $('person-dialog');
  if (!dlg.open) {
    if (typeof openModalAnimated === 'function') openModalAnimated(dlg);
    else dlg.showModal();
  }
  $('person-body').scrollTop = 0;
}

// ---- events ---------------------------------------------------------
registerActions('people.js', {
  owns: ['person'],
  click: personClickAction
});

function personClickAction(act, v, t, ev) {
  if (t.tagName === 'SELECT') return;

  if (act === 'person') { ev.preventDefault(); openPerson(v); }

  // Volunteers
}
