// Keep all long-text fields mounted in the same form so drafts, mentions and
// the existing save flow continue to read every value, including inactive tabs.
export const CHARACTER_TEXT_TABS=[["appearance","人物外貌"],["personality","人物個性"],["bio","人物經歷"],["relations","人物關係"]];
export const ARCHIVE_TEXT_TABS={
  industries:[["intro","詳細介紹"],["branchIntro","據點內容"]],
  factions:[["intro","勢力介紹"],["history","勢力經歷"],["structure","勢力架構"],["outposts","勢力據點"]],
  events:[["background","事件背景"],["details","詳細內容"],["otherRelated","其他相關"]]
};
let sequence=0;

// Scroll only the reading area. A sticky tab bar's visible rectangle
// is not its original position, so use the section's normal flow position.
export function showTabStart(tabs,section=null){
  const viewport=tabs.closest?.(".dialog-body");
  if(!viewport||!viewport.clientHeight)return;
  // Align to the new chapter only as far as real content permits.
  // Never add artificial height to the panel just to reach this anchor.
  const target=tabPosition(viewport,section||tabs,section,viewportInset(viewport));
  viewport.scrollTop=Math.max(0,Math.min(target,viewport.scrollHeight-viewport.clientHeight));
}
// A sticky row starts at the padding edge, not at the outer border of
// the scrollport. The padding varies with screen size and orientation.
function viewportInset(viewport){
  return parseFloat(viewport.ownerDocument.defaultView.getComputedStyle(viewport).paddingTop)||0;
}
function tabPosition(viewport,anchor,section,padding){
  const style=anchor.ownerDocument.defaultView.getComputedStyle(anchor);
  const inset=section?anchor.clientTop+parseFloat(style.paddingTop):0;
  const top=anchor.getBoundingClientRect().top+inset-viewport.getBoundingClientRect().top-viewport.clientTop-padding;
  return viewport.scrollTop+top;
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
    selected=(index+entries.length)%entries.length;
    buttons.forEach((button,i)=>{button.setAttribute("aria-selected",String(i===selected));button.tabIndex=i===selected?0:-1;panels[i].hidden=i!==selected;});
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
  const measure=()=>{const height=header.getBoundingClientRect().height;if(height>0)owner.style.setProperty("--archive-sticky-header",Math.ceil(height)+"px");};
  measure();
  if(!measuredStickyHeaders.has(header)&&typeof ResizeObserver!=="undefined"){
    measuredStickyHeaders.add(header);new ResizeObserver(measure).observe(header);
  }
  return header;
}
// Summarize rendered fields, not raw mention markup. The original links remain
// in the metadata pane and are never cloned or replaced by the preview.
export function profileSummaryRows(meta){
  const rows=[];
  for(const item of meta.querySelectorAll(".detail-field,.entry-meta-item,.industry-location-grid,.section-block")){
    const label=item.querySelector("small,h3")?.textContent.trim();
    if(!label)continue;
    const links=[...item.querySelectorAll(".character-mention,.person-event-link")];
    const lines=[...item.querySelectorAll(".rich-line")].map(line=>line.textContent.trim()).filter(Boolean);
    const value=item.querySelector(".rich-text,.detail-affiliation-list,.record-meta")||item.lastElementChild;
    let text=lines[0]||value?.textContent.trim()||"";
    if(label==="涉及人物"||label==="勢力成員"){
      const names=label==="勢力成員"?links.map(link=>link.textContent):lines.flatMap(line=>line.split(/[、，,／/｜]/u)).map(name=>name.trim()).filter(Boolean);
      if(names.length>2)text=names.slice(0,2).join("、")+"等 "+names.length+" 人";
      else if(names.length)text=names.join("、");
    }else if(label==="涉及事件"||label==="關聯事件"){
      const count=label==="涉及事件"?links.length:lines.flatMap(line=>line.split(/[、，,；;｜]/u)).filter(part=>part.trim()).length;
      if(count)text=count+" 件";
    }else if(item.matches(".industry-location-grid")){
      const sites=item.querySelectorAll(".industry-site-name");
      text=sites.length>1?sites.length+" 處":sites[0]?.textContent;
    }else if(links.length>1)text=links[0].textContent+"等 "+links.length+" 筆";
    else if(item.querySelector(".detail-affiliation-list"))text=[...value.children].map(el=>el.textContent).join("、");
    if(text)rows.push([label,text]);
  }
  if(rows.length>3){
    const last=rows.at(-1);
    if(last[0]==="涉及事件"||last[0]==="勢力成員")rows[2]=last;
  }
  return rows.slice(0,3);
}

const profileObservers=new WeakMap();
// Linked records may finish loading after the profile stack has restored its tab.
export function restoreProfileSummary(root,scroll){
  profileObservers.get(root)?.restore(scroll);
}
function mountMobileSummary(root,frame,sidebar,meta){
  const doc=root.ownerDocument,win=doc.defaultView;
  if(!win?.matchMedia||!win.ResizeObserver||!win.MutationObserver)return;
  profileObservers.get(root)?.dispose();
  const mobile=win.matchMedia("(max-width:700px)"),dialog=root.closest("dialog");
  const summary=doc.createElement("div"),preview=doc.createElement("div"),toggle=doc.createElement("button");
  summary.className="profile-mobile-summary";summary.hidden=true;
  preview.className="profile-mobile-preview";toggle.type="button";toggle.className="profile-mobile-toggle";
  meta.id="profile-metadata-"+(++sequence);toggle.setAttribute("aria-controls",meta.id);
  summary.append(preview,toggle);sidebar.append(summary);
  let expanded=false,pendingScroll=null;
  function setExpanded(open){
    expanded=open;
    frame.classList.toggle("is-meta-expanded",open);
    preview.hidden=open;toggle.setAttribute("aria-expanded",String(open));
    toggle.textContent=open?"收合":"查看全部資料";
  }
  setExpanded(false);
  function update(){
    if(!mobile.matches){
      pendingScroll=null;summary.hidden=true;setExpanded(false);return;
    }
    if(!meta.clientHeight||expanded)return;
    const overflow=meta.scrollHeight>meta.clientHeight+1;
    summary.hidden=!overflow;
    if(!overflow)return;
    if(pendingScroll!==null){
      setExpanded(true);root.scrollTop=pendingScroll;pendingScroll=null;return;
    }
    const rows=profileSummaryRows(meta);
    preview.replaceChildren(...rows.map(([label,text])=>{
      const line=doc.createElement("div"),key=doc.createElement("span"),value=doc.createElement("span");
      key.textContent=label;value.textContent=text;line.append(key,value);return line;
    }));
  }
  toggle.addEventListener("click",()=>{
    pendingScroll=null;
    if(!expanded)update();
    if(summary.hidden)return;
    setExpanded(!expanded);
    root.scrollTop=0;meta.scrollTop=0;
    if(expanded)meta.focus({preventScroll:true});
    else toggle.focus({preventScroll:true});
  });
  const size=new win.ResizeObserver(update),changes=new win.MutationObserver(update);
  size.observe(meta);changes.observe(meta,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["hidden"]});
  function dispose(){
    size.disconnect();changes.disconnect();mobile.removeEventListener("change",update);
    dialog?.removeEventListener("close",onClose);profileObservers.delete(root);
  }
  function onClose(){if(!dialog.open)dispose();}
  profileObservers.set(root,{dispose,restore(scroll){
    if(!mobile.matches||expanded)return;
    pendingScroll=scroll;update();
  }});
  dialog?.addEventListener("close",onClose);mobile.addEventListener("change",update);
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
  mountMobileSummary(root,frame,sidebar,meta);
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
    const next=(index+entries.length)%entries.length,changed=next!==selected;selected=next;
    buttons.forEach((button,i)=>{const active=i===selected;button.setAttribute("aria-selected",String(active));button.tabIndex=active?0:-1;panels[i].hidden=!active;});
    // Only the new chapter starts at its beginning. Never move the outer dialog.
    if(fromUser&&changed)content.scrollTop=0;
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
