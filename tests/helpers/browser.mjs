// Finds a local Playwright and Chromium for the phone layout tests.
// The phone tests skip when no browser is available. To run them on another
// machine, set MANNA_PLAYWRIGHT to a playwright-core index.mjs (or install
// playwright-core in this folder) and MANNA_CHROME to a Chromium binary.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const HOME = os.homedir();
const isFile = (p) => { try { return !!p && fs.statSync(p).isFile(); } catch { return false; } };

function playwrightCandidates() {
  return [
    process.env.MANNA_PLAYWRIGHT,
    path.join(ROOT, 'node_modules/playwright-core/index.mjs'),
    path.join(ROOT, 'node_modules/playwright/index.mjs'),
    path.join(HOME, 'claude-work/manna-ads/node_modules/playwright-core/index.mjs'),
    '/tmp/hhtools/node_modules/playwright-core/index.mjs',
  ].filter(Boolean);
}

function chromeCandidates() {
  const out = [];
  if (process.env.MANNA_CHROME) out.push(process.env.MANNA_CHROME);
  // The headless shell that ships with remotion (used by the sister project).
  const rem = path.join(HOME, 'claude-work/manna-ads/node_modules/.remotion/chrome-headless-shell');
  try {
    for (const ver of fs.readdirSync(rem)) {
      for (const arch of ['mac-arm64', 'mac-x64', 'linux64']) {
        out.push(path.join(rem, ver, arch, `chrome-headless-shell-${arch}`, arch.startsWith('mac') ? 'chrome-headless-shell' : 'chrome-headless-shell'));
      }
    }
  } catch {}
  // Playwright's own browser cache, where the folder layout is predictable.
  for (const base of [path.join(HOME, 'Library/Caches/ms-playwright'), path.join(HOME, '.cache/ms-playwright')]) {
    try {
      for (const dir of fs.readdirSync(base)) {
        if (/^chromium/.test(dir)) {
          for (const sub of ['chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-linux/chrome', 'chrome-linux/headless_shell']) {
            out.push(path.join(base, dir, sub));
          }
        }
      }
    } catch {}
  }
  return [...new Set(out)].filter(isFile);
}

export async function openBrowser() {
  let chromium = null;
  for (const cand of playwrightCandidates()) {
    if (!isFile(cand)) continue;
    try {
      const mod = await import(pathToFileURL(cand).href);
      chromium = mod.chromium || (mod.default && mod.default.chromium);
      if (chromium) break;
    } catch {}
  }
  if (!chromium) {
    for (const name of ['playwright-core', 'playwright']) {
      try {
        const mod = await import(name);
        chromium = mod.chromium || (mod.default && mod.default.chromium);
        if (chromium) break;
      } catch {}
    }
  }
  if (!chromium) return null;
  const args = ['--no-sandbox'];
  for (const executablePath of chromeCandidates()) {
    try { return { chromium, browser: await chromium.launch({ executablePath, headless: true, args }) }; } catch {}
  }
  for (const opts of [{ headless: true, args }, { headless: true, channel: 'chrome' }, { headless: true, channel: 'chromium' }]) {
    try { return { chromium, browser: await chromium.launch(opts) }; } catch {}
  }
  return null;
}
