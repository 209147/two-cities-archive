export function shouldShowBackToTop(scrollTop,scrollHeight,viewportHeight){
  return scrollTop>1&&scrollHeight>viewportHeight+1;
}

export function initBackToTop(button,win=window,doc=document){
  const update=()=>{
    const page=doc.scrollingElement||doc.documentElement;
    button.hidden=!shouldShowBackToTop(win.scrollY,page.scrollHeight,win.innerHeight);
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
