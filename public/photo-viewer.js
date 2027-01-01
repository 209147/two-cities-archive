// Build once per opened group so changing photos preserves keyboard focus.
export function mountPhotoThumbnails(container,photos,onSelect,{onHover,frame}={}){
  container.replaceChildren();container.hidden=photos.length<2;
  if(container.hidden)return;
  photos.forEach((photo,i)=>{
    const thumb=container.ownerDocument.createElement("button");
    thumb.type="button";thumb.className="scene-thumbnail";
    thumb.setAttribute("aria-label","查看第 "+(i+1)+" 張照片");
    const img=container.ownerDocument.createElement("img");
    img.src=photo.thumbnailUrl||photo.url;img.alt="";img.draggable=false;img.loading="lazy";
    frame?.(img,photo);
    thumb.append(img);
    if(onHover)thumb.addEventListener("pointerenter",()=>onHover(photo));
    thumb.addEventListener("click",()=>onSelect(i));container.append(thumb);
  });
}
export function selectPhotoThumbnail(container,index){
  [...container.children].forEach((thumb,i)=>thumb.setAttribute("aria-pressed",String(i===index)));
  const active=container.children[index];if(!active||!container.clientWidth)return;
  const bounds=container.getBoundingClientRect(),rect=active.getBoundingClientRect(),z=container.currentCSSZoom||1;
  if(rect.left<bounds.left)container.scrollLeft+=(rect.left-bounds.left)/z-3;
  else if(rect.right>bounds.right)container.scrollLeft+=(rect.right-bounds.right)/z+3;
}

// Wrap around the ends without changing the stored photo order.
export function wrapPhotoIndex(index,step,count){
  return count>0?((index+step)%count+count)%count:0;
}

// A short cooldown prevents one trackpad/wheel gesture from racing through photos.
export function createWheelPager(onStep,interval=220){
  let last=-Infinity;
  return {
    reset(){last=-Infinity;},
    handle(event){
      if(event.ctrlKey||event.metaKey)return;
      const delta=Math.abs(event.deltaY)>=Math.abs(event.deltaX)?event.deltaY:event.deltaX;
      if(!delta)return;
      event.preventDefault();
      if(event.timeStamp-last<interval)return;
      last=event.timeStamp;
      onStep(delta>0?1:-1);
    }
  };
}

// A contained photo should fill the stage vertically, even in a tall window.
// The stage follows the image's own aspect ratio as soon as its dimensions are known.
export function fitPhotoStage(image){
  const stage=image.parentElement;
  const update=()=>{
    if(image.naturalWidth&&image.naturalHeight){
      stage.style.setProperty("--photo-height-ratio",String(image.naturalHeight/image.naturalWidth));
    }else stage.style.removeProperty("--photo-height-ratio");
  };
  image.addEventListener("load",update);
  image.addEventListener("error",()=>stage.style.removeProperty("--photo-height-ratio"));
  if(image.complete)update();
}

// Only create a download link on activation. The browser handles the server's
// attachment filename without exposing a URL when the button is hovered.
export function downloadPhoto(url,doc=document){
  if(!url)return;
  const link=doc.createElement("a");
  link.href=url;link.download="";link.click();
}

export function swipePhotoStep(dx,dy){
  return Math.abs(dx)>=36&&Math.abs(dx)>Math.abs(dy)*1.25?(dx<0?1:-1):0;
}

export function photoEdge(x,left,width){
  if(width<=0||x<left||x>left+width)return "";
  const fraction=(x-left)/width;
  return fraction<=.2?"prev":fraction>=.8?"next":"";
}

// Teach the touch controls once per page, not on every album or photo.
let touchHintShown=false;
export function installPhotoNavigation(image,step){
  const stage=image.parentElement,dialog=stage.closest("dialog");
  const [prev,next]=stage.querySelectorAll(".photo-nav");
  let enabled=false,gesture=null,timer=null;
  fitPhotoStage(image);

  function show(side=""){
    clearTimeout(timer);
    stage.dataset.arrows=side;
    if(side==="both")timer=setTimeout(()=>show(),3000);
  }
  function reset(){
    gesture=null;enabled=false;show();
  }
  function setCount(count){
    prev.hidden=next.hidden=count<2;
    if(count<2){reset();return;}
    if(enabled)return;
    enabled=true;
    if(!touchHintShown&&matchMedia("(hover: none) and (pointer: coarse)").matches){
      touchHintShown=true;
      show("both");
    }
  }

  stage.addEventListener("pointermove",event=>{
    if(dialog.dataset?.dialogClosing||!enabled||event.pointerType!=="mouse")return;
    const rect=image.getBoundingClientRect();
    const side=event.target===prev?"prev":event.target===next?"next":
      event.clientY>=rect.top&&event.clientY<=rect.bottom?photoEdge(event.clientX,rect.left,rect.width):"";
    if(stage.dataset.arrows!==side)show(side);
  });
  stage.addEventListener("pointerleave",event=>{
    if(event.pointerType==="mouse")show();
  });
  stage.addEventListener("pointerdown",event=>{
    if(dialog.dataset?.dialogClosing||!enabled||event.pointerType==="mouse")return;
    if(!event.isPrimary){gesture=null;return;}
    if(event.target===image)gesture={id:event.pointerId,x:event.clientX,y:event.clientY};
    else if(event.target===prev||event.target===next)show("both");
  });
  stage.addEventListener("pointercancel",()=>{gesture=null;});
  stage.addEventListener("pointerup",event=>{
    if(dialog.dataset?.dialogClosing||!gesture||gesture.id!==event.pointerId)return;
    const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
    gesture=null;
    const direction=swipePhotoStep(dx,dy);
    if(direction){show();step(direction);}
    else if(Math.hypot(dx,dy)<=12)show(stage.dataset.arrows==="both"?"":"both");
  });
  for(const [button,direction] of [[prev,-1],[next,1]]){
    button.addEventListener("click",()=>{
      if(dialog.dataset?.dialogClosing||!enabled)return;
      if(stage.dataset.arrows==="both")show("both");
      step(direction);
    });
  }
  dialog.addEventListener("keydown",event=>{
    if(dialog.dataset?.dialogClosing||!enabled||event.target?.closest?.("#musicPlayer")||!["ArrowLeft","ArrowRight"].includes(event.key))return;
    event.preventDefault();
    step(event.key==="ArrowLeft"?-1:1);
  });
  dialog.addEventListener("close",()=>{if(!dialog.open)reset();});
  return {setCount,reset};
}
