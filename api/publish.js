const crypto = require('node:crypto');
const { getSql } = require('./_lib/db');
const { requireUser, sendJson, readJsonBody } = require('./_lib/auth');
const {
  EXPORT_KINDS,
  normIsoDate,
  computeSnapshotEtag,
  evaluateMunicipalPublish,
  mergeSnapshotPayload,
  mergeTrendPoint,
  authorizePublishTargets
} = require('./_lib/merge');

function numOrNull(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * lost_items and dqa_counted came after the table was made. They are added once per running instance, so a deploy
 * that lands before db/migrate.js has been run still publishes. ADD COLUMN IF NOT EXISTS does nothing when it is there.
 * dqa_counted is NULL on every older row: their dqa_open was never counted and must read "not recorded", not 0.
 */
let trendColumnsReady = null;
function ensureTrendColumns(sql) {
  if (!trendColumnsReady) {
    trendColumnsReady = sql`ALTER TABLE trend_points ADD COLUMN IF NOT EXISTS lost_items INTEGER`
      .then(() => sql`ALTER TABLE trend_points ADD COLUMN IF NOT EXISTS dqa_counted BOOLEAN`)
      .catch(e => { trendColumnsReady = null; throw e; });
  }
  return trendColumnsReady;
}

function intOrZero(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed.' });
  try {
    const sql = getSql();
    const user = await requireUser(req, res, sql, ['pea_mdm', 'rpmo']);
    if (!user) return;

    const url = new URL(req.url, 'http://localhost');
    const body = await readJsonBody(req, 4 * 1024 * 1024);
    const dryRun = url.searchParams.get('dryRun') === '1' || body.dryRun === true;
    const overrideOlder = user.role === 'rpmo' && body.overrideOlder === true;
    const isOfficialCutoff = user.role === 'rpmo' && body.isOfficialCutoff === true;
    const appVersion = String(body.appVersion || '').slice(0, 32);
    const items = Array.isArray(body.municipalities) ? body.municipalities : [];

    const authz = authorizePublishTargets(user, items);
    if (!authz.ok) return sendJson(res, authz.status, { error: authz.error });

    const muniKeys = items.map(it => String(it.muniKey || '').trim()).filter(Boolean);
    const existingRows = muniKeys.length
      ? await sql`
          SELECT muni_key, latest_pull_date, etag, payload_json
          FROM municipal_snapshots
          WHERE muni_key = ANY(${muniKeys})
        `
      : [];
    const existingByKey = Object.create(null);
    existingRows.forEach(r => {
      existingByKey[r.muni_key] = {
        muniKey: r.muni_key,
        latestPullDate: normIsoDate(r.latest_pull_date),
        etag: r.etag,
        payload: r.payload_json
      };
    });

    const sourceScope = user.role === 'rpmo' ? 'rpmo' : 'pea';
    const publishedBy = user.displayName + (user.position ? ' · ' + user.position : '') + ' <' + user.email + '>';
    const batchId = crypto.randomUUID ? crypto.randomUUID() : crypto.randomBytes(12).toString('hex');

    const decisions = items.map(item => {
      const muniKey = String(item.muniKey || '').trim();
      const existing = existingByKey[muniKey] || null;
      const evalRes = evaluateMunicipalPublish(existing, item, { role: user.role, overrideOlder });
      return {
        muniKey,
        province: String(item.province || muniKey.split('|')[0] || ''),
        municipality: String(item.municipality || muniKey.split('|')[1] || ''),
        action: evalRes.action,
        reason: evalRes.reason,
        currentPullDate: evalRes.currentPullDate,
        incomingPullDate: evalRes.incomingPullDate,
        exportKinds: (Array.isArray(item.exportKinds) ? item.exportKinds : []).filter(k => EXPORT_KINDS.indexOf(k) !== -1),
        item,
        existing
      };
    });

    const counts = { advance: 0, merge: 0, override: 0, skip: 0 };
    decisions.forEach(d => { counts[d.action] = (counts[d.action] || 0) + 1; });

    if (dryRun) {
      return sendJson(res, 200, {
        dryRun: true,
        sourceScope,
        isOfficialCutoff,
        counts,
        results: decisions.map(d => ({
          muniKey: d.muniKey,
          province: d.province,
          municipality: d.municipality,
          action: d.action,
          reason: d.reason,
          currentPullDate: d.currentPullDate,
          incomingPullDate: d.incomingPullDate,
          exportKinds: d.exportKinds
        }))
      });
    }

    for (const d of decisions) {
      await sql`
        INSERT INTO publish_log (
          batch_id, muni_key, pull_date, source_scope, is_official_cutoff,
          action, export_kinds, published_by, previous_etag
        ) VALUES (
          ${batchId}, ${d.muniKey}, ${d.incomingPullDate}, ${sourceScope}, ${isOfficialCutoff},
          ${d.action}, ${d.exportKinds}, ${publishedBy}, ${d.existing ? d.existing.etag : null}
        )
      `;

      if (d.action === 'skip') continue;

      const mergedPayload = d.action === 'merge'
        ? mergeSnapshotPayload(d.existing && d.existing.payload, d.item.payload, d.exportKinds)
        : Object.assign({}, d.item.payload || {});
      const etag = computeSnapshotEtag(mergedPayload);

      // Update per-export-kind freshness metadata
      const exportsMeta = (d.item.exports && typeof d.item.exports === 'object') ? d.item.exports : {};
      for (const kind of d.exportKinds) {
        const meta = exportsMeta[kind] || {};
        await sql`
          INSERT INTO municipal_exports (
            muni_key, export_kind, pull_date, file_name, row_count, content_sha256, published_by
          ) VALUES (
            ${d.muniKey}, ${kind}, ${d.incomingPullDate},
            ${String(meta.file || '')}, ${intOrZero(meta.rows)}, ${String(meta.sha256 || '')}, ${publishedBy}
          )
          ON CONFLICT (muni_key, export_kind) DO UPDATE
            SET pull_date = CASE
                  WHEN EXCLUDED.pull_date >= municipal_exports.pull_date OR ${d.action === 'override'} THEN EXCLUDED.pull_date
                  ELSE municipal_exports.pull_date
                END,
                file_name = CASE
                  WHEN EXCLUDED.pull_date >= municipal_exports.pull_date OR ${d.action === 'override'} THEN EXCLUDED.file_name
                  ELSE municipal_exports.file_name
                END,
                row_count = CASE
                  WHEN EXCLUDED.pull_date >= municipal_exports.pull_date OR ${d.action === 'override'} THEN EXCLUDED.row_count
                  ELSE municipal_exports.row_count
                END,
                content_sha256 = CASE
                  WHEN EXCLUDED.pull_date >= municipal_exports.pull_date OR ${d.action === 'override'} THEN EXCLUDED.content_sha256
                  ELSE municipal_exports.content_sha256
                END,
                published_by = EXCLUDED.published_by,
                published_at = NOW()
        `;
      }

      // Upsert active municipal snapshot
      await sql`
        INSERT INTO municipal_snapshots (
          muni_key, province, municipality, latest_pull_date, etag, app_version,
          source_scope, is_official_cutoff, published_by, published_at, payload_json
        ) VALUES (
          ${d.muniKey}, ${d.province}, ${d.municipality}, ${d.incomingPullDate}, ${etag}, ${appVersion},
          ${sourceScope}, ${isOfficialCutoff}, ${publishedBy}, NOW(), ${JSON.stringify(mergedPayload)}::jsonb
        )
        ON CONFLICT (muni_key) DO UPDATE
          SET province = EXCLUDED.province,
              municipality = EXCLUDED.municipality,
              latest_pull_date = EXCLUDED.latest_pull_date,
              etag = EXCLUDED.etag,
              app_version = EXCLUDED.app_version,
              source_scope = EXCLUDED.source_scope,
              is_official_cutoff = EXCLUDED.is_official_cutoff,
              published_by = EXCLUDED.published_by,
              published_at = NOW(),
              payload_json = EXCLUDED.payload_json
      `;

      // Upsert per-stage trend points (preserving unincluded export metrics on same-day merge)
      const trends = Array.isArray(d.item.trends) ? d.item.trends : [];
      if (trends.length) await ensureTrendColumns(sql);
      for (const rawTp of trends) {
        const stage = intOrZero(rawTp.stage);
        if (stage < 1 || stage > 3) continue;
        let prevTp = null;
        if (d.action === 'merge') {
          const prevRows = await sql`
            SELECT * FROM trend_points
            WHERE muni_key = ${d.muniKey} AND pull_date = ${d.incomingPullDate} AND stage = ${stage}
            LIMIT 1
          `;
          prevTp = prevRows[0] || null;
        }
        const tp = mergeTrendPoint(prevTp, rawTp, d.exportKinds);
        await sql`
          INSERT INTO trend_points (
            muni_key, pull_date, stage, province, municipality, source_scope, is_official_cutoff, published_by, published_at,
            expected_slots, encoded_slots, attendee_slots, team_slots, mov_ready_slots, fully_complete_slots,
            fully_complete_pct, overall_pct, mov_required, mov_submitted, mov_backlog,
            dqa_open, dqa_new, dqa_still_open, dqa_resolved, zero_att_past_3d,
            hh_brgys_assessed, hh_brgys_met, hh_brgys_below_70, hh_avg_rate,
            mrest_formed, mrest_kpi110_met, mrest_women_share, mrest_leader_share, mrest_blank_sex,
            brest_formed_pct, cspmc_compliant_pct, verify_precision_pct, verify_coverage_pct,
            sfm_open, sfm_overdue_eodb, sfm_resolved_pct, sfm_gaps, clearance_cleared, clearance_not_cleared, lost_items,
            dqa_counted
          ) VALUES (
            ${d.muniKey}, ${d.incomingPullDate}, ${stage}, ${d.province}, ${d.municipality},
            ${sourceScope}, ${isOfficialCutoff}, ${publishedBy}, NOW(),
            ${intOrZero(tp.expected_slots)}, ${intOrZero(tp.encoded_slots)}, ${intOrZero(tp.attendee_slots)},
            ${intOrZero(tp.team_slots)}, ${intOrZero(tp.mov_ready_slots)}, ${intOrZero(tp.fully_complete_slots)},
            ${numOrNull(tp.fully_complete_pct)}, ${numOrNull(tp.overall_pct)},
            ${intOrZero(tp.mov_required)}, ${intOrZero(tp.mov_submitted)}, ${intOrZero(tp.mov_backlog)},
            ${intOrZero(tp.dqa_open)}, ${intOrZero(tp.dqa_new)}, ${intOrZero(tp.dqa_still_open)},
            ${intOrZero(tp.dqa_resolved)}, ${intOrZero(tp.zero_att_past_3d)},
            ${intOrZero(tp.hh_brgys_assessed)}, ${intOrZero(tp.hh_brgys_met)}, ${intOrZero(tp.hh_brgys_below_70)},
            ${numOrNull(tp.hh_avg_rate)},
            ${tp.mrest_formed === null || tp.mrest_formed === undefined ? null : !!tp.mrest_formed},
            ${tp.mrest_kpi110_met === null || tp.mrest_kpi110_met === undefined ? null : !!tp.mrest_kpi110_met},
            ${numOrNull(tp.mrest_women_share)}, ${numOrNull(tp.mrest_leader_share)}, ${intOrZero(tp.mrest_blank_sex)},
            ${numOrNull(tp.brest_formed_pct)}, ${numOrNull(tp.cspmc_compliant_pct)},
            ${numOrNull(tp.verify_precision_pct)}, ${numOrNull(tp.verify_coverage_pct)},
            ${intOrZero(tp.sfm_open)}, ${intOrZero(tp.sfm_overdue_eodb)}, ${numOrNull(tp.sfm_resolved_pct)},
            ${intOrZero(tp.sfm_gaps)}, ${intOrZero(tp.clearance_cleared)}, ${intOrZero(tp.clearance_not_cleared)},
            ${numOrNull(tp.lost_items)},
            ${tp.dqa_counted === true ? true : null}
          )
          ON CONFLICT (muni_key, pull_date, stage) DO UPDATE SET
            source_scope = EXCLUDED.source_scope,
            is_official_cutoff = trend_points.is_official_cutoff OR EXCLUDED.is_official_cutoff,
            published_by = EXCLUDED.published_by,
            published_at = NOW(),
            expected_slots = EXCLUDED.expected_slots,
            encoded_slots = EXCLUDED.encoded_slots,
            attendee_slots = EXCLUDED.attendee_slots,
            team_slots = EXCLUDED.team_slots,
            mov_ready_slots = EXCLUDED.mov_ready_slots,
            fully_complete_slots = EXCLUDED.fully_complete_slots,
            fully_complete_pct = EXCLUDED.fully_complete_pct,
            overall_pct = EXCLUDED.overall_pct,
            mov_required = EXCLUDED.mov_required,
            mov_submitted = EXCLUDED.mov_submitted,
            mov_backlog = EXCLUDED.mov_backlog,
            dqa_open = EXCLUDED.dqa_open,
            dqa_new = EXCLUDED.dqa_new,
            dqa_still_open = EXCLUDED.dqa_still_open,
            dqa_resolved = EXCLUDED.dqa_resolved,
            zero_att_past_3d = EXCLUDED.zero_att_past_3d,
            hh_brgys_assessed = EXCLUDED.hh_brgys_assessed,
            hh_brgys_met = EXCLUDED.hh_brgys_met,
            hh_brgys_below_70 = EXCLUDED.hh_brgys_below_70,
            hh_avg_rate = EXCLUDED.hh_avg_rate,
            mrest_formed = EXCLUDED.mrest_formed,
            mrest_kpi110_met = EXCLUDED.mrest_kpi110_met,
            mrest_women_share = EXCLUDED.mrest_women_share,
            mrest_leader_share = EXCLUDED.mrest_leader_share,
            mrest_blank_sex = EXCLUDED.mrest_blank_sex,
            brest_formed_pct = EXCLUDED.brest_formed_pct,
            cspmc_compliant_pct = EXCLUDED.cspmc_compliant_pct,
            verify_precision_pct = EXCLUDED.verify_precision_pct,
            verify_coverage_pct = EXCLUDED.verify_coverage_pct,
            sfm_open = EXCLUDED.sfm_open,
            sfm_overdue_eodb = EXCLUDED.sfm_overdue_eodb,
            sfm_resolved_pct = EXCLUDED.sfm_resolved_pct,
            sfm_gaps = EXCLUDED.sfm_gaps,
            clearance_cleared = EXCLUDED.clearance_cleared,
            clearance_not_cleared = EXCLUDED.clearance_not_cleared,
            lost_items = EXCLUDED.lost_items,
            dqa_counted = EXCLUDED.dqa_counted
        `;
      }
    }

    return sendJson(res, 200, {
      ok: true,
      batchId,
      sourceScope,
      isOfficialCutoff,
      counts,
      results: decisions.map(d => ({
        muniKey: d.muniKey,
        municipality: d.municipality,
        action: d.action,
        reason: d.reason,
        currentPullDate: d.currentPullDate,
        incomingPullDate: d.incomingPullDate
      }))
    });
  } catch (err) {
    console.error('[api/publish]', err);
    return sendJson(res, err.statusCode || 500, { error: err.message || 'Publish failed.' });
  }
};
