import test from "node:test";
import assert from "node:assert/strict";
import {createCardCarousel,swipePhotoStep} from "../public/card-carousel.js";

test("hover starts one 4-second timer, cycles in order, resets on exit",()=>{
  let tick,started=0,canceled=0;
  const frames=[];
  const c=createCardCarousel({count:3,display:i=>frames.push(i),schedule:(fn,ms)=>{assert.equal(ms,4000);started++;tick=fn;return 1;},cancel:id=>{assert.equal(id,1);canceled++;}});
  c.start();c.start();assert.equal(started,1);
  tick();tick();tick();tick();c.stop();
  assert.deepEqual(frames,[1,2,0,1,0]);assert.equal(canceled,1);
});
test("swipes wrap both ways; a disconnected card stops cycling; a single picture is static",()=>{
  let tick,active=true;
  const frames=[];
  const c=createCardCarousel({count:3,display:i=>frames.push(i),active:()=>active,schedule:fn=>{tick=fn;return 1;},cancel:()=>{}});
  c.step(-1);c.step(1);c.start();tick();active=false;tick();
  assert.deepEqual(frames,[2,0,1,0]);
  const single=createCardCarousel({count:1,display:()=>assert.fail("single photo changed"),schedule:()=>assert.fail("single photo timer")});
  single.start();single.step(1);single.stop();
});
test("horizontal swipe changes photo; vertical swipes and short taps do not",()=>{
  assert.equal(swipePhotoStep(-90,15),1);
  assert.equal(swipePhotoStep(90,-15),-1);
  assert.equal(swipePhotoStep(30,1),0);
  assert.equal(swipePhotoStep(40,100),0);
  assert.equal(swipePhotoStep(60,55),0);
});
