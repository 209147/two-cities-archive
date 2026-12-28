// Reorder whole photo records, preserving their IDs, captions, and framing.
export function movePhotoRecord(records,from,to){
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=records.length||to>=records.length||from===to)return false;
  records.splice(to,0,records.splice(from,1)[0]);return true;
}
export function photoSortScrollSpeed(y,top,bottom){
  const edge=Math.min(64,(bottom-top)/3);
  if(edge<=0)return 0;
  if(y<top+edge)return -Math.ceil(16*Math.min(1,(top+edge-y)/edge));
  if(y>bottom-edge)return Math.ceil(16*Math.min(1,(y-bottom+edge)/edge));
  return 0;
}
function scrollHost(tile){
  for(let el=tile.parentElement;el;el=el.parentElement){
    if(/auto|scroll/.test(el.ownerDocument.defaultView.getComputedStyle(el).overflowY)&&el.scrollHeight>el.clientHeight+1)return el;
  }
  return null;
}
// A visible handle supports touch without taking normal scrolling away from the photo.
export function attachPhotoSort({list,tile,preview,index,records,render,canSort=()=>true}){
  const doc=tile.ownerDocument,win=doc.defaultView;
  tile.dataset.photoSortIndex=String(index);
  tile.classList.add("photo-sort-tile");
  const handle=doc.createElement("button");
  handle.type="button";handle.className="photo-sort-handle";handle.title="拖曳調整照片順序";
  handle.setAttribute("aria-label","拖曳第 "+(index+1)+" 張照片調整順序；鍵盤方向鍵亦可移動");
  handle.disabled=records.length<2||!canSort();
  tile.append(handle);
  preview.classList.add("photo-sort-preview");
  preview.draggable=false;
  preview.querySelectorAll("img").forEach(img=>img.draggable=false);
  let drag=null;
  const commit=to=>{
    if(!canSort()||!movePhotoRecord(records,index,to))return false;
    render();return true;
  };
  function targetAt(x,y){
    const hit=doc.elementFromPoint(x,y)?.closest("[data-photo-sort-index]");
    return hit&&hit.parentElement===list?hit:null;
  }
  function highlight(target){
    if(drag.target===target)return;
    drag.target?.classList.remove("photo-sort-target");drag.target=target;
    if(target!==tile)target?.classList.add("photo-sort-target");
  }
  function pulse(){
    if(!drag?.active)return;
    if(!tile.isConnected||!canSort()){finish(false);return;}
    const host=drag.host;
    if(host){
      const rect=host.getBoundingClientRect(),header=host.querySelector(":scope > .dialog-header");
      const top=Math.max(rect.top,header?.getBoundingClientRect().bottom||rect.top,0),bottom=Math.min(rect.bottom,win.innerHeight);
      const speed=photoSortScrollSpeed(drag.y,top,bottom);
      if(speed){host.scrollTop+=speed;highlight(targetAt(drag.x,drag.y));}
    }
    drag.frame=win.requestAnimationFrame(pulse);
  }
  function begin(e){
    if(drag||!e.isPrimary||e.button!==0||!canSort()||records.length<2)return;
    // On mobile only the dedicated handle starts a drag; the photo still scrolls normally.
    if(e.currentTarget===preview&&e.pointerType!=="mouse")return;
    e.preventDefault();
    const source=e.currentTarget;
    drag={source,id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,active:false,target:null,host:scrollHost(tile),frame:0};
    source.setPointerCapture(e.pointerId);
  }
  function move(e){
    if(!drag||drag.id!==e.pointerId)return;
    if(!canSort()){finish(false);return;}
    drag.x=e.clientX;drag.y=e.clientY;
    if(!drag.active&&Math.hypot(drag.x-drag.startX,drag.y-drag.startY)<5)return;
    e.preventDefault();
    if(!drag.active){drag.active=true;tile.classList.add("photo-sort-dragging");list.classList.add("photo-sort-active");drag.frame=win.requestAnimationFrame(pulse);}
    highlight(targetAt(drag.x,drag.y));
  }
  function finish(commitDrop,e){
    if(!drag||(e&&drag.id!==e.pointerId))return;
    const current=drag;
    const target=commitDrop&&current.active&&e?targetAt(e.clientX,e.clientY):null;
    drag=null;
    if(current.frame)win.cancelAnimationFrame(current.frame);
    current.target?.classList.remove("photo-sort-target");tile.classList.remove("photo-sort-dragging");list.classList.remove("photo-sort-active");
    if(current.source.hasPointerCapture(current.id))current.source.releasePointerCapture(current.id);
    if(target)commit(Number(target.dataset.photoSortIndex));
  }
  for(const source of [handle,preview]){
    source.addEventListener("pointerdown",begin);
    source.addEventListener("pointermove",move);
    source.addEventListener("pointerup",e=>finish(true,e));
    source.addEventListener("pointercancel",e=>finish(false,e));
    source.addEventListener("lostpointercapture",e=>finish(false,e));
    source.addEventListener("dragstart",e=>e.preventDefault());
  }
  handle.addEventListener("keydown",e=>{
    if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key)||!canSort())return;
    e.preventDefault();e.stopPropagation();
    const columns=win.getComputedStyle(list).gridTemplateColumns.split(" ").filter(Boolean).length||1;
    const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns}[e.key];
    const target=index+delta;
    if(commit(target))list.children[target]?.querySelector(".photo-sort-handle")?.focus({preventScroll:false});
  });
  return handle;
}
