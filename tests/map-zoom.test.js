import {test} from "node:test";
import assert from "node:assert/strict";
import {defaultMapZoom,constrainMapZoom,zoomAt} from "../public/map-zoom.js";
test("pinch keeps map point beneath fingers and constrains pan to artwork",()=>{
  const start=defaultMapZoom(),center={x:100,y:80};
  assert.deepEqual(zoomAt(start,2,center,center,300,200),{scale:2,x:-100,y:-80});
  assert.deepEqual(zoomAt(start,2,center,{x:120,y:90},300,200),{scale:2,x:-80,y:-70});
  assert.deepEqual(constrainMapZoom({scale:2,x:100,y:-500},300,200),{scale:2,x:0,y:-200});
});
test("map zoom returns to original size without altering document scale",()=>{
  assert.deepEqual(constrainMapZoom({scale:0.5,x:-120,y:-90},300,200),defaultMapZoom());
  assert.equal(zoomAt(defaultMapZoom(),10,{x:20,y:20},{x:20,y:20},300,200).scale,5);
  assert.deepEqual(defaultMapZoom(),{scale:1,x:0,y:0});
});
test("touch pinch and pan suppress accidental hotspot activation but permit a subsequent tap",async()=>{
  const {installMapZoom}=await import("../public/map-zoom.js");
  const listeners={},scene={style:{}},frame={clientWidth:300,clientHeight:200,classList:{toggle(){}},getBoundingClientRect:()=>({left:0,top:0}),addEventListener(type,fn){listeners[type]=fn;}};
  let view;installMapZoom(frame,scene,{onChange:v=>{view=v;}});
  const t=(clientX,clientY)=>({clientX,clientY});
  const event=(touches=[])=>({touches,cancelable:true,preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;}});
  listeners.touchstart(event([t(75,100),t(125,100)]));
  listeners.touchmove(event([t(50,100),t(150,100)]));
  assert.equal(view.scale,2);
  listeners.touchend(event());
  const ghost={...event(),detail:1};listeners.click(ghost);assert.equal(ghost.stopped,true);
  listeners.touchstart(event([t(75,100)]));
  const slight=event([t(77,100)]);listeners.touchmove(slight);assert.equal(slight.prevented,undefined);
  listeners.touchend(event());const tap={...event(),detail:1};listeners.click(tap);assert.equal(tap.stopped,undefined);
  assert.equal(scene.style.transform,"translate(-100px,-100px) scale(2)");
});
