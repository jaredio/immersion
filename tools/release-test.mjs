import {runPython} from './python.mjs';
import assert from 'node:assert/strict';
import {writeFile,readFile,access,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {releaseFiles} from './release-files.mjs';
const token=`audit-unused-${Date.now()}`,owned=[];
try{
  const scratch = 'extension/' + token + '.js';
  await writeFile(scratch, '/* Unlisted development file */', {flag: 'wx'});
  owned.push(scratch);
  for(const browser of ['chrome','firefox'])for(const relative of [`${token}.js`,`vendor/${token}.txt`]){
    const file=`dist/${browser}/${relative}`;await writeFile(file,'unused release fixture',{flag:'wx'});owned.push(file);
  }
  execFileSync(process.execPath,['tools/build.mjs'],{stdio:'pipe',windowsHide:true});
  const pkg=JSON.parse(await readFile('package.json','utf8')),lock=JSON.parse(await readFile('package-lock.json','utf8'));
  assert.equal(lock.version,pkg.version);assert.equal(lock.packages[''].version,pkg.version);
  for(const browser of ['chrome','firefox'])assert.equal(JSON.parse(await readFile(`dist/${browser}/manifest.json`,'utf8')).version,pkg.version,'manifest version comes from package.json');
  const firefox=JSON.parse(await readFile('dist/firefox/manifest.json','utf8'));
  assert.ok(firefox.permissions.includes('https://web.kick.com/*'),'Firefox MV2 content scripts need explicit access to the replay server');
  for(const browser of ['chrome','firefox'])await assert.rejects(access(`dist/${browser}/${token}.js`),'build removes obsolete top-level assets');
  const expected=Object.fromEntries(await Promise.all(['chrome','firefox'].map(async browser=>[browser,await releaseFiles(browser)])));
  for (const [browser, files] of Object.entries(expected)) {
    assert.ok(!files.includes(token + '.js'), 'unlisted source files must stay out of the build');
    const manifest = JSON.parse(await readFile('dist/' + browser + '/manifest.json', 'utf8'));
    const resources = manifest.web_accessible_resources.flatMap(entry => entry.resources || entry);
    const required = [
      ...manifest.content_scripts.flatMap(group => [...(group.js || []), ...(group.css || [])]),
      ...(manifest.background.scripts || [manifest.background.service_worker]),
      ...resources, ...Object.values(manifest.icons),
      ...manifest.declarative_net_request.rule_resources.map(rule => rule.path)
    ];
    for (const file of required) assert.ok(files.includes(file), 'Missing manifest resource ' + file);
  }
  const verify=`import json,sys
from zipfile import ZipFile
from pathlib import Path
for browser, files in json.load(sys.stdin).items():
    with ZipFile('dist/immersion-'+browser+'.zip') as archive:
        actual, expected = set(archive.namelist()), set(files)
        assert actual == expected, (browser, actual ^ expected)
        for name in files:
            assert archive.read(name) == (Path('dist') / browser / name).read_bytes(), (browser, name)
`;
  runPython(['-c',verify],{input:JSON.stringify(expected),stdio:['pipe','pipe','pipe'],windowsHide:true});
  assert.equal(expected.chrome.includes('support-background.js'),false);
  assert.equal(expected.firefox.includes('background.js'),false);
  const archives=await Promise.all(['chrome','firefox'].map(async browser=>{
    const path=`dist/immersion-${browser}.zip`;
    return {path,bytes:await readFile(path)};
  }));
  execFileSync(process.execPath,['tools/build.mjs'],{stdio:'pipe',windowsHide:true});
  for(const {path,bytes} of archives)assert.ok(bytes.equals(await readFile(path)),path+' must be reproducible');
  console.log('PASS release inventories: obsolete assets pruned, nested leftovers excluded, exact ZIP contents verified');
}finally{for(const file of owned)await rm(file,{force:true});}
