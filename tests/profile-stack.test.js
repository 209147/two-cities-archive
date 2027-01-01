import {test} from "node:test";
import assert from "node:assert/strict";
import {createProfileStack,captureProfileView,restoreProfileView} from "../public/profile-stack.js";

function fixture(){
  const doc={createElement:()=>element()};
  function element(){
    const listeners={},attrs={};
    return {
      ownerDocument:doc,children:[],scrollTop:0,
      append(...nodes){this.children.push(...nodes);},
      before(node){this.wrapper=node;},
      setAttribute(key,value){attrs[key]=value;},getAttribute:key=>attrs[key],
      addEventListener(key,fn){(listeners[key]??=new Set()).add(fn);},removeEventListener(key,fn){listeners[key]?.delete(fn);},
      emit(key){for(const fn of listeners[key]||[])fn();},click(){this.emit("click");},
      focus(){doc.activeElement=this;}
    };
  }
  const origin=element();origin.focus();
  function dialog(id){
    const d=element(),header=element(),title=element(),body=element(),close=element(),pane=element(),meta=element(),identity=element(),related=element(),branches=element();
    header.querySelector=key=>key==="h2"?title:null;
    Object.assign(d,{id,body,pane,meta,identity,related,branches,open:false,querySelector:key=>({".dialog-header":header,".dialog-body":body,".archive-display-text-content":pane,".profile-sidebar-meta":meta,".profile-sidebar-identity":identity,".event-profile .related-event-list":related,".industry-branch-list":branches,"[data-close]":close,h2:title}[key]||null),
      showModal(){assert.equal(this.open,false);this.open=true;},
      close(){this.open=false;this.emit("close");}
    });
    d.backButton=()=>title.wrapper.children[0].children[0];
    d.path=()=>title.wrapper.children[1].textContent;
    return d;
  }
  return {doc,origin,dialog};
}

test("A → B → C uses a single profile window, and Back restores both scroll positions and the prior content",t=>{
  globalThis.requestAnimationFrame=fn=>fn();
  t.after(()=>{delete globalThis.requestAnimationFrame;});
  const {dialog,doc,origin}=fixture(),d=dialog("character"),stack=createProfileStack();
  const open=key=>stack.open(d,()=>d.profile=key,{key,label:key});
  open("A");d.scrollTop=400;d.body.scrollTop=160;d.pane.scrollTop=250;d.meta.scrollTop=70;d.identity.scrollTop=12;d.related.scrollTop=140;d.branches.scrollTop=190;
  assert.equal(d.backButton().hidden,true);
  open("B");d.scrollTop=200;d.body.scrollTop=90;d.pane.scrollTop=100;d.meta.scrollTop=40;d.identity.scrollTop=0;d.related.scrollTop=20;d.branches.scrollTop=35;
  open("C");
  assert.deepEqual(stack.active(),[d]);
  assert.equal(d.profile,"C");assert.equal(d.path(),"A › B › C");
  assert.equal(d.scrollTop,0);assert.equal(doc.activeElement,d.backButton());
  d.backButton().click();
  assert.equal(d.profile,"B");assert.equal(d.scrollTop,200);assert.equal(d.body.scrollTop,90);
  assert.equal(stack.back(),true);
  assert.equal(d.profile,"A");assert.equal(d.scrollTop,400);assert.equal(d.body.scrollTop,160);assert.equal(d.pane.scrollTop,250);assert.equal(d.meta.scrollTop,70);assert.equal(d.identity.scrollTop,12);assert.equal(d.related.scrollTop,140);assert.equal(d.branches.scrollTop,190);
  assert.equal(stack.back(),false);assert.equal(d.backButton().hidden,true);
  assert.equal(stack.close(d),true);assert.deepEqual(stack.active(),[]);
  assert.equal(doc.activeElement,origin);
});

test("character and faction profiles share navigation and returning to the previous record restores its view state",t=>{
  globalThis.requestAnimationFrame=fn=>fn();
  t.after(()=>{delete globalThis.requestAnimationFrame;});
  const {dialog,origin,doc}=fixture(),person=dialog("character"),faction=dialog("faction");
  const stack=createProfileStack();
  let photo=0;
  const openPerson=()=>stack.open(person,saved=>{photo=saved??0;},{key:"person",label:"人物",capture:()=>photo});
  openPerson();photo=3;
  stack.open(faction,()=>{}, {key:"faction",label:"勢力"});
  assert.equal(person.open,false);assert.deepEqual(stack.active(),[faction]);
  openPerson();
  assert.equal(faction.open,false);assert.equal(person.open,true);assert.equal(photo,3);
  assert.equal(stack.back(),false);
  stack.open(faction,()=>{}, {key:"faction",label:"勢力"});
  faction.close();assert.deepEqual(stack.active(),[]);assert.equal(doc.activeElement,origin);
  assert.equal(stack.back(),false);
});

test("a protected in-flight profile cannot be replaced or left via Back until closing is permitted",t=>{
  globalThis.requestAnimationFrame=fn=>fn();
  t.after(()=>{delete globalThis.requestAnimationFrame;});
  const {dialog}=fixture(),a=dialog("A"),b=dialog("B"),c=dialog("C");let blocked=true;
  const stack=createProfileStack({canClose:d=>d!==b||!blocked});
  stack.open(a);stack.open(b);
  assert.equal(stack.open(c),false);assert.equal(stack.back(),false);assert.deepEqual(stack.active(),[b]);
  blocked=false;assert.equal(stack.open(c),true);assert.deepEqual(stack.active(),[c]);
  assert.equal(stack.back(),true);assert.deepEqual(stack.active(),[b]);
  assert.equal(stack.back(),true);assert.deepEqual(stack.active(),[a]);
});

test("a saved profile restores the selected chapter and independent panes after a redraw",()=>{
  const d=fixture().dialog("faction");
  d.open=true;d.body.scrollTop=328;d.pane.scrollTop=612;d.meta.scrollTop=41;
  const query=d.querySelector;
  let tab="經歷";
  d.querySelector=key=>key.includes("aria-selected")?{textContent:tab}:query(key);
  d.querySelectorAll=()=>["介紹","經歷"].map(textContent=>({
    textContent,getAttribute:()=>String(tab===textContent),
    click(){tab=textContent;d.body.scrollTop=d.pane.scrollTop=0;}
  }));
  const view=captureProfileView(d);
  tab="介紹";d.body.scrollTop=d.pane.scrollTop=d.meta.scrollTop=0;
  restoreProfileView(d,view);
  assert.equal(tab,"經歷");
  assert.deepEqual([d.body.scrollTop,d.pane.scrollTop,d.meta.scrollTop],[328,612,41]);
});
