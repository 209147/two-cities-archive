import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createCardCarousel,swipePhotoStep,installCardCarousel} from "../public/card-carousel.js";

test("hover starts a one-second first timer then cycles every 2 seconds and resets on exit",()=>{
  let tick,started=0,canceled=0;const delays=[];
  const frames=[];
  const c=createCardCarousel({count:3,display:i=>frames.push(i),schedule:(fn,ms)=>{delays.push(ms);started++;tick=fn;return 1;},cancel:id=>{assert.equal(id,1);canceled++;}});
  c.start();c.start();assert.equal(started,1);
  tick();tick();tick();tick();c.stop();
  assert.deepEqual(frames,[1,2,0,1,0]);assert.deepEqual(delays,[1000,2000]);assert.equal(canceled,2);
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
test("hover timer does not skip an image while it is still loading",()=>{
  let tick,ready=false;
  const frames=[];
  const c=createCardCarousel({count:3,display:i=>frames.push(i),canAdvance:()=>ready,schedule:fn=>{tick=fn;return 1;},cancel:()=>{}});
  c.start();tick();tick();assert.deepEqual(frames,[]);
  ready=true;tick();assert.deepEqual(frames,[1]);
  ready=false;tick();assert.deepEqual(frames,[1]);
  ready=true;tick();assert.deepEqual(frames,[1,2]);
  c.stop();assert.deepEqual(frames,[1,2,0]);
});

test("desktop hover works even with reduced animations and warms the next photo",async()=>{
  const handlers={},portraitHandlers={},created=[],shown=[];
  let tick,timers=0,clears=0;const delays=[];
  const card={isConnected:true,closest:()=>null,addEventListener:(name,fn)=>handlers[name]=fn};
  const portrait={isConnected:true,classList:{add(){}},addEventListener:(name,fn)=>portraitHandlers[name]=fn,append(img){shown.push(img);}};
  const doc={hidden:false,querySelector:()=>null,createElement(){
    const events={};
    const img={classList:{add(){},remove(){}},setAttribute(){},getBoundingClientRect(){},remove(){},addEventListener:(name,fn)=>events[name]=fn,set src(value){this.url=value;created.push(value);events.load();}};
    return img;
  }};
  const win={matchMedia:query=>({matches:query.includes("reduce")||query.includes("any-hover")}),setInterval(fn,ms){delays.push(ms);tick=fn;timers++;return 1;},clearInterval(){clears++;},setTimeout(fn){fn();}};
  installCardCarousel(card,portrait,[{url:"cover"},{url:"second",mime:"image/gif"}],{prepareImage(){},win,doc});
  handlers.pointerenter({pointerType:"mouse"});handlers.mouseenter();handlers.pointermove({pointerType:"mouse"});
  assert.equal(timers,1);assert.deepEqual(delays,[1000]);assert.deepEqual(created,["second"]);assert.equal(shown.length,0);
  tick();await Promise.resolve();assert.equal(shown[0].url,"second");assert.match(shown[0].className,/\bis-gif\b/);
  assert.deepEqual(delays,[1000,2000]);handlers.pointerleave({pointerType:"mouse"});assert.equal(clears,2);
  handlers.mouseenter();assert.equal(timers,3);assert.deepEqual(delays,[1000,2000,1000]);
  handlers.mouseleave();
});

// Transparent slide pixels must be painted on an opaque surface, never the previous photo.
test("transparent carousel slides have an opaque backing and GIFs share the normal fade",()=>{
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const slide=css.match(/\.card-carousel \.card-carousel-image\{([^}]+)\}/)?.[1];
  assert.match(slide,/background:radial-gradient\(ellipse at 50% 35%,#404040,#252525 70%\)/);
  assert.match(slide,/transition:opacity \.32s ease/);
  assert.doesNotMatch(css,/\.card-carousel \.card-carousel-image\.is-gif\s*\{/);
  assert.match(css,/\.card-carousel \.card-carousel-image\.is-visible\{opacity:1\}/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\.card-carousel \.card-carousel-image\{transition:none\}\}/);
});

test("character carousel skips GIF previews and never starts if only one regular photo remains",async()=>{
  const handlers={},loaded=[],shown=[];
  let tick;
  const card={isConnected:true,closest:()=>null,addEventListener:(name,fn)=>handlers[name]=fn};
  const portrait={isConnected:true,classList:{add(){}},addEventListener(){},append(img){shown.push(img.url);}};
  const doc={hidden:false,querySelector:()=>null,createElement(){
    const events={};
    return {classList:{add(){},remove(){}},setAttribute(){},getBoundingClientRect(){},remove(){},addEventListener:(name,fn)=>events[name]=fn,set src(value){this.url=value;loaded.push(value);events.load();}};
  }};
  const win={matchMedia:()=>({matches:true}),setInterval(fn){tick=fn;return 1;},clearInterval(){},setTimeout(fn){fn();}};
  const photos=[{url:"first",mime:"image/webp"},{url:"gif",mime:"image/gif"},{url:"second",mime:"image/webp"}];
  const options={prepareImage(){},excludeGif:true,win,doc};
  installCardCarousel(card,portrait,photos.slice(0,2),options);
  assert.deepEqual(handlers,{});
  installCardCarousel(card,portrait,photos,options);
  handlers.pointerenter({pointerType:"mouse"});tick();await Promise.resolve();
  assert.deepEqual(loaded,["second"]);assert.deepEqual(shown,["second"]);
  tick();assert.ok(!loaded.includes("gif"));
  const js=readFileSync(new URL("../public/app.js",import.meta.url),"utf8");
  assert.match(js,/installCardCarousel\(b,picture,photos,\{prepareImage:applyFrame,excludeGif:true\}\)/);
});

test("persona GIF slides inherit the regular fade while preserving the opaque persona background",()=>{
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const rule=css.match(/\.persona-portrait\.card-carousel \.card-carousel-image\{([^}]+)\}/)?.[1];
  assert.match(rule,/background:#1d1d1d;/);
  assert.match(rule,/object-fit:contain/);
  assert.doesNotMatch(rule,/transition\s*:/);
  assert.match(css,/transition:opacity \.32s ease/);
});
