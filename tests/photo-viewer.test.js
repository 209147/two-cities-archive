import test from "node:test";
import assert from "node:assert/strict";
import {wrapPhotoIndex,createWheelPager,fitPhotoStage,downloadPhoto} from "../public/photo-viewer.js";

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

test("photo stages track each image's intrinsic aspect ratio, including cached images and error recovery",()=>{
  const listeners={},values=new Map();
  const style={setProperty:(key,value)=>values.set(key,value),removeProperty:key=>values.delete(key)};
  const img={parentElement:{style},complete:true,naturalWidth:1600,naturalHeight:1067,addEventListener:(type,fn)=>listeners[type]=fn};
  fitPhotoStage(img);
  assert.equal(Number(values.get("--photo-height-ratio")),1067/1600);
  img.naturalWidth=1086;img.naturalHeight=1448;listeners.load();
  assert.equal(Number(values.get("--photo-height-ratio")),1448/1086);
  img.naturalWidth=2000;img.naturalHeight=600;listeners.load();
  assert.equal(Number(values.get("--photo-height-ratio")),.3);
  listeners.error();assert.equal(values.size,0);
  img.naturalWidth=0;listeners.load();assert.equal(values.size,0);
  listeners.load();assert.equal(values.size,0);
});

test("photo downloads use only a transient link after a button activation and preserve the server URL",async()=>{
  const links=[];
  const doc={createElement:tag=>{assert.equal(tag,"a");return {click(){links.push([this.href,this.download]);}};}};
  downloadPhoto(null,doc);assert.equal(links.length,0);
  const urls=["/api/cg/a/image/download?v=123","/api/scene-photos/b/download"];
  for(const url of urls)downloadPhoto(url,doc);
  assert.deepEqual(links,urls.map(url=>[url,""]));
  const {readFileSync}=await import("node:fs");
  const read=name=>readFileSync(new URL("../public/"+name,import.meta.url),"utf8");
  const html=read("index.html");
  for(const id of ["cgDownload","sceneDownload"]){
    assert.ok(html.includes('<button type="button" id="'+id+'" class="button button-gold">下載照片</button>'));
    assert.ok(!html.includes('<a id="'+id+'"'));
  }
  const cg=read("cg-gallery.js");
  assert.ok(cg.includes('downloadPhoto(entries.find(entry=>entry.id===viewId)?.downloadUrl)'));
  assert.ok(!cg.includes('$("cgDownload").href'));
});

test("CG and scene descriptions share a small gap and image rail widths adapt to the arrow spacing",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.ok(css.includes("--caption-gap:clamp(6px,1dvh,10px)"));
  assert.ok(css.includes("--viewer-rails:calc(60px + 2 * var(--viewer-gap))"));
  for(const selector of [".scene-viewer-image",".cg-viewer-image"]){
    const rule=css.split(selector+"{")[1].split("}")[0];
    assert.ok(rule.includes("calc((100cqw - var(--viewer-rails)) * var(--photo-height-ratio,"));
    assert.ok(rule.includes("gap:var(--viewer-gap)"));
  }
  for(const selector of [".scene-viewer-caption-slot",".cg-viewer-description"]){
    assert.ok(css.split(selector+"{")[1].split("}")[0].includes("margin:var(--caption-gap) 0 0"));
  }
});
