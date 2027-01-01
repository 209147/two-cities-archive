import {setDisplayImage,preparePhotoUpload,makeOriginalDraft,releaseOriginalDraft,draftPhotoSource,showFullPhoto,clearFullPhoto,preloadNearbyPhotos,downloadOriginal,displayPhoto,preloadFullPhoto} from "./original-photos.js?v=20261231-photo-quality";
import {closeDialog} from "./modal-scroll.js?v=20270102-drag-position";
import {openEditorAtTop} from "./editor-position.js?v=20270102-drag-position";
import {attachCGSymbolPickers,renderCGSymbolText} from "./cg-symbols.js?v=20270102-faces-2";
import {bindTextDraft,draftKey} from "./text-drafts.js?v=20270102-draft-layout";
import {createGroupTransition} from "./group-transition.js?v=20261228-directory-groups";
import {coverGeometry,zoomValue} from "./format.js";
import {createWheelPager,installPhotoNavigation,downloadPhoto,mountPhotoThumbnails,selectPhotoThumbnail} from "./photo-viewer.js?v=20270102-drag-position";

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
  if(event.target?.closest?.("#musicPlayer")||event.target?.closest?.("#cgThumbnails"))return false;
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
  return makeOriginalDraft(file);
}
export function initCGGallery({api,canEdit,compressPhoto,status,onUnauthorized,orderPanel,onCounts}){
  const root=$("cgPanel"),editor=$("cgEditor"),viewer=$("cgViewer"),form=$("cgForm"),input=$("cgInput"),preview=$("cgPreview"),save=$("cgSave"),remove=$("cgDelete");
  const workEditor=$("cgWorkEditor"),workForm=$("cgWorkForm"),workInput=$("cgWorkInput"),workPreview=$("cgWorkPreview"),workSave=$("cgWorkSave"),workRemove=$("cgWorkRemove");
  const viewerImage=$("cgViewerImage"),photoNav=installPhotoNavigation(viewerImage,step);
  $("cgDownload").addEventListener("click",async()=>{if(viewerImage.parentElement.dataset.photoState!=="ready")return;const entry=entries.find(entry=>entry.id===viewId);if(!entry?.originalUrl){downloadPhoto(entries.find(entry=>entry.id===viewId)?.downloadUrl);return;}const button=$("cgDownload");button.disabled=true;try{await downloadOriginal(entry.downloadUrl,entry.title||"CG");}catch(e){status(e.message,true);}finally{button.disabled=viewerImage.parentElement.dataset.photoState!=="ready"||!entries.find(e=>e.id===viewId)?.downloadUrl;}});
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
  // Keep the category buttons mounted so their existing CSS selection fades can run.
  const categoryTransition=createGroupTransition(grid),categoryTabs=el("div","cg-category-tabs"),categoryButtons=new Map();
  categoryTabs.setAttribute("role","group");categoryTabs.setAttribute("aria-label","CG分類");
  for(const [key,label] of [["all","全部"],...CG_CATEGORIES]){
    const tab=button(label,"button button-outline cg-category-tab",()=>selectCategory(key));
    categoryButtons.set(key,tab);categoryTabs.append(tab);
  }
  function selectCategory(key){
    if(order||selectedWork===null)return;
    if(key===selectedCategory){categoryTransition.cancel();return;}
    void categoryTransition.run(()=>{selectedCategory=key;render();});
  }
  let homeSignature="",cardSignature=null,tiles=new Map(),workAnimation=null;
  field.append(search);row.append(field,button("清除","button button-outline",()=>{categoryTransition.cancel();search.value="";renderCards();search.focus();}));searchBox.append(row);searchBox.hidden=true;
  const toggle=button("","button search-toggle",()=>{searchBox.hidden=!searchBox.hidden;toggle.setAttribute("aria-expanded",String(!searchBox.hidden));if(!searchBox.hidden)search.focus();else{categoryTransition.cancel();search.value="";renderCards();}});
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
    categoryTransition.cancel();cancelWorkAnimation();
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
    if(!reorder)card.addEventListener("pointerenter",()=>preloadFullPhoto(entry));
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
    if(work.coverUrl){const img=el("img");img.loading="lazy";img.decoding="async";img.alt="";img.draggable=false;setDisplayImage(img,work.coverUrl,work.coverOriginalUrl);visual.append(img);}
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
    onCounts?.();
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
      for(const [key,tab] of categoryButtons)tab.setAttribute("aria-pressed",String(selectedCategory===key));
      if(expanded.children.length===3&&expanded.children[1]===categoryTabs&&expanded.children[2]===grid){
        expanded.firstElementChild.replaceWith(detailHead);
      }else expanded.replaceChildren(detailHead,categoryTabs,grid);
    }else{
      expanded.hidden=true;expanded.remove();globalResults.append(grid);
    }
    renderCards();if(viewer.open)renderViewer();
  }
  async function refresh(){
    if(pending)return pending;
    categoryTransition.cancel();
    pending=(async()=>{try{const result=await api("/api/cg");works=(result.works||DEFAULT_WORKS).filter(w=>DEFAULT_WORKS.some(d=>d.id===w.id));entries=(result.entries||[]).map(e=>({...e,workId:normalizeWorkId(e.workId,works)}));symbolPickers.setUsedEntries(entries);loaded=true;error="";}catch(e){error=e.message;}finally{pending=null;render();}})();
    return pending;
  }
  function closeOrder(){order=null;render();}
  function openOrder(){
    if(!canEdit()||order||pending||selectedWork===null)return;
    const items=scoped();if(items.length<2)return;categoryTransition.cancel();clearSearch();
    const ids=items.map(e=>e.id);
    order=orderPanel("調整CG順序",items.map(e=>({...e,name:e.title||"CG"})),async ordered=>{
      const allIds=mergeCGOrder(entries,ids,ordered);
      await api("/api/cg/order",{method:"POST",body:{ids:allIds}});
      const byId=new Map(entries.map(e=>[e.id,e]));entries=allIds.map(id=>byId.get(id)).filter(Boolean);closeOrder();status("CG順序已儲存。");
    },closeOrder,{kind:"cg",renderItem:e=>card(e,true),viewLabel:workTitle(selectedWork,works)+" · "+(selectedCategory==="all"?"全部":categoryTitle(selectedCategory))});
    render();
  }
  function resetPage(){categoryTransition.cancel();cancelWorkAnimation();order=null;selectedWork=null;selectedCategory="all";clearSearch();}
  function cancelAction(){
    if(order){closeOrder();return true;}
    if(!searchBox.hidden||search.value){categoryTransition.cancel();clearSearch();render();return true;}
    if(selectedWork!==null){showWork(selectedWork);return true;}
    return false;
  }
  function clearViewerImage(){clearFullPhoto(viewerImage);}
  function updateViewerImage(entry){
    const renderDetails=()=>{
      viewerImage.alt=entry.title||"CG照片";
      renderCGSymbolText($("cgViewerTitle"),entry.title||"");$("cgViewerTitleSlot").hidden=!entry.title;
      const description=$("cgViewerDescription");
      if(description.dataset.photoId!==entry.id)description.scrollTop=0;
      description.dataset.photoId=entry.id;
      renderCGSymbolText(description,entry.description||"");description.hidden=!entry.description;
      const i=viewList.indexOf(viewId);$("cgViewerCount").textContent=i>=0?(i+1)+" / "+viewList.length:"";
    };
    if(!viewer.open||viewerImage.style.visibility==="hidden")renderDetails();
    $("cgDownload").disabled=true;$("cgViewerEdit").disabled=true;
    void showFullPhoto(viewerImage,entry,()=>{
      renderDetails();$("cgDownload").disabled=!entry.downloadUrl;$("cgViewerEdit").disabled=false;
      preloadNearbyPhotos(viewList.map(id=>entries.find(e=>e.id===id)),viewList.indexOf(viewId));
    });
  }
  const thumbnails=$("cgThumbnails"),immersiveButton=$("cgImmersive");
  function alignPreview(index){
    selectPhotoThumbnail(thumbnails,index);
    const active=thumbnails.children[index];if(!active||!thumbnails.clientHeight)return;
    const bounds=thumbnails.getBoundingClientRect(),rect=active.getBoundingClientRect(),z=thumbnails.currentCSSZoom||1;
    if(rect.top<bounds.top)thumbnails.scrollTop+=(rect.top-bounds.top)/z-3;
    else if(rect.bottom>bounds.bottom)thumbnails.scrollTop+=(rect.bottom-bounds.bottom)/z+3;
  }
  function setImmersive(enabled){
    viewer.classList.toggle("cg-immersive",enabled);
    immersiveButton.setAttribute("aria-pressed",String(enabled));
    immersiveButton.setAttribute("aria-label",enabled?"顯示縮圖":"沉浸式瀏覽");
    if(!enabled)alignPreview(viewList.indexOf(viewId));
  }
  immersiveButton.addEventListener("click",()=>setImmersive(!viewer.classList.contains("cg-immersive")));
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>{
    if(viewer.open)alignPreview(viewList.indexOf(viewId));
  }).observe(thumbnails);
  let previewKey="";
  function syncPreviews(){
    const byId=new Map(entries.map(entry=>[entry.id,entry]));
    const photos=viewList.map(id=>byId.get(id)).filter(Boolean);
    const key=JSON.stringify(photos.map(p=>[p.id,p.url,p.thumbnailUrl,p.frameX,p.frameY,p.frameZoom]));
    if(key!==previewKey){
      previewKey=key;
      mountPhotoThumbnails(thumbnails,photos,index=>{
        viewId=photos[index].id;renderViewer();
      },{onHover:preloadFullPhoto,frame:applyCGFrame});
    }
    alignPreview(photos.findIndex(p=>p.id===viewId));
  }
  viewer.addEventListener("close",()=>{if(!viewer.open){
    clearViewerImage();delete $("cgViewerDescription").dataset.photoId;viewId=null;viewList=[];previewKey="";
    thumbnails.replaceChildren();thumbnails.hidden=true;setImmersive(false);
  }});
  function renderViewer(){
    const entry=entries.find(e=>e.id===viewId);
    if(!entry){if(viewer.open)viewer.close();return;}
    updateViewerImage(entry);$("cgViewerEdit").hidden=!canEdit();
    photoNav.setCount(viewList.length);syncPreviews();
  }
  thumbnails.addEventListener("wheel",event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
    if(thumbnails.scrollWidth>thumbnails.clientWidth&&thumbnails.scrollHeight<=thumbnails.clientHeight){
      thumbnails.scrollLeft+=event.deltaY;event.preventDefault();
    }
  },{passive:false});
  const pager=createWheelPager(step);
  function openViewer(id){
    pager.reset();photoNav.reset();if(!viewer.open)clearViewerImage();viewId=id;viewList=filtered().map(e=>e.id);renderViewer();if(!viewer.open){openEditorAtTop(viewer);viewer.querySelector(".dialog-body").scrollTop=0;alignPreview(viewList.indexOf(viewId));}
  }
  function step(n){const items=viewList.filter(id=>entries.some(e=>e.id===id));if(items.length<2)return;viewList=items;viewId=items[(items.indexOf(viewId)+n+items.length)%items.length];renderViewer();}
  viewer.addEventListener("wheel",e=>{if(viewer.open&&!viewer.dataset.dialogClosing&&!editor.open&&viewList.length>1&&shouldPageCGPhoto(e,viewer))pager.handle(e);},{passive:false});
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
    frameDrag={id:e.pointerId,x:e.clientX,y:e.clientY,scale:preview.currentCSSZoom||1,frame:{...frame},geometry:coverGeometry(preview.clientWidth,preview.clientHeight,preview.naturalWidth,preview.naturalHeight,frame.frameZoom)};
    framePreview.setPointerCapture(e.pointerId);framePreview.classList.add("dragging");e.preventDefault();
  });
  framePreview.addEventListener("pointermove",e=>{
    if(busy||frameDrag?.id!==e.pointerId)return;
    frame=dragCGFrame(frameDrag.frame,frameDrag.geometry,(e.clientX-frameDrag.x)/frameDrag.scale,(e.clientY-frameDrag.y)/frameDrag.scale);updateFrame();
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"])framePreview.addEventListener(type,e=>{
    if(frameDrag?.id===e.pointerId){frameDrag=null;framePreview.classList.remove("dragging");}
  });
  framePreview.addEventListener("wheel",e=>{if(!busy&&!frameEditor.hidden){e.preventDefault();adjustFrameZoom(e.deltaY<0?5:-5);}}, {passive:false});
  function updatePreview(){
    const source=image?draftPhotoSource(image):editing?.url;
    frameEditor.hidden=!source;setDisplayImage(preview,source,image?null:editing?.originalUrl);updateFrame();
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
  editor.addEventListener("close",()=>{if(!editor.open){symbolPickers.close();draft?.close();draft=null;editing=null;releaseOriginalDraft(image);image=null;frame=normalizeCGFrame();frameDrag=null;framePreview.classList.remove("dragging");input.value="";updatePreview();}});
  input.addEventListener("change",async()=>{
    const file=input.files?.[0];input.value="";if(!file||busy||!canEdit())return;
    setBusy(true);showMessage("正在處理照片…");
    try{const next=await readCGPhoto(file,compressPhoto);releaseOriginalDraft(image);image=next;resetFrame();updatePreview();showMessage();}
    catch(e){showMessage(e.message,true);}finally{setBusy(false);}
  });
  form.addEventListener("submit",async e=>{
    e.preventDefault();if(busy||!canEdit())return;
    if(!normalizeWorkId(form.elements.workId.value,works)){showMessage("請選擇所屬作品。",true);return;}
    if(!normalizeCategory(form.elements.category.value)){showMessage("請選擇CG類別。",true);return;}
    if(!editing&&!image){showMessage("請選擇CG照片。",true);return;}
    setBusy(true);showMessage("正在儲存CG…");const data={...values(),...frame,...(editing?{id:editing.id}:{}),};
    try{
      if(image){const {originalStageId,...preview}=await preparePhotoUpload(api,image,()=>displayPhoto(image,compressPhoto),showMessage);data.originalStageId=originalStageId;data.image=preview;showMessage("正在確認儲存CG…");}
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
      draft?.complete();draft=null;baseline=JSON.stringify(values());await closeDialog(editor);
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
      entries=entries.filter(e=>e.id!==id);symbolPickers.setUsedEntries(entries);draft?.complete();draft=null;await closeDialog(editor);if(viewer.open&&viewId===id)viewer.close();render();status("CG已刪除。");
    }catch(e){showMessage(e.message,true);if(e.status===401){editor.close();onUnauthorized();}}
    finally{setBusy(false);}
  });
  function workMessage(text="",isError=false){$("cgWorkStatus").textContent=text;$("cgWorkStatus").classList.toggle("error",isError);}
  function updateWorkPreview(){
    const source=workImage?draftPhotoSource(workImage):editingWork?.coverUrl;
    workPreview.hidden=!source;setDisplayImage(workPreview,source,workImage?null:editingWork?.coverOriginalUrl);
    $("cgWorkUploadLabel").textContent=source?"更換封面":"選擇封面";workRemove.hidden=!editingWork?.coverUrl;
    workSave.disabled=workBusy||!workImage;
  }
  function setWorkBusy(value){workBusy=value;workInput.disabled=value;workRemove.disabled=value;workSave.disabled=value||!workImage;}
  function openWorkEditor(work){
    if(!canEdit()||workBusy||workEditor.open)return;
    editingWork=work;workImage=null;workInput.value="";$("cgWorkEditorTitle").textContent="編輯"+work.title+"封面";workMessage();updateWorkPreview();openEditorAtTop(workEditor);
  }
  function mayCloseWork(){return !workBusy&&(!workImage||confirm("尚未儲存封面，確定離開？"));}
  workEditor.addEventListener("close",()=>{editingWork=null;releaseOriginalDraft(workImage);workImage=null;workInput.value="";updateWorkPreview();});
  workInput.addEventListener("change",async()=>{
    const file=workInput.files?.[0];workInput.value="";if(!file||workBusy||!canEdit())return;
    setWorkBusy(true);workMessage("正在處理封面…");
    try{const next=await readCGPhoto(file,compressPhoto);releaseOriginalDraft(workImage);workImage=next;updateWorkPreview();workMessage();}
    catch(e){workMessage(e.message,true);}finally{setWorkBusy(false);}
  });
  async function saveWorkCover(removeCover=false){
    if(!canEdit()||workBusy||!editingWork||(!removeCover&&!workImage))return;
    setWorkBusy(true);workMessage("正在儲存封面…");
    try{
      const body={id:editingWork.id};
      if(removeCover)body.removeCover=true;else{const {originalStageId,...preview}=await preparePhotoUpload(api,workImage,()=>displayPhoto(workImage,compressPhoto),workMessage);Object.assign(body,{image:preview,originalStageId});}
      workMessage("正在確認儲存封面…");await api("/api/cg/works",{method:"POST",body});
      await closeDialog(workEditor);releaseOriginalDraft(workImage);workImage=null;await refresh();status(error?"封面已儲存，但名錄重新載入失敗。":"作品封面已更新。",!!error);
    }catch(e){workMessage(e.message,true);if(e.status===401){workEditor.close();onUnauthorized();}}
    finally{setWorkBusy(false);}
  }
  workForm.addEventListener("submit",e=>{e.preventDefault();saveWorkCover();});
  workRemove.addEventListener("click",()=>{if(confirm("確定移除作品封面？不會刪除CG。"))saveWorkCover(true);});
  search.addEventListener("input",()=>{categoryTransition.cancel();renderCards();});
  return {render,refresh,count:()=>loaded?entries.length:null,openEditor,mayClose,mayCloseWork,resetPage,cancelAction};
}
