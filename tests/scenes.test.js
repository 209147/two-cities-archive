import {test} from "node:test";
import assert from "node:assert/strict";
import {sceneLocation,groupScenes} from "../public/scenes.js";
test("scenes normalize and group by location in city order",()=>{
  assert.equal(sceneLocation("京川市 / 雲麓"),"京川市・雲麓");
  const groups=groupScenes([{location:"青陵市・茗香"},{location:"京川市・雲麓"},{location:"京川市 雲麓"},{location:"臨港市・月灣"}]);
  assert.deepEqual(groups.map(g=>g.name),["京川市・雲麓","臨港市・月灣","青陵市・茗香"]);
  assert.equal(groups[0].entries.length,2);
});

test("scenes can group by affiliation independently of location, leaving unassigned scenes visible",()=>{
  const records=[{name:"A",location:"京川市・雲麓",affiliation:"世鼎會"},{name:"B",location:"臨港市・月灣",affiliation:" 世鼎會 "},{name:"C",location:"京川市・雲麓"}];
  assert.deepEqual(groupScenes(records,"faction").map(g=>[g.name,g.entries.length]),[["世鼎會",2],["未隸屬",1]]);
  assert.deepEqual(groupScenes(records,"region").map(g=>[g.name,g.entries.length]),[["京川市・雲麓",2],["臨港市・月灣",1]]);
});
