import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {movePhotoRecord,photoSortScrollSpeed,attachPhotoSort} from "../public/photo-sort.js";

test("moving a photo to another position preserves the complete record and intermediate order",()=>{
  const a={id:"a",caption:"大門",frameX:30,frameZoom:160},b={id:"b",caption:"大廳"},c={data:"new",caption:"宴會廳"},d={id:"d"};
  const photos=[a,b,c,d];
  assert.equal(movePhotoRecord(photos,0,3),true);
  assert.deepEqual(photos,[b,c,d,a]);
  assert.equal(photos[3],a);
  assert.equal(movePhotoRecord(photos,3,1),true);
  assert.deepEqual(photos,[b,a,c,d]);
  assert.equal(movePhotoRecord(photos,2,2),false);
  assert.equal(movePhotoRecord(photos,2,-1),false);
  assert.equal(movePhotoRecord(photos,5,1),false);
});
test("drag autoscroll increases only near either viewport edge",()=>{
  assert.equal(photoSortScrollSpeed(300,100,500),0);
  assert.ok(photoSortScrollSpeed(110,100,500)<0);
  assert.ok(photoSortScrollSpeed(490,100,500)>0);
  assert.equal(photoSortScrollSpeed(500,500,500),0);
});
function fixture(){
  let hit=null,frame=null,rendered=0,allowed=true;
  const win={getComputedStyle:()=>({overflowY:"visible",gridTemplateColumns:"100px 100px"}),requestAnimationFrame:fn=>{frame=fn;return 1},cancelAnimationFrame:()=>{frame=null},innerHeight:800};
  const doc={defaultView:win,createElement:()=>make(),elementFromPoint:()=>hit};
  function make(){
    const classes=new Set(),events={};let capture=null;
    return {ownerDocument:doc,children:[],dataset:{},isConnected:true,classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)},append(el){this.children.push(el);el.parentElement=this;},setAttribute(){},querySelectorAll:()=>[],addEventListener:(name,fn)=>events[name]=fn,setPointerCapture:id=>capture=id,hasPointerCapture:id=>capture===id,releasePointerCapture:()=>capture=null,emit(name,options={}){events[name]({isPrimary:true,button:0,pointerId:1,pointerType:"touch",currentTarget:this,clientX:10,clientY:10,preventDefault(){},stopPropagation(){},...options})},closest(){return this}};
  }
  const list=make(),tile=make(),preview=make(),target=make();
  list.append(tile);list.append(target);tile.append(preview);target.dataset.photoSortIndex="2";
  const records=[{id:"a"},{id:"b"},{id:"c"}];
  const handle=attachPhotoSort({list,tile,preview,index:0,records,render:()=>rendered++,canSort:()=>allowed});
  return {list,tile,preview,handle,target,records,hit:el=>hit=el,rendered:()=>rendered,frame:()=>frame,disable:()=>allowed=false};
}
test("touching photo itself scrolls naturally; dragging handle changes order only on release",()=>{
  const f=fixture();f.hit(f.target);
  f.preview.emit("pointerdown");f.preview.emit("pointermove",{clientX:80});f.preview.emit("pointerup",{clientX:80});
  assert.equal(f.rendered(),0);
  f.handle.emit("pointerdown");f.handle.emit("pointermove",{clientX:80});
  assert.equal(f.target.classList.contains("photo-sort-target"),true);
  assert.equal(f.rendered(),0);
  f.handle.emit("pointerup",{clientX:80});
  assert.deepEqual(f.records.map(p=>p.id),["b","c","a"]);
  assert.equal(f.rendered(),1);
  assert.equal(f.target.classList.contains("photo-sort-target"),false);
  assert.equal(f.tile.classList.contains("photo-sort-dragging"),false);
  assert.equal(f.frame(),null);
});
test("canceling, dropping outside, or locking save does not change order",()=>{
  for(const reason of ["cancel","outside","lock"]){
    const f=fixture();f.hit(f.target);
    f.handle.emit("pointerdown");f.handle.emit("pointermove",{clientX:80});
    if(reason==="cancel")f.handle.emit("pointercancel");
    if(reason==="outside"){f.hit(null);f.handle.emit("pointerup",{clientX:80});}
    if(reason==="lock"){f.disable();f.handle.emit("pointerup",{clientX:80});}
    assert.deepEqual(f.records.map(p=>p.id),["a","b","c"]);assert.equal(f.rendered(),0);
  }
});
test("photo sorting is installed for character portraits, GIFs, scene and industry photos; captions remain optional",()=>{
  const app=readFileSync(new URL("../public/app.js",import.meta.url),"utf8"),scene=readFileSync(new URL("../public/scenes.js",import.meta.url),"utf8"),industry=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8"),css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(app,/attachPhotoSort\(\{list,tile,preview:crop,index:i,records:state.photos/);
  assert.match(app,/attachPhotoSort\(\{list,tile,preview:img,index:i,records:state.gifs/);
  assert.match(scene,/attachPhotoSort\(\{list,tile:item,preview:img,index:i,records:visible/);
  assert.match(industry,/renderScenePhotoDrafts\(list,count,drafts,busy,draw/);
  assert.match(scene,/node\("label","scene-caption-label","圖片說明"\)/);
  assert.doesNotMatch(scene,/圖片說明（選填）/);
  assert.match(css,/\.photo-sort-handle\{[^}]*touch-action:none/);
  assert.match(css,/\*\{scrollbar-width:none;-ms-overflow-style:none\}/);
  assert.match(css,/\*::-webkit-scrollbar\{display:none;width:0;height:0\}/);
  assert.doesNotMatch(css,/scrollbar-color:(?:auto|#465965|#62717a)/);
});
