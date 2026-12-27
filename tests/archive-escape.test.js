import {test} from "node:test";
import assert from "node:assert/strict";
import {handleArchiveEscape} from "../public/archive-escape.js";
const key=(extra={})=>({key:"Escape",defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...extra});
test("Escape cancels only the foremost active action, falling back when it is absent",()=>{
  const calls=[];const e=key();
  assert.equal(handleArchiveEscape(e,[()=>{calls.push("menu");return false;},()=>{calls.push("editor");return true;},()=>{calls.push("page");return true;}]),true);
  assert.deepEqual(calls,["menu","editor"]);assert.equal(e.defaultPrevented,true);
});
test("Escape respects nested menu handlers, input composition and held keys",()=>{
  let calls=0;const cancel=()=>{calls++;return true;};
  for(const event of [key({defaultPrevented:true}),key({isComposing:true}),key({keyCode:229}),key({key:"Enter"}),key({repeat:true})])handleArchiveEscape(event,[cancel]);
  assert.equal(calls,0);
});
test("Escape without an active action is a no-op",()=>{
  const e=key();assert.equal(handleArchiveEscape(e,[()=>false]),false);assert.equal(e.defaultPrevented,false);
});
