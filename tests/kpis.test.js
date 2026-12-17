const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ROOT=path.join(__dirname,'..');
function context(){
 const c={console,TextDecoder,TextEncoder,Blob,Response,Date,DataView,Uint8Array,ArrayBuffer,setTimeout,clearTimeout,
  document:{addEventListener(){}},navigator:{},STATE:{computed:false,stage:1,page:'profile'},S:{overview:null},LOADED:{},IMPORT_ERRORS:[],
  preferences:{},prefs:()=>c.preferences,savePrefs:p=>{c.preferences=p;},today:()=> '2026-11-05',
  isMunicipalUser:()=>c.preferences.role==='pea_mdm',homeKey:()=>c.preferences.homeKey||'',homeLabel:()=>c.preferences.homeKey||'Region',
  $:()=>null,toast(){},go:p=>{c.STATE.page=p;},renderStatus(){},loadReferenceTables(){},setTabsEnabled(){},renderImport(){},updateTabBadges(){},
  n:v=>v==null?'—':String(v),normSearch:v=>String(v||'').trim().toLowerCase(),BUILT_IN:{monitorVersion:'test'},PEOPLE:null};
 c.pctText=v=>v==null?'—':(Math.round(v*1000)/10).toFixed(1)+'%';
 c.activityProgressSum=items=>items.reduce((t,x)=>{['expected','encoded','complete','movsReady','movBacklog'].forEach(k=>t[k]+=x[k]||0);return t;},{expected:0,encoded:0,complete:0,movsReady:0,movBacklog:0});
 c.window=c;vm.createContext(c);
 ['src/router.js','src/actions.js','vendor/monitor/Code.js','vendor/monitor/Store.js','vendor/monitor/WebApp.js','src/runtime.js','src/activity-tracker.js','src/mov-core.js','src/people-core.js','src/volunteers.js','src/brest.js','src/cspmc.js','src/mrest.js','src/people.js','src/verify.js','src/mov-ui.js','src/profile-core.js','src/profile-checklists.js','src/profile-directory.js','src/profile-views.js','src/profile-print.js','src/municipality-profile.js','src/kpis.js'].forEach(f=>vm.runInContext(fs.readFileSync(path.join(ROOT,f),'utf8'),c,{filename:f}));
 vm.runInContext(fs.readFileSync(path.join(ROOT,'vendor/monitor/JS_Health.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1],c);
 c.baselineMunis=()=>c.profileIndex().base.muniList.map(m=>({province:m.province,municipality:m.municipality}));
 c.TABS.Baseline={headers:['Province','Municipality','Barangay','Monitored','Stage 2 Prioritized'],rows:[['Province A','Town','Village A','Yes','Yes'],['Province B','Town','Village B','Yes','Yes']]};
 c.TABS.Activities={headers:['Seq','Code','KCIS Name','Label','Level','Households','Field conduct','Stage','Prioritized'],rows:c.DEFAULT_ACTIVITIES.map(a=>[a.seq,a.code,a.name,a.label,a.level,a.households?'Yes':'No',a.field,a.stage,a.prioOnly?'Yes':'No'])};
 return c;
}
function tracker(c,changes={}){const v={Region:'Region',Province:'Province A','City / Municipality':'Town',Barangay:'Village A',Modality:'PCRP','CRIP/MC09 Activity':'1st BA','Activity Title':'Assembly','Actual Start':'2026-10-01','Actual End':'2026-10-02','Participants - Male':3,'Participants - Female':7,'Participants - Unspecified':0,'Participants - Total':10,...changes};return Array.from(c.ACTIVITY_TRACKER_HEADERS,h=>v[h]??'');}
function load(c,rows=[tracker(c)]){c.TABS.Raw_Activity_Tracker={headers:Array.from(c.ACTIVITY_TRACKER_HEADERS),rows};c.LOADED.activityTracker={};c.computeAll('2026-11-05');c.STATE.computed=true;c.S.overview=c.apiOverview('');}
function metric(data,id){return data.groups.flatMap(g=>g.cards).find(c=>c.id===id);}
function households(c, province='Province A', listed=100, present=80, code='1st BA') {
 return tracker(c,{Province:province,Barangay:province==='Province A'?'Village A':'Village B','CRIP/MC09 Activity':code,
  'BA Participation - Total HH in Barangay':listed,'BA Participation - Total HH Represented':present});
}
test('KPI groups and exports retain only SM7 indicators, with manual references',()=>{
 const c=context();load(c,[households(c),households(c,'Province B',200,100)]);
 const d=c.kpiCollect('',1);
 assert.deepEqual(Array.from(d.groups,g=>g.id),['households','mrest']);
 assert.deepEqual(Array.from(d.groups.flatMap(g=>g.cards),m=>m.id),['quorum-BA1','mrestWomen','mrestInstitutionalized']);
 assert.equal(metric(d,'quorum-BA1').value,'60.00%');
 for(const section of ['households','mrest']) {
  const rows=c.kpiExportRows(d,section);assert.equal(rows.length,section==='mrest'?3:2);
  assert.equal(rows[0][6],'Manual reference');assert.match(rows[1][6],/SM7/);
  assert.doesNotMatch(JSON.stringify(rows),/Composite readiness|MOV backlog|Rows matching|Encoded activities/);
 }
});
test('municipal scope is enforced in calculations and CSV exports',()=>{
 const c=context();load(c,[households(c),households(c,'Province B',200,100)]);
 c.preferences={role:'pea_mdm',homeKey:'Province A|Town'};c.KPI_UI.scope='m:Province B|Town';
 assert.equal(c.kpiScope(),'m:Province A|Town');
 const d=c.kpiCollect('m:Province B|Town',1);assert.equal(d.models.length,1);
 assert.equal(metric(d,'quorum-BA1').value,'80.00%');
 assert.ok(c.kpiExportRows(d,'households').slice(1).every(r=>r[0]==='m:Province A|Town'));
});
test('stage-specific household rates keep separate denominators and preserve profile navigation',()=>{
 const c=context();load(c,[households(c,'Province A',100,80,'2nd BA'),households(c,'Province A',200,100,'3rd BA')]);
 c.PROFILE_STATE.stage=1;const d=c.kpiCollect('m:Province A|Town',2);
 assert.equal(metric(d,'quorum-BA2').value,'80.00%');assert.equal(metric(d,'quorum-BA3').value,'50.00%');
 assert.equal(metric(d,'quorum-BA1'),undefined);assert.equal(c.PROFILE_STATE.stage,1);
});
test('missing imports stay unassessed; partial denominators are computed with a note; reported zero remains zero',()=>{
 const c=context();assert.equal(metric(c.kpiCollect('',1),'quorum-BA1').value,null);
 load(c,[households(c,'Province A',100,0)]);
 const full=metric(c.kpiCollect('m:Province A|Town',1),'quorum-BA1');assert.equal(full.value,'0.00%');assert.equal(full.note,'');
 load(c,[households(c,'Province A',100,80)]);
 const partial=metric(c.kpiCollect('',1),'quorum-BA1');assert.equal(partial.value,'80.00%');assert.match(partial.detail,/1\/2 barangays reporting/);
 assert.match(partial.note,/Partial: computed from 1 of 2 barangays\. 1 barangay has no complete household counts/);
 assert.match(c.kpiExportRows(c.kpiCollect('',1),'households')[1][5],/^Partial: /);
 load(c,[]);assert.equal(metric(c.kpiCollect('',1),'quorum-BA1').value,null);
});
test('committee rosters and EO verification do not establish MResT institutionalization',()=>{
 const c=context();load(c);c.LOADED.volunteers={};
 c.profileKpis=()=>{throw Error('Must not substitute committee composition for LDC membership');};
 const card=metric(c.kpiCollect('',1),'mrestInstitutionalized');
 assert.equal(card.value,null);assert.match(card.detail,/regular Local Development Council members/);
 assert.equal(c.kpiExportRows(c.kpiCollect('',2),'mrest')[1][1],'All stages');
});
test('old saved sections migrate and removed operational sections have no KPI shortcut',()=>{
 const c=context();c.preferences.kpiDashboard={section:'quality',scope:'p:Province A',stage:2,form:'att'};
 c.kpiRestore();assert.equal(c.KPI_UI.section,'households');assert.equal(c.KPI_UI.stage,2);
 for(const section of ['movs','verification','quality','volunteers','brest','cspmc']) assert.equal(c.kpiPageLink(section,''),'');
 c.openKpiPage('mrest','Province A|Town');assert.equal(c.KPI_UI.section,'mrest');assert.equal(c.STATE.page,'kpis');
 c.openKpiPage('activities');assert.equal(c.KPI_UI.section,'households');
});
test('household participation breakdown covers every assembly at municipal and barangay level',()=>{
 const c=context();
 c.TABS.Baseline.rows.push(['Province A','Town','Village C','Yes','No']);
 load(c,[households(c,'Province A',100,80),households(c,'Province B',200,100),households(c,'Province A',50,20,'2nd BA'),
  tracker(c,{Barangay:'Village C','BA Participation - Total HH in Barangay':40,'BA Participation - Total HH Represented':10})]);
 const d=c.kpiCollect('',1),hh=c.kpiHouseholdData(d.models);
 assert.deepEqual(Array.from(hh.assemblies,a=>a.code),['BA1','BA2','BA3'],'all assemblies, whatever the stage switch');
 const town=hh.munis.find(r=>r.model.province==='Province A');
 assert.equal(c.pctText(town.cells[0].rate),'64.3%');assert.equal(town.cells[0].reporting,2);
 assert.equal(c.pctText(town.cells[1].rate),'40.0%');assert.equal(town.cells[2].rate,null);
 assert.equal(c.pctText(hh.total[0].rate),'55.9%','region total pools households: 190 of 340');
 const a=town.model,ia=a.barangays.findIndex(b=>b.barangay==='Village A'),ic=a.barangays.findIndex(b=>b.barangay==='Village C');
 assert.equal(c.kpiHouseholdCell(a,'BA1',ia).status,'met');assert.equal(c.kpiHouseholdCell(a,'BA1',ic).status,'below');
 assert.equal(c.kpiHouseholdCell(a,'BA2',ic).expected,false,'2nd BA targets prioritized barangays only');
 assert.equal(c.kpiHouseholdCell(a,'BA3',ia).status,'noreport');
 c.esc=v=>String(v??'');c.attr=c.esc;
 const muni=c.kpiHouseholdView(d,'municipal');
 assert.match(muni,/data-act="kpi-hh-muni" data-v="Province A\|Town"/);assert.match(muni,/title="90 of 140 households · 2 of 2 barangays reporting, 1 at 70% or more"><div class="kpi-hh-in"><b>64.28%<\/b><span class="kpi-hh-brgy">2\/2 brgy<\/span><span><\/span><\/div>/);
 assert.match(muni,/<div class="kpi-hh-in"><b>40\.00%<\/b><span class="kpi-hh-brgy">1\/1 brgy<\/span><span><\/span><\/div>/,'2nd BA denominator counts Stage 2 prioritized target barangays');
 assert.match(muni,/<div class="kpi-hh-in"><b>○<\/b><span class="kpi-hh-brgy">0\/1 brgy<\/span><span><\/span><\/div>/,'assemblies with no counts still show 0/y target barangays');
 assert.match(muni,/<td class="kpi-hh-prov">Province A<\/td><th scope="row"><button[^>]*>Town<\/button><\/th>/,'the province has its own column');
 assert.match(muni,/<tr class="kpi-hh-total"><td class="kpi-hh-prov"><\/td><th scope="row">Whole region<\/th><td class="kpi-hh is-below"[^>]*><div class="kpi-hh-in"><b>55.88%<\/b><span class="kpi-hh-brgy">3\/3 brgy<\/span><span><\/span><\/div><\/td><td class="kpi-hh is-below is-partial"[^>]*><div class="kpi-hh-in"><b>40\.00%<\/b><span class="kpi-hh-brgy">1\/2 brgy<\/span><em class="kpi-hh-partial">Partial<\/em><\/div><\/td>/,'region total pools households, shows x/y brgy, and marks incomplete totals Partial');
 assert.match(muni,/id="kpi-hh-search"/);assert.match(muni,/data-act="kpi-hh-sort" data-v="province"/);
 const brgy=c.kpiHouseholdView(c.kpiCollect('m:Province A|Town',1),'barangay');
 assert.match(brgy,/<th scope="col" class="kpi-hh-col" aria-sort="none"><button type="button" class="kpi-hh-sort" data-act="kpi-hh-sort" data-v="BA1"[^>]*>1st Barangay Assembly \(1st BA\)<i aria-hidden="true"><\/i><span>Stage 1<\/span><\/button><\/th>/,'assemblies are the columns and sort the table');
 assert.match(brgy,/<th scope="row">Village A<\/th><td class="kpi-hh is-met"[^>]*><b>80.00%<\/b><\/td><td class="kpi-hh is-below"[^>]*><b>40.00%<\/b><\/td><td class="kpi-hh is-none"[^>]*>○<\/td>/);
 assert.match(brgy,/<th scope="row">Village C<\/th><td class="kpi-hh is-below" title="Village C · 25.00% · 10 of 40 households"><b>25.00%<\/b><\/td><td class="kpi-hh is-na"[^>]*>–<\/td>/);
 assert.match(brgy,/<tr class="kpi-hh-total"><th scope="row">Town \(municipal\)<\/th><td class="kpi-hh is-below"[^>]*><div class="kpi-hh-in"><b>64.28%<\/b><span class="kpi-hh-brgy">2\/2 brgy<\/span>/);
 assert.doesNotMatch(brgy,/kpi-hh-group/,'one municipality needs no group rows');
 assert.match(brgy,/data-act="kpi-hh-print"/,'the breakdown offers a printed report');
 const report=c.kpiHouseholdReportHtml(d,'municipal');
 assert.match(report,/<h1>Household participation in barangay assemblies<\/h1>/);assert.match(report,/Whole region · Municipal level/);
 assert.match(report,/<span>1st Barangay Assembly · Stage 1<\/span><strong class="prep-warn">55.88%<\/strong><small>190 of 340 households · 3\/3 barangays reporting, 1 at 70% or more<\/small>/,'the strip pools the area');
 assert.match(report,/<span>2nd Barangay Assembly · Stage 2<\/span><strong class="prep-warn">40\.00%<\/strong><small>Partial · 20 of 50 households · 1\/2 barangays reporting, 0 at 70% or more<\/small>/,'incomplete stage totals carry Partial in the print strip');
 assert.match(report,/<table class="prep-table prep-hh">/);assert.doesNotMatch(report,/data-act="kpi-hh-muni"/,'no buttons on paper');
 assert.match(report,/<div class="kpi-hh-in"><b>64.28%<\/b><span class="kpi-hh-brgy">2\/2 brgy<\/span><span><\/span><small>90\/140<\/small><\/div>/,'print shows the counts under each rate');
 const town2=c.kpiHouseholdReportHtml(c.kpiCollect('m:Province A|Town',1),'barangay');
 assert.match(town2,/<th scope="row">Village A<\/th><td class="kpi-hh is-met"[^>]*><b>80.00%<\/b><small>80\/100<\/small><\/td>/);
 const rows=c.kpiHouseholdRows(c.kpiCollect('m:Province A|Town',1),'barangay');
 assert.deepEqual(Array.from(rows[0]).slice(0,6),['Province','Municipality','Barangay','1st Barangay Assembly (1st BA) · HH participation','1st Barangay Assembly (1st BA) · households represented','1st Barangay Assembly (1st BA) · households listed']);
 assert.deepEqual(Array.from(rows.find(r=>r[2]==='Village C')).slice(3,9),['25.00%',10,40,'Not in target','','']);
 const mRows=c.kpiHouseholdRows(d,'municipal');
 assert.equal(mRows.length,3);
 assert.deepEqual(Array.from(mRows[0]).slice(0,6),['Province','Municipality','1st Barangay Assembly (1st BA) · HH participation','1st Barangay Assembly (1st BA) · barangays reporting','1st Barangay Assembly (1st BA) · households represented','1st Barangay Assembly (1st BA) · households listed']);
 assert.deepEqual(Array.from(mRows.find(r=>r[0]==='Province A')).slice(2,10),['64.28%','2/2',90,140,'40.00%','1/1',20,50]);
 // Sort by a rate: highest first, then reversed; places without a rate stay last either way.
 const order=html=>html.indexOf('<td class="kpi-hh-prov">Province A')<html.indexOf('<td class="kpi-hh-prov">Province B')?'AB':'BA';
 c.KPI_UI.hhSort='BA1';c.KPI_UI.hhDir=-1;assert.equal(order(c.kpiHouseholdView(d,'municipal')),'AB','64.28% before 50.00%');
 c.KPI_UI.hhDir=1;assert.equal(order(c.kpiHouseholdView(d,'municipal')),'BA');
 assert.match(c.kpiHouseholdView(d,'municipal'),/aria-sort="ascending"><button[^>]*data-v="BA1"[^>]*>1st Barangay Assembly \(1st BA\)<i aria-hidden="true"> ▲<\/i>/);
 assert.deepEqual(Array.from(c.kpiHouseholdRows(d,'municipal'),r=>r[0]).slice(1),['Province B','Province A'],'the CSV follows the order');
 c.KPI_UI.hhSort='BA2';c.KPI_UI.hhDir=-1;
 const ranked=c.kpiHouseholdLayout(c.kpiHouseholdData(c.kpiCollect('m:Province A|Town',1).models),'barangay',c.kpiHhOptions()).groups[0].items.map(i=>i.name);
 assert.equal(ranked[0],'Village A','the only 2nd BA rate leads');
 c.KPI_UI.hhDir=1;assert.equal(c.kpiHouseholdLayout(c.kpiHouseholdData(c.kpiCollect('m:Province A|Town',1).models),'barangay',c.kpiHhOptions()).groups[0].items[0].name,'Village A','no rate stays last when ascending too');
 assert.match(c.kpiHouseholdReportHtml(d,'municipal'),/Sorted by 2nd Barangay Assembly rate, ascending/,'the printout says how it is sorted');
 c.KPI_UI.hhSort='';c.KPI_UI.hhDir=1;
 // Search: municipality or province at municipal level; barangay, municipality or province at barangay level.
 c.KPI_UI.hhSearch='province b';
 const found=c.kpiHouseholdView(d,'municipal');
 assert.equal(found.includes('<td class="kpi-hh-prov">Province B')+'|'+found.includes('<td class="kpi-hh-prov">Province A'),'true|false');assert.match(found,/1 of 2 municipalities shown/);
 c.KPI_UI.hhSearch='village c';
 const one=c.kpiHouseholdView(c.kpiCollect('m:Province A|Town',1),'barangay');
 assert.match(one,/<th scope="row">Village C<\/th>/);assert.doesNotMatch(one,/<th scope="row">Village A<\/th>/);assert.match(one,/Town \(municipal\)/,'the municipal total stays');
 assert.equal(c.kpiHouseholdRows(c.kpiCollect('m:Province A|Town',1),'barangay').length,2,'the CSV holds the matching barangay only');
 assert.match(c.kpiHouseholdReportHtml(c.kpiCollect('m:Province A|Town',1),'barangay'),/Filtered by “village c”: 1 of \d+ barangays/);
 c.KPI_UI.hhSearch='town';assert.match(c.kpiHouseholdView(c.kpiCollect('m:Province A|Town',1),'barangay'),/<th scope="row">Village A<\/th>/,'a municipality match shows all its barangays');
 c.KPI_UI.hhSearch='zzz';assert.match(c.kpiHouseholdView(d,'municipal'),/No municipality or province matches “zzz”/);
 c.KPI_UI.hhSearch='';
 // Email: the summary lines, a safe file name, and the message in mailto and Gmail links.
 const lines=Array.from(c.kpiHouseholdEmailSummary(d,'municipal',c.kpiHhOptions()));
 assert.equal(lines[0],'- 1st Barangay Assembly (Stage 1): 55.88% (190 of 340 households; 3/3 barangays reporting, 1 at 70% or more)');
 assert.equal(lines[1],'- 2nd Barangay Assembly (Stage 2): 40.00% (partial; 20 of 50 households; 1/2 barangays reporting, 0 at 70% or more)');
 assert.equal(lines[2],'- 3rd Barangay Assembly (Stage 2): no household counts (0/2 barangays reporting)');
 assert.equal(c.profileFileName('PCRP: Town/Province A* "x" - 2026-12-04'),'PCRP- Town-Province A- -x- - 2026-12-04','characters Windows refuses in file names are replaced');
 const mail=c.profileEmailParts({label:'x',title:'PCRP Household Participation - Whole region - Municipal level - 2026-12-04',summary:()=>lines});
 assert.equal(mail.file,'PCRP Household Participation - Whole region - Municipal level - 2026-12-04.pdf');
 assert.match(mail.body,/^Good day,\n\nPlease find attached the PCRP Household Participation - Whole region - Municipal level - 2026-12-04\.\n\n- 1st Barangay Assembly \(Stage 1\): 55\.88%/);
 assert.ok(mail.mailto.startsWith('mailto:?subject=PCRP%20Household%20Participation%20-%20Whole%20region'),'no recipient: the user picks one');
 assert.equal(decodeURIComponent(mail.mailto.split('&body=')[1]),mail.body);
 assert.ok(mail.gmail.startsWith('https://mail.google.com/mail/?view=cm&fs=1&su='));
});
test('barangay level can show only the barangays below 70% in at least one assembly',()=>{
 const c=context();
 c.TABS.Baseline.rows.push(['Province A','Town','Village C','Yes','No']);
 // Village A meets the 1st BA target (80%); Village C does not (25%).
 load(c,[households(c,'Province A',100,80),tracker(c,{Barangay:'Village C','BA Participation - Total HH in Barangay':40,'BA Participation - Total HH Represented':10})]);
 c.esc=v=>String(v??'');c.attr=c.esc;
 const t=c.kpiCollect('m:Province A|Town',1),d=c.kpiCollect('',1);
 assert.match(c.kpiHouseholdView(t,'barangay'),/data-act="kpi-hh-below" data-v="1" aria-pressed="false">Below 70% only <b>1<\/b><\/button>/,'the chip counts them');
 // When a municipality has only 1 of 2 barangays reporting, its municipal row is marked Partial in UI and CSV.
 load(c,[households(c,'Province A',100,80)]);
 const partMuni=c.kpiHouseholdView(c.kpiCollect('',1),'municipal');
 assert.match(partMuni,/class="kpi-hh is-met is-partial"[^>]*><div class="kpi-hh-in"><b>80\.00%<\/b><span class="kpi-hh-brgy">1\/2 brgy<\/span><em class="kpi-hh-partial">Partial<\/em><\/div>/,'met rate with missing barangays still shows Partial');
 assert.equal(c.kpiHouseholdRows(c.kpiCollect('',1),'municipal').find(r=>r[0]==='Province A')[3],'1/2 (Partial)');
 load(c,[households(c,'Province A',100,80),tracker(c,{Barangay:'Village C','BA Participation - Total HH in Barangay':40,'BA Participation - Total HH Represented':10})]);
 assert.doesNotMatch(c.kpiHouseholdView(d,'municipal'),/kpi-hh-below/,'barangay level only');
 c.KPI_UI.hhBelow=true;
 const low=c.kpiHouseholdView(t,'barangay');
 assert.match(low,/<th scope="row">Village C<\/th>/);assert.doesNotMatch(low,/<th scope="row">Village A<\/th>/,'80% meets the target');
 assert.match(low,/1 of 2 barangays shown/);assert.match(low,/data-v="" aria-pressed="true">Below 70% only/);assert.match(low,/Town \(municipal\)/,'the municipal total stays');
 assert.equal(c.kpiHouseholdRows(t,'barangay').length,2,'the CSV holds the barangay below 70%');
 assert.match(c.kpiHouseholdReportHtml(t,'barangay'),/Filtered to barangays below 70% in at least one assembly: 1 of 2 barangays/);
 assert.match(Array.from(c.kpiHouseholdEmailSummary(t,'barangay',c.kpiHhOptions())).pop(),/lists the 1 of 2 barangays below 70% in at least one assembly/);
 c.KPI_UI.hhSearch='village a';assert.match(c.kpiHouseholdView(t,'barangay'),/No barangay matching “village a” is below 70% in any assembly/);
 c.KPI_UI.hhSearch='';assert.equal(c.kpiHouseholdRows(d,'municipal').length,3,'the municipal level ignores it');
 c.kpiPersist();assert.equal(c.preferences.kpiDashboard.hhBelow,undefined,'not saved, like the search');
});
test('the card opens the breakdown and the choice is remembered',()=>{
 const c=context();load(c,[households(c)]);const body={innerHTML:''};c.$=id=>id==='kpi-body'?body:null;c.refreshIcons=()=>{};c.esc=v=>String(v??'');c.attr=c.esc;
 c.KPI_UI.scope='m:Province A|Town';c.renderKpis();
 assert.match(body.innerHTML,/data-act="kpi-hh-view" data-v="barangay"[^>]*>View by municipality &amp; barangay/);assert.doesNotMatch(body.innerHTML,/id="kpi-hh-view"/);
 c.KPI_UI.hhView='barangay';c.renderKpis();assert.match(body.innerHTML,/id="kpi-hh-view"/);assert.match(body.innerHTML,/Hide breakdown/);
 c.KPI_RESTORED=false;c.KPI_UI.hhView='';c.kpiRestore();assert.equal(c.KPI_UI.hhView,'barangay');
 c.preferences.kpiDashboard.hhView='bogus';c.KPI_RESTORED=false;c.kpiRestore();assert.equal(c.KPI_UI.hhView,'');
 c.KPI_UI.hhSort='BA1';c.KPI_UI.hhDir=-1;c.KPI_UI.hhSearch='village';c.kpiPersist();
 assert.equal(c.preferences.kpiDashboard.hhSearch,undefined,'the search is not saved');
 c.KPI_UI.hhSort='';c.KPI_UI.hhDir=1;c.KPI_RESTORED=false;c.kpiRestore();assert.equal(c.KPI_UI.hhSort,'BA1');assert.equal(c.KPI_UI.hhDir,-1,'the sort is remembered');
 c.preferences.kpiDashboard.hhSort='<bad>';c.KPI_RESTORED=false;c.kpiRestore();assert.equal(c.KPI_UI.hhSort,'');
});
test('KPI rendering exposes only retained tabs and manual-backed cards',()=>{
 const c=context();load(c,[households(c)]);const body={innerHTML:''};c.$=id=>id==='kpi-body'?body:null;c.refreshIcons=()=>{};c.esc=v=>String(v??'');c.attr=c.esc;
 c.KPI_UI.scope='m:Province A|Town';c.renderKpis();
 assert.match(body.innerHTML,/80.00%/);assert.match(body.innerHTML,/Indicator Documentation/);
 assert.doesNotMatch(body.innerHTML,/data-v="(?:quality|verification|movs|volunteers)"|Composite readiness/);
 assert.doesNotMatch(body.innerHTML,/kpi-note/);
 c.KPI_UI.scope='';c.renderKpis();assert.match(body.innerHTML,/is-partial/);assert.match(body.innerHTML,/class="kpi-note"[^>]*>⚠ Partial: computed from 1 of 2 barangays/);assert.match(body.innerHTML,/80.00%/);
 c.KPI_UI.section='mrest';c.renderKpis();assert.match(body.innerHTML,/Not assessed/);assert.match(body.innerHTML,/Local Development Council/);
});

test('household participation rates show two decimals, cut so a rate under 70% never reads 70.00%', () => {
 const c = context();
 assert.equal(c.kpiHhPct(0.29), '29.00%', 'floating point: 0.29 * 10000 is 2899.99…');
 assert.equal(c.kpiHhPct(90 / 140), '64.28%');
 assert.equal(c.kpiHhPct(0.69996), '69.99%');
 assert.equal(c.kpiHhPct(0.7), '70.00%');
 assert.equal(c.kpiHhPct(1), '100.00%');
 assert.equal(c.kpiHhPct(0), '0.00%');
 assert.equal(c.kpiHhPct(null), '\u2014');
});
