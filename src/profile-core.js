// ===================================================================
// MUNICIPALITY PROFILE — the model every view reads.
// State, filters, the activity/target model, segmented progress and the
// MOV states shared by the barangay list and both checklists.
// ===================================================================

// Municipality monitoring is a view over the existing Tracker and MOV results.
var PROFILE_CACHE = null;
var PROFILE_STATE = { municipality: '', barangay: '', stage: 1, activity: '', view: 'status', home: 'sequence', filters: {}, panel: null, returnLink: false };
var PROFILE_RESTORED = false;
var PROFILE_PANEL_FOCUS = '';
var PROFILE_ENTERING = false;
var PROFILE_SCROLL = Object.create(null);

function profileKey(p) { return [p.province, p.municipality, p.barangay || ''].map(normKey).join('|'); }
function profileAllowed(key) { return !isMunicipalUser() || (!!homeKey() && key === homeKey()); }
function profileIndex() {
  if (typeof isPublishedMode === 'function' && isPublishedMode() && typeof pubProfileIndex === 'function') {
    if (PROFILE_CACHE && PROFILE_CACHE.published && PROFILE_CACHE.etag === (typeof SYNC_STATE !== 'undefined' && SYNC_STATE.monitoring && SYNC_STATE.monitoring.etag) && PROFILE_CACHE.cutoff === (typeof SYNC_STATE !== 'undefined' && !!SYNC_STATE.publishedCutoffOnly)) {
      return PROFILE_CACHE;
    }
    PROFILE_CACHE = pubProfileIndex();
    PROFILE_CACHE.etag = (typeof SYNC_STATE !== 'undefined' && SYNC_STATE.monitoring && SYNC_STATE.monitoring.etag) || '';
    PROFILE_CACHE.cutoff = typeof SYNC_STATE !== 'undefined' && !!SYNC_STATE.publishedCutoffOnly;
    return PROFILE_CACHE;
  }
  var mov = movGetData(), snap = STATE.computed && SNAP ? SNAP : null;
  if (PROFILE_CACHE && !PROFILE_CACHE.published && PROFILE_CACHE.snap === snap && PROFILE_CACHE.mov === mov && PROFILE_CACHE.baseline === TABS.Baseline && PROFILE_CACHE.activities === TABS.Activities) return PROFILE_CACHE;
  var bl = readBaseline(), base = buildBaseline(bl.rows, bl.monitored);
  var result = { snap: snap, mov: mov, baseline: TABS.Baseline, activities: TABS.Activities, base: base,
    acts: readActivities().slice().sort(function (a, b) { return Number(a.seq) - Number(b.seq); }),
    attendance: Object.create(null), barangays: Object.create(null), municipalities: Object.create(null), models: Object.create(null) };
  (snap ? snap.attendanceRows || [] : []).forEach(function (r) { result.attendance[profileKey(r) + '|' + r.actCode] = r; });
  (snap ? snap.barangayRows : []).forEach(function (r) { result.barangays[profileKey(r)] = r; });
  (snap ? snap.municipalRows : []).forEach(function (r) { result.municipalities[r.province + '|' + r.municipality] = r; });
  PROFILE_CACHE = result;
  return result;
}
function profileTally(rows) {
  return rows.reduce(function (t, r) {
    if (!r.expected) return t;
    t.expected++; if (r.encoded) t.encoded++; if (r.withAttendees) t.complete++;
    if (r.group && r.group.ready) t.movsReady++;
    // MOV forms: each required form counts as it is uploaded, so partial submission shows in the progress.
    if (r.group) { t.movSubmitted += r.group.submitted; t.movRequired += r.group.required; }
    if (r.attendanceBacklog) t.backlog++;
    if (r.group && r.group.lacking) t.movBacklog++;
    return t;
  }, { expected: 0, encoded: 0, complete: 0, movsReady: 0, movSubmitted: 0, movRequired: 0, backlog: 0, movBacklog: 0 });
}
function profileModel(key) {
  if (!profileAllowed(key)) return null;
  var ix = profileIndex(), muni = ix.base.muniList.filter(function (m) { return m.province + '|' + m.municipality === key; })[0];
  if (!muni) return null;
  if (ix.models[key]) return ix.models[key];
  var places = ix.base.rows.filter(function (b) { return b.province === muni.province && b.municipality === muni.municipality; });
  var pubSnap = ix.published && typeof pubMeta === 'function' ? pubMeta().byMuni[key] : null;
  var trackerLoaded = ix.published && pubSnap && typeof pubSnapshotHasKind === 'function'
    ? pubSnapshotHasKind(pubSnap, 'activityTracker')
    : (typeof pubHas === 'function' ? pubHas('activityTracker') : !!LOADED.activityTracker);
  var movLoaded = ix.published && pubSnap && typeof pubSnapshotHasKind === 'function'
    ? pubSnapshotHasKind(pubSnap, 'movs')
    : ix.mov.imported;
  var model = { key: key, municipality: muni.municipality, province: muni.province, batch: muni.batch || '', focalArea: muni.focalArea || '',
    barangays: places, trackerImported: trackerLoaded, movImported: movLoaded, published: !!ix.published, activities: [], byCode: {}, rows: Object.create(null), mov: ix.mov };
  function activity(a) {
    var municipal = a.level === 'Municipal', appraisal = a.code === 'APPRAISAL';
    var rows = (municipal ? [{ province: muni.province, municipality: muni.municipality, barangay: '' }] : places).map(function (p) {
      var id = profileKey(p) + '|' + a.code;
      var owner = municipal ? ix.municipalities[key] : ix.barangays[profileKey(p)];
      var slot = owner && owner.activities[a.code], attendance = ix.attendance[id] || null, group = ix.mov.byKey[id] || null;
      var expected = !appraisal && (!a.prioOnly || p.stage2Prio === true);
      var row = { key: id, place: p, name: p.barangay || muni.municipality, code: a.code, expected: expected, appraisal: appraisal,
        encoded: !!attendance, withAttendees: !!(attendance && attendance.participants.total > 0), attendance: attendance,
        attendanceBacklog: !!(expected && slot && slot.attendanceBacklog), group: group,
        hh: a.households && !municipal ? profileHousehold(slot) : null };
      model.rows[id] = row; return row;
    });
    var item = { code: a.code, seq: a.seq, label: a.label, stage: a.stage || 1, level: a.level, appraisal: appraisal, households: !!a.households && !municipal, rows: rows, tally: profileTally(rows),
      requirements: MOV_CATALOG[a.code] || [] };
    model.activities.push(item); model.byCode[a.code] = item;
  }
  ix.acts.forEach(activity);
  activity({ code: 'APPRAISAL', label: 'RPMO appraisal', level: 'Municipal', stage: 1, seq: '' });
  ix.models[key] = model; return model;
}
function profileDefaults() { return { search: '', encoding: '', attendance: '', mov: '', cv: '', scope: '', backlog: '', quorum: '', sort: 'name' }; }
// Household quorum for one assembly in one barangay, as the monitor computes it (present ÷ listed, met at 70%).
var PROFILE_QUORUM = 0.7;
var PROFILE_QUORUM_LABEL = { met: 'Met (≥70%)', below: 'Below 70%', incomplete: 'Counts incomplete', noreport: 'No household counts' };
function profileHousehold(slot) {
  if (!slot) return { status: 'noreport', listed: 0, present: 0, rate: null };
  var listed = slot.hhListed || 0;
  return { listed: listed, present: slot.hhPresent || 0, rate: listed ? slot.hhRate : null, total: slot.hhTotal, represented: slot.hhRepresented, conflict: !!slot.hhConflict, detail: slot.hhDetail || null,
    status: listed > 0 ? (slot.hhRate >= PROFILE_QUORUM ? 'met' : 'below') : slot.hhIncomplete ? 'incomplete' : 'noreport' };
}
function profileFilters() {
  var code = PROFILE_STATE.activity || 'overview';
  return PROFILE_STATE.filters[code] || (PROFILE_STATE.filters[code] = profileDefaults());
}
function profileFilterRows(model, activity, filters) {
  var f = Object.assign(profileDefaults(), filters || {}), q = normSearch(f.search);
  var cvOut = f.cv === 'missing' ? profileActivityCv(model, activity) : null;
  return activity.rows.filter(function (r) {
    if (q && normSearch(r.name).indexOf(q) === -1) return false;
    if (f.backlog && !r.attendanceBacklog) return false;
    if (f.quorum && (!r.hh || !model.trackerImported || (f.quorum === 'missing' ? r.hh.status !== 'noreport' && r.hh.status !== 'incomplete' : r.hh.status !== f.quorum))) return false;
    if (f.scope === 'expected' && !r.expected || f.scope === 'additional' && r.expected) return false;
    if (f.encoding && (!model.trackerImported || (f.encoding === 'encoded' ? !r.encoded : r.encoded))) return false;
    if (f.attendance && (!model.trackerImported || (f.attendance === 'positive' ? !r.withAttendees : r.withAttendees))) return false;
    if (f.mov === 'unassessed' && model.movImported) return false;
    if (f.mov && f.mov !== 'unassessed') {
      if (!model.movImported || !r.group) return false;
      if (f.mov === 'ready' && !r.group.ready || f.mov === 'incomplete' && r.group.ready || f.mov === 'due' && !r.group.lacking) return false;
    }
    if (f.cv === 'missing' && (!r.expected || !cvOut || !profileRowCvMissing(cvOut, activity, r).length)) return false;
    return true;
  }).sort(function (a, b) {
    if (f.sort === 'attendance') return ((b.attendance ? b.attendance.participants.total : 0) - (a.attendance ? a.attendance.participants.total : 0)) || a.name.localeCompare(b.name);
    if (f.sort === 'quorum') return ((a.hh && a.hh.rate !== null ? a.hh.rate : 2) - (b.hh && b.hh.rate !== null ? b.hh.rate : 2)) || a.name.localeCompare(b.name);
    if (f.sort === 'mov') return ((a.group ? a.group.submitted / Math.max(1, a.group.required) : 0) - (b.group ? b.group.submitted / Math.max(1, b.group.required) : 0)) || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name);
  });
}
function profileRequirementStatus(model, r, id) {
  if (!model.movImported) return 'Not assessed';
  var req = r.group && r.group.requirements.filter(function (q) { return q.id === id; })[0];
  return req ? req.status : 'Not configured';
}
function profileEncodingLabel(model, r) { return !model.trackerImported ? 'Not assessed' : r.encoded ? 'Encoded' : 'Not encoded'; }
function profileAttendanceLabel(model, r) { return !model.trackerImported ? 'Not assessed' : r.withAttendees ? 'With attendees' : r.encoded ? 'Attendance not encoded' : 'Not encoded'; }
function profileMovLabel(model, r) {
  if (!r.group) return 'Not configured for this stage';
  if (!model.movImported) return 'Not assessed';
  return r.group.ready ? 'MOVs ready' : r.group.submitted + '/' + r.group.required + ' submitted';
}
function profileExportRows(model, activity, filters, view) {
  if (!model || !profileAllowed(model.key)) return [];
  var rows = profileFilterRows(model, activity, filters);
  var head = ['Province', 'Municipality', 'Barangay', 'Activity', 'Expected activity', 'Encoding', 'Attendance status', 'Participants', 'MOV status', 'MOVs submitted', 'MOVs required', 'Actual Start', 'Actual End', 'Attendance backlog', 'MOV backlog'];
  if (activity.households) head = head.concat(['Households represented', 'Households listed', 'Household quorum', 'Quorum status']);
  var cvGroups = PROFILE_CV_GROUPS[activity.code] || [], cvOut = cvGroups.length ? profileCvOutput(model, activity.code) : null;
  head = head.concat(cvGroups.map(function (g) { return g.label; }));
  if (view === 'checklist') head = head.concat(activity.requirements.map(function (r) { return r.name; }));
  return [head].concat(rows.map(function (r) {
    var att = r.attendance;
    var values = [model.province, model.municipality, r.place.barangay || '', activity.label, r.expected ? 'Yes' : 'No',
      r.appraisal ? 'Not an attendance activity' : profileEncodingLabel(model, r), r.appraisal ? 'Not an attendance activity' : profileAttendanceLabel(model, r),
      model.trackerImported && !r.appraisal ? (att ? att.participants.total : 0) : 'Not assessed', profileMovLabel(model, r), model.movImported && r.group ? r.group.submitted : 'Not assessed', model.movImported && r.group ? r.group.required : 'Not assessed', att ? att.dateStart : '', att ? att.dateEnd : '',
      model.trackerImported ? (r.attendanceBacklog ? 'Yes' : 'No') : 'Not assessed', model.trackerImported && model.movImported ? (r.group && r.group.lacking ? 'Yes' : 'No') : 'Not assessed'];
    if (activity.households) values = values.concat(model.trackerImported ? [r.hh.listed ? r.hh.present : '', r.hh.listed || '', r.hh.rate === null ? '' : pctText(r.hh.rate), PROFILE_QUORUM_LABEL[r.hh.status]] : ['', '', '', 'Not assessed']);
    values = values.concat(cvGroups.map(function (g) { return profileCvCellState(cvOut, g, profileCvLine(activity, r), r).value; }));
    return view === 'checklist' ? values.concat(activity.requirements.map(function (req) { return profileRequirementStatus(model, r, req.id); })) : values;
  }));
}
function profileRestore() {
  if (PROFILE_RESTORED) return;
  PROFILE_RESTORED = true;
  var saved = prefs().municipalityProfile;
  if (saved && typeof saved === 'object') {
    PROFILE_STATE.home = saved.home === 'movmap' || saved.home === 'cvmap' ? saved.home : 'sequence';
    ['municipality', 'barangay', 'activity', 'view'].forEach(function (k) { if (typeof saved[k] === 'string') PROFILE_STATE[k] = saved[k]; });
    PROFILE_STATE.stage = normStage(STATE.stage);   // the header's global stage switch wins
    if (saved.filters && typeof saved.filters === 'object' && !Array.isArray(saved.filters)) Object.keys(saved.filters).forEach(function (code) {
      if (code === '__cv') {
        var cv = saved.filters[code] || {};
        PROFILE_STATE.filters.__cv = { search: typeof cv.search === 'string' ? cv.search.slice(0, 200) : '', show: typeof cv.show === 'string' ? cv.show : '', sort: cv.sort === 'least' ? 'least' : 'name' };
        return;
      }
      if (code === '__map') {
        var map = saved.filters[code] || {};
        PROFILE_STATE.filters.__map = { search: typeof map.search === 'string' ? map.search.slice(0, 200) : '', show: typeof map.show === 'string' && map.show !== 'review' ? map.show : '', sort: map.sort === 'ready' ? 'ready' : 'name' };
        return;
      }
      if (!Object.prototype.hasOwnProperty.call(MOV_CATALOG, code) && !DEFAULT_ACTIVITIES.some(function (a) { return a.code === code; })) return;
      var f = saved.filters[code]; if (!f || typeof f !== 'object') return;
      PROFILE_STATE.filters[code] = profileDefaults();
      Object.keys(profileDefaults()).forEach(function (k) { if (typeof f[k] === 'string') PROFILE_STATE.filters[code][k] = f[k].slice(0, 200); });
      if (PROFILE_STATE.filters[code].mov === 'review') PROFILE_STATE.filters[code].mov = '';   // the MOV review filter was removed
    });
    if (saved.panel && typeof saved.panel.row === 'string') {
      var pk = saved.panel.kind;
      PROFILE_STATE.panel = { row: saved.panel.row, requirement: typeof saved.panel.requirement === 'string' ? saved.panel.requirement : '', kind: pk === 'movs' || pk === 'cv' ? pk : 'attendance' };
    }
  }
}
function profilePersist() {
  var p = prefs();
  p.stage = normStage(PROFILE_STATE.stage);   // the global stage follows a deep link into another stage
  p.municipalityProfile = { municipality: PROFILE_STATE.municipality, barangay: PROFILE_STATE.barangay, stage: PROFILE_STATE.stage, activity: PROFILE_STATE.activity, view: PROFILE_STATE.view, home: PROFILE_STATE.home, filters: PROFILE_STATE.filters, panel: PROFILE_STATE.panel };
  savePrefs(p);
}
function profileValidate() {
  profileRestore();
  if (isMunicipalUser()) PROFILE_STATE.municipality = homeKey();
  var model = profileModel(PROFILE_STATE.municipality);
  // RPMO without a valid selection sees the municipality directory.
  if (!model && !isMunicipalUser()) PROFILE_STATE.municipality = '';
  PROFILE_STATE.stage = normStage(PROFILE_STATE.stage);
  STATE.stage = PROFILE_STATE.stage;
  var act = model && model.byCode[PROFILE_STATE.activity];
  if (PROFILE_STATE.activity && (!act || act.stage !== PROFILE_STATE.stage)) { PROFILE_STATE.activity = ''; PROFILE_STATE.panel = null; }
  if (PROFILE_STATE.barangay && !(model && profileBarangayPlace(model, PROFILE_STATE.barangay))) PROFILE_STATE.barangay = '';
  if (PROFILE_STATE.view !== 'checklist') PROFILE_STATE.view = 'status';
  if (PROFILE_STATE.home !== 'movmap' && PROFILE_STATE.home !== 'cvmap') PROFILE_STATE.home = 'sequence';
  if (PROFILE_STATE.panel && !profilePanelAllowed(model, PROFILE_STATE.panel.row)) PROFILE_STATE.panel = null;
  return model;
}
// The evidence drawer belongs to the selected activity, the open barangay profile, or any activity of the municipality-wide MOV map.
function profilePanelAllowed(model, rowKey) {
  var row = model && model.rows[rowKey];
  if (row && PROFILE_STATE.barangay) return row.key.indexOf(PROFILE_STATE.barangay + '|') === 0 && model.byCode[row.code].stage === PROFILE_STATE.stage;
  return !!row && (row.code === PROFILE_STATE.activity || !PROFILE_STATE.activity && PROFILE_STATE.home === 'movmap' && model.byCode[row.code].stage === PROFILE_STATE.stage);
}
function openMunicipalityProfile(key, activity, requirement, rowKey) {
  profileRestore();
  if (!profileModel(key)) { toast('That municipality is outside your workspace or the monitored baseline.'); return false; }
  if (PROFILE_STATE.municipality !== key) { PROFILE_STATE.activity = ''; PROFILE_STATE.barangay = ''; PROFILE_STATE.filters = {}; PROFILE_STATE.panel = null; }
  PROFILE_STATE.municipality = key;
  PROFILE_STATE.stage = normStage(STATE.stage);
  if (activity && profileModel(key).byCode[activity]) {
    PROFILE_STATE.activity = activity; PROFILE_STATE.barangay = ''; PROFILE_STATE.home = 'sequence'; PROFILE_STATE.stage = profileModel(key).byCode[activity].stage;
    if (rowKey) PROFILE_STATE.panel = { row: rowKey, requirement: requirement || '', kind: requirement ? 'movs' : 'attendance' };
  }
  profilePersist(); go('profile'); return true;
}
// Deep links from other modules (DQA findings, volunteer pages) open the matching profile view:
// "province|municipality[|barangay]", an optional activity code, and whether to open its attendance panel.
function profileOpenLocation(location, actCode, openPanel) {
  profileRestore();
  var parts = String(location || '').split('|'), key = parts[1] ? parts[0] + '|' + parts[1] : homeKey();
  var model = profileModel(key);
  if (!model) { toast('That location is outside your workspace or the monitored baseline.'); return false; }
  if (PROFILE_STATE.municipality !== key) { PROFILE_STATE.filters = {}; PROFILE_STATE.activity = ''; }
  PROFILE_STATE.municipality = key; PROFILE_STATE.home = 'sequence'; PROFILE_STATE.panel = null;
  var place = parts[2] ? model.barangays.filter(function (b) { return normKey(b.barangay) === normKey(parts[2]); })[0] : null;
  var act = actCode && model.byCode[actCode];
  if (act) { PROFILE_STATE.stage = act.stage; PROFILE_STATE.activity = act.code; }
  PROFILE_STATE.barangay = place ? profileKey(place) : '';
  var owner = place || (act && act.level === 'Municipal' ? { province: model.province, municipality: model.municipality, barangay: '' } : null);
  var row = act && owner && model.rows[profileKey(owner) + '|' + act.code];
  if (row && openPanel) PROFILE_STATE.panel = { row: row.key, requirement: '', kind: 'attendance' };
  profilePersist(); go('profile'); return true;
}
function profileBeforeNavigate(page) {
  if (page === 'profile' && STATE.page !== 'profile') PROFILE_ENTERING = true;
  if (STATE.page === 'profile' && page !== 'profile') {
    profileCaptureScroll();
    PROFILE_STATE.returnLink = page === 'health' || page === 'volunteers' || page === 'mrest';
    profileClosePanel(true);
  }
}
function profileCaptureScroll() {
  var body = $('profile-body'); if (!body) return;
  var key = body.getAttribute('data-profile-context'), grid = body.querySelector('.profile-grid-wrap'), side = body.querySelector('.pstepper-scroll');
  if (key) PROFILE_SCROLL[key] = { page: window.scrollY || 0, left: grid ? grid.scrollLeft : 0, top: grid ? grid.scrollTop : 0, side: side ? side.scrollLeft : 0 };
}

function profilePill(label) {
  var good = ['Encoded', 'With attendees', 'Submitted', 'MOVs ready'].indexOf(label) !== -1;
  var bad = label === 'Lacking' || label === 'Not encoded';
  var idle = label === 'Not applicable' || label.indexOf('Not assessed') === 0 || label.indexOf('Not configured') === 0;
  return '<span class="pill ' + (good ? 'good' : bad ? 'bad' : idle ? 'idle' : 'warn') + '">' + (good ? '✓ ' : idle ? '○ ' : '? ') + esc(label) + '</span>';
}
function profileButton(act, label, value, extra) { return '<button type="button" class="btn ghost btn-sm" data-act="' + act + '" data-v="' + attr(value || '') + '"' + (extra || '') + '>' + esc(label) + '</button>'; }
function profileScopeNote(r) { return r.expected ? '' : '<div class="tiny profile-scope-note">' + (r.appraisal ? 'MOV follow-up · no attendance target' : 'Outside activity target · MOV obligations retained') + '</div>'; }
function profileStageActivities(model, stage) { return model.activities.filter(function (a) { return !a.appraisal && a.stage === (stage || PROFILE_STATE.stage); }); }
function profileSequenceActivities(model) { return profileStageActivities(model).concat(PROFILE_STATE.stage === 1 ? [model.byCode.APPRAISAL] : []); }
function profileMovDue(activity) { return activity.rows.filter(function (r) { return r.group && r.group.lacking; }).length; }
/** Whole-number percentage (0–100) that never rounds up to 100% while anything is still lacking. */
function profilePctInt(rate) {
  if (rate === null || rate === undefined || !isFinite(rate) || rate <= 0) return 0;
  if (rate >= 1 - 1e-9) return Math.round(rate * 100);
  return Math.min(99, Math.round(rate * 100));
}
/** One-decimal percentage for CSV exports that never rounds up to 100 while anything is still lacking. */
function profilePct1(rate) {
  if (rate === null || rate === undefined || !isFinite(rate) || rate <= 0) return 0;
  if (rate >= 1 - 1e-9) return Math.round(rate * 1000) / 10;
  return Math.min(99.9, Math.round(rate * 1000) / 10);
}
function profilePct(count, total) { return total ? profilePctInt(count / total) + '%' : '—'; }

// ---- Segmented progress: every target slot sits in exactly one segment, ordered by how far it has progressed.
// Same completeness rule as PEA Clearance: an activity target is fully complete only when encoded, with attendees,
// every required MOV attached and (for MREST, BA1, BA2 once Volunteer List is imported) every required volunteer
// team encoded in KCIS.
function profileActivityCv(model, activity) {
  var code = (activity && activity.code) || (activity && activity.rows && activity.rows[0] && activity.rows[0].code) || '';
  if (!code || typeof PROFILE_CV_OUTPUT === 'undefined' || !PROFILE_CV_OUTPUT[code] || typeof profileCvOutput !== 'function' || !profileCvLoaded()) return null;
  var out = profileCvOutput(model, code);
  return out && out.assessed ? out : null;
}
function profileRowCvMissing(cvOut, activity, r) {
  if (!cvOut || !cvOut.assessed || !r || !r.expected) return [];
  var municipal = (activity && activity.level === 'Municipal') || !(r.place && r.place.barangay);
  var key = profileKey(r.place);
  return cvOut.teams.filter(function (t) {
    return (t.key === undefined ? municipal : !municipal && t.key === key) && !profileCvEncoded(t.status);
  });
}
function profileCvMissingLabel(missing) {
  if (!missing || !missing.length) return '';
  return 'Missing ' + (missing.length <= 2 ? missing.map(function (t) { return t.body; }).join(', ') : n(missing.length) + ' volunteer teams');
}
var PROFILE_SEGMENTS = [
  { key: 'complete', label: 'Complete', hint: 'encoded, with attendees and MOVs ready' },
  { key: 'attendees', label: 'With attendees', hint: 'MOVs not yet ready' },
  { key: 'encoded', label: 'Encoded only', hint: 'no attendees recorded' },
  { key: 'none', label: 'Not encoded', hint: 'no Activity Tracker record' }];
function profileMix(model, activity) {
  var movs = !!model.movImported && activity.requirements.length > 0;
  var cvOut = profileActivityCv(model, activity), cvs = !!cvOut;
  var m = { total: 0, complete: 0, attendees: 0, encoded: 0, none: 0, movs: movs, cvs: cvs };
  activity.rows.forEach(function (r) {
    if (!r.expected) return;
    m.total++;
    var movOk = !movs || (r.group && r.group.ready);
    var cvOk = !cvs || !profileRowCvMissing(cvOut, activity, r).length;
    if (r.withAttendees && movOk && cvOk) m.complete++;
    else if (r.withAttendees) m.attendees++;
    else if (r.encoded) m.encoded++;
    else m.none++;
  });
  return m;
}
function profileMixSum(mixes) {
  return mixes.reduce(function (t, m) {
    ['total', 'complete', 'attendees', 'encoded', 'none'].forEach(function (k) { t[k] += m[k]; });
    t.movs = t.movs || !!m.movs; t.cvs = t.cvs || !!m.cvs; return t;
  }, { total: 0, complete: 0, attendees: 0, encoded: 0, none: 0, movs: false, cvs: false });
}
function profileSegments(m) {
  if (m.movs && m.cvs) return [
    { key: 'complete', label: 'Complete', hint: 'encoded, with attendees, MOVs ready and volunteer teams encoded' },
    { key: 'attendees', label: 'With attendees', hint: 'MOVs or volunteer teams not yet complete' },
    PROFILE_SEGMENTS[2], PROFILE_SEGMENTS[3]];
  if (m.movs) return PROFILE_SEGMENTS;
  if (m.cvs) return [
    { key: 'complete', label: 'With attendees & teams', hint: 'volunteer teams encoded; MOVs not assessed here' },
    { key: 'attendees', label: 'With attendees', hint: 'volunteer teams not yet encoded (MOVs not assessed)' },
    PROFILE_SEGMENTS[2], PROFILE_SEGMENTS[3]];
  return [{ key: 'complete', label: 'With attendees', hint: 'MOVs not assessed here' }, PROFILE_SEGMENTS[2], PROFILE_SEGMENTS[3]];
}
function profileLegend(movs, cvs) {
  return '<div class="pstack-legend" aria-hidden="true">' + profileSegments({ movs: movs, cvs: !!cvs }).map(function (s) { return '<span><i class="seg-' + s.key + '"></i>' + esc(s.label) + '</span>'; }).join('') + '</div>';
}
function profileStack(m, opts) {
  opts = opts || {};
  var cls = 'pstack' + (opts.size ? ' ' + opts.size : '');
  if (!opts.tracker) return '<div class="' + cls + '">' + (opts.head ? '<div class="pstack-head"><span>Not assessed · import Activity Tracker</span></div>' : '') + '<div class="pstack-bar empty" role="img" aria-label="Not assessed: import Activity Tracker"></div></div>';
  var segs = profileSegments(m), total = m.total, pct = profilePct(m.complete, total);
  var summary = segs.map(function (s) { return s.label + ' ' + m[s.key]; }).join(', ');
  var bar = '<div class="pstack-bar' + (total ? '' : ' empty') + '" role="img" aria-label="' + attr(total ? pct + ' ' + segs[0].label.toLowerCase() + '. ' + summary + ', of ' + total + ' target' : 'No target for this stage') + '">' +
    segs.map(function (s) { return m[s.key] ? '<i class="seg-' + s.key + '" style="flex-grow:' + m[s.key] + '" title="' + attr(s.label + ': ' + m[s.key] + ' of ' + total + ' (' + s.hint + ')') + '"></i>' : ''; }).join('') + '</div>';
  // Strict measure: a target counts only when everything is done. The checklist's Overall (an average of rates) differs.
  var headText = !total ? 'No target'
    : m.movs && m.cvs ? 'fully complete · ' + n(m.complete) + ' of ' + n(total) + ' targets encoded, with attendees, required MOVs and volunteer teams'
    : m.movs ? 'fully complete · ' + n(m.complete) + ' of ' + n(total) + ' targets encoded, with attendees and every required MOV'
    : m.cvs ? 'with attendees & teams · ' + n(m.complete) + ' of ' + n(total) + ' targets (MOVs not assessed)'
    : 'with attendees · ' + n(m.complete) + ' of ' + n(total) + ' targets (MOVs not assessed)';
  var head = opts.head ? '<div class="pstack-head"><strong>' + pct + '</strong><span>' + headText + '</span></div>' : '';
  var legend = opts.legend ? '<div class="pstack-legend">' + segs.map(function (s) { return '<span><i class="seg-' + s.key + '"></i>' + esc(s.label) + ' <b>' + n(m[s.key]) + '</b></span>'; }).join('') + '</div>' : '';
  return '<div class="' + cls + '">' + head + bar + legend + '</div>';
}
// The three measures stay independent; the segmented bar is a summary of them.
function profileMeasures(model, t, stage) {
  var target = t.expected || 0;
  function part(label, v) { return '<span>' + label + ' <b>' + v + '</b></span>'; }
  function frac(v) { return n(v || 0) + '/' + n(target); }
  var movs = model.movImported && movStageAssessed(stage);
  return '<div class="pmeasures">' + part('Encoded', model.trackerImported ? frac(t.encoded) : 'Not assessed') + part('With attendees', model.trackerImported ? frac(t.complete) : 'Not assessed') +
    part('MOVs submitted', movs ? n(t.movSubmitted || 0) + '/' + n(t.movRequired || 0) + ' forms' : 'Not assessed') +
    part('MOVs ready', movs ? frac(t.movsReady) : 'Not assessed') + '</div>';
}
function profileFlag(css, text) { return '<span class="pflag ' + css + '">' + (css === 'ok' ? '✓ ' : css === 'warn' ? '? ' : '! ') + esc(text) + '</span>'; }

// ---- MOV states, shared by the barangay list and both checklists.
var PROFILE_GLYPH = { ok: '✓', review: '?', due: '✗', partial: '◐', pending: '○', na: '–', none: '·' };
var PROFILE_TILE_LABEL = { ok: 'Submitted', due: 'Lacking (due)', partial: 'In progress', pending: 'Not yet due', na: 'Not applicable', none: 'Not assessed' };
function profileReqCss(status) { return { 'Submitted': 'ok', 'Lacking': 'due', 'Pending activity': 'pending', 'Not applicable': 'na' }[status] || 'none'; }
function profileGroupState(model, r) {
  var g = r.group; if (!g) return null;
  if (!model.movImported) return { css: 'none', label: 'Not assessed', text: '' };
  var text = g.submitted + '/' + g.required;
  if (g.ready) return { css: 'ok', label: 'MOVs ready', text: text };
  if (g.lacking) return { css: 'due', label: 'MOV backlog · due', text: text };
  if (g.submitted) return { css: 'partial', label: 'In progress', text: text };
  return { css: 'pending', label: 'Not yet due', text: text };
}
function profileFirstOpenReq(r) {
  var g = r.group; if (!g || !g.requirements.length) return '';
  var open = g.requirements.filter(function (q) { return q.status !== 'Submitted' && q.status !== 'Not applicable'; })[0];
  return (open || g.requirements[0]).id;
}
function profileTileLegend(keys) {
  return '<div class="pmap-legend" aria-label="MOV status legend">' + keys.map(function (k) { return '<span><i class="pmap-tile pt-' + k + '" aria-hidden="true">' + PROFILE_GLYPH[k] + '</i>' + esc(PROFILE_TILE_LABEL[k]) + '</span>'; }).join('') + '</div>';
}
function profileReqTile(r, def, status, extraClass) {
  var css = profileReqCss(status), title = r.name + ' · ' + def.name + ': ' + status;
  return '<button type="button" id="' + attr('profile-cell-' + encodeURIComponent(r.key + '|' + def.id)) + '" class="pmap-tile pt-' + css + (extraClass ? ' ' + extraClass : '') + '" data-act="profile-cell" data-row="' + attr(r.key) + '" data-requirement="' + attr(def.id) + '" title="' + attr(title) + '" aria-label="' + attr(title) + '"><span aria-hidden="true">' + PROFILE_GLYPH[css] + '</span></button>';
}
function profileChip(act, value, label, count, active) {
  return '<button type="button" class="pchip' + (active ? ' active' : '') + '" data-act="' + act + '" data-v="' + attr(value) + '" aria-pressed="' + !!active + '">' + esc(label) + (count === null || count === undefined ? '' : ' <b>' + n(count) + '</b>') + '</button>';
}

function profileStepState(model, m) {
  if (!model.trackerImported || !m.total) return 'idle';
  if (m.complete === m.total) return 'done';
  return m.none === m.total ? 'todo' : 'active';
}
// Horizontal stepper: the activity sequence left to right; the selected step's barangays render below it.
function profileStepperHtml(model) {
  var steps = profileSequenceActivities(model).map(function (a) {
    var selected = PROFILE_STATE.activity === a.code, m = profileMix(model, a), due = (model.trackerImported && !a.appraisal ? a.tally.backlog : 0) + (model.trackerImported && model.movImported ? profileMovDue(a) : 0);
    var state = a.appraisal ? 'followup' : profileStepState(model, m), body;
    if (a.appraisal) {
      var gs = profileGroupState(model, a.rows[0]);
      body = '<span class="pstep-meta">MOVs ' + esc(gs && gs.text ? gs.text : gs ? gs.label : '—') + '</span>';
    } else body = profileDonuts(model, a);
    return '<li class="pstep ' + state + (selected ? ' selected' : '') + '"><button type="button" data-act="profile-activity" data-v="' + attr(a.code) + '" aria-current="' + (selected ? 'step' : 'false') + '" title="' + attr(a.label) + '">' +
      '<span class="pstep-marker" aria-hidden="true">' + (state === 'done' ? '✓' : a.appraisal ? '+' : esc(a.seq)) + '</span>' +
      '<span class="pstep-level">' + (a.appraisal ? 'Follow-up' : esc(a.level)) + '</span><span class="pstep-label">' + esc(a.label) + '</span>' + body +
      (due ? '<span class="pstep-due">! ' + n(due) + ' due</span>' : '') + '</button></li>';
  }).join('');
  return '<section class="pstepper-card" aria-label="Stage ' + PROFILE_STATE.stage + ' activity sequence"><div class="pstepper-head"><h3>Stage ' + PROFILE_STATE.stage + ' activity sequence</h3>' + profileDonutLegend(model.movImported && movStageAssessed(PROFILE_STATE.stage)) + '</div><div class="pstepper-scroll"><ol class="pstepper">' + steps + '</ol></div></section>';
}
function profileDefaultActivity(model) {
  var acts = profileStageActivities(model);
  var open = acts.filter(function (a) { var m = profileMix(model, a); return model.trackerImported && m.total && m.complete < m.total; })[0];
  return (open || acts[0] || {}).code || '';
}
