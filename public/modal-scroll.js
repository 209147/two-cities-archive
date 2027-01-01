// Keep a native modal open and locked until its opacity transition finishes.
const closingDialogs=new WeakMap(),onClose=new WeakMap();
// Native dialogs normally center themselves with auto margins. Lock all four
// edges before a field blurs or the keyboard changes the dynamic viewport.
const boxKeys=["left","top","width","height"];
const pinnedViewport=new WeakMap();
function pinBox(dialog){
  if(!dialog.dataset||dialog.dataset.dialogPinned)return;
  const rect=dialog.getBoundingClientRect?.(),zoom=dialog.currentCSSZoom||1;
  if(!rect?.width||!rect.height)return;
  for(const key of boxKeys)dialog.style.setProperty("--dialog-close-"+key,rect[key]/zoom+"px");
  dialog.dataset.dialogPinned="true";
  const win=dialog.ownerDocument?.defaultView;
  if(win)pinnedViewport.set(dialog,[win.innerWidth,win.innerHeight]);
}
function unpinBox(dialog){
  if(!dialog.dataset?.dialogPinned)return;
  delete dialog.dataset.dialogPinned;
  pinnedViewport.delete(dialog);
  for(const key of boxKeys)dialog.style.removeProperty("--dialog-close-"+key);
}
function finishClose(dialog){
  dialog.close();
  onClose.get(dialog)?.();
}
export function closeDialog(dialog,onClosed=()=>{}){
  if(!dialog.open)return Promise.resolve(false);
  if(closingDialogs.has(dialog))return closingDialogs.get(dialog).promise;
  const win=dialog.ownerDocument?.defaultView;
  if(!win||!dialog.dataset||win.matchMedia("(prefers-reduced-motion: reduce)").matches){
    finishClose(dialog);onClosed();return Promise.resolve(true);
  }
  const wasPinned=!!dialog.dataset.dialogPinned;
  pinBox(dialog);
  let resolve;
  const promise=new Promise(r=>resolve=r);
  const finish=(close=true)=>{
    if(closingDialogs.get(dialog)?.promise!==promise)return;
    closingDialogs.delete(dialog);win.clearTimeout(timer);
    dialog.removeEventListener("transitionend",ended);
    if(close&&dialog.open)finishClose(dialog);
    delete dialog.dataset.dialogClosing;
    if(close||!wasPinned)unpinBox(dialog);
    if(close)onClosed();
    resolve(close);
  };
  const ended=e=>{if(e.target===dialog&&e.propertyName==="opacity"&&!e.pseudoElement)finish();};
  const timer=win.setTimeout(finish,240);
  closingDialogs.set(dialog,{promise,cancel:()=>finish(false)});
  dialog.addEventListener("transitionend",ended);
  // Leave the open layout, image, focus and background scroll lock untouched.
  dialog.dataset.dialogClosing="true";
  return promise;
}
export function isDialogClosing(dialog){return closingDialogs.has(dialog);}

// Native focus restoration can scroll both the dialog and nested reading panes.
// Keep live nodes, not selectors: a saved record may have replaced its contents.
function capturePosition(dialog){
  const panes=dialog.querySelectorAll?.(
    ".dialog-body, .editor-scroll, [role=region], [role=tablist], .scene-thumbnails, .gallery, "+
    ".linked-members, .industry-scene-scroll, .related-event-list, .industry-branch-list, "+
    ".comment-list, .profile-sidebar-identity, .profile-sidebar-meta, .person-event-list, .archive-display-text-content, "+
    ".scene-viewer-description, .scene-viewer-caption-slot, .cg-viewer-description"
  )||[];
  const nodes=[dialog,...panes];
  const positions=nodes.map(node=>[node,node.scrollTop,node.scrollLeft]);
  return ()=>{
    for(const [node,top,left] of positions){
      if(node!==dialog&&!dialog.contains(node))continue;
      if(node.scrollTop!==top)node.scrollTop=top;
      if(node.scrollLeft!==left)node.scrollLeft=left;
    }
  };
}

// A late layout pass can move the viewport again. Stop as soon as the reader
// starts interacting, so a second restore never overrides a deliberate scroll.
export function afterLayout(dialog,restore){
  const win=dialog.ownerDocument?.defaultView||globalThis;
  if(!win.requestAnimationFrame)return;
  let stopped=false;
  const stop=()=>{stopped=true;};
  const types=["pointerdown","wheel","touchstart","keydown"];
  for(const type of types)dialog.addEventListener(type,stop,{capture:true,passive:true});
  win.requestAnimationFrame(()=>win.requestAnimationFrame(()=>{
    for(const type of types)dialog.removeEventListener(type,stop,true);
    if(!stopped)restore();
  }));
}

// All native modal windows share one opening order, including editors and photos.
export function createModalScrollRouter(){
  let opened=[],onActiveChange=()=>{};
  const suspended=new WeakMap();
  function active(){
    return opened.findLast(item=>item.open)||null;
  }
  function closed(dialog){
    if(dialog.open||!opened.includes(dialog))return;
    const wasTop=opened.at(-1)===dialog;
    opened=opened.filter(item=>item!==dialog);
    unpinBox(dialog);
    suspended.delete(dialog);
    if(!wasTop)return;
    const parent=active();
    onActiveChange(parent);
    const restore=suspended.get(parent);
    if(!restore)return;
    suspended.delete(parent);
    // Do not re-center the reader when the editor disappears. Releasing the
    // box here would let a late keyboard or viewport update lift it again.
    restore();
    afterLayout(parent,()=>{if(active()===parent)restore();});
  }
  function open(dialog){
    closingDialogs.get(dialog)?.cancel();
    if(dialog.open)return;
    const parent=active();
    if(parent){
      suspended.set(parent,capturePosition(parent));
      pinBox(parent);
    }
    dialog.showModal();
    if(dialog.classList?.contains?.("fixed-editor"))pinBox(dialog);
    if(!onClose.has(dialog)){
      const sync=()=>closed(dialog);
      onClose.set(dialog,sync);
      dialog.addEventListener?.("close",sync);
      // A real window resize or rotation must still fit the new screen.
      const win=dialog.ownerDocument?.defaultView;
      win?.addEventListener?.("resize",()=>{
        if(!dialog.open||isDialogClosing(dialog)||!dialog.dataset?.dialogPinned)return;
        const [width,height]=pinnedViewport.get(dialog)||[];
        if(width===win.innerWidth&&height===win.innerHeight)return;
        unpinBox(dialog);
        pinBox(dialog);
      });
    }
    opened=opened.filter(item=>item.open&&item!==dialog);
    opened.push(dialog);
    onActiveChange(dialog);
  }
  function wheel(event,{photoDialog,photoWheel}={}){
    const dialog=active();
    if(!dialog||event.defaultPrevented||event.ctrlKey||event.metaKey||event.target?.closest?.("#musicPlayer"))return;
    if(isDialogClosing(dialog)){event.preventDefault();return;}
    // Existing photo/crop handlers run first. Backdrop events for photos
    // must also go to the current photo pager, not the profile beneath.
    if(dialog===photoDialog&&photoWheel){photoWheel(event);return;}
    // Descendants (including editable text and comment lists) keep native scrolling.
    // A dialog backdrop is retargeted to the dialog itself in some browsers.
    if(event.target!==dialog&&dialog.contains(event.target))return;
    const delta=event.deltaY;
    if(!delta)return;
    event.preventDefault();
    const scale=event.deltaMode===1?16:event.deltaMode===2?dialog.clientHeight:1;
    dialog.scrollTop+=delta*scale;
  }
  return {open,active,wheel,onActiveChange(fn){onActiveChange=fn;fn(active());}};
}
export const archiveModalScroll=createModalScrollRouter();
