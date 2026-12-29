const EDGE_TOLERANCE=1;
export function scrollButtonVisibility(scrollTop,scrollHeight,viewportHeight){
  const distance=Math.max(0,scrollHeight-viewportHeight);
  if(distance<=EDGE_TOLERANCE)return {up:false,down:false};
  const position=Math.max(0,Math.min(distance,scrollTop));
  return {up:position>EDGE_TOLERANCE,down:distance-position>EDGE_TOLERANCE};
}

export function initScrollButtons(up,down,win=window,doc=document){
  const page=()=>doc.scrollingElement||doc.documentElement;
  const update=()=>{
    const {up:showUp,down:showDown}=scrollButtonVisibility(win.scrollY,page().scrollHeight,win.innerHeight);
    for(const [button,visible] of [[up,showUp],[down,showDown]]){
      if(!visible&&doc.activeElement===button)button.blur();
      button.classList.toggle("is-visible",visible);
      button.setAttribute("aria-hidden",String(!visible));
      button.tabIndex=visible?0:-1;
    }
  };
  const scroll=toBottom=>{
    const reduced=win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    win.scrollTo({top:toBottom?Math.max(0,page().scrollHeight-win.innerHeight):0,behavior:reduced?"instant":"smooth"});
  };
  up.addEventListener("click",()=>scroll(false));
  down.addEventListener("click",()=>scroll(true));
  win.addEventListener("scroll",update,{passive:true});
  win.addEventListener("resize",update);
  if(win.ResizeObserver)new win.ResizeObserver(update).observe(doc.body);
  update();
}
