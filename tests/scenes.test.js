import {test} from "node:test";
import assert from "node:assert/strict";
import {sceneLocation,groupScenes} from "../public/scenes.js";
test("scenes normalize and group by location in city order",()=>{
  assert.equal(sceneLocation("京川市 / 雲麓"),"京川市・雲麓");
  const groups=groupScenes([{location:"青陵市・茗香"},{location:"京川市・雲麓"},{location:"京川市 雲麓"},{location:"臨港市・月灣"}]);
  assert.deepEqual(groups.map(g=>g.name),["京川市・雲麓","臨港市・月灣","青陵市・茗香"]);
  assert.equal(groups[0].entries.length,2);
});
