// Independent map zoom: the document retains its normal reading scale.
export const defaultMapZoom=()=>({scale:1,x:0,y:0});
export function constrainMapZoom(view,width,height){
  const scale=Math.max(1,Math.min(5,view.scale));
  return {scale,x:Math.min(0,Math.max(width*(1-scale),view.x)),y:Math.min(0,Math.max(height*(1-scale),view.y))};
}
export function zoomAt(view,scale,from,to,width,height){
  const next=Math.max(1,Math.min(5,scale)),ratio=next/view.scale;
  return constrainMapZoom({scale:next,x:to.x-(from.x-view.x)*ratio,y:to.y-(from.y-view.y)*ratio},width,height);
}
export function installMapZoom(frame,scene,{initial=defaultMapZoom(),onChange=()=>{}}={}){
  let view=initial,pinch=null,drag=null,gesture=false;
  const point=t=>{const r=frame.getBoundingClientRect();return {x:t.clientX-r.left,y:t.clientY-r.top};};
  const pair=touches=>{const a=point(touches[0]),b=point(touches[1]);return {center:{x:(a.x+b.x)/2,y:(a.y+b.y)/2},distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};};
  function apply(next){
    view=constrainMapZoom(next,frame.clientWidth,frame.clientHeight);
    scene.style.transform=view.scale===1?"none":`translate(${view.x}px,${view.y}px) scale(${view.scale})`;
    frame.classList.toggle("map-is-zoomed",view.scale>1);
    onChange(view);
  }
  function start(event){
    if(event.touches.length>=2){
      event.preventDefault();gesture=true;drag=null;pinch={...pair(event.touches),view};
    }else if(event.touches.length===1){
      gesture=false;pinch=null;drag={point:point(event.touches[0]),view};
    }
  }
  function move(event){
    if(event.touches.length>=2){
      event.preventDefault();gesture=true;
      if(!pinch)pinch={...pair(event.touches),view};
      const next=pair(event.touches);
      apply(zoomAt(pinch.view,pinch.view.scale*next.distance/pinch.distance,pinch.center,next.center,frame.clientWidth,frame.clientHeight));
    }else if(event.touches.length===1&&view.scale>1&&drag){
      const p=point(event.touches[0]),dx=p.x-drag.point.x,dy=p.y-drag.point.y;
      if(Math.hypot(dx,dy)>5)gesture=true;
      if(gesture){event.preventDefault();apply({...drag.view,x:drag.view.x+dx,y:drag.view.y+dy});}
    }
  }
  function end(event){
    if(gesture&&event.cancelable)event.preventDefault();
    if(event.touches.length===1){pinch=null;drag={point:point(event.touches[0]),view};}
    else if(!event.touches.length){pinch=null;drag=null;}
  }
  frame.addEventListener("touchstart",start,{passive:false});
  frame.addEventListener("touchmove",move,{passive:false});
  frame.addEventListener("touchend",end,{passive:false});
  frame.addEventListener("touchcancel",end,{passive:false});
  // A pinch or pan must never accidentally activate a district.
  frame.addEventListener("click",e=>{if(gesture&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation();gesture=false;}},true);
  // Preserve the map crop and constrain the initial pan.
  apply(view);
}
