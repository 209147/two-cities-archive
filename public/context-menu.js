// Suppress the page's native context menu while keeping real text fields usable.
const editableSelector='textarea:not([readonly]):not([disabled]),input:not([readonly]):not([disabled]):is([type="text"],[type="search"],[type="password"],[type="email"],[type="url"],[type="tel"],[type="number"],:not([type])),[contenteditable]:not([contenteditable="false"])';
export function isEditableContext(target){
  const el=target?.nodeType===3?target.parentElement:target;
  return !!el?.closest?.(editableSelector);
}
export function handleArchiveContextMenu(event){
  if(!isEditableContext(event.target))event.preventDefault();
}
export function installArchiveContextMenu(root=document){
  root.addEventListener("contextmenu",handleArchiveContextMenu,{capture:true,passive:false});
  return ()=>root.removeEventListener("contextmenu",handleArchiveContextMenu,true);
}
