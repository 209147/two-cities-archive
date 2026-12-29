import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {scrollButtonVisibility,initScrollButtons} from "../public/back-to-top.js";

test("scroll arrows appear down at the top, both in the middle, and up at the bottom",()=>{
  assert.deepEqual(scrollButtonVisibility(0,2000,700),{up:false,down:true});
  assert.deepEqual(scrollButtonVisibility(20,2000,700),{up:true,down:true});
  assert.deepEqual(scrollButtonVisibility(650,2000,700),{up:true,down:true});
  assert.deepEqual(scrollButtonVisibility(1300,2000,700),{up:true,down:false});
  assert.deepEqual(scrollButtonVisibility(1299.5,2000,700),{up:true,down:false});
  assert.deepEqual(scrollButtonVisibility(0,700,700),{up:false,down:false});
  assert.deepEqual(scrollButtonVisibility(0,701,700),{up:false,down:false});
  assert.deepEqual(scrollButtonVisibility(-5,2000,700),{up:false,down:true});
  assert.deepEqual(scrollButtonVisibility(1400,2000,700),{up:true,down:false});
});
test("both buttons update after scrolling, resizing, and changing the content; use live page edges",()=>{
  const handlers={},clicks=[];
  let observed;
  const body={},page={scrollHeight:2000},doc={body,scrollingElement:page};
  const makeButton=()=>{const button={attrs:{},visible:false,tabIndex:-1,handlers:{},setAttribute(name,value){this.attrs[name]=value;},addEventListener(type,fn){this.handlers[type]=fn;},blur(){doc.activeElement=null;}};button.classList={toggle(name,value){assert.equal(name,"is-visible");button.visible=value;}};return button;};
  const up=makeButton(),down=makeButton();
  const win={scrollY:0,innerHeight:700,matchMedia:()=>({matches:false}),scrollTo:options=>clicks.push(options),addEventListener(type,fn){handlers[type]=fn;},ResizeObserver:class{constructor(fn){handlers.content=fn;}observe(target){observed=target;}}};
  const visibility=()=>[up,down].map(b=>[!b.visible,b.tabIndex,b.attrs["aria-hidden"]]);
  initScrollButtons(up,down,win,doc);
  assert.equal(observed,body);
  assert.deepEqual(visibility(),[[true,-1,"true"],[false,0,"false"]]);
  down.handlers.click();assert.deepEqual(clicks,[{top:1300,behavior:"smooth"}]);
  win.scrollY=500;handlers.scroll();assert.deepEqual(visibility(),[[false,0,"false"],[false,0,"false"]]);
  up.handlers.click();assert.deepEqual(clicks[1],{top:0,behavior:"smooth"});
  doc.activeElement=down;win.scrollY=1300;handlers.scroll();assert.equal(doc.activeElement,null);assert.deepEqual(visibility(),[[false,0,"false"],[true,-1,"true"]]);
  page.scrollHeight=2600;handlers.content();assert.deepEqual(visibility(),[[false,0,"false"],[false,0,"false"]]);
  win.matchMedia=()=>({matches:true});down.handlers.click();assert.deepEqual(clicks[2],{top:1900,behavior:"instant"});
  win.scrollY=0;win.innerHeight=2600;handlers.resize();assert.deepEqual(visibility(),[[true,-1,"true"],[true,-1,"true"]]);
});
test("scroll controls use accessible names without visible or hover explanation text",()=>{
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  for(const id of ["backToTop","backToBottom"]){
    const match=html.match(new RegExp('<button id="'+id+'"[^>]*>'));
    assert.ok(match);assert.match(match[0],/aria-label=/);assert.doesNotMatch(match[0],/\btitle=/);assert.doesNotMatch(match[0],/\shidden(?:\s|>)/);
  }
});

test("fade controls keep their layout while opacity and visibility transition",()=>{
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(css,/\.back-to-top\{[^}]*opacity:0;visibility:hidden;pointer-events:none;[^}]*transition:opacity \.28s ease,transform \.28s ease,visibility 0s linear \.28s/);
  assert.match(css,/\.back-to-top\.is-visible\{opacity:1;visibility:visible;pointer-events:auto;transform:translateX\(-50%\)/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\.back-to-top\{transition:none\}\}/);
});
