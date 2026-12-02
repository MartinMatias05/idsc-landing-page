'use strict';

const express = require('express');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { createRateLimit } = require('../middleware/rate-limit');
const database = require('../services/database');
const asyncRoute = handler => (req,res,next) => Promise.resolve().then(() => handler(req,res,next)).catch(next);

const scrypt = promisify(crypto.scrypt);
const COOKIE_NAME = 'idsc_admin_session';
const SESSION_TTL = 8 * 60 * 60 * 1000;
const MAX_SESSIONS = 256;
const loginBody = express.json({ limit: '8kb', inflate: false });
const contentBody = express.json({ limit: '12mb', inflate: false });

function createAdminRouter({ allowedOrigins, secureCookies }) {
  const router = express.Router();
  const sessions = new Map();
  const loginLimit = createRateLimit({ limit: 8, windowMs: 15 * 60 * 1000 });
  let activeChecks = 0;
  const cookieOptions = req => ({
    httpOnly: true,
    secure: secureCookies || req.secure,
    sameSite: 'lax',
    path: '/api/admin',
  });

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const origin = req.get('origin');
    if (origin && !allowedOrigins.includes(origin)) {
      return res.status(403).json({ detail: 'This website origin cannot access the Admin API.' });
    }
    next();
  });

  function sessionToken(req) {
    return (req.get('cookie') || '')
      .match(/(?:^|;\s*)idsc_admin_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  }

  const authorized = asyncRoute(async (req, res, next) => {
    const token = sessionToken(req);
    const valid = token && (database.enabled() ? await database.hasSession(token) : (sessions.get(token) || 0) > Date.now());
    if (!valid) {
      sessions.delete(token);
      res.clearCookie(COOKIE_NAME, cookieOptions(req));
      return res.status(401).json({ detail: 'Admin login required.' });
    }
    req.adminToken = token;
    next();
  });

  router.post('/login', (req, res, next) => {
    const retryAfter = loginLimit.consume(req.ip);
    if (retryAfter) {
      return res.set('Retry-After', String(retryAfter))
        .status(429).json({ detail: 'Too many login attempts. Try again later.' });
    }
    next();
  }, loginBody, async (req, res, next) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || !email.trim() || email.length > 254 ||
        typeof password !== 'string' || !password || password.length > 1024) {
      return res.status(400).json({ detail: 'Enter a valid email address and password.' });
    }
    const configuredEmail = process.env.IDSC_ADMIN_EMAIL?.trim();
    const hash = /^([^:]{1,128}):([a-f0-9]{128})$/i.exec(process.env.IDSC_ADMIN_PASSWORD_SCRYPT?.trim() || '');
    if (!configuredEmail || !hash) {
      return res.status(503).json({ detail: 'Admin credentials are not configured on the server.' });
    }
    if (activeChecks >= 4) {
      return res.set('Retry-After', '2').status(429).json({ detail: 'Login is busy. Try again shortly.' });
    }
    activeChecks++;
    try {
      const actual = await scrypt(password, hash[1], 64);
      const valid = crypto.timingSafeEqual(actual, Buffer.from(hash[2], 'hex')) &&
        email.trim().toLowerCase() === configuredEmail.toLowerCase();
      if (!valid) return res.status(401).json({ detail: 'Invalid admin credentials.' });

      loginLimit.reset(req.ip);
      const now = Date.now();
      const token = crypto.randomBytes(32).toString('hex');
      if (database.enabled()) {
        await database.createSession(token, now + SESSION_TTL, sessionToken(req), MAX_SESSIONS);
      } else {
        sessions.delete(sessionToken(req));
        for (const [old, expires] of sessions) if (expires <= now) sessions.delete(old);
        if (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value);
        sessions.set(token, now + SESSION_TTL);
      }
      res.cookie(COOKIE_NAME, token, { ...cookieOptions(req), maxAge: SESSION_TTL });
      return res.json({ expiresIn: SESSION_TTL / 1000 });
    } catch (error) {
      next(error);
    } finally {
      activeChecks--;
    }
  });

  router.get('/session', authorized, (req, res) => res.json({ authenticated: true }));
  router.post('/logout', authorized, asyncRoute(async (req, res) => {
    if (database.enabled()) await database.deleteSession(req.adminToken);
    else sessions.delete(req.adminToken);
    res.clearCookie(COOKIE_NAME, cookieOptions(req));
    res.status(204).end();
  }));
  router.get('/notifications', authorized, asyncRoute(async (req, res) => {
    const q = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase().slice(0, 120) : '';
    const items = (await database.readState()).history.filter(item =>
      String(item?.type || '').toLowerCase().includes(q) ||
      String(item?.target || '').toLowerCase().includes(q)
    ).slice(0, 100);
    res.json({ items, total: items.length });
  }));
  router.get('/state', authorized, asyncRoute(async (req, res) => res.json(await database.readState())));
  router.put('/state', authorized, contentBody, asyncRoute(async (req, res) => res.json(await database.saveState(req.body))));

  return router;
}

module.exports = { createAdminRouter };
