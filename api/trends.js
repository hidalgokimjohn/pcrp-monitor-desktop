const { getSql } = require('../_lib/db');
const { requireUser, sendJson } = require('../_lib/auth');
const { computeSnapshotEtag, normIsoDate } = require('../_lib/merge');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed.' });
  try {
    const sql = getSql();
    const user = await requireUser(req, res, sql);
    if (!user) return;

    const url = new URL(req.url, 'http://localhost');
    const stage = Math.min(3, Math.max(1, Number(url.searchParams.get('stage') || 1) || 1));
    const cutoffOnly = url.searchParams.get('cutoffOnly') === '1';
    const requestedMuni = url.searchParams.get('muni') || '';
    const scopeMuni = user.role === 'pea_mdm' ? user.muniKey : (requestedMuni || null);

    let rows;
    if (scopeMuni && cutoffOnly) {
      rows = await sql`
        SELECT * FROM trend_points
        WHERE stage = ${stage} AND muni_key = ${scopeMuni} AND is_official_cutoff = TRUE
        ORDER BY pull_date ASC, muni_key ASC
      `;
    } else if (scopeMuni) {
      rows = await sql`
        SELECT * FROM trend_points
        WHERE stage = ${stage} AND muni_key = ${scopeMuni}
        ORDER BY pull_date ASC, muni_key ASC
      `;
    } else if (cutoffOnly) {
      rows = await sql`
        SELECT * FROM trend_points
        WHERE stage = ${stage} AND is_official_cutoff = TRUE
        ORDER BY pull_date ASC, muni_key ASC
      `;
    } else {
      rows = await sql`
        SELECT * FROM trend_points
        WHERE stage = ${stage}
        ORDER BY pull_date ASC, muni_key ASC
      `;
    }

    const freshnessRows = scopeMuni
      ? await sql`
          SELECT muni_key, province, municipality, latest_pull_date, source_scope, is_official_cutoff, published_by, published_at
          FROM municipal_snapshots
          WHERE muni_key = ${scopeMuni}
          ORDER BY latest_pull_date ASC, municipality ASC
        `
      : await sql`
          SELECT muni_key, province, municipality, latest_pull_date, source_scope, is_official_cutoff, published_by, published_at
          FROM municipal_snapshots
          ORDER BY latest_pull_date ASC, municipality ASC
        `;

    const points = rows.map(r => Object.assign({}, r, { pull_date: normIsoDate(r.pull_date) }));
    const freshness = freshnessRows.map(r => ({
      muniKey: r.muni_key,
      province: r.province,
      municipality: r.municipality,
      latestPullDate: normIsoDate(r.latest_pull_date),
      sourceScope: r.source_scope,
      isOfficialCutoff: !!r.is_official_cutoff,
      publishedBy: r.published_by,
      publishedAt: r.published_at
    }));

    const etag = computeSnapshotEtag([
      stage, scopeMuni, cutoffOnly,
      points.map(p => [p.muni_key, p.pull_date, p.published_at]),
      freshness.map(f => [f.muniKey, f.latestPullDate, f.publishedAt])
    ]);
    if ((req.headers['if-none-match'] || '').trim() === etag) {
      res.statusCode = 304;
      res.setHeader('ETag', etag);
      res.end();
      return;
    }

    return sendJson(res, 200, {
      etag,
      stage,
      cutoffOnly,
      scope: scopeMuni || 'region',
      points,
      freshness
    }, { ETag: etag });
  } catch (err) {
    console.error('[api/trends]', err);
    return sendJson(res, err.statusCode || 500, { error: err.message || 'Could not load trends.' });
  }
};
