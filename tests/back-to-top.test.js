import test from "node:test";
import assert from "node:assert/strict";
import {shouldShowBackToTop,initBackToTop} from "../public/back-to-top.js";

test("return to top visibility requires a scrollable page and nonzero scroll",()=>{
  assert.equal(shouldShowBackToTop(0,2000,700),false);
  assert.equal(shouldShowBackToTop(80,2000,700),true);
  assert.equal(shouldShowBackToTop(80,700,700),false);
});
test("button tracks scroll, content resize, and reduced-motion preference",()=>{
  const handlers={},clicks=[];
  let observed;
  const body={},page={scrollHeight:2000};
  const doc={body,scrollingElement:page};
  const button={hidden:true,addEventListener(type,fn){handlers[type]=fn;}};
  const win={scrollY:0,innerHeight:700,matchMedia:()=>({matches:false}),scrollTo:options=>clicks.push(options),addEventListener(type,fn){handlers[type]=fn;},ResizeObserver:class{constructor(fn){handlers.content=fn;}observe(target){observed=target;}}};
  initBackToTop(button,win,doc);
  assert.equal(observed,body);assert.equal(button.hidden,true);
  win.scrollY=500;handlers.scroll();assert.equal(button.hidden,false);
  handlers.click();assert.deepEqual(clicks,[{top:0,behavior:"smooth"}]);
  win.matchMedia=()=>({matches:true});handlers.click();assert.equal(clicks[1].behavior,"instant");
  win.scrollY=0;handlers.scroll();assert.equal(button.hidden,true);
  win.scrollY=100;page.scrollHeight=500;handlers.content();assert.equal(button.hidden,true);
});
