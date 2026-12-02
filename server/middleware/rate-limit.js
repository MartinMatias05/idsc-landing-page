'use strict';

function createRateLimit({ limit, windowMs, maxKeys = 4096 }) {
  const entries = new Map();
  let nextSweep = 0;
  return {
    consume(key) {
      const now = Date.now();
      if (now >= nextSweep) {
        for (const [id, entry] of entries) {
          if (entry.expires <= now) entries.delete(id);
        }
        nextSweep = now + windowMs;
      }
      let entry = entries.get(key);
      if (!entry || entry.expires <= now) {
        if (!entry && entries.size >= maxKeys) {
          return Math.max(1, Math.ceil((nextSweep - now) / 1000));
        }
        entry = { count: 0, expires: now + windowMs };
        entries.set(key, entry);
      }
      if (entry.count >= limit) return Math.ceil((entry.expires - now) / 1000);
      entry.count++;
      return 0;
    },
    reset(key) { entries.delete(key); },
  };
}

module.exports = { createRateLimit };
