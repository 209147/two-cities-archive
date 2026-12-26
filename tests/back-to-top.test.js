import test from "node:test";
import assert from "node:assert/strict";
import {shouldShowBackToTop,initBackToTop} from "../public/back-to-top.js";

test("return to top visibility requires a scrollable page and a meaningful scroll distance",()=>{
  assert.equal(shouldShowBackToTop(0,2000,700),false);
  assert.equal(shouldShowBackToTop(80,2000,700),false);
  assert.equal(shouldShowBackToTop(240,2000,700),true);
  assert.equal(shouldShowBackToTop(50,800,700),true);
  assert.equal(shouldShowBackToTop(80,700,700),false);
});
test("button tracks scroll, content resize, and reduced-motion preference",()=>{
  const handlers={},clicks=[];
  let observed;
  const body={},page={scrollHeight:2000};
  const doc={body,scrollingElement:page};
  let visible=false;const attrs={};
  const button={classList:{toggle(name,value){assert.equal(name,"is-visible");visible=value;}},setAttribute(name,value){attrs[name]=value;},addEventListener(type,fn){handlers[type]=fn;}};
  const win={scrollY:0,innerHeight:700,matchMedia:()=>({matches:false}),scrollTo:options=>clicks.push(options),addEventListener(type,fn){handlers[type]=fn;},ResizeObserver:class{constructor(fn){handlers.content=fn;}observe(target){observed=target;}}};
  initBackToTop(button,win,doc);
  assert.equal(observed,body);assert.equal(visible,false);assert.equal(button.tabIndex,-1);assert.equal(attrs["aria-hidden"],"true");
  win.scrollY=500;handlers.scroll();assert.equal(visible,true);assert.equal(button.tabIndex,0);assert.equal(attrs["aria-hidden"],"false");
  handlers.click();assert.deepEqual(clicks,[{top:0,behavior:"smooth"}]);
  win.matchMedia=()=>({matches:true});handlers.click();assert.equal(clicks[1].behavior,"instant");
  win.scrollY=0;handlers.scroll();assert.equal(visible,false);assert.equal(button.tabIndex,-1);assert.equal(attrs["aria-hidden"],"true");
  win.scrollY=100;page.scrollHeight=500;handlers.content();assert.equal(visible,false);assert.equal(button.tabIndex,-1);assert.equal(attrs["aria-hidden"],"true");
});
