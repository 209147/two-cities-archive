import {test} from "node:test";
import assert from "node:assert/strict";
import {sceneLocation,groupScenes} from "../public/scenes.js";
test("scenes normalize and group by location in city order",()=>{
  assert.equal(sceneLocation("京川市 / 雲麓"),"京川市・雲麓");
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
  assert.match(js,/installCardCarousel\(preview,preview,photos/);
  assert.doesNotMatch(css,/\.scene-preview:hover img/);
  assert.match(css,/\.scene-preview img\{[^}]*position:absolute;[^}]*pointer-events:none/);
  assert.match(css,/\.scene-count\{[^}]*z-index:2;[^}]*pointer-events:none/);
});
