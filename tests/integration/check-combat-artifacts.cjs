/* Read the actual current handbook, same-batch combat producer and all queries. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {readHandbook,extractTemplateHosts}=require('../helpers/read-handbook.cjs');
const {createArtifactJsonDecoder}=require('../helpers/decode-artifact-json.cjs');
const args=Object.fromEntries(process.argv.slice(2).reduce((a,x,i,v)=>{if(x.startsWith('--'))a.push([x.slice(2),v[i+1]]);return a},[]));
for(const key of ['candidate','build-root','output'])assert(args[key],'--'+key+' required');
const {source,profiles,rawPayload}=readHandbook(path.resolve(args.candidate)),hosts=new Map(extractTemplateHosts(source).map(host=>[host.id,host]));
const modules={GuideProfessions:'.build/core/professions.js',GuideConditions:'web/pc/contracts/global-conditions.js',GuideEffectiveInput:'web/pc/contracts/effective-input.js',GuideSemanticColumns:'web/pc/ui/semantic-columns.js',GuideSearchText:'web/pc/ui/search-text.js',CombatDefinitions:'web/pc/features/combat/definitions.js',CombatState:'web/pc/features/combat/state.js',CombatContent:'web/pc/features/combat/content-model.js',CombatProbability:'web/pc/features/combat/probability.js',CombatModel:'web/pc/features/combat/model.js',GuideItemDetailModel:'web/pc/features/items/model.js',GuideEntityDescriptor:'web/pc/features/items/descriptor.js',CombatApplication:'web/pc/features/combat/application.js'};
function resource(name){const matches=Object.entries(rawPayload.pieces).filter(([,metadata])=>metadata.identity==='resource:'+modules[name]);assert.equal(matches.length,1,'One complete actual candidate resource: '+name);const [id,metadata]=matches[0];assert(rawPayload.definitions.combat.parts.some(part=>part.ref===id),'Combat consumes the actual resource');const host=hosts.get(id),start='\n<!--guide-piece:'+id+':start-->',end='<!--guide-piece:'+id+':end-->\n';assert(host.content.startsWith(start)&&host.content.endsWith(end));const text=host.content.slice(start.length,-end.length);assert.equal(Buffer.byteLength(text),metadata.bytes);return text}
assert.equal(rawPayload.format,'stardew-guide-v7');assert.equal(Object.keys(rawPayload.definitions).length,6);
const report={status:'running',candidate:path.resolve(args.candidate),buildRoot:path.resolve(args['build-root']),profiles:[],queries:[],relations:[]};
const decode=createArtifactJsonDecoder(rawPayload,[...hosts.values()]);
async function main(){
for(const scene of ['vanilla','modded']){
 const page=profiles[scene].pages.combat,context=vm.createContext({});context.window=context;
 for(const name of Object.keys(modules))vm.runInContext(resource(name),context,{filename:'actual-'+scene+'-'+name+'.js'});
 const {CombatModel:Model,CombatContent:Content,CombatApplication:Application,CombatState:State,GuideEffectiveInput:Input}=context;
 const decoded=await decode(page,{kind:'combat',id:'combat-data',format:'stardew-combat-data-gzip-v1',schema:13}),data=decoded.data;
 assert.deepEqual(data,JSON.parse(fs.readFileSync(path.join(args['build-root'],scene,'work/combat-data.json'),'utf8')),'Same batch structured input');
 Model.validate(data);assert(data.equipment.length&&data.monsters.length&&data.locations.length&&data.operations.length);
 const ordinaryClasses=scene==='vanilla'?['Metal Head','Shadow Brute']:['Metal Head','Shadow Brute','Stygium Head'];
 assert.deepEqual(data.monsters.filter(monster=>!monster.behaviorRules.length).map(monster=>monster.id).sort(),ordinaryClasses,'Only the audited ordinary native classes have no special behavior rules');
 for(const identity of ['Mummy','Rock Crab','Grub','Bug','Lava Lurk'])assert(data.monsters.find(monster=>monster.id===identity).behaviorRules.length,'Specific native combat mechanics remain materialized: '+identity);
 assert.deepEqual(data.items.filter(item=>item.placementEffect!==null).map(item=>item.id).sort(),['(BC)165','(BC)272','(M)CursedMannequinFemale','(M)CursedMannequinMale'],'The four existing placed-item effects are in the same-batch closure');
 assert(data.skills.every(skill=>skill.experienceCurve.length===10),'Every current independent skill retains its native ten-level XP curve');
 assert(data.equipment.some(x=>x.itemId==='(W)65'&&x.categoryId==='melee'),'Native Meowmere remains a weapon');
 assert(!data.operations.some(x=>JSON.stringify(x.inputs).includes('DN.SnS_ArcanePrimer')),'Inactive second enchantment is not a normal operation');
 const packs=data.sources.filter(x=>x.id!=='V').map(x=>x.id),contexts=scene==='vanilla'?[null]:[null,['SVE'],['SNS'],['BF'],packs.filter(x=>x!=='SNS')];
 for(const selected of contexts){
  const input=Content.resolve(data,Input.create({environment:scene,contentPacks:selected})),app=Application.create({input}),preferences=State.normalize(data,null),nav=app.navigation();
  for(const role of nav.roles)for(const category of role.categories){const result=app.query({role:role.id,category:category.id,preferences});assert.equal(new Set(result.rows.map(x=>x.id)).size,result.rows.length);for(const row of result.rows){assert(row.name);assert(row.id);assert.notEqual(app.entity(row.kind,row.entityId).status,'not-found',row.id)}report.queries.push({scene,selected,role:role.id,category:category.id,rows:result.rows.length})}
  if(scene==='modded'&&selected===null){const backpack=app.item('(S)MadDog.HashtagBearFam_GathererKnapsack');assert.equal(backpack.status,'found');assert.equal(backpack.equipment.categoryId,'clothing');for(const [stat,value]of [['MiningLevel',2],['LuckLevel',2],['Speed',2],['MagneticRadius',64]])assert(backpack.equipment.effects.some(x=>x.stat===stat&&x.value===value),'Backpack '+stat);report.relations.push({scene,id:backpack.id,category:'clothing',fourEffects:true})}
  if(selected===null){
   const facts=app.item('(O)516').data;let locationRows=0,itemRows=0,sourceRows=0;
   const locationIds=new Set(facts.locations.map(x=>x.id)),monsterIds=new Set(facts.monsters.map(x=>x.id));
   for(const location of facts.locations){
    const rows=Model.locationRewardRows(facts,location.id);locationRows+=rows.length;
    assert.equal(new Set(rows.map(x=>x.id)).size,rows.length,'Unique native local reward rows');
    for(const row of rows)for(const entry of row.displayCases)for(const source of entry.sourceRows){assert.equal(source.locationId,location.id,'Local reward sources retain exact native location');assert(source.monsterIds.every(id=>monsterIds.has(id)));sourceRows++}
    const actors=Model.locationMonsterRows(facts,location.id);assert.equal(new Set(actors.map(x=>x.entityId)).size,actors.length);
   }
   for(const equipment of facts.equipment){const rows=Model.itemRewardRows(facts,equipment.itemId);assert(rows.length<=1,'One fixed native item reward row');itemRows+=rows.length;for(const row of rows){assert.equal(row.itemId,equipment.itemId);for(const entry of row.displayCases)for(const source of entry.sourceRows){assert(source.locationId===null||locationIds.has(source.locationId));assert(source.monsterIds.every(id=>monsterIds.has(id)));sourceRows++}}}
   const glowSources=Model.itemRewardRows(facts,'(O)516').flatMap(row=>row.displayCases.flatMap(entry=>entry.sourceRows));assert(glowSources.some(source=>source.locationId==='StardewValley.Locations.MineShaft:getMineArea:0'));assert(glowSources.every(source=>source.locationId===null||source.locationId==='StardewValley.Locations.MineShaft:getMineArea:0'),'Native shallow-only ring never leaks to other mine areas');
   const forest=Model.locationRewardRows(facts,'Woods');assert(forest.some(row=>row.itemId==='(O)292'),'Native Woods-only reward is retained');assert(!forest.some(row=>row.itemId==='(O)516'),'Mine-only reward is absent from Woods');
   report.relations.push({scene,scope:'all current local/item reward native references',locationRows,itemRows,sourceRows,shallowRing:true,forestReward:true});
  }
  app.dispose();assert.throws(()=>app.navigation(),/disposed/);
 }
 report.profiles.push({scene,transport:{format:decoded.format,carrierBytes:decoded.carrierBytes,decodedBytes:decoded.decodedBytes,decoderResourceId:decoded.resourceId,nativeDecompressionStream:true,completeSameBatchInput:true},counts:Object.fromEntries(['items','equipment','monsters','locations','spawns','drops','operations','skills','slayerRewards'].map(k=>[k,data[k].length]))});
}
report.status='passed';fs.mkdirSync(path.dirname(path.resolve(args.output)),{recursive:true});fs.writeFileSync(args.output,JSON.stringify(report,null,2)+'\n');console.log('PASS actual combat facts and queries:',JSON.stringify({profiles:report.profiles,queries:report.queries.length}));
}
main().catch(error=>{console.error(error);process.exitCode=1});
