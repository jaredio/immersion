/* Offscreen suspension is opt-in. Owners release timers and observers on unmount. */
(() => {
  function create({
    shadow,
    mountPlayer,
    dropPlayerFrame,
    isNative,
    enabled,
    resizing,
    protectedTile,
    isCurrent
  }) {
    const watched = new Map();
    let observer;
    function unwatch(tile) {
      watched.delete(tile.card);
      observer.unobserve(tile.card);
      if (!watched.size) {
        observer.disconnect();
        observer = null;
      }
      clearTimeout(tile.suspendTimer);
      tile.suspendTimer = 0;
      tile.offscreen = tile.keepLoaded = false;
    }
    function watch(tile) {
      if (!enabled() || isNative(tile.slug)) {
        tile.stopWatching?.();
        tile.stopWatching = null;
        resumePlayer(tile);
        return;
      }
      if (watched.has(tile.card)) return;
      observer ??= new IntersectionObserver(
        (entries, source) => {
          if (source !== observer) return;
          for (const entry of entries) {
            const tile = watched.get(entry.target);
            if (!tile) continue;
            tile.offscreen = !entry.isIntersecting;
            if (!tile.offscreen) tile.keepLoaded = false;
            syncPlayerViewport(tile);
          }
        },
        { rootMargin: '100px' }
      );
      watched.set(tile.card, tile);
      observer.observe(tile.card);
      tile.stopWatching = tile.scope.defer(() => unwatch(tile));
    }
    function reload(tile) {
      if (!isCurrent(tile) || !tile.suspended) return;
      tile.keepLoaded = true;
      resumePlayer(tile);
    }
    function resumePlayer(tile) {
      if (!tile.suspended) return;
      tile.suspended = false;
      mountPlayer(tile);
    }
    function maySuspend(tile) {
      return (
        !resizing() &&
        enabled() &&
        tile.offscreen &&
        !tile.keepLoaded &&
        !protectedTile(tile) &&
        !tile.card.contains(shadow.activeElement)
      );
    }
    function syncPlayerViewport(tile) {
      if (resizing()) {
        clearTimeout(tile.suspendTimer);
        tile.suspendTimer = 0;
        return;
      }
      if (!maySuspend(tile)) {
        clearTimeout(tile.suspendTimer);
        tile.suspendTimer = 0;
        resumePlayer(tile);
      } else if (!tile.suspended && !tile.suspendTimer) {
        tile.suspendTimer = setTimeout(() => {
          tile.suspendTimer = 0;
          if (!isCurrent(tile) || !maySuspend(tile)) return;
          tile.pendingAction = tile.pendingAction || (tile.playing || !tile.everLoaded ? 'play' : 'pause');
          dropPlayerFrame(tile);
          tile.suspended = true;
          tile.card.dataset.playerState = 'suspended';
          const resume = document.createElement('button');
          resume.type = 'button';
          resume.textContent = 'Reload stream';
          resume.setAttribute('aria-label', `Reload ${tile.slug}`);
          resume.addEventListener(
            'click',
            () => {
              reload(tile);
              tile.pause.focus({ preventScroll: true });
            },
            { once: true }
          );
          const placeholder = document.createElement('div');
          placeholder.className = 'multi-player-loading';
          placeholder.append(resume);
          tile.player.replaceChildren(placeholder);
        }, 1500);
      }
    }

    return {
      watch,
      reload,
      sync() {
        for (const tile of watched.values()) syncPlayerViewport(tile);
      }
    };
  }
  globalThis.KickRefinedMultiViewport = Object.freeze({ create });
})();
