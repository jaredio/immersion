import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage();await page.setContent(await readFile('tests/chatbox-current.html','utf8'));
 for(const file of ['theme.css','polish.css'])await page.addStyleTag({path:`extension/${file}`});
 const send=page.locator('#send-message-button'),editor=page.locator('[data-testid="chat-input"]');
 assert.equal((await send.boundingBox())?.width,0,'collapsed send button leaves no padding gap');
 await send.evaluate(n=>n.classList.remove('w-0','invisible','opacity-0'));
 assert.equal((await send.boundingBox()).width,36,'visible icon send button stays compact');
 await editor.fill('A message\nwith another line');
 const bounds=await page.locator('#chat-input-wrapper').evaluate(n=>{const box=x=>{const r=x.getBoundingClientRect();return {left:r.left,right:r.right,bottom:r.bottom};};return {wrapper:box(n),editor:box(n.querySelector('[data-testid="chat-input"]')),identity:box(n.querySelector('[aria-label="Chat identity"]')),emotes:box(n.querySelector('[aria-label="Emotes"]'))};});
 assert.ok(bounds.identity.right<=bounds.editor.left,'identity does not overlap text');
 assert.ok(bounds.editor.right<=bounds.emotes.left,'text leaves room for emotes');
 assert.ok(Math.abs(bounds.identity.bottom-bounds.emotes.bottom)<1,'composer controls align');
 assert.ok(bounds.emotes.right<=bounds.wrapper.right,'controls fit the composer');
 await page.waitForFunction(()=>getComputedStyle(document.querySelector('[role="radio"][aria-checked="true"]')).color==='rgb(176, 255, 140)');
 const styles=await page.locator('[data-island]').evaluate(n=>({background:getComputedStyle(n).backgroundColor,detail:getComputedStyle(n.querySelector('[data-detail]')).backgroundColor,selected:getComputedStyle(n.querySelector('[aria-checked="true"]')).color,hidden:getComputedStyle(n.querySelector('[hidden]')).display}));
 assert.equal(styles.background,'rgb(14, 14, 17)');assert.equal(styles.detail,'rgb(22, 22, 27)');assert.equal(styles.selected,'rgb(176, 255, 140)');assert.equal(styles.hidden,'none');
 await page.getByRole('searchbox',{name:'Search active chatters'}).fill('viewer');assert.equal(await page.getByRole('searchbox').inputValue(),'viewer');assert.equal(await page.locator('[data-testid="pinned-message-content"] a').isVisible(),true);
 console.log('PASS current chatbox: collapsed and visible send states, multiline text and control alignment');
}finally{await browser.close();}
