export function shouldShowBackToTop(scrollTop,scrollHeight,viewportHeight){
  const distance=scrollHeight-viewportHeight;
  return distance>1&&scrollTop>=Math.min(240,Math.max(2,distance/2));
}

export function initBackToTop(button,win=window,doc=document){
  const update=()=>{
    const page=doc.scrollingElement||doc.documentElement;
    const visible=shouldShowBackToTop(win.scrollY,page.scrollHeight,win.innerHeight);
    button.classList.toggle("is-visible",visible);
    button.setAttribute("aria-hidden",String(!visible));
    button.tabIndex=visible?0:-1;
  };
  button.addEventListener("click",()=>{
    const reduced=win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    win.scrollTo({top:0,behavior:reduced?"instant":"smooth"});
  });
  win.addEventListener("scroll",update,{passive:true});
  win.addEventListener("resize",update);
  if(win.ResizeObserver)new win.ResizeObserver(update).observe(doc.body);
  update();
}
