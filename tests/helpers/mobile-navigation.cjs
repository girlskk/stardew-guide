'use strict';
const assert=require('node:assert/strict');

// Exercise the actual two-level mobile navigation: home owns module selection,
// and the current view button owns only that module's flat view list.
async function enterModule(page,domain,settled){
 const current=await page.evaluate(()=>location.hash.split('?')[0].replace(/^#\//,'').split('/')[0]);
 if(current===domain)return settled(page);
 await page.locator('#app-home-link').tap();
 await page.locator('#app-home').waitFor({state:'visible'});
 await page.waitForFunction(domain=>{const card=document.querySelector('[data-home-domain="'+domain+'"]');return card?.dataset.loadState==='ready'&&!card.disabled},domain,{timeout:90000});
 await page.locator('[data-home-domain='+JSON.stringify(domain)+']').tap();
 return settled(page);
}

async function menuRoute(page,hash,settled){
 const domain=hash.slice(2).split('/')[0];
 await enterModule(page,domain,settled);
 await page.locator('#app-mobile-location').tap();
 const entries=page.locator('#app-mobile-navigation [data-guide-route]');
 assert((await entries.count())>0,'The current module has real child views');
 assert((await entries.evaluateAll(nodes=>nodes.map(node=>node.dataset.guideRoute))).every(route=>route.startsWith('#/'+domain+'/')),'The child menu contains only its current module');
 const entry=page.locator('#app-mobile-navigation [data-guide-route='+JSON.stringify(hash)+']');
 assert.equal(await entry.count(),1,'One current-module route '+hash);
 await entry.tap();
 const frame=await settled(page);
 assert.equal(await page.evaluate(()=>location.hash),hash);
 assert.equal(await page.locator('#app-navigation-dialog').evaluate(node=>node.open),false);
 return frame;
}

async function scrollLastChild(page){
 await page.locator('#app-mobile-location').tap();const dialog=page.locator('#app-navigation-dialog');await dialog.waitFor({state:'visible'});
 const box=await dialog.boundingBox(),session=await page.context().newCDPSession(page);
 const x=Math.round(box.x+box.width/2),start=Math.round(box.y+box.height-36);
 try{
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y:start,radiusX:8,radiusY:8,force:1}]});
  for(let step=1;step<=12;step++){await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:start-step*18,radiusX:8,radiusY:8,force:1}]});await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)))}
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 }finally{await session.detach()}
 await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 const evidence=await dialog.evaluate(node=>{const last=node.querySelector('[data-guide-route]:last-child'),b=last.getBoundingClientRect(),d=node.getBoundingClientRect();return {dialog:{height:d.height,top:d.top,bottom:d.bottom,scrollHeight:node.scrollHeight,clientHeight:node.clientHeight},scrollTop:node.scrollTop,last:{hash:last.dataset.guideRoute,top:b.top,bottom:b.bottom},hit:last.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}});
 assert(evidence.dialog.height<=page.viewportSize().height-32+1&&evidence.scrollTop>0&&evidence.last.top>=evidence.dialog.top&&evidence.last.bottom<=evidence.dialog.bottom+1&&evidence.hit,'A real touch scroll reaches the final child view in the short landscape chooser: '+JSON.stringify(evidence));
 await page.locator('#app-navigation-close').tap();await page.waitForFunction(()=>!document.getElementById('app-navigation-dialog').open&&document.getElementById('app-mobile-location').getAttribute('aria-expanded')==='false');return evidence;
}

module.exports={enterModule,menuRoute,scrollLastChild};
