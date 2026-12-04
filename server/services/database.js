'use strict';

const { createHash } = require('node:crypto');
const { BSON, MongoClient } = require('mongodb');
const { ProblemError } = require('../errors');
const admin = require('./admin-state.service');
const visits = require('./visit.service');

const COLLECTION = 'landing';
const CONTENT_LIMIT = 12 * 1024 * 1024;
let client;

const uri = () => process.env.MONGODB_URI?.trim();
const enabled = () => Boolean(uri());

function connection() {
  if (!client) {
    const address = uri();
    if (!address) throw new Error('MONGODB_URI is required');
    const production = process.env.NODE_ENV === 'production';
    client = new MongoClient(address, {
      appName: 'idsc-landing-api',
      maxPoolSize: 5,
      maxIdleTimeMS: 30000,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 10000,
      ...(production && { tls: true, tlsInsecure: false }),
    });
  }
  return client.db(process.env.MONGODB_DB?.trim() || 'idsc_landing');
}

const collection = () => connection().collection(COLLECTION);

function assertContentFits(document) {
  if (BSON.calculateObjectSize(document) > CONTENT_LIMIT) {
    throw new ProblemError(413, 'Website content exceeds 12 MiB. Replace large uploaded images with image links and save again.');
  }
}

async function seed(key, prepare) {
  const documents = collection();
  if (await documents.findOne({ _id: key }, { projection: { _id: 1 } })) return false;
  const fields = prepare();
  const result = await documents.updateOne({ _id: key }, { $setOnInsert: fields }, { upsert: true });
  return result.upsertedCount === 1;
}

async function initialize() {
  if (!enabled()) return;
  const contentInitialized = await seed('content', () => {
    const fields = { content: admin.read() };
    assertContentFits({ _id: 'content', ...fields });
    return fields;
  });
  const visitorsInitialized = await seed('visits', () => ({ count: visits.getVisitCount() }));
  await seed('sessions', () => ({ entries: [] }));
  return { contentInitialized, visitorsInitialized };
}

async function readState() {
  if (!enabled()) return admin.read();
  const document = await collection().findOne({ _id: 'content' });
  const content = document?.content;
  if (!Number.isSafeInteger(content?.revision) || content.revision < 0) {
    throw new Error('Admin content document is missing or invalid');
  }
  return content;
}

async function saveState(input) {
  if (!enabled()) return admin.save(input);
  const current = await readState();
  const next = admin.prepareSave(current, input);
  const document = { _id: 'content', content: next, updatedAt: new Date() };
  assertContentFits(document);

  const result = await collection().replaceOne({ _id: 'content', 'content.revision': current.revision }, document);
  if (!result.matchedCount) throw admin.revisionConflict();
  return next;
}

function visitCount(document) {
  const count = document?.count;
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Visitor counter is missing or invalid');
  return count;
}

async function getVisitCount() {
  if (!enabled()) return visits.getVisitCount();
  return visitCount(await collection().findOne({ _id: 'visits' }, { projection: { count: 1 } }));
}

async function recordVisit() {
  if (!enabled()) return visits.recordVisit();
  const updated = await collection().findOneAndUpdate(
    { _id: 'visits', count: { $gte: 0, $lt: Number.MAX_SAFE_INTEGER } },
    { $inc: { count: 1 } },
    { returnDocument: 'after', projection: { count: 1 } },
  );
  return { count: visitCount(updated) };
}

const hash = token => createHash('sha256').update(token).digest('hex');

async function createSession(token, expiration, previous, limit) {
  const entry = { tokenHash: hash(token), expiresAt: new Date(expiration) };
  const previousHash = previous ? hash(previous) : null;

  // Replace the previous token, prune expired entries and enforce the cap in one write.
  const result = await collection().updateOne({ _id: 'sessions' }, [{
    $set: {
      entries: {
        $slice: [{
          $concatArrays: [{
            $filter: {
              input: '$entries',
              as: 'entry',
              cond: { $and: [
                { $gt: ['$$entry.expiresAt', new Date()] },
                { $ne: ['$$entry.tokenHash', previousHash] },
              ] },
            },
          }, { $literal: [entry] }],
        }, -limit],
      },
    },
  }]);
  if (!result.matchedCount) throw new Error('Admin session storage is missing');
}

async function hasSession(token) {
  const document = await collection().findOne(
    { _id: 'sessions', entries: { $elemMatch: { tokenHash: hash(token), expiresAt: { $gt: new Date() } } } },
    { projection: { _id: 1 } },
  );
  return document !== null;
}

async function deleteSession(token) {
  await collection().updateOne({ _id: 'sessions' }, { $pull: { entries: { tokenHash: hash(token) } } });
}

async function check() {
  if (enabled()) await connection().command({ ping: 1 });
}

async function close() {
  const current = client;
  client = undefined;
  await current?.close();
}

module.exports = { enabled, initialize, readState, saveState, getVisitCount, recordVisit, createSession, hasSession, deleteSession, check, close };
