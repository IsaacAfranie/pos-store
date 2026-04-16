#!/usr/bin/env node
/* ============================================================
   POS SYSTEM — Auto Setup Script
   Runs: schema.sql + payment_migration.sql
   Usage: node scripts/setup.js
   ============================================================ */

require('dotenv').config({ path: `${__dirname}/../.env` });
const mysql = require('mysql2/promise');
const fs    = require('fs');
const path  = require('path');

const config = {
  host:     process.env.DB_HOST     || 'localhost',
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '',
  multipleStatements: true,
};

async function runSQL(conn, file, label) {
  const sql = fs.readFileSync(path.join(__dirname, '../config', file), 'utf8');
  console.log(`\n▶  Running ${label}…`);
  try {
    await conn.query(sql);
    console.log(`✅  ${label} — done`);
  } catch (e) {
    // Ignore "already exists" errors during re-runs
    if (e.code === 'ER_TABLE_EXISTS_ERROR' || e.code === 'ER_DUP_ENTRY') {
      console.log(`ℹ️   ${label} — already applied, skipping`);
    } else {
      console.warn(`⚠️   ${label} warning: ${e.message}`);
    }
  }
}

async function main() {
  console.log('\n🚀  POS System Setup');
  console.log('════════════════════════════════════');

  let conn;
  try {
    conn = await mysql.createConnection(config);
    console.log(`✅  Connected to MySQL at ${config.host}`);

    await runSQL(conn, 'schema.sql',            'Base schema + seed data');
    await runSQL(conn, 'payment_migration.sql',  'Paystack payment migration');

    console.log('\n════════════════════════════════════');
    console.log('✅  Setup complete!\n');
    console.log('Next steps:');
    console.log('  1. Edit backend/.env with your DB + Paystack keys');
    console.log('  2. Run: npm start');
    console.log('  3. Open: http://localhost:3000');
    console.log('  4. Login: admin / Admin@123\n');
  } catch (err) {
    console.error('\n❌  Setup failed:', err.message);
    console.error('\nMake sure:');
    console.error('  - MySQL is running');
    console.error('  - DB_HOST, DB_USER, DB_PASSWORD are set in backend/.env');
    process.exit(1);
  } finally {
    if (conn) await conn.end();
  }
}

main();
