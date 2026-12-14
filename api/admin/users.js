const { getSql } = require('../_lib/db');
const { requireUser, sendJson, readJsonBody } = require('../_lib/auth');

const VALID_ROLES = ['pea_mdm', 'rpmo', 'viewer'];

module.exports = async function handler(req, res) {
  try {
    const sql = getSql();
    const admin = await requireUser(req, res, sql, ['rpmo']);
    if (!admin) return;

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT id, email, display_name, position, avatar_url, role, muni_key, active, created_at, last_login_at
        FROM users
        ORDER BY active DESC, role ASC, muni_key ASC NULLS FIRST, email ASC
      `;
      return sendJson(res, 200, { users: rows });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req, 64 * 1024);
      const email = String(body.email || '').trim().toLowerCase();
      const role = String(body.role || 'pea_mdm').trim();
      const displayName = String(body.displayName || '').trim().slice(0, 80);
      const position = String(body.position || '').trim().slice(0, 80);
      const muniKey = role === 'pea_mdm' ? String(body.muniKey || '').trim() : null;
      if (!email || email.indexOf('@') === -1) return sendJson(res, 400, { error: 'Valid email is required.' });
      if (VALID_ROLES.indexOf(role) === -1) return sendJson(res, 400, { error: 'Invalid role.' });
      if (role === 'pea_mdm' && !muniKey) return sendJson(res, 400, { error: 'PEA / MDM accounts require an assigned municipality.' });

      const rows = await sql`
        INSERT INTO users (email, display_name, position, role, muni_key, active)
        VALUES (${email}, ${displayName}, ${position}, ${role}, ${muniKey}, TRUE)
        ON CONFLICT (email) DO UPDATE
          SET display_name = COALESCE(NULLIF(EXCLUDED.display_name, ''), users.display_name),
              position = COALESCE(NULLIF(EXCLUDED.position, ''), users.position),
              role = EXCLUDED.role,
              muni_key = EXCLUDED.muni_key,
              active = TRUE
        RETURNING id, email, display_name, position, avatar_url, role, muni_key, active, created_at, last_login_at
      `;
      return sendJson(res, 200, { user: rows[0] });
    }

    if (req.method === 'PATCH') {
      const body = await readJsonBody(req, 64 * 1024);
      const email = String(body.email || '').trim().toLowerCase();
      if (!email) return sendJson(res, 400, { error: 'email is required.' });
      if (email === admin.email && body.active === false) {
        return sendJson(res, 400, { error: 'You cannot deactivate your own RPMO account.' });
      }
      const active = body.active === undefined ? null : !!body.active;
      const role = body.role && VALID_ROLES.indexOf(body.role) !== -1 ? body.role : null;
      const muniKey = body.muniKey !== undefined ? (body.muniKey || null) : undefined;
      const position = body.position !== undefined ? String(body.position || '').trim().slice(0, 80) : undefined;
      const rows = await sql`
        UPDATE users
        SET active = COALESCE(${active}, active),
            role = COALESCE(${role}, role),
            muni_key = CASE WHEN ${muniKey !== undefined} THEN ${muniKey || null} ELSE muni_key END,
            position = CASE WHEN ${position !== undefined} THEN ${position || ''} ELSE position END
        WHERE LOWER(email) = ${email}
        RETURNING id, email, display_name, position, avatar_url, role, muni_key, active, created_at, last_login_at
      `;
      if (!rows.length) return sendJson(res, 404, { error: 'User not found.' });
      return sendJson(res, 200, { user: rows[0] });
    }

    return sendJson(res, 405, { error: 'Method not allowed.' });
  } catch (err) {
    console.error('[api/admin/users]', err);
    return sendJson(res, err.statusCode || 500, { error: err.message || 'Allowlist update failed.' });
  }
};
