const { getSql, isDbConfigured } = require('../_lib/db');
const { getAuthenticatedUser, sendJson } = require('../_lib/auth');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed.' });
  const googleClientId = process.env.GOOGLE_CLIENT_ID || '';
  const configured = isDbConfigured() && !!googleClientId && !!process.env.SESSION_SECRET;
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
};
