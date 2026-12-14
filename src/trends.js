// ===================================================================
// TRENDS — Regional & municipal progress trends, compliance burn-down,
// SM7 KPI trajectory, and submission freshness monitor.
// ===================================================================

var TRENDS_UI = {
  muni: '',            // '' = region-wide (RPMO/viewer), or 'Province|Municipality'
  cutoffOnly: false,
  metric: 'progress'   // 'progress' | 'burndown' | 'kpi'
};

/** Groups per-municipality trend_points by pull_date into a single ordered timeline. */
function trendsAggregateByDate(points, muniFilter) {
  var filtered = (points || []).filter(function (p) {
    return !muniFilter || p.muni_key === muniFilter;
  });
  var byDate = Object.create(null);
  filtered.forEach(function (p) {
    var d = String(p.pull_date || '').slice(0, 10);
    if (!d) return;
    if (!byDate[d]) {
      byDate[d] = {
        pullDate: d,
        munis: 0,
        cutoff: false,
        sources: Object.create(null),
        expected: 0, encoded: 0, attendees: 0, teams: 0, movReady: 0, fully: 0,
        movBacklog: 0, dqaOpen: 0, zeroAttPast3d: 0,
        hhAssessed: 0, hhMet: 0, hhBelow: 0,
        mrestInKcis: 0, mrestFormed: 0, mrestKpi110: 0, mrestBlankSex: 0,
        sfmOpen: 0, sfmOverdue: 0
      };
    }
    var g = byDate[d];
    g.munis++;
    if (p.is_official_cutoff) g.cutoff = true;
    if (p.source_scope) g.sources[p.source_scope] = true;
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

  return Object.keys(byDate).sort().map(function (d) {
    var g = byDate[d];
    var den4 = g.expected * 4;
    return {
      pullDate: d,
      munis: g.munis,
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

/** Pure inline SVG multi-line trend chart (zero external chart library). */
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

  var xOf = function (i) { return count === 1 ? padL + plotW / 2 : padL + (i / (count - 1)) * plotW; };
  var yOf = function (v) { return padT + plotH - (Math.max(0, Math.min(maxVal, v)) / maxVal) * plotH; };

  var grid = [0, 0.25, 0.5, 0.75, 1].map(function (f) {
    var val = maxVal * f, y = yOf(val);
    var lbl = o.isPct ? Math.round(val * 100) + '%' : String(Math.round(val));
    return '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y.toFixed(1) + '" stroke="var(--border-subtle)" stroke-dasharray="2 3"/>' +
      '<text x="' + (padL - 6) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" font-size="10" fill="var(--text-muted)">' + esc(lbl) + '</text>';
  }).join('');

  var targetLine = '';
  if (o.targetValue !== undefined && o.targetValue !== null) {
    var ty = yOf(o.targetValue);
    targetLine = '<line x1="' + padL + '" y1="' + ty.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + ty.toFixed(1) + '" stroke="var(--warn, #b07d3a)" stroke-dasharray="5 4" stroke-width="1.5"/>' +
      '<text x="' + (W - padR) + '" y="' + (ty - 4).toFixed(1) + '" text-anchor="end" font-size="10" fill="var(--warn-text, #8a5e22)">' + esc(o.targetLabel || 'Target') + '</text>';
  }

  var paths = seriesList.map(function (s) {
    var pts = [], dots = [];
    s.values.forEach(function (v, i) {
      if (v === null || v === undefined) return;
      var x = xOf(i).toFixed(1), y = yOf(v).toFixed(1);
      pts.push(x + ',' + y);
      var txt = o.isPct ? Math.round(v * 1000) / 10 + '%' : String(v);
      dots.push('<circle cx="' + x + '" cy="' + y + '" r="3.5" fill="' + s.color + '"><title>' + esc(s.label + ' · ' + labels[i] + ': ' + txt) + '</title></circle>');
    });
    return (pts.length > 1 ? '<polyline fill="none" stroke="' + s.color + '" stroke-width="2.2" points="' + pts.join(' ') + '"/>' : '') + dots.join('');
  }).join('');

  var step = Math.max(1, Math.ceil(count / 7));
  var xLabels = labels.map(function (lb, i) {
    if (i !== 0 && i !== count - 1 && i % step !== 0) return '';
    return '<text x="' + xOf(i).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="10" fill="var(--text-muted)">' + esc(lb.slice(5)) + '</text>';
  }).join('');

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

function renderTrends() {
  var root = $('trends-body');
  if (!root) return;
  var stage = typeof STATE !== 'undefined' ? (STATE.stage || 1) : 1;
  var u = typeof SYNC_STATE !== 'undefined' ? SYNC_STATE.user : null;
  var configured = typeof SYNC_STATE !== 'undefined' && SYNC_STATE.configured;

  if (u && u.role === 'pea_mdm' && u.muniKey) TRENDS_UI.muni = u.muniKey;

  var header = '<div class="card" style="margin-bottom:16px"><div class="bgv-section-head" style="margin-bottom:0">' +
    '<div><span class="bgv-eyebrow bgv-eyebrow-navy">Live Monitoring · Stage ' + stage + '</span>' +
    '<h2 style="margin:4px 0 2px">Progress Trends &amp; Live Monitoring</h2>' +
    '<div class="muted">' + (u ? 'Signed in as <strong>' + esc(u.displayName) + '</strong>' + (u.position ? ' <span class="bgv-flag bgv-flag-navy" style="margin-left:4px">' + esc(u.position) + '</span>' : '') + ' · ' + esc(u.role === 'rpmo' ? 'RPMO Region-wide' : u.muniKey || u.role) : 'Track compliance progress, burn-down, SM7 KPIs, and reporting freshness across KCIS pulls.') + '</div></div>' +
    '<div class="row-actions" style="margin:0 0 0 auto">' +
      (u && u.role !== 'viewer' ? '<button type="button" class="bgv-btn bgv-btn-solid" data-act="sync-publish">' + icon('upload-cloud') + ' <span>Publish Local Findings</span></button>' : '') +
      (u ? '<button type="button" class="bgv-btn bgv-btn-subtle" data-act="trd-refresh">' + icon('rotate-ccw') + ' <span>Refresh</span></button>'
         : configured ? '<button type="button" class="bgv-btn bgv-btn-solid" data-act="sync-open-auth">' + icon('user') + ' <span>Sign in with Google</span></button>' : '') +
    '</div></div></div>';

  // If cloud DB is not configured or user is signed out, show calm BetterGov Notice + local preview
  if (!u) {
    var localNote = !configured
      ? '<div class="bgv-notice" style="margin-bottom:14px"><span class="bgv-eyebrow bgv-eyebrow-navy">Offline / Local Mode</span><p class="bgv-notice-title">Cloud sync is not configured on this instance</p><p>Set <code>DATABASE_URL</code>, <code>GOOGLE_CLIENT_ID</code>, and <code>SESSION_SECRET</code> in Vercel to enable shared live monitoring and multi-pull trends. Local offline processing works without cloud sync.</p></div>'
      : '<div class="bgv-notice" style="margin-bottom:14px"><span class="bgv-eyebrow bgv-eyebrow-navy">Cloud Monitoring</span><p class="bgv-notice-title">Sign in to view Published Monitoring</p><p>Click <strong>Sign in with Google</strong> with your approved email to view live trends and publish your municipality’s findings. Your local offline workspace stays available anytime without signing in.</p></div>';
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

  // Trigger initial fetch for signed-in user when stage/filter changed or empty
  var td = SYNC_STATE.trends;
  if (!td || td.stage !== stage || !!td.cutoffOnly !== !!TRENDS_UI.cutoffOnly) {
    root.innerHTML = header + '<div class="card"><p class="muted">Loading published trends from Neon…</p></div>';
    syncFetchTrends(stage, TRENDS_UI.cutoffOnly, u.role === 'pea_mdm' ? u.muniKey : '');
    return;
  }

  var freshness = td.freshness || [];
  var muniOpts = '<option value="">All Caraga Region (' + freshness.length + ' published)</option>' + freshness.map(function (f) {
    return '<option value="' + attr(f.muniKey) + '"' + (TRENDS_UI.muni === f.muniKey ? ' selected' : '') + '>' + esc(f.municipality + ' (' + f.province + ')') + '</option>';
  }).join('');

  var controls = '<div class="toolbar-row" style="margin-bottom:14px">' +
    (u.role !== 'pea_mdm' ? '<label class="field"><span>Area</span><select class="bgv-select" data-act="trd-muni">' + muniOpts + '</select></label>' : '') +
    '<label class="sync-check" style="margin:0"><input type="checkbox" data-act="trd-cutoff"' + (TRENDS_UI.cutoffOnly ? ' checked' : '') + '> <span>Official Regional Cut-offs only</span></label>' +
    '<div class="row-actions" style="margin:0 0 0 auto">' +
      '<button type="button" class="bgv-btn ' + (TRENDS_UI.metric === 'progress' ? 'bgv-btn-solid' : 'bgv-btn-subtle') + '" data-act="trd-tab" data-v="progress">Compliance</button>' +
      '<button type="button" class="bgv-btn ' + (TRENDS_UI.metric === 'burndown' ? 'bgv-btn-solid' : 'bgv-btn-subtle') + '" data-act="trd-tab" data-v="burndown">Burn-Down</button>' +
      '<button type="button" class="bgv-btn ' + (TRENDS_UI.metric === 'kpi' ? 'bgv-btn-solid' : 'bgv-btn-subtle') + '" data-act="trd-tab" data-v="kpi">SM7 KPIs</button>' +
    '</div></div>';

  var series = trendsAggregateByDate(td.points || [], TRENDS_UI.muni);
  var labels = series.map(function (s) { return s.pullDate; });
  var latest = series.length ? series[series.length - 1] : null;

  var kpiStrip = latest ? '<div class="sync-summary-grid" style="margin-bottom:16px">' +
    '<div class="accent-good"><span>Fully complete (' + esc(latest.pullDate) + ')</span><strong>' + pct(latest.fullyPct) + '</strong></div>' +
    '<div><span>Overall progress</span><strong>' + pct(latest.overallPct) + '</strong></div>' +
    '<div class="accent-bad"><span>MOV backlog</span><strong>' + n(latest.movBacklog) + '</strong></div>' +
    '<div class="accent-warn"><span>Open DQA findings</span><strong>' + n(latest.dqaOpen) + '</strong></div>' +
    '<div><span>HH quorum ≥70%</span><strong>' + pct(latest.hhQuorumPct) + '</strong></div>' +
    '<div class="accent-good"><span>KPI 1.10 MResTs</span><strong>' + pct(latest.mrestKpi110Pct) + '</strong></div>' +
  '</div>' : '';

  var chartHtml = '';
  if (TRENDS_UI.metric === 'progress') {
    chartHtml = trendsSvgLineChart([
      { label: 'Fully Complete %', color: '#4a6b5a', values: series.map(function (s) { return s.fullyPct; }) },
      { label: 'Overall Progress %', color: '#0b4fd9', values: series.map(function (s) { return s.overallPct; }) },
      { label: 'MOVs Ready %', color: '#b8893a', values: series.map(function (s) { return s.movReadyPct; }) }
    ], labels, { isPct: true, title: 'Compliance progress over time' });
  } else if (TRENDS_UI.metric === 'burndown') {
    chartHtml = trendsSvgLineChart([
      { label: 'MOV Backlog (forms lacking)', color: '#c8102e', values: series.map(function (s) { return s.movBacklog; }) },
      { label: 'Open DQA Findings', color: '#b8893a', values: series.map(function (s) { return s.dqaOpen; }) },
      { label: 'Zero-Att Past 3 Days', color: '#0b4fd9', values: series.map(function (s) { return s.zeroAttPast3d; }) }
    ], labels, { isPct: false, title: 'Compliance burn-down over time' });
  } else {
    chartHtml = trendsSvgLineChart([
      { label: 'HH Quorum ≥70% (Brgys)', color: '#0b4fd9', values: series.map(function (s) { return s.hhQuorumPct; }) },
      { label: 'KPI 1.10 (MResTs Met)', color: '#4a6b5a', values: series.map(function (s) { return s.mrestKpi110Pct; }) }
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

  root.innerHTML = header + controls + kpiStrip +
    '<div class="card" style="margin-bottom:16px">' + chartHtml + '</div>' +
    '<div class="card"><div class="bgv-section-head"><h3>Submission Freshness</h3><span class="bgv-section-meta">' + freshness.length + ' published municipalities</span></div>' +
      '<table class="grid"><thead><tr><th>Municipality</th><th>Latest KCIS Pull</th><th>Freshness</th><th>Source</th><th>Published By</th></tr></thead><tbody>' +
      (freshRows || '<tr><td colspan="5" class="muted">No municipalities have published yet.</td></tr>') +
    '</tbody></table></div>';
}

registerActions('trends.js', {
  owns: ['trd-'],
  click: function (act, v) {
    if (act === 'trd-tab') { TRENDS_UI.metric = v; renderTrends(); }
    else if (act === 'trd-refresh') {
      var u = SYNC_STATE.user;
      syncFetchTrends(STATE.stage || 1, TRENDS_UI.cutoffOnly, u && u.role === 'pea_mdm' ? u.muniKey : '', true);
    }
  },
  change: function (act, v, el) {
    if (act === 'trd-muni') { TRENDS_UI.muni = el.value || ''; renderTrends(); }
    else if (act === 'trd-cutoff') {
      TRENDS_UI.cutoffOnly = !!el.checked;
      var u = SYNC_STATE.user;
      syncFetchTrends(STATE.stage || 1, TRENDS_UI.cutoffOnly, u && u.role === 'pea_mdm' ? u.muniKey : '', true);
    }
  }
});
registerPage('trends', { owner: 'trends.js', render: function () { renderTrends(); } });
