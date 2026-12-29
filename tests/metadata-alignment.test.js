import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8").replace(/\/\*[\s\S]*?\*\//g,"");
const rules=selector=>[...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m=>m[1].trim().split(",").map(s=>s.trim()).includes(selector)).map(m=>m[2]).join(";");
test("paired detail and editor grids independently top-align their contents",()=>{
  for(const selector of [".detail-meta",".entry-meta",".entry-meta-item",".map-relations",".cross-relations",".industry-location-grid",".form-grid",".entry-form-grid",".cg-editor-classification"]){assert.match(rules(selector),/align-items:start/,selector);}
  assert.match(rules(".entry-meta"),/minmax\(0,1fr\)/);assert.match(rules(".entry-meta-item"),/align-content:start/);assert.match(rules(".entry-meta-item"),/overflow-wrap:anywhere/);
});
test("CG and scene navigation use different symbols and works expand in the cover grid",()=>{
  assert.match(rules("[data-tab=cg] .archive-tab-symbol::after"),/clip-path:polygon/);
  assert.match(rules(".cg-work-expanded"),/grid-column:1\/-1/);
  const source=readFileSync(new URL("../public/cg-gallery.js",import.meta.url),"utf8");
  assert.match(source,/selected\.after\(expanded\)/);assert.match(source,/selectedWork===id\?null:id/);
  assert.doesNotMatch(source,/系列聯動/);
});
