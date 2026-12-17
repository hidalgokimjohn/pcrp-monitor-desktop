# Caraga PCRP Progress Tracker Tool (v2.26.1)

**KALAHI-CIDSS PCRP · Caraga Region Offline Field Console**

One offline file, `dist/PCRP Encoding and Data Quality Assessment Tool.html`, that displays the Encoding Monitor's analytics, compliance scorecards, and findings for KCIS exports you drop into it. Double-click it to open it in Microsoft Edge, Google Chrome, or any modern browser; it requires zero internet and no installation. Files are processed entirely in-memory on the computer and never uploaded to any remote server.

---

## What's New in v2.26.1

- **Household participation with two decimals:** on the KPI page the cards, the municipal and barangay tables, the printed report, the email summary and the CSV show household participation as 64.28% instead of 64.3%. Decimals are cut, not rounded, so a rate under the 70% target never reads 70.00%.

## What's New in v2.26.0

- 🖼️ **Save a Trends chart as a picture:** every chart in Trends has **Save as image**. It makes one PNG of the chart on screen with a heading naming the chart, the area and the pulls it covers, its key and data-change notes, and the source line. Copy it and paste it into Messenger, Viber or Teams, or save and attach it. The picture is always in the light theme.

## What's New in v2.25.0

- 📊 **By municipality is now a ranking:** one row per municipality, highest first. The bar is the latest figure, a hollow dot marks where it stood at the first pull in view, and the change is written beside it, so municipalities that did not move stand out. A dashed line marks the area's figure. Point at a row for every pull date; select a name to open it on the Compliance chart.
- **Over time** draws only the pinned municipalities (up to eight) against the area, instead of a grey line for every municipality.

## What's New in v2.24.1

- The Trends chart readout and the By municipality list now show percentages the same way as the figures above them (cut, not rounded), so the region line and the Fully complete tile agree.

## What's New in v2.24.0

- 🗺️ **Province filter in Trends:** pick a province and every figure, chart, the pace, the municipality table and Submission Freshness cover only its municipalities.
- **By municipality tab:** one line per municipality for Fully complete, Overall progress, MOVs ready, With attendees, MOV backlog or HH quorum, with the area as a dashed line. Pin up to eight municipalities to draw them in colour; each keeps its colour while pinned.
- **Point at any Trends chart** to read every figure on that date, or step through dates with the arrow keys. On By municipality the line under the pointer comes forward.

## What's New in v2.23.0

- ⏱️ **Pace and projected finish in Trends:** how fast Fully complete and the MOV backlog moved over the last 14 days of pulls, and when each would reach 100% or clear at that pace. The municipality table adds an **At this pace** column.
- **Breakdown tab:** the four parts of a complete activity (encoded, with attendees, volunteer teams, MOVs ready) over time, and which one holds Fully complete back. Each municipality gets a **Main gap** column.
- **Changes in the data, not in field work:** numbered chart markers and notes where a jump comes from added data (MResT coverage, assemblies assessed, activity targets, required MOVs, newly published municipalities), so a jump such as KPI 1.10 going from 0% to 45% is not read as progress.
- **Stalled filter:** municipalities where nothing moved over the last two pulls or more.
- **Fix, Open DQA findings:** published pulls now carry the Fix list's count (open, new, still open, resolved). It was always published as 0; earlier pulls show Not recorded. Adds `trend_points.dqa_counted` (publishing adds the column itself; `db/schema.sql` has it too).

## What's New in v2.22.0

- 🖼️ **Reports as pictures:** every print report can be saved as PNG pictures, one per page, for Messenger, Viber or any chat that takes images. **Image** in the print preview (municipality report, Clearance, KPI, MResT checklist and the rest), and **Save as image** on the SFM memo and the DQA Audit Memo. Copy a page and paste it with Ctrl+V, save all the pages, or Share on a phone. Pages end after the last row that fits; the pictures follow the chosen paper, orientation, margins and scale. The report fonts are embedded when online; offline, system fonts stand in.

## What's New in v2.21.1

- 🕓 **Time on published data:** the As of line shows when the newest data was published ("2026-12-16, published 4:24 PM"), naming the day too when it differs from the pull date.

## What's New in v2.21.0

- 🔎 **Lost since the last pull:** after a new export, each municipality profile lists what was in KCIS at the previous pull and is gone now (an activity unencoded, attendees removed, an MOV form detached, a volunteer team emptied). The region view names the municipalities that lost something, with a CSV. Starts from the second export on the same PC.
- **Lost in Trends:** published pulls carry the lost count, shown in a Lost column. Adds `trend_points.lost_items` (publishing adds the column itself; `db/schema.sql` has it too).

## What's New in v2.20.0

- 📈 **Municipality progress in Trends:** every published municipality ranked by Fully complete, with its change since its own previous pull, a small trend line, Overall and MOV backlog. Filter by Improved, No change or Slipped, search, sort, export to CSV, and select a name to see it in the chart.
- **Change on the Trends figures:** each top figure shows its change since the previous pull.
- **A fair region line:** each date counts every municipality at its latest pull, and points are spaced by their real dates.

## What's New in v2.19.0

- 🧭 **Clearance guide:** Guides in the header has a step-by-step walkthrough of ACT Clearance, covering what a CEF, an AC and a PEA each answer for, generating one, reading the result, exclusions, the promissory note and the covered activities.

## What's New in v2.18.1

- 🎨 **Consistent look:** dropdowns and text boxes use the app's own style, chips, tags and bars have square corners, and the colours are defined in one place.

## What's New in v2.18.0

- 🔔 **Updates:** a button in the header lists what changed in each release.
- 📝 **Clearance remarks and exclusions:** a PEO III remark and an Exclude button on each lacking item; an exclusion lapses if what is lacking changes.
- ☁️ **Cloud Sync, Trends and Official mode:** publish with an allowed Google account, follow the region over time, and view the published reports read-only without personal information.
- 🖨️ **Multi-stage print:** Stages and Layout options, with Overall weighted by each stage's activity targets.
- 🏘️ **BDC Meeting in every barangay:** the 2nd BA, 3rd BA and O&M Groups follow the Year 1 prioritized barangays.
- 👥 **CSPMC is Chairperson-only;** the MWFP is optional and the Pre and Post Test / Evaluation are no longer required MOVs.
- 💯 **No false 100%:** anything still lacking stops at 99%.

## What's New in v2.17.0

- 🧭 **Guides:** in-app walkthroughs for importing, the region-wide directory, one municipality and the KPI page. Each step opens the view it describes.
- 🗂️ **Reports menu:** every printable report in one place, with the page it comes from and what is missing for the ones not ready.
- ✅ **ACT Clearance:** whether a CEF, an AC or a PEA has finished their covered activities, printed with signature blocks, plus a promissory note for anyone not cleared yet.
- 👥 **MResT from KCIS:** each MResT against KPI 1.10 (≥40% women members, ≥30% of those women leading), with a sortable, filterable checklist whose print and CSV follow the screen.
- 🏠 **Household participation:** broken down by municipality and barangay, searchable and sortable, with a below-70% filter and its own report.
- 📊 **Fully complete:** beside Overall in the Activity & MOV checklist — the one figure measured the same way for every municipality, and what the table ranks on.
- 🖨️ **Print previews:** paper, orientation, margins and scale set before printing, saving as PDF or emailing.
- 🧱 **Stage 2 MOVs and Stage 3 activities** tracked and mapped.

## What's New in v2.16.1

- **Import without the scope lock:** The Import KCIS exports card no longer greys out until a Role & Municipality is chosen. Files can be dropped right away; the pages still ask for the role and municipality before showing findings.
- **Encoding and attendance in the printed report:** The Municipality Profile's Print report checklist now lists, under each activity, the same Encoding and With attendees rows as the on-screen Activity & MOV checklist (✓ / ○ / —, with totals over the barangays the activity expects), followed by the activity's MOV forms. It prints whenever the Activity Tracker is imported, so Stage 2 and Stage 3 reports carry it too; without a MOV import it is titled "Activity checklist" and shows only the two activity checks.
- **Stage 3 mapped ahead of the field work:** The activity model now carries the five Stage 3 (Community-Managed Sub-Project Implementation) activities of SM7 Annex K: Community-Based Training Workshop for CVs (municipal), Community Procurement, Sub-Project Implementation, O&M Workshop (municipal) and the BDC Meeting approving the 2nd and Final Tranche (barangay activities count prioritized barangays only). They start at Field conduct "Not started", so nothing is owed until a municipality starts them. The header switch gains a Stage 3 button for the Municipality Profile and KPI pages; Stage 3 has no household quorum and forms no committees, and both pages say so. KCIS records are matched by the manual's names; a tranche BDC meeting or an O&M workshop no longer falls into the Stage 1 BDC meeting or the Stage 2 Formation of O&M Groups. Confirm the names against the first KCIS export that carries Stage 3.
- **New KCIS committee names:** The Community Volunteer List export now names the barangay SFM body "Barangay SFM Sub-Committee" (formerly "Stakeholders Feedback Mechanism Sub Committee (SFMSC - Barangay)") and the municipal one "Municipal SFM Committee" (formerly "Stakeholders Feedback Mechanism Committee (SFMC - Municipal)"). The tool reads both the old and the new names. Before this fix, the new export showed every barangay's SFMSC as not encoded.

## What's New in v2.16.0

- **Partial household participation:** The KPI tab now computes the household participation rate of each barangay assembly even when some barangays have no complete household counts. The rate covers the barangays that reported, and the card (and the exported Details) carries a "Partial: computed from N of M barangays" note naming how many barangays are left out.
- **1st BA resolutions:** The 1st BA now requires six MOVs: the four Field Guide forms plus the BDC Resolution Forming BResT (KCIS attachment type 35) and the BDC Resolution Forming SFMSC (type 36). Both types were previously set aside as supplementary files; they are now credited like the other forms.
- **MOV upload dates:** MOV attachment exports that carry an `Uploaded Date` column (optional; older exports still import) show when each file was uploaded. The evidence panel's third column is now "Uploaded date" (earliest first, with Copy path), and both MOV sheets of the Excel export include the dates.
- **BA Household Participation import:** Import the KCIS "Barangay Assembly Household Participation" export (`Raw_BA_Participation`; recognised by its `Individual Total` and `Total Hh In Barangay` / `Total Hh Represented` columns). Barangay assemblies (1st, 2nd and 3rd BA) then take their attendance from its individual counts (Individual Female / Male / Total) and their household participation from Total Hh Represented ÷ Total Hh In Barangay. Every other activity, and the encoding status and conduct dates of the assemblies, stay with the Activity Tracker; until the export is imported, assemblies use the Activity Tracker too. Several records for one assembly collapse when identical; otherwise the record carrying the household counts in use is taken and the conflict is listed in DQA. DQA also lists assemblies with Activity Tracker participants but no individual counts in the BA summary. It is kept in saved sessions and .pcrp files.
- **Where the field is:** The Activity & MOV checklist tab opens with the conduct of the CRIP activities: a marker for every municipality, carrying its initials (LN, GL, BAC; names that would share a code are told apart, as in TBY / TBJ and SMI / SMO), over the activity it is conducting now. The checklist below it adds the outputs (MOVs) to the same activities. A marker finds its municipality's row in the checklist; a key lists the initials by province. The Activity swimlane tab keeps the leaders and the lanes.
- **SFM monitoring:** Import the KCIS Stakeholders Feedback Mechanism Masterlist (`Raw_SFM`; recognised by its `Date of Intake` and `Nature of Issue` columns) for the SFM page. It works without the Activity Tracker and is kept in saved sessions. The Overview lists what needs attention in three groups: act now (open entries, judged in working days against each entry's own EODB classification: Simple 3, Complex 7, Highly Technical 20), fix the record (no or invalid Date Addressed, empty resolution, missing place, category, sender, feedback, form or IP group) and worth a second look (Type B/C, possible duplicates, complainant recorded as intake officer, municipalities off the monitored list). Entries can be filtered by any finding and opened one by one; the Municipalities view shows every monitored municipality, including those with no entries; Export writes the findings to Excel. The Municipalities table can be searched and sorted by any column, with its heading row, name column and total row frozen. The Report tab writes a status memorandum in the DSWD format (letterhead, address block, numbered paragraphs, figures spelled out) for the whole region, one province or one municipality and for any period by date of intake; sections can be switched off, names of senders are left out, and it can be printed or saved as PDF, downloaded for Word, or copied as text. Findings are judged as of the latest encoding date in the file, and holidays are not counted.
- **Stage 1 MOV tracking:** Import KCIS attachments alongside Activity Tracker and Community Volunteer List. Activity completion uses positive reported attendance. Encoding, attendance, and MOV readiness have separate progress bars and backlogs. The tool only tracks MOV uploads; verifying the documents is done outside it. Attachments whose KCIS type ID and label match a requirement are credited, and so are candidate matches (a related type ID or a filename pattern) within the same monitored location and activity. The BDC Year 2/3 committee resolution applies only to barangays marked Stage 2 Prioritized in the baseline. Appraisal MOVs are included in MOV readiness. Version 3 sessions retain the attachments.
- **Activity Tracker migration:** One summary import now supplies attendance and household participation. Repeated records stay counted and appear in DQA. BA List fields are ignored. Attendance verification checks four figures. Community Volunteer List imports remain separate.
- 🏛️ **Institutional Civic Footer:** Added a BetterGov.ph civic editorial footer anchoring the console with live versioning (`Offline Field Console · Monitor v2.16.0`), real-time update status pill (`● Your app is up to date!`), active workspace scope pill (`PEA / MDM Scope` or `RPMO Regional`), and developer attribution (`vided coded by kjahidalgo`).
- 🎨 **BetterGov.ph Design System Alignment:** Implemented Republic of the Philippines civic design tokens: Figtree, Inter, and JetBrains Mono triad, exposed structural 1px borders, 2px top anchor rules, sharp geometric corners, and zero SaaS bloat.
- ✨ **Header Decluttering:** Simplified the brand header to cleanly present official KALAHI-CIDSS PCRP and Caraga Region tags.
- 🎯 **Standardized Scope Pills:** Refined PEA / MDM and Regional RPMO scope pills across all modules and banners with consistent monospace typography, civic royal blue accents, and full dark mode support.
- 🏠 **K2 from Household Participation Export:** Reads KCIS counts per activity (Total Hh Represented ÷ Total Hh In Barangay) directly without requiring obsolete roster exports.

---

## Using it

1. Open `dist/PCRP Encoding and Data Quality Assessment Tool.html`.
2. **Select your Workspace Role & Scope** (Section 1 in Settings & Setup):
   - **PEA / MDM (Municipal Field Workspace):** For Project Evaluation Assistants and Municipal Data Monitors. Select your assigned municipality once. The app strictly scopes the entire tool to your municipality:
     - The **Municipalities** regional comparison tab is removed from navigation.
     - **Municipality Profile:** Opens directly on your municipality; the municipality table and other municipalities are hidden.
     - **Barangay profiles:** Only your barangays are listed and printed.
     - **Verify & DQA:** Filters and precision samples are isolated strictly to your municipality.
     - **Excel Export:** Multi-municipality comparison sheets are excluded, producing a clean LGU-specific workbook.
     - No other municipality's data is displayed or leaked.
   - **Regional RPMO (Project Evaluation Officer - Region Level):** Full regional access to all monitored LGUs and barangays with multi-municipality comparison tables, provincial filter chips, and region-wide analytics.
   - Switch roles or municipalities at any time in **Settings & Setup -> Section 1: Municipal Scope & Role Assignment**.
3. **Drop in the KCIS exports** (Section 2 in Settings & Setup):
   - **Activity Tracker** (`Raw_Activity_Tracker`, required): summarized Participants and separate Person Volunteers counts, target/actual dates, and explicit household participation figures.
   - **Community Volunteer List** (`Raw_Volunteers`): named members, committees, and positions for BResT, SFMSC, MResT, and Stage 2 committees. Both KCIS layouts are read: the older one with three `Name` columns (activity, committee, position), and the newer one with a single `Name` (the activity) plus `volunteer_committee`, `volunteer_committee_position`, `vol_start_date`, `vol_end_date` and `brgy_psgc`. Barangays are matched by PSGC first. A person listed more than once for the same committee in the same barangay is counted once; the extra rows appear in DQA under Volunteer record gaps ("Listed more than once") and in the Volunteers module's flags.
   - **MOV attachments** (`Raw_MOVs`): KCIS attachment export, mapped by its 17 headers. This import is detected before Baseline and cannot silently replace the baseline.
   - Baseline and Activities reference tabs remain supported. The former Participants, Household Participation, and household roster exports are no longer accepted.

   Reimport replaces the active Tracker. Repeated activity rows remain included in attendance totals and are flagged in DQA with source rows, titles, dates, and counts. Household quorum uses the most complete count pair, then the largest total and represented count, once per assembly. BA List Total/Present columns are ignored.

   MOV reimport also replaces the previous dataset after complete validation. MOV-only and volunteer-only sessions can be inspected and saved; Tracker is required for attendance completion and MOV due-date evaluation.

4. **Read the findings across dedicated, sortable modules with live instant search:**
   - **Stage switch:** One Stage 1 / Stage 2 switch at the right end of the navy tab band, which stays pinned while you scroll, sets the activity stage for the Municipality Profile (its directory, activities, checklists and barangay profiles) and the KPI page. It replaces the separate stage buttons on those pages and is remembered between sessions. Opening a Stage 2 activity from a link also switches it. On pages that cover both stages (Volunteers & Committees, MResT, DQA, Settings) it is dimmed and inactive. In windows narrower than 900px, where the tab band scrolls away, it floats as a pill at the bottom of the screen and hides on pages it does not apply to.
   - **KPI:** Retains only manual-defined PCRP indicators from SM7: household participation in barangay assemblies and municipalities with institutionalized MResTs. Cards and CSV exports include manual references. Assembly rates require complete household denominators for the selected area; MResT institutionalization remains Not assessed until LDC membership evidence is available. Area controls preserve the assigned municipality restriction.
   - **Retired modules:** Overview, Municipalities, Barangays, Attendees and Household Participation were folded into the Municipality Profile. Old links and DQA findings that pointed to them now open the matching profile, barangay or activity panel. Legacy KPI Summary links now open KPI.
   - **Municipality Profile / My Municipality:** RPMO users start from the municipality directory, which has three tabs. **Activity & MOV checklist** opens first and is the manager overview: municipalities as rows grouped by province, an **Overall** column before seq. 1 (one percentage per municipality: the equal-weight average of its Encoded, With attendees and MOVs rates across all of the stage's activities, always shown as a percentage), and each activity of the stage as a column group of Encoded, With attendees and MOVs (required MOV forms submitted; Stage 2 has no MOV column). An x/y or % switch changes the figures, cells are shaded by rate, a region total sits at the foot, clicking a figure opens that activity in the municipality's profile, and Export gives counts and targets in separate columns. **Municipalities** is a sortable table of municipalities (click any column to sort) with a segmented Stage progress bar, Encoded / With attendees / MOVs submitted (required MOV forms uploaded) counts, and attendance and MOV backlogs. Opening a municipality shows its activities as a horizontal stepper. Each step shows three progress donuts: Encoded (blue), With attendees (purple) and MOV (green), the share of required MOV forms submitted, so each upload moves it. Encoded and With attendees count against the activity target. The header shows MOVs submitted (forms) and MOVs ready (activities with every required MOV). The municipality table keeps a segmented bar of the same states; the activity detail shows only the counts, since its step donuts already chart them. The independent counts sit beneath it. The profile opens on the first activity with outstanding work. Clicking a step lists every barangay below it in the Barangay Encoding Status view, with encoding, attendees on one line (Total: 100 (M: 50, F: 50, U: 0)), per-requirement MOV dots and follow-up flags; municipal activities show the target and actual dates first, then Participants and Person Volunteers on one line each, then the required MOVs as small file cards that open their evidence. A search box and quick-filter chips (Not encoded, No attendees, Attendance due, MOVs incomplete, MOV due, Outside target) show their counts. The compact header carries the overall bar and clickable backlog chips that open the first affected activity. PEA/MDM profiles are locked to their assigned municipality.
   - **Activity swimlane:** A third regional directory tab places activities across the top and municipalities in horizontal lanes grouped by province. Each swimmer marks the first unfinished activity, using valid Actual End dates from Activity Tracker. Counts show completed target locations; municipal activities target one municipality, and priority-only activities include only prioritized barangays. Later completions remain visible despite earlier gaps. All applicable activities completed moves the swimmer to Stage complete. Missing Tracker data stays Not assessed. Search and the global stage switch apply; clicking a cell opens its municipality and activity. The checklist remains the default, and the last selected directory tab is remembered. Attendance and MOV indicators elsewhere retain their existing rules.
   - **Barangay profile:** Click a barangay name in any list or checklist to open its own page. It shows the barangay's activities in sequence with progress state, encoding, attendees by sex, actual dates, a mark for each MOV document and follow-up flags. Previous/next buttons and a selector move between barangays.
   - **Volunteer checklist:** A profile tab beside the Activity & MOV checklist, with barangays as rows and the stage's committees as columns. Stage 1 shows BResT and SFMSC using the same status as DQA, and Stage 2 shows the CSPMC and its sub-committees against their Chairperson and minimum-member rules: at least 3 CVs each, per SM1 para. 43, except the Bookkeeper. Each committee has separate Chairperson and Member columns. Member covers everyone who is not a Chairperson, and the Member mark's tooltip counts those with no position. Each role is judged against the committee's own rule: SFMSC needs exactly one Chairperson and at least two Members, Stage 2 bodies need a Chairperson and at least 3 CVs. BResT has no Chairperson (SM1 paras 19–22), so its Chairperson column is never credited: an encoded Chairperson shows grey (–) with the count, never ✓. Clicking a role opens the Volunteers module filtered to that committee and position. The export gives a status, Chairperson and Member column per committee. Each mark shows the people encoded in that role, counting each person once: ✓ meets the rules, ! needs fixing, ✗ not encoded although the assembly is encoded, ○ not encoded and the assembly not yet encoded. Further columns give the named volunteers with no committee (Stage 1), total CVs, women's share and committees meeting the rules, with column totals at the foot. Stage 1 also shows the municipal MResT and SFMC. Click a mark to list its volunteers in the Volunteers module, which has a link back to the profile. Search, Show and Sort filters and a CSV export follow the MOV checklist.
   - **Print report:** Prints an A4 landscape monitoring report for the municipality. It includes summary counts, the activity sequence table, the MOV checklist in the on-screen orientation (activities and MOV forms as rows, barangays as columns, in blocks of up to 30 barangays so large municipalities fit the page, plus municipal-level MOVs), barangays needing follow-up, and the data caveats.
   - **Activity & MOV checklist:** One matrix shows Encoding and With attendees as status marks, followed by a divider and individual MOV forms, with barangays as columns. Every required MOV form stays visible below the activity checks, with its submission status per barangay. Click a status to open attendance or MOV evidence. A compact Show dropdown filters missing encoding, missing attendance, or MOV follow-up; Export stays at the top right. The export includes both activity checks and individual forms. Stage 2 keeps activity checks available when MOV requirements are not configured. Municipal activities and appraisal are separate; appraisal has no attendance target. MOV counts represent credited requirements, not attachment files. Outside-target obligations remain visible with dashed marks.
   - **Municipal summaries:** Operational progress, household quorum, BResT composition and MResT formation remain available in municipality comparisons and printable reports. The custom composite readiness index has been removed. MOV, verification and data-quality counters are not presented as PCRP KPIs.
   - **Attendance details:** Each activity's barangay list shows reported Participants by sex and actual dates; the attendance panel shows target/actual dates, Person Volunteers and every source row, with repeated records marked. These totals cannot identify unique people.
   - **Stage 1 MOVs:** There is no separate MOV review page under DQA, and the DQA audit has no MOV checks. MOV submission status is shown in the Municipality Profile's checklist and evidence panel. The reference is only Stage 1!D4:I38 of the Field Guide Submission File; spreadsheet submission establishes presence, not verified contents or signatures.
   - **Community Volunteers:** Volunteer registry with inclusion metrics (women 50% quota, marginalized/IP/PWD %, chairpersons), committee breakdown, and flag filters.
   - **Stage 2 CSPMC & MResT:** Complete tracking of all 8 specialized sub-committees, Bookkeeper, and Mayor-led co-governance org charts with 50% women quota.
   - **BResT (Barangay Resilience Team):** Executive team formation scorecard (Compliant vs Needs Fixing vs Not Encoded), member directory, and 30% marginalized quota progress bars.
   - **DQA Verification & Precision Audit:** SM7 Table 8 field verification against physical source forms (Attendance sheets, Household rosters, Volunteer profiles, and MResT Executive Orders) with random sample generator, split-pane review workbench, and tabbed executive audit memo dialog. Attendance verification compares male, female, unspecified, and total figures; changed figures require verification again.
   - **Data Health:** In-depth quality checks (7-day rule, date sanity, duplicate entries, name typos, age validation) with universal deep links that jump directly to problematic records.
   - **Export to Excel:** Role-tailored offline Excel workbook with summary, barangay breakdowns, and data health logs.
5. **Settings & Setup:**
   - **Section 1:** Municipal Scope & Role Assignment
   - **Section 2:** KCIS Data Import & Byte Counter
   - **Section 3:** Baseline Reference Masterlist
   - **Section 4:** Field Conduct & Activity Requirements
   - **Section 5:** Workstation Security (PIN Lock & AES-GCM-256 Encryption)
   - **Section 6:** About & Data Privacy Notice

---

## Saved Data ("as of" a pull date)

Version 3 sessions store Activity Tracker, volunteer and MOV data. MOV review decisions in sessions saved before the review was removed are ignored. Version 2 Tracker/volunteer sessions still open with MOVs unassessed. Legacy version 1 `.pcrp` files are rejected before changing current data; import a new Tracker instead. On startup, old cached attendance and household tables are skipped while preferences and volunteer data are preserved. Old person verification tags do not count toward summary verification, and Tracker findings start a new comparison baseline.

Requirements without their own KCIS attachment type ID (for example the MResT SFM resolution, the validated community profile, the MRP PPAs list and the RPMO appraisal documents) are credited from candidate matches: a related type ID or a filename pattern, never a supplementary file or an attachment outside the monitored baseline. One bundled document may satisfy several requirements. Candidate credit shows presence only; the document may not be the one required. The BDC Year 2/3 committee resolution is required for Stage 2 Prioritized barangays and not applicable elsewhere; a baseline without that column treats every barangay as prioritized. Repeated paths never inflate completeness. Attachment dates differing from Tracker dates retain clear submission credit.

Activity progress uses three independent, vertically stacked bars against the existing activity target: **Encoded**, **With attendees**, and **MOVs ready**. Encoded counts Tracker records, including zero-attendance records; With attendees counts positive reported Participants attendance and determines completion. MOV-ready activities have every applicable required MOV submitted, independent of Tracker or attendance presence. Percentages are not added together. Before MOV import only MOV progress is unassessed; later stages show MOVs as not assessed for that stage. MOV-only sessions show MOV progress while Tracker measures are unassessed.

Attendance backlog retains its existing aging rules. **MOV backlog** separately counts due incomplete checklists after Tracker actual end reaches the selected pull date. The four RPMO appraisal requirements use MRP actual end as their follow-up trigger and are included in separate MOV readiness totals, without adding an attendance activity. Additional BDC checklist obligations also remain outside the pipeline target. No combined attendance-and-MOV readiness gate is used.

The loaded exports, verification tags, and findings of earlier pulls are persisted locally in the browser on that PC using IndexedDB, so refreshing or reopening the window restores your exact session without re-importing.

- **A newer pull:** Drop the new Activity Tracker (and the others), then set its **KCIS pull date** on the Import page. The previous pull's findings are kept (places and counts only, never personal rows), allowing the Fix list to compare what is new and what was resolved.
- **Save to a file (`.pcrp`):** Exports the entire workstation state (loaded data, verification samples, and settings) into a compressed `.pcrp` file to back up, transfer to another PC, or submit to the RPMO. Drop the `.pcrp` file onto the Import card to open it.
- **Forget saved data:** Removes all local caches and stored sessions from that browser. **Clear loaded files** clears only current memory, leaving saved tags intact.
- **Workstation Security:** Optional 4-to-8 digit PIN lock encrypts cached browser storage with AES-GCM-256 for unattended laptops in field workstations.

---

## Shared Monitor Rules

The file embeds the monitor's `Code.js`, `Store.js`, `WebApp.js`, and `JS_Health.html`. The desktop runtime uses the Activity Tracker header contract to feed attendance summaries and household figures into the shared pipeline and quorum rules. Person Volunteers remain separate from Participants; named volunteer membership still comes from the Community Volunteer List.

---

## Testing & Quality Assurance

The codebase includes an extensive automated test suite covering state management, cryptography, delta synchronization, virtual tables, people indexing, duplicate detection, DQA deep links, and UI rendering:

```bash
node tests/test-suite.js
node --test tests/activity-tracker.test.js
node --test tests/movs.test.js
node --test tests/profile.test.js
node --test tests/kpis.test.js
```

The Activity Tracker tests cover import mapping, repeats, ignored BA List columns, quorum selection, summary verification, session migration, and scope. Set `KCIS_ACTIVITY_TRACKER` to a local sample path to also check the 4 November 2026 export control totals. Source exports are never committed.

MOV tests cover atomic detection/import, exact and candidate matches, repeat handling, applicability, due dates, appraisal readiness, scope, and v2/v3 sessions. Set `KCIS_MOV_EXPORT` to the local KCIS attachment export to verify its 13,405 records, 11,072 attachment rows, 2,333 empty rows, 10,610 distinct paths, and 447 repeated-path groups with 462 extra occurrences.

Profile tests reconcile activity progress with the existing scoped pipeline and cover priority-only activities, all barangay rows, independent filters, filtered CSV exports, partial imports, checklist statuses, cache refreshes after a MOV reimport, scope restrictions and restored selections. Profile selections and filters stay in browser preferences; the version 3 session format remains unchanged. On narrow screens, the stepper scrolls sideways and the evidence panel uses the full screen width.

---

## Rebuilding

After modifying source files in `src/` or `vendor/`, recompile the single-file distribution (requires Node.js 18+):

```bash
node build.js
```

| Path | What it is |
|---|---|
| `src/` | The desktop app: `app.html` (shell), `app.css`, `runtime.js` (in-memory Sheet, file reading, Excel writer), `router.js` (page registry), `actions.js` (one `data-act` dispatcher), `app.js` (app shell) with `motion.js` / `import.js` / `settings.js` / `export-excel.js`, `people-core.js` + `volunteers.js` / `brest.js` / `cspmc.js` / `mrest.js` (a module per People page) and `people.js` (what they share), `profile-core.js` + `profile-checklists.js` / `profile-directory.js` / `profile-views.js` / `profile-print.js` and `municipality-profile.js` (the Municipality Profile by view), `verify.js` (Verify page), `saved.js` (saved data and .pcrp files) |
| `vendor/monitor/` | The Encoding Monitor files the app runs, copied by the build with the web app's passkey and Sheet ID removed |
| `data/reference.json` | Built-in Baseline and Activities (barangay names and PSGC codes, no personal data) |
| `dist/PCRP Encoding and Data Quality Assessment Tool.html` | The built app, the single offline file to share |

The default build uses the bundled monitor core so desktop-specific Tracker support is preserved. Refreshing from another monitor is explicit: set `PCRP_REFRESH_MONITOR=1` together with `PCRP_MONITOR_SRC`, and ensure that source includes the Tracker integration:

```bash
PCRP_REFRESH_MONITOR=1 PCRP_MONITOR_SRC="path/to/pcrp-encoding-status" node build.js
```

---

## Sharing & Data Privacy

### Vercel hosting

Production: [Caraga PCRP Progress Tracker Tool](https://caraga-pcrp-encoding.vercel.app/). Project: `pcrp-monitor-desktop`, under `hidalgokimjohns-projects`. The initial deployment uses the local working copy; automatic Git deployments are not configured. The original `pcrp-monitor-desktop.vercel.app` address remains accessible so sessions saved there can be exported and imported at the new address.

The app can also run as a static Vercel website. `vercel.json` uses the **Other** framework preset, runs `node build-vercel.js`, and publishes `web-dist/`. No dependencies, environment variables, database, or server functions are required. To check the web build locally, run `node build-vercel.js`.

The web build publishes only `index.html`, containing the same app as the offline distribution. `.vercelignore` limits CLI uploads to the build inputs and excludes KCIS exports and `.pcrp` sessions. For Git deployments, use the repository root as the project root.

Imported files continue to be processed in the browser and saved in that browser's IndexedDB; Vercel does not receive the imported records. Storage belongs to the website address and browser, so the hosted app does not automatically inherit a session from the offline HTML file, a preview URL, or another computer. Save a `.pcrp` session in the original app and import it at the new address to transfer it. The downloadable HTML remains available in `dist/` for offline use.

The built `.html` file contains only code and public barangay reference masterlists (names and PSGC codes) with zero personal data. It is completely safe to distribute to field staff, PEAs, and MDMs. KCIS export spreadsheets and `.pcrp` session files contain beneficiary personal data and must always be handled strictly in compliance with the **Data Privacy Act of 2012**.
