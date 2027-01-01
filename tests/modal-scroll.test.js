import {test} from "node:test";
import assert from "node:assert/strict";
import {createModalScrollRouter,closeDialog,isDialogClosing} from "../public/modal-scroll.js";
function dialog(){return {open:false,scrollTop:0,clientHeight:500,showModal(){this.open=true;},contains(target){return target?.parent===this;}};}
function wheel(target,deltaY=100,extra={}){return {target,deltaY,deltaMode:0,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...extra};}
test("backdrop wheels scroll only the latest modal and restore the lower modal on close",()=>{
  const router=createModalScrollRouter(),a=dialog(),b=dialog(),page={};
  router.open(a);router.wheel(wheel(page));assert.equal(a.scrollTop,100);
  router.open(b);const e=wheel(a);router.wheel(e);assert.equal(e.defaultPrevented,true);assert.equal(b.scrollTop,100);assert.equal(a.scrollTop,100);
  router.wheel(wheel(b,3,{deltaMode:1}));assert.equal(b.scrollTop,148);
  b.open=false;router.wheel(wheel(page,1,{deltaMode:2}));assert.equal(a.scrollTop,600);
  a.open=false;const final=wheel(page);router.wheel(final);assert.equal(final.defaultPrevented,false);
});
test("nested scroll controls and zoom gestures retain their native behavior",()=>{
  const router=createModalScrollRouter(),a=dialog();router.open(a);
  for(const event of [wheel({parent:a}),wheel({},100,{ctrlKey:true}),wheel({},100,{metaKey:true}),wheel({},100,{defaultPrevented:true})]){
    router.wheel(event);assert.equal(a.scrollTop,0);
  }
});
test("photo backdrop wheel invokes pager without scrolling lower profile",()=>{
  const router=createModalScrollRouter(),a=dialog(),photo=dialog();let count=0;
  router.open(a);router.open(photo);
  const e=wheel({});router.wheel(e,{photoDialog:photo,photoWheel:event=>{count++;event.preventDefault();}});
  assert.equal(count,1);assert.equal(a.scrollTop,0);assert.equal(photo.scrollTop,0);assert.equal(e.defaultPrevented,true);
});

function animatedDialog(reduced=false){
  const listeners=new Map(),props=new Map(),timers=new Map();
  let sequence=0,closed=0;
  const win={matchMedia:()=>({matches:reduced}),setTimeout(fn){timers.set(++sequence,fn);return sequence;},clearTimeout(id){timers.delete(id);}};
  const d={open:true,dataset:{},ownerDocument:{defaultView:win},style:{setProperty:(k,v)=>props.set(k,v),removeProperty:k=>props.delete(k)},
    getBoundingClientRect:()=>({width:1100,height:910}),addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name),
    close(){closed++;this.open=false;},showModal(){this.open=true;},
    fire(event){listeners.get("transitionend")?.({target:this,propertyName:"opacity",pseudoElement:"",...event});}};
  return {d,props,timers,get closed(){return closed;}};
}
test("fade-out retains the original open layout and geometry until native close",async()=>{
  const f=animatedDialog();let after=0;
  const promise=closeDialog(f.d,()=>after++);
  assert.equal(f.d.open,true);assert.equal(f.closed,0);assert.equal(f.d.dataset.dialogClosing,"true");
  assert.equal(f.props.get("--dialog-close-width"),"1100px");assert.equal(f.props.get("--dialog-close-height"),"910px");
  assert.equal(isDialogClosing(f.d),true);assert.equal(closeDialog(f.d),promise);
  f.d.fire({propertyName:"height"});f.d.fire({pseudoElement:"::backdrop"});assert.equal(f.d.open,true);
  f.d.fire({});assert.equal(await promise,true);assert.equal(f.closed,1);assert.equal(after,1);assert.equal(f.d.open,false);
  assert.equal(f.props.size,0);assert.equal(f.d.dataset.dialogClosing,undefined);assert.equal(f.timers.size,0);
});
test("a reopened modal cancels an older close and reduced motion closes immediately",async()=>{
  const f=animatedDialog(),router=createModalScrollRouter(),promise=closeDialog(f.d);
  router.open(f.d);assert.equal(await promise,false);assert.equal(f.d.open,true);assert.equal(f.closed,0);assert.equal(f.timers.size,0);
  const instant=animatedDialog(true);assert.equal(await closeDialog(instant.d),true);assert.equal(instant.closed,1);
});

test("zoomed dialog freezes its actual logical size before fading out",async()=>{
  const f=animatedDialog();f.d.currentCSSZoom=1.25;
  const promise=closeDialog(f.d);assert.equal(f.props.get("--dialog-close-width"),"880px");assert.equal(f.props.get("--dialog-close-height"),"728px");
  f.d.fire({});assert.equal(await promise,true);
});
