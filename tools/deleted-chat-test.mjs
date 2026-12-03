import {chromium, firefox} from 'playwright';
import assert from 'node:assert/strict';

const engine = process.env.KR_ENGINE === 'firefox' ? firefox : chromium;
const browser = await engine.launch({headless: true});
try {
  const page = await browser.newPage();
  const row = (index, content, classes = 'font-normal') => `
    <div data-index="${index}">
      <div class="group/message">
        <div class="w-full">
          <div class="inline-flex"><span>10:30</span><div class="inline-flex"><button data-prevent-expand>viewer</button></div><span>: </span></div>
          <span class="leading-[1.55] ${classes}">${content}</span>
        </div>
      </div>
    </div>`;
  const notice = '<span class="font-semibold">Deleted by a moderator</span>';
  await page.setContent(`
    <html data-kr-enabled="true"><body><div id="chatroom-messages">
      ${row(0, 'Hello <a href="https://example.com">example.com</a> <span data-emote-name="Wave"><img alt="Wave"></span>')}
      ${row(1, notice, 'text-neutral')}
      ${row(2, 'Deleted by a moderator')}
      ${row(3, 'A timed out message')}
      ${row(4, 'Text from a previous row')}
    </div></body></html>`);
  for (const file of ['dom.js', 'deleted-chat.js']) await page.addScriptTag({path: 'extension/' + file});
  await page.addStyleTag({path: 'extension/theme.css'});
  await page.evaluate(() => {
    window.deletedChat = KickRefinedDeletedChat.create({enabled: true});
    window.replaceBody = (index, label) => {
      const body = document.querySelector(`[data-index="${index}"] span[class~="leading-[1.55]"]`);
      body.classList.replace('font-normal', 'text-neutral');
      const status = document.createElement('span');
      status.className = 'font-semibold';
      status.textContent = label;
      body.replaceChildren(status);
    };
  });

  const restored = page.locator('[data-kr-deleted-chat]');
  assert.equal(await restored.count(), 0, 'an existing notice and matching user-authored text are unchanged');
  // Text nodes may be updated in place. A virtual list can shift the index of
  // the same keyed row at the same time as a moderation update.
  await page.evaluate(() => {
    document.querySelector('[data-index="0"] .font-normal').firstChild.data = 'Updated ';
  });
  await page.evaluate(() => {
    document.querySelector('[data-index="0"]').dataset.index = '6';
    replaceBody(6, 'Deleted by a moderator');
    replaceBody(3, '(Timed out)');
    document.querySelector('[data-index="4"] button').textContent = 'someone else';
    replaceBody(4, 'Deleted by a moderator');
  });
  await restored.waitFor();
  assert.equal(await restored.count(), 1, 'only the matching moderated message is displayed');
  assert.equal(await restored.textContent(), 'Updated example.com Wave');
  assert.equal(await restored.evaluate(node => getComputedStyle(node).color), 'rgb(255, 147, 158)');
  assert.equal(await restored.getAttribute('title'), 'Deleted by a moderator');
  assert.equal(await restored.locator('a,img').count(), 0, 'restored content is plain text');
  const originalNotice = page.locator('[data-index="6"] .font-semibold');
  assert.equal(await originalNotice.evaluate(node => getComputedStyle(node).clipPath), 'inset(50%)');
  assert.equal(await originalNotice.textContent(), 'Deleted by a moderator');

  await page.evaluate(() => deletedChat.setEnabled(false));
  assert.equal(await restored.count(), 0);
  assert.equal(await originalNotice.evaluate(node => getComputedStyle(node).clipPath), 'none');
  await page.evaluate(() => deletedChat.setEnabled(true));
  assert.equal(await restored.count(), 0, 'reenabling starts with the currently rendered messages');
  await page.evaluate(() => replaceBody(2, 'Deleted by a moderator'));
  await restored.waitFor();
  assert.equal(await restored.textContent(), 'Deleted by a moderator', 'a matching user-authored message was captured normally');
  await page.evaluate(() => {
    const old = document.getElementById('chatroom-messages');
    old.id = 'old-chat';
    const next = document.createElement('div');
    next.id = 'chatroom-messages';
    next.append(old.querySelector('[data-index="2"]').cloneNode(true));
    next.querySelector('[data-kr-deleted-chat]').remove();
    old.after(next);
  });
  await restored.waitFor({state: 'detached'});
  assert.equal(await page.locator('#chatroom-messages .font-semibold').textContent(), 'Deleted by a moderator');

  console.log(`${engine.name()}: moderator deletions preserve rendered text in red, with native fallback, row identity and setting restoration`);
} finally {
  await browser.close();
}
