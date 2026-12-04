// Stages 1 and 2. Reference: Field Guide (Sub-manual 1-7 Field Guide Submission File), sheets Stage 1!D4:I38 and
// Stage 2!D4:I59; KCIS IDs from the KCIS Libraries export of 4 Dec 2026. Presence is not content verification.
var MOV_REFERENCE_VERSION = 'field-guide-stage1-2-2026-12-04';
var MOV_STAGES = [1, 2];
/** Whether MOVs are configured, and so assessed, for a CRIP stage. */
function movStageAssessed(stage) { return MOV_STAGES.indexOf(Number(stage) || 1) !== -1; }
var MOV_HEADERS = ['Region Name', 'Province Name', 'City Name', 'Barangay Name', 'Activity_ID', 'Activity_Category',
  'Date End', 'Date Start', 'Display On (Tab)', 'Attachment_Type_ID', 'File Type', 'File Name',
  'lib_region.code_correspondence', 'lib_province.code_correspondence', 'lib_city.code_correspondence',
  'lib_brgy.code_correspondence', 'File Path'];
// KCIS activity IDs (PCRP activity class). 50 is KCIS's "MRP Appraisal".
var MOV_ACTIVITY_IDS = { '1': 'MREST', '2': 'BA1', '16': 'PROFILE', '17': 'WALK', '18': 'MAP', '19': 'FGD', '3': 'BPRVA', '4': 'MRP', '5': 'BDC', '50': 'APPRAISAL',
  '6': 'BA2', '7': 'TR_CSPMC', '8': 'SPDW', '9': 'BA3', '10': 'TDR', '11': 'FOMG' };
// KCIS attachment types of the activity (capbuild) module, with their KCIS labels. Sub-project module types (RFR,
// bond premium, notarized SPA, Program of Works...) are not in the activity MOV export and are not tracked here.
// 31 was the household participation form until KCIS renumbered it 149 (between the 2 and 4 Dec 2026 exports).
var MOV_TYPES = { '26': 'Municipal Activity Minutes Form', '27': 'Municipal Activity Attendance Sheet',
  '29': 'Barangay Activity Attendance Sheet', '30': 'Barangay Activity Minutes Form', '31': 'Barangay Household Participation Form',
  '32': 'EO Forming the MResT', '33': 'EO Forming the MCT', '34': 'EO Forming the SFMT', '35': 'BDC Resolution Forming BResT', '36': 'BDC Resolution Forming SFMSC',
  '37': 'Community Volunteer Profile Form', '38': 'Risk Mapping Content', '39': 'Format for Summary of FGD and PRVA Results', '40': 'PRVA Template',
  '41': 'Municipal Profile', '42': 'MRP Template', '43': 'Sub-Project Concept Note', '44': 'Community Action Plan cum Resource Accessing Plan',
  '49': 'MResT Technical Review Checklist', '50': 'Operation and Maintenance Plan', '65': 'Barangay Resolution', '66': 'Municipal Resolution',
  '132': 'Mrest Profile', '133': 'Municipal Work and Financial Plan', '134': 'Community Profile Form',
  '136': 'Regional Inter-agency Committee Review and Observation Matrix', '137': 'ACT Knowledge Capture Sheet', '146': 'Sub-Project Agreement',
  '149': 'Barangay Assembly Household Participation Form' };
var MOV_HOUSEHOLD_TYPES = ['149', '31'];
// Which activities get MOV groups, by level. APPRAISAL is the RPMO's, filed against the municipality.
var MOV_MUNICIPAL_CODES = ['MREST', 'MRP', 'APPRAISAL', 'TR_CSPMC', 'SPDW', 'TDR'];
var MOV_BARANGAY_CODES = ['BA1', 'PROFILE', 'WALK', 'MAP', 'FGD', 'BPRVA', 'BDC', 'BA2', 'BA3', 'FOMG'];
var MOV_CATALOG = {};
(function () {
  // hint: a filename pattern (regex source) for candidate attachments; note: guidance shown to the reviewer.
  function add(code, id, name, row, types, candidates, conditional, hint, note) {
    (MOV_CATALOG[code] = MOV_CATALOG[code] || []).push({ id: id, name: name, sourceRow: row, types: types || [],
      candidateTypes: candidates || [], conditional: !!conditional, hint: hint || '', note: note || '' });
  }
  function records(code, municipal, minuteRow, attendanceRow) {
    add(code, 'minutes', (municipal ? 'Municipal' : 'Barangay') + ' Activity Minutes Form' + (code === 'BPRVA' ? ' including risk ranking' : ''), minuteRow, [municipal ? '26' : '30']);
    add(code, 'attendance', (municipal ? 'Municipal' : 'Barangay') + ' Activity Attendance Sheets', attendanceRow, [municipal ? '27' : '29']);
  }
  add('MREST', 'eo', 'Executive Order expanding the MResT members, including all PBs', 4, ['32']);
  add('MREST', 'sfm', 'Resolution creating the Municipal SFM committee', 5, [], ['34']);
  add('MREST', 'profile', 'MResT Profile', 6, ['132'], ['41'], false, 'mrest.*profile|mrest profile');
  records('MREST', true, 7, 8);
  add('MREST', 'mwfp', 'Municipal Work and Financial Plan', 9, ['133'], [], false, 'mwfp|work.*financial');
  records('BA1', false, 10, 11);
  add('BA1', 'households', 'Barangay Household participation form', 12, MOV_HOUSEHOLD_TYPES.slice());
  add('BA1', 'profiles', 'Community Volunteers Profile (BResT, CSFMC)', 13, ['37']);
  // Added 16 Nov 2026 at the RPMO's request (not rows of the Field Guide): KCIS files them as their own types.
  add('BA1', 'brest_reso', 'BDC Resolution Forming BResT', '', ['35']);
  add('BA1', 'sfmsc_reso', 'BDC Resolution Forming SFMSC', '', ['36']);
  add('PROFILE', 'profile', 'Validated Community Profile', 14, ['134'], ['40', '67'], false, 'community.*profile');
  add('WALK', 'notes_map', 'BResT Note and Accomplished baseline Map', 15, [], ['38', '40', '67']);
  add('MAP', 'risk_map', 'Risk Map', 16, ['38']);
  add('BPRVA', 'cause_effect', 'Accomplished Cause and Effect Matrix', 17, ['39'], ['40', '67']);
  add('FGD', 'consolidated', 'Consolidated FGD output', 18, [], ['39', '40', '67']);
  ['WALK', 'MAP', 'FGD', 'BPRVA'].forEach(function (code) { records(code, false, 19, 20); });
  add('MRP', 'profile', 'Municipal Consolidated Profile', 22, ['41']);
  add('MRP', 'risk_map', 'Municipal Risk Map', 23, ['38']);
  add('MRP', 'prva', 'Municipal Consolidated PRVA results', 24, ['39']);
  add('MRP', 'mrp', 'Accomplished MRP', 25, ['42']);
  add('MRP', 'ppas', 'List of Prioritized PPAs for PCRP Funding (using MRP template)', 26, [], ['42']);
  add('MRP', 'concept', 'Approved Concept Note for Year 1', 27, ['43'], [], false, '', 'Year 2/3 concept notes: within 90 days after MRP approval; no approval date is inferred from conduct dates.');
  add('MRP', 'endorsement', 'MResT resolution endorsing MRP and requesting next CRIP activities', 28, [], ['66']);
  records('MRP', true, 29, 30);
  add('BDC', 'committees', 'BDC Resolution creating CSPMC Chairperson, PPSC and OMSC for Year 2/3 prioritized barangays', 31, [], ['65', '69'], true);
  add('BDC', 'action_plan', 'Community Action Plan cum Resource Accessing Plan (prioritized and non-prioritized)', 32, ['44'], [], false, 'action.*plan|resource.*access');
  records('BDC', false, 33, 34);
  add('APPRAISAL', 'observations', 'Accomplished RTWG observation Matrix', 35, ['136'], [], false, 'rtwg|observation');
  add('APPRAISAL', 'clearance', 'Approved RPMO Clearance approving MRP and next CRIP activities', 36, [], ['66'], false, 'clearance');
  records('APPRAISAL', true, 37, 38);

  // ---- Stage 2 (Field Guide, Stage 2 sheet; rows are that sheet's) ----
  // Left out: documents KCIS files in the sub-project module, which the activity MOV export does not carry
  // (bond premium funds, signed RFR package, notarized SPA), and the Project Development Activities documents
  // (site validation, inventories, ESMP, POW...), which belong to each sub-project rather than to one activity.
  var PREPOST = 'pre.?(and|&)?.?post|pre.?test|post.?test|pre.?eval|post.?eval';
  add('BA2', 'cspmc_reso', 'Resolution creating the CSPMC and authorizing the signatories for opening the bank account', 'Stage 2!F4', ['65']);
  records('BA2', false, 'Stage 2!F5', 'Stage 2!F6');
  add('BA2', 'households', 'Barangay Household participation form', 'Stage 2!F7', MOV_HOUSEHOLD_TYPES.slice());
  add('BA2', 'profiles', 'Community Volunteers Profile (CSPMC)', 'Stage 2!F8', ['37']);
  add('TR_CSPMC', 'prepost', 'Pre and Post Test', 'Stage 2!F10', [], [], false, PREPOST);
  add('TR_CSPMC', 'minutes', 'Municipal Activity Minutes Form', 'Stage 2!F11', ['26']);
  add('TR_CSPMC', 'knowledge', 'ACT Knowledge Capture Sheet', 'Stage 2!F12', ['137'], [], false, 'knowledge.*capture');
  add('TR_CSPMC', 'attendance', 'Municipal Activity Attendance Sheets', 'Stage 2!F13', ['27']);
  add('SPDW', 'spa', 'Draft Sub-Project Agreement (SPA)', 'Stage 2!F23', ['146']);
  add('SPDW', 'evaluation', 'Pre and Post Evaluation', 'Stage 2!F24', [], [], false, PREPOST);
  records('SPDW', true, 'Stage 2!F25', 'Stage 2!F26');
  add('BA3', 'endorsement', 'Resolution approving and endorsing the proposal for the MResT Technical Desk Review', 'Stage 2!F37', ['65']);
  records('BA3', false, 'Stage 2!F38', 'Stage 2!F39');
  add('BA3', 'households', 'Barangay Household participation form', 'Stage 2!F40', MOV_HOUSEHOLD_TYPES.slice());
  add('BA3', 'spa', 'Signed Sub-Project Agreement (CSPMC Chairperson and Punong Barangay)', 'Stage 2!F41', ['146']);
  add('TDR', 'review', 'Accomplished Review Sheet (MResT Technical Review Checklist)', 'Stage 2!F43', ['49']);
  add('TDR', 'certificate', 'MResT Certification of RFR full compliance to set standards', 'Stage 2!F44', [], [], false, 'full.?compliance|certif.*complian');
  add('TDR', 'endorsement', 'Approved MResT Resolution endorsing the final and approved proposal', 'Stage 2!F45', ['66']);
  records('TDR', true, 'Stage 2!F46', 'Stage 2!F47');
  add('TDR', 'spa', 'Signed Sub-Project Agreement (Local Chief Executive)', 'Stage 2!F48', ['146']);
  add('FOMG', 'om_plan', 'Approved O&M Plan (for the formation of the O&M Group)', 'Stage 2!F55', ['50']);
  add('FOMG', 'recognition', 'Certificate of Recognition (new organization) or updated CBL (existing organization)', 'Stage 2!F56:F57', [], [], false, 'recogni|by.?laws|\\bcbl\\b');
  records('FOMG', false, 'Stage 2!F58', 'Stage 2!F59');
  add('FOMG', 'profiles', 'Community Volunteer Profile Form (O&M Group)', 'SM7 Annex K item 13', ['37']);
})();

/** A requirement's filename pattern, compiled once; an unusable pattern matches nothing. */
var MOV_HINT_RE = {};
function movHintMatches(hint, filename) {
  if (!hint) return false;
  if (!(hint in MOV_HINT_RE)) { try { MOV_HINT_RE[hint] = new RegExp(hint, 'i'); } catch (e) { MOV_HINT_RE[hint] = null; } }
  return !!MOV_HINT_RE[hint] && MOV_HINT_RE[hint].test(filename);
}
/**
 * "Uploaded Date" (optional; older exports do not have it) as 'YYYY-MM-DD HH:MM', or '' when blank or unreadable.
 * KCIS writes an Excel date-time serial; ISO text is read too. The time is the one KCIS recorded, not converted.
 */
function movUploadedAt(v) {
  if (v === null || v === undefined || v === '') return '';
  var x = typeof v === 'number' ? v : (/^\s*\d+(\.\d+)?\s*$/.test(String(v)) ? Number(v) : NaN);
  if (isFinite(x)) {
    if (x < 20000 || x > 80000) return '';
    return new Date(Math.round((x - 25569) * 86400000)).toISOString().slice(0, 16).replace('T', ' ');
  }
  var m = /^\s*(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{1,2}):(\d{2}))?/.exec(String(v));
  if (!m || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) return '';
  return m[1] + '-' + m[2] + '-' + m[3] + ' ' + (m[4] ? (m[4].length < 2 ? '0' : '') + m[4] + ':' + m[5] : '00:00');
}
function movHas(v) { return v !== null && v !== undefined && !/^(?:\s*|null|none)$/i.test(String(v).trim()); }
function movPath(v) { return movHas(v) ? String(v).trim().replace(/\\/g, '/') : ''; }
function movPlaceKey(p) { return [p.province, p.municipality, p.barangay || ''].map(normKey).join('|'); }
function movGroupKey(p, code) { return movPlaceKey(p) + '|' + code; }
function movColumnIndex(headers) {
  var index = {}; headers.forEach(function (h, i) { index[normKey(h)] = i; }); return index;
}
function validateMovTable(table) {
  if (!table || !Array.isArray(table.headers) || !Array.isArray(table.rows)) throw new Error('Invalid MOV attachment table.');
  var missing = checkHeaders(table.headers, MOV_HEADERS);
  if (missing.length) throw new Error('MOV attachments: ' + missing.join('; '));
  var seen = {}, required = {}; MOV_HEADERS.forEach(function (h) { required[normKey(h)] = true; });
  table.headers.forEach(function (h) { var k = normKey(h); if (required[k] && seen[k]) throw new Error('Duplicate MOV column: ' + h); seen[k] = true; });
  if (table.rows.some(function (r) { return !Array.isArray(r); })) throw new Error('Invalid MOV attachment record.');
  if (table.rowNumbers && (!Array.isArray(table.rowNumbers) || table.rowNumbers.length !== table.rows.length || table.rowNumbers.some(function (r) { return !Number.isInteger(r) || r < 1; }))) throw new Error('Invalid MOV source row numbers.');
}
function movBuild(base, index, rec, table, evalDate, trackerImported) {
  var imported = !!table, groups = [], byKey = {}, attachments = [], byAttachmentKey = {};
  var stats = { records: table ? table.rows.length : 0, attachmentRows: 0, emptyRows: 0, distinctPaths: 0, repeatedPaths: 0, repeatedOccurrences: 0 };
  // stage2Prio: the baseline's "Stage 2 Prioritized" flag for barangay groups; it decides the conditional Year 2/3 requirements.
  function makeGroup(place, code, pipelineApplicable, stage2Prio) {
    var key = movGroupKey(place, code), slotCode = code === 'APPRAISAL' ? 'MRP' : code;
    var slot = rec[movGroupKey(place, slotCode)], end = slot ? slot.dateEnd : null;
    var due = !!trackerImported && trackerIsDate(end) && end <= evalDate;
    var group = Object.assign({ key: key, actCode: code, actLabel: code === 'APPRAISAL' ? 'RPMO Appraisal of Municipal Resilience Plan' : index.byCode[code].label,
      trackerEncoded: !!(slot && slot.rows > 0) && code !== 'APPRAISAL', pipelineApplicable: pipelineApplicable, stage2Prio: !!stage2Prio, due: due, dateEnd: end, attendance: slot && code !== 'APPRAISAL' ? slot.att : 0, requirements: [], ready: false }, place);
    group.requirements = MOV_CATALOG[code].map(function (def) { return Object.assign({ key: key + '|' + def.id, groupKey: key, actCode: code,
      status: 'Pending activity', submittedPaths: [], attachmentKeys: [], candidateKeys: [], due: due, assessed: imported }, def, place); });
    groups.push(group); byKey[key] = group;
  }
  base.muniList.forEach(function (m) { MOV_MUNICIPAL_CODES.forEach(function (code) { if (code === 'APPRAISAL' || index.byCode[code]) makeGroup({ province: m.province, municipality: m.municipality, barangay: '' }, code, code !== 'APPRAISAL'); }); });
  base.rows.forEach(function (b) {
    MOV_BARANGAY_CODES.forEach(function (code) {
      if (index.byCode[code]) makeGroup({ province: b.province, municipality: b.municipality, barangay: b.barangay }, code, !index.byCode[code].prioOnly || b.stage2Prio, b.stage2Prio);
    });
  });
  var pathRows = Object.create(null), attachmentIndex = {}, byGroup = {};
  if (table) {
    var cols = movColumnIndex(table.headers);
    stats.uploadedColumn = cols[normKey('Uploaded Date')] !== undefined || cols[normKey('Upload Date')] !== undefined;
    table.rows.forEach(function (row, i) {
      function val(name) { return row[cols[normKey(name)]]; }
      var sourceRow = table.rowNumbers ? table.rowNumbers[i] : i + 2;
      var path = movPath(val('File Path')), category = normText(val('Activity_Category'));
      var code = /rpmo.*appraisal|appraisal.*municipal.*resilience|^mrp appraisal$/i.test(category) || String(val('Activity_ID')).trim() === '50' ? 'APPRAISAL' : classify(index, null, category, null);
      var municipal =code === 'APPRAISAL' || (index.byCode[code] && index.byCode[code].level === 'Municipal');
      var place = { province: normText(val('Province Name')), municipality: normText(val('City Name')), barangay: trackerBarangay(val('Barangay Name')) };
      var cityCode = normKey(val('lib_city.code_correspondence')), brgyCode = normKey(val('lib_brgy.code_correspondence'));
      var canonical = municipal ? base.psgcCityToMuni[cityCode] : base.psgcToBrgy[brgyCode];
      if (!canonical) canonical = municipal ? (base.byMuni[normKey(place.province) + '|' + normKey(place.municipality)] || base.muniNoProv['|' + normKey(place.municipality)])
        : (base.brgyRowByKey[movPlaceKey(place)] || base.brgyNoProv['|' + normKey(place.municipality) + '|' + normKey(place.barangay)]);
      if (canonical) { place.province = canonical.province; place.municipality = canonical.municipality; place.barangay = municipal ? '' : canonical.barangay; }
      else if (municipal) place.barangay = '';
      if (!path) { stats.emptyRows++; return; }
      stats.attachmentRows++;
      (pathRows[path] = pathRows[path] || []).push(sourceRow);
      var activityId = movHas(val('Activity_ID')) ? String(val('Activity_ID')).trim() : '';
      var activityOK = !!code && (code === 'APPRAISAL' || MOV_ACTIVITY_IDS[activityId] === code);
      var type = movHas(val('Attachment_Type_ID')) ? String(val('Attachment_Type_ID')).trim() : '';
      var label = normText(val('File Name'));
      var identity = JSON.stringify([path, movPlaceKey(place), code || category, activityId, type, normKey(label)]);
      var uploaded = movUploadedAt(val('Upload Date') !== undefined ? val('Upload Date') : val('Uploaded Date'));
      if (attachmentIndex[identity]) {
        var seen = attachmentIndex[identity];
        seen.sourceRows.push(sourceRow);
        if (uploaded && (!seen.uploaded || uploaded < seen.uploaded)) seen.uploaded = uploaded;   // the first upload of a repeated row
        return;
      }
      var filename = path.split('/').pop(); try { filename = decodeURIComponent(filename); } catch (e) {}
      var a = Object.assign({ key: identity, path: path, filename: filename, label: label, typeId: type, activityId: activityId, category: category,
        actCode: code || '', groupKey: movGroupKey(place, code || ''), sourceRows: [sourceRow], dateStart: formatDateVal(val('Date Start')),
        dateEnd: formatDateVal(val('Date End')), uploaded: uploaded, tab: normText(val('Display On (Tab)')), mime: normText(val('File Type')),
        locationOK: !!canonical, activityOK: activityOK, supplementary: ['14', '20', '33'].indexOf(type) !== -1 }, place);
      attachments.push(a); attachmentIndex[identity] = a; byAttachmentKey[identity] = a;
      (byGroup[a.groupKey] = byGroup[a.groupKey] || []).push(a);
    });
    stats.distinctPaths = Object.keys(pathRows).length;
    Object.keys(pathRows).forEach(function (p) {
      var rows = pathRows[p];
      if (rows.length > 1) { stats.repeatedPaths++; stats.repeatedOccurrences += rows.length - 1; }
    });
  }
  var byMuni = {};
  groups.forEach(function (g) {
    var source = byGroup[g.key] || [];
    g.requirements.forEach(function (r) {
      // Year 2/3 requirements apply only to barangays the baseline marks Stage 2 Prioritized.
      if (r.conditional && !g.stage2Prio) r.status = 'Not applicable';
      else {
        // Exact: KCIS type ID and label agree. Candidate: a related type ID or a filename match. Both are credited,
        // since there is no reviewer step; candidates are kept apart so the evidence can still be told apart.
        var candidates = [], credit = Object.create(null);
        source.forEach(function (a) {
          if (!a.locationOK) return;
          var exact = a.activityOK && r.types.indexOf(a.typeId) !== -1 && MOV_TYPES[a.typeId] && normAlpha(MOV_TYPES[a.typeId]) === normAlpha(a.label);
          if (exact) { credit[a.path] = a.key; }
          else if (!a.supplementary && (r.types.indexOf(a.typeId) !== -1 || r.candidateTypes.indexOf(a.typeId) !== -1 || movHintMatches(r.hint, a.filename))) candidates.push(a);
        });
        candidates.forEach(function (a) { if (!credit[a.path]) credit[a.path] = a.key; });
        r.submittedPaths = Object.keys(credit); r.attachmentKeys = r.submittedPaths.map(function (p) { return credit[p]; });
        r.candidateKeys = candidates.map(function (a) { return a.key; });
        r.status = r.submittedPaths.length ? 'Submitted' : (imported && g.due ? 'Lacking' : 'Pending activity');
      }
    });
    g.ready = imported && g.requirements.every(function (r) { return r.status === 'Submitted' || r.status === 'Not applicable'; });
    g.submitted = g.requirements.filter(function (r) { return r.status === 'Submitted'; }).length;
    g.required = g.requirements.filter(function (r) { return r.status !== 'Not applicable'; }).length;
    g.lacking = imported && g.due && !g.ready;
    var mk = normKey(g.province) + '|' + normKey(g.municipality);
    if (!byMuni[mk]) byMuni[mk] = { province: g.province, municipality: g.municipality, movsReady: imported, submitted: 0, required: 0, lacking: 0, appraisalReady: false };
    var m = byMuni[mk]; m.submitted += g.submitted; m.required += g.required; if (g.lacking) m.lacking++;
    if (!g.ready) m.movsReady = false;
    if (g.actCode === 'APPRAISAL') m.appraisalReady = g.ready;
  });
  return { imported: imported, trackerImported: !!trackerImported, referenceVersion: MOV_REFERENCE_VERSION, groups: groups, byKey: byKey,
    attachments: attachments, byAttachmentKey: byAttachmentKey, stats: stats, byMuni: byMuni,
    movsReady: imported && Object.keys(byMuni).length > 0 && Object.keys(byMuni).every(function (k) { return byMuni[k].movsReady; }) };
}
