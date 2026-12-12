/* Local chat moderation cards share the live alert design. */
(() => {
  const eventName = 'kick-refined:moderation-notice';
  const stateName = 'kick-refined:moderation-state';
  const stateRequest = 'kick-refined:moderation-state-request';
  const popoutPattern = /^\/popout\/([a-z0-9_]{1,40})\/chat\/?$/i;
  const popout = location.pathname.match(popoutPattern);
  if (window !== window.top && !popout) return;

  const cards = new Map();
  const reported = new Map();
  const account = /^[a-z0-9_]{1,40}$/i;
  const labels = {timeout: 'Timed out', ban: 'Banned', untimeout: 'Timeout lifted', unban: 'Unbanned'};
  const editorSelector = '#chat-input-wrapper [data-testid="chat-input"]';
  const bannedInputSelector = 'input[disabled][placeholder][class~="placeholder:text-coreAlphaLight-250"]';
  let stack, badgeNumber = 0;
  let timeout, ban, banLabel, countdown, countdownTimer, chat, editor, path, enabled;
  let unsubscribePage;

  function parse(input) {
    let data;
    try { data = JSON.parse(input); } catch { return null; }
    if (!Object.hasOwn(labels, data?.kind) && data?.kind !== 'clear') return null;
    if (typeof data.channel !== 'string' || (data.kind !== 'clear' && !account.test(data.channel))) return null;
    const number = value => Number.isFinite(value) && value > 0 ? value : 0;
    return {
      kind: data.kind, channel: data.channel.toLowerCase(),
      moderator: typeof data.moderator === 'string' && account.test(data.moderator) ? data.moderator : '',
      duration: number(data.duration), until: number(data.until),
      automatic: data.automatic === true
    };
  }

  function timeLabel({kind, duration, until}) {
    if (kind === 'ban') return 'Permanent';
    if (kind !== 'timeout') return '';
    if (duration > 0) {
      const seconds = Math.max(1, Math.round(duration / 1000));
      const units = [[86400, 'day'], [3600, 'hour'], [60, 'minute'], [1, 'second']];
      const parts = [];
      let remaining = seconds;
      for (const [size, unit] of units) {
        const count = Math.floor(remaining / size);
        if (count) parts.push(`${count} ${unit}${count === 1 ? '' : 's'}`);
        remaining %= size;
        if (parts.length === 2) break;
      }
      return parts.join(' ');
    }
    return until > Date.now() ? `Until ${new Date(until).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'})}` : '';
  }

  function countdownLabel(milliseconds) {
    let seconds = Math.ceil(milliseconds / 1000);
    const units = [[86400, 'd'], [3600, 'h'], [60, 'm'], [1, 's']];
    return units.flatMap(([size, suffix]) => {
      const count = Math.floor(seconds / size);
      seconds %= size;
      return count || suffix === 's' ? [`${count}${suffix}`] : [];
    }).join(' ');
  }

  function paintCountdown() {
    clearTimeout(countdownTimer);
    const remaining = (timeout?.until || 0) - Date.now();
    const placeholder = editor?.nextElementSibling;
    if (remaining <= 0 || !editor?.isConnected || !placeholder?.matches('div') ||
        document.documentElement?.dataset.krEnabled !== 'true') {
      countdown?.remove();
      countdown = null;
      return;
    }
    if (!countdown) {
      countdown = document.createElement('span');
      countdown.dataset.krTimeoutCountdown = '';
      countdown.setAttribute('role', 'timer');
      countdown.append(document.createElement('span'), document.createElement('span'));
      countdown.lastElementChild.append(document.createTextNode(''));
    }
    const issuer = timeout.moderator ? ` by ${timeout.moderator}` : '';
    const label = `Timed out${issuer} for `;
    if (countdown.firstElementChild.textContent !== label) countdown.firstElementChild.textContent = label;
    countdown.lastElementChild.firstChild.data = countdownLabel(remaining);
    if (placeholder.nextElementSibling !== countdown) placeholder.after(countdown);
    if (!document.hidden) countdownTimer = setTimeout(paintCountdown, ((remaining - 1) % 1000) + 1);
  }

  function paintBanLabel() {
    const scope = chat?.closest('#channel-chatroom') || (popout ? document : null);
    const input = ban?.moderator && enabled ? scope?.querySelector(bannedInputSelector) : null;
    const label = input ? `Banned by ${ban.moderator}` : '';
    if (banLabel && banLabel.input === input && banLabel.label === label && input.getAttribute('placeholder') === label) return;
    if (banLabel && banLabel.input.getAttribute('placeholder') === banLabel.label) {
      banLabel.input.setAttribute('placeholder', banLabel.original);
    }
    banLabel = null;
    if (input) {
      banLabel = {input, original: input.getAttribute('placeholder'), label};
      input.setAttribute('placeholder', label);
    }
  }

  function syncChatSurface() {
    const nextChat = document.getElementById('chatroom-messages');
    const nextEditor = document.querySelector(editorSelector);
    const nextPath = location.pathname;
    const nextEnabled = document.documentElement?.dataset.krEnabled === 'true';
    const changed = nextPath !== path || nextChat !== chat || nextEditor !== editor || nextEnabled !== enabled;
    if (changed) {
      if (!nextEnabled || (path && nextPath !== path)) timeout = ban = null;
      path = nextPath;
      chat = nextChat;
      editor = nextEditor;
      enabled = nextEnabled;
      document.dispatchEvent(new Event(stateRequest));
    }
    if (changed || (timeout && !countdown?.isConnected)) paintCountdown();
    if (ban || banLabel) paintBanLabel();
  }

  function syncRestriction(data) {
    if (data.kind === 'timeout' && data.until > Date.now()) {
      timeout = data;
    } else if (!data.channel || timeout?.channel === data.channel) {
      timeout = null;
    }
    if (data.kind === 'ban') {
      ban = data;
    } else if (!data.channel || ban?.channel === data.channel) {
      ban = null;
    }
    paintCountdown();
    paintBanLabel();
  }

  function remove(key) {
    const card = cards.get(key);
    if (!card) return;
    clearTimeout(card.timer);
    card.node.remove();
    cards.delete(key);
    if (!cards.size) { stack.remove(); stack = null; }
  }

  function startTimer(key, card) {
    if (document.hidden) return;
    card.started = performance.now();
    card.timer = setTimeout(() => remove(key), card.remaining);
  }

  function visibilityChanged() {
    paintCountdown();
    for (const [key, card] of cards) {
      if (document.hidden) {
        if (card.timer) card.remaining = Math.max(0, card.remaining - (performance.now() - card.started));
        clearTimeout(card.timer);
        card.timer = 0;
      } else if (!card.timer) startTimer(key, card);
    }
  }

  function show(data) {
    if (document.documentElement?.dataset.krEnabled !== 'true' || !document.body) return;
    const now = Date.now();
    for (const [key, time] of reported) if (now - time > 10000) reported.delete(key);
    const key = JSON.stringify(data);
    if (cards.has(key) || reported.has(key)) return;
    reported.set(key, now);
    if (cards.size === 3) remove(cards.keys().next().value);

    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'kr-moderation-notices';
      stack.toggleAttribute('data-popout', !!popout);
      stack.setAttribute('aria-live', 'polite');
      document.body.append(stack);
    }
    const node = document.createElement('div');
    node.dataset.krModerationNotice = '';
    const gradient = `kr-moderator-badge-${++badgeNumber}`;
    node.innerHTML = `<div class="kr-moderation-body">
      <span class="kr-moderation-icon"><svg viewBox="0 0 20 20" aria-hidden="true">
        <defs><linearGradient id="${gradient}" x1="-7.41" y1="27.41" x2="19" y2="1" gradientUnits="userSpaceOnUse"><stop stop-color="#0095ff"/><stop offset=".99" stop-color="#00c7ff"/></linearGradient></defs>
        <path fill="url(#${gradient})" fill-rule="evenodd" d="M17.88 1C18.5 1 19 1.5 19 2.13v15.75c0 .62-.5 1.12-1.12 1.12H2.13C1.5 19 1 18.5 1 17.88V2.13C1 1.5 1.5 1 2.13 1zm-7.76 1.68a.56.56 0 0 0-.8 0L5.7 6.31a.56.56 0 0 0 0 .8l.98.97c.22.21.57.21.8 0l.04-.05 1.32 1.33-5.83 5.83a1.25 1.25 0 0 0 1.77 1.77l5.83-5.84 1.33 1.33-.05.04a.56.56 0 0 0 0 .8l.97.97c.22.22.58.22.8 0l3.62-3.62a.56.56 0 0 0 0-.8l-.97-.97a.56.56 0 0 0-.8 0l-.04.04-1.32-1.32a1.25 1.25 0 0 0-1.77-1.77L11.05 4.5l.05-.05a.56.56 0 0 0 0-.8z"/>
      </svg></span>
      <div><strong class="kr-moderation-title"></strong><span class="kr-moderation-issuer"></span></div>
    </div><div class="kr-moderation-actions"><span class="kr-moderation-duration"></span>
      <button type="button" aria-label="Dismiss notification"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
    </div>`;
    const verb = data.automatic ? 'Timeout ended' : labels[data.kind];
    node.querySelector('.kr-moderation-title').textContent = `${verb} in ${data.channel}`;
    const issuer = node.querySelector('.kr-moderation-issuer');
    if (data.moderator) issuer.textContent = `By ${data.moderator}`;
    else issuer.remove();
    const duration = node.querySelector('.kr-moderation-duration');
    const label = timeLabel(data);
    if (label) duration.textContent = label;
    else duration.remove();
    node.querySelector('button').addEventListener('click', () => remove(key));
    const card = {node, remaining: 15000, timer: 0, started: 0};
    cards.set(key, card);
    stack.prepend(node);
    startTimer(key, card);
  }

  function receive(event) {
    const data = parse(event.detail);
    if (!data || data.kind === 'clear') return;
    syncChatSurface();
    syncRestriction(data);
    if (popout && window !== window.top &&
        (window.frameElement?.getAttribute('name') || window.name) === 'kick-refined-chat') {
      window.parent.postMessage({type: eventName, detail: event.detail}, location.origin);
    } else show(data);
  }

  function receiveState(event) {
    const data = parse(event.detail);
    if (data) syncRestriction(data);
  }

  function receiveFromFrame(event) {
    if (event.origin !== location.origin || event.data?.type !== eventName || !event.source) return;
    let frame;
    try { frame = event.source.frameElement; } catch { return; }
    if (!frame?.isConnected || frame.ownerDocument !== document ||
        frame.contentWindow !== event.source || frame.name !== 'kick-refined-chat') return;
    const data = parse(event.data.detail);
    const slug = new URL(frame.src).pathname.match(popoutPattern)?.[1].toLowerCase();
    if (data?.channel === slug && slug) show(data);
  }

  document.addEventListener(eventName, receive);
  document.addEventListener(stateName, receiveState);
  document.addEventListener('visibilitychange', visibilityChanged);
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    document.dispatchEvent(new Event(stateRequest));
    visibilityChanged();
  });
  if (window === window.top) window.addEventListener('message', receiveFromFrame);
  const storage = (globalThis.browser || globalThis.chrome)?.storage;
  function observeChatSurface() {
    unsubscribePage ??= KickRefinedDOM.subscribePage(syncChatSurface);
    syncChatSurface();
  }

  function onSettingsChanged(changes, area) {
    if (area !== 'local' || !changes.settings) return;
    if (changes.settings.newValue?.enabled === false) {
      for (const key of cards.keys()) remove(key);
      reported.clear();
      timeout = ban = null;
      paintCountdown();
      paintBanLabel();
    }
  }
  if (globalThis.KickRefinedDOM) observeChatSurface();
  storage?.onChanged.addListener(onSettingsChanged);
  window.addEventListener('pagehide', event => {
    for (const key of cards.keys()) remove(key);
    reported.clear();
    clearTimeout(countdownTimer);
    if (event.persisted) return;
    unsubscribePage?.();
    countdown?.remove();
    ban = null;
    paintBanLabel();
    storage?.onChanged.removeListener(onSettingsChanged);
    document.removeEventListener(eventName, receive);
    document.removeEventListener(stateName, receiveState);
    document.removeEventListener('visibilitychange', visibilityChanged);
    window.removeEventListener('message', receiveFromFrame);
  });
})();
