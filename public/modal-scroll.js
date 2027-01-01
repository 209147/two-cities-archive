// Keep a native modal open and locked until its opacity transition finishes.
const closingDialogs=new WeakMap();
export function closeDialog(dialog,onClosed=()=>{}){
  if(!dialog.open)return Promise.resolve(false);
  if(closingDialogs.has(dialog))return closingDialogs.get(dialog).promise;
  const win=dialog.ownerDocument?.defaultView;
  if(!win||!dialog.dataset||win.matchMedia("(prefers-reduced-motion: reduce)").matches){
    dialog.close();onClosed();return Promise.resolve(true);
  }
  const rect=dialog.getBoundingClientRect(),zoom=dialog.currentCSSZoom||1;
  // Freeze the actual outer box, not an estimated image or content size.
  dialog.style.setProperty("--dialog-close-width",rect.width/zoom+"px");
  dialog.style.setProperty("--dialog-close-height",rect.height/zoom+"px");
  let resolve;
  const promise=new Promise(r=>resolve=r);
  const finish=(close=true)=>{
    if(closingDialogs.get(dialog)?.promise!==promise)return;
    closingDialogs.delete(dialog);win.clearTimeout(timer);
    dialog.removeEventListener("transitionend",ended);
    if(close&&dialog.open)dialog.close();
    delete dialog.dataset.dialogClosing;
    dialog.style.removeProperty("--dialog-close-width");
    dialog.style.removeProperty("--dialog-close-height");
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

// All native modal windows share one opening order, including editors and photos.
export function createModalScrollRouter(){
  let opened=[];
  function open(dialog){
    closingDialogs.get(dialog)?.cancel();
    dialog.showModal();
    opened=opened.filter(item=>item.open&&item!==dialog);
    opened.push(dialog);
  }
  function active(){
    opened=opened.filter(item=>item.open);
    return opened.at(-1)||null;
  }
  function wheel(event,{photoDialog,photoWheel}={}){
    const dialog=active();
    if(!dialog||event.defaultPrevented||event.ctrlKey||event.metaKey)return;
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
  return {open,active,wheel};
}
export const archiveModalScroll=createModalScrollRouter();
