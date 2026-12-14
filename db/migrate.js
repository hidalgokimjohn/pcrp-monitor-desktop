#!/usr/bin/env node
// Applies db/schema.sql to Neon Postgres and optionally seeds an initial RPMO admin.
// Usage:
//   DATABASE_URL="postgres://..." node db/migrate.js
//   DATABASE_URL="postgres://..." SEED_ADMIN_EMAIL="you@gmail.com" SEED_ADMIN_NAME="PEO III" node db/migrate.js

const fs = require('node:fs');
const path = require('node:path');
const { neon } = require('@neondatabase/serverless');

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('Missing DATABASE_URL environment variable.');
    process.exit(1);
  }
  const sql = neon(url);
  const schemaText = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  // Split into individual DDL statements (Neon HTTP driver executes one statement per call).
  const statements = schemaText
    .replace(/--.*$/gm, '')
    .split(/;\s*(?:\n|$)/)
    .map(s => s.trim())
    .filter(Boolean);

  for (const stmt of statements) {
    await sql.query(stmt);
  }
  console.log('Applied', statements.length, 'schema statements to Neon.');

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
  if (adminEmail) {
    const adminName = (process.env.SEED_ADMIN_NAME || 'RPMO Admin').trim();
    await sql`
      INSERT INTO users (email, display_name, role, muni_key, active)
      VALUES (${adminEmail}, ${adminName}, 'rpmo', NULL, TRUE)
      ON CONFLICT (email) DO UPDATE
        SET role = 'rpmo', active = TRUE, display_name = COALESCE(NULLIF(EXCLUDED.display_name, ''), users.display_name)
    `;
    console.log('Seeded RPMO admin allowlist entry:', adminEmail);
  }
}

main().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
