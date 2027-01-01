import {positionFloatingMenu} from "./floating-menu.js?v=20270101-modal-125";
// Editable suggestions: a complete selected value opens the whole list; a partial keyword filters it.
let sequence=0;
const dialogCleanup=new WeakSet(),controls=new WeakMap();
const searchable=value=>String(value??"").normalize("NFKC").toLocaleLowerCase().replace(/[\s・·．•‧･∙⋅﹒\.／/，、-]+/g,"");
export function mobileSuggestionMode(doc){
  return !!doc.defaultView?.matchMedia?.("(max-width: 700px), (hover: none), (any-pointer: coarse)").matches;
}
export function normalizeLocationChoices(text,locations){
  const canonical=new Map(locations.map(value=>[searchable(value),value]));
  return String(text||"").split(/\r?\n/).flatMap(line=>{
    const value=line.trim();if(!value)return [];
    if(canonical.has(searchable(value)))return [canonical.get(searchable(value))];
    const parts=value.split(/[、，,；;]+/).map(part=>canonical.get(searchable(part)));
    return parts.length>1&&parts.every(Boolean)?parts:[value];
  }).join("\n");
}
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
// Keep delimiters and offsets so removing a chip preserves unrelated text and pinned mentions.
export function multiValueParts(text,separator){
  text=String(text||"");const parts=[],pattern=separator==="\n"?/\r?\n/g:/[、，,；;\r\n]+/g;
  let start=0;
  for(const match of [...text.matchAll(pattern),{index:text.length,0:""}]){
    const raw=text.slice(start,match.index),value=raw.trim();
    if(value)parts.push({value,start:start+raw.indexOf(value),end:start+raw.indexOf(value)+value.length});
    start=match.index+match[0].length;
  }
  return parts;
}
export function removeMultiValue(text,separator,index){
  const parts=multiValueParts(text,separator),part=parts[index];if(!part)return String(text||"");
  if(parts.length===1)return "";
  const start=index===parts.length-1?parts[index-1].end:part.start;
  const end=index===parts.length-1?String(text).length:parts[index+1].start;
  return String(text).slice(0,start)+String(text).slice(end);
}
export const SUGGESTION_PLACEHOLDER="自行輸入或選擇既有項目";
// Rebuilding the list must not send a multi-selection user back to the top.
export function captureSuggestionScroll(list,option=null){
  return {top:list.scrollTop,anchor:option?.textContent??null,offset:option?option.getBoundingClientRect().top-list.getBoundingClientRect().top:0};
}
export function restoreSuggestionScroll(list,position=null){
  list.scrollTop=position?.top??0;
  if(position?.anchor){
    const option=[...list.querySelectorAll(".suggestion-option")].find(item=>item.textContent===position.anchor);
    if(option)list.scrollTop+=(option.getBoundingClientRect().top-list.getBoundingClientRect().top-position.offset)/(list.currentCSSZoom||1);
  }
}
export function attachSuggestedInput(field,getValues,{label,mention=false,multipleSeparator=null,onMultiSelect=null}={}){
  const doc=field.ownerDocument,make=(tag,cls,text)=>{
    const el=doc.createElement(tag);el.className=cls;if(text!==undefined)el.textContent=text;return el;
  };
  const id=++sequence,control=make("div","suggestion-control"),row=make("div","suggestion-input"),menu=make("div","suggestion-menu"),toggle=make("button","suggestion-toggle","▾"),keyboard=make("button","suggestion-keyboard","⌨︎");
  const parent=field.parentElement;
  label=label||parent?.textContent.trim()||field.name;
  if(!field.id)field.id="suggestion-field-"+id;
  if(parent?.tagName==="LABEL"){
    const box=make("div","suggested-field"+(parent.classList.contains("block-label")?" block-label":""));
    parent.classList.remove("block-label");
    parent.before(box);box.append(parent,control);parent.htmlFor=field.id;
  }else field.before(control);
  field.removeAttribute("list");field.autocomplete="off";field.placeholder=SUGGESTION_PLACEHOLDER;
  toggle.type="button";menu.id="suggestions-"+id;menu.hidden=true;
  menu.setAttribute("role","group");menu.setAttribute("aria-label",label+"選項");
  toggle.setAttribute("aria-label","顯示"+label+"選項");toggle.setAttribute("aria-controls",menu.id);toggle.setAttribute("aria-expanded","false");
  keyboard.type="button";keyboard.setAttribute("aria-label","開啟鍵盤，搜尋或輸入"+label);keyboard.title="開啟鍵盤";
  row.append(field,keyboard,toggle);control.append(row,menu);
  const multi=multipleSeparator!==null;
  let queryInput=null,chipList=null,optionsList=menu;
  if(multi){
    row.classList.add("suggestion-multiple","suggestion-chip-field");
    chipList=make("div","suggestion-chips");queryInput=make("input","suggestion-chip-input");
    queryInput.type="text";queryInput.id="suggestion-query-"+id;queryInput.placeholder=SUGGESTION_PLACEHOLDER;queryInput.setAttribute("aria-label","搜尋或新增"+label);queryInput.autocomplete="off";
    field.hidden=true;field.tabIndex=-1;field.setAttribute("aria-hidden","true");
    if(parent?.tagName==="LABEL")parent.htmlFor=queryInput.id;
    chipList.append(queryInput);row.insertBefore(chipList,keyboard);
    queryInput.addEventListener("input",e=>{e.stopPropagation();if(!e.isComposing)open(false);});
    queryInput.addEventListener("compositionend",()=>open(false));
    queryInput.addEventListener("keydown",e=>{
      if(e.isComposing)return;
      if(e.key==="Enter"){e.preventDefault();commitTyped();focusAfterChoice();open(true);}
      else if(e.key==="ArrowDown"){e.preventDefault();if(menu.hidden)open(true);optionsList.querySelector("button")?.focus();}
    });
    field.addEventListener("input",syncChips);
    field.addEventListener("archive-value-change",syncChips);
    row.addEventListener("click",e=>{if(e.target===row||e.target===chipList||e.target.classList.contains("suggestion-chip-text")){if(mobileSuggestionMode(doc)){focusPicker();open(true);}else queryInput.focus({preventScroll:true});}});
  }
  const typingInput=queryInput||field;
  let mobileTyping=false;
  function lockKeyboard(){
    mobileTyping=false;
    if(mobileSuggestionMode(doc))typingInput.inputMode="none";
  }
  function focusPicker(){lockKeyboard();toggle.focus({preventScroll:true});}
  function focusAfterChoice(){if(mobileSuggestionMode(doc))focusPicker();else typingInput.focus({preventScroll:true});}
  if(mobileSuggestionMode(doc))lockKeyboard();
  typingInput.addEventListener("blur",lockKeyboard);
  typingInput.addEventListener("pointerdown",e=>{if(mobileSuggestionMode(doc)&&!mobileTyping)e.preventDefault();});
  typingInput.addEventListener("click",()=>{
    if(mobileSuggestionMode(doc)&&!mobileTyping){focusPicker();open(true);}
  });
  keyboard.addEventListener("pointerdown",e=>e.preventDefault());
  keyboard.addEventListener("click",()=>{
    if(field.disabled||field.readOnly)return;
    mobileTyping=true;typingInput.inputMode="text";typingInput.focus({preventScroll:true});open(true);
  });
  function emitChanged(){field.dispatchEvent(new Event("input",{bubbles:true}));field.dispatchEvent(new Event("change",{bubbles:true}));}
  function syncChips(){
    if(!multi)return;
    for(const chip of [...chipList.querySelectorAll(".suggestion-chip")])chip.remove();
    multiValueParts(field.value,multipleSeparator).forEach((part,index)=>{
      const chip=make("span","suggestion-chip"),remove=make("button","suggestion-chip-remove","×");
      chip.append(make("span","suggestion-chip-text",part.value),remove);remove.type="button";
      remove.setAttribute("aria-label","移除 "+part.value);
      remove.addEventListener("pointerdown",e=>e.preventDefault());
      remove.addEventListener("click",()=>{
        if(field.disabled||field.readOnly)return;
        const position=captureSuggestionScroll(optionsList);
        field.value=removeMultiValue(field.value,multipleSeparator,index);emitChanged();focusAfterChoice();if(!menu.hidden)render(position);
      });
      chipList.insertBefore(chip,queryInput);
    });
  }
  function addMulti(value,known=true){
    if(field.disabled||field.readOnly)return;
    const next=appendMultiValue(field.value,known&&onMultiSelect?"#"+value:value,multipleSeparator);
    if(field.maxLength>0&&next.length>field.maxLength)return;
    if(next!==field.value){
      if(!known||!onMultiSelect||!onMultiSelect(value))field.value=next;
      emitChanged();
    }
    queryInput.value="";syncChips();
  }
  function commitTyped(){
    const text=queryInput?.value.trim();if(!text)return;
    const exact=suggestionOptions(getValues(),"",true).find(v=>searchable(v)===searchable(text.replace(/^#/,"")));
    addMulti(exact||text,!!exact);
  }
  let showAll=true,composing=false,selecting=false;
  function close(){menu.hidden=true;toggle.setAttribute("aria-expanded","false");}
  function render(position=null){
    if(field.disabled||field.readOnly){close();return;}
    const values=suggestionOptions(getValues(),multi?queryInput.value.replace(/^#/,""):field.value,multi?!queryInput.value:showAll);
    optionsList.replaceChildren();
    for(const value of values){
      const option=make("button","suggestion-option",value);option.type="button";
      if(multi){
        const selected=hasMultiValue(field.value,value,multipleSeparator);
        option.setAttribute("aria-pressed",String(selected));
      }
      option.addEventListener("pointerdown",e=>e.preventDefault());
      option.addEventListener("click",()=>{
        if(multi){const position=captureSuggestionScroll(optionsList,option);addMulti(value);focusAfterChoice();render(position);return;}
        field.value=value;close();focusAfterChoice();
        selecting=true;
        field.dispatchEvent(new Event("input",{bubbles:true}));
        field.dispatchEvent(new Event("change",{bubbles:true}));
        selecting=false;close();
      });
      optionsList.append(option);
    }
    if(multi&&queryInput.value.trim()&&!values.some(v=>searchable(v)===searchable(queryInput.value.trim().replace(/^#/,"")))){
      const custom=make("button","suggestion-option suggestion-custom","新增「"+queryInput.value.trim()+"」");custom.type="button";
      custom.addEventListener("pointerdown",e=>e.preventDefault());custom.addEventListener("click",()=>{const position=captureSuggestionScroll(optionsList);commitTyped();focusAfterChoice();render(position);});optionsList.append(custom);
    }
    if(!optionsList.children.length)optionsList.append(make("p","suggestion-empty",showAll?"尚無既有選項，可自行輸入。":"找不到符合的選項，可自行輸入。"));
    menu.hidden=false;toggle.setAttribute("aria-expanded","true");positionFloatingMenu(menu,row,multi?280:210);restoreSuggestionScroll(optionsList,position);
  }
  function open(all=true){
    for(const item of field.closest("dialog")?.querySelectorAll(".suggestion-control")||[])if(item!==control)controls.get(item)?.();
    if(mention&&control.querySelector(".mention-menu:not([hidden])"))toggle.focus({preventScroll:true});
    showAll=all&&(multi||showAllSuggestions(getValues(),field.value));render();
  }
  toggle.addEventListener("pointerdown",e=>e.preventDefault());
  toggle.addEventListener("click",()=>{if(mobileSuggestionMode(doc)){focusPicker();if(menu.hidden)open(true);else close();}else if(menu.hidden){typingInput.focus({preventScroll:true});open(true);}else{close();typingInput.focus({preventScroll:true});}});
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
    if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close();focusAfterChoice();}
    else if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)&&optionsList.contains(doc.activeElement)){
      const options=[...optionsList.querySelectorAll("button")],index=options.indexOf(doc.activeElement);
      if(index<0)return;
      e.preventDefault();options[e.key==="Home"?0:e.key==="End"?options.length-1:(index+(e.key==="ArrowDown"?1:-1)+options.length)%options.length]?.focus();
    }
  });
  control.addEventListener("focusout",e=>{if(!control.contains(e.relatedTarget)){if(multi)commitTyped();close();}});
  if(multi)syncChips();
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
  return {close,refresh:()=>{if(!menu.hidden)render(captureSuggestionScroll(optionsList));}};
}
