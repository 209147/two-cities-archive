import {positionFloatingMenu} from "./floating-menu.js?v=20261228-search-regions";
// Editable suggestions: a complete selected value opens the whole list; a partial keyword filters it.
let sequence=0;
const dialogCleanup=new WeakSet(),controls=new WeakMap();
const searchable=value=>String(value??"").normalize("NFKC").toLocaleLowerCase().replace(/[\s・·．\.／/，、-]+/g,"");
export function suggestionOptions(values,query="",all=false){
  const unique=new Set();
  for(const raw of values||[]){
    const value=String(raw??"").trim();
    if(value)unique.add(value);
  }
  const q=searchable(query);
  return [...unique].filter(value=>all||searchable(value).includes(q));
}
export function showAllSuggestions(values,value){
  const query=searchable(value);return !query||(values||[]).some(option=>searchable(option)===query);
}
export function locationSuggestions(places){
  const available=(places||[]).filter(p=>p?.name),names=available.filter(p=>!p.city).map(p=>p.name);
  return [...names.flatMap(name=>[name,...available.filter(p=>p.city===name).map(p=>name+"・"+p.name)]),...available.filter(p=>p.city&&!names.includes(p.city)).map(p=>p.city+"・"+p.name)];
}
export function hasMultiValue(text,value,separator){
  const clean=v=>String(v).trim().replace(/^#/,"");
  const expected=clean(value),lines=String(text||"").split(/\r?\n/);
  if(lines.some(line=>clean(line)===expected))return true;
  return lines.some(line=>line.split(/[、，,；;]+/).some(part=>clean(part)===expected));
}
export function appendMultiValue(text,value,separator){
  if(hasMultiValue(text,value,separator))return String(text||"");
  const current=String(text||"").trimEnd().replace(separator==="\n"?/\r?\n+$/:/[、，,；;]+$/,"").trimEnd();
  return current?current+separator+value:value;
}
export function attachSuggestedInput(field,getValues,{label,mention=false,multipleSeparator=null,onMultiSelect=null}={}){
  const doc=field.ownerDocument,make=(tag,cls,text)=>{
    const el=doc.createElement(tag);el.className=cls;if(text!==undefined)el.textContent=text;return el;
  };
  const id=++sequence,control=make("div","suggestion-control"),row=make("div","suggestion-input"),menu=make("div","suggestion-menu"),toggle=make("button","suggestion-toggle","▾");
  const parent=field.parentElement;
  label=label||parent?.textContent.trim()||field.name;
  if(!field.id)field.id="suggestion-field-"+id;
  if(parent?.tagName==="LABEL"){
    const box=make("div","suggested-field"+(parent.classList.contains("block-label")?" block-label":""));
    parent.classList.remove("block-label");
    parent.before(box);box.append(parent,control);parent.htmlFor=field.id;
  }else field.before(control);
  field.removeAttribute("list");field.autocomplete="off";
  toggle.type="button";menu.id="suggestions-"+id;menu.hidden=true;
  menu.setAttribute("role","group");menu.setAttribute("aria-label",label+"選項");
  toggle.setAttribute("aria-label","顯示"+label+"選項");toggle.setAttribute("aria-controls",menu.id);toggle.setAttribute("aria-expanded","false");
  row.append(field,toggle);control.append(row,menu);
  const multi=multipleSeparator!==null;
  let queryInput=null,optionsList=menu;
  if(multi){
    row.classList.add("suggestion-multiple");menu.classList.add("suggestion-multi-menu");
    queryInput=make("input","suggestion-search");queryInput.type="search";queryInput.placeholder="搜尋"+label;queryInput.setAttribute("aria-label","搜尋"+label);queryInput.autocomplete="off";
    optionsList=make("div","suggestion-options");menu.append(queryInput,optionsList);
    queryInput.addEventListener("input",e=>{e.stopPropagation();if(!e.isComposing)render();});
    queryInput.addEventListener("compositionend",render);
    queryInput.addEventListener("keydown",e=>{if(e.key==="Enter")e.preventDefault();if(e.key==="ArrowDown"){e.preventDefault();optionsList.querySelector("button")?.focus();}});
  }
  let showAll=true,composing=false,selecting=false;
  function close(){menu.hidden=true;toggle.setAttribute("aria-expanded","false");}
  function render(){
    if(field.disabled||field.readOnly){close();return;}
    const values=suggestionOptions(getValues(),multi?queryInput.value:field.value,multi?!queryInput.value:showAll);
    optionsList.replaceChildren();
    for(const value of values){
      const option=make("button","suggestion-option",value);option.type="button";
      if(multi){
        const selected=hasMultiValue(field.value,value,multipleSeparator);
        option.setAttribute("aria-pressed",String(selected));
      }
      option.addEventListener("pointerdown",e=>e.preventDefault());
      option.addEventListener("click",()=>{
        if(multi){
          const next=appendMultiValue(field.value,onMultiSelect?"#"+value:value,multipleSeparator);
          if(field.maxLength>0&&next.length>field.maxLength)return;
          if(next!==field.value){
            if(!onMultiSelect||!onMultiSelect(value))field.value=next;
            field.dispatchEvent(new Event("input",{bubbles:true}));field.dispatchEvent(new Event("change",{bubbles:true}));
          }
          option.setAttribute("aria-pressed","true");return;
        }
        field.value=value;close();field.focus({preventScroll:true});
        selecting=true;
        field.dispatchEvent(new Event("input",{bubbles:true}));
        field.dispatchEvent(new Event("change",{bubbles:true}));
        selecting=false;close();
      });
      optionsList.append(option);
    }
    if(!values.length)optionsList.append(make("p","suggestion-empty",showAll?"尚無既有選項，可自行輸入。":"找不到符合的選項，可自行輸入。"));
    menu.hidden=false;toggle.setAttribute("aria-expanded","true");optionsList.scrollTop=0;positionFloatingMenu(menu,row,multi?280:210);
  }
  function open(all=true){
    for(const item of field.closest("dialog")?.querySelectorAll(".suggestion-control")||[])if(item!==control)controls.get(item)?.();
    if(multi&&menu.hidden)queryInput.value="";
    if(mention&&control.querySelector(".mention-menu:not([hidden])"))toggle.focus({preventScroll:true});
    showAll=all&&(multi||showAllSuggestions(getValues(),field.value));render();
  }
  toggle.addEventListener("pointerdown",e=>e.preventDefault());
  toggle.addEventListener("click",()=>{if(menu.hidden){if(!multi)field.focus({preventScroll:true});open(true);if(multi)queryInput.focus({preventScroll:true});}else{close();field.focus({preventScroll:true});}});
  function filterTypedValue(){
    if(multi||selecting||composing)return;
    if(mention&&field.value.includes("#")){close();return;}
    open(false);
  }
  field.addEventListener("compositionstart",()=>{composing=true;});
  field.addEventListener("compositionend",()=>{composing=false;if(doc.activeElement===field)filterTypedValue();});
  field.addEventListener("input",e=>{
    if(e.isComposing||doc.activeElement!==field)return;
    filterTypedValue();
  });
  field.addEventListener("keydown",e=>{
    if(e.isComposing||e.defaultPrevented||(mention&&control.querySelector(".mention-menu:not([hidden])")))return;
    if(e.key==="ArrowDown"&&(!multi||!menu.hidden)){e.preventDefault();if(menu.hidden)open(true);(queryInput||optionsList.querySelector("button"))?.focus();}
  });
  control.addEventListener("keydown",e=>{
    if(e.defaultPrevented||menu.hidden||e.isComposing)return;
    if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close();field.focus({preventScroll:true});}
    else if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)&&optionsList.contains(doc.activeElement)){
      const options=[...optionsList.querySelectorAll("button")],index=options.indexOf(doc.activeElement);
      if(index<0)return;
      e.preventDefault();options[e.key==="Home"?0:e.key==="End"?options.length-1:(index+(e.key==="ArrowDown"?1:-1)+options.length)%options.length]?.focus();
    }
  });
  control.addEventListener("focusout",e=>{if(!control.contains(e.relatedTarget))close();});
  controls.set(control,close);
  const dialog=field.closest("dialog");
  if(dialog&&!dialogCleanup.has(dialog)){
    dialogCleanup.add(dialog);
    const closeAll=()=>{for(const item of dialog.querySelectorAll(".suggestion-control"))controls.get(item)?.();};
    dialog.addEventListener("close",closeAll);
    dialog.addEventListener("scroll",closeAll);
    dialog.addEventListener("pointerdown",e=>{for(const item of dialog.querySelectorAll(".suggestion-control"))if(!item.contains(e.target))controls.get(item)?.();},true);
  }
  // Refresh an already-open menu when asynchronous directory data arrives.
  return {close,refresh:()=>{if(!menu.hidden)render();}};
}
