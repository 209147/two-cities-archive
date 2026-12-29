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
