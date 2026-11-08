// Independent malformed fixtures and the complete production browser reader.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {decodePayload,parseHandbook,extractTemplateHosts}=require('../helpers/read-handbook.cjs');
const scenes=['vanilla','modded'],kinds=['planting','processing','fish','animals','cooking','combat'];
const parts=['<!doctype html><html><head><style>body{color:green}</style></head><body>','春夏秋冬 🌱 &amp;<span data-native-id="(O)346"></span></body></html>','Mod 春夏秋冬 🌱 &amp;<span data-native-id="(O)346"></span></body></html>'];
const page=scene=>parts[0]+parts[scene==='vanilla'?1:2];
function pack(){return {format:'stardew-guide-v7',pieces:Object.fromEntries(parts.map((text,n)=>['guide-piece-'+n,{kind:n?'data':'literal',identity:n?'data:fixture':'page:fixture',bytes:Buffer.byteLength(text)}])),definitions:Object.fromEntries(kinds.map(kind=>[kind,{parts:[{ref:'guide-piece-0'},{input:'fixture'}],inputs:{fixture:'data'}}])),profiles:Object.fromEntries(scenes.map(scene=>[scene,{title:scene,inputs:Object.fromEntries(kinds.map(kind=>[kind,{values:{fixture:'guide-piece-'+(scene==='vanilla'?1:2)},bytes:Buffer.byteLength(page(scene))}]))}]))}}
function host(n){return '<template id="guide-piece-'+n+'" data-guide-piece="'+(n?'data':'literal')+'"><noscript data-guide-source>\n<!--guide-piece:guide-piece-'+n+':start-->'+parts[n]+'<!--guide-piece:guide-piece-'+n+':end-->\n</noscript></template>'}
const templates=parts.map((_,n)=>host(n)).join(''),shell=templates+'<script type="application/json" id="app-payload">'+JSON.stringify(pack())+'</script>';
const decoded=decodePayload(pack(),templates);
for(const scene of scenes)for(const kind of kinds)assert.equal(decoded[scene].pages[kind],page(scene));
assert.equal(parseHandbook(shell).profiles.modded.pages.cooking,page('modded'));assert.equal(extractTemplateHosts(shell).length,3);assert(extractTemplateHosts(shell)[1].content.includes('&amp;'));
const rejected=[
 p=>p.profiles.vanilla.inputs.planting.bytes++,
 p=>p.pieces['guide-piece-0'].bytes++,
 p=>delete p.profiles.vanilla,
 p=>delete p.profiles.modded.inputs.cooking,
 p=>p.profiles.extra={},
 p=>p.profiles.vanilla.inputs.extra={},
 p=>p.profiles.modded.inputs.fish.values.fixture='guide-piece-99',
 p=>p.profiles.vanilla.inputs.animals.values={},
 p=>p.profiles.modded.inputs.animals.values.extra='guide-piece-1',
 p=>p.profiles.modded.inputs.animals.values.fixture='guide-piece-0',
 p=>p.pieces['guide-piece-1'].kind='script',
 p=>p.pieces['guide-piece-1'].identity='',
 p=>p.pieces['guide-piece-1'].extra=1,
 p=>delete p.definitions.fish,
 p=>p.definitions.extra={},
 p=>p.definitions.planting.parts=[],
 p=>p.definitions.planting.parts.push({ref:'guide-piece-1'}),
 p=>p.definitions.planting.parts.push({ref:'guide-piece-99'}),
 p=>p.definitions.planting.parts.push({input:'unknown'}),
 p=>p.definitions.planting.parts.push({input:'fixture',ref:'guide-piece-0'}),
 p=>p.definitions.planting.inputs.unused='data',
 p=>p.definitions.planting.inputs.fixture='script',
 p=>p.definitions.planting.inputs.fixture='markup',
 p=>p.profiles.vanilla.pages={},
 p=>p.profiles.vanilla.assemblies={},
 p=>{for(const profile of Object.values(p.profiles))for(const record of Object.values(profile.inputs))record.values.fixture='guide-piece-1'}
];
for(const change of rejected){const payload=pack();change(payload);assert.throws(()=>decodePayload(payload,templates))}
for(const markup of [host(0),templates+host(1),templates.replace('guide-piece:guide-piece-1:end','guide-piece:guide-piece-1:bad')])assert.throws(()=>decodePayload(pack(),markup));
for(const format of ['stardew-guide-v2','stardew-guide-v3','stardew-guide-v4','stardew-guide-v5'])assert.throws(()=>decodePayload({...pack(),format},templates),/Unsupported/);
assert.throws(()=>parseHandbook('<html></html>'));assert.throws(()=>parseHandbook(shell+'<script id="app-payload" type="application/json">{}</script>'));
let current=pack(),runtimeNodes=extractTemplateHosts(shell).map(item=>({id:item.id,dataset:{guidePiece:item.kind},content:{children:[{tagName:'NOSCRIPT',hasAttribute:name=>name==='data-guide-source',textContent:item.content}]}}));
const runtime={window:{},TextEncoder,document:{getElementById:id=>id==='app-payload'?{textContent:JSON.stringify(current)}:null,querySelectorAll:selector=>runtimeNodes.filter(node=>selector==='template[id="'+node.id+'"]')}};
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../../web/pc/shell/page-reader.js'),'utf8'),runtime);
const read=runtime.window.readGuidePage;
for(const scene of scenes)for(const kind of kinds)assert.equal(read(kind,current.profiles[scene].inputs[kind]),page(scene));
const descriptor=current.profiles.vanilla.inputs.cooking;
for(const value of ['old page',{...descriptor,values:{fixture:'guide-piece-99'}},{...descriptor,bytes:-1},{...descriptor,bytes:1},{...descriptor,extra:true}])assert.throws(()=>read('cooking',value));
assert.throws(()=>read('unknown',descriptor));
runtimeNodes.push(runtimeNodes[0]);assert.throws(()=>read('cooking',descriptor),/duplicate/);runtimeNodes.pop();
runtimeNodes[0].dataset.guidePiece='data';assert.throws(()=>read('cooking',descriptor),/kind/);runtimeNodes[0].dataset.guidePiece='literal';
runtimeNodes[0].content.children.push(runtimeNodes[0].content.children[0]);assert.throws(()=>read('cooking',descriptor),/carrier/);runtimeNodes[0].content.children.pop();
for(const change of rejected){current=pack();change(current);assert.throws(()=>{for(const scene of scenes)for(const kind of kinds)read(kind,current.profiles[scene].inputs[kind])})}
current={...pack(),format:'stardew-guide-v5'};assert.throws(()=>read('cooking',descriptor),/manifest/);
console.log('PASS: v7 six common page definitions, two explicit input sets, exact Unicode/entities, malformed definitions/slots/references/kinds/markers/bytes, duplicate or missing pieces, current-only browser and independent readers');
