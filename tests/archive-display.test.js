import {test} from "node:test";
import assert from "node:assert/strict";
import {showArchiveField} from "../public/archive-display.js";
test("empty fields are hidden in read-only mode but retained in editor",()=>{
  for(const value of [undefined,null,"","  \n"]){assert.equal(showArchiveField(value,false),false);assert.equal(showArchiveField(value,true),true);}
  for(const value of ["無家族","中立","0","尚未設定",0])assert.equal(showArchiveField(value,false),true);
});

test("member names reserve three characters without changing their stored text",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(css,/\.linked-members>\.character-mention\{[^}]*min-inline-size:3em;[^}]*text-align-last:justify/);
});

test("character alias is included in the shared form and search fields and shown next to the character name only when set",async()=>{
  const {readFileSync}=await import("node:fs");
  const js=readFileSync(new URL("../public/app.js",import.meta.url),"utf8");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  assert.match(js,/const fields = \["name","role","alias","city"/);
  assert.match(js,/for\(const value of \[\.\.\.splitCharacterField\("alias",c\.alias\),c\.age\]\.filter\(hasArchiveValue\)\)title\.append/);
  const fields=html.match(/<form id="editForm"[^>]*>\s*<div class="form-grid">([^]*?)<div class="block-label">/)?.[1];
  assert.deepEqual([...fields.matchAll(/name="([^"]+)"/g)].map(m=>m[1]),["name","role","alias","persona","age","city","family","faction"]);
  assert.match(js,/for\(const f of \["persona","city","family","faction"\]\)/);
});

test("character empty narrative sections use the same placeholder as other archives",async()=>{
  const {readFileSync}=await import("node:fs");
  const app=readFileSync(new URL("../public/app.js",import.meta.url),"utf8");
  const archive=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  assert.match(app,/richText\(c\[f\]\|\|"尚未設定"\)/);
  assert.match(archive,/richText\(value\|\|"尚未設定"\)/);
  assert.doesNotMatch(app,/這個人很懶/);
});
