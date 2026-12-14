const { getSql } = require('../_lib/db');
const { requireUser, sendJson, readJsonBody } = require('../_lib/auth');

const VALID_TYPES = ['verify_tag', 'mrest_eo', 'clearance'];

module.exports = async function handler(req, res) {
  try {
    const sql = getSql();
    const user = await requireUser(req, res, sql);
    if (!user) return;

    if (req.method === 'GET') {
      const url = new URL(req.url, 'http://localhost');
      const recordType = url.searchParams.get('type') || '';
      const requestedMuni = url.searchParams.get('muni') || '';
      const scopeMuni = user.role === 'pea_mdm' ? user.muniKey : (requestedMuni || null);

      let rows;
      if (scopeMuni && recordType && VALID_TYPES.indexOf(recordType) !== -1) {
        rows = await sql`
          SELECT muni_key, record_type, record_key, payload_json, updated_by, updated_at
          FROM compliance_records
          WHERE muni_key = ${scopeMuni} AND record_type = ${recordType}
          ORDER BY updated_at DESC
        `;
      } else if (scopeMuni) {
        rows = await sql`
          SELECT muni_key, record_type, record_key, payload_json, updated_by, updated_at
          FROM compliance_records
          WHERE muni_key = ${scopeMuni}
          ORDER BY updated_at DESC
        `;
      } else if (recordType && VALID_TYPES.indexOf(recordType) !== -1) {
        rows = await sql`
          SELECT muni_key, record_type, record_key, payload_json, updated_by, updated_at
          FROM compliance_records
          WHERE record_type = ${recordType}
          ORDER BY updated_at DESC
        `;
      } else {
        rows = await sql`
          SELECT muni_key, record_type, record_key, payload_json, updated_by, updated_at
          FROM compliance_records
          ORDER BY updated_at DESC
        `;
      }
      return sendJson(res, 200, { records: rows });
    }

    if (req.method === 'POST') {
      if (user.role === 'viewer') return sendJson(res, 403, { error: 'Viewers cannot update compliance records.' });
      const body = await readJsonBody(req, 2 * 1024 * 1024);
      const records = Array.isArray(body.records) ? body.records : [];
      if (!records.length) return sendJson(res, 400, { error: 'No compliance records provided.' });

      const updatedBy = user.displayName + ' <' + user.email + '>';
      let saved = 0;
      for (const r of records) {
        const muniKey = String(r.muniKey || '').trim();
        const recordType = String(r.recordType || '').trim();
        const recordKey = String(r.recordKey || '').trim();
        if (!muniKey || VALID_TYPES.indexOf(recordType) === -1 || !recordKey) continue;
        if (user.role === 'pea_mdm' && muniKey !== user.muniKey) {
          return sendJson(res, 403, { error: 'Cannot save compliance records outside ' + user.muniKey + '.' });
        }
        await sql`
          INSERT INTO compliance_records (muni_key, record_type, record_key, payload_json, updated_by, updated_at)
          VALUES (${muniKey}, ${recordType}, ${recordKey}, ${JSON.stringify(r.payload || {})}::jsonb, ${updatedBy}, NOW())
          ON CONFLICT (muni_key, record_type, record_key) DO UPDATE
            SET payload_json = EXCLUDED.payload_json,
                updated_by = EXCLUDED.updated_by,
                updated_at = NOW()
        `;
        saved++;
      }
      return sendJson(res, 200, { ok: true, saved });
    }

    return sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (err) {
    console.error('[api/compliance]', err);
    return sendJson(res, err.statusCode || 500, { error: err.message || 'Compliance sync failed.' });
  }
};
