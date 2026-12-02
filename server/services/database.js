'use strict';
const crypto = require('node:crypto');
const admin = require('./admin-state.service');
const visits = require('./visit.service');
let pool;
const enabled = () => Boolean(process.env.DATABASE_URL?.trim());
function connection() {
  if (!enabled()) throw new Error('DATABASE_URL is required');
  if (!pool) {
    const { Pool } = require('pg');
    const url = new URL(process.env.DATABASE_URL.trim());
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('DATABASE_URL must be PostgreSQL');
    // Only Render's private-network short hostnames may use non-TLS connections.
    const privateRender = /^dpg-[a-z0-9-]+$/i.test(url.hostname) && process.env.RENDER === 'true';
    for (const key of ['sslmode','sslcert','sslkey','sslrootcert','ssl']) url.searchParams.delete(key);
    pool = new Pool({ connectionString: url.toString(), ssl: privateRender ? false : { rejectUnauthorized: true }, max: 5, connectionTimeoutMillis: 10000, statement_timeout: 15000, idleTimeoutMillis: 30000 });
    pool.on('error', error => console.error('PostgreSQL idle connection error:', error.code || error.name));
  }
  return pool;
}
async function transaction(fn) {
  const client = await connection().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { client.release(); }
}
async function initialize() {
  if (!enabled()) return;
  return transaction(async client => {
    await client.query('SELECT pg_advisory_xact_lock(183451902)');
    await client.query(`CREATE TABLE IF NOT EXISTS idsc_content (id smallint PRIMARY KEY CHECK (id = 1), content jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
      CREATE TABLE IF NOT EXISTS idsc_visitors (id smallint PRIMARY KEY CHECK (id = 1), count bigint NOT NULL CHECK (count BETWEEN 0 AND 9007199254740991));
      CREATE TABLE IF NOT EXISTS idsc_admin_sessions (token_hash text PRIMARY KEY, expires_at timestamptz NOT NULL);
      CREATE INDEX IF NOT EXISTS idsc_admin_sessions_expiry ON idsc_admin_sessions(expires_at);`);
    const existingContent = await client.query('SELECT 1 FROM idsc_content WHERE id = 1');
    const existingVisitors = await client.query('SELECT 1 FROM idsc_visitors WHERE id = 1');
    // Migrate once: local files stay unchanged; never overwrite a persisted database row.
    if (!existingContent.rowCount) await client.query('INSERT INTO idsc_content (id, content) VALUES (1, $1::jsonb)', [JSON.stringify(admin.read())]);
    if (!existingVisitors.rowCount) await client.query('INSERT INTO idsc_visitors (id, count) VALUES (1, $1)', [visits.getVisitCount()]);
    await client.query('DELETE FROM idsc_admin_sessions WHERE expires_at <= now()');
    return { contentInitialized: !existingContent.rowCount, visitorsInitialized: !existingVisitors.rowCount };
  });
}
function contentRow(rows) {
  if (!rows.length || !Number.isSafeInteger(rows[0].content?.revision) || rows[0].content.revision < 0) throw new Error('Admin content row missing or invalid');
  return rows[0].content;
}
async function readState() {
  if (!enabled()) return admin.read();
  const { rows } = await connection().query('SELECT content FROM idsc_content WHERE id = 1');
  return contentRow(rows);
}
async function saveState(input) {
  if (!enabled()) return admin.save(input);
  return transaction(async client => {
    const { rows } = await client.query('SELECT content FROM idsc_content WHERE id = 1 FOR UPDATE');
    const next = admin.prepareSave(contentRow(rows), input);
    const result = await client.query('UPDATE idsc_content SET content = $1::jsonb, updated_at = now() WHERE id = 1 RETURNING content', [JSON.stringify(next)]);
    return contentRow(result.rows);
  });
}
function safeCount(value) { const n = Number(value); if (!Number.isSafeInteger(n) || n < 0) throw new Error('Invalid visitor count'); return n; }
async function getVisitCount() {
  if (!enabled()) return visits.getVisitCount();
  const { rows } = await connection().query('SELECT count FROM idsc_visitors WHERE id = 1');
  if (!rows.length) throw new Error('Visitor counter row missing');
  return safeCount(rows[0].count);
}
async function recordVisit() {
  if (!enabled()) return visits.recordVisit();
  const { rows } = await connection().query('UPDATE idsc_visitors SET count = count + 1 WHERE id = 1 AND count < 9007199254740991 RETURNING count');
  if (!rows.length) throw new Error('Visitor counter missing or limit reached');
  return { count: safeCount(rows[0].count) };
}
const hash = token => crypto.createHash('sha256').update(token).digest('hex');
async function createSession(token, expiration, previous, limit) {
  await transaction(async client => {
    await client.query('SELECT pg_advisory_xact_lock(183451903)');
    await client.query('DELETE FROM idsc_admin_sessions WHERE expires_at <= now()');
    if (previous) await client.query('DELETE FROM idsc_admin_sessions WHERE token_hash = $1', [hash(previous)]);
    await client.query('INSERT INTO idsc_admin_sessions(token_hash, expires_at) VALUES ($1, $2)', [hash(token), new Date(expiration)]);
    await client.query('DELETE FROM idsc_admin_sessions WHERE token_hash IN (SELECT token_hash FROM idsc_admin_sessions ORDER BY expires_at DESC, token_hash DESC OFFSET $1)', [limit]);
  });
}
async function hasSession(token) {
  const { rowCount } = await connection().query('SELECT 1 FROM idsc_admin_sessions WHERE token_hash = $1 AND expires_at > now()', [hash(token)]);
  return rowCount === 1;
}
async function deleteSession(token) { await connection().query('DELETE FROM idsc_admin_sessions WHERE token_hash = $1', [hash(token)]); }
async function check() { if (enabled()) await connection().query('SELECT 1'); }
async function close() { if (pool) { await pool.end(); pool = undefined; } }
module.exports = { enabled, initialize, readState, saveState, getVisitCount, recordVisit, createSession, hasSession, deleteSession, check, close };
