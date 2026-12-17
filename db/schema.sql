-- =====================================================================
-- PCRP Monitor — Neon Postgres Schema (Offline-First + Publish-on-Ready)
-- Run once (idempotent) via: node db/migrate.js
-- =====================================================================

-- 1. Email allowlist & role/municipality assignment (Google Sign-In OIDC)
CREATE TABLE IF NOT EXISTS users (
  id            BIGSERIAL PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  google_sub    TEXT,
  display_name  TEXT NOT NULL DEFAULT '',
  position      TEXT NOT NULL DEFAULT '',
  avatar_url    TEXT NOT NULL DEFAULT '',
  role          TEXT NOT NULL CHECK (role IN ('pea_mdm', 'rpmo', 'viewer')),
  muni_key      TEXT,                         -- 'Province|Municipality' (required for pea_mdm)
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login_at TIMESTAMPTZ
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS position TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_users_role_active ON users (role, active);

-- 2. Per-export-kind freshness per municipality (prevents partial-upload wipeouts)
CREATE TABLE IF NOT EXISTS municipal_exports (
  muni_key       TEXT NOT NULL,
  export_kind    TEXT NOT NULL CHECK (export_kind IN (
                   'activityTracker', 'movs', 'baParticipation', 'volunteers', 'mrest', 'sfm'
                 )),
  pull_date      DATE NOT NULL,
  file_name      TEXT NOT NULL DEFAULT '',
  row_count      INTEGER NOT NULL DEFAULT 0,
  content_sha256 TEXT NOT NULL DEFAULT '',
  published_by   TEXT NOT NULL,
  published_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (muni_key, export_kind)
);

-- 3. Active published summary snapshot per municipality (no raw binary files)
CREATE TABLE IF NOT EXISTS municipal_snapshots (
  muni_key         TEXT PRIMARY KEY,
  province         TEXT NOT NULL,
  municipality     TEXT NOT NULL,
  latest_pull_date DATE NOT NULL,
  etag             TEXT NOT NULL,
  app_version      TEXT NOT NULL DEFAULT '',
  source_scope     TEXT NOT NULL CHECK (source_scope IN ('pea', 'rpmo')),
  is_official_cutoff BOOLEAN NOT NULL DEFAULT FALSE,
  published_by     TEXT NOT NULL,
  published_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload_json     JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_snapshots_pull_date ON municipal_snapshots (latest_pull_date DESC);

-- 4. Historical trend points keyed by (muni_key, pull_date, stage)
--    Flat numeric columns (~1-2 KB/row) for fast regional/municipal trend queries.
CREATE TABLE IF NOT EXISTS trend_points (
  muni_key              TEXT NOT NULL,
  pull_date             DATE NOT NULL,
  stage                 SMALLINT NOT NULL CHECK (stage IN (1, 2, 3)),
  province              TEXT NOT NULL,
  municipality          TEXT NOT NULL,
  source_scope          TEXT NOT NULL CHECK (source_scope IN ('pea', 'rpmo')),
  is_official_cutoff    BOOLEAN NOT NULL DEFAULT FALSE,
  published_by          TEXT NOT NULL,
  published_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Tier 1: Core compliance & burn-down
  expected_slots        INTEGER NOT NULL DEFAULT 0,
  encoded_slots         INTEGER NOT NULL DEFAULT 0,
  attendee_slots        INTEGER NOT NULL DEFAULT 0,
  team_slots            INTEGER NOT NULL DEFAULT 0,
  mov_ready_slots       INTEGER NOT NULL DEFAULT 0,
  fully_complete_slots  INTEGER NOT NULL DEFAULT 0,
  fully_complete_pct    NUMERIC(6,4),
  overall_pct           NUMERIC(6,4),
  mov_required          INTEGER NOT NULL DEFAULT 0,
  mov_submitted         INTEGER NOT NULL DEFAULT 0,
  mov_backlog           INTEGER NOT NULL DEFAULT 0,
  dqa_open              INTEGER NOT NULL DEFAULT 0,
  dqa_new               INTEGER NOT NULL DEFAULT 0,
  dqa_still_open        INTEGER NOT NULL DEFAULT 0,
  dqa_resolved          INTEGER NOT NULL DEFAULT 0,
  zero_att_past_3d      INTEGER NOT NULL DEFAULT 0,

  -- Tier 2: SM7 KPIs & quality
  hh_brgys_assessed     INTEGER NOT NULL DEFAULT 0,
  hh_brgys_met          INTEGER NOT NULL DEFAULT 0,
  hh_brgys_below_70     INTEGER NOT NULL DEFAULT 0,
  hh_avg_rate           NUMERIC(6,4),
  mrest_formed          BOOLEAN,
  mrest_kpi110_met      BOOLEAN,
  mrest_women_share     NUMERIC(6,4),
  mrest_leader_share    NUMERIC(6,4),
  mrest_blank_sex       INTEGER NOT NULL DEFAULT 0,
  brest_formed_pct      NUMERIC(6,4),
  cspmc_compliant_pct   NUMERIC(6,4),
  verify_precision_pct  NUMERIC(6,4),
  verify_coverage_pct   NUMERIC(6,4),

  -- Tier 3: SFM & Clearance
  sfm_open              INTEGER NOT NULL DEFAULT 0,
  sfm_overdue_eodb      INTEGER NOT NULL DEFAULT 0,
  sfm_resolved_pct      NUMERIC(6,4),
  sfm_gaps              INTEGER NOT NULL DEFAULT 0,
  clearance_cleared     INTEGER NOT NULL DEFAULT 0,
  clearance_not_cleared INTEGER NOT NULL DEFAULT 0,

  PRIMARY KEY (muni_key, pull_date, stage)
);

-- Items in KCIS at the publisher's previous pull and gone from this one; NULL when they had no earlier pull to compare.
ALTER TABLE trend_points ADD COLUMN IF NOT EXISTS lost_items INTEGER;
-- TRUE when dqa_open/new/still_open/resolved were counted; NULL on pulls published before v2.23.0, whose 0 means "not recorded".
ALTER TABLE trend_points ADD COLUMN IF NOT EXISTS dqa_counted BOOLEAN;

CREATE INDEX IF NOT EXISTS idx_trends_stage_date ON trend_points (stage, pull_date ASC);
CREATE INDEX IF NOT EXISTS idx_trends_cutoff ON trend_points (is_official_cutoff, stage, pull_date ASC);

-- 5. Compliance work stored separately from KCIS pulls (never wiped by new pulls)
CREATE TABLE IF NOT EXISTS compliance_records (
  muni_key     TEXT NOT NULL,
  record_type  TEXT NOT NULL CHECK (record_type IN ('verify_tag', 'mrest_eo', 'clearance')),
  record_key   TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  updated_by   TEXT NOT NULL,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (muni_key, record_type, record_key)
);

CREATE INDEX IF NOT EXISTS idx_compliance_muni_type ON compliance_records (muni_key, record_type);

-- 6. Immutable publish audit log
CREATE TABLE IF NOT EXISTS publish_log (
  id                 BIGSERIAL PRIMARY KEY,
  batch_id           TEXT NOT NULL,
  muni_key           TEXT NOT NULL,
  pull_date          DATE NOT NULL,
  source_scope       TEXT NOT NULL CHECK (source_scope IN ('pea', 'rpmo')),
  is_official_cutoff BOOLEAN NOT NULL DEFAULT FALSE,
  action             TEXT NOT NULL CHECK (action IN ('advance', 'merge', 'override', 'skip')),
  export_kinds       TEXT[] NOT NULL DEFAULT '{}',
  published_by       TEXT NOT NULL,
  published_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  previous_etag      TEXT
);

CREATE INDEX IF NOT EXISTS idx_publish_log_muni_at ON publish_log (muni_key, published_at DESC);
