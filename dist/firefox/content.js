(() => {
  if (window !== window.top && /^kick-refined-full:[a-z0-9_]{1,40}$/.test(window.name)) return;
  const { api, normalize, channelSlug } = KickRefined;
  if (/^\/popout\/[^/]+\/chat\/?$/.test(location.pathname)) return;
  if (!api?.storage || document.getElementById('kr-root')) return;
  const NAVIGATION = 1,
    SIDEBAR = 2,
    MAIN = 4,
    PROFILE = 8,
    PREVIEW = 16,
    DISCOVERY_CARDS = 32;
  const ALL = NAVIGATION | SIDEBAR | MAIN | PROFILE;
  const sidebarRowSelector = 'a[data-testid*="-channel-"]';
  const mainSurface =
    'main,#channel-content,#channel-chatroom,.stream-info,[data-testid="livestream-title"],a[data-card-link],#kr-channel-root,#kr-channel-library,#kr-multi-root';
  const navigationSurface = 'nav,header,input[data-testid="search"]';
  const previewSurface = '.z-tooltip,[data-radix-popper-content-wrapper]';
  const ownedChrome =
    'title,[data-kr-unified-row],[data-kr-sidebar-preview-count],#kr-root,#kr-multi-root,#kr-channel-root,#kr-channel-library';
  let root = document.documentElement;
  let settings = normalize();
  let host,
    shadow,
    settingsDialog,
    palette,
    updateForm,
    sidebar,
    multi,
    clips,
    clipBridge,
    xPosts,
    mediaCards,
    replyPreviews,
    notices,
    support,
    channelPanel,
    checkouts;
  let channels = [],
    shown = [],
    selected = 0,
    highlightedOption = null;
  let searchService, searchLoad;
  let explicitSearch = false,
    searchFilters = null,
    searchChannelContext = [],
    searchQuery = null,
    searchRows = [],
    searchBusy = false,
    searchError = '',
    searchWarning = '',
    searchMore = false,
    searchFailed = false,
    searchTimer = 0,
    searchRevision = 0;
  let searchInputs = [],
    searchStatusKey = '',
    emptySearch = null;
  const searchResults = KickRefinedSearchResults.create({
    go,
    startChannelDrag,
    startClipDrag,
    watchResult,
    onHover(index) {
      if (selected !== index) {
        selected = index;
        highlight(false);
      }
    }
  });
  let refreshTimer, routeTimer, routeTimeout, previousFocus;
  let pendingRefresh = 0;
  const dirtyDiscoveryCards = new Set(),
    removedDiscoveryNodes = new Set();
  let dockPosition = '';
  let channelPage = null,
    clipPreview = null,
    libraryPlayers = null,
    previewAudioActive = false;
  const discovery = globalThis.KickRefinedDiscovery?.create();
  let searchWindow = null,
    nativeSearch = null,
    restoringSearchFocus = false,
    searchReturnFocus = null;
  let sidebarPreview;
  let currentPath = location.pathname;
  let currentSearch = location.search,
    currentHash = location.hash;
  let disposed = false;
  const selectedStreams = new Map();
  let channelMenu = null;
  function clearSelection() {
    for (const row of selectedStreams.values()) delete row.dataset.krSelected;
    selectedStreams.clear();
  }
  function closeChannelMenu() {
    channelMenu?.remove();
    channelMenu = null;
  }
  function channelContext(event) {
    if (!settings.enabled || !settings.experimentalWorkspace || event.shiftKey) return;
    const row = event.target.closest?.('#sidebar-wrapper ' + sidebarRowSelector);
    const slug = row && channelSlug(row.href, location.origin);
    if (!slug) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    closeChannelMenu();
    const menu = (channelMenu = document.createElement('div'));
    menu.className = 'studio-context';
    menu.style.left = Math.max(6, Math.min(innerWidth - 208, event.clientX)) + 'px';
    menu.style.top = Math.max(6, Math.min(innerHeight - 140, event.clientY)) + 'px';
    const option = (text, run) => {
      const b = document.createElement('button');
      b.textContent = text;
      b.onclick = () => {
        closeChannelMenu();
        run();
      };
      menu.append(b);
    };
    option(
      'Add to workspace',
      () =>
        void workspace().then((view) =>
          view?.drop(
            slug,
            KickRefinedChannelPage.routeSlug() || channelSlug(location.pathname, location.origin),
            {}
          )
        )
    );
    option(selectedStreams.has(slug) ? 'Deselect stream' : 'Select for group drag', () =>
      toggleSelected(row, slug)
    );
    option('Open in new tab', () => window.open(row.href, '_blank', 'noopener,noreferrer'));
    menu.onkeydown = (e) => {
      if (e.key === 'Escape') {
        closeChannelMenu();
        row.focus();
      }
    };
    shadow.append(menu);
    menu.firstElementChild.focus();
  }
  function toggleSelected(row, slug) {
    const prev = selectedStreams.get(slug);
    if (prev) {
      delete prev.dataset.krSelected;
      selectedStreams.delete(slug);
    } else if (selectedStreams.size < 6) {
      selectedStreams.set(slug, row);
      row.dataset.krSelected = 'true';
    }
  }
  let drag = null,
    dropTarget = null,
    lastDrop = null,
    dragChip = null,
    dragFrame = 0;
  const draggableRows = new Map();
  const sidebarDetails = new WeakMap(),
    dirtySidebarRows = new Set();
  let sidebarRows = [],
    recommendedSections = new Set(),
    sidebarListDirty = true;
  const abort = new AbortController();
  const sidebarObserver = new MutationObserver((records) => {
    markSidebarChanges(records);
    sidebarPreview?.schedule();
    scheduleRefresh(SIDEBAR);
  });
  const observedSidebar = new ResizeObserver(() => {
    if (host) placeToolbar();
  });

  function apply() {
    globalThis.KickRefinedPerf?.configure(settings.enabled && settings.diagnostics);
    root.dataset.krEnabled = String(settings.enabled);
    root.dataset.krPerformance = String(settings.performance);
    root.dataset.krFastChat = String(settings.fastChat);
    root.dataset.krCompact = String(settings.compact);
    root.dataset.krHideRecommended = String(settings.hideRecommended);
    root.dataset.krTextOnly = String(settings.textOnly);
    root.dataset.krAccent = settings.accent;
    root.style.setProperty('--kr-chat-width', `${settings.chatWidth}px`);
    root.style.setProperty('--kr-font-size', `${settings.fontSize}px`);
    if (shadow) {
      shadow.querySelector('.toolbar').classList.toggle('off', !settings.enabled);
      updateForm?.(settings);
    }
    if (!settings.enabled || !settings.experimentalWorkspace) {
      clearSelection();
      closeChannelMenu();
      if (drag?.studio) endDrag();
    }
    multi?.setExperimental(settings.experimentalWorkspace);
    updateSidebarRows(true);
    clips?.setEnabled(settings.enabled && settings.chatClips && !settings.textOnly);
    clipPreview?.setEnabled(settings.enabled);
    libraryPlayers?.setEnabled(settings.enabled);
    xPosts?.setEnabled(settings.enabled && settings.xEmbeds && !settings.textOnly);
    mediaCards?.setOptions({
      media: settings.enabled && settings.mediaEmbeds && !settings.textOnly,
      profiles: settings.enabled && settings.xEmbeds && !settings.textOnly
    });
    replyPreviews?.setEnabled(settings.enabled);
    notices?.setEnabled(settings.enabled);
    support?.setEnabled(settings.enabled);
    if (host) scheduleRefresh(MAIN | NAVIGATION | PROFILE);
    channelPanel?.setEnabled(settings.enabled);
    checkouts?.setEnabled(settings.enabled);
    if (
      drag?.kind === 'clip' &&
      !drag.fromSearch &&
      !drag.fromLibrary &&
      !drag.item.fromWindow &&
      (!settings.chatClips || settings.textOnly)
    )
      endDrag();
    nativeSearch?.refresh(settings.enabled);
    if (!settings.enabled) {
      sidebarPreview?.reset();
      endDrag();
      multi?.close();
      if (palette?.open) closeSearch();
    }
  }

  const settingsStore = KickRefinedSettings.create({
    onUpdate: (value) => {
      settings = value;
      if (host) {
        apply();
        if (palette?.open) {
          collectChannels();
          renderResults();
        }
      }
    },
    onError: () => {
      if (shadow)
        shadow.querySelector('#save-status').textContent = 'Could not save settings. Please try again.';
    },
    onSaved: () => {
      if (shadow) shadow.querySelector('#save-status').textContent = '';
    }
  });
  function change(patch) {
    settingsStore.patch(patch);
  }

  function shadowRoot(element) {
    const result = element.attachShadow({ mode: 'open' });
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = api.runtime.getURL('ui.css');
    result.append(css);
    return result;
  }

  function mount() {
    if (host) return;
    host = document.createElement('div');
    host.id = 'kr-root';
    host.style.cssText = 'position:fixed;z-index:402';
    shadow = shadowRoot(host);
    const ui = document.createElement('div');
    ui.innerHTML = `
      <div class="toolbar"><button id="kr-settings" aria-label="Immersion settings" data-tip="Immersion settings"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="currentColor"/><circle cx="15" cy="17" r="3" fill="currentColor"/></svg><span class="label">Immersion</span><span class="dot"></span></button></div>
      <dialog id="settings-dialog" aria-labelledby="settings-title">
        <div class="settings"></div>
      </dialog>
      <dialog id="switch-dialog" class="palette search-palette" aria-label="Search Kick">
        <div class="search-window-bar" tabindex="0" aria-label="Move search window" title="Drag to move · Arrow keys move · Double-click to center"><span class="search-window-title">Search Kick</span><span class="window-grip" aria-hidden="true">⠿</span><button id="search-center" title="Center and reset size" aria-label="Reset search window">↺</button><button class="close" aria-label="Close channel switcher">×</button></div>
        <div class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input id="channel-search" type="search" placeholder="Find a channel, clip or recording…" aria-label="Search Kick" role="combobox" aria-autocomplete="list" aria-controls="channel-results" aria-describedby="search-status" aria-expanded="true" autocomplete="off"><kbd>Alt K</kbd></div>
        <div class="search-tools"><div class="search-types" role="group" aria-label="Search type"><button data-search-type="channels" aria-pressed="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/></svg><span>Channels</span></button><button data-search-type="clips" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m8 5 10 7-10 7z"/></svg><span>Clips</span></button><button data-search-type="vods" aria-pressed="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 3h16v18H4zM4 8h16M4 16h16"/></svg><span>VODs</span></button></div></div>
        <div class="search-media-filters" hidden><label>From<input id="search-scope" aria-label="Search channel" placeholder="Channel name" autocomplete="off" spellcheck="false"></label><label>Posted<select id="search-time" aria-label="Search time"><option value="all">Any time</option><option value="day">Today</option><option value="week">This week</option><option value="month">This month</option></select></label></div>
        <div class="search-sort"><label>Sort<select id="search-sort" aria-label="Search sort"><option value="recent">Relevance</option><option value="views">Most viewed</option></select></label><button type="button" id="search-advanced-toggle" aria-label="Search filters" aria-expanded="false" aria-controls="search-advanced-panel">Advanced</button></div><section id="search-advanced-panel" class="search-guide" aria-labelledby="search-advanced-toggle" hidden><div><div class="search-advanced-fields"><label>Category<input id="search-category" aria-label="Search category" placeholder="Any category" autocomplete="off"></label><label data-search-creator>Creator<input id="search-creator" aria-label="Clip creator" placeholder="Any creator" autocomplete="off"></label><label data-search-media>Minimum views<input id="search-min-views" aria-label="Minimum views" type="number" min="0" placeholder="Any"></label><label data-search-media>Maximum length (seconds)<input id="search-max-duration" aria-label="Maximum length in seconds" type="number" min="0" placeholder="Any"></label><label class="search-live-filter" data-search-live><input id="search-live-only" aria-label="Live channels only" type="checkbox">Live channels only</label></div><p class="search-query-help">You can also type advanced filters:</p><p><code>clips:cobbruvs sort:views</code><br><code>vods:xqc "road trip"</code><br><code>clips:cobbruvs,xqc time:week views:&gt;100</code></p><p>Combine <code>channel:</code>, <code>category:"Just Chatting"</code>, <code>after:2026-10-01</code>, <code>before:</code>, <code>creator:</code>, <code>duration:&lt;60</code>, quoted phrases and <code>-words</code>. Channels support <code>live:true</code>. Sort by <code>recent</code> or <code>views</code>.</p></div></section>
        <div id="search-status" class="search-status" role="status" aria-live="polite"></div>
        <div class="results" id="channel-results" role="listbox" aria-label="Search results"></div><button id="search-more" class="search-more" hidden>Load more clips</button>
        <div class="footer"><span id="result-count"></span></div><div class="search-resize" tabindex="0" role="button" aria-label="Resize search window" title="Drag to resize · Arrow keys adjust"></div>
      </dialog>`;
    shadow.append(ui);
    support = KickRefinedSupport.create({ enabled: settings.enabled });
    channelPage = KickRefinedChannelPage.create({
      onChange: () => scheduleRefresh(PROFILE),
      getProfileMount: (tab) => channelPanel?.getProfileMount(tab),
      onKeydown: handleShortcut,
      onWatch: (row) => watchLibraryVideo(row),
      onPreview: previewLibraryClip,
      onPopout: popoutLibraryMedia,
      onDrag: dragLibraryMedia
    });
    channelPanel = KickRefinedChannelPanel.create({
      support,
      enabled: settings.enabled,
      onChange: () => scheduleRefresh(PROFILE),
      onExpandDetails: () => channelPage.selectTab('about'),
      integratedProfile: true
    });
    libraryPlayers = KickRefinedClips.create({
      enabled: settings.enabled,
      observeChat: false,
      onWorkspace: addWorkspaceClip,
      onWorkspaceDrag: startClipDrag
    });
    clips = KickRefinedClips.create({
      enabled: settings.enabled && settings.chatClips && !settings.textOnly,
      onWorkspace: addWorkspaceClip,
      onWorkspaceDrag: startClipDrag
    });
    clipBridge = KickRefinedClipBridge.create({
      getClips: () => clips,
      getWorkspace: () => multi,
      startDrag: startClipDrag,
      endDrag
    });
    xPosts = KickRefinedX.create({ enabled: settings.enabled && settings.xEmbeds && !settings.textOnly });
    mediaCards = KickRefinedMedia.create({
      media: settings.enabled && settings.mediaEmbeds && !settings.textOnly,
      profiles: settings.enabled && settings.xEmbeds && !settings.textOnly
    });
    replyPreviews = KickRefinedReplies.create({ enabled: settings.enabled });
    notices = KickRefinedNotices.create({ enabled: settings.enabled });
    checkouts = KickRefinedCheckouts.create({ enabled: settings.enabled });
    const localKeydown = (event) => {
      if (event.key === 'Escape' && drag) {
        event.preventDefault();
        endDrag();
      } else if (event.key === 'Escape' && (palette?.open || settingsDialog?.open)) {
        event.preventDefault();
        palette?.open ? closeSearch() : settingsDialog.close();
      } else handleShortcut(event);
      event.stopPropagation();
    };
    shadow.addEventListener('keydown', localKeydown);
    shadow.addEventListener('kick-refined-keydown', localKeydown);
    for (const type of ['keyup', 'keypress'])
      shadow.addEventListener(type, (event) => event.stopPropagation());
    settingsDialog = shadow.querySelector('#settings-dialog');
    palette = shadow.querySelector('#switch-dialog');
    searchWindow = KickRefinedSearchWindow.create({
      dialog: palette,
      handle: palette.querySelector('.search-window-bar'),
      resize: palette.querySelector('.search-resize'),
      reset: shadow.querySelector('#search-center')
    });
    nativeSearch = KickRefinedNativeSearch.create({
      onOpen: (input) => {
        if (!restoringSearchFocus) openNativeSearch(input);
      },
      onInput: (input) => {
        openNativeSearch(input);
      },
      onKeydown: (event, input) => {
        if (event.isComposing) return;
        if (event.key === 'Escape') {
          if (palette.open) {
            event.preventDefault();
            if (drag) endDrag();
            else closeSearch();
          }
          return;
        }
        if (!palette.open && ['ArrowDown', 'ArrowUp'].includes(event.key)) openNativeSearch(input);
        if (palette.open) navigateSearch(event);
        handleShortcut(event);
      },
      onDetach: () => {
        if (palette.open && searchWindow.mode === 'docked') closeSearch({ restoreFocus: false });
      },
      onToggle: (launcher) => {
        if (palette.open && searchWindow.mode === 'floating') closeSearch();
        else openPalette({ keepQuery: true, returnFocus: launcher });
      }
    });
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (!palette.open || searchWindow.mode !== 'docked' || drag) return;
        const path = event.composedPath(),
          input = nativeSearch.input;
        if (
          !path.includes(palette) &&
          !path.includes(input) &&
          !path.includes(input?.closest('[data-kr-search-field]'))
        )
          closeSearch({ restoreFocus: false });
      },
      { capture: true, signal: abort.signal }
    );

    palette.addEventListener('dragover', (event) => {
      if (!drag) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'none';
      palette.dataset.cancelDrop = 'true';
    });
    palette.addEventListener('dragleave', (event) => {
      if (!palette.contains(event.relatedTarget)) delete palette.dataset.cancelDrop;
    });
    palette.addEventListener('drop', (event) => {
      if (!drag) return;
      event.preventDefault();
      event.stopPropagation();
      endDrag();
    });
    shadow.querySelector('#search-advanced-toggle').addEventListener('click', () => {
      const panel = shadow.querySelector('#search-advanced-panel'),
        button = shadow.querySelector('#search-advanced-toggle');
      panel.hidden = !panel.hidden;
      button.setAttribute('aria-expanded', String(!panel.hidden));
    });
    for (const button of palette.querySelectorAll('[data-search-type]'))
      button.addEventListener('click', () => changeSearchFilters({ type: button.dataset.searchType }));
    shadow
      .querySelector('#search-sort')
      .addEventListener('change', (event) => changeSearchFilters({ sort: event.target.value }));
    shadow
      .querySelector('#search-time')
      .addEventListener('change', (event) => changeSearchFilters({ time: event.target.value }));
    shadow
      .querySelector('#search-category')
      .addEventListener('change', (event) =>
        changeSearchFilters({ category: event.target.value.trim().toLowerCase() })
      );
    shadow
      .querySelector('#search-creator')
      .addEventListener('change', (event) =>
        changeSearchFilters({ creator: event.target.value.trim().replace(/^@/, '').toLowerCase() })
      );
    shadow
      .querySelector('#search-live-only')
      .addEventListener('change', (event) =>
        changeSearchFilters({ live: event.target.checked ? true : null })
      );
    for (const [id, key, op] of [
      ['search-min-views', 'views', '>='],
      ['search-max-duration', 'duration', '<=']
    ])
      shadow.querySelector('#' + id).addEventListener('change', (event) =>
        changeSearchFilters({
          [key]: event.target.value === '' ? null : { op, value: Math.max(0, Number(event.target.value)) }
        })
      );
    shadow.querySelector('#search-scope').addEventListener('change', (event) =>
      changeSearchFilters({
        channels: event.target.value.split(',').map((name) => name.trim().replace(/^@/, ''))
      })
    );
    const scopeKeydown = (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        changeSearchFilters({
          channels: event.target.value.split(',').map((name) => name.trim().replace(/^@/, ''))
        });
      }
    };
    for (const type of ['keydown', 'kick-refined-keydown'])
      shadow.querySelector('#search-scope').addEventListener(type, scopeKeydown);

    updateForm = KickRefinedUI.settingsForm(shadow.querySelector('.settings'), settings, change, () =>
      openMulti()
    );
    shadow.querySelector('#kr-settings').addEventListener('click', openSettings);
    shadow
      .querySelector('#reset')
      .addEventListener('click', () => change({ ...normalize(), pinned: settings.pinned }));
    shadow.querySelector('#channel-search').addEventListener('input', updateSearch);
    shadow.querySelector('#search-more').addEventListener('click', () => loadSearch(searchRevision, true));
    shadow.querySelector('#channel-search').addEventListener('keydown', navigateSearch);
    shadow.querySelector('#channel-search').addEventListener('kick-refined-keydown', navigateSearch);
    for (const dialog of [settingsDialog, palette]) {
      dialog
        .querySelector('.close')
        .addEventListener('click', () => (dialog === palette ? closeSearch() : dialog.close()));
      dialog.addEventListener('click', (event) => {
        if (
          event.target === dialog &&
          (event.clientX < dialog.getBoundingClientRect().left ||
            event.clientX > dialog.getBoundingClientRect().right ||
            event.clientY < dialog.getBoundingClientRect().top ||
            event.clientY > dialog.getBoundingClientRect().bottom)
        )
          dialog === palette ? closeSearch() : dialog.close();
      });
      dialog.addEventListener('close', () => {
        if (palette.open) return;
        let focus = previousFocus;
        if (dialog === palette) {
          clearTimeout(searchTimer);
          searchService?.cancel();
          searchBusy = false;
          searchRevision++;
          nativeSearch.expanded(false);
          placeToolbar();
          focus = searchReturnFocus;
          searchReturnFocus = null;
        }
        if (focus?.isConnected) {
          restoringSearchFocus = true;
          focus.focus({ preventScroll: true });
          restoringSearchFocus = false;
        }
      });
    }
    placeToolbar();
  }

  function placeToolbar() {
    // Never insert controls into Kick's account/search navigation. Keep dialogs on
    // the body so a collapsed sidebar or theatre mode cannot hide the top layer.
    if (host.parentElement !== document.body) document.body.append(host);
    const side = document.getElementById('sidebar-wrapper');
    const rect = side?.getBoundingClientRect();
    const visible =
      rect && rect.width > 0 && rect.height > 0 && getComputedStyle(side).visibility !== 'hidden';
    host.dataset.placement = visible ? 'sidebar' : 'edge';
    host.dataset.compact = String(visible && rect.width < 160);
    const level = palette?.open ? '2147483000' : '402';
    const position = visible
      ? `position:fixed;z-index:${level};left:${rect.left}px;bottom:${Math.max(0, innerHeight - rect.bottom)}px;width:${rect.width}px`
      : `position:fixed;z-index:${level};left:0;top:45%;width:30px`;
    if (dockPosition !== position) {
      host.style.cssText = position;
      dockPosition = position;
    }
  }

  function openSettings() {
    if (palette.open) closeSearch();
    previousFocus = shadow.activeElement || document.activeElement;
    const chat = !!document.getElementById('chatroom-messages');
    const side = !!document.getElementById('sidebar-wrapper');
    shadow.querySelector('#compat-status').textContent =
      `${chat ? '● Native chat detected' : '○ Chat not on this page'} · ${side ? 'Sidebar detected' : 'Sidebar unavailable'}`;
    if (!settingsDialog.open) settingsDialog.showModal();
  }

  function closeSearch({ restoreFocus = true } = {}) {
    if (!palette?.open) return;
    searchReturnFocus = restoreFocus ? previousFocus : null;
    restoringSearchFocus = true;
    nativeSearch.expanded(false);
    palette.close();
    restoringSearchFocus = false;
  }
  function navigateSearch(event) {
    if (event.isComposing) return;
    if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      selected = Math.max(0, Math.min(shown.length - 1, selected + (event.key === 'ArrowDown' ? 1 : -1)));
      highlight();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (shown[selected]) {
        if (event.shiftKey) void watchResult(shown[selected]);
        else go(shown[selected], { fromKeyboard: true });
      }
    }
  }
  function openPalette({ keepQuery = false, returnFocus } = {}) {
    if (settingsDialog.open) settingsDialog.close();
    previousFocus = returnFocus || shadow.activeElement || document.activeElement;
    if (!palette.open) {
      collectChannels();
      selected = 0;
      if (!keepQuery) {
        shadow.querySelector('#channel-search').value = '';
        searchFilters = null;
        searchChannelContext = [];
      }
      updateSearch();
      palette.show();
    }
    searchWindow.open();
    nativeSearch.expanded(false);
    placeToolbar();
    shadow.querySelector('#channel-search').focus();
  }
  function openNativeSearch(input) {
    if (disposed || !settings.enabled) return;
    if (settingsDialog.open) settingsDialog.close();
    previousFocus = input;
    const wasOpen = palette.open,
      field = shadow.querySelector('#channel-search'),
      changed = field.value !== input.value;
    field.value = input.value;
    if (!palette.open) {
      collectChannels();
      palette.show();
    }
    searchWindow.dock(input);
    nativeSearch.expanded(true);
    placeToolbar();
    if (document.activeElement !== input) {
      restoringSearchFocus = true;
      input.focus({ preventScroll: true });
      restoringSearchFocus = false;
    }
    if (changed || !wasOpen) updateSearch();
    else renderResults();
  }

  function collectChannels() {
    mountSidebar();
    updateSidebarRows();
    const found = new Map();
    for (const link of document.querySelectorAll(
      `#sidebar-wrapper ${sidebarRowSelector},a[data-card-link]`
    )) {
      const cached =
        sidebar?.contains(link) && link.matches(sidebarRowSelector) ? sidebarDetails.get(link) : null;
      const slug = cached ? cached.slug : channelSlug(link.href, location.origin);
      if (!slug || found.has(slug)) continue;
      found.set(slug, cached || { slug, ...describeChannel(link, slug), link });
    }
    for (const slug of settings.pinned) {
      if (!found.has(slug))
        found.set(slug, { slug, title: slug, section: 'Pinned', live: 'unknown', image: '', link: null });
    }
    const pinned = new Set(settings.pinned);
    const next = [...found.values()].sort((a, b) => Number(pinned.has(b.slug)) - Number(pinned.has(a.slug)));
    const fields = ['slug', 'title', 'image', 'live', 'section', 'category', 'viewers', 'link'];
    if (
      next.length !== channels.length ||
      next.some(
        (row, index) =>
          row !== channels[index] && fields.some((field) => row[field] !== channels[index][field])
      )
    )
      channels = next;
  }
  function describeChannel(link, slug = channelSlug(link.href, location.origin)) {
    const image = link.querySelector('img');
    const following = link.dataset.testid?.includes('following-channel-');
    const recommended = link.dataset.testid?.includes('recommended-channel-');
    const liveMark = link.querySelector(
      '.bg-kick-voltGreen-150,.ring-kick-voltGreen-150,.bg-brand-bg-default,.ring-surface-fg-brand,[data-status="live"]'
    );
    const offline =
      link.querySelector('[data-ds-icon="Offline"]') ||
      link.dataset.live === 'false' ||
      link.dataset.status === 'offline';
    const live = offline
      ? 'offline'
      : liveMark || link.dataset.live === 'true' || link.dataset.status === 'live' || recommended
        ? 'live'
        : following && image
          ? 'offline'
          : 'unknown';
    const category = link.querySelector('.text-surface-fg-subtle,.sub')?.textContent.trim() || '';
    const viewers = liveMark?.classList.contains('bg-kick-voltGreen-150')
      ? liveMark.parentElement?.textContent.trim()
      : '';
    return {
      title: image?.alt || slug,
      image: image?.currentSrc || image?.src || '',
      live,
      section: following ? 'Following' : recommended ? 'Recommended' : 'Browse',
      category,
      viewers
    };
  }
  async function workspace() {
    const path = location.pathname;
    if (!globalThis.KickRefinedMulti) {
      try {
        await KickRefined.loadFeature('workspace-feature.mjs');
      } catch (error) {
        console.warn('[Immersion] Could not load multiview.', error);
        return null;
      }
    }
    if (disposed || !settings.enabled || path !== location.pathname) return null;
    if (!multi) {
      multi = KickRefinedMulti.create({
        experimental: settings.experimentalWorkspace,
        onDragStream: (e, meta, row) => startChannelDrag(e, meta, row, false, true),
        getChannels: () => {
          collectChannels();
          return channels;
        },
        onKeydown: handleShortcut,
        support,
        channelPanel,
        onWatchProfileVideo: watchLibraryVideo,
        onPreviewProfileClip: previewLibraryClip,
        onPopoutProfileMedia: popoutLibraryMedia,
        onDragProfileMedia: dragLibraryMedia
      });
      if (previewAudioActive) multi.setPreviewMuted(true);
    }
    return multi;
  }
  async function addWorkspaceClip(item, mode) {
    return (await workspace())?.addClip(item, mode) ?? false;
  }
  async function openMulti(channel) {
    const view = await workspace();
    if (!view) return;
    if (palette.open) closeSearch();
    if (settingsDialog.open) settingsDialog.close();
    view.open(
      channel ? [channel.slug] : [],
      KickRefinedChannelPage.routeSlug() || channelSlug(location.pathname, location.origin)
    );
  }

  let previewRequest = 0;
  async function previewLibraryClip(row, opener, restoreFocus) {
    if (!settings.enabled || disposed) return false;
    const request = ++previewRequest,
      path = location.pathname;
    if (!globalThis.KickRefinedClipPreview) await KickRefined.loadFeature('clip-preview-feature.mjs');
    if (disposed || !settings.enabled || request !== previewRequest || path !== location.pathname) return;
    clipPreview ||= KickRefinedClipPreview.create({
      loadChannel: (slug) => support.channel(slug),
      onActiveChange: (value, restore) => {
        previewAudioActive = value;
        multi?.setPreviewMuted(value, restore);
      }
    });
    return clipPreview.open(row, opener, restoreFocus);
  }
  function popoutLibraryMedia(row) {
    if (!settings.enabled || disposed) return false;
    const item = libraryPlayers.importItem({
      ...KickRefinedClips.mediaDetails(row),
      href: row.href,
      title: row.title,
      time: 0,
      paused: false,
      volume: 1
    });
    item.popout();
    return true;
  }
  function dragLibraryMedia(event, row) {
    const item = KickRefinedClips.parseClip(row.href) || KickRefinedClips.parseVOD(row.href);
    if (!settings.enabled || disposed || !item) {
      event.preventDefault();
      return;
    }
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'copy';
      event.dataTransfer.setData('text/uri-list', item.href);
    }
    return startClipDrag(event, {
      ...item,
      title: row.title,
      fromLibrary: true,
      pointer: !event.dataTransfer,
      commit: (mode) => watchLibraryVideo(row, mode)
    });
  }
  async function watchLibraryVideo(row, mode = 'alongside') {
    if (!settings.enabled || disposed) return false;
    let item;
    try {
      item = libraryPlayers.importItem({
        ...KickRefinedClips.mediaDetails(row),
        href: row.href,
        title: row.title,
        time: 0,
        paused: false,
        volume: 1
      });
      const added = await addWorkspaceClip(item, mode);
      if (!added) item.release();
      return added;
    } catch {
      item?.release();
      return false;
    }
  }
  async function watchResult(row, mode = 'alongside') {
    if (!row) return;
    if (row.type === 'channel') return openMulti(row);
    if (await watchLibraryVideo(row, mode)) {
      closeSearch();
      return;
    }
    const status = shadow.querySelector('#search-status');
    status.hidden = false;
    status.textContent = 'Could not add this video. Try again.';
    status.dataset.error = 'true';
  }

  function ensureSearch() {
    if (searchService) return Promise.resolve();
    if (globalThis.KickRefinedSearch) {
      searchService = KickRefinedSearch.create();
      return Promise.resolve();
    }
    return (searchLoad ??= KickRefined.loadFeature('search.js')
      .then(() => {
        if (!disposed) searchService = KickRefinedSearch.create();
      })
      .finally(() => {
        searchLoad = null;
      }));
  }
  async function changeSearchFilters(patch) {
    if (!searchService) {
      try {
        await ensureSearch();
      } catch {
        return;
      }
      if (disposed || !palette.open) return;
    }
    const q = searchQuery
      ? { ...searchQuery, channels: [...searchQuery.channels] }
      : KickRefinedSearch.parse('');
    const field = shadow.querySelector('#channel-search');
    if (patch.type && patch.type !== q.type) {
      if (q.channels.length) searchChannelContext = [...q.channels];
      if (patch.type !== 'channels' && !q.channels.length) {
        const candidate = q.terms.length === 1 ? q.terms[0].replace(/^@/, '').toLowerCase() : '';
        const exact = shown.find(
          (row) =>
            row.type === 'channel' &&
            (row.slug === candidate || row.title?.toLowerCase() === q.terms.join(' ').toLowerCase())
        );
        const matches = shown.filter((row) => row.type === 'channel'),
          unique =
            matches.length === 1 &&
            candidate &&
            (matches[0].slug.startsWith(candidate) || matches[0].title?.toLowerCase().startsWith(candidate))
              ? matches[0].slug
              : '';
        const inferred = exact?.slug || unique || (/^[a-z0-9_]{1,40}$/.test(candidate) ? candidate : '');
        q.channels = inferred
          ? [inferred]
          : searchChannelContext.length
            ? [...searchChannelContext]
            : [KickRefinedChannelPage.routeSlug() || channelSlug(location.pathname, location.origin)].filter(
                Boolean
              );
        if (inferred) q.terms = [];
      }
      q.type = patch.type;
      q.creator = '';
      if (q.type === 'channels') {
        q.channels = [];
        q.after = q.before = null;
        q.duration = null;
        q.time = 'all';
      } else {
        q.live = null;
      }
    }
    Object.assign(q, patch);
    if (Object.hasOwn(patch, 'channels') || q.channels.length) searchChannelContext = [...q.channels];
    searchFilters = explicitSearch ? null : { ...q, channels: [...q.channels] };
    field.value = KickRefinedSearch.serialize(q, { termsOnly: !explicitSearch });
    updateSearch(true);
  }
  function syncSearchFilters() {
    if (!searchQuery) return;
    const q = searchQuery,
      media = q.type !== 'channels';
    for (const button of palette.querySelectorAll('[data-search-type]')) {
      const value = String(button.dataset.searchType === q.type);
      if (button.getAttribute('aria-pressed') !== value) button.setAttribute('aria-pressed', value);
    }
    const field = shadow.querySelector('#channel-search'),
      placeholder = media
        ? `Search ${q.type === 'vods' ? 'recordings' : 'clips'}${q.channels.length ? ' from ' + q.channels.join(', ') : ''}…`
        : 'Search channels, clips or recordings…';
    if (field.placeholder !== placeholder) field.placeholder = placeholder;
    const filters = palette.querySelector('.search-media-filters');
    if (filters.hidden !== !media) filters.hidden = !media;
    // Native select popups preview choices before committing a change. Background
    // renders must not reset that preview or rebuild the open popup's options.
    for (const [id, value] of [
      ['search-scope', q.channels.join(',')],
      ['search-time', q.time],
      ['search-sort', q.sort]
    ]) {
      const field = shadow.querySelector('#' + id);
      if (shadow.activeElement !== field && field.value !== value) field.value = value;
    }
    for (const [id, value] of [
      ['search-category', q.category],
      ['search-creator', q.creator],
      ['search-min-views', q.views?.op === '>=' ? q.views.value : ''],
      ['search-max-duration', q.duration?.op === '<=' ? q.duration.value : '']
    ]) {
      const node = shadow.querySelector('#' + id);
      if (shadow.activeElement !== node && node.value !== String(value ?? ''))
        node.value = String(value ?? '');
    }
    shadow.querySelector('#search-live-only').checked = q.live === true;
    palette.querySelector('[data-search-creator]').hidden = q.type !== 'clips';
    palette.querySelector('[data-search-live]').hidden = media;
    for (const node of palette.querySelectorAll('[data-search-media]')) node.hidden = !media;
    const option = shadow.querySelector('#search-sort option[value="recent"]'),
      label = media ? 'Newest' : 'Relevance';
    if (option.textContent !== label) option.textContent = label;
  }
  function updateSearch(immediate = false) {
    nativeSearch?.sync(shadow.querySelector('#channel-search').value);
    if (!searchService) {
      if (!searchLoad)
        void ensureSearch()
          .then(() => {
            if (palette.open && !disposed) updateSearch();
          })
          .catch(() => {
            if (palette.open && !disposed) {
              searchError = 'Could not load search. Try again.';
              searchBusy = false;
              renderResults();
            }
          });
      if (!searchService) return;
    }
    const previousRows = searchRows;
    shown = [];
    selected = 0;
    searchRevision++;
    clearTimeout(searchTimer);
    searchService?.cancel();
    searchRows = [];
    searchMore = false;
    searchError = searchWarning = '';
    searchFailed = false;
    try {
      const text = shadow.querySelector('#channel-search').value;
      const { query, explicit } = KickRefinedSearch.parseInput(text, { allowUnscoped: true });
      explicitSearch = explicit;
      if (searchFilters && !explicit) {
        const merged = { ...searchFilters, terms: query.terms, exclude: query.exclude };
        searchQuery = KickRefinedSearch.parse(KickRefinedSearch.serialize(merged), { allowUnscoped: true });
      } else {
        searchFilters = null;
        searchQuery = query;
      }
    } catch (error) {
      searchQuery = null;
      searchError = error.message;
      searchBusy = false;
      renderResults();
      return;
    }
    searchRows = previousRows.filter(
      (row) =>
        ({ channel: 'channels', clip: 'clips', vod: 'vods' })[row.type] === searchQuery.type &&
        KickRefinedSearch.fits(row, searchQuery)
    );
    searchBusy =
      searchQuery.type === 'channels'
        ? searchQuery.terms.join(' ').trim().length >= KickRefinedSearch.minChannelQueryLength ||
          !!searchQuery.channels.length
        : !!searchQuery.channels.length;
    renderResults();
    if (searchBusy) {
      const revision = searchRevision;
      searchTimer = setTimeout(() => loadSearch(revision), immediate === true ? 0 : 140);
    }
  }
  async function loadSearch(revision, append = false, retryFailed = false) {
    if (
      !searchQuery ||
      (searchQuery.type !== 'channels' && !searchQuery.channels.length) ||
      revision !== searchRevision ||
      !palette.open
    )
      return;
    searchBusy = true;
    searchError = '';
    renderResults();
    try {
      const result = await searchService.search(searchQuery, { append, retryFailed });
      if (revision !== searchRevision || !palette.open) return;
      searchRows = result.rows;
      searchMore = result.more;
      searchWarning = result.warning || '';
      searchFailed = !!result.failedChannels?.length;
    } catch (error) {
      if (revision !== searchRevision || error.name === 'AbortError') return;
      searchError = error.message || 'Kick search is unavailable. Try again.';
      searchFailed = true;
    } finally {
      if (revision === searchRevision && palette.open) {
        searchBusy = false;
        renderResults();
      }
    }
  }
  function renderResults() {
    if (disposed || drag?.fromSearch) return;
    syncSearchFilters();
    const results = shadow.querySelector('#channel-results');
    const channelSearch = searchQuery?.type === 'channels',
      queryChanged = searchInputs[0] !== searchQuery;
    const inputs = [
      searchQuery,
      searchRows,
      channelSearch ? channels : null,
      channelSearch ? settings.pinned : null
    ];
    if (inputs.some((value, index) => value !== searchInputs[index])) {
      searchInputs = inputs;
      ({ shown, selected } = searchResults.render(results, {
        searchQuery,
        searchRows,
        channels,
        pins: settings.pinned,
        selected,
        selectedKey: shown[selected]?.key
      }));
    }
    const statusKey = JSON.stringify([
      shown.length,
      searchQuery?.type,
      searchQuery?.channels.length,
      searchBusy,
      searchError,
      searchWarning,
      searchMore,
      searchFailed
    ]);
    if (queryChanged || statusKey !== searchStatusKey) {
      searchStatusKey = statusKey;
      renderSearchStatus(results);
    }
    highlight(false);
  }
  function renderSearchStatus(results) {
    const shortQuery =
      searchQuery?.type === 'channels' &&
      !searchQuery.channels.length &&
      searchQuery.terms.join(' ').trim().length > 0 &&
      searchQuery.terms.join(' ').trim().length < KickRefinedSearch.minChannelQueryLength;
    if (!shown.length) {
      if (!emptySearch) {
        emptySearch = document.createElement('p');
        emptySearch.className = 'empty';
      }
      emptySearch.textContent = searchBusy
        ? 'Searching…'
        : searchError
          ? ''
          : shortQuery
            ? 'Type at least 3 characters to search all channels.'
            : searchQuery?.type === 'channels'
              ? 'No matching channels.'
              : searchQuery && !searchQuery.channels.length
                ? `Choose a channel to browse ${searchQuery.type === 'vods' ? 'VODs' : 'clips'}.`
                : `No matching ${searchQuery?.type || 'results'} loaded.`;
      if (emptySearch.parentNode !== results) results.append(emptySearch);
    } else emptySearch?.remove();
    shadow.querySelector('#result-count').textContent =
      `${shown.length} ${searchQuery?.type === 'vods' ? (shown.length === 1 ? 'VOD' : 'VODs') : searchQuery?.type === 'clips' ? (shown.length === 1 ? 'clip' : 'clips') : shown.length === 1 ? 'channel' : 'channels'}`;
    const status = shadow.querySelector('#search-status');
    status.textContent =
      searchError ||
      searchWarning ||
      (searchBusy
        ? 'Searching Kick...'
        : shortQuery && shown.length
          ? 'Showing sidebar matches. Type 3 characters to search all channels.'
          : '');
    status.hidden = !status.textContent;
    status.dataset.error = String(!!searchError);
    if ((searchError || searchFailed) && searchQuery) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'search-retry';
      retry.textContent = 'Retry';
      retry.disabled = searchBusy;
      retry.addEventListener('click', () => loadSearch(searchRevision, false, true));
      status.append(retry);
    }
    const more = shadow.querySelector('#search-more');
    more.hidden = !searchMore;
    more.disabled = searchBusy;
  }

  function highlight(scroll = true) {
    const option = shown[selected] ? shadow.getElementById(`kr-option-${selected}`) : null;
    if (option !== highlightedOption) {
      highlightedOption?.setAttribute('aria-selected', 'false');
      option?.setAttribute('aria-selected', 'true');
      highlightedOption = option;
    }
    const input = shadow.querySelector('#channel-search');
    if (option && input.getAttribute('aria-activedescendant') !== option.id)
      input.setAttribute('aria-activedescendant', option.id);
    else if (!option) input.removeAttribute('aria-activedescendant');
    if (scroll) option?.scrollIntoView({ block: 'nearest' });
  }

  function go(channel, { fromKeyboard = false } = {}) {
    channel = shown.find((row) => row.key === channel.key) || channel;
    if (
      drag ||
      (!fromKeyboard && lastDrop && performance.now() - lastDrop.time < 600 && lastDrop.slug === channel.slug)
    )
      return;
    closeSearch();
    multi?.close();
    if (channel.link?.isConnected) channel.link.click();
    else location.assign(channel.href || `/${encodeURIComponent(channel.slug)}`);
  }

  function markSidebarChanges(records) {
    for (const record of records) {
      const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      if (record.attributeName === 'data-testid' && target?.matches('a')) sidebarListDirty = true;
      const row = target?.closest(sidebarRowSelector);
      if (row && sidebar?.contains(row)) dirtySidebarRows.add(row);
      else if (record.type === 'childList' && !sidebarListDirty) {
        for (const nodes of [record.addedNodes, record.removedNodes])
          for (const node of nodes) {
            if (
              node.nodeType === 1 &&
              (node.matches(sidebarRowSelector) ||
                (node.firstElementChild && node.querySelector(sidebarRowSelector)))
            )
              sidebarListDirty = true;
          }
      }
    }
  }

  function updateSidebarRows(force = false) {
    if (!sidebar?.isConnected) return;
    markSidebarChanges(sidebarObserver.takeRecords());
    if (sidebarListDirty) {
      sidebarListDirty = false;
      sidebarRows = [...sidebar.querySelectorAll(sidebarRowSelector)];
      const currentRows = new Set(sidebarRows),
        sections = new Set();
      for (const row of draggableRows.keys()) if (!currentRows.has(row)) restoreDraggable(row);
      for (const row of sidebarRows) {
        dirtySidebarRows.add(row);
        if (row.dataset.testid?.startsWith('sidebar-recommended-channel-')) {
          const section = row.closest('section');
          if (section) sections.add(section);
        }
      }
      for (const section of sections)
        if (section.querySelector('[data-testid^="sidebar-following-channel-"]')) sections.delete(section);
      for (const section of recommendedSections) if (!sections.has(section)) delete section.dataset.krSection;
      for (const section of sections)
        if (section.dataset.krSection !== 'recommended') section.dataset.krSection = 'recommended';
      recommendedSections = sections;
    }
    for (const row of dirtySidebarRows) {
      const images = draggableRows.get(row)?.images;
      if (images)
        for (const [img, value] of images)
          if (!row.contains(img)) {
            restoreImageDrag(img, value);
            images.delete(img);
          }
      if (sidebar.contains(row) && row.matches(sidebarRowSelector)) {
        const slug = channelSlug(row.href, location.origin);
        sidebarDetails.set(row, { slug, ...describeChannel(row, slug), link: row });
        globalThis.KickRefinedPerf?.count('sidebar.rowReads');
      }
    }
    const rows = force ? sidebarRows : dirtySidebarRows;
    for (const row of rows) {
      if (!sidebar.contains(row) || !row.matches(sidebarRowSelector)) continue;
      if (settings.enabled) {
        let saved = draggableRows.get(row);
        if (!saved) {
          saved = { original: row.getAttribute('draggable'), images: new Map() };
          draggableRows.set(row, saved);
        }
        if (row.getAttribute('draggable') !== 'true') row.setAttribute('draggable', 'true');
        for (const img of row.querySelectorAll('img')) {
          if (!saved.images.has(img)) saved.images.set(img, img.getAttribute('draggable'));
          if (img.getAttribute('draggable') !== 'false') img.setAttribute('draggable', 'false');
        }
      } else restoreDraggable(row);
      const { slug, live } = sidebarDetails.get(row);
      const pinned = settings.pinned.includes(slug);
      if (row.dataset.krLive !== live) row.dataset.krLive = live;
      if (row.dataset.krPinned !== String(pinned)) row.dataset.krPinned = String(pinned);
    }
    dirtySidebarRows.clear();
  }

  function mountSidebar() {
    const next = document.getElementById('sidebar-wrapper');
    if (next === sidebar) return;
    observedSidebar.disconnect();
    sidebarObserver.disconnect();
    sidebar = next;
    for (const row of draggableRows.keys()) restoreDraggable(row);
    for (const section of recommendedSections) delete section.dataset.krSection;
    recommendedSections.clear();
    sidebarRows = [];
    dirtySidebarRows.clear();
    sidebarListDirty = true;
    if (!sidebar) return;
    observedSidebar.observe(sidebar);
    sidebarObserver.observe(sidebar, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [
        'href',
        'src',
        'srcset',
        'sizes',
        'alt',
        'class',
        'data-live',
        'data-status',
        'data-testid',
        'data-ds-icon'
      ]
    });
  }

  function stopTransition() {
    clearInterval(routeTimer);
    clearTimeout(routeTimeout);
  }
  function restoreImageDrag(img, value) {
    if (value === null) img.removeAttribute('draggable');
    else img.setAttribute('draggable', value);
  }
  function restoreDraggable(row) {
    const saved = draggableRows.get(row);
    if (!saved) return;
    if (saved.original === null) row.removeAttribute('draggable');
    else row.setAttribute('draggable', saved.original);
    for (const [img, value] of saved.images) restoreImageDrag(img, value);
    draggableRows.delete(row);
  }
  function endDrag({ committed = false } = {}) {
    const searchDrag = drag?.fromSearch;
    if (committed && drag?.batch) clearSelection();
    if (drag?.row) delete drag.row.dataset.krDragging;
    drag?.resize?.disconnect();
    cancelAnimationFrame(dragFrame);
    dragFrame = 0;
    delete root.dataset.krDragging;
    dragChip?.remove();
    dragChip = null;
    drag = null;
    dropTarget?.remove();
    dropTarget = null;
    if (palette) {
      delete palette.dataset.dragging;
      delete palette.dataset.cancelDrop;
    }
    if (searchDrag && palette) {
      lastDrop = { slug: shown[selected]?.slug, time: performance.now() };
      if (committed) closeSearch();
      else renderResults();
    }
  }
  function drawDrag() {
    dragFrame = 0;
    if (!drag || !dropTarget) return;
    // Pointer movement only writes a transform. Re-measure the target when its
    // geometry changes, rather than forcing layout for every dragover event.
    if (drag.measure) {
      drag.measure = false;
      const rect = drag.main.getBoundingClientRect(),
        style = getComputedStyle(drag.main),
        left = Math.max(0, rect.left + parseFloat(style.paddingLeft || 0)),
        top = Math.max(rect.top + parseFloat(style.paddingTop || 0), 0);
      drag.libraryBox = drag.library?.getBoundingClientRect();
      if (drag.studio) {
        drag.zoneKey = null;
        const { slug, player } = drag.context;
        drag.board = multi?.targets() || {
          initial: true,
          items: slug ? [{ key: slug, rect: player?.getBoundingClientRect() || rect }] : []
        };
        drag.origin = { left, top };
      }
      Object.assign(dropTarget.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${Math.max(0, Math.min(rect.right - parseFloat(style.paddingRight || 0), innerWidth) - left)}px`,
        height: `${Math.max(0, Math.min(rect.bottom, innerHeight) - top)}px`
      });
    }
    if (dragChip)
      dragChip.style.transform = `translate3d(${Math.max(8, Math.min(innerWidth - 208, drag.x + 16))}px,${Math.max(8, Math.min(innerHeight - 60, drag.y + 16))}px,0)`;
    if (drag.edgeScroll) {
      const target = drag.scrollTargets?.find((node) =>
        drag.edgeScroll < 0 ? node.scrollTop > 0 : node.scrollTop + node.clientHeight < node.scrollHeight - 1
      );
      if (target) {
        target.scrollTop += drag.edgeScroll;
        drag.measure = true;
        if (!dragFrame) dragFrame = requestAnimationFrame(drawDrag);
      }
    }
  }
  function resizeDrag() {
    if (drag) {
      drag.measure = true;
      if (!dragFrame) dragFrame = requestAnimationFrame(drawDrag);
    }
  }
  function trackDrag(event) {
    if (!drag) return;
    if (event.clientX || event.clientY) {
      drag.x = event.clientX;
      drag.y = event.clientY;
    }
    drag.preview.dataset.over = String(event.composedPath().includes(dropTarget) && !overLibrary(event));
    if (!dragFrame) dragFrame = requestAnimationFrame(drawDrag);
  }
  function overLibrary(event) {
    if (!drag?.library?.isConnected) return false;
    if (event.composedPath().includes(drag.library)) return true;
    const box = drag.libraryBox;
    return (
      !!box &&
      event.clientX >= box.left &&
      event.clientX < box.right &&
      event.clientY >= box.top &&
      event.clientY < box.bottom
    );
  }
  function startDrag(event) {
    if (!settings.enabled || !event.dataTransfer) return;
    const row = event.target.closest?.('#sidebar-wrapper a[data-testid*="-channel-"]');
    if (!row) return;
    updateSidebarRows();
    const details = sidebarDetails.get(row),
      slug = details ? details.slug : channelSlug(row.href, location.origin);
    startChannelDrag(event, details || { slug, ...describeChannel(row, slug) }, row, false);
  }
  function previewPlacement(e) {
    if (!drag?.board) return;
    const { board, slug, internal, origin, preview } = drag;
    const inside = ({ rect: r }) =>
      e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    const hit = board.items.find(inside);
    let side = 'center',
      label = 'Add stream',
      allowed = !board.full && !internal;
    const target = hit?.key;
    let left = 6,
      top = 6,
      width = 'calc(100% - 12px)',
      height = width;
    if (hit) {
      const r = hit.rect,
        x = (e.clientX - r.left) / r.width,
        y = (e.clientY - r.top) / r.height;
      const nearest = Math.min(x, 1 - x, y, 1 - y);
      if (nearest < 0.26)
        side = nearest === x ? 'left' : nearest === 1 - x ? 'right' : nearest === y ? 'above' : 'below';
      else if (board.initial) side = 'right';
      const halfX = side === 'left' || side === 'right',
        halfY = side === 'above' || side === 'below';
      left = r.left - origin.left + (side === 'right' ? r.width / 2 : 0);
      top = r.top - origin.top + (side === 'below' ? r.height / 2 : 0);
      width = r.width / (halfX ? 2 : 1) + 'px';
      height = r.height / (halfY ? 2 : 1) + 'px';
      if (board.initial) {
        const ratio = 16 / 9;
        const w = Math.min(
          r.width / (halfX ? 2 : 1) - 8,
          Math.max(0, (r.height / (halfY ? 2 : 1) - 36) * ratio + 2)
        );
        const h = (w - 2) / ratio + 36;
        left += (r.width / (halfX ? 2 : 1) - w) / 2;
        width = w + 'px';
        height = h + 'px';
      }
      allowed = internal || !board.full || side === 'center';
      label =
        side === 'center'
          ? (internal ? 'Swap with ' : 'Replace ') + target
          : (internal ? 'Move ' : 'Add ') + side;
    }
    const zoneKey = (target || '') + ':' + side;
    if (zoneKey === drag.zoneKey) return;
    drag.zoneKey = zoneKey;
    if (!allowed) label = board.full ? 'Full · drop in the center to replace' : 'Drop on another stream';
    if (target === slug || (!internal && board.items.some((item) => item.key === slug))) {
      label = 'Already in workspace';
      allowed = false;
    }
    if (board.locked) {
      label = 'Layout locked';
      allowed = false;
    }
    if (!board.items.length && !drag.initialAllowed) {
      allowed = false;
      label = 'Cannot add stream';
    }
    if (drag.batch) {
      const batch = drag.batch.filter((key) => !board.items.some((item) => item.key === key));
      allowed =
        !board.locked && batch.length > 0 && batch.length <= (board.available ?? 6 - board.items.length);
      label = allowed ? 'Add ' + batch.length + ' streams' : 'Selection does not fit';
      left = top = 6;
      width = height = 'calc(100% - 12px)';
      drag.placement = { batch };
    } else drag.placement = { target, side };
    if (allowed && hit && !drag.batch && board.project) {
      const panes = board.project(slug, target, side, internal),
        next = panes?.get(slug);
      if (next) {
        left = next.x - origin.left + 4;
        top = next.y - origin.top + 4;
        width = Math.max(0, next.w - 8) + 'px';
        height = Math.max(0, next.h - 8) + 'px';
        if ([...panes.values()].some((r) => r.w < 144 || r.h < 104)) {
          allowed = false;
          label = 'Too small · try another edge';
        }
      }
    }
    drag.allowed = allowed;
    dropTarget.setAttribute('aria-label', label);
    preview.dataset.allowed = String(allowed);
    Object.assign(preview.style, {
      left: left + 'px',
      top: top + 'px',
      right: 'auto',
      bottom: 'auto',
      width,
      height
    });
  }
  function startChannelDrag(event, meta, row, fromSearch = false, internal = false) {
    if (!settings.enabled || (!internal && !event.dataTransfer)) return;
    const slug = meta.slug,
      context = KickRefinedMultiLayout.findContext(),
      main = context?.main;
    if (!slug || !main) return;
    endDrag();
    drag = {
      slug,
      row,
      measure: true,
      fromSearch,
      internal,
      context,
      studio: settings.experimentalWorkspace
    };
    row.dataset.krDragging = 'true';
    if (fromSearch) {
      palette.dataset.dragging = 'true';
    }
    if (!internal) {
      event.dataTransfer.effectAllowed = 'copy';
      event.dataTransfer.setData('application/x-kick-refined-channel', slug);
      const href = `https://kick.com/${slug}`;
      event.dataTransfer.setData('text/uri-list', href);
      event.dataTransfer.setData('text/plain', href);
    }
    const preview = multi
      ? multi.dropPreview(slug, context)
      : KickRefinedMultiLayout.streamDropPreview(context.slug === slug, false);
    drag.main = main;
    drag.allowed = drag.initialAllowed = preview.allowed;
    if (drag.studio) preview.element.classList.add('studio-drop');
    if (drag.studio && !internal && !fromSearch && selectedStreams.has(slug) && selectedStreams.size > 1)
      drag.batch = [...selectedStreams.keys()];
    drag.resize = new ResizeObserver(resizeDrag);
    drag.resize.observe(main);
    root.dataset.krDragging = 'true';
    dropTarget = document.createElement('div');
    dropTarget.id = 'kr-multi-drop';
    dropTarget.setAttribute('role', 'region');
    dropTarget.setAttribute('aria-label', preview.element.getAttribute('aria-label'));
    dropTarget.style.cssText =
      'position:fixed;z-index:500;overflow:hidden;background:transparent !important;';
    const surface = document.fullscreenElement === main ? main : document.body;
    const sr = shadowRoot(dropTarget);
    sr.append(preview.element);
    drag.preview = preview.element;
    surface.append(dropTarget);
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    canvas.style.cssText = 'position:fixed;width:1px;height:1px;pointer-events:none';
    if (drag.studio) {
      if (!internal) sr.append(canvas);
    } else {
      dragChip = document.createElement('div');
      dragChip.id = 'kr-drag-chip';
      dragChip.style.cssText =
        'position:fixed;left:0;top:0;z-index:2147483646;pointer-events:none;background:transparent !important;';
      const chipRoot = shadowRoot(dragChip),
        chip = document.createElement('div');
      chip.className = 'drag-channel-chip';
      if (meta.image) {
        const image = document.createElement('img');
        image.src = meta.image;
        image.alt = '';
        chip.append(image);
      }
      const name = document.createElement('strong');
      name.textContent = meta.title || slug;
      chip.append(name);
      chipRoot.append(chip, canvas);
      surface.append(dragChip);
    }
    event.dataTransfer?.setDragImage(canvas, 0, 0);
    drag.x = event.clientX || row.getBoundingClientRect().right;
    drag.y = event.clientY || row.getBoundingClientRect().top;
    drawDrag();
    if (internal) {
      const session = drag;
      const move = (e) => {
        if (drag !== session) return;
        drag.x = e.clientX;
        drag.y = e.clientY;
        if (!dragFrame) dragFrame = requestAnimationFrame(drawDrag);
        previewPlacement(e);
        drag.preview.dataset.over = String(!!drag.placement?.target);
      };
      move(event);
      return {
        move,
        cancel() {
          if (drag === session) endDrag();
        },
        finish(e) {
          if (drag !== session) return;
          move(e);
          const { allowed, placement } = drag;
          endDrag();
          if (allowed && placement?.target) void multi?.drop(slug, context.slug, placement);
        }
      };
    }
    dropTarget.addEventListener('dragover', (e) => {
      if (drag) {
        e.preventDefault();
        previewPlacement(e);
        e.dataTransfer.dropEffect = drag.allowed ? 'copy' : 'none';
      }
    });
    dropTarget.addEventListener('drop', (e) => {
      if (!drag) return;
      e.preventDefault();
      e.stopPropagation();
      previewPlacement(e);
      const dropped = drag.slug,
        allowed = drag.allowed,
        placement = drag.placement;
      lastDrop = { slug: dropped, time: performance.now() };
      endDrag({ committed: allowed });
      if (allowed)
        void workspace().then((view) =>
          view?.drop(
            dropped,
            KickRefinedChannelPage.routeSlug() || channelSlug(location.pathname, location.origin),
            placement
          )
        );
    });
  }
  function startClipDrag(event, item) {
    if (
      !settings.enabled ||
      (!item.fromSearch &&
        !item.fromLibrary &&
        !item.fromWindow &&
        (!settings.chatClips || settings.textOnly)) ||
      !(KickRefinedClips.parseClip(item.href) || KickRefinedClips.parseVOD(item.href))
    )
      return;
    const context = KickRefinedMultiLayout.findContext(),
      main = context?.main;
    if (!main) return;
    endDrag();
    drag = {
      main,
      kind: 'clip',
      fromSearch: !!item.fromSearch,
      fromLibrary: !!item.fromLibrary,
      item,
      allowed: multi ? multi.canAddClip(item.id, context) : true,
      measure: true,
      x: event?.clientX ?? item.x ?? 0,
      y: event?.clientY ?? item.y ?? 0
    };
    if (item.fromLibrary)
      drag.library = event?.composedPath().find((node) => node.id === 'kr-channel-library');
    if (item.fromSearch) {
      palette.dataset.dragging = 'true';
    }
    drag.resize = new ResizeObserver(resizeDrag);
    drag.resize.observe(main);
    root.dataset.krDragging = 'true';
    dropTarget = document.createElement('div');
    dropTarget.id = 'kr-multi-drop';
    dropTarget.setAttribute('role', 'region');
    dropTarget.setAttribute('aria-label', 'Drop clip into workspace');
    dropTarget.style.cssText =
      'position:fixed;z-index:500;overflow:hidden;background:transparent !important;';
    const preview = document.createElement('div');
    preview.className = 'stream-drop-zone clip-drop-targets';
    preview.dataset.allowed = String(drag.allowed);
    drag.preview = preview;
    for (const [mode, label] of [
      ['alongside', 'Watch alongside'],
      ['featured', 'Watch featured']
    ]) {
      const zone = document.createElement('div');
      zone.className = 'clip-drop-choice';
      zone.dataset.placement = mode;
      zone.setAttribute('aria-label', label);
      preview.append(zone);
      zone.addEventListener('dragover', (e) => {
        e.preventDefault();
        if (!drag) return;
        e.dataTransfer.dropEffect = drag.allowed ? 'copy' : 'none';
        for (const choice of preview.children) choice.dataset.active = String(choice === zone);
      });
    }
    shadowRoot(dropTarget).append(preview);
    document.body.append(dropTarget);
    dragChip = document.createElement('div');
    dragChip.id = 'kr-drag-chip';
    dragChip.style.cssText =
      'position:fixed;left:0;top:0;z-index:2147483646;pointer-events:none;background:transparent !important;';
    const chipRoot = shadowRoot(dragChip),
      chip = document.createElement('div');
    chip.className = 'drag-channel-chip';
    const words = document.createElement('div'),
      name = document.createElement('strong');
    name.textContent = item.title || 'Kick clip';
    words.append(name);
    chip.append(words);
    chipRoot.append(chip);
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    chipRoot.append(canvas);
    canvas.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0';
    document.body.append(dragChip);
    if (!item.fromLibrary) event?.dataTransfer?.setDragImage(canvas, 0, 0);
    drawDrag();
    dropTarget.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (drag) e.dataTransfer.dropEffect = drag.allowed ? 'copy' : 'none';
    });
    dropTarget.addEventListener('drop', (e) => {
      if (!drag || drag.kind !== 'clip') return;
      e.preventDefault();
      e.stopPropagation();
      const mode = e.composedPath().find((node) => node.dataset?.placement)?.dataset.placement || 'alongside',
        allowed = drag.allowed;
      endDrag({ committed: allowed });
      if (allowed) {
        if (item.commit) item.commit(mode);
        else void addWorkspaceClip(item, mode);
      }
    });
    if (item.fromWindow || item.pointer) {
      const session = drag;
      const ancestors = [];
      for (let node = main; node; node = node.parentElement)
        if (
          node.scrollHeight > node.clientHeight + 1 &&
          /(auto|scroll)/.test(getComputedStyle(node).overflowY)
        )
          ancestors.push(node);
      session.scrollTargets = [...new Set([...ancestors, document.scrollingElement].filter(Boolean))];
      const locate = (event) => {
        if (drag !== session || !dropTarget) return null;
        cancelAnimationFrame(dragFrame);
        drawDrag();
        const box = dropTarget.getBoundingClientRect();
        const windowEvents = item.windowHost?.style.pointerEvents,
          dropDisplay = dropTarget.style.display;
        if (item.windowHost) item.windowHost.style.pointerEvents = 'none';
        dropTarget.style.display = 'none';
        let hit = document.elementFromPoint(event.clientX, event.clientY),
          overProfile = false;
        while (hit) {
          if (
            hit.id === 'kr-channel-library' ||
            hit.closest?.('.channel-profile-region,#kr-channel-root[data-profile-open]')
          ) {
            overProfile = true;
            break;
          }
          const next = hit.shadowRoot?.elementFromPoint(event.clientX, event.clientY);
          if (!next || next === hit) break;
          hit = next;
        }
        if (item.windowHost) item.windowHost.style.pointerEvents = windowEvents;
        dropTarget.style.display = dropDisplay;
        return !overProfile &&
          event.clientX >= box.left &&
          event.clientX <= box.right &&
          event.clientY >= box.top &&
          event.clientY <= box.bottom
          ? event.clientX < box.left + box.width / 2
            ? 'alongside'
            : 'featured'
          : null;
      };
      return {
        move(event) {
          if (drag !== session) return;
          session.x = event.clientX;
          session.y = event.clientY;
          session.edgeScroll = event.clientY < 44 ? -20 : event.clientY > innerHeight - 44 ? 20 : 0;
          const mode = locate(event);
          session.preview.dataset.over = String(!!mode);
          for (const zone of session.preview.children)
            zone.dataset.active = String(zone.dataset.placement === mode);
        },
        finish(event) {
          const mode = locate(event),
            allowed = !!mode && session.allowed;
          if (drag === session) endDrag({ committed: allowed });
          if (allowed) {
            if (item.commit) void item.commit(mode);
            else {
              const { windowHost, fromWindow, ...transfer } = item;
              void addWorkspaceClip(transfer, mode);
            }
          }
          return allowed;
        },
        cancel() {
          if (drag === session) endDrag();
        }
      };
    }
  }
  function updateRoute() {
    if (
      currentPath === location.pathname &&
      currentSearch === location.search &&
      currentHash === location.hash
    )
      return 0;
    const pathChanged = currentPath !== location.pathname,
      searchChanged = currentSearch !== location.search;
    currentSearch = location.search;
    currentHash = location.hash;
    clipPreview?.refresh();
    if (!pathChanged) return searchChanged ? PROFILE : 0;
    const priorProfile = KickRefinedChannelPage.routeSlug(currentPath);
    currentPath = location.pathname;
    sidebarPreview?.reset();
    endDrag();
    if (!priorProfile || priorProfile !== KickRefinedChannelPage.routeSlug())
      multi?.close({ restorePlayback: false });
    stopTransition();
    return ALL;
  }
  function checkRoute() {
    const tasks = updateRoute();
    if (tasks) scheduleRefresh(tasks);
  }
  function trackNavigation(event) {
    if (
      !settings.enabled ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = event.target.closest?.('a[href]');
    if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
    const slug = channelSlug(link.href, location.origin);
    if (!slug || link.pathname === location.pathname) return;
    stopTransition();
    // Keep route tracking independent of the native navigation.
    routeTimer = setInterval(checkRoute, 150);
    routeTimeout = setTimeout(stopTransition, 10000);
  }

  function refresh(tasks = ALL) {
    if (disposed || !document.body) return;
    tasks |= updateRoute();
    const rootChanged = root !== document.documentElement;
    root = document.documentElement;
    if (rootChanged || root.dataset.krEnabled !== String(settings.enabled)) {
      apply();
      tasks = ALL;
    }
    if (!host) {
      mount();
      tasks = ALL;
    }
    if (tasks === ALL) globalThis.KickRefinedPerf?.count('page.refreshes');
    if (tasks & SIDEBAR) {
      mountSidebar();
      updateSidebarRows();
      placeToolbar();
    }
    if (tasks & NAVIGATION) {
      markSearchFields();
      searchWindow.refresh();
    }
    if (tasks & MAIN) {
      globalThis.KickRefinedPerf?.count('page.mainRefreshes');
      support.refresh();
      discovery?.refresh(settings.enabled, { navigation: !!(tasks & NAVIGATION) });
    } else if (tasks & DISCOVERY_CARDS) {
      discovery?.refresh(settings.enabled, {
        cards: dirtyDiscoveryCards,
        removed: removedDiscoveryNodes,
        navigation: !!(tasks & NAVIGATION)
      });
    } else if (tasks & NAVIGATION) discovery?.refreshNavigation();
    dirtyDiscoveryCards.clear();
    removedDiscoveryNodes.clear();
    if (tasks & (MAIN | PROFILE)) {
      channelPanel.refresh();
      channelPage.refresh(settings.enabled);
      multi?.refresh();
    }
    if (tasks & (MAIN | SIDEBAR) && palette.open) {
      collectChannels();
      renderResults();
    }
    if (tasks & SIDEBAR) sidebarPreview?.schedule();
  }
  function markSearchFields() {
    nativeSearch?.refresh(settings.enabled);
    for (const input of document.querySelectorAll(
      'input[data-testid="search"],nav input[type="search"],nav input[aria-label*="Search"]'
    )) {
      let field = input.closest('[data-slot="input-group"]') || input.parentElement;
      for (let depth = 0; field && depth < 3; depth++, field = field.parentElement) {
        if (field.tagName === 'NAV' || field.tagName === 'FORM') break;
        if (
          field.classList.contains('border') ||
          field.classList.contains('border-2') ||
          field.querySelector('svg') ||
          (field === input.parentElement && !field.querySelectorAll('input')[1])
        ) {
          field.dataset.krSearchField = '';
          break;
        }
      }
    }
  }
  // Coalesce hidden navigation and sidebar churn without retaining detached cards.
  // The workspace still handles route changes, player teardown and audio immediately.
  function scheduleRefresh(tasks) {
    if (disposed) return;
    pendingRefresh |= tasks;
    if (document.hidden) {
      if (pendingRefresh & SIDEBAR) {
        dirtySidebarRows.clear();
        sidebarListDirty = true;
      }
      if (pendingRefresh & DISCOVERY_CARDS) {
        dirtyDiscoveryCards.clear();
        removedDiscoveryNodes.clear();
      }
      if (!(pendingRefresh & (MAIN | PROFILE))) return;
    }
    if (refreshTimer) return;
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      const next = document.hidden ? pendingRefresh & (MAIN | PROFILE) : pendingRefresh;
      pendingRefresh &= ~next;
      if (next) refresh(next);
    }, 180);
  }
  function pageChanged(records) {
    let tasks = updateRoute();
    if (
      root !== document.documentElement ||
      !host?.isConnected ||
      root.dataset.krEnabled !== String(settings.enabled)
    )
      tasks = ALL;
    if (sidebar !== document.getElementById('sidebar-wrapper')) tasks |= SIDEBAR;
    for (const record of records) {
      if (tasks === ALL) break;
      const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      if (target?.closest(ownedChrome) || sidebar?.contains(target)) continue;
      if (target?.closest(previewSurface)) {
        tasks |= PREVIEW;
        continue;
      }
      if (target?.closest('video,.z-controls')) continue;
      const discoveryCard =
        !(tasks & MAIN) &&
        globalThis.KickRefinedDiscovery?.route() &&
        target?.closest(KickRefinedDiscovery.streamCards);
      if (discoveryCard?.closest?.('main')) {
        dirtyDiscoveryCards.add(discoveryCard);
        tasks |= DISCOVERY_CARDS;
        for (const node of record.removedNodes || [])
          if (node.nodeType === 1) removedDiscoveryNodes.add(node);
        continue;
      }
      if (target?.closest(mainSurface)) tasks |= MAIN;
      if (target?.closest(navigationSurface)) tasks |= NAVIGATION;
      for (const nodes of [record.addedNodes, record.removedNodes])
        for (const node of nodes || []) {
          if (node.nodeType !== 1) continue;
          if (
            !(tasks & MAIN) &&
            (node.matches(mainSurface) || (node.firstElementChild && node.querySelector(mainSurface)))
          )
            tasks |= MAIN;
          if (
            !(tasks & NAVIGATION) &&
            (node.matches(navigationSurface) ||
              (node.firstElementChild && node.querySelector(navigationSurface)))
          )
            tasks |= NAVIGATION;
          if (
            !(tasks & PREVIEW) &&
            (node.matches(previewSurface) || (node.firstElementChild && node.querySelector(previewSurface)))
          )
            tasks |= PREVIEW;
        }
    }
    // The portaled tooltip needs its next animation frame even while page work is batched.
    if (tasks & PREVIEW) sidebarPreview?.schedule();
    if (tasks & (ALL | DISCOVERY_CARDS)) scheduleRefresh(tasks & (ALL | DISCOVERY_CARDS));
  }
  let unsubscribeDOM = () => {};

  function dispose() {
    clearTimeout(searchTimer);
    searchService?.destroy();
    searchWindow?.destroy();
    nativeSearch?.destroy();
    sidebarPreview?.reset();
    endDrag();
    for (const row of draggableRows.keys()) restoreDraggable(row);
    clearSelection();
    closeChannelMenu();
    disposed = true;
    settingsObserver?.stop();
    abort.abort();
    unsubscribeDOM();
    observedSidebar.disconnect();
    sidebarObserver.disconnect();
    multi?.destroy();
    clipPreview?.destroy();
    libraryPlayers?.destroy();
    clipBridge?.destroy();
    clips?.destroy();
    xPosts?.destroy();
    mediaCards?.destroy();
    replyPreviews?.destroy();
    notices?.destroy();
    checkouts?.destroy();
    discovery?.destroy();
    channelPage?.destroy();
    channelPanel?.destroy();
    support?.destroy();
    clearTimeout(refreshTimer);
    settingsStore.destroy();
    stopTransition();
  }
  function handleShortcut(e) {
    if (e.key === 'Escape') {
      previewRequest++;
      closeChannelMenu();
      if (!drag) clearSelection();
    }
    if (e.key === 'Escape' && drag) {
      e.preventDefault();
      endDrag();
      return;
    }
    const editable = e
      .composedPath()
      .some(
        (el) =>
          el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
      );
    if (
      (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === 'KeyK') ||
      (!editable && (e.ctrlKey || e.metaKey) && e.code === 'KeyK' && !e.altKey && !e.shiftKey)
    ) {
      e.preventDefault();
      palette.open && searchWindow.mode === 'floating' ? closeSearch() : openPalette();
    }
  }

  let settingsObserver;
  async function init() {
    if (disposed) return;
    settingsObserver = KickRefined.observeSettings(settingsStore.accept, () => {
      settingsStore.accept();
      globalThis.KickRefinedPerf?.count('settings.readErrors');
    });
    await settingsObserver.ready;
    if (disposed) return;
    apply();
    refresh();
    sidebarPreview = KickRefinedSidebarPreview.create({
      signal: abort.signal,
      enabled: () => settings.enabled,
      getChannel: (slug) => support.channel(slug)
    });
    const sharedMulti = KickRefined.parseMultiURL(location.href);
    if (sharedMulti) {
      void workspace()
        .then((view) => view?.open([], '', sharedMulti))
        .catch(() => {
          globalThis.KickRefinedPerf?.count('workspace.openErrors');
        });
    }
    unsubscribeDOM = KickRefinedDOM.subscribePage(pageChanged);
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden || !pendingRefresh) return;
        clearTimeout(refreshTimer);
        refreshTimer = null;
        const next = pendingRefresh;
        pendingRefresh = 0;
        refresh(next & DISCOVERY_CARDS ? next | MAIN : next);
      },
      { signal: abort.signal }
    );
    document.addEventListener(
      'load',
      (event) => {
        const row = event.target.closest?.(sidebarRowSelector);
        if (sidebar?.contains(row)) {
          dirtySidebarRows.add(row);
          scheduleRefresh(SIDEBAR);
        }
      },
      { capture: true, signal: abort.signal }
    );
    document.addEventListener('contextmenu', channelContext, { capture: true, signal: abort.signal });
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (channelMenu && !event.composedPath().includes(channelMenu)) closeChannelMenu();
      },
      { capture: true, signal: abort.signal }
    );
    document.addEventListener('dragstart', startDrag, { capture: true, signal: abort.signal });
    document.addEventListener('dragover', trackDrag, { capture: true, signal: abort.signal });
    document.addEventListener(
      'dragover',
      (event) => {
        if (drag?.fromLibrary && overLibrary(event)) {
          event.preventDefault();
          event.stopPropagation();
          event.dataTransfer.dropEffect = 'none';
        }
      },
      { capture: true, signal: abort.signal }
    );
    document.addEventListener(
      'drop',
      (event) => {
        if (drag?.fromLibrary && overLibrary(event)) {
          event.preventDefault();
          event.stopPropagation();
          endDrag();
        }
      },
      { capture: true, signal: abort.signal }
    );
    document.addEventListener('dragend', endDrag, { capture: true, signal: abort.signal });
    window.addEventListener('scroll', resizeDrag, { capture: true, passive: true, signal: abort.signal });
    window.addEventListener('resize', resizeDrag, { passive: true, signal: abort.signal });
    window.addEventListener('blur', endDrag, { signal: abort.signal });
    document.addEventListener(
      'click',
      (event) => {
        const row = event.target.closest?.('#sidebar-wrapper a[data-testid*="-channel-"]');
        if (
          row &&
          settings.enabled &&
          settings.experimentalWorkspace &&
          event.shiftKey &&
          event.button === 0
        ) {
          const slug = channelSlug(row.href, location.origin);
          if (slug) {
            event.preventDefault();
            event.stopImmediatePropagation();
            toggleSelected(row, slug);
            return;
          }
        }
        if (
          lastDrop &&
          performance.now() - lastDrop.time < 600 &&
          row &&
          channelSlug(row.href, location.origin) === lastDrop.slug
        ) {
          event.preventDefault();
          event.stopImmediatePropagation();
          lastDrop = null;
        }
      },
      { capture: true, signal: abort.signal }
    );
    document.addEventListener('click', trackNavigation, { capture: true, signal: abort.signal });
    document.addEventListener('keydown', handleShortcut, { signal: abort.signal });
    window.addEventListener('popstate', checkRoute, { signal: abort.signal });
    window.addEventListener('hashchange', checkRoute, { signal: abort.signal });
    window.navigation?.addEventListener('currententrychange', checkRoute, { signal: abort.signal });
    window.addEventListener('resize', () => scheduleRefresh(NAVIGATION | SIDEBAR | MAIN), {
      passive: true,
      signal: abort.signal
    });
  }
  window.addEventListener(
    'pagehide',
    (event) => {
      if (!event.persisted) dispose();
    },
    { signal: abort.signal }
  );

  let hydrationDeadline;
  function idleInit() {
    if (disposed) return;
    hydrationDeadline ??= performance.now() + 5000;
    const main = document.querySelector('main') || document.body;
    const title = document.querySelector('[data-testid="livestream-title"]');
    if (!KickRefinedDOM.isReady(main) || (title && !KickRefinedDOM.isReady(title))) {
      if (performance.now() < hydrationDeadline) {
        setTimeout(idleInit, 100);
        return;
      }
      // A changed React implementation must not disable the entire extension.
      void init();
      return;
    }
    if (document.documentElement.dataset.krChannelPending === 'true') {
      void init();
      return;
    }
    if ('requestIdleCallback' in window) requestIdleCallback(init, { timeout: 1000 });
    else setTimeout(init, 0);
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', idleInit, { once: true });
  else idleInit();
})();
