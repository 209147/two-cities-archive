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

test("archive directories use explicit order, keep normal defaults, and append new records",async()=>{
  const {orderArchiveEntries}=await import("../public/archive-pages.js");
  const events=[{id:"a",title:"A",time:"2026-01-02"},{id:"b",title:"B",time:"2026-01-01"}];
  assert.deepEqual(orderArchiveEntries("events",events).map(e=>e.id),["b","a"]);
  assert.deepEqual(orderArchiveEntries("events",[{...events[0],directoryOrder:0},{...events[1],directoryOrder:1},{id:"c",title:"C",time:"2025-01-01"}]).map(e=>e.id),["a","b","c"]);
  for(const kind of ["factions","industries"]){
    const entries=[{id:"a",name:"A",directoryOrder:1},{id:"b",name:"Z",directoryOrder:0},{id:"c",name:"B"}];
    assert.deepEqual(orderArchiveEntries(kind,entries).map(e=>e.id),["b","a","c"]);
  }
});

test("industry detail expands after the selected card's responsive row",async()=>{
  const {expandedRowEnd}=await import("../public/archive-pages.js");
  assert.equal(expandedRowEnd(0,7,3),2);
  assert.equal(expandedRowEnd(4,7,3),5);
  assert.equal(expandedRowEnd(6,7,3),6);
  assert.equal(expandedRowEnd(2,5,2),3);
  assert.equal(expandedRowEnd(3,5,1),3);
});
