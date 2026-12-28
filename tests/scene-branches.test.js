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
