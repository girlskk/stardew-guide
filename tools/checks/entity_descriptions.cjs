/* Maintenance-only reader of the accepted bundle's public domain descriptions.
 * Loads explicit resource identities and JSON slots; never parses HTML or calls
 * a facet, table query, browser, storage adapter, or product list API.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict');

function modules(bundle){
 const resources=new Map(),cache=new Map(),usedResources=new Set();
 const compiledModules=new Map([['web/core/domains/fish/prices.ts',{resource:'.build/core/fish-prices.js',global:'GuideFishPrices'}]]);
 for(const assembly of Object.values(bundle.assemblies))for(const fragment of Object.values(assembly.definition.fragments)){
  if(fragment.kind!=='script'||!fragment.identity.startsWith('resource:'))continue;
  const id=fragment.identity.slice('resource:'.length);
  if(resources.has(id))assert.equal(resources.get(id),fragment.text,'Conflicting explicit resource '+id);
  resources.set(id,fragment.text);
 }
 const context=vm.createContext({console,TextDecoder,TextEncoder,URL,Intl,structuredClone});
 function load(id){
  if(cache.has(id))return cache.get(id).exports;
  if(compiledModules.has(id)){
   const binding=compiledModules.get(id);assert(resources.has(binding.resource),'Missing declared current compiled resource '+binding.resource);
   assert(!Object.hasOwn(context,binding.global),'Conflicting compiled global '+binding.global);
   new vm.Script(resources.get(binding.resource),{filename:binding.resource}).runInContext(context);
   const exports=context[binding.global];assert(exports&&typeof exports==='object','Missing explicit compiled module export '+binding.global);
   cache.set(id,{exports});usedResources.add(binding.resource);return exports;
  }
  assert(resources.has(id),'Missing declared model resource '+id);
  usedResources.add(id);
  const module={exports:{}};cache.set(id,module);
  const requireCurrent=request=>{
   assert(request.startsWith('.'),'Only declared relative product dependencies are permitted');
   const target=path.posix.normalize(path.posix.join(path.posix.dirname(id),request));
   assert(target.startsWith('web/pc/')||compiledModules.has(target),'Dependency escapes the declared web resources');
   return load(target);
  };
  const run=new vm.Script('(function(require,module,exports){\n'+resources.get(id)+'\n})',{filename:id}).runInContext(context);
  run(requireCurrent,module,module.exports);return module.exports;
 }
 return {load,identities:()=>[...usedResources].sort()};
}

function describeBundle(bundle,{contentPacks=null}={}){
 const current=modules(bundle),load=name=>current.load('web/pc/'+name),Input=load('contracts/effective-input.js'),Descriptor=load('features/items/descriptor.js'),Conditions=load('contracts/global-conditions.js');
 assert.equal(Descriptor.schemaVersion,2,'Current descriptor2 required');
 const read=(page,id)=>{
  const slot=bundle.assemblies[page].inputs['data:'+id];
  assert(slot&&slot.kind==='data','Required explicit JSON slot '+page+'/'+id);
  const value=JSON.parse(slot.text);
  if(id==='cooking-data'||id==='combat-data'){
   assert.equal(value.format,id==='cooking-data'?'stardew-cooking-data-gzip-v1':'stardew-combat-data-gzip-v1');
   const bytes=zlib.gunzipSync(Buffer.from(value.data,'base64'));
   assert.equal(bytes.length,value.bytes,'Declared JSON byte count');
   return JSON.parse(bytes.toString('utf8'));
  }
  return value;
 };
 const cooking=read('cooking','cooking-data'),combat=read('combat','combat-data'),animal=read('animals','animal-data');
 const context=Input.create({environment:cooking.profile,contentPacks});
 assert.equal(combat.profile,cooking.profile);assert.equal(animal.profile,cooking.profile);
 const cropInput=page=>({
  catalogue:read(page,page==='planting'?'planting-catalogue-data':'processing-catalogue-data'),
  content:read(page,'crop-content-data'),
  methods:page==='planting'?read(page,'planting-method-data'):null,
  unlocks:page==='planting'?read(page,'planting-unlock-data'):null,
  views:page==='planting'?read(page,'crop-view-data'):null,
  transition:page==='planting'?read(page,'season-transition-data'):{},
  registry:page==='processing'?read(page,'priority-record-data'):null,
  index:page==='processing'?read(page,'priority-route-index'):null,
  acquisitions:read(page,'plant-acquisition-data'),
  deviceAcquisition:page==='processing'?read(page,'device-acquisition-data'):null,
  equipment:page==='processing'?read(page,'processing-equipment-data'):null
 });
 const cropFacts=cropInput('planting'),processingFacts=cropInput('processing'),fishFacts={
  fish:read('fish','fish-data'),ponds:read('fish','pond-data'),sites:read('fish','fishing-sites-data'),
  sources:read('fish','fish-source-data'),processing:read('fish','fish-processing-data')
 };
 const CropContent=load('features/crops/content-model.js');
 const applications={
  cooking:load('features/cooking/application.js').create({input:load('features/cooking/content-model.js').resolve(cooking,context)}),
  combat:load('features/combat/application.js').create({input:load('features/combat/content-model.js').resolve(combat,context)}),
  crops:load('features/crops/application.js').create({input:CropContent.resolve(cropFacts,context)}),
  processing:load('features/processing/application.js').create({input:CropContent.resolve(processingFacts,context)}),
  animals:load('features/animals/application.js').create({input:load('features/animals/content-model.js').resolve(animal,context)}),
  fish:load('features/fish/application.js').create({input:load('features/fish/content-model.js').resolve(fishFacts,context)}),
  professions:load('features/professions/model.js').create({skills:Conditions.skills,effects:Conditions.professionEffects,sourceLabel:'原版'})
 };
 const references=Object.fromEntries(Object.keys(applications).map(owner=>[owner,new Map()]));
 const add=(owner,kind,id)=>references[owner].set(JSON.stringify([kind,id]),{kind,id});
 for(const row of [...cooking.ingredientItems,...cooking.items,...cooking.detailItems])add('cooking','item',row.id);
 for(const row of combat.items)add('combat','item',row.id);
 for(const [field,kind]of [['monsters','combat-monster'],['locations','combat-location'],['operations','combat-operation'],['skills','combat-skill']])for(const row of combat[field])add('combat',kind,row.id);
 for(const row of animal.products)add('animals','item','(O)'+row.id);
 for(const qualities of Object.values(animal.routes))for(const routes of Object.values(qualities))for(const route of routes)add('animals','item','(O)'+route.output);
 for(const row of animal.animals)add('animals','animal',row.id);
 for(const row of fishFacts.fish)add('fish','item','(O)'+row.id);
 for(const input of fishFacts.processing.inputs){add('fish','item','(O)'+input.item);for(const route of input.routes)add('fish','item','(O)'+route.outputId)}
 for(const source of fishFacts.ponds.fish)for(const reward of source.rewards||[])if(reward.id)add('fish','item','(O)'+reward.id);
 for(const row of fishFacts.sites.sites)add('fish','fishing-site',row.id);
 for(const row of cropFacts.catalogue.plants){
  const seed=cropFacts.views.plants[row.id].seedItem;
  assert(seed.id.startsWith('(O)'),'Explicit native seed item');
  add('crops','plant',seed.id.slice(3));add('crops','item',seed.id);
  for(const output of Object.keys(row.produceTypesByItem))add('crops','item','(O)'+output);
 }
 for(const fertilizer of cropFacts.methods.fertilizers)if(fertilizer.item!==null)add('cooking','item',fertilizer.item.id);
 add('crops','item','(O)340');
 for(const row of processingFacts.equipment.devices)add('processing',row.kind==='machine'?'item':'building',row.kind==='machine'?'(BC)'+row.id:row.construction.buildingId);
 for(const row of applications.professions.entries())add('professions','profession',row.id);
 const records=new Map(),unavailable=[];
 try{
  for(const [owner,app]of Object.entries(applications)){
   assert.equal(typeof app.describe,'function','Missing public describe: '+owner);
   for(const ref of references[owner].values()){
    const reference=ref.kind==='item'?{id:ref.id}:ref,result=app.describe(reference);
    Descriptor.validate(result);
    if(result.status==='unavailable'){unavailable.push({owner,nativeReference:ref});continue}
    assert.equal(result.nativeReference.kind,ref.kind,'Unexpected native description kind');
    assert.equal(result.nativeReference.id,ref.id,'Unexpected native description identity');
    const key=JSON.stringify([ref.kind,ref.id]);
    if(!records.has(key))records.set(key,{entityKey:[ref.kind,ref.id],claims:[]});
    records.get(key).claims.push(result);
   }
  }
  for(const row of records.values())row.combined=Descriptor.combine(row.claims);
 }finally{for(const app of Object.values(applications))app.dispose?.()}
 const skills=Conditions.skills;
 return {schemaVersion:1,profile:cooking.profile,records:[...records.values()].sort((a,b)=>JSON.stringify(a.entityKey).localeCompare(JSON.stringify(b.entityKey))),unavailable,resourceIdentities:current.identities(),skills};
}

function main(){
 const args=process.argv.slice(2);assert.equal(args.length,2);assert.equal(args[0],'--build-root');
 const profiles={};for(const profile of ['vanilla','modded']){
  const bundle=JSON.parse(fs.readFileSync(path.join(args[1],profile,'work/profile-bundle.json'),'utf8'));
  profiles[profile]=describeBundle(bundle);assert.equal(profiles[profile].profile,profile);
 }
 process.stdout.write(JSON.stringify({schemaVersion:1,profiles}));
}
module.exports={modules,describeBundle};
if(require.main===module)main();
