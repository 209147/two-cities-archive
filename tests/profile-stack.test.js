import {test} from "node:test";
import assert from "node:assert/strict";
import {createProfileStack} from "../public/profile-stack.js";
function dialog(name){
  return {name,open:false,scrollTop:0,showModal(){assert.equal(this.open,false);this.open=true;},close(){this.open=false;}};
}
test("A -> B -> C keeps the last two profile windows, then closing C reveals B",()=>{
  const a=dialog("character slot 1"),b=dialog("character slot 2");
  const stack=createProfileStack();
  stack.open(a,()=>a.profile="A");a.scrollTop=400;
  stack.open(b,()=>b.profile="B");b.scrollTop=200;
  assert.deepEqual(stack.active().map(d=>d.profile),["A","B"]);
  assert.equal(a.scrollTop,400);
  stack.open(a,()=>a.profile="C");
  assert.deepEqual(stack.active().map(d=>d.profile),["B","C"]);
  assert.equal(b.scrollTop,200);
  a.close();
  assert.deepEqual(stack.active().map(d=>d.profile),["B"]);
  b.close();assert.deepEqual(stack.active(),[]);
});
test("faction and character windows share the same limit and can be reopened in reverse",()=>{
  const a=dialog("A"),b=dialog("B"),f=dialog("Faction");
  const stack=createProfileStack();
  stack.open(a);stack.open(f);assert.deepEqual(stack.active(),[a,f]);
  stack.open(b);assert.equal(a.open,false);assert.deepEqual(stack.active(),[f,b]);
  stack.open(f);assert.deepEqual(stack.active(),[b,f]);
  f.close();assert.deepEqual(stack.active(),[b]);
});
test("protected in-flight window is not retired until closing is permitted",()=>{
  const a=dialog("A"),b=dialog("B"),c=dialog("C");let blocked=true;
  const stack=createProfileStack({canClose:d=>d!==a||!blocked});
  stack.open(a);stack.open(b);
  assert.equal(stack.open(c),false);assert.deepEqual(stack.active(),[a,b]);
  blocked=false;assert.equal(stack.open(c),true);assert.deepEqual(stack.active(),[b,c]);
});
