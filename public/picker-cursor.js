// File pickers can leave the browser's native pointer active even when the
// computed cursor is unchanged. Refresh the CSS value without moving focus.
export function installPickerCursor(doc=document,win=window){
  if(!win.matchMedia("(any-pointer:fine)").matches)return;
  let pending=false;
  const isImagePicker=target=>target?.type==="file"&&target.accept?.includes("image/");
  const refresh=()=>{
    pending=false;
    doc.documentElement.toggleAttribute("data-picker-returned");
  };
  // Capture also covers hidden inputs created later by the industry and faction editors.
  doc.addEventListener("click",e=>{
    if(isImagePicker(e.target))pending=true;
  },true);
  for(const event of ["change","cancel"]){
    doc.addEventListener(event,e=>{
      if(isImagePicker(e.target))refresh();
    },true);
  }
  // Some browsers only report focus on dismissal, or report it before change.
  win.addEventListener("focus",()=>{
    if(pending)win.requestAnimationFrame(()=>{if(pending)refresh();});
  });
}
