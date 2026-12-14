# BetterGov.ph AI-Budget UI Component Kit

Downloaded from [`bettergovph/ai-budget`](https://github.com/bettergovph/ai-budget) (MIT License) as the reference design system for the Caraga PCRP Progress Tracker Tool.

## Contents
- `fonts-and-head.html` — Republic of the Philippines Section 04 font stack (`Figtree` display 600/700, `Inter` body/UI, `JetBrains Mono` labels/metadata).
- `css/` — All 51 stylesheets from `bettergovph/ai-budget/src/` covering:
  - Core tokens & editorial typography (`styles.css`, `portal.css`)
  - Three-tier masthead & navy tab band (`site-header.css`, `responsive.css`)
  - Editorial hero band, filter controls & tables (`nep2027.css`, `budget-overview.css`)
  - Stage timelines, leaderboards, candidate-change tables & scope callouts (`hgab.css`, `hgab-overview.css`, `hgab-leaderboard.css`, `hgab-dataset.css`, etc.)
- `components/` — Reusable React UI component blueprints (`shared.tsx`, `SiteHeader.tsx`, `SiteFooter.tsx`, `ReviewFilterBar.tsx`, `YearLinkStrip.tsx`, `ReportView.tsx`, `*Bits.tsx`).

## How It Is Applied
Because this desktop/web app compiles to a single offline HTML file (`dist/PCRP Encoding and Data Quality Assessment Tool.html`) without a React runtime, the `bettergovph/ai-budget` tokens and component patterns are cleanly ported and mapped onto the app's semantic classes in [`src/ui-kit.css`](../../src/ui-kit.css) (with full light + dark theme parity and zero class collisions).
