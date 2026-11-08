'use strict';
// Real runtime construction precedes lifecycle.init and parser table attachment.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{environment}=require('../helpers/dom-environment.cjs');
const State=require('../../web/pc/features/fish/state.js'),Storage=require('../../web/pc/features/fish/storage.js'),Lifecycle=require('../../web/pc/platform/page-lifecycle.js'),Conditions=require('../../web/pc/contracts/global-conditions.js'),Input=require('../../web/pc/contracts/effective-input.js'),Content=require('../../web/pc/features/fish/content-model.js'),Application=require('../../web/pc/features/fish/application.js');
const script=fs.readFileSync(path.resolve(__dirname,'../../web/pc/features/fish/runtime.js'),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
for(const profile of ['vanilla','modded']){
 const input=Content.resolve({processing:{schemaVersion:3,profile,priceEvents:{},inputs:[],devices:[],objects:{},equipmentIds:[],machines:{},scope:'Explicit empty fish processing fixture'},fish:[],ponds:{snapshot:{profile},fish:[]},sites:{schemaVersion:2,profile,sites:[]},sources:[{id:'V',label:'原版'}]},Input.create({environment:profile,contentPacks:null})),app=Application.create({input}),catalogue=app.catalogue();app.dispose();
 const defaults=State.defaults(catalogue),saved=State.setColumns(catalogue,State.setVisibleColumns(catalogue,defaults,'raw-fish-table',['price-gold']),'raw-fish-table',['name','price-gold']),disk=new Map([['stardew-guide-fish-v9:'+profile,JSON.stringify(saved)]]),{context:w}=environment('<html><body><main></main></body></html>',disk);
 let reads=0,subscriptions=0,releases=0;const get=w.localStorage.getItem.bind(w.localStorage);w.localStorage.getItem=key=>{reads++;return get(key)};
 Object.assign(w,{FishState:State,FishStorage:Storage,GuidePageLifecycle:Lifecycle,GuideConditions:Conditions,GuideFishApplication:Application,GuideConditionRuntime:{current:Conditions.defaults,onChange(){subscriptions++;return ()=>{releases++}}}});
 vm.runInContext(script,w,{filename:'fish/runtime.js'});const page=w.GuideFishPage;
 page.configureApplication({input});
 assert.equal(reads,0,'Binding explicit facts does not read saved preferences');assert.equal(subscriptions,0,'Binding does not subscribe or activate the page');assert.equal(page.isActive(),false);
 for(const tableId of Object.keys(State.columnKeys)){assert.deepEqual(plain(page.columns(tableId)),defaults.columns[tableId],'Every parser-installed semantic table can attach before init');assert.deepEqual(plain(page.visibleColumns(tableId)),defaults.visibleColumns[tableId]);}
 assert.deepEqual(plain(page.sort('raw-fish-table')),['price-normal',-1]);assert.equal(page.pondSeason(),'all');assert.deepEqual(page.preferences(),defaults);
 assert.equal(page.init(),true);assert.equal(page.init(),true);assert.equal(reads,1);assert.equal(subscriptions,1);assert.equal(page.isActive(),false);
 assert.deepEqual(plain(page.columns('raw-fish-table')),saved.columns['raw-fish-table'],'Current saved column order is restored before first activation');assert.deepEqual(plain(page.visibleColumns('raw-fish-table')),['name','price-gold']);
 assert.throws(()=>page.configureApplication({input}),/already configured/);page.dispose();page.dispose();assert.equal(releases,1);assert.equal(page.isDisposed(),true);
}
console.log('PASS fish explicit input runtime: both environments bind complete catalogue defaults before parser table attachment, restore saved settings at init, subscribe once, remain inactive and release once');
