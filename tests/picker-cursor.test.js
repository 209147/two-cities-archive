import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {installPickerCursor} from "../public/picker-cursor.js";

function fixture(fine=true){
  const events=new Map(),frames=[];
  let flips=0;
  const doc={documentElement:{toggleAttribute(key){assert.equal(key,"data-picker-returned");flips++;}},
    addEventListener(type,listener,capture){assert.equal(capture,true);events.set(type,listener);}};
  const win={matchMedia:()=>({matches:fine}),addEventListener:(type,listener)=>events.set(type,listener),
    requestAnimationFrame:fn=>frames.push(fn)};
  installPickerCursor(doc,win);
  return {send:(type,target)=>events.get(type)?.({target}),flush:()=>frames.splice(0).forEach(fn=>fn()),count:()=>flips};
}
const image={type:"file",accept:"image/jpeg,image/png,image/webp"};
test("image selection, cancellation and repeat selections refresh without pointer motion",()=>{
  const f=fixture();
  for(const [i,event] of ["change","cancel","change"].entries()){
    f.send("click",image);f.send(event,image);
    assert.equal(f.count(),i+1);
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
test("non-image inputs and touch-only devices leave the cursor unchanged",()=>{
  for(const f of [fixture(),fixture(false)]){
    for(const field of [{type:"file",accept:"audio/mpeg"},{type:"text"},{}]){
      f.send("click",field);f.send("change",field);f.send("focus");f.flush();
    }
    assert.equal(f.count(),0);
  }
  const touch=fixture(false);touch.send("click",image);touch.send("change",image);assert.equal(touch.count(),0);
});
test("all static image inputs and dynamically inserted image fields refresh the same compass",()=>{
  const read=path=>readFileSync(new URL("../public/"+path,import.meta.url),"utf8");
  const html=read("index.html"),css=read("styles.css"),fields=read("archive-pages.js");
  const f=fixture();
  for(const [,field] of html.matchAll(/<input ([^>]*type="file"[^>]*)>/g)){
    const accept=field.match(/accept="([^"]+)"/)[1];
    f.send("change",{type:"file",accept});
  }
  assert.equal(f.count(),6);
  for(const [,accept] of fields.matchAll(/input.type="file";input.accept="([^"]+)"/g)){
    f.send("change",{type:"file",accept});
  }
  assert.equal(f.count(),8);
  assert.match(css,/:root\[data-picker-returned\]\{--archive-cursor:url\("\.\/cursor-graphite-active\.svg\?picker=1"\) 3 3,url\("\.\/cursor-graphite-active\.svg"\) 3 3\}/);
  assert.match(read("app.js"),/installPickerCursor\(\);/);
});
