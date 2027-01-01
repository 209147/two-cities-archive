import {restoreProfileSummary} from "./editor-tabs.js?v=20270101-modal-125";
import {archiveModalScroll,closeDialog} from "./modal-scroll.js?v=20270101-modal-125";

// Keep only one reading dialog open. Histories contain render callbacks and
// small view-state snapshots, never hidden dialogs or cloned DOM trees.
export function createProfileStack({limit=20,canClose=()=>true}={}){
  let history=[],current=null,origin=null;
  const headers=new WeakMap();
  function active(){
    if(current&&!current.dialog.open)clear();
    return current?[current.dialog]:[];
  }
  function clear(){
    history=[];current=null;origin=null;
  }
  function headerFor(dialog){
    if(headers.has(dialog))return headers.get(dialog);
    const doc=dialog.ownerDocument,header=dialog.querySelector(".dialog-header");
    const title=header.querySelector("h2"),wrap=doc.createElement("div"),line=doc.createElement("div");
    const backButton=doc.createElement("button"),path=doc.createElement("div");
    wrap.className="profile-history-heading";line.className="profile-history-title";
    backButton.type="button";backButton.className="icon-button profile-history-back";backButton.textContent="‹";
    backButton.setAttribute("aria-label","返回上一份檔案");backButton.title="返回上一份檔案";
    backButton.addEventListener("click",()=>back());
    path.className="profile-history-path";path.setAttribute("aria-label","瀏覽路徑");
    title.before(wrap);line.append(backButton,title);wrap.append(line,path);
    const controls={backButton,path};headers.set(dialog,controls);
    dialog.addEventListener("close",()=>{
      if(current?.dialog===dialog&&!dialog.open){
        const target=origin;clear();target?.focus?.({preventScroll:true});
      }
    });
    return controls;
  }
  function drawHeader(entry){
    const {backButton,path}=headerFor(entry.dialog);
    backButton.hidden=path.hidden=history.length===0;
    const labels=[...history,entry].map(item=>item.label);
    path.textContent=(labels.length>3?"… › ":"")+labels.slice(-3).join(" › ");
    path.title=path.textContent;
  }
  function snapshot(entry){
    const {dialog}=entry,body=dialog.querySelector(".dialog-body");
    const tab=dialog.querySelector('.archive-display-tablist [aria-selected="true"]');
    return {scroll:dialog.scrollTop,bodyScroll:body?.scrollTop||0,
      expanded:!!dialog.querySelector(".profile-mobile-toggle[aria-expanded=true]"),
      tab:tab?.textContent,paneScroll:dialog.querySelector(".archive-display-text-content")?.scrollTop||0,
      photoScroll:dialog.querySelector(".industry-scene-scroll")?.scrollTop||0,
      relatedScroll:dialog.querySelector(".event-profile .related-event-list")?.scrollTop||0,
      branchScroll:dialog.querySelector(".industry-branch-list")?.scrollTop||0,
      metaScroll:dialog.querySelector(".profile-sidebar-meta")?.scrollTop||0,identityScroll:dialog.querySelector(".profile-sidebar-identity")?.scrollTop||0,custom:entry.capture?.()};
  }
  function restore(entry,saved){
    if(!saved)return;
    const {dialog}=entry,body=dialog.querySelector(".dialog-body");
    if(saved.tab){
      const tab=[...dialog.querySelectorAll(".archive-display-tablist [role=tab]")].find(button=>button.textContent===saved.tab);
      if(tab?.getAttribute("aria-selected")!=="true")tab?.click();
    }
    const apply=()=>{
      if(current!==entry||!dialog.open)return;
      if(saved.expanded)restoreProfileSummary(body,saved.bodyScroll);
      dialog.scrollTop=saved.scroll;
      if(body)body.scrollTop=saved.bodyScroll;
      const pane=dialog.querySelector(".archive-display-text-content");if(pane)pane.scrollTop=saved.paneScroll||0;
      const gallery=dialog.querySelector(".industry-scene-scroll");if(gallery)gallery.scrollTop=saved.photoScroll||0;
      const related=dialog.querySelector(".event-profile .related-event-list");if(related)related.scrollTop=saved.relatedScroll||0;
      const branchList=dialog.querySelector(".industry-branch-list");if(branchList)branchList.scrollTop=saved.branchScroll||0;
      const metadata=dialog.querySelector(".profile-sidebar-meta"),identity=dialog.querySelector(".profile-sidebar-identity");
      if(metadata)metadata.scrollTop=saved.metaScroll||0;if(identity)identity.scrollTop=saved.identityScroll||0;
    };
    apply();
    // Restore again after layout, unless the reader has already begun interacting.
    let stopped=false;
    const stop=()=>{stopped=true;};
    for(const event of ["pointerdown","wheel","touchstart","keydown"])dialog.addEventListener(event,stop,{once:true,passive:true});
    requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!stopped)apply();for(const event of ["pointerdown","wheel","touchstart","keydown"])dialog.removeEventListener(event,stop);}));
  }
  function show(entry,saved=null){
    const previous=current?.dialog;
    current=entry;
    if(previous&&previous!==entry.dialog&&previous.open)previous.close();
    entry.render(saved?.custom);
    if(!entry.label)entry.label=entry.dialog.querySelector(".dialog-body h3")?.textContent||entry.dialog.querySelector("h2")?.textContent||"";
    drawHeader(entry);
    if(!entry.dialog.open)archiveModalScroll.open(entry.dialog);
    entry.dialog.scrollTop=0;
    const body=entry.dialog.querySelector(".dialog-body");if(body)body.scrollTop=0;
    restore(entry,saved);
    const {backButton}=headerFor(entry.dialog);
    if(!backButton.hidden)backButton.focus({preventScroll:true});
    else entry.dialog.querySelector("[data-close]")?.focus({preventScroll:true});
  }
  function back(){
    active();
    if(!current||!history.length||!canClose(current.dialog))return false;
    const entry=history.pop();
    show(entry,entry.saved);
    return true;
  }
  function open(dialog,render=()=>{},options={}){
    active();
    const entry={dialog,render,key:options.key||Symbol(dialog.id),label:options.label||"",capture:options.capture};
    if(current?.key===entry.key)return true;
    if(current&&!canClose(current.dialog))return false;
    // A link back to the immediately preceding record is a real return.
    if(history.at(-1)?.key===entry.key){const prior=history.pop();show(prior,prior.saved);return true;}
    if(current){
      history.push({...current,saved:snapshot(current)});
      if(history.length>=limit)history.splice(0,history.length-limit+1);
    }else origin=dialog.ownerDocument.activeElement;
    show(entry);return true;
  }
  function close(dialog){
    active();
    if(current?.dialog!==dialog)return false;
    const target=origin;clear();void closeDialog(dialog,()=>target?.focus?.({preventScroll:true}));return true;
  }
  return {active,open,back,close};
}
