import {test} from "node:test";
import assert from "node:assert/strict";
import {bindTextDraft,createTextDraftStore,draftKey} from "../public/text-drafts.js";
import {closeDialog} from "../public/modal-scroll.js";

function memory(){
  const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}
class FakeNode extends EventTarget {
  constructor(doc){super();this.ownerDocument=doc;this.children=[];}
  append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
  prepend(child){child.parent=this;this.children.unshift(child);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
  querySelector(selector){return selector===":scope > .text-draft-bar"?this.children.find(x=>x.className==="text-draft-bar"):null;}
  setAttribute(){}
}
function editor(store,key,initial,ask=()=>true){
  const doc={createElement:()=>new FakeNode(doc)},form=new FakeNode(doc),win=new EventTarget();
  let fields={...initial};
  const session=bindTextDraft({form,key,store,ask,win,read:()=>({...fields}),write:data=>fields={...data}});
  return {form,win,session,get:()=>fields,input(data){fields={...data};form.dispatchEvent(new Event("input"));},discard(){form.children[0].children[1].dispatchEvent(new Event("click"));}};
}
test("cancel saves immediately but keeps the draft row above the fields for the entire fade",async()=>{
  const store=createTextDraftStore(memory()),key=draftKey("characters");
  const e=editor(store,key,{name:""}),dialog=new EventTarget();
  Object.assign(dialog,{open:true,dataset:{},style:{setProperty(){},removeProperty(){}},
    ownerDocument:{defaultView:{matchMedia:()=>({matches:false}),setTimeout,clearTimeout}},
    getBoundingClientRect:()=>({left:46,top:55,width:1148,height:1025}),
    close(){this.open=false;this.dispatchEvent(new Event("close"));}});
  e.form.closest=selector=>selector==="dialog"?dialog:null;
  const fields=new FakeNode(e.form.ownerDocument),bar=e.form.children[0];
  e.form.append(fields);
  e.get().name="尚未觸發 input 的文字";
  e.session.close();
  const result=closeDialog(dialog);
  assert.equal(store.read(key).fields.name,"尚未觸發 input 的文字");
  assert.equal(dialog.dataset.dialogClosing,"true");
  assert.deepEqual(e.form.children,[bar,fields]);
  e.input({name:"不應再儲存"});e.win.dispatchEvent(new Event("pagehide"));
  assert.equal(store.read(key).fields.name,"尚未觸發 input 的文字");
  dialog.dispatchEvent(Object.assign(new Event("transitionend"),{propertyName:"opacity"}));
  assert.equal(await result,true);
  assert.deepEqual(e.form.children,[fields]);
});
test("a delayed close event cannot remove a new draft row or leave a duplicate after reopening",()=>{
  const store=createTextDraftStore(memory()),key=draftKey("events");
  const e=editor(store,key,{title:""}),dialog=new EventTarget();
  dialog.open=true;e.form.closest=()=>dialog;
  const old=e.form.children[0];
  e.session.complete();
  assert.equal(e.form.children[0],old);
  const fresh=bindTextDraft({form:e.form,key,win:e.win,store,read:e.get,write:()=>{}});
  const next=e.form.children[0];
  assert.notEqual(next,old);assert.equal(e.form.children.length,1);
  dialog.dispatchEvent(new Event("close"));
  assert.deepEqual(e.form.children,[next]);
  dialog.open=false;fresh.close();assert.equal(e.form.children.length,0);
});
test("drafts persist separately by archive and record; reopening restores text without publishing",()=>{
  const store=createTextDraftStore(memory()),a=draftKey("characters","one"),b=draftKey("characters","two"),c=draftKey("scenes",null);
  const e=editor(store,a,{name:"原名",bio:""});e.input({name:"原名",bio:"新的經歷"});
  assert.equal(store.read(a).fields.bio,"新的經歷");assert.equal(store.read(b),null);assert.equal(store.read(c),null);
  e.session.close();
  const reopened=editor(store,a,{name:"原名",bio:""});
  assert.equal(reopened.get().bio,"新的經歷");reopened.session.complete();assert.equal(store.read(a),null);
  reopened.win.dispatchEvent(new Event("pagehide"));assert.equal(store.read(a),null);
});
test("discard resets original text and does not recreate the draft on close",()=>{
  const store=createTextDraftStore(memory()),key=draftKey("events");
  const e=editor(store,key,{title:""});e.input({title:"草稿"});e.discard();
  assert.equal(e.get().title,"");assert.equal(store.read(key),null);e.session.close();assert.equal(store.read(key),null);
});
test("newer official text requires confirmation before old draft restoration",()=>{
  const store=createTextDraftStore(memory()),key=draftKey("factions","one");
  const e=editor(store,key,{name:"舊名"});e.input({name:"草稿名"});e.session.close();
  let asked=0;const fresh=editor(store,key,{name:"新正式名"},()=>{asked++;return false;});
  assert.equal(asked,1);assert.equal(fresh.get().name,"新正式名");assert.equal(store.read(key),null);
});
test("returning to original values clears draft; an unchanged second window cannot erase another draft",()=>{
  const store=createTextDraftStore(memory()),key=draftKey("map",["new","京川市"]);
  const a=editor(store,key,{intro:""}),b=editor(store,key,{intro:""});
  a.input({intro:"新介紹"});b.session.close();assert.equal(store.read(key).fields.intro,"新介紹");
  a.input({intro:""});assert.equal(store.read(key),null);
});
test("storage failures do not falsely report a saved draft",()=>{
  const store=createTextDraftStore({getItem:()=>null,setItem(){throw Error("quota")},removeItem(){throw Error("quota")}});
  const e=editor(store,draftKey("scenes"),{name:""});e.input({name:"照片場景"});
  assert.equal(e.session.flush(),false);assert.match(e.form.children[0].children[0].textContent,/未儲存/);
});

test("discard cannot re-save a partially restored form; only this record is cleared",()=>{
  const storage=memory(),store=createTextDraftStore(storage),key=draftKey("scenes","a"),other=draftKey("scenes","b");
  const initial={location:"京川市",affiliation:"盛方會",branches:"本館",description:"正式簡介"};
  const saved={location:"臨港市",affiliation:"新隸屬",branches:"分部",description:"草稿"};
  store.write(other,"{}",{name:"其他場景"});
  store.write(key,JSON.stringify(initial),saved);
  const doc={createElement:()=>new FakeNode(doc)},form=new FakeNode(doc),win=new EventTarget();
  let fields={...initial},writes=0;
  const write=store.write;
  store.write=(...args)=>{writes++;return write(...args);};
  const session=bindTextDraft({form,key,win,store,ask:()=>true,read:()=>({...fields}),write:(data,options)=>{
    fields.location=data.location;
    form.dispatchEvent(new Event("input"));
    fields.affiliation=data.affiliation;
    form.dispatchEvent(new Event("change"));
    fields={...data};
    if(options?.discard)win.dispatchEvent(new Event("pagehide"));
  }});
  assert.deepEqual(fields,saved);
  form.children[0].children[1].dispatchEvent(new Event("click"));
  assert.deepEqual(fields,initial);
  assert.equal(writes,0);
  assert.equal(storage.getItem(key),null);
  assert.equal(store.read(other).fields.name,"其他場景");
  assert.equal(form.children[0].children[1].hidden,true);
  form.dispatchEvent(new Event("change"));win.dispatchEvent(new Event("pagehide"));session.close();
  assert.equal(storage.getItem(key),null);
  const reopened=editor(store,key,initial);
  assert.deepEqual(reopened.get(),initial);
  reopened.input({...initial,description:"新稿"});
  assert.equal(store.read(key).fields.description,"新稿");
});

test("discard after restoring stale text uses the current official record, not the old draft base",()=>{
  const store=createTextDraftStore(memory()),key=draftKey("characters","one");
  const old=editor(store,key,{bio:"舊正式資料",name:"原名"});
  old.input({bio:"本機草稿",name:"別名"});old.session.close();
  const official={bio:"新正式資料",name:"新名"};
  const current=editor(store,key,official);
  assert.equal(current.get().bio,"本機草稿");
  current.discard();current.session.close();
  assert.deepEqual(current.get(),official);
  assert.equal(store.read(key),null);
});

test("cancelled discard does nothing and a failed deletion is not reported as successful",()=>{
  const storage=memory(),store=createTextDraftStore(storage),key=draftKey("industries","a");
  const e=editor(store,key,{name:"原名"},()=>false);
  e.input({name:"草稿名"});e.discard();
  assert.equal(e.get().name,"草稿名");assert.equal(store.read(key).fields.name,"草稿名");
  e.session.close();
  const retry=editor(store,key,{name:"原名"});
  const remove=storage.removeItem;storage.removeItem=()=>{};
  retry.discard();assert.equal(retry.get().name,"原名");
  assert.match(retry.form.children[0].children[0].textContent,/無法清除/);
  assert.equal(retry.form.children[0].children[1].hidden,false);
  storage.removeItem=remove;retry.discard();
  assert.equal(storage.getItem(key),null);
});

test("a removed photo is not re-added or saved as a new draft after discarding text",()=>{
  const store=createTextDraftStore(memory()),key=draftKey("scenes","a");
  const doc={createElement:()=>new FakeNode(doc)},form=new FakeNode(doc),win=new EventTarget();
  let description="原始說明",photos=[{id:"a",caption:"甲"},{id:"b",caption:"乙"}];
  const session=bindTextDraft({form,key,store,win,ask:()=>true,
    read:()=>({description,photoCaptions:JSON.stringify(photos)}),
    write:values=>{description=values.description;const saved=JSON.parse(values.photoCaptions);for(const photo of photos)photo.caption=saved.find(p=>p.id===photo.id).caption;}});
  photos.shift();photos[0].caption="新的說明";description="草稿";session.flush();
  form.children[0].children[1].dispatchEvent(new Event("click"));
  assert.deepEqual(photos,[{id:"b",caption:"乙"}]);assert.equal(description,"原始說明");
  session.close();assert.equal(store.read(key),null);
});

test("a partial restore must not remove the draft or report success",()=>{
  const store=createTextDraftStore(memory()),key=draftKey("scenes","a");
  const doc={createElement:()=>new FakeNode(doc)},form=new FakeNode(doc),win=new EventTarget();
  let fields={location:"京川市",affiliation:"原隸屬"};
  bindTextDraft({form,store,key,win,ask:()=>true,read:()=>({...fields}),write:v=>{fields.location=v.location;}});
  fields={location:"青陵市",affiliation:"新隸屬"};form.dispatchEvent(new Event("input"));
  form.children[0].children[1].dispatchEvent(new Event("click"));
  assert.equal(store.read(key).fields.affiliation,"新隸屬");
  assert.match(form.children[0].children[0].textContent,/未還原/);
  assert.equal(form.children[0].children[1].hidden,false);
});
