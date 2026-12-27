import {test} from "node:test";
import assert from "node:assert/strict";
import {bindTextDraft,createTextDraftStore,draftKey} from "../public/text-drafts.js";

function memory(){
  const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
}
class FakeNode extends EventTarget {
  constructor(doc){super();this.ownerDocument=doc;this.children=[];}
  append(...children){for(const child of children){child.parent=this;this.children.push(child);}}
  prepend(child){child.parent=this;this.children.unshift(child);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
  setAttribute(){}
}
function editor(store,key,initial,ask=()=>true){
  const doc={createElement:()=>new FakeNode(doc)},form=new FakeNode(doc),win=new EventTarget();
  let fields={...initial};
  const session=bindTextDraft({form,key,store,ask,win,read:()=>({...fields}),write:data=>fields={...data}});
  return {form,win,session,get:()=>fields,input(data){fields={...data};form.dispatchEvent(new Event("input"));},discard(){form.children[0].children[1].dispatchEvent(new Event("click"));}};
}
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
