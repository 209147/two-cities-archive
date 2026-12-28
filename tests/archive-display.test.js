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
