import {test} from "node:test";
import assert from "node:assert/strict";
import {sceneLocation,groupScenes} from "../public/scenes.js";
test("scenes normalize and group by location in city order",()=>{
  assert.equal(sceneLocation("京川市 / 雲麓"),"京川市・雲麓");
  assert.equal(sceneLocation("檳州市白浦"),"檳州市・白浦");
  assert.equal(sceneLocation("檳州市"),"檳州市");
  assert.deepEqual(groupScenes([{location:"檳州市望海"},{location:"檳州市 / 望海"}]).map(g=>[g.name,g.entries.length]),[["檳州市・望海",2]]);
  const groups=groupScenes([{location:"青陵市・茗香"},{location:"京川市・雲麓"},{location:"京川市 雲麓"},{location:"臨港市・月灣"}]);
  assert.deepEqual(groups.map(g=>g.name),["京川市・雲麓","臨港市・月灣","青陵市・茗香"]);
  assert.equal(groups[0].entries.length,2);
});

test("scenes can group by affiliation independently of location, leaving unassigned scenes visible",()=>{
  const records=[{name:"A",location:"京川市・雲麓",affiliation:"世鼎會"},{name:"B",location:"臨港市・月灣",affiliation:" 世鼎會 "},{name:"C",location:"京川市・雲麓"}];
  assert.deepEqual(groupScenes(records,"faction").map(g=>[g.name,g.entries.length]),[["世鼎會",2],["未隸屬",1]]);
  assert.deepEqual(groupScenes(records,"region").map(g=>[g.name,g.entries.length]),[["京川市・雲麓",2],["臨港市・月灣",1]]);
});

test("multi-photo scene previews are clickable, keep focusable nodes, and hide for a single photo",async()=>{
  const {mountSceneThumbnails,selectSceneThumbnail}=await import("../public/scenes.js");
  const doc={createElement:tag=>({tag,children:[],attrs:{},append(el){this.children.push(el);},setAttribute(key,value){this.attrs[key]=value;},addEventListener(name,fn){this[name]=fn;}})};
  const container={ownerDocument:doc,children:[],replaceChildren(){this.children=[];},append(el){this.children.push(el);}};
  const photos=[{url:"/one"},{url:"/two"},{url:"/three"}],selected=[];
  mountSceneThumbnails(container,photos,i=>selected.push(i));
  assert.equal(container.hidden,false);
  assert.deepEqual(container.children.map(b=>b.children[0].src),photos.map(p=>p.url));
  selectSceneThumbnail(container,0);
  assert.deepEqual(container.children.map(b=>b.attrs["aria-pressed"]),["true","false","false"]);
  const second=container.children[1];second.click();
  assert.deepEqual(selected,[1]);selectSceneThumbnail(container,1);
  assert.equal(container.children[1],second);
  assert.deepEqual(container.children.map(b=>b.attrs["aria-pressed"]),["false","true","false"]);
  mountSceneThumbnails(container,photos.slice(0,1),()=>{});
  assert.equal(container.hidden,true);assert.equal(container.children.length,0);
});

test("scene cards reuse the character carousel while keeping image hover geometry and the badge stable",async()=>{
  const {readFileSync}=await import("node:fs");
  const js=readFileSync(new URL("../public/scenes.js",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(js,/installCardCarousel\(card,preview,photos/);
  assert.doesNotMatch(css,/\.scene-preview:hover img/);
  assert.match(css,/\.scene-preview img\{[^}]*position:absolute;[^}]*pointer-events:none/);
  assert.match(css,/\.scene-count\{[^}]*z-index:2;[^}]*pointer-events:none/);
});

test("scene affiliation links open an exact matched faction and keep unknown names plain",async()=>{
  const {renderSceneAffiliation}=await import("../public/scenes.js");
  const {findNamedEntry}=await import("../public/archive-pages.js");
  const factions=[{id:"a",name:"世鼎會"},{id:"b",name:"霍家"}];
  const doc={createElement:()=>({attrs:{},setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,fn){this[k]=fn;}})};
  const container={ownerDocument:doc,children:[],set textContent(value){this.text=value;this.children=[];},replaceChildren(...nodes){this.children=nodes;}};
  const opened=[],lookup=async name=>findNamedEntry(factions,name),open=record=>opened.push(record.id);
  await renderSceneAffiliation(container," 世鼎會 ",lookup,open);
  assert.equal(container.children[0].textContent,"世鼎會");
  assert.equal(container.children[0].attrs["aria-haspopup"],"dialog");
  container.children[0].click();assert.deepEqual(opened,["a"]);
  await renderSceneAffiliation(container,"霍家",lookup,open);container.children[0].click();assert.deepEqual(opened,["a","b"]);
  await renderSceneAffiliation(container,"世鼎",lookup,open);assert.equal(container.text,"世鼎");assert.equal(container.children.length,0);
  let finish;const pending=renderSceneAffiliation(container,"世鼎會",()=>new Promise(resolve=>{finish=resolve;}),open);
  await renderSceneAffiliation(container,"未隸屬",lookup,open);finish(factions[0]);await pending;assert.equal(container.children.length,0);
});

test("scene group headers toggle their own grid and scene affiliation links appear only in the viewer",async()=>{
  const {readFileSync}=await import("node:fs");
  const js=readFileSync(new URL("../public/scenes.js",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(js,/const key=JSON\.stringify\(\[grouping,group\.name\]\)/);
  assert.match(js,/grid\.hidden=closed;header\.setAttribute\("aria-expanded",String\(!closed\)\)/);
  assert.match(css,/\.scene-grid\[hidden\]\{display:none\}/);
  const card=js.split("function sceneCard(")[1].split("async function refresh(")[0];
  assert.match(card,/info.append\(node\("h3","",record.name\)\)/);
  assert.doesNotMatch(card,/record\.(location|affiliation)|scene-branch-label|scene-actions/);
  assert.match(card,/if\(!reorder&&canEdit\(\)\)info.append\(button\("編輯","button button-outline scene-card-edit",\(\)=>openEditor\(record,null,regionalGroup\?\.key\)\)\)/);
  assert.match(css,/\.scene-card \.scene-info\{[^}]*display:flex;align-items:center;justify-content:space-between/);
  const markup=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  assert.match(markup,/id="sceneViewerEdit" hidden>編輯/);
  assert.doesNotMatch(markup,/id="sceneViewerBranches"[^>]*><h3>分店／分部/);
  assert.match(js,/\$\("sceneViewerEdit"\).hidden=!canEdit\(\)/);
  assert.match(js,/openEditor\(viewRecord,null,viewGroup\?\.key\)/);
  assert.doesNotMatch(js.split('$("sceneViewerEdit").addEventListener("click"')[1].split("});")[0],/backProfile|viewer\.close/);
  assert.match(js,/sceneViewerLocation"\).textContent=viewGroup\?\.key===COMMON_SCENE_BRANCH\?"各館通用":viewGroup\?\.location\|\|sceneLocation\(viewRecord.location\)/);
  assert.equal((js.match(/renderSceneAffiliation\(/g)||[]).length,2);
});

test("scene photo paging yields to vertical reading when the viewer overflows",async()=>{
  const {shouldPageScenePhoto}=await import("../public/scenes.js");
  const fitting={scrollHeight:600,clientHeight:600},overflow={scrollHeight:900,clientHeight:600};
  assert.equal(shouldPageScenePhoto({deltaX:0,deltaY:50},fitting),true);
  assert.equal(shouldPageScenePhoto({deltaX:0,deltaY:50},overflow),false);
  assert.equal(shouldPageScenePhoto({deltaX:80,deltaY:5},overflow),true);
  const text={target:{closest:selector=>selector===".scene-viewer-description"?overflow:null},deltaX:0,deltaY:50};
  assert.equal(shouldPageScenePhoto(text,fitting),false);
  assert.equal(shouldPageScenePhoto({target:{closest:s=>s==="#sceneThumbnails"},deltaX:0,deltaY:60},fitting),false);
  assert.equal(shouldPageScenePhoto({...text,deltaX:90},fitting),true);
});

test("scene affiliation and region ranks are independent with stable new-record fallback",()=>{
  const records=[
    {id:"a",name:"A",location:"京川市",affiliation:"世鼎會",groupOrders:{faction:1,region:0}},
    {id:"b",name:"B",location:"京川市",affiliation:"世鼎會",groupOrders:{faction:0,region:1}},
    {id:"c",name:"C",location:"京川市",affiliation:"世鼎會"},
  ];
  assert.deepEqual(groupScenes(records,"faction")[0].entries.map(e=>e.id),["b","a","c"]);
  assert.deepEqual(groupScenes(records,"region")[0].entries.map(e=>e.id),["a","b","c"]);
  assert.deepEqual(records.map(e=>e.id),["a","b","c"]);
});

test("scene section order follows the faction directory, then geographic district order, without moving individual ranks",()=>{
  const records=[
    {name:"世鼎場景",affiliation:"世鼎會",location:"京川市・雲麓"},
    {name:"盛方場景",affiliation:"盛方會",location:"臨港市・月灣"},
    {name:"中城場景",affiliation:"世鼎會",location:"京川市・中城區"},
    {name:"未隸屬場景",location:"檳州市"}
  ];
  assert.deepEqual(groupScenes(records,"faction",["盛方會","世鼎會"]).map(g=>g.name),["盛方會","世鼎會","未隸屬"]);
  assert.deepEqual(groupScenes(records,"region",["京川市・中城區","京川市・雲麓","京川市","臨港市・月灣","臨港市","檳州市"]).map(g=>g.name),["京川市・中城區","京川市・雲麓","臨港市・月灣","檳州市"]);
});

test("a scene appears once in each primary or branch region, with independent ranks",()=>{
  const a={name:"甲",affiliation:"盛方會",location:"京川市・中城區",branches:[{name:"分部",location:"臨港市・月灣"},{name:"另店",location:"臨港市・月灣"}],regionOrders:{"京川市・中城區":1,"臨港市・月灣":0}};
  const b={name:"乙",affiliation:"盛方會",location:"臨港市・月灣",branches:[{name:"分部",location:"京川市・中城區"}],regionOrders:{"京川市・中城區":0,"臨港市・月灣":1}};
  assert.deepEqual(groupScenes([a,b],"region").map(g=>[g.name,g.entries.map(e=>e.name)]),[["京川市・中城區",["乙","甲"]],["臨港市・月灣",["甲","乙"]]]);
  assert.equal(groupScenes([a,b],"faction")[0].entries.length,2);
});

test("scene viewer edit sits beside download, including when no photo is available",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const js=readFileSync(new URL("../public/scenes.js",import.meta.url),"utf8");
  const scene=html.split('<dialog id="sceneViewer"')[1].split("</dialog>")[0];
  assert.doesNotMatch(scene.split("</header>")[0],/sceneViewerEdit/);
  assert.match(scene,/<div class="scene-viewer-actions"><div class="record-meta" id="sceneViewerCount"><\/div><button[^>]*id="sceneViewerEdit" hidden>編輯<\/button><button type="button" id="sceneDownload"/);
  assert.match(css,/\.scene-viewer-actions\{margin-left:auto\}/);
  assert.match(js,/\$\("sceneDownload"\).hidden=!p;/);
  assert.match(js,/downloadScenePNG\(photo\.downloadUrl,fallbackName\)/);
  assert.match(js,/captionSlot.hidden=!description;\s*if\(captionSlot.dataset.photoId!==p.id\)captionSlot.scrollTop=0/);
  assert.doesNotMatch(js,/\$\("sceneDownload"\).href/);
  assert.match(js,/const controls=\$\("sceneViewerControls"\);if\(controls\)controls.hidden=!p&&!canEdit\(\)/);
});

test("scene viewer overlays side arrows and scrolls sixteen thumbnails without moving the image stage",async()=>{
  const {readFileSync}=await import("node:fs");
  const {SCENE_PHOTO_LIMIT}=await import("../public/scene-regions.js");
  const {selectSceneThumbnail}=await import("../public/scenes.js");
  const markup=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.equal(SCENE_PHOTO_LIMIT,16);
  assert.match(markup,/id="scenePhotoCount">0 \/ 16 張/);
  assert.match(markup,/<div class="scene-viewer-image photo-stage"><button[^>]*id="scenePrev"[^>]*><svg[^>]*>[^<]*<polyline[^>]*\/><\/svg><\/button><img id="sceneViewerImage"[^>]*><button[^>]*id="sceneNext"[^>]*><svg[^>]*>[^<]*<polyline[^>]*\/><\/svg><\/button><\/div>/);
  assert.match(css,/\.scene-viewer-image\{[^}]*flex:0 0 auto;min-height:0/);
  assert.match(css,/\.photo-stage img\{[^}]*height:min\(100cqh,calc\(100cqw \* var\(--photo-height-ratio,1\)\)\);[^}]*object-fit:contain/);
  assert.match(css,/\.scene-viewer\{[^}]*max-height:min\(96dvh,100dvh - 20px\);overflow:hidden/);
  assert.match(css,/\.scene-viewer-caption-slot\{max-height:clamp\(40px,14dvh,150px\);margin:var\(--caption-gap\) 0 0;[^}]*overflow-y:auto/);
  assert.match(css,/:is\(#sceneThumbnails,#cgThumbnails\)\{[^}]*flex-wrap:nowrap;overflow-x:auto/);
  const children=Array.from({length:16},(_,i)=>({setAttribute(){},getBoundingClientRect(){return {left:i*100,right:i*100+80};}}));
  const strip={children,clientWidth:300,scrollLeft:0,getBoundingClientRect(){return {left:0,right:300};}};
  selectSceneThumbnail(strip,15);
  assert.equal(strip.scrollLeft,1283);
  const vertical={children:Array.from({length:16},(_,i)=>({setAttribute(){},getBoundingClientRect(){return {left:0,right:100,top:i*80,bottom:i*80+70};}})),clientWidth:110,clientHeight:300,scrollTop:0,scrollLeft:0,getBoundingClientRect(){return {left:0,right:110,top:0,bottom:300};}};
  selectSceneThumbnail(vertical,15);
  assert.equal(vertical.scrollTop,973);
});

test("scene viewer keeps photo count with the download controls and supports immersive mode",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const js=readFileSync(new URL("../public/scenes.js",import.meta.url),"utf8");
  assert.match(html,/<div class="record-meta" id="sceneViewerCount"><\/div>/);
  assert.match(css,/\.scene-viewer-pager\{display:none\}/);
  assert.match(js,/\$\("sceneViewerCount"\).hidden=!p/);
  assert.match(html,/id="sceneImmersive"[^>]*aria-pressed="false"/);
  assert.match(js,/viewer.classList.toggle\("scene-immersive",enabled\)/);
  assert.match(js,/selectSceneThumbnail\(\$\("sceneThumbnails"\),index\)/);
});

test("all viewers share the dialog surface, including the character preview strip",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(theme,/\.dialog\{background:#1c1e20/);
  assert.match(css,/\.lightbox-body\{[^}]*background:inherit/);
  assert.match(css,/\.lightbox-thumbnails\{[^}]*background:inherit/);
  assert.doesNotMatch(css,/\.(?:lightbox|cg-viewer|scene-viewer)\{[^}]*background:/);
  assert.match(css,/\.scene-viewer,\.cg-viewer\)>\.dialog-body\{[^}]*background:inherit;[^}]*container-type:inline-size/);
  assert.match(css,/\.scene-viewer-image\{[^}]*background:transparent;border-radius:0/);
  assert.match(css,/\.scene-viewer-caption\{[^}]*background:transparent/);
  assert.match(css,/:is\(#sceneThumbnails,#cgThumbnails\)\{[^}]*border-top:1px solid var\(--border\)/);
});

test("scene heading and metadata align left while the plain photo caption is centered",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(css,/\.scene-viewer-heading\{text-align:left;padding:0 0 clamp\(/);
  assert.match(css,/\.scene-viewer\{[^}]*height:fit-content;[^}]*max-height:min\(96dvh/);
  assert.match(css,/\.scene-viewer,\.cg-viewer\)>\.dialog-body\{[^}]*flex:1 1 0;min-height:0;overflow-y:auto/);
  assert.match(css,/\.scene-viewer-image\{[^}]*margin:clamp\(7px,1.4dvh,16px\) 0/);
  assert.match(css,/\.scene-viewer-meta\{[^}]*justify-content:flex-start;[^}]*text-align:left/);
  assert.match(css,/\.scene-viewer-meta-item\{[^}]*justify-content:flex-start/);
  assert.match(css,/\.scene-viewer-caption\{[^}]*border:0;background:transparent;[^}]*text-align:center/);
});

test("scene file heading links to its stable industry association and ignores stale title loads",async()=>{
  const {renderSceneIndustryTitle}=await import("../public/scenes.js");
  const doc={createElement:()=>({attrs:{},setAttribute(k,v){this.attrs[k]=v;},addEventListener(k,fn){this[k]=fn;}})};
  const container={ownerDocument:doc,children:[],set textContent(value){this.text=value;this.children=[];},replaceChildren(...nodes){this.children=nodes;}};
  const linked={id:"industry-id",name:"產業新名"},opened=[];
  await renderSceneIndustryTitle(container,{name:"場景舊名",industryId:linked.id},async id=>id===linked.id?linked:undefined,record=>opened.push(record.id));
  assert.equal(container.children[0].textContent,"場景舊名");
  assert.equal(container.children[0].attrs["aria-label"],"查看產業 產業新名");
  container.children[0].click();assert.deepEqual(opened,[linked.id]);
  await renderSceneIndustryTitle(container,{name:"獨立場景"},async()=>{throw Error("should not lookup");},()=>{});
  assert.equal(container.text,"獨立場景");assert.equal(container.children.length,0);
  let finish;const pending=renderSceneIndustryTitle(container,{name:"舊畫面",industryId:"industry-id"},()=>new Promise(r=>finish=r),()=>{});
  await renderSceneIndustryTitle(container,{name:"新畫面"},async()=>undefined,()=>{});
  finish(linked);await pending;assert.equal(container.text,"新畫面");assert.equal(container.children.length,0);
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const scene=html.split('<dialog id="sceneViewer"')[1].split("</dialog>")[0];
  assert.match(scene,/<h2>場景檔案<\/h2>/);
  assert.match(scene,/<h3 class="entry-name" id="sceneViewerTitle">/);
  assert.match(css,/\.scene-viewer-image\{[^}]*--stage-height:min\(78dvh,calc\(100cqw \* var\(--photo-height-ratio,\.6125\)\)\)/);
  assert.doesNotMatch(css,/90dvh - (?:350|390)px/);
  assert.match(css,/\.scene-viewer-image,\.cg-viewer-image\)\{\s*flex:0 1 auto;min-height:0/);
});

test("scene intro prioritizes custom text and inherited industry type, and its link underline remains steady",async()=>{
  const {sceneIntroduction}=await import("../public/scenes.js");
  const {readFileSync}=await import("node:fs");
  assert.equal(sceneIntroduction({description:" 自訂 ",industryType:"酒店"}),"自訂");
  assert.equal(sceneIntroduction({description:" ",industryType:"酒店"}),"酒店");
  assert.equal(sceneIntroduction({}),"");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  assert.match(css,/\.scene-industry-link:hover,\.scene-industry-link:focus-visible\{[^}]*text-underline-offset:5px/);
  assert.match(html,/簡介<textarea name="description"/);
  assert.match(html,/id="sceneViewerTitle"[^>]*><\/h3><p id="sceneViewerDescription"[^>]*><\/p><\/div><div class="scene-viewer-location scene-viewer-meta"/);
});

test("only overflowing scene and CG thumbnails may show a horizontal scrollbar",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(css,/\*\{scrollbar-width:none;/);
  assert.equal(css.match(/scrollbar-width:thin/g).length,1);
  assert.match(css,/:is\(#sceneThumbnails,#cgThumbnails\)\{[^}]*overflow-x:auto;overflow-y:hidden;[^}]*scrollbar-width:thin/);
  assert.doesNotMatch(css,/overflow-x:scroll/);
  assert.match(css,/\.lightbox-thumbnails\{[^}]*flex-wrap:nowrap;overflow-x:auto/);
  assert.match(css,/:is\(#sceneThumbnails,#cgThumbnails\)\{[^}]*overflow-x:auto/);
});


test("scene upload immediately previews original files, preserves category and shares the total limit",async()=>{
  const {readScenePhotoFiles}=await import("../public/scenes.js");
  const {releaseOriginalDraft}=await import("../public/original-photos.js");
  const file=(type,size)=>new Blob([new Uint8Array(size)],{type});
  const drafts=[{branchKey:"main",data:"existing"}],errors=[];
  try{
    const large=file("image/jpeg",2000000);
    await readScenePhotoFiles([file("image/png",12),large],drafts,async()=>{throw Error("No resize while picking");},errors,"bay");
    await readScenePhotoFiles([file("image/png",12)],drafts,async()=>{},errors,"common");
    assert.equal(drafts[2].originalFile,large);assert.match(drafts[2].previewUrl,/^blob:/);
    assert.deepEqual(drafts.map(p=>p.branchKey),["main","bay","bay","common"]);
    assert.deepEqual(errors,[]);
    await readScenePhotoFiles(Array(20).fill(file("image/png",12)),drafts,async()=>{},errors,"capital");
    assert.equal(drafts.length,16);
    assert.match(errors[0],/最多 16 張/);
  }finally{drafts.forEach(releaseOriginalDraft);}
});

test("scene draft sorting and removal operate only on the selected category",async()=>{
  const {readFileSync}=await import("node:fs");
  const code=readFileSync(new URL("../public/scenes.js",import.meta.url),"utf8");
  assert.match(code,/const matches=p=>activeKey===null\|\|p.branchKey===activeKey/);
  assert.match(code,/visible=drafts.filter\(matches\)/);
  assert.match(code,/slots=drafts.flatMap\(\(p,i\)=>matches\(p\)\?\[i\]:\[\]\)/);
  assert.match(code,/slots.forEach\(\(slot,j\)=>drafts\[slot\]=visible\[j\]\)/);
  assert.match(code,/drafts.splice\(drafts.indexOf\(p\),1\)/);
  assert.match(code,/key=record.branches.length\?branchEditor.activeKey\(\):null/);
  assert.match(code,/key=branchEditor.activeKey\(\)/);
  assert.doesNotMatch(code,/name:"未分類"/);
});


test("scene PNG download converts at stored dimensions and preserves the server filename",async()=>{
  const {downloadScenePNG}=await import("../public/scenes.js");
  const stored=new Blob(["webp"],{type:"image/webp"});
  const png=new Blob(["png"],{type:"image/png"});
  let clicked=false,removed=false,closed=false,released=false,drawn=false,exported=false;
  const bitmap={width:1600,height:980,close(){closed=true;}};
  const canvas={getContext(){return {drawImage(image,x,y){assert.equal(image,bitmap);assert.equal(x,0);assert.equal(y,0);drawn=true;}};},toBlob(cb,type){assert.equal(this.width,1600);assert.equal(this.height,980);assert.equal(type,"image/png");cb(png);exported=true;}};
  const link={click(){clicked=true;assert.equal(this.download,"瀾庭-8.png");assert.equal(this.href,"blob:download");},remove(){removed=true;}};
  await downloadScenePNG("/api/scene-photos/id/download","fallback",{
    fetchPhoto:async url=>{assert.equal(url,"/api/scene-photos/id/download");return {ok:true,blob:async()=>stored,headers:new Headers({"Content-Disposition":"attachment; filename*=UTF-8''"+encodeURIComponent("瀾庭-8.webp")})};},
    decodeImage:async blob=>{assert.equal(blob,stored);return bitmap;},
    doc:{createElement:tag=>tag==="canvas"?canvas:link,body:{append(el){assert.equal(el,link);}}},
    urls:{createObjectURL(blob){assert.equal(blob,png);return "blob:download";},revokeObjectURL(url){assert.equal(url,"blob:download");released=true;}},
    schedule:fn=>fn()
  });
  assert.ok(clicked&&removed&&closed&&released&&drawn&&exported);
});

test("scene PNG download keeps existing PNG bytes without conversion and reports HTTP errors",async()=>{
  const {downloadScenePNG}=await import("../public/scenes.js");
  const png=new Blob(["original"],{type:"image/png"});
  const link={click(){assert.equal(this.download,"場景-1.png");},remove(){}};
  await downloadScenePNG("/image","場景-1",{
    fetchPhoto:async()=>({ok:true,blob:async()=>png,headers:new Headers()}),
    decodeImage:async()=>assert.fail("PNG must not be re-encoded"),
    doc:{createElement:tag=>{assert.equal(tag,"a");return link;},body:{append(){}}},
    urls:{createObjectURL(blob){assert.equal(blob,png);return "blob:original";},revokeObjectURL(){}},schedule:fn=>fn()
  });
  await assert.rejects(downloadScenePNG("/missing","場景",{fetchPhoto:async()=>({ok:false})}),/無法取得場景照片/);
});

test("scene cards use the higher density preview, not the original, on high DPI screens",async()=>{
  const {sceneCardSource}=await import("../public/scenes.js");
  const photo={url:"/preview",coverUrl:"/thumb/640",originalUrl:"/original"};
  assert.equal(sceneCardSource(photo,1),photo.coverUrl);
  assert.equal(sceneCardSource(photo,3),photo.url);
  assert.equal(sceneCardSource({url:photo.url},1),photo.url);
});
