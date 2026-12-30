// Google Drive owner-only setup. Credentials stay in Worker Secrets / encrypted D1.
const ORIGIN="https://two-cities-archive.13400sty.workers.dev";
const CALLBACK=ORIGIN+"/api/drive/oauth/callback";
const SCOPE="https://www.googleapis.com/auth/drive.file";
const COOKIE="__Host-archive_drive_setup";
const enc=new TextEncoder();
const b64u=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const from64=value=>Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
const random=()=>b64u(crypto.getRandomValues(new Uint8Array(32)));
const now=()=>Math.floor(Date.now()/1000);
function cookie(value,age){return COOKIE+"="+value+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age="+age;}
function page(title,message,{form=false,status=200,clear=false}={}){
  const body='<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>雙城｜Google Drive</title><style>body{background:#101a21;color:#d0d9dd;font:16px/1.7 system-ui,sans-serif;margin:0;padding:28px}main{max-width:480px;margin:8vh auto;border:1px solid #485a64;background:#192832;padding:24px;border-radius:8px}h1{color:#d4ba8a;font-size:22px}input,button{display:block;box-sizing:border-box;width:100%;padding:12px;margin-top:12px;border:1px solid #697781;border-radius:5px;font:inherit}input{background:#101a21;color:#eee}button{background:#d4ba8a;color:#101a21;cursor:pointer}a{color:#d4ba8a}</style></head><body><main><h1>'+title+'</h1><p>'+message+'</p>'+(form?'<form method="post" action="/api/drive/setup"><label for="key">Google Drive 專用設定密碼</label><input id="key" name="key" type="password" required maxlength="512" autocomplete="off"><button type="submit">連結 Google Drive</button></form>':'')+'<p><a href="/">返回雙城</a></p></main></body></html>';
  const headers={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Referrer-Policy":form?"same-origin":"no-referrer","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none';style-src 'unsafe-inline';form-action 'self' https://accounts.google.com;frame-ancestors 'none';base-uri 'none'"};
  if(clear)headers["Set-Cookie"]=cookie("",0);
  return new Response(body,{status,headers});
}
function ready(env){return typeof env.GOOGLE_DRIVE_CLIENT_ID==="string"&&env.GOOGLE_DRIVE_CLIENT_ID.endsWith(".apps.googleusercontent.com")&&typeof env.GOOGLE_DRIVE_CLIENT_SECRET==="string"&&env.GOOGLE_DRIVE_CLIENT_SECRET.length>10&&typeof env.GOOGLE_DRIVE_SETUP_KEY==="string"&&env.GOOGLE_DRIVE_SETUP_KEY.length>=20&&typeof env.SESSION_SECRET==="string"&&env.SESSION_SECRET.length>=32;}
async function digest(s){return new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s)));}
async function equal(a,b){
  if(typeof a!=="string"||typeof b!=="string")return false;
  const [x,y]=await Promise.all([digest(a),digest(b)]);let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0;
}
async function sign(env,s){
  const key=await crypto.subtle.importKey("raw",enc.encode(env.SESSION_SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return b64u(await crypto.subtle.sign("HMAC",key,enc.encode("drive-oauth:"+s)));
}
async function cipherKey(env){
  return crypto.subtle.importKey("raw",await digest("drive-refresh:v1:"+env.SESSION_SECRET),"AES-GCM",false,["encrypt","decrypt"]);
}
async function encrypt(env,token){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode("archive-drive-refresh-v1")},await cipherKey(env),enc.encode(token));
  return b64u(iv)+"."+b64u(ciphertext);
}
async function decrypt(env,value){
  const [iv,data]=value.split(".");
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:from64(iv),additionalData:enc.encode("archive-drive-refresh-v1")},await cipherKey(env),from64(data)));
}
async function ensure(env){
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS drive_connection (id INTEGER PRIMARY KEY CHECK(id=1), refresh_token TEXT NOT NULL, folder_id TEXT NOT NULL, created_at TEXT NOT NULL)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS drive_setup_attempts (fingerprint TEXT PRIMARY KEY, window_start INTEGER NOT NULL, attempts INTEGER NOT NULL)").run();
}
async function connection(env){await ensure(env);return env.DB.prepare("SELECT refresh_token,folder_id FROM drive_connection WHERE id=1").first();}
async function tokenRequest(env,params){
  const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({...params,client_id:env.GOOGLE_DRIVE_CLIENT_ID,client_secret:env.GOOGLE_DRIVE_CLIENT_SECRET})});
  if(!response.ok)throw Error("Google authorization failed");
  const data=await response.json();if(typeof data.access_token!=="string")throw Error("Google access token missing");return data;
}
async function rootFolder(accessToken){
  const headers={Authorization:"Bearer "+accessToken,"Content-Type":"application/json"};
  const q=new URLSearchParams({q:"trashed = false and mimeType = 'application/vnd.google-apps.folder' and appProperties has { key='archive' and value='two-cities-originals' }",fields:"files(id)",pageSize:"10"});
  const list=await fetch("https://www.googleapis.com/drive/v3/files?"+q,{headers});
  if(!list.ok)throw Error("Drive folder lookup failed");
  const existing=(await list.json()).files?.[0]?.id;if(existing)return existing;
  const response=await fetch("https://www.googleapis.com/drive/v3/files?fields=id",{method:"POST",headers,body:JSON.stringify({name:"雙城之下｜原始照片",mimeType:"application/vnd.google-apps.folder",appProperties:{archive:"two-cities-originals"}})});
  if(!response.ok)throw Error("Drive folder create failed");
  const id=(await response.json()).id;if(typeof id!=="string")throw Error("Drive folder ID missing");return id;
}
export async function getDriveAccess(env){
  if(!ready(env))return null;
  const saved=await connection(env);if(!saved)return null;
  const refresh=await decrypt(env,saved.refresh_token);
  const data=await tokenRequest(env,{grant_type:"refresh_token",refresh_token:refresh});
  return {accessToken:data.access_token,folderId:saved.folder_id};
}
export async function handleDriveSetup(req,env,path){
  const url=new URL(req.url);
  if(url.origin!==ORIGIN)return page("無法連結","請使用雙城正式網址。",{status:400});
  if(!ready(env))return page("Google Drive 尚未設定","請確認已在 Worker 的執行階段 Variables and Secrets 設定三個 GOOGLE_DRIVE 變數，並部署。",{status:503});
  if(path==="/api/drive/setup"&&req.method==="GET"){
    const saved=await connection(env);
    return saved?page("Google Drive 已連結","已儲存加密授權，並建立原圖資料夾。網站照片不會自動重新上傳。"):page("連結 Google Drive","請輸入專用設定密碼，接著由 Google 授權雙城建立及讀取自己的照片檔案。",{form:true});
  }
  if(path==="/api/drive/setup"&&req.method==="POST"){
    const origin=req.headers.get("Origin"),site=req.headers.get("Sec-Fetch-Site");
    // Some browsers produce a null Origin for a no-referrer form. A same-origin
    // Fetch Metadata request is accepted; the independent setup key is still required.
    if(origin!==ORIGIN&&!((!origin||origin==="null")&&site==="same-origin"))return page("不允許操作","請由雙城設定頁重新開啟。",{status:403});
    if(!req.headers.get("Content-Type")?.startsWith("application/x-www-form-urlencoded"))return page("格式錯誤","請重新開啟設定頁。",{status:415});
    // Read only a small form, regardless of Content-Length.
    const reader=req.body?.getReader();let length=0;const chunks=[];
    if(!reader)return page("格式錯誤","請重新開啟設定頁。",{status:400});
    while(true){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>4096){await reader.cancel();return page("格式錯誤","請重新開啟設定頁。",{status:413});}chunks.push(value);}
    const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    const key=new URLSearchParams(new TextDecoder().decode(bytes)).get("key");
    await ensure(env);
    const window=Math.floor(now()/900)*900,fingerprint=await sign(env,"rate:"+(req.headers.get("CF-Connecting-IP")||"local"));
    const attempt=await env.DB.prepare("INSERT INTO drive_setup_attempts(fingerprint,window_start,attempts) VALUES(?,?,1) ON CONFLICT(fingerprint) DO UPDATE SET attempts=CASE WHEN window_start=excluded.window_start THEN attempts+1 ELSE 1 END,window_start=excluded.window_start RETURNING attempts").bind(fingerprint,window).first();
    if(attempt.attempts>8)return page("請稍後再試","嘗試次數過多。",{status:429});
    if(!await equal(key,env.GOOGLE_DRIVE_SETUP_KEY))return page("密碼不正確","請重新輸入設定密碼。",{form:true,status:401});
    await env.DB.prepare("DELETE FROM drive_setup_attempts WHERE fingerprint=? OR window_start<?").bind(fingerprint,window-86400).run();
    if(await connection(env))return page("Google Drive 已連結","為保護原圖，目前不允許直接改綁其他帳號。");
    const state=random(),verifier=random(),body=[now()+600,state,verifier].join("."),signed=body+"."+await sign(env,body);
    const params=new URLSearchParams({client_id:env.GOOGLE_DRIVE_CLIENT_ID,redirect_uri:CALLBACK,response_type:"code",scope:SCOPE,access_type:"offline",prompt:"consent",state,code_challenge:b64u(await digest(verifier)),code_challenge_method:"S256"});
    return new Response(null,{status:303,headers:{Location:"https://accounts.google.com/o/oauth2/v2/auth?"+params,"Set-Cookie":cookie(signed,600),"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
  }
  if(path==="/api/drive/oauth/callback"&&req.method==="GET"){
    try{
      const current=(req.headers.get("Cookie")||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(COOKIE+"="))?.slice(COOKIE.length+1)||"";
      const [expiry,state,verifier,sig,...rest]=current.split(".");
      const body=[expiry,state,verifier].join(".");
      if(rest.length||!/^\d{10,12}$/.test(expiry||"")||Number(expiry)<now()||!state||!verifier||!sig||!await equal(sig,await sign(env,body))||!await equal(state,url.searchParams.get("state")))return page("授權已失效","請返回設定頁重新連結。",{clear:true,status:400});
      const code=url.searchParams.get("code");
      if(!code||url.searchParams.has("error"))return page("授權未完成","請返回設定頁重新連結。",{clear:true,status:400});
      if(await connection(env))return page("Google Drive 已連結","現有帳號未變更。",{clear:true});
      const data=await tokenRequest(env,{grant_type:"authorization_code",code,redirect_uri:CALLBACK,code_verifier:verifier});
      if(typeof data.refresh_token!=="string"||!String(data.scope||"").split(/\s+/).includes(SCOPE))return page("授權不完整","請重新授權並允許雙城存取自己建立的 Google Drive 檔案。",{clear:true,status:400});
      const folderId=await rootFolder(data.access_token);
      await env.DB.prepare("INSERT INTO drive_connection(id,refresh_token,folder_id,created_at) VALUES(1,?,?,?)").bind(await encrypt(env,data.refresh_token),folderId,new Date().toISOString()).run();
      return page("Google Drive 已連結成功","已建立私人資料夾「雙城之下｜原始照片」，並安全保存授權。",{clear:true});
    }catch{return page("Google Drive 連結失敗","請確認 Google OAuth 測試使用者、重新導向 URI 及 Cloudflare Secrets 設定後重試。",{clear:true,status:502});}
  }
  return page("找不到此功能","請返回雙城。",{status:404});
}
