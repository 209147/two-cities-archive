// These menus remain in their editor/dialog, but never take up layout space.
export function floatingMenuPlacement({top,bottom,clipTop,clipBottom,contentHeight,maxHeight=250,gap=5}){
  const below=Math.max(0,clipBottom-bottom-gap),above=Math.max(0,top-clipTop-gap);
  const needed=Math.min(maxHeight,contentHeight);
  const upward=below<needed&&above>below;
  return {side:upward?"above":"below",height:Math.max(36,Math.min(maxHeight,upward?above:below))};
}
export function positionFloatingMenu(menu,anchor,maxHeight=250){
  if(menu.hidden||!anchor.getClientRects().length)return;
  const r=anchor.getBoundingClientRect(),parent=menu.offsetParent;
  if(!parent)return;
  const doc=anchor.ownerDocument,win=doc.defaultView,dialog=anchor.closest("dialog"),bounds=dialog?.getBoundingClientRect();
  const header=dialog?.querySelector(".dialog-header")?.getBoundingClientRect();
  const clipTop=Math.max(0,bounds?.top??0,header?.bottom??0),clipBottom=Math.min(win.innerHeight,bounds?.bottom??win.innerHeight);
  const options=menu.querySelector(".suggestion-options");
  const contentHeight=menu.scrollHeight+(options?Math.max(0,options.scrollHeight-options.clientHeight):0);
  const zoom=parent.currentCSSZoom||1;
  const placement=floatingMenuPlacement({top:r.top/zoom,bottom:r.bottom/zoom,clipTop:clipTop/zoom,clipBottom:clipBottom/zoom,contentHeight,maxHeight});
  const base=parent.getBoundingClientRect(),offset=base.top/zoom+parent.clientTop-parent.scrollTop;
  menu.dataset.side=placement.side;
  menu.style.setProperty("--floating-top",((placement.side==="above"?r.top/zoom-5:r.bottom/zoom+5)-offset)+"px");
  menu.style.setProperty("--floating-max-height",placement.height+"px");
}
