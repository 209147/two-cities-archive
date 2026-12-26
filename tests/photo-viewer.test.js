import test from "node:test";
import assert from "node:assert/strict";
import {wrapPhotoIndex,createWheelPager} from "../public/photo-viewer.js";

test("photo navigation wraps in both directions",()=>{
  assert.equal(wrapPhotoIndex(0,-1,3),2);
  assert.equal(wrapPhotoIndex(2,1,3),0);
  assert.equal(wrapPhotoIndex(1,1,3),2);
  assert.equal(wrapPhotoIndex(1,-1,3),0);
  assert.equal(wrapPhotoIndex(0,1,1),0);
  assert.equal(wrapPhotoIndex(0,-1,0),0);
});

test("wheel direction and cooldown; reset for new photo viewer",()=>{
  const steps=[];
  const wheel=createWheelPager(step=>steps.push(step));
  const event=(timeStamp,deltaY,deltaX=0,ctrlKey=false)=>{
    let prevented=false;
    wheel.handle({timeStamp,deltaY,deltaX,ctrlKey,preventDefault(){prevented=true;}});
    return prevented;
  };
  assert.equal(event(10,100),true);
  assert.equal(event(20,80),true);
  assert.equal(event(30,-100),true);
  assert.equal(event(240,-100),true);
  assert.equal(event(500,0,80),true);
  assert.equal(event(800,100,0,true),false);
  assert.equal(event(800,0),false);
  wheel.reset();
  assert.equal(event(510,-100),true);
  assert.deepEqual(steps,[1,-1,1,-1]);
});
