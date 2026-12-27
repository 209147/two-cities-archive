import {test} from "node:test";
import assert from "node:assert/strict";
import {MAP_SEEDS,mapDirectory,placeKey,placeRelations,mapBusinessRelations,QINGLING_DISTRICTS} from "../public/map-places.js";
test("map preserves supplied city and district names, and custom descriptions do not replace map coordinates",()=>{
  const saved=[{name:"月灣",city:"臨港市",intro:"港灣娛樂區",saved:true},{name:"北門",city:"青陵市",saved:true}];
  const entries=mapDirectory(saved,[{city:"青陵市"},{city:"京川市"},{city:"海外"}]);
  const bay=entries.find(p=>p.name==="月灣");
  assert.equal(bay.intro,"港灣娛樂區");assert.equal(bay.x,1172);assert.equal(bay.seed,true);
  assert.equal(entries.filter(p=>p.name==="京川市").length,1);
  assert.ok(entries.some(p=>p.name==="青陵市"&&!p.city&&p.bounds));
  assert.ok(entries.some(p=>p.name==="北門"&&p.city==="青陵市"));
  assert.equal(MAP_SEEDS.length,27);
  for(const district of MAP_SEEDS.filter(p=>p.city)){
    const [x,y,w,h]=MAP_SEEDS.find(p=>p.name===district.city).bounds;
    assert.ok(district.x>=x&&district.x<=x+w&&district.y>=y&&district.y<=y+h);
    assert.ok(x>=0&&y>=0&&x+w<=1619&&y+h<=971);
  }
});
test("automatic relations distinguish city-level characters, area locations, and ambiguous district names",()=>{
  const directory=mapDirectory([{name:"月灣",city:"青陵市"}]);
  const bay=directory.find(p=>p.name==="月灣"&&p.city==="臨港市");
  const city=directory.find(p=>p.name==="臨港市"&&!p.city);
  const data={characters:[{id:"p",city:"臨港市"},{id:"q",city:"京川市"}],
    factions:[{id:"f",base:"京川市",outposts:"臨港市・月灣\n京川市・中城區"}],
    industries:[{id:"i",location:"臨港市・月灣"},{id:"j",location:"青陵市・月灣"},{id:"k",location:"月灣"}],
    events:[{id:"e",location:"臨港市・月灣"}]};
  const r=placeRelations(bay,directory,data);
  assert.deepEqual(r.characters,[]);assert.deepEqual(r.factions.map(e=>e.id),["f"]);
  assert.deepEqual(r.industries.map(e=>e.id),["i"]);assert.deepEqual(r.events.map(e=>e.id),["e"]);
  assert.deepEqual(placeRelations(city,directory,data).characters.map(e=>e.id),["p"]);
  assert.deepEqual(placeRelations(city,directory,data).industries.map(e=>e.id),["i"]);
  assert.notEqual(placeKey(bay),placeKey({city:"青陵市",name:"月灣"}));
});

test("map city navigation keeps the three story cities in order, never exposes overseas, and retains later cities",async()=>{
  const {mapCityOptions}=await import("../public/map-places.js");
  const entries=mapDirectory([{name:"海外",city:""},{name:"北嶺",city:""},{name:"某地",city:"海外"}],[{city:"海外"},{city:"青陵市"}]);
  assert.deepEqual(mapCityOptions(entries).map(p=>p.name),["京川市","臨港市","青陵市","北嶺"]);
  assert.equal(entries.some(p=>p.name==="海外"||p.city==="海外"),false);
});

test("map business index shows only geographically matched factions and industries",()=>{
  const directory=mapDirectory();
  const bay=directory.find(p=>p.name==="月灣");
  const city=directory.find(p=>p.name==="臨港市"&&!p.city);
  const data={
    characters:[{id:"p",city:"臨港市"}],
    factions:[{id:"f",base:"臨港市",outposts:"臨港市・月灣"},{id:"g",base:"臨港市"},{id:"h",intro:"曾前往月灣"}],
    industries:[{id:"i",location:"臨港市・月灣"},{id:"j",location:"京川市",intro:"客人來自月灣"}],
    events:[{id:"e",location:"臨港市・月灣"}]
  };
  const result=mapBusinessRelations(bay,directory,data);
  assert.deepEqual(Object.keys(result),["factions","industries"]);
  assert.deepEqual(result.factions.map(r=>r.id),["f"]);
  assert.deepEqual(result.industries.map(r=>r.id),["i"]);
  assert.deepEqual(mapBusinessRelations(city,directory,data).factions.map(r=>r.id),["f","g"]);
});

test("Qingling has eight editable district descriptions with calibrated image coordinates",()=>{
  const expected=["陵央","蒼梧","辭寧","茗香","棲霧","文祥","久駒","落啼"];
  const directory=mapDirectory();
  assert.deepEqual(QINGLING_DISTRICTS.map(p=>p.name),expected);
  assert.deepEqual(directory.filter(p=>p.city==="青陵市").map(p=>p.name),expected);
  for(const district of directory.filter(p=>p.city==="青陵市")){
    assert.ok(district.seed&&district.intro&&district.details);
    assert.ok(Number.isFinite(district.x)&&Number.isFinite(district.y));
  }
  const revised=mapDirectory([{name:"陵央",city:"青陵市",intro:"自訂介紹",saved:true}]);
  const central=revised.find(p=>p.name==="陵央");
  assert.equal(central.intro,"自訂介紹");
  assert.equal(central.seed,true);
  assert.ok(central.details.includes("市政府"));
});

test("all sixteen twin-city districts include supplied geographic details while retaining coordinates and edits",()=>{
  const directory=mapDirectory();
  for(const city of ["京川市","臨港市"]){
    const districts=directory.filter(p=>p.city===city);
    assert.equal(districts.length,8);
    for(const district of districts){
      assert.ok(district.details&&district.intro&&Number.isFinite(district.x)&&Number.isFinite(district.y));
    }
  }
  const central=directory.find(p=>p.name==="中城區");
  assert.ok(central.details.includes("跨國集團"));
  assert.ok(central.details.includes("市政府、法院"));
  const bay=directory.find(p=>p.name==="月灣");
  assert.equal(bay.details,"夜店、酒吧、高級酒店、私人會所、濱海商圈");
  const revised=mapDirectory([{name:"月灣",city:"臨港市",details:"自訂內容",intro:"自訂介紹",saved:true}]).find(p=>p.name==="月灣");
  assert.equal(revised.details,"自訂內容");
  assert.equal(revised.intro,"自訂介紹");
  assert.equal(revised.x,bay.x);
  const blank=mapDirectory([{name:"月灣",city:"臨港市",intro:" ",details:"自訂內容",saved:true}]).find(p=>p.name==="月灣");
  assert.equal(blank.intro,bay.intro);
  assert.equal(blank.details,"自訂內容");
});

test("whole map labels for the three cities are static, but district hotspots remain clickable",async()=>{
  const {mapHotspotPlaces}=await import("../public/map-places.js");
  const directory=mapDirectory();
  assert.equal(mapHotspotPlaces(directory).length,24);
  assert.ok(mapHotspotPlaces(directory).every(p=>p.city));
  for(const name of ["京川市","臨港市","青陵市"])assert.equal(mapHotspotPlaces(directory,{name}).length,8);
});

test("only districts without an interactive map retain a separate selection entry",async()=>{
  const {mapUnmappedDistricts}=await import("../public/map-places.js");
  const directory=mapDirectory([{name:"北門",city:"青陵市"},{name:"新市",city:""},{name:"北區",city:"新市"}]);
  const city=name=>directory.find(p=>!p.city&&p.name===name);
  assert.deepEqual(mapUnmappedDistricts(directory,city("京川市")),[]);
  assert.deepEqual(mapUnmappedDistricts(directory,city("臨港市")),[]);
  assert.deepEqual(mapUnmappedDistricts(directory,city("青陵市")).map(p=>p.name),["北門"]);
  assert.deepEqual(mapUnmappedDistricts(directory,city("新市")).map(p=>p.name),["北區"]);
  assert.deepEqual(mapUnmappedDistricts(directory,null),[]);
});

test("uploaded city map has independent markers and unplaced districts",async()=>{
  const {defaultCityMarkers,resolveCityArtwork,artworkMarker,mapPoint}=await import("../public/map-art-editor.js");
  const {mapUnmappedDistricts}=await import("../public/map-places.js");
  const places=mapDirectory([{name:"蘭洲市",city:""},{name:"南沙",city:"蘭洲市"},{name:"帆汀",city:"蘭洲市"}]);
  const current=places.find(p=>p.name==="蘭洲市");
  assert.equal(resolveCityArtwork("蘭洲市"),null);
  const art=resolveCityArtwork("蘭洲市",{src:"/api/map-art/image/test",width:1600,height:900,markers:[{name:"南沙",x:32,y:50}]});
  assert.equal(artworkMarker(art,"南沙").left,32);
  assert.equal(artworkMarker(art,"南沙").custom,true);
  assert.deepEqual(mapUnmappedDistricts(places,current,art).map(p=>p.name),["帆汀"]);
  const builtin=resolveCityArtwork("京川市");
  assert.equal(defaultCityMarkers("京川市").length,8);
  assert.equal(artworkMarker(builtin,"中城區").left,defaultCityMarkers("京川市").find(p=>p.name==="中城區").x);
  assert.deepEqual(mapPoint({left:10,top:20,width:200,height:100},110,110),{x:50,y:90});
});

test("industry branches connect the same record to every matching district without duplication",()=>{
  const directory=mapDirectory(),industry={id:"i",name:"錦陵莊",location:"青陵市・辭寧",branches:[{name:"中城館",location:"京川市・中城區"},{name:"分館",location:"京川市・中城區"}]};
  const data={industries:[industry]};
  assert.deepEqual(mapBusinessRelations(directory.find(p=>p.name==="中城區"),directory,data).industries,[industry]);
  assert.deepEqual(mapBusinessRelations(directory.find(p=>p.name==="辭寧"),directory,data).industries,[industry]);
  assert.deepEqual(mapBusinessRelations(directory.find(p=>p.name==="月灣"),directory,data).industries,[]);
});
