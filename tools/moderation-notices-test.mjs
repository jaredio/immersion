import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium, firefox} from 'playwright';

const engine = process.env.KR_ENGINE === 'firefox' ? firefox : chromium;
const browser = await engine.launch({headless: true});
const centrifugo = 'wss://realtime.us-west-2.platform.kick.com/connection/websocket';
const pusher = 'wss://ws-us2.pusher.com/app/fixture';
const action = 'App\\Events\\UserBannedEvent';
const lift = 'App\\Events\\UserUnbannedEvent';

try {
  const page = await browser.newPage({viewport: {width: 320, height: 720}});
  page.setDefaultTimeout(6000);
  const sockets = new Map();
  await page.routeWebSocket(/wss:\/\/.*\.(kick|pusher)\.com\//, ws => {
    sockets.set(ws.url(), ws);
  });
  // Run at the start of the fixture document after Playwright installs its
  // synthetic socket, including on subframe navigations in Firefox.
  const dom = await readFile('extension/dom.js', 'utf8');
  const notices = await readFile('extension/moderation-notices.js', 'utf8');
  const bridge = await readFile('extension/moderation-bridge.js', 'utf8');
  const scripts = [dom, notices, bridge.replace('!event.isTrusted || ', '')].join('\n');
  await page.route('https://kick.com/**', route => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><html data-kr-enabled="true"><head><script>${scripts}</script></head><body><aside id="channel-chatroom"><div id="chatroom-messages"></div>
      <div id="chat-input-wrapper"><div style="position:relative"><div data-testid="chat-input" contenteditable="false"></div><div>You're timed out for 5 min</div></div></div>
      <input class="grow bg-transparent placeholder:text-coreAlphaLight-250" disabled placeholder="You are banned">
      </aside>
      <div class="max-w-xvw"><a title="Watch now" href="/creator"><img><div><span><b class="font-bold">Creator</b> just went live!</span><span>Live show</span></div></a>
      <div><a href="/creator">Watch</a><button>×</button></div></div></body></html>`
  }));
  await page.goto('https://kick.com/creator');
  for (const file of ['theme', 'polish']) await page.addStyleTag({path: 'extension/' + file + '.css'});

  const prepare = ({room, channel, url, guest = false, hidden = false, viewerId = 17, restriction = null}) => {
    const list = document.getElementById('chatroom-messages');
    window.viewer = {status: guest ? 'unauthenticated' : 'authenticated', user: {id: viewerId, slug: 'local_viewer'}};
    const subscribers = new Set();
    let state = restriction ? {banned: restriction} : {};
    window.updateModerationState = ban => {
      state = ban ? {banned: ban} : {};
      for (const callback of subscribers) callback({type: 'updated', action: {type:'success'}, query: {queryKey: ['Channel', 'me', channel]}});
    };
    const client = {
      getQueryData: ([name]) => name === 'session' ? window.viewer : state,
      getQueryCache: () => ({subscribe(callback) {
        subscribers.add(callback);
        return () => subscribers.delete(callback);
      }})
    };
    list.__reactFiber$fixture = {return: {
      memoizedProps: {value: {chatroomId: room, channelSlug: channel}},
      return: {memoizedProps: {client}}
    }};
    document.dispatchEvent(new Event('kick-refined:moderation-state-request'));
    Object.defineProperty(document, 'hidden', {value: hidden, configurable: true});
    window.messagesReceived = 0;
    window.noticeTimers = 0;
    const timeout = window.setTimeout;
    window.setTimeout = (callback, delay, ...args) => {
      if (delay === 15000) window.noticeTimers++;
      return timeout(callback, delay, ...args);
    };
    const socket = new WebSocket(url);
    socket.addEventListener('message', () => window.messagesReceived++);
    window.fixtureSocket = socket;
  };
  const moderator = {username: 'ExampleMod'};
  await page.evaluate(prepare, {room: 800, channel: 'creator', url: centrifugo, hidden: true});
  await page.waitForFunction(() => window.fixtureSocket.readyState === WebSocket.OPEN);
  const waitTraffic = count => page.waitForFunction(n => window.messagesReceived >= n, count);
  const start = new Date(Date.now() - 5000).toISOString();
  const end = new Date(Date.parse(start) + 300000).toISOString();
  const timeoutData = {user: {id: 17}, banned_by: moderator, permanent: false, created_at: start, expires_at: end, duration: 4};
  const sendCentrifugo = (data, room = 800, event = action) => sockets.get(centrifugo).send(JSON.stringify({
    push: {channel: `chatrooms.${room}.v2`, pub: {data: {event, data: JSON.stringify(data)}}}
  }));
  const card = page.locator('[data-kr-moderation-notice]');

  sendCentrifugo({...timeoutData, user: {id: 99}});
  sendCentrifugo(timeoutData, 801);
  await waitTraffic(2);
  assert.equal(await card.count(), 0, 'actions for other viewers or rooms are ignored');
  await page.evaluate(() => { window.viewer.status = 'unauthenticated'; });
  sendCentrifugo(timeoutData);
  await waitTraffic(3);
  assert.equal(await card.count(), 0, 'logged-out viewers receive no personal moderation alerts');
  await page.evaluate(() => { window.viewer.status = 'authenticated'; });
  sendCentrifugo(timeoutData);
  sendCentrifugo(timeoutData);
  await waitTraffic(5);
  await card.waitFor();
  assert.equal(await card.count(), 1, 'repeated publications deduplicate');
  assert.equal(await card.locator('.kr-moderation-title').textContent(), 'Timed out in creator');
  assert.equal(await card.locator('.kr-moderation-issuer').textContent(), 'By ExampleMod');
  assert.equal(await card.locator('.kr-moderation-duration').textContent(), '5 minutes', 'timestamps supply the original duration');
  assert.equal(await card.locator('.kr-moderation-duration').evaluate(node => getComputedStyle(node).color), 'rgb(255, 147, 158)');
  assert.equal(await card.locator('.kr-moderation-icon stop').last().getAttribute('stop-color'), '#00c7ff');
  assert.equal(await card.evaluate(node => getComputedStyle(node.parentElement).backgroundColor), 'rgba(0, 0, 0, 0)', 'the transparent stack preserves rounded corners');
  assert.equal(await page.evaluate(() => window.noticeTimers), 0, 'background cards wait for the tab to be visible');
  assert.deepEqual(await card.evaluate(node => {
    const styles = element => {
      const css = getComputedStyle(element);
      return [css.borderRadius, css.borderColor, css.backgroundColor];
    };
    return [styles(node), node.scrollWidth <= node.clientWidth + 2];
  }), [await page.locator('.max-w-xvw').evaluate(node => {
    const css = getComputedStyle(node);
    return [css.borderRadius, css.borderColor, css.backgroundColor];
  }), true], 'small-screen card matches live notification styling without overflow');

  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {value: false});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.equal(await page.evaluate(() => window.noticeTimers), 1);
  const countdown = page.locator('[data-kr-timeout-countdown]');
  await countdown.waitFor();
  const firstTick = await countdown.textContent();
  assert.match(firstTick, /^Timed out by ExampleMod for 4m \d+s$/);
  assert.equal(await page.locator('[data-testid="chat-input"] + div').evaluate(node => getComputedStyle(node).visibility), 'hidden');
  await page.waitForFunction(previous => document.querySelector('[data-kr-timeout-countdown]')?.textContent !== previous, firstTick);
  await page.evaluate(expires_at => window.updateModerationState({permanent:false, expires_at}), end);
  assert.match(await countdown.textContent(), /Timed out by ExampleMod/, 'native confirmation preserves the event issuer');
  await card.getByRole('button', {name: 'Dismiss notification'}).click();
  assert.equal(await card.count(), 0);
  sendCentrifugo({user:{id:17}, permanent:false, unbanned_by:{username:'LiftMod'}}, 800, lift);
  await card.waitFor();
  assert.equal(await card.locator('.kr-moderation-title').textContent(), 'Timeout lifted in creator');
  assert.equal(await card.locator('.kr-moderation-issuer').textContent(), 'By LiftMod');
  assert.equal(await countdown.count(), 0, 'manual lift immediately clears the countdown');
  await page.evaluate(expires_at => window.updateModerationState({permanent:false, expires_at}), end);
  assert.equal(await countdown.count(), 0, 'a stale query result cannot restart a lifted timeout');
  assert.equal(await card.locator('.kr-moderation-duration').count(), 0);
  await page.evaluate(() => window.updateModerationState(null));
  await card.getByRole('button', {name: 'Dismiss notification'}).click();

  await page.evaluate(() => window.updateModerationState({permanent:false, expires_at:new Date(Date.now() + 800).toISOString()}));
  assert.match(await countdown.textContent(), /^Timed out for 1s$/, 'an existing timeout uses the cached deadline');
  await countdown.waitFor({state:'detached'});
  assert.equal(await card.count(), 0, 'the clock reaching zero alone does not announce restored chat access');
  await page.evaluate(() => window.updateModerationState(null));
  await card.waitFor();
  assert.equal(await card.locator('.kr-moderation-title').textContent(), 'Timeout ended in creator');
  await card.getByRole('button', {name: 'Dismiss notification'}).click();

  await page.evaluate(() => {
    const frame = document.createElement('iframe');
    frame.name = 'kick-refined-chat';
    frame.src = '/popout/secondary/chat';
    document.body.append(frame);
  });
  const frame = await page.locator('iframe').elementHandle().then(node => node.contentFrame());
  await frame.waitForURL('https://kick.com/popout/secondary/chat');
  await frame.waitForSelector('#chatroom-messages', {state: 'attached'});
  await frame.evaluate(prepare, {room: 801, channel: 'secondary', url: pusher});
  await frame.waitForFunction(() => window.fixtureSocket.readyState === WebSocket.OPEN);
  sockets.get(pusher).send(JSON.stringify({
    event: action, channel: 'chatrooms.801.v2',
    data: JSON.stringify({user: {slug: 'local_viewer'}, banned_by: moderator, permanent: true})
  }));
  await frame.waitForFunction(() => window.messagesReceived === 1);
  await card.waitFor();
  assert.equal(await card.locator('.kr-moderation-title').textContent(), 'Banned in secondary');
  assert.equal(await card.locator('.kr-moderation-duration').textContent(), 'Permanent');
  assert.equal(await frame.locator('[data-kr-moderation-notice]').count(), 0, 'workspace alerts render in the parent tab');
  await card.getByRole('button', {name: 'Dismiss notification'}).click();
  sockets.get(pusher).send(JSON.stringify({
    event: lift, channel: 'chatrooms.801.v2',
    data: JSON.stringify({user: {slug: 'local_viewer'}, unbanned_by: moderator, permanent: true})
  }));
  await card.waitFor();
  assert.equal(await card.locator('.kr-moderation-title').textContent(), 'Unbanned in secondary');
  await card.getByRole('button', {name: 'Dismiss notification'}).click();

  await page.evaluate(() => { document.documentElement.dataset.krEnabled = 'false'; });
  sendCentrifugo({...timeoutData, expires_at: new Date(Date.now() + 900000).toISOString()});
  await waitTraffic(7);
  assert.equal(await card.count(), 0, 'disabled Immersion adds no moderation alerts');

  async function reloadChat(restriction, viewerId = 17) {
    await page.reload();
    await page.evaluate(prepare, {room: 800, channel: 'creator', url: centrifugo, restriction, viewerId});
    await page.waitForFunction(() => window.fixtureSocket.readyState === WebSocket.OPEN);
  }

  await reloadChat(null);
  const current = {permanent:false, banned_at:start, expires_at:end};
  sendCentrifugo({...timeoutData, ...current});
  await waitTraffic(1);
  await countdown.waitFor({state:'attached'});
  await reloadChat(current);
  assert.match(await countdown.textContent(), /^Timed out by ExampleMod for /, 'the same timeout retains its issuer after refresh');
  assert.equal(await card.count(), 0, 'restoring the restriction does not replay its notification');
  await reloadChat(current, 18);
  assert.match(await countdown.textContent(), /^Timed out for /, 'another account cannot inherit a saved issuer');
  await reloadChat({...current, expires_at:new Date(Date.parse(end) + 60000).toISOString()});
  assert.match(await countdown.textContent(), /^Timed out for /, 'a changed deadline does not inherit an unconfirmed issuer');

  await reloadChat(null);
  const bannedAt = new Date().toISOString();
  const banned = {permanent:true, banned_at:bannedAt};
  sendCentrifugo({permanent:true, user:{id:17}, banned_by:moderator});
  await waitTraffic(1);
  const bannedInput = page.locator('#channel-chatroom input[disabled][placeholder]');
  assert.equal(await bannedInput.getAttribute('placeholder'), 'Banned by ExampleMod');
  await page.evaluate(ban => window.updateModerationState(ban), banned);
  await reloadChat(banned);
  assert.equal(await bannedInput.getAttribute('placeholder'), 'Banned by ExampleMod', 'the confirmed ban retains its issuer after refresh');
  await reloadChat({...banned, banned_at:new Date(Date.parse(bannedAt) + 30000).toISOString()});
  assert.equal(await bannedInput.getAttribute('placeholder'), 'You are banned', 'a different ban does not inherit the previous issuer');
  await reloadChat(banned);
  sendCentrifugo({permanent:true, user:{id:17}, unbanned_by:{username:'LiftMod'}}, 800, lift);
  await waitTraffic(1);
  assert.equal(await bannedInput.getAttribute('placeholder'), 'You are banned', 'a lifted ban restores the native placeholder');
  await reloadChat(banned);
  assert.equal(await bannedInput.getAttribute('placeholder'), 'You are banned', 'an unban removes the saved issuer even if stale native state was restored');
  console.log(`PASS ${engine.name()}: moderation alerts, countdown and lift handling, account scoping, workspace forwarding, and moderator names across refresh`);
} finally {
  await browser.close();
}
