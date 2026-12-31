// Keep all long-text fields mounted in the same form so drafts, mentions and
// the existing save flow continue to read every value, including inactive tabs.
export const CHARACTER_TEXT_TABS=[["appearance","人物外貌"],["personality","人物個性"],["bio","人物經歷"],["relations","人物關係"]];
export const ARCHIVE_TEXT_TABS={
  industries:[["intro","詳細介紹"],["branchIntro","據點內容"]],
  factions:[["intro","勢力介紹"],["history","勢力經歷"],["structure","勢力架構"],["outposts","勢力據點"]],
  events:[["background","事件背景"],["details","詳細內容"],["otherRelated","其他相關"]]
};
let sequence=0;

// Scroll only the reading/editing area. A sticky tab bar's visible rectangle
// is not its original position, so use the section's normal flow position.
export function showTabStart(tabs,section=null){
  const viewport=tabs.closest?.(".editor-scroll, .dialog-body");
  if(!viewport||!viewport.clientHeight)return;
  const anchor=section||tabs;
  if(section)section.classList.add("is-reading-tab");
  const style=anchor.ownerDocument.defaultView.getComputedStyle(anchor);
  const inset=section?anchor.clientTop+parseFloat(style.paddingTop):0;
  const top=anchor.getBoundingClientRect().top+inset-viewport.getBoundingClientRect().top-viewport.clientTop;
  viewport.scrollTop+=top;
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
  function select(index,fromUser=false){
    selected=(index+entries.length)%entries.length;
    buttons.forEach((button,i)=>{button.setAttribute("aria-selected",String(i===selected));button.tabIndex=i===selected?0:-1;panels[i].hidden=i!==selected;});
    if(fromUser)showTabStart(tabs,section);
  }
  entries.forEach(({name,label,field,wrapper},i)=>{
    const button=doc.createElement("button"),panel=doc.createElement("div");
    button.type="button";button.textContent=label;button.id=id+"-tab-"+name;button.setAttribute("role","tab");button.setAttribute("aria-controls",id+"-panel-"+name);
    panel.id=id+"-panel-"+name;panel.className="editor-text-panel";panel.setAttribute("role","tabpanel");panel.setAttribute("aria-labelledby",button.id);
    field.setAttribute("aria-label",label);field.rows=Math.max(6,field.rows);
    // The visible tab is the heading; retain the field's accessible label.
    for(const child of [...wrapper.childNodes])if(child.nodeType===3)child.remove();
    panel.append(wrapper);tabs.append(button);section.append(panel);buttons.push(button);panels.push(panel);
    button.addEventListener("click",()=>select(i,true));
    button.addEventListener("keydown",e=>{
      const next=e.key==="ArrowRight"?selected+1:e.key==="ArrowLeft"?selected-1:e.key==="Home"?0:e.key==="End"?entries.length-1:null;
      if(next===null||e.isComposing)return;
      e.preventDefault();e.stopPropagation();select(next,true);buttons[selected].focus({preventScroll:true});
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
// The read view uses the same definitions as editing, but never creates empty tabs.
export function mountDisplayTextTabs(container,definitions,record,renderValue){
  const entries=(definitions||[]).map(([name,label])=>({name,label,value:record?.[name]})).filter(entry=>String(entry.value??"").trim().length>0);
  if(!entries.length)return null;
  const doc=container.ownerDocument,section=doc.createElement("section");
  section.className="section-block";
  if(entries.length===1){
    const title=doc.createElement("h3");title.textContent=entries[0].label;
    section.append(title,renderValue(entries[0].value));container.append(section);return section;
  }
  section.className+=" archive-display-text-tabs";
  const id="archive-display-text-"+(++sequence),tabs=doc.createElement("div"),buttons=[],panels=[];
  tabs.className="editor-text-tablist archive-display-tablist";tabs.setAttribute("role","tablist");tabs.setAttribute("aria-label","檔案內容分頁");
  section.append(tabs);let selected=0;
  function select(index,fromUser=false){
    selected=(index+entries.length)%entries.length;
    buttons.forEach((button,i)=>{const active=i===selected;button.setAttribute("aria-selected",String(active));button.tabIndex=active?0:-1;panels[i].hidden=!active;});
    if(fromUser)showTabStart(tabs,section);
  }
  entries.forEach(({name,label,value},i)=>{
    const button=doc.createElement("button"),panel=doc.createElement("div");
    button.type="button";button.textContent=label;button.id=id+"-tab-"+name;button.setAttribute("role","tab");button.setAttribute("aria-controls",id+"-panel-"+name);
    panel.id=id+"-panel-"+name;panel.className="archive-display-text-panel";panel.setAttribute("role","tabpanel");panel.setAttribute("aria-labelledby",button.id);
    panel.append(renderValue(value));tabs.append(button);section.append(panel);buttons.push(button);panels.push(panel);
    button.addEventListener("click",()=>select(i,true));
    button.addEventListener("keydown",e=>{
      const next=e.key==="ArrowRight"?selected+1:e.key==="ArrowLeft"?selected-1:e.key==="Home"?0:e.key==="End"?entries.length-1:null;
      if(next===null||e.isComposing)return;
      e.preventDefault();e.stopPropagation();select(next,true);buttons[selected].focus({preventScroll:true});
    });
  });
  select(0);container.append(section);stickyHeaderFor(section);return section;
}
