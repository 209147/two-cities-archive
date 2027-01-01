import {makeOriginalDraft,releaseOriginalDraft,draftPhotoSource,stagePhotoBatch,showFullPhoto,clearFullPhoto,preloadNearbyPhotos,preloadFullPhoto,downloadOriginal} from "./original-photos.js?v=20261231-photo-quality";
import {sceneDisplayGroups,sceneBranchOptions,inferScenePhotoBranch,MAIN_SCENE_BRANCH,COMMON_SCENE_BRANCH} from "./scene-branches.js?v=20270101-linked-scenes";
import {attachPhotoSort} from "./photo-sort.js?v=20261229-photo-drag";
import {sceneLocation,sceneRegionNames,SCENE_PHOTO_LIMIT} from "./scene-regions.js?v=20270101-linked-scenes";
export {sceneLocation};
import {preserveTabPosition} from "./editor-tabs.js?v=20270101-modal-125";
import {industryBranches,industryBranchSearch,createIndustryBranchEditor} from "./industry-branches.js?v=20270101-modal-125";
import {attachSuggestedInput,locationSuggestions} from "./suggestion-input.js?v=20270101-modal-125";
import {bindTextDraft,draftKey} from "./text-drafts.js?v=20270102-draft-layout";
import {MAP_SEEDS,regionDirectoryOrder} from "./map-places.js?v=20270102-artist-create";
import {openEditorAtTop} from "./editor-position.js?v=20270102-drag-position";
import {archiveModalScroll,closeDialog} from "./modal-scroll.js?v=20270102-drag-position";
import {wrapPhotoIndex,createWheelPager,installPhotoNavigation,mountPhotoThumbnails,selectPhotoThumbnail} from "./photo-viewer.js?v=20270102-drag-position";
import {installCardCarousel} from "./card-carousel.js?v=20270102-drag-position";
const SCENE_CAPTION_LIMIT=500;
const $=id=>document.getElementById(id);
function node(tag,cls,text){const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
function button(text,cls,fn){const el=node("button",cls,text);el.type="button";el.addEventListener("click",fn);return el;}
export function groupScenes(entries,dimension="region",groupOrder=dimension==="region"?regionDirectoryOrder(MAP_SEEDS):[]){
  const groups=new Map();
  for(const e of entries){const names=dimension==="faction"?[String(e.affiliation||"").trim()||"未隸屬"]:sceneRegionNames(e);for(const name of names){if(!groups.has(name))groups.set(name,[]);groups.get(name).push(e);}}
  const ranks=new Map(groupOrder.map((name,i)=>[name,i]));
  const rank=name=>{
    if(dimension==="faction")return name==="未隸屬"?Infinity:ranks.get(name)??groupOrder.length;
    if(ranks.has(name))return ranks.get(name);
    const city=name.split("・")[0];
    return ranks.has(city)?ranks.get(city)+0.5:groupOrder.length;
  };
  return [...groups].sort(([a],[b])=>rank(a)-rank(b)||a.localeCompare(b,"zh-Hant")).map(([name,entries])=>({name,entries:entries.sort((a,b)=>(dimension==="region"?(a.regionOrders?.[name]??Infinity)-(b.regionOrders?.[name]??Infinity):0)||(a.groupOrders?.[dimension]??Infinity)-(b.groupOrders?.[dimension]??Infinity))}));
}
// The optional 640px cover is sufficient for ordinary screens. On high-DPI
// displays the main preview may contain more pixels, without loading originals.
export function sceneCardSource(photo,density=globalThis.devicePixelRatio){
  return density>1?photo.url:(photo.coverUrl||photo.url);
}
export function mountSceneThumbnails(container,photos,onSelect){
  mountPhotoThumbnails(container,photos,onSelect,{onHover:preloadFullPhoto});
}
export function selectSceneThumbnail(container,index){
  selectPhotoThumbnail(container,index);
  const active=container.children[index];if(!active||!container.clientHeight)return;
  const bounds=container.getBoundingClientRect(),rect=active.getBoundingClientRect(),z=container.currentCSSZoom||1;
  if(rect.top<bounds.top)container.scrollTop+=(rect.top-bounds.top)/z-3;
  else if(rect.bottom>bounds.bottom)container.scrollTop+=(rect.bottom-bounds.bottom)/z+3;
}
// Resolve a scene affiliation without guessing: unknown names remain ordinary text.
const affiliationRenders=new WeakMap();
export async function renderSceneAffiliation(container,value,lookupFaction,openFaction,lookupOwner,openIndustry){
  const name=String(value||"").trim(),token={};
  affiliationRenders.set(container,token);container.textContent=name;
  if(!name)return;
  let record,kind="factions";
  try{if(lookupOwner){const target=await lookupOwner(name);record=target?.record;kind=target?.kind;}else record=await lookupFaction(name);}catch{return;}
  // Ignore a delayed result if another scene has since replaced this label.
  if(!record||affiliationRenders.get(container)!==token)return;
  const link=container.ownerDocument.createElement("button");
  link.type="button";link.className="character-mention scene-affiliation-link";link.textContent=name;
  link.setAttribute("aria-label","查看"+(kind==="industries"?"產業":"勢力")+" "+record.name);link.setAttribute("aria-haspopup","dialog");
  link.addEventListener("click",()=>kind==="industries"?openIndustry(record):openFaction(record));
  container.replaceChildren(link);
}
// Industry links use the stable association, never a potentially ambiguous scene name.
const industryTitleRenders=new WeakMap();
export async function renderSceneIndustryTitle(container,scene,lookupIndustry,openIndustry){
  const token={};industryTitleRenders.set(container,token);container.textContent=scene.name;
  if(!scene.industryId)return;
  let industry;
  try{industry=await lookupIndustry(scene.industryId);}catch{return;}
  if(!industry||industryTitleRenders.get(container)!==token)return;
  const link=container.ownerDocument.createElement("button");
  link.type="button";link.className="character-mention scene-industry-link";link.textContent=scene.name;
  link.setAttribute("aria-label","查看產業 "+industry.name);link.setAttribute("aria-haspopup","dialog");
  link.addEventListener("click",()=>openIndustry(industry));container.replaceChildren(link);
}
export function sceneIntroduction(scene){return String(scene.description||"").trim()||String(scene.industryType||"").trim();}
export function shouldPageScenePhoto(event,viewer){
  if(event.target?.closest?.("#musicPlayer")||event.target?.closest?.("#sceneThumbnails")||event.target?.closest?.("#sceneViewerCaptionSlot")||event.target?.closest?.("#sceneViewerBranches"))return false;
  const vertical=Math.abs(event.deltaY)>=Math.abs(event.deltaX);
  if(!vertical)return true;
  const description=event.target?.closest?.(".scene-viewer-description");
  if(description&&description.scrollHeight>description.clientHeight+2)return false;
  return viewer.scrollHeight<=viewer.clientHeight+2;
}
export function renderScenePhotoDrafts(list,count,drafts,busy,renderDrafts,canSort=()=>!busy,branchOptions=[],activeKey=MAIN_SCENE_BRANCH){
    list.replaceChildren();
    const matches=p=>activeKey===null||p.branchKey===activeKey;
    const visible=drafts.filter(matches);
    const slots=drafts.flatMap((p,i)=>matches(p)?[i]:[]);
    count.textContent=visible.length+" 張｜共 "+drafts.length+" / "+SCENE_PHOTO_LIMIT+" 張";
    visible.forEach((p,i)=>{
      const item=node("div","scene-draft"),img=node("img");img.src=draftPhotoSource(p);img.alt="場景照片 "+(i+1);
      const actions=node("div","scene-draft-actions");
      const remove=button("移除","button button-outline",()=>{releaseOriginalDraft(p);drafts.splice(drafts.indexOf(p),1);renderDrafts();});remove.disabled=busy;
      const captionLabel=node("label","scene-caption-label","圖片說明"),caption=node("textarea","scene-caption-input");
      caption.rows=2;caption.maxLength=SCENE_CAPTION_LIMIT;caption.placeholder="描述這張場景照片";caption.value=p.caption||"";caption.disabled=busy;
      caption.setAttribute("aria-label","第 "+(i+1)+" 張圖片說明");caption.addEventListener("input",()=>{p.caption=caption.value;});
      captionLabel.append(caption);actions.append(remove);item.append(img,captionLabel);
      if(branchOptions.length>1){
        const label=node("label","scene-caption-label","移至分類"),select=node("select","scene-branch-select");
        const opts=branchOptions;
        for(const branch of opts){const option=node("option","",branch.name);option.value=branch.key;select.append(option);}
        select.value=p.branchKey;
        select.disabled=busy;select.setAttribute("aria-label","第 "+(i+1)+" 張照片場景分類");
        select.addEventListener("change",()=>{p.branchKey=select.value;select.dispatchEvent(new Event("input",{bubbles:true}));renderDrafts();});
        label.append(select);item.append(label);
      }
      item.append(actions);list.append(item);
      attachPhotoSort({list,tile:item,preview:img,index:i,records:visible,render:()=>{slots.forEach((slot,j)=>drafts[slot]=visible[j]);renderDrafts();},canSort});
    });
  }
export async function readScenePhotoFiles(files,drafts,compressPhoto,errors=[],branchKey=MAIN_SCENE_BRANCH){
    const room=Math.max(0,SCENE_PHOTO_LIMIT-drafts.length);
    for(const file of files.slice(0,room)){
      try{
        drafts.push({...makeOriginalDraft(file),branchKey});
      }catch(e){errors.push(file.name+"："+e.message);}
    }
    if(files.length>room)errors.push("每個場景最多 "+SCENE_PHOTO_LIMIT+" 張照片。");
    return errors;
}
export function sceneAffiliationOptions(names){
  return [...new Set([...names,"中立"])];
}
// Export only the downloaded copy; never modify the stored scene photo.
export async function downloadScenePNG(url,fallbackName="場景照片",{
  fetchPhoto=globalThis.fetch,decodeImage=globalThis.createImageBitmap,
  doc=globalThis.document,urls=globalThis.URL,schedule=globalThis.setTimeout
}={}){
  if(!url)return;
  const response=await fetchPhoto(url);
  if(!response.ok)throw Error("無法取得場景照片。");
  let blob=await response.blob();
  if(blob.type!=="image/png"){
    const bitmap=await decodeImage(blob);
    try{
      const canvas=doc.createElement("canvas");
      canvas.width=bitmap.width;canvas.height=bitmap.height;
      const ctx=canvas.getContext("2d");
      if(!ctx)throw Error("無法轉換場景照片。");
      ctx.drawImage(bitmap,0,0);
      blob=await new Promise((resolve,reject)=>canvas.toBlob(png=>png?.type==="image/png"?resolve(png):reject(Error("無法轉換成 PNG。")),"image/png"));
    }finally{bitmap.close?.();}
  }
  const encoded=response.headers.get("Content-Disposition")?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  let name=fallbackName;
  if(encoded){try{name=decodeURIComponent(encoded);}catch{}}
  name=name.replace(/\.(?:jpe?g|png|webp)$/i,"").replace(/[\\/:*?"<>|]/g,"_")+".png";
  const objectURL=urls.createObjectURL(blob);
  try{
    const link=doc.createElement("a");link.href=objectURL;link.download=name;
    doc.body.append(link);try{link.click();}finally{link.remove();}
  }finally{schedule(()=>urls.revokeObjectURL(objectURL),30000);}
}
export function initScenes({api,canEdit,compressPhoto,status,onUnauthorized,orderPanel,loadAffiliations=async()=>[],getLocations=()=>locationSuggestions(MAP_SEEDS),getRegionOrder=()=>regionDirectoryOrder(MAP_SEEDS),loadMapDirectory=async()=>{},lookupFaction=async()=>undefined,openFaction=()=>{},lookupIndustry=async()=>undefined,openIndustry=()=>{},openProfile=null,formatAffiliation=value=>value,lookupOwner,onIndustrySaved=async()=>{},onChange=()=>{}}){
  const root=$("scenePanel"),editor=$("sceneEditor"),form=$("sceneForm"),viewer=$("sceneViewer"),input=$("sceneInput");
  let entries=null,error="",pending=null,editing=null,drafts=[],baseline="",busy=false,viewRecord=null,viewGroup=null,index=0,grouping="faction",orderDraft=null;
  const photoNav=installPhotoNavigation($("sceneViewerImage"),step);
  let downloadingScene=false;
  $("sceneDownload").addEventListener("click",async()=>{
    const photo=viewGroup?.photos?.[index];
    if(downloadingScene||!photo?.downloadUrl||$("sceneViewerImage").parentElement.dataset.photoState!=="ready")return;
    const fallbackName=viewRecord.name+"-"+(index+1);
    downloadingScene=true;$("sceneDownload").disabled=true;
    const button=$("sceneDownload");button.textContent=photo.originalUrl?"下載原圖中…":"轉換 PNG 中…";
    try{if(photo.originalUrl)await downloadOriginal(photo.downloadUrl,fallbackName);else await downloadScenePNG(photo.downloadUrl,fallbackName);}
    catch(e){status("下載照片失敗："+e.message,true);}
    finally{downloadingScene=false;button.textContent="下載照片";button.disabled=$("sceneViewerImage").parentElement.dataset.photoState!=="ready"||!viewGroup?.photos?.[index]?.downloadUrl;}
  });
  let affiliationNames=["中立"],editingIndustryId=null,linkedAffiliation="",linkedLocation="";
  const groupsFor=(records,dimension)=>groupScenes(records,dimension,dimension==="faction"?affiliationNames:getRegionOrder());
  const sceneLocations=()=>[...getLocations(),...(entries||[]).flatMap(e=>[e.location,...industryBranches(e).map(b=>b.location)]).filter(Boolean).map(sceneLocation)];
  const locationPicker=attachSuggestedInput(form.elements.location,sceneLocations,{label:"所在地"});
  const branchEditor=createIndustryBranchEditor({container:$("sceneBranches"),form,locations:sceneLocations,photoTabs:true});
  const affiliationPicker=attachSuggestedInput(form.elements.affiliation,()=>[...affiliationNames,...(entries||[]).map(e=>e.affiliation)],{label:"隸屬"});
  const collapsedGroups=new Set(),searchCollapsedGroups=new Set();let previousQuery="";
  const signature=()=>JSON.stringify([form.elements.name.value,form.elements.location.value,form.elements.affiliation.value,form.elements.description.value,branchEditor.mainName(),branchEditor.read(),drafts.map(p=>[p.id||p.previewUrl||p.data,p.caption||"",p.branchKey??""])]);
  const formStatus=(msg)=>{$("sceneStatus").textContent=msg;};
  const lock=value=>{busy=value;[...form.querySelectorAll("button,input,textarea,select")].forEach(el=>el.disabled=value);if(!value)branchEditor.sync();};
  function handleError(e){formStatus(e.message);if(e.status===401){editor.close();onUnauthorized();}}
  const heading=node("div","section-heading"),title=node("div","heading-title"),titleLine=node("div","title-line"),count=node("p");
  const searchPanel=node("div","search-panel"),searchRow=node("div","search-row"),searchBox=node("div","search"),search=node("input");
  const searchToggle=button("","button search-toggle",()=>setSearchOpen(searchPanel.hidden));
  searchToggle.id="sceneSearchToggle";searchToggle.setAttribute("aria-controls","sceneSearchPanel");
  searchToggle.setAttribute("aria-label","搜尋場景");searchToggle.setAttribute("aria-expanded","false");
  const magnifier=node("span","magnifier");magnifier.setAttribute("aria-hidden","true");searchToggle.append(magnifier);
  searchPanel.id="sceneSearchPanel";searchPanel.hidden=true;search.type="search";search.placeholder="搜尋場景、隸屬或所在地";search.setAttribute("aria-label",search.placeholder);search.spellcheck=false;
  searchBox.append(search);searchRow.append(searchBox,button("清除","button button-outline",()=>{search.value="";render();search.focus();}));searchPanel.append(searchRow);
  titleLine.append(node("h2","","場景名錄"),searchToggle,searchPanel);title.append(titleLine,count);heading.append(title);
  const orderButton=button("調整場景名錄順序","button button-outline directory-order-button",openOrder);orderButton.hidden=true;heading.append(orderButton);
  const tabs=node("div","archive-group-switch scene-grouping"),results=node("div");tabs.setAttribute("role","group");tabs.setAttribute("aria-label","場景分區");
  for(const [value,label] of [["faction","勢力"],["region","地區"]]){
    const tab=button(label,"",()=>{if(grouping!==value){grouping=value;render();}});tab.dataset.sceneGroup=value;tabs.append(tab);
  }
  root.append(heading,tabs,results);
  function setSearchOpen(open,focus=true){
    searchPanel.hidden=!open;searchToggle.setAttribute("aria-expanded",String(open));
    if(focus)(open?search:searchToggle).focus({preventScroll:true});
  }
  search.addEventListener("input",render);
  function cancelAction(){
    if(!searchPanel.hidden||search.value){search.value="";setSearchOpen(false);render();return true;}
    const header=document.activeElement?.closest?.("#scenePanel .industry-group-heading[aria-expanded=true]");
    if(header){header.click();return true;}
    return false;
  }
  function closeOrder(){orderDraft?.remove();orderDraft=null;results.hidden=false;tabs.hidden=false;searchToggle.hidden=false;}
  function openOrder(){
    if(!canEdit()||!entries?.length||orderDraft||pending||error)return;
    search.value="";setSearchOpen(false,false);
    const dimension=grouping,regional=dimension==="region",groups=groupsFor(entries,dimension).map(g=>regional?{...g,entries:g.entries.map(e=>({...e,id:JSON.stringify([g.name,e.id]),displayRegion:g.name}))}:g),items=groups.flatMap(g=>g.entries);
    orderDraft=orderPanel("調整場景名錄順序",items,async ids=>{
      let body={dimension,ids};
      if(regional){const draft=new Map(groups.map(g=>[g.name,[]]));for(const item of ids){const [name,id]=JSON.parse(item);draft.get(name).push(id);}body={dimension,groups:[...draft].map(([name,ids])=>({name,ids}))};}
      await api("/api/scenes/order",{method:"POST",body});closeOrder();await refresh();status("場景名錄順序已儲存。");
    },()=>{closeOrder();render();orderButton.focus({preventScroll:true});},{kind:"scenes",groups,renderItem:record=>sceneCard(record,true),viewLabel:dimension==="faction"?"勢力":"地區"});
    results.before(orderDraft);render();orderDraft.focus({preventScroll:true});
  }
  function render(){
    if(!canEdit()&&orderDraft)closeOrder();
    orderButton.hidden=!canEdit()||!entries?.length||!!orderDraft||!!error;orderButton.disabled=!!pending;
    tabs.hidden=results.hidden=!!orderDraft;
    searchToggle.hidden=!!orderDraft;
    if(orderDraft){count.textContent="共 "+entries.length+" 個場景";return;}
    results.replaceChildren();
    const query=search.value.trim().toLocaleLowerCase();
    if(query!==previousQuery){searchCollapsedGroups.clear();previousQuery=query;}
    const collapsed=query?searchCollapsedGroups:collapsedGroups;
    searchToggle.classList.toggle("has-query",!!query);
    const filtered=(entries||[]).filter(record=>!query||[record.name,record.location,record.affiliation,industryBranchSearch(record),...(record.photos||[]).map(p=>p.caption)].join(" ").toLocaleLowerCase().includes(query));
    count.textContent=error?"載入失敗":entries===null?"載入中…":query?"找到 "+filtered.length+" / "+entries.length+" 個場景":"共 "+entries.length+" 個場景";
    for(const tab of tabs.querySelectorAll("button"))tab.setAttribute("aria-pressed",String(tab.dataset.sceneGroup===grouping));
    if(error){const p=node("div","group-panel empty",error);p.append(button("重新載入","button button-outline",refresh));results.append(p);return;}
    if(!filtered.length){results.append(node("div","group-panel empty",entries?(query?"沒有符合搜尋條件的場景":"尚未收錄場景"):"正在載入場景資料…"));return;}
    for(const [groupIndex,group] of groupsFor(filtered,grouping).entries()){
      const panel=node("section","group-panel"),label=node("span","",group.name),grid=node("div","scene-grid");
      const key=JSON.stringify([grouping,group.name]);grid.id="scene-group-"+groupIndex;grid.hidden=collapsed.has(key);
      const header=button("","group-title industry-group-heading",()=>{
        const closed=!grid.hidden;if(closed)collapsed.add(key);else collapsed.delete(key);
        grid.hidden=closed;header.setAttribute("aria-expanded",String(!closed));
      });
      header.setAttribute("aria-controls",grid.id);header.setAttribute("aria-expanded",String(!grid.hidden));
      label.append(document.createTextNode(" "),node("small","",group.entries.length+" 個場景"));header.append(label);
      for(const record of group.entries)grid.append(sceneCard(record,false,grouping==="region"?group.name:null));
      panel.append(header,grid);results.append(panel);
    }
  }
  function sceneCard(record,reorder=false,region=null){
    const groups=sceneDisplayGroups(record), regionalGroup=region?groups.find(g=>g.location===region):null;
    const card=node(reorder?"button":"article","scene-card"+(reorder?" scene-order-card":"")),preview=reorder?node("div","scene-preview"):button("","scene-preview",()=>openViewer(record,0,regionalGroup?.key)),photos=regionalGroup?.photos||record.photos||[];
    if(reorder)card.type="button";else{
      preview.setAttribute("aria-label","查看場景 "+record.name);
      card.classList.add("scene-card-clickable");preview.setAttribute("aria-haspopup","dialog");
      card.addEventListener("click",event=>{if(!event.target.closest("button,a,input,select,textarea,[role=button]"))openViewer(record,0,regionalGroup?.key);});
    }
    if(photos.length){
      const img=node("img");img.src=sceneCardSource(photos[0]);img.alt=record.name;img.loading="lazy";img.draggable=false;preview.append(img);
      if(photos.length>1){
        preview.append(node("span","scene-count",photos.length+" 張照片"));
        if(!reorder)installCardCarousel(card,preview,photos.map(p=>({...p,url:sceneCardSource(p)})),{prepareImage(){}});
      }
    }else preview.append(node("span","scene-placeholder","尚無場景照片"));
    const info=node("div","scene-info");info.append(node("h3","",record.name));if(regionalGroup&&record.branches?.length)info.querySelector("h3").append(node("small","scene-card-branch",regionalGroup.name));
    if(!reorder&&canEdit())info.append(button("編輯","button button-outline scene-card-edit",()=>openEditor(record,null,regionalGroup?.key)));
    card.append(preview,info);
    return card;
  }
  // Editor-only background generation of small derivatives; never replaces already saved images.
  let thumbnailBackfillRunning=false;
  async function backfillThumbnails(){
    if(thumbnailBackfillRunning||!canEdit()||!Array.isArray(entries))return;
    thumbnailBackfillRunning=true;
    try{
      for(const p of entries.flatMap(e=>e.photos||[])){
        if(!canEdit()||busy)break;
        if(p.thumbnailUrl||p.coverUrl)continue;
        try{
          const response=await fetch(p.originalUrl||p.url,{credentials:"same-origin"});
          if(!response.ok)continue;
          const source=await response.blob();
          if(busy)break;
          const cover=await compressPhoto(source,640,220000),thumbnail=await compressPhoto(source,320,110000);
          await api("/api/scene-photos/"+p.id+"/thumb",{method:"POST",body:{cover,thumbnail}});
          p.coverUrl="/api/scene-photos/"+p.id+"/thumb/640";
          p.thumbnailUrl="/api/scene-photos/"+p.id+"/thumb/320";
        }catch{/* Existing preview remains available. */}
        await new Promise(resolve=>setTimeout(resolve,250));
      }
    }finally{thumbnailBackfillRunning=false;}
  }
  async function refresh(){
    if(pending)return pending;
    error="";pending=(async()=>{try{const [data]=await Promise.all([api("/api/scenes"),loadAffiliations().then(names=>{affiliationNames=sceneAffiliationOptions(names);affiliationPicker.refresh();}).catch(()=>{}),loadMapDirectory().catch(()=>{})]);entries=Array.isArray(data.entries)?data.entries.map(e=>e.industryId?{...e,affiliation:String(formatAffiliation(e.affiliation)||"").trim()}:e):[];}catch(e){error=e.message;}finally{pending=null;render();onChange();void backfillThumbnails();}})();
    render();return pending;
  }
  const draftRecord=()=>({name:form.elements.name.value,location:form.elements.location.value,mainName:branchEditor.mainName(),branches:branchEditor.read()});
  function renderDrafts(){
    const record=draftRecord(),options=sceneBranchOptions(record,true),key=record.branches.length?branchEditor.activeKey():null;
    for(const photo of drafts)photo.branchKey=inferScenePhotoBranch(record,photo,options);
    $("sceneUploadLabel").textContent=key===null?"選擇照片":"選擇照片｜"+(options.find(b=>b.key===key)?.name||"本館");
    renderScenePhotoDrafts($("sceneDrafts"),$("scenePhotoCount"),drafts,busy,renderDrafts,()=>!busy,key===null?[]:options,key);
  }
  form.addEventListener("change",e=>{if(e.target.matches?.("[name=branchName],[name=branchLocation],[name=location],[name=name],[name=mainName]"))renderDrafts();});
  form.addEventListener("input",e=>{if(e.target===form)renderDrafts();});
  let sceneDraft=null,linkedBranches=[],industryVersion=null;
  function changedIndustryFields(){
    const changes={};
    if(form.elements.location.value.trim()!==linkedLocation)changes.location=true;
    if(form.elements.affiliation.value.trim()!==linkedAffiliation)changes.affiliation=true;
    const locations=new Map(linkedBranches.map(b=>[b.key,b.location.trim()]));
    const keys=branchEditor.read().filter(b=>b.location.trim()!==locations.get(b.key)).map(b=>b.key);
    if(keys.length)changes.branchLocations=keys;
    return changes;
  }
  function openEditor(record=null,industry=null,initialBranchKey=MAIN_SCENE_BRANCH){
    if(!canEdit()||busy||editor.open)return;
    if(orderDraft){status("請先儲存或取消名錄排序。",true);return;}
    sceneDraft?.close();sceneDraft=null;
    editing=record;editingIndustryId=industry?.id||record?.industryId||null;drafts=(record?.photos||[]).map(p=>({...p}));form.reset();
    const source=record||industry;
    industryVersion=industry?.updated_at??null;
    form.elements.name.value=source?.name||"";
    linkedLocation=String(record?.location??industry?.location??"").trim();
    linkedAffiliation=String(record?.affiliation??industry?.affiliation??"").trim();
    form.elements.location.value=linkedLocation;
    form.elements.location.maxLength=editingIndustryId?400:240;
    form.elements.affiliation.value=linkedAffiliation;
    form.elements.description.value=record?.description||"";
    branchEditor.write(industryBranches(source));
    branchEditor.setMainName(source?.mainName??"");
    branchEditor.setInherited(Boolean(editingIndustryId));
    linkedBranches=branchEditor.read();
    $("sceneBranches").hidden=false;
    if(editingIndustryId)for(const p of drafts)if(p.branchKey===undefined)p.branchKey=inferScenePhotoBranch({...source,branches:industryBranches(source)},p);
    $("sceneEditorTitle").textContent=record?"編輯場景":"新增場景";$("deleteScene").hidden=!record;formStatus("");
    locationPicker.close();affiliationPicker.close();
    loadAffiliations().then(names=>{affiliationNames=sceneAffiliationOptions(names);affiliationPicker.refresh();}).catch(()=>{});
    branchEditor.selectKey(initialBranchKey);renderDrafts();baseline=signature();
    const readCaptions=()=>JSON.stringify(Object.fromEntries(drafts.filter(p=>p.id).map(p=>[p.id,{caption:p.caption||"",branchKey:p.branchKey}]).sort(([a],[b])=>a.localeCompare(b))));
    sceneDraft=bindTextDraft({form,key:draftKey("scenes",record?.id||(industry?"industry-"+industry.id:null)),
      read:()=>({name:form.elements.name.value,location:form.elements.location.value,affiliation:form.elements.affiliation.value,description:form.elements.description.value,mainName:branchEditor.mainName(),branches:JSON.stringify(branchEditor.read()),photoCaptions:readCaptions(),sharedEdits:editingIndustryId?JSON.stringify(changedIndustryFields()):""}),
      write:(values,{discard=false}={})=>{
        form.elements.name.value=values.name;
        form.elements.description.value=values.description||"";
        if(editingIndustryId){
          // A draft contains only deliberate changes to the linked industry.
          // Clearing the draft must also undo the changes no longer present.
          let changes={},saved=new Map();
          try{
            changes=JSON.parse(values.sharedEdits||"{}")||{};
            saved=new Map(JSON.parse(values.branches||"[]").map(b=>[b.key,b.location]));
          }catch{changes={};}
          form.elements.location.value=changes.location?values.location:linkedLocation;
          form.elements.affiliation.value=changes.affiliation?values.affiliation:linkedAffiliation;
          const keys=Array.isArray(changes.branchLocations)?changes.branchLocations:[];
          branchEditor.write(linkedBranches.map(b=>keys.includes(b.key)&&saved.has(b.key)?{...b,location:saved.get(b.key)}:b));
          branchEditor.selectKey(initialBranchKey);
        }else{
          form.elements.location.value=values.location;form.elements.affiliation.value=values.affiliation||"";
          branchEditor.setMainName(values.mainName??source?.mainName??"");
          try{branchEditor.write(JSON.parse(values.branches||"[]"));}catch{}
        }
        if(discard)for(const p of drafts)if(!p.id)p.caption="";
        try{const captions=JSON.parse(values.photoCaptions||"{}");for(const p of drafts)if(p.id&&typeof captions[p.id]==="string")p.caption=captions[p.id].slice(0,SCENE_CAPTION_LIMIT);else if(p.id&&captions[p.id]?.caption!==undefined){p.caption=captions[p.id].caption.slice(0,SCENE_CAPTION_LIMIT);p.branchKey=captions[p.id].branchKey;}}catch{}
        renderDrafts();
      }});
    openEditorAtTop(editor);
  }
  function mayClose(){return !busy&&(signature()===baseline||confirm("尚有未正式儲存的修改，確定離開？文字草稿將保留，新上傳的照片及其說明不會保留。"));}
  input.addEventListener("change",async()=>{
    if(busy)return;const files=[...input.files],key=branchEditor.activeKey();input.value="";
    lock(true);formStatus("正在處理照片…");const errors=[];
    await readScenePhotoFiles(files,drafts,compressPhoto,errors,key);
    lock(false);renderDrafts();formStatus(errors.join(" / "));
  });
  form.addEventListener("submit",async e=>{
    e.preventDefault();if(busy||!canEdit())return;
    const scene={name:form.elements.name.value.trim(),location:sceneLocation(form.elements.location.value),affiliation:form.elements.affiliation.value.trim(),description:form.elements.description.value.trim(),...(!editingIndustryId?{mainName:branchEditor.mainName().trim()}:{}),branches:branchEditor.read().map(b=>({key:b.key,name:b.name.trim(),location:b.location.trim()?sceneLocation(b.location):""}))};
    if(scene.branches.some(b=>!b.name||!b.location)){formStatus("請填寫分部名稱與所在地。");return;}
    if(!scene.name||(!editingIndustryId&&!form.elements.location.value.trim())){formStatus("請填寫場景名稱與所在地。");return;}
    if(drafts.length>SCENE_PHOTO_LIMIT){formStatus("每個場景最多 "+SCENE_PHOTO_LIMIT+" 張照片，請先移除多餘照片。");return;}
    if(editing)scene.id=editing.id;
    if(editingIndustryId){
      scene.industryId=editingIndustryId;
      const changes=changedIndustryFields();
      if(Object.keys(changes).length){
        scene.industryChanges=changes;
        scene.industryUpdatedAt=editing?.industryUpdatedAt??industryVersion;
        if(changes.location&&!form.elements.location.value.trim()){formStatus("請填寫所在地。");return;}
      }
    }
    lock(true);formStatus("正在儲存場景…");
    try{
      const refs=await stagePhotoBatch(api,drafts,"/api/scenes/photos/stage",compressPhoto,formStatus);
      const photos=refs.map((ref,i)=>({...ref,caption:(drafts[i].caption||"").trim(),branchKey:drafts[i].branchKey||COMMON_SCENE_BRANCH}));
      formStatus("正在儲存場景…");
      await api("/api/scenes",{method:"POST",body:{scene,photos}});sceneDraft?.complete();sceneDraft=null;
      if(scene.industryChanges)await onIndustrySaved(editingIndustryId);
      await refresh();
      if(viewer.open&&viewRecord?.id===editing?.id){
        const updated=entries?.find(s=>s.id===editing.id);
        if(updated){
          const photoId=viewGroup?.photos?.[index]?.id;
          const nextIndex=updated.photos?.findIndex(photo=>photo.id===photoId)??-1;
          const immersive=viewer.classList.contains("scene-immersive");
          renderViewer(updated,Math.max(0,nextIndex),viewGroup?.key);
          if(immersive&&viewGroup?.photos?.length>1)setImmersive(true);
        }
      }
      await closeDialog(editor);status("場景已儲存。");
    }catch(e){handleError(e);}finally{lock(false);renderDrafts();}
  });
  $("deleteScene").addEventListener("click",async()=>{
    if(busy||!editing||!canEdit()||!confirm("確定刪除此場景及全部照片？"))return;
    lock(true);formStatus("正在刪除…");
    try{
      const id=editing.id;
      await api("/api/scenes/"+id,{method:"DELETE"});sceneDraft?.complete();sceneDraft=null;
      await refresh();await closeDialog(editor);
      if(viewer.open&&viewRecord?.id===id)viewer.close();
      status("場景已刪除。");
    }
    catch(e){handleError(e);}finally{lock(false);renderDrafts();}
  });
  editor.addEventListener("close",()=>{if(!editor.open){sceneDraft?.close();sceneDraft=null;drafts.forEach(releaseOriginalDraft);drafts=[];editing=null;editingIndustryId=null;}});
  const thumbnails=$("sceneThumbnails"),immersiveButton=$("sceneImmersive");
  function setImmersive(enabled){
    viewer.classList.toggle("scene-immersive",enabled);
    immersiveButton.setAttribute("aria-pressed",String(enabled));
    immersiveButton.setAttribute("aria-label",enabled?"顯示縮圖":"沉浸式瀏覽");
    if(!enabled)selectSceneThumbnail(thumbnails,index);
  }
  immersiveButton.addEventListener("click",()=>setImmersive(!viewer.classList.contains("scene-immersive")));
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>{
    if(viewer.open)selectSceneThumbnail(thumbnails,index);
  }).observe(thumbnails);
  thumbnails.addEventListener("wheel",event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
    if(thumbnails.scrollWidth>thumbnails.clientWidth&&thumbnails.scrollHeight<=thumbnails.clientHeight){
      thumbnails.scrollLeft+=event.deltaY;event.preventDefault();
    }
  },{passive:false});
  const pager=createWheelPager(step);
  viewer.addEventListener("close",()=>{if(!viewer.open)clearFullPhoto($("sceneViewerImage"));});
  function updateViewer(){
    const photos=viewGroup?.photos||[],p=photos[index];
    photoNav.setCount(photos.length);
    const description=String(p?.caption||"").trim(),captionSlot=$("sceneViewerCaptionSlot");

    $("sceneViewerLocation").textContent=viewGroup?.key===COMMON_SCENE_BRANCH?"各館通用":viewGroup?.location||sceneLocation(viewRecord.location);
    const image=$("sceneViewerImage"),empty=$("sceneViewerEmpty");image.parentElement.hidden=!p;empty.hidden=!!p;
    $("sceneViewerCount").hidden=!p;
    immersiveButton.disabled=photos.length<2;
    if(photos.length<2)setImmersive(false);
    $("sceneDownload").hidden=!p;
    const controls=$("sceneViewerControls");if(controls)controls.hidden=!p&&!canEdit();
    if(!p){
      clearFullPhoto(image);captionSlot.hidden=true;$("sceneViewerCaption").hidden=true;return;
    }
    const renderDetails=()=>{
      image.alt=viewRecord.name+" "+(index+1);
      captionSlot.hidden=!description;
      if(captionSlot.dataset.photoId!==p.id)captionSlot.scrollTop=0;
      captionSlot.dataset.photoId=p.id;
      const caption=$("sceneViewerCaption");
      caption.textContent=description;caption.hidden=!description;
      $("sceneViewerCount").textContent=(index+1)+" / "+photos.length;
      selectSceneThumbnail($("sceneThumbnails"),index);
    };
    if(!viewer.open||image.style.visibility==="hidden")renderDetails();
    $("sceneDownload").disabled=true;
    void showFullPhoto(image,p,()=>{
      renderDetails();$("sceneDownload").disabled=downloadingScene||!p.downloadUrl;
      preloadNearbyPhotos(photos,index);
    });
  }
  function openViewer(record,initialIndex=0,branchKey=null){
    const render=saved=>{
      const latest=(entries||[]).find(item=>item.id===record.id)||record;
      const photoIndex=saved?.photoId?latest.photos?.findIndex(photo=>photo.id===saved.photoId):initialIndex;
      renderViewer(latest,photoIndex>=0?photoIndex:0,saved?.branchKey??branchKey);
    };
    if(openProfile)return openProfile(viewer,render,{key:"scene:"+record.id,label:record.name+"（場景）",capture:()=>({branchKey:viewGroup?.key,photoId:viewGroup?.photos?.[index]?.id})});
    render();archiveModalScroll.open(viewer);viewer.scrollTop=0;viewer.querySelector(".dialog-body").scrollTop=0;
  }
  function renderViewer(record,initialIndex=0,branchKey=null){
    if(!viewer.open||viewRecord?.id!==record.id)clearFullPhoto($("sceneViewerImage"));
    viewRecord=record;index=0;setImmersive(false);pager.reset();$("sceneViewerEdit").hidden=!canEdit();
    renderSceneIndustryTitle($("sceneViewerTitle"),record,lookupIndustry,openIndustry);
    const intro=$("sceneViewerDescription");intro.scrollTop=0;intro.textContent=sceneIntroduction(record);intro.hidden=!intro.textContent;
    const affiliation=String(record.affiliation||"").trim();$("sceneViewerAffiliation").hidden=!affiliation;
    renderSceneAffiliation($("sceneViewerAffiliationValue"),affiliation,lookupFaction,openFaction,lookupOwner,openIndustry);
    const groups=sceneDisplayGroups(record),branchList=$("sceneViewerBranchList");
    branchList.replaceChildren();$("sceneViewerBranches").hidden=groups.length<2;
    const target=record.photos?.[initialIndex];
    const initial=groups.find(g=>g.key===branchKey)||groups.find(g=>g.photos.includes(target))||groups[0];
    branchList.className="archive-group-switch scene-branch-tabs";
    branchList.setAttribute("role","group");branchList.setAttribute("aria-label","選擇場景分類");
    function selectGroup(group,photoIndex=0){
      photoNav.reset();viewGroup=group;index=wrapPhotoIndex(photoIndex,0,group.photos.length);pager.reset();
      for(const tab of branchList.children)tab.setAttribute("aria-pressed",String(tab.dataset.branchKey===group.key));
      mountSceneThumbnails($("sceneThumbnails"),group.photos,i=>{index=i;updateViewer();});selectSceneThumbnail(thumbnails,index);updateViewer();
    }
    for(const group of groups){
      const tab=button(group.name+"（"+group.photos.length+"）","",()=>preserveTabPosition(branchList,()=>selectGroup(group)));tab.dataset.branchKey=group.key;branchList.append(tab);
    }
    selectGroup(initial,Math.max(0,initial.photos.indexOf(target)));
    selectSceneThumbnail($("sceneThumbnails"),index);
  }
  function step(delta){if(!viewer.open||!viewGroup?.photos?.length)return;index=wrapPhotoIndex(index,delta,viewGroup.photos.length);updateViewer();}
  viewer.addEventListener("close",()=>{if(!viewer.open){delete $("sceneViewerCaptionSlot").dataset.photoId;$("sceneThumbnails").replaceChildren();$("sceneThumbnails").hidden=true;setImmersive(false);viewRecord=null;viewGroup=null;}});
  $("sceneViewerEdit").addEventListener("click",()=>{
    if(!canEdit()||busy||!viewRecord)return;
    openEditor(viewRecord,null,viewGroup?.key);
  });
  viewer.addEventListener("wheel",e=>{if(viewer.dataset.dialogClosing)return;if(viewGroup?.photos?.length>1&&shouldPageScenePhoto(e,viewer.querySelector(".dialog-body")||viewer))pager.handle(e);},{passive:false});
  const forIndustry=id=>(entries||[]).find(scene=>scene.industryId===id);
  async function load(){if(entries===null||error)await refresh();return !error&&entries!==null;}
  async function openIndustryEditor(industry){
    if(!canEdit())return;
    await refresh();
    if(error||entries===null){status("場景資料無法載入，請重新整理後再試。",true);return;}
    openEditor(forIndustry(industry.id)||null,industry);
  }
  return {render,refresh,load,count:()=>entries?.length,forIndustry,openIndustryEditor,openEditor,openViewer,mayClose,cancelAction,closeOrder};
}

