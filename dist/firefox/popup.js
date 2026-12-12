(() => {
  const { normalize } = KickRefined;
  let settings, update;
  const store=KickRefinedSettings.create({delay:0,onUpdate:value=>{settings=value;update?.(value);},onError:()=>{document.querySelector('#notice').textContent='Could not save settings. Please try again.';},onSaved:()=>{document.querySelector('#notice').textContent='';}});
  function save(patch){store.patch(patch);}
  const preferences = KickRefined.observeSettings(value => {
    store.accept(value);
    if (update) return;
    update = KickRefinedUI.settingsForm(document.querySelector('#settings'), settings, save);
    document.querySelector('#reset').addEventListener('click', () => save({...normalize(), pinned: settings.pinned}));
  }, () => {
    document.querySelector('#notice').textContent = 'Settings unavailable. Try reloading the extension.';
  });
  window.addEventListener('pagehide', () => {
    preferences.stop();
    store.destroy();
  });
})();
