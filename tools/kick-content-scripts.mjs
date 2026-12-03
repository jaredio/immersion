import {readFileSync} from 'node:fs';

const features=['workspace-feature.mjs','clip-preview-feature.mjs','profile-preview-feature.mjs'];
const imports=[...new Set(features.flatMap(entry=>
  [...readFileSync(new URL('../extension/'+entry,import.meta.url),'utf8').matchAll(/^import '\.\/([\w.-]+)';$/gm)].map(match=>match[1])
))];
export const contentFeatureResources=[...features,...imports];

// Browser fixtures that inject document-idle scripts also need their document-start dependencies.
export function kickIdleScripts(manifest, entry='content.js'){
  const dom=manifest.content_scripts.find(group=>group.run_at==='document_start'&&group.js?.includes('dom.js'));
  const shared=manifest.content_scripts.find(group=>group.js?.includes('player-controls.js')&&group.matches.includes('https://kick.com/*'));
  const idle=manifest.content_scripts.find(group=>group.run_at==='document_idle'&&group.js?.includes(entry));
  return [...(dom?.js || []),...shared.js,...idle.js.slice(0,-1),...(entry==='content.js'?imports:[]),idle.js.at(-1)];
}
