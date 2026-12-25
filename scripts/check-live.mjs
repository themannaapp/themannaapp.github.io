#!/usr/bin/env node
// Check that the live site serves the same release as this folder.
// Run after a deploy:  node scripts/check-live.mjs
// Or check another host: node scripts/check-live.mjs https://example.com
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = (process.argv[2] || 'https://themannaapp.vercel.app').replace(/\/$/, '');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const version = JSON.parse(read('version.json'));
let passed = 0;
const failed = [];

function check(name, ok, detail = '') {
  if (ok) passed++;
  else failed.push(name);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' - ' + detail : ''));
}

async function get(pathname) {
  const res = await fetch(base + pathname, { cache: 'no-store', headers: { 'cache-control': 'no-cache' } });
  const text = await res.text();
  return { res, text };
}

const staleBuild = (text) => [...new Set([...text.matchAll(/\?v=(\d+)/g)].map((m) => m[1]).filter((v) => v !== String(version.v)))];

try {
  const ver = await get('/version.json?cb=' + Date.now());
  let live = null;
  try { live = JSON.parse(ver.text); } catch {}
  check('version.json is live', ver.res.ok && !!live, live ? `v ${live.v}, ${live.name}` : 'HTTP ' + ver.res.status);
  check('live version matches this folder', !!live && live.v === version.v && live.name === version.name, `live ${live && live.v}, folder ${version.v}`);

  const idx = await get('/index.html');
  const appv = (idx.text.match(/\bAPPV='([^']*)'/) || [])[1];
  const appname = (idx.text.match(/\bAPPNAME='([^']*)'/) || [])[1];
  check('live app is the current build', idx.res.ok && appv === String(version.v) && appname === version.name, `APPV ${appv}, APPNAME ${appname}`);
  const badIdx = staleBuild(idx.text);
  check('live index links ask for the current build', badIdx.length === 0, badIdx.length ? 'stale ?v=' + badIdx.join(', ') : '');
  check('live index has the newest update note', idx.text.includes(`{v:${version.v},name:'${version.name}'`), `v:${version.v}`);

  const sw = await get('/sw.js');
  const cache = (sw.text.match(/const CACHE = '([^']+)'/) || [])[1];
  const folderCache = (read('sw.js').match(/const CACHE = '([^']+)'/) || [])[1];
  check('live service worker cache matches this folder', sw.res.ok && !!cache && cache === folderCache, `${cache} (folder ${folderCache})`);

  const man = await get('/manifest.webmanifest');
  const badMan = staleBuild(man.text);
  check('live manifest uses the current build', man.res.ok && badMan.length === 0, badMan.length ? 'stale ?v=' + badMan.join(', ') : '');

  const priv = await get('/privacy.html');
  const badPriv = staleBuild(priv.text);
  check('live privacy page uses the current build', priv.res.ok && badPriv.length === 0, badPriv.length ? 'stale ?v=' + badPriv.join(', ') : '');

  for (const asset of ['icons/manna-icon-192.png', 'icons/manna-icon-512.png', 'apple-touch-icon.png', 'favicon.svg', 'img/og-image.png']) {
    const res = await fetch(`${base}/${asset}?v=${version.v}`, { cache: 'no-store' });
    check('live asset ' + asset, res.ok, 'HTTP ' + res.status);
    try { if (res.body) await res.body.cancel(); } catch {}
  }
} catch (e) {
  failed.push('request failed');
  console.log('FAIL request failed - ' + e.message);
}

console.log(`\n${passed} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
