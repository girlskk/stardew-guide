// Pure current-contract regressions; actual artifact/browser checks run separately.
'use strict';
const assert=require('node:assert/strict'),{catalogue}=require('../helpers/combat-fixture.cjs'),Input=require('../../web/pc/contracts/effective-input.js'),Content=require('../../web/pc/features/combat/content-model.js'),Application=require('../../web/pc/features/combat/application.js'),Model=require('../../web/pc/features/combat/model.js');
const data=catalogue(),gear=data.equipment[1],skill=data.skills[0],monster=data.monsters[0];
gear.nativeType='S';gear.nativeFields={CanBeDyed:false,IsPrismatic:true,CanChooseDuringCharacterCustomization:false,HasSleeves:true};
skill.description='原始作者长文 DN.SnS_internal_id；重复等级资料';
skill.levels=Array.from({length:10},(_,index)=>({level:index+1,text:'等级效果',conditionText:'',unlockRefs:[],sourceRefs:['fixture:native-level']}));
monster.isGlider=true;monster.behaviorRules=[{id:monster.id+':behavior:NativeMonster.takeDamage:finish',kind:'defeat',text:'倒地时需要终结，不能按基础生命推断。',sourceRefs:['fixture:native-monster#takeDamage']}];
const placedItem={...data.items[2],id:'(BC)fixture:placed',nativeType:'BC',placementEffect:{id:'(BC)fixture:placed:placement-effect',text:'放置在建筑内生效。',sourceRefs:['fixture:native-placement']}};data.items.push(placedItem);
const before=JSON.stringify(data),app=Application.create({input:Content.resolve(data,Input.create({environment:'modded',contentPacks:null}))});
const clothing=app.itemFacet({id:gear.itemId},{}).sections.find(section=>section.id==='combat-clothing-appearance');
assert.deepEqual(clothing.facts,[{label:'可染色',value:'否'},{label:'彩虹变色',value:'是'},{label:'带袖子',value:'是'},{label:'创建角色时可选',value:'否'}]);
assert.equal(Model.clothingInformation({...gear,nativeType:'P',nativeFields:{...gear.nativeFields,HasSleeves:null}}).traits.some(trait=>trait.id==='HasSleeves'),false,'An inapplicable pants sleeve is not displayed as false');
assert.equal(Model.clothingInformation({...gear,nativeType:'W'}),null,'Clothing traits do not become a universal equipment template');
const placed=app.itemFacet({id:placedItem.id},{}).sections;assert(placed.some(section=>section.id==='combat-placement-effect'));assert(!placed.some(section=>section.id==='combat-held-effects'),'A placed machine does not gain a held-item effect');
const info=Model.monsterInformation(app.monster(monster.id).data,monster.id),facet=app.entityFacet({kind:'combat-monster',id:monster.id});
assert.equal(info.isGlider,true);assert.equal(info.behaviorRules[0].kind,'defeat');assert.deepEqual(info.behaviorRules[0].sourceRefs,monster.behaviorRules[0].sourceRefs);assert.deepEqual(facet.sections.find(section=>section.id==='combat-monster-behaviors').paragraphs,['击杀与变化：'+monster.behaviorRules[0].text]);
const progression=Model.skillProgression(data,skill.id);assert.deepEqual(progression.levels.map(level=>level.totalExperience),[100,380,770,1300,2150,3300,4800,6900,10000,15000]);assert.deepEqual(progression.levels.map(level=>level.requiredExperience),[100,280,390,530,850,1150,1500,2100,3100,5000]);
const skillFacet=app.entityFacet({kind:'combat-skill',id:skill.id});assert.equal(skillFacet.item.description,'','Structured skill facts replace the repeated raw author document');assert(skillFacet.sections.some(section=>section.id==='combat-skill-information'));const levels=skillFacet.sections.filter(section=>section.id.startsWith('combat-skill-level:'));assert.equal(levels.length,10);assert.deepEqual(levels.at(-1).facts,[{label:'累计经验（XP）',value:15000},{label:'本级所需经验（XP）',value:5000}]);
assert.equal(JSON.stringify(data),before,'Detail projections preserve all native facts and do not mutate input');app.dispose();
for(const mutate of [value=>delete value.monsters[0].behaviorRules,value=>value.monsters[0].isGlider='true',value=>value.monsters[0].behaviorRules[0].sourceRefs=[],value=>value.monsters[0].behaviorRules.push({...value.monsters[0].behaviorRules[0]}),value=>value.equipment[1].nativeFields.CanBeDyed='false',value=>delete value.items[0].placementEffect,value=>value.items.at(-1).placementEffect.sourceRefs=[],value=>value.items.at(-1).nativeType='O',value=>value.skills[0].experienceCurve=[100,90],value=>value.skills[0].experienceCurve=[100,NaN],value=>value.schemaVersion=12]){
 const invalid=structuredClone(data);mutate(invalid);assert.throws(()=>Model.validate(invalid));
}
console.log('PASS combat entity details: explicit clothing false/null traits, cumulative versus per-level XP, native behavior refs, placed effects and strict schema13 rejection.');
