const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.join(__dirname,'..');
function context() {
  const c = {console, TextDecoder, TextEncoder, Blob, Response, Date, DataView, Uint8Array, ArrayBuffer, setTimeout, clearTimeout,
    document:{addEventListener(){}}, navigator:{}, STATE:{computed:false, stage:1, page:'profile'}, S:{overview:null}, LOADED:{}, IMPORT_ERRORS:[],
    preferences:{}, prefs:()=>c.preferences, savePrefs:p=>{c.preferences=p;}, today:()=> '2026-11-05',
    isMunicipalUser:()=>c.preferences.role==='pea_mdm', homeKey:()=>c.preferences.homeKey||'',
    $:()=>null, toast(){}, go(){}, renderStatus(){}, loadReferenceTables(){},setTabsEnabled(){},renderImport(){},updateTabBadges(){},
    n:v=>v==null?'—':String(v),normSearch:v=>String(v||'').trim().toLowerCase(), BUILT_IN:{monitorVersion:'test'}, PEOPLE:null};
  // Same as app.js, which this context does not load.
  c.icon=()=>'<span class="ico"></span>';
  c.pctText=v=>v===null||v===undefined?'—':(Math.round(v*1000)/10).toFixed(1)+'%';
  c.baselineMunis=()=>c.profileIndex().base.muniList.map(m=>({province:m.province,municipality:m.municipality,barangays:m.barangays}));
  c.activityProgressSum=items=>items.reduce((t,x)=>{['expected','encoded','complete','movsReady','movSubmitted','movRequired','movBacklog'].forEach(k=>{t[k]+=x[k]||0;});return t;},{expected:0,encoded:0,complete:0,movsReady:0,movSubmitted:0,movRequired:0,movBacklog:0});
  c.window=c;vm.createContext(c);
  ['src/router.js','src/actions.js','vendor/monitor/Code.js','vendor/monitor/Store.js','vendor/monitor/WebApp.js','src/runtime.js','src/activity-tracker.js','src/mov-core.js','src/people-core.js','src/volunteers.js','src/brest.js','src/cspmc.js','src/mrest.js','src/people.js','src/verify.js','src/mov-ui.js','src/profile-core.js','src/profile-checklists.js','src/profile-directory.js','src/profile-views.js','src/profile-print.js','src/municipality-profile.js'].forEach(f=>vm.runInContext(fs.readFileSync(path.join(ROOT,f),'utf8'),c,{filename:f}));
  c.TABS.Baseline={headers:['Province','Municipality','Barangay','Monitored','Stage 2 Prioritized','lib_city.code_correspondence','lib_brgy.code_correspondence'],rows:[
    ['Province A','Town','Village A','Yes','Yes','1000','1001'],['Province A','Town','Village B','Yes','No','1000','1002'],['Province B','Town','Other village','Yes','Yes','2000','2001']]};
  c.TABS.Activities={headers:['Seq','Code','KCIS Name','Label','Level','Households','Field conduct','Stage','Prioritized'],rows:c.DEFAULT_ACTIVITIES.map(a=>[a.seq,a.code,a.name,a.label,a.level,a.households?'Yes':'No',a.field,a.stage,a.prioOnly?'Yes':'No'])};
  return c;
}
function tracker(c, changes={}) {
  const values={Region:'Region',Province:'Province A','City / Municipality':'Town',Barangay:'Village A',Modality:'PCRP','CRIP/MC09 Activity':'1st BA','Activity Title':'Assembly',
    'Actual Start':'2026-10-01','Actual End':'2026-10-02','Participants - Male':3,'Participants - Female':7,'Participants - Unspecified':0,'Participants - Total':10,...changes};
  return Array.from(c.ACTIVITY_TRACKER_HEADERS,h=>values[h]??'');
}
function attachment(c,type='29',changes={}) {
  const values={'Province Name':'Province A','City Name':'Town','Barangay Name':'Village A',Activity_ID:2,Activity_Category:'1st BA','Date Start':'2026-10-01','Date End':'2026-10-02',Attachment_Type_ID:type,'File Name':c.MOV_TYPES[type]||'Uncertain document','File Path':'attachments/'+type+'.pdf','lib_city.code_correspondence':'1000','lib_brgy.code_correspondence':'1001',...changes};
  return Array.from(c.MOV_HEADERS,h=>values[h]??'');
}
function load(c, trs=[tracker(c)], movs) {
  c.TABS.Raw_Activity_Tracker={headers:Array.from(c.ACTIVITY_TRACKER_HEADERS),rows:trs};c.LOADED.activityTracker={};
  if(movs!==undefined){c.TABS.Raw_MOVs={headers:Array.from(c.MOV_HEADERS),rows:movs};c.LOADED.movs={};}
  c.computeAll('2026-11-05');c.STATE.computed=true;c.S.overview=c.apiOverview('');return c.profileModel('Province A|Town');
}
const plain=v=>JSON.parse(JSON.stringify(v));

test('swimlane uses Actual End independently of attendance and counts each target once',()=>{
 const c=context(),mrest=c.DEFAULT_ACTIVITIES.find(a=>a.code==='MREST').name;
 const m=load(c,[tracker(c,{Barangay:'','CRIP/MC09 Activity':mrest}),tracker(c,{'Participants - Total':0}),tracker(c,{'Participants - Total':0}),tracker(c,{Barangay:'Village B','Actual End':''})]);
 const d=c.profileSwimlaneData(m),ba=d.cells.find(x=>x.activity.code==='BA1');
 assert.equal(d.current,'BA1');assert.equal(ba.target,2);assert.equal(ba.completed,1);assert.equal(ba.status,'partial');
 assert.equal(m.byCode.BA1.tally.complete,1,'existing attendance metric remains independent');
 assert.equal(d.cells[0].status,'complete');assert.equal(d.cells.some(x=>x.activity.appraisal),false);
});

test('swimlane keeps the first gap while displaying later completions and rejects invalid dates',()=>{
 const c=context(),m=load(c,[tracker(c),tracker(c,{Barangay:'Village B'}),tracker(c,{'CRIP/MC09 Activity':c.DEFAULT_ACTIVITIES.find(a=>a.code==='PROFILE').name,'Actual End':'2026-02-30'})]);
 const d=c.profileSwimlaneData(m);
 assert.equal(d.current,'MREST');assert.equal(d.cells.find(x=>x.activity.code==='BA1').status,'complete');
 assert.equal(d.cells.find(x=>x.activity.code==='PROFILE').completed,0);
 for (const date of ['',null,'nonsense','2026-13-01','2026-02-30']) {
   m.byCode.BA1.rows[0].attendance.dateEnd=date;
   assert.equal(c.profileSwimlaneData(m).cells.find(x=>x.activity.code==='BA1').completed,1,String(date));
 }
 c.esc=v=>String(v??'');c.attr=c.esc;
 const html=c.profileSwimlaneHtml(c.profileDirectoryRows());
 assert.match(html,/aria-current="step"/);assert.match(html,/data-code="BA1"/);assert.match(html,/Actual End/);
});

test('swimlane respects priority targets, stage changes and zero-target activities',()=>{
 const c=context(),m=load(c,[]),ba2=c.DEFAULT_ACTIVITIES.find(a=>a.code==='BA2');
 load(c,[tracker(c,{'CRIP/MC09 Activity':ba2.name}),tracker(c,{Barangay:'Village B','CRIP/MC09 Activity':ba2.name})]);
 const fresh=c.profileModel(m.key),d=c.profileSwimlaneData(fresh,2);
 assert.equal(d.cells[0].target,1);assert.equal(d.cells[0].completed,1);assert.equal(d.current,'TR_CSPMC');
 assert.ok(d.cells.every(x=>x.activity.stage===2));
 fresh.byCode.BA2.rows.forEach(r=>r.expected=false);
 assert.equal(c.profileSwimlaneData(fresh,2).current,'TR_CSPMC');
 fresh.activities.filter(a=>a.stage===2).forEach(a=>a.rows.forEach(r=>r.expected=false));
 assert.equal(c.profileSwimlaneData(fresh,2).status,'na');assert.equal(c.profileSwimlaneData(fresh,2).current,'');
});

test('swimlane finishes only when every applicable activity is completed',()=>{
 const c=context();
 const trs=c.DEFAULT_ACTIVITIES.filter(a=>a.stage===1).flatMap(a=>(a.level==='Municipal'?['']:a.prioOnly?['Village A']:['Village A','Village B']).map(b=>tracker(c,{Barangay:b,'CRIP/MC09 Activity':a.name})));
 const m=load(c,trs),d=c.profileSwimlaneData(m);
 assert.equal(d.status,'complete');assert.equal(d.current,'');
 c.esc=v=>String(v??'');c.attr=c.esc;
 // Across all stages the same municipality has cleared Stage 1 and waits at the first Stage 2 activity.
 const whole=c.profileSwimlaneData(m,'all');assert.equal(whole.cells.length,c.DEFAULT_ACTIVITIES.length);assert.equal(whole.status,'active');assert.equal(whole.current,'BA2');
 assert.equal(c.profileRaceStanding(whole).position,d.cells.length);
 let html=c.profileSwimlaneHtml(c.profileDirectoryRows());
 assert.doesNotMatch(html,/class="psw-finished-marker"/);assert.match(html,/style="grid-column:span 9">Stage 1</);assert.match(html,/class="psw-leg psw-leg-start" style="grid-column:span 6">Stage 2</);
 assert.match(html,/psw-current psw-leg-start" data-act="profile-dir-cell" data-v="Province A\|Town" data-code="BA2"/);assert.match(html,/All stages complete/);
 c.PROFILE_DIR.scope='stage';
 assert.match(c.profileSwimlaneHtml(c.profileDirectoryRows()),/class="psw-finished-marker"/);
 m.byCode.MREST.rows[0].attendance.dateEnd=null;
 assert.equal(c.profileSwimlaneData(m).status,'active');assert.equal(c.profileSwimlaneData(m).current,'MREST');
});

test('swimlane race places run without gaps: municipalities level with each other share a place and the next one follows',()=>{
 const c=context();
 const positions={A:3,B:2,C:2,D:1,E:1,F:0.5};
 c.profileSwimlaneData=model=>model;c.profileRaceStanding=model=>({racing:model.municipality!=='G',position:positions[model.municipality]||0,overall:0});
 const rows=['D','B','A','F','C','E','G'].map(k=>({key:k,model:{province:'P',municipality:k}}));
 const field=c.profileRaceField(rows),rank=Object.fromEntries(field.map(f=>[f.entry.key,f.rank]));
 assert.deepEqual(rank,{A:1,B:2,C:2,D:3,E:3,F:4,G:0});
});

test('municipality initials are short, readable and never shared',()=>{
 const c=context();
 const names=[['Agusan del Norte','Las Nieves'],['Agusan del Norte','Santiago'],['Agusan del Norte','Tubay'],['Agusan del Sur','Loreto'],['Dinagat Islands','Loreto'],['Dinagat Islands','Tubajon'],['Dinagat Islands','Cagdianao'],
  ['Surigao del Sur','Cagwait'],['Surigao del Sur','San Miguel'],['Surigao del Norte','Santa Monica'],['Surigao del Norte','San Isidro'],['Surigao del Norte','General Luna'],['Surigao del Norte','Bacuag'],['Surigao del Sur','San Agustin']];
 const codes=c.profileMuniCodes(names.map(x=>({key:x[0]+'|'+x[1],province:x[0],municipality:x[1]}))),of=(p,m)=>codes[p+'|'+m];
 assert.equal(of('Agusan del Norte','Las Nieves'),'LN');assert.equal(of('Surigao del Norte','General Luna'),'GL');assert.equal(of('Surigao del Norte','Bacuag'),'BAC');
 assert.equal(of('Surigao del Norte','San Isidro'),'SI');assert.equal(of('Surigao del Sur','San Agustin'),'SA');assert.equal(of('Agusan del Norte','Santiago'),'SAN');
 // Names that would share a code are told apart: by consonants, by the last word, or by province.
 assert.equal(of('Agusan del Norte','Tubay'),'TBY');assert.equal(of('Dinagat Islands','Tubajon'),'TBJ');
 assert.equal(of('Dinagat Islands','Cagdianao'),'CGD');assert.equal(of('Surigao del Sur','Cagwait'),'CGW');
 assert.equal(of('Surigao del Sur','San Miguel'),'SMI');assert.equal(of('Surigao del Norte','Santa Monica'),'SMO');
 assert.equal(of('Agusan del Sur','Loreto'),'LOA');assert.equal(of('Dinagat Islands','Loreto'),'LOD');
 assert.equal(new Set(Object.values(codes)).size,names.length);
 // Even the same name in two provinces with the same initial stays apart.
 const twins=c.profileMuniCodes([{key:'a',province:'Sur',municipality:'Uno'},{key:'b',province:'Sur',municipality:'Uno'}]);assert.notEqual(twins.a,twins.b);
});

test('where the field is: a marker with initials per municipality over its current activity, above the checklist',()=>{
 const c=context(),mrest=c.DEFAULT_ACTIVITIES.find(a=>a.code==='MREST').name;c.esc=v=>String(v??'');c.attr=c.esc;
 load(c,[tracker(c,{Barangay:'','CRIP/MC09 Activity':mrest}),tracker(c)]);
 const rows=c.profileDirectoryRows();let html=c.profileFieldHtml(rows,rows);
 assert.match(html,/<section class="psw-fieldcard" aria-label="Where the field is">/);assert.equal((html.match(/class="psw-dot[ "]/g)||[]).length,2);
 assert.match(html,/class="psw-dot psw-rank-1" data-act="profile-race-focus" data-v="Province A\|Town" title="Town, Province A · 1st place · show its row in the checklist" aria-label="[^"]+">TPA<\/button>/);
 assert.match(html,/>TPB<\/button>/);assert.match(html,/Key to the initials/);assert.match(html,/<b>TPA<\/b> Town/);assert.match(html,/class="psw-field-leg/);
 assert.match(html,/data-act="profile-race-scope" data-v="all" aria-pressed="true"/);
 // A search shows fewer markers but keeps every initial and place.
 html=c.profileFieldHtml(rows.filter(r=>r.key==='Province B|Town'),rows);
 assert.equal((html.match(/class="psw-dot[ "]/g)||[]).length,1);assert.match(html,/2nd place[^>]*>TPB</);
 // The checklist tab opens with the chart, then the checklist itself, whose rows the markers can find.
 html=c.profileDirMatrixHtml(rows,rows);
 assert.ok(html.indexOf('Where the field is')>-1&&html.indexOf('Where the field is')<html.indexOf('class="pdm-title"')&&html.indexOf('class="pdm-title"')<html.indexOf('class="pdm-summary"'));
 assert.match(html,/<tr data-key="Province A\|Town"><th scope="row" class="pdm-name">/);
 // Without the Activity Tracker there is no conduct to place, so the chart is left out.
 delete c.LOADED.activityTracker;assert.equal(c.profileFieldHtml(rows,rows),'');
});

test('swimlane race places each municipality by cleared activities plus the share of the current one',()=>{
 const c=context(),mrest=c.DEFAULT_ACTIVITIES.find(a=>a.code==='MREST').name;c.esc=v=>String(v??'');c.attr=c.esc;
 // Province A's Town clears MResT and half of the 1st BA; Province B's Town has nothing completed.
 const m=load(c,[tracker(c,{Barangay:'','CRIP/MC09 Activity':mrest}),tracker(c)]);
 const s=c.profileRaceStanding(c.profileSwimlaneData(m));
 assert.equal(s.at,1);assert.equal(s.share,0.5);assert.equal(s.position,1.5);assert.equal(s.done,2);
 const field=c.profileRaceField(c.profileDirectoryRows()),a=field.find(f=>f.entry.key==='Province A|Town'),b=field.find(f=>f.entry.key==='Province B|Town');
 assert.equal(a.rank,1);assert.equal(b.rank,2);assert.equal(b.standing.position,0);
 assert.deepEqual([1,2,3,4,11,12,13,21,22,103,111].map(c.profileOrdinal),['1st','2nd','3rd','4th','11th','12th','13th','21st','22nd','103rd','111th']);
 const rows=c.profileDirectoryRows();let html=c.profileSwimlaneHtml(rows,rows);
 assert.match(html,/style="--at:1;--f:0.5"/);assert.match(html,/<strong>1st<\/strong>/);assert.match(html,/psw-race psw-go/);
 assert.ok(html.indexOf('data-v="Province A|Town"')<html.indexOf('data-v="Province B|Town"'),'leader first');
 // The race board lists the leaders; the field chart now sits above the checklist.
 assert.match(html,/<ol class="psw-podium"><li><span class="psw-rank psw-rank-1">1<\/span>/);assert.doesNotMatch(html,/class="psw-dot[ "]|Where the field is/);
 assert.match(html,/class="psw-lane psw-is-active" role="listitem" data-key="Province A\|Town"/);
 // A search keeps the place earned against the whole field, and a re-render does not replay the race.
 html=c.profileSwimlaneHtml(rows.filter(r=>r.key==='Province B|Town'),rows);
 assert.match(html,/<strong>2nd<\/strong>/);assert.doesNotMatch(html,/psw-go/);
 c.PROFILE_DIR.order='province';assert.match(c.profileSwimlaneHtml(rows,rows),/class="psw-province"><span>Province A</);
 c.profileDirSaveView();c.PROFILE_DIR.order='rank';c.PROFILE_DIR.viewLoaded=false;c.profileDirLoadView();assert.equal(c.PROFILE_DIR.order,'province');
});

test('swimlane has no marker without Tracker, filters provinces, and preserves directory preference',()=>{
 const c=context();c.esc=v=>String(v??'');c.attr=c.esc;
 const m=c.profileModel('Province A|Town');assert.equal(c.profileSwimlaneData(m).status,'unassessed');
 assert.equal(c.profileSwimlaneData(m).current,'');
 let html=c.profileSwimlaneHtml(c.profileDirectoryRows());
 assert.match(html,/Not assessed/);assert.doesNotMatch(html,/class="psw-marker"/);
 c.profileDirLoadView();assert.equal(c.PROFILE_DIR.view,'matrix');
 c.PROFILE_DIR.view='swimlane';c.profileDirSaveView();c.PROFILE_DIR.view='list';c.PROFILE_DIR.viewLoaded=false;c.profileDirLoadView();
 assert.equal(c.PROFILE_DIR.view,'swimlane');
 html=c.profileDirectoryHtml();assert.match(html,/data-v="Province A\|Town"/);assert.match(html,/data-v="Province B\|Town"/);
 c.PROFILE_DIR.search='province b';html=c.profileDirectoryHtml();assert.doesNotMatch(html,/data-v="Province A\|Town"/);assert.match(html,/data-v="Province B\|Town"/);
 c.PROFILE_DIR.search='missing municipality';assert.match(c.profileDirectoryHtml(),/No municipalities match/);
 // The course covers every stage unless narrowed to the stage in view; the choice is remembered.
 c.PROFILE_DIR.search='';c.PROFILE_STATE.stage=2;assert.match(c.profileDirectoryHtml(),/Activity 6/);assert.match(c.profileDirectoryHtml(),/>1st Barangay Assembly/);
 c.PROFILE_DIR.scope='stage';assert.match(c.profileDirectoryHtml(),/Activity 6/);assert.doesNotMatch(c.profileDirectoryHtml(),/>1st Barangay Assembly/);
 c.profileDirSaveView();c.PROFILE_DIR.scope='all';c.PROFILE_DIR.viewLoaded=false;c.profileDirLoadView();assert.equal(c.PROFILE_DIR.scope,'stage');
});

test('swimlane preserves municipal workspace restrictions and handles empty stages',()=>{
 const c=context();c.esc=v=>String(v??'');c.attr=c.esc;load(c);
 c.preferences.role='pea_mdm';c.preferences.homeKey='Province A|Town';
 assert.equal(c.profileModel('Province B|Town'),null);assert.equal(c.profileSwimlaneHtml(c.profileDirectoryRows()),'');
 c.preferences.role='rpmo';const rows=c.profileDirectoryRows();rows.forEach(r=>r.model.activities=[]);
 assert.match(c.profileSwimlaneHtml(rows),/No activities are configured/);
});

test('profile activities are in numeric sequence and keep municipal and appraisal levels distinct',()=>{
 const c=context(),m=load(c);
 const seq=m.activities.filter(a=>!a.appraisal&&a.stage===1).map(a=>Number(a.seq));
 assert.deepEqual(plain(seq),[1,2,3.1,3.2,3.3,3.4,3.5,4,5]);
 assert.equal(m.byCode.MREST.rows.length,1);assert.equal(m.byCode.MREST.level,'Municipal');
 assert.equal(m.byCode.BA1.rows.length,2);assert.equal(m.byCode.APPRAISAL.tally.expected,0);
});
test('every profile activity tally reconciles with the canonical scoped pipeline',()=>{
 const c=context(),m=load(c,[tracker(c),tracker(c),tracker(c,{Barangay:'Village B','Participants - Total':0})],['29','30','31','37','35','36'].map(t=>attachment(c,t)));
 const matrix=c.apiMatrix().rows.find(r=>r.province==='Province A');
 m.activities.filter(a=>!a.appraisal).forEach(a=>{const t=matrix.cells[a.code];for(const k of ['expected','encoded','complete','movsReady','movBacklog'])assert.equal(a.tally[k],t[k],a.code+' '+k);assert.equal(a.tally.backlog,t.backlog,a.code+' backlog');});
 assert.equal(m.byCode.BA1.rows[0].attendance.participants.total,20);assert.equal(m.byCode.BA1.tally.complete,1);
});
test('all barangays remain visible for priority-only activities; the BDC Meeting is owed by every barangay',()=>{
 const c=context(),m=load(c,[],[]),a=m.byCode.BA2;
 assert.equal(a.rows.length,2);assert.equal(a.tally.expected,1);
 assert.equal(a.rows.find(r=>r.name==='Village B').expected,false);
 assert.equal(c.profileFilterRows(m,a,{scope:'additional'}).length,1);
 const bdc=m.byCode.BDC,other=bdc.rows.find(r=>r.name==='Village B');
 assert.equal(bdc.rows.length,2);assert.equal(bdc.tally.expected,2);
 assert.equal(other.expected,true);assert.ok(other.group.requirements.some(r=>r.id==='action_plan'));
 assert.equal(c.profileFilterRows(m,bdc,{scope:'additional'}).length,0);
});
test('encoding, attendance and MOV filters combine identically for either view',()=>{
 const c=context(),m=load(c,[tracker(c),tracker(c,{Barangay:'Village B','Participants - Total':0})],['29','30','31','37','35','36'].map(t=>attachment(c,t)));
 const a=m.byCode.BA1;
 assert.equal(c.profileFilterRows(m,a,{encoding:'encoded'}).length,2);
 assert.equal(c.profileFilterRows(m,a,{attendance:'positive',mov:'ready',search:'Village A'}).length,1);
 assert.equal(c.profileFilterRows(m,a,{attendance:'zero',mov:'due'}).length,1);
 assert.equal(c.profileFilterRows(m,a,{backlog:'due'}).length,1);
 const f={search:'Village B'},status=c.profileExportRows(m,a,f,'status'),grid=c.profileExportRows(m,a,f,'checklist');
 assert.equal(status.length,2);assert.equal(grid.length,2);assert.equal(status[1][2],grid[1][2]);assert.equal(grid[0].length,status[0].length+6);
});
test('MOV-only and Tracker-only profiles preserve unassessed rather than zero statuses',()=>{
 const c=context();c.TABS.Raw_MOVs={headers:Array.from(c.MOV_HEADERS),rows:['29','30','31','37','35','36'].map(t=>attachment(c,t))};c.LOADED.movs={};
 let m=c.profileModel('Province A|Town'),r=m.byCode.BA1.rows[0];assert.equal(m.trackerImported,false);assert.equal(c.profileEncodingLabel(m,r),'Not assessed');assert.equal(m.byCode.BA1.tally.movsReady,1);assert.equal(m.byCode.BA1.tally.complete,0);
 delete c.TABS.Raw_MOVs;delete c.LOADED.movs;c.MOV_CACHE=null;m=load(c);r=m.byCode.BA1.rows[0];
 assert.equal(c.profileMovLabel(m,r),'Not assessed');assert.equal(m.byCode.BA1.tally.complete,1);
});
test('grid states preserve credited candidates, applicability, pending activity and lacking',()=>{
 const c=context(),m=load(c,[tracker(c)],[attachment(c,'30',{Activity_ID:16})]);
 const row=m.byCode.BA1.rows[0];assert.equal(c.profileRequirementStatus(m,row,'minutes'),'Submitted');assert.equal(c.profileRequirementStatus(m,row,'attendance'),'Lacking');
 const b=m.byCode.BDC.rows[0],conditional=b.group.requirements.find(r=>r.conditional);assert.equal(c.profileRequirementStatus(m,b,conditional.id),b.place.stage2Prio?'Pending activity':'Not applicable');assert.equal(c.profileRequirementStatus(m,b,'action_plan'),'Pending activity');
});
test('MOV progress counts each submitted form, so partial uploads show before a checklist is complete',()=>{
 const c=context(),m=load(c,[tracker(c)],[attachment(c,'29'),attachment(c,'30')]);c.esc=v=>String(v??'');c.attr=c.esc;
 // Two expected barangays with four BA1 forms each; Village A has uploaded two of its four.
 const a=m.byCode.BA1;assert.equal(a.tally.movsReady,0);assert.equal(a.tally.movSubmitted,2);assert.equal(a.tally.movRequired,12);
 assert.match(c.profileDonuts(m,a),/MOV forms submitted: 2 of 12 \(17%\)/);
 const t=c.activityProgressSum(c.profileStageActivities(m,1).map(x=>x.tally));
 assert.match(c.profileMeasures(m,t,1),/MOVs submitted <b>2\/\d+ forms<\/b>/);assert.match(c.profileMeasures(m,t,1),/MOVs ready <b>0\//);
 assert.match(c.profileMeasures(m,t,2),/MOVs submitted <b>2\/\d+ forms<\/b>/);assert.match(c.profileMeasures(m,t,3),/MOVs submitted <b>Not assessed<\/b>/);
});
test('the checklist carries Fully complete beside Overall: the strict count, the same one the municipality list ranks on', () => {
 const c=context(),m=load(c,[tracker(c)],[attachment(c,'29'),attachment(c,'30')]);c.esc=v=>String(v??'');c.attr=c.esc;
 // Fully complete is the all-or-nothing count: a target counts only when it is encoded, has attendees and has its MOVs.
 const acts=c.profileStageActivities(m,1), mix=c.profileMixSum(acts.map(a=>c.profileMix(m,a)));
 const k=c.profileDirMatrixValues(m,'__overall').complete;
 assert.deepEqual(plain(k),{v:mix.complete,t:mix.total,assessed:true},'the matrix and the list count it the same way');
 // It is not the Overall average, which gives partial credit for encoding alone.
 const o=c.profileDirMatrixValues(m,'__overall').overall;
 assert.ok(o.rate>k.v/Math.max(1,k.t),'with work encoded but MOVs missing, the average reads higher than the strict count');
 // Overall averages a different number of measures where a municipality has no MOV or volunteer target, so only
 // Fully complete compares like with like. That is why both are shown.
 assert.ok(o.keys.length>=2);
 // The cell states the figure and does not open a panel.
 const cell=c.profileDirStrictCell(k,'Town','frac');
 assert.match(cell,/^<td class="pdm-cell pdm-strict /);assert.ok(cell.indexOf('<button')===-1,'no drill-down');
 assert.match(cell,new RegExp('title="Town \u00b7 Fully complete: '+k.v+' of '+k.t+' activity targets complete'));
 assert.equal(c.profileDirMatrixText(k,'frac'),k.v+'/'+k.t);assert.equal(c.profileDirMatrixText(k,'pct'),Math.round(k.v/k.t*100)+'%');
 // Not assessed without the tracker, rather than a bare 0.
 assert.equal(c.profileDirStrictTitle({v:0,t:0,assessed:false}),'not assessed');
 assert.equal(c.profileDirStrictTitle({v:0,t:0,assessed:true}),'no target for this stage');
});
test('municipal Activity & MOV checklist: municipalities as rows, activity groups of encoded, attendees and MOVs, as x/y or %',()=>{
 const c=context(),m=load(c,[tracker(c)],[attachment(c,'29'),attachment(c,'30')]);c.esc=v=>String(v??'');c.attr=c.esc;
 const rows=[{key:m.key,model:m}];
 const cols=c.profileDirMatrixColumns([m]);
 // Overall comes first, then the stage's activities in sequence.
 assert.deepEqual(plain(cols.map(x=>x.act.code)),['__overall'].concat(plain(c.profileStageActivities(m,1).map(a=>a.code))));
 // Two columns stand apart from the activities: Overall, the equal-weight average of the stage's rates, and
 // Fully complete, the strict count the municipality list ranks on. They are not interchangeable.
 assert.deepEqual(plain(cols[0].measures.map(x=>x[0])),['overall','complete']);assert.deepEqual(plain(cols[0].parts.map(x=>x[0])),['encoded','attendees','cv','movs']);
 const sum=c.activityProgressSum(c.profileStageActivities(m,1).map(a=>a.tally)),o=c.profileDirMatrixValues(m,'__overall').overall;
 const expected=(sum.encoded/sum.expected+sum.complete/sum.expected+sum.movSubmitted/sum.movRequired)/3;
 assert.equal(o.assessed,true);assert.ok(Math.abs(o.rate-expected)<1e-9);
 assert.equal(c.profileDirMatrixText(o,'frac'),Math.round(expected*100)+'%','Overall is a percentage in either format');
 assert.deepEqual(plain(cols.find(x=>x.act.code==='BA1').measures.map(x=>x[0])),['encoded','attendees','cv:BResT','cv:SFMSC','movs']);assert.deepEqual(plain(cols.find(x=>x.act.code==='MREST').measures.map(x=>x[2])),['Enc','Att','MResT','MOV']);
 const v=c.profileDirMatrixValues(m,'BA1');
 assert.deepEqual(plain(v),{encoded:{v:1,t:2,assessed:true},attendees:{v:1,t:2,assessed:true},movs:{v:2,t:12,assessed:true},cv:{v:0,t:4,assessed:false},"cv:BResT":{v:0,t:2,assessed:false},"cv:SFMSC":{v:0,t:2,assessed:false}},"BA1 forms the BResT and SFMSC of each of its 2 barangays; not assessed without a Volunteer List");
 c.PROFILE_DIR.format='frac';let html=c.profileDirMatrixHtml(rows,rows);
 assert.match(html,/<th scope="col" rowspan="2" class="pdm-name">Municipality<\/th>/);assert.match(html,/class="pdm-measure pdm-first" title="Encoded"><abbr[^>]*>Enc<\/abbr><\/th><th scope="col" class="pdm-measure" title="With attendees"><abbr[^>]*>Att<\/abbr><\/th><th scope="col" class="pdm-measure" title="MOVs"><abbr[^>]*>MOV<\/abbr><\/th>/);
 assert.match(html,/<th scope="col" rowspan="2" class="pdm-act pdm-overall pdm-first"[^>]*><span class="pdm-seq">Stage 1<\/span><span class="pdm-label">Overall<\/span>/);
 assert.match(html,/pdm-overall"><button type="button" data-act="profile-dir-cell" data-v="[^"]*" data-code="" title="Town · Overall: \d+%, the average of Encoded \d+% \(\d+ of \d+\), With attendees \d+% \(\d+ of \d+\), MOVs \d+% \(2 of \d+\)"[^>]*>\d+%</);
 assert.match(html,/data-code="BA1" title="Town · [^"]*Encoded: 1 of 2"[^>]*>1\/2</);assert.match(html,/MOVs: 2 of 12 required MOV forms"[^>]*>2\/12</);assert.match(html,/Region total/);
 c.PROFILE_DIR.format='pct';html=c.profileDirMatrixHtml(rows,rows);
 assert.match(html,/Encoded: 1 of 2"[^>]*>50%</);assert.match(html,/MOVs: 2 of 12 required MOV forms"[^>]*>17%</);
 // Stage 2 has MOV requirements too; Stage 3 has none, so its activity groups carry only the two attendance measures.
 c.PROFILE_STATE.stage=2;assert.ok(c.profileDirMatrixColumns([m]).slice(1).every(x=>x.measures.filter(ms=>ms[0]!=="cv").length===3));assert.deepEqual(plain(c.profileDirMatrixColumns([m]).filter(x=>x.measures.some(ms=>ms[0]==="cv")).map(x=>x.act.code)),["BA2"]);
 c.PROFILE_STATE.stage=3;const s2=c.profileDirMatrixColumns([m]);
 assert.ok(s2.slice(1).every(x=>x.measures.length===2));assert.deepEqual(plain(s2[0].parts.map(x=>x[0])),['encoded','attendees']);
 assert.equal(c.profileDirMatrixValues(m,'__overall').overall.keys.length,2,'Stage 3 Overall averages only the two attendance measures');c.PROFILE_STATE.stage=1;
 assert.equal(c.profileDirMatrixExportRows()[0][2],'Overall (Stage 1) %');
 // Without a MOV import the MOV figures read as not assessed, never as zero.
 const noMov=load(context(),[tracker(c)]);assert.equal(c.profileDirMatrixText(c.profileDirMatrixValues(noMov,'BA1').movs,'frac'),'—');
 // The export keeps counts and targets in their own columns, whatever the on-screen format.
 const ex=c.profileDirMatrixExportRows(),head=ex[0],ba1=c.profileStageActivities(m,1).find(a=>a.code==='BA1'),label=ba1.seq+' '+ba1.label;
 const town=ex.find(r=>r[0]==='Province A'&&r[1]==='Town');
 assert.deepEqual([head.indexOf(label+' · Encoded'),head.indexOf(label+' · MOV forms required')].map(i=>i>1),[true,true]);
 assert.deepEqual([town[head.indexOf(label+' · Encoded')],town[head.indexOf(label+' · Target')],town[head.indexOf(label+' · MOV forms submitted')],town[head.indexOf(label+' · MOV forms required')]],[1,2,2,12]);
});
test('printed Activity & MOV checklist: the table as shown, split into blocks that fit the paper, with an email summary',()=>{
 const c=context(),m=load(c,[tracker(c)],[attachment(c,'29'),attachment(c,'30')]);c.esc=v=>String(v??'');c.attr=c.esc;
 c.PROFILE_DIR.format='frac';c.PROFILE_DIR.search='';c.PROFILE_DIR.mshow='all';c.PROFILE_DIR.msort='high';
 const a4={paper:'a4',orient:'landscape',margin:'normal',scale:100};
 const html=c.profileDirMatrixReportHtml(a4);
 assert.match(html,/<h1>Activity &amp; MOV checklist<\/h1>/);assert.match(html,/Stage 1 · \d+ municipalities · Most fully complete first · Values as done\/target/);
 assert.match(html,/<span>Region overall \(average\)<\/span><strong[^>]*>\d+%<\/strong><small>Average of Encoded, With attendees and MOVs submitted<\/small>/,'the strip carries the region figures');
 assert.match(html,/<span>Region fully complete<\/span><strong[^>]*>\d+%<\/strong><small>\d+ of \d+ activity targets complete · \d+ of \d+ municipalities at 100%<\/small>/,'and the count of municipalities with everything done sits on the strict figure');
 assert.match(html,/<table class="prep-table prep-pdm">/);assert.match(html,/<th rowspan="2" class="prep-pdm-overall">Overall<\/th>/);
 assert.match(html,/<tr><th scope="row">Town<small>Province A<\/small><\/th>/,'ranked rows name the province');
 assert.match(html,/<td class="pdm-[a-z]+ prep-pdm-first">1\/2<\/td>/);assert.match(html,/>2\/12<\/td>/);assert.match(html,/<tr class="prep-pdm-total"><th scope="row">Region total<\/th>/);
 assert.doesNotMatch(html,/data-act=/,'no buttons on paper');
 // Blocks: every activity column appears once across the blocks; narrower paper means more blocks.
 const cols=c.profileDirMatrixColumns([m]),acts=cols.length-1;
 const wide=c.profileDirMatrixBlocks(cols,a4,'frac'),narrow=c.profileDirMatrixBlocks(cols,{paper:'a4',orient:'portrait',margin:'normal',scale:100},'frac');
 assert.equal(wide.flat().length,acts);assert.equal(narrow.flat().length,acts);assert.ok(narrow.length>wide.length,'portrait needs more blocks');
 const parts=(html.match(/class="prep-section prep-pdm-sec/g)||[]).length;assert.equal(parts,wide.length);
 if(wide.length>1)assert.match(html,/· part 2 of \d+<\/h2>/);
 // Filters and order show in the header; % format prints percentages.
 c.PROFILE_DIR.search='province a';c.PROFILE_DIR.msort='province';c.PROFILE_DIR.format='pct';
 const f=c.profileDirMatrixReportHtml(a4);
 assert.match(f,/1 of 2 municipalities matching “province a” · By province · Values as percentages/);assert.match(f,/<tr class="prep-group"><th colspan="\d+">Province A<\/th><\/tr>/);
 assert.match(f,/>50%<\/td>/);assert.match(f,/Total shown/);
 const lines=Array.from(c.profileDirMatrixEmailSummary());
 // Fully complete leads, then the average: the email says which figure can be compared.
 assert.match(lines[0],/^- Shown fully complete: \d+% \(\d+ of \d+ activity targets complete; \d+ of 1 municipalities at 100%\)$/);
 assert.match(lines[1],/^- Shown overall \(average\): \d+% \(Average of [^)]+\)$/);assert.match(lines.join('\n'),/- Encoded: \d+% \(\d+ of \d+\)/);assert.match(lines.join('\n'),/matching “province a”: 1 of 2/);
 c.PROFILE_DIR.search='nowhere';assert.match(c.profileDirMatrixReportHtml(a4),/No municipalities match “nowhere”/);
 c.PROFILE_DIR.search='';c.PROFILE_DIR.msort='high';c.PROFILE_DIR.format='frac';
});
test('checklist summary, below-100% filter and the row orders work on the same figures as the cells',()=>{
 const c=context();c.esc=v=>String(v??'');c.attr=c.esc;
 // Province A's Town has one of two 1st BAs encoded; Province B's Town has nothing.
 load(c,[tracker(c)],[attachment(c,'29')]);
 const all=c.profileDirectoryRows().sort((a,b)=>a.model.province.localeCompare(b.model.province));
 let html=c.profileDirMatrixHtml(all,all);
 assert.match(html,/class="pdm-summary" aria-label="Region summary, Stage 1"/);assert.match(html,/Overall avg<\/span><strong>\d+%<\/strong>/);assert.match(html,/0\/2 at 100%/);
 assert.match(html,/>Encoded<\/span><strong>\d+%<\/strong>[\s\S]*?<small>1 \/ \d+ targets<\/small>/);assert.match(html,/>MOVs<\/span>[\s\S]*?<small>1 \/ \d+ forms<\/small>/);
 assert.match(html,/data-act="profile-dir-matrix-show" data-v="behind" aria-pressed="false">Below 100% <b>2<\/b>/);
 assert.match(html,/<i class="pdm-bar" aria-hidden="true"><b style="width:\d+%">/);
 const table=h=>h.slice(h.indexOf('<table'));
 // The list opens with the highest Overall on top: no province groups, the province named on each row.
 assert.equal(c.PROFILE_DIR.msort,'high');assert.match(html,/data-act="profile-dir-matrix-sort" data-v="high" aria-pressed="true">Most complete first/);
 assert.doesNotMatch(html,/class="pdm-prov"/);assert.match(html,/pdm-table pdm-ranked/);assert.match(html,/<span class="pdm-sub">Province A<\/span>/);
 assert.ok(table(html).indexOf('data-v="Province A|Town"')<table(html).indexOf('data-v="Province B|Town"'));
 // Lowest first puts the weakest on top.
 c.PROFILE_DIR.msort='low';html=c.profileDirMatrixHtml(all,all);
 assert.doesNotMatch(html,/class="pdm-prov"/);assert.match(html,/<span class="pdm-sub">Province B<\/span>/);
 assert.ok(table(html).indexOf('data-v="Province B|Town"')<table(html).indexOf('data-v="Province A|Town"'));
 // By province brings the groups back.
 c.PROFILE_DIR.msort='province';html=c.profileDirMatrixHtml(all,all);
 assert.match(html,/class="pdm-prov"><th scope="rowgroup" colspan="\d+"><span>Province A <small>1<\/small>/);assert.doesNotMatch(html,/pdm-ranked|class="pdm-sub"/);
 assert.ok(table(html).indexOf('data-v="Province A|Town"')<table(html).indexOf('data-v="Province B|Town"'));
 // In either ranked order a municipality that is not assessed stays last.
 const rates={'Province A|Town':null,'Province B|Town':0.4},keep=c.profileDirMatrixValues;
 c.profileDirMatrixValues=(m,code)=>{const v=keep(m,code);if(v&&v.overall&&rates[m.key]===null){v.overall={...v.overall,assessed:false};v.complete={...v.complete,assessed:false};}return v;};
 for(const order of ['high','low']){c.PROFILE_DIR.msort=order;html=c.profileDirMatrixHtml(all,all);assert.ok(table(html).indexOf('data-v="Province B|Town"')<table(html).indexOf('data-v="Province A|Town"'),order);}
 c.profileDirMatrixValues=keep;c.PROFILE_DIR.msort='low';
 // A municipality at 100% leaves the below-100% list, and the footer then totals only what is shown.
 const done=all[0].model;c.profileStageActivities(done,1).forEach(a=>{a.tally.encoded=a.tally.complete=a.tally.expected;a.tally.movSubmitted=a.tally.movRequired;
   a.rows.forEach(r=>{if(r.expected){r.encoded=true;r.withAttendees=true;if(r.group)r.group.ready=true;}});});
 c.PROFILE_DIR.mshow='behind';html=c.profileDirMatrixHtml(all,all);
 assert.match(html,/1\/2 at 100%/);assert.match(html,/Total shown/);assert.doesNotMatch(table(html),/data-act="profile-open-muni" data-v="Province A\|Town"/);
 c.profileDirSaveView();c.PROFILE_DIR.mshow='all';c.PROFILE_DIR.msort='province';c.PROFILE_DIR.viewLoaded=false;c.profileDirLoadView();
 assert.equal(c.PROFILE_DIR.mshow,'behind');assert.equal(c.PROFILE_DIR.msort,'low');
 // An order saved before "highest first" existed was only the old default, so it is not carried over.
 c.preferences.profileDirectory={msort:'province'};c.PROFILE_DIR.viewLoaded=false;c.profileDirLoadView();assert.equal(c.PROFILE_DIR.msort,'high');
 assert.equal(c.profileDirMatrixOrder('province'),'province');assert.equal(c.profileDirMatrixOrder('nonsense'),'high');
 // Without a MOV import the MOV columns and tile are left out rather than shown as dashes.
 const c2=context();c2.esc=v=>String(v??'');c2.attr=c2.esc;load(c2,[tracker(c2)]);const r2=c2.profileDirectoryRows();html=c2.profileDirMatrixHtml(r2,r2);
 assert.doesNotMatch(html,/>MOV<\/abbr>/);assert.doesNotMatch(html,/MOVs submitted<\/span>/);assert.match(html,/The MOV columns appear once they are imported/);
});
test('profile caches refresh after a MOV replacement and reuse the existing attendance result',()=>{
 const c=context(),m=load(c,[tracker(c)],[attachment(c,'30',{Activity_ID:16})]);assert.equal(c.profileModel(m.key),m);
 c.TABS.Raw_MOVs={headers:Array.from(c.MOV_HEADERS),rows:[attachment(c,'30')]};c.MOV_CACHE=null;c.computeAll('2026-11-05');
 const next=c.profileModel(m.key);assert.notEqual(next,m);assert.equal(c.profileRequirementStatus(next,next.byCode.BA1.rows[0],'minutes'),'Submitted');assert.equal(next.byCode.BA1.tally.complete,m.byCode.BA1.tally.complete);assert.equal(next.byCode.BA1.tally.backlog,m.byCode.BA1.tally.backlog);
});
test('the evidence panel lists only the activity requirements, with no review controls',()=>{
 const c=context(),m=load(c,[tracker(c)],[attachment(c)]),row=m.byCode.BA1.rows[0];
 c.esc=v=>String(v??'');c.attr=c.esc;c.MOV_UI.requirement='minutes';
 const html=c.movRenderGroup(m.mov,row.group);
 assert.match(html,/All 6 requirements for this activity/);assert.match(html,/<tr class="mov-selected"><td>Barangay Activity Minutes Form<\/td>/);
 assert.doesNotMatch(html,/data-act="mov-back"|data-act="profile-from-mov"/);
 assert.doesNotMatch(html,/data-act="mov-approve"|data-act="mov-requirement"|Review|<details|Source attachments and supplementary files/);
 assert.equal(c.renderMovs,undefined);assert.equal(c.movApproveAssignment,undefined);
 // The third column is the upload date; an export without that column says so instead of a date.
 assert.match(html,/<th>Required MOV<\/th><th>Submission status<\/th><th>Uploaded date<\/th>/);assert.doesNotMatch(html,/Credited evidence/);
 assert.match(html,/Date not in this export/);assert.match(html,/has no Uploaded Date column/);
});
test('the evidence panel shows when each file was uploaded, earliest first, with its path still copyable',()=>{
 const c=context();c.esc=v=>String(v??'');c.attr=c.esc;
 const heads=Array.from(c.MOV_HEADERS).concat(['Uploaded Date']),row=(type,path,up)=>attachment(c,type,{'File Path':path}).concat([up]);
 c.TABS.Raw_Activity_Tracker={headers:Array.from(c.ACTIVITY_TRACKER_HEADERS),rows:[tracker(c)]};c.LOADED.activityTracker={};
 c.TABS.Raw_MOVs={headers:heads,rows:[row('29','attachments/b.pdf',46268.87759610303),row('29','attachments/a.pdf','2026-08-03 09:05:00'),row('30','attachments/m.pdf',''),row('29','attachments/a.pdf',46300.5)]};c.LOADED.movs={};
 c.computeAll('2026-11-05');c.STATE.computed=true;c.S.overview=c.apiOverview('');
 const m=c.profileModel('Province A|Town'),html=c.movRenderGroup(m.mov,m.byCode.BA1.rows[0].group);
 assert.equal(m.mov.stats.uploadedColumn,true);
 const att=html.slice(html.indexOf('Barangay Activity Attendance Sheets'));
 assert.match(att,/<div class="mov-upload" title="a.pdf"><time datetime="2026-08-03T09:05">3 Aug 2026 · 9:05 AM<\/time> <button class="link" data-act="mov-copy"[^>]*>Copy path<\/button><\/div><div class="mov-upload" title="b.pdf"><time datetime="2026-09-03T21:03">3 Sep 2026 · 9:03 PM<\/time>/);
 assert.match(html,/No upload date/);assert.doesNotMatch(html,/Date not in this export|has no Uploaded Date column/);
 assert.match(html,/<td>Barangay Household participation form<\/td><td><span class="pill[^"]*">[^<]*<\/span><\/td><td><span class="tiny">Not uploaded<\/span>/);
 assert.equal(c.movUploadedAt(''),'');assert.equal(c.movUploadedAt('1970-01-01'),'1970-01-01 00:00');assert.equal(c.movUploadedAt(12),'');assert.equal(c.movUploadedAt('soon'),'');
 const req=c.movExportRows(m.mov,()=>true),head=req[0];
 assert.equal(head[8],'Uploaded dates');assert.equal(req.find(r=>r[4]==='Barangay Activity Attendance Sheets'&&r[2]==='Village A')[8],'2026-08-03 09:05\n2026-09-03 21:03');
 const att2=c.movAttachmentExportRows(m.mov,()=>true);assert.equal(att2[0][11],'Uploaded date');assert.ok(att2.slice(1).some(r=>r[11]==='2026-08-03 09:05'));
});
test('scope checks block other municipalities, including same-name towns and exported rows',()=>{
 const c=context();load(c);const other=c.profileModel('Province B|Town');c.preferences={role:'pea_mdm',homeKey:'Province A|Town'};
 assert.equal(c.profileModel(other.key),null);assert.deepEqual(plain(c.profileExportRows(other,other.byCode.BA1,{},'status')),[]);
 const m=c.profileModel('Province A|Town');assert.ok(m.byCode.BA1.rows.every(r=>r.place.province==='Province A'));
 assert.equal(c.openMunicipalityProfile('Province B|Town'),false);
});
test('restored profile selections and panel identities are validated against stage and scope',()=>{
 const c=context();load(c);c.preferences={role:'pea_mdm',homeKey:'Province A|Town',municipalityProfile:{municipality:'Province B|Town',stage:2,activity:'BA1',view:'bad',panel:{row:'elsewhere',kind:'movs'},filters:{BA1:{search:'Village A'}}}};
 c.STATE.stage=2;   // the header's global stage switch, restored at start-up from the saved stage
 const m=c.profileValidate();assert.equal(c.PROFILE_STATE.stage,2);assert.equal(m.key,'Province A|Town');assert.equal(c.PROFILE_STATE.activity,'');assert.equal(c.PROFILE_STATE.panel,null);assert.equal(c.PROFILE_STATE.view,'status');assert.equal(c.PROFILE_STATE.filters.BA1.search,'Village A');
});
test('Stage 3 retains attendance monitoring without fabricated MOV requirements; Stage 2 has its own',()=>{
 const c=context(),name=c.DEFAULT_ACTIVITIES.find(a=>a.code==='CBTW').name,m=load(c,[tracker(c,{'CRIP/MC09 Activity':name,Barangay:''})],[]);
 const a=m.byCode.CBTW;assert.equal(a.tally.complete,1);assert.equal(a.requirements.length,0);assert.equal(c.profileMovLabel(m,a.rows[0]),'Not configured for this stage');
 assert.equal(m.byCode.BA2.requirements.length,5);assert.equal(c.profileMovLabel(m,m.byCode.BA2.rows[0]),'0/5 submitted');
});
test('stacked activity mix partitions the target and reconciles with the independent tallies',()=>{
 const c=context(),m=load(c,[tracker(c),tracker(c,{Barangay:'Village B','Participants - Total':0})],['29','30','31','37','35','36'].map(t=>attachment(c,t)));
 m.activities.filter(a=>!a.appraisal).forEach(a=>{const x=c.profileMix(m,a);
  assert.equal(x.complete+x.attendees+x.encoded+x.none,a.tally.expected,a.code+' partition');
  assert.equal(x.complete+x.attendees,a.tally.complete,a.code+' with attendees');
  if(x.movs)assert.ok(x.complete<=a.tally.movsReady,a.code+' complete needs MOVs');});
 const ba1=c.profileMix(m,m.byCode.BA1);assert.deepEqual(plain(ba1),{total:2,complete:1,attendees:0,encoded:1,none:0,movs:true,cvs:false});
});
test('without a MOV import the stack tops out at with-attendees and never claims completion',()=>{
 const c=context(),m=load(c),x=c.profileMix(m,m.byCode.BA1);
 assert.equal(x.movs,false);assert.equal(x.complete,1);assert.equal(c.profileSegments(x)[0].label,'With attendees');
 c.esc=v=>String(v??'');c.attr=c.esc;assert.doesNotMatch(c.profileStack(x,{tracker:true,head:true}),/Complete/);
 assert.match(c.profileStack(x,{tracker:false}),/Not assessed/);
});
test('MOV checklist lists every required document, with municipal activities on their own line',()=>{
 const c=context(),m=load(c,[tracker(c)],['29','30','31','37','35','36'].map(t=>attachment(c,t))),d=c.profileMapData(m);
 assert.ok(d.brgyActs.every(a=>a.level!=='Municipal'));assert.deepEqual(plain(d.muniActs.map(a=>a.code)),['MREST','MRP','APPRAISAL']);
 assert.equal(d.lines.length,2);assert.ok(d.muni.municipal);
 const a=d.lines.find(l=>l.name==='Village A'),ba1=a.groups.find(g=>g.act.code==='BA1');
 assert.equal(ba1.cells.length,m.byCode.BA1.requirements.length);assert.ok(ba1.cells.every(x=>x.status==='Submitted'));assert.equal(ba1.state.css,'ok');
 const forms=d.acts.reduce((s,x)=>s+x.requirements.length,0),rows=c.profileMapExportRows(m);
 assert.equal(rows.length,1+forms+2*c.profileMapData(m,true).acts.length+3,'plus the MResT, BResT and SFMSC rows');assert.deepEqual(plain(rows.filter(r=>/ encoded$/.test(r[4])).map(r=>[r[4],r[5],r[6],r[r.length-1]])),[['MResT encoded','Not assessed','','Not assessed'],['BResT encoded','','Not assessed','Not assessed'],['SFMSC encoded','','Not assessed','Not assessed']]);assert.equal(rows[0].length,5+3+1);assert.equal(rows[0][5],'Town (municipal level)');assert.deepEqual(plain(rows[0].slice(6,8)),['Village A','Village B']);
 const ba1Row=rows.find(r=>r[3]===m.byCode.BA1.label&&r[4]===m.byCode.BA1.requirements[0].name);assert.equal(ba1Row[5],'');assert.equal(ba1Row[6],'Submitted');assert.equal(ba1Row[8],'1/2');
 const mrestRow=rows.find(r=>r[3]===m.byCode.MREST.label);assert.notEqual(mrestRow[5],'');assert.equal(mrestRow[6],'');
 assert.equal(c.profileMapLines(d,{search:'village b',show:'',sort:'name'}).length,1);
 assert.ok(c.profileMapLines(d,{search:'',show:'due',sort:'name'}).every(l=>l.due));
 assert.ok(a.submitted<=a.required);
});
test('quick-filter chips set exactly one filter and toggle back to all',()=>{
 const c=context(),m=load(c,[tracker(c),tracker(c,{Barangay:'Village B','Participants - Total':0})],['29','30','31','37','35','36'].map(t=>attachment(c,t))),a=m.byCode.BA1;
 const f=c.profileDefaults();c.profileApplyQuick(f,'zero');assert.equal(f.attendance,'zero');assert.equal(c.profileQuickActive(f),'zero');
 assert.equal(c.profileFilterRows(m,a,f).length,1);
 c.profileApplyQuick(f,'movdue');assert.equal(f.attendance,'');assert.equal(f.mov,'due');
 c.profileApplyQuick(f,'movdue');assert.equal(c.profileQuickActive(f),'');
});test('MOV map evidence panel is limited to the map view and the current stage',()=>{
 const c=context(),m=load(c,[tracker(c)],[attachment(c)]),key=m.byCode.BA1.rows[0].key;
 c.PROFILE_STATE.activity='';c.PROFILE_STATE.home='movmap';assert.equal(c.profilePanelAllowed(m,key),true);
 c.PROFILE_STATE.home='sequence';assert.equal(c.profilePanelAllowed(m,key),false);
 c.PROFILE_STATE.home='movmap';c.PROFILE_STATE.stage=2;assert.equal(c.profilePanelAllowed(m,key),false);
 c.PROFILE_STATE.stage=1;c.PROFILE_STATE.activity='WALK';assert.equal(c.profilePanelAllowed(m,key),false);
});
test('regional users without a valid selection get the directory; municipal users never do',()=>{
 const c=context();load(c);c.esc=v=>String(v??'');c.attr=c.esc;
 c.preferences={role:'rpmo',municipalityProfile:{municipality:'Nowhere|Town'}};
 assert.equal(c.profileValidate(),null);assert.equal(c.PROFILE_STATE.municipality,'');
 const html=c.profileDirectoryHtml();assert.match(html,/data-v="Province A\|Town"/);assert.match(html,/data-v="Province B\|Town"/);
 c.PROFILE_DIR.search='province b';assert.doesNotMatch(c.profileDirectoryHtml(),/data-v="Province A\|Town"/);
 const dir=c.profileDirectoryRows();assert.deepEqual(plain(c.profileDirectorySort(dir,'province',-1).map(r=>r.model.province)),['Province B','Province A']);
 c.preferences={role:'pea_mdm',homeKey:'Province A|Town'};assert.equal(c.profileValidate().key,'Province A|Town');
});test('barangay profile lists its barangay-level activities in sequence and reconciles with the municipality',()=>{
 const c=context(),m=load(c,[tracker(c),tracker(c,{Barangay:'Village B','Participants - Total':0})],['29','30','31','37','35','36'].map(t=>attachment(c,t)));
 const key=c.profileKey(m.barangays.find(b=>b.barangay==='Village A')),b=c.profileBarangayModel(m,key);
 assert.equal(b.name,'Village A');assert.ok(b.items.every(i=>i.act.level!=='Municipal'));
 assert.deepEqual(plain(b.items.map(i=>Number(i.act.seq))),[2,3.1,3.2,3.3,3.4,3.5,5]);
 assert.equal(b.items.find(i=>i.act.code==='BA1').mix.complete,1);assert.equal(c.profileItemState(m,b.items[0]).label,'Complete');
 const vb=c.profileBarangayModel(m,c.profileKey(m.barangays.find(x=>x.barangay==='Village B')));
 assert.equal(c.profileItemState(m,vb.items.find(i=>i.act.code==='BA1')).label,'Encoded only');
 assert.equal(c.profileBarangayModel(m,'province a|town|nowhere'),null);
});
test('barangay profile drawer and restored selections stay within that barangay',()=>{
 const c=context(),m=load(c,[tracker(c)],[attachment(c)]),a=m.byCode.BA1.rows.find(r=>r.name==='Village A'),b=m.byCode.BA1.rows.find(r=>r.name==='Village B');
 c.PROFILE_STATE.barangay=c.profileKey(a.place);c.PROFILE_STATE.activity='WALK';
 assert.equal(c.profilePanelAllowed(m,a.key),true);assert.equal(c.profilePanelAllowed(m,b.key),false);
 c.PROFILE_STATE.barangay='province a|town|gone';c.profileValidate();assert.equal(c.PROFILE_STATE.barangay,'');
});
test('printable report covers the sequence, MOV checklist and follow-ups for the scoped municipality only',()=>{
 const c=context(),m=load(c,[tracker(c),tracker(c,{Barangay:'Village B','Participants - Total':0})],['29','30','31','37','35','36'].map(t=>attachment(c,t)));
 c.esc=v=>String(v??'');c.attr=c.esc;c.PROFILE_STATE.municipality=m.key;
 const html=c.profileReportHtml(m);
 assert.match(html,/Town, Province A/);assert.match(html,/Activities in sequence/);assert.match(html,/MOV checklist/);assert.match(html,/Barangays needing follow-up/);
 assert.match(html,/<strong>Village B<\/strong> — /);assert.doesNotMatch(html,/Other village/);
 assert.equal((html.match(/<span class="prep-vert">Village /g)||[]).length,2);assert.match(html,/Seq 2 · 1st Barangay Assembly/);
 assert.match(html,/<th class="prep-formcol">Barangay Activity Minutes Form<\/th><td class="prep-ok">✓<\/td>/);
 // Encoding and With attendees precede the MOV forms, as in the on-screen Activity & MOV checklist.
 assert.match(html,/Activity &amp; MOV checklist · encoding, attendance, volunteer teams and each MOV form by barangay/);
 const ba1=html.slice(html.indexOf('Seq 2 · 1st Barangay Assembly'));
 const enc=ba1.match(/<tr class="prep-checkrow"><th class="prep-formcol">Encoding<\/th>(.*?)<\/tr>/)[1], att=ba1.match(/<tr class="prep-checkrow"><th class="prep-formcol">With attendees<\/th>(.*?)<\/tr>/)[1];
 assert.deepEqual(enc.match(/>[^<]+<\/td>/g),['>✓</td>','>✓</td>','>2/2</td>']);
 assert.deepEqual(att.match(/>[^<]+<\/td>/g),['>✓</td>','>○</td>','>1/2</td>']);
 assert.ok(ba1.indexOf('>With attendees<')<ba1.indexOf('Barangay Activity Minutes Form'));
 // The teams the 1st BA forms print with the activity checks, before the MOV forms; the last closes the block.
 assert.ok(ba1.indexOf('>With attendees<')<ba1.indexOf('>BResT encoded<')&&ba1.indexOf('>SFMSC encoded<')<ba1.indexOf('Barangay Activity Minutes Form'));
 assert.match(ba1,/<tr class="prep-checkrow prep-checklast"><th class="prep-formcol">SFMSC encoded<\/th><td class="prep-none"[^>]*>—<\/td><td class="prep-none"[^>]*>—<\/td><td class="prep-sum">Not assessed<\/td><\/tr>/);
 // Without MOVs (any stage) the checklist still prints its activity checks.
 c.PROFILE_STATE.stage=3;const s2=c.profileReportHtml(m);c.PROFILE_STATE.stage=1;
 assert.match(s2,/Activity checklist · encoding and attendance by barangay/);assert.match(s2,/>Encoding<\/th>/);assert.doesNotMatch(s2,/MOV form<\/th>/);
 c.PROFILE_REPORT_COLUMNS=1;const split=c.profileReportHtml(m);assert.match(split,/Barangays 1–1 of 2/);assert.match(split,/Barangays 2–2 of 2/);
});
test('print preview settings default to A4 landscape and shape the printed page',()=>{
 const c=context();
 assert.deepEqual(plain(c.profilePrintSettings()),{paper:'a4',orient:'landscape',margin:'normal',scale:100});
 c.preferences.profilePrint={paper:'tabloid',orient:'sideways',margin:'huge',scale:55};
 assert.deepEqual(plain(c.profilePrintSettings()),{paper:'a4',orient:'landscape',margin:'normal',scale:100},'unknown saved values fall back');
 const css=c.profilePageCss(c.profilePrintSettings());
 assert.match(css,/@page profile-report \{ size:297mm 210mm; margin:10mm 11mm 13mm 11mm; \}/);assert.match(css,/zoom:1;/);
 const long={paper:'long',orient:'portrait',margin:'narrow',scale:90};
 c.profileSavePrintSettings(long);assert.deepEqual(plain(c.profilePrintSettings()),long,'choices are saved');
 assert.match(c.profilePageCss(long),/size:215.9mm 330.2mm; margin:6mm 6mm 10mm 6mm;/);assert.match(c.profilePageCss(long),/zoom:0.9;/);
 // The checklist splits barangays into blocks that fit the printable width.
 assert.equal(c.profileReportColumns({paper:'a4',orient:'landscape',margin:'normal',scale:100}),30);
 assert.equal(c.profileReportColumns({paper:'a4',orient:'portrait',margin:'normal',scale:100}),21);
 assert.equal(c.profileReportColumns({paper:'a4',orient:'portrait',margin:'normal',scale:70}),30);
});test('household quorum matches the monitor: present ÷ listed per assembly, met at 70%, all barangays counted',()=>{
 const c=context(),m=load(c,[tracker(c,{'BA Participation - Total HH in Barangay':100,'BA Participation - Total HH Represented':80}),tracker(c,{Barangay:'Village B','BA Participation - Total HH in Barangay':50,'BA Participation - Total HH Represented':20})]);
 const q=c.profileQuorum(m,'BA1');assert.equal(q.reporting,2);assert.equal(q.listed,150);assert.equal(q.present,100);assert.equal(q.met,1);assert.ok(Math.abs(q.rate-100/150)<1e-9);
 const a=m.byCode.BA1;assert.equal(a.households,true);assert.equal(m.byCode.PROFILE.households,false);
 assert.equal(a.rows.find(r=>r.name==='Village B').hh.status,'below');
 assert.equal(c.profileFilterRows(m,a,{quorum:'below'}).length,1);assert.equal(c.profileFilterRows(m,a,{quorum:'met'})[0].name,'Village A');
 const rows=c.profileExportRows(m,a,{},'status');assert.ok(rows[0].includes('Household quorum'));assert.equal(rows.find(r=>r[2]==='Village B')[rows[0].indexOf('Quorum status')],'Below 70%');
});
test('municipal operational summaries no longer calculate or render a custom composite',()=>{
 const c=context(),m=load(c,[tracker(c,{'BA Participation - Total HH in Barangay':100,'BA Participation - Total HH Represented':80})]);
 c.LOADED.volunteers={};c.esc=v=>String(v??'');const k=c.profileKpis(m);
 assert.equal(k.volunteersLoaded,true);assert.equal(k.brest.encoded,0);
 assert.equal(Object.hasOwn(k,'composite'),false);
 assert.ok(c.PROFILE_DIR_COLUMNS.every(col=>col[0]!=='composite'));
 assert.doesNotMatch(c.profileReportKpis(m),/Composite|weighted index/);
 assert.equal((c.profileDirKpiCells(k).match(/<td/g)||[]).length,3);
});

test('deep links from DQA and other modules open the matching barangay, activity and attendance panel',()=>{
 const c=context(),m=load(c);let page='';c.go=p=>{page=p;};
 assert.equal(c.profileOpenLocation('Province A|Town|Village A','BA1',true),true);assert.equal(page,'profile');
 assert.equal(c.PROFILE_STATE.barangay,c.profileKey(m.barangays.find(b=>b.barangay==='Village A')));assert.equal(c.PROFILE_STATE.activity,'BA1');
 assert.equal(c.PROFILE_STATE.panel.row,m.byCode.BA1.rows.find(r=>r.name==='Village A').key);assert.equal(c.profilePanelAllowed(m,c.PROFILE_STATE.panel.row),true);
 c.profileOpenLocation('Province A|Town','MREST',true);assert.equal(c.PROFILE_STATE.barangay,'');assert.equal(c.PROFILE_STATE.panel.row,m.byCode.MREST.rows[0].key);
 c.preferences={role:'pea_mdm',homeKey:'Province A|Town'};assert.equal(c.profileOpenLocation('Province B|Town|Other village','BA1',true),false);
});

test('combined checks keep encoding, zero attendance and credited MOV counts independent',()=>{
 const c=context(),m=load(c,[tracker(c),tracker(c,{Barangay:'Village B','Participants - Total':0})],[attachment(c),attachment(c)]);
 const rows=m.byCode.BA1.rows,a=rows[0],b=rows[1];
 assert.equal(c.profileCheck(m,a,'encoding').value,'Encoded');
 assert.equal(c.profileCheck(m,a,'attendees').value,'With attendees');assert.equal(c.profileCheck(m,a,'attendees').text,'✓');
 assert.equal(c.profileCheck(m,b,'attendees').text,'○');
 assert.equal(c.profileCheck(m,a,'movs').text,'1/6');
 assert.equal(c.profileCheckTotal(m,rows,'encoding'),'2/2');assert.equal(c.profileCheckTotal(m,rows,'attendees'),'1/2');
 assert.equal(c.profileCheckTotal(m,rows,'movs'),'1/12');
 const out=c.profileMapExportRows(m).filter(r=>r[3]===m.byCode.BA1.label);
 assert.equal(out.find(r=>r[4]==='Encoding')[6],'Encoded');
 assert.equal(out.find(r=>r[4]==='With attendees')[7],'No reported attendees');
 assert.equal(out.find(r=>r[4]==='MOVs submitted / required'),undefined);
 c.PROFILE_STATE.filters.__map={search:'Village A',show:'',sort:'name'};
 assert.equal(c.profileMapExportRows(m).find(r=>r[4]==='With attendees'&&r[3]===m.byCode.BA1.label).at(-1),'1/1');
});
test('combined checklist preserves missing-source, appraisal, and outside-target states',()=>{
 const c=context(),m=load(c,undefined,[]);c.esc=v=>String(v??'');c.attr=c.esc;
 const bdc=m.byCode.BA2.rows,extra=bdc.find(r=>!r.expected);
 assert.equal(c.profileCheckTotal(m,bdc,'encoding'),'0/1');
 assert.match(c.profileCheckRows(m,bdc,m.byCode.BA2),/outside/);
 assert.equal(c.profileCheck(m,m.byCode.APPRAISAL.rows[0],'encoding').value,'Not an attendance activity');
 m.trackerImported=false;assert.equal(c.profileCheck(m,extra,'encoding').value,'Not assessed');
 m.movImported=false;assert.equal(c.profileCheck(m,extra,'movs').value,'Not assessed');
 assert.equal(c.profileCheckTotal(m,bdc,'movs'),'Not assessed');
});
test('stage 3 checklist lists all activities and can open attendance without MOV definitions',()=>{
 const c=context(),m=load(c,[tracker(c,{'CRIP/MC09 Activity':c.DEFAULT_ACTIVITIES.find(a=>a.code==='CBTW').name,Barangay:''})]);
 c.PROFILE_STATE.stage=3;c.PROFILE_STATE.home='movmap';c.PROFILE_STATE.activity='';
 const d=c.profileMapData(m,true);assert.equal(d.acts.length,c.profileStageActivities(m).length);
 const row=m.byCode.CBTW.rows[0];assert.equal(c.profilePanelAllowed(m,row.key),true);
 assert.equal(c.profileCheck(m,row,'movs').value,'Not configured');
 c.esc=v=>String(v??'');c.attr=c.esc;const html=c.profileMovMapHtml(m);
 assert.match(html,/Encoding/);assert.match(html,/With attendees/);assert.match(html,/MOV requirements are not configured/);
 assert.doesNotMatch(html,/0 of .* MOV-ready|profile-map-details/);
});
test('individual MOV forms always remain visible, including after restoring older collapsed settings',()=>{
 const c=context(),m=load(c,undefined,[attachment(c)]);c.esc=v=>String(v??'');c.attr=c.esc;
 c.profileMapFilters().details=false;
 const html=c.profileMovMapHtml(m);assert.doesNotMatch(html,/Show MOV forms|Hide MOV forms|profile-map-details/);assert.match(html,/id="profile-cell-/);
 assert.doesNotMatch(html,/MOVs submitted \/ required|data-act="profile-map-show"/);
 assert.match(html,/pcheck-row pcheck-divider/);assert.match(html,/aria-label="Show barangays"/);
 assert.equal((html.match(/id="profile-cell-/g)||[]).length,c.profileMapData(m,true).acts.reduce((total,a)=>total+a.rows.length*a.requirements.length,0));
 const ids=Array.from(html.matchAll(/id="([^"]+)"/g),m=>m[1]);assert.equal(ids.length,new Set(ids).size);
 c.PROFILE_STATE.municipality=m.key;c.PROFILE_STATE.home='movmap';c.profileMapFilters().search='Village';c.profilePersist();
 c.PROFILE_STATE.filters={};c.PROFILE_RESTORED=false;c.profileRestore();assert.equal(c.profileMapFilters().details,undefined);assert.equal(c.profileMapFilters().search,'Village');assert.match(c.profileMovMapHtml(m),/id="profile-cell-/);
 const d=c.profileMapData(m,true);assert.ok(c.profileMapLines(d,{show:'notEncoded'}).every(l=>l.notEncoded));
 const other=c.profileModel('Province B|Town');c.preferences={role:'pea_mdm',homeKey:m.key};assert.deepEqual(plain(c.profileMapExportRows(other)),[]);
});
test('activity stepper shows three nested donuts and attendance reads as one line',()=>{
 const c=context(),mrest=c.DEFAULT_ACTIVITIES.find(a=>a.code==='MREST').name,m=load(c,[tracker(c),tracker(c,{Barangay:'Village B','Participants - Total':0}),tracker(c,{Barangay:'','CRIP/MC09 Activity':mrest,'Target Start':'2026-09-30','Target End':'2026-09-30','Actual Start':'2026-10-01','Actual End':'2026-10-01'})],['29','30','31','37','35','36'].map(t=>attachment(c,t)));
 c.esc=v=>String(v??'');c.attr=c.esc;
 const html=c.profileDonuts(m,m.byCode.BA1);
 assert.equal((html.match(/class="pdonut /g)||[]).length,3);assert.match(html,/Encoded: 2 of 2 \(100%\)/);assert.match(html,/With attendees: 1 of 2 \(50%\)/);assert.match(html,/MOV forms submitted: 6 of 12 \(50%\)/);assert.match(html,/<small>MOV<\/small>/);
 assert.equal(c.profileCountLine({total:100,male:50,female:50,unspecified:0}),'<span class="patt-line">Total: <b>100</b> (M: 50, F: 50, U: 0)</span>');
 const muni=c.profileMunicipalHtml(m,m.byCode.MREST);assert.match(muni,/Target date<\/span><strong>2026-09-30<\/strong>[\s\S]*Actual date<\/span><strong>2026-10-01<\/strong>[\s\S]*Participants<\/span><span class="patt-line">Total: <b>10<\/b> \(M: 3, F: 7, U: 0\)/);assert.doesNotMatch(muni,/source records/);assert.match(muni,/class="pfile pf-/);
});
function volunteers(c, rows) {
  const H=['Region Name','Province Name','City Name','Barangay Name','Sequence No','Name','First Name','Middle Name','Last Name','Sex Description','Is Ip','city_psgc','brgy_psgc','volunteer_committee','volunteer_committee_position','vol_start_date','vol_end_date','PWD'];
  const row=(brgy,psgc,first,last,committee,position,sex)=>['Region','Province A','Town',brgy,2,'1st BA',first,'M',last,sex,false,'1000',psgc,committee,position,46220,'',false];
  c.TABS.Raw_Volunteers={headers:Array.from(c.volunteerHeaders(H)),rows:rows.map(r=>row(...r))};c.LOADED.volunteers={};c.PEOPLE=null;
}
test('Community Volunteer checklist: barangays as rows, Stage 1 committees as columns, each person once',()=>{
 const c=context(),SF='Stakeholders Feedback Mechanism Sub Committee (SFMSC - Barangay)',BR='Barangay Resilience Team';
 volunteers(c,[['Village A','1001','Ana','Cruz',BR,'Member','female'],['Village A','1001','Ana','Cruz',BR,'Member','female'],
   ['Village A','1001','Ben','Reyes',SF,'Chairperson','male'],['Village A','1001','Cara','Lim',SF,'Member','female'],['Village A','1001','Dan','Uy',SF,'Member','male'],
   ['Village A','1001','Eve','Go','','','female'],['Village B','1002','Fay','Tan',SF,'Member','female'],
   ['Village B','1002','Gus','Ong','Stakeholders Feedback Mechanism Committee (SFMC - Municipal)','Member','male']]);
 const m=load(c,[tracker(c),tracker(c,{Barangay:'Village B','CRIP/MC09 Activity':'1st BA'})]);
 const d=c.profileCvData(m,1);
 assert.deepEqual(plain(d.bodies.map(b=>b.id)),['BREST','SFMSC']);
 assert.deepEqual(plain(d.lines.map(l=>l.name)),['Village A','Village B']);
 const a=d.lines[0],b=d.lines[1];
 assert.equal(a.cells[0].css,'ok');assert.equal(a.cells[0].members,1,'the repeated BResT row counts once');
 assert.equal(a.cells[1].css,'ok');assert.equal(a.cells[1].members,3);
 assert.equal(a.cells[1].chairs,1);assert.equal(a.cells[1].others,2);assert.equal(a.cells[1].chairCss,'ok');assert.equal(a.cells[1].memberCss,'ok');
 assert.equal(a.cells[0].chairs,0);assert.equal(a.cells[0].chairCss,'na','BResT has no Chairperson rule');assert.equal(a.cells[0].memberCss,'ok');
 assert.equal(a.untagged,1);assert.equal(a.total,5);assert.equal(a.women,3);assert.equal(a.ok,2);
 assert.equal(b.cells[0].css,'due','BResT not encoded although the 1st BA is');
 assert.equal(b.cells[1].css,'review');assert.match(b.cells[1].reasons.join(' '),/Chairperson/);
 assert.equal(b.cells[1].chairCss,'review');assert.equal(b.cells[1].memberCss,'review','one Member of the two the SFMSC needs');
 assert.equal(b.cells[0].chairCss,'due');assert.equal(b.cells[0].memberCss,'due');
 assert.equal(d.municipal.sfmc.length,1);
 c.esc=v=>String(v??'');c.attr=c.esc;const html=c.profileCvMapHtml(m);
 assert.match(html,/Community Volunteer checklist/);assert.match(html,/data-body="SFMSC" data-position="chair"/);assert.match(html,/data-body="SFMSC" data-position="member"/);
 assert.equal((html.match(/>Chairperson<\/th>/g)||[]).length,2);assert.equal((html.match(/>Member<\/th>/g)||[]).length,2);
 assert.match(html,/data-body="nocommittee"/);assert.match(html,/SFMC \(Municipal\)/);
 c.profileCvFilters().show='due';assert.deepEqual(plain(c.profileCvLines(d,c.profileCvFilters()).map(l=>l.name)),['Village B']);
 c.profileCvFilters().show='';
 const rows=c.profileCvExportRows(m);
 assert.deepEqual(plain(rows[0]),['Province','Municipality','Barangay','BResT status','BResT Chairperson','BResT Member','SFMSC status','SFMSC Chairperson','SFMSC Member','No committee','Total CVs','Women','Committees meeting the rules']);
 assert.deepEqual(plain(rows[1].slice(3,9)),['Encoded',0,1,'Encoded',1,2]);assert.match(rows[2][6],/^Needs fixing: /);assert.deepEqual(plain(rows[2].slice(7,9)),[0,1]);
 const brest=c.profileCvBodies(1)[0];
 assert.equal(c.profileCvRoleCss(brest,{members:3,chairs:1,others:2,memberRole:2,css:'ok'},'chair'),'na','SM1 paras 19-22: an encoded BResT Chairperson is not credited');
 assert.match(c.profileCvRuleText(brest,'chair'),/no Chairperson required, SM1 paras 19/);
 const s2b=c.profileCvBodies(2);
 assert.deepEqual(plain(s2b.filter(x=>x.minMembers!==3).map(x=>x.id)),['CSPMC','BOOKKEEPER'],'SM1 para. 43: each sub-committee has at least three CVs; the CSPMC needs only its Chairperson');
 const cspmcBody=s2b.find(x=>x.id==='CSPMC');
 assert.equal(cspmcBody.chairOnly,true);assert.equal(cspmcBody.chairRequired,true);assert.equal(cspmcBody.minMembers,0);
 assert.equal(c.profileCvRoleCss(cspmcBody,{members:1,chairs:1,others:0,memberRole:0,css:'ok'},'chair'),'ok');
 assert.equal(c.profileCvRoleCss(cspmcBody,{members:1,chairs:1,others:0,memberRole:0,css:'ok'},'member'),'na');
 const ppsc=s2b.find(x=>x.id==='PPSC');
 assert.equal(c.profileCvRoleCss(ppsc,{members:2,chairs:1,others:1,memberRole:1,css:'review'},'member'),'review');
 assert.equal(c.profileCvRoleCss(ppsc,{members:3,chairs:1,others:2,memberRole:2,css:'ok'},'member'),'ok');
 const s2=c.profileCvData(m,2);assert.ok(s2.bodies.some(x=>x.id==='CMSC'&&x.minMembers===3));assert.equal(s2.lines[0].cells.every(x=>x.css!=='ok'),true);assert.equal(s2.lines[0].total,0,'Stage 1 volunteers are not Stage 2 CVs');
 // Stage 2 Volunteer checklist table & export omit the Member column for Chairperson-only CSPMC.
 c.PROFILE_STATE.stage=2;
 const s2Html=c.profileCvMapHtml(m);
 assert.match(s2Html,/colspan="1"[^>]*><span class="pcv-colname">CSPMC<\/span>/);
 assert.equal((s2Html.match(/>Chairperson<\/th>/g)||[]).length,9);
 assert.equal((s2Html.match(/>Member<\/th>/g)||[]).length,8);
 const s2Rows=c.profileCvExportRows(m);
 assert.ok(s2Rows[0].includes('CSPMC Chairperson'));assert.ok(!s2Rows[0].includes('CSPMC Member'));
 c.PROFILE_STATE.stage=1;
});
test('Community Volunteer checklist reads as not assessed before the Volunteer List is imported',()=>{
 const c=context(),m=load(c);c.esc=v=>String(v??'');c.attr=c.esc;
 const d=c.profileCvData(m,1);assert.equal(d.loaded,false);assert.equal(d.lines[0].cells[0].css,'none');
 assert.match(c.profileCvMapHtml(m),/Import the Community Volunteer List/);
 c.PROFILE_STATE.municipality=m.key;c.PROFILE_STATE.home='cvmap';c.profileCvFilters().sort='least';c.profilePersist();
 c.PROFILE_STATE.filters={};c.PROFILE_STATE.home='sequence';c.PROFILE_RESTORED=false;c.profileRestore();
 assert.equal(c.PROFILE_STATE.home,'cvmap');assert.equal(c.profileCvFilters().sort,'least');
});
test('activity page: the teams an activity forms sit after With attendees in both views and in the export',()=>{
 const c=context();c.esc=c.esc||(s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'));c.attr=s=>c.esc(s).replace(/'/g,'&#39;');const m=load(c,[tracker(c),tracker(c,{Barangay:'Village B'})],['29','30','31','37','35','36'].map(t=>attachment(c,t)));
 const ba1=m.byCode.BA1,rows=c.profileFilterRows(m,ba1,{});
 const status=c.profileStatusTable(m,ba1,rows);
 assert.match(status,/<th>Attendees<\/th><th title="BResT encoded in KCIS \(Volunteer List\)">BResT<\/th><th title="SFMSC encoded in KCIS \(Volunteer List\)">SFMSC<\/th>/);
 assert.match(status,/<span class="muted" title="Import the Volunteer List">Not assessed<\/span>/,'without a Volunteer List');
 const grid=c.profileChecklistGrid(m,ba1,rows);
 assert.ok(grid.indexOf('With attendees')<grid.indexOf('BResT encoded')&&grid.indexOf('BResT encoded')<grid.indexOf('SFMSC encoded')&&grid.indexOf('SFMSC encoded')<grid.indexOf(ba1.requirements[0].name),'after the checks, before the MOV forms');
 const exp=c.profileExportRows(m,ba1,{},'status');
 assert.deepEqual(plain(exp[0].slice(-2)),['BResT encoded','SFMSC encoded']);assert.deepEqual(plain(exp[1].slice(-2)),['Not assessed','Not assessed']);
 // An activity that forms no team gets no team column.
 assert.doesNotMatch(c.profileStatusTable(m,m.byCode.PROFILE,c.profileFilterRows(m,m.byCode.PROFILE,{})),/BResT/);
 assert.match(c.profileStatusTable(m,m.byCode.MREST,c.profileFilterRows(m,m.byCode.MREST,{})),/>MResT<\/th>/);
});
test('Fully complete includes required volunteer teams (MResT, BResT, SFMSC, CSPMCs), matching PEA Clearance',()=>{
 const c=context();c.esc=v=>String(v??'');c.attr=c.esc;
 const mrestName=c.DEFAULT_ACTIVITIES.find(a=>a.code==='MREST').name;
 const ba2Name=c.DEFAULT_ACTIVITIES.find(a=>a.code==='BA2').name;
 const mrestMovs=['32','34','132','26','27','133'].map(t=>attachment(c,t,{Barangay:'','Barangay Name':'','lib_brgy.code_correspondence':'',Activity_ID:1,Activity_Category:mrestName}));
 const ba1Movs=['29','30','31','37','35','36'].map(t=>attachment(c,t));
 const ba2Movs=['65','30','29','31','37'].map(t=>attachment(c,t,{Activity_ID:6,Activity_Category:ba2Name}));
 const trs=[tracker(c,{Barangay:'','CRIP/MC09 Activity':mrestName}),tracker(c),tracker(c,{'CRIP/MC09 Activity':ba2Name})];
 // Without Volunteer List imported, Fully complete falls back to Basic Details + Attendees + MOVs.
 let m=load(c,trs,mrestMovs.concat(ba1Movs,ba2Movs));
 assert.equal(c.profileMix(m,m.byCode.MREST).complete,1);assert.equal(c.profileMix(m,m.byCode.MREST).cvs,false);
 assert.equal(c.profileMix(m,m.byCode.BA1).complete,1);assert.equal(c.profileMix(m,m.byCode.BA2).complete,1);
 // Once Volunteer List is imported, missing required teams hold back Fully complete (same rule as PEA Clearance).
 const BR='Barangay Resilience Team', SF='Stakeholders Feedback Mechanism Sub Committee (SFMSC - Barangay)';
 volunteers(c,[['Village A','1001','Ana','Cruz',BR,'Member','female']]);
 m=load(c,trs,mrestMovs.concat(ba1Movs,ba2Movs));
 assert.deepEqual(plain(c.profileMix(m,m.byCode.MREST)),{total:1,complete:0,attendees:1,encoded:0,none:0,movs:true,cvs:true},'MResT missing holds MREST back');
 assert.deepEqual(plain(c.profileMix(m,m.byCode.BA1)),{total:2,complete:0,attendees:1,encoded:0,none:1,movs:true,cvs:true},'SFMSC missing holds BA1 back');
 assert.equal(c.profileDirMatrixValues(m,'__overall').complete.v,0,'checklist strict count reflects missing teams');
 // Missing teams are surfaced in the status table, barangay profile, municipal MResT card and quick filter.
 assert.match(c.profileStatusTable(m,m.byCode.BA1,m.byCode.BA1.rows),/Missing SFMSC/);
 assert.deepEqual(plain(c.profileFilterRows(m,m.byCode.BA1,{cv:'missing'}).map(r=>r.name)),['Village A','Village B']);
 assert.match(c.profileMunicipalHtml(m,m.byCode.MREST),/<h3>Volunteer team<\/h3>[\s\S]*MResT encoded[\s\S]*Not encoded/);
 const vaKey=c.profileKey(m.barangays.find(b=>b.barangay==='Village A'));
 const va=c.profileBarangayModel(m,vaKey);
 assert.equal(c.profileItemState(m,va.items.find(i=>i.act.code==='BA1')).label,'With attendees');
 assert.match(c.profileBarangayHtml(m,va),/Missing SFMSC/);
 // Encoding members for SFMSC (even Needs fixing, not compliant) and MResT satisfies PEA Clearance and Fully complete.
 const s2Names=c.STAGE2_BODIES.map(b=>b.name);
 const stage1Complete=[['Village A','1001','Ana','Cruz',BR,'Member','female'],['Village A','1001','Ben','Reyes',SF,'Member','male'],
   ['','','Mayor','One','Municipal Resilience Team (MResT)','Chairperson','male']];
 // Add only one Stage 2 committee first: BA2 stays incomplete until every Stage 2 body has members encoded.
 volunteers(c,stage1Complete.concat([['Village A','1001','C1','One',s2Names[0],'Member','female']]));
 m=load(c,trs,mrestMovs.concat(ba1Movs,ba2Movs));
 assert.equal(c.profileMix(m,m.byCode.MREST).complete,1,'MResT encoded makes MREST fully complete');
 assert.equal(c.profileMix(m,m.byCode.BA1).complete,1,'BResT + SFMSC encoded (even Needs fixing) makes BA1 fully complete');
 assert.equal(c.profileDirMatrixValues(m,'__overall').complete.v,2);
 assert.equal(c.profileItemState(m,c.profileBarangayModel(m,vaKey).items.find(i=>i.act.code==='BA1')).label,'Complete');
 assert.equal(c.profileMix(m,m.byCode.BA2).complete,0,'Stage 2 BA2 needs every CSPMC & sub-committee encoded');
 assert.match(c.profileStatusTable(m,m.byCode.BA2,m.byCode.BA2.rows),/Missing 8 volunteer teams/);
 // Encode a member for every Stage 2 body: BA2 becomes Fully complete.
 volunteers(c,stage1Complete.concat(s2Names.map((name,i)=>['Village A','1001','S'+i,'Vol',name,'Member','female'])));
 m=load(c,trs,mrestMovs.concat(ba1Movs,ba2Movs));
 assert.equal(c.profileMix(m,m.byCode.BA2).complete,1,'all Stage 2 bodies encoded makes BA2 fully complete');
 c.PROFILE_STATE.stage=2;
 assert.equal(c.profileDirMatrixValues(m,'__overall').complete.v,1);
 c.PROFILE_STATE.stage=1;
 // Without MOVs imported, the stack still never claims "Complete" even when Volunteer List is loaded.
 const cNoMov=context();cNoMov.esc=v=>String(v??'');cNoMov.attr=cNoMov.esc;
 volunteers(cNoMov,stage1Complete);
 const mNoMov=load(cNoMov,[tracker(cNoMov)]);
 const xNoMov=cNoMov.profileMix(mNoMov,mNoMov.byCode.BA1);
 assert.equal(xNoMov.movs,false);assert.equal(xNoMov.cvs,true);assert.equal(xNoMov.complete,1);
 assert.equal(cNoMov.profileSegments(xNoMov)[0].label,'With attendees & teams');
 assert.doesNotMatch(cNoMov.profileStack(xNoMov,{tracker:true,head:true}),/Complete|fully complete/);
});
test('Stage 2 BA2 CSPMC & sub-committees cell is clickable and renders a modal listing all 9 sub-committees',()=>{
 const c=context();c.esc=v=>String(v??'');c.attr=c.esc;
 const ba2Name=c.DEFAULT_ACTIVITIES.find(a=>a.code==='BA2').name;
 const s2=c.STAGE2_BODIES;
 // Encode 1 compliant committee (Bookkeeper), 1 needs-fixing committee (CSPMC with 1 member, no chair), and leave the remaining 7 unencoded.
 volunteers(c,[
   ['Village A','1001','Ana','Cruz',s2.find(b=>b.id==='BOOKKEEPER').name,'Member','female'],
   ['Village A','1001','Ben','Reyes',s2.find(b=>b.id==='CSPMC').name,'Member','male']
 ]);
 const m=load(c,[tracker(c,{'CRIP/MC09 Activity':ba2Name})],[]);
 const ba2=m.byCode.BA2, vaRow=ba2.rows.find(r=>r.name==='Village A');
 // In Barangay Encoding Status, "2 of 9 encoded" is a clickable button targeting the cv modal.
 const statusHtml=c.profileStatusTable(m,ba2,ba2.rows);
 assert.match(statusHtml,new RegExp('<button type="button"[^>]*data-act="profile-cell" data-row="'+vaRow.key.replace(/[|]/g,'\\|')+'" data-kind="cv"[^>]*>.*2 of 9 encoded'));
 // In the Activity & MOV checklist view, the 2/9 cell is also clickable to open the same modal.
 const gridHtml=c.profileChecklistGrid(m,ba2,ba2.rows);
 assert.match(gridHtml,new RegExp('<button type="button"[^>]*data-act="profile-cell" data-row="'+vaRow.key.replace(/[|]/g,'\\|')+'" data-kind="cv"[^>]*>2/9</button>'));
 // The modal body lists all 9 Stage 2 committees with statuses, member counts, composition notes and View links.
 const modalHtml=c.profileCvPanelHtml(m,vaRow);
 assert.match(modalHtml,/CSPMC &amp; sub-committees/);
 assert.match(modalHtml,/Encoded in KCIS <b>2\/9<\/b>/);
 assert.match(modalHtml,/Total members <b>2<\/b>/);
 s2.forEach(b=>assert.ok(modalHtml.indexOf('<strong>'+b.short+'</strong>')!==-1,'lists '+b.short));
 assert.match(modalHtml,/✓ Encoded/);assert.match(modalHtml,/⚠ Needs fixing/);assert.match(modalHtml,/○ Not encoded/);
 assert.match(modalHtml,/<span class="tiny">no Chairperson<\/span>/);assert.doesNotMatch(modalHtml,/no Chairperson; 1 of 3 minimum members/,'the CSPMC is Chairperson-only, with no member minimum');
 assert.match(modalHtml,/data-act="profile-cv-cell" data-v="Province A\|Town\|Village A" data-body="CSPMC"/);
 assert.match(modalHtml,/data-act="profile-home" data-v="cvmap"/);
 // Restoring saved preferences preserves panel.kind === 'cv'.
 c.preferences={municipalityProfile:{municipality:m.key,stage:2,activity:'BA2',panel:{row:vaRow.key,requirement:'',kind:'cv'}}};
 c.PROFILE_RESTORED=false;c.profileRestore();
 assert.equal(c.PROFILE_STATE.panel.kind,'cv');
});
test('print preview Stages and Layout modes fit all stages via Summary, Compact (1 cell/activity), and Full detail',()=>{
 const c=context();c.esc=v=>String(v??'');c.attr=c.esc;
 const ba2Name=c.DEFAULT_ACTIVITIES.find(a=>a.code==='BA2').name;
 const m=load(c,[tracker(c),tracker(c,{'CRIP/MC09 Activity':ba2Name})],['29','30','31','37','35','36'].map(t=>attachment(c,t)));
 c.PROFILE_STATE.stage=1;c.PROFILE_DIR.format='frac';c.PROFILE_DIR.search='';c.PROFILE_DIR.mshow='all';c.PROFILE_DIR.msort='high';
 // Extra preview controls save and validate without changing default profilePrintSettings() shape when omitted.
 const doc={prefKey:'checklistPrint',orient:'landscape',extras:c.profilePrintStageExtras(1,true)};
 assert.deepEqual(plain(c.profilePrintSettings(doc)),{paper:'a4',orient:'landscape',margin:'normal',scale:100,stages:'current',layout:'full'});
 c.profileSavePrintSettings({paper:'a4',orient:'landscape',margin:'normal',scale:100,stages:'started',layout:'compact'},doc);
 assert.equal(c.profilePrintSettings(doc).stages,'started');assert.equal(c.profilePrintSettings(doc).layout,'compact');
 // 1. Regional Summary only (Stages 1-2): fits on 1 page with Combined + Stage 1 + Stage 2 columns.
 const sumHtml=c.profileDirMatrixReportHtml({paper:'a4',orient:'landscape',margin:'normal',scale:100,stages:'started',layout:'summary'});
 assert.match(sumHtml,/Stages 1–2 summary by municipality/);
 assert.match(sumHtml,/<span>Stage 1<\/span>Assessment & Planning/);assert.match(sumHtml,/<span>Stage 2<\/span>Sub-Project Development/);
 assert.doesNotMatch(sumHtml,/prep-checklist-sec/,'summary stays on one sheet');
 // 2. Regional Compact (Stages 1-2, 15 activities): fits all 15 activities across 1 A4 landscape sheet (1 cell/activity).
 const cmpHtml=c.profileDirMatrixReportHtml({paper:'a4',orient:'landscape',margin:'normal',scale:100,stages:'started',layout:'compact'});
 assert.match(cmpHtml,/prep-pdm-compact/);assert.match(cmpHtml,/Stages 1–2 · Fully complete by activity/);
 assert.doesNotMatch(cmpHtml,/prep-checklist-sec/,'all 15 Stage 1-2 activities fit on 1 landscape page');
 assert.match(cmpHtml,/<span>2<\/span>1st BA/);assert.match(cmpHtml,/<span>6<\/span>2nd BA/);
 // 3. Regional Full detail (All stages 1-3): Page 1 summary + stage-by-stage Enc/Att/MOV blocks cleanly page-broken.
 const fullHtml=c.profileDirMatrixReportHtml({paper:'a4',orient:'landscape',margin:'normal',scale:100,stages:'all',layout:'full'});
 assert.match(fullHtml,/All stages \(1–3\) summary by municipality/);
 assert.match(fullHtml,/Stage 1 · Activities/);assert.match(fullHtml,/Stage 2 · Activities|Stage 2 activities/);assert.match(fullHtml,/Stage 3 activities/);
 assert.equal(c.PROFILE_STATE.stage,1,'multi-stage rendering restores active stage');
 // Email summary reflects multi-stage scope.
 const emailLines=Array.from(c.profileDirMatrixEmailSummary({stages:'started'}));
 assert.match(emailLines[0],/Stages 1–2/);assert.ok(emailLines.some(l=>/^- Stage 1:/.test(l)));assert.ok(emailLines.some(l=>/^- Stage 2:/.test(l)));
 // 4. Single-municipality report: Summary omits checklists; All stages stacks Stage 1, 2 & 3 with dividers.
 const mSum=c.profileReportHtml(m,{paper:'a4',orient:'landscape',margin:'normal',scale:100,stages:'started',layout:'summary'});
 assert.match(mSum,/Stages 1–2 monitoring report/);assert.match(mSum,/Stage 1 complete/);assert.match(mSum,/Stage 2 complete/);
 assert.match(mSum,/Stage 1 · Assessment & Planning/);assert.match(mSum,/Stage 2 · Sub-Project Development/);
 assert.doesNotMatch(mSum,/prep-checklist-sec/,'summary layout omits multi-page MOV checklists');
 const mAll=c.profileReportHtml(m,{paper:'a4',orient:'landscape',margin:'normal',scale:100,stages:'all',layout:'full'});
 assert.match(mAll,/All stages \(1–3\) monitoring report/);assert.match(mAll,/Stage 3 · Sub-Project Implementation/);
 assert.match(mAll,/<h2>Stage 1 · /);assert.match(mAll,/<h2>Stage 2 · /);assert.match(mAll,/<h2>Stage 3 · /);
 assert.equal(c.PROFILE_STATE.stage,1,'municipal multi-stage report restores active stage');
});
test('multi-stage print Overall weights each stage by activity targets so Stage 2 CV volume cannot pull Overall below Fully complete',()=>{
 const c=context();c.esc=v=>String(v??'');c.attr=c.esc;
 // Load Volunteer List (Stage 1 BResT/SFMSC encoded, Stage 2 CSPMC & 9 sub-committees at 0) and complete all Stage 1 activities for Province A|Town.
 const BR='Barangay Resilience Team', SF='Stakeholders Feedback Mechanism Sub Committee (SFMSC - Barangay)', MR='Municipal Resilience Team (MResT)';
 volunteers(c,[
  ['','','Mayor','One',MR,'Chairperson','male'],
  ['Village A','1001','Ana','Cruz',BR,'Chairperson','female'],
  ['Village A','1001','Ben','Reyes',SF,'Chairperson','male'],
  ['Village B','1002','Cara','Diaz',BR,'Chairperson','female'],
  ['Village B','1002','Dan','Lim',SF,'Chairperson','male']
 ]);
 const m=load(c,[tracker(c)],[]);
 // Mark every Stage 1 target of Province A|Town complete (encoded, attendees, MOVs ready) while Stage 2 stays at 0.
 c.profileStageActivities(m,1).forEach(a=>{
  a.tally.encoded=a.tally.complete=a.tally.expected;
  a.tally.movSubmitted=a.tally.movRequired;
  a.rows.forEach(r=>{if(r.expected){r.encoded=true;r.withAttendees=true;if(r.group)r.group.ready=true;}});
 });
 const mm=c.profileDirMultiModel([1,2]);
 const town=mm.lines.find(l=>l.c.key==='Province A|Town');
 const s1Line=town.byStage[1], s2Line=town.byStage[2];
 const expectedRate=(s1Line.overall.rate*s1Line.complete.t + s2Line.overall.rate*s2Line.complete.t)/(s1Line.complete.t+s2Line.complete.t);
 assert.ok(Math.abs(town.overall.rate-expectedRate)<1e-9,'combined Overall matches target-weighted average of stage Overalls');
 assert.ok(town.overall.rate>=town.rate-1e-9,'combined Overall ('+town.overall.rate+') is not lower than Fully complete ('+town.rate+')');
 const regExpected=(mm.region.stageTotals[1].overall.rate*mm.region.stageTotals[1].complete.t + mm.region.stageTotals[2].overall.rate*mm.region.stageTotals[2].complete.t)/(mm.region.stageTotals[1].complete.t+mm.region.stageTotals[2].complete.t);
 assert.ok(Math.abs(mm.region.overall.rate-regExpected)<1e-9,'region Overall matches target-weighted average of stage Overalls');
 const html=c.profileDirMatrixReportHtml({paper:'a4',orient:'landscape',margin:'normal',scale:100,stages:'started',layout:'compact'});
 assert.match(html,/Weighted average of Stages 1–2 overall rates by activity targets/);
});
test('percentages never round up to 100% while any item is still lacking',()=>{
 const c=context();
 // Santa Monica case: 79/79 enc, 79/79 att, 23/23 cv, 264/268 movs -> 99.6269% Overall
 const almost=(1+1+1+264/268)/4;
 assert.equal(c.profilePctInt(almost),99);
 assert.equal(c.profilePctInt(0.9999),99);
 assert.equal(c.profilePctInt(1),100);
 assert.equal(c.profilePctInt(1-1e-12),100);
 assert.equal(c.profilePct(267,268),'99%');
 assert.equal(c.profilePct(268,268),'100%');
 assert.equal(c.profilePct1(almost),99.6);
 assert.equal(c.profilePct1(0.9999),99.9);
 assert.equal(c.profilePct1(1),100);
 assert.equal(c.profileDirMatrixText({rate:almost,assessed:true},'pct'),'99%');
 assert.equal(c.profileDirMatrixCss({rate:almost,assessed:true}),'pdm-mid');
 assert.equal(c.profileDirMatrixText({v:267,t:268,assessed:true},'pct'),'99%');
 assert.equal(c.profileDirMatrixText({rate:1,assessed:true},'pct'),'100%');
 assert.equal(c.profileDirMatrixCss({rate:1,assessed:true}),'pdm-ok');
});
test('report pictures: pages end at a row that fits, file names count the pages, hover parts are dropped', () => {
 const c = context(), plain = v => JSON.parse(JSON.stringify(v));
 // 1000 px of rows every 40 px on 300 px pages: each page ends at the last row that fits.
 const rows = Array.from({ length: 25 }, (_, i) => (i + 1) * 40);
 assert.deepEqual(plain(c.reportImageSlices(1000, 300, rows)), [[0, 280], [280, 560], [560, 840], [840, 1000]]);
 // A block taller than a page (no cut past 30% of it) is cut at the page end.
 assert.deepEqual(plain(c.reportImageSlices(700, 300, [50, 690])), [[0, 300], [300, 600], [600, 700]]);
 assert.deepEqual(plain(c.reportImageSlices(120, 300, [40, 80])), [[0, 120]], 'a short sheet is one page');
 assert.deepEqual(plain(c.reportImageSlices(0, 300, [])), [[0, 1]]);
 assert.equal(c.reportImageName('PCRP Report: Town/Prov', 1, 3), 'PCRP Report- Town-Prov - p2 of 3.png');
 assert.equal(c.reportImageName('PCRP Report', 0, 1), 'PCRP Report.png');
 assert.equal(c.reportImageBareSelector('button.pkpi:hover'), 'button.pkpi');
 assert.equal(c.reportImageBareSelector('.prep li::before'), '.prep li');
 assert.equal(c.reportImageBareSelector('.prep tr:nth-child(2n) td'), '.prep tr:nth-child(2n) td');
});
