'use strict';

// Run against a test MongoDB deployment with permission to create and drop a disposable database.
const assert = require('node:assert/strict');
const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { MongoClient } = require('mongodb');

async function main() {
  const uri = process.env.MONGODB_VERIFY_URI?.trim();
  if (!uri) {
    console.error('Set MONGODB_VERIFY_URI to a MongoDB connection for a disposable test database.');
    process.exitCode = 1;
    return;
  }
  const name = 'idsc_verify_' + randomBytes(8).toString('hex');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'idsc-mongo-check-'));
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = name;
  process.env.IDSC_ADMIN_STORE = path.join(folder, 'admin.json');
  process.env.VISITS_STORE_PATH = path.join(folder, 'visits.json');
  fs.writeFileSync(process.env.VISITS_STORE_PATH, JSON.stringify({ version: 1, count: 7 }));

  const database = require('./services/database');
  const inspect = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  const testDb = inspect.db(name);
  try {
    await database.check();
    const initialization = await Promise.all([database.initialize(), database.initialize()]);
    assert.equal(initialization.filter(result => result.contentInitialized).length, 1);
    assert.equal(initialization.filter(result => result.visitorsInitialized).length, 1);
    assert.equal(await database.getVisitCount(), 7);

    const initial = await database.readState();
    const edits = await Promise.allSettled(['First edit', 'Second edit'].map(description =>
      database.saveState({ ...initial, pages: { 'About IDSC': { description } } }),
    ));
    const saved = edits.find(result => result.status === 'fulfilled')?.value;
    assert.equal(edits.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(edits.find(result => result.status === 'rejected')?.reason.status, 409);
    assert.equal(saved.revision, initial.revision + 1);

    const image = 'data:image/png;base64,' + 'A'.repeat(1_700_000);
    const oversizedPosts = Array.from({ length: 8 }, (_, index) => ({
      id: 'oversized-' + index,
      kind: 'news',
      date: '2026-01-01',
      status: 'Draft',
      title: 'Disposable verification',
      description: '',
      url: '',
      image,
    }));
    await assert.rejects(database.saveState({ ...saved, posts: oversizedPosts }), { status: 413 });
    assert.equal((await database.readState()).revision, saved.revision);

    const results = await Promise.all(Array.from({ length: 10 }, () => database.recordVisit()));
    assert.deepEqual(results.map(result => result.count).sort((a, b) => a - b), [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);

    const [expired, oldest, first, second, latest] = Array.from({ length: 5 }, () => randomBytes(32).toString('hex'));
    const expires = Date.now() + 60_000;
    await database.createSession(expired, Date.now() - 1000, undefined, 2);
    assert.equal(await database.hasSession(expired), false);
    await database.createSession(oldest, expires, undefined, 2);
    await database.createSession(first, expires, undefined, 2);
    await database.createSession(second, expires, first, 2);
    assert.equal(await database.hasSession(first), false);
    await database.createSession(latest, expires, undefined, 2);
    assert.equal(await database.hasSession(oldest), false);

    const documents = testDb.collection('landing');
    const stored = await documents.findOne({ _id: 'sessions' });
    assert.deepEqual(stored.entries.map(entry => entry.tokenHash), [second, latest].map(token =>
      createHash('sha256').update(token).digest('hex'),
    ));
    await database.close();
    assert.deepEqual(await database.initialize(), { contentInitialized: false, visitorsInitialized: false });
    assert.deepEqual(await database.readState(), saved);
    assert.equal(await database.getVisitCount(), 17);
    assert.equal(await database.hasSession(latest), true);
    await database.deleteSession(latest);
    assert.equal(await database.hasSession(latest), false);
    assert.equal(await documents.countDocuments(), 3);
    console.log('PASS: MongoDB initialization, concurrent saves and visits, content limit, session cap, persistence and revocation.');
  } finally {
    try {
      await database.close();
      await testDb.dropDatabase();
    } finally {
      await inspect.close();
      fs.rmSync(folder, { recursive: true, force: true });
    }
  }
}

main().catch(error => {
  console.error('Database verification failed:', error.code || error.name);
  process.exitCode = 1;
});
