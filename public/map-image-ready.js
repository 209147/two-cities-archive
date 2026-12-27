// A cached image and a slow network request follow the same reveal sequence.
export function waitForMapArtwork(image,src,{onReady,onError}){
  let settled=false;
  const ready=()=>{
    if(settled)return;
    settled=true;
    if(typeof image.decode==="function"){
      image.decode().then(onReady,()=>image.naturalWidth?onReady():onError());
    }else onReady();
  };
  const failed=()=>{if(settled)return;settled=true;onError();};
  image.addEventListener("load",ready,{once:true});
  image.addEventListener("error",failed,{once:true});
  image.src=src;
  if(image.complete){if(image.naturalWidth>0)ready();else failed();}
}
