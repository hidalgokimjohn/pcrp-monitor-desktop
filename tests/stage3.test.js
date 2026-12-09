const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ROOT=path.join(__dirname,'..');
function context(){
 const c={console,TextDecoder,TextEncoder,Blob,Response,Date,DataView,Uint8Array,ArrayBuffer,setTimeout,clearTimeout,
  document:{addEventListener(){}},navigator:{},STATE:{computed:false,stage:1,page:'profile'},S:{overview:null},LOADED:{},IMPORT_ERRORS:[],
  preferences:{},prefs:()=>c.preferences,savePrefs:p=>{c.preferences=p;},today:()=> '2026-12-03',
  isMunicipalUser:()=>false,homeKey:()=>'',homeLabel:()=>'Region',
  $:()=>null,toast(){},go:p=>{c.STATE.page=p;},renderStatus(){},loadReferenceTables(){},setTabsEnabled(){},renderImport(){},updateTabBadges(){},
  n:v=>v==null?'—':String(v),normSearch:v=>String(v||'').trim().toLowerCase(),BUILT_IN:{monitorVersion:'test'},PEOPLE:null};
 c.pctText=v=>v==null?'—':(Math.round(v*1000)/10).toFixed(1)+'%';
 c.activityProgressSum=items=>items.reduce((t,x)=>{['expected','encoded','complete','movsReady','movBacklog'].forEach(k=>t[k]+=x[k]||0);return t;},{expected:0,encoded:0,complete:0,movsReady:0,movBacklog:0});
 c.window=c;vm.createContext(c);
 ['src/router.js','src/actions.js','vendor/monitor/Code.js','vendor/monitor/Store.js','vendor/monitor/WebApp.js','src/runtime.js','src/activity-tracker.js','src/mov-core.js','src/people-core.js','src/volunteers.js','src/brest.js','src/cspmc.js','src/mrest.js','src/people.js','src/verify.js','src/mov-ui.js','src/profile-core.js','src/profile-checklists.js','src/profile-directory.js','src/profile-views.js','src/profile-print.js','src/municipality-profile.js','src/kpis.js'].forEach(f=>vm.runInContext(fs.readFileSync(path.join(ROOT,f),'utf8'),c,{filename:f}));
 vm.runInContext(fs.readFileSync(path.join(ROOT,'vendor/monitor/JS_Health.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1],c);
 c.baselineMunis=()=>c.profileIndex().base.muniList.map(m=>({province:m.province,municipality:m.municipality}));
 c.TABS.Baseline={headers:['Province','Municipality','Barangay','Monitored','Stage 2 Prioritized'],rows:[['Province A','Town','Village A','Yes','Yes'],['Province A','Town','Village B','Yes','No']]};
 // The bundled Activities tab carries Stages 1 and 2 only; Stage 3 comes from the defaults.
 c.TABS.Activities={headers:['Seq','Code','KCIS Name','Label','Level','Households','Field conduct','Stage','Prioritized'],
  rows:c.DEFAULT_ACTIVITIES.filter(a=>a.stage<3).map(a=>[a.seq,a.code,a.name,a.label,a.level,a.households?'Yes':'No',a.field,a.stage,a.prioOnly?'Yes':'No'])};
 return c;
}
function tracker(c,changes={}){const v={Region:'Region',Province:'Province A','City / Municipality':'Town',Barangay:'Village A',Modality:'PCRP','CRIP/MC09 Activity':'1st BA','Activity Title':'Assembly','Actual Start':'2026-10-01','Actual End':'2026-10-02','Participants - Male':3,'Participants - Female':7,'Participants - Unspecified':0,'Participants - Total':10,'Person Volunteers - Male':0,'Person Volunteers - Female':0,'Person Volunteers - Unspecified':0,'Person Volunteers - Total':0,...changes};return Array.from(c.ACTIVITY_TRACKER_HEADERS,h=>v[h]??'');}
function load(c,rows){c.TABS.Raw_Activity_Tracker={headers:Array.from(c.ACTIVITY_TRACKER_HEADERS),rows};c.LOADED.activityTracker={};const snap=c.computeAll('2026-12-03');c.STATE.computed=true;c.S.overview=c.apiOverview('');return snap;}
const STAGE3=['CBTW','PROC','SPI','OMW','BDC_TRANCHE'];

test('the five SM7 Annex K Stage 3 activities are in the catalog, not started, after Stage 2',()=>{
 const c=context(),acts=c.readActivities(),s3=acts.filter(a=>a.stage===3);
 assert.deepEqual(Array.from(s3,a=>a.code),STAGE3);
 assert.ok(s3.every(a=>a.field==='Not started'&&!a.households));
 assert.deepEqual(Array.from(s3,a=>a.level),['Municipal','Barangay','Barangay','Municipal','Barangay']);
 assert.deepEqual(Array.from(s3,a=>a.prioOnly),[false,true,true,false,true]);
 assert.ok(s3.every(a=>Number(a.seq)>11));
 assert.deepEqual(Array.from(c.TRACKED_STAGES),[1,2,3]);
 assert.deepEqual([c.normStage(3),c.normStage('3'),c.normStage(2),c.normStage(4),c.normStage(undefined)],[3,3,2,1,1]);
});

test('Stage 3 records map to Stage 3, never to the Stage 1 BDC meeting or the Stage 2 O&M groups',()=>{
 const c=context(),ix=c.buildActivityIndex(c.readActivities()),k=name=>c.classify(ix,null,name,null);
 assert.equal(k('Community-Based Training Workshop for Community Volunteers'),'CBTW');
 assert.equal(k('Community Procurement'),'PROC');
 assert.equal(k('Sub-Project Implementation'),'SPI');
 assert.equal(k('Operation and Maintenance Workshop'),'OMW');
 assert.equal(k('BDC Meeting: Approval of the 2nd and Final Tranche Request'),'BDC_TRANCHE');
 // Variants that reach the keyword rules: before Stage 3 these read as BDC and FOMG.
 assert.equal(k('BDC Meeting - 2nd & Final Tranche Release'),'BDC_TRANCHE');
 assert.equal(k('O&M Workshop for the O&M Group'),'OMW');
 assert.equal(k('Community-Managed Procurement of Goods'),'PROC');
 // Stages 1 and 2 are unchanged.
 assert.equal(k('Barangay Development Council Meeting: Feedbacking of MRP Result, Resource Accessing and Selection of CSPMC, PPSC and O&MSC (year 2 & 3 Prioritized Barangays)'),'BDC');
 assert.equal(k('BDC Meeting'),'BDC');
 assert.equal(k('Formation of Operation and Maintenance Groups'),'FOMG');
 assert.equal(k('2nd BA: Selection of CSPMC, Planning for SP Implementation and Concept Note Development (For Prio Barangays)'),'BA2');
 assert.equal(k('Training for Community Sub-Project Management Committee (CSPMC)'),'TR_CSPMC');
});

test('Stage 3 adds nothing owed and keeps its own tally apart from Stage 2',()=>{
 const c=context();
 const snap=load(c,[tracker(c),tracker(c,{'CRIP/MC09 Activity':'Community Procurement'}),tracker(c,{'City / Municipality':'Town',Barangay:'','CRIP/MC09 Activity':'Operation and Maintenance Workshop'})]);
 const pipe=code=>snap.pipeline.find(p=>p.code===code);
 for (const code of STAGE3) assert.equal(pipe(code).stage,3,code);
 assert.equal(pipe('PROC').expected,1);            // the prioritized barangay only
 assert.equal(pipe('PROC').encoded,1);
 assert.equal(pipe('OMW').expected,1);             // one municipality
 assert.equal(snap.barangayRows.length,2);
 assert.ok(snap.barangayRows.every(b=>!b.todo.some(t=>/Procurement|Implementation|Tranche|Workshop/.test(t))),'not-started Stage 3 activities are never owed');
 const sum=(stage,k)=>snap.pipeline.filter(p=>p.stage===stage).reduce((s,p)=>s+p[k],0);
 assert.equal(snap.region.stage2Expected,sum(2,'expected'));
 assert.equal(snap.region.stage3Expected,sum(3,'expected'));
 assert.equal(snap.region.stage3Complete,sum(3,'complete'));
 assert.ok(!snap.health || !JSON.stringify(snap.health).includes('Unrecognized controlled activity: Community Procurement'));
});

test('the KPI page and Community Volunteer checklist explain Stage 3 instead of showing Stage 1 figures',()=>{
 const c=context();load(c,[tracker(c,{'BA Participation - Total HH in Barangay':100,'BA Participation - Total HH Represented':80})]);
 assert.deepEqual(Array.from(c.profileQuorumCodes(3)),[]);
 assert.deepEqual(Array.from(c.profileQuorumCodes(2)),['BA2','BA3']);
 const d=c.kpiCollect('',3),g=d.groups.find(x=>x.id==='households');
 assert.equal(d.stage,3);assert.equal(g.cards.length,0);assert.match(g.empty,/Stage 3 holds no barangay assembly/);
 const rows=c.kpiExportRows(d,'households');assert.equal(rows.length,2);assert.equal(rows[1][4],'Not applicable');
 assert.equal(c.kpiCollect('',1).groups[0].empty,'');
 assert.deepEqual(Array.from(c.profileCvBodies(3)),[]);
 c.PROFILE_STATE.stage=3;const model=c.profileModel('Province A|Town');
 assert.match(c.profileCvMapHtml(model),/Stage 3 forms no new committees/);
 assert.deepEqual(Array.from(c.profileStageActivities(model,3),a=>a.code),STAGE3);
});

test('the header switch, saved preferences and deep links keep Stage 3',()=>{
 const c=context();c.preferences.municipalityProfile={};c.STATE.stage=3;c.profileRestore();assert.equal(c.PROFILE_STATE.stage,3);
 c.preferences.kpiDashboard={stage:3};c.kpiRestore();assert.equal(c.KPI_UI.stage,3);
 const html=fs.readFileSync(path.join(ROOT,'src/app.html'),'utf8');
 assert.match(html,/data-act="global-stage" data-v="3"[^>]*>Stage 3</);
 const app=fs.readFileSync(path.join(ROOT,'src/app.js'),'utf8');
 assert.doesNotMatch(app+fs.readFileSync(path.join(ROOT,'src/kpis.js'),'utf8')+fs.readFileSync(path.join(ROOT,'src/municipality-profile.js'),'utf8'),/stage\) === 2 \? 2 : 1|stage === 2 \? 2 : 1/);
});
