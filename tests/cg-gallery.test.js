import {test} from "node:test";
import assert from "node:assert/strict";
import {filterCGEntries,mergeCGOrder} from "../public/cg-gallery.js";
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
