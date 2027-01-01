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

test("city profile returns when no district is selected and offers city editing",async()=>{
  const {readFileSync}=await import("node:fs");
  const source=readFileSync(new URL("../public/map-places.js",import.meta.url),"utf8");
  const render=source.slice(source.indexOf("  function render(){"),source.indexOf("  function placeDetail("));
  assert.ok(render.indexOf("mapContent.append(map)")<render.indexOf("mapContent.append(areas)"));
  assert.match(render,/const detailPlace=place\|\|current;/);
  assert.match(render,/if\(detailPlace\)mapContent.append\(placeDetail\(detailPlace,!detailPlace.city\)\)/);
  assert.ok(source.indexOf('content.append(el("footer","archive-profile-footer"')<source.indexOf('detail.append(detailActions)'));
  assert.match(source,/if\(remove\)actions.prepend\(remove\);\s*actions.append\(cancel\);/);
  assert.match(source,/城市介紹/);
  assert.match(source,/button\("刪除城市","button button-danger"/);
  assert.match(source,/api\("\/api\/map-cities",\{method:"DELETE"/);
});

test("deleted city cannot reappear from saved places, seeds, or characters",()=>{
  const entries=mapDirectory([{name:"測試市",city:""},{name:"測試區",city:"測試市"}],[{city:"測試市"},{city:"青陵市"}],["測試市","青陵市"]);
  assert.ok(!entries.some(p=>["測試市","青陵市"].includes(p.city||p.name)));
  assert.ok(entries.some(p=>p.name==="京川市"));
});

test("new city provides one editable district tab, ignores unused rows and rejects incomplete or duplicated districts",async()=>{
  const {cityCreationPayload,DEFAULT_CITY_REGIONS,MAX_CITY_REGIONS}=await import("../public/map-places.js");
  assert.equal(DEFAULT_CITY_REGIONS,1);assert.ok(MAX_CITY_REGIONS>DEFAULT_CITY_REGIONS);
  assert.deepEqual(cityCreationPayload(" 測試市 ",[{name:" 北區 ",intro:"介紹",details:"地標"},{name:""},{name:"南區",intro:"",details:""},{name:" "}]),{name:"測試市",regions:[{name:"北區",intro:"介紹",details:"地標"},{name:"南區",intro:"",details:""}],intro:"",details:""});
  assert.throws(()=>cityCreationPayload("測試市",[{name:"",intro:"未填名稱"}]),/名稱/);
  assert.throws(()=>cityCreationPayload("測試市",[{name:"北區"},{name:"北區"}]),/重複/);
  assert.throws(()=>cityCreationPayload("海外",[]),/城市名稱/);
  assert.throws(()=>cityCreationPayload("測試市",Array.from({length:MAX_CITY_REGIONS+1},()=>({}))),/30/);
  const {readFileSync}=await import("node:fs");
  const source=readFileSync(new URL("../public/map-places.js",import.meta.url),"utf8");
  assert.match(source,/writeRegions\(Array.from\(\{length:DEFAULT_CITY_REGIONS\}/);
  assert.match(source,/button\("＋ 新增區域","button button-outline",\(\)=>\{if\(busy\)return;appendRegion/);
  assert.match(source,/api\("\/api\/map-cities",\{method:"POST",body\}\)/);
  assert.match(source,/row\.box\.hidden=!active/);
  assert.match(source,/selectRegion\(rows\.length-1\)/);
});

test("legacy city descriptions remain stored without displaying city profiles",()=>{
  for(const name of ["京川市","臨港市","青陵市"]){
    const city=mapDirectory().find(p=>p.name===name&&!p.city);
    assert.ok(city.intro.length>50&&city.details.length>50);
    const empty=mapDirectory([{name,city:"",intro:"",details:" ",saved:true}]).find(p=>p.name===name&&!p.city);
    assert.equal(empty.intro,city.intro);assert.equal(empty.details,city.details);
    const custom=mapDirectory([{name,city:"",intro:"自訂城市介紹",details:"自訂地標",saved:true}]).find(p=>p.name===name&&!p.city);
    assert.equal(custom.intro,"自訂城市介紹");assert.equal(custom.details,"自訂地標");
  }
});

test("map editors retain fixed footer save and cancel plus header close",async()=>{
  const {readFileSync}=await import("node:fs");
  const js=readFileSync(new URL("../public/map-places.js",import.meta.url),"utf8"),html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  assert.match(js,/const cancel=button\("取消","button button-outline",\(\)=>placeDialog\.querySelector\("\.dialog-header \[data-close\]"\)\.click\(\)\)/);
  assert.match(js,/footer\.append\(message,actions\);form\.append\(scroll,footer\)/);
  assert.match(html,/data-close="mapArtEditor">取消<\/button>/);
  assert.match(html,/data-close="mapPlaceEditor"[^>]*>×<\/button>/);
  assert.match(html,/data-close="mapArtEditor"[^>]*>×<\/button>/);
  assert.match(js,/function mayClosePlace\(/);
});

test("map city and district introductions remain stacked with a shared profile footer",async()=>{
 const {readFileSync}=await import("node:fs");
 const map=readFileSync(new URL("../public/map-places.js",import.meta.url),"utf8");
 const archive=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
 const profile=archive.slice(archive.indexOf("function renderPlaceProfile"),archive.indexOf("function lookupCity"));
 assert.match(map,/\[\[place\.city\?"區域介紹":"城市介紹",place\.intro\],\["地理環境／重要地標",place\.details\]\]/);
 assert.doesNotMatch(map,/mountDisplayTextTabs|mountEditorTextTabs/);
 assert.match(map,/content\.append\(el\("footer","archive-profile-footer","— End of record\. —"\)\)/);
 assert.match(profile,/section\(layout.content,record\.city\?"區域介紹":"城市介紹",record\.intro\);\s*section\(layout.content,"地理環境／重要地標",record\.details\);/);
 assert.match(profile,/archive-profile-footer/);
});

test("saved city order takes priority and new cities append; hidden cities stay excluded",async()=>{
  const {mapCityOptions,regionDirectoryOrder}=await import("../public/map-places.js");
  const places=mapDirectory([{name:"檳州市",city:""},{name:"新市",city:""},{name:"海外",city:""}],[],["臨港市"],["檳州市","青陵市","臨港市","京川市"]);
  assert.deepEqual(mapCityOptions(places).map(p=>p.name),["檳州市","青陵市","京川市","新市"]);
  assert.deepEqual(regionDirectoryOrder(places).filter(name=>!name.includes("・")),["檳州市","青陵市","京川市","新市","海外"]);
});
