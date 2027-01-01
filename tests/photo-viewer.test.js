import test from "node:test";
import assert from "node:assert/strict";
import {wrapPhotoIndex,createWheelPager,fitPhotoStage,downloadPhoto,photoEdge,installPhotoNavigation} from "../public/photo-viewer.js";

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
  assert.match(html,/<button type="button" id="lightboxDownload" class="button button-gold" disabled>下載照片<\/button>/);
  assert.ok(js.includes('downloadPhoto(visiblePhotoUrl+"/download")'));
  assert.ok(js.includes('showFullPhoto(image,p,()=>{\n      visiblePhotoUrl=safePhotoUrl(p.url);'));
});

test("all three viewers overlay controls without reserving width or cropping photos",async()=>{
  const {readFileSync}=await import("node:fs");
  const read=name=>readFileSync(new URL("../public/"+name,import.meta.url),"utf8");
  const css=read("styles.css"),html=read("index.html");
  for(const [name,id,source] of [["lightbox-body","lightboxImage","app.js"],["scene-viewer-image","sceneViewerImage","scenes.js"],["cg-viewer-image","cgViewerImage","cg-gallery.js"]]){
    assert.ok(html.includes('class="'+name+' photo-stage"'));
    const js=read(source);
    if(id==="cgViewerImage"){assert.ok(js.includes('const viewerImage=$("cgViewerImage")'));assert.ok(js.includes("installPhotoNavigation(viewerImage,step)"));}
    else assert.ok(js.includes('installPhotoNavigation($("'+id+'")'));
  }
  assert.match(css,/\.photo-stage img\{[^}]*width:var\(--photo-width\);[^}]*object-fit:contain;touch-action:pan-y pinch-zoom/);
  assert.match(css,/\.photo-stage \.photo-nav\{[^}]*position:absolute;[^}]*opacity:0;pointer-events:none/);
  assert.match(css,/\.photo-stage \.photo-nav:focus-visible\{opacity:1;pointer-events:auto/);
  assert.match(css,/\.lightbox-thumbnails\{flex-shrink:0/);
  assert.doesNotMatch(css,/--viewer-rails|--viewer-gap/);
});

test("desktop arrows stay clickable even if the pointer jumps directly to a faded button",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(css,/@media \(hover:hover\) and \(pointer:fine\)\{\s*\.photo-stage \.photo-nav:not\(\[hidden\]\)\{pointer-events:auto\}\s*\.photo-stage \.photo-nav:hover\{opacity:1\}/);
});

test("hover targets the outer fifth of the rendered image, not the surrounding space",()=>{
  for(const [x,side] of [[99,""],[100,"prev"],[140,"prev"],[141,""],[200,""],[259,""],[260,"next"],[300,"next"],[301,""]]){
    assert.equal(photoEdge(x,100,200),side);
  }
  assert.equal(photoEdge(100,100,0),"");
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

test("CG and scene descriptions share a small gap and use the full image width",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.ok(css.includes("--caption-gap:clamp(6px,1dvh,10px)"));
  for(const selector of [".scene-viewer-image",".cg-viewer-image"]){
    const rule=css.split(selector+"{")[1].split("}")[0];
    assert.ok(rule.includes("calc(100cqw * var(--photo-height-ratio,"));
  }
  for(const selector of [".scene-viewer-caption-slot",".cg-viewer-description"]){
    assert.ok(css.split(selector+"{")[1].split("}")[0].includes("margin:var(--caption-gap) 0 0"));
  }
});

test("touch navigation ignores vertical and cancelled gestures, and resets on close or a single photo",t=>{
  const prev=new EventTarget(),next=new EventTarget(),dialog=new EventTarget();
  const listeners={};
  const stage={addEventListener:(type,fn)=>listeners[type]=fn,
    dataset:{},closest:()=>dialog,querySelectorAll:()=>[prev,next]
  };
  const image=Object.assign(new EventTarget(),{parentElement:stage,complete:false});
  const steps=[];
  t.mock.method(globalThis,"setTimeout",()=>1);
  t.mock.method(globalThis,"clearTimeout",()=>{});
  globalThis.matchMedia=()=>({matches:false});
  t.after(()=>delete globalThis.matchMedia);
  const nav=installPhotoNavigation(image,step=>steps.push(step));
  const pointer=(type,x,y)=>listeners[type]({
    target:image,
    pointerType:"touch",isPrimary:true,pointerId:1,clientX:x,clientY:y
  });
  const gesture=(x,y)=>{pointer("pointerdown",100,100);pointer("pointerup",x,y);};
  nav.setCount(2);
  const sliderKey=Object.assign(new Event("keydown",{cancelable:true}),{key:"ArrowRight"});
  Object.defineProperty(sliderKey,"target",{value:{closest:s=>s==="#musicPlayer"}});
  dialog.dispatchEvent(sliderKey);
  assert.equal(sliderKey.defaultPrevented,false);
  assert.deepEqual(steps,[]);
  gesture(101,100);assert.equal(stage.dataset.arrows,"both");
  next.dispatchEvent(new Event("click"));
  gesture(103,190);assert.deepEqual(steps,[1]);
  gesture(20,103);assert.deepEqual(steps,[1,1]);assert.equal(stage.dataset.arrows,"");
  pointer("pointerdown",100,100);pointer("pointercancel",100,100);pointer("pointerup",200,100);
  assert.deepEqual(steps,[1,1]);
  nav.setCount(1);assert.ok(prev.hidden&&next.hidden);
  gesture(200,100);assert.deepEqual(steps,[1,1]);
  nav.setCount(2);gesture(100,100);dialog.dispatchEvent(new Event("close"));
  assert.equal(stage.dataset.arrows,"");
});


test("image stages fit the shared modal frame without intrinsic image overflow",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(theme,/dialog\.dialog,dialog\.fixed-editor\[data-stable-editor-size\]\{[^}]*width:min\(1000px,90vw\);[^}]*height:min\(820px,86dvh\)/);
  assert.match(css,/\.scene-viewer,\.cg-viewer\)>.dialog-body>\s*:is\(\.scene-viewer-image,\.cg-viewer-image\)\{\s*flex:0 1 auto;min-height:0/);
  assert.match(css,/\.photo-stage img\{[^}]*height:min\(100cqh,calc\(100cqw \* var\(--photo-height-ratio,1\)\)\);[^}]*object-fit:contain/);
  assert.match(css,/\.lightbox-body\{[^}]*flex:1 1 0;min-height:0/);
  assert.match(css,/\.cg-viewer-description\{max-height:[^}]*scrollbar-width:none/);
});

test("all photo arrows use geometrically centered chevrons rather than font glyphs",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8"),css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.equal((html.match(/class="photo-nav" aria-label="[^"]+"><svg/g)||[]).length,6);
  assert.equal((html.match(/polyline points="15 6 9 12 15 18"/g)||[]).length,3);
  assert.equal((html.match(/polyline points="9 6 15 12 9 18"/g)||[]).length,3);
  assert.match(css,/\.photo-stage \.photo-nav>svg\{display:block;width:22px;height:22px;pointer-events:none\}/);
});

test("gallery captions reserve a fixed bottom row regardless of photo aspect ratio or missing caption",async()=>{
  const {readFileSync}=await import("node:fs");
  const read=name=>readFileSync(new URL("../public/"+name,import.meta.url),"utf8");
  const theme=read("noir-theme.css"),html=read("index.html");
  const mobile=theme.slice(theme.indexOf("/* Keep the heading and previews"),theme.indexOf("/* Keep breathing room"));
  assert.match(mobile,/@media\(max-width:700px\)/);
  assert.match(mobile,/\.photo-stage:not\(\[hidden\]\)\{\s*margin-block:auto;/);
  assert.match(mobile,/:has\(>:is\(\.scene-viewer-caption-slot,\.cg-viewer-description\):not\(\[hidden\]\)\)>\.photo-stage\{\s*margin-bottom:0;/);
  assert.match(mobile,/:is\(\.scene-viewer-caption-slot,\.cg-viewer-description\)\{\s*margin-block:var\(--caption-gap\) auto;/);
  for(const [stage,caption,preview] of [["scene-viewer-image","sceneViewerCaptionSlot","sceneThumbnails"],["cg-viewer-image","cgViewerDescription","cgThumbnails"]]){
    assert.ok(html.indexOf(stage)<html.indexOf(caption)&&html.indexOf(caption)<html.indexOf(preview));
  }
  assert.match(theme,/\.gallery-viewer-main\{[^}]*justify-content:flex-start/);
  assert.match(theme,/\.gallery-viewer-main>\.photo-stage\{[^}]*flex:1 1 0;height:auto;[^}]*margin:0/);
  assert.match(theme,/#cgViewerTitle,#sceneViewerTitle\{[^}]*text-align:left/);
  assert.match(theme,/#sceneViewer \.scene-viewer-meta\{[^}]*justify-content:flex-start/);
  assert.match(theme,/#sceneViewerDescription\{[^}]*text-align:left/);
  assert.match(theme,/#cgViewerDescription,#sceneViewerCaptionSlot\{[^}]*flex:0 0 var\(--viewer-caption-height\);height:var\(--viewer-caption-height\);[^}]*align-content:safe center;[^}]*text-align:center/);
  assert.match(theme,/\.gallery-viewer-main:has\(>:is\(#cgViewerDescription,#sceneViewerCaptionSlot\)\[hidden\]\)::after\{[^}]*flex:0 0 var\(--viewer-caption-height\)/);
});

test("desktop modal dimensions are bounded without zoom and character preview has an independent side rail",async()=>{
  const {readFileSync}=await import("node:fs");
  const read=name=>readFileSync(new URL("../public/"+name,import.meta.url),"utf8");
  const theme=read("noir-theme.css"),html=read("index.html"),app=read("app.js");
  assert.doesNotMatch(theme,/\bzoom\s*:/);
  assert.match(theme,/@media\(min-width:1100px\) and \(min-height:820px\)\{\s*dialog\.dialog,dialog\.fixed-editor\[data-stable-editor-size\]\{\s*width:min\(1250px,90vw\);[^}]*height:min\(1025px,86dvh\)/);
  assert.match(theme,/dialog:is\(#cgViewer,#sceneViewer,#lightbox\)\{\s*width:min\(1250px,96vw\);[^}]*height:min\(1025px,94dvh\)/);
  assert.match(theme,/#lightboxThumbnails\{[^}]*flex-direction:column[^}]*overflow-y:auto/);
  assert.match(theme,/#lightboxThumbnails\{[^}]*flex-direction:row[^}]*overflow-x:auto/);
  assert.match(html,/id="lightboxImmersive"[^>]*aria-pressed="false"/);
  assert.match(app,/classList.toggle\("lightbox-immersive",enabled\)/);
});

test("roomy desktop main character portrait grows without resizing the gallery or mobile portrait",async()=>{
  const {readFileSync}=await import("node:fs");
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(theme,/@media\(min-width:1100px\) and \(min-height:820px\)\{\s*\.detail-dialog \.profile-sidebar \.detail-top>:is\(\.detail-image-button,\.portrait\)\{\s*width:100%;max-width:clamp\(150px,21dvh,205px\);\s*height:auto;aspect-ratio:10\/11;max-height:none/);
  assert.match(theme,/\.profile-sidebar \.detail-top>:is\(\.detail-image-button,\.portrait\)\{width:72px;height:82px;flex-shrink:0\}/);
  assert.match(theme,/--photo-row-height:min\(125px,18dvh,calc\(\(100cqi - 24px\) \/ 4\)\)/);
});
