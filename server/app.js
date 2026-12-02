'use strict';

const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const yaml = require('js-yaml');

const routes = require('./routes');
const { createAdminRouter } = require('./routes/admin');
const database = require('./services/database');
const { notFoundHandler, errorHandler } = require('./middleware/problem');
const { createRateLimit } = require('./middleware/rate-limit');
const { ProblemError } = require('./errors');

const API_PREFIX = '/api/v1';
const OPENAPI_PATH = path.join(__dirname, 'openapi.yaml');

/**
 * Builds the Express app. Kept separate from server.js so tests can start it on any port.
 * @param {{ frontendUrl?: string, trustedProxyHops?: number }} [options]
 */
function createApp({ frontendUrl = 'http://localhost:5173', trustedProxyHops = 0 } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', trustedProxyHops);
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    next();
  });

  const frontend = new URL(frontendUrl);
  const allowedOrigins = [frontend.origin];
  if (frontend.hostname === 'localhost') {
    frontend.hostname = '127.0.0.1';
    allowedOrigins.push(frontend.origin);
  }
  const origin = allowedOrigins;
  const secureCookies = frontend.protocol === 'https:' || process.env.NODE_ENV === 'production';
  app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use('/api/admin',
    cors({ origin, credentials: true, methods: ['GET', 'POST', 'PUT', 'OPTIONS'], allowedHeaders: ['Content-Type'] }),
    createAdminRouter({ allowedOrigins, secureCookies }));
  app.use(cors({ origin, methods: ['GET', 'HEAD', 'POST', 'OPTIONS'], allowedHeaders: ['Content-Type', 'Accept'] }));
  const visits = createRateLimit({ limit: 120, windowMs: 60_000 });
  app.post(API_PREFIX + '/visits', (req, res, next) => {
    const retryAfter = visits.consume(req.ip);
    if (retryAfter) {
      res.set('Retry-After', String(retryAfter));
      return next(new ProblemError(429, 'Too many page views recorded from this address. Try again later.'));
    }
    next();
  });

  // Swagger UI renders the very same file that is the API contract.
  const openapiDocument = yaml.load(fs.readFileSync(OPENAPI_PATH, 'utf8'));
  app.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(openapiDocument, { customSiteTitle: 'IDSC Landing Page API' }),
  );

  app.get('/api/public/content', async (req,res,next) => {
    try { const state=await database.readState(); res.json({pages:state.pages,tuitionOverrides:state.tuitionOverrides,links:state.links}); } catch(error) {next(error)}
  });
  app.use(API_PREFIX, routes);
  app.use(API_PREFIX, notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp, API_PREFIX };
