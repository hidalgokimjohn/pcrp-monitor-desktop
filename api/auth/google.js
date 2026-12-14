const { getSql } = require('../_lib/db');
const { verifyGoogleIdToken, signSession, buildSessionCookie, sendJson, readJsonBody } = require('../_lib/auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed.' });
  try {
    const body = await readJsonBody(req, 64 * 1024);
    const idToken = body.credential || body.idToken || '';
    const googleUser = await verifyGoogleIdToken(idToken, process.env.GOOGLE_CLIENT_ID);

    const sql = getSql();
    const rows = await sql`
      SELECT id, email, display_name, position, avatar_url, role, muni_key, active
      FROM users
      WHERE LOWER(email) = ${googleUser.email}
      LIMIT 1
    `;
    if (!rows.length || !rows[0].active) {
      return sendJson(res, 403, {
        error: 'The Google account ' + googleUser.email + ' is not on the approved PCRP allowlist. Ask RPMO to add your email.'
      });
    }
    const row = rows[0];
    const displayName = row.display_name || googleUser.name || row.email;
    const avatarUrl = googleUser.picture || row.avatar_url || '';
    await sql`
      UPDATE users
      SET google_sub = COALESCE(google_sub, ${googleUser.sub}),
          display_name = CASE WHEN display_name = '' THEN ${displayName} ELSE display_name END,
          avatar_url = CASE WHEN ${googleUser.picture} <> '' THEN ${googleUser.picture} ELSE avatar_url END,
          last_login_at = NOW()
      WHERE id = ${row.id}
    `;

    const token = signSession({ email: row.email, role: row.role, muniKey: row.muni_key || null }, process.env.SESSION_SECRET);
    const user = {
      id: row.id,
      email: row.email,
      displayName,
      position: row.position || '',
      avatarUrl,
      role: row.role,
      muniKey: row.muni_key || null,
      lastLoginAt: new Date().toISOString()
    };
    return sendJson(res, 200, { user }, { 'Set-Cookie': buildSessionCookie(token, false) });
  } catch (err) {
    console.error('[api/auth/google]', err);
    return sendJson(res, err.statusCode || 401, { error: err.message || 'Google sign-in failed.' });
  }
};
