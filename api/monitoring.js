const { getSql } = require('./_lib/db');
const { getAuthenticatedUser, sendJson } = require('./_lib/auth');
const { computeSnapshotEtag, normIsoDate, sanitizePublicPublisher } = require('./_lib/merge');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed.' });
  try {
    if (!process.env.DATABASE_URL) {
      return sendJson(res, 503, { error: 'Monitoring database is not configured on this instance.' });
    }
    const sql = getSql();
    let user = null;
    try { user = await getAuthenticatedUser(req, sql); } catch (_) { user = null; }

    const url = new URL(req.url, 'http://localhost');
    const requestedMuni = url.searchParams.get('muni') || '';
    const cutoffOnly = url.searchParams.get('cutoffOnly') === '1';
    const fresh = url.searchParams.get('fresh') === '1';
    const scopeMuni = requestedMuni || null;
    const scrubPublisher = v => (user ? v : sanitizePublicPublisher(v));

    let rows;
    if (scopeMuni && cutoffOnly) {
      rows = await sql`
        SELECT muni_key, province, municipality, latest_pull_date, etag, app_version,
               source_scope, is_official_cutoff, published_by, published_at, payload_json
        FROM municipal_snapshots
        WHERE muni_key = ${scopeMuni} AND is_official_cutoff = TRUE
        ORDER BY province ASC, municipality ASC
      `;
    } else if (scopeMuni) {
      rows = await sql`
        SELECT muni_key, province, municipality, latest_pull_date, etag, app_version,
               source_scope, is_official_cutoff, published_by, published_at, payload_json
        FROM municipal_snapshots
        WHERE muni_key = ${scopeMuni}
        ORDER BY province ASC, municipality ASC
      `;
    } else if (cutoffOnly) {
      rows = await sql`
        SELECT muni_key, province, municipality, latest_pull_date, etag, app_version,
               source_scope, is_official_cutoff, published_by, published_at, payload_json
        FROM municipal_snapshots
        WHERE is_official_cutoff = TRUE
        ORDER BY province ASC, municipality ASC
      `;
    } else {
      rows = await sql`
        SELECT muni_key, province, municipality, latest_pull_date, etag, app_version,
               source_scope, is_official_cutoff, published_by, published_at, payload_json
        FROM municipal_snapshots
        ORDER BY province ASC, municipality ASC
      `;
    }

    const cacheHeader = fresh ? 'no-store' : 'public, max-age=0, s-maxage=30, stale-while-revalidate=120';
    const compositeEtag = computeSnapshotEtag([cutoffOnly, rows.map(r => [r.muni_key, r.etag, r.published_at])]);
    const ifNoneMatch = (req.headers['if-none-match'] || '').trim();
    const sinceEtag = (url.searchParams.get('since') || '').trim();
    if (!fresh && ((ifNoneMatch && ifNoneMatch === compositeEtag) || (sinceEtag && sinceEtag === compositeEtag))) {
      res.statusCode = 304;
      res.setHeader('ETag', compositeEtag);
      res.setHeader('Cache-Control', cacheHeader);
      res.end();
      return;
    }

    const exportsRows = scopeMuni
      ? await sql`
          SELECT muni_key, export_kind, pull_date, file_name, row_count, published_by, published_at
          FROM municipal_exports
          WHERE muni_key = ${scopeMuni}
        `
      : await sql`
          SELECT muni_key, export_kind, pull_date, file_name, row_count, published_by, published_at
          FROM municipal_exports
        `;

    const exportsByMuni = Object.create(null);
    exportsRows.forEach(e => {
      if (!exportsByMuni[e.muni_key]) exportsByMuni[e.muni_key] = {};
      exportsByMuni[e.muni_key][e.export_kind] = {
        pullDate: normIsoDate(e.pull_date),
        file: e.file_name,
        rows: e.row_count,
        publishedBy: scrubPublisher(e.published_by),
        publishedAt: e.published_at
      };
    });

    const snapshots = rows.map(r => ({
      muniKey: r.muni_key,
      province: r.province,
      municipality: r.municipality,
      latestPullDate: normIsoDate(r.latest_pull_date),
      etag: r.etag,
      appVersion: r.app_version,
      sourceScope: r.source_scope,
      isOfficialCutoff: !!r.is_official_cutoff,
      publishedBy: scrubPublisher(r.published_by),
      publishedAt: r.published_at,
      exports: exportsByMuni[r.muni_key] || {},
      payload: r.payload_json
    }));

    return sendJson(res, 200, {
      etag: compositeEtag,
      fetchedAt: new Date().toISOString(),
      scope: scopeMuni || 'region',
      cutoffOnly,
      publicReadOnly: !user,
      snapshots
    }, { ETag: compositeEtag, 'Cache-Control': cacheHeader });
  } catch (err) {
    console.error('[api/monitoring]', err);
    return sendJson(res, err.statusCode || 500, { error: err.message || 'Could not load monitoring snapshots.' });
  }
};
