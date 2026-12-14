const crypto = require('node:crypto');

const COOKIE_NAME = 'pcrp_session';
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

function base64UrlEncode(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str) {
  const padded = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded + '='.repeat((4 - (padded.length % 4)) % 4), 'base64');
}

function signSession(payload, secret, nowSec) {
  if (!secret) throw new Error('Missing SESSION_SECRET.');
  const now = typeof nowSec === 'number' ? nowSec : Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(JSON.stringify(Object.assign({}, payload, {
    iat: now,
    exp: now + SESSION_TTL_SECONDS
  })));
  const sig = base64UrlEncode(crypto.createHmac('sha256', secret).update(body).digest());
  return body + '.' + sig;
}

function verifySession(token, secret, nowSec) {
  if (!token || !secret || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const expected = base64UrlEncode(crypto.createHmac('sha256', secret).update(parts[0]).digest());
  const a = Buffer.from(parts[1]), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(base64UrlDecode(parts[0]).toString('utf8'));
    const now = typeof nowSec === 'number' ? nowSec : Math.floor(Date.now() / 1000);
    if (!data || !data.email || typeof data.exp !== 'number' || data.exp < now) return null;
    return data;
  } catch (e) {
    return null;
  }
}

function parseCookies(req) {
  const header = (req && req.headers && req.headers.cookie) || '';
  const out = {};
  header.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  });
  return out;
}

function buildSessionCookie(token, clear) {
  const secure = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;
  const parts = [
    COOKIE_NAME + '=' + (clear ? '' : encodeURIComponent(token)),
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=' + (clear ? 0 : SESSION_TTL_SECONDS)
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

let googleJwks = null;

async function verifyGoogleIdToken(idToken, expectedClientId) {
  if (!idToken || typeof idToken !== 'string') throw new Error('Missing Google credential.');
  if (!expectedClientId) throw new Error('Google Sign-In is not configured (missing GOOGLE_CLIENT_ID).');
  const jose = await import('jose');
  if (!googleJwks) {
    googleJwks = jose.createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
  }
  const { payload } = await jose.jwtVerify(idToken, googleJwks, {
    audience: expectedClientId,
    issuer: ['https://accounts.google.com', 'accounts.google.com']
  });
  if (!payload.email || payload.email_verified !== true) {
    throw new Error('Google account email is not verified.');
  }
  return {
    sub: String(payload.sub || ''),
    email: String(payload.email).trim().toLowerCase(),
    name: String(payload.name || payload.email),
    picture: String(payload.picture || '')
  };
}

function sendJson(res, status, body, extraHeaders) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (extraHeaders) {
    Object.keys(extraHeaders).forEach(k => res.setHeader(k, extraHeaders[k]));
  }
  res.end(JSON.stringify(body));
}

async function readJsonBody(req, maxBytes) {
  if (req.body && typeof req.body === 'object') return req.body;
  const limit = maxBytes || 4 * 1024 * 1024; // 4 MB safety cap
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limit) {
      const err = new Error('Payload too large.');
      err.statusCode = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch (e) {
    const err = new Error('Invalid JSON body.');
    err.statusCode = 400;
    throw err;
  }
}

async function getAuthenticatedUser(req, sql) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return null;
  const cookies = parseCookies(req);
  const session = verifySession(cookies[COOKIE_NAME], secret);
  if (!session) return null;
  const rows = await sql`
    SELECT id, email, display_name, position, avatar_url, role, muni_key, active, last_login_at
    FROM users
    WHERE email = ${session.email} AND active = TRUE
    LIMIT 1
  `;
  if (!rows.length) return null;
  const u = rows[0];
  return {
    id: u.id,
    email: u.email,
    displayName: u.display_name || u.email,
    position: u.position || '',
    avatarUrl: u.avatar_url || '',
    role: u.role,
    muniKey: u.muni_key || null,
    lastLoginAt: u.last_login_at || null
  };
}

async function requireUser(req, res, sql, allowedRoles) {
  const user = await getAuthenticatedUser(req, sql);
  if (!user) {
    sendJson(res, 401, { error: 'Sign in with an approved Google account first.' });
    return null;
  }
  if (allowedRoles && allowedRoles.indexOf(user.role) === -1) {
    sendJson(res, 403, { error: 'Your role (' + user.role + ') does not have permission for this action.' });
    return null;
  }
  return user;
}

module.exports = {
  COOKIE_NAME,
  signSession,
  verifySession,
  parseCookies,
  buildSessionCookie,
  verifyGoogleIdToken,
  sendJson,
  readJsonBody,
  getAuthenticatedUser,
  requireUser
};
