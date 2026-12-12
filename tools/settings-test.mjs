import assert from 'node:assert/strict';
import {mkdir, readFile} from 'node:fs/promises';
import playwright from 'playwright';
import {kickIdleScripts} from './kick-content-scripts.mjs';

const engine = process.env.KR_ENGINE || 'chromium';
const browser = await playwright[engine].launch({headless: true});
try {
  const page = await browser.newPage({viewport: {width: 1320, height: 850}, deviceScaleFactor: 1});
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await mkdir('artifacts', {recursive: true});
  await page.addInitScript(() => {
    const listeners = new Set();
    let data = {};
    window.browser = {
      runtime: {getURL: file => 'https://kick.com/__extension/' + file},
      storage: {
        local: {
          get: async () => structuredClone(data),
          set: async patch => {
            data = {...data, ...patch};
            for (const fn of listeners) fn({settings: {newValue: data.settings}}, 'local');
          }
        },
        onChanged: {addListener: fn => listeners.add(fn), removeListener: fn => listeners.delete(fn)}
      }
    };
  });
  await page.route('**/*', route => {
    const {pathname} = new URL(route.request().url());
    if (pathname.startsWith('/__extension/')) return route.fulfill({path: 'extension/' + pathname.split('/').pop()});
    if (pathname === '/') return route.fulfill({contentType: 'text/html',body:
      '<!doctype html><body style="background:#19191f"><aside id="sidebar-wrapper" style="inset:0 auto 0 0;width:260px;position:fixed"></aside><main></main></body>'});
    return route.fulfill({json: {}});
  });
  await page.goto('https://kick.com/');
  const manifest = JSON.parse(await readFile('dist/firefox/manifest.json', 'utf8'));
  for (const file of kickIdleScripts(manifest)) await page.addScriptTag({path: 'extension/' + file});
  const toolbar = page.locator('#kr-root .toolbar');
  await toolbar.waitFor();
  await page.waitForFunction(() => document.querySelector('#kr-root').shadowRoot.querySelector('link').sheet !== null);
  assert.equal(await toolbar.locator('button').count(), 1);
  await toolbar.screenshot({path: 'artifacts/' + engine + '-sidebar-new.png'});
  // Simulate an extension reload with the previous dialog rules still cached.
  await page.locator('#kr-root').evaluate(host => {
    const old = document.createElement('style');
    old.textContent = 'dialog {width:410px} .settings {padding:0 22px 16px} input[type=checkbox]:checked::after {left:15px}';
    host.shadowRoot.querySelector('link').after(old);
  });
  await toolbar.getByRole('button').click();
  const dialog = page.locator('#settings-dialog');
  assert.equal(await dialog.locator('.pref-logo').evaluate(el => el.clientWidth), 30);
  assert.equal(await dialog.locator('#accent svg').first().evaluate(el => el.clientWidth), 13);
  assert.equal(await dialog.locator('.settings').evaluate(el => getComputedStyle(el).paddingLeft), '0px');
  assert.equal(await dialog.locator('.pref-head').evaluate(el => getComputedStyle(el).display), 'flex');
  for (const name of ['Appearance', 'Chat', 'Privacy']) {
    await dialog.getByRole('tab', {name, exact: true}).click();
    await dialog.screenshot({path: 'artifacts/' + engine + '-settings-' + name + '.png'});
    assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth));
  }
  await dialog.getByRole('tab', {name: 'Privacy'}).press('ArrowLeft');
  await dialog.locator('#performance').check();
  await dialog.locator('#textOnly').check();
  assert.equal(await dialog.locator('#chatClips').isDisabled(), true);
  await dialog.getByRole('button', {name: 'Reset'}).click();
  assert.equal(await dialog.locator('#performance').isChecked(), false);
  assert.equal(await dialog.locator('#chatClips').isDisabled(), false);
  await page.setViewportSize({width: 320, height: 480});
  await dialog.getByRole('tab', {name:'Appearance'}).click();
  assert.ok(await dialog.evaluate(node => node.getBoundingClientRect().width <= innerWidth &&
    node.querySelector('.pref-body').scrollWidth <= node.querySelector('.pref-body').clientWidth));
  await page.setViewportSize({width:392, height:566});
  await page.goto('https://kick.com/__extension/popup.html');
  await page.locator('#enabled').waitFor();
  assert.equal(await page.locator('.pref-logo').evaluate(el => el.clientWidth), 30);
  await page.screenshot({path: 'artifacts/' + engine + '-popup-new.png'});
  await page.getByRole('radio', {name: 'Ice blue'}).check();
  await page.waitForFunction(async () => (await window.browser.storage.local.get()).settings?.accent === 'blue');
  assert.deepEqual(errors, []);
  console.log(engine + ': single sidebar entry, responsive settings, keyboard tabs, defaults, dependencies and popup sync passed');
} finally {
  await browser.close();
}
