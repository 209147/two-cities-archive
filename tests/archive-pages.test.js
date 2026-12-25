import {test} from "node:test";
import assert from "node:assert/strict";
import {compareEvents} from "../public/archive-pages.js";
test("event chronology uses displayed dates, then undated labels",()=>{
  const dates=[
    {title:"late",time:"2026-12-26 12:30"},
    {title:"custom",time:"2026-12-24 08:30",sortTime:"2027-12-24T08:30"},
    {title:"early",time:"2026年12月26日"},
    {title:"undated",time:"後日談"},
    {title:"mid",time:"2026/12/26 08:00"}
  ];
  assert.deepEqual([...dates].sort(compareEvents).map(e=>e.title),["custom","early","mid","late","undated"]);
  assert.deepEqual([...dates].sort((a,b)=>compareEvents(a,b,"desc")).map(e=>e.title),["late","mid","early","custom","undated"]);
});

test("manual character and member order survives renames and appends new entries",async()=>{
  const {orderCharacters,orderMembers}=await import("../public/archive-pages.js");
  assert.deepEqual(orderCharacters([{id:"a",name:"A",directoryOrder:1},{id:"b",name:"Z",directoryOrder:0},{id:"c",name:"B"}]).map(f=>f.id),["b","a","c"]);
  assert.deepEqual(orderMembers({name:"甲會",memberOrder:["y","x","deleted"]},[{id:"x",name:"A",faction:"甲會"},{id:"y",name:"Z",faction:"甲會"},{id:"n",name:"B",faction:"甲會"},{id:"other",name:"A",faction:"乙會"}]).map(c=>c.id),["y","x","n"]);
});
