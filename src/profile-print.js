// ===================================================================
// PROFILE — what goes on paper: the printed regional checklist and the
// printable municipality report.
// ===================================================================

// ---- Printed Activity & MOV checklist: the region table as shown (search, Below 100% filter, order, x/y or %).
var PROFILE_MATRIX_ORDERS = { high: 'Most fully complete first', low: 'Least fully complete first', province: 'By province' };
var PROFILE_MATRIX_PRINT = { prefKey: 'checklistPrint', orient: 'landscape' };
var PROFILE_STAGE_NAMES = { 1: 'Assessment & Planning', 2: 'Sub-Project Development', 3: 'Sub-Project Implementation' };
var PROFILE_SHORT_ACT = { MREST: 'MResT', BA1: '1st BA', PROFILE: 'Profile', WALK: 'Walk', MAP: 'Map', FGD: 'FGD', BPRVA: 'BPRVA', MRP: 'MRP', BDC: 'BDC',
  BA2: '2nd BA', TR_CSPMC: 'CSPMC Tr', SPDW: 'SPDW', BA3: '3rd BA', TDR: 'MTDR', FOMG: 'O&M Grp',
  CBTW: 'CBTW', PROC: 'Procure', SPI: 'SPI', OMW: 'O&M Wk', BDC2: '2nd Tr' };
/** Run fn with PROFILE_STATE.stage temporarily set to stage, restoring the user's stage afterwards. */
function profileWithStage(stage, fn) {
  var prev = PROFILE_STATE.stage;
  PROFILE_STATE.stage = normStage(stage);
  try { return fn(); } finally { PROFILE_STATE.stage = prev; }
}
/** Which stages a print preview mode covers: the active stage, started stages (1–2), or all stages (1–3). */
function profilePrintStages(mode) {
  if (mode === 'all') return [1, 2, 3];
  if (mode === 'started') {
    var out = [1, 2];
    try {
      var s3 = readActivities().filter(function (a) { return a.stage === 3; });
      if (s3.some(function (a) { return a.field && a.field !== 'Not started'; })) out.push(3);
    } catch (e) {}
    return out;
  }
  return [normStage(PROFILE_STATE.stage)];
}
function profilePrintStageLabel(stages) {
  if (!stages || !stages.length) return 'Stage ' + normStage(PROFILE_STATE.stage);
  if (stages.length === 1) return 'Stage ' + stages[0];
  if (stages.length === 3) return 'All stages (1–3)';
  return 'Stages ' + stages[0] + '–' + stages[stages.length - 1];
}
function profilePrintStageExtras(currentStage, includeCompact) {
  var layoutOpts = includeCompact
    ? [['full', 'Full detail'], ['compact', 'Compact (1 cell/activity)'], ['summary', 'Summary only (1 page)']]
    : [['full', 'Full report + checklists'], ['summary', 'Summary only (1 page)']];
  return [
    { key: 'stages', label: 'Stages', fallback: 'current', options: [['current', 'Current (Stage ' + currentStage + ')'], ['started', 'Started stages (1–2)'], ['all', 'All stages (1–3)']] },
    { key: 'layout', label: 'Layout', fallback: 'full', options: layoutOpts }
  ];
}
function profileDocText(v, s) { return typeof v === 'function' ? v(s) : v; }
/** The municipalities the checklist starts from: the directory search applied, by province then municipality. */
function profileDirMatrixRows() {
  var q = normSearch(PROFILE_DIR.search), all = profileDirectoryRows();
  var rows = all.filter(function (c) { return !q || normSearch(c.model.municipality + ' ' + c.model.province).indexOf(q) !== -1; })
    .sort(function (a, b) { return a.model.province.localeCompare(b.model.province) || a.model.municipality.localeCompare(b.model.municipality); });
  return { rows: rows, all: all };
}
/**
 * Activity columns split into blocks that fit the printable width (in mm, at the chosen scale); the municipality
 * and Overall columns repeat in every block, as the barangays do in the municipality report.
 */
function profileDirMatrixBlocks(cols, settings, format) {
  var s = settings || profilePrintSettings(PROFILE_MATRIX_PRINT), width = profilePrintGeometry(s).contentW * 100 / s.scale;
  var per = format === 'pct' ? 8.5 : 10, room = width - 34 - 11, blocks = [[]], used = 0;
  cols.filter(function (c) { return !c.act.overall; }).forEach(function (c) {
    var w = c.measures.length * per;
    if (used + w > room && blocks[blocks.length - 1].length) { blocks.push([]); used = 0; }
    blocks[blocks.length - 1].push(c); used += w;
  });
  return blocks;
}
/** Split compact 1-cell-per-activity columns into printable horizontal blocks (15–20 activities fit on 1 A4 landscape sheet). */
function profileDirCompactBlocks(items, settings, format) {
  var s = settings || profilePrintSettings(PROFILE_MATRIX_PRINT), width = profilePrintGeometry(s).contentW * 100 / s.scale;
  var per = format === 'pct' ? 9.5 : 11.5, room = Math.max(per * 4, width - 34 - 22), blocks = [[]], used = 0;
  items.forEach(function (it) {
    if (used + per > room && blocks[blocks.length - 1].length) { blocks.push([]); used = 0; }
    blocks[blocks.length - 1].push(it); used += per;
  });
  return blocks;
}
/** Cross-stage regional model: evaluates each chosen stage and combines them cleanly per municipality and for the region. */
function profileDirMultiModel(stages) {
  var tracker = typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker;
  var movsLoaded = typeof pubHas === 'function' ? pubHas('movs') : !!LOADED.movs;
  var volsLoaded = typeof pubHas === 'function' ? pubHas('volunteers') : !!LOADED.volunteers;
  var perStage = stages.map(function (st) {
    return profileWithStage(st, function () {
      var src = profileDirMatrixRows(), mx = profileDirMatrixModel(src.rows, src.all);
      var byKey = Object.create(null);
      mx.lines.forEach(function (l) { byKey[l.c.key] = l; });
      return { stage: st, src: src, mx: mx, byKey: byKey };
    });
  });
  var first = perStage[0], src = first.src, allCount = src.all.length, whole = src.rows.length === allCount;
  var baseLines = src.rows;
  if (!baseLines.length) return { stages: stages, perStage: perStage, empty: true, allCount: allCount, whole: whole, tracker: tracker, movsLoaded: movsLoaded, volsLoaded: volsLoaded };
  var actList = [];
  perStage.forEach(function (ps) {
    profileStageActivities(baseLines[0].model, ps.stage).forEach(function (a) { actList.push({ stage: ps.stage, act: a }); });
  });
  function combineParts(parts) {
    var keys = ['encoded', 'attendees', 'movs', 'cv'].filter(function (k) { return parts[k] && parts[k].assessed && parts[k].t; });
    return profileDirCombine(parts, keys);
  }
  /** Across multiple stages, weight each stage's Overall by its activity targets (the same weights Fully complete uses) so a single stage's large CV/MOV count cannot pull Overall below Fully complete. */
  function combineStagesOverall(stageMap, parts) {
    if (stages.length <= 1) return combineParts(parts);
    var keys = ['encoded', 'attendees', 'movs', 'cv'].filter(function (k) { return parts[k] && parts[k].assessed && parts[k].t; });
    var wSum = 0, wTot = 0;
    perStage.forEach(function (ps) {
      var st = stageMap[ps.stage];
      if (!st || !st.overall || !st.overall.assessed || st.overall.rate === null) return;
      var w = st.weight || (st.complete && st.complete.t) || 0;
      if (!w) return;
      wSum += st.overall.rate * w;
      wTot += w;
    });
    if (!wTot) return { rate: null, assessed: false, parts: parts, keys: keys, weighted: true };
    return { rate: wSum / wTot, assessed: true, parts: parts, keys: keys, used: keys.length, weighted: true };
  }
  function addPart(dst, k, x) {
    if (!x || !x.assessed) return;
    dst[k] = dst[k] || { v: 0, t: 0, assessed: true };
    dst[k].v += x.v; dst[k].t += x.t;
  }
  var lines = baseLines.map(function (c) {
    var m = c.model, parts = {}, complete = { v: 0, t: 0, assessed: tracker }, byStage = {}, actCells = {};
    perStage.forEach(function (ps) {
      var l = ps.byKey[c.key];
      if (!l) return;
      byStage[ps.stage] = l;
      if (l.overall && l.overall.parts) ['encoded', 'attendees', 'movs', 'cv'].forEach(function (k) { addPart(parts, k, l.overall.parts[k]); });
      if (l.complete && l.complete.assessed) { complete.v += l.complete.v; complete.t += l.complete.t; }
      profileWithStage(ps.stage, function () {
        profileStageActivities(m, ps.stage).forEach(function (a) {
          var mix = profileMix(m, a);
          actCells[ps.stage + '|' + a.code] = { v: mix.complete, t: mix.total, assessed: tracker };
        });
      });
    });
    var overall = combineStagesOverall(byStage, parts);
    return { c: c, parts: parts, overall: overall, complete: complete, byStage: byStage, actCells: actCells,
      rate: complete.assessed && complete.t ? complete.v / complete.t : null, orate: overall && overall.assessed ? overall.rate : -1 };
  });
  function sumLines(list) {
    var parts = {}, complete = { v: 0, t: 0, assessed: tracker }, stageTotals = {}, actTotals = {};
    perStage.forEach(function (ps) { stageTotals[ps.stage] = { parts: {}, complete: { v: 0, t: 0, assessed: tracker }, weight: 0 }; });
    list.forEach(function (l) {
      ['encoded', 'attendees', 'movs', 'cv'].forEach(function (k) { addPart(parts, k, l.parts[k]); });
      if (l.complete.assessed) { complete.v += l.complete.v; complete.t += l.complete.t; }
      perStage.forEach(function (ps) {
        var sl = l.byStage[ps.stage], st = stageTotals[ps.stage];
        if (!sl) return;
        if (sl.overall && sl.overall.parts) ['encoded', 'attendees', 'movs', 'cv'].forEach(function (k) { addPart(st.parts, k, sl.overall.parts[k]); });
        if (sl.complete) {
          st.weight += sl.complete.t || 0;
          if (sl.complete.assessed) { st.complete.v += sl.complete.v; st.complete.t += sl.complete.t; }
        }
      });
      actList.forEach(function (it) {
        var k = it.stage + '|' + it.act.code, x = l.actCells[k];
        if (x && x.assessed) { actTotals[k] = actTotals[k] || { v: 0, t: 0, assessed: true }; actTotals[k].v += x.v; actTotals[k].t += x.t; }
      });
    });
    perStage.forEach(function (ps) { stageTotals[ps.stage].overall = combineParts(stageTotals[ps.stage].parts); });
    return { parts: parts, overall: combineStagesOverall(stageTotals, parts), complete: complete, stageTotals: stageTotals, actTotals: actTotals };
  }
  var region = sumLines(lines);
  var behind = lines.filter(function (l) { return l.rate !== null && l.rate < 1 - 1e-9; });
  var full = lines.filter(function (l) { return l.rate !== null && l.rate >= 1 - 1e-9; }).length;
  var show = PROFILE_DIR.mshow === 'behind' ? 'behind' : 'all', sort = profileDirMatrixOrder(PROFILE_DIR.msort), ranked = sort !== 'province';
  var shown = show === 'behind' ? behind : lines;
  if (ranked) shown = shown.slice().sort(function (a, b) {
    if ((a.rate === null) !== (b.rate === null)) return a.rate === null ? 1 : -1;
    return (sort === 'low' ? a.rate - b.rate : b.rate - a.rate) ||
      (sort === 'low' ? a.orate - b.orate : b.orate - a.orate) ||
      a.c.model.municipality.localeCompare(b.c.model.municipality);
  });
  var totals = shown === lines ? region : sumLines(shown);
  return { stages: stages, perStage: perStage, actList: actList, lines: lines, shown: shown, behind: behind, full: full, show: show, sort: sort, ranked: ranked,
    region: region, totals: totals, whole: whole, allCount: allCount, empty: false, tracker: tracker, movsLoaded: movsLoaded, volsLoaded: volsLoaded };
}
function profileDirMatrixReportHtml(settings) {
  var stages = profilePrintStages(settings && settings.stages), layout = (settings && settings.layout) || 'full';
  var multi = stages.length > 1;
  if (!multi && layout === 'full') return profileDirSingleStageReportHtml(settings, stages[0]);
  var mm = profileDirMultiModel(stages), format = PROFILE_DIR.format === 'pct' ? 'pct' : 'frac', stageLabel = profilePrintStageLabel(stages);
  var layoutLabel = layout === 'summary' ? 'Summary only' : layout === 'compact' ? 'Compact (1 cell/activity)' : 'Full detail';
  function pct(x) { return x && x.assessed && (x.rate !== undefined ? x.rate !== null : x.t > 0) ? profilePctInt(x.rate !== undefined ? x.rate : x.v / x.t) + '%' : '—'; }
  function tone(x) { var c = profileDirMatrixCss(x); return c === 'pdm-low' ? 'prep-neg' : c === 'pdm-mid' ? 'prep-warn' : ''; }
  function cell(x, extra) { return '<td class="' + profileDirMatrixCss(x) + (extra || '') + '">' + profileDirMatrixText(x, format) + '</td>'; }
  var filtered = !mm.whole;
  var stamp = typeof pubOfficialStamp === 'function' ? pubOfficialStamp('') : null;
  var pullStr = typeof pubPullDate === 'function' ? pubPullDate('') : (prefs().evalDate || today());
  var meta = [stageLabel, layoutLabel,
    filtered ? n(mm.lines ? mm.lines.length : 0) + ' of ' + n(mm.allCount) + ' municipalities matching “' + esc(PROFILE_DIR.search) + '”' : n(mm.allCount) + ' municipalities',
    mm.show === 'behind' && !mm.empty ? 'Below 100% only: ' + n(mm.shown.length) : '',
    esc(PROFILE_MATRIX_ORDERS[mm.sort || 'high']),
    format === 'pct' ? 'Values as percentages' : 'Values as done/target',
    'Pull date ' + esc(pullStr), 'Printed ' + esc(today())].filter(Boolean).join(' · ');
  var head = '<header class="prep-head"><div><p class="prep-eyebrow">' + (stamp ? '<span class="prep-official-flag">' + esc(stamp.badge) + '</span> ' : '') + 'PCRP · KALAHI-CIDSS · ' + esc(stageLabel) + ' activity &amp; MOV checklist</p><h1>Activity &amp; MOV checklist</h1><p class="prep-meta">' + meta + '</p></div>' +
    '<div class="prep-sources">' + (stamp ? stamp.sourcesHtml : '<p' + (mm.tracker ? '' : ' class="prep-muted"') + '>Activity Tracker · ' + (mm.tracker ? 'imported' : 'not imported') + '</p><p' + (mm.movsLoaded ? '' : ' class="prep-muted"') + '>MOV attachments · ' + (mm.movsLoaded ? 'imported' : 'not imported') + '</p><p' + (mm.volsLoaded ? '' : ' class="prep-muted"') + '>Volunteer List · ' + (mm.volsLoaded ? 'imported' : 'not imported') + '</p>') + '</div></header>';
  var overallNote = multi ? 'Weighted average of ' + stageLabel + ' overall rates by activity targets' : profileDirAvgNote(mm.region.overall);
  var foot = '<footer class="prep-foot"><span>Fully complete counts a target only when it is encoded, has attendees, has every required MOV attached and (once the Volunteer List is imported) has its required volunteer teams encoded in KCIS — the same rule as PEA Clearance. ' +
    (multi ? 'Combined Overall weights each stage\u2019s overall rate by its activity targets; totals add counts and targets.' : 'Overall averages Encoded, With attendees, MOVs and CV rates across ' + esc(stageLabel.toLowerCase()) + '; totals add counts and targets.') +
    '</span><span class="prep-foot-id">PCRP Activity &amp; MOV checklist · ' + esc(stageLabel) + '</span></footer>';
  if (mm.empty) return '<article class="prep">' + head + '<p>No municipalities match “' + esc(PROFILE_DIR.search) + '”.</p>' + foot + '</article>';
  var names = PROFILE_DIR_NAMES, noun = PROFILE_DIR_NOUN;
  var strip = '<section class="prep-strip">' +
    profileReportCell((mm.whole ? 'Region' : 'Shown') + ' fully complete', pct(mm.region.complete),
      profileDirStrictCount(mm.region.complete) + ' · ' + n(mm.full) + ' of ' + n(mm.lines.length) + ' municipalities at 100%', tone(mm.region.complete)) +
    profileReportCell((mm.whole ? 'Region' : 'Shown') + ' overall (average)', pct(mm.region.overall), overallNote, tone(mm.region.overall)) +
    (multi ? mm.perStage.map(function (ps) {
      var st = mm.region.stageTotals[ps.stage];
      return profileReportCell('Stage ' + ps.stage + ' complete', pct(st.complete),
        n(st.complete.v) + ' of ' + n(st.complete.t) + ' · Overall ' + pct(st.overall), tone(st.complete));
    }).join('') : ['encoded', 'attendees', 'movs', 'cv'].filter(function (k) { return mm.region.parts[k] && mm.region.parts[k].assessed && mm.region.parts[k].t; }).map(function (k) {
      var x = mm.region.parts[k];
      return profileReportCell(names[k], pct(x), n(x.v) + ' of ' + n(x.t) + ' ' + noun[k], tone(x));
    }).join('')) + '</section>';
  var legend = '<p class="prep-legend"><b>Key</b> <span class="prep-pdm-key pdm-ok">100%</span> <span class="prep-pdm-key pdm-mid">50–99%</span> <span class="prep-pdm-key pdm-low">below 50%</span> <span class="prep-pdm-key pdm-na">—</span> not assessed or no target.' +
    (layout === 'compact' ? ' Each activity column shows its Fully complete count or rate.' : '') + '</p>';
  var sections = '';
  // Cross-stage or single-stage 1-page summary table (used for Summary layout, and as Page 1 cover of multi-stage Full detail)
  if (layout === 'summary' || (multi && layout === 'full')) {
    var sumCols = multi
      ? mm.stages.map(function (st) { return { stage: st, label: 'Stage ' + st, sub: PROFILE_STAGE_NAMES[st] || '' }; })
      : ['encoded', 'attendees', 'movs', 'cv'].filter(function (k) { return mm.region.parts[k] && mm.region.parts[k].assessed && mm.region.parts[k].t; });
    var h1, h2, span;
    if (multi) {
      span = 4 + sumCols.length * 2;
      h1 = '<tr><th rowspan="2" class="prep-pdm-name">Municipality</th><th rowspan="2">Brgys</th><th colspan="2" class="prep-pdm-act prep-pdm-first"><span>Combined</span>' + esc(stageLabel) + '</th>' +
        sumCols.map(function (sc) { return '<th colspan="2" class="prep-pdm-act prep-pdm-first"><span>' + esc(sc.label) + '</span>' + esc(sc.sub) + '</th>'; }).join('') + '</tr>';
      h2 = '<tr><th class="prep-pdm-measure prep-pdm-first">Overall</th><th class="prep-pdm-measure">Done</th>' +
        sumCols.map(function () { return '<th class="prep-pdm-measure prep-pdm-first">Overall</th><th class="prep-pdm-measure">Done</th>'; }).join('') + '</tr>';
    } else {
      span = 4 + sumCols.length;
      h1 = '<tr><th class="prep-pdm-name">Municipality</th><th>Brgys</th><th class="prep-pdm-overall">Overall</th><th class="prep-pdm-overall prep-pdm-strict">Fully complete</th>' +
        sumCols.map(function (k) { return '<th class="prep-pdm-first">' + esc(names[k]) + '</th>'; }).join('') + '</tr>';
      h2 = '';
    }
    var prov = null;
    var sBody = mm.shown.map(function (l) {
      var m = l.c.model, out = '';
      if (mm.sort === 'province' && m.province !== prov) { prov = m.province; out += '<tr class="prep-group"><th colspan="' + span + '">' + esc(prov) + '</th></tr>'; }
      var lead = '<tr><th scope="row">' + esc(m.municipality) + (mm.ranked ? '<small>' + esc(m.province) + '</small>' : '') + '</th><td>' + n(m.barangays.length) + '</td>';
      if (multi) {
        return out + lead + cell(l.overall, ' prep-pdm-first prep-pdm-overall') + cell(l.complete, ' prep-pdm-overall prep-pdm-strict') +
          sumCols.map(function (sc) { var sl = l.byStage[sc.stage]; return cell(sl && sl.overall, ' prep-pdm-first') + cell(sl && sl.complete, ''); }).join('') + '</tr>';
      }
      return out + lead + cell(l.overall, ' prep-pdm-overall') + cell(l.complete, ' prep-pdm-overall prep-pdm-strict') +
        sumCols.map(function (k) { return cell(l.parts[k], ' prep-pdm-first'); }).join('') + '</tr>';
    }).join('');
    var totLead = '<tr class="prep-pdm-total"><th scope="row">' + (mm.shown.length === mm.allCount ? 'Region total' : 'Total shown') + '</th><td>' + n(mm.shown.reduce(function (s, l) { return s + l.c.model.barangays.length; }, 0)) + '</td>';
    var sTot = multi
      ? totLead + cell(mm.totals.overall, ' prep-pdm-first prep-pdm-overall') + cell(mm.totals.complete, ' prep-pdm-overall prep-pdm-strict') +
        sumCols.map(function (sc) { var st = mm.totals.stageTotals[sc.stage]; return cell(st && st.overall, ' prep-pdm-first') + cell(st && st.complete, ''); }).join('') + '</tr>'
      : totLead + cell(mm.totals.overall, ' prep-pdm-overall') + cell(mm.totals.complete, ' prep-pdm-overall prep-pdm-strict') +
        sumCols.map(function (k) { return cell(mm.totals.parts[k], ' prep-pdm-first'); }).join('') + '</tr>';
    sections += '<section class="prep-section prep-pdm-sec"><h2>' + (multi ? esc(stageLabel) + ' summary by municipality' : 'Stage ' + stages[0] + ' summary by municipality') + '</h2>' +
      (mm.shown.length ? '<table class="prep-table prep-pdm prep-pdm-summary"><thead>' + h1 + h2 + '</thead><tbody>' + sBody + sTot + '</tbody></table>' : '<p>Every municipality shown is at 100%.</p>') + legend + '</section>';
  }
  // Compact 1-cell-per-activity matrix (fits 15–20 activities across 1 landscape sheet)
  if (layout === 'compact') {
    var cBlocks = profileDirCompactBlocks(mm.actList, settings, format);
    sections += cBlocks.map(function (block, b) {
      var groups = [];
      block.forEach(function (it) {
        var last = groups[groups.length - 1];
        if (!last || last.stage !== it.stage) groups.push({ stage: it.stage, items: [it] });
        else last.items.push(it);
      });
      var span = 3 + block.length;
      var h1 = '<tr><th rowspan="2" class="prep-pdm-name">Municipality</th><th rowspan="2" class="prep-pdm-overall">Overall</th><th rowspan="2" class="prep-pdm-overall prep-pdm-strict">Fully complete</th>' +
        groups.map(function (g) { return '<th colspan="' + g.items.length + '" class="prep-pdm-act prep-pdm-first"><span>Stage ' + g.stage + '</span>' + esc(PROFILE_STAGE_NAMES[g.stage] || '') + '</th>'; }).join('') + '</tr>';
      var h2 = '<tr>' + block.map(function (it, idx) {
        var stageStart = idx === 0 || block[idx - 1].stage !== it.stage;
        var short = PROFILE_SHORT_ACT[it.act.code] || it.act.code;
        return '<th class="prep-pdm-measure prep-pdm-compact-col' + (stageStart ? ' prep-pdm-first' : '') + '" title="' + attr(it.act.label) + '"><span>' + esc(it.act.seq) + '</span>' + esc(short) + '</th>';
      }).join('') + '</tr>';
      var prov = null;
      var cBody = mm.shown.map(function (l) {
        var m = l.c.model, out = '';
        if (mm.sort === 'province' && m.province !== prov) { prov = m.province; out += '<tr class="prep-group"><th colspan="' + span + '">' + esc(prov) + '</th></tr>'; }
        return out + '<tr><th scope="row">' + esc(m.municipality) + (mm.ranked ? '<small>' + esc(m.province) + '</small>' : '') + '</th>' +
          cell(l.overall, ' prep-pdm-overall') + cell(l.complete, ' prep-pdm-overall prep-pdm-strict') +
          block.map(function (it, idx) {
            var stageStart = idx === 0 || block[idx - 1].stage !== it.stage;
            return cell(l.actCells[it.stage + '|' + it.act.code], stageStart ? ' prep-pdm-first' : '');
          }).join('') + '</tr>';
      }).join('');
      var cTot = '<tr class="prep-pdm-total"><th scope="row">' + (mm.shown.length === mm.allCount ? 'Region total' : 'Total shown') + '</th>' +
        cell(mm.totals.overall, ' prep-pdm-overall') + cell(mm.totals.complete, ' prep-pdm-overall prep-pdm-strict') +
        block.map(function (it, idx) {
          var stageStart = idx === 0 || block[idx - 1].stage !== it.stage;
          return cell(mm.totals.actTotals[it.stage + '|' + it.act.code], stageStart ? ' prep-pdm-first' : '');
        }).join('') + '</tr>';
      var title = cBlocks.length === 1 ? esc(stageLabel) + ' · Fully complete by activity' : esc(stageLabel) + ' · Activities ' + esc(block[0].act.seq) + '–' + esc(block[block.length - 1].act.seq) + ' · part ' + (b + 1) + ' of ' + cBlocks.length;
      return '<section class="prep-section prep-pdm-sec' + (b ? ' prep-checklist-sec' : '') + '"><h2>' + title + '</h2>' +
        (mm.shown.length ? '<table class="prep-table prep-pdm prep-pdm-compact"><thead>' + h1 + h2 + '</thead><tbody>' + cBody + cTot + '</tbody></table>' : '<p>Every municipality shown is at 100%.</p>') + (b === 0 ? legend : '') + '</section>';
    }).join('');
  }
  // Multi-stage Full detail: Page 1 summary above + full Enc/Att/CV/MOV block sections for each stage
  if (multi && layout === 'full') {
    mm.perStage.forEach(function (ps) {
      sections += profileWithStage(ps.stage, function () {
        return profileDirStageBlockSections(ps.mx, ps.stage, settings, format, true);
      });
    });
  }
  return '<article class="prep">' + head + strip + sections + foot + '</article>';
}
/** Render the full Enc/Att/CV/MOV horizontal block sections for one stage. */
function profileDirStageBlockSections(mx, stage, settings, format, breakFirst) {
  var legend = '<p class="prep-legend"><b>Key</b> <span class="prep-pdm-key pdm-ok">100%</span> <span class="prep-pdm-key pdm-mid">50–99%</span> <span class="prep-pdm-key pdm-low">below 50%</span> <span class="prep-pdm-key pdm-na">—</span> not assessed or no target.' +
    (mx.movs ? '' : movStageAssessed(stage) ? ' MOV columns are left out: MOV attachments are not imported.' : '') + '</p>';
  var blocks = profileDirMatrixBlocks(mx.cols, settings, format);
  function cell(x, extra) { return '<td class="' + profileDirMatrixCss(x) + (extra || '') + '">' + profileDirMatrixText(x, format) + '</td>'; }
  return blocks.map(function (block, b) {
    var span = 3 + block.reduce(function (t, c) { return t + c.measures.length; }, 0);
    var head1 = '<tr><th rowspan="2" class="prep-pdm-name">Municipality</th><th rowspan="2" class="prep-pdm-overall">Overall</th><th rowspan="2" class="prep-pdm-overall prep-pdm-strict">Fully complete</th>' + block.map(function (c) {
      return '<th colspan="' + c.measures.length + '" class="prep-pdm-act prep-pdm-first"><span>Activity ' + esc(c.act.seq) + (c.act.level === 'Municipal' ? ' · Municipal' : '') + '</span>' + esc(c.act.label) + '</th>';
    }).join('') + '</tr>';
    var head2 = '<tr>' + block.map(function (c) { return c.measures.map(function (m, i) { return '<th class="prep-pdm-measure' + (i === 0 ? ' prep-pdm-first' : '') + '">' + esc(m[2]) + '</th>'; }).join(''); }).join('') + '</tr>';
    var province = null;
    var body = mx.shown.map(function (l) {
      var m = l.c.model, out = '';
      if (mx.sort === 'province' && m.province !== province) { province = m.province; out += '<tr class="prep-group"><th colspan="' + span + '">' + esc(province) + '</th></tr>'; }
      return out + '<tr><th scope="row">' + esc(m.municipality) + (mx.ranked ? '<small>' + esc(m.province) + '</small>' : '') + '</th>' + cell(l.overall, ' prep-pdm-overall') + cell(l.complete, ' prep-pdm-overall prep-pdm-strict') +
        block.map(function (c) { var v = l.vals[c.act.code]; return c.measures.map(function (ms, i) { return cell(v && v[ms[0]], i === 0 ? ' prep-pdm-first' : ''); }).join(''); }).join('') + '</tr>';
    }).join('');
    var total = '<tr class="prep-pdm-total"><th scope="row">' + (mx.shown.length === mx.allCount ? 'Region total' : 'Total shown') + '</th>' + cell(mx.totalsOverall, ' prep-pdm-overall') + cell(mx.totalsComplete, ' prep-pdm-overall prep-pdm-strict') +
      block.map(function (c) { return c.measures.map(function (ms, i) { return cell(mx.totals[c.act.code + '|' + ms[0]], i === 0 ? ' prep-pdm-first' : ''); }).join(''); }).join('') + '</tr>';
    var prefix = breakFirst ? 'Stage ' + stage + ' · ' : '';
    var title = blocks.length === 1 ? 'Stage ' + stage + ' activities' : prefix + 'Activities ' + esc(block[0].act.seq) + '–' + esc(block[block.length - 1].act.seq) + ' · part ' + (b + 1) + ' of ' + blocks.length;
    return '<section class="prep-section prep-pdm-sec' + (breakFirst || b ? ' prep-checklist-sec' : '') + '"><h2>' + title + '</h2>' +
      (mx.shown.length ? '<table class="prep-table prep-pdm"><thead>' + head1 + head2 + '</thead><tbody>' + body + total + '</tbody></table>' : '<p>Every municipality shown is at 100%.</p>') + (b === 0 ? legend : '') + '</section>';
  }).join('');
}
function profileDirSingleStageReportHtml(settings, stage) {
  return profileWithStage(stage, function () {
    var src = profileDirMatrixRows(), mx = profileDirMatrixModel(src.rows, src.all), format = PROFILE_DIR.format === 'pct' ? 'pct' : 'frac';
    var tracker = typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker;
    var movsLoaded = typeof pubHas === 'function' ? pubHas('movs') : !!LOADED.movs;
    var volsLoaded = typeof pubHas === 'function' ? pubHas('volunteers') : !!LOADED.volunteers;
    var stamp = typeof pubOfficialStamp === 'function' ? pubOfficialStamp('') : null;
    var pullStr = typeof pubPullDate === 'function' ? pubPullDate('') : (prefs().evalDate || today());
    function pct(x) { return x && x.assessed && (x.rate !== undefined ? x.rate !== null : x.t > 0) ? profilePctInt(x.rate !== undefined ? x.rate : x.v / x.t) + '%' : '—'; }
    function tone(x) { var c = profileDirMatrixCss(x); return c === 'pdm-low' ? 'prep-neg' : c === 'pdm-mid' ? 'prep-warn' : ''; }
    var filtered = src.rows.length !== src.all.length;
    var meta = ['Stage ' + stage,
      filtered ? n(src.rows.length) + ' of ' + n(src.all.length) + ' municipalities matching “' + esc(PROFILE_DIR.search) + '”' : n(src.all.length) + ' municipalities',
      mx.show === 'behind' && !mx.empty ? 'Below 100% only: ' + n(mx.shown.length) : '',
      esc(PROFILE_MATRIX_ORDERS[mx.sort || 'high']),
      format === 'pct' ? 'Values as percentages' : 'Values as done/target',
      'Pull date ' + esc(pullStr), 'Printed ' + esc(today())].filter(Boolean).join(' · ');
    var head = '<header class="prep-head"><div><p class="prep-eyebrow">' + (stamp ? '<span class="prep-official-flag">' + esc(stamp.badge) + '</span> ' : '') + 'PCRP · KALAHI-CIDSS · Stage ' + stage + ' activity &amp; MOV checklist</p><h1>Activity &amp; MOV checklist</h1><p class="prep-meta">' + meta + '</p></div>' +
      '<div class="prep-sources">' + (stamp ? stamp.sourcesHtml : '<p' + (tracker ? '' : ' class="prep-muted"') + '>Activity Tracker · ' + (tracker ? 'imported' : 'not imported') + '</p><p' + (movsLoaded ? '' : ' class="prep-muted"') + '>MOV attachments · ' + (movsLoaded ? 'imported' : 'not imported') + '</p><p' + (volsLoaded ? '' : ' class="prep-muted"') + '>Volunteer List · ' + (volsLoaded ? 'imported' : 'not imported') + '</p>') + '</div></header>';
    var foot = '<footer class="prep-foot"><span>Fully complete counts a target only when it is encoded, has attendees, has every required MOV attached and (once the Volunteer List is imported) has its required volunteer teams encoded in KCIS — the same rule as PEA Clearance, so it means the same for every municipality and can be compared. Overall is the average of the rates beside it and gives partial credit. Enc (Encoded) and Att (With attendees) count against each activity’s target: its barangays, or the municipality for municipal activities. MOV counts the required MOV forms submitted. MResT, BResT, SFMSC and CV (the 2nd BA CSPMC and sub-committees) count the volunteer teams with members encoded in KCIS. Overall averages a municipality’s Encoded, With attendees, MOVs and CV rates; totals add counts and targets.</span><span class="prep-foot-id">PCRP Activity &amp; MOV checklist · Stage ' + stage + '</span></footer>';
    if (!mx.cols.length) return '<article class="prep">' + head + '<p>No activities are configured for this stage.</p>' + foot + '</article>';
    if (mx.empty) return '<article class="prep">' + head + '<p>No municipalities match “' + esc(PROFILE_DIR.search) + '”.</p>' + foot + '</article>';
    var names = PROFILE_DIR_NAMES, noun = PROFILE_DIR_NOUN;
    var strip = '<section class="prep-strip">' +
      profileReportCell((mx.whole ? 'Region' : 'Shown') + ' fully complete', pct(mx.regionComplete),
        profileDirStrictCount(mx.regionComplete) + ' · ' + n(mx.full) + ' of ' + n(mx.lines.length) + ' municipalities at 100%', tone(mx.regionComplete)) +
      profileReportCell((mx.whole ? 'Region' : 'Shown') + ' overall (average)', pct(mx.regionOverall), profileDirAvgNote(mx.regionOverall), tone(mx.regionOverall)) +
      mx.cols[0].parts.filter(function (p) { return (p[0] !== 'movs' || mx.movs) && (p[0] !== 'cv' || mx.cvs); }).map(function (p) {
        var x = mx.region[PROFILE_DIR_OVERALL + '|' + p[0]];
        return profileReportCell(names[p[0]], pct(x), x ? n(x.v) + ' of ' + n(x.t) + ' ' + noun[p[0]] : 'Not assessed', tone(x));
      }).join('') + '</section>';
    var sections = profileDirStageBlockSections(mx, stage, settings, format, false);
    return '<article class="prep">' + head + strip + sections + foot + '</article>';
  });
}
/** The checklist's headline figures for the email message. */
function profileDirMatrixEmailSummary(settings) {
  if (!(typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker)) return ['Activity Tracker not imported: the checklist is not assessed.'];
  var stages = profilePrintStages(settings && settings.stages);
  function pct(x) { return x && x.assessed && (x.rate !== undefined ? x.rate !== null : x.t > 0) ? profilePctInt(x.rate !== undefined ? x.rate : x.v / x.t) + '%' : 'not assessed'; }
  if (stages.length > 1) {
    var mm = profileDirMultiModel(stages);
    if (mm.empty) return [];
    var ml = ['- ' + (mm.whole ? 'Region' : 'Shown') + ' fully complete (' + profilePrintStageLabel(stages) + '): ' + pct(mm.region.complete) + ' (' + profileDirStrictCount(mm.region.complete) + '; ' + n(mm.full) + ' of ' + n(mm.lines.length) + ' municipalities at 100%)',
      '- ' + (mm.whole ? 'Region' : 'Shown') + ' overall (average): ' + pct(mm.region.overall) + ' (weighted average of ' + profilePrintStageLabel(stages) + ' overall rates by activity targets)'];
    mm.perStage.forEach(function (ps) {
      var st = mm.region.stageTotals[ps.stage];
      ml.push('- Stage ' + ps.stage + ': ' + pct(st.complete) + ' fully complete (' + n(st.complete.v) + ' of ' + n(st.complete.t) + '), ' + pct(st.overall) + ' overall');
    });
    if (!mm.whole) ml.push('Municipalities matching “' + PROFILE_DIR.search + '”: ' + n(mm.lines.length) + ' of ' + n(mm.allCount) + '.');
    if (mm.show === 'behind') ml.push('Only municipalities below 100% are listed (' + n(mm.shown.length) + ').');
    return ml;
  }
  var src = profileDirMatrixRows(), mx = profileDirMatrixModel(src.rows, src.all);
  if (mx.empty) return [];
  var lines = ['- ' + (mx.whole ? 'Region' : 'Shown') + ' fully complete: ' + pct(mx.regionComplete) + ' (' + profileDirStrictCount(mx.regionComplete) + '; ' + n(mx.full) + ' of ' + n(mx.lines.length) + ' municipalities at 100%)',
    '- ' + (mx.whole ? 'Region' : 'Shown') + ' overall (average): ' + pct(mx.regionOverall) + ' (' + profileDirAvgNote(mx.regionOverall) + ')'];
  var names = PROFILE_DIR_NAMES;
  mx.cols[0].parts.filter(function (p) { return (p[0] !== 'movs' || mx.movs) && (p[0] !== 'cv' || mx.cvs); }).forEach(function (p) {
    var x = mx.region[PROFILE_DIR_OVERALL + '|' + p[0]];
    lines.push('- ' + names[p[0]] + ': ' + pct(x) + (x ? ' (' + n(x.v) + ' of ' + n(x.t) + ')' : ''));
  });
  if (src.rows.length !== src.all.length) lines.push('Municipalities matching “' + PROFILE_DIR.search + '”: ' + n(src.rows.length) + ' of ' + n(src.all.length) + '.');
  if (mx.show === 'behind') lines.push('Only municipalities below 100% are listed (' + n(mx.shown.length) + ').');
  return lines;
}
function profileDirMatrixPrint() {
  var stage = PROFILE_STATE.stage, filtered = !!normSearch(PROFILE_DIR.search);
  profileOpenPreview({
    label: function (s) { return 'Activity & MOV checklist · ' + profilePrintStageLabel(profilePrintStages(s && s.stages)) + (filtered ? ' · “' + PROFILE_DIR.search + '”' : ' · Region'); },
    prefKey: PROFILE_MATRIX_PRINT.prefKey, orient: PROFILE_MATRIX_PRINT.orient,
    extras: profilePrintStageExtras(stage, true),
    render: function (s) { return profileDirMatrixReportHtml(s); },
    title: function (s) { return 'PCRP Activity and MOV Checklist - ' + (filtered ? PROFILE_DIR.search : 'Region') + ' - ' + profilePrintStageLabel(profilePrintStages(s && s.stages)) + ' - ' + (typeof pubPullDate === 'function' ? pubPullDate('') : (prefs().evalDate || today())); },
    summary: function (s) { return profileDirMatrixEmailSummary(s); }
  });
}
/** CSV of the matrix: Overall as a percentage, then counts and targets in their own columns, whatever the on-screen format. */
function profileDirMatrixExportRows() {
  var all = profileDirectoryRows(), cols = profileDirMatrixColumns(all.map(function (c) { return c.model; }));
  var head = ['Province', 'Municipality'];
  cols.forEach(function (c) {
    if (c.act.overall) { head.push('Overall (Stage ' + PROFILE_STATE.stage + ') %', 'Fully complete', 'Fully complete target', 'Fully complete %'); return; }
    var l = c.act.seq + ' ' + c.act.label;
    head.push(l + ' · Encoded', l + ' · With attendees', l + ' · Target');
    var has = function (k) { return c.measures.some(function (m) { return m[0] === k; }); };
    if (has('movs')) head.push(l + ' · MOV forms submitted', l + ' · MOV forms required');
    c.measures.filter(function (m) { return profileIsCvKey(m[0]); }).forEach(function (m) { head.push(l + ' · ' + m[2] + ' encoded', l + ' · ' + m[2] + ' required'); });
  });
  var rows = all.slice().sort(function (a, b) { return a.model.province.localeCompare(b.model.province) || a.model.municipality.localeCompare(b.model.municipality); }).map(function (c) {
    var line = [c.model.province, c.model.municipality];
    cols.forEach(function (col) {
      var v = profileDirMatrixValues(c.model, col.act.code) || {};
      if (col.act.overall) {
        line.push(v.overall && v.overall.assessed ? profilePct1(v.overall.rate) : 'Not assessed');
        var k = v.complete;
        line.push(k && k.assessed ? k.v : 'Not assessed', k && k.assessed ? k.t : '', k && k.assessed && k.t ? profilePct1(k.v / k.t) : '');
        return;
      }
      function val(x, key) { return x && x.assessed ? x[key] : 'Not assessed'; }
      line.push(val(v.encoded, 'v'), val(v.attendees, 'v'), v.encoded ? v.encoded.t : '');
      var has = function (k) { return col.measures.some(function (m) { return m[0] === k; }); };
      if (has('movs')) line.push(val(v.movs, 'v'), val(v.movs, 't'));
      col.measures.filter(function (m) { return profileIsCvKey(m[0]); }).forEach(function (m) { line.push(val(v[m[0]], 'v'), val(v[m[0]], 't')); });
    });
    return line;
  });
  return [head].concat(rows);
}


// ---- Printable municipality report (A4 landscape): summary, activity table, MOV checklist and follow-ups.
// One cell of a printed metric strip. Only values that need attention get a colour (prep-warn / prep-neg).
function profileReportCell(label, value, sub, tone) {
  return '<div class="prep-cell"><span>' + label + '</span><strong' + (tone ? ' class="' + tone + '"' : '') + '>' + value + '</strong>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
}
function profileReportKpis(model) {
  var k = profileKpis(model), cells = k.quorums.map(function (q) {
    var off = !k.assessed || q.rate === null;
    return profileReportCell(esc(q.label.replace('Barangay Assembly', 'BA')) + ' household quorum', off ? '—' : pctText(q.rate),
      q.listed ? n(q.present) + ' of ' + n(q.listed) + ' households · ' + n(q.met) + '/' + n(q.barangays) + ' barangays ≥70%' : 'No household counts', !off && q.rate < 0.7 ? 'prep-warn' : '');
  });
  var vols = k.volunteersLoaded;
  cells.push(profileReportCell('Volunteer inclusion', vols && k.inclusion.total ? pctText(k.inclusion.rate) : '—',
    vols ? n(k.inclusion.total) + ' volunteers · ' + n(k.inclusion.women) + ' women' : 'Volunteer List not imported', vols && k.inclusion.total && k.inclusion.rate < 0.5 ? 'prep-warn' : ''));
  cells.push(profileReportCell('BResT formation', vols ? pctText(k.brest.rate) : '—',
    vols ? n(k.brest.encoded) + ' of ' + n(k.brest.total) + ' compliant' : 'Volunteer List not imported', vols && k.brest.total && k.brest.rate < 1 ? 'prep-warn' : ''));
  var mrestTone = !vols || !k.mrest || k.mrest.status === 'complete' ? '' : k.mrest.status === 'incomplete' ? 'prep-warn' : 'prep-neg';
  cells.push(profileReportCell('MResT', esc(profileMrestLabel(k)), k.mrest && k.mrest.status === 'incomplete' ? 'Missing: ' + esc(k.mrest.gaps.join('; ')) : '', 'prep-text ' + mrestTone));
  return '<section class="prep-strip">' + cells.join('') + '</section>';
}
// Report Activity & MOV checklist in the on-screen orientation: each activity's Encoding and With attendees
// checks, then its MOV forms, as rows; barangays as columns. Barangays are split into blocks so a large
// municipality still fits the A4 landscape width. Without a MOV import only the two activity checks print.
var PROFILE_REPORT_COLUMNS = 30;
function profileReportChecklist(model, perBlock) {
  var per = perBlock || PROFILE_REPORT_COLUMNS;
  var data = profileMapData(model, true), lines = data.lines.slice().sort(function (x, y) { return x.name.localeCompare(y.name); });
  var movs = !!model.movImported, hasMovs = movs && data.acts.some(function (a) { return a.requirements.length; });
  function groupOf(l, a) { return l.groups.filter(function (x) { return x.act === a; })[0]; }
  function mark(g, j) {
    if (!g.row) return '<td class="prep-void"></td>';
    var css = profileReqCss(g.cells[j].status);
    return '<td class="prep-' + css + '">' + PROFILE_GLYPH[css] + '</td>';
  }
  // The same Encoding / With attendees marks and totals as the on-screen checklist (profileCheck, profileCheckTotal).
  function checkRows(a, cols, all) {
    return PROFILE_CHECKS.map(function (check) {
      var cells = cols.map(function (l) {
        var g = groupOf(l, a), r = g && g.row, item = profileCheck(model, r, check[0]);
        return '<td class="prep-' + item.css + (r && !r.expected && !r.appraisal ? ' prep-outside' : '') + '" title="' + attr(l.name + ' · ' + check[1] + ': ' + item.label) + '">' + esc(item.text) + '</td>';
      }).join('');
      var total = profileCheckTotal(model, all.map(function (l) { var g = groupOf(l, a); return g && g.row; }), check[0]);
      return '<tr class="prep-checkrow' + (check[0] === 'attendees' && !PROFILE_CV_GROUPS[a.code] ? ' prep-checklast' : '') + '"><th class="prep-formcol">' + check[1] + '</th>' + cells + '<td class="prep-sum">' + esc(total) + '</td></tr>';
    }).join('') + cvRows(a, cols, all);
  }
  // The volunteer teams the activity forms (MResT; BResT and SFMSC; CSPMC & committees), as on screen (profileCvRows).
  function cvRows(a, cols, all) {
    var groups = PROFILE_CV_GROUPS[a.code]; if (!groups) return '';
    var out = profileCvOutput(model, a.code);
    function state(l, g) { var gr = groupOf(l, a); return profileCvCellState(out, g, l, gr && gr.row); }
    return groups.map(function (g, gi) {
      var cells = cols.map(function (l) { var s = state(l, g); return '<td class="prep-' + s.css + '" title="' + attr(l.name + ' · ' + g.label + ': ' + s.label) + '">' + esc(s.text) + '</td>'; }).join('');
      var v = 0, t = 0; all.forEach(function (l) { var s = state(l, g); if (s.x) { v += s.x.v; t += s.x.t; } });
      return '<tr class="prep-checkrow' + (gi === groups.length - 1 ? ' prep-checklast' : '') + '"><th class="prep-formcol">' + esc(g.label) + '</th>' + cells + '<td class="prep-sum">' + (out.assessed ? v + '/' + t : 'Not assessed') + '</td></tr>';
    }).join('');
  }
  function table(acts, cols, all, label) {
    var head = '<tr><th class="prep-formcol">' + label + '</th>' + cols.map(function (l) { return '<th class="prep-bcol"><span class="prep-vert">' + esc(l.name) + '</span></th>'; }).join('') + '<th class="prep-sum">Total</th></tr>';
    var body = acts.map(function (a) {
      var ready = 0, total = 0;
      all.forEach(function (l) { var g = groupOf(l, a); if (g && g.row) { total++; if (g.state && g.state.css === 'ok') ready++; } });
      var status = a.requirements.length && movs ? ' <span class="prep-group-stat">' + ready + ' of ' + total + ' MOV-ready</span>' : '';
      return '<tr class="prep-group"><th colspan="' + (cols.length + 2) + '">' + esc(a.appraisal ? 'Follow-up' : 'Seq ' + a.seq) + ' · ' + esc(a.label) + status + '</th></tr>' +
        checkRows(a, cols, all) +
        (movs ? a.requirements : []).map(function (def, j) {
          var submitted = 0, applicable = 0;
          all.forEach(function (l) {
            var g = groupOf(l, a);
            if (!g || !g.row) return;
            var st = g.cells[j].status; if (st !== 'Not applicable') { applicable++; if (st === 'Submitted') submitted++; }
          });
          return '<tr class="prep-movrow"><th class="prep-formcol">' + esc(def.name) + '</th>' + cols.map(function (l) { return mark(groupOf(l, a), j); }).join('') + '<td class="prep-sum">' + submitted + '/' + applicable + '</td></tr>';
        }).join('');
    }).join('');
    return '<table class="prep-table prep-check prep-flip' + (cols.length < 4 ? ' prep-narrow' : '') + '"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
  }
  var label = hasMovs ? 'Sequence · check / MOV form' : 'Sequence · check';
  var blocks = [];
  for (var k = 0; k < lines.length; k += per) blocks.push(lines.slice(k, k + per));
  var html = '<section class="prep-section prep-checklist-sec"><h2>' + (hasMovs ? 'Activity &amp; MOV checklist · encoding, attendance, volunteer teams and each MOV form by barangay' : 'Activity checklist · encoding and attendance by barangay') + '</h2>';
  if (data.brgyActs.length) html += blocks.map(function (cols, b) {
    return (blocks.length > 1 ? '<p class="prep-block">Barangays ' + (b * per + 1) + '–' + (b * per + cols.length) + ' of ' + lines.length + ' (Total counts all barangays)</p>' : '') + table(data.brgyActs, cols, lines, label);
  }).join('');
  if (data.muniActs.length) html += '<h2 class="prep-sub">Municipal activities' + (hasMovs ? ' &amp; MOVs' : '') + '</h2>' + table(data.muniActs, [data.muni], [data.muni], label);
  return html + '<p class="prep-legend"><b>Key —</b> Encoding, With attendees and volunteer teams (MResT, BResT, SFMSC, CSPMC &amp; committees encoded): <i class="prep-key prep-ok">✓</i> yes · <i class="prep-key prep-pending">○</i> no · <i class="prep-key prep-none">—</i> not assessed or not encoded · <i class="prep-key prep-na">N/A</i> not an attendance activity; totals count the barangays each activity expects (dashed: outside the target).' +
    (hasMovs ? ' MOV forms: <i class="prep-key prep-ok">✓</i> submitted · <i class="prep-key prep-due">✗</i> lacking and due · <i class="prep-key prep-pending">○</i> not yet due · <i class="prep-key prep-na">–</i> not applicable.' : '') + '</p></section>';
}
function profileReportHtml(model, settings) {
  var stages = profilePrintStages(settings && settings.stages), layout = (settings && settings.layout) || 'full';
  var multi = stages.length > 1, stage = stages[0], stageLabel = profilePrintStageLabel(stages);
  var tracker = model.trackerImported, movs = false, allActs = [], seqGroups = [], b = { attendance: null, movDue: null };
  stages.forEach(function (st) {
    profileWithStage(st, function () {
      var stActs = profileStageActivities(model, st), stSeq = profileSequenceActivities(model);
      var stMov = model.movImported && movStageAssessed(st);
      if (stMov) movs = true;
      allActs = allActs.concat(stActs);
      seqGroups.push({ stage: st, acts: stActs, seq: stSeq, movs: stMov, mix: profileMixSum(stActs.map(function (a) { return profileMix(model, a); })) });
      var sb = profileBacklogs(model);
      if (sb.attendance !== null) b.attendance = (b.attendance || 0) + sb.attendance;
      if (sb.movDue !== null) b.movDue = (b.movDue || 0) + sb.movDue;
    });
  });
  var totals = activityProgressSum(allActs.map(function (a) { return a.tally; })), mix = profileMixSum(seqGroups.map(function (g) { return g.mix; }));
  function frac(v, t, ok) { return ok ? n(v || 0) + '/' + n(t || 0) : '—'; }
  function dueCell(v, ok) {
    if (!ok) return '<td class="prep-num prep-muted">—</td>';
    return v > 0 ? '<td class="prep-num prep-neg">' + n(v) + '</td>' : '<td class="prep-num prep-muted">0</td>';
  }
  function dueStat(label, v, unit) {
    return profileReportCell(label, v === null ? '—' : n(v), v === null ? 'Not assessed' : v ? unit : 'no backlog', v > 0 ? 'prep-neg' : '');
  }
  function src(label, loaded) {
    return '<p' + (loaded ? '' : ' class="prep-muted"') + '>' + label + ' · ' + (loaded ? 'imported' : 'not imported') + '</p>';
  }
  var activityRows = seqGroups.map(function (g) {
    var divider = multi ? '<tr class="prep-group"><th colspan="10">Stage ' + g.stage + ' · ' + esc(PROFILE_STAGE_NAMES[g.stage] || '') + ' (' + (tracker ? profilePct(g.mix.complete, g.mix.total) + ' complete' : 'not assessed') + ')</th></tr>' : '';
    return divider + g.seq.map(function (a) {
      var m = profileMix(model, a), t = a.tally;
      if (a.appraisal) {
        var gs = profileGroupState(model, a.rows[0]);
        return '<tr class="prep-appraisal-row"><td class="prep-seq">Follow-up</td><td class="prep-act-name">' + esc(a.label) + '</td><td>Municipal</td><td class="prep-num prep-muted">—</td><td class="prep-num prep-muted">—</td><td class="prep-num prep-muted">—</td><td class="prep-num">' + esc(gs ? gs.text || gs.label : '—') + '</td><td class="prep-bar prep-muted">' + esc(gs ? gs.label : '—') + '</td><td class="prep-num prep-muted">—</td>' + dueCell(profileMovDue(a), g.movs && tracker) + '</tr>';
      }
      return '<tr><td class="prep-seq">' + esc(a.seq) + '</td><td class="prep-act-name">' + esc(a.label) + '</td><td>' + esc(a.level) + '</td><td class="prep-num">' + n(t.expected) + '</td><td class="prep-num">' + frac(t.encoded, t.expected, tracker) + '</td><td class="prep-num">' + frac(t.complete, t.expected, tracker) + '</td><td class="prep-num">' + frac(t.movsReady, t.expected, g.movs) + '</td>' +
        '<td class="prep-bar"><div class="prep-bar-wrap">' + profileStack(m, { tracker: tracker, size: 'sm' }) + '<span class="prep-bar-pct">' + (tracker ? profilePct(m.complete, m.total) : '—') + '</span></div></td>' + dueCell(t.backlog, tracker) + dueCell(profileMovDue(a), g.movs && tracker) + '</tr>';
    }).join('');
  }).join('');
  var checklist = '';
  if (layout !== 'summary' && (tracker || movs)) {
    checklist = stages.map(function (st) {
      return profileWithStage(st, function () {
        var html = profileReportChecklist(model, profileReportColumns(settings));
        return multi ? html.replace('<h2>', '<h2>Stage ' + st + ' · ') : html;
      });
    }).join('');
  }
  var follow = model.barangays.slice().sort(function (x, y) { return x.barangay.localeCompare(y.barangay); }).map(function (p) {
    var pk = profileKey(p), attDue = [], movDue = [], cvGaps = [], low = [];
    stages.forEach(function (st) {
      profileWithStage(st, function () {
        var bm = profileBarangayModel(model, pk), stMov = model.movImported && movStageAssessed(st);
        if (tracker && bm.attendanceDue.length) bm.attendanceDue.forEach(function (r) { attDue.push(esc(model.byCode[r.code].label)); });
        if (tracker && stMov && bm.movDue.length) bm.movDue.forEach(function (r) { movDue.push(esc(model.byCode[r.code].label)); });
        bm.items.forEach(function (i) {
          var out = i.row ? profileActivityCv(model, i.act) : null, miss = out ? profileRowCvMissing(out, i.act, i.row) : [];
          if (miss.length) cvGaps.push(esc(i.act.label) + ' (' + esc(miss.map(function (t) { return t.body; }).join(', ')) + ')');
          if (tracker && i.row && i.row.hh && i.row.hh.status === 'below') low.push(esc(i.act.label) + ' (' + pctText(i.row.hh.rate) + ')');
        });
      });
    });
    var parts = [];
    if (attDue.length) parts.push('<b class="prep-neg">Attendance due:</b> ' + attDue.join(', '));
    if (movDue.length) parts.push('<b class="prep-neg">MOV due:</b> ' + movDue.join(', '));
    if (cvGaps.length) parts.push('<b class="prep-warn">Volunteer teams not encoded:</b> ' + cvGaps.join(', '));
    if (low.length) parts.push('<b class="prep-warn">Quorum &lt;70%:</b> ' + low.join(', '));
    return parts.length ? '<li><strong>' + esc(p.barangay) + '</strong> — ' + parts.join('; ') + '</li>' : '';
  }).join('');
  var stamp = model.published && typeof pubOfficialStamp === 'function' ? pubOfficialStamp(model.key) : null;
  var pullStr = typeof pubPullDate === 'function' ? pubPullDate(model.key) : (prefs().evalDate || today());
  var metaBits = [
    model.barangays.length + ' monitored barangays',
    model.batch ? esc(/^batch/i.test(model.batch) ? model.batch : 'Batch ' + model.batch) : '',
    model.focalArea ? 'Focal area: ' + esc(model.focalArea) : '',
    layout === 'summary' ? 'Summary only' : '',
    'Pull date ' + esc(pullStr),
    'Printed ' + esc(today())
  ].filter(Boolean).join(' · ');
  var stageStrip = multi ? '<section class="prep-strip">' + seqGroups.map(function (g) {
    return profileReportCell('Stage ' + g.stage + ' complete', tracker ? profilePct(g.mix.complete, g.mix.total) : '—',
      tracker ? n(g.mix.complete) + ' of ' + n(g.mix.total) + ' · ' + esc(PROFILE_STAGE_NAMES[g.stage] || '') : 'Not assessed');
  }).join('') + '</section>' : '';
  var volsLoaded = typeof pubHas === 'function' ? pubHas('volunteers') : !!LOADED.volunteers;
  return '<article class="prep">' +
    '<header class="prep-head">' +
      '<div>' +
        '<p class="prep-eyebrow">' + (stamp ? '<span class="prep-official-flag">' + esc(stamp.badge) + '</span> ' : '') + 'PCRP · KALAHI-CIDSS · ' + esc(stageLabel) + ' monitoring report</p>' +
        '<h1>' + esc(model.municipality) + ', ' + esc(model.province) + '</h1>' +
        '<p class="prep-meta">' + metaBits + '</p>' +
      '</div>' +
      '<div class="prep-sources">' + (stamp ? stamp.sourcesHtml : src('Activity Tracker', tracker) + src('MOV attachments', model.movImported) + src('Volunteer List', volsLoaded)) + '</div>' +
    '</header>' +
    '<div class="prep-progress">' + profileStack(mix, { tracker: tracker, legend: true }) + '</div>' +
    '<section class="prep-strip">' +
      profileReportCell('Complete', tracker ? profilePct(mix.complete, mix.total) : '—', tracker ? n(mix.complete) + ' of ' + n(mix.total) : 'Not assessed') +
      profileReportCell('Encoded', frac(totals.encoded, totals.expected, tracker), 'activities') +
      profileReportCell('With attendees', frac(totals.complete, totals.expected, tracker), 'activities') +
      profileReportCell('MOVs submitted', frac(totals.movSubmitted, totals.movRequired, movs), 'forms') +
      profileReportCell('MOVs ready', frac(totals.movsReady, totals.expected, movs), 'activities') +
      dueStat('Attendance due', b.attendance, 'backlog items') +
      dueStat('MOV due', b.movDue, 'lacking forms') +
    '</section>' +
    stageStrip +
    profileWithStage(stage, function () { return profileReportKpis(model); }) +
    '<section class="prep-section"><h2>Activities in sequence</h2>' +
      '<table class="prep-table prep-seq-table"><thead><tr><th class="prep-seq">Seq</th><th>Activity</th><th>Level</th><th class="prep-num">Target</th><th class="prep-num">Encoded</th><th class="prep-num">With attendees</th><th class="prep-num">MOVs ready</th><th>Complete</th><th class="prep-num">Attendance due</th><th class="prep-num">MOV due</th></tr></thead><tbody>' + activityRows + '</tbody></table>' +
    '</section>' +
    checklist +
    '<section class="prep-section prep-follow-sec"><h2>Barangays needing follow-up</h2>' + (follow ? '<ul class="prep-follow">' + follow + '</ul>' : '<p>No attendance, MOV, volunteer-team, or quorum follow-up is due.</p>') + '</section>' +
    '<footer class="prep-foot"><span>Reported attendance totals include repeated source records and are not unique-person totals. MOV submission records establish attachment presence; document contents and signatures remain unverified.</span><span class="prep-foot-id">PCRP Monitoring Report · ' + esc(model.municipality) + ' · ' + esc(stageLabel) + '</span></footer>' +
  '</article>';
}
// Print preview: the report on paper-sized sheets, with paper, orientation, margins and scale chosen before
// printing. The choices are saved and reach the printed page through a generated @page rule.
var PROFILE_PAPERS = {
  a4: { label: 'A4 (210 × 297 mm)', w: 210, h: 297 },
  letter: { label: 'Letter (8.5 × 11 in)', w: 215.9, h: 279.4 },
  long: { label: 'Long (8.5 × 13 in)', w: 215.9, h: 330.2 },
  legal: { label: 'Legal (8.5 × 14 in)', w: 215.9, h: 355.6 }
};
var PROFILE_MARGINS = { normal: { label: 'Normal', mm: [10, 11, 13, 11] }, narrow: { label: 'Narrow', mm: [6, 6, 10, 6] }, wide: { label: 'Wide', mm: [16, 16, 18, 16] } };
var PROFILE_SCALES = [70, 80, 90, 100, 110, 120];
var PROFILE_PREVIEW = null;   // { doc, settings, opener, onKey, onResize } while the preview is open
// A printable document: { label, render(settings) → article HTML, prefKey (saved settings), orient (default) }.
// Each document keeps its own saved paper settings; the municipality report is the default.
function profilePrintSettings(doc) {
  var d = doc || {}, s = prefs()[d.prefKey || 'profilePrint'] || {}, orient = d.orient || 'landscape';
  var out = {
    paper: PROFILE_PAPERS.hasOwnProperty(s.paper) ? s.paper : 'a4',
    orient: s.orient === 'portrait' || s.orient === 'landscape' ? s.orient : orient,
    margin: PROFILE_MARGINS.hasOwnProperty(s.margin) ? s.margin : 'normal',
    scale: PROFILE_SCALES.indexOf(Number(s.scale)) !== -1 ? Number(s.scale) : 100
  };
  if (d.extras) d.extras.forEach(function (ex) {
    var ok = ex.options.some(function (o) { return o[0] === s[ex.key]; });
    out[ex.key] = ok ? s[ex.key] : ex.fallback;
  });
  return out;
}
function profileSavePrintSettings(s, doc) {
  var p = prefs(), save = { paper: s.paper, orient: s.orient, margin: s.margin, scale: s.scale };
  if (doc && doc.extras) doc.extras.forEach(function (ex) { save[ex.key] = s[ex.key]; });
  p[(doc && doc.prefKey) || 'profilePrint'] = save;
  savePrefs(p);
}
/** Page and printable-area size in mm; margins run top, right, bottom, left. */
function profilePrintGeometry(s) {
  var paper = PROFILE_PAPERS[s.paper], land = s.orient === 'landscape', m = PROFILE_MARGINS[s.margin].mm;
  var w = land ? paper.h : paper.w, h = land ? paper.w : paper.h;
  return { w: w, h: h, margin: m, contentW: w - m[1] - m[3], contentH: h - m[0] - m[2] };
}
/** Barangay columns per checklist block that fit the printable width: 5.4 mm each beside the form and total columns. */
function profileReportColumns(settings) {
  var s = settings || profilePrintSettings(), fit = Math.floor((profilePrintGeometry(s).contentW * 100 / s.scale - 70) / 5.4);
  return Math.max(1, Math.min(PROFILE_REPORT_COLUMNS, Math.max(5, fit)));
}
function profilePageCss(s) {
  var g = profilePrintGeometry(s), mm = function (v) { return v + 'mm'; };
  return '@page profile-report { size:' + mm(g.w) + ' ' + mm(g.h) + '; margin:' + g.margin.map(mm).join(' ') + '; }' +
    '@media print { html.profile-printing #profile-print { zoom:' + (s.scale / 100) + '; } }';
}
function profilePrintReport() {
  var model = profileValidate(); if (!model) return;
  profileClosePanel(true);
  var stage = PROFILE_STATE.stage;
  profileOpenPreview({
    label: function (s) { return model.municipality + ', ' + model.province + ' · ' + profilePrintStageLabel(profilePrintStages(s && s.stages)); },
    extras: profilePrintStageExtras(stage, false),
    render: function (s) { return profileReportHtml(model, s); },
    title: function (s) { return 'PCRP Monitoring Report - ' + model.municipality + ', ' + model.province + ' - ' + profilePrintStageLabel(profilePrintStages(s && s.stages)) + ' - ' + (typeof pubPullDate === 'function' ? pubPullDate(model.key) : (prefs().evalDate || today())); },
    summary: function (s) { return profileEmailSummary(model, stage, s); }
  });
}
/** The headline figures for the email message: progress, backlogs and household participation. */
function profileEmailSummary(model, stage, settings) {
  if (!model.trackerImported) return ['Activity Tracker not imported: progress is not assessed.'];
  var stages = settings && settings.stages ? profilePrintStages(settings.stages) : [stage];
  var lines = [];
  stages.forEach(function (st) {
    profileWithStage(st, function () {
      var acts = profileStageActivities(model, st), mix = profileMixSum(acts.map(function (a) { return profileMix(model, a); })), b = profileBacklogs(model);
      lines.push('- Stage ' + st + ' activities complete: ' + profilePct(mix.complete, mix.total) + ' (' + n(mix.complete) + ' of ' + n(mix.total) + ')');
      if (stages.length === 1) {
        if (b.attendance !== null) lines.push('- Attendance due: ' + n(b.attendance));
        if (b.movDue !== null) lines.push('- MOV due: ' + n(b.movDue));
      }
      profileKpis(model, st).quorums.forEach(function (q) {
        lines.push('- ' + q.label + ' household participation: ' + (q.rate === null ? 'no household counts' : pctText(q.rate) + ' (' + n(q.present) + ' of ' + n(q.listed) + ' households)'));
      });
    });
  });
  return lines;
}
// Email: browsers cannot attach a file to an email, so the report is saved as a PDF first (the print dialog,
// with the file already named), then the email opens with the subject and message filled in.
function profileFileName(title) { return String(title || 'PCRP report').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 150); }
function profileEmailParts(doc, settings) {
  var s = settings || (PROFILE_PREVIEW && PROFILE_PREVIEW.settings) || null;
  var title = profileFileName(profileDocText(doc.title, s) || profileDocText(doc.label, s)), lines = doc.summary ? doc.summary(s) : [];
  var body = 'Good day,\n\nPlease find attached the ' + title + '.' + (lines.length ? '\n\n' + lines.join('\n') : '') +
    '\n\nPull date: ' + (typeof pubPullDate === 'function' ? pubPullDate('') : (prefs().evalDate || today())) + (typeof isPublishedMode === 'function' && isPublishedMode() ? '. Source: Caraga PCRP Published Official Monitoring Database.' : '. Prepared with the PCRP Monitor.') + '\n\nThank you.';
  return { subject: title, body: body, file: title + '.pdf',
    mailto: 'mailto:?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body),
    gmail: 'https://mail.google.com/mail/?view=cm&fs=1&su=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body) };
}
function profileShowEmail(doc, settings) {
  var host = $('profile-preview'), box = host && host.querySelector('.ppv-mail'); if (!box) return;
  var e = profileEmailParts(doc, settings);
  box.hidden = false;
  box.innerHTML = '<p><b>1.</b> In the print dialog, set the destination to <b>Save as PDF</b> and save “' + esc(e.file) + '”. <b>2.</b> Open your email and attach that file; the subject and message are filled in.</p>' +
    '<div class="ppv-mail-actions"><a class="btn primary btn-sm" href="' + attr(e.mailto) + '">Open email app</a>' +
    '<a class="btn ghost btn-sm" href="' + attr(e.gmail) + '" target="_blank" rel="noopener">Open Gmail</a>' +
    '<button type="button" class="btn ghost btn-sm" data-ppv-act="copy">Copy message</button>' +
    '<button type="button" class="btn ghost btn-sm" data-ppv-act="save">Save PDF again</button></div>';
}
function profileOpenPreview(doc) {
  profileClosePreview();
  var s = profilePrintSettings(doc), host = document.createElement('div');
  function select(key, label, options) {
    return '<label class="field"><span>' + label + '</span><select data-ppv="' + key + '">' + options.map(function (o) {
      return '<option value="' + attr(o[0]) + '"' + (String(s[key]) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
    }).join('') + '</select></label>';
  }
  function choices(table) { return Object.keys(table).map(function (k) { return [k, table[k].label]; }); }
  var extraControls = (doc.extras || []).map(function (ex) { return select(ex.key, ex.label, ex.options); }).join('');
  host.id = 'profile-preview'; host.className = 'ppv';
  host.setAttribute('role', 'dialog'); host.setAttribute('aria-modal', 'true'); host.setAttribute('aria-label', 'Print preview');
  host.innerHTML = '<div class="ppv-bar">' +
      '<div class="ppv-title"><strong>Print preview</strong><span>' + esc(profileDocText(doc.label, s)) + '</span></div>' +
      '<div class="ppv-controls">' +
        extraControls +
        select('paper', 'Paper', choices(PROFILE_PAPERS)) +
        select('orient', 'Orientation', [['landscape', 'Landscape'], ['portrait', 'Portrait']]) +
        select('margin', 'Margins', choices(PROFILE_MARGINS)) +
        select('scale', 'Scale', PROFILE_SCALES.map(function (v) { return [v, v + '%']; })) +
      '</div>' +
      '<div class="ppv-actions"><button type="button" class="btn ghost" data-ppv-act="close">Close</button><button type="button" class="btn ghost" data-ppv-act="email" title="Save as PDF, then email it">Email</button><button type="button" class="btn ghost" data-ppv-act="image" title="Save the report as PNG pictures to send on Messenger, Viber or any chat">Image</button><button type="button" class="btn primary" data-ppv-act="print">Print</button></div>' +
    '</div>' +
    '<p class="ppv-note" aria-live="polite"></p>' +
    '<div class="ppv-mail" role="region" aria-label="Email this report" aria-live="polite" hidden></div>' +
    '<div class="ppv-stage"><div class="ppv-sheets"></div></div>';
  document.body.appendChild(host);
  PROFILE_PREVIEW = { doc: doc, settings: s, opener: document.activeElement };
  host.addEventListener('change', function (e) {
    var key = e.target.getAttribute('data-ppv'); if (!key) return;
    s[key] = key === 'scale' ? Number(e.target.value) : e.target.value;
    profileSavePrintSettings(s, doc); profileRenderPreview();
  });
  host.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ppv-act]'); if (!b) return;
    var act = b.getAttribute('data-ppv-act');
    if (act === 'print' || act === 'save') profilePrintNow(doc, s);
    // The steps show first, then the print dialog opens over them; they stay for after the PDF is saved.
    else if (act === 'email') { profileShowEmail(doc, s); setTimeout(function () { profilePrintNow(doc, s); }, 120); }
    else if (act === 'image') profileSaveImages(doc, s);
    else if (act === 'copy') {
      var m = profileEmailParts(doc, s), text = 'Subject: ' + m.subject + '\n\n' + m.body;
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { toast('Email subject and message copied.'); }, function () { toast('Could not copy; select the text in your email instead.'); });
    }
    else profileClosePreview();
  });
  // Esc closes; Tab stays inside the preview.
  PROFILE_PREVIEW.onKey = function (e) {
    if (e.key === 'Escape') { e.preventDefault(); profileClosePreview(); return; }
    if (e.key !== 'Tab') return;
    var items = host.querySelectorAll('select, button, a[href]'), first = items[0], last = items[items.length - 1];
    if (!host.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  PROFILE_PREVIEW.onResize = profileFitPreview;
  document.addEventListener('keydown', PROFILE_PREVIEW.onKey);
  window.addEventListener('resize', PROFILE_PREVIEW.onResize);
  document.documentElement.classList.add('ppv-open');
  profileRenderPreview();
  host.querySelector('[data-ppv-act="print"]').focus();
}
// Sheets at real paper size. As in print, the checklist starts a new sheet; the blue rules inside a sheet mark
// where each page would end (approximate: the browser makes the final page breaks).
function profileRenderPreview() {
  var p = PROFILE_PREVIEW, host = $('profile-preview'); if (!p || !host) return;
  var s = p.settings, g = profilePrintGeometry(s), groups = profileSheetGroups(p.doc.render(s));
  var lbl = host.querySelector('.ppv-title span');
  if (lbl) lbl.textContent = profileDocText(p.doc.label, s);
  reportImageClose();   // images made before a settings change no longer match the preview
  var sheets = host.querySelector('.ppv-sheets'); sheets.innerHTML = '';
  groups.forEach(function (els) {
    var sheet = document.createElement('div'), body = document.createElement('article');
    sheet.className = 'ppv-sheet';
    sheet.style.width = g.w + 'mm'; sheet.style.minHeight = g.h + 'mm';
    sheet.style.padding = g.margin.map(function (v) { return v + 'mm'; }).join(' ');
    sheet.style.setProperty('--ppv-page', g.contentH + 'mm');
    body.className = 'prep'; body.style.zoom = s.scale / 100;
    els.forEach(function (el) { body.appendChild(el); });
    sheet.appendChild(body); sheets.appendChild(sheet);
  });
  profileFitPreview();
  var pages = 0;
  Array.prototype.forEach.call(sheets.children, function (sheet) {
    var width = sheet.getBoundingClientRect().width, height = sheet.firstChild.getBoundingClientRect().height;
    pages += width ? Math.max(1, Math.ceil(height / (width * g.contentH / g.w) - 0.01)) : 1;
  });
  host.querySelector('.ppv-note').textContent = 'About ' + pages + ' page' + (pages === 1 ? '' : 's') + ' on ' + PROFILE_PAPERS[s.paper].label + ', ' + s.orient +
    '. Blue lines mark approximate page ends; page numbers print in the footer.';
}
function profileFitPreview() {
  var p = PROFILE_PREVIEW, host = $('profile-preview'); if (!p || !host) return;
  var stage = host.querySelector('.ppv-stage'), sheetPx = profilePrintGeometry(p.settings).w * 96 / 25.4;
  host.querySelector('.ppv-sheets').style.zoom = Math.min(1, Math.max(0.3, (stage.clientWidth - 48) / sheetPx));
}
function profileClosePreview() {
  var p = PROFILE_PREVIEW, host = $('profile-preview');
  reportImageClose();
  if (host) host.remove();
  document.documentElement.classList.remove('ppv-open');
  if (!p) return;
  document.removeEventListener('keydown', p.onKey);
  window.removeEventListener('resize', p.onResize);
  PROFILE_PREVIEW = null;
  if (p.opener && p.opener.focus && document.contains(p.opener)) p.opener.focus();
}
function profilePrintNow(doc, settings) {
  var host = $('profile-print'), page = $('profile-print-page');
  if (!host) { host = document.createElement('div'); host.id = 'profile-print'; document.body.appendChild(host); }
  if (!page) { page = document.createElement('style'); page.id = 'profile-print-page'; document.head.appendChild(page); }
  host.innerHTML = doc.render(settings);
  page.textContent = profilePageCss(settings);
  // The page title becomes the suggested PDF file name.
  var root = document.documentElement, title = document.title;
  var done = function () { root.classList.remove('profile-printing'); document.title = title; window.removeEventListener('afterprint', done); };
  root.classList.add('profile-printing'); window.addEventListener('afterprint', done);
  var docTitle = profileDocText(doc.title, settings);
  if (docTitle) document.title = profileFileName(docTitle);
  window.print();
}
/** The report split into sheets, as in print: the checklist starts a new sheet. */
function profileSheetGroups(html) {
  var wrap = document.createElement('div'), groups = [[]];
  wrap.innerHTML = html;
  Array.prototype.slice.call(wrap.firstChild ? wrap.firstChild.children : []).forEach(function (el) {
    if (el.classList.contains('prep-checklist-sec') && groups[groups.length - 1].length) groups.push([]);
    groups[groups.length - 1].push(el);
  });
  return groups;
}
function profileSaveImages(doc, s) {
  var title = profileDocText(doc.title, s) || profileDocText(doc.label, s) || 'PCRP report';
  reportImageDialog(title, function () {
    return reportImages({ title: title, geom: profilePrintGeometry(s), zoom: s.scale / 100, sheetClass: 'ppv-sheet', articleClass: 'prep',
      sheets: profileSheetGroups(doc.render(s)) });
  });
}

// ===================================================================
// Reports as pictures (PNG), one per page, for Messenger, Viber and other chats that take images but not PDFs.
// The browser draws the report itself: the sheet, with the app's styles, goes into an SVG <foreignObject>, which
// is painted on a canvas. No library and no upload; the report's fonts are embedded when the computer is online,
// otherwise the system fonts stand in.
// ===================================================================
var REPORT_IMG_RATIO = 2;          // pixels per CSS pixel: sharp on phones without huge files
var REPORT_IMG_MM = 96 / 25.4;     // CSS pixels per millimetre
var REPORT_IMG_FONTS = null;       // promise of the embedded @font-face rules, once fetched
var REPORT_IMG = null;             // the open image dialog: { urls, onKey, opener }
// Places a page may end: after a table row, a list item, a paragraph or a block, so no line is cut in half.
var REPORT_IMG_CUTS = 'tr, li, p, h1, h2, h3, h4, header, footer, figure, table, section, article > *, section > *, .prep-strip > *, .sfm-doc > *';

/** Page-high slices of a sheet [start, end] in pixels, each ending at the lowest cut that fits on the page.
 * A cut in the top 30% of a page is ignored (a block taller than a page is cut at the page end instead). */
function reportImageSlices(total, pageH, cuts) {
  var sorted = (cuts || []).filter(function (c) { return c > 0 && c < total; }).sort(function (a, b) { return a - b; });
  var out = [], start = 0;
  if (!(total > 0) || !(pageH > 0)) return [[0, Math.max(1, total || 0)]];
  while (total - start > 1) {
    var limit = start + pageH, end = limit;
    if (limit >= total - 1) end = total;
    else for (var i = sorted.length - 1; i >= 0; i--) {
      if (sorted[i] <= limit + 0.5) { if (sorted[i] > start + pageH * 0.3) end = sorted[i]; break; }
    }
    out.push([start, end]);
    start = end;
  }
  return out;
}
/** "PCRP report - p2 of 3.png" */
function reportImageName(title, i, count) {
  return profileFileName(title) + (count > 1 ? ' - p' + (i + 1) + ' of ' + count : '') + '.png';
}
/** A selector without hover, focus and pseudo-element parts, to test whether its element is in the report. */
function reportImageBareSelector(sel) {
  return String(sel || '').replace(/::?(before|after|placeholder|marker|selection|first-line|first-letter|backdrop|-webkit-[\w-]+|-moz-[\w-]+|hover|focus-visible|focus-within|focus|active|visited|link|checked|disabled)\b/g, '');
}
/** The app's style rules that reach the report (rules for elements it does not hold are left out to keep each
 * picture small). Print-only rules are left out; screen rules keep their media query. */
function reportImageCss(root) {
  function keep(sel) {
    if (/(^|,)\s*(:root|html|body|\*)/.test(sel)) return true;
    try { if (root.querySelector(sel)) return true; } catch (e) { /* not a valid query: test it bare */ }
    var bare = reportImageBareSelector(sel);
    try { return !!root.querySelector(bare.trim() ? bare : '*'); } catch (e) { return false; }
  }
  function walk(rules) {
    var out = [];
    Array.prototype.forEach.call(rules, function (r) {
      if (r.type === 1) { if (keep(r.selectorText)) out.push(r.cssText); }
      else if (r.type === 5) out.push(r.cssText);
      else if (r.type === 4) {
        var media = r.media ? r.media.mediaText : '';
        if (/\bprint\b/.test(media) && !/\bscreen\b/.test(media)) return;
        var inner = walk(r.cssRules);
        if (inner.length) out.push('@media ' + media + ' {\n' + inner.join('\n') + '\n}');
      } else if (r.type === 12) {
        var sup = walk(r.cssRules);
        if (sup.length) out.push('@supports ' + r.conditionText + ' {\n' + sup.join('\n') + '\n}');
      }
    });
    return out;
  }
  var all = [];
  Array.prototype.forEach.call(document.styleSheets, function (sheet) {
    var rules;
    try { rules = sheet.cssRules; } catch (e) { return; }   // another site's stylesheet (the web fonts): embedded separately
    if (rules) all = all.concat(walk(rules));
  });
  return all.join('\n');
}
function reportImageDataUrl(blob) {
  return new Promise(function (resolve, reject) {
    var r = new FileReader();
    r.onload = function () { resolve(r.result); }; r.onerror = reject;
    r.readAsDataURL(blob);
  });
}
/** The report fonts (Inter, Figtree, JetBrains Mono; Latin letters only) as embedded @font-face rules. A picture
 * cannot load fonts from the web, so they are fetched once and written into it. Offline: '' (system fonts). */
function reportImageFonts() {
  if (REPORT_IMG_FONTS) return REPORT_IMG_FONTS;
  var link = document.querySelector('link[href*="fonts.googleapis.com/css"]');
  if (!link || !window.fetch) return Promise.resolve('');
  var job = fetch(link.href).then(function (r) { return r.ok ? r.text() : ''; }).then(function (css) {
    var faces = [], urls = {}, re = /\/\*\s*latin\s*\*\/\s*(@font-face\s*\{[^}]*\})/g, m;
    while ((m = re.exec(css))) faces.push(m[1]);
    faces.forEach(function (f) { var u = /url\(([^)]+)\)/.exec(f); if (u) urls[u[1].replace(/["']/g, '')] = ''; });
    return Promise.all(Object.keys(urls).map(function (u) {
      return fetch(u).then(function (r) { return r.blob(); }).then(reportImageDataUrl).then(function (d) { urls[u] = d; });
    })).then(function () {
      return faces.map(function (f) { return f.replace(/url\(([^)]+)\)/, function (all, u) { return 'url(' + urls[u.replace(/["']/g, '')] + ')'; }); }).join('\n');
    });
  });
  var timed = Promise.race([job, new Promise(function (resolve) { setTimeout(function () { resolve(''); }, 8000); })]).catch(function () { return ''; });
  REPORT_IMG_FONTS = timed.then(function (css) { if (!css) REPORT_IMG_FONTS = null; return css; });
  return REPORT_IMG_FONTS;
}
/** One page as a PNG: the XHTML markup inside an SVG, painted on a white canvas at REPORT_IMG_RATIO. */
function reportImagePaint(markup, w, h) {
  return new Promise(function (resolve, reject) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
      '<foreignObject x="0" y="0" width="' + w + '" height="' + h + '">' + markup + '</foreignObject></svg>';
    var img = new Image();
    img.onload = function () {
      try {
        var canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
        canvas.width = Math.round(w * REPORT_IMG_RATIO); canvas.height = Math.round(h * REPORT_IMG_RATIO);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(REPORT_IMG_RATIO, REPORT_IMG_RATIO);
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(function (blob) { if (blob) resolve(blob); else reject(new Error('the browser could not encode the picture')); }, 'image/png');
      } catch (e) { reject(e); }
    };
    img.onerror = function () { reject(new Error('the browser could not draw the report')); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}
/** Form fields keep what was typed (attributes, not properties, survive the copy). */
function reportImageFreezeFields(root) {
  Array.prototype.forEach.call(root.querySelectorAll('input, textarea, select'), function (el) {
    if (el.tagName === 'TEXTAREA') el.textContent = el.value;
    else if (el.tagName === 'SELECT') Array.prototype.forEach.call(el.options, function (o) { if (o.selected) o.setAttribute('selected', ''); else o.removeAttribute('selected'); });
    else if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked) el.setAttribute('checked', ''); else el.removeAttribute('checked'); }
    else el.setAttribute('value', el.value);
  });
}
/**
 * The pages of a report as PNG pictures.
 * opt: { title, geom: { w, h, margin: [top, right, bottom, left] } in mm, sheets: [[Element]] (each sheet starts a new
 * page), sheetClass and articleClass (the classes the preview gives the sheet and its body), zoom, bodyStyle }.
 * Resolves to [{ blob, name, width, height }] in page order.
 */
function reportImages(opt) {
  var g = opt.geom, W = Math.round(g.w * REPORT_IMG_MM), H = Math.round(g.h * REPORT_IMG_MM);
  var m = g.margin.map(function (v) { return Math.round(v * REPORT_IMG_MM); }), pageH = H - m[0] - m[2];
  var px = function (v) { return v + 'px'; };
  var host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:-40000px;top:0;width:' + W + 'px;pointer-events:none;';
  var bodies = opt.sheets.filter(function (nodes) { return nodes.length; }).map(function (nodes) {
    var sheet = document.createElement('div'), body = document.createElement('article');
    sheet.className = opt.sheetClass || '';
    sheet.style.cssText = 'box-sizing:border-box;width:' + W + 'px;padding:' + [m[0], m[1], 0, m[3]].map(px).join(' ') + ';background:#fff;box-shadow:none;';
    body.className = opt.articleClass || '';
    if (opt.bodyStyle) body.style.cssText = opt.bodyStyle;
    if (opt.zoom && opt.zoom !== 1) body.style.zoom = opt.zoom;
    nodes.forEach(function (el) { body.appendChild(el); });
    sheet.appendChild(body); host.appendChild(sheet);
    return body;
  });
  document.body.appendChild(host);
  var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  return Promise.all([reportImageFonts(), ready]).then(function (got) {
    var fonts = got[0], pages = [];
    try {
      reportImageFreezeFields(host);
      var css = fonts + '\n' + reportImageCss(host), xml = new XMLSerializer();
      bodies.forEach(function (body) {
        var box = body.getBoundingClientRect(), sheetClass = body.parentNode.className;
        var cuts = Array.prototype.map.call(body.querySelectorAll(REPORT_IMG_CUTS), function (el) { return el.getBoundingClientRect().bottom - box.top; });
        var slices = reportImageSlices(box.height, pageH, cuts), copy = body.cloneNode(true);
        slices.forEach(function (sl, i) {
          var sliceH = Math.ceil(sl[1] - sl[0]), last = i === slices.length - 1, h = last ? m[0] + sliceH + m[2] : H;
          var page = document.createElement('div'), style = document.createElement('style'), sheet = document.createElement('div');
          var clip = document.createElement('div'), shift = document.createElement('div');
          page.style.cssText = 'width:' + W + 'px;height:' + h + 'px;overflow:hidden;background:#fff;margin:0;';
          style.textContent = css;
          sheet.className = sheetClass;
          sheet.style.cssText = 'box-sizing:border-box;width:' + W + 'px;height:' + h + 'px;padding:' + [m[0], m[1], 0, m[3]].map(px).join(' ') + ';background:#fff;box-shadow:none;overflow:hidden;';
          clip.style.cssText = 'height:' + sliceH + 'px;overflow:hidden;position:relative;';
          shift.style.cssText = 'position:relative;top:' + (-Math.floor(sl[0])) + 'px;';
          shift.appendChild(copy.cloneNode(true)); clip.appendChild(shift); sheet.appendChild(clip);
          page.appendChild(style); page.appendChild(sheet);
          pages.push({ markup: xml.serializeToString(page), width: W, height: h });
        });
      });
    } finally { host.remove(); }
    // One page at a time: each picture holds the whole stylesheet, so painting them all at once would be heavy.
    var out = [];
    return pages.reduce(function (chain, p, i) {
      return chain.then(function () { return reportImagePaint(p.markup, p.width, p.height); }).then(function (blob) {
        out.push({ blob: blob, name: reportImageName(opt.title, i, pages.length), width: p.width * REPORT_IMG_RATIO, height: p.height * REPORT_IMG_RATIO });
      });
    }, Promise.resolve()).then(function () { return out; });
  }, function (err) { host.remove(); throw err; });
}

/** The image dialog: makes the pictures, then shows each page with Copy and Save, and Save all (and Share where
 * the device can share files, as on phones). make() resolves to reportImages()'s pages. */
function reportImageDialog(title, make) {
  reportImageClose();
  var box = document.createElement('div');
  box.id = 'report-images'; box.className = 'rimg';
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Save as image');
  box.innerHTML = '<div class="rimg-box">' +
      '<div class="rimg-head"><div class="rimg-title"><strong>Save as image</strong><span>' + esc(title) + '</span></div>' +
        '<button type="button" class="btn ghost btn-sm" data-rimg="close">Close</button></div>' +
      '<p class="rimg-note" aria-live="polite">Making the pictures…</p>' +
      '<div class="rimg-actions"></div>' +
      '<div class="rimg-grid"></div>' +
    '</div>';
  // Inside an open modal <dialog> (the DQA memo), or it would sit under it.
  (document.querySelector('dialog[open]') || document.body).appendChild(box);
  var state = REPORT_IMG = { urls: [], pages: [], opener: document.activeElement, title: title };
  var canCopy = !!(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem);
  box.addEventListener('click', function (e) {
    if (e.target === box) { reportImageClose(); return; }
    var b = e.target.closest('[data-rimg]'); if (!b) return;
    var act = b.getAttribute('data-rimg'), i = Number(b.getAttribute('data-i')), page = state.pages[i];
    if (act === 'close') reportImageClose();
    else if (act === 'save' && page) saveBlob(page.blob, page.name);
    else if (act === 'all') reportImageSaveAll(state.pages);
    else if (act === 'copy' && page) {
      navigator.clipboard.write([new ClipboardItem({ 'image/png': page.blob })]).then(function () {
        toast('Page ' + (i + 1) + ' copied. Paste it into the chat with Ctrl+V.');
      }, function () { toast('This browser would not copy the picture. Use Save instead.'); });
    } else if (act === 'share') {
      var files = state.pages.map(function (p) { return new File([p.blob], p.name, { type: 'image/png' }); });
      navigator.share({ files: files, title: title }).catch(function () { /* closed without sharing */ });
    }
  });
  // Esc and Tab belong to this dialog while it is open, not to the print preview under it.
  state.onKey = function (e) {
    if (e.key !== 'Escape' && e.key !== 'Tab') return;
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); reportImageClose(); return; }
    var items = box.querySelectorAll('button'), first = items[0], last = items[items.length - 1];
    if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  window.addEventListener('keydown', state.onKey, true);
  box.querySelector('[data-rimg="close"]').focus();
  Promise.resolve().then(make).then(function (pages) {
    if (REPORT_IMG !== state) return;
    state.pages = pages;
    var count = pages.length, first = pages[0] || {};
    var files = pages.map(function (p) { return new File([p.blob], p.name, { type: 'image/png' }); });
    var canShare = !!(navigator.canShare && navigator.share && files.length && navigator.canShare({ files: files }));
    box.querySelector('.rimg-note').textContent = count + (count === 1 ? ' picture' : ' pictures, one per page') + ' (PNG, ' + first.width + ' px wide). ' +
      (canCopy ? 'Copy a page and paste it into Messenger, Viber or Teams with Ctrl+V, or save the pictures and attach them.' : 'Save the pictures, then attach them in Messenger, Viber or any chat.');
    box.querySelector('.rimg-actions').innerHTML = '<button type="button" class="btn primary btn-sm" data-rimg="all">' + icon('download') + ' <span>' + (count > 1 ? 'Save all ' + count + ' pictures' : 'Save picture') + '</span></button>' +
      (canShare ? '<button type="button" class="btn ghost btn-sm" data-rimg="share">Share…</button>' : '');
    box.querySelector('.rimg-grid').innerHTML = pages.map(function (p, i) {
      var url = URL.createObjectURL(p.blob); state.urls.push(url);
      return '<figure class="rimg-page"><img src="' + attr(url) + '" alt="' + attr('Page ' + (i + 1) + ' of ' + count) + '">' +
        '<figcaption><span>Page ' + (i + 1) + ' of ' + count + '</span>' +
        (canCopy ? '<button type="button" class="btn ghost btn-sm" data-rimg="copy" data-i="' + i + '">' + icon('copy') + ' <span>Copy</span></button>' : '') +
        '<button type="button" class="btn ghost btn-sm" data-rimg="save" data-i="' + i + '">' + icon('download') + ' <span>Save</span></button></figcaption></figure>';
    }).join('');
  }).catch(function (err) {
    if (REPORT_IMG !== state) return;
    box.querySelector('.rimg-note').textContent = 'Could not make the pictures (' + (err && err.message || err) + '). Print and save as PDF instead, or try Chrome or Edge.';
  });
}
/** Saves every page; browsers may ask once whether this page may download several files. */
function reportImageSaveAll(pages) {
  pages.forEach(function (p, i) { setTimeout(function () { saveBlob(p.blob, p.name); }, i * 350); });
  if (pages.length > 1) toast('Saving ' + pages.length + ' pictures. If the browser asks, allow several downloads.');
}
function reportImageClose() {
  var state = REPORT_IMG, box = $('report-images');
  if (box) box.remove();
  if (!state) return;
  REPORT_IMG = null;
  window.removeEventListener('keydown', state.onKey, true);
  state.urls.forEach(function (u) { URL.revokeObjectURL(u); });
  if (state.opener && state.opener.focus && document.contains(state.opener)) state.opener.focus();
}
function profileRestoreScroll(body, position) {
  var step = body.querySelector('.pstepper-scroll'); if (step) step.scrollLeft = position.side;
  var grid = body.querySelector('.profile-grid-wrap'); if (grid) { grid.scrollLeft = position.left; grid.scrollTop = position.top; }
  requestAnimationFrame(function () { if (STATE.page === 'profile') window.scrollTo(0, position.page); });
}
