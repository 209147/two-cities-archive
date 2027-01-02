import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {installPickerCursor} from "../public/picker-cursor.js";

function fixture(fine=true){
  const events=new Map(),frames=new Map();
  let focused=true,reset=false,flips=0,animation=0;
  const doc={documentElement:{
    setAttribute(key){assert.equal(key,"data-picker-reset");reset=true;flips++;},
    removeAttribute(key){assert.equal(key,"data-picker-reset");reset=false;}},
    hasFocus:()=>focused,
    addEventListener(type,listener,capture){assert.equal(capture,true);events.set(type,listener);}};
  const win={matchMedia:()=>({matches:fine}),addEventListener:(type,listener)=>events.set(type,listener),
    requestAnimationFrame(fn){frames.set(++animation,fn);return animation;},
    cancelAnimationFrame(id){frames.delete(id);}};
  installPickerCursor(doc,win);
  return {send(type,target){
    if(type==="focus"||type==="blur")focused=type==="focus";
    events.get(type)?.({target});
  },flush(){const run=[...frames.values()];frames.clear();run.forEach(fn=>fn());},count:()=>flips,reset:()=>reset};
}
const image={type:"file",accept:"image/jpeg,image/png,image/webp"};
test("image selection, cancellation and repeat selections refresh without pointer motion",()=>{
  const f=fixture();
  for(const [i,event] of ["change","cancel","change"].entries()){
    f.send("click",image);f.send(event,image);
    assert.equal(f.count(),i+1);
    assert.equal(f.reset(),true);
    f.flush();assert.equal(f.reset(),true);
    f.flush();assert.equal(f.reset(),false);
  }
});
test("picker focus fallback does not repeat a completed change",()=>{
  const f=fixture();
  f.send("focus");f.flush();assert.equal(f.count(),0);
  f.send("click",image);f.send("focus");f.send("change",image);f.flush();
  assert.equal(f.count(),1);
  f.send("click",image);f.send("focus");f.flush();assert.equal(f.count(),2);
  f.send("focus");f.flush();assert.equal(f.count(),2);
});
test("selection or cancellation before focus waits for the active window",()=>{
  for(const event of ["change","cancel"]){
    const f=fixture();
    f.send("click",image);f.send("blur");f.send(event,image);
    f.flush();assert.equal(f.count(),0);
    f.send("focus");assert.equal(f.count(),1);
    f.flush();f.flush();assert.equal(f.reset(),false);
  }
});
test("a new picker or pagehide cannot leave a stale cursor reset",()=>{
  const f=fixture();
  f.send("click",image);f.send("cancel",image);f.flush();
  f.send("click",image);assert.equal(f.reset(),false);
  f.send("change",image);f.flush();assert.equal(f.reset(),true);
  f.send("pagehide");assert.equal(f.reset(),false);
  f.flush();assert.equal(f.reset(),false);
});
test("audio and LRC file pickers also restore the custom cursor",()=>{
  const f=fixture();
  for(const field of [{type:"file",accept:"audio/mpeg"},{type:"file",accept:".lrc,text/plain"}]){
    f.send("click",field);f.send("change",field);f.flush();f.flush();
  }
  assert.equal(f.count(),2);
  const file={type:"file",accept:".lrc,text/plain"};
  f.send("click",file);f.send("blur");f.send("cancel",file);assert.equal(f.count(),2);
  f.send("focus");f.flush();f.flush();assert.equal(f.count(),3);assert.equal(f.reset(),false);
  for(const field of [{type:"text"},{}]){f.send("click",field);f.send("change",field);f.send("focus");f.flush();}
  assert.equal(f.count(),3);
  const touch=fixture(false);touch.send("click",image);touch.send("change",image);assert.equal(touch.count(),0);
});
test("all static file inputs and dynamically inserted image fields refresh the same compass",()=>{
  const read=path=>readFileSync(new URL("../public/"+path,import.meta.url),"utf8");
  const html=read("index.html"),css=read("styles.css"),fields=read("archive-pages.js");
  const f=fixture();
  for(const [,field] of html.matchAll(/<input ([^>]*type="file"[^>]*)>/g)){
    const accept=field.match(/accept="([^"]+)"/)[1];
    f.send("change",{type:"file",accept});f.flush();f.flush();
  }
  assert.equal(f.count(),7);
  for(const [,accept] of fields.matchAll(/input.type="file";input.accept="([^"]+)"/g)){
    f.send("change",{type:"file",accept});f.flush();f.flush();
  }
  assert.equal(f.count(),9);
  assert.match(css,/--archive-cursor:url\("\.\/cursor-graphite-active\.svg"\) 3 3/);
  assert.match(css,/:root\[data-picker-reset\]\{--archive-cursor-style:none\}/);
  assert.match(read("app.js"),/installPickerCursor\(\);/);
});

