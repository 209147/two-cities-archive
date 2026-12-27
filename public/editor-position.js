import {archiveModalScroll} from "./modal-scroll.js?v=20261227-modal-scroll";
// Dialogs retain their scroll position between opens. Reset after native
// autofocus so each new editing session starts at the first fields.
export function openEditorAtTop(dialog,{newRecord=false}={}){
  dialog.classList.toggle("new-record-dialog",newRecord);
  if(newRecord){
    const x=window.scrollX,y=window.scrollY;
    dialog.addEventListener("close",()=>{if(!dialog.open)window.scrollTo({left:x,top:y,behavior:"instant"});},{once:true});
  }
  archiveModalScroll.open(dialog);
  dialog.querySelector(".dialog-header button")?.focus({preventScroll:true});
  dialog.scrollTop=0;
}

// Inline editors scroll the page to the editing section, not the whole page.
// Focus its header rather than a field so mobile keyboards don't obscure it.
export function scrollInlineEditorToTop(host,header){
  header.tabIndex=-1;
  header.focus({preventScroll:true});
  host.scrollIntoView({block:"start",behavior:"instant"});
}
