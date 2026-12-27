import {test} from "node:test";
import assert from "node:assert/strict";
import {waitForMapArtwork} from "../public/map-image-ready.js";
function image(props={}){
  const handlers={};
  return {complete:false,naturalWidth:0,addEventListener(type,fn){handlers[type]=fn;},handlers,...props};
}
test("map labels remain hidden until the image loads and decodes",async()=>{
  let decode;const img=image({decode:()=>new Promise(resolve=>{decode=resolve;})});const calls=[];
  waitForMapArtwork(img,"map.webp",{onReady:()=>calls.push("ready"),onError:()=>calls.push("error")});
  assert.equal(img.src,"map.webp");assert.deepEqual(calls,[]);
  img.naturalWidth=1672;img.handlers.load();assert.deepEqual(calls,[]);
  decode();await Promise.resolve();assert.deepEqual(calls,["ready"]);
  img.handlers.load();assert.deepEqual(calls,["ready"]);
});
test("cached maps reveal immediately after decoding, failed maps do not reveal labels",async()=>{
  const calls=[];const ops={onReady:()=>calls.push("ready"),onError:()=>calls.push("error")};
  waitForMapArtwork(image({complete:true,naturalWidth:1672,decode:()=>Promise.resolve()}),"map.webp",ops);await Promise.resolve();
  assert.deepEqual(calls,["ready"]);
  const broken=image();waitForMapArtwork(broken,"missing.webp",ops);broken.handlers.error();assert.deepEqual(calls,["ready","error"]);
});
