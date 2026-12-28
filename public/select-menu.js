import {suggestionOptions,mobileSuggestionMode} from "./suggestion-input.js?v=20261228-dropdown-placeholder";
import {positionFloatingMenu} from "./floating-menu.js?v=20261228-mobile-picker";
// Keep the original select as the data source, while rendering a themed keyboard-accessible menu.
export function enhanceSelect(select){
  const doc=select.ownerDocument,wrap=doc.createElement("span"),trigger=doc.createElement("button"),value=doc.createElement("span"),arrow=doc.createElement("span"),menu=doc.createElement("div");
  const label=select.getAttribute("aria-label")||select.closest("label")?.firstChild?.textContent?.trim()||"選擇";
  wrap.className="archive-select";trigger.className="archive-select-trigger";trigger.type="button";
  value.className="archive-select-value";arrow.className="archive-select-arrow";arrow.setAttribute("aria-hidden","true");
  menu.className="archive-select-menu";menu.id=select.id+"-menu";menu.setAttribute("role","listbox");menu.setAttribute("aria-label",label);menu.hidden=true;
  const query=doc.createElement("input"),options=doc.createElement("div");query.type="search";query.className="suggestion-search";query.placeholder="搜尋"+label;query.setAttribute("aria-label","搜尋"+label);options.className="suggestion-options";const searchRow=doc.createElement("div"),keyboard=doc.createElement("button");searchRow.className="archive-select-search-row";keyboard.type="button";keyboard.className="archive-select-keyboard";keyboard.textContent="⌨︎";keyboard.setAttribute("aria-label","開啟鍵盤，搜尋"+label);searchRow.append(query,keyboard);menu.append(searchRow,options);
  let mobileTyping=false;
  function lockKeyboard(){mobileTyping=false;if(mobileSuggestionMode(doc))query.inputMode="none";}
  lockKeyboard();query.addEventListener("blur",lockKeyboard);
  query.addEventListener("pointerdown",e=>{if(mobileSuggestionMode(doc)&&!mobileTyping)e.preventDefault();});
  keyboard.addEventListener("pointerdown",e=>e.preventDefault());
  keyboard.addEventListener("click",()=>{mobileTyping=true;query.inputMode="text";query.focus({preventScroll:true});});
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
    const item=items[active];query.setAttribute("aria-activedescendant",item.id);item.scrollIntoView({block:"nearest"});
  }
  function pick(option){
    close(false);select.value=option.value;sync();select.dispatchEvent(new Event("change",{bubbles:true}));trigger.focus({preventScroll:true});
  }
  function addOption(option,parent){
    if(option.disabled||!suggestionOptions([option.textContent],query.value).length)return;
    const item=doc.createElement("button");item.type="button";item.className="archive-select-option";item.id=menu.id+"-option-"+items.length;item.tabIndex=-1;item.setAttribute("role","option");item.setAttribute("aria-selected",String(option.selected));item.textContent=option.textContent;
    item.addEventListener("pointermove",()=>highlight(items.indexOf(item)));
    item.addEventListener("pointerdown",e=>e.preventDefault());
    item.addEventListener("click",e=>{e.preventDefault();pick(option);});
    item.activate=()=>pick(option);items.push(item);parent.append(item);
  }
  function render(){
    if(select.disabled)return;
    items=[];active=-1;options.replaceChildren();
    for(const child of select.children){
      if(child.tagName==="OPTGROUP"){
        if(child.disabled)continue;const group=doc.createElement("div"),heading=doc.createElement("div");
        group.setAttribute("role","group");group.setAttribute("aria-label",child.label);heading.className="archive-select-group";heading.textContent=child.label;group.append(heading);
        for(const option of child.children)addOption(option,group);
        if(group.childElementCount>1)options.append(group);
      }else if(child.tagName==="OPTION")addOption(child,options);
    }
    if(!items.length){const empty=doc.createElement("p");empty.className="suggestion-empty";empty.textContent="找不到符合的選項";options.append(empty);}
    options.scrollTop=0;menu.hidden=false;trigger.setAttribute("aria-expanded","true");positionFloatingMenu(menu,trigger,280);
    if(items.length)highlight(Math.max(0,items.findIndex(item=>item.getAttribute("aria-selected")==="true")));
    else query.removeAttribute("aria-activedescendant");
  }
  function open(){
    if(select.disabled)return;
    query.value="";render();if(mobileSuggestionMode(doc)){lockKeyboard();trigger.focus({preventScroll:true});}else query.focus({preventScroll:true});
  }
  query.addEventListener("input",e=>{if(!e.isComposing)render();});
  query.addEventListener("compositionend",render);
  query.addEventListener("keydown",e=>{
    if(e.isComposing)return;
    if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close(true);}
    else if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();highlight(active+(e.key==="ArrowDown"?1:-1));}
    else if(e.key==="Enter"){e.preventDefault();items[active]?.activate();}
    else if(e.key==="Tab")close(false);
  });
  function close(focus){
    menu.hidden=true;trigger.setAttribute("aria-expanded","false");query.removeAttribute("aria-activedescendant");active=-1;
    if(focus)trigger.focus({preventScroll:true});
  }
  trigger.addEventListener("pointerdown",e=>{if(!menu.hidden)e.preventDefault();});
  trigger.addEventListener("click",e=>{e.preventDefault();if(menu.hidden)open();else close(true);});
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
  wrap.addEventListener("focusout",e=>{if(!wrap.contains(e.relatedTarget))close(false);});
  select.closest("dialog")?.addEventListener("close",()=>close(false));
  select.closest("dialog")?.addEventListener("scroll",()=>close(false));
  doc.addEventListener("pointerdown",e=>{if(!menu.hidden&&!wrap.contains(e.target))close(false);});
  select.addEventListener("change",()=>{close(false);sync();});
  new MutationObserver(()=>{close(false);sync();}).observe(select,{childList:true,subtree:true,attributes:true});
  sync();
  return {sync,focus:()=>trigger.focus({preventScroll:true}),hasFocus:()=>doc.activeElement===trigger,close:()=>close(false),dismiss:()=>{if(menu.hidden||!wrap.getClientRects().length)return false;close(true);return true;}};
}
