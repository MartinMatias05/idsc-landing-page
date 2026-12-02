'use strict';
const path = require('node:path');
try { process.loadEnvFile(path.join(__dirname,'.env')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const database = require('./services/database');
(async () => {
  try {
    if (!database.enabled()) throw new Error('Set DATABASE_URL in server/.env or the process environment');
    const result = await database.initialize();
    await database.check();
    console.log('PostgreSQL reachable. Content:', result.contentInitialized ? 'initialized from local storage/defaults' : 'existing row preserved');
    console.log('Visitor count:', result.visitorsInitialized ? 'initialized from local storage/defaults' : 'existing row preserved');
    console.log('Persisted visitors:', await database.getVisitCount());
  } catch (error) { console.error('Database initialization failed:', error.code || error.message); process.exitCode = 1; }
  finally { await database.close(); }
})();
