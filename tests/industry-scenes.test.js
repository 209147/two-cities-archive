import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import worker from "../src/worker.js";
class D1 {
  constructor(){this.db=new DatabaseSync(":memory:");this.db.exec("PRAGMA foreign_keys=ON");this.db.exec(readFileSync(new URL("../migrations/0001_archive.sql",import.meta.url),"utf8"));}
  prepare(sql){const db=this.db,build=(params=[])=>({bind:(...ps)=>build(ps),first:async()=>db.prepare(sql).get(...params)??null,all:async()=>({results:db.prepare(sql).all(...params)}),run:async()=>db.prepare(sql).run(...params)});return build();}
  async batch(stmts){this.db.exec("BEGIN");try{const results=[];for(const s of stmts)results.push(await s.all());this.db.exec("COMMIT");return results;}catch(e){this.db.exec("ROLLBACK");throw e;}}
}
async function setup(){
  const env={DB:new D1(),EDIT_PASSWORD:crypto.randomUUID(),SESSION_SECRET:crypto.randomUUID()+crypto.randomUUID(),ASSETS:{fetch:async()=>new Response("static")}};
  const origin="https://archive.example";let cookie="";
  async function request(path,method="GET",body){
    const headers={"Origin":origin,"X-Archive-Client":"1","CF-Connecting-IP":"192.0.2.2",Cookie:cookie};
    if(body!==undefined)headers["Content-Type"]="application/json";
    return worker.fetch(new Request(origin+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),env);
  }
  const login=await request("/api/login","POST",{password:env.EDIT_PASSWORD});assert.equal(login.status,200);cookie=login.headers.get("set-cookie").split(";")[0];return request;
}
const newIndustry=(name)=>({name,location:"臨港市・月灣"});
const newScene=(name)=>({name,location:"臨港市・月灣"});
async function create(request,path,body){const r=await request(path,"POST",body);assert.equal(r.status,201,await r.clone().text());return (await r.json()).id;}
async function scenes(request){return (await (await request("/api/scenes")).json()).entries;}
test("industry and scene use one shared photo record, including automatic matching and renames",async()=>{
  const req=await setup();
  const industryId=await create(req,"/api/industries",newIndustry("VANTA"));
  const stage=await (await req("/api/scenes/photos/stage","POST",{mime:"image/webp",data:btoa("RIFFxxxxWEBPxxxxxxx")})).json();
  const sceneId=await create(req,"/api/scenes",{scene:newScene("VANTA"),photos:[{stageId:stage.stageId,caption:"入口"}]});
  let scene=(await scenes(req))[0];assert.equal(scene.industryId,industryId);
  const photo=scene.photos[0];assert.equal(photo.caption,"入口");assert.equal((await req(photo.url)).status,200);
  // Saving from the industry side updates exactly the same scene and photo.
  assert.equal((await req("/api/scenes","POST",{scene:{...newScene("VANTA"),id:sceneId,industryId},photos:[{id:photo.id,caption:"更新入口"}]})).status,200);
  assert.equal((await req("/api/industries","POST",{...newIndustry("VANTA 新名"),id:industryId})).status,200);
  assert.equal((await req("/api/scenes","POST",{scene:{...newScene("VANTA 場景新名"),id:sceneId},photos:[{id:photo.id}]})).status,200);
  scene=(await scenes(req))[0];assert.equal(scene.industryId,industryId);assert.equal(scene.photos[0].id,photo.id);assert.equal(scene.photos[0].caption,"更新入口");
  assert.equal((await req("/api/industries/"+industryId,"DELETE")).status,200);
  scene=(await scenes(req))[0];assert.equal(scene.industryId,null);assert.equal(scene.photos[0].id,photo.id);
});
test("explicit industry upload creates one scene; ambiguous names are not linked automatically",async()=>{
  const req=await setup();
  const a=await create(req,"/api/industries",newIndustry("同名"));
  const b=await create(req,"/api/industries",newIndustry("同名"));
  const id=await create(req,"/api/scenes",{scene:newScene("同名"),photos:[]});
  assert.equal((await scenes(req))[0].industryId,null);
  const linked=await req("/api/scenes","POST",{scene:{...newScene("同名"),id,industryId:a},photos:[]});assert.equal(linked.status,200);
  assert.equal((await req("/api/scenes","POST",{scene:{...newScene("第二個場景"),industryId:a},photos:[]})).status,409);
  assert.equal((await req("/api/scenes","POST",{scene:{...newScene("同名"),id,industryId:b},photos:[]})).status,409);
  const second=await create(req,"/api/scenes",{scene:{...newScene("第二個場景"),industryId:b},photos:[]});
  assert.equal((await scenes(req)).find(s=>s.id===second).industryId,b);
  assert.equal((await req("/api/scenes/"+second,"DELETE")).status,200);
  const industries=(await (await req("/api/industries")).json()).entries;assert.equal(industries.length,2);
});

test("new industry and its staged scene photos publish together, without a prior industry save",async()=>{
  const req=await setup();
  const stage=await (await req("/api/scenes/photos/stage","POST",{mime:"image/webp",data:btoa("RIFFxxxxWEBPxxxxxxx")})).json();
  assert.equal((await scenes(req)).length,0);
  assert.equal((await (await req("/api/industries")).json()).entries.length,0);
  const input={...newIndustry("新產業"),owner:"盛方會",sceneDraft:{scene:{location:"京川市",affiliation:"舊隸屬",branches:[]},photos:[{stageId:stage.stageId,caption:"門口"}]}};
  const invalid=await req("/api/industries","POST",{...input,sceneDraft:{...input.sceneDraft,photos:[{stageId:crypto.randomUUID()}]}});
  assert.equal(invalid.status,400);
  assert.equal((await (await req("/api/industries")).json()).entries.length,0);
  assert.equal((await scenes(req)).length,0);
  const industryId=await create(req,"/api/industries",input);
  const [scene]=await scenes(req);
  assert.equal(scene.industryId,industryId);assert.equal(scene.name,"新產業");
  assert.equal(scene.affiliation,"盛方會");assert.equal(scene.location,"臨港市・月灣");assert.equal(scene.photos[0].caption,"門口");
  assert.equal((await req(scene.photos[0].url)).status,200);
  assert.equal((await (await req("/api/industries")).json()).entries.length,1);
});
test("saving a new industry with photos appends to its unique existing scene and inherits industry metadata",async()=>{
  const req=await setup();
  const stage=async()=> (await (await req("/api/scenes/photos/stage","POST",{mime:"image/webp",data:btoa("RIFFxxxxWEBPxxxxxxx")})).json()).stageId;
  const sceneId=await create(req,"/api/scenes",{scene:{...newScene("既有場景"),affiliation:"原隸屬"},photos:[{stageId:await stage(),caption:"原圖"}]});
  const old=(await scenes(req))[0].photos[0];
  const industryId=await create(req,"/api/industries",{...newIndustry("既有場景"),location:"京川市・中城區",owner:"新隸屬",sceneDraft:{scene:{location:"京川市",affiliation:"新隸屬"},photos:[{stageId:await stage(),caption:"新圖"}]}});
  const entries=await scenes(req);assert.equal(entries.length,1);
  const [scene]=entries;assert.equal(scene.id,sceneId);assert.equal(scene.industryId,industryId);assert.equal(scene.location,"京川市・中城區");assert.equal(scene.affiliation,"新隸屬");
  assert.deepEqual(scene.photos.map(p=>p.caption),["原圖","新圖"]);assert.equal(scene.photos[0].id,old.id);
});
test("new industry editor stages photos inline and includes them in the single save request",()=>{
  const source=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  assert.doesNotMatch(source,/儲存並添加場景照片|addIndustryScene/);
  assert.match(source,/input\.id="newIndustrySceneInput"/);
  assert.match(source,/readScenePhotoFiles\(files,drafts,compressPhoto,errors,key\)/);
  assert.match(source,/body\.sceneDraft=\{scene:/);
});
test("neutral industry affiliation is inherited without requiring a faction record and appears in the scene picker",async()=>{
  const {industrySceneAffiliation}=await import("../public/archive-pages.js");
  const {sceneAffiliationOptions}=await import("../public/scenes.js");
  assert.equal(industrySceneAffiliation([]," 中立 "),"中立");
  assert.equal(industrySceneAffiliation([{name:"盛方會"}],"盛方集團"),"盛方會");
  assert.equal(industrySceneAffiliation([],"未知集團"),"");
  assert.deepEqual(sceneAffiliationOptions([]),["中立"]);
  assert.deepEqual(sceneAffiliationOptions(["世鼎會","中立"]),["世鼎會","中立"]);
});
test("industry inline scene photo upload shares the sixteen-photo limit with the scene API",async()=>{
  const req=await setup(),photos=[];
  for(let i=0;i<17;i++){
    const stage=await (await req("/api/scenes/photos/stage","POST",{mime:"image/webp",data:btoa("RIFFxxxxWEBPxxxxxxx")})).json();
    photos.push({stageId:stage.stageId,caption:String(i+1)});
  }
  const input={...newIndustry("十六張場景"),sceneDraft:{scene:{location:"臨港市・月灣"},photos}};
  assert.equal((await req("/api/industries","POST",input)).status,400);
  assert.equal((await (await req("/api/industries")).json()).entries.length,0);
  const industryId=await create(req,"/api/industries",{...input,sceneDraft:{...input.sceneDraft,photos:photos.slice(0,16)}});
  const [scene]=await scenes(req);assert.equal(scene.industryId,industryId);assert.equal(scene.photos.length,16);
  assert.equal(scene.photos[15].caption,"16");
});

test("existing industry editor omits photos, and existing scene edit stays in the fixed footer",()=>{
  const source=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  const editor=source.slice(source.indexOf("function openEditor(kind"),source.indexOf("function mayClose(id"));
  assert.match(editor,/if\(!record\?\.id\)appendIndustrySceneSection\(root,record\)/);
  const detail=source.slice(source.indexOf("function drawIndustrySceneSection"),source.indexOf("function refreshIndustrySceneSections"));
  assert.match(detail,/host.append\(heading\);[\s\S]*host.append\(strip\);/);
  assert.match(detail,/strip.append\(node\("p","scene-gallery-branch-label"/);
  assert.ok(detail.indexOf('strip.append(gallery)')<detail.indexOf('node("div","industry-scene-actions")'));
  assert.match(detail,/const edit=btn\(scene\?"編輯場景照片":"＋ 添加場景照片"/);
  assert.match(detail,/if\(scene&&footer\)\{edit\.classList\.add\("industry-scene-footer-edit"\);footer\.append\(edit\);footer\.hidden=false;\}/);
  assert.match(detail,/else\{const actions=node\("div","industry-scene-actions"\);actions\.append\(edit\);host\.append\(actions\);\}/);
  assert.doesNotMatch(detail,/heading\.append\(btn\(scene\?/);
});

test("linked scene locations and region order follow industry edits; independent scenes keep their locations",async()=>{
 const req=await setup();
 const industryId=await create(req,"/api/industries",{name:"已連結產業",location:"臨港市・月灣"});
 const linkedId=await create(req,"/api/scenes",{scene:{name:"已連結產業",location:"京川市・中城區",industryId},photos:[]});
 const independentId=await create(req,"/api/scenes",{scene:{name:"獨立場景",location:"京川市・雲麓"},photos:[]});
 assert.equal((await scenes(req)).find(s=>s.id===linkedId).location,"臨港市・月灣");
 assert.equal((await req("/api/industries","POST",{id:industryId,name:"已連結產業",location:"青陵市・辭寧"})).status,200);
 const entries=await scenes(req);assert.equal(entries.find(s=>s.id===linkedId).location,"青陵市・辭寧");assert.equal(entries.find(s=>s.id===independentId).location,"京川市・雲麓");
 const res=await req("/api/scenes/order","POST",{dimension:"region",groups:[{name:"青陵市・辭寧",ids:[linkedId]},{name:"京川市・雲麓",ids:[independentId]}]});assert.equal(res.status,200,await res.clone().text());
});

import {sceneLocation} from "../public/scene-regions.js";
import {scenePhotoGroups} from "../public/scene-branches.js";
test("scene addresses collapse mixed separators, retaining legacy branch photo assignments",()=>{
  for(const separator of ["•","．","・","‧","・•"," · ","."]){
    assert.equal(sceneLocation("京川市"+separator+"新原"),"京川市・新原");
    assert.equal(sceneLocation("外地市"+separator+"市區"),"外地市・市區");
  }
  const record={name:"測試",location:"京川市",branches:[{name:"新原館",location:"京川市•新原"}],photos:[{branchKey:'legacy:["新原館","京川市・•新原"]'}]};
  assert.equal(scenePhotoGroups(record)[1].photos.length,1);
});
test("linked scene editor patches only changed industry fields and rejects stale data",async()=>{
  const req=await setup(),industry={name:"測試產業",type:"測試類型",owner:"盛方會",location:"京川市•新原",intro:"保留介紹",branchIntro:"保留據點內容",mainName:"本館",branches:[{name:"分館",location:"臨港市・月灣",key:"a"},{name:"二館",location:"青陵市•辭寧",key:"b"}]};
  const industryId=await create(req,"/api/industries",industry);
  const id=await create(req,"/api/scenes",{scene:{...newScene(industry.name),industryId},photos:[]});
  const [original]=await scenes(req);
  const save=scene=>req("/api/scenes","POST",{scene,photos:[]});
  const load=async()=>(await (await req("/api/industries")).json()).entries[0];
  const edited={...original,id,location:"青陵市・城區",affiliation:"墨宸集團",branches:[{name:"不應更名",location:"京川市・西區",key:"a"},{name:"二館",location:"青陵市・辭寧",key:"b"}],industryChanges:{location:true,affiliation:true,branchLocations:["a"]}};
  const result=await save(edited);
  assert.equal(result.status,200,await result.clone().text());
  const updated=await load();
  assert.equal(updated.owner,"墨宸集團");assert.equal(updated.location,"青陵市・城區");
  assert.deepEqual(updated.branches,[{...industry.branches[0],location:"京川市・西區"},industry.branches[1]]);
  for(const k of ["type","name","intro","branchIntro","mainName"])assert.equal(updated[k],industry[k]);
  const [scene]=await scenes(req);
  assert.equal(scene.affiliation,updated.owner);assert.equal(scene.location,updated.location);assert.deepEqual(scene.branches,updated.branches);
  assert.equal((await save({...edited,affiliation:"過期隸屬"})).status,409);
  assert.equal((await save({...scene,location:"不應修改",affiliation:"",industryChanges:{affiliation:true}})).status,200);
  assert.equal((await load()).owner,"");assert.equal((await load()).location,updated.location);
  assert.equal((await save({...original,location:"舊地址",affiliation:"舊隸屬"})).status,200);
  assert.equal((await load()).owner,"");assert.equal((await load()).location,updated.location);
  const independentId=await create(req,"/api/scenes",{scene:newScene("獨立場景"),photos:[]});
  assert.equal((await save({...edited,id:independentId,industryUpdatedAt:(await load()).updated_at})).status,409);
  assert.equal((await load()).owner,"");
});
test("adding photos from an industry can explicitly update the new linked scene metadata",async()=>{
  const req=await setup(),industryId=await create(req,"/api/industries",newIndustry("尚未有場景"));
  const [industry]=(await (await req("/api/industries")).json()).entries;
  const scene={name:industry.name,location:industry.location,affiliation:"新隸屬",industryId,industryUpdatedAt:industry.updated_at,industryChanges:{affiliation:true}};
  await create(req,"/api/scenes",{scene,photos:[]});
  assert.equal((await scenes(req))[0].affiliation,"新隸屬");
});

test("public gallery counts distinguish scene records and CG entries from photos and covers",async()=>{
  const DB=new D1();
  const counts=async()=>{
    const res=await worker.fetch(new Request("https://archive.example/api/gallery-counts"),{DB});
    assert.equal(res.status,200);
    return res.json();
  };
  assert.deepEqual(await counts(),{scenes:0,cg:0});
  DB.db.exec("INSERT INTO scenes (id,name,location,created_at,updated_at) VALUES ('s','客廳','京川市','','')");
  DB.db.exec("INSERT INTO cg_work_covers (work_id,mime,payload,updated_at) VALUES ('w','image/webp','','')");
  assert.deepEqual(await counts(),{scenes:1,cg:0});
  DB.db.exec("INSERT INTO cg_entries (id,mime,payload,position,created_at,updated_at) VALUES ('a','image/webp','',1,'',''),('b','image/webp','',2,'','')");
  assert.deepEqual(await counts(),{scenes:1,cg:2});
});
