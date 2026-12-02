'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'idsc-admin-http-'));
process.env.IDSC_ADMIN_STORE = path.join(dir, 'admin.json');
const email = 'notification-test@example.invalid';
const password = 'local-test-password-not-real';
const salt = crypto.randomBytes(24).toString('hex');
process.env.IDSC_ADMIN_EMAIL = email;
process.env.IDSC_ADMIN_PASSWORD_SCRYPT = salt + ':' + crypto.scryptSync(password, salt, 64).toString('hex');

const { createApp } = require('../app');
const frontend = 'https://www.example.invalid';
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

async function start(t) {
  const server = createApp({ frontendUrl: frontend }).listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  const root = 'http://127.0.0.1:' + server.address().port;
  function request(route, { method, cookie, body, origin = frontend } = {}) {
    return fetch(root + '/api/admin' + route, {
      method,
      headers: { Origin: origin, ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) },
      body: body && JSON.stringify(body),
    });
  }
  async function login(oldCookie) {
    const response = await request('/login', { method: 'POST', cookie: oldCookie, body: { email, password } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { expiresIn: 28800 });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
    const cookie = response.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /Secure/i);
    assert.match(cookie, /SameSite=Lax/i);
    assert.match(cookie, /Path=\/api\/admin/i);
    return cookie.split(';', 1)[0];
  }
  return { root, request, login };
}

test('admin session is cookie-only, origin-restricted, rotated, and revoked on logout', async t => {
  const { request, login } = await start(t);
  assert.equal((await request('/notifications')).status, 401);
  assert.equal((await request('/state', { method: 'PUT', body: {} })).status, 401);
  const original = await login();
  const rotated = await login(original);
  assert.equal((await request('/session', { cookie: original })).status, 401);
  assert.equal((await request('/session', { cookie: rotated })).status, 200);
  const rejected = await request('/logout', { method: 'POST', cookie: rotated, origin: 'https://untrusted.example.invalid' });
  assert.equal(rejected.status, 403);
  assert.equal(rejected.headers.get('access-control-allow-origin'), null);
  assert.equal((await request('/session', { cookie: rotated })).status, 200);
  assert.equal((await request('/logout', { method: 'POST', cookie: rotated })).status, 204);
  assert.equal((await request('/session', { cookie: rotated })).status, 401);
});

test('stale and invalid content is rejected while valid edits and history stay intact', async t => {
  const { root, request, login } = await start(t);
  const cookie = await login();
  const initial = await (await request('/state', { cookie })).json();
  const save = body => request('/state', { method: 'PUT', cookie, body });
  assert.equal((await save({ pages: {} })).status, 400);
  assert.equal((await save({ ...initial, posts: [{ ...initial.posts[0], date: '2026-02-30' }] })).status, 400);
  assert.equal((await save({ ...initial, pages: { 'About IDSC': { image: 'data:application/pdf;base64,AAAA' } } })).status, 400);
  assert.equal((await save({ ...initial, ctaEdit: {
    callToAction: { actions: [{ label: 'Apply', href: 'https://other-school.example.invalid/' }] },
    support: {},
  } })).status, 400);
  assert.equal((await save({ ...initial, tuitionOverrides: { rows: {}, miscellaneous: { Registration: -1 } } })).status, 400);
  const updated = await save({
    ...initial,
    pages: { 'About IDSC': { description: 'First saved edit', internalNote: 'discard unknown fields' } },
    history: [{ id: 'event-1', type: 'Edited description', target: 'About IDSC', when: 'untrusted date' }],
  });
  assert.equal(updated.status, 200);
  const persisted = await updated.json();
  assert.equal(persisted.revision, initial.revision + 1);
  assert.equal((await save({ ...initial, pages: { 'IDSC Hymn': { description: 'Stale edit' } } })).status, 409);

  const repaired = await save({
    ...persisted,
    pages: { ...persisted.pages, 'IDSC Hymn': { description: 'Fresh edit' } },
    history: [{ ...persisted.history[0], type: 'Attempt to rewrite history' }],
    tuitionOverrides: {
      rows: { 'Example Program::2': { year: 5, units: 20, tuition: 100, miscellaneous: 20, laboratory: 10, research: 3, total: 500 } },
      miscellaneous: {},
    },
  });
  assert.equal(repaired.status, 200);
  const content = await (await fetch(root + '/api/public/content')).json();
  assert.deepEqual(content.pages, { 'About IDSC': { description: 'First saved edit' }, 'IDSC Hymn': { description: 'Fresh edit' } });
  const row = content.tuitionOverrides.rows['Example Program::2'];
  assert.deepEqual([row.year, row.total], [2, 133]);
  const notifications = await (await request('/notifications?search=about', { cookie })).json();
  assert.equal(notifications.total, 1);
  assert.equal(notifications.items[0].type, 'Edited description');
  assert.ok(Number.isFinite(Date.parse(notifications.items[0].when)));
});

test('login rejects malformed and oversized requests and limits repeated attempts', async t => {
  const { root, request } = await start(t);
  const malformed = await fetch(root + '/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"password":',
  });
  assert.equal(malformed.status, 400);
  const oversized = await request('/login', { method: 'POST', body: { email, password: 'a'.repeat(9_000) } });
  assert.equal(oversized.status, 413);
  for (let attempt = 0; attempt < 6; attempt++) {
    assert.equal((await request('/login', { method: 'POST', body: { email, password: 'incorrect password' } })).status, 401);
  }
  const limited = await request('/login', { method: 'POST', body: { email, password } });
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
});
