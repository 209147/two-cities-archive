import {test} from "node:test";
import assert from "node:assert/strict";
import {showArchiveField} from "../public/archive-display.js";
test("empty fields are hidden in read-only mode but retained in editor",()=>{
  for(const value of [undefined,null,"","  \n"]){assert.equal(showArchiveField(value,false),false);assert.equal(showArchiveField(value,true),true);}
  for(const value of ["無家族","中立","0","尚未設定",0])assert.equal(showArchiveField(value,false),true);
});
