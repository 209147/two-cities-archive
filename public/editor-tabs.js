// Keep all long-text fields mounted in the same form so drafts, mentions and
// the existing save flow continue to read every value, including inactive tabs.
export const CHARACTER_TEXT_TABS=[["appearance","人物外貌"],["personality","人物個性"],["bio","人物經歷"],["relations","人物關係"]];
export const ARCHIVE_TEXT_TABS={
  industries:[["intro","詳細介紹"],["branchIntro","據點內容"]],
  factions:[["intro","勢力介紹"],["history","勢力經歷"],["structure","勢力架構"],["outposts","勢力據點"]],
  events:[["background","事件背景"],["details","詳細內容"],["otherRelated","其他相關"]]
};
let sequence=0;

// Switch panels without scrolling their parent. In particular, replacing the
// browser's scroll anchor in a long form must not move the clicked tab.
export function preserveTabPosition(tabs,change){
  const viewport=tabs.closest?.(".editor-scroll, .dialog-body");
  const top=viewport?.scrollTop;
  change();
  // Reading scrollTop flushes layout. Shorter chapters clamp to their real end.
  if(Number.isFinite(top)&&viewport.scrollTop!==top)viewport.scrollTop=top;
}
// Only the tab row may pan horizontally. scrollIntoView can also scroll a
// dialog or the page on browsers that ignore its container option.
export function revealTab(tabs,tab){
  if(!(tabs.scrollWidth>tabs.clientWidth))return;
  const row=tabs.getBoundingClientRect(),button=tab.getBoundingClientRect();
  const z=tabs.currentCSSZoom||1,left=row.left+tabs.clientLeft*z,right=left+tabs.clientWidth*z;
  if(button.left<left)tabs.scrollLeft+=(button.left-left)/z;
  else if(button.right>right)tabs.scrollLeft+=(button.right-right)/z;
}
export function mountEditorTextTabs(form,definitions){
  const entries=(definitions||[]).map(([name,label])=>{
    const field=form.elements[name],wrapper=field?.closest("label");
    return {name,label,field,wrapper};
  }).filter(entry=>entry.field&&entry.wrapper);
  if(entries.length<2)return {reset(){}};
  const doc=form.ownerDocument,id="editor-text-"+(++sequence),section=doc.createElement("section"),tabs=doc.createElement("div");
  section.className="editor-text-tabs";tabs.className="editor-text-tablist";tabs.setAttribute("role","tablist");tabs.setAttribute("aria-label","文字內容分頁");
  entries[0].wrapper.before(section);section.append(tabs);
  let selected=0;
  const buttons=[],panels=[];
  function select(index){
    preserveTabPosition(tabs,()=>{
      selected=(index+entries.length)%entries.length;
      panels[selected].hidden=false;
      buttons.forEach((button,i)=>{button.setAttribute("aria-selected",String(i===selected));button.tabIndex=i===selected?0:-1;panels[i].hidden=i!==selected;});
    });
  }
  entries.forEach(({name,label,field,wrapper},i)=>{
    const button=doc.createElement("button"),panel=doc.createElement("div");
    button.type="button";button.textContent=label;button.id=id+"-tab-"+name;button.setAttribute("role","tab");button.setAttribute("aria-controls",id+"-panel-"+name);
    panel.id=id+"-panel-"+name;panel.className="editor-text-panel";panel.setAttribute("role","tabpanel");panel.setAttribute("aria-labelledby",button.id);
    field.setAttribute("aria-label",label);field.rows=Math.max(6,field.rows);
    // The visible tab is the heading; retain the field's accessible label.
    for(const child of [...wrapper.childNodes])if(child.nodeType===3)child.remove();
    panel.append(wrapper);tabs.append(button);section.append(panel);buttons.push(button);panels.push(panel);
    button.addEventListener("click",()=>select(i));
    button.addEventListener("keydown",e=>{
      const next=e.key==="ArrowRight"?selected+1:e.key==="ArrowLeft"?selected-1:e.key==="Home"?0:e.key==="End"?entries.length-1:null;
      if(next===null||e.isComposing)return;
      e.preventDefault();e.stopPropagation();select(next);buttons[selected].focus({preventScroll:true});
    });
  });
  select(0);
  // When the last branch is removed, retain the draft but show only the main field.
  let singleLabel;
  function setTabbed(enabled){
    if(tabs.hidden===!enabled)return;
    if(!singleLabel){
      singleLabel=doc.createElement("span");
      singleLabel.textContent=entries[0].label;
      panels[0].before(singleLabel);
    }
    singleLabel.hidden=enabled;
    tabs.hidden=!enabled;
    if(!enabled)select(0);
  }
  return {reset:()=>select(0),setTabbed};
}

// Reuse one observation per header even when the profile contents are re-rendered.
const measuredStickyHeaders=new WeakSet();
function stickyHeaderFor(section){
  const doc=section.ownerDocument,dialog=section.closest?.("dialog"),owner=dialog||doc.querySelector?.("#archiveShell");
  const header=owner?.querySelector?.(dialog?":scope > .dialog-header":".topbar");
  if(!header)return null;
  const measure=()=>{const height=header.getBoundingClientRect().height/(header.currentCSSZoom||1);if(height>0)owner.style.setProperty("--archive-sticky-header",Math.ceil(height)+"px");};
  measure();
  if(!measuredStickyHeaders.has(header)&&typeof ResizeObserver!=="undefined"){
    measuredStickyHeaders.add(header);new ResizeObserver(measure).observe(header);
  }
  return header;
}
const profileObservers=new WeakMap();
// Linked records may finish loading after the profile stack has restored its tab.
export function restoreProfileSummary(root,scroll){
  profileObservers.get(root)?.restore(scroll);
}
function mountMobileDisclosure(root,frame,sidebar,meta){
  const doc=root.ownerDocument,win=doc.defaultView;
  if(!win?.matchMedia||!win.MutationObserver)return;
  profileObservers.get(root)?.dispose();
  const mobile=win.matchMedia("(max-width:700px)"),dialog=root.closest("dialog");
  const toggle=doc.createElement("button");
  toggle.type="button";toggle.className="profile-mobile-toggle";toggle.hidden=true;
  meta.id="profile-metadata-"+(++sequence);toggle.setAttribute("aria-controls",meta.id);
  sidebar.append(toggle);
  let expanded=false,pendingScroll=null;
  function setExpanded(open){
    expanded=open;
    frame.classList.toggle("is-meta-expanded",open);
    toggle.setAttribute("aria-expanded",String(open));
    toggle.textContent=open?"收合":"查看全部資料";
  }
  setExpanded(false);
  function update(){
    // A hidden or empty metadata section should not leave a dead button.
    const available=mobile.matches&&[...meta.children].some(child=>!child.hidden);
    toggle.hidden=!available;
    if(!available){
      if(!mobile.matches)pendingScroll=null;
      if(expanded)setExpanded(false);
      return;
    }
    if(pendingScroll!==null){
      setExpanded(true);root.scrollTop=pendingScroll;pendingScroll=null;
    }
  }
  toggle.addEventListener("click",()=>{
    pendingScroll=null;
    if(!expanded)update();
    if(toggle.hidden)return;
    setExpanded(!expanded);
    root.scrollTop=0;meta.scrollTop=0;
    if(expanded)meta.focus({preventScroll:true});
    else toggle.focus({preventScroll:true});
  });
  const changes=new win.MutationObserver(update);
  changes.observe(meta,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
  function dispose(){
    changes.disconnect();mobile.removeEventListener("change",update);
    dialog?.removeEventListener("close",onClose);profileObservers.delete(root);
  }
  function onClose(){if(!dialog.open)dispose();}
  profileObservers.set(root,{dispose,restore(scroll){
    if(!mobile.matches||expanded)return;
    pendingScroll=scroll;update();
  }});
  dialog?.addEventListener("close",onClose);mobile.addEventListener("change",update);update();
}

// All profile types share one full-height reading layout, even without chapters.
export function mountProfileColumns(root){
  const doc=root.ownerDocument,make=(tag,cls)=>{const e=doc.createElement(tag);e.className=cls;return e;};
  const frame=make("div","profile-columns"),sidebar=make("aside","profile-sidebar"),
    identity=make("div","profile-sidebar-identity"),nav=make("div","archive-display-text-tabs profile-sidebar-nav"),
    meta=make("div","profile-sidebar-meta"),content=make("div","archive-display-text-content");
  nav.hidden=true;sidebar.setAttribute("aria-label","檔案基本資料");
  for(const [pane,label] of [[meta,"基本資料"],[content,"檔案閱讀區"]]){
    pane.tabIndex=0;pane.setAttribute("role","region");pane.setAttribute("aria-label",label);
  }
  sidebar.append(identity,nav,meta);frame.append(sidebar,content);root.append(frame);
  mountMobileDisclosure(root,frame,sidebar,meta);
  return {frame,identity,nav,meta,content};
}
// The read view uses the same definitions as editing, but never creates empty tabs.
export function mountDisplayTextTabs(container,definitions,record,renderValue,layout=null){
  const entries=(definitions||[]).map(([name,label])=>({name,label,value:record?.[name]})).filter(entry=>String(entry.value??"").trim().length>0);
  if(!entries.length)return null;
  const doc=container.ownerDocument,section=doc.createElement("section");
  section.className="section-block";
  if(entries.length===1){
    const title=doc.createElement("h3");title.textContent=entries[0].label;
    section.append(title,renderValue(entries[0].value));(layout?.content||container).append(section);return section;
  }
  section.className+=" archive-display-text-tabs";
  const id="archive-display-text-"+(++sequence),tabs=doc.createElement("div"),content=layout?.content||doc.createElement("div"),buttons=[],panels=[];
  tabs.className="editor-text-tablist archive-display-tablist";tabs.setAttribute("role","tablist");tabs.setAttribute("aria-label","檔案內容分頁");
  content.className="archive-display-text-content";content.tabIndex=0;content.setAttribute("role","region");content.setAttribute("aria-label","檔案閱讀區");
  if(layout){layout.nav.append(tabs);layout.nav.hidden=false;}else section.append(tabs,content);let selected=0;
  function select(index,fromUser=false){
    preserveTabPosition(tabs,()=>{
      selected=(index+entries.length)%entries.length;
      panels[selected].hidden=false;
      buttons.forEach((button,i)=>{const active=i===selected;button.setAttribute("aria-selected",String(active));button.tabIndex=active?0:-1;panels[i].hidden=!active;});
      revealTab(tabs,buttons[selected]);
    });
    if(!fromUser)return;
    content.scrollTop=0;
    // Expanded mobile profiles scroll as one body. Keep the tab row above
    // the first line, rather than jumping back to the profile's identity.
    if(layout?.frame.classList?.contains("is-meta-expanded")){
      const body=tabs.closest(".dialog-body");
      if(!body)return;
      const padding=parseFloat(doc.defaultView.getComputedStyle(body).paddingTop)||0;
      body.scrollTop+=(layout.nav.getBoundingClientRect().top-body.getBoundingClientRect().top)/(body.currentCSSZoom||1)-body.clientTop-padding;
    }else if(!layout&&section.isConnected){
      section.scrollIntoView({block:"start",behavior:"instant"});
    }
  }
  entries.forEach(({name,label,value},i)=>{
    const button=doc.createElement("button"),panel=doc.createElement("div");
    button.type="button";button.textContent=label;button.id=id+"-tab-"+name;button.setAttribute("role","tab");button.setAttribute("aria-controls",id+"-panel-"+name);
    panel.id=id+"-panel-"+name;panel.className="archive-display-text-panel";panel.setAttribute("role","tabpanel");panel.setAttribute("aria-labelledby",button.id);
    panel.append(renderValue(value));tabs.append(button);content.append(panel);buttons.push(button);panels.push(panel);
    button.addEventListener("click",()=>select(i,true));
    button.addEventListener("keydown",e=>{
      const next=(e.key==="ArrowRight"||e.key==="ArrowDown")?selected+1:(e.key==="ArrowLeft"||e.key==="ArrowUp")?selected-1:e.key==="Home"?0:e.key==="End"?entries.length-1:null;
      if(next===null||e.isComposing)return;
      e.preventDefault();e.stopPropagation();select(next,true);buttons[selected].focus({preventScroll:true});
    });
  });
  select(0);if(!layout)container.append(section);
  stickyHeaderFor(layout?.nav||section);
  return section;
}
