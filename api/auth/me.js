const { getSql, isDbConfigured } = require('../_lib/db');
const { getAuthenticatedUser, requireUser, sendJson, readJsonBody } = require('../_lib/auth');

module.exports = async function handler(req, res) {
  const googleClientId = process.env.GOOGLE_CLIENT_ID || '';
  const configured = isDbConfigured() && !!googleClientId && !!process.env.SESSION_SECRET;

  if (req.method === 'GET') {
    if (!configured) {
      return sendJson(res, 200, { configured: false, googleClientId: '', user: null });
    }
    try {
      const sql = getSql();
      const user = await getAuthenticatedUser(req, sql);
      return sendJson(res, 200, { configured: true, googleClientId, user });
    } catch (err) {
      console.error('[api/auth/me]', err);
      return sendJson(res, 500, { error: 'Could not check session status.' });
    }
  }

  if (req.method === 'PATCH') {
    try {
      const sql = getSql();
      const user = await requireUser(req, res, sql);
      if (!user) return;
      const body = await readJsonBody(req, 32 * 1024);
      const displayName = body.displayName !== undefined ? String(body.displayName || '').trim().slice(0, 80) : user.displayName;
      const position = body.position !== undefined ? String(body.position || '').trim().slice(0, 80) : user.position;
      const rows = await sql`
        UPDATE users
        SET display_name = ${displayName || user.email},
            position = ${position}
        WHERE id = ${user.id}
        RETURNING id, email, display_name, position, avatar_url, role, muni_key, last_login_at
      `;
      const u = rows[0];
      return sendJson(res, 200, {
        user: {
          id: u.id,
          email: u.email,
          displayName: u.display_name || u.email,
          position: u.position || '',
          avatarUrl: u.avatar_url || '',
          role: u.role,
          muniKey: u.muni_key || null,
          lastLoginAt: u.last_login_at || null
        }
      });
    } catch (err) {
      console.error('[api/auth/me PATCH]', err);
      return sendJson(res, err.statusCode || 500, { error: err.message || 'Could not update profile.' });
    }
  }

  return sendJson(res, 405, { error: 'Method not allowed.' });
};
