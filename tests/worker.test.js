import {test} from "node:test";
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
function makeEnv(){return {DB:new LocalD1(),EDIT_PASSWORD:"a-long-preview-password",SESSION_SECRET:"0123456789abcdef0123456789abcdef0123456789abcdef",ASSETS:{fetch:async()=>new Response("static")}};}
function call(env,path,method="GET",body,cookie,origin=base){
  const headers={"Origin":origin,"X-Archive-Client":"1","CF-Connecting-IP":"192.0.2.1"};
  if(body!==undefined)headers["Content-Type"]="application/json";
  if(cookie)headers.Cookie=cookie;
  return worker.fetch(new Request(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),env);
}
const person={name:"測試人物",role:"測試",city:"示例城市",persona:"人素測試"};
const photo={mime:"image/webp",data:btoa("RIFFxxxxWEBPxxxxxxx")};
test("public can list, but cannot write or delete",async()=>{
  const env=makeEnv();
  assert.equal((await call(env,"/api/characters")).status,200);
  assert.equal((await call(env,"/api/characters","POST",{character:person,photos:[]})).status,401);
  assert.equal((await call(env,"/api/characters/xxxxxxxx","DELETE")).status,401);
});
test("editor login, session, create, list, image, update and delete",async()=>{
  const env=makeEnv();
  assert.equal((await call(env,"/api/login","POST",{password:"wrong"})).status,401);
  const login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  assert.equal(login.status,200);
  const cookie=login.headers.get("set-cookie").split(";")[0];
  assert.match(login.headers.get("set-cookie"),/HttpOnly.*SameSite=Strict.*Secure/);
  assert.equal((await (await call(env,"/api/session","GET",undefined,cookie)).json()).authorized,true);
  const p1=await call(env,"/api/photos/stage","POST",photo,cookie);
  const p2=await call(env,"/api/photos/stage","POST",photo,cookie);
  assert.equal(p1.status,201);assert.equal(p2.status,201);
  const insert=await call(env,"/api/characters","POST",{character:person,photos:[await p1.json(),await p2.json()]},cookie);
  assert.equal(insert.status,201);
  const id=(await insert.json()).id;
  const data=await (await call(env,"/api/characters")).json();assert.equal(data.characters.length,1);
  const entry=data.characters[0];assert.equal(entry.persona,"人素測試");assert.equal(entry.photos.length,2);
  assert.equal((await call(env,entry.photos[0].url)).headers.get("content-type"),"image/webp");
  const update=await call(env,"/api/characters","POST",{character:{...person,id,name:"更新人物"},photos:[{id:entry.photos[1].id}]},cookie);
  assert.equal(update.status,200);
  assert.equal((await call(env,entry.photos[0].url)).status,404);
  const list=await (await call(env,"/api/characters")).json();assert.equal(list.characters[0].name,"更新人物");
  assert.equal(list.characters[0].photos.length,1);
  assert.equal((await call(env,"/api/characters/"+id,"DELETE",undefined,cookie)).status,200);
  assert.equal((await (await call(env,"/api/characters")).json()).characters.length,0);
  assert.equal((await call(env,entry.photos[1].url)).status,404);
});
test("logout expires the session cookie and returns the browser to guest access",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  assert.equal((await (await call(env,"/api/session","GET",undefined,cookie)).json()).authorized,true);
  const logout=await call(env,"/api/logout","POST",undefined,cookie);
  assert.equal(logout.status,200);assert.deepEqual(await logout.json(),{authorized:false});
  const expired=logout.headers.get("set-cookie");assert.match(expired,/^[^=]+=[;].*Max-Age=0/);
  const guest=expired.split(";")[0];
  assert.equal((await (await call(env,"/api/session","GET",undefined,guest)).json()).authorized,false);
  assert.equal((await call(env,"/api/characters","POST",{character:person,photos:[]},guest)).status,401);
});
test("CSRF, wrong password throttle, missing configuration, malformed data",async()=>{
  const env=makeEnv();
  assert.equal((await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD},undefined,"https://evil.example")).status,403);
  for(let i=0;i<8;i++)assert.equal((await call(env,"/api/login","POST",{password:"wrong"})).status,401);
  assert.equal((await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD})).status,429);
  const env2=makeEnv();delete env2.EDIT_PASSWORD;
  assert.equal((await call(env2,"/api/login","POST",{password:"wrong"})).status,503);
  assert.equal((await (await call(env2,"/api/session")).json()).authorized,false);
  const env3=makeEnv();
  const login=await call(env3,"/api/login","POST",{password:env3.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  assert.equal((await call(env3,"/api/characters","POST",{character:{name:""},photos:[]},cookie)).status,400);
  assert.equal((await call(env3,"/api/characters","POST",{character:person,photos:[{mime:"image/svg+xml",data:"abc"}]},cookie)).status,400);
  env3.EDIT_PASSWORD="new-long-preview-password";
  assert.equal((await (await call(env3,"/api/session","GET",undefined,cookie)).json()).authorized,false);
});


test("eight-character editor passwords are accepted; shorter passwords fail closed",async()=>{
  const env=makeEnv();env.EDIT_PASSWORD="Q8r!x4mZ";
  assert.equal((await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD})).status,200);
  env.EDIT_PASSWORD="short77";
  assert.equal((await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD})).status,503);
});


test("configuration errors identify the field without exposing secrets",async()=>{
  const env=makeEnv();env.EDIT_PASSWORD="short";
  const a=await call(env,"/api/login","POST",{});assert.match((await a.json()).error,/EDIT_PASSWORD/);
  env.EDIT_PASSWORD="Q8r!x4mZ";env.SESSION_SECRET="too-short";
  const b=await call(env,"/api/login","POST",{});assert.match((await b.json()).error,/SESSION_SECRET/);
});


test("GIFs retain original bytes and occupy the last two slots; a third or duplicate is rejected",async()=>{
  const env=makeEnv();const login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const gif={mime:"image/gif",data:"R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"};
  const g=await call(env,"/api/photos/stage","POST",gif,cookie),p=await call(env,"/api/photos/stage","POST",photo,cookie);
  assert.equal(g.status,201);assert.equal(p.status,201);
  const gref=await g.json(),pref=await p.json();
  const saved=await call(env,"/api/characters","POST",{character:person,photos:[gref,pref]},cookie);assert.equal(saved.status,201);
  const list=await (await call(env,"/api/characters")).json(),entry=list.characters[0];
  assert.equal(entry.photos[0].mime,"image/webp");assert.equal(entry.photos[1].mime,"image/gif");
  const response=await call(env,entry.photos[1].url);assert.equal(response.headers.get("content-type"),"image/gif");assert.deepEqual(new Uint8Array(await response.arrayBuffer()),Uint8Array.from(atob(gif.data),c=>c.charCodeAt(0)));
  for(const [index,source,extension] of [[0,photo,"webp"],[1,gif,"gif"]]){
    const download=await call(env,entry.photos[index].url+"/download");
    assert.equal(download.status,200);
    assert.equal(download.headers.get("content-type"),source.mime);
    assert.equal(decodeURIComponent(download.headers.get("content-disposition")),"attachment; filename*=UTF-8''測試人物-"+(index+1)+"."+extension);
    assert.match(download.headers.get("cache-control"),/no-store/);
    assert.deepEqual(Buffer.from(await download.arrayBuffer()),Buffer.from(source.data,"base64"));
  }
  assert.equal((await call(env,"/api/photos/"+crypto.randomUUID()+"/download")).status,404);
  const second=await (await call(env,"/api/photos/stage","POST",gif,cookie)).json();
  const third=await (await call(env,"/api/photos/stage","POST",gif,cookie)).json();
  const a={id:entry.photos[1].id},normal={id:entry.photos[0].id};
  const update=photos=>call(env,"/api/characters","POST",{character:{...person,id:entry.id},photos},cookie);
  assert.equal((await update([a,second,normal])).status,200);
  const get=async()=>(await (await call(env,"/api/characters")).json()).characters[0].photos;
  let images=await get();assert.deepEqual(images.map(p=>p.mime),["image/webp","image/gif","image/gif"]);
  const b={id:images[2].id};
  assert.equal((await update([normal,a,b,third])).status,400);
  assert.equal((await update([normal,a,a])).status,400);
  assert.equal((await update([b,normal,a])).status,200);
  images=await get();assert.deepEqual(images.map(p=>p.id),[normal.id,b.id,a.id]);
  assert.equal((await update([normal,b])).status,200);
  assert.deepEqual((await get()).map(p=>p.id),[normal.id,b.id]);
});


test("persona GIF limit is 100 KiB",async()=>{
  const env=makeEnv();const login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});const cookie=login.headers.get("set-cookie").split(";")[0];
  const makeGif=bytes=>({mime:"image/gif",data:btoa("GIF89a"+"x".repeat(bytes-6))});
  assert.equal((await call(env,"/api/photos/stage","POST",makeGif(102400),cookie)).status,201);
  assert.equal((await call(env,"/api/photos/stage","POST",makeGif(102401),cookie)).status,400);
});

test("cover framing is non-destructive, persists with a photo through reordering, and defaults to centered",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const a=await (await call(env,"/api/photos/stage","POST",photo,cookie)).json();
  const b=await (await call(env,"/api/photos/stage","POST",photo,cookie)).json();
  const save=await call(env,"/api/characters","POST",{character:person,photos:[{...a,frameX:16,frameY:72},b]},cookie);
  assert.equal(save.status,201);
  const get=async()=>(await (await call(env,"/api/characters")).json()).characters[0];
  let entry=await get();
  assert.deepEqual(entry.photos.map(p=>[p.frameX,p.frameY]),[[16,72],[50,50]]);
  const [first,second]=entry.photos;
  const original=await (await call(env,first.url)).arrayBuffer();
  assert.equal((await call(env,"/api/characters","POST",{character:{...person,id:entry.id},photos:[{id:second.id},{id:first.id,frameX:90,frameY:15}]},cookie)).status,200);
  entry=await get();assert.deepEqual(entry.photos.map(p=>[p.frameX,p.frameY]),[[50,50],[90,15]]);
  assert.deepEqual(await (await call(env,first.url)).arrayBuffer(),original);
  assert.equal((await call(env,"/api/characters","POST",{character:{...person,id:entry.id},photos:[{id:first.id,frameX:101,frameY:0}]},cookie)).status,400);
  assert.equal((await call(env,"/api/characters","POST",{character:{...person,id:entry.id},photos:[{id:first.id},{id:second.id}]},cookie)).status,200);
  assert.deepEqual((await get()).photos.map(p=>[p.frameX,p.frameY]),[[90,15],[50,50]]);
  assert.equal((await call(env,"/api/characters/"+entry.id,"DELETE",undefined,cookie)).status,200);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS count FROM photo_framing").get().count,0);
});

test("appearance and personality survive edits, are optional for existing records, and can be cleared",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const created=await call(env,"/api/characters","POST",{character:person,photos:[]},cookie);
  assert.equal(created.status,201);const id=(await created.json()).id;
  const get=async()=>(await (await call(env,"/api/characters")).json()).characters[0];
  let entry=await get();assert.equal(entry.appearance,"");assert.equal(entry.personality,"");
  const update=await call(env,"/api/characters","POST",{character:{...person,id,appearance:"  測試外貌  ",personality:"測試個性"},photos:[]},cookie);
  assert.equal(update.status,200);
  entry=await get();assert.equal(entry.appearance,"測試外貌");assert.equal(entry.personality,"測試個性");
  assert.equal((await call(env,"/api/characters","POST",{character:{...person,id,name:"更新"},photos:[]},cookie)).status,200);
  entry=await get();assert.equal(entry.appearance,"測試外貌");assert.equal(entry.personality,"測試個性");
  assert.equal((await call(env,"/api/characters","POST",{character:{...person,id,appearance:""},photos:[]},cookie)).status,200);
  entry=await get();assert.equal(entry.appearance,"");assert.equal(entry.personality,"測試個性");
  assert.equal((await call(env,"/api/characters","POST",{character:{...person,id,personality:123},photos:[]},cookie)).status,400);
  assert.equal((await call(env,"/api/characters/"+id,"DELETE",undefined,cookie)).status,200);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS count FROM character_traits").get().count,0);
});


test("cover zoom persists independently of old framing clients and preserves the original image",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const image=await (await call(env,"/api/photos/stage","POST",photo,cookie)).json();
  assert.equal((await call(env,"/api/characters","POST",{character:person,photos:[{...image,frameX:15,frameY:80,frameZoom:215}]},cookie)).status,201);
  const get=async()=>(await (await call(env,"/api/characters")).json()).characters[0];
  let entry=await get();assert.equal(entry.photos[0].frameZoom,215);
  const id=entry.photos[0].id,character={...person,id:entry.id};
  const bytes=await (await call(env,entry.photos[0].url)).arrayBuffer();
  assert.equal((await call(env,"/api/characters","POST",{character,photos:[{id,frameX:40,frameY:60}]},cookie)).status,200);
  entry=await get();assert.equal(entry.photos[0].frameZoom,215);
  assert.deepEqual(await (await call(env,entry.photos[0].url)).arrayBuffer(),bytes);
  assert.equal((await call(env,"/api/characters","POST",{character,photos:[{id,frameZoom:301}]},cookie)).status,400);
  assert.equal((await call(env,"/api/characters","POST",{character,photos:[{id,frameZoom:100}]},cookie)).status,200);
  assert.equal((await get()).photos[0].frameZoom,100);
});


test("factions and events have independent persistent records and preserve existing character data",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const personResult=await call(env,"/api/characters","POST",{character:person,photos:[]},cookie);
  const personId=(await personResult.json()).id;
  const link="#[%E6%B8%AC%E8%A9%A6%E4%BA%BA%E7%89%A9](character:"+personId+")";
  assert.equal((await call(env,"/api/factions","POST",{name:"測試勢力"})).status,401);
  assert.equal((await call(env,"/api/events","POST",{title:"測試",time:"1日"},undefined)).status,401);
  assert.equal((await call(env,"/api/factions","POST",{name:""},cookie)).status,400);
  assert.equal((await call(env,"/api/events","POST",{title:"測試"},cookie)).status,400);
  const createFaction=await call(env,"/api/factions","POST",{name:"測試勢力",leader:link,members:link,intro:"# 介紹",base:"臨港市",outposts:"## 總部\n"+link},cookie);
  assert.equal(createFaction.status,201);const factionId=(await createFaction.json()).id;
  const createEvent=await call(env,"/api/events","POST",{title:"測試事件",time:"劇情第一天",sortTime:"2026-12-26T12:30",people:link,details:"**詳情**"},cookie);
  assert.equal(createEvent.status,201);const eventId=(await createEvent.json()).id;
  const get=async kind=>(await (await call(env,"/api/"+kind)).json()).entries;
  assert.equal((await get("factions"))[0].leader,link);
  assert.equal((await get("factions"))[0].base,"臨港市");
  assert.equal((await get("factions"))[0].outposts,"## 總部\n"+link);
  assert.equal((await get("events"))[0].people,link);
  assert.equal((await call(env,"/api/events","POST",{id:factionId,title:"wrong",time:"1"},cookie)).status,404);
  assert.equal((await call(env,"/api/factions","POST",{id:factionId,name:"改名",intro:"改寫",base:"雙城",outposts:"新據點"},cookie)).status,200);
  assert.equal((await get("factions"))[0].name,"改名");
  assert.equal((await get("factions"))[0].base,"雙城");
  assert.equal((await get("factions"))[0].outposts,"新據點");
  assert.equal((await call(env,"/api/events/"+eventId,"DELETE")).status,401);
  assert.equal((await call(env,"/api/factions/"+factionId,"DELETE",undefined,cookie)).status,200);
  assert.equal((await get("factions")).length,0);
  assert.equal((await get("events")).length,1);
  assert.equal((await (await call(env,"/api/characters")).json()).characters[0].id,personId);
});
test("event comments readable and writable only by editors, scoped to an event",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const create=async title=>(await (await call(env,"/api/events","POST",{title,time:"2026-12-26"},cookie)).json()).id;
  const one=await create("第一件"),two=await create("第二件");
  const endpoint=id=>"/api/events/"+id+"/comments";
  const countEndpoint="/api/events/comment-counts";
  const counts=async()=>(await (await call(env,countEndpoint,"GET",undefined,cookie)).json()).counts;
  assert.equal((await call(env,countEndpoint)).status,401);
  assert.deepEqual(await counts(),{[one]:0,[two]:0});
  assert.equal((await call(env,endpoint(one))).status,401);
  assert.equal((await call(env,endpoint(one),"POST",{body:"未授權"})).status,401);
  assert.equal((await call(env,endpoint(one),"POST",{body:"跨站"},cookie,"https://evil.example")).status,403);
  assert.equal((await call(env,endpoint(one),"POST",{body:" "},cookie)).status,400);
  const result=await call(env,endpoint(one),"POST",{author:"作者",body:"**留言**"},cookie);
  assert.equal(result.status,201);const commentId=(await result.json()).id;
  const comments=async id=>(await (await call(env,endpoint(id),"GET",undefined,cookie)).json()).comments;
  assert.equal((await comments(one))[0].body,"**留言**");assert.equal((await comments(two)).length,0);
  assert.deepEqual(await counts(),{[one]:1,[two]:0});
  assert.equal((await call(env,endpoint(one)+"/"+commentId,"DELETE")).status,401);
  await call(env,endpoint(two)+"/"+commentId,"DELETE",undefined,cookie);
  assert.equal((await comments(one)).length,1);
  const anonymous=await call(env,endpoint(two),"POST",{body:"不填姓名"},cookie);
  assert.equal(anonymous.status,201);
  assert.equal((await comments(two))[0].author,"編輯者");
  assert.equal((await comments(two))[0].body,"不填姓名");
  assert.deepEqual(await counts(),{[one]:1,[two]:1});
  assert.equal((await call(env,endpoint(one)+"/"+commentId,"DELETE",undefined,cookie)).status,200);
  assert.deepEqual(await counts(),{[one]:0,[two]:1});
  assert.equal((await call(env,"/api/events/"+two,"DELETE",undefined,cookie)).status,200);
  assert.equal((await call(env,"/api/events/"+one,"DELETE",undefined,cookie)).status,200);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS count FROM event_comments").get().count,0);
  assert.deepEqual(await counts(),{});
  assert.equal((await call(env,endpoint(one),"GET",undefined,cookie)).status,404);
});

test("editor can persist independent faction and member order without changing records",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const create=async(path,body)=>(await (await call(env,path,"POST",body,cookie)).json()).id;
  const a=await create("/api/factions",{name:"甲會",base:"臨港市",outposts:"總部"});
  const b=await create("/api/factions",{name:"乙會"});
  const x=await create("/api/characters",{character:{...person,name:"甲",faction:"甲會"},photos:[]});
  const y=await create("/api/characters",{character:{...person,name:"乙",faction:"",family:"甲會"},photos:[]});
  const order=(body,auth=cookie)=>call(env,"/api/factions/order","POST",body,auth);
  assert.equal((await order({ids:[b,a]},null)).status,401);
  assert.equal((await order({ids:[a,a]})).status,400);
  assert.equal((await order({ids:[a]})).status,409);
  assert.equal((await order({ids:[b,a]})).status,200);
  assert.equal((await order({factionId:a,ids:[y,x]})).status,200);
  assert.equal((await order({factionId:a,ids:[x]})).status,409);
  const get=async()=>(await (await call(env,"/api/factions")).json()).entries;
  let records=await get();
  assert.equal(records.find(f=>f.id===a).directoryOrder,1);
  assert.equal(records.find(f=>f.id===b).directoryOrder,0);
  assert.deepEqual(records.find(f=>f.id===a).memberOrder,[y,x]);
  assert.equal(records.find(f=>f.id===a).outposts,"總部");
  assert.equal((await call(env,"/api/factions","POST",{id:a,name:"甲會",base:"新範圍",outposts:"新總部"},cookie)).status,200);
  records=await get();
  assert.deepEqual(records.find(f=>f.id===a).memberOrder,[y,x]);
  assert.equal(records.find(f=>f.id===a).directoryOrder,1);
});

test("manual character directory order is editor-only, survives character edits and excludes new characters",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const create=async(name)=>(await (await call(env,"/api/characters","POST",{character:{...person,name},photos:[]},cookie)).json()).id;
  const a=await create("甲"),b=await create("乙");
  const order=(ids,auth=cookie)=>call(env,"/api/characters/order","POST",{ids},auth);
  assert.equal((await order([b,a],null)).status,401);
  assert.equal((await order([a,a])).status,400);
  assert.equal((await order([a])).status,409);
  assert.equal((await order([b,a])).status,200);
  const get=async()=>(await (await call(env,"/api/characters")).json()).characters;
  let records=await get();
  assert.equal(records.find(c=>c.id===b).directoryOrder,0);
  assert.equal(records.find(c=>c.id===a).directoryOrder,1);
  assert.equal((await call(env,"/api/characters","POST",{character:{...person,id:a,name:"改名"},photos:[]},cookie)).status,200);
  const c=await create("新人物");
  records=await get();
  assert.equal(records.find(p=>p.id===b).directoryOrder,0);
  assert.equal(records.find(p=>p.id===a).directoryOrder,1);
  assert.equal(records.find(p=>p.id===c).directoryOrder,undefined);
});

test("industry archives have independent records, editor-only changes, rich text, and no event comments",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  assert.equal((await call(env,"/api/industries")).status,200);
  assert.equal((await call(env,"/api/industries","POST",{name:"測試品牌"})).status,401);
  assert.equal((await call(env,"/api/industries","POST",{name:""},cookie)).status,400);
  const faction=await call(env,"/api/factions","POST",{name:"測試集團"},cookie);
  const factionId=(await faction.json()).id;
  const p=await call(env,"/api/characters","POST",{character:person,photos:[]},cookie);
  const personId=(await p.json()).id;
  const intro="## 品牌介紹\n#[%E6%B8%AC%E8%A9%A6%E4%BA%BA%E7%89%A9](character:"+personId+")";
  const created=await call(env,"/api/industries","POST",{name:"測試品牌",type:"酒店",owner:"測試集團",location:"臨港市",intro},cookie);
  assert.equal(created.status,201);
  const id=(await created.json()).id;
  const get=async kind=>(await (await call(env,"/api/"+kind)).json()).entries;
  let industries=await get("industries");
  assert.equal(industries[0].intro,intro);assert.equal(industries[0].owner,"測試集團");
  assert.equal(industries[0].location,"臨港市");
  assert.equal((await get("factions"))[0].name,"測試集團");
  assert.equal((await get("events")).length,0);
  assert.equal((await call(env,"/api/industries","POST",{id:factionId,name:"不應修改"},cookie)).status,404);
  assert.equal((await call(env,"/api/events/"+id+"/comments","GET",undefined,cookie)).status,404);
  assert.equal((await call(env,"/api/industries","POST",{id,name:"改名品牌",type:"酒店",owner:"測試集團",location:"京川",intro},cookie)).status,200);
  industries=await get("industries");assert.equal(industries[0].id,id);assert.equal(industries[0].location,"京川");
  assert.equal((await call(env,"/api/industries/"+id,"DELETE",undefined)).status,401);
  assert.equal((await call(env,"/api/industries/"+id,"DELETE",undefined,cookie)).status,200);
  assert.equal((await get("industries")).length,0);
  assert.equal((await get("factions")).length,1);
});

test("archive directory ordering persists independently for factions, industries and events",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const kinds=["factions","industries","events"];
  const body=(kind,name)=>kind==="events"?{title:name,time:"2026-12-26"}:{name};
  async function create(kind,name){
    const r=await call(env,"/api/"+kind,"POST",body(kind,name),cookie);
    assert.equal(r.status,201);return (await r.json()).id;
  }
  const pairs={};
  for(const kind of kinds)pairs[kind]=[await create(kind,"甲"),await create(kind,"乙")];
  for(const kind of kinds){
    const [a,b]=pairs[kind],other=pairs[kind==="factions"?"industries":"factions"][0];
    const order=(ids,auth=cookie)=>call(env,"/api/"+kind+"/order","POST",{ids},auth);
    assert.equal((await order([b,a],null)).status,401);
    assert.equal((await order([a,a])).status,400);
    assert.equal((await order([other,b])).status,409);
    assert.equal((await order([b,a])).status,200);
    assert.equal((await call(env,"/api/"+kind,"POST",{id:a,...body(kind,"改名")},cookie)).status,200);
    await create(kind,"新紀錄");
  }
  for(const kind of kinds){
    const [a,b]=pairs[kind];
    const entries=(await (await call(env,"/api/"+kind)).json()).entries;
    assert.equal(entries.find(e=>e.id===b).directoryOrder,0);
    assert.equal(entries.find(e=>e.id===a).directoryOrder,1);
    assert.equal(entries.find(e=>e.id!==a&&e.id!==b).directoryOrder,undefined);
  }
});

test("event additional fields persist across repeated edits and legacy payloads",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const original={title:"核心",time:"劇情第一天",people:"涉及人物",details:"內容",relatedEvents:"其他事件\n未建立",background:"背景",otherRelated:"其他相關"};
  const created=await call(env,"/api/events","POST",original,cookie);
  assert.equal(created.status,201);
  const {id}=await created.json();
  assert.equal((await call(env,"/api/events","POST",{id,title:original.title,time:original.time,people:original.people,details:"更新內容"},cookie)).status,200);
  const {entries}=await (await call(env,"/api/events")).json();
  assert.equal(entries.length,1);
  assert.equal(entries[0].id,id);
  for(const key of ["people","relatedEvents","background","otherRelated"])assert.equal(entries[0][key],original[key]);
  assert.equal(entries[0].details,"更新內容");
  assert.equal((await call(env,"/api/events","POST",{...original,id,background:""},cookie)).status,200);
  assert.equal((await (await call(env,"/api/events")).json()).entries[0].background,"");
});

test("world-map place customizations persist, are editor-only and do not alter other archives",async()=>{
  const env=makeEnv();
  assert.deepEqual((await (await call(env,"/api/map-places")).json()).places,[]);
  const place={name:"月灣",city:"臨港市",type:"港灣",intro:"介紹",details:"地標"};
  assert.equal((await call(env,"/api/map-places","POST",place)).status,401);
  const login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  assert.equal((await call(env,"/api/map-places","POST",place,cookie)).status,200);
  assert.equal((await call(env,"/api/map-places","POST",{...place,intro:"更新"},cookie)).status,200);
  assert.equal((await call(env,"/api/map-places","POST",{...place,city:"青陵市",intro:"不同城市"},cookie)).status,200);
  const result=(await (await call(env,"/api/map-places")).json()).places;
  assert.equal(result.length,2);assert.equal(result.find(p=>p.city==="臨港市").intro,"更新");
  assert.equal((await call(env,"/api/map-places","POST",{name:"\n"},cookie)).status,400);
  assert.equal((await call(env,"/api/map-places","DELETE",place)).status,401);
  assert.equal((await call(env,"/api/map-places","DELETE",place,cookie)).status,200);
  assert.equal((await (await call(env,"/api/map-places")).json()).places.length,1);
  assert.deepEqual((await (await call(env,"/api/characters")).json()).characters,[]);
});
test("scene archive offers public original downloads and editor-only writes",async()=>{
  const env=makeEnv();
  const login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  assert.deepEqual(await (await call(env,"/api/scenes")).json(),{entries:[]});
  assert.equal((await call(env,"/api/scenes","POST",{scene:{name:"場景",location:"京川市・雲麓"},photos:[]})).status,401);
  const stage=await call(env,"/api/scenes/photos/stage","POST",photo,cookie);
  assert.equal(stage.status,201);
  const image=await stage.json();
  assert.equal((await call(env,"/api/scene-photos/"+image.stageId)).status,404);
  const create=await call(env,"/api/scenes","POST",{scene:{name:"測試場景",location:"京川市・雲麓"},photos:[image]},cookie);
  assert.equal(create.status,201);
  const id=(await create.json()).id;
  const scene=(await (await call(env,"/api/scenes")).json()).entries[0];
  assert.equal(scene.name,"測試場景");assert.equal(scene.location,"京川市・雲麓");
  const download=await call(env,scene.photos[0].downloadUrl);
  assert.equal(download.status,200);assert.equal(download.headers.get("content-type"),"image/webp");assert.match(download.headers.get("content-disposition"),/^attachment/);
  assert.equal(await download.text(),atob(photo.data));
  assert.equal((await call(env,scene.photos[0].url)).headers.get("content-disposition"),"inline");
  assert.equal((await call(env,"/api/photos/"+image.stageId)).status,404);
  assert.equal((await call(env,"/api/scenes","POST",{scene:{name:"其他",location:"臨港市"},photos:[{id:image.stageId}]},cookie)).status,400);
  assert.equal((await call(env,"/api/scenes","POST",{scene:{id,name:"新場景",location:"青陵市・茗香"},photos:[{id:image.stageId}]},cookie)).status,200);
  assert.equal((await call(env,"/api/scenes/"+id,"DELETE")).status,401);
  assert.equal((await call(env,"/api/scenes/"+id,"DELETE",undefined,cookie)).status,200);
  assert.equal((await call(env,scene.photos[0].downloadUrl)).status,404);
  assert.deepEqual(await (await call(env,"/api/scenes")).json(),{entries:[]});
});
test("scenes accept sixteen photos but reject seventeen without affecting the character photo limit",async()=>{
  const env=makeEnv();
  const login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const photos=[];
  for(let i=0;i<17;i++)photos.push(await (await call(env,"/api/scenes/photos/stage","POST",photo,cookie)).json());
  const scene={name:"測試場景",location:"京川市・雲麓"};
  const rejected=await call(env,"/api/scenes","POST",{scene,photos},cookie);
  assert.equal(rejected.status,400);
  assert.match((await rejected.json()).error,/16 張/);
  assert.equal((await call(env,"/api/scenes","POST",{scene,photos:photos.slice(0,16)},cookie)).status,201);
  assert.equal((await (await call(env,"/api/scenes")).json()).entries[0].photos.length,16);
});

test("city artwork is public, editor-only to change, independently versioned and removable",async()=>{
  const env=makeEnv(),city="檳州市",body={city,revision:null,image:{...photo,width:1600,height:900},markers:[{name:"南沙",x:26,y:48}]};
  assert.deepEqual(await (await call(env,"/api/map-art")).json(),{maps:[]});
  assert.equal((await call(env,"/api/map-art","POST",body)).status,401);
  const login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  assert.equal((await call(env,"/api/map-places","POST",{name:city,city:"",intro:"城市資訊"},cookie)).status,200);
  const create=await call(env,"/api/map-art","POST",body,cookie);
  assert.equal(create.status,200);const first=(await create.json()).map;
  assert.equal(first.width,1600);assert.equal(first.markers[0].name,"南沙");
  const image=await call(env,first.src);
  assert.equal(image.status,200);assert.equal(image.headers.get("content-type"),"image/webp");
  assert.equal(await image.text(),atob(photo.data));
  assert.equal((await call(env,"/api/map-art","POST",body,cookie)).status,409);
  assert.equal((await call(env,"/api/map-art","POST",{city,revision:first.revision,markers:[{name:"帆汀",x:101,y:0}]},cookie)).status,400);
  const change=await call(env,"/api/map-art","POST",{city,revision:first.revision,markers:[{name:"帆汀",x:50,y:60}]},cookie);
  assert.equal(change.status,200);const updated=(await change.json()).map;
  assert.equal(updated.src,first.src);assert.notEqual(updated.revision,first.revision);
  assert.equal((await call(env,"/api/map-art","DELETE",{city,revision:first.revision},cookie)).status,409);
  assert.equal((await call(env,"/api/map-art","DELETE",{city,revision:updated.revision},cookie,"https://evil.example")).status,403);
  assert.equal((await call(env,"/api/map-art","DELETE",{city,revision:updated.revision},cookie)).status,200);
  assert.equal((await call(env,first.src)).status,404);
  assert.equal((await (await call(env,"/api/map-places")).json()).places.find(p=>p.name===city).intro,"城市資訊");
});

test("industry branches preserve legacy location and intro, validate rows, and can be cleared independently",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const body={name:"錦陵莊",location:"青陵市・辭寧",intro:"原有介紹",branches:[{name:"中城館",location:"京川市・中城區"},{name:"分部",location:"臨港市・月灣"}]};
  const created=await call(env,"/api/industries","POST",body,cookie);assert.equal(created.status,201);
  const id=(await created.json()).id;
  const read=async()=>((await (await call(env,"/api/industries")).json()).entries).find(e=>e.id===id);
  assert.deepEqual((await read()).branches,body.branches);
  assert.equal((await read()).location,body.location);
  const {branches,...legacy}=body;
  assert.equal((await call(env,"/api/industries","POST",{...legacy,id,name:"改名"},cookie)).status,200);
  assert.deepEqual((await read()).branches,branches);
  assert.equal((await call(env,"/api/industries","POST",{...legacy,id,branches:[{name:"",location:"京川市"}]},cookie)).status,400);
  assert.equal((await call(env,"/api/industries","POST",{...legacy,id,branches:Array(31).fill(branches[0])},cookie)).status,400);
  assert.equal((await call(env,"/api/industries","POST",{...legacy,id,branches:[]},cookie)).status,200);
  assert.deepEqual((await read()).branches,[]);
  assert.equal((await read()).intro,body.intro);
});

test("industry branch introductions persist across legacy saves and branch removal",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const body={name:"新產業",intro:"原有介紹",branches:[{name:"分部",location:"臨港市"}],branchIntro:"## 分部介紹\n第一行"};
  const save=data=>call(env,"/api/industries","POST",data,cookie);
  const created=await save(body);assert.equal(created.status,201);
  const {id}=await created.json();
  const read=async()=>((await (await call(env,"/api/industries")).json()).entries).find(e=>e.id===id);
  assert.equal((await read()).branchIntro,body.branchIntro);
  assert.equal((await save({id,name:body.name,intro:body.intro})).status,200);
  assert.equal((await save({...body,id,branches:[],branchIntro:""})).status,200);
  assert.equal((await read()).branchIntro,body.branchIntro);
  assert.equal((await save({...body,id,branchIntro:"字".repeat(24001)})).status,400);
  assert.equal((await save({...body,id,branchIntro:"修改"})).status,200);
  assert.equal((await read()).branchIntro,"修改");assert.equal((await read()).intro,body.intro);
  assert.equal((await save({...body,id,branchIntro:""})).status,200);
  assert.equal((await read()).branchIntro,"");
});

test("character sorting keeps independent group ranks and ignores legacy persona order",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const gif={mime:"image/gif",data:btoa("GIF89a000000000000")};
  const create=async(name,withGif)=>{
    const photos=withGif?[await (await call(env,"/api/photos/stage","POST",gif,cookie)).json()]:[];
    const response=await call(env,"/api/characters","POST",{character:{...person,name,faction:"甲會"},photos},cookie);
    assert.equal(response.status,201);return (await response.json()).id;
  };
  const a=await create("A",true),b=await create("B",true),c=await create("C",false);
  // Simulate the pre-upgrade global ordering.
  env.DB.db.exec("CREATE TABLE character_directory_order(id INTEGER PRIMARY KEY CHECK(id=1),ids TEXT NOT NULL)");
  env.DB.db.prepare("INSERT INTO character_directory_order VALUES(1,?)").run(JSON.stringify([b,c,a]));
  const get=async()=>(await (await call(env,"/api/characters")).json()).characters;
  const reorder=(dimension,ids)=>call(env,"/api/characters/order","POST",{dimension,ids},cookie);
  let records=await get();assert.equal(records.find(e=>e.id===b).groupOrders.faction,0);
  assert.equal((await reorder("faction",[a,b,c])).status,200);
  assert.equal((await reorder("all",[c,a,b])).status,200);
  const legacy=JSON.stringify([b,a]);
  env.DB.db.prepare("INSERT INTO character_group_order(dimension,ids) VALUES('persona',?)").run(legacy);
  assert.equal((await reorder("persona",[a,b])).status,400);
  assert.equal(env.DB.db.prepare("SELECT ids FROM character_group_order WHERE dimension='persona'").get().ids,legacy);
  assert.equal((await reorder("region",[a,b,c])).status,400);
  records=await get();
  const byId=id=>records.find(e=>e.id===id);
  assert.equal(byId(a).directoryOrder,1);assert.equal(byId(a).groupOrders.faction,0);
  assert.equal(byId(a).groupOrders.family,2);assert.equal(byId(a).groupOrders.city,2);
  assert.ok(records.every(e=>!Object.hasOwn(e.groupOrders,"persona")));
  const {characterDirectoryGroups}=await import("../public/archive-pages.js");
  const personas=entries=>characterDirectoryGroups(entries,"persona")[0].entries.map(e=>e.id);
  assert.deepEqual(personas(records),[a,b]);
  assert.equal((await reorder("all",[b,c,a])).status,200);
  assert.deepEqual(personas(await get()),[b,a]);
});
test("regional industry sorting stores separate ranks for each region without changing owner order",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const create=async(name)=>(await (await call(env,"/api/industries","POST",{name,owner:"甲會",location:"京川市・中城區、臨港市・月灣"},cookie)).json()).id;
  const a=await create("A"),b=await create("B");
  const central=JSON.stringify(["京川市","中城區"]),moon=JSON.stringify(["臨港市","月灣"]);
  const groups=[{key:central,ids:[a,b]},{key:moon,ids:[b,a]}];
  assert.equal((await call(env,"/api/industries/order","POST",{dimension:"region",groups})).status,401);
  assert.equal((await call(env,"/api/industries/order","POST",{dimension:"region",groups},cookie)).status,200);
  assert.equal((await call(env,"/api/industries/order","POST",{ids:[b,a]},cookie)).status,200);
  assert.equal((await call(env,"/api/industries/order","POST",{dimension:"region",groups:[{key:central,ids:[a]}]},cookie)).status,409);
  const records=(await (await call(env,"/api/industries")).json()).entries;
  assert.equal(records.find(e=>e.id===a).directoryOrder,1);
  assert.deepEqual(records.find(e=>e.id===a).regionOrders,{[central]:0,[moon]:1});
  assert.deepEqual(records.find(e=>e.id===b).regionOrders,{[central]:1,[moon]:0});
});

test("music uploading is editor-only, unpublished until complete, and supports byte-range playback",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const start=(body,auth=cookie)=>call(env,"/api/music/uploads","POST",body,auth);
  const list=async()=>(await (await call(env,"/api/music")).json()).tracks;
  assert.deepEqual(await list(),[]);
  assert.equal((await start({title:"測試曲",format:"mp3",size:100},null)).status,401);
  assert.equal((await start({title:"測試曲",format:"exe",size:100})).status,400);
  assert.equal((await start({title:"測試曲",format:"mp3",size:21*1024*1024})).status,400);
  const size=524288+23,bytes=new Uint8Array(size);bytes.set(new TextEncoder().encode("ID3"));
  for(let i=3;i<bytes.length;i++)bytes[i]=i%251;
  const init=await start({title:"測試曲",format:"mp3",size});
  assert.equal(init.status,201);
  const {id,chunkBytes}=await init.json();
  const put=(part,data,auth=cookie,origin=base)=>worker.fetch(new Request(base+"/api/music/uploads/"+id+"/"+part,{
    method:"PUT",headers:{"Origin":origin,"X-Archive-Client":"1","Content-Type":"application/octet-stream",...(auth?{Cookie:auth}:{})},body:data
  }),env);
  assert.equal((await put(0,bytes.subarray(0,chunkBytes),null)).status,401);
  assert.equal((await put(0,bytes.subarray(0,chunkBytes),cookie,"https://other.example")).status,403);
  assert.equal((await put(0,new Uint8Array(chunkBytes))).status,400);
  assert.equal((await put(0,bytes.subarray(0,chunkBytes))).status,200);
  assert.equal((await put(1,bytes.subarray(chunkBytes))).status,200);
  assert.deepEqual(await list(),[]);
  assert.equal((await call(env,"/api/music/audio/"+id)).status,404);
  const done=await call(env,"/api/music/uploads/"+id+"/complete","POST",{},cookie);
  assert.equal(done.status,201);
  assert.equal((await list())[0].title,"測試曲");
  const ranged=await worker.fetch(new Request(base+"/api/music/audio/"+id,{headers:{Range:"bytes="+(chunkBytes-3)+"-"+(chunkBytes+3)}}),env);
  assert.equal(ranged.status,206);assert.equal(ranged.headers.get("Content-Type"),"audio/mpeg");
  assert.equal(ranged.headers.get("Content-Range"),"bytes "+(chunkBytes-3)+"-"+(chunkBytes+3)+"/"+size);
  assert.deepEqual(new Uint8Array(await ranged.arrayBuffer()),bytes.slice(chunkBytes-3,chunkBytes+4));
  const whole=await call(env,"/api/music/audio/"+id);assert.equal(whole.status,200);assert.deepEqual(new Uint8Array(await whole.arrayBuffer()),bytes);
  const head=await call(env,"/api/music/audio/"+id,"HEAD");assert.equal(head.headers.get("Content-Length"),String(size));assert.equal((await head.arrayBuffer()).byteLength,0);
  assert.equal((await worker.fetch(new Request(base+"/api/music/audio/"+id,{headers:{Range:"bytes="+size+"-"}}),env)).status,416);
  // Editing the playlist is separately authorized and deleting removes uploaded chunks.
  const body={tracks:[{id,title:"新曲名",artist:"測試歌手"}],removed:[]};
  assert.equal((await call(env,"/api/music/playlist","POST",body)).status,401);
  assert.equal((await call(env,"/api/music/playlist","POST",body,cookie)).status,200);
  assert.equal((await list())[0].title,"新曲名");
  assert.equal((await list())[0].artist,"測試歌手");
  assert.equal((await call(env,"/api/music/playlist","POST",{tracks:[],removed:[]},cookie)).status,409);
  assert.equal((await call(env,"/api/music/playlist","POST",{tracks:[],removed:[id]},cookie)).status,200);
  assert.equal((await call(env,"/api/music/audio/"+id)).status,404);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM music_chunks").get().n,0);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM music_artists").get().n,0);
});
test("artist metadata upgrades existing music without changing files or overwriting names from legacy edits",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const id=crypto.randomUUID();
  env.DB.db.exec(`CREATE TABLE music_tracks (id TEXT PRIMARY KEY,title TEXT NOT NULL,format TEXT NOT NULL,size INTEGER NOT NULL,position INTEGER NOT NULL DEFAULT 0,ready INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL);`);
  env.DB.db.prepare("INSERT INTO music_tracks VALUES(?,?,?,?,?,?,?)").run(id,"原曲","mp3",120,0,1,1);
  const read=async()=>(await (await call(env,"/api/music")).json()).tracks[0];
  const save=fields=>call(env,"/api/music/playlist","POST",{tracks:[{id,title:"原曲",...fields}],removed:[]},cookie);
  assert.equal((await read()).artist,"");
  assert.equal((await save({artist:" 歌手甲 "})).status,200);
  assert.equal((await read()).artist,"歌手甲");
  assert.equal((await save({title:"改名"})).status,200);
  assert.equal((await read()).artist,"歌手甲");
  assert.equal((await save({artist:"甲".repeat(121)})).status,400);
  assert.equal((await save({artist:42})).status,400);
  assert.equal((await read()).artist,"歌手甲");
  assert.equal((await save({artist:""})).status,200);
  assert.equal((await read()).artist,"");
  assert.equal((await read()).url,"/api/music/audio/"+id);
});
test("multiple tracks keep upload order, can be reordered, and partial uploads can be cancelled",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const bytes=new TextEncoder().encode("ID3xxxxxxxxxxxx");
  const create=async title=>{
    const start=await call(env,"/api/music/uploads","POST",{title,format:"mp3",size:bytes.length},cookie);
    const {id}=await start.json();
    assert.equal((await call(env,"/api/music/uploads/"+id+"/complete","POST",{},cookie)).status,409);
    assert.equal((await worker.fetch(new Request(base+"/api/music/uploads/"+id+"/0",{method:"PUT",headers:{Origin:base,"X-Archive-Client":"1",Cookie:cookie},body:bytes}),env)).status,200);
    assert.equal((await call(env,"/api/music/uploads/"+id+"/complete","POST",{},cookie)).status,201);
    return id;
  };
  const a=await create("甲曲"),b=await create("乙曲");
  const list=async()=>(await (await call(env,"/api/music")).json()).tracks.map(t=>t.id);
  assert.deepEqual(await list(),[a,b]);
  assert.equal((await call(env,"/api/music/playlist","POST",{tracks:[{id:b,title:"B"},{id:a,title:"A"}],removed:[]},cookie)).status,200);
  assert.deepEqual(await list(),[b,a]);
  const partial=await call(env,"/api/music/uploads","POST",{title:"未完成",format:"wav",size:100},cookie);
  const {id}=await partial.json();
  assert.equal((await call(env,"/api/music/uploads/"+id,"DELETE",undefined,cookie)).status,200);
  assert.deepEqual(await list(),[b,a]);
});

class LocalR2 {
  objects=new Map();
  async put(key,bytes,options){this.objects.set(key,{bytes:new Uint8Array(bytes),options});return this.head(key);}
  async head(key){const item=this.objects.get(key);return item?{size:item.bytes.length}:null;}
  async get(key,options){const item=this.objects.get(key);if(!item)return null;const range=options?.range;
    const bytes=range?item.bytes.slice(range.offset,range.offset+range.length):item.bytes;
    return {size:item.bytes.length,body:new Response(bytes).body};
  }
  async delete(keys){for(const key of Array.isArray(keys)?keys:[keys])this.objects.delete(key);}
}
test("scene R2 staging, legacy compatibility, download, edit, expired and deleted image cleanup",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const stage=async()=>{const res=await call(env,"/api/scenes/photos/stage","POST",photo,cookie);assert.equal(res.status,201);return res.json();};
  const legacy=await stage();
  env.MEDIA=new LocalR2();env.MEDIA_UPLOADS="1";
  const expired=await stage();
  env.DB.db.prepare("UPDATE staged_scene_photos SET created_at=0 WHERE id=?").run(expired.stageId);
  const fresh=await stage();
  assert.equal(env.MEDIA.objects.has("scenes/"+expired.stageId),false);
  assert.equal(env.DB.db.prepare("SELECT payload FROM staged_scene_photos WHERE id=?").get(fresh.stageId).payload,"");
  assert.equal(env.MEDIA.objects.size,1);
  assert.equal((await call(env,"/api/scene-photos/"+fresh.stageId)).status,404);
  const scene={name:"新舊照片混用",location:"臨港市"};
  const save=await call(env,"/api/scenes","POST",{scene,photos:[legacy,fresh]},cookie);assert.equal(save.status,201);const {id}=await save.json();
  for(const p of [legacy,fresh]){
    const res=await call(env,"/api/scene-photos/"+p.stageId+"/download");
    assert.equal(res.status,200);assert.match(res.headers.get("content-disposition"),/^attachment/);
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()),Uint8Array.from(atob(photo.data),c=>c.charCodeAt(0)));
  }
  assert.equal(env.DB.db.prepare("SELECT payload FROM scene_photos WHERE id=?").get(fresh.stageId).payload,"");
  const another=await stage();
  assert.equal((await call(env,"/api/scenes","POST",{scene:{...scene,id},photos:[{id:legacy.stageId},another]},cookie)).status,200);
  assert.equal(env.MEDIA.objects.has("scenes/"+fresh.stageId),false);
  assert.equal(env.MEDIA.objects.has("scenes/"+another.stageId),true);
  assert.equal((await call(env,"/api/scenes/"+id,"DELETE",undefined,cookie)).status,200);
  assert.equal(env.MEDIA.objects.size,0);
});
test("R2 music stores one raw file, plays legacy and new tracks with byte ranges, and removes abandoned uploads",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  // A format-validation fixture, not a recording.
  const bytes=new Uint8Array(600000);bytes.set([73,68,51]);bytes[524288]=42;
  const start=async title=>{
    const r=await call(env,"/api/music/uploads","POST",{title,format:"mp3",size:bytes.length},cookie);assert.equal(r.status,201);return r.json();
  };
  const put=(id,part,data)=>worker.fetch(new Request(base+"/api/music/uploads/"+id+"/"+part,{method:"PUT",headers:{Origin:base,"X-Archive-Client":"1",Cookie:cookie},body:data}),env);
  const complete=id=>call(env,"/api/music/uploads/"+id+"/complete","POST",{},cookie);
  const legacy=await start("原有音樂");
  for(let offset=0,part=0;offset<bytes.length;offset+=legacy.chunkBytes,part++)assert.equal((await put(legacy.id,part,bytes.slice(offset,offset+legacy.chunkBytes))).status,200);
  assert.equal((await complete(legacy.id)).status,201);
  env.MEDIA=new LocalR2();env.MEDIA_UPLOADS="1";
  const newer=await start("新音樂");
  assert.equal(newer.chunkBytes,bytes.length);
  assert.equal((await complete(newer.id)).status,409);
  assert.equal((await put(newer.id,0,bytes)).status,200);
  assert.equal((await complete(newer.id)).status,201);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS count FROM music_chunks WHERE track_id=?").get(newer.id).count,0);
  assert.equal(env.MEDIA.objects.size,1);
  for(const t of [legacy,newer]){
    const audio=base+"/api/music/audio/"+t.id;
    const res=await worker.fetch(new Request(audio,{headers:{Range:"bytes=524286-524290"}}),env);
    assert.equal(res.status,206);assert.equal(res.headers.get("Content-Range"),"bytes 524286-524290/600000");
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()),bytes.slice(524286,524291));
    assert.deepEqual(new Uint8Array(await (await worker.fetch(new Request(audio),env)).arrayBuffer()),bytes);
  }
  const expired=await start("未完成"),cancelled=await start("取消");
  assert.equal((await put(expired.id,0,bytes)).status,200);
  assert.equal((await put(cancelled.id,0,bytes)).status,200);
  assert.equal((await call(env,"/api/music/uploads/"+cancelled.id,"DELETE",undefined,cookie)).status,200);
  assert.equal(env.MEDIA.objects.has("music/"+cancelled.id),false);
  env.DB.db.prepare("UPDATE music_tracks SET created_at=0 WHERE id=?").run(expired.id);
  await start("觸發清理");
  assert.equal(env.MEDIA.objects.has("music/"+expired.id),false);
  const edit=await call(env,"/api/music/playlist","POST",{tracks:[{id:legacy.id,title:"保留音樂"}],removed:[newer.id]},cookie);
  assert.equal(edit.status,200);assert.equal(env.MEDIA.objects.has("music/"+newer.id),false);
  assert.equal(env.MEDIA.objects.size,0);
  assert.equal((await call(env,"/api/music/audio/"+legacy.id)).status,200);
});

test("D1 remains the default even with the legacy R2 binding present",async()=>{
  const env=makeEnv();env.MEDIA=new LocalR2();
  const login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const stage=await call(env,"/api/scenes/photos/stage","POST",photo,cookie);
  assert.equal(stage.status,201);const {stageId}=await stage.json();
  assert.equal(env.DB.db.prepare("SELECT payload FROM staged_scene_photos WHERE id=?").get(stageId).payload,photo.data);
  const data=new TextEncoder().encode("ID3xxxxxxxxxxxx");
  const start=await call(env,"/api/music/uploads","POST",{title:"D1 test",format:"mp3",size:data.length},cookie);
  assert.equal(start.status,201);const {id,chunkBytes}=await start.json();assert.equal(chunkBytes,524288);
  const put=await worker.fetch(new Request(base+"/api/music/uploads/"+id+"/0",{method:"PUT",headers:{Origin:base,"X-Archive-Client":"1",Cookie:cookie},body:data}),env);
  assert.equal(put.status,200);
  assert.equal((await call(env,"/api/music/uploads/"+id+"/complete","POST",{},cookie)).status,201);
  assert.equal(env.MEDIA.objects.size,0);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM music_chunks WHERE track_id=?").get(id).n,1);
});

test("faction emblems upload, replace, preserve existing on text edits, remove and clean up",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const entry={name:"世鼎會",type:"地下勢力"};
  assert.equal((await call(env,"/api/factions","POST",{...entry,emblem:photo})).status,401);
  const created=await call(env,"/api/factions","POST",{...entry,emblem:photo},cookie);
  assert.equal(created.status,201);const {id,emblemUrl}=await created.json();
  const read=async()=> (await (await call(env,"/api/factions")).json()).entries[0];
  assert.equal((await read()).emblemUrl,emblemUrl);
  assert.equal((await read()).emblem,undefined);
  assert.equal((await call(env,emblemUrl)).headers.get("content-type"),"image/webp");
  assert.equal((await call(env,"/api/factions","POST",{...entry,id,name:"更新"},cookie)).status,200);
  assert.equal((await read()).emblemUrl,emblemUrl);
  assert.equal((await call(env,"/api/factions","POST",{...entry,id,emblem:{...photo,data:"not-an-image"}},cookie)).status,400);
  assert.equal((await read()).emblemUrl,emblemUrl);
  const replacement=await (await call(env,"/api/factions","POST",{...entry,id,emblem:photo},cookie)).json();
  assert.notEqual(replacement.emblemUrl,emblemUrl);assert.equal((await call(env,emblemUrl)).status,404);
  assert.equal((await call(env,"/api/factions","POST",{...entry,id,emblem:null},cookie)).status,200);
  assert.equal((await read()).emblemUrl,null);
  assert.equal((await call(env,replacement.emblemUrl)).status,404);
  const restored=await (await call(env,"/api/factions","POST",{...entry,id,emblem:photo},cookie)).json();
  assert.equal((await call(env,"/api/factions/"+id,"DELETE",undefined,cookie)).status,200);
  assert.equal((await call(env,restored.emblemUrl)).status,404);
});
test("scene affiliations are optional, editable, preserved for old clients and deleted with scenes",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const scene={name:"御鼎會館",location:"京川市・中城區"};
  const create=await call(env,"/api/scenes","POST",{scene:{...scene,affiliation:" 世鼎會 "},photos:[]},cookie);
  assert.equal(create.status,201);const {id}=await create.json();
  const read=async()=> (await (await call(env,"/api/scenes")).json()).entries[0];
  assert.equal((await read()).affiliation,"世鼎會");
  assert.equal((await call(env,"/api/scenes","POST",{scene:{...scene,id},photos:[]},cookie)).status,200);
  assert.equal((await read()).affiliation,"世鼎會");
  assert.equal((await call(env,"/api/scenes","POST",{scene:{...scene,id,affiliation:"傅家"},photos:[]},cookie)).status,200);
  assert.equal((await read()).affiliation,"傅家");
  assert.equal((await call(env,"/api/scenes","POST",{scene:{...scene,id,affiliation:""},photos:[]},cookie)).status,200);
  assert.equal((await read()).affiliation,"");
  assert.equal((await call(env,"/api/scenes","POST",{scene:{...scene,id,affiliation:"傅家"},photos:[]},cookie)).status,200);
  assert.equal((await call(env,"/api/scenes/"+id,"DELETE",undefined,cookie)).status,200);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM scene_affiliations").get().n,0);
});

test("scene photo descriptions remain attached to photo IDs across reorder, edits and legacy saves",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const stage=async()=>await (await call(env,"/api/scenes/photos/stage","POST",photo,cookie)).json();
  const a=await stage(),b=await stage(),scene={name:"御鼎會館",location:"京川市"};
  const created=await call(env,"/api/scenes","POST",{scene,photos:[{...a,caption:"外觀"},{...b,caption:"大廳\n夜景"}]},cookie);
  assert.equal(created.status,201);const {id}=await created.json();scene.id=id;
  const read=async()=> (await (await call(env,"/api/scenes")).json()).entries[0].photos;
  assert.deepEqual((await read()).map(p=>[p.id,p.caption]),[[a.stageId,"外觀"],[b.stageId,"大廳\n夜景"]]);
  assert.equal((await call(env,"/api/scenes","POST",{scene,photos:[{id:b.stageId},{id:a.stageId,caption:"新外觀"}]},cookie)).status,200);
  assert.deepEqual((await read()).map(p=>[p.id,p.caption]),[[b.stageId,"大廳\n夜景"],[a.stageId,"新外觀"]]);
  assert.equal((await call(env,"/api/scenes","POST",{scene,photos:[{id:a.stageId,caption:"x".repeat(501)}]},cookie)).status,400);
  assert.equal((await read()).length,2);
  assert.equal((await call(env,"/api/scenes","POST",{scene,photos:[{id:a.stageId,caption:""}]},cookie)).status,200);
  assert.equal((await read())[0].caption,"");
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM scene_photo_captions").get().n,0);
});

test("multiple character photos retain independent horizontal, vertical and zoom framing after reordering",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const stage=async()=>await (await call(env,"/api/photos/stage","POST",photo,cookie)).json();
  const a=await stage(),b=await stage();
  const save=await call(env,"/api/characters","POST",{character:person,photos:[{...a,frameX:20,frameY:70,frameZoom:150},{...b,frameX:80,frameY:35,frameZoom:240}]},cookie);
  assert.equal(save.status,201);const id=(await save.json()).id;
  const get=async()=>(await (await call(env,"/api/characters")).json()).characters[0];
  assert.deepEqual((await get()).photos.map(p=>[p.frameX,p.frameY,p.frameZoom]),[[20,70,150],[80,35,240]]);
  const reorder=await call(env,"/api/characters","POST",{character:{...person,id},photos:[{id:b.stageId},{id:a.stageId}]},cookie);
  assert.equal(reorder.status,200);assert.deepEqual((await get()).photos.map(p=>[p.frameX,p.frameY,p.frameZoom]),[[80,35,240],[20,70,150]]);
});

test("character aliases are optional, editable, searchable by clients, preserved for legacy updates and removable",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const created=await call(env,"/api/characters","POST",{character:person,photos:[]},cookie);
  assert.equal(created.status,201);const {id}=await created.json();
  const get=async()=>(await (await call(env,"/api/characters")).json()).characters[0];
  assert.equal((await get()).alias,"");
  const update=alias=>call(env,"/api/characters","POST",{character:{...person,id,alias},photos:[]},cookie);
  assert.equal((await update("  Lucien  ")).status,200);assert.equal((await get()).alias,"Lucien");
  assert.equal((await call(env,"/api/characters","POST",{character:{...person,id,role:"更新職位"},photos:[]},cookie)).status,200);
  assert.equal((await get()).alias,"Lucien");assert.equal((await get()).role,"更新職位");
  assert.equal((await update(123)).status,400);
  assert.equal((await update("a".repeat(161))).status,400);
  assert.equal((await update("")).status,200);assert.equal((await get()).alias,"");
  assert.equal((await update("Lucien")).status,200);
  assert.equal((await call(env,"/api/characters/"+id,"DELETE",undefined,cookie)).status,200);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS count FROM character_aliases").get().count,0);
});

test("sixteen regular pictures plus two persona GIFs are accepted, and seventeen regular pictures are rejected",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0],gif={mime:"image/gif",data:btoa("GIF89a000000000000")};
  const stage=async payload=>(await (await call(env,"/api/photos/stage","POST",payload,cookie)).json());
  const regular=[];for(let i=0;i<17;i++)regular.push(await stage(photo));
  const gifs=[await stage(gif),await stage(gif)];
  const saved=await call(env,"/api/characters","POST",{character:person,photos:[...gifs,...regular.slice(0,16)]},cookie);
  assert.equal(saved.status,201);const {id}=await saved.json();
  const entry=(await (await call(env,"/api/characters")).json()).characters[0];
  assert.equal(entry.photos.length,18);assert.deepEqual(entry.photos.slice(-2).map(p=>p.mime),["image/gif","image/gif"]);
  assert.equal((await call(env,"/api/characters","POST",{character:{...person,id},photos:[...entry.photos.slice(0,16).map(p=>({id:p.id})),regular[16],{id:entry.photos[16].id}]},cookie)).status,400);
});

test("faction city-specific directory order is independent of category order and other cities",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const create=async(name)=>(await (await call(env,"/api/factions","POST",{name,type:"地下勢力",base:"京川市、臨港市"},cookie)).json()).id;
  const a=await create("甲會"),b=await create("乙會");
  const k=JSON.stringify(["京川市",""]),l=JSON.stringify(["臨港市",""]);
  const groups=[{key:k,ids:[a,b]},{key:l,ids:[b,a]}];
  assert.equal((await call(env,"/api/factions/order","POST",{dimension:"region",groups})).status,401);
  assert.equal((await call(env,"/api/factions/order","POST",{dimension:"region",groups},cookie)).status,200);
  assert.equal((await call(env,"/api/factions/order","POST",{ids:[b,a]},cookie)).status,200);
  const records=(await (await call(env,"/api/factions")).json()).entries;
  assert.equal(records.find(e=>e.id===a).directoryOrder,1);
  assert.deepEqual(records.find(e=>e.id===a).regionOrders,{[k]:0,[l]:1});
  assert.deepEqual(records.find(e=>e.id===b).regionOrders,{[k]:1,[l]:0});
  assert.equal((await call(env,"/api/factions/order","POST",{dimension:"region",groups:[{key:k,ids:[a]}]},cookie)).status,409);
});

test("scene directory order is authenticated, validates complete lists and saves each grouping independently",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const create=async name=>{const response=await call(env,"/api/scenes","POST",{scene:{name,location:"京川市",affiliation:"世鼎會"},photos:[]},cookie);assert.equal(response.status,201);return (await response.json()).id;};
  const a=await create("A"),b=await create("B"),c=await create("C");
  const save=(dimension,ids,auth=cookie)=>call(env,"/api/scenes/order","POST",{dimension,ids},auth);
  assert.equal((await save("faction",[b,a,c],"")).status,401);
  assert.equal((await save("faction",[b,a,c])).status,200);
  assert.equal((await save("region",[c,a,b])).status,200);
  assert.equal((await save("faction",[a,b,c])).status,200);
  assert.equal((await save("region",[a,b])).status,409);
  assert.equal((await save("region",[a,a,b])).status,400);
  assert.equal((await save("all",[a,b,c])).status,400);
  const records=(await (await call(env,"/api/scenes")).json()).entries;
  assert.deepEqual(records.find(e=>e.id===a).groupOrders,{faction:0,region:1});
  assert.deepEqual(records.find(e=>e.id===b).groupOrders,{faction:1,region:2});
  assert.deepEqual(records.find(e=>e.id===c).groupOrders,{faction:2,region:0});
});

test("scene introductions inherit live linked industry type until a custom introduction is saved",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const industry={name:"瀾庭",type:"高級酒店・精品旅宿"};
  const created=await call(env,"/api/industries","POST",industry,cookie);
  assert.equal(created.status,201);
  const industryId=(await created.json()).id;
  const scene={name:"瀾庭",location:"臨港市・月灣"};
  const create=await call(env,"/api/scenes","POST",{scene,photos:[]},cookie);
  assert.equal(create.status,201);
  const {id}=await create.json();
  const read=async()=> (await (await call(env,"/api/scenes")).json()).entries[0];
  const save=description=>call(env,"/api/scenes","POST",{scene:{...scene,id,...(description===undefined?{}:{description})},photos:[]},cookie);
  assert.equal((await read()).industryType,industry.type);
  assert.equal((await read()).description,"");
  assert.equal((await save(" 自訂簡介 ")).status,200);
  assert.equal((await save()).status,200);
  assert.equal((await read()).description,"自訂簡介");
  assert.equal((await call(env,"/api/industries","POST",{...industry,id:industryId,type:"精品旅宿・宴會"},cookie)).status,200);
  assert.equal((await read()).industryType,"精品旅宿・宴會");
  assert.equal((await save("")).status,200);
  assert.equal((await read()).description,"");
  assert.equal((await save("x".repeat(1001))).status,400);
  assert.equal((await save("獨立簡介")).status,200);
  assert.equal((await call(env,"/api/scenes/"+id,"DELETE",undefined,cookie)).status,200);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM scene_descriptions").get().n,0);
});


test("city creation atomically saves all named districts with editor authorization and city introduction",async()=>{
  const env=makeEnv(),body={name:"新測試市",intro:"城市介紹",details:"城市地標",regions:[{name:"北區",intro:"北區介紹",details:"北區地標"},{name:"南區",intro:"南區介紹",details:"南區地標"}]};
  assert.equal((await call(env,"/api/map-cities","POST",body)).status,401);
  const login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  assert.equal((await call(env,"/api/map-cities","POST",{name:"重複測試市",regions:[{name:"北區"},{name:"北區"}]},cookie)).status,400);
  assert.deepEqual((await (await call(env,"/api/map-places")).json()).places,[]);
  const response=await call(env,"/api/map-cities","POST",body,cookie);
  assert.equal(response.status,201);
  const {places}=await response.json();assert.equal(places.length,3);
  assert.deepEqual(places[0],{name:body.name,city:"",type:"",intro:body.intro,details:body.details,saved:true});
  const records=(await (await call(env,"/api/map-places")).json()).places;
  assert.equal(records.length,3);
  assert.equal(records.find(p=>p.name==="北區"&&p.city===body.name).intro,"北區介紹");
  assert.equal(records.find(p=>p.name==="南區"&&p.city===body.name).details,"南區地標");
  assert.equal((await call(env,"/api/map-cities","POST",{...body,regions:[{name:"西區"}]},cookie)).status,409);
  assert.equal((await call(env,"/api/map-cities","POST",{name:"京川市",regions:[]},cookie)).status,409);
  assert.equal((await (await call(env,"/api/map-places")).json()).places.length,3);
});

test("city delete is authorized, removes map data and districts, preserves people, and supports recreating the name",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const name="測試港市";
  assert.equal((await call(env,"/api/map-cities","POST",{name,intro:"介紹",regions:[{name:"北區"}]},cookie)).status,201);
  assert.equal((await call(env,"/api/characters","POST",{character:{...person,city:name},photos:[]},cookie)).status,201);
  assert.equal((await call(env,"/api/map-cities","DELETE",{name})).status,401);
  assert.equal((await call(env,"/api/map-cities","DELETE",{name},cookie)).status,200);
  const read=async()=>await (await call(env,"/api/map-places")).json();
  const after=await read();assert.ok(after.hiddenCities.includes(name));assert.ok(!after.places.some(p=>p.city===name||p.name===name));
  assert.equal((await (await call(env,"/api/characters")).json()).characters[0].city,name);
  assert.equal((await call(env,"/api/map-cities","POST",{name,regions:[]},cookie)).status,201);
  assert.ok(!(await read()).hiddenCities.includes(name));
});

test("renaming a custom city moves its districts and preserves the edited introduction",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const oldName="原城市",name="新城市";
  assert.equal((await call(env,"/api/map-cities","POST",{name:oldName,regions:[{name:"北區",intro:"區域內容"}]},cookie)).status,201);
  assert.equal((await call(env,"/api/map-cities","PUT",{oldName,name,intro:"新介紹",details:"地標"},cookie)).status,200);
  const after=await (await call(env,"/api/map-places")).json();
  assert.ok(after.hiddenCities.includes(oldName));
  assert.equal(after.places.find(p=>p.name===name).intro,"新介紹");
  assert.equal(after.places.find(p=>p.city===name&&p.name==="北區").intro,"區域內容");
  assert.ok(!after.places.some(p=>p.name===oldName||p.city===oldName));
});

test("character JPG and PNG originals survive staging, save, framing and retrieval; invalid images stay rejected",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const originals=[
    {mime:"image/jpeg",data:btoa("\xff\xd8\xff"+"x".repeat(22))},
    {mime:"image/png",data:btoa("\x89PNG\r\n\x1a\n"+"x".repeat(20))},
    photo
  ];
  const refs=[];
  for(const original of originals){
    const response=await call(env,"/api/photos/stage","POST",original,cookie);
    assert.equal(response.status,201);
    refs.push({...await response.json(),frameX:30,frameY:40,frameZoom:120});
  }
  const bad=[{...originals[0],mime:"image/png"},{...photo,mime:"image/svg+xml"},{mime:"image/png",data:btoa("\x89PNG\r\n\x1a\n"+"x".repeat(1_100_000))}];
  for(const invalid of bad)assert.equal((await call(env,"/api/photos/stage","POST",invalid,cookie)).status,400);
  assert.equal((await call(env,"/api/characters","POST",{character:person,photos:refs},cookie)).status,201);
  const entry=(await (await call(env,"/api/characters")).json()).characters[0];
  assert.deepEqual(entry.photos.map(p=>p.mime),originals.map(p=>p.mime));
  for(let i=0;i<originals.length;i++){
    const response=await call(env,entry.photos[i].url);
    assert.equal(response.headers.get("content-type"),originals[i].mime);
    assert.equal(Buffer.from(await response.arrayBuffer()).toString("base64"),originals[i].data);
    assert.equal(entry.photos[i].frameZoom,120);
  }
});

test("multi-faction character can be ordered in both member lists without losing city values",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const ids=[];
  for(const name of ["墨宸會","黑色秩序"]){
    const r=await call(env,"/api/factions","POST",{name,type:"勢力"},cookie);
    assert.equal(r.status,201);ids.push((await r.json()).id);
  }
  const create=await call(env,"/api/characters","POST",{character:{...person,city:"京川市｜臨港市",faction:"墨宸會｜黑色秩序"},photos:[]},cookie);
  assert.equal(create.status,201);const id=(await create.json()).id;
  for(const factionId of ids)assert.equal((await call(env,"/api/factions/order","POST",{factionId,ids:[id]},cookie)).status,200);
  assert.equal((await call(env,"/api/characters/order","POST",{dimension:"city",ids:[id]},cookie)).status,200);
  const saved=(await (await call(env,"/api/characters")).json()).characters[0];
  assert.equal(saved.city,"京川市｜臨港市");assert.equal(saved.faction,"墨宸會｜黑色秩序");
});

test("city order persists for the public, is editor-only, and follows city rename and deletion",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const read=async()=>(await (await call(env,"/api/map-places")).json()).cityOrder;
  const save=(names,auth=cookie)=>call(env,"/api/map-cities/order","POST",{names},auth);
  assert.deepEqual(await read(),[]);
  assert.equal((await call(env,"/api/map-cities","POST",{name:"測試市",regions:[]},cookie)).status,201);
  const names=["測試市","青陵市","京川市","臨港市"];
  assert.equal((await save(names,null)).status,401);
  assert.equal((await save([...names,"海外"])).status,409);
  assert.equal((await save([...names,"測試市"])).status,400);
  assert.equal((await save(names)).status,200);assert.deepEqual(await read(),names);
  assert.equal((await call(env,"/api/map-cities","PUT",{oldName:"測試市",name:"新市"},cookie)).status,200);
  assert.deepEqual(await read(),["新市","青陵市","京川市","臨港市"]);
  assert.equal((await call(env,"/api/map-cities","DELETE",{name:"新市"},cookie)).status,200);
  assert.deepEqual(await read(),["青陵市","京川市","臨港市"]);
});

test("CG gallery is independent, editor-authorized, supports image downloads and persistent sorting",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const read=async()=>(await (await call(env,"/api/cg")).json()).entries;
  assert.deepEqual(await read(),[]);
  assert.equal((await call(env,"/api/cg","POST",{title:"CG",image:photo})).status,401);
  assert.equal((await call(env,"/api/cg","POST",{title:"CG"},cookie)).status,400);
  const create=async title=>{const r=await call(env,"/api/cg","POST",{title,image:photo},cookie);assert.equal(r.status,201);return (await r.json()).id;};
  const a=await create("CG一"),b=await create("");
  assert.deepEqual((await read()).map(e=>e.id),[a,b]);
  assert.ok(!(await read())[0].payload);
  assert.deepEqual((await (await call(env,"/api/scenes")).json()).entries,[]);
  assert.equal((await call(env,"/api/cg/"+a+"/image")).headers.get("content-type"),"image/webp");
  assert.match((await call(env,"/api/cg/"+a+"/image/download")).headers.get("content-disposition"),/^attachment/);
  assert.equal((await call(env,"/api/cg","POST",{id:a,title:"改名",description:"說明"},cookie)).status,200);
  assert.equal((await read())[0].title,"改名");
  assert.equal((await call(env,"/api/cg/order","POST",{ids:[b,a]})).status,401);
  assert.equal((await call(env,"/api/cg/order","POST",{ids:[a]},cookie)).status,409);
  assert.equal((await call(env,"/api/cg/order","POST",{ids:[b,a]},cookie)).status,200);
  assert.deepEqual((await read()).map(e=>e.id),[b,a]);
  assert.equal((await call(env,"/api/cg/"+a,"DELETE")).status,401);
  assert.equal((await call(env,"/api/cg/"+a,"DELETE",undefined,cookie)).status,200);
  assert.equal((await call(env,"/api/cg/"+a+"/image")).status,404);
  assert.deepEqual((await read()).map(e=>e.id),[b]);
});


test("CG work categories preserve old entries, allow reassignment and persist covers without exposing payload",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  // Simulate an existing archive on the previous schema, before classification was introduced.
  const legacyId=crypto.randomUUID();
  env.DB.db.exec("CREATE TABLE cg_entries (id TEXT PRIMARY KEY,title TEXT NOT NULL DEFAULT '',description TEXT NOT NULL DEFAULT '',mime TEXT NOT NULL,payload TEXT NOT NULL,position INTEGER NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)");
  env.DB.db.prepare("INSERT INTO cg_entries VALUES(?,?,?,?,?,?,?,?)").run(legacyId,"舊CG","原說明",photo.mime,photo.data,0,"2026-12-29","2026-12-29");
  const read=async()=>await (await call(env,"/api/cg")).json();
  const before=await read();
  assert.deepEqual(before.works.map(x=>x.title),["暮色經年","以吻封罪","禁愛無期"]);
  assert.equal(before.entries[0].workId,"");assert.equal(before.entries[0].category,"");
  assert.equal((await call(env,before.entries[0].url)).status,200);
  assert.equal((await call(env,"/api/cg","POST",{id:legacyId,title:"舊CG",description:"原說明",workId:"kiss",category:"story"},cookie)).status,200);
  assert.equal((await read()).entries[0].workId,"kiss");
  assert.equal((await read()).entries[0].category,"story");
  assert.equal((await call(env,"/api/cg","POST",{id:legacyId,title:"改標題",description:"原說明"},cookie)).status,200);
  assert.equal((await read()).entries[0].workId,"kiss");assert.equal((await read()).entries[0].category,"story");
  assert.equal((await call(env,"/api/cg","POST",{id:legacyId,title:"CG",workId:"invalid"},cookie)).status,400);
  assert.equal((await call(env,"/api/cg","POST",{id:legacyId,title:"CG",category:"invalid"},cookie)).status,400);
  assert.equal((await call(env,"/api/cg","POST",{title:"聯動",workId:"series",category:"interaction",image:photo},cookie)).status,400);
  const response=await call(env,"/api/cg","POST",{title:"舊聯動CG",workId:"forbidden",category:"interaction",image:photo},cookie);
  assert.equal(response.status,201);const second=(await response.json()).id;
  env.DB.db.prepare("UPDATE cg_classifications SET work_id='series' WHERE entry_id=?").run(second);
  assert.deepEqual((await read()).entries.map(e=>[e.id,e.workId,e.category]),[[legacyId,"kiss","story"],[second,"","interaction"]]);
  assert.equal((await call(env,"/api/cg/"+second+"/image")).status,200);
  assert.equal((await call(env,"/api/cg","POST",{id:second,title:"保留舊CG",workId:"forbidden",category:"interaction"},cookie)).status,200);
  assert.equal((await read()).entries[1].workId,"forbidden");
  assert.equal((await call(env,"/api/cg/works","POST",{id:"kiss",image:photo})).status,401);
  assert.equal((await call(env,"/api/cg/works","POST",{id:"invalid",image:photo},cookie)).status,400);
  assert.equal((await call(env,"/api/cg/works","POST",{id:"kiss",image:photo},cookie)).status,200);
  const work=(await read()).works.find(w=>w.id==="kiss");
  assert.ok(work.coverUrl);assert.equal(work.payload,undefined);
  assert.equal((await call(env,work.coverUrl)).headers.get("content-type"),"image/webp");
  assert.equal((await call(env,"/api/cg/works","POST",{id:"kiss",removeCover:true},cookie)).status,200);
  assert.equal((await read()).works.find(w=>w.id==="kiss").coverUrl,null);
  assert.equal((await call(env,work.coverUrl)).status,404);
  assert.equal((await call(env,"/api/cg/"+legacyId,"DELETE",undefined,cookie)).status,200);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) n FROM cg_classifications WHERE entry_id=?").get(legacyId).n,0);
  assert.equal((await read()).entries[0].id,second);
});

test("CG title and description preserve cute Unicode symbols through saving and reading",async()=>{
  const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const title="性感小野貓♡",description="ʚ♡ɞ\nฅ^•ﻌ•^ฅ ✧˖°";
  const result=await call(env,"/api/cg","POST",{title,description,workId:"muse",category:"character",image:photo},cookie);
  assert.equal(result.status,201);
  const id=(await result.json()).id;
  const read=(await (await call(env,"/api/cg")).json()).entries.find(e=>e.id===id);
  assert.equal(read.title,title);assert.equal(read.description,description);
  assert.equal((await call(env,"/api/cg/"+id+"/image")).status,200);
});

test("CG framing persists independently of original image bytes and legacy records, with validation and access control",async()=>{
 const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
 const create=async(title)=>{const r=await call(env,"/api/cg","POST",{title,workId:"kiss",category:"story",image:photo},cookie);assert.equal(r.status,201);return (await r.json()).id;};
 const a=await create("相遇"),b=await create("舊照片");
 const get=async(id)=>(await (await call(env,"/api/cg")).json()).entries.find(x=>x.id===id);
 const frame=({frameX,frameY,frameZoom})=>({frameX,frameY,frameZoom});
 const defaults={frameX:50,frameY:50,frameZoom:100},changed={frameX:0,frameY:82.5,frameZoom:145};
 // A pre-existing row with no crop metadata displays the centered default.
 env.DB.db.prepare("DELETE FROM cg_framing WHERE entry_id=?").run(b);
 assert.deepEqual(frame(await get(b)),defaults);
 const update={id:a,title:"相遇",...changed};
 assert.equal((await call(env,"/api/cg","POST",update)).status,401);
 assert.equal((await call(env,"/api/cg","POST",update,cookie)).status,200);
 assert.deepEqual(frame(await get(a)),changed);
 assert.deepEqual(frame(await get(b)),defaults);
 assert.equal((await call(env,"/api/cg","POST",{id:a,title:"相遇",frameX:101,frameY:40,frameZoom:145},cookie)).status,400);
 assert.equal((await call(env,"/api/cg","POST",{id:a,title:"相遇",frameX:20},cookie)).status,400);
 assert.equal((await call(env,"/api/cg","POST",{id:a,title:"相遇",frameX:20,frameY:40,frameZoom:301},cookie)).status,400);
 assert.deepEqual(frame(await get(a)),changed);
 assert.equal((await call(env,"/api/cg","POST",{id:a,title:"改標題"},cookie)).status,200);
 assert.deepEqual(frame(await get(a)),changed);
 const original=Buffer.from(photo.data,"base64");
 for(const path of [(await get(a)).url,(await get(a)).downloadUrl])assert.deepEqual(Buffer.from(await (await call(env,path)).arrayBuffer()),original);
 assert.equal((await call(env,"/api/cg","POST",{id:a,title:"改標題",...defaults},cookie)).status,200);
 assert.deepEqual(frame(await get(a)),defaults);
 assert.equal((await call(env,"/api/cg/"+a,"DELETE",undefined,cookie)).status,200);
 assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM cg_framing WHERE entry_id=?").get(a).n,0);
});

test("CG image replacement immediately returns a new versioned entry and preserves the original download route",async()=>{
 const env=makeEnv(),login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
 const original=photo,replacement={mime:"image/webp",data:btoa("RIFFyyyyWEBPzzzzzzz")};
 const first=await call(env,"/api/cg","POST",{title:"替換前",workId:"muse",category:"story",image:original},cookie);
 assert.equal(first.status,201);const before=await first.json();
 assert.match(before.entry.url,/\?v=/);assert.equal(before.entry.id,before.id);
 assert.deepEqual(Buffer.from(await (await call(env,before.entry.url)).arrayBuffer()),Buffer.from(original.data,"base64"));
 const edit=await call(env,"/api/cg","POST",{id:before.id,title:"替換後",image:replacement,frameX:60,frameY:25,frameZoom:120},cookie);
 assert.equal(edit.status,200);const after=await edit.json();
 assert.equal(after.id,before.id);assert.notEqual(after.entry.url,before.entry.url);assert.notEqual(after.entry.downloadUrl,before.entry.downloadUrl);
 assert.equal(after.entry.title,"替換後");assert.equal(after.entry.workId,"muse");assert.equal(after.entry.frameY,25);
 const listed=(await (await call(env,"/api/cg")).json()).entries.find(e=>e.id===before.id);
 assert.deepEqual(listed,after.entry);
 for(const url of [after.entry.url,after.entry.downloadUrl]){
   const imageResponse=await call(env,url);
   assert.equal(imageResponse.status,200);
   if(url===after.entry.downloadUrl)assert.match(imageResponse.headers.get("cache-control"),/no-store/);
   else assert.equal(imageResponse.headers.get("cache-control"),"private, max-age=300");
   assert.deepEqual(Buffer.from(await imageResponse.arrayBuffer()),Buffer.from(replacement.data,"base64"));
 }
 assert.deepEqual(Buffer.from(await (await call(env,"/api/cg/"+before.id+"/image")).arrayBuffer()),Buffer.from(replacement.data,"base64"));
});

test("R2 original staging is editor-only; scene and CG downloads return exact original bytes, previews stay lightweight",async()=>{
  const env=makeEnv();
  const raw=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(1_100_000,9)]),files=new Map();
  let requests=0,failReads=false,failWrites=false;
  env.ORIGINALS={
    put:async(key,bytes,options)=>{requests++;if(failWrites)throw Error("private storage failure");assert.match(key,/^r2\/[0-9a-f-]{36}\.png$/);assert.equal(options.httpMetadata.contentType,"image/png");assert.deepEqual(Buffer.from(bytes),raw);files.set(key,Buffer.from(bytes));return {size:bytes.byteLength};},
    get:async(key)=>{if(failReads)throw Error("private storage failure");const bytes=files.get(key);return bytes?{size:bytes.length,body:new Response(bytes).body}:null;}
  };
  {
    const login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
    const upload=(auth=cookie,origin=base,mime="image/png",body=raw)=>worker.fetch(new Request(base+"/api/photo-originals/stage",{method:"POST",headers:{"Origin":origin,"X-Archive-Client":"1","Content-Type":mime,...(auth?{Cookie:auth}:{})},body}),env);
    assert.equal((await upload("")).status,401);assert.equal((await upload(cookie,"https://evil.example")).status,403);assert.equal((await upload(cookie,base,"image/png",Buffer.alloc(20))).status,400);assert.equal(requests,0);
    failWrites=true;const failed=await upload();assert.equal(failed.status,503);assert.match((await failed.json()).error,/R2 原圖上傳失敗/);failWrites=false;
    const binding=env.ORIGINALS;delete env.ORIGINALS;const unbound=await upload();assert.equal(unbound.status,503);assert.match((await unbound.json()).error,/尚未啟用/);env.ORIGINALS=binding;
    const stage=await upload();assert.equal(stage.status,201);const original=await stage.json();
    assert.deepEqual(Object.keys(original),["originalStageId"]);
    const p=await (await call(env,"/api/scenes/photos/stage","POST",photo,cookie)).json();
    const scene=await call(env,"/api/scenes","POST",{scene:{name:"高清場景",location:"示例"},photos:[{...p,...original,caption:"保留說明",branchKey:"main"}]},cookie);
    assert.equal(scene.status,201);
    const entry=(await (await call(env,"/api/scenes")).json()).entries[0].photos[0];
    assert.ok(entry.originalUrl);assert.equal(entry.caption,"保留說明");assert.equal(entry.branchKey,"main");
    assert.deepEqual(Buffer.from(await (await call(env,entry.url)).arrayBuffer()),Buffer.from(photo.data,"base64"));
    for(const url of [entry.originalUrl,entry.downloadUrl]){const res=await call(env,url);assert.equal(res.status,200);assert.equal(res.headers.get("content-type"),"image/png");assert.deepEqual(Buffer.from(await res.arrayBuffer()),raw);}
    failReads=true;assert.equal((await call(env,entry.originalUrl)).status,503);assert.equal((await call(env,entry.url)).status,200);failReads=false;
    const another=await (await upload()).json();
    const cg=await call(env,"/api/cg","POST",{title:"高清CG",workId:"muse",category:"story",image:photo,...another},cookie);
    assert.equal(cg.status,201);const saved=(await cg.json()).entry;
    assert.ok(saved.originalUrl);assert.deepEqual(Buffer.from(await (await call(env,saved.downloadUrl)).arrayBuffer()),raw);
    const textEdit=await call(env,"/api/cg","POST",{id:saved.id,title:"修改說明",description:"保留原圖"},cookie);
    assert.equal(textEdit.status,200);assert.ok((await textEdit.json()).entry.originalUrl);
    const replace=await call(env,"/api/cg","POST",{id:saved.id,title:"換圖",image:photo},cookie);
    assert.equal(replace.status,200);assert.equal((await replace.json()).entry.originalUrl,undefined);
    assert.equal(files.size,2,"No original files deleted");
    // Legacy Drive records remain untouched, but never trigger cloud access or prevent the old download.
    env.DB.db.prepare("UPDATE archive_photo_originals SET file_id=? WHERE kind='scene' AND photo_id=?").run("legacy-drive-file",entry.id);
    const legacy=(await (await call(env,"/api/scenes")).json()).entries[0].photos[0];
    assert.equal(legacy.originalUrl,undefined);
    assert.equal((await call(env,entry.originalUrl)).status,404);
    assert.equal((await call(env,legacy.downloadUrl)).status,200);
    assert.equal((await call(env,"/api/drive/setup")).status,404);
    assert.equal((await call(env,"/api/drive/oauth/callback")).status,404);
  }
});

test("site-wide original associations retain exact bytes for character, emblem, CG cover and map; scene thumbnails are editor-only derivatives",async()=>{
  const env=makeEnv(),files=new Map();
  const raw=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(1_100_000,13)]);
  env.ORIGINALS={
    put:async(key,bytes,options)=>{files.set(key,{bytes:Buffer.from(bytes),httpMetadata:options.httpMetadata});return {size:bytes.byteLength};},
    get:async key=>{const value=files.get(key);return value?{size:value.bytes.length,body:new Response(value.bytes).body,httpMetadata:value.httpMetadata}:null;}
  };
  const login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD}),cookie=login.headers.get("set-cookie").split(";")[0];
  const stage=async()=>{const r=await worker.fetch(new Request(base+"/api/photo-originals/stage",{method:"POST",headers:{"Origin":base,"Cookie":cookie,"X-Archive-Client":"1","Content-Type":"image/png"},body:raw}),env);assert.equal(r.status,201);return await r.json();};
  const exact=async url=>{const r=await call(env,url);assert.equal(r.status,200);assert.equal(r.headers.get("content-type"),"image/png");assert.deepEqual(Buffer.from(await r.arrayBuffer()),raw);};
  const cStage=await (await call(env,"/api/photos/stage","POST",photo,cookie)).json();
  const char=await call(env,"/api/characters","POST",{character:person,photos:[{...cStage,...await stage()}]},cookie);assert.equal(char.status,201);
  const character=(await (await call(env,"/api/characters")).json()).characters[0];
  assert.ok(character.photos[0].originalUrl);await exact(character.photos[0].originalUrl);
  const downloaded=await call(env,character.photos[0].url+"/download");
  assert.equal(downloaded.status,200);
  assert.equal(downloaded.headers.get("content-type"),"image/png");
  assert.equal(decodeURIComponent(downloaded.headers.get("content-disposition")),"attachment; filename*=UTF-8''測試人物-1.png");
  assert.deepEqual(Buffer.from(await downloaded.arrayBuffer()),raw);
  assert.equal((await call(env,character.photos[0].url)).headers.get("content-disposition"),"inline");
  const faction=await call(env,"/api/factions","POST",{name:"原圖勢力",emblem:{...photo,...await stage()}},cookie);assert.equal(faction.status,201);await exact((await faction.json()).emblemUrl+"/original");
  const cover=await call(env,"/api/cg/works","POST",{id:"muse",image:photo,...await stage()},cookie);assert.equal(cover.status,200);await exact("/api/cg/works/muse/cover/original");
  assert.equal((await call(env,"/api/cg/works","POST",{id:"kiss",image:photo},cookie)).status,200);
  const [work,legacy,empty]=(await (await call(env,"/api/cg")).json()).works;
  assert.equal(work.coverOriginalUrl,work.coverUrl.replace("/cover?","/cover/original?"));
  await exact(work.coverOriginalUrl);
  assert.deepEqual(Buffer.from(await (await call(env,work.coverUrl)).arrayBuffer()),Buffer.from(photo.data,"base64"));
  assert.equal(legacy.coverOriginalUrl,undefined);assert.equal(empty.coverUrl,null);
  assert.equal((await call(env,"/api/cg/works","POST",{id:"muse",image:photo},cookie)).status,200);
  assert.equal((await (await call(env,"/api/cg")).json()).works[0].coverOriginalUrl,undefined);
  const map=await call(env,"/api/map-art","POST",{city:"示例城市",revision:null,markers:[],image:{...photo,width:1200,height:700,...await stage()}},cookie);assert.equal(map.status,200);await exact((await map.json()).map.src);
  const sStage=await (await call(env,"/api/scenes/photos/stage","POST",photo,cookie)).json();
  assert.equal((await call(env,"/api/scenes","POST",{scene:{name:"舊場景",location:"示例"},photos:[sStage]},cookie)).status,201);
  const old=(await (await call(env,"/api/scenes")).json()).entries[0].photos[0];
  const body={cover:photo,thumbnail:photo};
  assert.equal((await call(env,old.url+"/thumb","POST",body)).status,401);
  assert.equal((await call(env,old.url+"/thumb","POST",body,cookie)).status,200);
  const updated=(await (await call(env,"/api/scenes")).json()).entries[0].photos[0];
  for(const url of [updated.coverUrl,updated.thumbnailUrl]){
    const res=await call(env,url);assert.equal(res.status,200);assert.equal(res.headers.get("cache-control"),"private, max-age=86400");assert.deepEqual(Buffer.from(await res.arrayBuffer()),Buffer.from(photo.data,"base64"));
  }
  assert.deepEqual(Buffer.from(await (await call(env,old.url)).arrayBuffer()),Buffer.from(photo.data,"base64"));
  assert.equal(updated.originalUrl,undefined);
});

test("matched-original restore checks editor, preview and exact source hashes, never replaces a saved original or archive record",async()=>{
  const env=makeEnv(),files=new Map(),raw=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(1024,11)]);
  env.ORIGINALS={put:async(key,data)=>{files.set(key,Buffer.from(data));return {size:data.byteLength};},get:async key=>{const bytes=files.get(key);return bytes?{body:new Response(bytes).body,size:bytes.length}:null;}};
  const sha=async bytes=>Buffer.from(await crypto.subtle.digest("SHA-256",bytes)).toString("hex");
  const cookie=(await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD})).headers.get("set-cookie").split(";")[0];
  const stage=await (await call(env,"/api/scenes/photos/stage","POST",photo,cookie)).json();
  const made=await call(env,"/api/scenes","POST",{scene:{name:"比對場景",location:"示例"},photos:[{...stage,caption:"不變",branchKey:"main"}]},cookie);assert.equal(made.status,201);
  const entry=(await (await call(env,"/api/scenes")).json()).entries[0],old=entry.photos[0];
  const previewHash=await sha(Buffer.from(photo.data,"base64")),originalHash=await sha(raw);
  const request=(auth=cookie,previous=previewHash,original=originalHash,data=raw)=>worker.fetch(new Request(base+"/api/photo-originals/restore/scene/"+old.id,{method:"POST",headers:{Origin:base,"X-Archive-Client":"1","Content-Type":"image/png","X-Archive-Preview-SHA256":previous,"X-Archive-Original-SHA256":original,...(auth?{Cookie:auth}:{})},body:data}),env);
  assert.equal((await request("")).status,401);
  assert.equal((await request(cookie,"0".repeat(64))).status,409);
  assert.equal((await request(cookie,previewHash,"0".repeat(64))).status,409);
  assert.equal(files.size,0);
  const restored=await request();assert.equal(restored.status,201);assert.equal((await restored.json()).status,"restored");
  const updated=(await (await call(env,"/api/scenes")).json()).entries[0];
  assert.deepEqual({...updated.photos[0],originalUrl:undefined},{...old,originalUrl:undefined});assert.equal(updated.id,entry.id);
  assert.deepEqual(Buffer.from(await (await call(env,updated.photos[0].originalUrl)).arrayBuffer()),raw);
  assert.equal((await (await request()).json()).status,"already");assert.equal(files.size,1);
  assert.equal((await request(cookie,previewHash,"0".repeat(64))).status,409);assert.equal(files.size,1);
});

test("PNG persona retains exact bytes, is distinct from regular PNG and survives editing and sorting",async()=>{
  const env=makeEnv(), login=await call(env,"/api/login","POST",{password:env.EDIT_PASSWORD});
  const cookie=login.headers.get("set-cookie").split(";")[0];
  const png={mime:"image/png",data:"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII="};
  const stage=async p=>{const r=await call(env,"/api/photos/stage","POST",p,cookie);assert.equal(r.status,201);return r.json();};
  const regular=await stage(png), persona=await stage(png),gif=await stage({mime:"image/gif",data:btoa("GIF89a000000000000")});
  const create=await call(env,"/api/characters","POST",{character:person,photos:[{...persona,persona:true},regular,gif]},cookie);
  assert.equal(create.status,201);const id=(await create.json()).id;
  const get=async()=> (await (await call(env,"/api/characters")).json()).characters[0];
  let entry=await get();assert.deepEqual(entry.photos.map(p=>[p.mime,p.persona===true]),[["image/png",false],["image/png",true],["image/gif",true]]);
  const image=await call(env,entry.photos[1].url);assert.equal(image.headers.get("content-type"),"image/png");assert.equal(Buffer.from(await image.arrayBuffer()).toString("base64"),png.data);
  assert.equal((await call(env,"/api/characters/order","POST",{dimension:"all",ids:[id]},cookie)).status,200);
  const third=await stage(png);
  assert.equal((await call(env,"/api/characters","POST",{character:{...person,id},photos:[...entry.photos.map(p=>({id:p.id})),{...third,persona:true}]},cookie)).status,400);
  const tooLarge=await stage({mime:"image/png",data:btoa("\x89PNG\r\n\x1a\n"+"x".repeat(102400))});
  assert.equal((await call(env,"/api/characters","POST",{character:{...person,id},photos:[{...tooLarge,persona:true}]},cookie)).status,400);
  assert.equal((await call(env,"/api/characters","POST",{character:{...person,id},photos:entry.photos.map(p=>({id:p.id}))},cookie)).status,200);
  entry=await get();assert.equal(entry.photos[1].persona,true);
});
