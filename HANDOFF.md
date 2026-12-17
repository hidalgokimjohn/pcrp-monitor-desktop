# Handoff: where the work stands (17 Dec 2026, v2.26.1)

Notes for picking this project up on another computer. The repository is public: no KCIS exports, names or saved sessions are kept here (`.gitignore` blocks `*.xlsx`, `*.csv` and `*.pcrp`), so bring the exports over separately.

## Setting up on the new device

1. Clone and build:
   ```
   git clone https://github.com/hidalgokimjohn/pcrp-monitor-desktop.git
   cd pcrp-monitor-desktop
   node build.js
   ```
   The build writes `dist/PCRP Encoding and Data Quality Assessment Tool.html` (open it in a browser). No `npm install` is needed for the build or the tests.

   Run `PCRP_RELEASE=1 node build.js` for the build you are publishing: that is the only mode that writes the new `fileSize` into `version.json`. An ordinary build just prints a note when the two disagree.

   The in-app update checker was removed: the app is delivered from Vercel, so it no
   longer polls a feed or downloads its own replacement. `version.json` stays for two
   reasons — the build reads the version from it, and copies downloaded before the
   removal still poll it, so deleting it would make them show an error instead of
   "up to date".
2. Run the tests:
   ```
   node --test (Get-ChildItem tests -Filter *.test.js | % FullName)   # 232 tests: 230 pass, 2 skipped
   node tests/test-suite.js                                           # 92 pass
   ```
3. Deploy to Vercel (project `caraga-pcrp-encoding`, live at https://caraga-pcrp-encoding.vercel.app). `.vercel/` is not in git, so link once on the new device:
   ```
   npx vercel link          # pick the caraga-pcrp-encoding project
   node build-vercel.js
   npx vercel --prod --yes
   git checkout -- dist     # build-vercel rebuilds dist; discard the rebuilt copies unless they belong to a commit
   ```
   Check the live page for a string from the latest change before calling it done.

## How the code is organised

- New code goes into the existing files in `src/` (kpis.js, verify.js, runtime.js, saved.js, app.js, app.css, municipality-profile.js). `build.js` inlines them through fixed placeholders, so a new file needs a placeholder too.
- The Municipality Profile is split by view: `profile-core.js` (state, filters, the activity/target model and the MOV states every view reads), then `profile-checklists.js`, `profile-directory.js` (the regional views), `profile-views.js` (one municipality) and `profile-print.js`. `municipality-profile.js` keeps the page's own render and its events. Unlike the People split, these views call each other in both directions — the split makes the file navigable, it does not decouple them; the calls are all at runtime, so load order does not matter.
- The app shell lost four concerns to their own files: `motion.js` (the GSAP layer), `import.js`, `settings.js` and `export-excel.js`. `app.js` keeps the shell — helpers, reference tables, scoping, navigation, the stage switch, the CRIP map and the wiring at start-up.
- The People feature is one core plus a module per page: `people-core.js` (the Stage 2 committee specification and the household counts the Municipality Profile and DQA also read), then `volunteers.js`, `brest.js`, `cspmc.js`, `mrest.js`, each owning its own page, its own `data-act` prefix and its own CSV export. `people.js` keeps only what they share — the person modal and the committee cards. They load in that order; the one backward reference (`people-core.js` → `classifyMrestRole`) is `typeof`-guarded, as it was before the split.
- `vendor/monitor/` (Code.js, Store.js, WebApp.js) is edited here directly. Do **not** build with `PCRP_REFRESH_MONITOR=1`: it copies the old sibling monitor over it and reverts committed work.
- `src/core.js` and `src/data-health.css` were materialised out of `vendor/monitor/JS_Core.html` and `Styles.html`, which the build used to parse at build time (brace-matching for the five helpers, an exact `indexOf` on a comment banner for the Data Health styles). Those two vendored files are no longer read by the build; keep the materialised copies in step with them by hand if they are ever refreshed upstream.
- `version.json` is the one source of truth for the version. The build reads it and **stops** if the newest changelog entry in `vendor/monitor/JS_Modals.html` disagrees, so bump both together.
- `src/runtime.js` replaces the monitor's Apps Script functions. It writes them onto `MONITOR_SCOPE` (the global object, named once) rather than assigning to undeclared names, because `vendor/monitor/` runs in global scope and calls them bare. Add a monitor function the UI calls by name to `MONITOR_CALLS` or `call()` will reject it.
- `src/router.js` holds the page registry. A module that draws a page claims it next to its own render function with `registerPage('<page>', { owner: '<file>', render: ... })`; `renderPageBody` only looks the page up, so adding a page no longer means editing an `if/else` in app.js. An unknown page falls back to Settings. Two modules claiming one page is a load-time error.
- `src/actions.js` is the one `click` / `change` / `input` listener for every `data-act` control. A module declares the names it owns with `registerActions('<file>', { owns: [...], click, change, input })`; a name ending in `-` is a prefix, anything else is exact, and overlapping claims throw at load. Handlers are only called for actions the module owns, so they do not repeat the `closest()` lookup or the prefix test. A control better served by a listener on its own element (a dialog's cards, the stage switch) goes in `scoped: [...]` instead: the dispatcher leaves it alone but still counts it as accounted for.
- The build enforces both. It **stops** if any `src/*.js` file is not inlined, if two inlined files declare the same top-level function (the later one would silently win), if action patterns overlap, or if any `data-act` emitted in `src/*.js`, `src/app.html`, or `JS_Health.html` is claimed by no module. A new `data-act` therefore needs an `owns` or `scoped` entry.
- Anything that must re-apply after every render of a page (or after `renderStatus()`) registers with `onAfterPageRender(fn)`; the page calls `afterPageRender('<page>')` at the end of its own render. Do not wrap another module's render function through `window`. Startup runs via `startApp()` at the end of `src/app.html` once every module has registered.
- Commit the rebuilt `dist/*.html` with the source change. Do not commit `dist/bettergov-editorial.css` or `PCRP-Monitor-Desktop.rar`. `.gitattributes` marks `dist/*.html` as `-diff` so review shows the source change, not a 1.6 MB line diff.

## Releasing a version

1. Bump `version.json` (version, title, a new line at the top of `notes`), the README title plus a `## What's New in vX` section, and the newest entry of `CHANGELOG_DATA` in `vendor/monitor/JS_Modals.html` (new entry tagged Latest Release with the emerald colours and `spotlight: true`; the previous one becomes Previous Release, slate, `spotlight: false`). That file uses CRLF line endings.
2. `$env:PCRP_RELEASE='1'; node build.js; Remove-Item Env:PCRP_RELEASE`, then both test suites.
3. Stage the files by name (never the `.rar` or `dist/bettergov-editorial.css`), commit as `release: vX, <what changed>`, push.
4. Deploy as in step 3 above and check the live page for a string from the change. The Vercel CLI can exit with code 1 from a hint on stderr even when the deploy worked: `vercel ls --prod` (newest entry Ready) or the live page settles it.

## Latest releases (all committed, pushed and deployed)

| Version | Commit | Change |
|---|---|---|
| 2.26.1 | fe9b110 | KPI page: household participation shows two decimals (`kpiHhPct` in kpis.js), cut rather than rounded so a rate under 70% never reads 70.00%. Cards, tables, print, email summary and CSV. The KPI 1.10 women card, the Profile page and the Trends HH tile still show one decimal. |
| 2.26.0 | c55b8d9 | Trends: "Save as image" on every chart (`trendsSaveImage`, reuses `reportImages` from profile-print.js; always light theme). |
| 2.25.0 | eb6158a | Trends › By municipality: a ranked bar view (start dot, region reference line, pins up to 8); "Over time" draws pinned municipalities only. |
| 2.24.0–2.24.1 | 5ca91bf, da4beac | Trends: Province filter, By municipality tab, hover/keyboard readout on every chart; readout cuts percentages like the tiles (`pct()`). |
| 2.23.0 | 9551334 | Trends: pace and projected finish, Breakdown tab, data-change notes, Stalled filter, real Open DQA count. |
| 2.22.0 | 9baf3f2 | Every print report can be saved as pictures (for Messenger and the like). |

Earlier releases are listed under "What's New" in README.md.

## Earlier work (all committed, pushed and deployed)

| Commit | Change |
|---|---|
| c3d4da0 | NPMO advisory: an alternate counts as a leader for KPI 1.10 when the principal of its office is a leader, whatever the alternate's position. Radio buttons on the MResT checklist card, on by default, saved per PC (`prefs().mrestAltLeader`). |
| e6a5f5d | MResT checklist per municipality (12 items, print report, CSV); KPI 1.10 Women's Representation & Leadership assessed for tracking; alternates counted in the community share and matched to a principal. |
| 2f3c6fb | KCIS "MREST Profile" export imported on its own (`Raw_MResT`). |
| b2dd42d | Settings › Activity Map: the KCIS activity prerequisite map. |
| 89bdc48 | Stage 2 MOVs and the renumbered KCIS attachment types. |

### KPI 1.10 rules as built (SM7 §2.4; Results Matrix p. 57; Indicator Documentation p. 75–76)

- Test 1: at least 40% of members are women. Test 2: at least 30% of the women are leaders. Both must hold.
- Targets (share of municipalities): 2026 30%, 2027 60%, 2028 70%, 2029 80%, 2030 90%.
- Leaders: Mayor, Vice Mayor, SB members and IPMR, Punong Barangays and the Liga president, LGU department heads, CSO representatives. MLGOO, nurses, staff and members with no position are not leaders. Members with no sex in KCIS are not counted as women.
- Assessed for every MResT with members in KCIS, formed or not.

### Region snapshot from the 4 Dec MResT Profile export

- 802 members in 25 municipalities; 5 MResTs formed.
- KPI 1.10 met by 12 of 25 (48%) against the 30% target; test 1 is the one holding it down (13 of 25 pass), test 2 passes in 20 of 25.
- The NPMO rule adds 17 women leaders (222 instead of 205) but changes no municipality's result.
- 105 members have no sex in KCIS; 8 alternates have no principal encoded; 3 municipalities have no positions encoded at all. The MResT page's checklist lists them.

## Before Stage 3 starts (reminders)

1. The tool's Stage 3 activities (`vendor/monitor/Code.js` DEFAULT_ACTIVITIES seq 12–16) follow SM7 Annex K. KCIS instead has Community Finance (12), Community Infrastructure (13) and Community Procurement (14) trainings, the O&M Workshop (20 barangay, 48 municipal) and BDC 2nd & Final Tranche (21). Rework Stage 3 to the KCIS IDs.
2. Stage 3 MOVs are not configured (`src/mov-core.js` MOV_STAGES = [1, 2]). Build them from the Field Guide workbook plus the KCIS attachment type IDs, as was done for Stage 2.
3. KCIS lists prerequisites but does not enforce them, so out-of-order encoding is possible. MRP Appraisal (50) and the municipal O&M Workshop (48) have no prerequisites in KCIS.
4. Sub-project documents (RFR, bond premium, notarized SPA, POW) are in the sub-project module, not the activity MOV export.

## Source files to bring over (not in git)

- KCIS exports: Activity Tracker, Community Volunteer List, MOVs attachment, MREST Profile, BA Household Participation, SFM Masterlist.
- "Sub-manual 1-7 Field Guide Submission File.xlsx" (required MOVs per activity, sheets Stage 1–4).
- "Libraries - All_<date>.xlsx" (KCIS attachment type IDs).
- The Sub-Manuals in `manuals/` are in the repository.
