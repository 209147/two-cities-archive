import {ensureOriginals,originalRecord,stageOriginal,serveOriginal} from "./original-photos.js";
import {characterAffiliations,characterMemberships} from "../public/character-affiliations.js";
import {inferScenePhotoBranch,sceneBranchKey} from "../public/scene-branches.js";
import {sceneLocation,sceneRegionNames,SCENE_PHOTO_LIMIT} from "../public/scene-regions.js";
import {handleMusicApi} from "./music.js";
import {sceneKey,removeMediaObjects} from "./media.js";
const encoder = new TextEncoder();
const LIMIT = 16;
const GIF_LIMIT = 2;
const MAX_GIF_BYTES = 102_400;
const MAX_GIF_B64 = Math.ceil(MAX_GIF_BYTES/3)*4;
const MAX_IMAGE_B64 = 1_450_000;
const MAX_BODY = 2_000_000;
const COOKIE = "archive_editor";
const SESSION_SECONDS = 8 * 60 * 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FIELDS = {name:120,role:160,alias:160,city:100,family:120,faction:120,age:40,persona:8000,bio:16000,relations:12000,appearance:12000,personality:12000};
const TRAIT_FIELDS = ["appearance","personality"];
const EXTRA_CHARACTER_FIELDS = [...TRAIT_FIELDS,"alias"];

class HTTPError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
function secureHeaders(extra={}){
  return {"Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex, nofollow, noarchive",...extra};
}
function json(data,status=200,headers={}){
  return new Response(JSON.stringify(data),{status,headers:secureHeaders({"Content-Type":"application/json; charset=utf-8",...headers})});
}
function fail(status,msg){throw new HTTPError(status,msg);}
function base64url(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
async function hmac(secret,text){
  const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return base64url(await crypto.subtle.sign("HMAC",key,encoder.encode(text)));
}
async function equals(a,b){
  if(typeof a!=="string"||typeof b!=="string") return false;
  const [ha,hb]=await Promise.all([crypto.subtle.digest("SHA-256",encoder.encode(a)),crypto.subtle.digest("SHA-256",encoder.encode(b))]);
  const x=new Uint8Array(ha),y=new Uint8Array(hb);let mismatch=0;
  for(let i=0;i<x.length;i++)mismatch|=x[i]^y[i];
  return mismatch===0;
}
function configured(env){
  return typeof env.EDIT_PASSWORD==="string" && env.EDIT_PASSWORD.length>=8 && typeof env.SESSION_SECRET==="string" && env.SESSION_SECRET.length>=32;
}
async function validSession(req,env){
  if(!configured(env))return false;
  const token=(req.headers.get("Cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(COOKIE+"="))?.slice(COOKIE.length+1);
  if(!token)return false;
  const [exp,nonce,sig,...rest]=token.split(".");
  if(rest.length||!/^\d{10,12}$/.test(exp||"")||!UUID.test(nonce||"")||!sig||Number(exp)<=Math.floor(Date.now()/1000))return false;
  return equals(sig,await hmac(env.SESSION_SECRET,"session:"+exp+"."+nonce+":"+await hmac(env.SESSION_SECRET,"password:"+env.EDIT_PASSWORD)));
}
function sessionCookie(req,value,age){
  const secure=new URL(req.url).protocol==="https:"?"; Secure":"";
  return COOKIE+"="+value+"; Path=/; HttpOnly; SameSite=Strict; Max-Age="+age+secure;
}
function checkMutation(req){
  if(req.headers.get("Origin")!==new URL(req.url).origin||req.headers.get("X-Archive-Client")!=="1")fail(403,"不允許跨站操作。");
}
async function parseJson(req){
  if(!req.headers.get("Content-Type")?.startsWith("application/json"))fail(415,"需要 JSON 格式。");
  if(Number(req.headers.get("Content-Length")||0)>MAX_BODY)fail(413,"檔案太大。");
  const reader=req.body?.getReader();if(!reader)fail(400,"沒有資料。");
  let size=0;const chunks=[];while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_BODY){await reader.cancel();fail(413,"檔案太大。");}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
  try{return JSON.parse(new TextDecoder().decode(bytes));}catch{fail(400,"JSON 格式不正確。");}
}
async function login(req,env){
  if(typeof env.EDIT_PASSWORD!=="string" || env.EDIT_PASSWORD.length<8)fail(503,"設定未完成：請確認 EDIT_PASSWORD 已設定，且至少 8 個字元。");
  if(typeof env.SESSION_SECRET!=="string" || env.SESSION_SECRET.length<32)fail(503,"設定未完成：請確認 SESSION_SECRET 已設定，且至少 32 個字元。");
  const body=await parseJson(req);
  if(typeof body?.password!=="string"||body.password.length>512)fail(400,"請輸入密碼。");
  const now=Math.floor(Date.now()/1000), start=Math.floor(now/900)*900;
  const ip=req.headers.get("CF-Connecting-IP")||"local";
  const fingerprint=await hmac(env.SESSION_SECRET,"rate:"+ip);
  const rate=await env.DB.prepare(`INSERT INTO login_attempts(fingerprint,window_start,attempts) VALUES(?,?,1)
    ON CONFLICT(fingerprint) DO UPDATE SET attempts=CASE WHEN window_start=excluded.window_start THEN attempts+1 ELSE 1 END,
    window_start=excluded.window_start RETURNING attempts`).bind(fingerprint,start).first();
  if(rate.attempts>8)fail(429,"嘗試次數過多，請稍後再試。");
  if(!await equals(body.password,env.EDIT_PASSWORD))fail(401,"密碼不正確。");
  await env.DB.prepare("DELETE FROM login_attempts WHERE fingerprint=? OR window_start<?").bind(fingerprint,start-86400).run();
  const exp=now+SESSION_SECONDS, nonce=crypto.randomUUID();
  const sig=await hmac(env.SESSION_SECRET,"session:"+exp+"."+nonce+":"+await hmac(env.SESSION_SECRET,"password:"+env.EDIT_PASSWORD));
  return json({authorized:true},200,{"Set-Cookie":sessionCookie(req,exp+"."+nonce+"."+sig,SESSION_SECONDS)});
}
function cleanFields(data){
  if(!data||typeof data!=="object"||Array.isArray(data))fail(400,"人物資料格式不正確。");
  const result={};
  for(const [key,max] of Object.entries(FIELDS)){
    let value=data[key]??"";
    if(typeof value!=="string")fail(400,"欄位格式不正確。");
    value=value.trim();
    const visible=["persona","bio","relations","appearance","personality"].includes(key)?value.replace(/#\[([^\]\r\n]*)\]\((?:character|faction|industry|event):([0-9a-f-]{36})\)/gi,(whole,name,id)=>{
      if(!UUID.test(id))return whole;
      try{return "#"+decodeURIComponent(name);}catch{return whole;}
    }):value;
    if(visible.length>max)fail(400,"欄位文字超出長度限制。");result[key]=value;
  }
  if(!result.name)fail(400,"姓名不得空白。");
  return result;
}
function validatePhoto(photo,{allowOriginal=false}={}){
  if(!photo||typeof photo!=="object")fail(400,"圖片資料格式不正確。");
  if(photo.id){
    if(typeof photo.id!=="string"||!UUID.test(photo.id))fail(400,"圖片識別碼不正確。");
    return {id:photo.id};
  }
  const gif=photo.mime==="image/gif";
  if(!(allowOriginal?["image/jpeg","image/png","image/webp","image/gif"]:["image/webp","image/gif"]).includes(photo.mime)||typeof photo.data!=="string"||photo.data.length<(gif?16:24)||photo.data.length>(gif?MAX_GIF_B64:MAX_IMAGE_B64)||photo.data.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(photo.data))fail(400,allowOriginal?"圖片須為容量限制內的 JPG、PNG、WebP 或 100KB 以內的 GIF。":"圖片必須為 WebP 或 100KB 以內的 GIF。");
  try{
    const header=atob(photo.data.slice(0,24));
    if(gif){if(!["GIF87a","GIF89a"].includes(header.slice(0,6)))throw new Error();const n=photo.data.length/4*3-(photo.data.endsWith("==")?2:photo.data.endsWith("=")?1:0);if(n>MAX_GIF_BYTES)throw new Error();}
    else if(photo.mime==="image/jpeg"){if(!header.startsWith("\xff\xd8\xff"))throw new Error();}
    else if(photo.mime==="image/png"){if(!header.startsWith("\x89PNG\r\n\x1a\n"))throw new Error();}
    else if(header.slice(0,4)!=="RIFF"||header.slice(8,12)!=="WEBP")throw new Error();
  }catch{fail(400,"圖片格式不正確。");}
  return {id:crypto.randomUUID(),mime:photo.mime,data:photo.data};
}
// A safely repeatable, additive schema upgrade for already-deployed D1 archives.
const personaReady=new WeakSet();
async function ensurePersonaPhotos(env){
  if(personaReady.has(env.DB))return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS photo_personas (photo_id TEXT PRIMARY KEY REFERENCES photos(id) ON DELETE CASCADE)").run();
  personaReady.add(env.DB);
}
const framingReady=new WeakSet();
async function ensureFraming(env){
  if(!framingReady.has(env.DB)){
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS photo_framing (
  photo_id TEXT PRIMARY KEY REFERENCES photos(id) ON DELETE CASCADE,
  x REAL NOT NULL DEFAULT 50 CHECK(x >= 0 AND x <= 100),
  y REAL NOT NULL DEFAULT 50 CHECK(y >= 0 AND y <= 100)
);`).run();
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS photo_zoom (
  photo_id TEXT PRIMARY KEY REFERENCES photos(id) ON DELETE CASCADE,
  zoom REAL NOT NULL DEFAULT 100 CHECK(zoom >= 100 AND zoom <= 300)
);`).run();
    framingReady.add(env.DB);
  }
}
const traitsReady=new WeakSet();
async function ensureTraits(env){
  if(!traitsReady.has(env.DB)){
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS character_traits (
  character_id TEXT PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,
  appearance TEXT NOT NULL DEFAULT '',
  personality TEXT NOT NULL DEFAULT ''
);`).run();
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS character_aliases (
  character_id TEXT PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE,
  alias TEXT NOT NULL DEFAULT ''
);`).run();
    traitsReady.add(env.DB);
  }
}
function cleanFrame(p){
  if(p.frameX===undefined&&p.frameY===undefined&&p.frameZoom===undefined)return null;
  const valid=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=100;
  if((p.frameX!==undefined||p.frameY!==undefined)&&(!valid(p.frameX)||!valid(p.frameY)))fail(400,"封面取景位置不正確。");
  if(p.frameZoom!==undefined&&(typeof p.frameZoom!=="number"||!Number.isFinite(p.frameZoom)||p.frameZoom<100||p.frameZoom>300))fail(400,"封面縮放比例不正確。");
  return {x:p.frameX,y:p.frameY,zoom:p.frameZoom};
}
const characterOrderReady=new WeakSet();
async function ensureCharacterOrder(env){
  if(characterOrderReady.has(env.DB))return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS character_directory_order (id INTEGER PRIMARY KEY CHECK(id=1), ids TEXT NOT NULL)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS character_group_order (dimension TEXT PRIMARY KEY, ids TEXT NOT NULL)").run();
  // Only independent views need their own order. Persona follows the directory.
  for(const dimension of ["faction","family","city"]){
    await env.DB.prepare("INSERT OR IGNORE INTO character_group_order(dimension,ids) VALUES(?,COALESCE((SELECT ids FROM character_directory_order WHERE id=1),'[]'))").bind(dimension).run();
  }
  characterOrderReady.add(env.DB);
}
async function saveCharacterOrder(req,env){
  await ensureCharacterOrder(env);
  const body=await parseJson(req),ids=body?.ids;
  if(!Array.isArray(ids)||ids.length>10000||ids.some(id=>typeof id!=="string"||!UUID.test(id))||new Set(ids).size!==ids.length)fail(400,"排序資料不正確。");
  const dimension=body.dimension??"all";
  if(dimension==="persona")fail(400,"人素依照全部人物的順序顯示，請調整全部人物排序。");
  if(!["all","faction","family","city"].includes(dimension))fail(400,"排序分類不正確。");
  const current=(await env.DB.prepare("SELECT id FROM characters").all()).results||[];
  const known=new Set(current.map(c=>c.id));
  if(ids.length!==known.size||ids.some(id=>!known.has(id)))fail(409,"人物名錄已有變動，請重新載入。");
  if(dimension==="all")await env.DB.prepare("INSERT INTO character_directory_order(id,ids) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET ids=excluded.ids").bind(JSON.stringify(ids)).run();
  else await env.DB.prepare("INSERT INTO character_group_order(dimension,ids) VALUES(?,?) ON CONFLICT(dimension) DO UPDATE SET ids=excluded.ids").bind(dimension,JSON.stringify(ids)).run();
  return json({ok:true});
}
async function stagedOriginal(env,stageId){
  if(stageId===undefined)return null;
  await ensureOriginals(env);
  if(typeof stageId!=="string"||!UUID.test(stageId)||!await originalRecord(env,"staged",stageId))fail(400,"原圖暫存已失效，請重新上傳。");
  return stageId;
}
const bindOriginal=(db,kind,id,stageId)=>db.prepare("UPDATE archive_photo_originals SET kind=?,photo_id=? WHERE kind='staged' AND photo_id=?").bind(kind,id,stageId);
async function linkedOriginal(env,kind,id,name,download=false){
  await ensureOriginals(env);
  const record=await originalRecord(env,kind,id);
  if(!record)fail(404,"尚未保存高清原圖。");
  return serveOriginal(env,record,name,download,{fail,secureHeaders});
}
async function listCharacters(env){
  await ensurePersonaPhotos(env);
  await ensureOriginals(env);
  await ensureFraming(env);
  await ensureTraits(env);
  await ensureCharacterOrder(env);
  const results=await env.DB.batch([
    env.DB.prepare("SELECT c.*,COALESCE(t.appearance,'') AS appearance,COALESCE(t.personality,'') AS personality,COALESCE(a.alias,'') AS alias FROM characters c LEFT JOIN character_traits t ON t.character_id=c.id LEFT JOIN character_aliases a ON a.character_id=c.id ORDER BY c.created_at ASC,c.id ASC"),
    env.DB.prepare("SELECT p.id,p.character_id,p.position,p.mime,(p.mime='image/gif' OR pp.photo_id IS NOT NULL) AS isPersona,COALESCE(f.x,50) AS frameX,COALESCE(f.y,50) AS frameY,COALESCE(z.zoom,100) AS frameZoom,o.photo_id IS NOT NULL AS hasOriginal FROM photos p LEFT JOIN photo_personas pp ON pp.photo_id=p.id LEFT JOIN photo_framing f ON f.photo_id=p.id LEFT JOIN photo_zoom z ON z.photo_id=p.id LEFT JOIN archive_photo_originals o ON o.kind='character' AND o.photo_id=p.id AND o.file_id LIKE 'r2/%' ORDER BY p.position ASC"),
    env.DB.prepare("SELECT ids FROM character_directory_order WHERE id=1"),
    env.DB.prepare("SELECT dimension,ids FROM character_group_order WHERE dimension IN ('faction','family','city')")
  ]);
  const entries=results[0].results||[],photos=results[1].results||[],map=new Map();
  for(const p of photos){if(!map.has(p.character_id))map.set(p.character_id,[]);map.get(p.character_id).push({id:p.id,url:"/api/photos/"+p.id,...(p.hasOriginal?{originalUrl:"/api/photos/"+p.id+"/original"}:{}),mime:p.mime,...(p.isPersona?{persona:true}:{}),frameX:p.frameX,frameY:p.frameY,frameZoom:p.frameZoom});}
  const orderRow=results[2].results?.[0];
  const order=new Map((orderRow?JSON.parse(orderRow.ids):[]).map((id,index)=>[id,index]));
  const groupRows=results[3].results||[];
  const groups=groupRows.map(row=>[row.dimension,new Map(JSON.parse(row.ids).map((id,index)=>[id,index]))]);
  return entries.map(r=>({...r,directoryOrder:order.get(r.id),groupOrders:Object.fromEntries(groups.filter(([,ranks])=>ranks.has(r.id)).map(([dimension,ranks])=>[dimension,ranks.get(r.id)])),photos:map.get(r.id)||[]}));
}
async function saveCharacter(req,env){
  await ensurePersonaPhotos(env);
  const body=await parseJson(req);
  const data=cleanFields(body?.character);
  const photos=body?.photos;
  if(!Array.isArray(photos)||photos.length>LIMIT+GIF_LIMIT)fail(400,"每位人物最多 16 張一般照片與 2 張人素照片。");
  const parsed=photos.map(p=>{
    if(!p||typeof p!=="object")fail(400,"圖片資料格式不正確。");
    const frame=cleanFrame(p);
    if(typeof p.stageId==="string"&&UUID.test(p.stageId))return {id:p.stageId,staged:true,frame,persona:p.persona===true,originalStageId:p.originalStageId};
    if(typeof p.id==="string"&&UUID.test(p.id))return {id:p.id,frame};
    fail(400,"圖片識別碼不正確。");
  });
  const ids=parsed.map(p=>p.id);
  if(new Set(ids).size!==ids.length)fail(400,"照片重複。");
  const existing=body.character.id;
  if(existing&&(!UUID.test(existing)||typeof existing!=="string"))fail(400,"人物識別碼不正確。");
  const id=existing||crypto.randomUUID(),now=new Date().toISOString();
  if(existing){
    const row=await env.DB.prepare("SELECT id FROM characters WHERE id=?").bind(id).first();
    if(!row)fail(404,"人物不存在。");
  }
  const old=await env.DB.prepare("SELECT p.id,p.mime,pp.photo_id IS NOT NULL AS isPersona FROM photos p LEFT JOIN photo_personas pp ON pp.photo_id=p.id WHERE p.character_id=?").bind(id).all();
  const oldIds=new Set((old.results||[]).map(p=>p.id));
  const mimeById=new Map((old.results||[]).map(p=>[p.id,p.mime]));
  const personaIds=new Set((old.results||[]).filter(p=>p.isPersona||p.mime==="image/gif").map(p=>p.id));
  if(parsed.some(p=>!p.staged&&!oldIds.has(p.id)))fail(400,"圖片並不屬於此人物。");
  const staged=parsed.filter(p=>p.staged);
  const originals=staged.map(p=>p.originalStageId).filter(x=>x!==undefined);
  if(new Set(originals).size!==originals.length)fail(400,"原圖不可重複。");
  for(const original of originals)await stagedOriginal(env,original);
  if(staged.length){
    const available=await env.DB.prepare("SELECT id,mime,length(payload)/4*3 - CASE WHEN substr(payload,-2)='==' THEN 2 WHEN substr(payload,-1)='=' THEN 1 ELSE 0 END AS bytes FROM staged_photos WHERE id IN ("+staged.map(()=>"?").join(",")+")").bind(...staged.map(p=>p.id)).all();
    if((available.results||[]).length!==staged.length)fail(400,"暫存圖片已失效，請重新儲存。");
    for(const p of available.results||[]){
      mimeById.set(p.id,p.mime);
      const ref=staged.find(item=>item.id===p.id);
      if(p.mime==="image/gif"||ref.persona){
        if(!["image/gif","image/png"].includes(p.mime)||p.bytes>MAX_GIF_BYTES||ref.originalStageId)fail(400,"人素照片須為 100KB 以內的 GIF 或 PNG。");
        personaIds.add(p.id);
      }
    }
  }
  const gifCount=parsed.filter(p=>personaIds.has(p.id)).length;
  if(gifCount>GIF_LIMIT||parsed.length-gifCount>LIMIT)fail(400,"每位人物最多 16 張一般照片與 2 張人素照片。");
  parsed.sort((a,b)=>Number(personaIds.has(a.id))-Number(personaIds.has(b.id)));
  await ensureFraming(env);
  await ensureTraits(env);
  const keys=Object.keys(FIELDS).filter(key=>!EXTRA_CHARACTER_FIELDS.includes(key)),values=keys.map(key=>data[key]);
  const stmts=[env.DB.prepare(`INSERT INTO characters(id,${keys.join(",")},created_at,updated_at) VALUES(?,${keys.map(()=>"?").join(",")},?,?)
    ON CONFLICT(id) DO UPDATE SET ${keys.map(k=>k+"=excluded."+k).join(",")},updated_at=excluded.updated_at`).bind(id,...values,now,now)];
  if(TRAIT_FIELDS.some(key=>Object.hasOwn(body.character,key))){
    stmts.push(env.DB.prepare(`INSERT INTO character_traits(character_id,appearance,personality) VALUES(?,?,?)
      ON CONFLICT(character_id) DO UPDATE SET appearance=CASE WHEN ? THEN excluded.appearance ELSE character_traits.appearance END,
      personality=CASE WHEN ? THEN excluded.personality ELSE character_traits.personality END`).bind(id,data.appearance,data.personality,Number(Object.hasOwn(body.character,"appearance")),Number(Object.hasOwn(body.character,"personality"))));
  }
  if(Object.hasOwn(body.character,"alias")){
    if(data.alias)stmts.push(env.DB.prepare("INSERT INTO character_aliases(character_id,alias) VALUES(?,?) ON CONFLICT(character_id) DO UPDATE SET alias=excluded.alias").bind(id,data.alias));
    else stmts.push(env.DB.prepare("DELETE FROM character_aliases WHERE character_id=?").bind(id));
  }
  for(const oldId of oldIds){if(!ids.includes(oldId))stmts.push(env.DB.prepare("DELETE FROM photos WHERE id=? AND character_id=?").bind(oldId,id));}
  parsed.forEach((p,pos)=>{
    if(p.staged){
      stmts.push(env.DB.prepare("INSERT INTO photos(id,character_id,position,mime,payload) SELECT id,?,?,mime,payload FROM staged_photos WHERE id=?").bind(id,pos,p.id));
      stmts.push(env.DB.prepare("DELETE FROM staged_photos WHERE id=?").bind(p.id));
      if(p.originalStageId)stmts.push(bindOriginal(env.DB,"character",p.id,p.originalStageId));
      if(personaIds.has(p.id)&&mimeById.get(p.id)==="image/png")stmts.push(env.DB.prepare("INSERT INTO photo_personas(photo_id) VALUES(?)").bind(p.id));
    }else stmts.push(env.DB.prepare("UPDATE photos SET position=? WHERE id=? AND character_id=?").bind(pos,p.id,id));
    if(p.frame?.x!==undefined&&!personaIds.has(p.id))stmts.push(env.DB.prepare("INSERT INTO photo_framing(photo_id,x,y) VALUES(?,?,?) ON CONFLICT(photo_id) DO UPDATE SET x=excluded.x,y=excluded.y").bind(p.id,p.frame.x,p.frame.y));
    if(p.frame?.zoom!==undefined&&!personaIds.has(p.id))stmts.push(env.DB.prepare("INSERT INTO photo_zoom(photo_id,zoom) VALUES(?,?) ON CONFLICT(photo_id) DO UPDATE SET zoom=excluded.zoom").bind(p.id,p.frame.zoom));
  });
  await env.DB.batch(stmts);
  return json({id},existing?200:201);
}
async function stagePhoto(req,env){
  const body=await parseJson(req);
  const p=validatePhoto(body,{allowOriginal:true});
  if(!p.data)fail(400,"缺少圖片。");
  const now=Math.floor(Date.now()/1000);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM staged_photos WHERE created_at<?").bind(now-86400),
    env.DB.prepare("INSERT INTO staged_photos(id,mime,payload,created_at) VALUES(?,?,?,?)").bind(p.id,p.mime,p.data,now)
  ]);
  return json({stageId:p.id},201);
}
async function getPhoto(env,id,original=false,download=false){
  if(!UUID.test(id))fail(404,"圖片不存在。");
  let name;
  if(download){
    const info=await env.DB.prepare("SELECT c.name,p.position FROM photos p JOIN characters c ON c.id=p.character_id WHERE p.id=?").bind(id).first();
    if(!info)fail(404,"圖片不存在。");
    name=(info.name||"人物照片").replace(/[\x00-\x1f\x7f\\/:*?"<>|]/g,"_")+"-"+(info.position+1);
    await ensureOriginals(env);
    const saved=await originalRecord(env,"character",id);
    if(saved)return serveOriginal(env,saved,name,true,{fail,secureHeaders});
  }
  const p=await env.DB.prepare(original?"SELECT id FROM photos WHERE id=?":"SELECT mime,payload FROM photos WHERE id=?").bind(id).first();
  if(!p)fail(404,"圖片不存在。");
  if(original)return linkedOriginal(env,"character",id,"人物照片");
  const raw=atob(p.payload),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  const headers={"Content-Type":p.mime,"Content-Disposition":"inline","Cache-Control":"private, max-age=300"};
  if(download){
    const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"}[p.mime];
    headers["Content-Disposition"]="attachment; filename*=UTF-8''"+encodeURIComponent(name+"."+ext).replace(/'/g,"%27");
    headers["Cache-Control"]="private, no-store, max-age=0";
  }
  return new Response(bytes,{headers:secureHeaders(headers)});
}
// Additive tables: existing characters, photos and their IDs are untouched.
const archiveReady=new WeakSet();
const ENTRY_FIELDS={
  factions:{name:120,type:120,established:160,base:240,leader:240,size:160,scope:400,intro:16000,structure:12000,outposts:12000,members:12000,history:16000},
  industries:{name:120,type:120,owner:240,location:400,intro:24000},
  events:{title:240,time:240,sortTime:32,location:400,people:8000,relatedEvents:8000,background:24000,details:24000,otherRelated:16000}
};
async function ensureArchive(env){
  if(archiveReady.has(env.DB))return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS archive_entries (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('factions','events')),
    data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  )`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS industry_entries (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind='industries'),
    data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  )`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS event_comments (
    id TEXT PRIMARY KEY,event_id TEXT NOT NULL REFERENCES archive_entries(id) ON DELETE CASCADE,
    author TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL
  )`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS faction_emblems (
    id TEXT PRIMARY KEY, faction_id TEXT NOT NULL UNIQUE REFERENCES archive_entries(id) ON DELETE CASCADE,
    mime TEXT NOT NULL, payload TEXT NOT NULL
  )`).run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS archive_kind ON archive_entries(kind)").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS event_comment_event ON event_comments(event_id,created_at)").run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS map_places (
    city TEXT NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL,
    updated_at TEXT NOT NULL, PRIMARY KEY(city,name)
  )`).run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS map_city_hidden (name TEXT PRIMARY KEY)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS map_city_order (id INTEGER PRIMARY KEY CHECK(id=1), names TEXT NOT NULL)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS industry_region_orders (id INTEGER PRIMARY KEY CHECK(id=1), baseline TEXT NOT NULL, groups TEXT NOT NULL DEFAULT '[]')").run();
  await env.DB.prepare("INSERT OR IGNORE INTO industry_region_orders(id,baseline) SELECT 1,json_group_array(id) FROM (SELECT id FROM industry_entries WHERE json_type(data,'$.directoryOrder')='integer' ORDER BY json_extract(data,'$.directoryOrder'),id)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS faction_region_orders (id INTEGER PRIMARY KEY CHECK(id=1), baseline TEXT NOT NULL, groups TEXT NOT NULL DEFAULT '[]')").run();
  await env.DB.prepare("INSERT OR IGNORE INTO faction_region_orders(id,baseline) SELECT 1,json_group_array(id) FROM (SELECT id FROM archive_entries WHERE kind='factions' AND json_type(data,'$.directoryOrder')='integer' ORDER BY json_extract(data,'$.directoryOrder'),id)").run();
  archiveReady.add(env.DB);
}
function archiveText(value,max){
  if(value===undefined||value===null)return "";
  if(typeof value!=="string")fail(400,"欄位格式不正確。");
  value=value.trim();
  const visible=value.replace(/#\[([^\]\r\n]*)\]\((?:character|faction|industry|event):([0-9a-f-]{36})\)/gi,(whole,name,id)=>{
    if(!UUID.test(id))return whole;
    try{return "#"+decodeURIComponent(name);}catch{return whole;}
  });
  if(visible.length>max)fail(400,"欄位文字超出長度限制。");
  return value;
}
function archiveEntry(kind,body){
  if(!body||typeof body!=="object"||Array.isArray(body))fail(400,"資料格式不正確。");
  const data=Object.fromEntries(Object.entries(ENTRY_FIELDS[kind]).map(([key,max])=>[key,archiveText(body[key],max)]));
  if(kind==="factions"&&!data.name)fail(400,"勢力名稱不得空白。");
  if(kind==="industries"){
    if(!data.name)fail(400,"產業名稱不得空白。");
    // Optional patch: older editors and records without branches must not erase saved prose.
    if(Object.hasOwn(body,"branchIntro")&&(!Object.hasOwn(body,"branches")||body.branches?.length)){
      data.branchIntro=archiveText(body.branchIntro,24000);
    }
    if(Object.hasOwn(body,"mainName")){data.mainName=archiveText(body.mainName,120);if(/[\r\n\x00-\x1f]/.test(data.mainName))fail(400,"本館名稱格式不正確。");}
    // Older clients omit this optional property; json_patch preserves prior branches.
    if(Object.hasOwn(body,"branches")){
      if(!Array.isArray(body.branches)||body.branches.length>30)fail(400,"分店／分部最多 30 筆。");
      data.branches=body.branches.map(branch=>{
        if(!branch||typeof branch!=="object"||Array.isArray(branch))fail(400,"分店／分部格式不正確。");
        const name=archiveText(branch.name,120),location=archiveText(branch.location,400);
        if(!name||!location)fail(400,"分店／分部名稱與所在地不得空白。");
        return {name,location,...(branch.key!==undefined?{key:validBranchKey(branch.key)}:{})};
      });
    }
  }
  if(kind==="events"){
    if(body.id)for(const key of ["relatedEvents","background","otherRelated"])if(!Object.hasOwn(body,key))delete data[key];
    if(!data.title||!data.time)fail(400,"核心事件與發生時間不得空白。");
    if(data.sortTime&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(data.sortTime))fail(400,"排序時間格式不正確。");
  }
  return data;
}
const archiveTable=kind=>kind==="industries"?"industry_entries":"archive_entries";
async function listEntries(env,kind){
  await ensureArchive(env);
  const rows=(await env.DB.prepare(`SELECT id,data,created_at,updated_at FROM ${archiveTable(kind)} WHERE kind=? ORDER BY created_at,id`).bind(kind).all()).results||[];
  let entries=rows.map(r=>({...JSON.parse(r.data),id:r.id,created_at:r.created_at,updated_at:r.updated_at}));
  if(kind==="factions"){
    await ensureOriginals(env);
    const emblems=(await env.DB.prepare("SELECT e.id,e.faction_id,o.photo_id IS NOT NULL AS hasOriginal FROM faction_emblems e LEFT JOIN archive_photo_originals o ON o.kind='emblem' AND o.photo_id=e.id AND o.file_id LIKE 'r2/%'").all()).results||[];
    const urls=new Map(emblems.map(e=>[e.faction_id,{emblemUrl:"/api/faction-emblems/"+e.id,...(e.hasOriginal?{emblemOriginalUrl:"/api/faction-emblems/"+e.id+"/original"}:{})}]));
    entries=entries.map(e=>({...e,...(urls.get(e.id)||{emblemUrl:null})}));
  }
  if(!["industries","factions"].includes(kind))return entries;
  const regionTable=kind==="factions"?"faction_region_orders":"industry_region_orders";
  const order=await env.DB.prepare(`SELECT baseline,groups FROM ${regionTable} WHERE id=1`).first();
  const baseline=new Map(JSON.parse(order.baseline).map((id,index)=>[id,index]));
  const groups=JSON.parse(order.groups).map(({key,ids})=>[key,new Map(ids.map((id,index)=>[id,index]))]);
  return entries.map(entry=>({...entry,regionBaseline:baseline.get(entry.id)??null,regionOrders:Object.fromEntries(groups.filter(([,ranks])=>ranks.has(entry.id)).map(([key,ranks])=>[key,ranks.get(entry.id)]))}));
}
async function existingEntry(env,kind,id){
  if(typeof id!=="string"||!UUID.test(id))fail(404,"檔案不存在。");
  const row=await env.DB.prepare(`SELECT id FROM ${archiveTable(kind)} WHERE id=? AND kind=?`).bind(id,kind).first();
  if(!row)fail(404,"檔案不存在。");
}
async function saveEntry(req,env,kind){
  await ensureArchive(env);
  const body=await parseJson(req),data=archiveEntry(kind,body);
  if(body.id)await existingEntry(env,kind,body.id);
  if(kind==="industries"&&body.id){await ensureScenes(env);await linkMatchingIndustryScenes(env);}
  const id=body.id||crypto.randomUUID(),now=new Date().toISOString();
  const table=archiveTable(kind);
  const entryStatement=env.DB.prepare(`INSERT INTO ${table}(id,kind,data,created_at,updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET data=json_patch(${table}.data,excluded.data),updated_at=excluded.updated_at WHERE ${table}.kind=excluded.kind`)
    .bind(id,kind,JSON.stringify(data),now,now);
  if(kind==="factions"&&Object.hasOwn(body,"emblem")){
    const emblem=body.emblem;
    if(emblem===null){
      await env.DB.batch([entryStatement,env.DB.prepare("DELETE FROM faction_emblems WHERE faction_id=?").bind(id)]);
      return json({id,emblemUrl:null},body.id?200:201);
    }
    if(!emblem||emblem.id||emblem.mime!=="image/webp"||typeof emblem.data!=="string"||emblem.data.length>360000)fail(400,"徽章須為 270 KB 以內的 WebP 圖片。");
    const image=validatePhoto(emblem),original=await stagedOriginal(env,emblem.originalStageId);
    await env.DB.batch([entryStatement,env.DB.prepare("INSERT INTO faction_emblems(id,faction_id,mime,payload) VALUES(?,?,?,?) ON CONFLICT(faction_id) DO UPDATE SET id=excluded.id,mime=excluded.mime,payload=excluded.payload").bind(image.id,id,image.mime,image.data),...(original?[bindOriginal(env.DB,"emblem",image.id,original)]:[])]);
    return json({id,emblemUrl:"/api/faction-emblems/"+image.id,...(original?{emblemOriginalUrl:"/api/faction-emblems/"+image.id+"/original"}:{})},body.id?200:201);
  }
  if(kind==="industries"&&!body.id&&Object.hasOwn(body,"sceneDraft")){
    const draft=body.sceneDraft;
    if(!draft||!Array.isArray(draft.photos)||!draft.photos.length||draft.photos.length>SCENE_PHOTO_LIMIT||draft.photos.some(p=>!p?.stageId||p.id))fail(400,"請提供正確的新場景照片。");
    await ensureScenes(env);await linkMatchingIndustryScenes(env);
    const matches=(await env.DB.prepare("SELECT s.id,s.name,s.location FROM scenes s WHERE lower(trim(s.name))=lower(trim(?))").bind(data.name).all()).results;
    const sameIndustry=await env.DB.prepare("SELECT id FROM industry_entries WHERE lower(trim(json_extract(data,'$.name')))=lower(trim(?))").bind(data.name).first();
    let scene={...draft.scene,name:data.name,industryId:id},photos=draft.photos;
    if(matches.length===1&&!sameIndustry&&!await env.DB.prepare("SELECT scene_id FROM industry_scene_links WHERE scene_id=?").bind(matches[0].id).first()){
      const match=matches[0];
      // Preserve the existing scene's metadata and photos; append the new uploads.
      const old=(await env.DB.prepare("SELECT id FROM scene_photos WHERE scene_id=? ORDER BY position,id").bind(match.id).all()).results;
      scene={...match,industryId:id};photos=[...old,...photos];
    }
    const prepared=await prepareSceneWrite(env,{scene,photos},id);
    await env.DB.batch([entryStatement,...prepared.stmts]);
    return json({id},201);
  }
  if(kind==="industries"&&body.id&&(Object.hasOwn(data,"branches")||Object.hasOwn(data,"mainName"))){
    const old=await env.DB.prepare("SELECT s.id,s.name,CASE WHEN i.id IS NOT NULL THEN COALESCE(json_extract(i.data,'$.location'),'') ELSE s.location END AS location,COALESCE(json_extract(i.data,'$.branches'),b.branches,'[]') AS branches,COALESCE(json_extract(i.data,'$.mainName'),m.main_name,'') AS mainName FROM scenes s JOIN industry_scene_links l ON l.scene_id=s.id JOIN industry_entries i ON i.id=l.industry_id LEFT JOIN scene_branches b ON b.scene_id=s.id LEFT JOIN scene_main_names m ON m.scene_id=s.id WHERE i.id=?").bind(id).first();
    if(old){
      old.branches=JSON.parse(old.branches);
      const existing=(await env.DB.prepare("SELECT p.id,COALESCE(c.caption,'') AS caption FROM scene_photos p LEFT JOIN scene_photo_captions c ON c.photo_id=p.id LEFT JOIN scene_photo_branches k ON k.photo_id=p.id WHERE p.scene_id=? AND k.photo_id IS NULL").bind(old.id).all()).results;
      const assignments=old.branches.length?existing.map(p=>({...p,branchKey:inferScenePhotoBranch(old,p)})):[];
      await env.DB.batch([...assignments.map(p=>env.DB.prepare("INSERT OR IGNORE INTO scene_photo_branches(photo_id,branch_key) VALUES(?,?)").bind(p.id,p.branchKey)),entryStatement]);
      return json({id},200);
    }
  }
  await entryStatement.run();
  return json({id},body.id?200:201);
}
async function saveArchiveOrder(req,env,kind){
  await ensureArchive(env);
  const body=await parseJson(req),ids=body?.ids;
  if(body?.dimension==="region"){
    if(!["industries","factions"].includes(kind)||!Array.isArray(body.groups)||body.groups.length>1000)fail(400,"排序分類不正確。");
    const keys=new Set(),covered=new Set();
    const groups=body.groups.map(group=>{
      if(!group||typeof group.key!=="string"||!group.key||group.key.length>300||keys.has(group.key)||!Array.isArray(group.ids)||!group.ids.length||group.ids.length>1000||group.ids.some(id=>typeof id!=="string"||!UUID.test(id))||new Set(group.ids).size!==group.ids.length)fail(400,"排序資料不正確。");
      keys.add(group.key);group.ids.forEach(id=>covered.add(id));
      return {key:group.key,ids:group.ids};
    });
    const entries=await listEntries(env,kind),known=new Set(entries.map(e=>e.id));
    if(covered.size!==known.size||[...covered].some(id=>!known.has(id)))fail(409,"名錄已有變動，請重新載入。");
    const regionTable=kind==="factions"?"faction_region_orders":"industry_region_orders";
    await env.DB.prepare(`UPDATE ${regionTable} SET groups=? WHERE id=1`).bind(JSON.stringify(groups)).run();
    return json({ok:true});
  }
  if(body?.dimension!==undefined&&body.dimension!=="owner")fail(400,"排序分類不正確。");
  if(!Array.isArray(ids)||ids.length>1000||ids.some(id=>typeof id!=="string"||!UUID.test(id))||new Set(ids).size!==ids.length)fail(400,"排序資料不正確。");
  const now=new Date().toISOString();
  if(body.factionId!==undefined){
    if(kind!=="factions")fail(400,"排序資料不正確。");
    await existingEntry(env,"factions",body.factionId);
    const row=await env.DB.prepare("SELECT data FROM archive_entries WHERE id=? AND kind='factions'").bind(body.factionId).first();
    const name=JSON.parse(row.data).name;
    const members=((await env.DB.prepare("SELECT id,faction,family FROM characters").all()).results||[]).filter(c=>characterMemberships(c).includes(name.trim()));
    if(ids.length!==members.length||ids.some(id=>!members.some(c=>c.id===id)))fail(409,"成員名單已有變動，請重新開啟檔案。");
    await env.DB.prepare("UPDATE archive_entries SET data=json_set(data,'$.memberOrder',json(?)),updated_at=? WHERE id=? AND kind='factions'").bind(JSON.stringify(ids),now,body.factionId).run();
  }else{
    const entries=await listEntries(env,kind),known=new Set(entries.map(e=>e.id));
    if(ids.length!==known.size||ids.some(id=>!known.has(id)))fail(409,"名錄已有變動，請重新載入。");
    const table=archiveTable(kind),encoded=JSON.stringify(ids);
    await env.DB.prepare(`UPDATE ${table} SET data=json_set(data,'$.directoryOrder',(SELECT CAST(key AS INTEGER) FROM json_each(?) WHERE value=${table}.id)),updated_at=? WHERE kind=? AND id IN (SELECT value FROM json_each(?))`).bind(encoded,now,kind,encoded).run();
  }
  return json({ok:true});
}
async function listEventCommentCounts(env){
  await ensureArchive(env);
  const rows=(await env.DB.prepare("SELECT e.id AS event_id, COUNT(c.id) AS count FROM archive_entries e LEFT JOIN event_comments c ON c.event_id=e.id WHERE e.kind='events' GROUP BY e.id").all()).results||[];
  return json({counts:Object.fromEntries(rows.map(row=>[row.event_id,Number(row.count)]))});
}
async function listComments(env,id){
  await ensureArchive(env);await existingEntry(env,"events",id);
  const rows=(await env.DB.prepare("SELECT id,author,body,created_at FROM event_comments WHERE event_id=? ORDER BY created_at,id").bind(id).all()).results||[];
  return json({comments:rows});
}
async function addComment(req,env,id){
  await ensureArchive(env);await existingEntry(env,"events",id);
  const body=await parseJson(req),author=archiveText(body?.author,100)||"編輯者",content=archiveText(body?.body,8000);
  if(!content)fail(400,"留言不得空白。");
  const commentId=crypto.randomUUID();
  await env.DB.prepare("INSERT INTO event_comments(id,event_id,author,body,created_at) VALUES(?,?,?,?,?)")
    .bind(commentId,id,author,content,new Date().toISOString()).run();
  return json({id:commentId},201);
}
async function listMapPlaces(env){
  await ensureArchive(env);
  const rows=(await env.DB.prepare("SELECT city,name,data FROM map_places ORDER BY city,name").all()).results||[];
  const hidden=(await env.DB.prepare("SELECT name FROM map_city_hidden ORDER BY name").all()).results||[];
  const order=await env.DB.prepare("SELECT names FROM map_city_order WHERE id=1").first();
  return json({places:rows.map(row=>({...JSON.parse(row.data),city:row.city,name:row.name,saved:true})),hiddenCities:hidden.map(row=>row.name),cityOrder:order?JSON.parse(order.names):[]});
}
async function writeMapPlace(req,env,remove=false){
  await ensureArchive(env);
  const input=await parseJson(req);
  if(!input||typeof input!=="object"||Array.isArray(input))fail(400,"地點資料格式不正確。");
  const name=archiveText(input.name,120),city=archiveText(input.city,120);
  if(!name||name===city||/[\r\n]/.test(name+city))fail(400,"地點名稱不正確。");
  if(remove){
    // Delete only the custom data, never existing map artwork or other archive records.
    await env.DB.prepare("DELETE FROM map_places WHERE city=? AND name=?").bind(city,name).run();
  }else{
    const data={type:archiveText(input.type,120),intro:archiveText(input.intro,16000),details:archiveText(input.details,16000)};
    await env.DB.prepare(`INSERT INTO map_places(city,name,data,updated_at) VALUES(?,?,?,?)
       ON CONFLICT(city,name) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at`).bind(city,name,JSON.stringify(data),new Date().toISOString()).run();
  }
  return json({ok:true});
}
// Create the city and all of its named districts in one atomic write.
async function createMapCity(req,env){
  await ensureArchive(env);
  const input=await parseJson(req);
  if(!input||typeof input!=="object"||Array.isArray(input)||!Array.isArray(input.regions)||input.regions.length>30)fail(400,"城市資料格式不正確。");
  const city=archiveText(input.name,120);
  if(!city||city==="海外"||city===OVERVIEW_MAP_KEY||/[\r\n]/.test(city))fail(400,"城市名稱不正確。");
  if(await mapCityExists(env,city))fail(409,"已有相同城市，請從該城市新增區域。");
  const names=new Set(),records=[{name:city,city:"",type:"",intro:archiveText(input.intro,16000),details:archiveText(input.details,16000),saved:true}];
  for(const row of input.regions){
    if(!row||typeof row!=="object"||Array.isArray(row))fail(400,"區域資料格式不正確。");
    const name=archiveText(row.name,120),intro=archiveText(row.intro,16000),details=archiveText(row.details,16000);
    if(!name||name===city||/[\r\n]/.test(name)||names.has(name))fail(400,"區域名稱空白、重複或不正確。");
    names.add(name);records.push({name,city,type:"",intro,details,saved:true});
  }
  const now=new Date().toISOString();
  await env.DB.batch([...records.map(({name,city,type,intro,details})=>env.DB.prepare("INSERT INTO map_places(city,name,data,updated_at) VALUES(?,?,?,?)").bind(city,name,JSON.stringify({type,intro,details}),now)),env.DB.prepare("DELETE FROM map_city_hidden WHERE name=?").bind(city)]);
  return json({places:records},201);
}
const BUILTIN_MAP_CITIES=["京川市","臨港市","青陵市"];
const OVERVIEW_MAP_KEY="__world_overview__";
async function mapCityExists(env,city){
  if(await env.DB.prepare("SELECT name FROM map_city_hidden WHERE name=?").bind(city).first())return false;
  return BUILTIN_MAP_CITIES.includes(city)||!!(await env.DB.prepare("SELECT 1 FROM map_places WHERE (city='' AND name=?) OR city=? LIMIT 1").bind(city,city).first()||((await env.DB.prepare("SELECT DISTINCT city FROM characters").all()).results||[]).some(r=>characterAffiliations(r.city).includes(city)));
}
async function saveMapCityOrder(req,env){
  await ensureArchive(env);
  const input=await parseJson(req);
  if(!Array.isArray(input?.names)||input.names.some(name=>typeof name!=="string"||!name||name!==name.trim()||/[\r\n]/.test(name))||new Set(input.names).size!==input.names.length)fail(400,"城市排序格式不正確。");
  const [places,hidden,people]=await Promise.all([
    env.DB.prepare("SELECT city,name FROM map_places").all(),
    env.DB.prepare("SELECT name FROM map_city_hidden").all(),
    env.DB.prepare("SELECT DISTINCT city FROM characters").all()
  ]);
  const names=new Set([...BUILTIN_MAP_CITIES,...(places.results||[]).map(row=>row.city||row.name),...(people.results||[]).flatMap(row=>characterAffiliations(row.city))]);
  names.delete("海外");names.delete(OVERVIEW_MAP_KEY);names.delete("");
  for(const row of hidden.results||[])names.delete(row.name);
  if(input.names.length!==names.size||input.names.some(name=>!names.has(name)))fail(409,"城市清單已變更，請重新整理再調整順序。");
  await env.DB.prepare("INSERT INTO map_city_order(id,names) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET names=excluded.names").bind(JSON.stringify(input.names)).run();
  return json({ok:true});
}
async function changeMapCity(req,env,remove){
  await ensureArchive(env);await ensureMapArt(env);
  const input=await parseJson(req);
  if(!input||typeof input!=="object"||Array.isArray(input))fail(400,"城市資料格式不正確。");
  const name=archiveText(input.name,120),oldName=remove?name:archiveText(input.oldName,120);
  if(!name||!oldName||[name,oldName].some(value=>value==="海外"||value===OVERVIEW_MAP_KEY)||/[\r\n]/.test(name+oldName))fail(400,"城市名稱不正確。");
  if(!await mapCityExists(env,oldName))fail(404,"找不到此城市。");
  const db=env.DB;
  if(remove){
    // A tombstone also prevents a built-in or character-derived city from reappearing.
    await db.batch([db.prepare("DELETE FROM map_places WHERE (city='' AND name=?) OR city=?").bind(name,name),db.prepare("DELETE FROM map_art WHERE city=?").bind(name),db.prepare("INSERT OR IGNORE INTO map_city_hidden(name) VALUES(?)").bind(name),db.prepare("UPDATE map_city_order SET names=(SELECT json_group_array(value) FROM json_each(names) WHERE value<>?) WHERE id=1").bind(name)]);
  }else{
    if(name===oldName||BUILTIN_MAP_CITIES.includes(oldName)||BUILTIN_MAP_CITIES.includes(name))fail(400,"內建地圖城市名稱不可變更。");
    if(await mapCityExists(env,name))fail(409,"已有相同城市。");
    const data={type:archiveText(input.type,120),intro:archiveText(input.intro,16000),details:archiveText(input.details,16000)},now=new Date().toISOString();
    await db.batch([
      db.prepare("DELETE FROM map_places WHERE city='' AND name=?").bind(oldName),
      db.prepare("UPDATE map_places SET city=?,updated_at=? WHERE city=?").bind(name,now,oldName),
      db.prepare("INSERT INTO map_places(city,name,data,updated_at) VALUES('',?,?,?)").bind(name,JSON.stringify(data),now),
      db.prepare("UPDATE map_art SET city=? WHERE city=?").bind(name,oldName),
      db.prepare("INSERT OR IGNORE INTO map_city_hidden(name) VALUES(?)").bind(oldName),
      db.prepare("DELETE FROM map_city_hidden WHERE name=?").bind(name),
      db.prepare("UPDATE map_city_order SET names=(SELECT json_group_array(CASE WHEN value=? THEN ? ELSE value END) FROM json_each(names)) WHERE id=1").bind(oldName,name)
    ]);
  }
  return json({ok:true});
}
const mapArtReady=new WeakSet();
async function ensureMapArt(env){
  if(mapArtReady.has(env.DB))return;
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS map_art (
    city TEXT PRIMARY KEY, revision TEXT NOT NULL, image_id TEXT UNIQUE,
    mime TEXT, payload TEXT, width INTEGER, height INTEGER, markers TEXT NOT NULL
  )`).run();
  mapArtReady.add(env.DB);
}
function mapArtMeta(row){
  return {city:row.city,revision:row.revision,src:row.image_id?"/api/map-art/image/"+row.image_id:null,width:row.width,height:row.height,markers:JSON.parse(row.markers)};
}
async function listMapArt(env){
  await ensureMapArt(env);
  const rows=(await env.DB.prepare("SELECT city,revision,image_id,width,height,markers FROM map_art ORDER BY city").all()).results||[];
  return json({maps:rows.map(mapArtMeta)});
}
function cleanMapMarkers(value,overview=false){
  if(!Array.isArray(value)||value.length>200)fail(400,"行政區標記最多 200 個。");
  const seen=new Set();
  return value.map(marker=>{
    const name=typeof marker?.name==="string"?marker.name.trim():"";
    if(!name||name.length>(overview?512:120)||/[\r\n\x00-\x1f]/.test(name)||seen.has(name)||
       typeof marker.x!=="number"||typeof marker.y!=="number"||
       !Number.isFinite(marker.x)||!Number.isFinite(marker.y)||marker.x<0||marker.x>100||marker.y<0||marker.y>100)fail(400,"行政區標記資料不正確。");
    seen.add(name);return {name,x:Math.round(marker.x*10000)/10000,y:Math.round(marker.y*10000)/10000};
  });
}
async function writeMapArt(req,env,remove=false){
  const body=await parseJson(req),city=typeof body?.city==="string"?body.city.trim():"";
  if(!city||city==="海外"||city.length>120||/[\r\n\x00-\x1f]/.test(city))fail(400,"城市名稱不正確。");
  if(body.revision!==null&&(typeof body.revision!=="string"||!UUID.test(body.revision)))fail(400,"地圖版本不正確。");
  await ensureMapArt(env);
  const db=env.DB,old=await db.prepare("SELECT city,revision,image_id,width,height,markers FROM map_art WHERE city=?").bind(city).first();
  if((old?.revision||null)!==body.revision)fail(409,"其他編輯者已更新此地圖，請重新開啟編輯器。");
  if(remove){
    if(old){const r=await db.prepare("DELETE FROM map_art WHERE city=? AND revision=?").bind(city,old.revision).run();if((r.meta?.changes??r.changes)===0)fail(409,"地圖已更新，請重新開啟。");}
    return json({ok:true});
  }
  const markers=JSON.stringify(cleanMapMarkers(body.markers,city===OVERVIEW_MAP_KEY)),revision=crypto.randomUUID();
  let imageId=old?.image_id||null,width=old?.width??null,height=old?.height??null,mime=null,payload=null,original=null;
  const replace=Object.hasOwn(body,"image");
  if(replace){
    if(body.image===null){imageId=null;width=height=null;}
    else{
      const p=body.image;
      if(!p||p.mime!=="image/webp"||p.id||!Number.isInteger(p.width)||!Number.isInteger(p.height)||p.width<1||p.height<1||p.width>3200||p.height>3200)fail(400,"地圖圖片格式或尺寸不正確。");
      const validated=validatePhoto(p);if(!validated.data)fail(400,"缺少地圖圖片。");
      imageId=validated.id;mime=validated.mime;payload=validated.data;width=p.width;height=p.height;original=await stagedOriginal(env,p.originalStageId);
    }
  }
  let result;
  if(old){
    result=replace?db.prepare("UPDATE map_art SET revision=?,image_id=?,mime=?,payload=?,width=?,height=?,markers=? WHERE city=? AND revision=?").bind(revision,imageId,mime,payload,width,height,markers,city,old.revision):
      db.prepare("UPDATE map_art SET revision=?,markers=? WHERE city=? AND revision=?").bind(revision,markers,city,old.revision);
  }else{
    result=db.prepare("INSERT OR IGNORE INTO map_art(city,revision,image_id,mime,payload,width,height,markers) VALUES(?,?,?,?,?,?,?,?)").bind(city,revision,imageId,mime,payload,width,height,markers);
  }
  if(original){
    // Link only if the optimistic update succeeded; a conflicting write leaves the original staged.
    const association=db.prepare("UPDATE archive_photo_originals SET kind='map',photo_id=? WHERE kind='staged' AND photo_id=? AND EXISTS(SELECT 1 FROM map_art WHERE city=? AND revision=? AND image_id=?)").bind(imageId,original,city,revision,imageId);
    [result]=await db.batch([result,association]);
  }else result=await result.run();
  if((result.meta?.changes??result.changes)===0)fail(409,"地圖已更新，請重新開啟。");
  return json({map:mapArtMeta({city,revision,image_id:imageId,width,height,markers})});
}
async function getMapArtImage(env,id){
  if(!UUID.test(id))fail(404,"地圖不存在。");
  await ensureMapArt(env);
  const row=await env.DB.prepare("SELECT mime,payload FROM map_art WHERE image_id=?").bind(id).first();
  if(!row?.payload)fail(404,"地圖不存在。");
  await ensureOriginals(env);
  const original=await originalRecord(env,"map",id);
  if(original&&env.ORIGINALS){try{return await serveOriginal(env,original,"地圖",false,{fail,secureHeaders});}catch{}}
  const raw=atob(row.payload),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
  return new Response(bytes,{headers:secureHeaders({"Content-Type":row.mime,"Content-Disposition":"inline"})});
}

const scenesReady=new WeakSet();
function validBranchKey(key){if(typeof key!=="string"||!key||key.length>1100||/[\x00-\x1f]/.test(key))fail(400,"分店識別碼不正確。");return key;}
async function ensureScenes(env){
  if(scenesReady.has(env.DB))return;
  await ensureArchive(env);
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS scenes (id TEXT PRIMARY KEY,name TEXT NOT NULL,location TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS scene_photos (id TEXT PRIMARY KEY,scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,position INTEGER NOT NULL,mime TEXT NOT NULL,payload TEXT NOT NULL)"),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS scene_photos_scene ON scene_photos(scene_id,position)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS scene_photo_branches (photo_id TEXT PRIMARY KEY REFERENCES scene_photos(id) ON DELETE CASCADE, branch_key TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS scene_photo_captions (photo_id TEXT PRIMARY KEY REFERENCES scene_photos(id) ON DELETE CASCADE, caption TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS scene_directory_order (dimension TEXT PRIMARY KEY, ids TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS scene_affiliations (scene_id TEXT PRIMARY KEY REFERENCES scenes(id) ON DELETE CASCADE, affiliation TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS industry_scene_links (scene_id TEXT PRIMARY KEY REFERENCES scenes(id) ON DELETE CASCADE, industry_id TEXT NOT NULL UNIQUE REFERENCES industry_entries(id) ON DELETE CASCADE)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS scene_descriptions (scene_id TEXT PRIMARY KEY REFERENCES scenes(id) ON DELETE CASCADE, description TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS scene_branches (scene_id TEXT PRIMARY KEY REFERENCES scenes(id) ON DELETE CASCADE, branches TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS scene_main_names (scene_id TEXT PRIMARY KEY REFERENCES scenes(id) ON DELETE CASCADE, main_name TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS staged_scene_photos (id TEXT PRIMARY KEY,mime TEXT NOT NULL,payload TEXT NOT NULL,created_at INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS scene_photo_thumbnails (photo_id TEXT PRIMARY KEY REFERENCES scene_photos(id) ON DELETE CASCADE)")
  ]);
  await ensureOriginals(env);
  scenesReady.add(env.DB);
}
// Only unambiguous exact names are automatically linked; explicit stable IDs
// keep the connection even when either directory entry is later renamed.
async function linkMatchingIndustryScenes(env){
  await env.DB.prepare(`INSERT OR IGNORE INTO industry_scene_links(scene_id,industry_id)
    SELECT s.id,i.id FROM scenes s JOIN industry_entries i ON lower(trim(s.name))=lower(trim(json_extract(i.data,'$.name')))
    WHERE (SELECT count(*) FROM scenes other WHERE lower(trim(other.name))=lower(trim(s.name)))=1
      AND (SELECT count(*) FROM industry_entries other WHERE lower(trim(json_extract(other.data,'$.name')))=lower(trim(s.name)))=1
      AND NOT EXISTS (SELECT 1 FROM industry_scene_links l WHERE l.scene_id=s.id OR l.industry_id=i.id)`).run();
}
async function listScenes(env){
  await ensureScenes(env);await linkMatchingIndustryScenes(env);
  const entries=(await env.DB.prepare("SELECT s.id,s.name,CASE WHEN i.id IS NOT NULL THEN COALESCE(json_extract(i.data,'$.location'),'') ELSE s.location END AS location,s.created_at,CASE WHEN i.id IS NOT NULL THEN COALESCE(json_extract(i.data,'$.owner'),'') ELSE COALESCE(a.affiliation,'') END AS affiliation,COALESCE(json_extract(i.data,'$.branches'),b.branches,'[]') AS branches,COALESCE(json_extract(i.data,'$.mainName'),m.main_name,'') AS mainName,COALESCE(d.description,'') AS description,l.industry_id AS industryId,i.updated_at AS industryUpdatedAt,COALESCE(json_extract(i.data,'$.type'),'') AS industryType FROM scenes s LEFT JOIN scene_affiliations a ON a.scene_id=s.id LEFT JOIN scene_branches b ON b.scene_id=s.id LEFT JOIN scene_descriptions d ON d.scene_id=s.id LEFT JOIN scene_main_names m ON m.scene_id=s.id LEFT JOIN industry_scene_links l ON l.scene_id=s.id LEFT JOIN industry_entries i ON i.id=l.industry_id ORDER BY s.created_at,s.id").all()).results;
  const photos=(await env.DB.prepare("SELECT p.id,p.scene_id,p.mime,COALESCE(c.caption,'') AS caption,k.branch_key AS branchKey, o.photo_id IS NOT NULL AS hasOriginal,t.photo_id IS NOT NULL AS hasThumbs FROM scene_photos p LEFT JOIN scene_photo_captions c ON c.photo_id=p.id LEFT JOIN scene_photo_branches k ON k.photo_id=p.id LEFT JOIN archive_photo_originals o ON o.kind='scene' AND o.photo_id=p.id AND o.file_id LIKE 'r2/%' LEFT JOIN scene_photo_thumbnails t ON t.photo_id=p.id ORDER BY p.position,p.id").all()).results;
  const orders=(await env.DB.prepare("SELECT dimension,ids FROM scene_directory_order").all()).results;
  const ranks=orders.filter(row=>row.dimension!=="region-groups").map(row=>[row.dimension,new Map(JSON.parse(row.ids).map((id,i)=>[id,i]))]);
  const regionRanks=JSON.parse(orders.find(row=>row.dimension==="region-groups")?.ids||"[]").map(({name,ids})=>[sceneLocation(name),new Map(ids.map((id,i)=>[id,i]))]);
  const byScene=new Map(entries.map(e=>[e.id,Object.assign(e,{branches:JSON.parse(e.branches),photos:[],regionOrders:Object.fromEntries(regionRanks.filter(([,map])=>map.has(e.id)).map(([name,map])=>[name,map.get(e.id)])),groupOrders:Object.fromEntries(ranks.filter(([,map])=>map.has(e.id)).map(([dimension,map])=>[dimension,map.get(e.id)]))})]));
  for(const p of photos)byScene.get(p.scene_id)?.photos.push({id:p.id,mime:p.mime,caption:p.caption,...(p.branchKey!==null?{branchKey:p.branchKey}:{}),url:"/api/scene-photos/"+p.id,...(p.hasThumbs?{coverUrl:"/api/scene-photos/"+p.id+"/thumb/640",thumbnailUrl:"/api/scene-photos/"+p.id+"/thumb/320"}:{}),...(p.hasOriginal?{originalUrl:"/api/scene-photos/"+p.id+"/original"}:{}),downloadUrl:"/api/scene-photos/"+p.id+"/download"});
  return json({entries});
}
async function saveSceneOrder(req,env){
  await ensureScenes(env);
  const body=await parseJson(req),ids=body?.ids,dimension=body?.dimension;
  if(dimension==="region"&&Array.isArray(body.groups)){
    const rows=(await env.DB.prepare("SELECT s.id,CASE WHEN i.id IS NOT NULL THEN COALESCE(json_extract(i.data,'$.location'),'') ELSE s.location END AS location,COALESCE(json_extract(i.data,'$.branches'),b.branches,'[]') AS branches FROM scenes s LEFT JOIN scene_branches b ON b.scene_id=s.id LEFT JOIN industry_scene_links l ON l.scene_id=s.id LEFT JOIN industry_entries i ON i.id=l.industry_id").all()).results;
    const expected=new Map();
    for(const row of rows)for(const name of sceneRegionNames({...row,branches:JSON.parse(row.branches)})){if(!expected.has(name))expected.set(name,new Set());expected.get(name).add(row.id);}
    const seen=new Set();
    if(body.groups.length!==expected.size)fail(409,"場景地區已有變動，請重新載入。");
    for(const group of body.groups){
      if(!group||typeof group.name!=="string"||seen.has(group.name)||!Array.isArray(group.ids)||new Set(group.ids).size!==group.ids.length||group.ids.some(id=>typeof id!=="string"||!UUID.test(id)))fail(400,"排序資料不正確。");
      seen.add(group.name);const members=expected.get(group.name);
      if(!members||group.ids.length!==members.size||group.ids.some(id=>!members.has(id)))fail(409,"場景地區已有變動，請重新載入。");
    }
    const groups=body.groups.map(({name,ids})=>({name,ids}));
    await env.DB.prepare("INSERT INTO scene_directory_order(dimension,ids) VALUES(?,?) ON CONFLICT(dimension) DO UPDATE SET ids=excluded.ids").bind("region-groups",JSON.stringify(groups)).run();
    return json({ok:true});
  }
  if(!["faction","region"].includes(dimension)||!Array.isArray(ids)||ids.length>10000||ids.some(id=>typeof id!=="string"||!UUID.test(id))||new Set(ids).size!==ids.length)fail(400,"排序資料不正確。");
  const known=new Set((await env.DB.prepare("SELECT id FROM scenes").all()).results.map(e=>e.id));
  if(ids.length!==known.size||ids.some(id=>!known.has(id)))fail(409,"場景名錄已有變動，請重新載入。");
  await env.DB.prepare("INSERT INTO scene_directory_order(dimension,ids) VALUES(?,?) ON CONFLICT(dimension) DO UPDATE SET ids=excluded.ids").bind(dimension,JSON.stringify(ids)).run();
  return json({ok:true});
}
async function stageScenePhoto(req,env){
  const p=await parseJson(req);
  if(!p||!["image/jpeg","image/png","image/webp"].includes(p.mime)||typeof p.data!=="string"||p.data.length>MAX_IMAGE_B64||p.data.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(p.data))fail(400,"圖片格式或大小不正確。");
  let raw;try{raw=atob(p.data);}catch{fail(400,"圖片格式不正確。");}
  if(!(p.mime==="image/jpeg"?raw.startsWith("\xff\xd8\xff"):p.mime==="image/png"?raw.startsWith("\x89PNG\r\n\x1a\n"):raw.startsWith("RIFF")&&raw.slice(8,12)==="WEBP"))fail(400,"圖片格式不正確。");
  await ensureScenes(env);
  const stageId=crypto.randomUUID(),now=Math.floor(Date.now()/1000);
  const expired=await env.DB.prepare("DELETE FROM staged_scene_photos WHERE created_at<? RETURNING id, payload='' AS external").bind(now-86400).all();
  await removeMediaObjects(env,(expired.results||[]).filter(p=>p.external).map(p=>sceneKey(p.id)));
  // A blank payload is a storage marker; valid legacy base64 images are always non-empty.
  if(env.MEDIA&&env.MEDIA_UPLOADS==="1"){
    await env.MEDIA.put(sceneKey(stageId),Uint8Array.from(raw,c=>c.charCodeAt(0)),{httpMetadata:{contentType:p.mime}});
    try{await env.DB.prepare("INSERT INTO staged_scene_photos VALUES(?,?,?,?)").bind(stageId,p.mime,"",now).run();}
    catch(error){await removeMediaObjects(env,[sceneKey(stageId)]);throw error;}
  }else{
    await env.DB.prepare("INSERT INTO staged_scene_photos VALUES(?,?,?,?)").bind(stageId,p.mime,p.data,now).run();
  }
  return json({stageId},201);
}
async function saveScene(req,env){
  const prepared=await prepareSceneWrite(env,await parseJson(req));
  await env.DB.batch(prepared.stmts);
  await removeMediaObjects(env,prepared.removed);
  return json({id:prepared.id},prepared.existing?200:201);
}
async function prepareSceneWrite(env,body,newIndustryId=null){
  const scene=body?.scene;
  if(!scene||typeof scene.name!=="string"||typeof scene.location!=="string"||!scene.name.trim()||!scene.location.trim()||scene.name.length>120||scene.location.length>(scene.industryId?400:240)||/[\r\n\x00-\x1f]/.test(scene.name+scene.location))fail(400,"請填寫場景名稱與所在地。");
  const mainName=Object.hasOwn(scene,"mainName")?archiveText(scene.mainName,120):undefined;
  if(mainName!==undefined&&/[\r\n\x00-\x1f]/.test(mainName))fail(400,"本館名稱格式不正確。");
  const description=Object.hasOwn(scene,"description")?archiveText(scene.description,1000):undefined;
  if(description!==undefined&&/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(description))fail(400,"簡介格式不正確。");
  const affiliation=Object.hasOwn(scene,"affiliation")?archiveText(scene.affiliation,240):undefined;
  if(affiliation!==undefined&&/[\r\n\x00-\x1f]/.test(affiliation))fail(400,"隸屬格式不正確。");
  let branches;
  if(Object.hasOwn(scene,"branches")){
    if(!Array.isArray(scene.branches)||scene.branches.length>30)fail(400,"每個場景最多 30 筆分店／分部。");
    branches=scene.branches.map(b=>{
      if(!b||typeof b.name!=="string"||typeof b.location!=="string"||!b.name.trim()||!b.location.trim()||b.name.length>120||b.location.length>400||/[\x00-\x1f]/.test(b.name+b.location))fail(400,"請填寫正確的分店／分部名稱與所在地。");
      return {name:b.name.trim(),location:b.location.trim(),...(b.key!==undefined?{key:validBranchKey(b.key)}:{})};
    });
  }
  if(!Array.isArray(body.photos)||body.photos.length>SCENE_PHOTO_LIMIT)fail(400,"每個場景最多 "+SCENE_PHOTO_LIMIT+" 張照片。");
  const refs=body.photos.map(p=>{
    if(!p||typeof p!=="object"||!!p.id===!!p.stageId)fail(400,"照片資料不正確。");
    const id=p.id||p.stageId;
    if(typeof id!=="string"||!UUID.test(id))fail(400,"照片識別碼不正確。");
    let caption;
    if(Object.hasOwn(p,"caption")){
      if(typeof p.caption!=="string"||p.caption.length>500||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(p.caption))fail(400,"照片說明最多 500 字，請確認文字格式。");
      caption=p.caption.trim();
    }
    if(p.originalStageId!==undefined&&(!p.stageId||typeof p.originalStageId!=="string"||!UUID.test(p.originalStageId)))fail(400,"原圖識別碼不正確。");
    return {id,originalStageId:p.originalStageId,staged:!!p.stageId,caption,branchKey:Object.hasOwn(p,"branchKey")?validBranchKey(p.branchKey):undefined};
  });
  if(new Set(refs.map(p=>p.id)).size!==refs.length)fail(400,"照片不可重複。");
  await ensureScenes(env);
  const originals=refs.map(p=>p.originalStageId).filter(Boolean);
  if(new Set(originals).size!==originals.length)fail(400,"原圖不可重複。");
  for(const original of originals)if(!await originalRecord(env,"staged",original))fail(400,"原圖暫存已失效，請重新上傳。");
  const existing=scene.id!==undefined,id=existing?scene.id:crypto.randomUUID(),now=new Date().toISOString();
  if(typeof id!=="string"||!UUID.test(id))fail(400,"場景識別碼不正確。");
  if(existing&&!await env.DB.prepare("SELECT id FROM scenes WHERE id=?").bind(id).first())fail(404,"場景不存在。");
  await linkMatchingIndustryScenes(env);
  const industryId=scene.industryId;
  if(industryId!==undefined&&industryId!==null){
    if(industryId!==newIndustryId)await existingEntry(env,"industries",industryId);
    const links=(await env.DB.prepare("SELECT scene_id,industry_id FROM industry_scene_links WHERE industry_id=? OR scene_id=?").bind(industryId,id).all()).results;
    if(links.some(l=>l.scene_id!==id||l.industry_id!==industryId))fail(409,"此產業或場景已連結其他資料，請重新開啟。");
  }
  // Only explicit edits from the linked editor may update shared fields.
  // A photo-only save or a name-based match is not permission to replace them.
  let industryPatch;
  const changes=scene.industryChanges;
  if(changes!==undefined){
    if(!industryId||newIndustryId||!changes||typeof changes!=="object"||Array.isArray(changes))fail(400,"連結產業資料不正確。");
    const current=await env.DB.prepare("SELECT data,updated_at FROM industry_entries WHERE id=? AND kind='industries'").bind(industryId).first();
    if(!current||current.updated_at!==scene.industryUpdatedAt)fail(409,"產業資料已更新，請重新開啟場景後再儲存。");
    const data=JSON.parse(current.data);
    industryPatch={};
    if(changes.location===true)industryPatch.location=scene.location.trim();
    if(changes.affiliation===true){
      if(affiliation===undefined)fail(400,"請確認隸屬資料。");
      industryPatch.owner=affiliation;
    }
    if(changes.branchLocations!==undefined){
      if(!Array.isArray(changes.branchLocations)||!branches||!Array.isArray(data.branches))fail(400,"請確認分部資料。");
      const keys=new Set(changes.branchLocations.map(validBranchKey));
      industryPatch.branches=data.branches.map(b=>{
        const key=sceneBranchKey(b);
        if(!keys.delete(key))return b;
        const matches=branches.filter(row=>row.key===key);
        if(matches.length!==1)fail(409,"分部已變更，請重新開啟場景。");
        return {...b,key,location:matches[0].location};
      });
      if(keys.size)fail(409,"找不到對應分部，請重新開啟場景。");
    }
    if(!Object.keys(industryPatch).length)fail(400,"請確認同步欄位。");
  }
  const old=(await env.DB.prepare("SELECT id, payload='' AS external FROM scene_photos WHERE scene_id=?").bind(id).all()).results;
  for(const p of refs){
    if(p.staged){if(!await env.DB.prepare("SELECT id FROM staged_scene_photos WHERE id=?").bind(p.id).first())fail(400,"照片上傳已失效，請重新上傳。");}
    else if(!old.some(x=>x.id===p.id))fail(400,"照片不屬於此場景。");
  }
  const db=env.DB,stmts=[existing?db.prepare("UPDATE scenes SET name=?,location=?,updated_at=? WHERE id=?").bind(scene.name.trim(),scene.location.trim(),now,id):db.prepare("INSERT INTO scenes VALUES(?,?,?,?,?)").bind(id,scene.name.trim(),scene.location.trim(),now,now)];
  if(industryPatch)stmts.push(db.prepare("UPDATE industry_entries SET data=json_patch(data,?),updated_at=? WHERE id=? AND kind='industries'").bind(JSON.stringify(industryPatch),now,industryId));
  if(industryId)stmts.push(db.prepare("INSERT INTO industry_scene_links(scene_id,industry_id) VALUES(?,?) ON CONFLICT(scene_id) DO UPDATE SET industry_id=excluded.industry_id").bind(id,industryId));
  if(affiliation!==undefined){
    if(affiliation)stmts.push(db.prepare("INSERT INTO scene_affiliations(scene_id,affiliation) VALUES(?,?) ON CONFLICT(scene_id) DO UPDATE SET affiliation=excluded.affiliation").bind(id,affiliation));
    else stmts.push(db.prepare("DELETE FROM scene_affiliations WHERE scene_id=?").bind(id));
  }
  if(description!==undefined){
    if(description)stmts.push(db.prepare("INSERT INTO scene_descriptions(scene_id,description) VALUES(?,?) ON CONFLICT(scene_id) DO UPDATE SET description=excluded.description").bind(id,description));
    else stmts.push(db.prepare("DELETE FROM scene_descriptions WHERE scene_id=?").bind(id));
  }
  if(mainName!==undefined){
    if(mainName)stmts.push(db.prepare("INSERT INTO scene_main_names(scene_id,main_name) VALUES(?,?) ON CONFLICT(scene_id) DO UPDATE SET main_name=excluded.main_name").bind(id,mainName));
    else stmts.push(db.prepare("DELETE FROM scene_main_names WHERE scene_id=?").bind(id));
  }
  if(branches!==undefined){
    if(branches.length)stmts.push(db.prepare("INSERT INTO scene_branches(scene_id,branches) VALUES(?,?) ON CONFLICT(scene_id) DO UPDATE SET branches=excluded.branches").bind(id,JSON.stringify(branches)));
    else stmts.push(db.prepare("DELETE FROM scene_branches WHERE scene_id=?").bind(id));
  }
  for(const p of old)if(!refs.some(r=>!r.staged&&r.id===p.id))stmts.push(db.prepare("DELETE FROM scene_photos WHERE id=? AND scene_id=?").bind(p.id,id));
  refs.forEach((p,i)=>{
    if(p.staged)stmts.push(db.prepare("INSERT INTO scene_photos(id,scene_id,position,mime,payload) SELECT id,?,?,mime,payload FROM staged_scene_photos WHERE id=?").bind(id,i,p.id),db.prepare("DELETE FROM staged_scene_photos WHERE id=?").bind(p.id));
    if(p.originalStageId)stmts.push(db.prepare("UPDATE archive_photo_originals SET kind='scene',photo_id=? WHERE kind='staged' AND photo_id=?").bind(p.id,p.originalStageId));
    if(!p.staged)stmts.push(db.prepare("UPDATE scene_photos SET position=? WHERE id=? AND scene_id=?").bind(i,p.id,id));
    if(p.branchKey!==undefined)stmts.push(db.prepare("INSERT INTO scene_photo_branches(photo_id,branch_key) VALUES(?,?) ON CONFLICT(photo_id) DO UPDATE SET branch_key=excluded.branch_key").bind(p.id,p.branchKey));
    // Older clients that omit caption leave the existing description intact.
    if(p.caption!==undefined){
      if(p.caption)stmts.push(db.prepare("INSERT INTO scene_photo_captions(photo_id,caption) VALUES(?,?) ON CONFLICT(photo_id) DO UPDATE SET caption=excluded.caption").bind(p.id,p.caption));
      else stmts.push(db.prepare("DELETE FROM scene_photo_captions WHERE photo_id=?").bind(p.id));
    }
  });
  return {id,existing,stmts,removed:old.filter(p=>p.external&&!refs.some(r=>!r.staged&&r.id===p.id)).map(p=>sceneKey(p.id))};
}
async function saveSceneThumbnails(req,env,id){
  await ensureScenes(env);
  if(!env.ORIGINALS)fail(503,"縮圖儲存暫時無法使用。");
  if(!await env.DB.prepare("SELECT id FROM scene_photos WHERE id=?").bind(id).first())fail(404,"照片不存在。");
  if(await env.DB.prepare("SELECT photo_id FROM scene_photo_thumbnails WHERE photo_id=?").bind(id).first())return json({ok:true});
  const body=await parseJson(req);
  const items=[["640",body.cover],["320",body.thumbnail]].map(([size,image])=>{
    const p=validatePhoto(image,{allowOriginal:true});
    if(!p.data||p.mime==="image/gif"||p.data.length>240000)fail(400,"縮圖格式或大小不正確。");
    return {key:"thumb/scene/"+id+"/"+size,mime:p.mime,bytes:Uint8Array.from(atob(p.data),c=>c.charCodeAt(0))};
  });
  for(const image of items)await env.ORIGINALS.put(image.key,image.bytes,{httpMetadata:{contentType:image.mime}});
  await env.DB.prepare("INSERT OR IGNORE INTO scene_photo_thumbnails(photo_id) SELECT id FROM scene_photos WHERE id=?").bind(id).run();
  return json({ok:true});
}
async function getSceneThumbnail(env,id,size){
  await ensureScenes(env);
  if(!await env.DB.prepare("SELECT photo_id FROM scene_photo_thumbnails WHERE photo_id=?").bind(id).first())return getScenePhoto(env,id,false);
  try{
    const object=await env.ORIGINALS?.get("thumb/scene/"+id+"/"+size),mime=object?.httpMetadata?.contentType;
    if(object?.body&&["image/png","image/jpeg","image/webp"].includes(mime))return new Response(object.body,{headers:secureHeaders({"Content-Type":mime,"Content-Length":String(object.size),"Cache-Control":"private, max-age=86400"})});
  }catch{}
  return getScenePhoto(env,id,false);
}
async function getScenePhoto(env,id,download,original=false){
  if(!UUID.test(id))fail(404,"照片不存在。");
  await ensureScenes(env);
  const p=await env.DB.prepare(original?"SELECT p.position,s.name FROM scene_photos p JOIN scenes s ON s.id=p.scene_id WHERE p.id=?":"SELECT p.mime,p.payload,p.position,s.name FROM scene_photos p JOIN scenes s ON s.id=p.scene_id WHERE p.id=?").bind(id).first();
  if(!p)fail(404,"照片不存在。");
  if(original||download){const saved=await originalRecord(env,"scene",id);if(saved)return serveOriginal(env,saved,p.name+"-"+(p.position+1),download,{fail,secureHeaders});if(original)fail(404,"尚未保存高清原圖。");}
  const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"}[p.mime];
  const name=p.name+"-"+(p.position+1)+"."+ext;
  const headers=secureHeaders({"Cache-Control":download?"private, no-store, max-age=0":"private, max-age=300","Content-Type":p.mime,"Content-Disposition":download?"attachment; filename*=UTF-8''"+encodeURIComponent(name).replace(/'/g,"%27"):"inline"});
  if(p.payload===""){
    if(!env.MEDIA)fail(503,"照片儲存服務暫時無法使用。");
    const object=await env.MEDIA.get(sceneKey(id));
    if(!object)fail(404,"照片不存在。");
    headers["Content-Length"]=String(object.size);
    return new Response(object.body,{headers});
  }
  return new Response(Uint8Array.from(atob(p.payload),c=>c.charCodeAt(0)),{headers});
}
async function deleteScene(env,id){
  if(!UUID.test(id))fail(404,"場景不存在。");
  await ensureScenes(env);
  const photos=(await env.DB.prepare("SELECT id FROM scene_photos WHERE scene_id=? AND payload=''").bind(id).all()).results;
  await env.DB.batch([env.DB.prepare("DELETE FROM scene_photos WHERE scene_id=?").bind(id),env.DB.prepare("DELETE FROM scene_affiliations WHERE scene_id=?").bind(id),env.DB.prepare("DELETE FROM scene_branches WHERE scene_id=?").bind(id),env.DB.prepare("DELETE FROM scene_descriptions WHERE scene_id=?").bind(id),env.DB.prepare("DELETE FROM scene_main_names WHERE scene_id=?").bind(id),env.DB.prepare("DELETE FROM scenes WHERE id=?").bind(id)]);
  await removeMediaObjects(env,photos.map(p=>sceneKey(p.id)));
  return json({ok:true});
}


const cgReady=new WeakSet();
const CG_WORKS=[{id:"muse",title:"暮色經年"},{id:"kiss",title:"以吻封罪"},{id:"forbidden",title:"禁愛無期"}];
const CG_CATEGORIES=new Set(["","story","character","interaction","special"]);
const validCGWork=id=>CG_WORKS.some(work=>work.id===id);
async function ensureCG(env){
  if(cgReady.has(env.DB))return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS cg_entries (id TEXT PRIMARY KEY,title TEXT NOT NULL DEFAULT '',description TEXT NOT NULL DEFAULT '',mime TEXT NOT NULL,payload TEXT NOT NULL,position INTEGER NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS cg_classifications (entry_id TEXT PRIMARY KEY REFERENCES cg_entries(id) ON DELETE CASCADE,work_id TEXT NOT NULL DEFAULT '',category TEXT NOT NULL DEFAULT '')").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS cg_work_covers (work_id TEXT PRIMARY KEY,mime TEXT NOT NULL,payload TEXT NOT NULL,updated_at TEXT NOT NULL)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS cg_framing (entry_id TEXT PRIMARY KEY REFERENCES cg_entries(id) ON DELETE CASCADE,x REAL NOT NULL DEFAULT 50 CHECK(x >= 0 AND x <= 100),y REAL NOT NULL DEFAULT 50 CHECK(y >= 0 AND y <= 100),zoom REAL NOT NULL DEFAULT 100 CHECK(zoom >= 100 AND zoom <= 300))").run();
  await ensureOriginals(env);
  cgReady.add(env.DB);
}
const CG_ENTRY_SELECT="SELECT e.id,e.title,e.description,e.mime,e.updated_at,COALESCE(c.work_id,'') AS workId,COALESCE(c.category,'') AS category,COALESCE(f.x,50) AS frameX,COALESCE(f.y,50) AS frameY,COALESCE(f.zoom,100) AS frameZoom,o.photo_id IS NOT NULL AS hasOriginal FROM cg_entries e LEFT JOIN cg_classifications c ON c.entry_id=e.id LEFT JOIN cg_framing f ON f.entry_id=e.id LEFT JOIN archive_photo_originals o ON o.kind='cg' AND o.photo_id=e.id AND o.file_id LIKE 'r2/%'";
function cgEntryResponse({updated_at,hasOriginal,...row}){
  const path="/api/cg/"+row.id+"/image",version="?v="+encodeURIComponent(updated_at);
  return {...row,workId:validCGWork(row.workId)?row.workId:"",url:path+version,...(hasOriginal?{originalUrl:path+"/original"+version}:{}),downloadUrl:path+"/download"+version};
}
async function listCG(env){
  await ensureCG(env);
  const {results}=await env.DB.prepare(CG_ENTRY_SELECT+" ORDER BY e.position,e.created_at,e.id").all();
  const covers=await env.DB.prepare("SELECT c.work_id,c.updated_at,o.photo_id IS NOT NULL AS hasOriginal FROM cg_work_covers c LEFT JOIN archive_photo_originals o ON o.kind='cover' AND o.photo_id=c.work_id AND o.file_id LIKE 'r2/%'").all();
  const coverMap=new Map((covers.results||[]).map(row=>[row.work_id,row]));
  const works=CG_WORKS.map(work=>{
    const cover=coverMap.get(work.id);
    if(!cover)return {...work,coverUrl:null};
    const path="/api/cg/works/"+work.id+"/cover",version="?v="+encodeURIComponent(cover.updated_at);
    return {...work,coverUrl:path+version,...(cover.hasOriginal?{coverOriginalUrl:path+"/original"+version}:{})};
  });
  return json({works,entries:(results||[]).map(cgEntryResponse)});
}
async function getCGWorkCover(env,id,original=false){
  await ensureCG(env);
  if(!validCGWork(id))fail(404,"作品不存在。");
  const row=await env.DB.prepare("SELECT mime,payload FROM cg_work_covers WHERE work_id=?").bind(id).first();
  if(!row)fail(404,"尚未設定作品封面。");
  if(original)return linkedOriginal(env,"cover",id,"作品封面");
  return new Response(Uint8Array.from(atob(row.payload),char=>char.charCodeAt(0)),{headers:secureHeaders({"Content-Type":row.mime,"Content-Disposition":"inline","Cache-Control":"private, max-age=300"})});
}
async function saveCGWorkCover(req,env){
  await ensureCG(env);
  const body=await parseJson(req);
  if(!body||!validCGWork(body.id))fail(400,"作品分類不正確。");
  if(body.removeCover===true){
    if(body.image)fail(400,"不能同時移除及更換封面。");
    await env.DB.batch([env.DB.prepare("DELETE FROM cg_work_covers WHERE work_id=?").bind(body.id),env.DB.prepare("DELETE FROM archive_photo_originals WHERE kind='cover' AND photo_id=?").bind(body.id)]);
  }else{
    if(!body.image)fail(400,"請選擇作品封面。");
    const image=validatePhoto(body.image,{allowOriginal:true});
    if(!image.data||!["image/jpeg","image/png","image/webp"].includes(image.mime))fail(400,"封面必須為 JPG、PNG 或 WebP。");
    const original=await stagedOriginal(env,body.originalStageId);
    await env.DB.batch([env.DB.prepare("INSERT INTO cg_work_covers(work_id,mime,payload,updated_at) VALUES(?,?,?,?) ON CONFLICT(work_id) DO UPDATE SET mime=excluded.mime,payload=excluded.payload,updated_at=excluded.updated_at").bind(body.id,image.mime,image.data,new Date().toISOString()),env.DB.prepare("DELETE FROM archive_photo_originals WHERE kind='cover' AND photo_id=?").bind(body.id),...(original?[bindOriginal(env.DB,"cover",body.id,original)]:[])]);
  }
  return json({ok:true});
}
async function getCGImage(env,id,download,original=false){
  await ensureCG(env);
  const row=await env.DB.prepare(original?"SELECT title FROM cg_entries WHERE id=?":"SELECT title,mime,payload FROM cg_entries WHERE id=?").bind(id).first();
  if(!row)fail(404,"CG不存在。");
  if(original||download){const saved=await originalRecord(env,"cg",id);if(saved)return serveOriginal(env,saved,row.title||"CG",download,{fail,secureHeaders});if(original)fail(404,"尚未保存高清原圖。");}
  const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp"})[row.mime],name=(row.title||"CG")+"."+ext;
  return new Response(Uint8Array.from(atob(row.payload),char=>char.charCodeAt(0)),{headers:secureHeaders({"Cache-Control":download?"private, no-store, max-age=0":"private, max-age=300","Content-Type":row.mime,"Content-Disposition":download?"attachment; filename*=UTF-8''"+encodeURIComponent(name).replace(/'/g,"%27"):"inline"})});
}
async function saveCG(req,env){
  await ensureCG(env);
  const body=await parseJson(req);
  if(!body||typeof body!=="object"||Array.isArray(body))fail(400,"CG資料格式不正確。");
  const title=archiveText(body.title,120),description=archiveText(body.description,4000),existing=body.id;
  if(existing&&(typeof existing!=="string"||!UUID.test(existing)))fail(400,"CG識別碼不正確。");
  const previous=existing?await env.DB.prepare("SELECT e.id,e.updated_at,COALESCE(c.work_id,'') AS workId,COALESCE(c.category,'') AS category FROM cg_entries e LEFT JOIN cg_classifications c ON c.entry_id=e.id WHERE e.id=?").bind(existing).first():null;
  if(existing&&!previous)fail(404,"CG不存在。");
  const workId=Object.hasOwn(body,"workId")?body.workId:(validCGWork(previous?.workId)?previous.workId:"");
  const category=Object.hasOwn(body,"category")?body.category:previous?.category||"";
  if(workId!==""&&!validCGWork(workId))fail(400,"作品分類不正確。");
  if(!CG_CATEGORIES.has(category))fail(400,"CG類別不正確。");
  let image=null;
  if(body.image){
    image=validatePhoto(body.image,{allowOriginal:true});
    if(!image.data||!["image/jpeg","image/png","image/webp"].includes(image.mime))fail(400,"CG照片必須為 JPG、PNG 或 WebP。");
  }
  if(!existing&&!image)fail(400,"請選擇CG照片。");
  if(body.originalStageId!==undefined&&(!image||typeof body.originalStageId!=="string"||!UUID.test(body.originalStageId)||!await originalRecord(env,"staged",body.originalStageId)))fail(400,"原圖暫存已失效，請重新上傳。");
  const requestedFrame=cleanFrame(body);
  if(requestedFrame&&[requestedFrame.x,requestedFrame.y,requestedFrame.zoom].some(v=>v===undefined))fail(400,"CG取景資料不完整。");
  const frame=requestedFrame||(image?{x:50,y:50,zoom:100}:null);
  const id=existing||crypto.randomUUID(),now=new Date(Math.max(Date.now(),(Date.parse(previous?.updated_at)||0)+1)).toISOString();
  const entryStatement=existing
    ?image?env.DB.prepare("UPDATE cg_entries SET title=?,description=?,mime=?,payload=?,updated_at=? WHERE id=?").bind(title,description,image.mime,image.data,now,id)
      :env.DB.prepare("UPDATE cg_entries SET title=?,description=?,updated_at=? WHERE id=?").bind(title,description,now,id)
    :env.DB.prepare("INSERT INTO cg_entries(id,title,description,mime,payload,position,created_at,updated_at) VALUES(?,?,?,?,?,(SELECT COALESCE(MAX(position),-1)+1 FROM cg_entries),?,?)").bind(id,title,description,image.mime,image.data,now,now);
  const statements=[entryStatement,env.DB.prepare("INSERT INTO cg_classifications(entry_id,work_id,category) VALUES(?,?,?) ON CONFLICT(entry_id) DO UPDATE SET work_id=excluded.work_id,category=excluded.category").bind(id,workId,category)];
  if(image){statements.push(env.DB.prepare("DELETE FROM archive_photo_originals WHERE kind='cg' AND photo_id=?").bind(id));if(body.originalStageId)statements.push(env.DB.prepare("UPDATE archive_photo_originals SET kind='cg',photo_id=? WHERE kind='staged' AND photo_id=?").bind(id,body.originalStageId));}
  if(frame)statements.push(env.DB.prepare("INSERT INTO cg_framing(entry_id,x,y,zoom) VALUES(?,?,?,?) ON CONFLICT(entry_id) DO UPDATE SET x=excluded.x,y=excluded.y,zoom=excluded.zoom").bind(id,frame.x,frame.y,frame.zoom));
  await env.DB.batch(statements);
  const saved=await env.DB.prepare(CG_ENTRY_SELECT+" WHERE e.id=?").bind(id).first();
  return json({id,entry:cgEntryResponse(saved)},existing?200:201);
}
async function saveCGOrder(req,env){
  await ensureCG(env);
  const {ids}=await parseJson(req)||{};
  if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=="string"||!UUID.test(id)))fail(400,"排序資料不正確。");
  const {results}=await env.DB.prepare("SELECT id FROM cg_entries").all();
  const existing=new Set((results||[]).map(row=>row.id));
  if(ids.length!==existing.size||ids.some(id=>!existing.has(id)))fail(409,"CG清單已更新，請重新載入後排序。");
  await env.DB.prepare("UPDATE cg_entries SET position=(SELECT CAST(key AS INTEGER) FROM json_each(?) WHERE value=cg_entries.id)").bind(JSON.stringify(ids)).run();
  return json({ok:true});
}
async function deleteCG(env,id){
  await ensureCG(env);
  if(!await env.DB.prepare("SELECT id FROM cg_entries WHERE id=?").bind(id).first())fail(404,"CG不存在。");
  await env.DB.prepare("DELETE FROM cg_entries WHERE id=?").bind(id).run();
  return json({ok:true});
}

// Editor-only, additive restore of previously matched original bytes. Never replaces archive records or previews.
async function restoreMatchedOriginal(req,env,kind,id){
  const specs={
    character:{table:"photos",column:"id",ensure:async()=>{}},
    scene:{table:"scene_photos",column:"id",ensure:ensureScenes},
    cg:{table:"cg_entries",column:"id",ensure:ensureCG},
    emblem:{table:"faction_emblems",column:"id",ensure:ensureArchive},
    cover:{table:"cg_work_covers",column:"work_id",ensure:ensureCG},
    map:{table:"map_art",column:"image_id",ensure:ensureMapArt}
  };
  const spec=specs[kind];
  if(!spec||(kind==="cover"?!validCGWork(id):!UUID.test(id)))fail(404,"照片不存在。");
  const previewHash=req.headers.get("X-Archive-Preview-SHA256")||"",originalHash=req.headers.get("X-Archive-Original-SHA256")||"";
  const validHash=v=>/^[0-9a-f]{64}$/.test(v);
  if(!validHash(previewHash)||!validHash(originalHash))fail(400,"缺少正確的比對指紋。");
  await spec.ensure(env);await ensureOriginals(env);
  const db=env.DB,readTarget=()=>db.prepare(`SELECT mime,payload FROM ${spec.table} WHERE ${spec.column}=?`).bind(id).first();
  const row=await readTarget();
  if(!row||!["image/png","image/jpeg","image/webp"].includes(row.mime))fail(404,"照片不存在或格式不支援。");
  const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
  // Never replace an existing saved original, even if a previous cloud provider is recorded.
  const existing=await db.prepare("SELECT file_id,mime,size FROM archive_photo_originals WHERE kind=? AND photo_id=?").bind(kind,id).first();
  if(existing){
    if(!existing.file_id.startsWith("r2/"))fail(409,"此照片已有舊原圖記錄，請另外確認。");
    const object=await env.ORIGINALS?.get(existing.file_id);
    if(!object||!object.body||object.size!==existing.size||await sha(await new Response(object.body).arrayBuffer())!==originalHash)fail(409,"已有不同的原圖，未覆蓋。");
    return json({status:"already",size:existing.size});
  }
  let preview;
  if(row.payload===""){
    if(kind!=="scene"||!env.MEDIA)fail(409,"無法驗證舊照片。");
    const response=await getScenePhoto(env,id,false);
    preview=await response.arrayBuffer();
  }else preview=Uint8Array.from(atob(row.payload),c=>c.charCodeAt(0));
  if(await sha(preview)!==previewHash)fail(409,"圖鑑照片已變更，未補存。");
  const staged=await stageOriginal(req,env,{fail,json,expectedSha256:originalHash});
  const {originalStageId}=await staged.json();
  // Conditional insert/link guarantees that a concurrent replacement cannot attach a file to a changed image.
  await db.prepare(`UPDATE archive_photo_originals SET kind=?,photo_id=? WHERE kind='staged' AND photo_id=? AND NOT EXISTS(SELECT 1 FROM archive_photo_originals WHERE kind=? AND photo_id=?) AND EXISTS(SELECT 1 FROM ${spec.table} WHERE ${spec.column}=? AND mime=? AND payload=?)`)
    .bind(kind,id,originalStageId,kind,id,id,row.mime,row.payload).run();
  const linked=await originalRecord(env,kind,id);
  if(!linked||!linked.file_id.startsWith("r2/"+originalStageId+"."))fail(409,"照片已變更，未連結暫存原圖。");
  return json({status:"restored",size:linked.size},201);
}

async function api(req,env,path){
  const method=req.method;
  if(path.startsWith("/api/drive/"))fail(404,"此設定功能已停用。");
  if(!["GET","HEAD"].includes(method))checkMutation(req);
  if(path==="/api/music"||path.startsWith("/api/music/"))return handleMusicApi(req,env,path,{json,parseJson,fail,validSession,secureHeaders});
  const entryPath=path.match(/^\/api\/(factions|industries|events)(?:\/([0-9a-fA-F-]{36}))?$/);
  const commentPath=path.match(/^\/api\/events\/([0-9a-fA-F-]{36})\/comments(?:\/([0-9a-fA-F-]{36}))?$/);
  if(entryPath&&!entryPath[2]&&method==="GET")return json({entries:await listEntries(env,entryPath[1])});
  if(path==="/api/gallery-counts"&&method==="GET"){
    await ensureScenes(env);
    await ensureCG(env);
    return json(await env.DB.prepare("SELECT (SELECT COUNT(*) FROM scenes) AS scenes, (SELECT COUNT(*) FROM cg_entries) AS cg").first());
  }
  if(path==="/api/scenes"&&method==="GET")return listScenes(env);
  if(path==="/api/cg"&&method==="GET")return listCG(env);
  const cgCover=path.match(/^\/api\/cg\/works\/([a-z-]+)\/cover(\/original)?$/);
  if(cgCover&&method==="GET")return getCGWorkCover(env,cgCover[1],!!cgCover[2]);
  const cgImage=path.match(/^\/api\/cg\/([0-9a-fA-F-]{36})\/image(\/(?:download|original))?$/);
  if(cgImage&&method==="GET"&&UUID.test(cgImage[1]))return getCGImage(env,cgImage[1],cgImage[2]==="/download",cgImage[2]==="/original");
  const sceneThumbnail=path.match(/^\/api\/scene-photos\/([0-9a-fA-F-]{36})\/thumb\/(320|640)$/);
  if(sceneThumbnail&&method==="GET")return getSceneThumbnail(env,sceneThumbnail[1],sceneThumbnail[2]);
  const scenePhoto=path.match(/^\/api\/scene-photos\/([0-9a-fA-F-]{36})(\/(?:download|original))?$/);
  if(scenePhoto&&method==="GET")return getScenePhoto(env,scenePhoto[1],scenePhoto[2]==="/download",scenePhoto[2]==="/original");
  if(path==="/api/map-art"&&method==="GET")return listMapArt(env);
  if(path.startsWith("/api/map-art/image/")&&method==="GET")return getMapArtImage(env,path.slice(19));
  if(path==="/api/map-places"&&method==="GET")return listMapPlaces(env);
  if(path==="/api/characters"&&method==="GET")return json({characters:await listCharacters(env)});
  const emblemPath=path.match(/^\/api\/faction-emblems\/([0-9a-fA-F-]{36})(\/original)?$/);
  if(emblemPath&&method==="GET"){
    await ensureArchive(env);
    const emblem=await env.DB.prepare(emblemPath[2]?"SELECT id FROM faction_emblems WHERE id=?":"SELECT mime,payload FROM faction_emblems WHERE id=?").bind(emblemPath[1]).first();
    if(!emblem)fail(404,"徽章不存在。");
    if(emblemPath[2])return linkedOriginal(env,"emblem",emblemPath[1],"勢力徽章");
    return new Response(Uint8Array.from(atob(emblem.payload),c=>c.charCodeAt(0)),{headers:secureHeaders({"Content-Type":emblem.mime,"Content-Disposition":"inline"})});
  }
  const characterPhoto=path.match(/^\/api\/photos\/([0-9a-fA-F-]{36})(\/(?:original|download))?$/);
  if(characterPhoto&&method==="GET")return getPhoto(env,characterPhoto[1],characterPhoto[2]==="/original",characterPhoto[2]==="/download");
  if(path==="/api/session"&&method==="GET")return json({authorized:await validSession(req,env)});
  if(path==="/api/login"&&method==="POST")return login(req,env);
  if(path==="/api/logout"&&method==="POST")return json({authorized:false},200,{"Set-Cookie":sessionCookie(req,"",0)});
  if(!await validSession(req,env))fail(401,"請先輸入編輯密碼。");
  const restorePath=path.match(/^\/api\/photo-originals\/restore\/(character|scene|cg|emblem|cover|map)\/([a-zA-Z0-9-]+)$/);
  if(restorePath&&method==="POST")return restoreMatchedOriginal(req,env,restorePath[1],restorePath[2]);
  const thumbnailSave=path.match(/^\/api\/scene-photos\/([0-9a-fA-F-]{36})\/thumb$/);
  if(thumbnailSave&&method==="POST")return saveSceneThumbnails(req,env,thumbnailSave[1]);
  if(path==="/api/photo-originals/stage"&&method==="POST")return stageOriginal(req,env,{fail,json});
  if(path==="/api/scenes/photos/stage"&&method==="POST")return stageScenePhoto(req,env);
  if(path==="/api/cg/works"&&method==="POST")return saveCGWorkCover(req,env);
  if(path==="/api/cg/order"&&method==="POST")return saveCGOrder(req,env);
  if(path==="/api/cg"&&method==="POST")return saveCG(req,env);
  if(method==="DELETE"&&path.startsWith("/api/cg/")&&UUID.test(path.slice(8)))return deleteCG(env,path.slice(8));
  if(path==="/api/scenes/order"&&method==="POST")return saveSceneOrder(req,env);
  if(path==="/api/scenes"&&method==="POST")return saveScene(req,env);
  if(path.startsWith("/api/scenes/")&&method==="DELETE")return deleteScene(env,path.slice(12));
  if(path==="/api/map-art"&&["POST","DELETE"].includes(method))return writeMapArt(req,env,method==="DELETE");
  if(path==="/api/map-places"&&["POST","DELETE"].includes(method))return writeMapPlace(req,env,method==="DELETE");
  if(path==="/api/map-cities/order"&&method==="POST")return saveMapCityOrder(req,env);
  if(path==="/api/map-cities"&&method==="POST")return createMapCity(req,env);
  if(path==="/api/map-cities"&&["PUT","DELETE"].includes(method))return changeMapCity(req,env,method==="DELETE");
  if(path==="/api/events/comment-counts"&&method==="GET")return listEventCommentCounts(env);
  if(commentPath&&!commentPath[2]&&method==="GET")return listComments(env,commentPath[1]);
  const orderPath=path.match(/^\/api\/(factions|industries|events)\/order$/);
  if(orderPath&&method==="POST")return saveArchiveOrder(req,env,orderPath[1]);
  if(entryPath&&!entryPath[2]&&method==="POST")return saveEntry(req,env,entryPath[1]);
  if(entryPath&&entryPath[2]&&method==="DELETE"){
    await ensureArchive(env);await existingEntry(env,entryPath[1],entryPath[2]);
    const remove=env.DB.prepare(`DELETE FROM ${archiveTable(entryPath[1])} WHERE id=? AND kind=?`).bind(entryPath[2],entryPath[1]);
    if(entryPath[1]==="events")await env.DB.batch([env.DB.prepare("DELETE FROM event_comments WHERE event_id=?").bind(entryPath[2]),remove]);
    else if(entryPath[1]==="factions")await env.DB.batch([env.DB.prepare("DELETE FROM faction_emblems WHERE faction_id=?").bind(entryPath[2]),remove]);
    else await remove.run();
    return json({ok:true});
  }
  if(commentPath&&!commentPath[2]&&method==="POST")return addComment(req,env,commentPath[1]);
  if(commentPath&&commentPath[2]&&method==="DELETE"){
    await ensureArchive(env);await existingEntry(env,"events",commentPath[1]);
    await env.DB.prepare("DELETE FROM event_comments WHERE event_id=? AND id=?").bind(commentPath[1],commentPath[2]).run();
    return json({ok:true});
  }
  if(path==="/api/photos/stage"&&method==="POST")return stagePhoto(req,env);
  if(path==="/api/characters/order"&&method==="POST")return saveCharacterOrder(req,env);
  if(path==="/api/characters"&&method==="POST")return saveCharacter(req,env);
  if(path.startsWith("/api/characters/")&&method==="DELETE"){
    const id=path.slice(16);if(!UUID.test(id))fail(404,"人物不存在。");
    await env.DB.batch([env.DB.prepare("DELETE FROM photos WHERE character_id=?").bind(id),env.DB.prepare("DELETE FROM characters WHERE id=?").bind(id)]);
    return json({ok:true});
  }
  fail(404,"找不到此功能。");
}
export default {
  async fetch(req,env){
    const url=new URL(req.url);
    try{
      if(url.pathname.startsWith("/api/"))return await api(req,env,url.pathname);
      const response=await env.ASSETS.fetch(req);
      const headers=new Headers(response.headers);
      for(const [k,v] of Object.entries(secureHeaders()))headers.set(k,v);
      headers.set("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com/css2; font-src 'self' https://fonts.gstatic.com/s/notosanstc/ https://fonts.gstatic.com/s/notoseriftc/; img-src 'self' data: blob:; media-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
      return new Response(response.body,{status:response.status,headers});
    }catch(error){
      if(error instanceof HTTPError)return json({error:error.message},error.status);
      return json({error:"伺服器暫時無法處理，請稍後再試。"},500);
    }
  }
};
export {cleanFields,validatePhoto,validSession,sessionCookie,hmac,equals,checkMutation};






