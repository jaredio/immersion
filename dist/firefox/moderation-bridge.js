/* Read self-directed moderation events from the connection Kick already uses. */
(() => {
  if (window !== window.top && !/^\/popout\/[^/]+\/chat\/?$/.test(location.pathname)) return;

  const banEvent = 'App\\Events\\UserBannedEvent';
  const unbanEvent = 'App\\Events\\UserUnbannedEvent';
  const stateRequest = 'kick-refined:moderation-state-request';
  const stateEvent = 'kick-refined:moderation-state';
  const issuerKey = 'immersion:moderation-issuers';
  const accountName = /^[a-z0-9_]{1,40}$/i;
  const timestamp = value => typeof value === 'string' ? Date.parse(value) : NaN;
  const moderatorName = value => typeof value === 'string' && accountName.test(value) ? value : '';
  let watched;
  const parseJSON = value => {
    try { return JSON.parse(value); } catch { return null; }
  };

  function storedIssuers() {
    const entries = parseJSON(sessionStorage.getItem(issuerKey));
    return Array.isArray(entries) ? entries.filter(entry => entry?.kind === 'ban' ||
      (entry?.kind === 'timeout' && entry.until > Date.now())) : [];
  }

  function loadIssuer(scope) {
    try { return storedIssuers().find(entry => entry.scope === scope); } catch { return null; }
  }

  function rememberIssuer(issuer) {
    watched.issuer = issuer;
    try {
      const entries = storedIssuers().filter(entry => entry.scope !== watched.scope);
      if (issuer) entries.push({...issuer, scope: watched.scope});
      if (entries.length) sessionStorage.setItem(issuerKey, JSON.stringify(entries.slice(-24)));
      else sessionStorage.removeItem(issuerKey);
    } catch { /* The in-memory issuer also works with browser storage disabled. */ }
  }

  function matchesIssuer(issuer, state) {
    if (!issuer || issuer.kind !== state.kind || !moderatorName(issuer.moderator)) return false;
    const sameStart = issuer.started > 0 && issuer.started === state.started;
    if (issuer.started && state.started && !sameStart) return false;
    if (state.kind === 'timeout') return issuer.estimated ? sameStart : issuer.until === state.until;
    // If the event omitted its timestamp, confirm it against the next native ban state.
    return sameStart || (!issuer.started && state.started > 0 && Math.abs(state.started - issuer.received) < 15000);
  }

  function chatContext() {
    const chat = document.getElementById('chatroom-messages');
    if (!chat) return null;
    const key = Object.keys(chat).find(name => name.startsWith('__reactFiber$'));
    // Kick's chat and session providers supply the room and signed-in viewer.
    // Read those two fields from the mounted app at the time of the event.
    let room, queryClient, session;
    for (let fiber = chat[key]; fiber; fiber = fiber.return) {
      const {value, client} = fiber.memoizedProps || {};
      if (!room && Number.isSafeInteger(value?.chatroomId) && value.chatroomId > 0 &&
          accountName.test(value.channelSlug || '')) room = value;
      if (!session && typeof client?.getQueryData === 'function') {
        queryClient = client;
        session = client.getQueryData(['session']);
      }
      if (room && session) break;
    }
    return room && session?.status === 'authenticated' && session.user ? {room, client: queryClient, viewer: session.user} : null;
  }

  function send(type, details) {
    document.dispatchEvent(new CustomEvent(type, {detail: JSON.stringify(details)}));
  }

  function readState(context) {
    const {client, room} = context;
    const current = client.getQueryData(['Channel', 'me', room.channelId])?.data ??
      client.getQueryData(['Channel', 'me', room.channelSlug]);
    // An absent response is still loading. It cannot confirm a cleared timeout.
    if (!current || typeof current !== 'object') return;
    const ban = current.banned;
    if (!ban) return {kind: 'clear'};
    const moderator = moderatorName(ban.banned_by?.username ?? current.banned_by?.username);
    const parsedStart = timestamp(ban.banned_at ?? ban.created_at);
    const started = Number.isFinite(parsedStart) ? parsedStart : 0;
    if (ban.permanent === true) return {kind: 'ban', started, moderator};
    const until = timestamp(ban.expires_at);
    if (Number.isFinite(until)) return {kind: 'timeout', until, started, moderator};
  }

  function refreshState(context, publish = true) {
    const next = readState(context);
    if (!next) return;
    const {native: previous, lifted} = watched;
    if (publish && lifted && next.kind !== 'clear') return;
    if (publish && next.kind === 'clear') watched.lifted = false;
    if (next.kind === 'clear' && previous?.kind !== 'clear' && previous && matchesIssuer(watched.issuer, previous)) {
      rememberIssuer(null);
    } else if (matchesIssuer(watched.issuer, next)) {
      next.moderator ||= watched.issuer.moderator;
      if ((next.started && !watched.issuer.started) || watched.issuer.estimated) {
        rememberIssuer({...watched.issuer, started: next.started, until: next.until, estimated: false});
      }
    }
    if (JSON.stringify(next) === JSON.stringify(previous)) return;
    watched.native = next;
    if (!publish) return;
    const channel = context.room.channelSlug.toLowerCase();
    send(stateEvent, {kind: next.kind, until: next.until, moderator: next.moderator, channel});
    if (next.kind === 'clear' && previous?.kind === 'timeout' && previous.until <= Date.now() && !lifted) {
      send('kick-refined:moderation-notice', {kind: 'untimeout', channel, moderator: '', automatic: true});
    }
  }

  function stopWatching() {
    watched?.unsubscribe?.();
    watched = null;
  }

  function watchState(context = chatContext()) {
    if (!context) {
      stopWatching();
      send(stateEvent, {kind: 'clear', channel: ''});
      return;
    }
    const {room, client, viewer} = context;
    const scope = `${room.chatroomId}:${viewer.id ?? viewer.slug}`;
    if (watched?.scope === scope && watched.client === client) return;
    stopWatching();
    watched = {scope, client, native: null, lifted: false, issuer: loadIssuer(scope)};
    refreshState(context);
    watched.unsubscribe = client.getQueryCache?.().subscribe(event => {
      const key = event.query?.queryKey;
      if (event.type !== 'updated' || !Array.isArray(key) || event.action?.type !== 'success') return;
      if (key[0] === 'session') {
        watchState();
      } else if (key[0] === 'Channel' && key[1] === 'me' && (key[2] === room.channelId || key[2] === room.channelSlug)) {
        refreshState(context);
      }
    });
  }

  function handleEvent(envelope) {
    const publication = envelope?.push;
    const event = publication?.pub?.data ?? envelope;
    if (event?.event !== banEvent && event?.event !== unbanEvent) return;
    const context = chatContext();
    if (!context || (publication?.channel ?? envelope.channel) !== `chatrooms.${context.room.chatroomId}.v2`) return;
    const data = typeof event.data === 'string' ? parseJSON(event.data) : event.data;
    const target = data?.user;
    if (!target) return;
    const {viewer} = context;
    const matchesViewer = target.id != null && viewer.id != null
      ? String(target.id) === String(viewer.id)
      : typeof target.slug === 'string' && typeof viewer.slug === 'string' &&
        target.slug.toLowerCase() === viewer.slug.toLowerCase();
    if (!matchesViewer || typeof data.permanent !== 'boolean') return;

    watchState(context);
    const channel = context.room.channelSlug.toLowerCase();
    if (event.event === unbanEvent) {
      watched.lifted = true;
      rememberIssuer(null);
      // Record any stale native restriction before Kick invalidates its cache.
      refreshState(context, false);
      send('kick-refined:moderation-notice', {
        kind: data.permanent ? 'unban' : 'untimeout', channel,
        moderator: moderatorName(data.unbanned_by?.username)
      });
      return;
    }

    watched.lifted = false;
    const until = data.permanent ? 0 : timestamp(data.expires_at);
    const start = timestamp(data.banned_at ?? data.created_at);
    const duration = Number.isFinite(start) && until > start
      ? until - start
      : Number.isFinite(data.duration) && data.duration > 0 ? data.duration * 60000 : 0;
    const details = {
      kind: data.permanent ? 'ban' : 'timeout',
      channel,
      moderator: moderatorName(data.banned_by?.username),
      duration: data.permanent ? 0 : duration,
      until: Number.isFinite(until) ? until : data.permanent || !duration ? 0 : Date.now() + duration
    };
    rememberIssuer(details.moderator ? {
      kind: details.kind, moderator: details.moderator, until: details.until,
      started: Number.isFinite(start) ? start : 0, received: Date.now(),
      estimated: !data.permanent && !Number.isFinite(until)
    } : null);
    send('kick-refined:moderation-notice', details);
  }

  function receive(event) {
    if (!event.isTrusted || document.documentElement?.dataset.krEnabled !== 'true' ||
        typeof event.data !== 'string' ||
        (!event.data.includes('UserBannedEvent') && !event.data.includes('UserUnbannedEvent'))) return;
    // Centrifugo can batch JSON publications. Pusher sends one envelope.
    for (const line of event.data.split('\n')) handleEvent(parseJSON(line));
  }

  document.addEventListener(stateRequest, () => {
    if (document.documentElement?.dataset.krEnabled === 'true') watchState();
    else stopWatching();
  });
  window.addEventListener('pagehide', stopWatching);

  window.WebSocket = new Proxy(window.WebSocket, {
    construct(Socket, args, newTarget) {
      const socket = Reflect.construct(Socket, args, newTarget);
      const url = new URL(socket.url);
      if (url.protocol === 'wss:' &&
          /^(?:realtime\.[a-z0-9-]+\.platform\.kick\.com|ws-[a-z0-9-]+\.pusher\.com)$/.test(url.hostname)) {
        socket.addEventListener('message', receive);
      }
      return socket;
    }
  });
})();
