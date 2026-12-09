// ===================================================================
// EXPORT — the whole assessment as a multi-sheet Excel workbook.
// ===================================================================

// ---- export ------------------------------------------------------------------

function pipelineTable() {
  return [['Seq', 'Activity', 'Level', 'Field conduct', 'Target', 'With attendees', 'Zero participants', 'Not encoded', 'Encoded', 'MOVs ready', 'MOV backlog', 'Attendance backlog', '% complete']]
    .concat(scopedPipeline().map(function (p) { return [p.a.seq, p.a.label, p.a.level, p.a.field, p.expected, p.complete, p.noAttendees, p.notEncoded, p.encoded, movStageAssessed(STATE.stage) && SNAP.movs && SNAP.movs.imported ? p.movsReady : 'Not assessed', movStageAssessed(STATE.stage) && SNAP.movs && SNAP.movs.imported ? p.movBacklog : 'Not assessed', p.backlog, p.expected ? Math.round(p.complete / p.expected * 1000) / 10 : '']; }));
}
function muniTable(allStages) {
  var acts = allStages ? S.overview.activities : stageActs();
  var cvOn = S.overview.volunteers && S.overview.volunteers.imported;
  var head = ['Province', 'Municipality'];
  acts.forEach(function (a) { head.push(a.code + ' with attendees', a.code + ' target', a.code + ' zero participants', a.code + ' attendance backlog', a.code + ' encoded', a.code + ' MOVs ready', a.code + ' MOV backlog'); });
  head.push('K2 HH in barangay', 'K2 HH represented', 'K2 %');
  if (cvOn) head.push('BResT encoded', 'BResT target', 'SFMSC encoded', 'SFMSC to fix', 'SFMSC target');
  // the export compares the chosen municipality with the rest of its province
  var h = home(), exportRows = S.matrix.rows.filter(function (r) { return !h || h.region || r.province === h.province; });
  var rows = exportRows.map(function (r) {
    var line = [r.province, r.municipality];
    acts.forEach(function (a) { var c = r.cells[a.code] || {}; line.push(c.complete || 0, c.expected || 0, c.noAttendees || 0, c.backlog || 0, c.encoded || 0, movStageAssessed(a.stage) && SNAP.movs && SNAP.movs.imported ? c.movsReady || 0 : 'Not assessed', movStageAssessed(a.stage) && SNAP.movs && SNAP.movs.imported ? c.movBacklog || 0 : 'Not assessed'); });
    var h = r.households || {};
    line.push(h.listed || 0, h.present || 0, h.listed ? Math.round(h.present / h.listed * 1000) / 10 : '');
    if (cvOn) { var v = r.volunteers || {}, B = v.BREST || {}, F = v.SFMSC || {}; line.push(B.encoded || 0, B.expected || 0, F.encoded || 0, F.needsFix || 0, F.expected || 0); }
    return line;
  });
  return [head].concat(rows);
}
function brgyTable(rows, allStages) {
  var acts = allStages ? S.overview.activities : stageActs();
  var cvOn = S.overview.volunteers && S.overview.volunteers.imported;
  var head = ['Province', 'Municipality', 'Barangay', 'PSGC'].concat(acts.map(function (a) { return a.code + ' (Seq ' + a.seq + ')'; }))
    .concat(acts.reduce(function (out, a) { return out.concat([a.code + ' encoded', a.code + ' with attendees', a.code + ' MOVs ready', a.code + ' MOV backlog']); }, []))
    .concat(['K2 HH in barangay', 'K2 HH represented', 'K2 %', '4Ps HH represented', 'IP HH represented', 'SLP HH represented',
             'Individuals female', 'Individuals male', 'Individuals total']).concat(cvOn ? ['BResT', 'BResT volunteers', 'SFMSC', 'SFMSC volunteers', 'SFMSC to fix'] : []).concat(['Attendance backlog']);
  var st = function (x) { return !x || x.notApplicable || x.status === 'N/A' ? 'N/A' : x.status === 'Complete' ? 'Complete (' + x.attendees + ')' : x.status === 'No Attendees' ? 'Attendance not encoded' : 'Not encoded'; };
  return [head].concat(rows.map(function (b) {
    var line = [b.province, b.municipality, b.barangay, b.psgcBrgy || ''].concat(acts.map(function (a) { return st(b.activities[a.code]); }))
      .concat(acts.reduce(function (out, a) { var x = b.activities[a.code], applies = x && !x.notApplicable && x.status !== 'N/A'; var assessed = movStageAssessed(a.stage) && SNAP.movs && SNAP.movs.imported; return out.concat([applies ? (x.status !== 'Not Encoded' ? 1 : 0) : 'N/A', applies ? (x.attendees > 0 ? 1 : 0) : 'N/A', applies && assessed ? (x.mov && x.mov.ready ? 1 : 0) : 'Not assessed', applies && assessed ? (x.mov && x.mov.lacking ? 1 : 0) : 'Not assessed']); }, []))
      .concat([b.hhListed || 0, b.hhPresent || 0, b.hhListed ? Math.round(b.hhRate * 1000) / 10 : ''])
      .concat(['hh4Ps', 'hhIp', 'hhSlp', 'indivFemale', 'indivMale', 'indivTotal'].map(function (k) {
        var d = b.hhDetail;   // the 1st BA breakdown, when KCIS has it
        return d && d[k] !== null && d[k] !== undefined ? d[k] : '';
      }));
    if (cvOn) {
      var v = b.volunteers || {}, B = v.BREST || {}, F = v.SFMSC || {};
      line = line.concat([B.status || '', B.members || 0, F.status || '', F.members || 0, (F.reasons || []).join('; ')]);
    }
    return line.concat([(b.todo || []).join(' | ')]);
  }));
}
function healthTable() {
  var keep = S.healthScope; S.healthScope = homeKey() ? 'm:' + homeKey() : '';
  var evs = dhEvaluateAll(S.overview, '');
  var lines = [['Check', 'Severity', 'Province', 'Municipality', 'Barangay', 'Detail']];
  evs.forEach(function (e) {
    if (e.pending || e.outOfScope) return;
    var c = e.check;
    if (!e.rows.length && e.count) { lines.push([c.name, DH_SEV[c.severity].label, '', '', '', e.count + ' ' + c.unit[e.count === 1 ? 0 : 1] + ' (count only)']); return; }
    e.rows.forEach(function (r) {
      // the place inside the chosen municipality
      var p = c.places(r).filter(dhInScope)[0] || c.places(r)[0] || {};
      lines.push([c.name, DH_SEV[c.severity].label, p.province || '', p.municipality || '', p.barangay || '', c.detail(r)]);
    });
  });
  S.healthScope = keep;
  return lines;
}
function csvOf(rows) {
  return rows.map(function (r) {
    return r.map(function (v) { var s = String(v === null || v === undefined ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',');
  }).join('\n');
}
function stamp() { return new Date().toISOString().slice(0, 10); }

function exportExcel() {
  var keepStage = STATE.stage, keepProv = STATE.prov;
  var isMuni = isMunicipalUser();
  var summary = [['Caraga PCRP Progress Tracker Tool — findings'],
    ['User Scope', isMuni ? 'PEA / MDM (Field Municipal Workspace)' : 'Project Evaluation Officer (Region Level) RPMO'],
    ['Municipality', homeLabel()],
    ['Generated', new Date().toLocaleString()],
    ['Pull date', prefs().evalDate || today()],
    ['Monitor rules', 'v' + BUILT_IN.monitorVersion],
    ['Activity Tracker file', LOADED.activityTracker ? LOADED.activityTracker.file : ''],
    ['BA Household Participation file', LOADED.baParticipation ? LOADED.baParticipation.file : 'Not imported: assembly attendance and households from the Activity Tracker'],
    ['Volunteer file', LOADED.volunteers ? LOADED.volunteers.file : ''],
    ['MOV file', LOADED.movs ? LOADED.movs.file : ''],
    ['Progress measures', 'Encoded, With attendees and MOVs ready are independent. Attendance backlog and MOV backlog are separate.'], []];
  STATE.prov = '';
  TRACKED_STAGES.forEach(function (s) { STATE.stage = s; summary.push(['Stage ' + s]); summary = summary.concat(pipelineTable()); summary.push([]); });
  STATE.stage = keepStage; STATE.prov = keepProv;
  var sheets = [
    { name: 'Summary', rows: summary }
  ];
  if (!isMuni) {
    sheets.push({ name: 'Municipalities', rows: muniTable(true) });
  }
  sheets.push({ name: 'Barangays', rows: brgyTable((SNAP.barangayRows || []).filter(function (b) { return !homeKey() || inOverviewScope(b); }), true) });
  sheets.push({ name: 'DQA Audit', rows: healthTable() });
  sheets.push({ name: 'MOV requirements', rows: movExportRows(movGetData(), inOverviewScope) });
  sheets.push({ name: 'MOV Attachments', rows: movAttachmentExportRows(movGetData(), inOverviewScope) });
  var attendance = (SNAP.attendanceRows || []).filter(inOverviewScope);
  sheets.push({ name: 'Attendance Summary', rows: [['Province', 'Municipality', 'Barangay', 'Activity', 'Target Start', 'Target End', 'Actual Start', 'Actual End',
    'Participants Male', 'Participants Female', 'Participants Unspecified', 'Participants Total', 'Person Volunteers Male', 'Person Volunteers Female', 'Person Volunteers Unspecified', 'Person Volunteers Total', 'Source Rows', 'Repeated']].concat(attendance.map(function (r) {
      return [r.province, r.municipality, r.barangay, r.actLabel, r.targetStart, r.targetEnd, r.dateStart, r.dateEnd,
        r.participants.male, r.participants.female, r.participants.unspecified, r.participants.total,
        r.personVolunteers.male, r.personVolunteers.female, r.personVolunteers.unspecified, r.personVolunteers.total,
        r.sourceRows.map(function (x) { return x.sourceRow; }).join('; '), r.repeated ? 'Included; review DQA' : 'No'];
    })) });
  var fname = 'PCRP_findings_' + (homeKey() ? (isMuni ? home().municipality.replace(/[^A-Za-z0-9]+/g, '_') + '_' : '') : 'Regional_') + stamp() + '.xlsx';
  saveBlob(makeXlsx(sheets), fname);
  toast('Saved ' + fname + ' (' + sheets.length + ' sheets).');
}
