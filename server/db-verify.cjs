'use strict';
// Run locally with the External Database URL. Tests a disposable schema only.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
try { process.loadEnvFile(path.join(__dirname, '.env')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
async function main() {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw Error('Configure DATABASE_URL in server/.env first');
  const url = new URL(raw);
  if (!['postgresql:', 'postgres:'].includes(url.protocol) || !url.hostname.endsWith('.render.com')) throw Error('Use the Render External Database URL for this local verification.');
  for (const key of ['sslmode','sslcert','sslkey','sslrootcert','ssl','options']) url.searchParams.delete(key);
  const { Client } = require('pg');
  const client = new Client({ connectionString: url.toString(), ssl: { rejectUnauthorized: true }, connectionTimeoutMillis: 10000 });
  const schema = 'idsc_check_' + crypto.randomBytes(8).toString('hex');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'idsc-db-check-'));
  let created = false;
  let database;
  try {
    await client.connect();
    await client.query(`CREATE SCHEMA ${schema}`);
    created = true;
    url.searchParams.set('options', '-c search_path=' + schema);
    process.env.DATABASE_URL = url.toString();
    process.env.IDSC_ADMIN_STORE = path.join(folder, 'admin.json');
    process.env.VISITS_STORE_PATH = path.join(folder, 'visits.json');
    fs.writeFileSync(process.env.VISITS_STORE_PATH, JSON.stringify({version:1,count:7}));
    database = require('./services/database');
    assert.deepEqual(await database.initialize(), { contentInitialized: true, visitorsInitialized: true });
    assert.equal(await database.getVisitCount(), 7);
    const initial = await database.readState();
    const saved = await database.saveState({...initial, pages:{'About IDSC':{description:'Disposable verification'}}});
    assert.equal(saved.revision, initial.revision + 1);
    await assert.rejects(database.saveState(initial), error => error.status === 409);
    const results = await Promise.all(Array.from({length:10}, () => database.recordVisit()));
    assert.deepEqual(results.map(x=>x.count).sort((a,b)=>a-b), [8,9,10,11,12,13,14,15,16,17]);
    const first = crypto.randomBytes(32).toString('hex');
    const second = crypto.randomBytes(32).toString('hex');
    await database.createSession(first, Date.now()+60000, undefined, 256);
    await database.createSession(second, Date.now()+60000, first, 256);
    assert.equal(await database.hasSession(first), false);
    await database.close();
    assert.deepEqual(await database.initialize(), { contentInitialized: false, visitorsInitialized: false });
    assert.equal(await database.getVisitCount(), 17);
    assert.equal((await database.readState()).pages['About IDSC'].description, 'Disposable verification');
    assert.equal(await database.hasSession(second), true);
    const hashes = await client.query(`SELECT token_hash FROM ${schema}.idsc_admin_sessions`);
    assert.deepEqual(hashes.rows.map(x=>x.token_hash), [crypto.createHash('sha256').update(second).digest('hex')]);
    await database.deleteSession(second);
    assert.equal(await database.hasSession(second), false);
    console.log('PASS: PostgreSQL initialization, migration, revisions, concurrent visits, hashed session persistence and revocation.');
  } finally {
    try { if (database) await database.close(); }
    finally {
      try { if (created) await client.query(`DROP SCHEMA ${schema} CASCADE`); }
      finally { await client.end(); fs.rmSync(folder, {recursive:true,force:true}); }
    }
  }
}
main().catch(error => { console.error('Database verification failed:', error.code || error.message); process.exitCode = 1; });
