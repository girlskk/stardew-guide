// Bind explicit environment inputs to one renderer-declared page per module.
(()=>{
 'use strict';
 const pageKinds=['planting','processing','fish','animals','cooking','combat'],scenes=['vanilla','modded'];
 const kinds=new Set(['literal','script','style','data','markup','text']),fixedKinds=new Set(['literal','script','style']),inputKinds=new Set(['data','markup','text']),validId=/^guide-piece-(0|[1-9][0-9]*)$/;
 const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
 const sameKeys=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
 const stableSlot=value=>typeof value==='string'&&value.length>0&&value===value.trim()&&!/[\u0000-\u001f\u007f]/.test(value);
 function inputs(definition,record,pieces,used){
  if(!sameKeys(record,['values','bytes'])||!sameKeys(record.values,Object.keys(definition.inputs))||!Number.isSafeInteger(record.bytes)||record.bytes<0)throw new Error('Invalid current page input binding');
  for(const [slot,id]of Object.entries(record.values)){
   if(typeof id!=='string'||!Object.hasOwn(pieces,id)||pieces[id].kind!==definition.inputs[slot])throw new Error('Invalid page input kind or reference: '+slot);
   used?.add(id);
  }
 }
 function manifest(){
  const payload=JSON.parse(document.getElementById('app-payload').textContent);
  if(payload.format!=='stardew-guide-v7'||!sameKeys(payload,['format','pieces','definitions','profiles'])||!object(payload.pieces)||!Object.keys(payload.pieces).length||!sameKeys(payload.definitions,pageKinds)||!sameKeys(payload.profiles,scenes))throw new Error('Invalid current page manifest');
  const used=new Set();
  for(const [id,metadata]of Object.entries(payload.pieces))if(!validId.test(id)||!sameKeys(metadata,['identity','kind','bytes'])||typeof metadata.identity!=='string'||!metadata.identity||!kinds.has(metadata.kind)||!Number.isSafeInteger(metadata.bytes)||metadata.bytes<0)throw new Error('Invalid fragment descriptor: '+id);
  for(const kind of pageKinds){
   const definition=payload.definitions[kind],slots=new Set();
   if(!sameKeys(definition,['parts','inputs'])||!Array.isArray(definition.parts)||!definition.parts.length||!object(definition.inputs)||Object.entries(definition.inputs).some(([slot,type])=>!stableSlot(slot)||!inputKinds.has(type)))throw new Error('Invalid common page definition: '+kind);
   for(const part of definition.parts){
    if(sameKeys(part,['ref'])){if(typeof part.ref!=='string'||!Object.hasOwn(payload.pieces,part.ref)||!fixedKinds.has(payload.pieces[part.ref].kind))throw new Error('Invalid common page resource reference: '+kind);used.add(part.ref)}
    else if(sameKeys(part,['input'])){if(typeof part.input!=='string'||!Object.hasOwn(definition.inputs,part.input))throw new Error('Unknown common page input: '+kind);slots.add(part.input)}
    else throw new Error('Invalid common page part: '+kind);
   }
   if(slots.size!==Object.keys(definition.inputs).length)throw new Error('Unused common page input: '+kind);
  }
  for(const scene of scenes){
   const profile=payload.profiles[scene];
   if(!object(profile)||Object.hasOwn(profile,'pages')||Object.hasOwn(profile,'assemblies')||!sameKeys(profile.inputs,pageKinds))throw new Error('Invalid current environment input catalogue: '+scene);
   for(const kind of pageKinds)inputs(payload.definitions[kind],profile.inputs[kind],payload.pieces,used);
  }
  if(used.size!==Object.keys(payload.pieces).length)throw new Error('Unused fragment source');
  return payload;
 }
 function piece(identity,metadata){
  if(!validId.test(identity)||!sameKeys(metadata,['identity','kind','bytes'])||typeof metadata.identity!=='string'||!metadata.identity||!kinds.has(metadata.kind)||!Number.isSafeInteger(metadata.bytes)||metadata.bytes<0)throw new Error('Invalid fragment descriptor: '+identity);
  const nodes=document.querySelectorAll('template[id="'+identity+'"]');
  if(nodes.length!==1)throw new Error('Missing or duplicate fragment template: '+identity);
  const node=nodes[0];
  if(!node.content||node.dataset.guidePiece!==metadata.kind)throw new Error('Invalid fragment template kind: '+identity);
  const carriers=[...node.content.children];
  if(carriers.length!==1||carriers[0].tagName!=='NOSCRIPT'||!carriers[0].hasAttribute('data-guide-source'))throw new Error('Invalid native fragment text carrier: '+identity);
  const text=carriers[0].textContent,start='<!--guide-piece:'+identity+':start-->',end='<!--guide-piece:'+identity+':end-->';
  if(text.split(start).length!==2||text.split(end).length!==2||!text.startsWith('\n'+start)||!text.endsWith(end+'\n'))throw new Error('Invalid fragment markers: '+identity);
  const source=text.slice(start.length+1,-end.length-1);
  if(new TextEncoder().encode(source).length!==metadata.bytes)throw new Error('Fragment source byte count mismatch: '+identity);
  return source;
 }
 window.readGuidePage=(kind,record)=>{
  const payload=manifest();
  if(!pageKinds.includes(kind))throw new Error('Unknown common page kind');
  const definition=payload.definitions[kind];inputs(definition,record,payload.pieces);
  const source=definition.parts.map(part=>{const id=Object.hasOwn(part,'ref')?part.ref:record.values[part.input];return piece(id,payload.pieces[id])}).join('');
  if(new TextEncoder().encode(source).length!==record.bytes)throw new Error('Page source byte count mismatch');
  return source;
 };
})();
