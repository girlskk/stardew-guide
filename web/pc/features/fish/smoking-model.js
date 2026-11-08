// Pure per-quality smoked-fish income from captured prices and explicit conditions.
((root)=>{
 'use strict';
 function project(records,qualities,{profession,artisan,rivera,coalPrice}){
  return records.flatMap(record=>qualities.map(quality=>{
   const raw=(rivera?record.riveraPrices:record.prices)[profession][quality],smoked=(rivera?record.riveraSmoked:record.smoked)[artisan?1:0][profession][quality],net=smoked-coalPrice;
   return {...record,quality,raw,smoked,net,gain:net-raw};
  }));
 }
 const api=Object.freeze({project});
 if(typeof module==='object'&&module.exports)module.exports=api;else root.FishSmokingModel=api;
})(globalThis);
