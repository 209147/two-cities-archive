// Native card drag events drive the same scroll host as the directory, not the background of a dialog.
export function orderEdgeSpeed(y,top,bottom){
  const edge=Math.min(104,(bottom-top)/3);
  if(edge<=0||!Number.isFinite(y))return 0;
  if(y<top+edge)return -20*Math.min(1,Math.max(0,(top+edge-y)/edge));
  if(y>bottom-edge)return 20*Math.min(1,Math.max(0,(y-bottom+edge)/edge));
  return 0;
}
export function orderScrollHost(panel,win=panel.ownerDocument.defaultView,doc=panel.ownerDocument){
  for(let el=panel.parentElement;el&&el!==doc.body&&el!==doc.documentElement;el=el.parentElement){
    if(el.matches("dialog[open]")||(/auto|scroll|overlay/.test(win.getComputedStyle(el).overflowY)&&el.scrollHeight>el.clientHeight+1))return el;
  }
  return doc.scrollingElement||doc.documentElement;
}
export function orderScrollBounds(panel,host,win=panel.ownerDocument.defaultView,doc=panel.ownerDocument){
  const isPage=host===(doc.scrollingElement||doc.documentElement);
  const rect=isPage?{top:0,bottom:win.innerHeight,left:0,right:win.innerWidth}:host.getBoundingClientRect();
  let top=Math.max(0,rect.top),bottom=Math.min(win.innerHeight,rect.bottom);
  const header=isPage?doc.querySelector("#archiveShell .topbar"):host.querySelector(":scope > .dialog-header");
  for(const el of [header,panel.querySelector(".order-toolbar")]){
    if(!el)continue;
    const r=el.getBoundingClientRect();
    if(r.height>0&&r.top<=top+4&&r.bottom>top)top=Math.min(bottom,r.bottom);
  }
  return {top,bottom,left:Math.max(0,rect.left),right:Math.min(win.innerWidth,rect.right)};
}
export function createOrderDragScroll(panel,{win=panel.ownerDocument.defaultView,doc=panel.ownerDocument,onScroll=()=>{}}={}){
  let active=false,point=null,frame=0,last=0;
  const move=e=>{
    if(!active)return;
    point={x:e.clientX,y:e.clientY};
    if(!frame){last=0;frame=win.requestAnimationFrame(pulse);}
  };
  function pause(){point=null;if(frame)win.cancelAnimationFrame(frame);frame=0;last=0;}
  function leave(e){if((e.target===doc||e.target===doc.documentElement)&&!e.relatedTarget)pause();}
  function pulse(time){
    frame=0;
    if(!active||!panel.isConnected){stop();return;}
    if(!point)return;
    const host=orderScrollHost(panel,win,doc),bounds=orderScrollBounds(panel,host,win,doc);
    const dt=last?Math.min(32,Math.max(1,time-last))/16.667:1;last=time;
    if(point.x>=bounds.left&&point.x<=bounds.right&&point.y>=0&&point.y<=win.innerHeight){
      const speed=orderEdgeSpeed(point.y,bounds.top,bounds.bottom),old=host.scrollTop;
      if(speed){host.scrollTop=Math.max(0,Math.min(host.scrollHeight-host.clientHeight,old+speed*dt));if(host.scrollTop!==old)onScroll(point.x,point.y);}
    }
    if(active&&point)frame=win.requestAnimationFrame(pulse);
  }
  function stop(){
    pause();if(!active)return;active=false;
    doc.removeEventListener("dragover",move,true);doc.removeEventListener("dragend",stop,true);doc.removeEventListener("drop",stop,true);doc.removeEventListener("dragleave",leave,true);win.removeEventListener("blur",stop);
  }
  function start(){
    stop();active=true;
    doc.addEventListener("dragover",move,true);doc.addEventListener("dragend",stop,true);doc.addEventListener("drop",stop,true);doc.addEventListener("dragleave",leave,true);win.addEventListener("blur",stop);
  }
  return {start,stop};
}
