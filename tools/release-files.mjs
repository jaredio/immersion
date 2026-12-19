// Review new shipped assets explicitly. Unlisted development files stay local.
const common = [
  'channel-library.js', 'channel-offline.js', 'channel-page.js', 'channel-panel.js',
  'chat-clips.js', 'chat-frame.js', 'checkouts.js', 'clip-bridge.js',
  'clip-download-control.js', 'clip-download.js', 'clip-preview-feature.mjs', 'clip-preview.js',
  'clip-remux-worker.mjs', 'clip-remux.mjs', 'clip-replay.js', 'clip-tools.js',
  'content.js', 'deleted-chat.js', 'discovery.css', 'discovery.js',
  'dom.js', 'full-player-frame.js', 'lifetime.js', 'media-background.js',
  'media-data.js', 'media-embeds.js', 'moderation-bridge.js', 'moderation-notices.js',
  'multi-chat.js', 'multi-clip-tile.js', 'multi-directory.js', 'multi-fullscreen.js',
  'multi-layout.js', 'multi-metadata.js', 'multi-player-bus.js', 'multi-session.js',
  'multi-startup.js', 'multi-stream-player.js', 'multi-stream-tile.js', 'multi-viewport.js', 'multi-view.js',
  'multiview.js', 'native-search-bridge.js', 'native-search.js', 'notices.js',
  'page-ready.js', 'performance.js', 'player-controls.js', 'player-dom.js',
  'player-frame.js', 'player-state.js', 'polish.css', 'popup.html',
  'popup.js', 'preview-queue.js', 'privacy-background.js', 'profile-preview-feature.mjs',
  'profile-preview.js', 'profile.js', 'recorded-player.js', 'recorded-timeline.js',
  'reply-preview.js', 'scroll.js', 'search-window.js','search-results.js', 'search.js',
  'session-background.js', 'session-data.js', 'settings-background.js', 'settings-store.js',
  'shared.js', 'sidebar-preview.js', 'social-profile-background.js', 'social-profile-data.js',
  'stream-clock.js', 'support-data.js', 'support-form.css', 'support-frame.js',
  'support.js', 'telemetry-rules.json', 'theme-start.js', 'theme.css',
  'ui.css', 'ui.js', 'workspace-feature.mjs', 'workspace-studio.js', 'workspace-feed.js', 'x-background.js',
  'x-post-data.js', 'x-posts.js',
  'manifest.json', 'icons/16.png', 'icons/48.png', 'icons/128.png',
  'vendor/hls.light.mjs', 'vendor/hls-LICENSE.txt',
  'vendor/mediabunny.mjs', 'vendor/mediabunny-LICENSE.txt'
];

export async function releaseFiles(target) {
  if (!['chrome', 'firefox'].includes(target)) throw Error('Unknown browser target');
  return [...common, target === 'chrome' ? 'background.js' : 'support-background.js'].sort();
}
