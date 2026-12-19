// The popup and in-page dialog share controls, layout and keyboard behavior.
(() => {
  // Keep the layout and markup in sync even when the browser reuses an older ui.css.
  const settingsStyles = `
#settings-dialog {
  width:min(544px,calc(100vw - 24px)); max-height:none; overflow:hidden;
  background:#121216; border-color:#ffffff1a; border-radius:18px;
  box-shadow:0 24px 90px #0009;
}
#settings-dialog::backdrop {background:#050507a8; backdrop-filter:blur(4px)}
.popup {width:392px; background:#121216}
.settings {
  --pad:24px; padding:0; display:flex; flex-direction:column; height:min(638px,calc(100dvh - 32px));
  font-size:13px; line-height:1.4; color:#f3f3f6; text-align:left; letter-spacing:normal;
}
.popup .settings {height:566px; --pad:18px}
.settings [hidden] {display:none!important}
.pref-head,.pref-foot,.pref-power,.pref-tabs button,.pref-foot button {
  display:flex; align-items:center; gap:9px;
}
.pref-head {flex:none; padding:20px var(--pad) 18px; gap:11px}
.pref-logo {width:30px; height:30px; color:var(--accent); flex:none}
.pref-head h1 {margin:0; font-size:20px; font-weight:650; letter-spacing:-.65px; line-height:1.2}
.pref-power {margin-left:auto; color:#b7b7c3; font-size:12px; cursor:pointer}
.pref-head .close {display:grid; place-items:center; margin:0 -5px 0 3px; padding:6px; border-radius:7px}
.pref-head .close svg {width:18px; height:18px}
.pref-head .close:hover {background:#ffffff0c; color:white}
.pref-tabs {display:flex; flex:none; padding:0 var(--pad); border-bottom:1px solid #ffffff12; gap:24px}
.pref-tabs button {
  justify-content:center; border:0; border-radius:0; padding:9px 2px 13px;
  font-weight:550; color:#a0a0b0; background:transparent; font-size:13px;
}
.pref-tabs button:hover {color:#f1f1f4}
.pref-tabs button[aria-selected=true] {color:var(--accent); box-shadow:inset 0 -2px var(--accent)}
.pref-tabs button svg {width:16px; height:16px}
.pref-body {min-height:0; flex:1; overflow:auto; overscroll-behavior:contain; scrollbar-width:thin; scrollbar-color:#404048 transparent; padding:0 var(--pad) 18px}
.pref-body h2 {margin:20px 0 9px; font-size:12px; font-weight:600; color:#b6b6c4; letter-spacing:.12px}
.pref-group {border:1px solid #ffffff0d; border-radius:12px; background:#1a1a20; overflow:hidden}
.pref-row {display:flex; align-items:center; gap:16px; margin:0 16px}
.pref-row + .pref-row {border-top:1px solid #ffffff0d}
.pref-row label {flex:1; cursor:pointer; padding:13px 0; color:#ececf1; font-weight:500}
.pref-row label span,.pref-info,#compat-status {display:block; color:#a4a4b4; font-size:12px; line-height:1.45; margin-top:3px; font-weight:400}
.pref-row:has(:disabled) {opacity:.5}
.pref-row:has(:disabled) label,.settings input:disabled {cursor:default}
.settings input[type=checkbox] {width:34px; height:20px; background-color:#3e3e49; border:0}
.settings input[type=checkbox]::after {width:14px; height:14px; left:3px; top:3px; background:#ededf2}
.settings:focus-within input[type=checkbox] {transition:background-color .15s}
.settings:focus-within input[type=checkbox]::after {transition:transform .15s}
#prefs-chat .pref-row label {padding-block:8px}
#prefs-chat h2 {margin-top:15px}
.settings input[type=checkbox]:checked {background:var(--accent)}
.settings input[type=checkbox]:checked::after {left:3px; transform:translateX(14px); background:#121216}
.settings #accent {display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px}
.settings #accent label {
  position:relative; display:flex; align-items:center; justify-content:center; gap:7px; min-height:44px;
  color:#d6d6df; font-size:12px; font-weight:500; background:#1a1a20;
  border:1px solid #ffffff0f; border-radius:10px; cursor:pointer;
}
.settings #accent label:hover {background:#24242c}
.settings #accent input {position:absolute; inset:0; width:100%; height:100%; margin:0; opacity:0; cursor:pointer}
.settings #accent label:has(:focus-visible) {outline:2px solid var(--swatch); outline-offset:2px}
.settings #accent label:has(:checked) {color:var(--swatch); border-color:color-mix(in srgb,var(--swatch) 55%,transparent); background:color-mix(in srgb,var(--swatch) 8%,#121216)}
.settings #accent span {display:grid; place-items:center; width:16px; height:16px; flex:none; background:var(--swatch); border-radius:50%; pointer-events:none}
.settings #accent svg {width:13px; height:13px; color:#131319; stroke-width:3; visibility:hidden}
.settings #accent input:checked + span svg {visibility:visible}
.pref-preview {
  width:var(--sample-width); max-width:100%; margin:auto; font-size:var(--sample-size);
  line-height:1.55; padding:14px 8px; background:#111116; color:#e1e1e8;
  border-inline:1px solid #ffffff0a; text-align:left; white-space:nowrap; overflow:hidden;
}
.pref-preview div {padding-inline:10px; overflow:hidden; text-overflow:ellipsis}
.pref-preview b {margin-right:6px; color:var(--accent); font-weight:650}
.pref-preview div + div b {color:#86baff}
.pref-sliders {display:grid; grid-template-columns:1fr 1fr; gap:24px; padding:16px; border-top:1px solid #ffffff0d}
.pref-slider {display:grid; grid-template-columns:1fr auto; align-items:center; gap:9px; min-width:0}
.pref-slider output {color:var(--accent); font-size:12px; font-weight:550}
.pref-slider input {grid-column:1/-1; margin:0; min-width:0; cursor:pointer; height:18px}
.pref-foot {
  flex:none; padding:14px var(--pad); border-top:1px solid #ffffff10; justify-content:space-between;
}
.pref-foot button,.pref-foot a,#export-stats {font-size:12px; padding:8px 11px; font-weight:550; line-height:1.3}
.pref-foot a {color:var(--accent); text-decoration:none; padding-right:0}
.pref-foot #reset {color:#aaaabb; background:transparent; border-color:transparent; margin-left:-9px; gap:6px}
.pref-foot #reset:hover {color:white; background:#ffffff09}
.pref-foot #open-multi {gap:6px; background:#24242b; border-color:#ffffff10}
.pref-foot #open-multi:hover {background:#30303b}
.pref-foot [role=status] {font-size:11px; color:#ffb5a5; text-align:center}
.pref-foot [role=status]:empty::before {content:'Saved locally'; color:#9797a6}
#export-stats {margin:0 16px 14px; color:var(--accent); background:#26262f}
#compat-status {border-top:1px solid #ffffff0d; padding:13px 16px; margin:0}
.pref-info {margin:18px 2px}
@media (max-width:480px) {
  .settings {--pad:14px}
  .pref-head {padding-block:15px}
  .pref-tabs {gap:12px; justify-content:space-between}
  .pref-tabs button {font-size:12px; gap:5px}
  .pref-sliders {padding:13px; gap:16px}
}
.popup .pref-tabs {gap:16px; justify-content:space-between}
.popup .pref-head {padding-block:15px}
.popup .pref-row label {padding-block:10px}
.popup .pref-body h2 {margin-top:14px}
.popup .pref-foot {padding-block:10px}
.popup #accent label {flex-direction:column; gap:4px; font-size:11px; padding:7px 0}
@media (max-width:480px) {
  .settings #accent label {flex-direction:column; gap:4px; font-size:11px; padding:7px 0}
}
@media (max-width:365px) {
  .pref-power span,.pref-tabs svg {display:none}
  .pref-head h1 {font-size:17px}
  .pref-sliders {grid-template-columns:1fr}
}
@media (prefers-reduced-motion:reduce) {
  .settings *,.settings *::after {transition:none!important}
}
`;

  const accents = [
    ['mint', 'Kick green', '#b0ff8c'],
    ['violet', 'Violet', '#b8a2ff'],
    ['blue', 'Ice blue', '#8bbcff'],
    ['neutral', 'Neutral', '#e4e4e7']
  ];
  const tabs = [
    ['appearance', 'Appearance', 'M4 4h16v12H4zM8 20h8m-4-4v4'],
    ['chat', 'Chat', 'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5'],
    ['privacy', 'Privacy', 'M12 3 4 6v5q0 6 8 10 8-4 8-10V6zM9 12l2 2 4-5']
  ];
  function icon(path) {
    return `<svg width="16" height="16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  }

  function toggle(id, title, hint = '') {
    return `<div class="pref-row">
      <label for="${id}">${title}${hint ? `<span id="${id}-help">${hint}</span>` : ''}</label>
      <input type="checkbox" id="${id}" aria-label="${title}" ${hint ? `aria-describedby="${id}-help"` : ''}>
    </div>`;
  }

  function slider(id, label, min, max, step) {
    return `<div class="pref-slider">
      <label for="${id}">${label}</label><output for="${id}"></output>
      <input id="${id}" type="range" min="${min}" max="${max}" step="${step}">
    </div>`;
  }

  function settingsForm(container, value, change, openMulti) {
    const inTab = !!container.getRootNode().host;
    const statusId = inTab ? 'save-status' : 'notice';
    container.innerHTML = `
      <style>${settingsStyles}</style>
      <header class="pref-head">
        <svg class="pref-logo" width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
          <rect x="2" y="4" width="28" height="24" rx="4" fill="none" stroke="currentColor" stroke-width="2"/>
          <path d="M16 15v7" stroke="currentColor" stroke-linecap="round" stroke-width="3.5"/>
          <circle cx="16" cy="10" r="1.9" fill="currentColor"/>
        </svg>
        <h1 id="settings-title">Immersion</h1>
        <label class="pref-power"><span></span><input id="enabled" type="checkbox" aria-label="Enable Immersion"></label>
        ${inTab ? `<button class="close" aria-label="Close settings">${icon('M6 6l12 12M6 18 18 6')}</button>` : ''}
      </header>
      <div class="pref-tabs" role="tablist" aria-label="Settings">
        ${tabs.map(([id, title, path]) => `<button role="tab" id="tab-${id}" aria-controls="prefs-${id}">${icon(path)}${title}</button>`).join('')}
      </div>
      <div class="pref-body">
        <section role="tabpanel" id="prefs-appearance" aria-labelledby="tab-appearance">
          <h2 id="accent-label">Accent color</h2>
          <div id="accent" role="radiogroup" aria-labelledby="accent-label">
            ${accents.map(([id, name, color]) => `<label style="--swatch:${color}">
              <input type="radio" name="accent" value="${id}"><span>${icon('m5 12 5 5L19 7')}</span>${name}
            </label>`).join('')}
          </div>
          <h2>Chat layout</h2>
          <div class="pref-group">
            <div class="pref-preview" aria-hidden="true">
              <div><b>river</b> That was close!</div>
              <div><b>nightowl</b> One more round?</div>
            </div>
            <div class="pref-sliders">
              ${slider('chatWidth', 'Chat width', 280, 440, 10)}
              ${slider('fontSize', 'Text size', 12, 18, 1)}
            </div>
          </div>
          <h2>Multiview</h2>
          <div class="pref-group">
            ${toggle('experimentalWorkspace', 'Experimental workspace', 'Drag to split or swap streams. Try Focus, Cinema and the audio mixer.')}
          </div>
          <h2>Sidebar</h2>
          <div class="pref-group">
            ${toggle('compact', 'Compact sidebar')}
            ${toggle('hideRecommended', 'Hide recommendations')}
          </div>
        </section>
        <section role="tabpanel" id="prefs-chat" aria-labelledby="tab-chat" hidden>
          <h2>Messages</h2>
          <div class="pref-group">
            ${toggle('performance', 'Lean chat', 'Scroll instantly and reduce motion.')}
            ${toggle('fastChat', 'Fast chat', 'Prioritize messages during busy streams. Experimental.')}
            ${toggle('deletedChat', 'Show deleted messages', 'Keep messages you already received and mark them in red.')}
          </div>
          <h2>Chat media</h2>
          <div class="pref-group">
            ${toggle('textOnly', 'Hide chat images', 'Hide emotes, badges and media previews.')}
            ${toggle('chatClips', 'Playable Kick clips')}
            ${toggle('xEmbeds', 'X posts and profiles', 'Public previews are provided by FxEmbed.')}
            ${toggle('mediaEmbeds', 'TikTok and YouTube videos')}
          </div>
        </section>
        <section role="tabpanel" id="prefs-privacy" aria-labelledby="tab-privacy" hidden>
          <h2>Privacy</h2>
          <div class="pref-group">
            ${toggle('blockTelemetry', 'Block Kick telemetry', 'Block known analytics and marketing trackers. Refresh Kick after changing this.')}
          </div>
          <h2>Diagnostics</h2>
          <div class="pref-group">
            ${toggle('diagnostics', 'Local performance diagnostics', 'Measure activity in this tab. No data leaves your browser.')}
            ${inTab && globalThis.KickRefinedPerf ? '<button id="export-stats">Export this tab’s diagnostics</button>' : ''}
            ${inTab ? '<p id="compat-status"></p>' : ''}
          </div>
          <p class="pref-info">Immersion stores preferences and saved multiview sessions in this browser.</p>
        </section>
      </div>
      <footer class="pref-foot">
        <button id="reset">${icon('M4 11a8 8 0 1 1 2 7M4 5v6h6')}Reset</button>
        <span role="status" id="${statusId}"></span>
        ${inTab ? '<button id="open-multi">Multiview ' + icon('M6 18 18 6M6 6h12v12') + '</button>' : '<a href="https://kick.com" target="_blank" rel="noreferrer">Open Kick ↗</a>'}
      </footer>`;

    const find = selector => container.querySelector(selector);
    const buttons = [...container.querySelectorAll('[role="tab"]')];
    function activate(tab) {
      for (const button of buttons) {
        const current = tab === button;
        button.setAttribute('aria-selected', String(current));
        button.tabIndex = current ? 0 : -1;
        find('#' + button.getAttribute('aria-controls')).hidden = !current;
      }
      find('.pref-body').scrollTop = 0;
    }
    for (const [index, button] of buttons.entries()) {
      button.addEventListener('click', () => activate(button));
      const navigate = event => {
        const next = {ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: buttons.length - 1}[event.key];
        if (next === undefined) return;
        event.preventDefault();
        const tab = buttons[(next + buttons.length) % buttons.length];
        activate(tab);
        tab.focus();
      };
      for (const type of ['keydown', 'kick-refined-keydown']) button.addEventListener(type, navigate);
    }
    activate(buttons[0]);
    find('#open-multi')?.addEventListener('click', openMulti);
    find('#export-stats')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(KickRefinedPerf.snapshot(), null, 2)], {type: 'application/json'});
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'immersion-diagnostics.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });

    function update(settings) {
      const color = accents.find(([id]) => id === settings.accent)[2];
      container.style.setProperty('--accent', color);
      container.style.setProperty('--sample-size', settings.fontSize + 'px');
      container.style.setProperty('--sample-width', (settings.chatWidth / 440 * 100) + '%');
      find('.pref-power span').textContent = settings.enabled ? 'Enabled' : 'Disabled';
      for (const input of container.querySelectorAll('input')) {
        if (input.type === 'radio') input.checked = input.value === settings.accent;
        else if (input.type === 'checkbox') input.checked = settings[input.id];
        else {
          input.value = settings[input.id];
          const pixels = settings[input.id] + 'px';
          find(`output[for="${input.id}"]`).value = pixels;
          input.setAttribute('aria-valuetext', pixels);
        }
      }
      for (const id of ['chatClips', 'mediaEmbeds', 'xEmbeds']) find('#' + id).disabled = settings.textOnly;
      if (inTab) find('#open-multi').disabled = !settings.enabled;
    }
    container.addEventListener('input', ({target}) => {
      if (target.type === 'radio') change({accent: target.value});
      else if (target.id) change({[target.id]: target.type === 'checkbox' ? target.checked : target.valueAsNumber});
    });
    update(value);
    return update;
  }
  globalThis.KickRefinedUI = {settingsForm};
})();
