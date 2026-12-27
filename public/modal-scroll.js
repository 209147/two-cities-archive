// All native modal windows share one opening order, including editors and photos.
export function createModalScrollRouter(){
  let opened=[];
  function open(dialog){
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
