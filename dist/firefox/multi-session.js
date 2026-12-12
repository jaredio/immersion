/* Normalized workspace storage, with burst coalescing and ordered writes. */
(() => {
  function snapshot(input) {
    const {multiState} = KickRefined;
    return {
      multiVolume: Number.isFinite(input.multiVolume) ? Math.max(0, Math.min(1, input.multiVolume)) : 1,
      multiview: multiState(input.multiview),
      multiToolbarHidden: input.multiToolbarHidden === true
    };
  }

  function create({storage = KickRefined.api.storage.local, onError = () => {}, onSessions=()=>{}, repository=null, delay = 100} = {}) {
    let pending = null;
    let timer = 0;
    let writes = Promise.resolve();
    let disposed = false;
    let sessionVersion=0,latestSessions=[];
    const api=KickRefined.api;
    const local=repository||(!api?.runtime?.sendMessage?KickRefinedSessionData.createRepository(storage):null);
    function changed(changes,area){if(!disposed&&area==='local'&&changes.multiSessions){sessionVersion++;latestSessions=KickRefinedSessionData.normalize(changes.multiSessions.newValue);onSessions(latestSessions);}}
    api?.storage?.onChanged?.addListener(changed);
    async function mutate(operation){
      if(disposed)throw Error('Session store closed');
      const version=sessionVersion;
      if(local){const sessions=await local.mutate(operation);return version===sessionVersion?sessions:latestSessions;}
      const result=await api.runtime.sendMessage({type:'immersion:session-mutation',operation});
      if(!result?.ok)throw Error('Could not save sessions');
      return version===sessionVersion?KickRefinedSessionData.normalize(result.sessions):latestSessions;
    }

    function flush() {
      clearTimeout(timer);
      timer = 0;
      if (!pending) return writes;
      const next = pending;
      pending = null;
      writes = writes.then(() => {globalThis.KickRefinedPerf?.count('storage.writes');return storage.set(next);}).catch(onError);
      return writes;
    }

    return {
      async load() {
        try {
          const version=sessionVersion;
          const raw = await storage.get(['multiview', 'multiSessions', 'multiToolbarHidden', 'multiVolume']);
          return {...snapshot(raw),multiSessions:version===sessionVersion?KickRefinedSessionData.normalize(raw.multiSessions):latestSessions, savedVolume: Number.isFinite(raw.multiVolume) && raw.multiVolume > 0 && raw.multiVolume <= 1};
        } catch { return {...snapshot({}), multiSessions:latestSessions, savedVolume: false}; }
      },
      save(input) {
        if (disposed) return;
        pending = snapshot(input);
        clearTimeout(timer);
        timer = setTimeout(flush, delay);
      },
      flush,
      upsertSession:session=>mutate({action:'upsert',session}),
      deleteSession:id=>mutate({action:'delete',id}),
      destroy() { disposed = true;api?.storage?.onChanged?.removeListener?.(changed); return flush(); }
    };
  }
  // Keep the picker and its pending actions independent of player rendering.
  function bindPicker({$, scope, store, getState, onLoad, onSave, notice}) {
    const picker = $('#multi-sessions');
    const nameField = $('#multi-name');
    const save = $('#multi-save');
    const remove = $('#multi-delete');
    let sessions = [], signature = '', busy = false;

    function updateButtons() {
      save.disabled = busy;
      remove.disabled = busy || !picker.value;
      for (const button of [save, remove]) button.setAttribute('aria-busy', String(busy));
    }

    function update(next) {
      sessions = next;
      const key = JSON.stringify(next.map(({id, name}) => [id, name]));
      if (key !== signature) {
        const selected = picker.value;
        picker.replaceChildren(new Option('Saved sessions…', ''),
          ...next.map(({name, id}) => new Option(name, id)));
        picker.value = next.some(item => item.id === selected) ? selected : '';
        signature = key;
      }
      updateButtons();
    }

    async function mutate(action, pending, success, failure) {
      busy = true;
      updateButtons();
      notice(pending);
      try {
        const next = await action();
        if (scope.disposed) return;
        update(next);
        notice(success);
        return true;
      } catch {
        if (!scope.disposed) notice(failure);
        return false;
      } finally {
        busy = false;
        if (!scope.disposed) updateButtons();
      }
    }

    scope.listen(save, 'click', async () => {
      if (busy) return;
      const name = nameField.value.trim().slice(0, 48);
      const state = KickRefined.multiState(getState());
      if (!name || !state.channels.length) return notice('Add a stream and name this session before saving.');
      const id = sessions.find(item => item.name === name)?.id || crypto.randomUUID();
      const saved = await mutate(() => store.upsertSession({id, name, state}),
        'Saving session...', 'Saved “' + name + '”.', 'Could not save this session.');
      if (saved && !scope.disposed) onSave();
    });
    scope.listen(picker, 'change', () => {
      updateButtons();
      const session = sessions.find(item => item.id === picker.value);
      if (!session) return;
      nameField.value = session.name;
      onLoad(KickRefined.multiState(session.state));
      notice('Loaded “' + session.name + '”.');
    });
    scope.listen(remove, 'click', () => {
      const id = picker.value;
      if (busy || !id) return;
      void mutate(() => store.deleteSession(id),
        'Deleting session...', 'Saved session deleted.', 'Could not delete this session.');
    });
    return {update};
  }
  globalThis.KickRefinedMultiSession = Object.freeze({create, bindPicker});
})();
