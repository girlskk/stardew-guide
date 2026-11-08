// Actual cooking filter/planning panel operations shared by browser checks.
'use strict';
const assert=require('node:assert/strict');
async function press(locator,touch){if(touch)await locator.tap();else await locator.click()}
async function open(frame,group,{touch=false}={}){
 assert(['filters','planning'].includes(group));
 if(!touch)return null;
 const trigger=frame.locator('[data-guide-config="cooking-'+group+'"]'),section=frame.locator('[data-guide-control-group="'+group+'"]');
 if(!await section.evaluate(node=>!!node.closest('dialog[open]')))await press(trigger,true);
 const modal=frame.locator('dialog.guide-mobile-panel[open]');assert.equal(await modal.count(),1);assert.equal(await modal.locator('[data-guide-control-group="'+group+'"]').count(),1);return modal;
}
async function close(frame,{apply=false,touch=false}={}){
 if(!touch)return;
 const modal=frame.locator('dialog.guide-mobile-panel[open]');if(!await modal.count())return;
 assert.equal(await modal.count(),1);await press(modal.locator('footer button').nth(apply?1:0),true);await modal.waitFor({state:'hidden'});
}
async function reset(frame,group,{touch=false}={}){await open(frame,group,{touch});await press(frame.locator(group==='planning'?'#cooking-plan-reset':'#cooking-reset'),touch);await close(frame,{apply:true,touch})}
async function restoreExclusions(frame,{touch=false}={}){await open(frame,'filters',{touch});const restore=frame.locator('#cooking-pair-exclusions').getByRole('button',{name:'恢复全部',exact:true});if(await restore.count())await press(restore,touch);await close(frame,{apply:true,touch})}
module.exports={open,close,reset,restoreExclusions,press};
