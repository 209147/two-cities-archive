import {wrapPhotoIndex} from "./photo-viewer.js?v=20261226-photo-loop";

export function swipePhotoStep(dx,dy){
  return Math.abs(dx)>=36&&Math.abs(dx)>Math.abs(dy)*1.25?(dx<0?1:-1):0;
}

// A card has its own position and only starts a timer on mouse hover.
export function createCardCarousel({count,display,active=()=>true,canAdvance=()=>true,schedule=setInterval,cancel=clearInterval,interval=2000,firstDelay=1000}){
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
    const advance=()=>{if(!active()){stop();return;}if(canAdvance())step(1);};
    // A quicker first transition acknowledges hover; subsequent slides get time to read.
    timer=schedule(()=>{
      if(!active()){stop();return;}
      if(!canAdvance())return;
      cancel(timer);timer=schedule(advance,interval);
      step(1);
    },firstDelay);
  }
  return {step,start,stop};
}

export function installCardCarousel(card,portrait,photos,{prepareImage,excludeGif=false,win=window,doc=document}){
  if(excludeGif)photos=photos.filter(photo=>photo.mime!=="image/gif");
  if(photos.length<2)return;
  let overlay=null,revision=0,gesture=null,suppressClick=false,loading=false,hovering=false,prepared=null;
  portrait.classList.add("card-carousel");
  const retire=(img,fade=false)=>{
    if(!img)return;
    if(fade)img.classList.remove("is-visible");
    win.setTimeout(()=>img.remove(),350);
  };
  function prepare(index){
    if(index===0)return null;
    if(prepared?.index===index)return prepared;
    const img=doc.createElement("img");
    img.className="card-carousel-image"+(photos[index].mime==="image/gif"?" is-gif":"");img.alt="";img.setAttribute("aria-hidden","true");img.draggable=false;
    prepareImage(img,photos[index]);
    const ready=new Promise(resolve=>{
      img.addEventListener("load",()=>resolve(true),{once:true});
      img.addEventListener("error",()=>resolve(false),{once:true});
      img.src=photos[index].url;
    });
    prepared={index,img,ready};
    return prepared;
  }
  const display=index=>{
    const token=++revision;loading=false;
    if(index===0){retire(overlay,true);overlay=null;if(hovering)prepare(1);return;}
    const item=prepare(index);prepared=null;loading=true;
    item.ready.then(ok=>{
      if(token!==revision)return;
      loading=false;
      if(!portrait.isConnected||!ok)return;
      const previous=overlay;overlay=item.img;
      portrait.append(overlay);
      // Commit the initial opacity before fading in the loaded photograph.
      overlay.getBoundingClientRect();overlay.classList.add("is-visible");
      retire(previous);
      if(hovering)prepare(wrapPhotoIndex(index,1,photos.length));
    });
  };
  const carousel=createCardCarousel({count:photos.length,display,canAdvance:()=>!loading,schedule:(fn,ms)=>win.setInterval(fn,ms),cancel:id=>win.clearInterval(id),active:()=>card.isConnected&&!card.closest("[hidden]")&&!doc.hidden&&!doc.querySelector("dialog[open]")});
  function startHover(){
    if(!hovering){hovering=true;prepare(1);}
    carousel.start();
  }
  function stopHover(){hovering=false;carousel.stop();prepared=null;}
  // Reduced-motion changes only the fade, not an explicitly requested hover
  // slideshow. Mouse events also cover browsers that miss pointerenter.
  const onPointerHover=e=>{if(e.pointerType==="mouse")startHover();};
  const onMouseHover=()=>{if(win.matchMedia("(any-hover: hover)").matches)startHover();};
  card.addEventListener("pointerenter",onPointerHover);
  card.addEventListener("pointermove",onPointerHover);
  card.addEventListener("mouseenter",onMouseHover);
  card.addEventListener("mousemove",onMouseHover);
  card.addEventListener("pointerleave",e=>{if(e.pointerType==="mouse")stopHover();});
  card.addEventListener("mouseleave",stopHover);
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
    stopHover();
  },true);
}
