const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname, '..');

function context() {
  const c = { console, document: { addEventListener() {} }, prefs: () => ({}), savePrefs() {}, today: () => '2026-12-09' };
  c.window = c; vm.createContext(c);
  ['src/router.js','src/actions.js','vendor/monitor/Code.js', 'src/clearance.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), c, { filename: f }));
  return c;
}

// A model in the profileModel shape: two barangays (Alpha prioritized, Beta not) and every Stage 1–2 activity.
const READY = { ready: true, submitted: 3, required: 3, requirements: [{ name: 'Minutes', status: 'Submitted' }, { name: 'Attendance', status: 'Submitted' }] };
function model(c, over) {
  over = over || {};
  const places = [{ barangay: 'Alpha', stage2Prio: true }, { barangay: 'Beta', stage2Prio: false }];
  const activities = c.DEFAULT_ACTIVITIES.filter(a => a.stage <= 2).map(a => {
    const municipal = a.level === 'Municipal';
    const rows = (municipal ? [{ barangay: '' }] : places).map(p => {
      const row = { place: { barangay: p.barangay }, expected: !a.prioOnly || p.stage2Prio === true, encoded: true, withAttendees: true, group: READY };
      const tweak = over[a.code + '|' + (p.barangay || 'M')];
      return tweak ? Object.assign(row, tweak) : row;
    });
    return { code: a.code, seq: a.seq, label: a.label, level: a.level, stage: a.stage, rows };
  });
  activities.push({ code: 'APPRAISAL', appraisal: true, level: 'Municipal', rows: [{ place: { barangay: '' }, expected: false, encoded: false }] });
  return { municipality: 'Town', province: 'Prov', trackerImported: over.tracker !== false, movImported: over.movs !== false, barangays: places, activities };
}
const CEF = { name: 'A. Facilitator', role: 'CEF', barangays: ['Alpha'] };
const AC = { name: 'B. Coordinator', role: 'AC', barangays: [] };

test('default rules: MO to MTDR, the MTDR basic only, O&M groups and the appraisal not covered', () => {
  const c = context(), r = c.clearanceRules({});
  ['MREST', 'BA1', 'PROFILE', 'WALK', 'MAP', 'FGD', 'BPRVA', 'MRP', 'BDC', 'BA2', 'TR_CSPMC', 'SPDW', 'BA3'].forEach(code => assert.equal(r[code], 'full', code));
  assert.equal(r.TDR, 'basic');
  assert.equal(r.FOMG, 'off');
  assert.equal(r.APPRAISAL, 'off');
  assert.equal(c.clearanceRules({ TDR: 'full', BA1: 'off', APPRAISAL: 'full' }).TDR, 'full');
  assert.equal(c.clearanceRules({ BA1: 'off' }).BA1, 'off');
  assert.equal(c.clearanceRules({ APPRAISAL: 'full' }).APPRAISAL, 'off');
  assert.equal(c.clearanceRules({ BA1: 'bogus' }).BA1, 'full');
});

test('a CEF with every covered activity complete can be signed', () => {
  const c = context(), res = c.clearanceEvaluate(model(c), CEF, c.clearanceRules({}), '2026-12-09');
  assert.equal(res.verdict, 'sign');
  assert.equal(res.failed.length, 0);
  // Barangay activities only: 1st BA, the four PRVA steps, BRVA, BDC, 2nd and 3rd BA in Alpha.
  assert.equal(res.checked, 9);
  assert.ok(res.passed.every(p => !p.municipal));
});

test('a missing MOV blocks signing and the gap names the form', () => {
  const c = context();
  const m = model(c, { 'BA1|Alpha': { group: { ready: false, requirements: [{ name: 'Minutes', status: 'Submitted' }, { name: 'Barangay Household participation form', status: 'Lacking' }, { name: 'Year 2/3', status: 'Not applicable' }] } } });
  const res = c.clearanceEvaluate(m, CEF, c.clearanceRules({}));
  assert.equal(res.verdict, 'do-not-sign');
  assert.equal(res.failed.length, 1);
  assert.equal(res.failed[0].code, 'BA1');
  assert.deepEqual(Array.from(res.failed[0].gaps[0].forms), ['Barangay Household participation form']);
});

test('no attendees fails a complete-rule activity', () => {
  const c = context(), res = c.clearanceEvaluate(model(c, { 'WALK|Alpha': { withAttendees: false } }), CEF, c.clearanceRules({}));
  assert.equal(res.verdict, 'do-not-sign');
  assert.equal(res.failed[0].gaps[0].kind, 'attendees');
});

test('the MTDR passes on basic details alone and fails when not encoded', () => {
  const c = context();
  const basic = model(c, { 'TDR|M': { withAttendees: false, group: { ready: false, requirements: [{ name: 'MResT Technical Review Checklist', status: 'Lacking' }] } } });
  assert.equal(c.clearanceEvaluate(basic, AC, c.clearanceRules({})).verdict, 'sign');
  assert.equal(c.clearanceEvaluate(basic, AC, c.clearanceRules({ TDR: 'full' })).verdict, 'do-not-sign');
  const missing = c.clearanceEvaluate(model(c, { 'TDR|M': { encoded: false, withAttendees: false } }), AC, c.clearanceRules({}));
  assert.equal(missing.verdict, 'do-not-sign');
  assert.deepEqual(Array.from(missing.failed, f => f.code), ['TDR']);
  assert.equal(missing.failed[0].gaps[0].kind, 'encoding');
});

test('a CEF is not held to municipal activities; an AC is, with every barangay', () => {
  const c = context(), m = model(c, { 'MRP|M': { encoded: false } });
  assert.equal(c.clearanceEvaluate(m, CEF, c.clearanceRules({})).verdict, 'sign');
  const ac = c.clearanceEvaluate(m, AC, c.clearanceRules({}));
  assert.equal(ac.verdict, 'do-not-sign');
  assert.deepEqual(Array.from(ac.failed, f => f.place), ['Town (municipal)']);
  // Alpha: 9 barangay activities; Beta (not prioritized): 7, the BDC Meeting included; municipal: 5 (MResT, MRP, CSPMC training, SPDW, MTDR).
  assert.equal(ac.checked, 21);
});

test('a barangay outside the CEF assignment is ignored', () => {
  const c = context(), res = c.clearanceEvaluate(model(c, { 'BA1|Beta': { encoded: false } }), CEF, c.clearanceRules({}));
  assert.equal(res.verdict, 'sign');
});

test('prioritized-only activities do not count in a non-prioritized barangay', () => {
  const c = context(), m = model(c, { 'BA2|Beta': { encoded: false }, 'BA3|Beta': { encoded: false } });
  const res = c.clearanceEvaluate(m, { name: 'C', role: 'CEF', barangays: ['Beta'] }, c.clearanceRules({}));
  assert.equal(res.verdict, 'sign');
  assert.equal(res.notApplicable, 2);
  assert.equal(res.checked, 7);
});

test('the BDC Meeting is held in every barangay, prioritized or not', () => {
  const c = context(), m = model(c, { 'BDC|Beta': { encoded: false } });
  const res = c.clearanceEvaluate(m, { name: 'C', role: 'CEF', barangays: ['Beta'] }, c.clearanceRules({}));
  assert.equal(res.verdict, 'do-not-sign');
  assert.deepEqual(Array.from(res.failed, f => f.code), ['BDC']);
});

test('a covered activity not yet encoded blocks signing', () => {
  const c = context(), res = c.clearanceEvaluate(model(c, { 'BA3|Alpha': { encoded: false, withAttendees: false, group: { ready: false, requirements: [] } } }), CEF, c.clearanceRules({}));
  assert.equal(res.verdict, 'do-not-sign');
  assert.equal(res.failed[0].gaps[0].text, 'Basic details not encoded');
});

test('a PEO exclusion holds only while the excluded gaps stay the same', () => {
  const c = context();
  const lacking = { group: { ready: false, requirements: [{ name: 'Barangay Household participation form', status: 'Lacking' }] } };
  const before = c.clearanceEvaluate(model(c, { 'BA1|Alpha': lacking }), CEF, c.clearanceRules({}));
  const it = before.failed[0], key = c.clearanceItemKey(it), ex = { [key]: c.clearanceGapSig(it) };
  const eff = c.clearanceApplyExclusions(before, ex);
  assert.equal(eff.verdict, 'sign'); assert.equal(eff.excluded.length, 1); assert.equal(before.failed.length, 1, 'the evaluation itself is not changed');
  // Attendees go missing later: a new gap, so the exclusion lapses and the item is lacking again, flagged.
  const after = c.clearanceEvaluate(model(c, { 'BA1|Alpha': Object.assign({ withAttendees: false }, lacking) }), CEF, c.clearanceRules({}));
  const eff2 = c.clearanceApplyExclusions(after, ex);
  assert.equal(eff2.verdict, 'do-not-sign'); assert.equal(eff2.excluded.length, 0); assert.equal(eff2.failed[0].staleExclusion, true);
  // An exclusion saved before signatures (a bare true) still holds, and the next check stores the gaps it has then.
  assert.equal(c.clearanceApplyExclusions(after, { [key]: true }).verdict, 'sign');
  assert.equal(c.clearanceRefreshExclusions(after, { [key]: true })[key], c.clearanceGapSig(after.failed[0]));
  // Once the item is complete the exclusion is dropped, so a gap that returns later is seen afresh.
  const done = c.clearanceEvaluate(model(c), CEF, c.clearanceRules({}));
  assert.deepEqual(Object.keys(c.clearanceRefreshExclusions(done, ex)), []);
});

test('activities set to not covered are skipped', () => {
  const c = context(), m = model(c, { 'BA3|Alpha': { encoded: false } });
  assert.equal(c.clearanceEvaluate(m, CEF, c.clearanceRules({ BA3: 'off' })).verdict, 'sign');
});

test('without the tracker, or without MOVs under a complete rule, it cannot be assessed', () => {
  const c = context();
  const noTracker = c.clearanceEvaluate(model(c, { tracker: false }), CEF, c.clearanceRules({}));
  assert.equal(noTracker.verdict, 'cannot-assess');
  assert.match(noTracker.reason, /Activity Tracker/);
  const noMovs = c.clearanceEvaluate(model(c, { movs: false }), CEF, c.clearanceRules({}));
  assert.equal(noMovs.verdict, 'cannot-assess');
  assert.match(noMovs.reason, /MOVs/);
  // Only basic rules apply: the MOV export is not needed.
  const basicOnly = {}; c.DEFAULT_ACTIVITIES.forEach(a => { basicOnly[a.code] = 'off'; }); basicOnly.TDR = 'basic';
  assert.equal(c.clearanceEvaluate(model(c, { movs: false }), AC, c.clearanceRules(basicOnly)).verdict, 'sign');
  assert.equal(c.clearanceEvaluate(model(c), { name: 'D', role: 'CEF', barangays: [] }, c.clearanceRules({})).verdict, 'cannot-assess');
});

test('a chosen barangay missing from the municipality is reported', () => {
  const c = context(), res = c.clearanceEvaluate(model(c), { name: 'E', role: 'CEF', barangays: ['Alpha', 'Gamma'] }, c.clearanceRules({}));
  assert.deepEqual(Array.from(res.unknownBarangays), ['Gamma']);
});

test('the build inlines the clearance module and the app routes its page', () => {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'app.html'), 'utf8'), build = fs.readFileSync(path.join(ROOT, 'build.js'), 'utf8');
  assert.ok(html.includes('/*@@CLEARANCE@@*/'));
  assert.ok(html.includes('data-page="clearance"') && html.includes('id="clr-body"'));
  assert.ok(build.includes("'clearance.js'"));
  // The module claims its own page and its own data-act namespace, rather than
  // the app shell naming it in an if/else.
  const c = context();
  assert.equal(c.registeredPages().join(','), 'clearance');
  assert.equal(c.pageFor('clearance').owner, 'clearance.js');
  assert.equal(c.registeredActions().map(a => a.pattern + '=' + a.owner).join(','), 'clr-=clearance.js');
  assert.equal(c.actionOwnerFor('clr-print').owner, 'clearance.js');
  assert.equal(c.actionOwnerFor('kpi-export'), null);
});

test('the promissory note names the person, area, items and date, and asks only for what is lacking', () => {
  const c = context();
  const res = c.clearanceEvaluate(model(c, { 'FGD|Alpha': { group: { ready: false, requirements: [{ name: 'Consolidated FGD output', status: 'Lacking' }] } } }), CEF, c.clearanceRules({}), '2026-12-09');
  const text = c.clearancePromissoryText(res, '2026-12-16');
  assert.match(text, /^I, A\. Facilitator, Community Empowerment Facilitator assigned to Barangay Alpha, Town, Prov,/);
  assert.match(text, /the item listed below, required for my ACT clearance, is not yet complete in KCIS as of December 9, 2026\./);
  assert.match(text, /I promise to upload the required MOVs in KCIS on or before December 16, 2026\./);
  const many = c.clearanceEvaluate(model(c, { 'MRP|M': { encoded: false }, 'BA1|Alpha': { withAttendees: false } }), AC, c.clearanceRules({}), '2026-12-09');
  const t2 = c.clearancePromissoryText(many, '2027-01-05');
  assert.match(t2, /Area Coordinator assigned to the Municipality of Town, Prov/);
  assert.match(t2, /the 2 items listed below, .* are not yet complete/);
  assert.match(t2, /promise to encode the basic details, encode the attendees and upload the required MOVs|promise to encode the basic details and encode the attendees/);
  assert.equal(c.clearanceAddDays('2026-12-28', 7), '2027-01-04');
  assert.equal(c.clearanceNiceDate('2027-01-04'), 'January 4, 2027');
});

// The volunteer teams each activity forms, in profileCvOutput's shape; every team encoded unless overridden.
function teams(over) {
  over = over || {};
  const t = (place, body) => ({ place, body, status: over[place + '|' + body] || 'Encoded', reasons: over[place + '|' + body] === 'Needs fixing' ? ['no Chairperson'] : [] });
  return { assessed: over.assessed !== false, byCode: {
    MREST: [t('Town (municipal)', 'MResT')],
    BA1: ['Alpha', 'Beta'].flatMap(b => [t(b, 'BResT'), t(b, 'SFMSC')]),
    BA2: [t('Alpha', 'CSPMC'), t('Alpha', 'BAC')] } };
}
const PEA = { name: 'C. Encoder', role: 'PEA', barangays: [] };

test('a PEA answers for the whole municipality like an AC, plus the volunteer teams being encoded', () => {
  const c = context(), rules = c.clearanceRules({});
  const ok = c.clearanceEvaluate(model(c), PEA, rules, '2026-12-09', teams());
  assert.equal(ok.verdict, 'sign');
  assert.equal(ok.checked, c.clearanceEvaluate(model(c), AC, rules, '2026-12-09').checked, 'same activities as an AC');
  assert.equal(ok.usesVolunteers, true);
  const bad = c.clearanceEvaluate(model(c), PEA, rules, '2026-12-09', teams({ 'Beta|SFMSC': 'Needs fixing', 'Town (municipal)|MResT': 'Not encoded', 'Alpha|BAC': 'Not encoded' }));
  assert.equal(bad.verdict, 'do-not-sign');
  const gap = (code, place) => { const f = bad.failed.find(f => f.code === code && f.place === place); return f && f.gaps.find(g => g.kind === 'volunteers').text; };
  assert.equal(gap('BA1', 'Beta'), undefined, 'a team that is encoded but breaks a composition rule still counts');
  assert.equal(gap('MREST', 'Town (municipal)'), 'Volunteer teams not encoded: MResT');
  assert.equal(gap('BA2', 'Alpha'), 'Volunteer teams not encoded: BAC');
  assert.equal(bad.failed.length, 2);
  // An AC or CEF is never held to the volunteer teams, even when they are given.
  assert.equal(c.clearanceEvaluate(model(c), AC, rules, '2026-12-09', teams({ 'Alpha|BResT': 'Not encoded' })).verdict, 'sign');
  // Without the Volunteer List a PEA cannot be assessed.
  const none = c.clearanceEvaluate(model(c), PEA, rules, '2026-12-09', teams({ assessed: false }));
  assert.equal(none.verdict, 'cannot-assess');
  assert.match(none.reason, /Volunteer List/);
  assert.equal(c.clearanceRoleTitle('PEA'), 'PEA (Encoder)');
  assert.match(c.clearancePromissoryText(bad, '2026-12-16'), /PEA \(Encoder\) assigned to the Municipality of Town, Prov.*encode the volunteer teams in KCIS/);
});

test('the verdict is about whether the work is complete, not about signing', () => {
  const c = context();
  // The tool reports the finding; signing stays the approver&rsquo;s decision, so it never tells anyone to sign.
  assert.equal(c.CLEARANCE_VERDICT.sign.label, 'CLEARED');
  assert.equal(c.CLEARANCE_VERDICT['do-not-sign'].label, 'NOT CLEARED');
  assert.equal(c.CLEARANCE_VERDICT['cannot-assess'].label, 'CANNOT ASSESS');
  Object.keys(c.CLEARANCE_VERDICT).forEach(k => {
    assert.doesNotMatch(c.CLEARANCE_VERDICT[k].label, /SIGN/i, k + ' does not tell anyone whether to sign');
  });
  // The keys stay as they are: saved staff rows carry them.
  assert.deepEqual(Array.from(Object.keys(c.CLEARANCE_VERDICT)), ['sign', 'do-not-sign', 'cannot-assess']);
});

test('lacking items include a PEO III Remarks input after What is lacking and carry into printed clearance and promissory note', () => {
  const saved = { clearance: { rules: {}, staff: [] } };
  const c = context();
  c.prefs = () => saved;
  c.savePrefs = p => { saved.clearance = p.clearance; };
  c.esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  c.attr = c.esc;
  c.n = v => String(v == null ? '' : v);
  c.icon = () => '';
  c.profileIndex = () => ({ acts: c.DEFAULT_ACTIVITIES.filter(a => a.stage <= 2) });

  const res = c.clearanceEvaluate(model(c, { 'FGD|Alpha': { group: { ready: false, requirements: [{ name: 'Consolidated FGD output', status: 'Lacking' }] } } }), CEF, c.clearanceRules({}), '2026-12-16');
  const staffId = [c.normKey(CEF.name), CEF.role, c.normKey(res.province), c.normKey(res.municipality)].join('|');
  saved.clearance.staff.push({ id: staffId, name: CEF.name, role: CEF.role, province: res.province, municipality: res.municipality, barangays: CEF.barangays, verdict: res.verdict, checkedOn: res.asOf, remarks: {} });
  c.CLEARANCE_UI.result = res;
  c.CLEARANCE_UI.remarks = {};

  const key = c.clearanceItemKey(res.failed[0]);
  c.clearanceSaveItemRemark(key, 'Submitted hard copy; pending KCIS upload');
  assert.equal(saved.clearance.staff[0].remarks[key], 'Submitted hard copy; pending KCIS upload');

  const cardHtml = c.clearanceResultCard();
  assert.match(cardHtml, /<th>What is lacking<\/th><th class="clr-remark-col">PEO III Remarks<\/th>/);
  assert.match(cardHtml, /data-clr-remark="FGD\|alpha" value="Submitted hard copy; pending KCIS upload"/);

  const slipHtml = c.clearancePrintHtml();
  assert.match(slipHtml, /<th>What is lacking<\/th><th class="clr-p-remarks">PEO III Remarks<\/th>/);
  assert.match(slipHtml, /Submitted hard copy; pending KCIS upload/);

  const pnHtml = c.clearancePromissoryHtml(res, { issued: '2026-12-16', due: '2026-12-23', remarks: '' });
  assert.match(pnHtml, /<th>What is lacking<\/th><th class="clr-p-remarks">PEO III Remarks<\/th>/);
  assert.match(pnHtml, /Submitted hard copy; pending KCIS upload/);
});

test('PEOs can exclude and restore lacking items after remarks, updating verdict, promissory note, and printed clearance', () => {
  const saved = { clearance: { rules: {}, staff: [] } };
  const c = context();
  c.prefs = () => saved;
  c.savePrefs = p => { saved.clearance = p.clearance; };
  c.esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  c.attr = c.esc;
  c.n = v => String(v == null ? '' : v);
  c.icon = () => '';
  c.profileIndex = () => ({ acts: c.DEFAULT_ACTIVITIES.filter(a => a.stage <= 2) });

  const res = c.clearanceEvaluate(
    model(c, {
      'FGD|Alpha': { group: { ready: false, requirements: [{ name: 'Consolidated FGD output', status: 'Lacking' }] } },
      'WALK|Alpha': { encoded: false }
    }),
    CEF,
    c.clearanceRules({}),
    '2026-12-16'
  );
  const staffId = [c.normKey(CEF.name), CEF.role, c.normKey(res.province), c.normKey(res.municipality)].join('|');
  saved.clearance.staff.push({ id: staffId, name: CEF.name, role: CEF.role, province: res.province, municipality: res.municipality, barangays: CEF.barangays, verdict: res.verdict, checkedOn: res.asOf, remarks: {}, excluded: {} });
  c.CLEARANCE_UI.result = res;
  c.CLEARANCE_UI.remarks = {};
  c.CLEARANCE_UI.excluded = {};

  const k1 = c.clearanceItemKey(res.failed[0]);
  const k2 = c.clearanceItemKey(res.failed[1]);

  // Initial card shows Exclude button after PEO III Remarks
  let card = c.clearanceResultCard();
  assert.match(card, /data-act="clr-exclude"/);
  assert.match(card, /NOT CLEARED/);

  // Exclude 1 of 2 items -> still NOT CLEARED, 1 lacking + 1 excluded, Promissory Note includes only the remaining lacking item
  c.clearanceSaveItemRemark(k1, 'Under RPMO consideration');
  c.clearanceSetItemExcluded(k1, true);
  assert.equal(saved.clearance.staff[0].verdict, 'do-not-sign');
  card = c.clearanceResultCard();
  assert.match(card, /Lacking \(1\)/);
  assert.match(card, /Excluded by PEO \(1\)/);
  assert.match(card, /data-act="clr-restore"/);
  const pnHtml = c.clearancePromissoryHtml(res, { issued: '2026-12-16', due: '2026-12-23', remarks: '' });
  assert.match(pnHtml, /the item listed below/);
  assert.doesNotMatch(pnHtml, /Under RPMO consideration/);

  // Exclude the second item too -> verdict flips to CLEARED and printed slip documents excluded items
  c.clearanceSetItemExcluded(k2, true);
  assert.equal(saved.clearance.staff[0].verdict, 'sign');
  card = c.clearanceResultCard();
  assert.match(card, /CLEARED/);
  assert.doesNotMatch(card, /data-act="clr-pn-open"/);
  const slip = c.clearancePrintHtml();
  assert.match(slip, /CLEARED/);
  assert.match(slip, /Excluded items \(PEO consideration\)/);
  assert.match(slip, /Under RPMO consideration/);

  // Restore reverses back to NOT CLEARED
  c.clearanceSetItemExcluded(k2, false);
  assert.equal(saved.clearance.staff[0].verdict, 'do-not-sign');
});
