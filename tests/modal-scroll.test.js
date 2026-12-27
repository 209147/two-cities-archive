import {test} from "node:test";
import assert from "node:assert/strict";
import {createModalScrollRouter} from "../public/modal-scroll.js";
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
