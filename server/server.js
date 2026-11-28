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

createApp({ frontendUrl: FRONTEND_URL }).listen(PORT, () => {
  console.log(`Landing Page API  http://localhost:${PORT}/api/v1`);
  console.log(`Swagger UI        http://localhost:${PORT}/docs`);
});
