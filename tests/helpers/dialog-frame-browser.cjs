'use strict';
module.exports=({assert,route,openClient,itemDialog,closeItem,press,focused,paint,frameCorner,refinementShot})=>{
 async function inventory(page,i){
  const checked=[],routes=['#/crops/planting/all','#/processing/devices','#/fish/prices','#/animals/farming','#/cooking/catalogue','#/combat/monsters/catalogue'];
  for(const hash of routes){
   const frame=await route(page,hash),dialogs=frame.locator('dialog[data-guide-dialog-close],dialog.guide-dialog-frame:not(.guide-mobile-panel)');
   for(let index=0;index<await dialogs.count();index++){
    const dialog=dialogs.nth(index),id=await dialog.getAttribute('id');await dialog.evaluate(node=>node.showModal());await dialog.waitFor({state:'visible'});const geometry=await frameCorner(dialog,i);await press(dialog.locator(':scope>.guide-dialog-close'),i);await dialog.waitFor({state:'hidden'});checked.push({hash,id,declaredFrame:await dialog.getAttribute('data-guide-dialog-close')!==null,geometry});
   }
   if(i.presentation==='mobile'){
    const entries=frame.locator('[data-guide-config]:visible');
    for(let index=0;index<await entries.count();index++){
     const trigger=entries.nth(index),before=await frame.evaluate(()=>structuredClone(GuidePage.current().preferences));await press(trigger,i);const dialog=frame.locator('dialog.guide-mobile-panel[open]');await dialog.waitFor({state:'visible'});const dialogId=await dialog.getAttribute('id'),geometry=await frameCorner(dialog,i),field=dialog.locator('input[type="search"]:visible,input[type="text"]:visible,input[type="number"]:visible').first();if(await field.count())await field.fill(await field.getAttribute('type')==='number'?(await field.inputValue()==='1'?'2':'1'):'__discarded_draft__');if(hash==='#/cooking/catalogue'&&index===0)await refinementShot(page,i,'configuration-frame','mobile');await press(dialog.locator(':scope>.guide-dialog-close'),i);await dialog.waitFor({state:'hidden'});assert.deepEqual(await frame.evaluate(()=>structuredClone(GuidePage.current().preferences)),before,'Frame close discards uncommitted configuration');await focused(frame,trigger);await press(trigger,i);await press(frame.locator('dialog.guide-mobile-panel[open]').getByRole('button',{name:'应用',exact:true}),i);await dialog.waitFor({state:'hidden'});assert.deepEqual(await frame.evaluate(()=>structuredClone(GuidePage.current().preferences)),before,'Opening again does not retain discarded draft');checked.push({hash,id:dialogId,configurationCancelAndApply:true,geometry});
    }
   }
  }
  let frame=await route(page,'#/crops/planting/all');const acquisition=frame.locator('.plant-acquisition-link:visible').first();await press(acquisition,i);let dialog=frame.locator('#plant-acquisition-dialog');await dialog.waitFor({state:'visible'});checked.push({id:'plant-acquisition-dialog',realAction:true,geometry:await frameCorner(dialog,i)});await press(dialog.locator(':scope>.guide-dialog-close'),i);await dialog.waitFor({state:'hidden'});await focused(frame,acquisition);
  frame=await route(page,'#/processing/devices');const equipment=frame.locator('.equipment-detail-link:visible').first();await press(equipment,i);dialog=frame.locator('#equipment-detail-dialog');await dialog.waitFor({state:'visible'});checked.push({id:'equipment-detail-dialog',realAction:true,geometry:await frameCorner(dialog,i)});await press(dialog.locator(':scope>.guide-dialog-close'),i);await dialog.waitFor({state:'hidden'});
  frame=await route(page,'#/processing/animals');const action=frame.locator('[data-atlas-route]:visible').first();await press(action,i);dialog=frame.locator('#animal-processing-atlas-detail');await dialog.waitFor({state:'visible'});checked.push({id:'animal-processing-atlas-detail',realAction:true,geometry:await frameCorner(dialog,i)});await press(dialog.locator(':scope>.guide-dialog-close'),i);await dialog.waitFor({state:'hidden'});await focused(frame,action);
  await openClient(page,frame,{id:'(O)194'});checked.push({id:'item-detail-dialog',realAction:true,geometry:await frameCorner(itemDialog(page),i)});await itemDialog(page).evaluate(dialog=>{GuideDialogChrome.scroller(dialog).scrollTop=999999});await refinementShot(page,i,'dialog-frame-bottom','mobile');await closeItem(page,i);
  if(i.presentation==='mobile'){
   const trigger=page.locator('#app-mobile-location');await press(trigger,i);dialog=page.locator('#app-navigation-dialog');await dialog.waitFor({state:'visible'});checked.push({id:'app-navigation-dialog',realAction:true,geometry:await frameCorner(dialog,i)});await press(dialog.locator(':scope>.guide-dialog-close'),i);await dialog.waitFor({state:'hidden'});await focused(page,trigger);
   await page.setViewportSize({width:844,height:390});await openClient(page,frame,{id:'(O)194'});await paint(page);checked.push({id:'item-detail-dialog',orientation:'landscape',geometry:await frameCorner(itemDialog(page),i)});await refinementShot(page,i,'dialog-frame-landscape','mobile');await closeItem(page,i);await page.setViewportSize({width:390,height:844});
  }
  assert(checked.length>=10,'All declared domain frames plus dynamic item/source/equipment/route frames are checked');return {checked,source:'Actual candidate frames; static frame ownership and real dynamic actions are recorded separately.'};
 }
 return [['dialog-frame-inventory',inventory]];
};
