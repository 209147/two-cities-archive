import {wrapPhotoIndex} from "./photo-viewer.js?v=20261226-photo-loop";

export function swipePhotoStep(dx,dy){
  return Math.abs(dx)>=36&&Math.abs(dx)>Math.abs(dy)*1.25?(dx<0?1:-1):0;
}

// A card has its own position and only starts a timer on mouse hover.
export function createCardCarousel({count,display,active=()=>true,schedule=setInterval,cancel=clearInterval,interval=4000}){
  let index=0,timer=null;
  function select(next){
    if(next===index)return;
    index=next;display(index);
  }
  function step(direction){if(count>1)select(wrapPhotoIndex(index,direction,count));}
  function stop(){
    if(timer!==null){cancel(timer);timer=null;}
    select(0);
  }
  function start(){
    if(count<2||timer!==null)return;
    timer=schedule(()=>{if(!active()){stop();return;}step(1);},interval);
  }
  return {step,start,stop};
}

export function installCardCarousel(card,portrait,photos,{prepareImage,win=window,doc=document}){
  if(photos.length<2)return;
  let overlay=null,revision=0,gesture=null,suppressClick=false;
  portrait.classList.add("card-carousel");
  const retire=(img,fade=false)=>{
    if(!img)return;
    if(fade)img.classList.remove("is-visible");
    win.setTimeout(()=>img.remove(),350);
  };
  const display=index=>{
    const token=++revision;
    if(index===0){retire(overlay,true);overlay=null;return;}
    const img=doc.createElement("img");
    img.className="card-carousel-image";img.alt="";img.setAttribute("aria-hidden","true");img.draggable=false;
    prepareImage(img,photos[index]);
    const loaded=()=>{
      if(token!==revision||!portrait.isConnected)return;
      const previous=overlay;overlay=img;
      portrait.append(img);
      // Commit the initial opacity before fading in the loaded photograph.
      img.getBoundingClientRect();img.classList.add("is-visible");
      retire(previous);
    };
    img.addEventListener("load",loaded,{once:true});
    img.src=photos[index].url;
  };
  const carousel=createCardCarousel({count:photos.length,display,active:()=>card.isConnected&&!card.closest("[hidden]")&&!doc.hidden&&!doc.querySelector("dialog[open]")});
  card.addEventListener("pointerenter",e=>{
    if(e.pointerType==="mouse"&&!win.matchMedia("(prefers-reduced-motion: reduce)").matches)carousel.start();
  });
  card.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse")carousel.stop();});
  card.addEventListener("pointerdown",()=>{suppressClick=false;});
  portrait.addEventListener("pointerdown",e=>{
    if(e.pointerType!=="touch"&&e.pointerType!=="pen")return;
    if(!e.isPrimary)return;
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY};
  });
  portrait.addEventListener("pointercancel",()=>{gesture=null;});
  portrait.addEventListener("pointerup",e=>{
    if(!gesture||gesture.id!==e.pointerId)return;
    const direction=swipePhotoStep(e.clientX-gesture.x,e.clientY-gesture.y);gesture=null;
    if(direction){suppressClick=true;carousel.step(direction);}
  });
  card.addEventListener("click",e=>{
    if(suppressClick&&e.detail>0){suppressClick=false;e.preventDefault();e.stopImmediatePropagation();return;}
    carousel.stop();
  },true);
}
