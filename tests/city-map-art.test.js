import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {MAP_SEEDS} from "../public/map-places.js";
import {cityMapArt,cityMapMarker} from "../public/city-map-art.js";
test("all 24 districts have calibrated markers in dedicated map assets",()=>{
  for(const city of MAP_SEEDS.filter(p=>!p.city)){
    const art=cityMapArt(city.name);
    assert.ok(art.width>city.bounds[2]&&art.height>city.bounds[3]);
    assert.ok(existsSync(new URL("../public/"+art.src.slice(2),import.meta.url)));
    const names=MAP_SEEDS.filter(p=>p.city===city.name).map(p=>p.name);
    assert.deepEqual(Object.keys(art.plaques).sort(),names.sort());
    for(const name of names){
      const m=cityMapMarker(art,name);
      assert.ok(m.left-m.width/2>=0&&m.left+m.width/2<=100);
      assert.ok(m.top-m.height/2>=0&&m.top+m.height/2<=100);
    }
  }
  assert.equal(cityMapArt(undefined),null);
  assert.equal(cityMapArt("未設定"),null);
});
