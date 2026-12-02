'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raw = process.env.RENDER_API_ORIGIN;
if (!raw) throw new Error('Set RENDER_API_ORIGIN to the Render HTTPS service origin in Netlify.');
const url = new URL(raw);
if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('RENDER_API_ORIGIN must be an HTTPS origin, without a path.');
fs.writeFileSync(path.join(__dirname, '..', 'dist', '_redirects'), `/api/* ${url.origin}/api/:splat 200!\n/* /index.html 200\n`);
console.log('Netlify same-origin API proxy configured.');
