// Text-only local drafts, separate from published records and from photo uploads.
// No password, session token, or document is sent to the server by this module.
const PREFIX="world-archive:text-draft:v1:";
export const draftKey=(kind,recordId=null)=>PREFIX+JSON.stringify([kind,recordId]);
function browserStorage(){try{return globalThis.localStorage;}catch{return null;}}
export function createTextDraftStore(storage=browserStorage()){
  return {
    available:!!storage,
    read(key){
      try{
        if(!storage)return null;
        const raw=storage.getItem(key);if(raw===null)return null;
        const value=JSON.parse(raw);
        if(!value||typeof value.base!=="string"||typeof value.updatedAt!=="number"||
          !value.fields||typeof value.fields!=="object"||Array.isArray(value.fields)||
          !Object.values(value.fields).every(v=>typeof v==="string"))return null;
        return value;
      }catch{return null;}
    },
    write(key,base,fields){
      try{if(!storage)return false;storage.setItem(key,JSON.stringify({base,fields,updatedAt:Date.now()}));return true;}catch{return false;}
    },
    remove(key){
      try{if(!storage)return false;storage.removeItem(key);return storage.getItem(key)===null;}catch{return false;}
    }
  };
}
export function bindTextDraft({form,key,read,write,store=createTextDraftStore(),ask=message=>window.confirm(message),win=window}){
  const original={...read()};
  let base=JSON.stringify(original);
  let active=true,restoring=false,lastSaved=null;
  const doc=form.ownerDocument;
  // A rapid reopen can precede the native close event from the last session.
  form.querySelector?.(":scope > .text-draft-bar")?.remove();
  const bar=doc.createElement("div");bar.className="text-draft-bar";
  const message=doc.createElement("span");message.setAttribute("role","status");message.textContent=store.available===false?"此瀏覽器無法自動儲存草稿。":"文字草稿自動儲存於此裝置";
  const discard=doc.createElement("button");discard.type="button";discard.className="button button-outline";discard.textContent="捨棄文字草稿";discard.hidden=true;
  bar.append(message,discard);form.prepend(bar);
  function show(text,hasDraft=false){message.textContent=text;discard.hidden=!hasDraft;}
  const previous=store.read(key);
  // Never silently overwrite newer published text with an older local draft.
  if(previous&&JSON.stringify(previous.fields)!==base){
    const stale=previous.base!==base;
    if(!stale||ask("正式資料在上次草稿後曾更新，仍要恢復舊文字草稿嗎？取消則保留目前正式資料並捨棄舊草稿。")){
      const restored=Object.fromEntries(Object.entries(original).map(([k,v])=>[k,typeof previous.fields[k]==="string"?previous.fields[k]:v]));
      write(restored);lastSaved=JSON.stringify(restored);show("已恢復本機文字草稿（尚未正式儲存）",true);
    }else if(!store.remove(key))show("無法移除舊草稿，請確認瀏覽器儲存空間。",true);
  }else if(previous)store.remove(key);
  function flush(){
    if(!active||restoring)return true;
    const fields=read(),value=JSON.stringify(fields);
    if(value===base){
      if(lastSaved===null)return true;
      if(store.remove(key)){lastSaved=null;show("文字草稿自動儲存於此裝置");return true;}
      show("無法清除本機草稿。",true);return false;
    }
    if(value===lastSaved)return true;
    if(store.write(key,base,fields)){
      lastSaved=value;show("文字草稿已自動儲存（僅此裝置）",true);return true;
    }
    show("草稿未儲存：瀏覽器儲存空間不足或已停用。",true);return false;
  }
  function detach(){
    if(!active)return;
    active=false;form.removeEventListener("input",flush);form.removeEventListener("change",flush);
    win.removeEventListener("pagehide",flush);
    // Save/detach now but keep the row and its margin in the layout until
    // the dialog has finished fading. Removing it here shifts every field.
    const dialog=form.closest?.("dialog");
    if(dialog?.open)dialog.addEventListener("close",()=>bar.remove(),{once:true});
    else bar.remove();
  }
  function close(){flush();detach();}
  function complete(){detach();return store.remove(key);}
  discard.addEventListener("click",()=>{
    if(!active||restoring||!ask("確定捨棄文字草稿，恢復原本的文字？照片與排序會保留。"))return;
    // Rebuilding a branch, picker or caption can synchronously emit input
    // and change events. Do not save a partially restored form.
    restoring=true;
    try{
      write({...original},{discard:true});
      for(const input of form.querySelectorAll?.(".suggestion-chip-input")||[])input.value="";
      // A photo can have been removed since opening. Use the restored form
      // as the baseline so that closing it cannot re-create a discarded draft.
      const reset=read();
      if(Object.keys(original).some(name=>name!=="photoCaptions"&&original[name]!==reset[name])){
        show("部分欄位未還原，草稿尚未捨棄。",true);return;
      }
      base=JSON.stringify(reset);
      if(!store.remove(key)){show("文字已還原，但無法清除本機草稿，請再試一次。",true);return;}
      lastSaved=null;
      show("文字已還原，草稿已捨棄");
    }catch{
      show("無法完整還原文字，草稿尚未捨棄。",true);
    }finally{restoring=false;}
  });
  form.addEventListener("input",flush);form.addEventListener("change",flush);win.addEventListener("pagehide",flush);
  return {flush,close,complete};
}
