import {test} from "node:test";
import assert from "node:assert/strict";
import {createGroupTransition} from "../public/group-transition.js";
test("group transitions resolve immediately for reduced motion",async()=>{
  let called=0;
  const t=createGroupTransition({animate(){throw Error("must not animate");}},{reduced:()=>true});
  await t.run(()=>called++);
  assert.equal(called,1);
});
test("rapid grouping changes cancel stale commits",async()=>{
  const animations=[],calls=[];
  const t=createGroupTransition({animate(){
    let resolve,reject;
    const finished=new Promise((a,b)=>{resolve=a;reject=b;});
    const a={finished,cancel:()=>reject(Error("cancelled")),resolve};animations.push(a);return a;
  }},{reduced:()=>false});
  const first=t.run(()=>calls.push("first"));
  const second=t.run(()=>calls.push("second"));
  animations[1].resolve();
  await Promise.resolve();await Promise.resolve();
  assert.deepEqual(calls,["second"]);
  animations[2].resolve();await Promise.all([first,second]);
});
