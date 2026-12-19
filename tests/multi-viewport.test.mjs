import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const sources = await Promise.all(
  ['lifetime', 'multi-viewport'].map((name) => readFile('extension/' + name + '.js', 'utf8'))
);
function fixture() {
  const observers = [],
    timers = new Map(),
    calls = [];
  let id = 0;
  const state = { enabled: true, protected: false, resize: false, current: true };
  class Node extends EventTarget {
    dataset = {};
    contains(el) {
      return el === this;
    }
    setAttribute() {}
    append(node) {
      this.child = node;
    }
    replaceChildren(node) {
      this.child = node;
    }
    focus() {}
  }
  const context = vm.createContext({
    IntersectionObserver: class {
      constructor(callback) {
        this.callback = callback;
        observers.push(this);
      }
      observe(card) {
        this.card = card;
      }
      unobserve() {
        this.card = null;
      }
      disconnect() {
        this.disconnected = true;
      }
      send(target, isIntersecting) {
        this.callback([{ target, isIntersecting }], this);
      }
    },
    document: { createElement: () => new Node() },
    setTimeout: (fn) => {
      timers.set(++id, fn);
      return id;
    },
    clearTimeout: (key) => timers.delete(key)
  });
  for (const source of sources) vm.runInContext(source, context);
  const tile = {
    slug: 'alpha',
    card: new Node(),
    pause: new Node(),
    player: new Node(),
    scope: context.KickRefinedLifetime.create(),
    everLoaded: true,
    playing: false
  };
  const shadow = {};
  const controller = context.KickRefinedMultiViewport.create({
    shadow,
    enabled: () => state.enabled,
    resizing: () => state.resize,
    isNative: (key) => key === 'native',
    protectedTile: () => state.protected,
    isCurrent: () => state.current,
    dropPlayerFrame: () => calls.push('drop'),
    mountPlayer: () => calls.push('mount')
  });
  const tick = () => {
    for (const [key, fn] of timers) {
      timers.delete(key);
      fn();
    }
  };
  return {
    controller,
    observers,
    timers,
    calls,
    state,
    tile,
    shadow,
    tick,
    lifetime: context.KickRefinedLifetime
  };
}

test('disabling suspension disconnects the observer and stale callbacks cannot suspend a replacement', () => {
  const { controller, observers, timers, state, tile, lifetime } = fixture();
  controller.watch({ ...tile, slug: 'native' });
  assert.equal(observers.length, 0);
  for (let i = 0; i < 100; i++) {
    state.enabled = true;
    controller.watch(tile);
    controller.watch(tile);
    const observer = observers.at(-1);
    if (i) observers[i - 1].send(tile.card, false);
    assert.equal(timers.size, 0);
    observer.send(tile.card, false);
    assert.equal(timers.size, 1);
    state.enabled = false;
    controller.watch(tile);
    assert.ok(observer.disconnected);
    assert.equal(timers.size, 0);
    assert.equal(lifetime.snapshot().resources, 0);
  }
  assert.equal(observers.length, 100);
  tile.scope.dispose();
});

test('focus, audio, resizing and stale tiles protect offscreen playback, including at timeout', () => {
  const { controller, observers, timers, calls, state, tile, shadow, tick } = fixture();
  controller.watch(tile);
  observers[0].send(tile.card, false);
  state.protected = true;
  tick();
  state.protected = false;
  shadow.activeElement = tile.card;
  controller.sync();
  assert.equal(timers.size, 0);
  shadow.activeElement = null;
  controller.sync();
  state.resize = true;
  controller.sync();
  assert.equal(timers.size, 0);
  state.resize = false;
  controller.sync();
  state.current = false;
  tick();
  assert.deepEqual(calls, []);
  state.current = true;
  controller.sync();
  tick();
  assert.deepEqual(calls, ['drop']);
  assert.equal(tile.pendingAction, 'pause');
  tile.player.child.child.dispatchEvent(new Event('click'));
  controller.sync();
  tick();
  assert.deepEqual(calls, ['drop', 'mount']);
  observers[0].send(tile.card, true);
  observers[0].send(tile.card, false);
  tick();
  state.enabled = false;
  controller.watch(tile);
  assert.deepEqual(calls, ['drop', 'mount', 'drop', 'mount']);
  tile.scope.dispose();
});
