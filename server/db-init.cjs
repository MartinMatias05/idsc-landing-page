'use strict';
const path = require('node:path');
try { process.loadEnvFile(path.join(__dirname,'.env')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const database = require('./services/database');
(async () => {
  try {
    if (!database.enabled()) {
      console.error('Set MONGODB_URI in server/.env or the process environment.');
      process.exitCode = 1;
      return;
    }
    const result = await database.initialize();
    await database.check();
    console.log('MongoDB reachable. Content:', result.contentInitialized ? 'initialized from local storage/defaults' : 'existing content preserved');
    console.log('Visitor count:', result.visitorsInitialized ? 'initialized from local storage/defaults' : 'existing count preserved');
    console.log('Persisted visitors:', await database.getVisitCount());
  } catch (error) { console.error('Database initialization failed:', error.code || error.name); process.exitCode = 1; }
  finally { await database.close(); }
})();
