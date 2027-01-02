// A native file picker can replace the OS cursor even though the browser
// still considers its last custom cursor current. Reset it for one paint,
// then restore the already-loaded compass without moving focus or scrolling.
export function installPickerCursor(doc=document,win=window){
  if(!win.matchMedia("(any-pointer:fine)").matches)return;
  const root=doc.documentElement;
  const isFilePicker=target=>target?.type==="file";
  let picker=null,frame=0;
  const restore=()=>{
    if(frame)win.cancelAnimationFrame(frame);
    frame=0;
    root.removeAttribute("data-picker-reset");
  };
  const refresh=()=>{
    if(frame)return;
    root.setAttribute("data-picker-reset","");
    frame=win.requestAnimationFrame(()=>{frame=win.requestAnimationFrame(restore);});
  };
  // Capture covers label clicks and dynamically created hidden inputs.
  doc.addEventListener("click",e=>{
    if(!isFilePicker(e.target))return;
    restore();
    picker=e.target;
  },true);
  for(const event of ["change","cancel"]){
    doc.addEventListener(event,e=>{
      if(!isFilePicker(e.target))return;
      // A selection can arrive before the window gets focus back.
      if(!doc.hasFocus()){picker=e.target;return;}
      picker=null;
      refresh();
    },true);
  }
  win.addEventListener("focus",()=>{
    if(!picker)return;
    picker=null;
    refresh();
  });
  win.addEventListener("pagehide",()=>{picker=null;restore();});
}

