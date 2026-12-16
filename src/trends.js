// ===================================================================
// TRENDS — Regional & municipal progress trends, compliance burn-down,
// SM7 KPI trajectory, and submission freshness monitor.
// ===================================================================

var TRENDS_UI = {
  muni: '',            // '' = region-wide (RPMO/viewer), or 'Province|Municipality'
  cutoffOnly: false,
  metric: 'progress',  // 'progress' | 'burndown' | 'kpi'
  mpQ: '',             // municipality progress table: search, chip, sort and direction
  mpFilter: '',
  mpSort: '',
  mpDir: -1
};

function trendsDay(p) { return String(p && p.pull_date || '').slice(0, 10); }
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
      movBacklog: 0, dqaOpen: 0, zeroAttPast3d: 0,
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
      g.dqaOpen += Number(p.dqa_open) || 0;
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
      movReadyPct: g.expected ? g.movReady / g.expected : null,
      movBacklog: g.movBacklog,
      dqaOpen: g.dqaOpen,
      zeroAttPast3d: g.zeroAttPast3d,
      hhQuorumPct: g.hhAssessed ? g.hhMet / g.hhAssessed : null,
      hhBelow: g.hhBelow,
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
  var W = 640, H = 210, padL = 44, padR = 16, padT = 16, padB = 30;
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

  var paths = seriesList.map(function (s) {
    var pts = [], dots = [];
    s.values.forEach(function (v, i) {
      if (v === null || v === undefined) return;
      var x = xOf(i).toFixed(1), y = yOf(v).toFixed(1);
      pts.push(x + ',' + y);
      var txt = o.isPct ? Math.round(v * 1000) / 10 + '%' : String(v);
      dots.push('<circle cx="' + x + '" cy="' + y + '" r="3.5" fill="' + s.color + '"><title>' + esc(s.label + ' · ' + trendsShortDate(labels[i], true) + ': ' + txt) + '</title></circle>');
    });
    return (pts.length > 1 ? '<polyline fill="none" stroke="' + s.color + '" stroke-width="2.2" points="' + pts.join(' ') + '"/>' : '') + dots.join('');
  }).join('');

  // First and last date always; others only where there is room for them.
  var lastX = -Infinity, xLabels = '';
  labels.forEach(function (lb, i) {
    var x = xOf(i), edge = i === 0 || i === count - 1;
    if (!edge && (x - lastX < 56 || (xOf(count - 1) - x) < 56)) return;
    var anchor = count === 1 ? 'middle' : i === 0 ? 'start' : i === count - 1 ? 'end' : 'middle';
    xLabels += '<text x="' + x.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + anchor + '" font-size="10" fill="var(--ink-3)">' + esc(trendsShortDate(lb, i === 0 || i === count - 1)) + '</text>';
    lastX = x;
  });

  var legend = '<div class="trends-legend">' + seriesList.map(function (s) {
    return '<span><i style="background:' + s.color + '"></i>' + esc(s.label) + '</span>';
  }).join('') + '</div>';

  return legend + '<svg viewBox="0 0 ' + W + ' ' + H + '" class="trends-svg" role="img" aria-label="' + attr(o.title || 'Trend chart') + '">' +
    grid + targetLine + paths + xLabels + '</svg>';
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
    return {
      key: k, province: m.province, municipality: m.municipality,
      latestDate: own[own.length - 1], prevDate: prev ? own[own.length - 2] : '', firstDate: first ? own[0] : '', pulls: own.length,
      fully: fully, fullySlots: Number(last.fully_complete_slots) || 0, expected: Number(last.expected_slots) || 0,
      change: change, sinceFirst: first ? diff(fully, trendsFully(first)) : null,
      overall: trendsOverall(last), overallChange: prev ? diff(trendsOverall(last), trendsOverall(prev)) : null,
      backlog: backlog, backlogChange: prev ? backlog - (Number(prev.mov_backlog) || 0) : null,
      lost: last.lost_items === null || last.lost_items === undefined ? null : Number(last.lost_items) || 0,
      trend: change === null ? 'new' : change > 0.0005 ? 'up' : change < -0.0005 ? 'down' : 'flat',
      cutoff: !!last.is_official_cutoff,
      spark: dates.map(function (d) { return m.at[d] ? trendsFully(m.at[d]) : null; })
    };
  });
  return { dates: dates, rows: rows };
}

var TRENDS_MP_FILTERS = [
  ['up', 'Improved', function (r) { return r.trend === 'up'; }],
  ['flat', 'No change', function (r) { return r.trend === 'flat'; }],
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
function trendsMpView(mp) {
  var u = TRENDS_UI, all = mp.rows, base = trendsMpSearch(all, u.mpQ);
  var rows = trendsMpRows(all, u.mpQ, u.mpFilter, u.mpSort, u.mpDir);
  var chips = TRENDS_MP_FILTERS.filter(function (f) { return f[0] !== 'new' || all.some(f[2]); }).map(function (f) {
    return profileChip('trd-mp-filter', u.mpFilter === f[0] ? '' : f[0], f[1], base.filter(f[2]).length, u.mpFilter === f[0]);
  }).join('');
  var shown = u.mpQ || u.mpFilter ? n(rows.length) + ' of ' + n(all.length) + ' municipalities shown' : n(rows.length) + (rows.length === 1 ? ' municipality' : ' municipalities');
  function th(key, label, css) {
    var on = u.mpSort === key, cls = css ? ' class="' + css + '"' : '';
    return '<th scope="col"' + cls + ' aria-sort="' + (on ? (u.mpDir === 1 ? 'ascending' : 'descending') : 'none') + '"><button type="button" class="kpi-hh-sort" data-act="trd-mp-sort" data-v="' + key + '" title="Sort by this column">' + label +
      '<i aria-hidden="true">' + (on ? (u.mpDir === 1 ? ' \u25b2' : ' \u25bc') : '') + '</i></button></th>';
  }
  var first = mp.dates[0], lastDate = mp.dates[mp.dates.length - 1];
  var body = rows.map(function (r) {
    var on = u.muni === r.key;
    return '<tr' + (on ? ' class="trd-mp-on"' : '') + '><td><button type="button" class="link trd-mp-name" data-act="trd-mp-open" data-v="' + attr(r.key) + '" title="Show this municipality in the chart above">' + esc(r.municipality) + '</button><div class="tiny">' + esc(r.province) + '</div></td>' +
      '<td class="num"><strong>' + pct(r.fully) + '</strong><div class="tiny">' + n(r.fullySlots) + ' of ' + n(r.expected) + '</div></td>' +
      '<td class="num">' + (r.trend === 'new' ? '<span class="tiny muted">First pull</span>' : trendsDeltaHtml(r.change, 'pct', true)) + (r.prevDate ? '<div class="tiny">since ' + esc(trendsShortDate(r.prevDate)) + '</div>' : '') + '</td>' +
      '<td class="num">' + (r.sinceFirst === null ? '<span class="tiny muted">\u2014</span>' : trendsDeltaHtml(r.sinceFirst, 'pct', true)) + '</td>' +
      '<td>' + trendsSparkline(r.spark, 'Fully complete, ' + r.municipality + ', ' + trendsShortDate(first) + ' to ' + trendsShortDate(lastDate)) + '</td>' +
      '<td class="num">' + pct(r.overall) + (r.overallChange !== null ? '<div class="tiny">' + trendsDeltaHtml(r.overallChange, 'pct', true) + '</div>' : '') + '</td>' +
      '<td class="num">' + n(r.backlog) + (r.backlogChange !== null ? '<div class="tiny">' + trendsDeltaHtml(r.backlogChange, 'count', false) + '</div>' : '') + '</td>' +
      '<td class="num">' + (r.lost === null ? '<span class="tiny muted" title="The publisher had no earlier pull to compare with">\u2014</span>' : r.lost ? '<span class="trd-lost" title="Items in KCIS at the previous pull and gone from this one. Open the municipality profile for the list.">' + n(r.lost) + '</span>' : '0') + '</td>' +
      '<td>' + esc(trendsShortDate(r.latestDate)) + (r.cutoff ? ' <span class="bgv-flag bgv-flag-navy">Cut-off</span>' : '') + '</td></tr>';
  }).join('');
  var empty = '<tr><td colspan="9" class="empty-state">No municipality matches ' + (u.mpQ ? '\u201c' + esc(u.mpQ) + '\u201d' : '') + (u.mpQ && u.mpFilter ? ' under ' : '') +
    (u.mpFilter ? '<b>' + esc((TRENDS_MP_FILTERS.filter(function (f) { return f[0] === u.mpFilter; })[0] || ['', ''])[1]) + '</b>' : '') + '.</td></tr>';
  return '<section class="card trd-mp" id="trd-mp" aria-label="Municipality progress">' +
    '<div class="bgv-section-head"><h3>Municipality progress</h3><span class="bgv-section-meta">Fully complete per municipality, ' + esc(trendsShortDate(first, true)) + (lastDate !== first ? ' to ' + esc(trendsShortDate(lastDate, true)) : '') + '</span></div>' +
    '<p class="tiny muted trd-mp-help">Fully complete is the share of activity targets encoded, with attendees and every required MOV attached. <b>Change</b> compares each municipality with its own previous pull. <b>Lost</b> counts items that were in KCIS at the publisher\u2019s previous pull and are gone now. Select a name to see its lines in the chart.</p>' +
    '<div class="kpi-hh-tools">' +
      '<label class="field psearch"><span class="sr-only">Find municipality</span><input id="trd-mp-q" type="search" value="' + attr(u.mpQ) + '" placeholder="Find municipality or province\u2026"></label>' +
      '<div class="pchips">' + chips + '</div>' +
      '<span class="tiny muted" aria-live="polite">' + shown + '</span>' +
      (u.mpSort ? '<button type="button" class="link" data-act="trd-mp-sort" data-v="">Default order</button>' : '<span class="tiny muted">Highest first. Select a column heading to sort.</span>') +
      '<button type="button" class="btn ghost btn-sm" data-act="trd-mp-csv" style="margin-left:auto">' + icon('download') + ' <span>Export CSV</span></button>' +
    '</div>' +
    '<div class="table-wrap"><table class="grid trd-mp-table"><thead><tr>' + th('name', 'Municipality') + th('fully', 'Fully complete', 'num') + th('change', 'Change', 'num') +
      th('sinceFirst', 'Since ' + esc(trendsShortDate(first)), 'num') + '<th scope="col">Trend</th>' + th('overall', 'Overall', 'num') + th('backlog', 'MOV backlog', 'num') + th('lost', 'Lost', 'num') + th('date', 'Latest pull') + '</tr></thead>' +
      '<tbody>' + (body || empty) + '</tbody></table></div></section>';
}
function trendsMpCsv(mp) {
  var u = TRENDS_UI, rows = trendsMpRows(mp.rows, u.mpQ, u.mpFilter, u.mpSort, u.mpDir);
  var p1 = function (v) { return v === null || v === undefined ? '' : (Math.round(v * 1000) / 10).toFixed(1); };
  var head = ['Province', 'Municipality', 'Latest pull', 'Previous pull', 'Fully complete %', 'Fully complete targets', 'Activity targets', 'Change since previous pull (pts)',
    'Change since ' + (mp.dates[0] || 'first pull') + ' (pts)', 'Overall %', 'MOV backlog', 'MOV backlog change', 'Lost since previous pull', 'Trend', 'Official cut-off'];
  var label = { up: 'Improved', flat: 'No change', down: 'Slipped', 'new': 'First pull' };
  return [head].concat(rows.map(function (r) {
    return [r.province, r.municipality, r.latestDate, r.prevDate, p1(r.fully), r.fullySlots, r.expected, p1(r.change), p1(r.sinceFirst), p1(r.overall), r.backlog,
      r.backlogChange === null ? '' : r.backlogChange, r.lost === null ? '' : r.lost, label[r.trend], r.cutoff ? 'Yes' : 'No'];
  }));
}
function trendsRefreshMp() {
  var el = $('trd-mp'), td = typeof SYNC_STATE !== 'undefined' ? SYNC_STATE.trends : null;
  if (!el || !td) return;
  el.outerHTML = trendsMpView(trendsMuniProgress(td.points || []));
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

  var freshness = td.freshness || [];
  var muniOpts = '<option value="">All Caraga Region (' + freshness.length + ' published)</option>' + freshness.map(function (f) {
    return '<option value="' + attr(f.muniKey) + '"' + (TRENDS_UI.muni === f.muniKey ? ' selected' : '') + '>' + esc(f.municipality + ' (' + f.province + ')') + '</option>';
  }).join('');

  var controls = '<div class="toolbar-row" style="margin-bottom:14px">' +
    '<label class="field"><span>Area</span><select class="bgv-select" data-act="trd-muni">' + muniOpts + '</select></label>' +
    '<label class="sync-check" style="margin:0"><input type="checkbox" data-act="trd-cutoff"' + (TRENDS_UI.cutoffOnly ? ' checked' : '') + '> <span>Official Regional Cut-offs only</span></label>' +
    '<div class="row-actions" style="margin:0 0 0 auto">' +
      '<button type="button" class="bgv-btn ' + (TRENDS_UI.metric === 'progress' ? 'bgv-btn-solid' : 'bgv-btn-subtle') + '" data-act="trd-tab" data-v="progress">Compliance</button>' +
      '<button type="button" class="bgv-btn ' + (TRENDS_UI.metric === 'burndown' ? 'bgv-btn-solid' : 'bgv-btn-subtle') + '" data-act="trd-tab" data-v="burndown">Burn-Down</button>' +
      '<button type="button" class="bgv-btn ' + (TRENDS_UI.metric === 'kpi' ? 'bgv-btn-solid' : 'bgv-btn-subtle') + '" data-act="trd-tab" data-v="kpi">SM7 KPIs</button>' +
    '</div></div>';

  var series = trendsAggregateByDate(td.points || [], TRENDS_UI.muni);
  var labels = series.map(function (s) { return s.pullDate; });
  var latest = series.length ? series[series.length - 1] : null;

  var prevPt = series.length > 1 ? series[series.length - 2] : null;
  var since = prevPt ? '<small class="trd-since">since ' + esc(trendsShortDate(prevPt.pullDate)) + '</small>' : '';
  var tile = function (css, label, value, cur, prev, kind, goodUp) {
    var delta = prevPt ? trendsDeltaHtml(cur === null || prev === null ? null : cur - prev, kind, goodUp) : '';
    return '<div' + (css ? ' class="' + css + '"' : '') + '><span>' + label + '</span><strong>' + value + '</strong>' + (delta ? '<div class="trd-tile-delta">' + delta + since + '</div>' : '') + '</div>';
  };
  var P = prevPt || {};
  var kpiStrip = latest ? '<div class="sync-summary-grid" style="margin-bottom:16px">' +
    tile('accent-good', 'Fully complete (' + esc(trendsShortDate(latest.pullDate)) + ')', pct(latest.fullyPct), latest.fullyPct, P.fullyPct, 'pct', true) +
    tile('', 'Overall progress', pct(latest.overallPct), latest.overallPct, P.overallPct, 'pct', true) +
    tile('accent-bad', 'MOV backlog', n(latest.movBacklog), latest.movBacklog, P.movBacklog, 'count', false) +
    tile('accent-warn', 'Open DQA findings', n(latest.dqaOpen), latest.dqaOpen, P.dqaOpen, 'count', false) +
    tile('', 'HH quorum \u226570%', pct(latest.hhQuorumPct), latest.hhQuorumPct, P.hhQuorumPct, 'pct', true) +
    tile('accent-good', 'KPI 1.10 MResTs', pct(latest.mrestKpi110Pct), latest.mrestKpi110Pct, P.mrestKpi110Pct, 'pct', true) +
  '</div>' : '';
  var coverNote = latest ? '<p class="tiny muted trd-cover">Each date counts every ' + (TRENDS_UI.muni ? 'pull of this municipality' : 'published municipality at its latest pull up to that date') +
    (TRENDS_UI.muni ? '' : ': ' + n(latest.munis) + ' municipalities, ' + n(latest.fresh) + ' of them pulled on ' + esc(trendsShortDate(latest.pullDate))) + '.</p>' : '';

  var chartHtml = '';
  if (TRENDS_UI.metric === 'progress') {
    chartHtml = trendsSvgLineChart([
      { label: 'Fully Complete %', color: 'var(--positive)', values: series.map(function (s) { return s.fullyPct; }) },
      { label: 'Overall Progress %', color: 'var(--accent)', values: series.map(function (s) { return s.overallPct; }) },
      { label: 'MOVs Ready %', color: 'var(--warning)', values: series.map(function (s) { return s.movReadyPct; }) }
    ], labels, { isPct: true, title: 'Compliance progress over time' });
  } else if (TRENDS_UI.metric === 'burndown') {
    chartHtml = trendsSvgLineChart([
      { label: 'MOV Backlog (forms lacking)', color: 'var(--negative)', values: series.map(function (s) { return s.movBacklog; }) },
      { label: 'Open DQA Findings', color: 'var(--warning)', values: series.map(function (s) { return s.dqaOpen; }) },
      { label: 'Zero-Att Past 3 Days', color: 'var(--accent)', values: series.map(function (s) { return s.zeroAttPast3d; }) }
    ], labels, { isPct: false, title: 'Compliance burn-down over time' });
  } else {
    chartHtml = trendsSvgLineChart([
      { label: 'HH Quorum ≥70% (Brgys)', color: 'var(--accent)', values: series.map(function (s) { return s.hhQuorumPct; }) },
      { label: 'KPI 1.10 (MResTs Met)', color: 'var(--positive)', values: series.map(function (s) { return s.mrestKpi110Pct; }) }
    ], labels, { isPct: true, targetValue: 0.3, targetLabel: '2026 KPI 1.10 target (30%)', title: 'SM7 KPIs over time' });
  }

  var freshRows = freshness.filter(function (f) { return !TRENDS_UI.muni || f.muniKey === TRENDS_UI.muni; }).map(function (f) {
    var days = trendsDaysAgo(f.latestPullDate);
    var freshCls = days === null ? 'bgv-flag-outline' : days <= 7 ? 'bgv-flag-sage' : days <= 14 ? 'bgv-flag-gold' : 'bgv-flag-red';
    var badge = f.isOfficialCutoff ? '<span class="bgv-flag bgv-flag-navy">Official Cut-off</span>' : '<span class="bgv-flag bgv-flag-outline">' + esc(f.sourceScope.toUpperCase()) + '</span>';
    return '<tr><td><strong>' + esc(f.municipality) + '</strong><div class="tiny">' + esc(f.province) + '</div></td>' +
      '<td>' + esc(f.latestPullDate) + '</td>' +
      '<td><span class="bgv-flag ' + freshCls + '">' + (days === null ? '—' : days === 0 ? 'Today' : days + 'd ago') + '</span></td>' +
      '<td>' + badge + '</td>' +
      '<td class="tiny">' + esc(f.publishedBy) + '</td></tr>';
  }).join('');

  var mp = trendsMuniProgress(td.points || []);
  root.innerHTML = header + controls + kpiStrip +
    '<div class="card" id="trd-chart" style="margin-bottom:16px">' + chartHtml + coverNote + '</div>' +
    (mp.rows.length ? trendsMpView(mp) : '') +
    '<div class="card"><div class="bgv-section-head"><h3>Submission Freshness</h3><span class="bgv-section-meta">' + freshness.length + ' published municipalities</span></div>' +
      '<table class="grid"><thead><tr><th>Municipality</th><th>Latest KCIS Pull</th><th>Freshness</th><th>Source</th><th>Published By</th></tr></thead><tbody>' +
      (freshRows || '<tr><td colspan="5" class="muted">No municipalities have published yet.</td></tr>') +
    '</tbody></table></div>';
  trendsBindMpSearch();
}

registerActions('trends.js', {
  owns: ['trd-'],
  click: function (act, v) {
    if (act === 'trd-tab') { TRENDS_UI.metric = v; renderTrends(); }
    else if (act === 'trd-mp-filter') { TRENDS_UI.mpFilter = v || ''; trendsRefreshMp(); }
    else if (act === 'trd-mp-sort') {
      if (!v) { TRENDS_UI.mpSort = ''; TRENDS_UI.mpDir = -1; }
      else if (TRENDS_UI.mpSort === v) TRENDS_UI.mpDir = -TRENDS_UI.mpDir;
      else { TRENDS_UI.mpSort = v; TRENDS_UI.mpDir = v === 'name' ? 1 : -1; }   // names A-Z, figures highest first
      trendsRefreshMp();
    }
    else if (act === 'trd-mp-open') {
      TRENDS_UI.muni = TRENDS_UI.muni === v ? '' : v; renderTrends();
      var chart = $('trd-chart'); if (chart && chart.scrollIntoView) chart.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    else if (act === 'trd-mp-csv') {
      var td = SYNC_STATE.trends; if (!td) return;
      downloadCsv('PCRP_municipality_progress_stage' + (STATE.stage || 1) + (TRENDS_UI.mpFilter ? '_' + TRENDS_UI.mpFilter : '') + '_' + stamp() + '.csv', csvOf(trendsMpCsv(trendsMuniProgress(td.points || []))));
    }
    else if (act === 'trd-refresh') {
      syncFetchTrends(STATE.stage || 1, TRENDS_UI.cutoffOnly, '', true);
    }
  },
  change: function (act, v, el) {
    if (act === 'trd-muni') { TRENDS_UI.muni = el.value || ''; renderTrends(); }
    else if (act === 'trd-cutoff') {
      TRENDS_UI.cutoffOnly = !!el.checked;
      syncFetchTrends(STATE.stage || 1, TRENDS_UI.cutoffOnly, '', true);
    }
  }
});
registerPage('trends', { owner: 'trends.js', render: function () { renderTrends(); } });
