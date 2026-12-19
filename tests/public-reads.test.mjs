import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

async function setup(fetch) {
  let now = 100;
  const context = vm.createContext({
    URL,
    URLSearchParams,
    AbortController,
    AbortSignal,
    DOMException,
    TextDecoder,
    setTimeout,
    clearTimeout,
    fetch,
    Date: class extends Date {
      static now() {
        return now;
      }
    },
    window: new EventTarget(),
    location: { origin: 'https://kick.com', pathname: '/' },
    browser: { storage: { local: { get: async () => ({}) } } },
    ResizeObserver: class {
      disconnect() {}
    },
    cancelAnimationFrame() {}
  });
  for (const name of ['shared', 'support-data', 'support', 'search']) {
    vm.runInContext(await readFile('extension/' + name + '.js', 'utf8'), context);
  }
  return {
    api: context.KickRefined,
    search: context.KickRefinedSearch,
    support: context.KickRefinedSupport.create(),
    advance: (ms) => {
      now += ms;
    }
  };
}

test('support and search share a public channel read without sharing cancellation', async () => {
  const requests = [];
  const { support, search } = await setup(
    (url, options) => new Promise((resolve) => requests.push({ url, options, resolve }))
  );
  const service = search.create();
  const loading = service.search(search.parse('channel:alpha'));
  const details = support.channel('alpha');
  assert.equal(requests.length, 1);
  const { url, options, resolve } = requests[0];
  assert.equal(url, 'https://kick.com/api/v2/channels/alpha');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.referrerPolicy, 'no-referrer');
  service.cancel();
  await assert.rejects(loading, { name: 'AbortError' });
  assert.equal(options.signal.aborted, false);
  resolve(Response.json({ slug: 'alpha', user: { username: 'Alpha' } }));
  assert.equal((await details).title, 'Alpha');
  const results = await service.search(search.parse('channel:alpha'));
  assert.equal(results.rows[0].title, 'Alpha');
  assert.equal(requests.length, 1);
  support.destroy();
  service.destroy();
});

test('expired, malformed and mismatched channels cannot poison subsequent reads', async () => {
  let calls = 0;
  const { api, advance } = await setup(() =>
    Response.json([{}, { slug: 'other' }, { slug: 'ALPHA', id: 1 }, { slug: 'alpha', id: 2 }][calls++])
  );
  const get = () => api.scopedChannel('alpha', new AbortController().signal);
  await assert.rejects(get());
  await assert.rejects(get());
  assert.equal((await get()).id, 1);
  advance(44999);
  assert.equal((await get()).id, 1);
  advance(1);
  assert.equal((await get()).id, 2);
  assert.equal(calls, 4);
  assert.throws(() => api.scopedChannel('../beta', new AbortController().signal));
});

test('public cache evicts cold channels first and retains only twenty responses', async () => {
  const calls = [];
  const { api } = await setup((url) => {
    const slug = url.split('/').pop();
    calls.push(slug);
    return Response.json({ slug });
  });
  const get = (i) => api.scopedChannel('channel' + i, new AbortController().signal);
  for (let i = 0; i < 20; i++) await get(i);
  await get(0);
  await get(20);
  await get(0);
  await get(1);
  assert.equal(calls.length, 22);
  assert.equal(calls.at(-1), 'channel1');
});

test('reloading the search service gives non-channel feeds a fresh cache', async () => {
  let calls = 0;
  const { api } = await setup(() => Response.json({ id: ++calls }));
  const read = (reader) => reader('/api/feed', new AbortController().signal, JSON.parse);
  const first = api.createPublicReader();
  assert.equal((await read(first)).id, 1);
  assert.equal((await read(first)).id, 1);
  assert.equal((await read(api.createPublicReader())).id, 2);
});
