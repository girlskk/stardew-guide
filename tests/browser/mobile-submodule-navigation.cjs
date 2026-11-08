// Same-batch artifact acceptance for the two-level mobile navigation.
// Windows Chrome viewport/touch simulation; no Android device or timing claim.
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {readHandbook}=require('../helpers/read-handbook.cjs');
const {listenHttp}=require('../helpers/listen-http.cjs');
const {enterModule,scrollLastChild}=require('../helpers/mobile-navigation.cjs');
const args={};
for(let i=2;i<process.argv.length;i+=2){
 const key=process.argv[i]?.slice(2);
 assert(process.argv[i]?.startsWith('--')&&['candidate','build-root','reports-root','output','temp','playwright','chrome','visual-output','profiles','protocols','cases'].includes(key)&&process.argv[i+1]&&!args[key],'Explicit unique --name value arguments required');
 args[key]=process.argv[i+1];
}
for(const key of ['candidate','build-root','reports-root','output','temp','playwright','chrome'])assert(args[key],'Missing --'+key);
const candidate=path.resolve(args.candidate),bytes=fs.readFileSync(candidate),book=readHandbook(candidate);
const {chromium}=require(path.resolve(args.playwright)),output=path.resolve(args.output),temporary=path.resolve(args.temp);
const profiles=(args.profiles||'vanilla,modded').split(','),protocols=(args.protocols||'file,http').split(',');
for(const value of profiles)assert(['vanilla','modded'].includes(value));
for(const value of protocols)assert(['file','http'].includes(value));
const cases=args.cases?args.cases.split(','):null;
const menuViews={crops:['planting','woody','year','honey','aging','info'],processing:['devices','crops','animals','fish','info'],fish:['prices','sites','smoking','ponds','info'],animals:['farming','products','slime','info'],cooking:['catalogue','ingredients','pairing','info'],combat:['equipment','locations','forging','monsters','skills','info']};
const domainLabels={crops:'作物',processing:'加工',fish:'鱼类',animals:'动物',cooking:'料理',combat:'战斗'};
const portrait={width:390,height:844},narrow={width:320,height:740},landscape={width:844,height:390},desktop={width:1366,height:900};
const previous=fs.existsSync(output)?JSON.parse(fs.readFileSync(output,'utf8')):null;
const report={schemaVersion:1,batch:'mobile-submodule-navigation',startedAt:new Date().toISOString(),artifact:{path:candidate,bytes:bytes.length,format:book.rawPayload.format},buildRoot:path.resolve(args['build-root']),reportsRoot:path.resolve(args['reports-root']),environment:{platform:process.platform,node:process.version,playwright:require(path.join(path.resolve(args.playwright),'package.json')).version,chromeExecutable:path.resolve(args.chrome),headless:true,viewports:{portrait,narrow,landscape,desktop},isMobile:true,hasTouch:true,deviceScaleFactor:1,locale:'zh-CN',timezoneId:'Asia/Shanghai'},selection:{profiles,protocols,cases},scope:'Actual declared index without source overlays; six current modules and all applicable child views; file/HTTP × vanilla/modded; desktop width restoration within the same touch context is not a desktop-device claim.',previousAttempts:previous?.checks?.some(row=>row.status==='failed')?[...(previous.previousAttempts||[]),{startedAt:previous.startedAt,finishedAt:previous.finishedAt,artifact:previous.artifact,selection:previous.selection,counts:previous.counts,failures:previous.checks.filter(row=>row.status==='failed').map(row=>({protocol:row.protocol,profile:row.profile,id:row.id,error:row.error.split('\n')[0]}))}]:[],checks:[],pageErrors:[],consoleErrors:[],failedRequests:[],visualFrames:[]};
fs.mkdirSync(path.dirname(output),{recursive:true});fs.mkdirSync(temporary,{recursive:true});
const save=()=>fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
const paint=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
async function settled(page){
 await page.waitForFunction(()=>{
  const [domain,view,part]=location.hash.split('?')[0].replace(/^#\//,'').split('/');
  const kind=domain==='crops'?'planting':domain==='processing'?view==='animals'?'animals':view==='fish'?'fish':'processing':domain;
  const expectedView=domain==='processing'?view==='info'?'info':view==='animals'?'catalogue':view==='devices'?'devices':'processing':view;
  const frame=document.querySelector('#app-content iframe:not([hidden])'),api=frame?.contentWindow.GuidePage;
  if(!document.getElementById('app-home').hidden||!document.getElementById('app-loading').hidden||frame?.dataset.guideFrameKind!==kind||!api?.isActive()||frame.contentWindow.GuidePageStartup.current().phase!=='ready')return false;
  const current=api.current().context;
  return current.view===expectedView&&(!['planting','processing'].includes(kind)||current.season===(['spring','summer','fall','winter','all'].includes(part)?part:'spring'));
 },null,{timeout:90000});
 const host=await page.locator('#app-content iframe:not([hidden])').elementHandle(),frame=await host.contentFrame();await host.dispose();await paint(frame);return frame;
}
async function home(page){
 await page.locator('#app-home-link').tap();await page.locator('#app-home').waitFor({state:'visible'});
 assert.equal(await page.locator('#app-mobile-location').isHidden(),true);
 assert.equal(await page.locator('#app-mobile-navigation [data-guide-route]').count(),0);
 await page.waitForFunction(()=>document.querySelectorAll('#app-content iframe:not([hidden])').length===0);
}
async function open(page){
 const trigger=page.locator('#app-mobile-location');await trigger.tap();
 await page.locator('#app-navigation-dialog').waitFor({state:'visible'});
 assert.equal(await trigger.getAttribute('aria-expanded'),'true');
 return page.locator('#app-mobile-navigation [data-guide-route]');
}
async function closed(page,{focus=true}={}){
 await page.waitForFunction(()=>!document.getElementById('app-navigation-dialog').open&&document.getElementById('app-mobile-location').getAttribute('aria-expanded')==='false');
 if(focus)assert.equal(await page.locator('#app-mobile-location').evaluate(node=>node===document.activeElement),true,'The child view trigger regains focus');
}
async function choose(page,domain,view){
 await enterModule(page,domain,settled);await open(page);
 const routes=await page.locator('#app-mobile-navigation [data-guide-route]').evaluateAll(nodes=>nodes.map(node=>node.dataset.guideRoute));
 const hash=routes.find(value=>value.split('/')[2]===view);assert(hash,'A real menu entry exists for '+domain+'/'+view);
 await page.locator('#app-mobile-navigation [data-guide-route='+JSON.stringify(hash)+']').tap();
 const frame=await settled(page);await closed(page);
 assert.equal(await page.evaluate(()=>location.hash.split('/')[1]),domain);
 assert.equal(await page.evaluate(()=>location.hash.split('/')[2]),view);
 return frame;
}
async function geometry(page){
 return page.evaluate(()=>{
  const shape=node=>{const b=node.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height,right:b.right,bottom:b.bottom}};
  const home=document.getElementById('app-home-link'),trigger=document.getElementById('app-mobile-location'),global=document.querySelector('[data-guide-config="global-conditions"]');
  return {viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,header:shape(document.querySelector('.app-header')),title:shape(document.querySelector('.app-brand h1')),home:shape(home),trigger:shape(trigger),global:shape(global),homeParent:home.parentElement.className,homeFirst:home.parentElement.firstElementChild===home,homeCount:document.querySelectorAll('#app-home-link').length};
 });
}
function assertMobileGeometry(shape){
 assert.equal(shape.homeCount,1);assert(shape.homeParent.includes('app-mobile-bar')&&shape.homeFirst,'Home occupies the former menu position');
 assert(shape.home.height>=44&&shape.trigger.height>=44&&shape.global.height>=44,'All three mobile navigation targets are touchable');
 assert(shape.title.bottom<=shape.home.y+1,'The title is on its own row');
 assert(shape.home.y<shape.global.bottom&&shape.global.y<shape.home.bottom,'Home and global conditions share the second row, including wrapped child labels');
 assert(shape.home.right<=shape.trigger.x+1&&shape.trigger.right<=shape.global.x+1,'Home, child view and global conditions do not overlap');
 assert(shape.scroll<=shape.viewport+1&&shape.global.right<=shape.viewport+1,'The shell fits its viewport');
}
async function screenshot(page,identity,name){
 if(!args['visual-output']||identity.protocol!=='file'||identity.profile!=='vanilla')return;
 const folder=path.resolve(args['visual-output']);fs.mkdirSync(folder,{recursive:true});
 const filename=path.join(folder,name+'.png');await page.screenshot({path:filename,fullPage:true});report.visualFrames.push({...identity,name,path:filename});
}
async function headerAndDismissal(page,identity){
 await choose(page,'crops','honey');
 assert.equal(await page.locator('#app-mobile-menu').count(),0);
 assert.equal(await page.locator('#app-mobile-location').textContent(),'花蜜');
 assert.equal(await page.locator('#app-mobile-location').getAttribute('aria-haspopup'),'dialog');
 assert.equal(await page.locator('#app-mobile-location').getAttribute('aria-controls'),'app-navigation-dialog');
 assert((await page.locator('#app-mobile-location').getAttribute('aria-label')).includes('作物'));
 const shape=await geometry(page);assertMobileGeometry(shape);await screenshot(page,identity,'honey-390');
 const hash=await page.evaluate(()=>location.hash);
 for(const action of ['close','escape','outside']){
  await open(page);if(action==='close')await page.locator('#app-navigation-close').tap();else if(action==='escape')await page.keyboard.press('Escape');else await page.touchscreen.tap(3,3);
  try{await closed(page)}catch(error){error.message='Chooser dismissal '+action+': '+error.message;throw error}assert.equal(await page.evaluate(()=>location.hash),hash,'Dismissing the chooser does not navigate');
 }
 await open(page);const dialogBox=await page.locator('#app-navigation-dialog').boundingBox();
 const viewport=page.viewportSize(),contentHeight=await page.locator('#app-navigation-dialog').evaluate(node=>[...node.children].reduce((sum,child)=>sum+child.getBoundingClientRect().height,0)+2);
 assert(dialogBox.width<=Math.min(440,viewport.width-24)+1&&dialogBox.height<viewport.height&&dialogBox.x>3&&dialogBox.y>3,'The chooser is compact and leaves a tappable backdrop');assert(dialogBox.height<=contentHeight+1,'The chooser follows its content height without a blank full-screen extension');await screenshot(page,identity,'honey-chooser');
 const selected=page.locator('#app-mobile-navigation [aria-current="page"]');assert.equal(await selected.count(),1);await selected.tap();await closed(page);assert.equal(await page.evaluate(()=>location.hash),hash);
 return {shape,dialogBox,removedMenu:true,displayedChild:'花蜜',dismissals:['close','escape','outside','current-item'],sameRoutePreserved:true};
}
async function allChildren(page,domain){
 const first=await enterModule(page,domain,settled);await open(page);
 const entries=await page.locator('#app-mobile-navigation [data-guide-route]').evaluateAll(nodes=>nodes.map(node=>({hash:node.dataset.guideRoute,label:node.textContent,active:node.getAttribute('aria-current')==='page'})));
 const expected=domain==='combat'?menuViews.combat.filter(view=>view!=='skills'||entries.some(row=>row.hash.split('/')[2]==='skills')):menuViews[domain];
 assert.deepEqual(entries.map(row=>row.hash.split('/')[2]),expected);
 if(domain==='combat'){
  const roles=await first.evaluate(()=>window.GuidePage.navigation().roles.map(role=>role.id));
  assert.deepEqual(entries.map(row=>row.hash.split('/')[2]),menuViews.combat.filter(view=>roles.includes(view)));
 }
 assert(entries.every(row=>row.hash.startsWith('#/'+domain+'/')),'Only the current major module appears');
 assert.equal(await page.locator('#app-mobile-navigation details,[data-guide-domain]').count(),0,'There are no major-module groups in the chooser');
 assert.equal(entries.filter(row=>row.active).length,1);
 await page.locator('#app-navigation-close').tap();await closed(page);
 const visits=[];
 for(const entry of entries){
  const frame=await choose(page,domain,entry.hash.split('/')[2]);
  assert.equal((await page.locator('#app-mobile-location').textContent()).trim(),entry.label);
  visits.push({hash:await page.evaluate(()=>location.hash),label:entry.label,kind:await frame.evaluate(()=>document.documentElement.dataset.appKind),context:await frame.evaluate(()=>window.GuidePage.current().context)});
 }
 if(domain==='processing')assert.deepEqual([...new Set(visits.map(row=>row.kind))],['processing','animals','fish']);
 return {majorModule:domain,label:domainLabels[domain],flatCurrentModuleOnly:true,visits};
}
async function historyAndCache(page){
 const honey=await choose(page,'crops','honey');await honey.evaluate(()=>{window.__navigationIdentity=window.GuidePage});
 await choose(page,'crops','woody');const woodyHash=await page.evaluate(()=>location.hash);
 await page.goBack();await settled(page);assert.equal(await page.locator('#app-mobile-location').textContent(),'花蜜');
 await page.goForward();await settled(page);assert.equal(await page.evaluate(()=>location.hash),woodyHash);
 await home(page);await enterModule(page,'fish',settled);const fish=await choose(page,'fish','prices');
 await fish.locator('#search').fill('鲤');await fish.locator('#search').blur();
 const preference=await fish.evaluate(()=>window.GuidePage.current().preferences);
 assert.equal(await honey.evaluate(()=>window.GuidePage.isActive()),false);
 await home(page);await enterModule(page,'crops',settled);assert.equal(await page.evaluate(()=>location.hash),woodyHash,'Returning from home remembers the current child view');
 assert.equal(await honey.evaluate(()=>window.GuidePage===window.__navigationIdentity),true,'Cached page runtime is reused');
 await home(page);await enterModule(page,'fish',settled);const restored=await settled(page);
 assert.equal(restored,fish);assert.equal(await restored.locator('#search').inputValue(),'鲤');assert.deepEqual(await restored.evaluate(()=>window.GuidePage.current().preferences),preference);
 return {backToHoney:true,forwardToWoody:true,majorModulesSelectedThroughHome:true,childRouteRemembered:woodyHash,cachedRuntimeReused:true,queryPreserved:true};
}
async function globalConditions(page){
 await choose(page,'crops','honey');const initial=await page.evaluate(()=>window.GuideConditionRuntime.selection());
 const trigger=page.locator('[data-guide-config="global-conditions"]');assert.equal(await trigger.count(),1);
 const edit=async value=>{await trigger.tap();const modal=page.locator('dialog.guide-mobile-panel[open]'),field=modal.locator('input[data-guide-assumption="hayPrice"]'),picker=field.locator('xpath=ancestor::details[1]');if(!await picker.evaluate(node=>node.open))await picker.locator(':scope > summary').tap();await field.fill(String(value));await field.blur();return modal};
 let modal=await edit(initial.assumptions.hayPrice+1);await modal.locator('footer button').first().tap();assert.deepEqual(await page.evaluate(()=>window.GuideConditionRuntime.selection()),initial);
 modal=await edit(initial.assumptions.hayPrice+1);await modal.locator('footer button').last().tap();let frame=await settled(page);await frame.waitForFunction(value=>window.GuidePage.current().conditions.assumptions.hayPrice===value,initial.assumptions.hayPrice+1);
 modal=await edit(initial.assumptions.hayPrice);await modal.locator('footer button').last().tap();frame=await settled(page);await frame.waitForFunction(value=>window.GuidePage.current().conditions.assumptions.hayPrice===value,initial.assumptions.hayPrice);
 return {reachable:true,cancelPreservesSnapshot:true,applyReachesChild:true,originalAssumptionsRestored:true};
}
async function contextChanges(page,identity){
 const frame=await choose(page,'processing','animals');const before=await frame.evaluate(()=>window.GuidePage.current().preferences);
 await page.evaluate(()=>{window.__navigationHome=document.getElementById('app-home-link')});
 const shapes=[];let landscapeChooser=null;
 for(const viewport of [narrow,landscape,portrait]){
  await page.setViewportSize(viewport);await settled(page);const shape=await geometry(page);assertMobileGeometry(shape);shapes.push({viewport,shape});
  assert.deepEqual(await frame.evaluate(()=>window.GuidePage.current().preferences),before);
  if(viewport===landscape){
   landscapeChooser=await scrollLastChild(page);await closed(page);
  }
  await screenshot(page,identity,'processing-'+viewport.width);
 }
 await open(page);await page.setViewportSize(desktop);await settled(page);
 await page.waitForFunction(()=>!document.getElementById('app-navigation-dialog').open&&document.getElementById('app-home-link').parentElement.classList.contains('app-brand'));
 assert.equal(await page.evaluate(()=>document.getElementById('app-home-link')===window.__navigationHome),true);
 assert.equal(await page.locator('#app-mobile-location').isVisible(),false);
 assert.equal(await page.locator('#app-module-navigation').isVisible(),true);assert.equal(await page.locator('#app-tabs').isVisible(),true);
 assert.deepEqual(await frame.evaluate(()=>window.GuidePage.current().preferences),before);await screenshot(page,identity,'processing-desktop-width');
 await page.setViewportSize(portrait);await settled(page);assertMobileGeometry(await geometry(page));
 assert.equal(await page.evaluate(()=>document.getElementById('app-home-link')===window.__navigationHome),true);
 for(let i=0;i<3;i++){await open(page);assert.equal(await page.locator('#app-navigation-dialog[open]').count(),1);await page.locator('#app-navigation-close').tap();await closed(page)}
 return {shapes,landscapeChooser,sameHomeNode:true,pcHomeRestored:true,pcNavigationAvailable:true,openMenuClosedOnPC:true,preferencesPreserved:true,repeatedOpenClose:true};
}
async function scenario(browser,url,identity){
 const context=await browser.newContext({viewport:portrait,isMobile:true,hasTouch:true,deviceScaleFactor:1,locale:'zh-CN',timezoneId:'Asia/Shanghai'});
 await context.addInitScript(({profile,packs})=>{if(window!==top)return;localStorage.setItem('stardew-guide-environment-v3',JSON.stringify({contentPacks:profile==='vanilla'?[]:packs}));localStorage.setItem('stardew-guide-conditions-v1',JSON.stringify({schemaVersion:1,revision:0,professions:{},events:{},assumptions:{coalPrice:250,hayPrice:50,dailyLuck:0}}))},{...identity,packs:book.profiles.modded.contentPacks.map(row=>row.id)});
 const page=await context.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',error=>report.pageErrors.push({...identity,error:error.message}));page.on('console',message=>{if(message.type()==='error')report.consoleErrors.push({...identity,text:message.text()})});page.on('requestfailed',request=>report.failedRequests.push({...identity,url:request.url(),error:request.failure()?.errorText}));
 const check=async(id,action)=>{if(cases&&!cases.includes(id))return;report.running={...identity,id};save();try{report.checks.push({...identity,id,status:'passed',evidence:await action()})}catch(error){const failure={...identity,id,status:'failed',error:error.stack};try{failure.diagnostic=await page.evaluate(()=>({hash:location.hash,location:document.getElementById('app-mobile-location')?.outerHTML,dialog:document.getElementById('app-navigation-dialog')?.outerHTML,active:document.activeElement?.outerHTML,frames:[...document.querySelectorAll('iframe')].map(frame=>({kind:frame.dataset.guideFrameKind,hidden:frame.hidden,phase:frame.contentWindow.GuidePageStartup?.current().phase,context:frame.contentWindow.GuidePage?.current().context}))}))}catch{}report.checks.push(failure);throw error}finally{save()}};
 try{
  await page.goto(url+'#/crops/honey/spring',{waitUntil:'domcontentloaded',timeout:90000});await settled(page);
  await check('header-and-dismissal',()=>headerAndDismissal(page,identity));
  for(const domain of Object.keys(menuViews))await check('all-children-'+domain,()=>allChildren(page,domain));
  await check('history-and-cache',()=>historyAndCache(page));await check('global-conditions',()=>globalConditions(page));await check('context-changes',()=>contextChanges(page,identity));
 }catch(error){if(!report.checks.some(row=>row.protocol===identity.protocol&&row.profile===identity.profile&&row.status==='failed'))report.checks.push({...identity,id:'initialization',status:'failed',error:error.stack});console.error(JSON.stringify({...identity,error:error.message}))}finally{await context.close();save()}
}
async function main(){
 assert.equal(process.platform,'win32');const server=http.createServer((request,response)=>{if(request.url?.split('?')[0]==='/index.html'){response.writeHead(200,{'content-type':'text/html;charset=utf-8','content-length':bytes.length});response.end(bytes)}else{response.writeHead(request.url==='/favicon.ico'?204:404);response.end()}});await listenHttp(server);
 const urls={file:pathToFileURL(candidate).href,http:'http://127.0.0.1:'+server.address().port+'/index.html'};let browser;
 try{browser=await chromium.launch({executablePath:path.resolve(args.chrome),headless:true,env:{...process.env,TEMP:temporary,TMP:temporary}});report.environment.chromeVersion=browser.version();identities:for(const protocol of protocols)for(const profile of profiles){await scenario(browser,urls[protocol],{protocol,profile});if(report.checks.some(row=>row.status==='failed'))break identities}}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
 delete report.running;report.finishedAt=new Date().toISOString();report.counts={passed:report.checks.filter(row=>row.status==='passed').length,failed:report.checks.filter(row=>row.status==='failed').length,pageErrors:report.pageErrors.length,consoleErrors:report.consoleErrors.length,failedRequests:report.failedRequests.length};report.status=Object.entries(report.counts).some(([key,value])=>key!=='passed'&&value)?'failed':'passed';save();console.log(JSON.stringify({status:report.status,counts:report.counts,output}));if(report.status==='failed')process.exitCode=1;
}
main().catch(error=>{report.status='failed';report.fatalError=error.stack;report.finishedAt=new Date().toISOString();save();console.error(error);process.exitCode=1});
