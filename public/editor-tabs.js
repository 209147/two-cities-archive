import {scrollButtonVisibility} from "./back-to-top.js?v=20261230-scroll-fade";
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
// Calculate the range of the independent reading pane from the
// selected panel, not the photos, comments or other sections below it.
export function chapterRange(start,tabHeight,panelHeight,viewHeight,clearance){
  const overflow=tabHeight+panelHeight-viewHeight;
  return {start,end:start+(overflow>1?overflow+clearance:0)};
}
// The upward shortcut includes the profile header and photos. The downward
// shortcut still stops at the active chapter, before any following sections.
export function profileNavigation(position,{start,end}){
  const top=0,bottom=end;
  const visible=scrollButtonVisibility(position,bottom,0);
  return {top,bottom,up:end>start&&visible.up,down:end>start&&visible.down};
}
const readingControls=new WeakMap();
function mountReadingControls(section,viewport,getPanel){
  const outer=section.closest?.(".dialog-body"),doc=section.ownerDocument,win=doc.defaultView;
  if(!outer?.matches?.("dialog.fixed-profile > .dialog-body"))return;
  readingControls.get(outer)?.();
  const controls=doc.createElement("div");
  controls.className="page-scroll-controls chapter-scroll-controls";
  const button=(label,down)=>{
    const b=doc.createElement("button"),icon=doc.createElement("span");
    b.type="button";b.className="back-to-top"+(down?" back-to-bottom":"");
    b.setAttribute("aria-label",label);icon.className="top-chevron";icon.setAttribute("aria-hidden","true");
    b.append(icon);controls.append(b);
    b.addEventListener("click",()=>{
      const {top,bottom}=profileNavigation(viewport.scrollTop,range());
      const behavior=win.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth";
      viewport.scrollTo({top:down?bottom:top,behavior});
      if(!down)outer.scrollTo({top:0,behavior});
    });
    return b;
  };
  const up=button("回到內頁最上方",false),down=button("前往分頁最底部",true);
  viewport.append(controls);
  const range=()=>chapterRange(0,0,getPanel().offsetHeight,viewport.clientHeight,controls.offsetHeight);
  const update=()=>{
    const bounds=range(),{start,end}=bounds,position=viewport.scrollTop;
    const visible=viewport.clientHeight>0&&position+viewport.clientHeight>start&&position<end+viewport.clientHeight-controls.offsetHeight;
    const state=profileNavigation(position,bounds);
    for(const [b,show] of [[up,state.up],[down,state.down]]){
      const active=visible&&show;
      if(!active&&doc.activeElement===b)b.blur();
      b.classList.toggle("is-visible",active);b.setAttribute("aria-hidden",String(!active));b.tabIndex=active?0:-1;
    }
    controls.classList.toggle("has-overflow",end>start);
  };
  const observer=new win.ResizeObserver(update);
  observer.observe(viewport);observer.observe(section);
  for(const panel of viewport.querySelectorAll(".archive-display-text-panel"))observer.observe(panel);
  viewport.addEventListener("scroll",update,{passive:true});
  readingControls.set(outer,()=>{observer.disconnect();viewport.removeEventListener("scroll",update);controls.remove();});
  update();return update;
}
// All profile types share one full-height reading layout, even without chapters.
export function mountProfileColumns(root){
  readingControls.get(root)?.();readingControls.delete(root);
  const doc=root.ownerDocument,make=(tag,cls)=>{const e=doc.createElement(tag);e.className=cls;return e;};
  const frame=make("div","profile-columns"),sidebar=make("aside","profile-sidebar"),
    identity=make("div","profile-sidebar-identity"),nav=make("div","archive-display-text-tabs profile-sidebar-nav"),
    meta=make("div","profile-sidebar-meta"),content=make("div","archive-display-text-content");
  nav.hidden=true;sidebar.setAttribute("aria-label","檔案基本資料");
  for(const [pane,label] of [[meta,"基本資料"],[content,"檔案閱讀區"]]){
    pane.tabIndex=0;pane.setAttribute("role","region");pane.setAttribute("aria-label",label);
  }
  sidebar.append(identity,nav,meta);frame.append(sidebar,content);root.append(frame);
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
  if(layout){layout.nav.append(tabs);layout.nav.hidden=false;}else section.append(tabs,content);let selected=0,updateControls;
  function select(index,fromUser=false){
    const next=(index+entries.length)%entries.length,changed=next!==selected;selected=next;
    buttons.forEach((button,i)=>{const active=i===selected;button.setAttribute("aria-selected",String(active));button.tabIndex=active?0:-1;panels[i].hidden=!active;});
    // Only the new chapter starts at its beginning. Never move the outer dialog.
    if(fromUser&&changed)content.scrollTop=0;
    updateControls?.();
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
  const host=layout?.nav||section;stickyHeaderFor(host);
  updateControls=mountReadingControls(host,content,()=>panels[selected]);
  return section;
}
