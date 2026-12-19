import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const context=vm.createContext({URL,Intl});
for(const file of ['shared','workspace-studio'])vm.runInContext(await readFile('extension/'+file+'.js','utf8'),context);
const {preset,fit,place}=context.KickRefinedStudio;
const {normalize,multiState}=context.KickRefined;
const box={x:0,y:0,w:1190,h:740};

test('workspace is opt-in and rejects malformed stored layouts',()=>{
  assert.equal(normalize().experimentalWorkspace,false);
  assert.equal(normalize({experimentalWorkspace:1}).experimentalWorkspace,false);
  assert.equal(normalize({experimentalWorkspace:true}).experimentalWorkspace,true);
  const channels=['a','b'];
  for(const tree of [['x',.4,'a','a'],['x',.4,'a','c'],['z',.4,'a','b'],['y',Infinity,'a','b']]){
    assert.equal(multiState({channels,studio:{mode:'custom',tree}}).studio.mode,'auto');
  }
});
test('each split layout fills the workspace without overlap for one to six sources',()=>{
  for(const mode of ['auto','grid','focus','cinema'])for(let n=1;n<=6;n++){
    const keys='abcdef'.slice(0,n).split('');
    const tree=preset(mode,keys,keys.at(-1),box.w,box.h);
    const {panes,height}=fit(tree,box);
    assert.equal(panes.size,n);
    let area=0;
    for(const [key,r] of panes){
      area+=r.w*r.h;
      assert.ok(Math.abs((r.w-10)*9/16-(r.h-44))<.001);
      for(const [other,t] of panes)if(key!==other){
        assert.ok(Math.min(r.x+r.w,t.x+t.w)-Math.max(r.x,t.x)<.001||Math.min(r.y+r.h,t.y+t.h)-Math.max(r.y,t.y)<.001);
      }
    }
    const width=Math.max(...[...panes.values()].map(r=>r.x+r.w))-Math.min(...[...panes.values()].map(r=>r.x));
    assert.ok(Math.abs(area-width*height)<.001);
  }
});
test('split, move, swap, replace and saved layout round-trip keep each stream unique',()=>{
  const keys=tree=>[...fit(tree,box).panes.keys()];
  let tree=place('a','b','a','left',false);
  tree=place(tree,'c','a','above',false);
  assert.deepEqual(keys(tree),['b','c','a']);
  tree=place(tree,'b','a','below',true);
  assert.deepEqual(keys(tree),['c','a','b']);
  tree=place(tree,'a','c','center',true);
  assert.deepEqual(keys(tree),['a','c','b']);
  tree=place(tree,'d','c','center',false);
  assert.deepEqual(keys(tree),['a','d','b']);
  const saved=multiState({channels:keys(tree),studio:{mode:'custom',tree}});
  assert.equal(JSON.stringify(saved.studio.tree),JSON.stringify(tree));
});

test('a previously uneven split adapts to actual video dimensions and controls',()=>{
  const tree=['x',.57,'a','b'];
  const {panes}=fit(tree,box);
  assert.equal(panes.get('a').w,panes.get('b').w);
  const metrics=new Map([['a',{aspect:4/3,chrome:82}],['b',{aspect:16/9,chrome:36}]]);
  const mixed=fit(tree,box,metrics);
  for(const [key,r] of mixed.panes){
    const {aspect,chrome}=metrics.get(key);
    assert.ok(Math.abs((r.w-10)/aspect-(r.h-8-chrome))<.001);
  }
});
