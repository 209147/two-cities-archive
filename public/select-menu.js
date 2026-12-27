// Keep the original select as the data source, while rendering a themed keyboard-accessible menu.
export function enhanceSelect(select){
  const doc=select.ownerDocument,wrap=doc.createElement("span"),trigger=doc.createElement("button"),value=doc.createElement("span"),arrow=doc.createElement("span"),menu=doc.createElement("div");
  const label=select.getAttribute("aria-label")||select.closest("label")?.firstChild?.textContent?.trim()||"選擇";
  wrap.className="archive-select";trigger.className="archive-select-trigger";trigger.type="button";
  value.className="archive-select-value";arrow.className="archive-select-arrow";arrow.setAttribute("aria-hidden","true");
  menu.className="archive-select-menu";menu.id=select.id+"-menu";menu.setAttribute("role","listbox");menu.setAttribute("aria-label",label);menu.hidden=true;
  trigger.setAttribute("aria-haspopup","listbox");trigger.setAttribute("aria-controls",menu.id);trigger.setAttribute("aria-expanded","false");trigger.append(value,arrow);
  select.before(wrap);wrap.append(select,trigger,menu);select.hidden=true;select.tabIndex=-1;select.setAttribute("aria-hidden","true");
  let items=[],active=-1;
  function sync(){
    const option=select.selectedOptions[0];value.textContent=option?.textContent||"";
    trigger.setAttribute("aria-label",label+"："+value.textContent);trigger.disabled=select.disabled;
    if(select.disabled)close(false);
  }
  function highlight(index){
    if(!items.length)return;
    active=(index+items.length)%items.length;
    items.forEach((item,i)=>item.classList.toggle("is-active",i===active));
    const item=items[active];trigger.setAttribute("aria-activedescendant",item.id);item.scrollIntoView({block:"nearest"});
  }
  function pick(option){
    close(false);select.value=option.value;sync();select.dispatchEvent(new Event("change",{bubbles:true}));trigger.focus({preventScroll:true});
  }
  function addOption(option,parent){
    if(option.disabled)return;
    const item=doc.createElement("button");item.type="button";item.className="archive-select-option";item.id=menu.id+"-option-"+items.length;item.tabIndex=-1;item.setAttribute("role","option");item.setAttribute("aria-selected",String(option.selected));item.textContent=option.textContent;
    item.addEventListener("pointermove",()=>highlight(items.indexOf(item)));
    item.addEventListener("pointerdown",e=>e.preventDefault());
    item.addEventListener("click",e=>{e.preventDefault();pick(option);});
    item.activate=()=>pick(option);items.push(item);parent.append(item);
  }
  function open(){
    if(select.disabled)return;
    items=[];menu.replaceChildren();
    for(const child of select.children){
      if(child.tagName==="OPTGROUP"){
        if(child.disabled)continue;const group=doc.createElement("div"),heading=doc.createElement("div");
        group.setAttribute("role","group");group.setAttribute("aria-label",child.label);heading.className="archive-select-group";heading.textContent=child.label;group.append(heading);
        for(const option of child.children)addOption(option,group);
        menu.append(group);
      }else if(child.tagName==="OPTION")addOption(child,menu);
    }
    if(!items.length)return;
    menu.hidden=false;trigger.setAttribute("aria-expanded","true");highlight(Math.max(0,items.findIndex(item=>item.getAttribute("aria-selected")==="true")));
  }
  function close(focus){
    menu.hidden=true;trigger.setAttribute("aria-expanded","false");trigger.removeAttribute("aria-activedescendant");active=-1;
    if(focus)trigger.focus({preventScroll:true});
  }
  trigger.addEventListener("click",e=>{e.preventDefault();if(menu.hidden)open();else close(false);});
  trigger.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&!menu.hidden){e.preventDefault();e.stopPropagation();close(true);return;}
    if(e.key==="Tab"){close(false);return;}
    if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){
      e.preventDefault();
      if(menu.hidden){open();if(e.key==="Home")highlight(0);if(e.key==="End")highlight(items.length-1);}
      else highlight(e.key==="Home"?0:e.key==="End"?items.length-1:active+(e.key==="ArrowDown"?1:-1));
      return;
    }
    if((e.key==="Enter"||e.key===" ")&&!menu.hidden){e.preventDefault();items[active]?.activate();}
  });
  doc.addEventListener("pointerdown",e=>{if(!menu.hidden&&!wrap.contains(e.target))close(false);});
  select.addEventListener("change",()=>{close(false);sync();});
  new MutationObserver(()=>{close(false);sync();}).observe(select,{childList:true,subtree:true,attributes:true});
  sync();
  return {sync,focus:()=>trigger.focus({preventScroll:true}),hasFocus:()=>doc.activeElement===trigger,close:()=>close(false),dismiss:()=>{if(menu.hidden||!wrap.getClientRects().length)return false;close(true);return true;}};
}
