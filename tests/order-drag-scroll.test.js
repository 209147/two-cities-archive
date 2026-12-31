import {test} from "node:test";
import assert from "node:assert/strict";
import {orderEdgeSpeed,orderScrollHost,orderScrollBounds,createOrderDragScroll,attachOrderTouchHandle} from "../public/order-drag-scroll.js";
test("drag speed increases near both edges and stops in the middle",()=>{
  assert.ok(orderEdgeSpeed(5,0,800)<orderEdgeSpeed(70,0,800));
  assert.equal(orderEdgeSpeed(400,0,800),0);
  assert.ok(orderEdgeSpeed(795,0,800)>orderEdgeSpeed(730,0,800));
  assert.equal(orderEdgeSpeed(0,0,0),0);
});
function fixture(dialog=false){
  const doc=new EventTarget(),win=new EventTarget(),page={scrollTop:300,scrollHeight:2400,clientHeight:800};
  const modal={scrollTop:220,scrollHeight:1200,clientHeight:600,parentElement:null,matches:()=>true,querySelector:()=>null,getBoundingClientRect:()=>({top:100,bottom:700,left:100,right:900})};
  Object.assign(doc,{scrollingElement:page,documentElement:page,body:{},querySelector:()=>({getBoundingClientRect:()=>({top:0,bottom:60,height:60})})});
  let id=0,frames=new Map(),time=0;
  Object.assign(win,{innerWidth:1000,innerHeight:800,getComputedStyle:()=>({overflowY:"visible"}),requestAnimationFrame:fn=>{frames.set(++id,fn);return id;},cancelAnimationFrame:i=>frames.delete(i)});
  const panel={ownerDocument:doc,parentElement:dialog?modal:doc.body,isConnected:true,querySelector:()=>null};
  const fire=(type,x=500,y=400)=>{const e=new Event(type);Object.assign(e,{clientX:x,clientY:y});doc.dispatchEvent(e);};
  const tick=()=>{const scheduled=[...frames.values()];frames.clear();time+=16.667;for(const f of scheduled)f(time);};
  return {doc,win,panel,page,modal,fire,tick,frames};
}
test("directory drag scrolls continuously, changes direction and stops on drop",()=>{
  const f=fixture(),seen=[];const controller=createOrderDragScroll(f.panel,{win:f.win,doc:f.doc,onScroll:(x,y)=>seen.push([x,y])});
  assert.equal(orderScrollHost(f.panel,f.win,f.doc),f.page);
  assert.equal(orderScrollBounds(f.panel,f.page,f.win,f.doc).top,60);
  controller.start();f.fire("dragover",500,795);f.tick();f.tick();
  assert.ok(f.page.scrollTop>300);const down=f.page.scrollTop;
  f.fire("dragover",500,65);f.tick();f.tick();assert.ok(f.page.scrollTop<down);
  assert.ok(seen.length>=4);f.fire("drop");const end=f.page.scrollTop;f.tick();assert.equal(f.page.scrollTop,end);assert.equal(f.frames.size,0);
  controller.start();f.fire("dragover",500,795);f.tick();f.fire("dragend");assert.equal(f.frames.size,0);
});
test("drag in a modal scrolls the modal, not the archive behind it",()=>{
  const f=fixture(true);const controller=createOrderDragScroll(f.panel,{win:f.win,doc:f.doc});
  assert.equal(orderScrollHost(f.panel,f.win,f.doc),f.modal);
  controller.start();f.fire("dragover",500,690);f.tick();assert.ok(f.modal.scrollTop>220);assert.equal(f.page.scrollTop,300);
  const previous=f.modal.scrollTop;f.fire("dragover",950,690);f.tick();assert.equal(f.modal.scrollTop,previous);controller.stop();assert.equal(f.frames.size,0);
});

test("touch drag autoscrolls through the same controller and stops on release",()=>{
  const f=fixture(),controller=createOrderDragScroll(f.panel,{win:f.win,doc:f.doc});
  controller.start();controller.update(500,795);f.tick();f.tick();assert.ok(f.page.scrollTop>300);
  controller.stop();const end=f.page.scrollTop;f.tick();assert.equal(f.page.scrollTop,end);assert.equal(f.frames.size,0);
});
function touchFixture(){
  const handle=new EventTarget(),events=[],captured=new Set();
  Object.assign(handle,{setAttribute(){},setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),releasePointerCapture:id=>captured.delete(id)});
  const card={ownerDocument:{createElement:()=>handle},append:h=>assert.equal(h,handle)};
  let allowed=true;
  attachOrderTouchHandle(card,{canStart:()=>allowed,onStart:()=>events.push("start"),onMove:(x,y)=>events.push(["move",x,y]),onDrop:(x,y)=>events.push(["drop",x,y]),onCancel:()=>events.push("cancel")});
  const fire=(type,x=10,y=10,id=1)=>{const e=new Event(type,{cancelable:true});Object.assign(e,{clientX:x,clientY:y,pointerId:id,isPrimary:id===1,button:0,pointerType:"touch"});handle.dispatchEvent(e);return e;};
  return {handle,events,captured,fire,disable:()=>allowed=false};
}
test("touch handle starts only after movement, captures the pointer and commits one drop",()=>{
  const f=touchFixture();
  assert.equal(f.handle.className,"order-touch-handle");
  assert.ok(f.fire("pointerdown").defaultPrevented);assert.ok(f.captured.has(1));
  f.fire("pointermove",12,11);assert.deepEqual(f.events,[]);
  f.fire("pointermove",12,60,2);assert.deepEqual(f.events,[]);
  f.fire("pointermove",12,60);assert.deepEqual(f.events,["start",["move",12,60]]);
  f.fire("pointerup",25,90);assert.deepEqual(f.events,["start",["move",12,60],["drop",25,90]]);
  assert.equal(f.captured.size,0);f.fire("lostpointercapture");assert.equal(f.events.length,3);
  assert.ok(f.fire("click").defaultPrevented);
});
test("touch tap, cancellation and disabled sorting do not move a card",()=>{
  const f=touchFixture();
  f.fire("pointerdown");f.fire("pointerup");assert.deepEqual(f.events,[]);
  f.fire("pointerdown");f.fire("pointermove",20,20);f.fire("pointercancel");assert.deepEqual(f.events,["start",["move",20,20],"cancel"]);
  f.fire("pointerdown");f.fire("pointermove",20,20);f.disable();f.fire("pointerup",40,40);
  assert.deepEqual(f.events,["start",["move",20,20],"cancel","start",["move",20,20],"cancel"]);assert.equal(f.captured.size,0);
});
