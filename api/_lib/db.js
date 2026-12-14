const { neon } = require('@neondatabase/serverless');

let cachedSql = null;

function isDbConfigured() {
  return !!process.env.DATABASE_URL;
}

function getSql() {
  if (!process.env.DATABASE_URL) {
    const err = new Error('Database is not configured (missing DATABASE_URL).');
    err.statusCode = 503;
    throw err;
  }
  if (!cachedSql) cachedSql = neon(process.env.DATABASE_URL);
  return cachedSql;
}

module.exports = { getSql, isDbConfigured };
