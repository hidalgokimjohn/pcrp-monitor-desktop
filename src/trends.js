// ===================================================================
// TRENDS — Regional & municipal progress trends, compliance burn-down,
// SM7 KPI trajectory, and submission freshness monitor.
// ===================================================================

var TRENDS_UI = {
  prov: '',            // '' = every province; scopes the figures, charts and tables below it
  muni: '',            // '' = region-wide (RPMO/viewer), or 'Province|Municipality'
  cutoffOnly: false,
  metric: 'progress',  // 'progress' | 'parts' | 'munis' | 'burndown' | 'kpi'
  cmpMetric: 'fully',  // By municipality: the measure shown
  cmpView: 'rank',     // By municipality: 'rank' (ranked bars) | 'lines' (pinned municipalities over time)
  pins: [],            // By municipality: pinned municipalities, in the order pinned (at most TRENDS_PIN_MAX)
  pinSlot: {},         // muni key -> colour slot, kept for as long as it stays pinned, so a colour follows its municipality
  mpQ: '',             // municipality progress table: search, chip, sort and direction
  mpFilter: '',
  mpSort: '',
  mpDir: -1
};

function trendsDay(p) { return String(p && p.pull_date || '').slice(0, 10); }
function trendsProvOf(p) { return String(p && (p.province || String(p.muni_key || '').split('|')[0]) || ''); }
/** The published provinces, A-Z. */
function trendsProvinces(points) {
  var seen = Object.create(null);
  (points || []).forEach(function (p) { var v = trendsProvOf(p); if (v) seen[v] = true; });
  return Object.keys(seen).sort();
}
/** The points inside the Province filter. */
function trendsScopePoints(points) {
  var prov = TRENDS_UI.prov;
  return prov ? (points || []).filter(function (p) { return trendsProvOf(p) === prov; }) : (points || []);
}
/** Two points for one municipality on one day: the one published last stands. */
function trendsNewer(a, b) { return !a || String(b.published_at || '') >= String(a.published_at || '') ? b : a; }
function trendsFully(p) { var e = Number(p && p.expected_slots) || 0; return e ? (Number(p.fully_complete_slots) || 0) / e : null; }
function trendsOverall(p) {
  var e = Number(p && p.expected_slots) || 0;
  return e ? ((Number(p.encoded_slots) || 0) + (Number(p.attendee_slots) || 0) + (Number(p.team_slots) || 0) + (Number(p.mov_ready_slots) || 0)) / (4 * e) : null;
}

/**
 * One point per pull date for the area. Municipalities do not all pull on the same day, so each date
 * counts every municipality at its latest pull up to that date: the region line always covers the same
 * municipalities, and one municipality's own pull never stands in for the region.
 */
function trendsAggregateByDate(points, muniFilter) {
  var byMuni = Object.create(null), dates = Object.create(null);
  (points || []).forEach(function (p) {
    var d = trendsDay(p);
    if (!d || !p.muni_key || (muniFilter && p.muni_key !== muniFilter)) return;
    var at = byMuni[p.muni_key] = byMuni[p.muni_key] || Object.create(null);
    at[d] = trendsNewer(at[d], p);
    dates[d] = true;
  });
  var latest = Object.create(null);
  return Object.keys(dates).sort().map(function (d) {
    var g = {
      pullDate: d, munis: 0, fresh: 0, cutoff: false, sources: Object.create(null),
      expected: 0, encoded: 0, attendees: 0, teams: 0, movReady: 0, fully: 0,
      movBacklog: 0, movRequired: 0, dqaOpen: 0, dqaMunis: 0, zeroAttPast3d: 0,
      hhAssessed: 0, hhMet: 0, hhBelow: 0,
      mrestInKcis: 0, mrestFormed: 0, mrestKpi110: 0, mrestBlankSex: 0,
      sfmOpen: 0, sfmOverdue: 0
    };
    Object.keys(byMuni).forEach(function (k) {
      var p = byMuni[k][d]; if (!p) return;
      latest[k] = p; g.fresh++;
      if (p.is_official_cutoff) g.cutoff = true;
      if (p.source_scope) g.sources[p.source_scope] = true;
    });
    Object.keys(latest).forEach(function (k) {
      var p = latest[k];
      g.munis++;
      g.expected += Number(p.expected_slots) || 0;
      g.encoded += Number(p.encoded_slots) || 0;
      g.attendees += Number(p.attendee_slots) || 0;
      g.teams += Number(p.team_slots) || 0;
      g.movReady += Number(p.mov_ready_slots) || 0;
      g.fully += Number(p.fully_complete_slots) || 0;
      g.movBacklog += Number(p.mov_backlog) || 0;
      g.movRequired += Number(p.mov_required) || 0;
      // Pulls published before v2.23.0 never counted DQA findings: their 0 means "not recorded".
      if (p.dqa_counted === true) { g.dqaMunis++; g.dqaOpen += Number(p.dqa_open) || 0; }
      g.zeroAttPast3d += Number(p.zero_att_past_3d) || 0;
      g.hhAssessed += Number(p.hh_brgys_assessed) || 0;
      g.hhMet += Number(p.hh_brgys_met) || 0;
      g.hhBelow += Number(p.hh_brgys_below_70) || 0;
      if (p.mrest_formed !== null && p.mrest_formed !== undefined) {
        g.mrestInKcis++;
        if (p.mrest_formed) g.mrestFormed++;
        if (p.mrest_kpi110_met) g.mrestKpi110++;
      }
      g.mrestBlankSex += Number(p.mrest_blank_sex) || 0;
      g.sfmOpen += Number(p.sfm_open) || 0;
      g.sfmOverdue += Number(p.sfm_overdue_eodb) || 0;
    });
    var den4 = g.expected * 4;
    return {
      pullDate: d,
      munis: g.munis,
      fresh: g.fresh,
      cutoff: g.cutoff,
      sources: Object.keys(g.sources).sort(),
      fullyPct: g.expected ? g.fully / g.expected : null,
      overallPct: den4 ? (g.encoded + g.attendees + g.teams + g.movReady) / den4 : null,
      encodedPct: g.expected ? g.encoded / g.expected : null,
      attendeesPct: g.expected ? g.attendees / g.expected : null,
      teamsPct: g.expected ? g.teams / g.expected : null,
      movReadyPct: g.expected ? g.movReady / g.expected : null,
      expected: g.expected, encoded: g.encoded, attendees: g.attendees, teams: g.teams, movReady: g.movReady, fully: g.fully,
      movBacklog: g.movBacklog,
      movRequired: g.movRequired,
      dqaOpen: g.dqaMunis ? g.dqaOpen : null,
      dqaMunis: g.dqaMunis,
      zeroAttPast3d: g.zeroAttPast3d,
      hhQuorumPct: g.hhAssessed ? g.hhMet / g.hhAssessed : null,
      hhAssessed: g.hhAssessed,
      hhBelow: g.hhBelow,
      mrestInKcis: g.mrestInKcis,
      mrestKpi110Pct: g.mrestInKcis ? g.mrestKpi110 / g.mrestInKcis : null,
      mrestFormed: g.mrestFormed,
      mrestBlankSex: g.mrestBlankSex,
      sfmOpen: g.sfmOpen,
      sfmOverdue: g.sfmOverdue
    };
  });
}

var TRENDS_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2026-12-14 → "Dec 14", or "Dec 14, 2026" with the year. */
function trendsShortDate(iso, withYear) {
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return String(iso || '');
  return TRENDS_MONTHS[Number(m[2]) - 1] + ' ' + Number(m[3]) + (withYear ? ', ' + m[1] : '');
}
function trendsTime(iso) { return Date.parse(String(iso || '').slice(0, 10) + 'T00:00:00Z'); }

/** Pure inline SVG multi-line trend chart (zero external chart library). Points sit at their real dates. */
function trendsSvgLineChart(seriesList, labels, opts) {
  var o = opts || {};
  // Names at the line ends need room on the right.
  var W = 640, H = 210, padL = 44, padR = o.endLabels ? 104 : 16, padT = 16, padB = 30;
  var plotW = W - padL - padR, plotH = H - padT - padB;
  var count = labels.length;
  if (!count) return '<div class="muted" style="padding:20px 0">No trend points recorded yet for this view.</div>';

  var maxVal = o.isPct ? 1 : Math.max(1, seriesList.reduce(function (mx, s) {
    return Math.max(mx, s.values.reduce(function (m, v) { return v !== null && v !== undefined ? Math.max(m, v) : m; }, 0));
  }, 1));
  if (!o.isPct) maxVal = Math.ceil(maxVal * 1.15);

  // A week between pulls takes seven times the room of a day, so the slope is a real rate.
  var times = labels.map(trendsTime), t0 = times[0], tN = times[count - 1];
  var byDate = times.every(function (t) { return !isNaN(t); }) && tN > t0;
  var xOf = function (i) {
    if (count === 1) return padL + plotW / 2;
    return padL + (byDate ? (times[i] - t0) / (tN - t0) : i / (count - 1)) * plotW;
  };
  var yOf = function (v) { return padT + plotH - (Math.max(0, Math.min(maxVal, v)) / maxVal) * plotH; };

  var grid = [0, 0.25, 0.5, 0.75, 1].map(function (f) {
    var val = maxVal * f, y = yOf(val);
    var lbl = o.isPct ? Math.round(val * 100) + '%' : String(Math.round(val));
    return '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="var(--rule)" stroke-dasharray="2 3"/>' +
      '<text x="' + (padL - 6) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" font-size="10" fill="var(--ink-3)">' + esc(lbl) + '</text>';
  }).join('');

  var targetLine = '';
  if (o.targetValue !== undefined && o.targetValue !== null) {
    var ty = yOf(o.targetValue);
    targetLine = '<line x1="' + padL + '" y1="' + ty.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + ty.toFixed(1) + '" stroke="var(--warning)" stroke-dasharray="5 4" stroke-width="1.5"/>' +
      '<text x="' + (W - padR) + '" y="' + (ty - 4).toFixed(1) + '" text-anchor="end" font-size="10" fill="var(--warn-text)">' + esc(o.targetLabel || 'Target') + '</text>';
  }

  // Numbered markers where the data itself changed (see trendsDataNotes); the notes under the chart explain each.
  var markers = (o.markers || []).map(function (mk) {
    var i = labels.indexOf(mk.date); if (i === -1) return '';
    var x = xOf(i).toFixed(1);
    return '<g class="trd-marker"><title>' + esc(trendsShortDate(mk.date, true) + ': ' + mk.title) + '</title>' +
      '<line x1="' + x + '" y1="' + (padT + 8) + '" x2="' + x + '" y2="' + (padT + plotH) + '" stroke="var(--ink-3)" stroke-dasharray="3 3"/>' +
      '<circle cx="' + x + '" cy="' + (padT + 1) + '" r="7.5" fill="var(--paper, #fff)" stroke="var(--ink-3)"/>' +
      '<text x="' + x + '" y="' + (padT + 4.5) + '" text-anchor="middle" font-size="10" font-weight="700" fill="var(--ink-2, currentColor)">' + esc(String(mk.n)) + '</text></g>';
  }).join('');

  // A municipality's line (s.key) is one group with a wide invisible stroke to hover and click: a 2px line is too thin to aim at.
  // Muted lines are the grey context behind the pinned ones and carry no dots.
  var ends = [];
  var paths = seriesList.map(function (s) {
    var pts = [], dots = [], last = null;
    s.values.forEach(function (v, i) {
      if (v === null || v === undefined) return;
      var x = xOf(i).toFixed(1), y = yOf(v).toFixed(1);
      pts.push(x + ',' + y); last = { x: xOf(i), y: yOf(v) };
      if (!s.muted) dots.push('<circle cx="' + x + '" cy="' + y + '" r="' + (s.key ? 3 : 3.5) + '" fill="' + s.color + '" stroke="var(--paper, #fff)" stroke-width="1.5"/>');
    });
    if (s.muted && pts.length === 1) dots.push('<circle cx="' + pts[0].split(',')[0] + '" cy="' + pts[0].split(',')[1] + '" r="2.5" fill="' + s.color + '"/>');
    if (s.endLabel && last) ends.push({ x: last.x, y: last.y, label: s.label, color: s.color });
    var line = pts.length > 1 ? '<polyline class="trd-line" fill="none" stroke="' + s.color + '" stroke-width="' + (s.muted ? 1.4 : 2.2) + '" stroke-linejoin="round" stroke-linecap="round"' + (s.dash ? ' stroke-dasharray="6 4"' : '') + ' points="' + pts.join(' ') + '"/>' : '';
    if (!s.key) return line + dots.join('');
    return '<g class="trd-mline' + (s.muted ? ' trd-muted' : ' trd-pinned') + '" data-k="' + attr(s.key) + '" data-act="trd-pin" data-v="' + attr(s.key) + '">' +
      (pts.length ? '<polyline class="trd-hit" fill="none" stroke="transparent" stroke-width="12" stroke-linejoin="round" points="' + (pts.length > 1 ? pts.join(' ') : pts[0] + ' ' + pts[0]) + '"/>' : '') +
      line + dots.join('') + '</g>';
  }).join('');

  // Names at the line ends, nudged apart so they never sit on each other. The text keeps the ink colour; the swatch carries the line's.
  var endLabels = '';
  if (ends.length) {
    ends.sort(function (a, b) { return a.y - b.y; });
    var prevY = -Infinity;
    ends.forEach(function (e) { e.ly = Math.max(e.y, prevY + 12); prevY = e.ly; });
    var over = prevY - (padT + plotH);
    if (over > 0) ends.forEach(function (e) { e.ly -= over; });
    endLabels = ends.map(function (e) {
      var label = e.label.length > 15 ? e.label.slice(0, 14) + '…' : e.label;
      return '<rect x="' + (e.x + 8).toFixed(1) + '" y="' + (e.ly - 4).toFixed(1) + '" width="8" height="3" fill="' + e.color + '"/>' +
        '<text x="' + (e.x + 20).toFixed(1) + '" y="' + (e.ly + 3.5).toFixed(1) + '" font-size="10" fill="var(--ink-2, currentColor)">' + esc(label) + '</text>';
    }).join('');
  }

  // The hover layer: a guide that snaps to the nearest pull (trendsBindCharts moves it and fills the readout).
  var id = 'trdc' + (++TRENDS_CHART_SEQ);
  TRENDS_CHARTS[id] = {
    labels: labels.slice(), W: W, isPct: !!o.isPct, kind: o.kind || '',
    xs: labels.map(function (lb, i) { return xOf(i); }),
    series: seriesList.map(function (s) { return { label: s.label, color: s.color, values: s.values, key: s.key || '', muted: !!s.muted, ref: !!s.ref }; })
  };
  var guide = '<line class="trd-guide" x1="0" y1="' + padT + '" x2="0" y2="' + (padT + plotH) + '" stroke="var(--ink-3)" stroke-width="1" style="display:none"/>';

  // First and last date always; others only where there is room for them.
  var lastX = -Infinity, xLabels = '';
  labels.forEach(function (lb, i) {
    var x = xOf(i), edge = i === 0 || i === count - 1;
    if (!edge && (x - lastX < 56 || (xOf(count - 1) - x) < 56)) return;
    var anchor = count === 1 ? 'middle' : i === 0 ? 'start' : i === count - 1 ? 'end' : 'middle';
    xLabels += '<text x="' + x.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + anchor + '" font-size="10" fill="var(--ink-3)">' + esc(trendsShortDate(lb, i === 0 || i === count - 1)) + '</text>';
    lastX = x;
  });

  var legend = o.noLegend ? '' : '<div class="trends-legend">' + seriesList.map(function (s) {
    return '<span><i style="background:' + s.color + (s.dash ? ';height:0;border-top:2px dashed ' + s.color + ';background:none' : '') + '"></i>' + esc(s.label) + '</span>';
  }).join('') + '</div>';

  return '<div class="trd-chart' + (o.kind ? ' trd-chart-' + o.kind : '') + '" data-chart="' + id + '" tabindex="0" aria-label="' + attr((o.title || 'Trend chart') + '. Point at the chart, or use the left and right arrow keys, to read the figures on each date.') + '">' +
    legend + '<svg viewBox="0 0 ' + W + ' ' + H + '" class="trends-svg" role="img" aria-label="' + attr(o.title || 'Trend chart') + '">' +
    grid + targetLine + markers + guide + paths + endLabels + xLabels + '</svg><div class="trd-tip" hidden></div></div>';
}

// Every chart drawn in the current render, by id: what the hover readout needs. renderTrends starts it afresh.
var TRENDS_CHARTS = {};
var TRENDS_CHART_SEQ = 0;

// The app's own pct(): it cuts rather than rounds, so the readout agrees with the tiles above it.
function trendsPctText(v) { return pct(v); }

/**
 * The hover readout at one date: every line of a normal chart; on By municipality, the pinned ones and the
 * one under the pointer (or, with none pinned, every municipality), highest first, then the area line.
 * Rows: {label, color, value, hot, ref, more}.
 */
function trendsTipRows(c, i, hot) {
  var fmt = function (v) { return c.isPct ? trendsPctText(v) : n(Math.round(v)); };
  var has = function (s) { var v = s.values[i]; return v !== null && v !== undefined && !isNaN(v); };
  if (c.kind !== 'munis') return c.series.filter(has).map(function (s) { return { label: s.label, color: s.color, value: fmt(s.values[i]) }; });
  var lines = c.series.filter(function (s) { return s.key && has(s); });
  var hotS = hot ? lines.filter(function (s) { return s.key === hot; })[0] || null : null;
  var pick = lines.filter(function (s) { return !s.muted; });
  if (hotS && pick.indexOf(hotS) === -1) pick.push(hotS);
  if (!pick.length) pick = lines.slice();
  pick.sort(function (a, b) { return b.values[i] - a.values[i] || (a.label < b.label ? -1 : 1); });
  var more = 0, CAP = 10;
  if (pick.length > CAP) {
    more = pick.length - CAP;
    var keepHot = hotS && pick.indexOf(hotS) >= CAP;
    pick = pick.slice(0, CAP);
    if (keepHot) pick[CAP - 1] = hotS;
  }
  var rows = pick.map(function (s) { return { label: s.label, color: s.muted ? '' : s.color, value: fmt(s.values[i]), hot: s === hotS }; });
  c.series.filter(function (s) { return s.ref && has(s); }).forEach(function (s) { rows.push({ label: s.label, color: s.color, value: fmt(s.values[i]), ref: true }); });
  if (more) rows.push({ label: 'and ' + more + ' more. Point at a line, or pin it, to read it.', more: true });
  return rows;
}

/** Wires the hover readout to every chart in scope: pointer or arrow keys pick the nearest pull; a municipality line under the pointer comes forward. */
function trendsBindCharts(scope) {
  if (!scope || !scope.querySelectorAll) return;
  Array.prototype.forEach.call(scope.querySelectorAll('.trd-chart[data-chart]'), function (el) {
    var c = TRENDS_CHARTS[el.getAttribute('data-chart')];
    if (!c || el.__trdBound) return;
    el.__trdBound = true;
    var svg = el.querySelector('svg'), tip = el.querySelector('.trd-tip'), guide = el.querySelector('.trd-guide');
    var cur = -1, hot = '';
    function setHot(k) {
      if (k === hot) return;
      hot = k;
      el.classList.toggle('has-hot', !!k);
      Array.prototype.forEach.call(el.querySelectorAll('.trd-mline'), function (g) { g.classList.toggle('hot', !!k && g.getAttribute('data-k') === k); });
      // The hovered line is drawn last so nothing covers it.
      var g = k && el.querySelector('.trd-mline.hot');
      if (g && g.parentNode) g.parentNode.appendChild(g);
    }
    function show(i) {
      if (i < 0 || i >= c.labels.length) return;
      cur = i;
      var x = c.xs[i];
      guide.setAttribute('x1', x); guide.setAttribute('x2', x); guide.style.display = '';
      while (tip.firstChild) tip.removeChild(tip.firstChild);
      var h = document.createElement('div'); h.className = 'trd-tip-date'; h.textContent = trendsShortDate(c.labels[i], true); tip.appendChild(h);
      trendsTipRows(c, i, hot).forEach(function (r) {
        var row = document.createElement('div');
        row.className = 'trd-tip-row' + (r.hot ? ' hot' : '') + (r.ref ? ' ref' : '') + (r.more ? ' more' : '');
        if (!r.more) { var sw = document.createElement('i'); if (r.color) sw.style.background = r.color; row.appendChild(sw); }
        var name = document.createElement('span'); name.textContent = r.label; row.appendChild(name);
        if (!r.more) { var val = document.createElement('b'); val.textContent = r.value; row.appendChild(val); }
        tip.appendChild(row);
      });
      tip.hidden = false;
      var box = svg.getBoundingClientRect(), wrap = el.getBoundingClientRect();
      var px = box.left - wrap.left + (x / c.W) * box.width;
      var right = px > wrap.width * 0.55;
      tip.style.left = right ? '' : (px + 12) + 'px';
      tip.style.right = right ? (wrap.width - px + 12) + 'px' : '';
      tip.style.top = (box.top - wrap.top + 6) + 'px';
    }
    function hide() { cur = -1; tip.hidden = true; guide.style.display = 'none'; setHot(''); }
    el.addEventListener('pointermove', function (ev) {
      var box = svg.getBoundingClientRect(); if (!box.width) return;
      var x = (ev.clientX - box.left) / box.width * c.W, best = 0;
      c.xs.forEach(function (cx, i) { if (Math.abs(cx - x) < Math.abs(c.xs[best] - x)) best = i; });
      var line = ev.target && ev.target.closest ? ev.target.closest('.trd-mline') : null;
      setHot(line ? line.getAttribute('data-k') : '');
      show(best);
    });
    el.addEventListener('pointerleave', hide);
    el.addEventListener('focus', function () { show(cur === -1 ? c.labels.length - 1 : cur); });
    el.addEventListener('blur', hide);
    el.addEventListener('keydown', function (ev) {
      if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
        ev.preventDefault();
        show(Math.max(0, Math.min(c.labels.length - 1, (cur === -1 ? c.labels.length - 1 : cur) + (ev.key === 'ArrowLeft' ? -1 : 1))));
      } else if (ev.key === 'Escape') hide();
    });
  });
}

var TRENDS_DAY_MS = 86400000;
function trendsIsoPlus(iso, days) { return new Date(trendsTime(iso) + days * TRENDS_DAY_MS).toISOString().slice(0, 10); }
var TRENDS_PACE_WINDOW = 14;   // days of pulls the pace is measured over

/**
 * The recent daily pace of one measure and when it reaches its target at that pace.
 * pts: [{date, v}] oldest first. target: 1 for a rate that should rise to 100%, 0 for a backlog that should clear.
 * The pace runs from the earliest pull within TRENDS_PACE_WINDOW days of the latest one (else the pull before it).
 * status: 'on' (heading for the target, finish set), 'stalled' (no movement), 'away' (moving away),
 *         'done' (target reached), 'one' (a single pull, no pace yet).
 */
function trendsPace(pts, target) {
  var ok = (pts || []).filter(function (p) { return p && p.v !== null && p.v !== undefined && !isNaN(p.v) && !isNaN(trendsTime(p.date)); });
  if (!ok.length) return null;
  var last = ok[ok.length - 1], up = target > 0;
  var out = { to: last.date, value: last.v, target: target };
  if (up ? last.v >= target - 1e-9 : last.v <= target) { out.status = 'done'; return out; }
  if (ok.length < 2) { out.status = 'one'; return out; }
  var tLast = trendsTime(last.date), base = ok[ok.length - 2];
  for (var i = 0; i < ok.length - 1; i++) {
    if (tLast - trendsTime(ok[i].date) <= TRENDS_PACE_WINDOW * TRENDS_DAY_MS) { base = ok[i]; break; }
  }
  out.from = base.date;
  out.days = Math.max(1, Math.round((tLast - trendsTime(base.date)) / TRENDS_DAY_MS));
  out.delta = last.v - base.v;
  out.perDay = out.delta / out.days;
  var gain = up ? out.delta : -out.delta, still = up ? 0.0005 : 0.5;   // under 0.05 pts or half a form: no movement
  if (Math.abs(out.delta) < still) { out.status = 'stalled'; return out; }
  if (gain < 0) { out.status = 'away'; return out; }
  out.status = 'on';
  out.daysLeft = Math.ceil(Math.abs(target - last.v) / Math.abs(out.perDay) - 1e-9);
  out.finish = out.daysLeft > 365 ? '' : trendsIsoPlus(last.date, out.daysLeft);
  return out;
}

function trendsPts(v) { return (Math.round(v * 1000) / 10).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
function trendsDays(d) { return n(d) + (d === 1 ? ' day' : ' days'); }
/** "Jan 6, 2027" with the year only when it differs from the reference date's. */
function trendsFinishDate(iso, ref) { return trendsShortDate(iso, String(iso).slice(0, 4) !== String(ref || '').slice(0, 4)); }

/** Plain sentences on how fast Fully complete and the MOV backlog are moving, and where that pace lands them. */
function trendsPaceView(series, scopeLabel) {
  if (!series.length) return '';
  var fp = trendsPace(series.map(function (s) { return { date: s.pullDate, v: s.fullyPct }; }), 1);
  var bp = trendsPace(series.map(function (s) { return { date: s.pullDate, v: s.movBacklog }; }), 0);
  var lines = [];
  var span = function (p) { return ' in ' + trendsDays(p.days) + ' (' + esc(trendsShortDate(p.from)) + ' to ' + esc(trendsShortDate(p.to)) + ')'; };
  var finish = function (p, what) {
    if (!p.finish) return ' At this pace ' + what + ' would take more than a year.';
    return ' At this pace ' + what + ' around <b>' + esc(trendsFinishDate(p.finish, p.to)) + '</b>, ' + trendsDays(p.daysLeft) + ' after the latest pull.';
  };
  if (fp) {
    if (fp.status === 'done') lines.push('<b>Fully complete</b> has reached 100%.');
    else if (fp.status === 'one') lines.push('<b>Fully complete</b> is ' + pct(fp.value) + '. The pace shows from the second pull.');
    else if (fp.status === 'stalled') lines.push('<b>Fully complete</b> has not moved since ' + esc(trendsShortDate(fp.from)) + ' (' + pct(fp.value) + '). There is no finish date at this pace.');
    else if (fp.status === 'away') lines.push('<b>Fully complete</b> fell ' + trendsPts(-fp.delta) + ' points' + span(fp) + '. There is no finish date while it is falling.');
    else lines.push('<b>Fully complete</b> rose ' + trendsPts(fp.delta) + ' points' + span(fp) + ', about ' + trendsPts(fp.perDay) + ' points a day.' + finish(fp, 'it reaches 100%'));
  }
  if (bp && bp.status !== 'one') {
    if (bp.status === 'done') lines.push('<b>MOV backlog</b> is cleared.');
    else if (bp.status === 'stalled') lines.push('<b>MOV backlog</b> has not gone down since ' + esc(trendsShortDate(bp.from)) + ' (' + n(bp.value) + ' forms lacking).');
    else if (bp.status === 'away') lines.push('<b>MOV backlog</b> grew by ' + n(Math.round(bp.delta)) + span(bp) + ', to ' + n(bp.value) + ' forms lacking.');
    else lines.push('<b>MOV backlog</b> fell by ' + n(Math.round(-bp.delta)) + span(bp) + ', about ' + n(Math.round(-bp.perDay)) + ' a day.' + finish(bp, 'it clears'));
  }
  if (!lines.length) return '';
  var shortBase = [fp, bp].some(function (p) { return p && p.status === 'on' && p.days < 7; });
  var basis = (fp && fp.days) || (bp && bp.days);
  return '<section class="card trd-pace" aria-label="Pace and projected finish"><div class="bgv-section-head"><h3>Pace and projected finish</h3><span class="bgv-section-meta">' + esc(scopeLabel) + '</span></div>' +
    '<ul>' + lines.map(function (l) { return '<li>' + l + '</li>'; }).join('') + '</ul>' +
    '<p class="tiny muted">A projection assumes the pace of the last ' + (basis ? trendsDays(basis) : 'pulls') + ' holds; it is not a forecast of field work.' +
    (shortBase ? ' It rests on less than a week of pulls, so treat the dates as a rough guide.' : '') + ' The pace is measured over the pulls of the last ' + TRENDS_PACE_WINDOW + ' days.</p></section>';
}

// The four parts every activity target needs before it counts as fully complete.
var TRENDS_PARTS = [
  { key: 'encoded', pct: 'encodedPct', label: 'Encoded', short: 'Encoded', color: 'var(--ink-3)', lacks: 'are not yet encoded in KCIS' },
  { key: 'attendees', pct: 'attendeesPct', label: 'With attendees', short: 'Attendees', color: 'var(--accent)', lacks: 'have no attendees recorded' },
  { key: 'teams', pct: 'teamsPct', label: 'Volunteer teams', short: 'Teams', color: 'var(--neutral, #8a7c5a)', lacks: 'lack a volunteer committee the activity needs' },
  { key: 'movReady', pct: 'movReadyPct', label: 'MOVs ready', short: 'MOVs', color: 'var(--warning)', lacks: 'do not yet have every required MOV' }
];

/** For one date: each part's shortfall, largest first. */
function trendsGaps(s) {
  if (!s || !s.expected) return [];
  return TRENDS_PARTS.map(function (pt) {
    var have = s[pt.key] || 0;
    return { part: pt, have: have, missing: Math.max(0, s.expected - have), share: Math.max(0, s.expected - have) / s.expected };
  }).sort(function (a, b) { return b.missing - a.missing; });
}

/** The Breakdown tab: the four parts over time, then what holds Fully complete back on the latest date. */
function trendsPartsView(series, labels, markers) {
  var lines = TRENDS_PARTS.map(function (pt) {
    return { label: pt.label, color: pt.color, values: series.map(function (s) { return s[pt.pct]; }) };
  }).concat([{ label: 'Fully complete', color: 'var(--positive)', dash: true, values: series.map(function (s) { return s.fullyPct; }) }]);
  var chart = trendsSvgLineChart(lines, labels, { isPct: true, title: 'The four parts of a complete activity over time', markers: markers });
  var latest = series[series.length - 1], gaps = trendsGaps(latest);
  if (!gaps.length) return chart;
  var top = gaps[0];
  var bars = gaps.map(function (g) {
    return '<li><span class="trd-gap-label">' + esc(g.part.label) + '</span>' +
      '<span class="trd-gap-bar" aria-hidden="true"><i style="width:' + (Math.round(g.share * 1000) / 10) + '%;background:' + g.part.color + '"></i></span>' +
      '<span class="trd-gap-num">' + n(g.missing) + ' <small>(' + pct(g.share) + ')</small></span></li>';
  }).join('');
  var lead = top.missing
    ? '<b>' + esc(top.part.label) + '</b> is the largest gap: ' + n(top.missing) + ' of ' + n(latest.expected) + ' activity targets (' + pct(top.share) + ') ' + top.part.lacks + '.'
    : 'Every activity target has all four parts.';
  return chart + '<div class="trd-gaps"><h4>What holds Fully complete back, ' + esc(trendsShortDate(latest.pullDate, true)) + '</h4>' +
    '<p class="tiny">' + lead + ' A target can lack more than one part, so the gaps overlap. Fully complete is ' + pct(latest.fullyPct) + ' (' + n(latest.fully) + ' targets).</p>' +
    '<ol class="trd-gap-list">' + bars + '</ol></div>';
}

// By municipality: the measures a municipality's line can show. scope: the field of the area series for the reference line.
var TRENDS_CMP_METRICS = [
  { id: 'fully', label: 'Fully complete', pct: true, scope: 'fullyPct', get: trendsFully },
  { id: 'overall', label: 'Overall progress', pct: true, scope: 'overallPct', get: trendsOverall },
  { id: 'movReady', label: 'MOVs ready', pct: true, scope: 'movReadyPct', get: function (p) { var e = Number(p.expected_slots) || 0; return e ? (Number(p.mov_ready_slots) || 0) / e : null; } },
  { id: 'attendees', label: 'With attendees', pct: true, scope: 'attendeesPct', get: function (p) { var e = Number(p.expected_slots) || 0; return e ? (Number(p.attendee_slots) || 0) / e : null; } },
  { id: 'backlog', label: 'MOV backlog', pct: false, scope: '', get: function (p) { return Number(p.mov_backlog) || 0; } },
  { id: 'hh', label: 'HH quorum ≥70%', pct: true, scope: 'hhQuorumPct', get: function (p) { var a = Number(p.hh_brgys_assessed) || 0; return a ? (Number(p.hh_brgys_met) || 0) / a : null; } }
];
// Eight categorical colours (light and dark steps in app.css as --trd-s1..8), checked for colour-blind separation on both surfaces.
var TRENDS_PIN_MAX = 8;
function trendsCmpMetric() { return TRENDS_CMP_METRICS.filter(function (m) { return m.id === TRENDS_UI.cmpMetric; })[0] || TRENDS_CMP_METRICS[0]; }
function trendsPinColor(slot) { return 'var(--trd-s' + (slot + 1) + ')'; }
/** Pin or unpin a municipality. A new pin takes the first free colour and keeps it until unpinned. False when all eight are taken. */
function trendsPinToggle(key) {
  var u = TRENDS_UI, i = u.pins.indexOf(key);
  if (i !== -1) { u.pins.splice(i, 1); delete u.pinSlot[key]; return true; }
  if (u.pins.length >= TRENDS_PIN_MAX) return false;
  var used = u.pins.map(function (k) { return u.pinSlot[k]; }), slot = 0;
  while (used.indexOf(slot) !== -1) slot++;
  u.pins.push(key); u.pinSlot[key] = slot;
  return true;
}

/**
 * By municipality. Ranking (the default): one row per municipality, highest first, the bar its latest figure
 * and a hollow dot where it stood at the first pull in view, so the gap is how far it moved; for a rate a
 * dashed line marks the whole area in view. Over time: lines for the pinned municipalities only (up to
 * eight, each in the colour it keeps while pinned) against the area. Grey lines for every municipality
 * buried the comparison when there were only a few pulls.
 */
function trendsMuniModel(points, series) {
  var m = trendsCmpMetric();
  var by = Object.create(null), dset = Object.create(null);
  (points || []).forEach(function (p) {
    var d = trendsDay(p); if (!d || !p.muni_key) return;
    var x = by[p.muni_key] = by[p.muni_key] || { key: p.muni_key, province: trendsProvOf(p), municipality: p.municipality || String(p.muni_key).split('|')[1] || p.muni_key, at: Object.create(null) };
    x.at[d] = trendsNewer(x.at[d], p);
    dset[d] = true;
  });
  var dates = Object.keys(dset).sort();
  var names = Object.create(null);
  var has = function (v) { return v !== null && v !== undefined && !isNaN(v); };
  var munis = Object.keys(by).map(function (k) {
    var x = by[k], own = Object.keys(x.at).sort();
    x.values = dates.map(function (d) { return x.at[d] ? m.get(x.at[d]) : null; });
    x.latest = m.get(x.at[own[own.length - 1]]);
    x.latestDate = own[own.length - 1];
    var firstI = -1;
    x.values.forEach(function (v, i) { if (firstI === -1 && has(v)) firstI = i; });
    x.start = firstI === -1 ? null : x.values[firstI];
    x.startDate = firstI === -1 ? '' : dates[firstI];
    x.change = has(x.start) && has(x.latest) && x.startDate !== x.latestDate ? x.latest - x.start : null;
    names[x.municipality] = (names[x.municipality] || 0) + 1;
    return x;
  });
  // Two provinces have a Loreto: a name that repeats carries its province.
  munis.forEach(function (x) { x.label = names[x.municipality] > 1 ? x.municipality + ' (' + x.province + ')' : x.municipality; });
  var rank = function (v) { return has(v) ? v : -Infinity; };
  munis.sort(function (a, b) { return rank(b.latest) - rank(a.latest) || a.label.localeCompare(b.label); });
  var refVals = m.scope ? dates.map(function (d) { var s = series.filter(function (z) { return z.pullDate === d; })[0]; return s ? s[m.scope] : null; }) : null;
  return { metric: m, dates: dates, munis: munis, refVals: refVals, ref: refVals ? refVals[refVals.length - 1] : null };
}

function trendsRankView(model, scopeName) {
  var m = model.metric, u = TRENDS_UI, munis = model.munis, dates = model.dates;
  var fmt = function (v) { return v === null || v === undefined || isNaN(v) ? '—' : m.pct ? trendsPctText(v) : n(Math.round(v)); };
  var max = m.pct ? 1 : Math.max(1, munis.reduce(function (mx, x) { return Math.max(mx, Number(x.latest) || 0, Number(x.start) || 0); }, 0));
  var at = function (v) { return (Math.max(0, Math.min(1, (Number(v) || 0) / max)) * 100).toFixed(2) + '%'; };
  var full = u.pins.length >= TRENDS_PIN_MAX;
  var first = dates[0], last = dates[dates.length - 1];
  var refLeft = model.ref !== null && model.ref !== undefined ? at(model.ref) : '';
  var id = 'trdb' + (++TRENDS_CHART_SEQ);
  TRENDS_CHARTS[id] = { kind: 'rank', isPct: m.pct, dates: dates, refLabel: scopeName + ', all in view', refVals: model.refVals,
    rows: munis.map(function (x) { return { label: x.label, province: x.province, values: x.values }; }) };
  var rows = munis.map(function (x, i) {
    var on = u.pins.indexOf(x.key) !== -1, color = on ? trendsPinColor(u.pinSlot[x.key]) : '';
    var hasLatest = x.latest !== null && x.latest !== undefined && !isNaN(x.latest);
    var moved = x.change !== null && Math.abs(x.change) > (m.pct ? 0.0005 : 0.5);
    var chg = x.change === null ? '<span class="trd-delta trd-flat">' + (x.startDate === x.latestDate ? 'One pull' : '') + '</span>'
      : trendsDeltaHtml(x.change, m.pct ? 'pct' : 'count', m.id !== 'backlog');
    return '<div class="trd-rank-row' + (on ? ' on' : '') + '" role="listitem" data-i="' + i + '">' +
      '<span class="trd-rank-n">' + (i + 1) + '</span>' +
      '<button type="button" class="trd-rank-pin' + (on ? ' on' : '') + '" data-act="trd-pin" data-v="' + attr(x.key) + '" aria-pressed="' + on + '"' +
        (!on && full ? ' disabled title="Eight are pinned. Unpin one to pin another."' : ' title="' + attr((on ? 'Unpin ' : 'Pin ') + x.label + (on ? '' : ' to draw it in Over time')) + '"') + '>' +
        '<i' + (on ? ' style="background:' + color + ';border-color:' + color + '"' : '') + '></i><span class="sr-only">' + (on ? 'Unpin' : 'Pin') + '</span></button>' +
      '<button type="button" class="trd-rank-name" data-act="trd-rank-open" data-v="' + attr(x.key) + '" title="' + attr('Open ' + x.label + ', ' + x.province + ' on the Compliance chart') + '">' + esc(x.label) + '</button>' +
      '<div class="trd-rank-track">' +
        (hasLatest ? '<span class="trd-rank-bar" style="width:' + at(x.latest) + (on ? ';background:' + color : '') + '"></span>' : '') +
        (moved ? '<span class="trd-rank-start" style="left:' + at(x.start) + '"></span>' : '') +
        (refLeft ? '<span class="trd-rank-ref" style="left:' + refLeft + '"></span>' : '') +
      '</div>' +
      '<b class="trd-rank-val">' + (hasLatest ? fmt(x.latest) : '<span class="muted">No data</span>') + '</b>' +
      '<span class="trd-rank-chg">' + chg + '</span>' +
    '</div>';
  }).join('');
  var ticks = (m.pct ? [0, 0.5, 1] : [0, max / 2, max]).map(function (v, i) {
    return '<span style="left:' + at(v) + '"' + (i === 2 ? ' class="end"' : i === 0 ? ' class="start"' : '') + '>' + esc(m.pct ? Math.round(v * 100) + '%' : n(Math.round(v))) + '</span>';
  }).join('');
  var key = '<div class="trd-rank-key">' +
    '<span><i class="k-bar"></i>' + esc(trendsShortDate(last, true)) + '</span>' +
    (first !== last ? '<span><i class="k-start"></i>' + esc(trendsShortDate(first, true)) + ', first pull in view</span>' : '') +
    (refLeft ? '<span><i class="k-ref"></i>' + esc(scopeName) + ', all in view: ' + fmt(model.ref) + '</span>' : '') +
    (u.pins.length ? '<span class="trd-pin-count">' + n(u.pins.length) + ' of ' + TRENDS_PIN_MAX + ' pinned <button type="button" class="link" data-act="trd-pin-clear">Unpin all</button></span>' : '') +
  '</div>';
  return key +
    '<div class="trd-rank" data-bars="' + id + '">' +
      '<div class="trd-rank-row trd-rank-head" aria-hidden="true"><span class="trd-rank-n"></span><span></span><span class="trd-rank-name">' + n(munis.length) + (munis.length === 1 ? ' municipality' : ' municipalities') + '</span>' +
        '<div class="trd-rank-scale">' + ticks + '</div><span class="trd-rank-val">' + esc(trendsShortDate(last)) + '</span><span class="trd-rank-chg">' + (first !== last ? 'Since ' + esc(trendsShortDate(first)) : '') + '</span></div>' +
      '<div role="list" aria-label="' + attr(m.label + ' by municipality, ' + scopeName + ', highest first') + '">' + rows + '</div>' +
      '<div class="trd-tip" hidden></div>' +
    '</div>' +
    '<p class="tiny muted trd-cover trd-hint">' + (m.id === 'backlog' ? 'Largest backlog first; a fall is progress. ' : 'Highest first. ') +
      'Point at a row to read it on every pull date. Select a name to open it on the Compliance chart, or the square beside it to pin it (up to ' + TRENDS_PIN_MAX + ') and compare pinned municipalities in Over time.</p>';
}

function trendsMuniChartView(points, series, markers, scopeName) {
  var u = TRENDS_UI, model = trendsMuniModel(points, series), m = model.metric;
  var view = u.cmpView === 'lines' ? 'lines' : 'rank';
  var measure = TRENDS_CMP_METRICS.map(function (x) {
    return '<button type="button" class="pchip' + (x.id === m.id ? ' active' : '') + '" data-act="trd-cmp-metric" data-v="' + x.id + '" aria-pressed="' + (x.id === m.id) + '">' + esc(x.label) + '</button>';
  }).join('');
  var views = [['rank', 'Ranking'], ['lines', 'Over time']].map(function (v) {
    return '<button type="button" class="pchip' + (view === v[0] ? ' active' : '') + '" data-act="trd-cmp-view" data-v="' + v[0] + '" aria-pressed="' + (view === v[0]) + '">' + v[1] + '</button>';
  }).join('');
  var bar = '<div class="trd-cmp-bar"><span class="trd-cmp-label">Measure</span><div class="pchips">' + measure + '</div>' +
    '<span class="trd-cmp-label trd-cmp-view">View</span><div class="pchips trd-cmp-views">' + views + '</div></div>';
  if (view === 'rank') return bar + trendsRankView(model, scopeName);

  var pinned = model.munis.filter(function (x) { return u.pins.indexOf(x.key) !== -1; });
  var named = pinned.length && pinned.length <= 4;
  var lines = (model.refVals ? [{ ref: true, label: scopeName + ', all in view', color: 'var(--ink-2, #2b3340)', dash: true, values: model.refVals }] : [])
    .concat(pinned.map(function (x) { return { key: x.key, label: x.label, color: trendsPinColor(u.pinSlot[x.key]), values: x.values, endLabel: named }; }));
  var chart = lines.length
    ? trendsSvgLineChart(lines, model.dates, { isPct: m.pct, kind: 'munis', noLegend: !!named, endLabels: named, markers: markers, title: m.label + ' over time, pinned municipalities, ' + scopeName })
    : '';
  var empty = pinned.length ? '' : '<div class="bgv-notice trd-cmp-empty"><p class="bgv-notice-title">Pin municipalities to compare them over time</p><p>Select the square beside a name below, or in Ranking, to pin up to ' + TRENDS_PIN_MAX + '. Each keeps its colour while pinned.</p></div>';
  var fmt = function (v) { return v === null || v === undefined || isNaN(v) ? '—' : m.pct ? trendsPctText(v) : n(v); };
  var full = pinned.length >= TRENDS_PIN_MAX;
  var chips = model.munis.map(function (x, i) {
    var on = pinned.indexOf(x) !== -1;
    return '<button type="button" class="trd-pin' + (on ? ' on' : '') + '" data-act="trd-pin" data-v="' + attr(x.key) + '" aria-pressed="' + on + '"' + (!on && full ? ' disabled title="Eight are pinned. Unpin one to pin another."' : ' title="' + attr((on ? 'Unpin ' : 'Pin ') + x.label + ', ' + x.province) + '"') + '>' +
      '<span class="trd-pin-rank">' + (i + 1) + '</span><i' + (on ? ' style="background:' + trendsPinColor(u.pinSlot[x.key]) + '"' : '') + '></i>' + esc(x.label) + ' <b>' + fmt(x.latest) + '</b></button>';
  }).join('');
  return bar + empty + chart +
    '<div class="trd-cmp-legend"><div class="trd-cmp-head"><span>' + (pinned.length ? n(pinned.length) + ' of ' + TRENDS_PIN_MAX + ' pinned' : 'None pinned') + ' · highest ' + esc(m.label) + ' first</span>' +
      (pinned.length ? '<button type="button" class="link" data-act="trd-pin-clear">Unpin all</button>' : '') + '</div>' +
      '<div class="trd-pins">' + chips + '</div>' +
      '<p class="tiny muted">Point at the chart to read the pinned municipalities on a date. Pins stay when you change the measure, the view or the province.</p></div>';
}

/** Hover and keyboard readout for the Ranking rows: the municipality's figure on every pull date, and the area's. */
function trendsBindBars(scope) {
  if (!scope || !scope.querySelectorAll) return;
  Array.prototype.forEach.call(scope.querySelectorAll('.trd-rank[data-bars]'), function (el) {
    var c = TRENDS_CHARTS[el.getAttribute('data-bars')];
    if (!c || el.__trdBound) return;
    el.__trdBound = true;
    var tip = el.querySelector('.trd-tip'), cur = null;
    var fmt = function (v) { return v === null || v === undefined || isNaN(v) ? '—' : c.isPct ? trendsPctText(v) : n(Math.round(v)); };
    function show(row) {
      if (!row || row === cur) return;
      var r = c.rows[Number(row.getAttribute('data-i'))]; if (!r) return;
      if (cur) cur.classList.remove('hot');
      cur = row; row.classList.add('hot');
      while (tip.firstChild) tip.removeChild(tip.firstChild);
      var h = document.createElement('div'); h.className = 'trd-tip-date'; h.textContent = r.label + ', ' + r.province; tip.appendChild(h);
      c.dates.forEach(function (d, i) {
        var line = document.createElement('div'); line.className = 'trd-tip-row trd-tip-plain';
        var a = document.createElement('span'); a.textContent = trendsShortDate(d, true); line.appendChild(a);
        var b = document.createElement('b'); b.textContent = fmt(r.values[i]); line.appendChild(b);
        tip.appendChild(line);
      });
      if (c.refVals) {
        var ref = document.createElement('div'); ref.className = 'trd-tip-row trd-tip-plain ref';
        var ra = document.createElement('span'); ra.textContent = c.refLabel + ', ' + trendsShortDate(c.dates[c.dates.length - 1]); ref.appendChild(ra);
        var rb = document.createElement('b'); rb.textContent = fmt(c.refVals[c.refVals.length - 1]); ref.appendChild(rb);
        tip.appendChild(ref);
      }
      tip.hidden = false;
      var box = el.getBoundingClientRect(), rb2 = row.getBoundingClientRect();
      var below = rb2.bottom - box.top + 4, above = rb2.top - box.top - tip.offsetHeight - 4;
      tip.style.top = (above > 30 && below + tip.offsetHeight > box.height ? above : below) + 'px';
      tip.style.left = Math.min(box.width - tip.offsetWidth - 4, Math.max(0, (box.width * 0.42))) + 'px';
      tip.style.right = '';
    }
    function hide() { if (cur) cur.classList.remove('hot'); cur = null; tip.hidden = true; }
    el.addEventListener('pointermove', function (ev) {
      var row = ev.target && ev.target.closest ? ev.target.closest('.trd-rank-row[data-i]') : null;
      if (row) show(row); else hide();
    });
    el.addEventListener('pointerleave', hide);
    el.addEventListener('focusin', function (ev) { show(ev.target && ev.target.closest ? ev.target.closest('.trd-rank-row[data-i]') : null); });
    el.addEventListener('focusout', function (ev) { if (!ev.relatedTarget || !el.contains(ev.relatedTarget)) hide(); });
  });
}

/** Whether a count moved enough between pulls (a fifth or more, or from or to none) to call it a change in the data. */
function trendsBigShift(a, b) {
  a = Number(a) || 0; b = Number(b) || 0;
  if (a === b) return false;
  if (!a || !b) return true;
  return Math.abs(b - a) / Math.max(a, b) >= 0.2;
}

/**
 * Changes in what the data covers, rather than in field work: more municipalities, more MResTs or assemblies
 * assessed, changed targets or MOV requirements, DQA counted for the first time. Each note names the tabs and
 * tiles it affects, so a jump such as KPI 1.10 going from 0% to 45% is not read as progress.
 */
function trendsDataNotes(series, oneMuni) {
  var notes = [];
  var add = function (d, tabs, tile, text) { notes.push({ date: d, tabs: tabs, tile: tile, text: text }); };
  var moved = function (b, a) { return b > a ? 'up from ' + n(a) : 'down from ' + n(a); };
  for (var i = 1; i < series.length; i++) {
    var a = series[i - 1], b = series[i], d = b.pullDate, was = esc(trendsShortDate(a.pullDate));
    if (!oneMuni && b.munis > a.munis) {
      var k = b.munis - a.munis;
      add(d, ['progress', 'parts', 'burndown', 'kpi'], '', n(k) + (k === 1 ? ' municipality' : ' municipalities') + ' published for the first time, so the region figures cover ' + n(b.munis) + ' from this date, ' + moved(b.munis, a.munis) + '.');
    }
    if (a.expected && b.expected && Math.abs(b.expected - a.expected) / a.expected >= 0.05) {
      add(d, ['progress', 'parts'], 'fully', 'Activity targets went from ' + n(a.expected) + ' to ' + n(b.expected) + ' (a new export, changed field conduct or baseline), so the percentages before and after are not directly comparable.');
    }
    if (a.movRequired && b.movRequired && trendsBigShift(a.movRequired, b.movRequired)) {
      add(d, ['burndown', 'progress', 'parts'], 'backlog', 'Required MOV forms went from ' + n(a.movRequired) + ' to ' + n(b.movRequired) + ', so the MOV backlog moved with the requirements, not only with uploads.');
    }
    if (trendsBigShift(a.mrestInKcis, b.mrestInKcis)) {
      add(d, ['kpi'], 'kpi110', oneMuni
        ? (b.mrestInKcis ? 'MResT data was included from this pull, so KPI 1.10 is assessed from here.' : 'MResT data was not included in this pull.')
        : 'MResT data covers ' + n(b.mrestInKcis) + ' municipalities, ' + moved(b.mrestInKcis, a.mrestInKcis) + ' on ' + was + '. KPI 1.10 is the share of these that meet it, so most of its change on this date comes from the added data, not from field work.');
    }
    if (trendsBigShift(a.hhAssessed, b.hhAssessed)) {
      add(d, ['kpi'], 'hh', 'Household quorum is assessed for ' + n(b.hhAssessed) + ' barangay assemblies, ' + moved(b.hhAssessed, a.hhAssessed) + ' on ' + was + ', so part of its change comes from the assemblies added.');
    }
    if (!a.dqaMunis && b.dqaMunis) {
      add(d, ['burndown'], 'dqa', 'Open DQA findings are counted from this pull. Pulls published before it did not record them.');
    }
  }
  return notes;
}

function trendsDaysAgo(isoDate) {
  if (!isoDate) return null;
  var nowStr = typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10);
  var a = Date.parse(isoDate + 'T00:00:00Z'), b = Date.parse(nowStr + 'T00:00:00Z');
  if (isNaN(a) || isNaN(b)) return null;
  return Math.max(0, Math.round((b - a) / 86400000));
}

/**
 * Each municipality's own progress across its pulls: the latest Fully complete, the change since its
 * previous pull and since its first one in view, and the line for a sparkline on the shared dates.
 */
function trendsMuniProgress(points) {
  var byMuni = Object.create(null), dateSet = Object.create(null);
  (points || []).forEach(function (p) {
    var d = trendsDay(p); if (!d || !p.muni_key) return;
    var m = byMuni[p.muni_key] = byMuni[p.muni_key] || { key: p.muni_key, province: p.province || String(p.muni_key).split('|')[0], municipality: p.municipality || String(p.muni_key).split('|')[1] || p.muni_key, at: Object.create(null) };
    m.at[d] = trendsNewer(m.at[d], p);
    dateSet[d] = true;
  });
  var dates = Object.keys(dateSet).sort();
  var diff = function (a, b) { return a === null || b === null ? null : a - b; };
  var rows = Object.keys(byMuni).map(function (k) {
    var m = byMuni[k], own = Object.keys(m.at).sort(), last = m.at[own[own.length - 1]];
    var prev = own.length > 1 ? m.at[own[own.length - 2]] : null, first = own.length > 1 ? m.at[own[0]] : null;
    var fully = trendsFully(last), change = prev ? diff(fully, trendsFully(prev)) : null;
    var backlog = Number(last.mov_backlog) || 0;
    // Stalled: Fully complete, Overall and the MOV backlog all unchanged over the last two pulls or more.
    var same = function (p) {
      return Math.abs((trendsFully(p) || 0) - (fully || 0)) < 0.0005 && Math.abs((trendsOverall(p) || 0) - (trendsOverall(last) || 0)) < 0.0005 &&
        (Number(p.mov_backlog) || 0) === backlog;
    };
    var run = own.length - 1;
    while (run > 0 && same(m.at[own[run - 1]])) run--;
    var still = own.length - 1 - run;
    var pace = trendsPace(own.map(function (d) { return { date: d, v: trendsFully(m.at[d]) }; }), 1);
    var expected = Number(last.expected_slots) || 0, gap = null;
    if (expected) {
      TRENDS_PARTS.forEach(function (pt) {
        var have = Number(last[{ encoded: 'encoded_slots', attendees: 'attendee_slots', teams: 'team_slots', movReady: 'mov_ready_slots' }[pt.key]]) || 0;
        if (have < expected && (!gap || have / expected < gap.share)) gap = { part: pt, share: have / expected, missing: expected - have };
      });
    }
    return {
      key: k, province: m.province, municipality: m.municipality,
      latestDate: own[own.length - 1], prevDate: prev ? own[own.length - 2] : '', firstDate: first ? own[0] : '', pulls: own.length,
      fully: fully, fullySlots: Number(last.fully_complete_slots) || 0, expected: Number(last.expected_slots) || 0,
      change: change, sinceFirst: first ? diff(fully, trendsFully(first)) : null,
      overall: trendsOverall(last), overallChange: prev ? diff(trendsOverall(last), trendsOverall(prev)) : null,
      backlog: backlog, backlogChange: prev ? backlog - (Number(prev.mov_backlog) || 0) : null,
      lost: last.lost_items === null || last.lost_items === undefined ? null : Number(last.lost_items) || 0,
      trend: change === null ? 'new' : change > 0.0005 ? 'up' : change < -0.0005 ? 'down' : 'flat',
      stalled: still >= 2 && fully !== null && fully < 1, stalledSince: still >= 2 ? own[run] : '',
      // finish sorts the "At this pace" column: done first, then the soonest date, over a year last.
      pace: pace, finish: !pace ? null : pace.status === 'done' ? trendsDay(last) : pace.status === 'on' ? (pace.finish || '9999-12-31') : null,
      gap: gap, gapShare: gap ? gap.share : null,
      cutoff: !!last.is_official_cutoff,
      spark: dates.map(function (d) { return m.at[d] ? trendsFully(m.at[d]) : null; })
    };
  });
  return { dates: dates, rows: rows };
}

var TRENDS_MP_FILTERS = [
  ['up', 'Improved', function (r) { return r.trend === 'up'; }],
  ['flat', 'No change', function (r) { return r.trend === 'flat'; }],
  ['stalled', 'Stalled', function (r) { return r.stalled; }],
  ['down', 'Slipped', function (r) { return r.trend === 'down'; }],
  ['new', 'First pull', function (r) { return r.trend === 'new'; }]
];
function trendsMpSearch(rows, q) {
  var t = String(q || '').trim().toLowerCase();
  return t ? rows.filter(function (r) { return (r.municipality + ' ' + r.province).toLowerCase().indexOf(t) !== -1; }) : rows;
}
/** The rows as the table shows them: search, chip, then sort. The CSV uses the same. */
function trendsMpRows(rows, q, filter, sort, dir) {
  var f = TRENDS_MP_FILTERS.filter(function (x) { return x[0] === filter; })[0];
  var out = trendsMpSearch(rows, q).filter(f ? f[2] : function () { return true; });
  var key = sort || 'fully', d = sort ? (dir === 1 ? 1 : -1) : -1;
  var byName = function (a, b) { return a.municipality.localeCompare(b.municipality) || a.province.localeCompare(b.province); };
  return out.slice().sort(function (a, b) {
    if (key === 'name') return d * (a.province.localeCompare(b.province) || byName(a, b));
    var va = key === 'date' ? a.latestDate : a[key], vb = key === 'date' ? b.latestDate : b[key];
    var na = va === null || va === undefined || va === '', nb = vb === null || vb === undefined || vb === '';
    if (na || nb) return na === nb ? byName(a, b) : na ? 1 : -1;   // no figure: always last
    return (va < vb ? -d : va > vb ? d : 0) || byName(a, b);
  });
}
/** "▲ 4.1 pts", "▼ 12", "No change": coloured by whether the move is good, so a falling backlog is green. */
function trendsDeltaHtml(change, kind, goodWhenUp) {
  if (change === null || change === undefined) return '';
  var v = kind === 'pct' ? Math.round(change * 1000) / 10 : Math.round(change);
  if (!v) return '<span class="trd-delta trd-flat">No change</span>';
  var good = (v > 0) === (goodWhenUp !== false);
  var txt = (v > 0 ? '\u25b2 ' : '\u25bc ') + Math.abs(v).toLocaleString('en-US', kind === 'pct' ? { minimumFractionDigits: 1, maximumFractionDigits: 1 } : {}) + (kind === 'pct' ? ' pts' : '');
  return '<span class="trd-delta ' + (good ? 'trd-good' : 'trd-bad') + '">' + txt + '</span>';
}
function trendsSparkline(values, label) {
  var W = 84, H = 22, pts = [], last = null, count = values.length;
  values.forEach(function (v, i) {
    if (v === null || v === undefined) return;
    var x = count === 1 ? W / 2 : 2 + (i / (count - 1)) * (W - 4), y = H - 2 - Math.max(0, Math.min(1, v)) * (H - 4);
    pts.push(x.toFixed(1) + ',' + y.toFixed(1)); last = [x, y];
  });
  if (!last) return '';
  return '<svg class="trd-spark" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + attr(label) + '">' +
    '<line x1="0" y1="' + (H - 2) + '" x2="' + W + '" y2="' + (H - 2) + '" stroke="var(--rule)"/>' +
    (pts.length > 1 ? '<polyline fill="none" stroke="var(--accent)" stroke-width="1.6" points="' + pts.join(' ') + '"/>' : '') +
    '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="2.4" fill="var(--accent)"/></svg>';
}
/** The "At this pace" words for one municipality, for the table and the CSV. */
function trendsFinishText(r) {
  var p = r.pace;
  if (!p || p.status === 'one') return '';
  if (p.status === 'done') return 'Done';
  if (p.status === 'stalled') return 'No movement';
  if (p.status === 'away') return 'Falling';
  return p.finish ? trendsFinishDate(p.finish, r.latestDate) : 'Over a year';
}
function trendsFinishCell(r) {
  var p = r.pace, t = trendsFinishText(r);
  if (!t) return '<span class="tiny muted" title="One pull so far: the pace shows from the second">—</span>';
  if (p.status === 'on') return '<strong>' + esc(t) + '</strong><div class="tiny">' + (p.finish ? 'in ' + trendsDays(p.daysLeft) + ', ' : '') + trendsPts(p.perDay) + ' pts a day</div>';
  if (p.status === 'done') return '<span class="trd-good">' + esc(t) + '</span>';
  return '<span class="tiny ' + (p.status === 'away' ? 'trd-bad' : 'muted') + '" title="No finish date while Fully complete is not rising">' + esc(t) + '</span>';
}
function trendsMpView(mp) {
  var u = TRENDS_UI, all = mp.rows, base = trendsMpSearch(all, u.mpQ);
  var rows = trendsMpRows(all, u.mpQ, u.mpFilter, u.mpSort, u.mpDir);
  var chips = TRENDS_MP_FILTERS.filter(function (f) { return (f[0] !== 'new' && f[0] !== 'stalled') || all.some(f[2]); }).map(function (f) {
    return profileChip('trd-mp-filter', u.mpFilter === f[0] ? '' : f[0], f[1], base.filter(f[2]).length, u.mpFilter === f[0]);
  }).join('');
  var shown = u.mpQ || u.mpFilter ? n(rows.length) + ' of ' + n(all.length) + ' municipalities shown' : n(rows.length) + (rows.length === 1 ? ' municipality' : ' municipalities');
  function th(key, label, css) {
    var on = u.mpSort === key, cls = css ? ' class="' + css + '"' : '';
    return '<th scope="col"' + cls + ' aria-sort="' + (on ? (u.mpDir === 1 ? 'ascending' : 'descending') : 'none') + '"><button type="button" class="kpi-hh-sort" data-act="trd-mp-sort" data-v="' + key + '" title="Sort by this column">' + label +
      '<i aria-hidden="true">' + (on ? (u.mpDir === 1 ? ' \u25b2' : ' \u25bc') : '') + '</i></button></th>';
  }
  var first = mp.dates[0], lastDate = mp.dates[mp.dates.length - 1];
  // Lost needs a publisher with an earlier pull to compare with; until one has it, the column would be all dashes.
  var showLost = all.some(function (r) { return r.lost !== null; });
  var body = rows.map(function (r) {
    var on = u.muni === r.key;
    return '<tr' + (on ? ' class="trd-mp-on"' : '') + '><td><button type="button" class="link trd-mp-name" data-act="trd-mp-open" data-v="' + attr(r.key) + '" title="Show this municipality in the chart above">' + esc(r.municipality) + '</button><div class="tiny">' + esc(r.province) + '</div></td>' +
      '<td class="num"><strong>' + pct(r.fully) + '</strong><div class="tiny">' + n(r.fullySlots) + ' of ' + n(r.expected) + '</div></td>' +
      '<td class="num">' + (r.trend === 'new' ? '<span class="tiny muted">First pull</span>' : trendsDeltaHtml(r.change, 'pct', true)) +
        (r.stalled ? '<div class="tiny trd-stalled" title="Fully complete, Overall and the MOV backlog have stayed the same in every pull since this date">No movement since ' + esc(trendsShortDate(r.stalledSince)) + '</div>' : r.prevDate ? '<div class="tiny">since ' + esc(trendsShortDate(r.prevDate)) + '</div>' : '') + '</td>' +
      '<td class="num">' + (r.sinceFirst === null ? '<span class="tiny muted">\u2014</span>' : trendsDeltaHtml(r.sinceFirst, 'pct', true)) + '</td>' +
      '<td>' + trendsSparkline(r.spark, 'Fully complete, ' + r.municipality + ', ' + trendsShortDate(first) + ' to ' + trendsShortDate(lastDate)) + '</td>' +
      '<td class="num">' + pct(r.overall) + (r.overallChange !== null ? '<div class="tiny">' + trendsDeltaHtml(r.overallChange, 'pct', true) + '</div>' : '') + '</td>' +
      '<td class="num">' + n(r.backlog) + (r.backlogChange !== null ? '<div class="tiny">' + trendsDeltaHtml(r.backlogChange, 'count', false) + '</div>' : '') + '</td>' +
      (!showLost ? '' : '<td class="num">' + (r.lost === null ? '<span class="tiny muted" title="The publisher had no earlier pull to compare with">\u2014</span>' : r.lost ? '<span class="trd-lost" title="Items in KCIS at the previous pull and gone from this one. Open the municipality profile for the list.">' + n(r.lost) + '</span>' : '0') + '</td>') +
      '<td>' + (r.gap ? '<span class="trd-gap-tag" title="' + attr(n(r.gap.missing) + ' of ' + n(r.expected) + ' activity targets ' + r.gap.part.lacks) + '"><i style="background:' + r.gap.part.color + '"></i>' + esc(r.gap.part.short) + '</span><div class="tiny">' + pct(r.gap.share) + ' ready</div>' : '<span class="tiny muted">None</span>') + '</td>' +
      '<td>' + trendsFinishCell(r) + '</td>' +
      '<td>' + esc(trendsShortDate(r.latestDate)) + (r.cutoff ? '<div><span class="bgv-flag bgv-flag-navy">Cut-off</span></div>' : '') + '</td></tr>';
  }).join('');
  var empty = '<tr><td colspan="' + (showLost ? 11 : 10) + '" class="empty-state">No municipality matches ' + (u.mpQ ? '\u201c' + esc(u.mpQ) + '\u201d' : '') + (u.mpQ && u.mpFilter ? ' under ' : '') +
    (u.mpFilter ? '<b>' + esc((TRENDS_MP_FILTERS.filter(function (f) { return f[0] === u.mpFilter; })[0] || ['', ''])[1]) + '</b>' : '') + '.</td></tr>';
  return '<section class="card trd-mp" id="trd-mp" aria-label="Municipality progress">' +
    '<div class="bgv-section-head"><h3>Municipality progress</h3><span class="bgv-section-meta">Fully complete per municipality, ' + esc(trendsShortDate(first, true)) + (lastDate !== first ? ' to ' + esc(trendsShortDate(lastDate, true)) : '') + '</span></div>' +
    '<p class="tiny muted trd-mp-help">Fully complete is the share of activity targets encoded, with attendees, the volunteer committees they need and every required MOV attached. <b>Change</b> compares each municipality with its own previous pull; <b>Stalled</b> means nothing moved over the last two pulls or more.' + (showLost ? ' <b>Lost</b> counts items that were in KCIS at the publisher\u2019s previous pull and are gone now.' : '') + ' <b>Main gap</b> is the part fewest targets have, the one to chase first. <b>At this pace</b> is when Fully complete would reach 100% if its recent pace holds. Select a name to see its lines in the chart.</p>' +
    '<div class="kpi-hh-tools">' +
      '<label class="field psearch"><span class="sr-only">Find municipality</span><input id="trd-mp-q" type="search" value="' + attr(u.mpQ) + '" placeholder="Find municipality or province\u2026"></label>' +
      '<div class="pchips">' + chips + '</div>' +
      '<span class="tiny muted" aria-live="polite">' + shown + '</span>' +
      (u.mpSort ? '<button type="button" class="link" data-act="trd-mp-sort" data-v="">Default order</button>' : '<span class="tiny muted">Highest first. Select a column heading to sort.</span>') +
      '<button type="button" class="btn ghost btn-sm" data-act="trd-mp-csv" style="margin-left:auto">' + icon('download') + ' <span>Export CSV</span></button>' +
    '</div>' +
    '<div class="table-wrap"><table class="grid trd-mp-table"><thead><tr>' + th('name', 'Municipality') + th('fully', 'Fully complete', 'num') + th('change', 'Change', 'num') +
      th('sinceFirst', 'Since ' + esc(trendsShortDate(first)), 'num') + '<th scope="col">Trend</th>' + th('overall', 'Overall', 'num') + th('backlog', 'MOV backlog', 'num') + (showLost ? th('lost', 'Lost', 'num') : '') + th('gapShare', 'Main gap') + th('finish', 'At this pace') + th('date', 'Latest pull') + '</tr></thead>' +
      '<tbody>' + (body || empty) + '</tbody></table></div></section>';
}
function trendsMpCsv(mp) {
  var u = TRENDS_UI, rows = trendsMpRows(mp.rows, u.mpQ, u.mpFilter, u.mpSort, u.mpDir);
  var p1 = function (v) { return v === null || v === undefined ? '' : (Math.round(v * 1000) / 10).toFixed(1); };
  var head = ['Province', 'Municipality', 'Latest pull', 'Previous pull', 'Fully complete %', 'Fully complete targets', 'Activity targets', 'Change since previous pull (pts)',
    'Change since ' + (mp.dates[0] || 'first pull') + ' (pts)', 'Overall %', 'MOV backlog', 'MOV backlog change', 'Lost since previous pull', 'Trend', 'Official cut-off',
    'Stalled since', 'Main gap', 'Main gap ready %', 'Pace (pts a day)', 'At this pace'];
  var label = { up: 'Improved', flat: 'No change', down: 'Slipped', 'new': 'First pull' };
  return [head].concat(rows.map(function (r) {
    var p = r.pace;
    return [r.province, r.municipality, r.latestDate, r.prevDate, p1(r.fully), r.fullySlots, r.expected, p1(r.change), p1(r.sinceFirst), p1(r.overall), r.backlog,
      r.backlogChange === null ? '' : r.backlogChange, r.lost === null ? '' : r.lost, label[r.trend], r.cutoff ? 'Yes' : 'No',
      r.stalled ? r.stalledSince : '', r.gap ? r.gap.part.label : '', r.gap ? p1(r.gap.share) : '',
      p && p.perDay !== undefined ? p1(p.perDay) : '', p && p.status === 'on' && p.finish ? p.finish : trendsFinishText(r)];
  }));
}
function trendsRefreshMp() {
  var el = $('trd-mp'), td = typeof SYNC_STATE !== 'undefined' ? SYNC_STATE.trends : null;
  if (!el || !td) return;
  el.outerHTML = trendsMpView(trendsMuniProgress(trendsScopePoints(td.points)));
  if (typeof refreshIcons === 'function') refreshIcons($('trd-mp'));
  trendsBindMpSearch();
}
function trendsBindMpSearch() { if (typeof bindSearch === 'function') bindSearch('trd-mp-q', function (value) { TRENDS_UI.mpQ = value; trendsRefreshMp(); }); }

function renderTrends() {
  var root = $('trends-body');
  if (!root) return;
  var stage = typeof STATE !== 'undefined' ? (STATE.stage || 1) : 1;
  var u = typeof SYNC_STATE !== 'undefined' ? SYNC_STATE.user : null;
  var configured = typeof SYNC_STATE !== 'undefined' && SYNC_STATE.configured;

  var header = '<div class="card" style="margin-bottom:16px"><div class="bgv-section-head" style="margin-bottom:0">' +
    '<div><span class="bgv-eyebrow bgv-eyebrow-navy">Live Monitoring · Stage ' + stage + '</span>' +
    '<h2 style="margin:4px 0 2px">Progress Trends &amp; Live Monitoring</h2>' +
    '<div class="muted">' + (u ? 'Signed in as <strong>' + esc(u.displayName) + '</strong>' + (u.position ? ' <span class="bgv-flag bgv-flag-navy" style="margin-left:4px">' + esc(u.position) + '</span>' : '') + ' · ' + esc(u.role === 'rpmo' ? 'RPMO Region-wide' : u.muniKey || u.role) : 'Public read-only official Caraga progress trends, burn-down, SM7 KPIs, and submission freshness.') + '</div></div>' +
    '<div class="row-actions" style="margin:0 0 0 auto;align-items:center">' +
      (configured ? '<button type="button" class="bgv-arrow-link" data-act="pub-mode" data-v="published" style="margin-right:6px">Official Reports →</button>' : '') +
      (u && u.role !== 'viewer' ? '<button type="button" class="bgv-btn bgv-btn-solid" data-act="sync-publish">' + icon('upload-cloud') + ' <span>Publish Local Findings</span></button>' : '') +
      (configured ? '<button type="button" class="bgv-btn bgv-btn-subtle" data-act="trd-refresh">' + icon('rotate-ccw') + ' <span>Refresh</span></button>' : '') +
      (!u && configured ? '<button type="button" class="bgv-btn bgv-btn-solid" data-act="sync-open-auth">' + icon('user') + ' <span>Sign in to Publish</span></button>' : '') +
    '</div></div></div>';

  // If offline / local file:// build, show Offline notice + local workspace preview
  if (!configured && !SYNC_STATE.trends) {
    var localNote = '<div class="bgv-notice" style="margin-bottom:14px"><span class="bgv-eyebrow bgv-eyebrow-navy">Offline / Local Mode</span><p class="bgv-notice-title">Cloud trends are offline in this browser</p><p>Multi-pull cloud trends load automatically when opened online on the deployed portal. Local offline processing works without cloud sync.</p></div>';
    var localBundle = (typeof STATE !== 'undefined' && STATE.computed && typeof syncBuildPublishBundle === 'function')
      ? syncBuildPublishBundle({}) : null;
    var localPts = [];
    if (localBundle && localBundle.municipalities.length) {
      localBundle.municipalities.forEach(function (m) {
        var tp = m.trends.filter(function (t) { return t.stage === stage; })[0];
        if (tp) localPts.push(Object.assign({}, tp, { muni_key: m.muniKey, pull_date: m.pullDate, province: m.province, municipality: m.municipality, source_scope: 'local' }));
      });
    }
    var localTable = localPts.length
      ? '<div class="card"><div class="bgv-section-head"><h3>Current Local Workspace Preview</h3><span class="bgv-section-meta">Not yet published</span></div><table class="grid"><thead><tr><th>Municipality</th><th>Pull Date</th><th>Fully Complete</th><th>Overall</th><th>MOV Backlog</th><th>Open DQA</th></tr></thead><tbody>' +
          localPts.map(function (p) {
            return '<tr><td><strong>' + esc(p.municipality) + '</strong> <span class="tiny">' + esc(p.province) + '</span></td>' +
              '<td>' + esc(p.pull_date) + '</td><td>' + pct(p.fully_complete_pct) + '</td><td>' + pct(p.overall_pct) + '</td>' +
              '<td>' + n(p.mov_backlog) + '</td><td>' + n(p.dqa_open) + '</td></tr>';
          }).join('') + '</tbody></table></div>'
      : '';
    root.innerHTML = header + localNote + localTable;
    return;
  }

  // Trigger public read-only fetch when stage/filter changed or empty
  var td = SYNC_STATE.trends;
  var wantKey = 'trends:' + stage + ':' + (TRENDS_UI.cutoffOnly ? '1' : '0') + ':';
  if (!td || td.stage !== stage || !!td.cutoffOnly !== !!TRENDS_UI.cutoffOnly) {
    root.innerHTML = header + '<div class="bgv-notice"><span class="bgv-eyebrow bgv-eyebrow-navy">Published Trends</span><p class="bgv-notice-title">' + (SYNC_STATE.trendsLoading ? 'Loading published trends…' : 'Published trends ready to load') + '</p><p>Fetching multi-pull Caraga region monitoring history from Neon Postgres.</p></div>';
    if (!SYNC_STATE.trendsLoading && SYNC_STATE.trendsReqKey !== wantKey && typeof syncFetchTrends === 'function') {
      syncFetchTrends(stage, TRENDS_UI.cutoffOnly, '');
    }
    return;
  }

  TRENDS_CHARTS = {};
  // The Province filter scopes everything below it: figures, pace, charts, the municipality table and freshness.
  var provs = trendsProvinces(td.points);
  if (TRENDS_UI.prov && provs.indexOf(TRENDS_UI.prov) === -1) TRENDS_UI.prov = '';
  var prov = TRENDS_UI.prov;
  var points = trendsScopePoints(td.points);
  var freshAll = td.freshness || [];
  var freshness = prov ? freshAll.filter(function (f) { return f.province === prov; }) : freshAll;
  if (TRENDS_UI.muni && !freshness.some(function (f) { return f.muniKey === TRENDS_UI.muni; }) && !points.some(function (p) { return p.muni_key === TRENDS_UI.muni; })) TRENDS_UI.muni = '';
  var provOpts = '<option value="">All provinces (' + provs.length + ')</option>' + provs.map(function (p) {
    var k = freshAll.filter(function (f) { return f.province === p; }).length;
    return '<option value="' + attr(p) + '"' + (prov === p ? ' selected' : '') + '>' + esc(p) + (k ? ' (' + k + ')' : '') + '</option>';
  }).join('');
  var muniOpts = '<option value="">' + esc(prov ? 'All of ' + prov : 'All Caraga Region') + ' (' + freshness.length + ' published)</option>' + freshness.map(function (f) {
    return '<option value="' + attr(f.muniKey) + '"' + (TRENDS_UI.muni === f.muniKey ? ' selected' : '') + '>' + esc(prov ? f.municipality : f.municipality + ' (' + f.province + ')') + '</option>';
  }).join('');

  var controls = '<div class="toolbar-row" style="margin-bottom:14px">' +
    '<label class="field"><span>Province</span><select class="bgv-select" data-act="trd-prov">' + provOpts + '</select></label>' +
    '<label class="field"><span>Municipality</span><select class="bgv-select" data-act="trd-muni"' + (TRENDS_UI.metric === 'munis' ? ' disabled title="By municipality shows every municipality in the province"' : '') + '>' + muniOpts + '</select></label>' +
    '<label class="sync-check" style="margin:0"><input type="checkbox" data-act="trd-cutoff"' + (TRENDS_UI.cutoffOnly ? ' checked' : '') + '> <span>Official Regional Cut-offs only</span></label>' +
    '<div class="row-actions" style="margin:0 0 0 auto">' +
      '<button type="button" class="bgv-btn ' + (TRENDS_UI.metric === 'progress' ? 'bgv-btn-solid' : 'bgv-btn-subtle') + '" data-act="trd-tab" data-v="progress">Compliance</button>' +
      '<button type="button" class="bgv-btn ' + (TRENDS_UI.metric === 'parts' ? 'bgv-btn-solid' : 'bgv-btn-subtle') + '" data-act="trd-tab" data-v="parts" title="The four parts of a complete activity, and which one holds Fully complete back">Breakdown</button>' +
      '<button type="button" class="bgv-btn ' + (TRENDS_UI.metric === 'munis' ? 'bgv-btn-solid' : 'bgv-btn-subtle') + '" data-act="trd-tab" data-v="munis" title="One line per municipality, to compare them">By municipality</button>' +
      '<button type="button" class="bgv-btn ' + (TRENDS_UI.metric === 'burndown' ? 'bgv-btn-solid' : 'bgv-btn-subtle') + '" data-act="trd-tab" data-v="burndown">Burn-Down</button>' +
      '<button type="button" class="bgv-btn ' + (TRENDS_UI.metric === 'kpi' ? 'bgv-btn-solid' : 'bgv-btn-subtle') + '" data-act="trd-tab" data-v="kpi">SM7 KPIs</button>' +
    '</div></div>';

  // By municipality compares every municipality in view, so the area figures above it cover them all too.
  var oneMuni = TRENDS_UI.metric === 'munis' ? '' : TRENDS_UI.muni;
  var series = trendsAggregateByDate(points, oneMuni);
  var labels = series.map(function (s) { return s.pullDate; });
  var latest = series.length ? series[series.length - 1] : null;

  var prevPt = series.length > 1 ? series[series.length - 2] : null;
  var since = prevPt ? '<small class="trd-since">since ' + esc(trendsShortDate(prevPt.pullDate)) + '</small>' : '';
  var notes = trendsDataNotes(series, !!oneMuni);
  notes.forEach(function (nt, i) { nt.n = i + 1; });
  // A tile whose latest change comes from a change in the data says so instead of passing it off as progress.
  var tileNote = function (tileKey) {
    var hits = notes.filter(function (nt) { return nt.tile === tileKey; }), hit = hits[hits.length - 1];
    return hit ? '<div class="trd-tile-note trd-tile-flag" title="' + attr(hit.text.replace(/<[^>]+>/g, '')) + '">\u2691 Data changed ' + esc(trendsShortDate(hit.date)) + ', see note ' + hit.n + '</div>' : '';
  };
  var tile = function (css, label, value, cur, prev, kind, goodUp, extra) {
    var delta = prevPt ? trendsDeltaHtml(cur === null || cur === undefined || prev === null || prev === undefined ? null : cur - prev, kind, goodUp) : '';
    return '<div' + (css ? ' class="' + css + '"' : '') + '><span>' + label + '</span><strong>' + value + '</strong>' + (delta ? '<div class="trd-tile-delta">' + delta + since + '</div>' : '') + (extra || '') + '</div>';
  };
  var tinyLine = function (t) { return '<div class="trd-tile-note">' + t + '</div>'; };
  var P = prevPt || {};
  var dqaValue = !latest ? '' : latest.dqaOpen === null ? '<span class="trd-tile-na">Not recorded</span>' : n(latest.dqaOpen);
  var dqaExtra = !latest ? '' : latest.dqaOpen === null
    ? tinyLine('Pulls published before v2.23.0 did not count findings. The next publish records them.')
    : (latest.dqaMunis < latest.munis ? tinyLine('Counted for ' + n(latest.dqaMunis) + ' of ' + n(latest.munis) + ' municipalities') : '') + tileNote('dqa');
  var kpiStrip = latest ? '<div class="sync-summary-grid" style="margin-bottom:16px">' +
    tile('accent-good', 'Fully complete (' + esc(trendsShortDate(latest.pullDate)) + ')', pct(latest.fullyPct), latest.fullyPct, P.fullyPct, 'pct', true, tileNote('fully')) +
    tile('', 'Overall progress', pct(latest.overallPct), latest.overallPct, P.overallPct, 'pct', true) +
    tile('accent-bad', 'MOV backlog', n(latest.movBacklog), latest.movBacklog, P.movBacklog, 'count', false, tileNote('backlog')) +
    tile('accent-warn', 'Open DQA findings', dqaValue, latest.dqaOpen, P.dqaOpen, 'count', false, dqaExtra) +
    tile('', 'HH quorum \u226570%', pct(latest.hhQuorumPct), latest.hhQuorumPct, P.hhQuorumPct, 'pct', true, tileNote('hh')) +
    tile('accent-good', 'KPI 1.10 MResTs', pct(latest.mrestKpi110Pct), latest.mrestKpi110Pct, P.mrestKpi110Pct, 'pct', true,
      (oneMuni ? '' : tinyLine('Of ' + n(latest.mrestInKcis) + ' municipalities with MResT data')) + tileNote('kpi110')) +
  '</div>' : '';
  var scopeLabel = oneMuni ? String(oneMuni).split('|').reverse().join(', ') : prov || 'All published municipalities';
  var paceCard = latest ? trendsPaceView(series, scopeLabel) : '';
  var coverNote = latest ? '<p class="tiny muted trd-cover">Each date counts every ' + (oneMuni ? 'pull of this municipality' : 'published municipality' + (prov ? ' in ' + esc(prov) : '') + ' at its latest pull up to that date') +
    (oneMuni ? '' : ': ' + n(latest.munis) + ' municipalities, ' + n(latest.fresh) + ' of them pulled on ' + esc(trendsShortDate(latest.pullDate))) + '.</p>' : '';

  var chartHtml = '';
  var markers = notes.filter(function (nt) { return nt.tabs.indexOf(TRENDS_UI.metric) !== -1; }).map(function (nt) {
    return { date: nt.date, n: nt.n, title: nt.text.replace(/<[^>]+>/g, '') };
  });
  if (TRENDS_UI.metric === 'progress') {
    chartHtml = trendsSvgLineChart([
      { label: 'Fully Complete %', color: 'var(--positive)', values: series.map(function (s) { return s.fullyPct; }) },
      { label: 'Overall Progress %', color: 'var(--accent)', values: series.map(function (s) { return s.overallPct; }) },
      { label: 'MOVs Ready %', color: 'var(--warning)', values: series.map(function (s) { return s.movReadyPct; }) }
    ], labels, { isPct: true, title: 'Compliance progress over time', markers: markers });
  } else if (TRENDS_UI.metric === 'parts') {
    chartHtml = trendsPartsView(series, labels, markers);
  } else if (TRENDS_UI.metric === 'munis') {
    chartHtml = trendsMuniChartView(points, series, markers, prov || 'Caraga Region');
  } else if (TRENDS_UI.metric === 'burndown') {
    chartHtml = trendsSvgLineChart([
      { label: 'MOV Backlog (forms lacking)', color: 'var(--negative)', values: series.map(function (s) { return s.movBacklog; }) },
      { label: 'Open DQA Findings', color: 'var(--warning)', values: series.map(function (s) { return s.dqaOpen; }) },
      { label: 'Zero-Att Past 3 Days', color: 'var(--accent)', values: series.map(function (s) { return s.zeroAttPast3d; }) }
    ], labels, { isPct: false, title: 'Compliance burn-down over time', markers: markers }) +
      (series.some(function (s) { return s.dqaOpen === null; }) ? '<p class="tiny muted trd-cover">Open DQA findings show only from pulls that counted them (v2.23.0 on). Earlier pulls did not record them, so they are left off the line rather than drawn as zero.</p>' : '');
  } else {
    chartHtml = trendsSvgLineChart([
      { label: 'HH Quorum ≥70% (Brgys)', color: 'var(--accent)', values: series.map(function (s) { return s.hhQuorumPct; }) },
      { label: 'KPI 1.10 (MResTs Met)', color: 'var(--positive)', values: series.map(function (s) { return s.mrestKpi110Pct; }) }
    ], labels, { isPct: true, targetValue: 0.3, targetLabel: '2026 KPI 1.10 target (30%)', title: 'SM7 KPIs over time', markers: markers });
  }
  var notesHtml = notes.length ? '<div class="trd-notes"><h4>Changes in the data, not in field work</h4><ol>' + notes.map(function (nt) {
    var here = nt.tabs.indexOf(TRENDS_UI.metric) !== -1;
    return '<li value="' + nt.n + '"' + (here ? '' : ' class="trd-note-off"') + '><b>' + esc(trendsShortDate(nt.date)) + '</b> · ' + nt.text + '</li>';
  }).join('') + '</ol></div>' : '';

  var freshRows = freshness.filter(function (f) { return !oneMuni || f.muniKey === oneMuni; }).map(function (f) {
    var days = trendsDaysAgo(f.latestPullDate);
    var freshCls = days === null ? 'bgv-flag-outline' : days <= 7 ? 'bgv-flag-sage' : days <= 14 ? 'bgv-flag-gold' : 'bgv-flag-red';
    var badge = f.isOfficialCutoff ? '<span class="bgv-flag bgv-flag-navy">Official Cut-off</span>' : '<span class="bgv-flag bgv-flag-outline">' + esc(f.sourceScope.toUpperCase()) + '</span>';
    return '<tr><td><strong>' + esc(f.municipality) + '</strong><div class="tiny">' + esc(f.province) + '</div></td>' +
      '<td>' + esc(f.latestPullDate) + '</td>' +
      '<td><span class="bgv-flag ' + freshCls + '">' + (days === null ? '—' : days === 0 ? 'Today' : days + 'd ago') + '</span></td>' +
      '<td>' + badge + '</td>' +
      '<td class="tiny">' + esc(f.publishedBy) + '</td></tr>';
  }).join('');

  var mp = trendsMuniProgress(points);
  root.innerHTML = header + controls + kpiStrip + paceCard +
    '<div class="card" id="trd-chart" style="margin-bottom:16px">' +
      '<div class="trd-chart-tools"><button type="button" class="bgv-btn bgv-btn-subtle" data-act="trd-shot" title="Save this chart as a PNG picture, to send on Messenger, Viber or any chat">' + icon('image') + ' <span>Save as image</span></button></div>' +
      chartHtml + coverNote + notesHtml + '</div>' +
    (mp.rows.length ? trendsMpView(mp) : '') +
    '<div class="card"><div class="bgv-section-head"><h3>Submission Freshness</h3><span class="bgv-section-meta">' + freshness.length + ' published municipalities</span></div>' +
      '<table class="grid"><thead><tr><th>Municipality</th><th>Latest KCIS Pull</th><th>Freshness</th><th>Source</th><th>Published By</th></tr></thead><tbody>' +
      (freshRows || '<tr><td colspan="5" class="muted">No municipalities have published yet.</td></tr>') +
    '</tbody></table></div>';
  trendsBindMpSearch();
  trendsBindCharts(root);
  trendsBindBars(root);
}

/** What the chart on screen shows, for the picture's heading and file name: {title, scope}. */
function trendsShotTitle() {
  var u = TRENDS_UI, m = trendsCmpMetric();
  var titles = { progress: 'Compliance progress', parts: 'The four parts of a complete activity', burndown: 'Compliance burn-down', kpi: 'SM7 KPIs' };
  var title = u.metric === 'munis' ? (u.cmpView === 'lines' ? m.label + ' over time, pinned municipalities' : m.label + ' by municipality') : (titles[u.metric] || 'Progress trends');
  var scope = u.metric !== 'munis' && u.muni ? String(u.muni).split('|').reverse().join(', ') : u.prov || 'Caraga Region';
  return { title: title, scope: scope };
}

/**
 * The chart card as one PNG picture, through the report picture maker (profile-print.js): a heading with what it
 * shows, the area and the pulls it covers, the chart, its key and data notes, and the source. Controls, the hover
 * readout and the how-to lines are left out. Always drawn in the light theme, for chats and slides.
 */
function trendsSaveImage() {
  var card = $('trd-chart'), td = typeof SYNC_STATE !== 'undefined' ? SYNC_STATE.trends : null;
  if (!card || !td) return;
  if (typeof reportImageDialog !== 'function' || typeof reportImages !== 'function') { if (typeof toast === 'function') toast('This build cannot make pictures.'); return; }
  var t = trendsShotTitle(), stage = typeof STATE !== 'undefined' ? (STATE.stage || 1) : 1;
  var pts = trendsScopePoints(td.points);
  if (TRENDS_UI.metric !== 'munis' && TRENDS_UI.muni) pts = pts.filter(function (p) { return p.muni_key === TRENDS_UI.muni; });
  var days = pts.map(trendsDay).filter(Boolean).sort();
  var span = days.length ? (days[0] === days[days.length - 1] ? trendsShortDate(days[0], true) : trendsShortDate(days[0]) + ' to ' + trendsShortDate(days[days.length - 1], true)) : '';
  var name = 'PCRP Stage ' + stage + ' ' + t.title + ' - ' + t.scope + (days.length ? ' ' + days[days.length - 1] : '');
  reportImageDialog(t.title + ', ' + t.scope, function () {
    var copy = card.cloneNode(true);
    copy.removeAttribute('id');
    Array.prototype.forEach.call(copy.querySelectorAll('.trd-chart-tools, .trd-tip, .trd-cmp-bar, .trd-cmp-legend, .trd-hint, .trd-note-off, .trd-guide, .trd-pin-count'), function (el) { el.remove(); });
    // Notes that belong to other tabs are left out, and so is the heading when none is left.
    Array.prototype.forEach.call(copy.querySelectorAll('.trd-notes'), function (el) { if (!el.querySelector('li')) el.remove(); });
    Array.prototype.forEach.call(copy.querySelectorAll('.hot, .has-hot'), function (el) { el.classList.remove('hot'); el.classList.remove('has-hot'); });
    var head = document.createElement('header');
    head.className = 'trd-shot-head';
    head.innerHTML = '<div class="trd-shot-eyebrow">KALAHI-CIDSS PCRP · Stage ' + stage + ' · Progress Trends</div>' +
      '<h2>' + esc(t.title) + '</h2>' +
      '<div class="trd-shot-sub">' + esc(t.scope) + (span ? ' · published KCIS pulls, ' + esc(span) : '') + (TRENDS_UI.cutoffOnly ? ' · official regional cut-offs only' : '') + '</div>';
    var foot = document.createElement('footer');
    foot.className = 'trd-shot-foot';
    foot.textContent = 'Caraga PCRP Progress Tracker Tool' + (typeof APP_VERSION !== 'undefined' ? ' v' + APP_VERSION : '') + ' · saved ' + trendsShortDate(new Date().toISOString().slice(0, 10), true);
    var body = [head].concat(Array.prototype.slice.call(copy.childNodes)).concat([foot]);
    // One picture: about 1,040 px wide, and a page tall enough that it is never cut.
    return reportImages({ title: name, geom: { w: 275, h: 3000, margin: [8, 8, 8, 8] }, sheetClass: 'trd-shot', articleClass: 'trd-shot-body', sheets: [body] });
  });
}

registerActions('trends.js', {
  owns: ['trd-'],
  click: function (act, v) {
    if (act === 'trd-tab') { TRENDS_UI.metric = v; renderTrends(); }
    else if (act === 'trd-cmp-metric') { TRENDS_UI.cmpMetric = v; renderTrends(); }
    else if (act === 'trd-shot') trendsSaveImage();
    else if (act === 'trd-cmp-view') { TRENDS_UI.cmpView = v === 'lines' ? 'lines' : 'rank'; renderTrends(); }
    else if (act === 'trd-rank-open') {
      TRENDS_UI.muni = v; TRENDS_UI.metric = 'progress'; renderTrends();
      var open = $('trd-chart'); if (open && open.scrollIntoView) open.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    else if (act === 'trd-pin') {
      if (!trendsPinToggle(v)) { if (typeof toast === 'function') toast('Eight municipalities are pinned. Unpin one to pin another.'); return; }
      renderTrends();
    }
    else if (act === 'trd-pin-clear') { TRENDS_UI.pins = []; TRENDS_UI.pinSlot = {}; renderTrends(); }
    else if (act === 'trd-mp-filter') { TRENDS_UI.mpFilter = v || ''; trendsRefreshMp(); }
    else if (act === 'trd-mp-sort') {
      if (!v) { TRENDS_UI.mpSort = ''; TRENDS_UI.mpDir = -1; }
      else if (TRENDS_UI.mpSort === v) TRENDS_UI.mpDir = -TRENDS_UI.mpDir;
      // Names A-Z, finish dates soonest and gaps biggest first, other figures highest first.
      else { TRENDS_UI.mpSort = v; TRENDS_UI.mpDir = v === 'name' || v === 'finish' || v === 'gapShare' ? 1 : -1; }
      trendsRefreshMp();
    }
    else if (act === 'trd-mp-open') {
      TRENDS_UI.muni = TRENDS_UI.muni === v ? '' : v; renderTrends();
      var chart = $('trd-chart'); if (chart && chart.scrollIntoView) chart.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    else if (act === 'trd-mp-csv') {
      var td = SYNC_STATE.trends; if (!td) return;
      var provTag = TRENDS_UI.prov ? '_' + TRENDS_UI.prov.replace(/[^A-Za-z0-9]+/g, '-') : '';
      downloadCsv('PCRP_municipality_progress_stage' + (STATE.stage || 1) + provTag + (TRENDS_UI.mpFilter ? '_' + TRENDS_UI.mpFilter : '') + '_' + stamp() + '.csv', csvOf(trendsMpCsv(trendsMuniProgress(trendsScopePoints(td.points)))));
    }
    else if (act === 'trd-refresh') {
      syncFetchTrends(STATE.stage || 1, TRENDS_UI.cutoffOnly, '', true);
    }
  },
  change: function (act, v, el) {
    if (act === 'trd-muni') { TRENDS_UI.muni = el.value || ''; renderTrends(); }
    else if (act === 'trd-prov') { TRENDS_UI.prov = el.value || ''; TRENDS_UI.muni = ''; renderTrends(); }
    else if (act === 'trd-cutoff') {
      TRENDS_UI.cutoffOnly = !!el.checked;
      syncFetchTrends(STATE.stage || 1, TRENDS_UI.cutoffOnly, '', true);
    }
  }
});
registerPage('trends', { owner: 'trends.js', render: function () { renderTrends(); } });
