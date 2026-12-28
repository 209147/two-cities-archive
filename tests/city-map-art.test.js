import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {MAP_SEEDS} from "../public/map-places.js";
import {CITY_CROPS,CITY_MAP_ART,cityMapArt,cityMapMarker,OVERVIEW_MAP_ART,mapFitRect} from "../public/city-map-art.js";
import {resolveCityArtwork,artworkMarker,defaultCityMarkers} from "../public/map-art-editor.js";
test("all four city views are native 2:1 crops of one map with calibrated interactive districts",()=>{
  assert.equal(Object.keys(CITY_CROPS).length,4);
  for(const [name,art] of Object.entries(CITY_MAP_ART)){
    const crop=CITY_CROPS[name];
    assert.equal(art.width/art.height,2);
    assert.ok(existsSync(new URL("../public/"+art.src.slice(2),import.meta.url)));
    for(const [district,[cx,cy]] of Object.entries(crop.markers)){
      const m=cityMapMarker(art,district);
      assert.ok(m.left>0&&m.left<100&&m.top>0&&m.top<100&&m.custom);
      assert.equal(m.left,(cx-crop.rect[0])/art.width*100);assert.equal(m.top,(cy-crop.rect[1])/art.height*100);
      assert.ok(cityMapMarker(OVERVIEW_MAP_ART,district,name));
    }
    if(name!=="檳州市")assert.deepEqual(Object.keys(art.plaques).sort(),MAP_SEEDS.filter(p=>p.city===name).map(p=>p.name).sort());
  }
  assert.ok(existsSync(new URL("../public/"+OVERVIEW_MAP_ART.src.slice(2),import.meta.url)));
  assert.equal(Object.keys(OVERVIEW_MAP_ART.plaques).length,32);
  assert.equal(cityMapArt("未設定"),null);
  assert.equal(cityMapMarker(OVERVIEW_MAP_ART,"南沙","京川市"),null);
});
test("new Binzhou art replaces only the prior exact uploaded revision and keeps new uploads editable",()=>{
  const legacy={revision:"e02f313d-40f9-4929-b7ba-8a483fba0e6c",src:"/old.webp",width:1672,height:941,markers:[]};
  assert.deepEqual(resolveCityArtwork("檳州市",legacy),cityMapArt("檳州市"));
  assert.equal(resolveCityArtwork("檳州市",{...legacy,revision:"new"}).src,"/old.webp");
  const art=cityMapArt("檳州市"),markers=defaultCityMarkers("檳州市");
  assert.equal(markers.length,8);
  assert.equal(artworkMarker({...art,markers},"南沙").custom,true);
});
test("custom city artwork preserves its aspect ratio in the equal-height city frame",()=>{
  assert.deepEqual(mapFitRect(480,240,2),{left:0,top:0,width:100,height:100});
  assert.deepEqual(mapFitRect(100,100,2),{left:25,top:0,width:50,height:100});
  assert.deepEqual(mapFitRect(400,100,2),{left:0,top:25,width:100,height:50});
});
