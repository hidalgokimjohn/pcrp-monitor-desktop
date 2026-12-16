// ---- Guides: step-by-step walkthroughs, one per module ----------------------------------------------
// A guide highlights one part of the page at a time and explains it, with Back / Next. The page stays usable
// underneath, so the user can follow along (drop a file, pick a municipality) while the guide is open.
// Each step: { target: CSS selector or function returning an element (none = a centred card), title, body: HTML
// or function returning HTML, before: optional function run first (open a page, a section) }. A step whose
// target is not on the page falls back to `fallback` (another selector), else to a centred card.

var GUIDES = {
  import: {
    title: 'How to import KCIS exports',
    blurb: 'Set your scope, drop the KCIS exports, set the pull date and show the findings.',
    steps: [
      { title: 'Import KCIS exports, step by step',
        body: '<p>This guide walks through bringing the KCIS exports into the tool, from choosing your municipality to showing the findings.</p>' +
          '<p>The files are read on this PC; nothing is uploaded. You can keep using the page while the guide is open, so drop your files as you go.</p>' +
          '<p class="guide-keys">Use <b>Next</b> and <b>Back</b>, or the ← → keys. <b>Esc</b> closes the guide.</p>' },
      { target: '#btn-import-top', title: 'Everything starts in Settings & Setup',
        body: '<p>The imports live in <b>Settings &amp; Setup</b>. Come back here whenever you have a newer pull from KCIS.</p>' },
      { target: '#home-card', before: function () { guideOpenSettings('sec-scope'); }, title: '1 · Choose your role and municipality',
        body: '<p><b>PEA / MDM:</b> pick your assigned municipality. The whole tool then shows only that municipality.</p>' +
          '<p><b>Regional RPMO:</b> region-wide, with every monitored municipality.</p>' +
          '<p>You can change it later with <b>Switch Role / Municipality</b>.</p>' },
      { target: '#drop', before: function () { guideOpenSettings('sec-import'); }, title: '2 · Drop the KCIS exports here',
        body: '<p>Download the reports from KCIS as <b>.xlsx</b> or <b>.csv</b>, then drop them here, all at once or one by one, or click the box to browse.</p>' +
          '<p>Keep the files as KCIS gives them. The tool recognises each export by its column headings, so file names and column order do not matter.</p>' },
      { target: '#import-list .import-grid', fallback: '#import-list', before: function () { guideOpenSettings('sec-import'); }, title: 'Which exports to import',
        body: function () { return guideImportKinds(); } },
      { target: '[data-act="im-evaldate"]', fallback: '#sec-pulldate', before: function () { guideOpenSettings(document.querySelector('[data-act="im-evaldate"]') ? 'sec-import' : 'sec-pulldate'); },
        title: '3 · Set the KCIS pull date',
        body: function () {
          return '<p>Enter the day the exports were pulled from KCIS. The 3-day attendance window and the Fix list (new, still open, resolved) go by this date.</p>' +
            '<p>Set it again each time you drop a newer pull.</p>' +
            (typeof LOADED !== 'undefined' && LOADED.activityTracker ? '' : '<p class="guide-note">The date box appears under the file cards once the Activity Tracker is loaded. It is also in <b>KCIS Pull Date</b> in the Settings menu.</p>');
        } },
      { target: '#btn-compute', before: function () { guideOpenSettings('sec-import'); }, title: '4 · Show findings',
        body: '<p>Once the <b>Activity Tracker</b> is loaded, click <b>Show findings</b> to build every page: KPI, Municipality Profile, Volunteers, MResT, SFM, Clearance and DQA.</p>' +
          '<p>After dropping a newer pull, click it again (it then reads <b>Recompute findings</b>).</p>' },
      { target: function () { var bar = document.querySelector('#saved-bar .saved-bar, #saved-bar .msg'); return bar || null; }, fallback: '#import-card',
        before: function () { guideOpenSettings('sec-import'); }, title: 'Your data stays on this PC',
        body: function () {
          var hasBar = !!(document.querySelector && document.querySelector('#saved-bar .saved-bar, #saved-bar .msg'));
          return '<p>The exports are kept in this browser, so the tool opens with them next time.</p>' +
            '<p><b>Save to a file (.pcrp)</b> keeps a copy or moves the data to another PC: drop the .pcrp file into the import box to load it back. ' +
            '<b>Forget saved data</b> removes it from this browser.</p>' +
            (hasBar ? '' : '<p class="guide-note">The saved-data bar appears at the top of Settings once your first export is loaded.</p>');
        } },
      { target: '#btn-clear', before: function () { guideOpenSettings('sec-import'); }, title: 'Starting over',
        body: '<p><b>Clear loaded files</b> removes the exports from this session, for example before loading a different pull.</p>' +
          '<p>A file the tool cannot read is listed in red under the file cards, with the reason.</p>' },
      { title: 'You are ready',
        body: '<p>Import, set the pull date, then <b>Show findings</b>. That is the whole routine for each new KCIS pull.</p>' +
          '<p>Open this guide again any time from <b>Guides</b> in the header.</p>' }
    ]
  },
  region: {
    title: 'How to read the region-wide views',
    blurb: 'All municipalities at once: the checklist matrix, the list and the swimlane.',
    when: function () { return typeof isMunicipalUser !== 'function' || !isMunicipalUser(); },
    enter: function () { GUIDE_DIR_VIEW = guideDirView(); },
    leave: function () { if (GUIDE_DIR_VIEW) guideDirView(GUIDE_DIR_VIEW); GUIDE_DIR_VIEW = ''; },
    steps: [
      { title: 'The region-wide views, step by step',
        body: '<p>With no municipality chosen, the Municipality Profile shows all monitored municipalities at once, in three views. This guide walks each of them and what it is good for.</p>' +
          '<p>It switches the view as it goes and puts your own back when it closes. For one municipality in detail, use <b>How to read a municipality profile</b>.</p>' +
          '<p class="guide-keys">Use <b>Next</b> and <b>Back</b>, or the \u2190 \u2192 keys. <b>Esc</b> closes the guide.</p>' },
      { target: '.pdir-tabbar', before: function () { guideGoDirectory(); }, title: 'Three ways to look at the region',
        body: function () { return guideRegionViews(); } },
      { target: '.psw-fieldcard', fallback: '.pdm-summary', before: function () { guideGoDirectory('matrix'); }, title: '1 \u00b7 Where the field is',
        body: '<p>One column per activity, with the initials of every municipality sitting in it right now. It answers \u201chow many are still at the 1st Barangay Assembly, and who\u201d at a glance.</p>' +
          '<p><b>Key to the initials</b> underneath spells them out by province.</p>' },
      { target: '.pdm-summary', fallback: '.pdm-toolbar', before: function () { guideGoDirectory('matrix'); }, title: '2 \u00b7 Activity & MOV checklist \u2014 the headline',
        body: '<p>The tiles across the top are the region\u2019s averages for the stage: the overall, then encoding, attendees, MOVs and committees.</p>' +
          '<p>The overall is the average of those rates, so it moves even when no municipality has finished anything outright. It is not the same number as <b>Region-wide progress</b> in the Municipalities list, which counts only fully complete barangay-activities.</p>' },
      { target: '.pdm-tools', fallback: '.pdm-toolbar', before: function () { guideGoDirectory('matrix'); }, title: '3 \u00b7 Narrow the matrix',
        body: '<p><b>Below 100%</b> drops every municipality that has nothing outstanding, with the count beside it, so what is left is your follow-up list. <b>Order</b> puts the highest or lowest first, or groups by province.</p>' +
          '<p>The legend to the left reads the colours: 100%, 50\u201399%, below 50%, and not assessed.</p>' },
      { target: '.pdm-table', fallback: '.pdm-wrap', before: function () { guideGoDirectory('matrix'); }, title: '4 \u00b7 One municipality per row, one activity per column',
        body: '<p>Each cell is that municipality\u2019s progress in that activity, as <b>x/y</b> or <b>%</b> \u2014 the toggle sits beside the tabs. Grey means no target or nothing to assess yet.</p>' +
          '<p>Clicking a cell opens that municipality with that activity already selected, which is the quickest way from a regional gap to the barangays behind it.</p>' },
      { target: '[data-act="profile-dir-matrix-print"]', fallback: '.pdir-tabbar', before: function () { guideGoDirectory('matrix'); }, title: '5 \u00b7 Take the matrix out of the tool',
        body: '<p><b>Print report</b> lays the whole checklist out for paper or PDF. <b>Export checklist</b> saves the same grid as CSV, named for the stage.</p>' +
          '<p>Both follow what is on screen, so filter to <b>Below 100%</b> first if the report is for a follow-up letter.</p>' },
      { target: '.pdir-region', fallback: '.pdir-table', before: function () { guideGoDirectory('list'); }, title: '6 \u00b7 Municipalities \u2014 the plain list',
        body: '<p>The bar at the top is <b>Region-wide progress</b>: the share of barangay-activities that are fully complete \u2014 encoded, with attendees, every required MOV in, and required volunteer teams encoded (matching PEA Clearance). All or nothing per activity target, which is why it sits below the matrix overall.</p>' +
          '<p>Below it, one row per municipality with its barangay count and its own bar. Every column heading sorts.</p>' },
      { target: '.psw-section', fallback: '.pdir-tabbar', before: function () { guideGoDirectory('swimlane'); }, title: '7 \u00b7 The swimlane race',
        body: '<p>Every municipality swims its own lane through the activities. The swimmer sits in the first unfinished activity, moved along by the share of its barangays already completed.</p>' +
          '<p><b>All stages</b> or this stage only sets the course; <b>Leaders first</b> or <b>By province</b> sets the lane order; <b>Replay race</b> runs the animation again. Selecting a checkpoint opens that activity.</p>' },
      { title: 'That is the region',
        body: '<p>The matrix for follow-up, the list for a straight ranking, the swimlane for where the field is. All three take the same search and the same stage.</p>' +
          '<p>Your own view is back as you left it. To go inside one municipality, run <b>How to read a municipality profile</b>.</p>' }
    ]
  },
  profile: {
    title: 'How to read a municipality profile',
    blurb: 'Inside one municipality: the activity sequence, the barangays, the evidence and the report.',
    enter: function () { GUIDE_PROFILE_AT = guideProfilePlace(); },
    leave: function () { guideProfileRestore(GUIDE_PROFILE_AT); GUIDE_PROFILE_AT = null; },
    steps: [
      { title: 'One municipality, step by step',
        body: '<p><b>Show findings</b> lands you on this page, and this guide follows one municipality from there: where it stands, one activity, the barangays behind it, and the evidence behind a single cell.</p>' +
          '<p>It opens a municipality if none is open and moves between the views as it goes; your own place comes back when the guide closes. For all municipalities at once, use <b>How to read the region-wide views</b>.</p>' +
          '<p class="guide-keys">Use <b>Next</b> and <b>Back</b>, or the \u2190 \u2192 keys. <b>Esc</b> closes the guide.</p>' },
      { target: '#tab-profile', before: function () { guideGoProfile(); }, title: 'Where the page lives',
        body: function () { return guideProfileWhere(); } },
      { target: '.profile-band', fallback: '.pdir-table', before: function () { guideOpenMunicipality(); }, title: '1 \u00b7 Where this municipality stands',
        body: function () { return guideProfileBand(); } },
      { target: '.profile-home-tabs', before: function () { guideOpenMunicipality(); }, title: '2 \u00b7 Three views of this municipality',
        body: '<p><b>Activities</b> walks the CRIP sequence one activity at a time. <b>Activity &amp; MOV checklist</b> is the whole stage on one grid, barangays down and requirements across. <b>Volunteer checklist</b> is the committees per barangay.</p>' +
          '<p>Each keeps its own filters and remembers where you were when you come back.</p>' },
      { target: '.pstepper-card', before: function () { guideSequenceView(); }, title: '3 \u00b7 The activity sequence',
        body: '<p>One step per activity in this stage, each with a donut for encoding and, where configured, one for MOVs. The page opens on the first activity with outstanding work rather than on sequence 1.</p>' +
          '<p>Municipal activities (MResT, MRP, the appraisal) are filed against the municipality; the rest are counted per barangay.</p>' },
      { target: '.profile-view-tabs', before: function () { guideBarangayActivity(); }, title: '4 \u00b7 Encoding status, or the MOV checklist',
        body: function () {
          return '<p><b>Barangay Encoding Status</b> is the operational table: encoding, attendees, committees, household quorum, dates and follow-up. <b>Activity &amp; MOV checklist</b> turns the same barangays into one tick-box grid of required documents.</p>' +
            guideProfileMovNote() + guideProfileLevelNote();
        } },
      { target: '.pchips', fallback: '.pfilters', before: function () { guideBarangayActivity(); }, title: '5 \u00b7 Narrow the list',
        body: function () { return '<p>Each quick filter carries its own count, so you can see how many barangays are affected before you click. They combine with the barangay search and the sort.</p>' +
          '<p>The totals above the table are the full activity target and do not change when you filter.</p>' + guideProfileLevelNote(); } },
      { target: '[data-act="profile-cell"]', fallback: '.profile-grid-wrap', before: function () { guideBarangayActivity(); }, title: '6 \u00b7 Open the evidence behind a cell',
        body: function () { return '<p>Every cell in both views is a button. Click one to open the evidence panel for that barangay and activity.</p>' +
          '<p>The panel shows the attendance and household counts with the KCIS records they came from, and <b>Inspect MOV checklist</b> switches to the documents: which requirement each uploaded file answers, with its upload date.</p>' + guideProfileLevelNote(); } },
      { target: '[data-act="profile-barangay"]', fallback: '.profile-grid-wrap', before: function () { guideBarangayActivity(); }, title: '7 \u00b7 One barangay across every activity',
        body: '<p>A barangay name opens its own profile: every activity of the stage for that barangay alone, with encoding, attendees, dates and each MOV document.</p>' +
          '<p>That is the view to open before ringing the ACT about one place. The breadcrumb takes you back to the municipality.</p>' },
      { target: '[data-act="profile-dqa"]', fallback: '.profile-main-title', before: function () { guideSequenceView(); }, title: '8 \u00b7 From a gap to the findings',
        body: '<p><b>DQA findings</b> opens the DQA audit for this municipality, filtered to the activity you are on, and offers a link back. <b>Export this view</b> saves the table as it is filtered, as CSV.</p>' },
      { target: '[data-act="profile-print"]', fallback: '.profile-controls', before: function () { guideOpenMunicipality(); }, title: '9 \u00b7 Print the report',
        body: '<p><b>Print report</b> builds the municipality report \u2014 the progress bar, the activities and the outstanding work \u2014 with a preview first, so you can check it before printing or sending it as PDF.</p>' +
          '<p>Every report this tool can print is also listed under <b>Reports</b> in the header, with the page each one comes from.</p>' },
      { title: 'That is the page',
        body: '<p>Where it stands, then one activity, then the barangays behind it, then the evidence behind one cell. Work down the chips and the quick filters and you have the follow-up list for the ACT.</p>' +
          '<p>Open this guide again any time from <b>Guides</b> in the header.</p>' }
    ]
  },
  kpi: {
    title: 'How to read the KPI page',
    blurb: 'The official PCRP indicators: what each figure counts, and how to get from a low one to the barangay behind it.',
    enter: function () { GUIDE_KPI_AT = guideKpiPlace(); },
    leave: function () { guideKpiRestore(GUIDE_KPI_AT); GUIDE_KPI_AT = null; },
    steps: [
      { title: 'The numbers you report',
        body: '<p>Every other page is about encoding and evidence. This one is the result: the PCRP indicators as the <b>SM7 Monitoring and Evaluation</b> manual defines them, with the page and section each one comes from.</p>' +
          '<p>This guide opens each section and table as it goes; your own place comes back when it closes.</p>' +
          '<p class="guide-keys">Use <b>Next</b> and <b>Back</b>, or the \u2190 \u2192 keys. <b>Esc</b> closes the guide.</p>' },
      { target: '#tab-kpis', before: function () { guideGoKpis(); }, title: 'Where the page lives',
        body: function () { return guideKpiWhere(); } },
      { target: '.kpi-controls', fallback: '.kpi-section-tabs', before: function () { guideGoKpis(); }, title: '1 \u00b7 The area and the pull date',
        body: function () { return guideKpiScope(); } },
      { target: '#stage-switch', before: function () { guideGoKpis(); }, title: '2 \u00b7 Which assemblies the rate covers',
        body: '<p>The header <b>Stage</b> switch chooses the barangay assemblies behind the household figures: Stage 1 is the 1st BA, Stage 2 the 2nd and 3rd. The MResT indicators are the same in every stage.</p>' +
          '<p>Each rate is that assembly on its own. They are not added up into an annual result, so do not read two stages as a total.</p>' },
      { target: '.kpi-section-tabs', before: function () { guideGoKpis(); }, title: '3 \u00b7 Two sections',
        body: '<p><b>Household participation</b> is Component 1: how many listed households were represented at the assemblies. <b>MResTs</b> is institutionalization, including KPI 1.10 on women in the resilience teams.</p>' +
          '<p>The page opens on the section you last used.</p>' },
      { target: '.kpi-dashboard-card', fallback: '.kpi-section-tabs', before: function () { guideKpiSection('households'); }, title: '4 \u00b7 How to read a card',
        body: function () {
          return '<p>Each card is one indicator: the figure, then what it was computed from, then the manual reference \u2014 SM7 section, Results Matrix and Indicator Documentation pages \u2014 so the number can be defended in a review.</p>' +
            '<p><b>Not assessed</b> means the evidence for it is not imported, not that the result is zero. A \u26a0 note means the figure is partial: it names how many barangays are missing complete household counts and left out of the rate.</p>' +
            guideKpiDataNote() + guideKpiStageNote();
        } },
      { target: '[data-act="kpi-target"]', fallback: '.kpi-group-heading', before: function () { guideKpiSection('households'); }, title: '5 \u00b7 From a figure to the work behind it',
        body: '<p><b>Open monitoring</b> leaves the indicator and goes to the page where the gap is actually fixed \u2014 the municipality profile for household participation, the MResT page for the teams.</p>' +
          '<p>With a province chosen it reads <b>Choose municipality</b> instead, since the profile works one municipality at a time.</p>' },
      { target: '[data-act="kpi-hh-view"]', fallback: '.kpi-dashboard-card', before: function () { guideKpiSection('households', ''); }, title: '6 \u00b7 Open the breakdown',
        body: '<p>A regional rate tells you there is a problem, not where. <b>View by municipality &amp; barangay</b> opens the same figure split out, every barangay assembly across the top, all stages at once.</p>' +
          '<p>Opening it from one municipality starts at barangay level; from a province or the region it starts at municipal level.</p>' },
      { target: '.kpi-hh-head', fallback: '.kpi-hh-view', before: function () { guideKpiSection('households', 'municipal'); }, title: '7 \u00b7 Municipal level, or barangay level',
        body: '<p><b>Municipal level</b> pools each municipality into one row per assembly \u2014 the shortlist of places to ring. <b>Barangay level</b> opens every barangay under its municipality, which is the list the ACT works from.</p>' +
          '<p>Green meets the 70% target. A total pools only the barangays that reported, and the heading says how many that was.</p>' },
      { target: '.kpi-hh-tools', fallback: '.kpi-hh-view', before: function () { guideKpiSection('households', 'barangay'); }, title: '8 \u00b7 Narrow it, then sort it',
        body: '<p>The search matches barangay, municipality or province. <b>Below 70% only</b> carries its own count, so you see how many fall short before you click it \u2014 that filter is the follow-up list.</p>' +
          '<p>Any column heading sorts: rates highest first, names A\u2013Z, and a second click reverses it. <b>Default order</b> puts it back.</p>' },
      { target: '.kpi-hh-wrap', fallback: '.kpi-hh-view', before: function () { guideKpiSection('households', 'barangay'); }, title: '9 \u00b7 Reading a cell',
        body: '<p>Each cell is households represented over households listed, for that barangay and that assembly. Hover one for the two counts it came from.</p>' +
          '<p>\u25cb is no household counts at all, \u25d0 incomplete counts, and \u2013 means the barangay is not in that assembly\u2019s target \u2014 the 2nd and 3rd BA cover the Stage 2 prioritized barangays only.</p>' },
      { target: '[data-act="kpi-hh-print"]', fallback: '.row-actions', before: function () { guideKpiSection('households', 'barangay'); }, title: '10 \u00b7 Print it or export it',
        body: '<p><b>Print report</b> builds the breakdown as a report, with a preview first and the counts printed under each rate, so it can go out as PDF. <b>Export this table</b> saves it as it is filtered and sorted.</p>' +
          '<p><b>Export this section</b> up in the controls saves the cards instead of the table. Every report the tool can print is also listed under <b>Reports</b> in the header.</p>' },
      { target: '[data-metric="mrestWomen"]', fallback: '.kpi-section-tabs', before: function () { guideKpiSection('mrest', undefined, false); }, title: '11 \u00b7 KPI 1.10, women in the MResTs',
        body: '<p>A municipality meets it when at least 40% of its MResT members are women and at least 30% of those women are leaders. The card gives the share of municipalities that meet both.</p>' +
          '<p>It is tracking, not reporting: every MResT with members in KCIS is assessed, formed or not, and the note says how many of the formed ones meet it.</p>' },
      { target: '#kpi-mr-view', fallback: '[data-act="kpi-mr-view"]', before: function () { guideKpiSection('mrest', undefined, true); }, title: '12 \u00b7 The checklist behind it',
        body: '<p><b>MResT checklist per municipality</b> opens the working: members, women, leaders and whether each rule is met, one row per municipality. Search it, or use a chip — <b>Not met</b>, <b>Not formed</b>, <b>Not in KCIS</b>, <b>Sex blank</b> — each carrying its own count.</p><p>Any column heading sorts, gaps first, and the print and the CSV follow whatever the chips and the sort have left on screen.</p>' +
          '<p>That is where a municipality that looks short turns out to be missing sex on some members rather than missing women \u2014 the card counts those separately.</p>' },
      { title: 'That is the page',
        body: '<p>Read the card, open the breakdown, filter to below 70%, and you have the barangays to chase \u2014 with the manual reference for every figure you quote.</p>' +
          '<p>Open this guide again any time from <b>Guides</b> in the header.</p>' }
    ]
  },
  clearance: {
    title: 'How to generate a clearance',
    blurb: 'Whether to sign a CEF\u2019s, AC\u2019s or PEA\u2019s clearance: what each role answers for, how to read the result, and the promissory note.',
    enter: function () { GUIDE_CLR_AT = guideClrPlace(); },
    leave: function () { guideClrRestore(GUIDE_CLR_AT); GUIDE_CLR_AT = null; },
    steps: [
      { title: 'Sign it or not',
        body: function () {
          return '<p>Before you sign a <b>CEF</b>\u2019s, <b>AC</b>\u2019s or <b>PEA</b>\u2019s clearance, this page checks their area in the KCIS data you imported and says <b>CLEARED</b> or <b>NOT CLEARED</b>, with every lacking item named.</p>' +
            guideClrDataNote() +
            '<p class="guide-keys">Use <b>Next</b> and <b>Back</b>, or the \u2190 \u2192 keys. <b>Esc</b> closes the guide.</p>';
        } },
      { target: '#tab-clearance', before: function () { guideGoClearance(); }, title: 'Where the page lives',
        body: function () { return guideClrWhere(); } },
      { target: '.clr-rule', fallback: '.clr-form', before: function () { guideGoClearance(); }, title: '1 \u00b7 What is checked',
        body: function () {
          return '<p>The agreed rule covers the activities from the <b>MResT organisational meeting</b> to the <b>MTDR</b>. A covered activity is <b>Complete</b> when its basic details, attendees and MOVs are all in KCIS; a <b>Basic details only</b> one just needs to be encoded.</p>' +
            guideClrRuleNote() +
            '<p>The 2nd and 3rd BA and the O&amp;M Groups count only in the Stage 2 prioritized barangays. The rule is set once for everyone; the last steps show where.</p>';
        } },
      { target: '#clr-name', before: function () { guideGoClearance(); }, title: '2 \u00b7 The staff member',
        body: '<p>Type the name as it goes on the clearance. Each one you generate is saved on this PC by <b>name, role and municipality</b>, with its remarks and exclusions, so spell it the same way when you check them again.</p>' +
          '<p>Pressing <b>Enter</b> in the name box generates it, like the button.</p>' },
      { target: '.clr-role-tabs', before: function () { guideGoClearance(); }, title: '3 \u00b7 The role decides the area',
        body: '<ul class="guide-list">' +
          '<li><b>CEF</b> \u00b7 the barangay activities of the barangays assigned to them. Municipal activities are not theirs.</li>' +
          '<li><b>AC</b> \u00b7 every barangay of the municipality, plus the municipal activities such as the MResT meeting and the MTDR.</li>' +
          '<li><b>PEA</b> \u00b7 the same as an AC, and also the volunteer teams being encoded: the MResT, each barangay\u2019s BResT and SFMSC, and the CSPMC and its sub-committees.</li></ul>' +
          '<p>For a PEA a team counts once its members are in KCIS, even if it still needs fixing; only a team <b>not encoded</b> at all is lacking.</p>' },
      { target: '[data-act="clr-muni"]', before: function () { guideGoClearance(); }, title: '4 \u00b7 The municipality',
        body: function () {
          var mine = typeof isMunicipalUser === 'function' && isMunicipalUser();
          return mine ? '<p>Your scope is one municipality, so it is already chosen and cannot be changed here.</p><p>The CEF\u2019s barangay list comes from it.</p>'
            : '<p>Choose the municipality the staff member is assigned to, grouped by province. Only the municipalities in your scope are listed.</p><p>Changing it clears the CEF\u2019s barangay ticks, since they belong to the old one.</p>';
        } },
      { target: '.clr-brgys', fallback: '.clr-form', before: function () { guideClrCefView(); }, title: '5 \u00b7 A CEF\u2019s barangays',
        body: function () {
          return '<p>With <b>CEF</b> chosen, tick the barangays assigned to them. <b>Find a barangay</b> narrows the list, <b>Select all</b> and <b>Clear</b> do what they say, and <b>Prio</b> marks a Stage 2 prioritized barangay.</p>' +
            '<p>An AC or PEA has no list: they answer for the whole municipality.</p>' + guideClrCefNote();
        } },
      { target: '[data-act="clr-generate"]', before: function () { guideGoClearance(); }, title: '6 \u00b7 Generate it',
        body: '<p><b>Generate clearance</b> checks every covered activity in the area against the imported data. <b>Data as of</b> beside it is the KCIS pull date: the result is only as current as that export.</p>' +
          '<p>It needs the Activity Tracker, the MOVs attachment export for activities that must be Complete, and the Volunteer List for a PEA. Without one it says <b>CANNOT ASSESS</b> and names the file.</p>' },
      { target: '#clr-result', fallback: '.clr-go', before: function () { guideGoClearance(); }, title: '7 \u00b7 The verdict',
        body: function () {
          return '<p><b>CLEARED</b> means every covered activity in the area is complete. <b>NOT CLEARED</b> means at least one is lacking. <b>CANNOT ASSESS</b> means a file is missing or nothing applies, and says which.</p>' +
            '<p>The line under it counts what was checked, complete, lacking and excluded. <b>Not applicable</b> are prioritized-only activities in barangays that are not prioritized.</p>' + guideClrResultNote();
        } },
      { target: '.clr-table', fallback: '#clr-result', before: function () { guideGoClearance(); }, title: '8 \u00b7 What is lacking',
        body: function () {
          return '<p>One row per barangay and activity that falls short, with what is missing: <b>basic details not encoded</b>, <b>no attendees encoded</b>, <b>missing MOVs</b> by name, or for a PEA, <b>volunteer teams not encoded</b>.</p>' +
            '<p><b>PEO III Remarks</b> is yours to fill in. It is kept with the staff member and printed on the clearance. The complete items fold away at the bottom.</p>' + guideClrResultNote();
        } },
      { target: '[data-act="clr-exclude"]', fallback: '#clr-result', before: function () { guideGoClearance(); }, title: '9 \u00b7 Excluding an item',
        body: function () {
          return '<p>When the PEO accepts a gap that is not the staff member\u2019s doing, <b>Exclude</b> moves it to <b>Excluded by PEO</b> and the verdict is worked out without it. <b>Restore</b> puts it back.</p>' +
            '<p>An exclusion holds only while that gap stays the same. If what is lacking changes at a later check, the item counts again with a note, and you decide afresh.</p>' + guideClrResultNote();
        } },
      { target: '[data-act="clr-print"]', fallback: '#clr-result', before: function () { guideGoClearance(); }, title: '10 \u00b7 Print it, or take a promissory note',
        body: function () {
          return '<p><b>Print clearance</b> prints the verdict, the area, every lacking and excluded item and the remarks, ready for signing.</p>' +
            '<p>When it is <b>NOT CLEARED</b>, <b>Promissory note</b> opens a note for the lacking items: set <b>Complete by</b> (a week ahead to start with), add remarks, then preview and print it for the staff member to sign.</p>' + guideClrResultNote();
        } },
      { target: '#clr-rules', before: function () { guideClrRulesView(); }, title: '11 \u00b7 Covered activities',
        body: '<p>This is the rule behind every clearance. Each activity is <b>Complete</b>, <b>Basic details only</b> or <b>Not covered</b>. A change is saved on this PC and the clearance on screen is checked again at once.</p>' +
          '<p><b>Reset to agreed rule</b> brings back MResT meeting to MTDR, with the MTDR as basic details only. Keep the rule the same across your municipalities so the clearances compare.</p>' },
      { target: '#clr-staff', fallback: '#clr-rules', before: function () { guideGoClearance(); }, title: '12 \u00b7 Saved staff',
        body: '<p>Everyone you have checked, with their last result and the date. A promissory note shows its <b>Complete by</b> date, and turns red when it is overdue.</p>' +
          '<p>After the next KCIS pull, <b>Run again</b> checks the same person against the new data, keeping your remarks and exclusions. The bin removes them from this PC.</p>' },
      { title: 'That is a clearance',
        body: '<ul class="guide-list">' +
          '<li><b>CEF</b> \u00b7 name, CEF, municipality, tick the assigned barangays, Generate.</li>' +
          '<li><b>AC</b> \u00b7 name, AC, municipality, Generate.</li>' +
          '<li><b>PEA</b> \u00b7 name, PEA, municipality, Generate, with the Volunteer List imported.</li></ul>' +
          '<p>Then work through what is lacking, exclude only what the PEO accepts, and print the clearance or the promissory note. Open this guide again any time from <b>Guides</b> in the header.</p>' }
    ]
  }
};
var GUIDE_ORDER = ['import', 'region', 'profile', 'kpi', 'clearance'];
var GUIDE_DIR_VIEW = '';   // the user's own region view, put back when the region guide closes
var GUIDE_PROFILE_AT = null;   // the municipality, view and activity the user had open
var GUIDE_KPI_AT = null;   // the KPI section, breakdown and area the user had open
var GUIDE_CLR_AT = null;   // the clearance form as the user left it: role, municipality, barangays, open panels
var GUIDE_RUN = null;   // { id, i, el: { spot, card, shade }, timer }

function guideDone(id) { var g = (prefs().guides || {}); return !!g[id]; }
function guideMarkDone(id) { var p = prefs(); p.guides = Object.assign({}, p.guides || {}); p.guides[id] = today(); savePrefs(p); }
function guideStep(id, i) { var g = GUIDES[id]; return g && g.steps[i] || null; }
function guideText(v) { return typeof v === 'function' ? v() : v || ''; }

/** Opens Settings & Setup at a section, as its sidebar menu does. */
function guideOpenSettings(section) {
  if (typeof STATE !== 'undefined' && STATE.page !== 'settings' && typeof go === 'function') go('settings');
  var sec = section && document.getElementById(section);
  if (sec && sec.scrollIntoView) sec.scrollIntoView({ block: 'start' });
}
/** The exports, required first, each with whether it is loaded now. */
function guideImportKinds() {
  var kinds = [['activityTracker', true, 'attendance and household counts of every activity'], ['movs', true, 'the MOV attachments uploaded in KCIS'],
    ['baParticipation', false, 'barangay assembly household participation'], ['volunteers', false, 'BResT, SFMSC and the Stage 2 committees'],
    ['mrest', false, 'MResT members and their offices'], ['sfm', false, 'grievances and PINCOs for the SFM page']];
  var info = typeof KIND_INFO !== 'undefined' ? KIND_INFO : {}, loaded = typeof LOADED !== 'undefined' ? LOADED : {};
  return '<p>Each card is one KCIS export. It turns <b>✓ Loaded</b> with the file name and the number of rows.</p><ul class="guide-list">' + kinds.map(function (k) {
    var label = info[k[0]] && info[k[0]].label || k[0];
    return '<li><b>' + esc(label) + '</b>' + (k[1] ? ' <span class="guide-req">Required</span>' : ' <span class="guide-opt">Optional</span>') + (loaded[k[0]] ? ' <span class="guide-ok">✓ loaded</span>' : '') + '<br><span>' + esc(k[2]) + '</span></li>';
  }).join('') + '</ul>';
}

/** Opens the Municipality Profile page, as its nav tab does. */
function guideGoProfile() {
  if (typeof STATE !== 'undefined' && STATE.page !== 'profile' && typeof go === 'function') go('profile');
}
/** Reads the region view, or switches to one, as the directory's own tabs do. Returns the view it found. */
function guideDirView(view) {
  if (typeof PROFILE_DIR === 'undefined') return '';
  if (typeof profileDirLoadView === 'function') profileDirLoadView();
  var was = PROFILE_DIR.view;
  if (view && view !== was) {
    PROFILE_DIR.view = view;
    if (typeof profileDirSaveView === 'function') profileDirSaveView();
    if (typeof renderMunicipalityProfile === 'function') renderMunicipalityProfile();
  }
  return was;
}
/** The region guide needs the directory, which only shows when no municipality is open. */
function guideGoDirectory(view) {
  guideGoProfile();
  if (typeof PROFILE_STATE !== 'undefined' && PROFILE_STATE && PROFILE_STATE.municipality) return;   // leave the user's municipality alone
  guideDirView(view);
}
/**
 * The steps below the band all live inside one municipality, so the guide opens one rather than
 * describing controls that are not on screen. It keeps the user's own place and puts it back on leave.
 */
function guideOpenMunicipality() {
  guideGoProfile();
  if (typeof PROFILE_STATE === 'undefined' || !PROFILE_STATE) return;
  if (PROFILE_STATE.municipality) { guideLeaveBarangay(); return; }
  var list = typeof profileIndex === 'function' ? profileIndex().base.muniList : null;
  if (!list || !list.length || typeof openMunicipalityProfile !== 'function') return;   // nothing imported yet
  openMunicipalityProfile(list[0].province + '|' + list[0].municipality);
}
/** A barangay drill-down replaces the municipality's own views, so the guide steps back out of it. */
function guideLeaveBarangay() {
  if (typeof PROFILE_STATE === 'undefined' || !PROFILE_STATE || !PROFILE_STATE.barangay) return;
  PROFILE_STATE.barangay = '';
  guideProfileRender();
}
/** The Activities view, where the sequence card and the activity itself are drawn. */
function guideSequenceView() {
  guideOpenMunicipality();
  if (typeof PROFILE_STATE === 'undefined' || !PROFILE_STATE || PROFILE_STATE.home === 'sequence') return;
  PROFILE_STATE.home = 'sequence';
  guideProfileRender();
}
/** The barangay table exists only on a barangay-level activity, so the guide selects one. */
function guideBarangayActivity() {
  guideSequenceView();
  var model = typeof profileValidate === 'function' ? profileValidate() : null;
  if (!model || typeof profileSelectActivity !== 'function') return;
  var open = PROFILE_STATE.activity && model.byCode[PROFILE_STATE.activity];
  if (open && open.level !== 'Municipal') return;
  var acts = typeof profileStageActivities === 'function' ? profileStageActivities(model) : [];
  var pick = acts.filter(function (a) { return a.level !== 'Municipal' && a.rows && a.rows.length; })[0];
  if (pick) profileSelectActivity(pick.code);
}
function guideProfileRender() {
  if (typeof profilePersist === 'function') profilePersist();
  if (typeof renderMunicipalityProfile === 'function') renderMunicipalityProfile();
}
/** Where the user was before the guide moved them. */
function guideProfilePlace() {
  if (typeof PROFILE_STATE === 'undefined' || !PROFILE_STATE) return null;
  return { municipality: PROFILE_STATE.municipality, home: PROFILE_STATE.home, activity: PROFILE_STATE.activity,
    barangay: PROFILE_STATE.barangay, view: PROFILE_STATE.view };
}
function guideProfileRestore(at) {
  if (!at || typeof PROFILE_STATE === 'undefined' || !PROFILE_STATE) return;
  PROFILE_STATE.municipality = at.municipality; PROFILE_STATE.home = at.home; PROFILE_STATE.activity = at.activity;
  PROFILE_STATE.barangay = at.barangay; PROFILE_STATE.view = at.view;
  guideProfileRender();
}
function guideGoKpis() {
  if (typeof STATE !== 'undefined' && STATE.page !== 'kpis' && typeof go === 'function') go('kpis');
}
function guideKpiRender() {
  if (typeof kpiPersist === 'function') kpiPersist();
  if (typeof renderKpis === 'function') renderKpis();
}
/**
 * The KPI page holds two sections and two foldable tables, so each step opens the one it describes.
 * Pass hhView or mrView only where the step needs that table open or shut.
 */
function guideKpiSection(section, hhView, mrView) {
  guideGoKpis();
  if (typeof KPI_UI === 'undefined') return;
  KPI_UI.section = typeof kpiSection === 'function' ? kpiSection(section) : section;
  if (hhView !== undefined) KPI_UI.hhView = hhView;
  if (mrView !== undefined) KPI_UI.mrView = !!mrView;
  guideKpiRender();
}
/** Which section, table and area the user had open before the guide moved them. */
function guideKpiPlace() {
  if (typeof KPI_UI === 'undefined') return null;
  return { section: KPI_UI.section, hhView: KPI_UI.hhView, mrView: KPI_UI.mrView,
    scope: KPI_UI.scope, hhSearch: KPI_UI.hhSearch, hhBelow: KPI_UI.hhBelow };
}
function guideKpiRestore(at) {
  if (!at || typeof KPI_UI === 'undefined') return;
  KPI_UI.section = at.section; KPI_UI.hhView = at.hhView; KPI_UI.mrView = at.mrView;
  KPI_UI.scope = at.scope; KPI_UI.hhSearch = at.hhSearch; KPI_UI.hhBelow = at.hhBelow;
  guideKpiRender();
}
/** The KPI tab is disabled until the findings are built. */
function guideKpiWhere() {
  var ready = typeof STATE !== 'undefined' && STATE.computed;
  return '<p><b>KPI</b> in the header carries the official PCRP indicators from the SM7 Monitoring and Evaluation manual — the numbers reported upward. The other tabs are the encoding and the evidence behind them.</p>' +
    (ready ? '' : '<p class="guide-note">It is switched off until you press <b>Show findings</b> on Import &amp; Data.</p>');
}
/** Names the area control the user actually has: a municipal scope is fixed. */
function guideKpiScope() {
  var own = typeof isMunicipalUser === 'function' && isMunicipalUser();
  return '<p>' + (own
    ? 'Your scope is fixed to your own municipality, shown as a pill rather than a chooser.'
    : '<b>Area</b> sets what every figure on the page covers: the whole region, one province, or one municipality. It is remembered between sessions.') + '</p>' +
    '<p><b>Pull date</b> is the evaluation date the figures were computed for, not the date you are reading them. <b>Export this section</b> saves the cards you can see as CSV.</p>';
}
/** The rates are blank until the imports are in. */
function guideKpiDataNote() {
  var tracker = typeof LOADED !== 'undefined' && LOADED.activityTracker && typeof STATE !== 'undefined' && STATE.computed;
  return tracker ? '' : '<p class="guide-note">Every rate reads <b>Not assessed</b> until the Activity Tracker and the BA Household Participation export are imported.</p>';
}
/** Stage 3 holds no barangay assembly, so the household section is empty there. */
function guideKpiStageNote() {
  var stage = typeof STATE !== 'undefined' ? STATE.stage : 1;
  var codes = typeof profileQuorumCodes === 'function' ? profileQuorumCodes(stage) : null;
  if (codes && codes.length) return '';
  return '<p class="guide-note">You are on <b>Stage ' + esc(String(stage)) + '</b>, which holds no barangay assembly, so this section has no rate. Switch to Stage 1 or Stage 2 in the header to see one.</p>';
}
/** The nav tab is disabled until the findings are built, and is named for the user's scope. */
function guideProfileWhere() {
  var computed = typeof STATE !== 'undefined' && STATE.computed;
  var mine = typeof isMunicipalUser === 'function' && isMunicipalUser();
  return '<p>The page sits in the tab row, beside KPI. It reads <b>' + (mine ? 'My Municipality' : 'Municipality Profile') + '</b> because of the scope you set in Settings.</p>' +
    (computed ? '<p>Clicking <b>Show findings</b> after an import brings you straight here.</p>'
      : '<p class="guide-note">The tabs stay disabled until you import the Activity Tracker and click <b>Show findings</b> in Settings &amp; Setup. The <b>How to import KCIS exports</b> guide covers that.</p>');
}
/** The band only exists once a municipality is open; how you get there depends on the scope. */
function guideProfileBand() {
  var open = !!(typeof document !== 'undefined' && document.querySelector && document.querySelector('.profile-band'));
  var mine = typeof isMunicipalUser === 'function' && isMunicipalUser();
  var body = '<p>The band carries the stage progress bar and the counts behind it: barangays expected, encoded and complete, MOVs ready and the MOV backlog.</p>' +
    '<p>The chips under it are shortcuts. Clicking one opens the first activity affected, already filtered to the problem \u2014 an attendance backlog, or MOVs past due.</p>';
  if (open) return body;
  return body + '<p class="guide-note">' + (mine
    ? 'No municipality is open. Choose yours in <b>Settings &amp; Setup</b> and the page opens on it.'
    : 'No municipality is open, so the page is showing the region. Pick one from the list or the checklist matrix, then run this guide again \u2014 the steps below are all inside one municipality.') + '</p>';
}
/** The three region-wide views, and where the user is now. */
function guideRegionViews() {
  var open = !!(typeof document !== 'undefined' && document.querySelector && document.querySelector('.profile-band'));
  return '<p>The tab row carries the three views and the search, which they all share:</p><ul class="guide-list">' +
    '<li><b>Activity &amp; MOV checklist</b><br><span>every municipality against every activity, as x/y or %</span></li>' +
    '<li><b>Municipalities</b><br><span>one row each, sortable, with the stage progress bar</span></li>' +
    '<li><b>Activity swimlane</b><br><span>where the field is, and the same progress as a race</span></li></ul>' +
    (open ? '<p class="guide-note">A municipality is open right now, so these views are not on screen. <b>\u2190 All municipalities</b> in the breadcrumb goes back to them.</p>' : '');
}
/** The MOV columns depend on the export being in, and on the stage being configured. */
function guideProfileMovNote() {
  var loaded = typeof LOADED !== 'undefined' && !!LOADED.movs;
  var stage = typeof PROFILE_STATE !== 'undefined' && PROFILE_STATE ? PROFILE_STATE.stage : 1;
  var assessed = typeof movStageAssessed !== 'function' || movStageAssessed(stage);
  if (!loaded) return '<p class="guide-note">The MOV columns read <b>Not assessed</b> until the <b>MOVs attachment</b> export is imported.</p>';
  if (!assessed) return '<p class="guide-note">MOV requirements are configured for Stages 1 and 2. On Stage ' + stage + ' the MOV columns read <b>Not assessed</b>.</p>';
  return '';
}
/** Steps 4 to 6 describe the barangay table, which a municipal activity does not have. */
function guideProfileLevelNote() {
  var model = typeof profileValidate === 'function' ? profileValidate() : null;
  var code = typeof PROFILE_STATE !== 'undefined' && PROFILE_STATE ? PROFILE_STATE.activity : '';
  var act = model && code && model.byCode ? model.byCode[code] : null;
  if (!act || act.level !== 'Municipal') return '';
  return '<p class="guide-note">You have <b>' + esc(act.label) + '</b> open, a municipal activity: it is filed against the municipality, so it has no barangay table. Pick a barangay-level step in the sequence above to see this.</p>';
}

/** Opens the ACT Clearance page, as its nav tab does. */
function guideGoClearance() {
  if (typeof STATE !== 'undefined' && STATE.page !== 'clearance' && typeof go === 'function') go('clearance');
}
function guideClrRender() {
  if (typeof renderClearance === 'function') renderClearance();
}
/**
 * The guide does not generate a clearance: that would save a staff member. It only switches the form,
 * which it puts back on leave.
 */
function guideClrPlace() {
  if (typeof CLEARANCE_UI === 'undefined') return null;
  var u = CLEARANCE_UI;
  return { role: u.role, muni: u.muni, brgys: (u.brgys || []).slice(), brgyQ: u.brgyQ, rulesOpen: u.rulesOpen, pnOpen: u.pnOpen };
}
function guideClrRestore(at) {
  if (!at || typeof CLEARANCE_UI === 'undefined') return;
  var u = CLEARANCE_UI;
  u.role = at.role; u.muni = at.muni; u.brgys = at.brgys; u.brgyQ = at.brgyQ; u.rulesOpen = at.rulesOpen; u.pnOpen = at.pnOpen;
  if (typeof STATE !== 'undefined' && STATE.page === 'clearance') guideClrRender();
}
/** The barangay list shows only for a CEF with a municipality chosen, so the guide sets both. */
function guideClrCefView() {
  guideGoClearance();
  if (typeof CLEARANCE_UI === 'undefined') return;
  var u = CLEARANCE_UI, changed = false;
  if (u.role !== 'CEF') { u.role = 'CEF'; changed = true; }
  if (!u.muni && typeof clearanceMunis === 'function') {
    var m = clearanceMunis()[0];
    if (m) { u.muni = m.province + '|' + m.municipality; u.brgys = []; u.brgyQ = ''; changed = true; }
  }
  if (changed) guideClrRender();
}
function guideClrRulesView() {
  guideGoClearance();
  if (typeof CLEARANCE_UI === 'undefined' || CLEARANCE_UI.rulesOpen) return;
  CLEARANCE_UI.rulesOpen = true;
  guideClrRender();
}
/** The exports a clearance reads, each with whether it is loaded now. */
function guideClrDataNote() {
  var kinds = [['activityTracker', 'every role: encoding and attendees'], ['movs', 'every role: the MOVs of activities that must be Complete'], ['volunteers', 'a PEA only: the volunteer teams']];
  var info = typeof KIND_INFO !== 'undefined' ? KIND_INFO : {}, loaded = typeof LOADED !== 'undefined' ? LOADED : {};
  return '<p>It reads these KCIS exports:</p><ul class="guide-list">' + kinds.map(function (k) {
    var label = info[k[0]] && info[k[0]].label || k[0];
    return '<li><b>' + esc(label) + '</b>' + (loaded[k[0]] ? ' <span class="guide-ok">✓ loaded</span>' : ' <span class="guide-opt">Not loaded</span>') + '<br><span>' + esc(k[1]) + '</span></li>';
  }).join('') + '</ul>';
}
/** The Clearance tab is disabled until the findings are built. */
function guideClrWhere() {
  var ready = typeof STATE !== 'undefined' && STATE.computed;
  return '<p><b>Clearance</b> in the header is the ACT Clearance page. Nothing on it is sent anywhere: the staff you check and your remarks stay on this PC.</p>' +
    (ready ? '' : '<p class="guide-note">It is switched off until you press <b>Show findings</b> on Import &amp; Data.</p>');
}
/** Names the rule now in force when it differs from the agreed one. */
function guideClrRuleNote() {
  if (typeof clearanceRuleSummary !== 'function' || typeof clearanceRules !== 'function' || typeof clearanceActs !== 'function') return '';
  try { return '<p>On this PC it covers: <b>' + esc(clearanceRuleSummary(clearanceRules(), clearanceActs())) + '</b>.</p>'; } catch (e) { return ''; }
}
function guideClrCefNote() {
  if (typeof CLEARANCE_UI === 'undefined' || CLEARANCE_UI.muni) return '';
  return '<p class="guide-note">No municipality is in your scope yet, so the list is not shown. Import the Activity Tracker first.</p>';
}
/** The result steps describe a card that only exists once a clearance is generated. */
function guideClrResultNote() {
  if (typeof CLEARANCE_UI !== 'undefined' && CLEARANCE_UI.result) return '';
  return '<p class="guide-note">No clearance is on screen yet. Close the guide, generate one, and open it again from <b>Guides</b> to see this on a real result.</p>';
}

/**
 * Where the card goes beside a highlighted box: below when it fits, else above, else centred.
 * rect: the target's box; card: { w, h }; view: { w, h }. Returns { top, left, side }.
 */
function guidePlace(rect, card, view) {
  var gap = 14, pad = 12, maxTop = Math.max(pad, view.h - card.h - pad);
  if (!rect) return { top: Math.max(pad, (view.h - card.h) / 2), left: Math.max(pad, (view.w - card.w) / 2), side: 'center' };
  var left = Math.min(Math.max(pad, rect.left + rect.width / 2 - card.w / 2), Math.max(pad, view.w - card.w - pad));
  if (rect.bottom + gap >= pad && rect.bottom + gap + card.h <= view.h - pad) return { top: rect.bottom + gap, left: left, side: 'below' };
  if (rect.top - gap - card.h >= pad && rect.top - gap <= view.h - pad) return { top: rect.top - gap - card.h, left: left, side: 'above' };
  // Tall or scrolled targets: beside them when there is room, else clamped cleanly inside the viewport.
  var clampedTop = Math.min(Math.max(pad, rect.top), maxTop);
  if (rect.right + gap + card.w <= view.w - pad) return { top: clampedTop, left: rect.right + gap, side: 'right' };
  if (rect.left - gap - card.w >= pad) return { top: clampedTop, left: rect.left - gap - card.w, side: 'left' };
  return { top: rect.bottom < pad ? pad : maxTop, left: left, side: 'over' };
}
/** True when the highlight has drifted wholly out of view, so the card would point off-screen. */
function guideOffScreen(el) {
  var r = el.getBoundingClientRect(), h = window.innerHeight || 0;
  if (!r.height && !r.width) return false;
  return r.bottom < 8 || r.top > h - 8;
}
function guideTarget(step) {
  if (!step) return null;
  var el = typeof step.target === 'function' ? step.target() : step.target ? document.querySelector(step.target) : null;
  if ((!el || !el.getClientRects().length) && step.fallback) el = document.querySelector(step.fallback);
  return el && el.getClientRects().length ? el : null;
}

function guideStart(id) {
  if (!GUIDES[id]) return;
  guideClose(true);
  var shade = document.createElement('div'); shade.className = 'guide-shade';
  var spot = document.createElement('div'); spot.className = 'guide-spot';
  var card = document.createElement('div'); card.className = 'guide-card'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'false'); card.setAttribute('aria-labelledby', 'guide-title'); card.tabIndex = -1;
  document.body.appendChild(shade); document.body.appendChild(spot); document.body.appendChild(card);
  GUIDE_RUN = { id: id, i: 0, el: { shade: shade, spot: spot, card: card } };
  if (GUIDES[id].enter) { try { GUIDES[id].enter(); } catch (e) {} }
  // Pages redraw under the guide (a file is dropped, a filter changes): keep the highlight on its target.
  GUIDE_RUN.timer = setInterval(guidePosition, 400);
  window.addEventListener('resize', guidePosition); window.addEventListener('scroll', guidePosition, true);
  document.addEventListener('keydown', guideKey, true);
  guideShow(0);
}
function guideShow(i) {
  if (!GUIDE_RUN) return;
  var g = GUIDES[GUIDE_RUN.id], step = g.steps[i]; if (!step) return;
  GUIDE_RUN.i = i;
  if (step.before) { try { step.before(); } catch (e) {} }
  var last = i === g.steps.length - 1, card = GUIDE_RUN.el.card, bodyHtml = guideText(step.body);
  GUIDE_RUN.bodyHtml = bodyHtml;
  card.innerHTML = '<div class="guide-head"><span class="guide-eyebrow">' + esc(g.title) + ' · ' + (i + 1) + ' of ' + g.steps.length + '</span>' +
      '<button type="button" class="guide-x" data-act="guide-close" aria-label="Close the guide">×</button></div>' +
    '<div class="guide-dots" aria-hidden="true">' + g.steps.map(function (s, k) { return '<i class="' + (k === i ? 'on' : k < i ? 'past' : '') + '"></i>'; }).join('') + '</div>' +
    '<h3 id="guide-title">' + esc(step.title) + '</h3><div class="guide-body" aria-live="polite">' + bodyHtml + '</div>' +
    '<div class="guide-foot">' + (last ? '<span></span>' : '<button type="button" class="link" data-act="guide-close">Skip guide</button>') +
      '<span class="guide-nav">' + (i ? '<button type="button" class="btn ghost btn-sm" data-act="guide-back">Back</button>' : '') +
      '<button type="button" class="btn primary btn-sm" data-act="' + (last ? 'guide-finish' : 'guide-next') + '">' + (last ? 'Done' : 'Next') + '</button></span></div>';
  var target = guideTarget(step);
  GUIDE_RUN.target = target;
  if (target && target.scrollIntoView) target.scrollIntoView({ block: 'center', inline: 'nearest' });
  guidePosition();
  var next = card.querySelector('[data-act="guide-next"], [data-act="guide-finish"]'); if (next) next.focus({ preventScroll: true });
}
function guidePosition() {
  if (!GUIDE_RUN) return;
  var step = guideStep(GUIDE_RUN.id, GUIDE_RUN.i), el = GUIDE_RUN.el, target = guideTarget(step);
  if (step && typeof step.body === 'function') {
    var nextHtml = guideText(step.body);
    if (nextHtml !== GUIDE_RUN.bodyHtml) {
      GUIDE_RUN.bodyHtml = nextHtml;
      var bodyEl = el.card.querySelector && el.card.querySelector('.guide-body');
      if (bodyEl) bodyEl.innerHTML = nextHtml;
    }
  }
  if (target && target !== GUIDE_RUN.target) {
    GUIDE_RUN.target = target;
    if (target.scrollIntoView) target.scrollIntoView({ block: 'center', inline: 'nearest' });
  } else if (target && guideOffScreen(target) && target.scrollIntoView) {
    // The highlight has left the screen — a re-render restoring the page's own scroll, a resize, or
    // the user scrolling away. The card would then point at nothing, so bring its subject back.
    target.scrollIntoView({ block: 'center', inline: 'nearest' });
  }
  var view = { w: window.innerWidth, h: window.innerHeight }, rect = null;
  if (target) {
    var r = target.getBoundingClientRect(), pad = 6;
    rect = { top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: r.height + pad * 2, bottom: r.bottom + pad, right: r.right + pad };
    el.spot.style.cssText = 'top:' + rect.top + 'px;left:' + rect.left + 'px;width:' + rect.width + 'px;height:' + rect.height + 'px';
  }
  el.spot.hidden = !target; el.shade.hidden = !!target;   // a centred card dims the whole page; a highlight dims around it
  var place = guidePlace(rect, { w: el.card.offsetWidth || 380, h: el.card.offsetHeight || 220 }, view);
  el.card.style.top = Math.round(place.top) + 'px'; el.card.style.left = Math.round(place.left) + 'px';
  el.card.setAttribute('data-side', place.side);
}
function guideKey(e) {
  if (!GUIDE_RUN) return;
  if (document.querySelector && document.querySelector('dialog[open]')) return;
  var tag = (e.target && e.target.tagName || '').toLowerCase();
  if (e.key === 'Escape') { e.preventDefault(); guideClose(); }
  else if (e.altKey || e.ctrlKey || e.metaKey) return;
  else if (tag === 'input' || tag === 'select' || tag === 'textarea' || (e.target && e.target.isContentEditable)) return;   // typing in the page under the guide
  else if (e.key === 'ArrowRight') { e.preventDefault(); guideMove(1); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); guideMove(-1); }
}
function guideMove(d) {
  if (!GUIDE_RUN) return;
  var n = GUIDE_RUN.i + d, len = GUIDES[GUIDE_RUN.id].steps.length;
  if (n >= len) guideFinish(); else if (n >= 0) guideShow(n);
}
function guideFinish() { if (GUIDE_RUN) guideMarkDone(GUIDE_RUN.id); guideClose(); if (typeof renderGuideMenu === 'function') renderGuideMenu(); }
function guideClose(quiet) {
  if (!GUIDE_RUN) return;
  var leaving = GUIDES[GUIDE_RUN.id];
  if (leaving && leaving.leave) { try { leaving.leave(); } catch (e) {} }
  clearInterval(GUIDE_RUN.timer);
  window.removeEventListener('resize', guidePosition); window.removeEventListener('scroll', guidePosition, true);
  document.removeEventListener('keydown', guideKey, true);
  ['shade', 'spot', 'card'].forEach(function (k) { var x = GUIDE_RUN.el[k]; if (x && x.parentNode) x.parentNode.removeChild(x); });
  GUIDE_RUN = null;
  var btn = !quiet && document.getElementById('btn-guides'); if (btn) btn.focus({ preventScroll: true });
}

// ---- The Guides menu in the header -----------------------------------------------------------------
function renderGuideMenu() {
  var menu = document.getElementById('guide-menu'); if (!menu) return;
  menu.innerHTML = '<div class="guide-menu-head">Guides <span>step by step, per module</span></div>' + guideMenuIds().map(function (id) {
    var g = GUIDES[id], done = guideDone(id);
    return '<button type="button" class="guide-menu-item" role="menuitem" data-act="guide-start" data-v="' + attr(id) + '"><b>' + esc(g.title) + (done ? ' <span class="guide-ok">✓ done</span>' : '') + '</b><span>' + esc(g.blurb) + ' · ' + g.steps.length + ' steps</span></button>';
  }).join('') + '<p class="guide-menu-more">Guides for the other modules are coming.</p>';
}
/** The guides on offer here: one whose `when` does not hold (the region views, to a municipal scope) is left out. */
function guideMenuIds() {
  return GUIDE_ORDER.filter(function (id) { var g = GUIDES[id]; return g && (!g.when || g.when()); });
}
function guideMenuToggle(open) {
  var menu = document.getElementById('guide-menu'), btn = document.getElementById('btn-guides'); if (!menu || !btn) return;
  var show = open === undefined ? menu.hidden : open;
  if (show && GUIDE_RUN) guideClose(true);
  if (show) renderGuideMenu();
  menu.hidden = !show; btn.setAttribute('aria-expanded', String(show));
  if (show && menu.style && menu.getBoundingClientRect) {
    menu.style.right = '';
    var r = menu.getBoundingClientRect();
    if (r.left < 12) menu.style.right = Math.round(r.left - 12) + 'px';
  }
}
registerActions('tour.js', {
  owns: ['guide-'],
  click: function (act, v, el, e) {
    if (act === 'guide-start') { guideMenuToggle(false); guideStart(el.getAttribute('data-v')); }
    else if (act === 'guide-next') guideMove(1);
    else if (act === 'guide-back') guideMove(-1);
    else if (act === 'guide-finish') guideFinish();
    else if (act === 'guide-close') guideClose();
  }
});

// The Guides button and closing the menu by clicking away are not data-act
// controls, so they keep their own listener.
document.addEventListener('click', function (e) {
  var menu = document.getElementById('guide-menu');
  if (menu && !menu.hidden && !(e.target.closest && e.target.closest('#guide-menu, #btn-guides'))) guideMenuToggle(false);
  var btn = e.target.closest && e.target.closest('#btn-guides');
  if (btn) guideMenuToggle();
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !GUIDE_RUN) guideMenuToggle(false); });
