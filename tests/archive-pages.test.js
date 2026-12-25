import {test} from "node:test";
import assert from "node:assert/strict";
import {compareEvents} from "../public/archive-pages.js";
test("event chronology handles dates, times and custom labels with explicit sort time",()=>{
  const dates=[
    {title:"late",time:"2026-12-26 12:30"},
    {title:"custom",time:"序章",sortTime:"2026-12-24T08:30"},
    {title:"early",time:"2026年12月26日"},
    {title:"undated",time:"後日談"},
    {title:"mid",time:"2026/12/26 08:00"}
  ];
  assert.deepEqual([...dates].sort(compareEvents).map(e=>e.title),["custom","early","mid","late","undated"]);
  assert.deepEqual([...dates].sort((a,b)=>compareEvents(a,b,"desc")).map(e=>e.title),["late","mid","early","custom","undated"]);
});
