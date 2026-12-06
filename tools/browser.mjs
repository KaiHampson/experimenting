// Shared headless-browser helper for the export and screenshot tools.
// Pages load three.js from the jsDelivr CDN (pinned). If ./.cache/three exists (an unpacked `npm pack three@0.160.0`),
// those requests are served from it instead — useful on machines where the CDN is blocked.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Playwright is resolved CommonJS-style so a globally installed copy (NODE_PATH) works too.
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/';
const LOCAL_THREE = path.join(ROOT, '.cache', 'three');

export async function openBrowser() {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  return browser;
}

export async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1280, height: 900 }, deviceScaleFactor: opts.dpr || 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  if (fs.existsSync(LOCAL_THREE)) {
    await page.route(CDN + '**', (route) => {
      const rel = route.request().url().slice(CDN.length).split('?')[0];
      const file = path.join(LOCAL_THREE, rel);
      if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not cached: ' + rel });
      route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(file), headers: { 'access-control-allow-origin': '*' } });
    });
  }
  page.errors = errors;
  return page;
}

export const fileUrl = (rel) => pathToFileURL(path.join(ROOT, rel)).href;
