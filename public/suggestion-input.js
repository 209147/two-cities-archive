// Editable suggestions: the explicit arrow always opens the entire current list.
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
export function locationSuggestions(places){
  const available=(places||[]).filter(p=>p?.name),names=available.filter(p=>!p.city).map(p=>p.name);
  return [...names.flatMap(name=>[name,...available.filter(p=>p.city===name).map(p=>name+"・"+p.name)]),...available.filter(p=>p.city&&!names.includes(p.city)).map(p=>p.city+"・"+p.name)];
}
export function attachSuggestedInput(field,getValues,{label,mention=false}={}){
  const doc=field.ownerDocument,make=(tag,cls,text)=>{
    const el=doc.createElement(tag);el.className=cls;if(text!==undefined)el.textContent=text;return el;
  };
  const id=++sequence,control=make("div","suggestion-control"),row=make("div","suggestion-input"),menu=make("div","suggestion-menu"),toggle=make("button","suggestion-toggle","▾");
  const parent=field.parentElement;
  label=label||parent?.textContent.trim()||field.name;
  if(!field.id)field.id="suggestion-field-"+id;
  if(parent?.tagName==="LABEL"){
    const box=make("div","suggested-field");
    parent.before(box);box.append(parent,control);parent.htmlFor=field.id;
  }else field.before(control);
  field.removeAttribute("list");field.autocomplete="off";
  toggle.type="button";menu.id="suggestions-"+id;menu.hidden=true;
  menu.setAttribute("role","group");menu.setAttribute("aria-label",label+"選項");
  toggle.setAttribute("aria-label","顯示"+label+"選項");toggle.setAttribute("aria-controls",menu.id);toggle.setAttribute("aria-expanded","false");
  row.append(field,toggle);control.append(row,menu);
  let showAll=true;
  function close(){menu.hidden=true;toggle.setAttribute("aria-expanded","false");}
  function render(){
    if(field.disabled||field.readOnly){close();return;}
    const values=suggestionOptions(getValues(),field.value,showAll);
    menu.replaceChildren();
    for(const value of values){
      const option=make("button","suggestion-option",value);option.type="button";
      option.addEventListener("pointerdown",e=>e.preventDefault());
      option.addEventListener("click",()=>{
        field.value=value;close();field.focus({preventScroll:true});
        field.dispatchEvent(new Event("input",{bubbles:true}));
        field.dispatchEvent(new Event("change",{bubbles:true}));
        close();
      });
      menu.append(option);
    }
    if(!values.length)menu.append(make("p","suggestion-empty",showAll?"尚無既有選項，可自行輸入。":"找不到符合的選項，可自行輸入。"));
    menu.hidden=false;toggle.setAttribute("aria-expanded","true");
  }
  function open(all=true){
    for(const item of field.closest("dialog")?.querySelectorAll(".suggestion-control")||[])if(item!==control)controls.get(item)?.();
    showAll=all;render();
  }
  toggle.addEventListener("pointerdown",e=>e.preventDefault());
  toggle.addEventListener("click",()=>{if(menu.hidden)open(true);else close();});
  field.addEventListener("input",e=>{
    if(e.isComposing||doc.activeElement!==field||(mention&&field.value.includes("#"))){close();return;}
    open(false);
  });
  field.addEventListener("keydown",e=>{
    if(e.isComposing||e.defaultPrevented||(mention&&control.querySelector(".mention-menu:not([hidden])")))return;
    if(e.key==="ArrowDown"){e.preventDefault();if(menu.hidden)open(true);menu.querySelector("button")?.focus();}
  });
  control.addEventListener("keydown",e=>{
    if(e.defaultPrevented||menu.hidden||e.isComposing)return;
    if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close();field.focus({preventScroll:true});}
    else if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)&&menu.contains(doc.activeElement)){
      const options=[...menu.querySelectorAll("button")],index=options.indexOf(doc.activeElement);
      if(index<0)return;
      e.preventDefault();options[e.key==="Home"?0:e.key==="End"?options.length-1:(index+(e.key==="ArrowDown"?1:-1)+options.length)%options.length]?.focus();
    }
  });
  control.addEventListener("focusout",e=>{if(!control.contains(e.relatedTarget))close();});
  controls.set(control,close);
  const dialog=field.closest("dialog");
  if(dialog&&!dialogCleanup.has(dialog)){
    dialogCleanup.add(dialog);
    dialog.addEventListener("close",()=>{for(const item of dialog.querySelectorAll(".suggestion-control"))controls.get(item)?.();});
    dialog.addEventListener("pointerdown",e=>{for(const item of dialog.querySelectorAll(".suggestion-control"))if(!item.contains(e.target))controls.get(item)?.();},true);
  }
  // Refresh an already-open menu when asynchronous directory data arrives.
  return {close,refresh:()=>{if(!menu.hidden)render();}};
}
