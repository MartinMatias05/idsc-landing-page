'use strict';

// Resolve the server configuration independently of the working directory.
const path = require('node:path');
try {
  process.loadEnvFile(path.join(__dirname, '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
  try { process.loadEnvFile(); }
  catch (fallbackError) { if (fallbackError.code !== 'ENOENT') throw fallbackError; }
}

const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 3001;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const trustedProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (!Number.isSafeInteger(trustedProxyHops) || trustedProxyHops < 0) {
  throw new Error('TRUST_PROXY_HOPS must be a non-negative integer.');
}

const database = require('./services/database');
async function start() {
  if (process.env.NODE_ENV === 'production' && !database.enabled()) throw new Error('MONGODB_URI is required in production');
  await database.initialize();
  const server = createApp({ frontendUrl: FRONTEND_URL, trustedProxyHops }).listen(PORT, '0.0.0.0', () => {
    console.log(`Landing Page API  http://localhost:${PORT}/api/v1`);
    console.log(`Swagger UI        http://localhost:${PORT}/docs`);
  });
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => {
    server.close(async () => { await database.close(); process.exit(0); });
  });
}
start().catch(async error => {
  console.error('Server startup failed:', database.enabled() ? error.code || error.name : error.message);
  await database.close();
  process.exitCode = 1;
});
