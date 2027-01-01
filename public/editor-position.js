import {archiveModalScroll} from "./modal-scroll.js?v=20270102-drag-position";
// Dialogs retain their scroll position between opens. Reset after native
// autofocus so each new editing session starts at the first fields.
export function openEditorAtTop(dialog,{win=globalThis.window}={}){
  dialog.classList.add("archive-editor-dialog");
  if(win){
    const x=win.scrollX,y=win.scrollY;
    dialog.addEventListener("close",()=>{if(!dialog.open)win.scrollTo({left:x,top:y,behavior:"instant"});},{once:true});
  }
  // Re-measure each editor session, so a previous record cannot set its size.
  const stable=dialog.classList.contains?.("fixed-editor")&&dialog.querySelector('input[type="file"]')&&dialog.dataset;
  if(dialog.dataset)delete dialog.dataset.stableEditorSize;
  dialog.style?.removeProperty("--editor-session-height");
  archiveModalScroll.open(dialog);
  if(stable){
    const height=dialog.getBoundingClientRect().height/(dialog.currentCSSZoom||1);
    if(height>0){
      dialog.style.setProperty("--editor-session-height",height+"px");
      dialog.dataset.stableEditorSize="true";
    }
  }
  dialog.querySelector(".dialog-header [data-close]")?.focus({preventScroll:true});
  dialog.scrollTop=0;
}

// Inline editors scroll the page to the editing section, not the whole page.
// Focus its header rather than a field so mobile keyboards don't obscure it.
export function scrollInlineEditorToTop(host,header){
  header.tabIndex=-1;
  header.focus({preventScroll:true});
  host.scrollIntoView({block:"start",behavior:"instant"});
}
