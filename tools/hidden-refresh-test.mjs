/* Controlled visibility changes exercise the same content scripts on both engines. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, firefox } from 'playwright';
import { kickIdleScripts } from './kick-content-scripts.mjs';
import { installWorkspaceStorage } from './workspace-benchmark-fixture.mjs';

const engine = process.env.KR_ENGINE === 'firefox' ? firefox : chromium;
const browser = await engine.launch({ headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(installWorkspaceStorage);
  const fixture = await readFile('tests/fixture.html', 'utf8');
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/__extension/'))
      return route.fulfill({ path: 'extension/' + url.pathname.split('/').pop() });
    if (route.request().isNavigationRequest())
      return route.fulfill({ contentType: 'text/html', body: fixture });
    return route.fulfill({ json: {} });
  });
  await page.goto('https://kick.com/aurora');
  const manifest = JSON.parse(await readFile('dist/chrome/manifest.json', 'utf8'));
  for (const file of kickIdleScripts(manifest)) await page.addScriptTag({ path: 'extension/' + file });
  await page.locator('#kr-root').waitFor({ state: 'attached' });
  await page.waitForTimeout(400);
  const counts = await page.evaluate(async () => {
    const nav = document.querySelector('nav');
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    let input;
    for (let i = 0; i < 4; i++) {
      input = document.createElement('input');
      input.type = 'search';
      input.dataset.probe = 'true';
      nav.append(input);
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    const registered = () => nav.querySelectorAll('input[data-probe][data-kr-native-search]').length;
    const hidden = registered();
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
    return { hidden, visible: registered() };
  });
  console.log(engine.name(), counts);
  assert.deepEqual(counts, { hidden: 0, visible: 4 });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
