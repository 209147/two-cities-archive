import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {filterCGEntries,mergeCGOrder,CG_CATEGORIES,normalizeCGFrame,dragCGFrame,applyCGFrame,shouldPageCGPhoto,revealCGWork} from "../public/cg-gallery.js";
const entries=[
  {id:"a",title:"相遇",description:"第一次",workId:"muse",category:"story"},
  {id:"b",title:"合照",description:"",workId:"series",category:"interaction"},
  {id:"c",title:"重逢",description:"街頭",workId:"muse",category:"story"},
  {id:"d",title:"舊CG",description:""},
  {id:"e",title:"人像",description:"",workId:"muse",category:"character"},
  {id:"f",title:"其他作品",description:"",workId:"kiss",category:""},
];
const ids=rows=>rows.map(e=>e.id);
test("CG filtering uses work, category and search together and keeps legacy entries visible",()=>{
  assert.deepEqual(ids(filterCGEntries(entries)),["a","b","c","d","e","f"]);
  assert.deepEqual(ids(filterCGEntries(entries,{work:"muse"})),["a","c","e"]);
  assert.deepEqual(ids(filterCGEntries(entries,{work:"muse",category:"story"})),["a","c"]);
  assert.deepEqual(ids(filterCGEntries(entries,{work:"muse",category:"story",query:"街頭"})),["c"]);
  assert.deepEqual(ids(filterCGEntries(entries,{query:"以吻封罪"})),["f"]);
  assert.deepEqual(ids(filterCGEntries(entries,{work:""})),["b","d"]);
  assert.deepEqual(ids(filterCGEntries(entries,{work:"kiss",category:""})),["f"]);
});
test("sorting one work or category only replaces its own slots in shared ordering",()=>{
  assert.deepEqual(mergeCGOrder(entries,["a","c"],["c","a"]),["c","b","a","d","e","f"]);
  assert.deepEqual(mergeCGOrder(entries,["a","c","e"],["e","a","c"]),["e","b","a","d","c","f"]);
  assert.throws(()=>mergeCGOrder(entries,["a","c"],["c","b"]));
});

test("CG title and description sit in the centered photo stack, not the toolbar or footer",()=>{
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const viewer=html.match(/<dialog id="cgViewer"[\s\S]*?<\/dialog>/)[0];
  assert.match(viewer,/<h2 id="cgViewerHeading">CG大賞<\/h2>/);
  assert.ok(viewer.indexOf('id="cgViewerTitle"')>viewer.indexOf('class="gallery-viewer-main"'));
  assert.ok(viewer.indexOf('id="cgViewerDescription"')<viewer.indexOf("<footer"));
  assert.match(viewer,/id="cgImmersive"[^>]*aria-pressed="false"/);
  assert.ok(viewer.indexOf('id="cgViewerTitle"')<viewer.indexOf('id="cgViewerImage"'));
  assert.ok(viewer.indexOf('id="cgViewerDescription"')>viewer.indexOf('id="cgViewerImage"'));
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(css,/\.cg-viewer-description\{[^}]*font-size:18px;font-weight:700/);
});

test("small screens use compact type only inside the CG viewer",()=>{
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const mobile=css.split("@media(max-width:580px){").slice(1)
    .map(block=>block.split(/\n\}|@media/)[0]).find(block=>block.includes(".cg-viewer .scene-viewer-heading .entry-name"));
  assert.ok(mobile);
  assert.match(mobile,/\.cg-viewer \.scene-viewer-heading \.entry-name\{[^}]*font-size:18px/);
  assert.doesNotMatch(mobile,/nowrap|ellipsis|line-clamp/);
});

test("CG cover editors remain separate buttons inside the unified tile and hover matches archive cards",()=>{
 const source=readFileSync(new URL("../public/cg-gallery.js",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
 assert.match(source,/wrap\.classList\.add\("has-cover-editor"\)/);
 assert.match(source,/wrap\.append\(edit\)/);
 assert.match(css,/\.cg-work-tile\{[^}]*border:1px solid var\(--border\)/);
 assert.match(css,/\.cg-work-label \.cg-work-count\{margin-left:0/);
 assert.match(css,/\.cg-work-tile:has\(\.cg-work-card:not\(:disabled\)\):hover[^}]*transform:translateY\(-3px\)/);
});

test("CG work picker requires one of the three works and does not offer an unclassified choice",()=>{
 const source=readFileSync(new URL("../public/cg-gallery.js",import.meta.url),"utf8");
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 assert.match(html,/<select name="workId" aria-label="所屬作品" required>/);
 assert.match(source,/populateSelect\(form\.elements\.workId,\[\["","選擇作品"\],\.\.\.works\.map/);
 assert.match(source,/placeholder\.disabled=true;placeholder\.hidden=true/);
 assert.match(source,/if\(!normalizeWorkId\(form\.elements\.workId\.value,works\)\)/);
});

test("CG card selection has a single border and scene photo captions match CG captions",()=>{
 const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
 assert.match(css,/\.cg-work-tile\.is-expanded\{border-color:var\(--gold\)\}/);
 assert.match(css,/\.cg-work-tile:focus-within\{border-color:var\(--gold\)\}/);
 assert.match(css,/\.scene-viewer-caption\{[^}]*text-align:center;font-size:18px;font-weight:700;line-height:1\.65/);
 const sharedCaption=".scene-viewer-caption,.cg-viewer-description{font-size:14px;line-height:1.55}";
 const phoneRules=css.split("@media(max-width:580px){").slice(1).map(block=>block.split(/\n\}|@media/)[0]);
 assert.ok(phoneRules.some(block=>block.includes(sharedCaption)));
 assert.ok(css.indexOf(sharedCaption)>css.lastIndexOf(".scene-viewer-caption{font-size:16px}"));
});

test("small CG counts stay beside titles with optical vertical centering",()=>{
 const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
 assert.match(css,/\.cg-work-label\{[^}]*align-items:center/);
 assert.match(css,/\.cg-work-label \.cg-work-count\{margin-left:0;align-self:center;position:relative;top:2px\}/);
});

test("CG editor requires one of four named categories; legacy uncategorized CGs stay in all",()=>{
 assert.deepEqual(CG_CATEGORIES.map(([key,label])=>label),["劇情CG","人物CG","互動CG","特別CG"]);
 const source=readFileSync(new URL("../public/cg-gallery.js",import.meta.url),"utf8");
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 assert.match(html,/<select name="category" aria-label="CG類別" required>/);
 assert.match(source,/categoryPlaceholder\.disabled=true;categoryPlaceholder\.hidden=true/);
 assert.match(source,/for\s*\(const \[key,label\] of \[\["all","全部"\],\.\.\.CG_CATEGORIES\]\)/);
 assert.match(source,/populateSelect\(form\.elements\.category,\[\["","選擇類別"\],\.\.\.CG_CATEGORIES\]\)/);
 const legacy=[{id:"legacy",workId:"muse"},{id:"empty",workId:"muse",category:""}];
 const rows=[...entries,...legacy];
 assert.deepEqual(ids(filterCGEntries(rows,{work:"muse",category:"all"})),["a","c","e","legacy","empty"]);
 for(const [category] of CG_CATEGORIES){
   assert.deepEqual(filterCGEntries(rows,{category}),entries.filter(entry=>entry.category===category));
 }
});
test("CG thumbnails use uniform 1600×980 crops without letterbox color and retain the original photo viewer",()=>{
 const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
 assert.match(css,/\.cg-card img\{[^}]*width:100%;height:auto;aspect-ratio:160\/98;object-fit:cover;object-position:center;background:transparent;flex:none/);
 assert.match(css,/\.cg-grid\{[^}]*align-items:start/);
 assert.match(css,/\.cg-card\{[^}]*background:transparent;align-self:start/);
});

test("CG and scene captions use the same serif family as titles while keeping their bold readable sizing",()=>{
 const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
 for(const selector of [".cg-viewer-description",".scene-viewer-caption"]){
   const rule=css.split(selector+"{")[1].split("}")[0];
   assert.ok(rule.includes('font-family:"Noto Serif TC","PMingLiU",serif'));
   assert.ok(rule.includes("font-size:18px;font-weight:700"));
 }
 assert.match(css,/\.photo-stage img\{[^}]*object-fit:contain/);
});


test("Only titled CGs get a frosted glass overlay inside the photo, while search metadata stays below",()=>{
 const source=readFileSync(new URL("../public/cg-gallery.js",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
 assert.ok(source.includes('const visual=el("span","cg-card-photo");'));
 assert.ok(source.includes('if(entry.title){const title=el("span","cg-card-title");renderCGSymbolText(title,entry.title);visual.append(title);}'));
 assert.ok(source.includes('card.append(visual);'));
 assert.match(css,/\.cg-card-photo\{[^}]*position:relative/);
 const title=css.match(/\.cg-card-title\{([^}]+)\}/)?.[1];
 assert.match(title,/position:absolute;inset:auto 0 0;/);
 assert.match(title,/background:rgba\(24,24,24,\.58\);/);
 assert.match(title,/;backdrop-filter:blur\(10px\) saturate\(115%\);/);
 assert.match(title,/;color:#f3f2f0;[^}]*text-shadow:/);
 assert.match(source,/cgViewerTitleSlot"\)\.hidden=!entry\.title/);
});

test("CG thumbnail framing uses bounded focus and zoom, and never changes the viewer image",()=>{
 assert.deepEqual(normalizeCGFrame(),{frameX:50,frameY:50,frameZoom:100});
 assert.deepEqual(normalizeCGFrame({frameX:-8,frameY:124,frameZoom:500}),{frameX:0,frameY:100,frameZoom:300});
 assert.deepEqual(dragCGFrame({frameX:50,frameY:50,frameZoom:150},{overX:160,overY:80},40,-16),{frameX:25,frameY:70,frameZoom:150});
 assert.deepEqual(dragCGFrame({frameX:50,frameY:50,frameZoom:100},{overX:0,overY:50},100,100),{frameX:50,frameY:0,frameZoom:100});
 const img={style:{}};applyCGFrame(img,{frameX:20,frameY:0,frameZoom:125});
 assert.deepEqual(img.style,{objectPosition:"20% 0%",transformOrigin:"20% 0%",transform:"scale(1.25)"});
 const js=readFileSync(new URL("../public/cg-gallery.js",import.meta.url),"utf8");
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
 assert.ok(js.includes("applyCGFrame(img,entry)"));
 assert.ok(js.includes("const data={...values(),...frame,"));
 assert.ok(js.includes("JSON.stringify(frame)===frameBaseline"));
 assert.ok(!js.slice(js.indexOf("function renderViewer()"),js.indexOf("function openViewer(")).includes("applyCGFrame"));
 for(const id of ["cgFramePreview","cgFrameX","cgFrameY","cgFrameZoom","cgFrameReset"])assert.ok(html.includes('id="'+id+'"'));
 assert.match(css,/\.cg-frame-preview\{[^}]*aspect-ratio:160\/98/);
 assert.match(css,/\.cg-card-title\{[^}]*padding:4px 8px;line-height:1\.3/);
});

test("CG wheel paging works over photos and preserves vertical reading outside images in overflow dialogs",()=>{
 const target=inside=>({closest:selector=>inside&&selector===".cg-viewer-image"});
 const fitting={scrollHeight:600,clientHeight:600},overflow={scrollHeight:1000,clientHeight:600};
 assert.equal(shouldPageCGPhoto({target:target(true),deltaX:0,deltaY:80},overflow),true);
 assert.equal(shouldPageCGPhoto({target:target(false),deltaX:0,deltaY:80},overflow),false);
 assert.equal(shouldPageCGPhoto({target:target(false),deltaX:0,deltaY:80},fitting),true);
  assert.equal(shouldPageCGPhoto({target:target(false),deltaX:80,deltaY:5},overflow),true);
  const strip={closest:selector=>selector==="#cgThumbnails"};
  assert.equal(shouldPageCGPhoto({target:strip,deltaX:80,deltaY:0},fitting),false);
  assert.equal(shouldPageCGPhoto({target:strip,deltaX:0,deltaY:80},fitting),false);
  assert.equal(shouldPageCGPhoto({target:strip,deltaX:0,deltaY:80,shiftKey:true},fitting),false);
  const text={target:{closest:selector=>selector===".cg-viewer-description"?overflow:null},deltaX:0,deltaY:80};
  assert.equal(shouldPageCGPhoto(text,fitting),false);
  assert.equal(shouldPageCGPhoto({target:target(false),deltaX:0,deltaY:50},{...fitting,querySelector:()=>overflow}),false);
 const js=readFileSync(new URL("../public/cg-gallery.js",import.meta.url),"utf8");
 assert.match(js,/const pager=createWheelPager\(step\)/);
 assert.match(js,/function openViewer\(id\)\{\s*pager.reset\(\)/);
 assert.match(js,/viewer.addEventListener\("wheel",e=>\{if\(viewer.open&&!viewer.dataset.dialogClosing&&!editor.open&&viewList.length>1&&shouldPageCGPhoto\(e,viewer\)\)pager.handle\(e\);\},\{passive:false\}\)/);
});

test("CG editor uses the newly saved entry to rerender the grid and viewer before the follow-up list fetch",()=>{
 const js=readFileSync(new URL("../public/cg-gallery.js",import.meta.url),"utf8");
 const start=js.indexOf('const result=await api("/api/cg",{method:"POST",body:data})');
 const end=js.indexOf('status(error?',start),saved=js.slice(start,end);
 assert.ok(saved.includes("entries=entries.some(e=>e.id===saved.id)?entries.map(e=>e.id===saved.id?saved:e):[...entries,saved]"));
 assert.ok(saved.indexOf("render();")<saved.indexOf("await refresh();"));
 assert.ok(saved.includes("if(viewer.open){viewList=filtered().map(e=>e.id);"));
 assert.ok(js.includes('img.src=entry.url'));
 assert.ok(js.includes("updateViewerImage(entry)"));
 assert.ok(js.includes("showFullPhoto(viewerImage,entry"));
 assert.ok(js.includes("clearFullPhoto(viewerImage)"));
});

test("a cover opens with a smooth downward scroll below the sticky header, respecting reduced motion",()=>{
  const scrolls=[];
  let top=506,reduced=false;
  const panel={ownerDocument:{querySelector:()=>({getBoundingClientRect:()=>({bottom:59})})},getBoundingClientRect:()=>({top})};
  const win={innerHeight:800,matchMedia:()=>({matches:reduced}),scrollBy:options=>scrolls.push(options)};
  revealCGWork(panel,win);
  assert.deepEqual(scrolls,[{top:415,behavior:"smooth"}]);
  top=70;revealCGWork(panel,win);assert.equal(scrolls.length,1);
  top=389;reduced=true;win.innerHeight=500;revealCGWork(panel,win);
  assert.deepEqual(scrolls[1],{top:310,behavior:"instant"});
  const js=readFileSync(new URL("../public/cg-gallery.js",import.meta.url),"utf8");
  assert.equal((js.match(/revealCGWork\(expanded\)/g)||[]).length,1);
  assert.ok(js.indexOf("revealCGWork(expanded)")<js.indexOf("function card("));
  assert.match(js,/if\(workAnimation!==closing\)return/);
  assert.match(js,/if\(selectedWork===null\|\|expanded.hidden\)return/);
});

test("mobile CG titles fit on one line, retaining the full accessible label and photo viewer title",()=>{
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const js=readFileSync(new URL("../public/cg-gallery.js",import.meta.url),"utf8");
  assert.match(css,/\.cg-card-photo\{container-type:inline-size\}/);
  assert.match(css,/\.cg-card \.cg-card-title\{[^}]*font-size:clamp\(11px,7.5cqw,13px\);[^}]*white-space:nowrap;overflow:hidden;text-overflow:ellipsis/);
  assert.match(css,/\.cg-card-title:has\(\.cg-text-symbol ~ \.cg-text-symbol\)\{font-size:clamp\(10.5px,6.8cqw,12.5px\)/);
  assert.ok(js.includes('card.setAttribute("aria-label","查看 "+(entry.title||"CG"))'));
  assert.ok(js.includes('renderCGSymbolText($("cgViewerTitle"),entry.title||"")'));
});

test("CG previews follow the current filtered group and use the scene viewer's thumbnail navigation",()=>{
  const js=readFileSync(new URL("../public/cg-gallery.js",import.meta.url),"utf8");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  assert.match(html,/id="cgThumbnails" class="scene-thumbnails"[^>]* hidden/);
  assert.match(js,/const photos=viewList.map\(id=>byId.get\(id\)\).filter\(Boolean\)/);
  assert.match(js,/mountPhotoThumbnails\(thumbnails,photos,index=>/);
  assert.match(js,/viewId=photos\[index\].id;renderViewer\(\)/);
  assert.match(js,/alignPreview\(photos.findIndex/);
  assert.match(js,/selectPhotoThumbnail\(thumbnails,index\)/);
});

 test("CG viewer keeps fixed bounds with a desktop rail and mobile strip",()=>{
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(theme,/dialog:is\(#cgViewer,#sceneViewer\)\{[^}]*width:min\(1000px,96vw\);[^}]*height:min\(820px,94dvh\)/);
  assert.match(theme,/:is\(#cgViewer,#sceneViewer\) :is\(#cgThumbnails,#sceneThumbnails\)\{[^}]*flex-direction:column;[^}]*overflow-y:auto;[^}]*scrollbar-width:none/);
  assert.match(theme,/#cgViewer\.cg-immersive #cgThumbnails,#sceneViewer\.scene-immersive #sceneThumbnails\{display:none\}/);
  assert.match(theme,/@media\(max-width:700px\)\{[\s\S]*:is\(#cgViewer,#sceneViewer\) :is\(#cgThumbnails,#sceneThumbnails\)\{[^}]*flex-direction:row;[^}]*overflow-x:auto/);
 });
