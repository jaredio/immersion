/* Preserve text from native chat rows while they remain mounted. */
(() => {
  const rowSelector = '[data-index]';
  const bodySelector = '[class~="group/message"] div.inline-flex + span[class~="leading-[1.55]"]';

  function messageText(body) {
    return [...body.childNodes].map(node =>
      node.getAttribute?.('data-emote-name') || node.textContent
    ).join('').trim();
  }

  function create({enabled = false} = {}) {
    const messages = new Map();
    let container;

    function forget(row) {
      messages.get(row)?.preview?.remove();
      messages.delete(row);
    }

    function update(row) {
      const body = container?.contains(row) && row.matches(rowSelector)
        ? row.querySelector(bodySelector)
        : null;
      const sender = body?.previousElementSibling.querySelector(':scope > div.inline-flex > button[data-prevent-expand]');
      if (!sender || body.closest(rowSelector) !== row) return forget(row);

      // Kick's virtual list keys rows by message ID. The index can shift as old
      // entries expire, so also require the same rendered sender and header.
      const username = sender.textContent;
      const header = body.previousElementSibling;
      let saved = messages.get(row);
      if (saved && (saved.sender !== sender || saved.username !== username || saved.header !== header)) {
        forget(row);
        saved = null;
      }

      if (body.classList.contains('font-normal')) {
        forget(row);
        const text = messageText(body);
        if (text) messages.set(row, {sender, username, header, text});
        return;
      }

      const notice = body.classList.contains('text-neutral') && body.firstElementChild;
      if (!saved || !notice?.classList?.contains('font-semibold') ||
          !/^Deleted by (?:a )?moderator$/i.test(notice.textContent.trim())) return forget(row);
      if (notice.nextElementSibling === saved.preview) return;

      // Keep the native notice available to assistive technology. The restored
      // text has no page links or controls.
      saved.preview?.remove();
      const preview = document.createElement('span');
      preview.dataset.krDeletedChat = '';
      preview.title = notice.textContent.trim();
      preview.textContent = saved.text;
      notice.after(preview);
      saved.preview = preview;
    }

    const subscription = KickRefinedDOM.subscribeChat({
      attributes: ['data-index'],
      characterData: true,
      onRows(rows) {
        for (const row of rows) update(row);
      },
      onContainer(next) {
        for (const row of messages.keys()) forget(row);
        container = next;
        for (const row of container?.querySelectorAll(rowSelector) || []) update(row);
      }
    });
    subscription.setEnabled(enabled);
    return subscription;
  }

  globalThis.KickRefinedDeletedChat = {create};

  // Start before document_idle. Kick can render and update live chat while
  // the rest of the page is still loading.
  const storage = (globalThis.browser || globalThis.chrome)?.storage;
  const initialSettings = globalThis.KickRefinedThemeSettings;
  if (!storage || !initialSettings) return;
  const subscription = create();
  let settingsChanged = false;
  let disposed = false;
  function apply(settings) {
    subscription.setEnabled(settings?.enabled !== false && settings?.deletedChat !== false);
  }
  function onSettingsChanged(changes, area) {
    if (area !== 'local' || !changes.settings) return;
    settingsChanged = true;
    apply(changes.settings.newValue);
  }
  storage.onChanged.addListener(onSettingsChanged);
  initialSettings.then(({settings}) => {
    if (!settingsChanged && !disposed) apply(settings);
  });
  window.addEventListener('pagehide', event => {
    if (event.persisted || disposed) return;
    disposed = true;
    storage.onChanged.removeListener(onSettingsChanged);
    subscription.destroy();
  });
})();
