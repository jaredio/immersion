/* Reconcile result nodes by key so unchanged rows keep focus and drag state. */
(() => {
  function create({ onHover, go, startChannelDrag, startClipDrag, watchResult }) {
    let searchOptions = new Map();
    function render(results, { searchQuery, searchRows, channels, pins, selected, selectedKey }) {
      const rows = new Map();
      if (searchQuery?.type === 'channels')
        for (const channel of channels) {
          const row = { type: 'channel', key: 'channel:' + channel.slug, views: null, ...channel };
          if (KickRefinedSearch.fits(row, searchQuery)) rows.set(row.key, row);
        }
      for (const row of searchRows) {
        const local = rows.get(row.key);
        rows.set(row.key, {
          ...local,
          ...row,
          link: local?.link || null,
          section: local?.section || row.section,
          image: row.image || local?.image || ''
        });
      }
      const shown =
        searchQuery?.type === 'channels'
          ? KickRefinedSearch.rank([...rows.values()], searchQuery, pins).slice(
              0,
              KickRefinedSearch.resultLimit
            )
          : [...rows.values()];
      const retained = shown.findIndex((row) => row.key === selectedKey);
      if (retained >= 0) selected = retained;
      selected = Math.max(0, Math.min(selected, shown.length - 1));
      const nextOptions = new Map(),
        pinned = new Set(pins);
      for (const [index, channel] of shown.entries()) {
        const isPinned = channel.type === 'channel' && pinned.has(channel.slug);
        const {
          type,
          title,
          live,
          image,
          section,
          category,
          slug,
          creator,
          created,
          duration,
          streamTitle,
          views,
          viewers
        } = channel;
        const signature = JSON.stringify([
          type,
          title,
          live,
          image,
          section,
          category,
          slug,
          creator,
          created,
          duration,
          streamTitle,
          views,
          viewers,
          isPinned
        ]);
        let entry = searchOptions.get(channel.key);
        if (entry?.signature !== signature) {
          entry?.option.remove();
          entry = { channel, index, signature, option: null };
          entry.option = createSearchOption(entry, isPinned);
        }
        entry.channel = channel;
        entry.index = index;
        const id = `kr-option-${index}`;
        if (entry.option.id !== id) entry.option.id = id;
        nextOptions.set(channel.key, entry);
      }
      for (const [key, entry] of searchOptions) if (!nextOptions.has(key)) entry.option.remove();
      let cursor = results.firstChild;
      for (const { option } of nextOptions.values()) {
        if (option !== cursor) results.insertBefore(option, cursor);
        cursor = option.nextSibling;
      }
      searchOptions = nextOptions;
      return { shown, selected };
    }
    function createSearchOption(entry, pinned) {
      const { channel } = entry;
      const option = KickRefinedSearchWindow.optionFor(channel, pinned);
      option.addEventListener('pointermove', () => {
        onHover(entry.index);
      });
      option.addEventListener('click', () => go(entry.channel));
      if (channel.type === 'channel') {
        option.draggable = true;
        option.title = 'Drag into the workspace to watch together';
        option.addEventListener('dragstart', (event) => startChannelDrag(event, entry.channel, option, true));
      }
      if (channel.type === 'clip' || channel.type === 'vod') {
        option.draggable = true;
        option.title = 'Drag into the workspace';
        option.addEventListener('dragstart', (event) => {
          const row = entry.channel;
          const parsed = KickRefinedClips.parseClip(row.href) || KickRefinedClips.parseVOD(row.href);
          if (!parsed) return;
          event.dataTransfer.effectAllowed = 'copy';
          event.dataTransfer.setData('text/uri-list', parsed.href);
          startClipDrag(event, {
            ...parsed,
            title: row.title,
            fromSearch: true,
            commit: (mode) => watchResult(row, mode)
          });
        });
      }
      return option;
    }

    return { render };
  }
  globalThis.KickRefinedSearchResults = Object.freeze({ create });
})();
