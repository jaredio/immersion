import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile('extension/search-results.js', 'utf8');
function fixture() {
  const children = [],
    calls = [];
  class Option extends EventTarget {
    remove() {
      const index = children.indexOf(this);
      if (index >= 0) children.splice(index, 1);
    }
    get nextSibling() {
      return children[children.indexOf(this) + 1] ?? null;
    }
  }
  const list = {
    get firstChild() {
      return children[0] ?? null;
    },
    insertBefore(node, before) {
      node.remove();
      children.splice(before ? children.indexOf(before) : children.length, 0, node);
    }
  };
  const context = vm.createContext({
    KickRefinedSearchWindow: { optionFor: () => new Option() },
    KickRefinedSearch: { fits: () => true, rank: (rows) => rows, resultLimit: 10 },
    KickRefinedClips: { parseClip: () => null, parseVOD: (href) => (href ? { href } : null) }
  });
  vm.runInContext(source, context);
  const api = context.KickRefinedSearchResults.create({
    onHover: (i) => calls.push(i),
    go: (row) => calls.push(row),
    startChannelDrag: (_, row) => calls.push(row),
    startClipDrag: (_, data) => data.commit('grid'),
    watchResult: (row, mode) => calls.push([row, mode])
  });
  return {
    children,
    calls,
    render: (searchRows, opts = {}) =>
      api.render(list, { searchRows, channels: [], pins: [], selected: 0, ...opts })
  };
}
test('reordered options retain selection and use current click and drag targets', () => {
  const { children, calls, render } = fixture();
  const a = { type: 'channel', slug: 'alpha', key: 'channel:alpha' },
    b = { type: 'channel', slug: 'beta', key: 'channel:beta' };
  render([a, b]);
  const node = children[0];
  const { shown, selected } = render([b, a], { selectedKey: a.key });
  assert.equal(selected, 1);
  assert.equal(children[1], node);
  assert.equal(node.id, 'kr-option-1');
  for (const type of ['pointermove', 'click', 'dragstart']) node.dispatchEvent(new Event(type));
  assert.deepEqual(calls, [1, shown[1], shown[1]]);
  const update = render([a], {
    pins: ['alpha'],
    selected: 1,
    selectedKey: b.key,
    searchQuery: { type: 'channels' },
    channels: [{ slug: 'alpha', link: 'local' }]
  });
  assert.equal(update.selected, 0);
  assert.equal(update.shown[0].link, 'local');
  assert.notEqual(children[0], node);
  render([]);
  assert.equal(children.length, 0);
});
test('recording drag uses the latest href and commits the chosen layout', () => {
  const { children, calls, render } = fixture();
  const row = { type: 'vod', key: 'vod:1', title: 'Recording' };
  render([row]);
  const node = children[0];
  node.dispatchEvent(new Event('dragstart'));
  assert.equal(calls.length, 0);
  const { shown } = render([{ ...row, href: 'https://kick.com/alpha/videos/1' }]);
  const dataTransfer = { setData: (type, url) => calls.push([type, url]) };
  node.dispatchEvent(Object.assign(new Event('dragstart'), { dataTransfer }));
  assert.equal(dataTransfer.effectAllowed, 'copy');
  assert.deepEqual(calls, [
    ['text/uri-list', shown[0].href],
    [shown[0], 'grid']
  ]);
});
