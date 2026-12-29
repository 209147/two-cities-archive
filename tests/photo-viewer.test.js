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

test("character lightbox mounts clickable thumbnails, tracks active selection, and hides a single image strip",async()=>{
  const {readFileSync}=await import("node:fs");
  const js=readFileSync(new URL("../public/app.js",import.meta.url),"utf8");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  assert.match(html,/id="lightboxThumbnails"[^>]+aria-label="照片預覽" hidden/);
  assert.match(js,/strip.hidden=state.lightbox.length<2/);
  assert.match(js,/state.lightbox.forEach\(\(photo,i\)=>/);
  assert.match(js,/state.lightboxIndex=i;updateLightbox\(\)/);
  assert.match(js,/thumb.setAttribute\("aria-pressed",String\(i===state.lightboxIndex\)\)/);
  assert.match(js,/mountLightboxThumbnails\(\);updateLightbox\(\)/);
});

test("photo viewer reserves fixed left and right navigation columns and a viewport-sized image stage",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(css,/\.lightbox-body\{display:grid;grid-template-columns:30px minmax\(0,1fr\) 30px;grid-template-rows:minmax\(0,1fr\)/);
  assert.match(css,/\.lightbox-body img\{display:block;width:100%;height:100%;min-width:0;min-height:0;object-fit:scale-down\}/);
  assert.match(css,/\.lightbox-body\{[^}]*height:82dvh;flex:0 1 auto;min-height:0/);
  assert.match(css,/\.lightbox-thumbnails\{flex-shrink:0/);
  assert.doesNotMatch(css,/94dvh - (?:158|145)px/);
});
