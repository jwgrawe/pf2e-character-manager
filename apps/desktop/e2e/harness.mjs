/**
 * What the e2e drivers share: `vite preview` of the production build, Chromium through Playwright (the in-memory
 * storage adapter is the browser fallback), page errors collected, and screenshots kept under 300 KB.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

export const appDir = resolve(fileURLToPath(new URL('..', import.meta.url)));

async function waitFor(url, ms = 20000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${url} did not come up`);
}

/** Starts the preview server (unless BASE_URL names a running one) and a browser page. */
export async function launch({ port = 4173 } = {}) {
  const shots = process.env.SHOTS ?? resolve(appDir, '../../docs/screenshots');
  mkdirSync(shots, { recursive: true });

  let server;
  let base = process.env.BASE_URL;
  if (base === undefined) {
    base = `http://localhost:${port}/`;
    server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { cwd: appDir, stdio: 'ignore' });
    await waitFor(base);
  }

  // SHOT_SCALE=2 takes sharper screenshots for people to look at (the size limit then does not apply).
  const scale = Number(process.env.SHOT_SCALE ?? '1');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: scale });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
    if (message.text().startsWith('[pf2e-cm]')) console.log(message.text());
  });

  async function shot(name) {
    const path = join(shots, name);
    await page.screenshot({ path, type: 'png' });
    const kb = Math.round(statSync(path).size / 1024);
    console.log(`screenshot ${name}: ${kb} KB`);
    if (scale === 1 && kb > 300) throw new Error(`${name} is ${kb} KB (limit 300)`);
  }

  async function close() {
    await browser.close();
    server?.kill();
  }

  return { base, page, errors, shot, close };
}

/** Switches an open character to Build, Sheet, Play or Notes with the header's mode control, and waits for it. */
export async function switchMode(page, name) {
  const control = page.getByTestId('sheet-mode');
  await control.getByText(name, { exact: true }).click();
  await control.locator('label[data-active]', { hasText: name }).waitFor();
  // The highlight slides over in 200 ms; screenshots wait for it.
  await page.waitForTimeout(250);
}
