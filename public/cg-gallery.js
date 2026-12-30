import {stageOriginalPhoto,upgradeOriginal,downloadOriginal,displayPhoto} from "./original-photos.js?v=20261231-full-originals";
import {openEditorAtTop} from "./editor-position.js?v=20261228-all-editors";
import {attachCGSymbolPickers,renderCGSymbolText} from "./cg-symbols.js?v=20261231-cg-single-text";
import {bindTextDraft,draftKey} from "./text-drafts.js?v=20261227-drafts";
import {coverGeometry,zoomValue} from "./format.js";
import {createWheelPager,installPhotoNavigation,downloadPhoto} from "./photo-viewer.js?v=20261230-photo-overlay";

const $=id=>document.getElementById(id);
const el=(tag,cls="",text)=>{const node=document.createElement(tag);node.className=cls;if(text!==undefined)node.textContent=text;return node;};
const button=(text,cls,action)=>{const b=el("button",cls,text);b.type="button";if(action)b.addEventListener("click",action);return b;};
const DEFAULT_WORKS=[{id:"muse",title:"暮色經年"},{id:"kiss",title:"以吻封罪"},{id:"forbidden",title:"禁愛無期"}];
export const CG_CATEGORIES=[["story","劇情CG"],["character","人物CG"],["interaction","互動CG"],["special","特別CG"]];
const normalizeWorkId=(id,works=DEFAULT_WORKS)=>works.some(w=>w.id===id)?id:"";
const workTitle=(id,works=DEFAULT_WORKS)=>works.find(w=>w.id===id)?.title||"未分類";
const categoryTitle=id=>CG_CATEGORIES.find(([key])=>key===id)?.[1]||"";
const normalizeCategory=id=>CG_CATEGORIES.some(([key])=>key===id)?id:"";
export function filterCGEntries(entries,{work=null,category="all",query="",works=DEFAULT_WORKS}={}){
  const q=query.trim().toLocaleLowerCase();
  return entries.filter(e=>(work===null||normalizeWorkId(e.workId,works)===work)&&(category==="all"||(e.category||"")===category)&&
    (!q||[e.title,e.description,workTitle(e.workId,works),categoryTitle(e.category)].join(" ").toLocaleLowerCase().includes(q)));
}
// Preserve positions of all entries outside the selected work/category.
export function mergeCGOrder(entries,scopeIds,orderedIds){
  const scope=new Set(scopeIds);
  if(scope.size!==orderedIds.length||new Set(orderedIds).size!==scope.size||orderedIds.some(id=>!scope.has(id)))throw Error("CG排序資料不正確。");
  let index=0;return entries.map(entry=>scope.has(entry.id)?orderedIds[index++]:entry.id);
}
const frameCoordinate=v=>typeof v==="number"&&Number.isFinite(v)?Math.min(100,Math.max(0,v)):50;
export function normalizeCGFrame(frame={}){
  return {frameX:frameCoordinate(frame?.frameX),frameY:frameCoordinate(frame?.frameY),frameZoom:zoomValue(frame?.frameZoom)};
}
export function dragCGFrame(frame,geometry,dx,dy){
  const initial=normalizeCGFrame(frame);
  return normalizeCGFrame({...initial,frameX:geometry.overX>1?initial.frameX-dx*100/geometry.overX:initial.frameX,frameY:geometry.overY>1?initial.frameY-dy*100/geometry.overY:initial.frameY});
}
export function applyCGFrame(img,record){
  const {frameX,frameY,frameZoom}=normalizeCGFrame(record);
  const position=frameX+"% "+frameY+"%";
  img.style.objectPosition=position;img.style.transformOrigin=position;img.style.transform="scale("+(frameZoom/100)+")";
}
// Wheel over the image pages even when a long description makes the dialog
// scrollable; elsewhere, vertical scrolling can still reveal that description.
export function shouldPageCGPhoto(event,viewer){
  if(event.target?.closest?.(".cg-viewer-image")||Math.abs(event.deltaX)>Math.abs(event.deltaY))return true;
  const description=event.target?.closest?.(".cg-viewer-description");
  if(description&&description.scrollHeight>description.clientHeight+2)return false;
  const body=viewer.querySelector?.(".dialog-body")||viewer;
  return body.scrollHeight<=body.clientHeight+2;
}
// Only an explicit cover click moves the page. A filter, save or re-render must
// not pull readers away from the photo or category they were looking at.
export function revealCGWork(panel,win=window){
  const header=panel.ownerDocument.querySelector("#archiveShell .topbar");
  const offset=(header?.getBoundingClientRect().bottom||0)+Math.max(12,Math.min(36,win.innerHeight*.04));
  const distance=panel.getBoundingClientRect().top-offset;
  if(distance>1)win.scrollBy({top:distance,behavior:win.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}

async function readCGPhoto(file,compressPhoto){
  if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("僅支援 JPG、PNG、WebP。");
  if(file.size>30_000_000)throw Error("原圖請小於 30 MB。");
  if(file.size>1_080_000)return {...await compressPhoto(file),originalFile:file};
  const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=()=>reject(Error("讀取照片失敗。"));reader.readAsDataURL(file);
  });
  return {mime:file.type,data,originalFile:file};
}
export function initCGGallery({api,canEdit,compressPhoto,status,onUnauthorized,orderPanel}){
  const root=$("cgPanel"),editor=$("cgEditor"),viewer=$("cgViewer"),form=$("cgForm"),input=$("cgInput"),preview=$("cgPreview"),save=$("cgSave"),remove=$("cgDelete");
  const workEditor=$("cgWorkEditor"),workForm=$("cgWorkForm"),workInput=$("cgWorkInput"),workPreview=$("cgWorkPreview"),workSave=$("cgWorkSave"),workRemove=$("cgWorkRemove");
  const viewerImage=$("cgViewerImage"),photoNav=installPhotoNavigation(viewerImage,step);
  let viewerImageUrl="",viewerImageRevision=0;
  $("cgDownload").addEventListener("click",async()=>{const entry=entries.find(entry=>entry.id===viewId);if(!entry?.originalUrl){downloadPhoto(entries.find(entry=>entry.id===viewId)?.downloadUrl);return;}const button=$("cgDownload");button.disabled=true;try{await downloadOriginal(entry.downloadUrl,entry.title||"CG");}catch(e){status(e.message,true);}finally{button.disabled=!entries.find(e=>e.id===viewId)?.downloadUrl;}});
  const symbolPickers=attachCGSymbolPickers(form);
  const frameEditor=$("cgFrameEditor"),framePreview=$("cgFramePreview"),frameTitle=$("cgFrameTitle");
  const frameControls=[["cgFrameX","frameX"],["cgFrameY","frameY"],["cgFrameZoom","frameZoom"]];
  let frame=normalizeCGFrame(),frameBaseline=JSON.stringify(frame),frameDrag=null;
  let entries=[],works=DEFAULT_WORKS,loaded=false,pending=null,error="",order=null,editing=null,image=null,busy=false,draft=null,baseline="",viewId=null,viewList=[];
  let selectedWork=null,selectedCategory="all",editingWork=null,workImage=null,workBusy=false;
  const search=el("input");search.type="search";search.placeholder="搜尋CG名稱或圖片說明";search.setAttribute("aria-label",search.placeholder);
  const searchBox=el("div","search-panel"),row=el("div","search-row"),field=el("div","search"),grid=el("div","cg-grid"),count=el("p","record-meta");
  const header=el("div","section-heading"),heading=el("div","heading-title"),headingLine=el("div","title-line");
  const home=el("div","cg-works-home"),mainWorks=el("div","cg-works-grid"),secondaryWorks=el("div","cg-works-secondary");
  const loadState=el("div","cg-grid"),expanded=el("section","cg-work-expanded"),globalResults=el("section","cg-global-results"),detailCount=el("p","record-meta");
  expanded.id="cgExpandedWork";expanded.hidden=true;home.append(mainWorks,secondaryWorks);
  globalResults.hidden=true;globalResults.append(grid);
  let homeSignature="",cardSignature=null,tiles=new Map(),workAnimation=null;
  field.append(search);row.append(field,button("清除","button button-outline",()=>{search.value="";renderCards();search.focus();}));searchBox.append(row);searchBox.hidden=true;
  const toggle=button("","button search-toggle",()=>{searchBox.hidden=!searchBox.hidden;toggle.setAttribute("aria-expanded",String(!searchBox.hidden));if(!searchBox.hidden)search.focus();else{search.value="";renderCards();}});
  toggle.setAttribute("aria-label","搜尋CG");toggle.setAttribute("aria-expanded","false");toggle.append(el("span","magnifier"));headingLine.append(el("h2","","CG大賞"),toggle,searchBox);heading.append(headingLine,count);header.append(heading);
  const scoped=()=>filterCGEntries(entries,{work:selectedWork,category:selectedCategory,works});
  const filtered=()=>filterCGEntries(entries,{work:selectedWork,category:selectedCategory,query:search.value,works});
  const showMessage=(text="",isError=false)=>{$("cgStatus").textContent=text;$("cgStatus").classList.toggle("error",isError);};
  function clearSearch(){search.value="";searchBox.hidden=true;toggle.setAttribute("aria-expanded","false");}
  function cancelWorkAnimation(){
    workAnimation?.cancel();workAnimation=null;expanded.inert=false;
  }
  function showWork(id){
    if(order)return;
    cancelWorkAnimation();
    selectedWork=selectedWork===id?null:id;selectedCategory="all";clearSearch();
    const animate=!window.matchMedia("(prefers-reduced-motion: reduce)").matches&&expanded.animate;
    if(selectedWork===null&&animate&&!expanded.hidden){
      // Keep the old content in place during the fade. A new click cancels this
      // animation before the old close handler can affect the new work.
      renderHome();expanded.inert=true;
      const closing=expanded.animate([{opacity:1},{opacity:0}],{duration:160,easing:"ease-in",fill:"forwards"});
      workAnimation=closing;
      closing.onfinish=()=>{
        if(workAnimation!==closing)return;
        cancelWorkAnimation();render();
      };
      return;
    }
    render();
    if(selectedWork===null||expanded.hidden)return;
    if(animate)workAnimation=expanded.animate([{opacity:0},{opacity:1}],{duration:320,easing:"ease-out"});
    revealCGWork(expanded);
  }
  function card(entry,reorder=false){
    const card=button("","cg-card",reorder?null:()=>openViewer(entry.id));
    const visual=el("span","cg-card-photo");
    const img=el("img");img.loading="lazy";img.decoding="async";img.alt=entry.title||"CG";img.draggable=false;img.src=entry.url;applyCGFrame(img,entry);visual.append(img);
    if(entry.title){const title=el("span","cg-card-title");renderCGSymbolText(title,entry.title);visual.append(title);}
    card.append(visual);
    if(selectedWork===null&&!reorder)card.append(el("span","cg-card-meta",[workTitle(entry.workId,works),categoryTitle(entry.category)].filter(Boolean).join(" · ")));
    card.setAttribute("aria-label","查看 "+(entry.title||"CG"));return card;
  }
  function workCard(work,compact=false){
    const items=entries.filter(e=>normalizeWorkId(e.workId,works)===work.id),wrap=el("article","cg-work-tile"+(compact?" cg-work-secondary":""));
    const tile=button("","cg-work-card",()=>showWork(work.id));
    tile.setAttribute("aria-label",work.title+" "+items.length+" 張CG");tile.setAttribute("aria-expanded","false");tile.setAttribute("aria-controls",expanded.id);
    wrap.dataset.workId=work.id;
    const visual=el("div","cg-work-cover");
    if(work.coverUrl){const img=el("img");img.loading="lazy";img.decoding="async";img.alt="";img.draggable=false;img.src=work.coverUrl;visual.append(img);}
    else {visual.classList.add("cg-work-placeholder");visual.append(el("span","cg-work-placeholder-title",work.title));}
    const labels=el("div","cg-work-label");labels.append(el("span","cg-work-title",work.title),el("span","cg-work-count",items.length+" 張CG"));
    tile.append(visual,labels);wrap.append(tile);
    if(canEdit()&&work.id!==""){
      wrap.classList.add("has-cover-editor");
      const edit=button("編輯封面","button button-outline cg-cover-edit",()=>openWorkEditor(work));
      edit.setAttribute("aria-label","編輯"+work.title+"封面");wrap.append(edit);
    }
    return wrap;
  }
  function renderCards(){
    const items=filtered(),query=search.value.trim();
    count.textContent="共 "+entries.length+" 張CG";detailCount.textContent="共 "+items.length+" 張CG";
    toggle.classList.toggle("has-query",!!query);
    globalResults.hidden=selectedWork!==null||!query||!loaded||!!error;
    if(!loaded||error||(selectedWork===null&&!query)){
      if(grid.childElementCount)grid.replaceChildren();
      cardSignature=null;return;
    }
    const signature=JSON.stringify([selectedWork,query,items.map(e=>[e.id,e.url,e.title,e.workId,e.category,e.frameX,e.frameY,e.frameZoom])]);
    if(signature===cardSignature)return;
    cardSignature=signature;grid.replaceChildren();
    if(!items.length){grid.append(el("div","empty",query?"找不到符合的CG":"尚未收錄CG"));return;}
    const fragment=document.createDocumentFragment();for(const e of items)fragment.append(card(e));grid.append(fragment);
  }
  function renderHome(){
    const unclassified=entries.some(e=>!e.workId);
    const signature=JSON.stringify([works,works.map(w=>entries.filter(e=>e.workId===w.id).length),entries.filter(e=>!e.workId).length,canEdit()]);
    if(signature!==homeSignature){
      expanded.remove();tiles=new Map();mainWorks.replaceChildren();secondaryWorks.replaceChildren();
      for(const work of works){const tile=workCard(work);tiles.set(work.id,tile);mainWorks.append(tile);}
      if(unclassified){const tile=workCard({id:"",title:"未分類"},true);tiles.set("",tile);secondaryWorks.append(tile);}
      homeSignature=signature;
    }
    secondaryWorks.hidden=!unclassified;
    if(selectedWork!==null&&!tiles.has(selectedWork)){selectedWork=null;selectedCategory="all";order=null;}
    for(const [id,tile] of tiles){
      const trigger=tile.querySelector(".cg-work-card"),open=id===selectedWork;
      trigger.setAttribute("aria-expanded",String(open));trigger.disabled=!!order;
      tile.classList.toggle("is-expanded",open);
      for(const edit of tile.querySelectorAll(".cg-cover-edit"))edit.disabled=!!order;
    }
  }
  function render(){
    if(root.hidden)return;
    if(expanded.inert)cancelWorkAnimation();
    if(!canEdit()&&order)order=null;
    if(!root.contains(header))root.replaceChildren(header,loadState,home,globalResults);
    count.textContent="共 "+entries.length+" 張CG";toggle.disabled=!!order;
    loadState.hidden=loaded&&!error;home.hidden=!loaded||!!error;
    if(!loaded||error){
      loadState.replaceChildren();
      const empty=el("div","empty",error||"正在載入CG…");if(error)empty.append(button("重新載入","button button-outline",refresh));
      loadState.append(empty);globalResults.hidden=true;return;
    }
    renderHome();
    const selected=selectedWork===null?null:tiles.get(selectedWork);
    if(selected){
      if(expanded.previousElementSibling!==selected)selected.after(expanded);
      expanded.hidden=false;globalResults.hidden=true;expanded.setAttribute("aria-label",workTitle(selectedWork,works)+" CG收錄");
      if(order){if(!expanded.contains(order))expanded.replaceChildren(order);return;}
      const detailHead=el("div","cg-expanded-heading"),detailTitle=el("div","cg-expanded-title");
      detailTitle.append(el("h3","",workTitle(selectedWork,works)),detailCount);detailHead.append(detailTitle);
      if(canEdit()&&scoped().length>1)detailHead.append(button("調整CG順序","button button-outline directory-order-button",openOrder));
      const tabs=el("div","cg-category-tabs");tabs.setAttribute("role","group");tabs.setAttribute("aria-label","CG分類");
      const categories=[["all","全部"],...CG_CATEGORIES];
      for(const [key,label] of categories){const tab=button(label,"button button-outline cg-category-tab",()=>{selectedCategory=key;render();});tab.setAttribute("aria-pressed",String(selectedCategory===key));tabs.append(tab);}
      expanded.replaceChildren(detailHead,tabs,grid);
    }else{
      expanded.hidden=true;expanded.remove();globalResults.append(grid);
    }
    renderCards();if(viewer.open)renderViewer();
  }
  async function refresh(){
    if(pending)return pending;
    pending=(async()=>{try{const result=await api("/api/cg");works=(result.works||DEFAULT_WORKS).filter(w=>DEFAULT_WORKS.some(d=>d.id===w.id));entries=(result.entries||[]).map(e=>({...e,workId:normalizeWorkId(e.workId,works)}));symbolPickers.setUsedEntries(entries);loaded=true;error="";}catch(e){error=e.message;}finally{pending=null;render();}})();
    return pending;
  }
  function closeOrder(){order=null;render();}
  function openOrder(){
    if(!canEdit()||order||pending||selectedWork===null)return;
    const items=scoped();if(items.length<2)return;clearSearch();
    const ids=items.map(e=>e.id);
    order=orderPanel("調整CG順序",items.map(e=>({...e,name:e.title||"CG"})),async ordered=>{
      const allIds=mergeCGOrder(entries,ids,ordered);
      await api("/api/cg/order",{method:"POST",body:{ids:allIds}});
      const byId=new Map(entries.map(e=>[e.id,e]));entries=allIds.map(id=>byId.get(id)).filter(Boolean);closeOrder();status("CG順序已儲存。");
    },closeOrder,{kind:"cg",renderItem:e=>card(e,true),viewLabel:workTitle(selectedWork,works)+" · "+(selectedCategory==="all"?"全部":categoryTitle(selectedCategory))});
    render();
  }
  function resetPage(){cancelWorkAnimation();order=null;selectedWork=null;selectedCategory="all";clearSearch();}
  function cancelAction(){
    if(order){closeOrder();return true;}
    if(!searchBox.hidden||search.value){clearSearch();render();return true;}
    if(selectedWork!==null){showWork(selectedWork);return true;}
    return false;
  }
  function clearViewerImage(){
    ++viewerImageRevision;viewerImageUrl="";
    viewerImage.style.visibility="hidden";viewerImage.onload=null;viewerImage.onerror=null;
    viewerImage.removeAttribute("src");
  }
  function updateViewerImage(entry){
    const url=new URL(entry.url,location.href).href;
    viewerImage.alt=entry.title||"CG照片";
    if(viewerImageUrl===url)return;
    clearViewerImage();viewerImageUrl=url;const revision=viewerImageRevision;
    const show=()=>{
      if(revision!==viewerImageRevision||viewerImageUrl!==url||viewerImage.currentSrc!==url||!viewerImage.complete||!viewerImage.naturalWidth)return;
      viewerImage.style.visibility="";
    };
    viewerImage.onload=show;
    viewerImage.onerror=()=>{
      if(revision!==viewerImageRevision||viewerImageUrl!==url||viewerImage.src!==url||!viewerImage.complete||viewerImage.naturalWidth)return;
      viewerImage.alt="照片載入失敗";viewerImage.style.visibility="";
    };
    viewerImage.src=url;
    if(viewerImage.complete)show();
    upgradeOriginal(viewerImage,entry.originalUrl,()=>revision===viewerImageRevision&&viewerImageUrl===url,()=>{viewerImage.style.visibility="";});
  }
  viewer.addEventListener("close",()=>{if(!viewer.open){clearViewerImage();viewId=null;viewList=[];}});
  function renderViewer(){
    const entry=entries.find(e=>e.id===viewId);
    if(!entry){if(viewer.open)viewer.close();return;}
    renderCGSymbolText($("cgViewerTitle"),entry.title||"");$("cgViewerTitleSlot").hidden=!entry.title;updateViewerImage(entry);
    $("cgViewerDescription").scrollTop=0;renderCGSymbolText($("cgViewerDescription"),entry.description||"");$("cgViewerDescription").hidden=!entry.description;
    $("cgDownload").disabled=!entry.downloadUrl;$("cgViewerEdit").hidden=!canEdit();
    const i=viewList.indexOf(viewId);$("cgViewerCount").textContent=i>=0?(i+1)+" / "+viewList.length:"";
    photoNav.setCount(viewList.length);
  }
  const pager=createWheelPager(step);
  function openViewer(id){
    pager.reset();photoNav.reset();viewId=id;viewList=filtered().map(e=>e.id);renderViewer();if(!viewer.open){openEditorAtTop(viewer);viewer.querySelector(".dialog-body").scrollTop=0;}
  }
  function step(n){const items=viewList.filter(id=>entries.some(e=>e.id===id));if(items.length<2)return;viewList=items;viewId=items[(items.indexOf(viewId)+n+items.length)%items.length];renderViewer();}
  viewer.addEventListener("wheel",e=>{if(viewer.open&&!editor.open&&viewList.length>1&&shouldPageCGPhoto(e,viewer))pager.handle(e);},{passive:false});
  $("cgViewerEdit").addEventListener("click",()=>openEditor(entries.find(e=>e.id===viewId)));
  function populateSelect(select,choices){select.replaceChildren();for(const [id,label] of choices){const option=el("option","",label);option.value=id;select.append(option);}}
  const values=()=>({title:form.elements.title.value,description:form.elements.description.value,workId:form.elements.workId.value,category:form.elements.category.value});
  const write=v=>{form.elements.title.value=v.title||"";form.elements.description.value=v.description||"";form.elements.workId.value=normalizeWorkId(v.workId,works);form.elements.category.value=normalizeCategory(v.category);symbolPickers.refreshColors();updateFrameTitle();};
  function updateFrameTitle(){
    const title=form.elements.title.value;
    frameTitle.hidden=!title;renderCGSymbolText(frameTitle,title);
  }
  function updateFrame(){
    applyCGFrame(preview,frame);
    for(const [id,key] of frameControls)$(id).value=frame[key];
    $("cgFrameZoomReadout").textContent=Math.round(frame.frameZoom)+"%";
    $("cgFrameZoomOut").disabled=busy||frame.frameZoom<=100;
    $("cgFrameZoomIn").disabled=busy||frame.frameZoom>=300;
    $("cgFrameReset").disabled=busy;
    updateFrameTitle();
  }
  function resetFrame(){frame=normalizeCGFrame();updateFrame();}
  function adjustFrameZoom(delta){if(!busy&&!frameEditor.hidden){frame=normalizeCGFrame({...frame,frameZoom:frame.frameZoom+delta});updateFrame();}}
  for(const [id,key] of frameControls)$(id).addEventListener("input",()=>{if(!busy&&!frameEditor.hidden){frame=normalizeCGFrame({...frame,[key]:Number($(id).value)});updateFrame();}});
  $("cgFrameZoomOut").addEventListener("click",()=>adjustFrameZoom(-10));
  $("cgFrameZoomIn").addEventListener("click",()=>adjustFrameZoom(10));
  $("cgFrameReset").addEventListener("click",()=>{if(!busy)resetFrame();});
  form.elements.title.addEventListener("input",updateFrameTitle);
  framePreview.addEventListener("pointerdown",e=>{
    if(busy||!preview.naturalWidth||e.button!==0||!e.isPrimary)return;
    frameDrag={id:e.pointerId,x:e.clientX,y:e.clientY,frame:{...frame},geometry:coverGeometry(preview.clientWidth,preview.clientHeight,preview.naturalWidth,preview.naturalHeight,frame.frameZoom)};
    framePreview.setPointerCapture(e.pointerId);framePreview.classList.add("dragging");e.preventDefault();
  });
  framePreview.addEventListener("pointermove",e=>{
    if(busy||frameDrag?.id!==e.pointerId)return;
    frame=dragCGFrame(frameDrag.frame,frameDrag.geometry,e.clientX-frameDrag.x,e.clientY-frameDrag.y);updateFrame();
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"])framePreview.addEventListener(type,e=>{
    if(frameDrag?.id===e.pointerId){frameDrag=null;framePreview.classList.remove("dragging");}
  });
  framePreview.addEventListener("wheel",e=>{if(!busy&&!frameEditor.hidden){e.preventDefault();adjustFrameZoom(e.deltaY<0?5:-5);}}, {passive:false});
  function updatePreview(){
    const source=image?"data:"+image.mime+";base64,"+image.data:editing?.url;
    frameEditor.hidden=!source;if(source)preview.src=source;else preview.removeAttribute("src");updateFrame();
    $("cgUploadLabel").textContent=source?"更換照片":"選擇照片";
  }
  function setBusy(value){busy=value;symbolPickers.setDisabled(value);save.disabled=value;remove.disabled=value;input.disabled=value;for(const key of ["title","description","workId","category"])form.elements[key].disabled=value;for(const [id] of frameControls)$(id).disabled=value;updateFrame();}
  function openEditor(entry=null){
    if(!canEdit()||busy||editor.open)return;
    symbolPickers.close();draft?.close();editing=entry;image=null;frame=normalizeCGFrame(entry);frameBaseline=JSON.stringify(frame);frameDrag=null;
    populateSelect(form.elements.workId,[["","選擇作品"],...works.map(w=>[w.id,w.title])]);
    const placeholder=form.elements.workId.options[0];placeholder.disabled=true;placeholder.hidden=true;
    populateSelect(form.elements.category,[["","選擇類別"],...CG_CATEGORIES]);
    const categoryPlaceholder=form.elements.category.options[0];categoryPlaceholder.disabled=true;categoryPlaceholder.hidden=true;
    write(entry||{workId:selectedWork||"",category:selectedCategory==="all"?"":selectedCategory});baseline=JSON.stringify(values());input.value="";
    $("cgEditorTitle").textContent=entry?"編輯CG":"新增CG";remove.hidden=!entry;showMessage();updatePreview();
    draft=bindTextDraft({form,key:draftKey("cg",entry?.id||null),read:values,write});openEditorAtTop(editor);
  }
  function mayClose(){return !busy&&(!image&&JSON.stringify(values())===baseline&&JSON.stringify(frame)===frameBaseline||confirm("尚有未正式儲存的CG修改，確定離開？文字草稿會保留。"));}
  editor.addEventListener("close",()=>{if(!editor.open){symbolPickers.close();draft?.close();draft=null;editing=null;image=null;frame=normalizeCGFrame();frameDrag=null;framePreview.classList.remove("dragging");input.value="";updatePreview();}});
  input.addEventListener("change",async()=>{
    const file=input.files?.[0];input.value="";if(!file||busy||!canEdit())return;
    setBusy(true);showMessage("正在處理照片…");
    try{image=await readCGPhoto(file,compressPhoto);resetFrame();updatePreview();showMessage();}
    catch(e){showMessage(e.message,true);}finally{setBusy(false);}
  });
  form.addEventListener("submit",async e=>{
    e.preventDefault();if(busy||!canEdit())return;
    if(!normalizeWorkId(form.elements.workId.value,works)){showMessage("請選擇所屬作品。",true);return;}
    if(!normalizeCategory(form.elements.category.value)){showMessage("請選擇CG類別。",true);return;}
    if(!editing&&!image){showMessage("請選擇CG照片。",true);return;}
    setBusy(true);showMessage("正在儲存CG…");const data={...values(),...frame,...(editing?{id:editing.id}:{}),...(image?{image:{mime:image.mime,data:image.data}}:{})};
    try{
      if(image){Object.assign(data,await stageOriginalPhoto(api,image));data.image=await displayPhoto(image,compressPhoto);}
      const result=await api("/api/cg",{method:"POST",body:data});
      // Finish any earlier list request before applying the canonical saved
      // entry, so a stale response cannot restore the old image.
      if(pending)await pending;
      // Display the new image URL directly without a second list request.
      if(result.entry){
        const saved={...result.entry,workId:normalizeWorkId(result.entry.workId,works)};
        entries=entries.some(e=>e.id===saved.id)?entries.map(e=>e.id===saved.id?saved:e):[...entries,saved];symbolPickers.setUsedEntries(entries);
        loaded=true;error="";
      }
      draft?.complete();draft=null;baseline=JSON.stringify(values());image=null;editor.close();
      if(!data.id){selectedWork=data.workId;selectedCategory="all";clearSearch();}
      if(result.entry){
        if(viewer.open){viewList=filtered().map(e=>e.id);if(viewList.includes(result.id))viewId=result.id;else viewer.close();}
        render();
      }else{
        // Compatibility with older API deployments during a rolling update.
        await refresh();
        if(viewer.open){viewList=filtered().map(e=>e.id);if(viewList.includes(result.id)){viewId=result.id;renderViewer();}else viewer.close();}
      }
      status(error?"CG已儲存，但名錄重新載入失敗。":"CG已儲存。",!!error);
    }catch(e){showMessage(e.message,true);if(e.status===401){editor.close();onUnauthorized();}}
    finally{setBusy(false);}
  });
  remove.addEventListener("click",async()=>{
    if(busy||!canEdit()||!editing||!confirm("確定刪除此CG？"))return;
    setBusy(true);showMessage("正在刪除CG…");
    try{
      const id=editing.id;await api("/api/cg/"+id,{method:"DELETE"});
      entries=entries.filter(e=>e.id!==id);symbolPickers.setUsedEntries(entries);draft?.complete();draft=null;editor.close();if(viewer.open&&viewId===id)viewer.close();render();status("CG已刪除。");
    }catch(e){showMessage(e.message,true);if(e.status===401){editor.close();onUnauthorized();}}
    finally{setBusy(false);}
  });
  function workMessage(text="",isError=false){$("cgWorkStatus").textContent=text;$("cgWorkStatus").classList.toggle("error",isError);}
  function updateWorkPreview(){
    const source=workImage?"data:"+workImage.mime+";base64,"+workImage.data:editingWork?.coverUrl;
    workPreview.hidden=!source;if(source)workPreview.src=source;else workPreview.removeAttribute("src");
    $("cgWorkUploadLabel").textContent=source?"更換封面":"選擇封面";workRemove.hidden=!editingWork?.coverUrl;
    workSave.disabled=workBusy||!workImage;
  }
  function setWorkBusy(value){workBusy=value;workInput.disabled=value;workRemove.disabled=value;workSave.disabled=value||!workImage;}
  function openWorkEditor(work){
    if(!canEdit()||workBusy||workEditor.open)return;
    editingWork=work;workImage=null;workInput.value="";$("cgWorkEditorTitle").textContent="編輯"+work.title+"封面";workMessage();updateWorkPreview();openEditorAtTop(workEditor);
  }
  function mayCloseWork(){return !workBusy&&(!workImage||confirm("尚未儲存封面，確定離開？"));}
  workEditor.addEventListener("close",()=>{editingWork=null;workImage=null;workInput.value="";updateWorkPreview();});
  workInput.addEventListener("change",async()=>{
    const file=workInput.files?.[0];workInput.value="";if(!file||workBusy||!canEdit())return;
    setWorkBusy(true);workMessage("正在處理封面…");
    try{workImage=await readCGPhoto(file,compressPhoto);updateWorkPreview();workMessage();}
    catch(e){workMessage(e.message,true);}finally{setWorkBusy(false);}
  });
  async function saveWorkCover(removeCover=false){
    if(!canEdit()||workBusy||!editingWork||(!removeCover&&!workImage))return;
    setWorkBusy(true);workMessage("正在儲存封面…");
    try{
      await api("/api/cg/works",{method:"POST",body:{id:editingWork.id,...(removeCover?{removeCover:true}:{image:await displayPhoto(workImage,compressPhoto),...await stageOriginalPhoto(api,workImage)})}});
      workImage=null;workEditor.close();await refresh();status(error?"封面已儲存，但名錄重新載入失敗。":"作品封面已更新。",!!error);
    }catch(e){workMessage(e.message,true);if(e.status===401){workEditor.close();onUnauthorized();}}
    finally{setWorkBusy(false);}
  }
  workForm.addEventListener("submit",e=>{e.preventDefault();saveWorkCover();});
  workRemove.addEventListener("click",()=>{if(confirm("確定移除作品封面？不會刪除CG。"))saveWorkCover(true);});
  search.addEventListener("input",renderCards);
  return {render,refresh,openEditor,mayClose,mayCloseWork,resetPage,cancelAction};
}
