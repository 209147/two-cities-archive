import {test} from "node:test";
import {randomBytes} from "node:crypto";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import worker from "../src/worker.js";

class LocalD1 {
  constructor(){this.db=new DatabaseSync(":memory:");this.db.exec("PRAGMA foreign_keys = ON");this.db.exec(readFileSync(new URL("../migrations/0001_archive.sql",import.meta.url),"utf8"));}
  prepare(sql){const db=this.db;const build=(params=[])=>({bind:(...ps)=>build(ps),first:async()=>db.prepare(sql).get(...params)??null,all:async()=>({results:db.prepare(sql).all(...params)}),run:async()=>db.prepare(sql).run(...params)});return build();}
  async batch(stmts){this.db.exec("BEGIN");try{const results=[];for(const stmt of stmts)results.push(await stmt.all());this.db.exec("COMMIT");return results;}catch(e){this.db.exec("ROLLBACK");throw e;}}
}
const base="https://archive.example";
function makeEnv(){return {DB:new LocalD1(),EDIT_PASSWORD:randomBytes(24).toString("hex"),SESSION_SECRET:randomBytes(32).toString("hex"),ASSETS:{fetch:async()=>new Response("static")}};}
function call(env,path,method="GET",body,cookie,origin=base){
  const headers={"Origin":origin,"X-Archive-Client":"1","CF-Connecting-IP":"192.0.2.1"};
  if(body!==undefined)headers["Content-Type"]="application/json";
  if(cookie)headers.Cookie=cookie;
  return worker.fetch(new Request(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),env);
}
test("scene branch rows persist, survive legacy edits, validate and clear independently",async()=>{
  const env=makeEnv();
  const login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  assert.equal(login.status,200);
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const scene={name:"測試場景",location:"京川市",branches:[{name:"臨港分部",location:"臨港市・月灣"}]};
  const save=scene=>call(env,"/api/scenes","POST",{scene,photos:[]},cookie);
  const read=async()=> (await (await call(env,"/api/scenes")).json()).entries;
  const create=await save(scene);assert.equal(create.status,201);
  const id=(await create.json()).id;
  assert.deepEqual((await read())[0].branches,scene.branches);
  assert.equal((await save({id,name:scene.name,location:scene.location})).status,200);
  assert.deepEqual((await read())[0].branches,scene.branches);
  assert.equal((await save({...scene,id,branches:[{name:"",location:"京川市"}]})).status,400);
  assert.equal((await save({...scene,id,branches:Array(31).fill(scene.branches[0])})).status,400);
  assert.equal((await save({...scene,id,branches:[]})).status,200);
  assert.deepEqual((await read())[0].branches,[]);
  assert.equal((await save({...scene,id})).status,200);
  assert.equal((await call(env,"/api/scenes/"+id,"DELETE",undefined,cookie)).status,200);
  assert.deepEqual(await read(),[]);
  assert.equal(env.DB.db.prepare("SELECT count(*) AS n FROM scene_branches").get().n,0);
});

test("scene regional order saves each branch region independently and rejects stale memberships",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const create=async(name,location,branch)=> (await (await call(env,"/api/scenes","POST",{scene:{name,location,branches:[{name:"分部",location:branch}]},photos:[]},cookie)).json()).id;
  const a=await create("甲","京川市・中城區","臨港市・月灣"), b=await create("乙","臨港市・月灣","京川市・中城區");
  const save=groups=>call(env,"/api/scenes/order","POST",{dimension:"region",groups},cookie);
  assert.equal((await save([{name:"京川市・中城區",ids:[a,b]},{name:"臨港市・月灣",ids:[b,a]}])).status,200);
  const records=(await (await call(env,"/api/scenes")).json()).entries;
  assert.deepEqual(records.find(r=>r.id===a).regionOrders,{"京川市・中城區":0,"臨港市・月灣":1});
  assert.deepEqual(records.find(r=>r.id===b).regionOrders,{"京川市・中城區":1,"臨港市・月灣":0});
  assert.equal((await save([{name:"京川市・中城區",ids:[a]},{name:"臨港市・月灣",ids:[a,b]}])).status,409);
});


import {sceneBranchKey,scenePhotoGroups,MAIN_SCENE_BRANCH,COMMON_SCENE_BRANCH,sceneBranchOptions,inferScenePhotoBranch} from "../public/scene-branches.js";
test("existing branch captions are grouped without modifying photos; unknown captions stay visible",()=>{
  const record={name:"測試會所",location:"京川市・雲麓",branches:[{name:"測試會所・臨港館",location:"臨港市・月灣"}],photos:[
    {id:"a",caption:"京川館．大門"},{id:"b",caption:"臨港館．會所內"},{id:"c",caption:"不明地點"}]};
  const groups=scenePhotoGroups(record);
  assert.deepEqual(groups.map(g=>[g.name,g.photos.map(p=>p.id)]),[["京川館",["a"]],["臨港館",["b"]],["通用背景",["c"]]]);
  assert.equal(record.photos[0].branchKey,undefined);
});
test("scene photos retain branch assignment across rename, reorder, legacy save and branch removal",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const branch={name:"測試會所・臨港館",location:"臨港市・月灣"};
  const industry={name:"測試會所",location:"京川市・雲麓",owner:"測試勢力",branches:[branch]};
  const i=await (await call(env,"/api/industries","POST",industry,cookie)).json();
  const stage=async()=> (await (await call(env,"/api/scenes/photos/stage","POST",{mime:"image/webp",data:btoa("RIFFxxxxWEBPxxxxxxx")},cookie)).json()).stageId;
  const [a,b,c]=await Promise.all([stage(),stage(),stage()]);
  const scene={name:industry.name,location:industry.location,industryId:i.id,branches:[branch]};
  const created=await call(env,"/api/scenes","POST",{scene,photos:[{stageId:a,caption:"京川館．大門"},{stageId:b,caption:"臨港館．內部"},{stageId:c,caption:"未標示"}]},cookie);
  assert.equal(created.status,201);scene.id=(await created.json()).id;
  const read=async()=> (await (await call(env,"/api/scenes")).json()).entries[0];
  const branchKey=sceneBranchKey(branch);
  const renamed={key:branchKey,name:"測試會所・月灣館",location:"臨港市・海晏"};
  assert.equal((await call(env,"/api/industries","POST",{...industry,id:i.id,branches:[renamed]},cookie)).status,200);
  let record=await read();assert.deepEqual(record.branches,[renamed]);
  assert.equal(record.photos.find(p=>p.id===a).branchKey,MAIN_SCENE_BRANCH);
  assert.equal(record.photos.find(p=>p.id===b).branchKey,branchKey);
  assert.deepEqual(scenePhotoGroups(record).map(g=>[g.name,g.photos.map(p=>p.id)]),[["京川館",[a]],["月灣館",[b]],["通用背景",[c]]]);
  assert.equal((await call(env,"/api/scenes","POST",{scene,photos:[{id:c,branchKey:branchKey},{id:b},{id:a}]},cookie)).status,200);
  record=await read();assert.equal(record.photos[0].branchKey,branchKey);assert.equal(record.photos[1].branchKey,branchKey);
  assert.equal((await call(env,"/api/industries","POST",{...industry,id:i.id,branches:[]},cookie)).status,200);
  record=await read();assert.equal(record.photos.length,3);assert.deepEqual(scenePhotoGroups(record).find(g=>g.key===COMMON_SCENE_BRANCH).photos.map(p=>p.id),[c,b]);
});

test("main hall names persist independently of branches and appear in the main photo group",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const scene={name:"獨立場景",location:"京川市",mainName:"中城本館",branches:[{name:"月灣館",location:"臨港市・月灣"}]};
  const save=scene=>call(env,"/api/scenes","POST",{scene,photos:[]},cookie);
  const created=await save(scene);assert.equal(created.status,201);const {id}=await created.json();
  const read=async()=> (await (await call(env,"/api/scenes")).json()).entries.find(r=>r.id===id);
  assert.equal((await read()).mainName,"中城本館");
  assert.equal(scenePhotoGroups(await read())[0].name,"中城本館");
  assert.equal((await save({id,name:scene.name,location:scene.location})).status,200);
  assert.equal((await read()).mainName,"中城本館");
  assert.equal((await save({...scene,id,mainName:""})).status,200);
  assert.equal((await read()).mainName,"");
});
test("linked scene inherits the industry's main hall name, preserving its main branch key",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const industry={name:"名稱同步測試",location:"臨港市・南埠",mainName:"南埠旗艦館",branches:[{name:"月灣館",location:"臨港市・月灣"}]};
  const created=await call(env,"/api/industries","POST",industry,cookie);assert.equal(created.status,201);const {id}=await created.json();
  const linked=await call(env,"/api/scenes","POST",{scene:{name:industry.name,location:industry.location,industryId:id},photos:[]},cookie);assert.equal(linked.status,201);
  const read=async()=> (await (await call(env,"/api/scenes")).json()).entries[0];
  assert.equal((await read()).mainName,industry.mainName);
  assert.equal(scenePhotoGroups(await read())[0].key,MAIN_SCENE_BRANCH);
  assert.equal((await call(env,"/api/industries","POST",{...industry,id,mainName:"南埠本館"},cookie)).status,200);
  assert.equal(scenePhotoGroups(await read())[0].name,"南埠本館");
  const {mainName,...legacy}=industry;
  assert.equal((await call(env,"/api/industries","POST",{...legacy,id},cookie)).status,200);
  assert.equal((await read()).mainName,"南埠本館");
});

test("common background is always last, independent of branch counts and legacy inference",()=>{
  const main={name:"酒行",location:"臨港市・南埠",photos:[{id:"old",caption:"室內"},{id:"common",branchKey:COMMON_SCENE_BRANCH}]};
  assert.deepEqual(scenePhotoGroups(main).map(g=>[g.key,g.photos.map(p=>p.id)]),[[MAIN_SCENE_BRANCH,["old"]],[COMMON_SCENE_BRANCH,["common"]]]);
  assert.equal(sceneBranchOptions(main).at(-1).name,"通用背景");
  const multi={...main,branches:[{name:"京川館",location:"京川市"}]};
  assert.equal(inferScenePhotoBranch(multi,{caption:"室內"}),COMMON_SCENE_BRANCH);
  assert.deepEqual(scenePhotoGroups(multi).at(-1).photos.map(p=>p.id),["old","common"]);
});
test("common photo assignment persists after saving and branch removal",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const stage=await (await call(env,"/api/scenes/photos/stage","POST",{mime:"image/webp",data:btoa("RIFFxxxxWEBPxxxxxxx")},cookie)).json();
  const scene={name:"共用圖測試",location:"臨港市",branches:[{name:"京川館",location:"京川市"}]};
  const created=await call(env,"/api/scenes","POST",{scene,photos:[{stageId:stage.stageId,branchKey:COMMON_SCENE_BRANCH,caption:"室內"}]},cookie);
  assert.equal(created.status,201);scene.id=(await created.json()).id;
  const read=async()=> (await (await call(env,"/api/scenes")).json()).entries.find(r=>r.id===scene.id);
  let record=await read();assert.equal(record.photos[0].branchKey,COMMON_SCENE_BRANCH);
  assert.equal((await call(env,"/api/scenes","POST",{scene:{...scene,branches:[]},photos:[{id:record.photos[0].id}]},cookie)).status,200);
  record=await read();assert.equal(scenePhotoGroups(record).at(-1).photos[0].id,stage.stageId);
});

test("legacy unassigned and removed branches remain visible in common; incomplete draft branches keep their identity",()=>{
  const record={name:"酒行",location:"臨港市",branches:[{key:"draft-branch",name:"",location:""}]};
  assert.equal(inferScenePhotoBranch(record,{branchKey:"unassigned"}),COMMON_SCENE_BRANCH);
  assert.equal(inferScenePhotoBranch(record,{branchKey:"removed"}),COMMON_SCENE_BRANCH);
  assert.equal(inferScenePhotoBranch(record,{branchKey:"draft-branch"},sceneBranchOptions(record,true)),"draft-branch");
  assert.equal(scenePhotoGroups({...record,photos:[{branchKey:"unassigned"}]}).at(-1).photos.length,1);
});
