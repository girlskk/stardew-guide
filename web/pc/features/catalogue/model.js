// Complete current entity descriptions become a single searchable directory.
(function(root,factory){'use strict';const api=factory(typeof module==='object'&&module.exports?require('../items/descriptor.js'):root.GuideEntityDescriptor,typeof module==='object'&&module.exports?require('../items/model.js'):root.GuideItemDetailModel,typeof module==='object'&&module.exports?require('../../ui/search-text.js'):root.GuideSearchText);if(typeof module==='object'&&module.exports)module.exports=api;else root.GuideCatalogueModel=api})(typeof window==='undefined'?globalThis:window,(Descriptor,Details,Search)=>{
 'use strict';
 const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value),native=value=>typeof value==='string'&&value.trim()===value&&value.length>0&&!/[\u0000-\u001f\u007f]/.test(value),columnIds=Object.freeze(['name','type','source','acquisition','brief']),collator=new Intl.Collator('zh-CN',{numeric:true,sensitivity:'base'});
 function rowKey(reference){const ref=Descriptor.nativeReference(reference);return JSON.stringify([ref.kind,ref.id])}
 function value(row,id){if(!columnIds.includes(id))throw new TypeError('Unknown catalogue column');return id==='type'?row.typeLabel:id==='source'?row.sourceLabel:row[id]}
 function prepare({descriptors,sources}){
  if(!Array.isArray(descriptors)||!Array.isArray(sources))throw new TypeError('Complete current descriptions and source options required');
  const sourceIds=new Set(),sourceOptions=sources.map(source=>{if(!record(source)||Object.keys(source).sort().join('|')!=='id|label'||!native(source.id)||!native(source.label)||sourceIds.has(source.id))throw new TypeError('Unique catalogue source identity and label required');sourceIds.add(source.id);return Object.freeze({id:source.id,label:source.label})}),sourceLabels=new Map(sourceOptions.map(source=>[source.id,source.label])),types=Object.entries(Descriptor.labels).filter(([id])=>id!=='plant').map(([id,label])=>Object.freeze({id,label})),typeIds=new Set(types.map(type=>type.id)),keys=new Set(),rows=[];
  for(const input of descriptors){
   const description=Descriptor.validate(input);if(description.status!=='ready')throw new TypeError('Catalogue requires ready descriptions');
   const key=rowKey(description.nativeReference);if(keys.has(key))throw new TypeError('Duplicate native catalogue identity: '+key);keys.add(key);
   if(description.nativeReference.kind==='plant')continue;
   const typeId=description.classification.primaryId,sourceId=description.item.contentPack;if(!typeIds.has(typeId)||!sourceIds.has(sourceId)||description.detailReference===null)throw new TypeError('Catalogue requires an explicit type, source and detail target: '+key);
   const detailReference=Details.reference(description.detailReference),row={key,nativeReference:Object.freeze({...description.nativeReference}),detailReference,name:description.item.name,typeId,typeLabel:Descriptor.labels[typeId],sourceId,sourceLabel:sourceLabels.get(sourceId),acquisition:description.acquisition.methodIds.length?Descriptor.methodSummary(description.acquisition.methodIds,description.acquisition.semantic):description.acquisition.summary,brief:description.brief};
   row.searchText=columnIds.map(id=>value(row,id)).join('\n');rows.push(Object.freeze(row));
  }
  return Object.freeze({rows:Object.freeze(rows),sources:Object.freeze(sourceOptions),types:Object.freeze(types)});
 }
 function query(catalogue,preferences){
  if(!record(catalogue)||!Array.isArray(catalogue.rows)||!record(preferences)||!record(preferences.filters)||!Array.isArray(preferences.filters.sources)||!Array.isArray(preferences.filters.types)||typeof preferences.filters.search!=='string'||!record(preferences.sort)||!columnIds.includes(preferences.sort.key)||![1,-1].includes(preferences.sort.direction))throw new TypeError('Current catalogue and normalized preferences required');
  const selectedSources=new Set(preferences.filters.sources),selectedTypes=new Set(preferences.filters.types),search=Search.normalize(preferences.filters.search),sort=preferences.sort;
  return catalogue.rows.filter(row=>selectedSources.has(row.sourceId)&&selectedTypes.has(row.typeId)&&Search.matches(row.searchText,search)).sort((a,b)=>collator.compare(value(a,sort.key),value(b,sort.key))*sort.direction||(a.key<b.key?-1:a.key>b.key?1:0));
 }
 return Object.freeze({columnIds,rowKey,value,prepare,query});
});
