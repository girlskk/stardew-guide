/* Presentation only. Explicit hosts and semantic callbacks own every operation. */
(()=>{
 'use strict';
 const query='(max-width: 760px), (pointer: coarse) and (max-width: 1100px)';
 let nextPanel=0,nextTable=0,owners=0;
 const tableModels=new WeakMap(),densityBindings=new Set(),densityMedia=matchMedia(query),densityKey='stardew-guide-table-presentation-v1';
 let mobileDensity=null,nextCell=0;
 function decodeDensity(value){try{const saved=JSON.parse(value);return saved?.schemaVersion===1&&['compact','standard'].includes(saved.mobileDensity)?saved.mobileDensity:'compact'}catch{return 'compact'}}
 function density(){if(mobileDensity===null){try{mobileDensity=decodeDensity(localStorage.getItem(densityKey))}catch{mobileDensity='compact'}}return mobileDensity}
 function tableLayout(table){const model=tableModels.get(table);return model?{mode:densityMedia.matches?density():'desktop',viewportWidth:document.documentElement.clientWidth||window.innerWidth||360,columns:model.definitions}:null}
 function refreshDensity(){for(const binding of densityBindings)binding();window.refreshAllTableWidths?.()}
 function densityStorage(event){if(event.key!==densityKey&&event.key!==null)return;mobileDensity=decodeDensity(event.key===null?null:event.newValue);refreshDensity()}
 function setDensity(value){if(!['compact','standard'].includes(value)||value===density())return;mobileDensity=value;try{localStorage.setItem(densityKey,JSON.stringify({schemaVersion:1,mobileDensity:value}))}catch{}refreshDensity()}
 const element=(tag,text)=>{const value=document.createElement(tag);if(text!==undefined)value.textContent=text;return value};
 const button=(text,action)=>{const value=element('button',text);value.type='button';value.addEventListener('click',action);return value};
 function controlGroups({host,page,groups}){
  if(!host||!page||typeof page.isActive!=='function'||!Array.isArray(groups))throw new TypeError('Control groups require an explicit host, page and groups');
  const entries=[],elements={},buttons={},nodes=new Set(),ids=new Set();let disposed=false;
  for(const group of groups){
   if(!['filters','planning'].includes(group.id)||ids.has(group.id)||!Array.isArray(group.nodes)||typeof group.reset!=='function')throw new TypeError('Invalid explicit control group');
   ids.add(group.id);
   for(const node of group.nodes){if(!node||node===host||!host.contains(node)||nodes.has(node)||[...nodes].some(other=>other.contains(node)||node.contains(other)))throw new TypeError('Each control belongs to one explicit non-overlapping group');nodes.add(node)}
  }
  host.classList.add('guide-control-groups');
  for(const group of groups){
   if(!group.nodes.length)continue;
   const section=element('div'),heading=element('div'),body=element('div'),reset=element('button',group.id==='filters'?'重置':'恢复默认'),markers=[];
   section.className='guide-control-group';section.dataset.guideControlGroup=group.id;section.setAttribute('role','group');section.setAttribute('aria-label',group.id==='filters'?'筛选条件':'规划参数');heading.className='guide-control-heading';body.className='guide-control-body';reset.type='button';reset.className=group.id==='filters'?'guide-filter-reset':'guide-plan-reset';reset.dataset[group.id==='filters'?'guideFilterReset':'guidePlanReset']=group.resetId||group.id;
   heading.append(element('strong',group.id==='filters'?'筛选条件':'规划参数'),reset);section.append(heading,body);
   for(const node of group.nodes){const marker=document.createComment('control-group:'+group.id);node.before(marker);markers.push({node,marker});body.append(node)}
   const onReset=()=>{if(!disposed&&page.isActive()&&(!group.available||group.available()))group.reset()};reset.addEventListener('click',onReset);host.append(section);elements[group.id]=section;buttons[group.id]=reset;entries.push({group,section,reset,markers,onReset});
  }
  const refresh=()=>{if(!disposed)for(const entry of entries)entry.section.hidden=entry.group.available?!entry.group.available():false};refresh();
  return Object.freeze({elements:Object.freeze(elements),buttons:Object.freeze(buttons),refresh,dispose(){if(disposed)return;disposed=true;for(const entry of entries){entry.reset.removeEventListener('click',entry.onReset);for(const {node,marker}of entry.markers){if(marker.isConnected)marker.after(node);marker.remove()}entry.section.remove()}entries.length=0;host.classList.remove('guide-control-groups')}});
 }
 function panel(label,{apply,cancel}){
  const dialog=element('dialog'),heading=element('header'),title=element('h2',label),body=element('div'),footer=element('footer'),error=element('p','配置尚未应用，请检查输入；若条件已变化，请取消后重新打开。');
  dialog.id='guide-panel-'+(++nextPanel);title.id=dialog.id+'-title';dialog.setAttribute('aria-labelledby',title.id);error.hidden=true;error.setAttribute('role','status');error.className='guide-panel-error';dialog.className='guide-mobile-panel';body.className='guide-mobile-panel-body';let closing=false,opener=null,session=false;
  function returnFocus(){opener?.setAttribute('aria-expanded','false');opener?.isConnected&&opener.focus({preventScroll:true})}
  function close(commit=false){if(closing)return;if(!dialog.open){if(session){session=false;cancel?.();returnFocus()}return}closing=true;try{if(commit&&apply?.()===false){error.hidden=false;return}if(!commit)cancel?.();session=false;dialog.close();returnFocus()}finally{closing=false}}
  const frameClose=button('关闭',()=>close());heading.append(title,frameClose);footer.append(button('取消',()=>close()),button('应用',()=>close(true)));footer.lastElementChild.className='guide-primary-action';dialog.append(heading,error,body,footer);document.body.append(dialog);window.GuideDialogChrome.mount({dialog,closeButton:frameClose,label:'关闭'+label});
  const onCancel=event=>{event.preventDefault();close()},onClick=event=>{if(event.target===dialog){const box=dialog.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)close()}};
  const onClose=()=>{if(dialog.open||!session)return;session=false;cancel?.();returnFocus()};
  dialog.addEventListener('cancel',onCancel);dialog.addEventListener('click',onClick);dialog.addEventListener('close',onClose);
  return {dialog,body,open(source){opener=source;session=true;error.hidden=true;source.setAttribute('aria-controls',dialog.id);source.setAttribute('aria-haspopup','dialog');source.setAttribute('aria-expanded','true');if(!dialog.open)dialog.showModal()},close,dispose(){close();dialog.removeEventListener('cancel',onCancel);dialog.removeEventListener('click',onClick);dialog.removeEventListener('close',onClose);dialog.remove()}};
 }
 function create({page,groups=[],onContext=()=>{}}){
  if(!page||typeof page.isActive!=='function')throw new TypeError('Presentation requires its page runtime');
  const media=matchMedia(query),coarse=matchMedia('(pointer: coarse)'),entries=new Map();let disposed=false,opened=null;owners++;
  const context=()=>({mobile:media.matches,width:document.documentElement.clientWidth,coarsePointer:coarse.matches});let lastContext=context();
  const available=node=>node?.isConnected&&!node.closest('[hidden]');
  function releaseInline(entry){for(const item of entry.inlineItems){if(item.marker.isConnected&&item.marker.nextSibling!==item.node)item.marker.after(item.node);item.marker.remove()}entry.inlineItems=[];entry.inlineHost.replaceChildren()}
  function refreshInline(entry){const nodes=entry.group.inline?.()||[];if(!Array.isArray(nodes))throw new TypeError('Inline controls require explicit nodes');
   if(nodes.length!==entry.inlineItems.length||nodes.some((node,index)=>entry.inlineItems[index]?.node!==node)){releaseInline(entry);for(const node of nodes){if(!node||!entry.host?.contains(node))throw new TypeError('Inline control must belong to its configuration host');const marker=document.createComment('inline:'+entry.group.id);node.before(marker);entry.inlineItems.push({node,marker})}}
   for(const [index,item]of entry.inlineItems.entries()){if(media.matches){const next=entry.inlineHost.childNodes[index]||null;if(next!==item.node)entry.inlineHost.insertBefore(item.node,next)}else if(item.marker.isConnected&&item.marker.nextSibling!==item.node)item.marker.after(item.node)}entry.inlineHost.hidden=!media.matches||!entry.inlineItems.length;
  }
  function restore(entry){if(entry.host&&entry.marker?.isConnected){entry.marker.after(entry.host);entry.host.classList.add('guide-mobile-collapsed');if(entry.host.tagName==='DETAILS')entry.host.open=entry.wasOpen}if(opened===entry)opened=null}
  function mount(group){
   const entry={group,host:null,marker:null,inlineItems:[],inlineHost:element('div'),access:element('div'),trigger:button(group.label,event=>{event.stopPropagation();open(entry)}),modal:null};entry.trigger.className='guide-mobile-only guide-config-trigger';entry.trigger.dataset.guideConfig=group.id;entry.inlineHost.className='guide-search-inline';entry.access.className='guide-mobile-only guide-query-access';entry.access.append(entry.trigger,entry.inlineHost);
   entry.modal=panel(group.label,{apply(){if(group.apply?.()===false)return false;restore(entry);refresh()},cancel(){group.cancel?.();restore(entry);refresh()}});entries.set(group.id,entry);return entry;
  }
  function open(entry){if(disposed||!page.isActive()||!available(entry.host))return;if(opened&&opened!==entry)opened.modal.close();entry.group.begin?.();opened=entry;entry.wasOpen=entry.host.open;if(entry.host.tagName==='DETAILS')entry.host.open=true;entry.host.classList.remove('guide-mobile-collapsed');entry.modal.body.append(entry.host);entry.modal.open(entry.trigger)}
  function refresh(){if(disposed)return;if(opened&&!opened.modal.dialog.open)opened.modal.close();document.documentElement.classList.toggle('guide-mobile-context',media.matches);
   for(const group of groups){const entry=entries.get(group.id)||mount(group),host=group.element();if(opened===entry)continue;
    if(host!==entry.host){releaseInline(entry);entry.marker?.remove();entry.access.remove();entry.host?.classList.remove('guide-mobile-collapsed');entry.host=host;entry.marker=null;if(host){entry.marker=document.createComment('presentation:'+group.id);host.before(entry.marker,entry.access);host.classList.add('guide-mobile-collapsed')}}if(host)refreshInline(entry);entry.access.hidden=!available(host);
   }
  }
  const changed=()=>{if(disposed)return;const next=context();if(next.mobile===lastContext.mobile&&next.width===lastContext.width&&next.coarsePointer===lastContext.coarsePointer)return;lastContext=next;if(!next.mobile)opened?.modal.close();refresh();onContext(next)};media.addEventListener('change',changed);coarse.addEventListener('change',changed);window.addEventListener('resize',changed);refresh();
  return Object.freeze({context,refresh,deactivate(){for(const entry of entries.values())entry.modal.close()},dispose(){if(disposed)return;for(const entry of entries.values()){entry.modal.dispose();releaseInline(entry);entry.host?.classList.remove('guide-mobile-collapsed');entry.access.remove();entry.marker?.remove()}entries.clear();media.removeEventListener('change',changed);coarse.removeEventListener('change',changed);window.removeEventListener('resize',changed);if(--owners===0)document.documentElement.classList.remove('guide-mobile-context');disposed=true}});
 }
 function mountColumns({table,definitions,getOrder,onSettings,getVisible,getSort,onSort,isActive=()=>true,settingsActions=[]}){
  const Columns=window.GuideSemanticColumns,tools=element('div'),picker=element('details'),summary=element('summary','表格设置'),popup=element('div'),list=element('div'),sortControls=element('div'),densityControls=element('label','显示密度 '),densitySelect=element('select'),hint=element('span','左右滑动查看全部列'),rows=new Map(),compactCells=new Map(),actionReleases=[];let disposed=false,orderKey='',clipFrame=0,submitting=false;
  if(typeof onSettings!=='function')throw new TypeError('Table presentation requires one settings operation');
  if(!Array.isArray(settingsActions)||settingsActions.some(action=>!action||typeof action.id!=='string'||!action.id||typeof action.label!=='string'||!action.label||typeof action.getSettings!=='function')||new Set(settingsActions.map(action=>action.id)).size!==settingsActions.length)throw new TypeError('Invalid table settings actions');
  function perform(action){if(disposed||!isActive())return false;submitting=true;try{return action()}finally{submitting=false;refresh()}}
  tableModels.set(table,{definitions});
  if(!table.id){let identity;do{identity='guide-table-'+(++nextTable)}while(document.getElementById(identity));table.id=identity}
  tools.className='guide-touch-table-tools';picker.className='guide-table-settings';summary.dataset.guideTableSettings=table.id;summary.setAttribute('aria-expanded','false');popup.id=table.id+'-settings-panel';popup.className='guide-table-settings-panel';popup.setAttribute('role','group');popup.setAttribute('aria-label','表格设置');summary.setAttribute('aria-controls',popup.id);list.className='guide-table-settings-list';sortControls.className='guide-table-settings-sort';
  densityControls.className='guide-table-density-control';densitySelect.dataset.guideTableDensity=table.id;densitySelect.setAttribute('aria-label','手机表格显示密度');for(const [value,text]of [['compact','紧凑'],['standard','标准']]){const option=element('option',text);option.value=value;densitySelect.append(option)}densityControls.append(densitySelect);const changeDensity=()=>{if(!disposed&&isActive())setDensity(densitySelect.value)};densitySelect.addEventListener('change',changeDensity);
  const actionButtons=settingsActions.map(action=>{const control=element('button',action.label),apply=()=>perform(()=>onSettings(action.getSettings()));control.type='button';control.dataset.guideTableAction=action.id;control.addEventListener('click',apply);actionReleases.push(()=>control.removeEventListener('click',apply));return control}),actionGroup=actionButtons.length?element('div'):null;
  if(actionGroup){actionGroup.className='device-picker-actions';actionGroup.append(...actionButtons)}
  const reset=button('恢复默认列设置',()=>perform(()=>onSettings({order:Columns.normalizeOrder(definitions,null),visible:Columns.defaultVisible(definitions)})));reset.dataset.guideColumnsReset=table.id;popup.append(densityControls,sortControls,list,...(actionGroup?[actionGroup]:[]),reset);picker.append(summary,popup);tools.append(hint,picker);const host=table.closest('.scroll')||table;if(!window.mountTablePresentationTools?.(table,tools))host.before(tools);
  const pickerView=window.GuideDevicePicker.mount(picker,{onChange(){},onAction(){}}),byId=new Map(definitions.map(column=>[column.id,column]));
  let sortSelect=null,directionSelect=null;
  if(getSort&&onSort){const label=element('label','排序 ');sortSelect=element('select');directionSelect=element('select');sortSelect.dataset.guideColumnSort=table.id;directionSelect.dataset.guideColumnDirection=table.id;sortSelect.setAttribute('aria-label','排序列');directionSelect.setAttribute('aria-label','排序方向');for(const column of definitions.filter(column=>column.sortable!==false)){const option=element('option',column.label);option.value=column.id;sortSelect.append(option)}for(const [value,text]of [[1,'升序'],[-1,'降序']]){const option=element('option',text);option.value=String(value);directionSelect.append(option)}const changeSort=()=>perform(()=>onSort([sortSelect.value,Number(directionSelect.value)]));sortSelect.addEventListener('change',changeSort);directionSelect.addEventListener('change',changeSort);label.append(sortSelect,directionSelect);sortControls.append(label)}else sortControls.hidden=true;
  function place(){if(!picker.open)return;const box=summary.getBoundingClientRect(),origin=picker.getBoundingClientRect(),width=document.documentElement.clientWidth||window.innerWidth||360,height=window.innerHeight||document.documentElement.clientHeight||640,panelWidth=Math.min(360,Math.max(160,width-24)),left=Math.max(12,Math.min(box.left,width-panelWidth-12)),below=height-box.bottom-12,above=box.top-12,up=below<160&&above>below;popup.style.width=panelWidth+'px';popup.style.left=(left-origin.left)+'px';popup.style.top=up?'auto':'calc(100% + 4px)';popup.style.bottom=up?'calc(100% + 4px)':'auto';popup.style.maxHeight=Math.min(400,Math.max(80,up?above:below))+'px'}
  function redraw(){const order=Columns.normalizeOrder(definitions,getOrder()),key=JSON.stringify(order),visible=new Set(getVisible?getVisible():definitions.map(column=>column.id));
   if(key!==orderKey){rows.clear();list.replaceChildren();for(const [index,id]of order.entries()){const column=byId.get(id),row=element('div'),label=element('label'),check=element('input');row.className='guide-touch-column-row';row.dataset.guideColumnId=id;check.type='checkbox';check.dataset.guideColumnVisible=id;check.disabled=!!column.fixed;check.addEventListener('change',()=>perform(()=>{const selected=new Set(getVisible?getVisible():definitions.map(column=>column.id));if(check.checked)selected.add(id);else selected.delete(id);onSettings({visible:definitions.filter(value=>value.fixed||selected.has(value.id)).map(value=>value.id)})}));label.append(check,document.createTextNode(column.label));const move=offset=>{if(disposed||!isActive())return;const current=Columns.normalizeOrder(definitions,getOrder()),target=current[current.indexOf(id)+offset];if(!target)return;perform(()=>onSettings({order:Columns.moveOrder(definitions,current,id,target,{after:offset>0})}));rows.get(id)?.[offset<0?'up':'down'].focus({preventScroll:true})};const upButton=button('上移',()=>move(-1)),downButton=button('下移',()=>move(1));for(const [control,action]of [[upButton,'up'],[downButton,'down']]){control.dataset.guideColumnMove=action;control.dataset.guideColumnId=id;control.setAttribute('aria-label',column.label+(action==='up'?'上移':'下移'))}upButton.disabled=!!column.fixed||index===0||!!byId.get(order[index-1])?.fixed;downButton.disabled=!!column.fixed||index===order.length-1;row.append(label,upButton,downButton);list.append(row);rows.set(id,{check,up:upButton,down:downButton})}orderKey=key}
   for(const [id,row]of rows)row.check.checked=!!byId.get(id).fixed||visible.has(id);if(sortSelect){const sort=getSort();sortSelect.value=sort[0];directionSelect.value=String(sort[1])}
  }
  function cancelClip(){if(clipFrame){cancelAnimationFrame(clipFrame);clipFrame=0}}
  function setHidden(control,hidden){if(control.hidden!==hidden)control.hidden=hidden}
  function collapseCells(){cancelClip();for(const [cell,item]of compactCells){if(cell.hasAttribute('data-guide-cell-expanded'))delete cell.dataset.guideCellExpanded;if(item.button.getAttribute('aria-expanded')!=='false')item.button.setAttribute('aria-expanded','false');if(item.button.textContent!=='展开')item.button.textContent='展开'}}
  function releaseCell(cell,item){if(item.content.parentElement===cell)item.content.replaceWith(...item.content.childNodes);item.button.remove();delete cell.dataset.guideCellExpanded}
  function tableActive(){return !disposed&&isActive()&&table.isConnected!==false&&!table.closest('[hidden]')&&(!window.reportVisibility||window.reportVisibility.isVisible(table))}
  function scheduleClip(mode){
   cancelClip();if(mode!=='compact'||!compactCells.size||!tableActive())return;
   clipFrame=requestAnimationFrame(()=>{clipFrame=0;if(!tableActive())return;clipFrame=requestAnimationFrame(()=>{
    clipFrame=0;if(!tableActive())return;
    // One context read and all overflow reads precede every visibility write.
    const compact=tableLayout(table).mode==='compact',updates=[];
    for(const [cell,item]of compactCells){const expanded=cell.dataset.guideCellExpanded==='true';updates.push([item.button,!compact||(!expanded&&item.content.scrollHeight<=item.content.clientHeight+1)])}
    for(const [control,hidden]of updates)setHidden(control,hidden);
   })});
  }
  function syncPresentation(){
   const mode=tableLayout(table).mode;if(table.dataset.guideTableDensity!==mode)table.dataset.guideTableDensity=mode;densitySelect.value=density();setHidden(densityControls,mode==='desktop');
   for(const cell of table.querySelectorAll('[data-column-id]')){const definition=byId.get(cell.dataset.columnId);if(!definition)continue;const kind=definition.kind||'text';if(cell.dataset.guideCellKind!==kind)cell.dataset.guideCellKind=kind;if(definition.unit&&cell.dataset.guideCellUnit!==definition.unit)cell.dataset.guideCellUnit=definition.unit;if(['TH','TD'].includes(cell.tagName)){const fixed=definition.fixed?'1':'0';if(cell.dataset.columnFixed!==fixed)cell.dataset.columnFixed=fixed}}
   for(const [cell,item]of compactCells)if(!table.contains(cell)||item.content.parentElement!==cell||item.button.parentElement!==cell){releaseCell(cell,item);compactCells.delete(cell)}
   for(const cell of table.querySelectorAll('[data-guide-compact-text]')){
    if(cell.closest('table')!==table||compactCells.has(cell))continue;
    const content=element('div'),control=element('button','展开');control.type='button';control.hidden=true;content.className='guide-compact-content';content.id='guide-cell-content-'+(++nextCell);content.append(...cell.childNodes);control.dataset.guideCellExpand='';control.className='guide-cell-expand';control.setAttribute('aria-controls',content.id);control.setAttribute('aria-expanded','false');cell.append(content,control);compactCells.set(cell,{content,button:control});
   }
   if(mode==='desktop')collapseCells();
   if(mode!=='compact')for(const item of compactCells.values())setHidden(item.button,true);
   scheduleClip(mode);
  }
  const expandCell=event=>{const control=event.target.closest?.('[data-guide-cell-expand]');if(!control||disposed||!isActive()||tableLayout(table).mode==='desktop')return;const cell=control.parentElement,item=compactCells.get(cell);if(!item||item.button!==control||control.hidden)return;event.stopPropagation();const expanded=cell.dataset.guideCellExpanded!=='true';cell.dataset.guideCellExpanded=String(expanded);control.setAttribute('aria-expanded',String(expanded));control.textContent=expanded?'收起':'展开';scheduleClip(tableLayout(table).mode)},cellKey=event=>{if(['Enter',' '].includes(event.key)&&event.target.closest?.('[data-guide-cell-expand]'))event.stopPropagation()};table.addEventListener('click',expandCell,true);table.addEventListener('keydown',cellKey,true);
  function close(){pickerView.close();summary.setAttribute('aria-expanded','false');collapseCells()}
  function refresh(){if(disposed||submitting)return;tools.hidden=!table.isConnected||!!table.closest('[hidden]');if(!tableActive()){close();return}syncPresentation();if(picker.open){redraw();place()}}
  function open(){if(disposed||!isActive())return false;redraw();picker.open=true;summary.setAttribute('aria-expanded','true');place();return true}
  const toggle=event=>{event.preventDefault();if(disposed||!isActive())return;if(picker.open){close();scheduleClip(tableLayout(table).mode)}else open()},syncExpanded=()=>summary.setAttribute('aria-expanded',String(picker.open)),resize=()=>{close();refresh()},changed=()=>{collapseCells();refresh()},focused=()=>{if(tableActive())scheduleClip(tableLayout(table).mode)},releaseVisibility=window.reportVisibility?.register(()=>{if(!isActive()||!window.reportVisibility.isVisible(table))close()},90,()=>!disposed);summary.addEventListener('click',toggle);picker.addEventListener('toggle',syncExpanded);window.addEventListener('resize',resize);window.addEventListener('blur',close);window.addEventListener('focus',focused);if(!densityBindings.size){window.addEventListener('storage',densityStorage);densityMedia.addEventListener('change',refreshDensity)}densityBindings.add(changed);refresh();
  return Object.freeze({refresh,open,isOpen:()=>!disposed&&picker.open,close,dispose(){if(disposed)return;close();disposed=true;cancelClip();releaseVisibility?.();pickerView.dispose();for(const release of actionReleases)release();actionReleases.length=0;summary.removeEventListener('click',toggle);picker.removeEventListener('toggle',syncExpanded);densitySelect.removeEventListener('change',changeDensity);table.removeEventListener('click',expandCell,true);table.removeEventListener('keydown',cellKey,true);window.removeEventListener('resize',resize);window.removeEventListener('blur',close);window.removeEventListener('focus',focused);densityBindings.delete(changed);if(!densityBindings.size){window.removeEventListener('storage',densityStorage);densityMedia.removeEventListener('change',refreshDensity)}tableModels.delete(table);delete table.dataset.guideTableDensity;for(const [cell,item]of compactCells)releaseCell(cell,item);compactCells.clear();rows.clear();tools.remove()}});
 }
 window.GuideMobilePresentation=Object.freeze({create,controlGroups,mountColumns,tableLayout,mediaQuery:query});
})();
