// Private Drive originals. Only local archive IDs are exposed to clients.
import {getDriveAccess} from "./drive.js";
const TYPES={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
const MAX=30_000_000;
const cloudId=/^[A-Za-z0-9_-]{1,256}$/;
const ready=new WeakSet();
export async function ensureOriginals(env){
  if(ready.has(env.DB))return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS archive_photo_originals (kind TEXT NOT NULL, photo_id TEXT NOT NULL, file_id TEXT NOT NULL UNIQUE, mime TEXT NOT NULL, size INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(kind,photo_id))").run();
  ready.add(env.DB);
}
export function originalRecord(env,kind,id){
  return env.DB.prepare("SELECT file_id,mime,size FROM archive_photo_originals WHERE kind=? AND photo_id=?").bind(kind,id).first();
}
export async function stageOriginal(req,env,{fail,json}){
  const mime=req.headers.get("Content-Type");
  if(!Object.hasOwn(TYPES,mime))fail(415,"原圖僅支援 JPG、PNG、WebP。");
  if(Number(req.headers.get("Content-Length")||0)>MAX)fail(413,"原圖不得超過 30 MB。");
  const reader=req.body?.getReader();if(!reader)fail(400,"沒有原圖資料。");
  const chunks=[];let size=0;
  while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX){await reader.cancel();fail(413,"原圖不得超過 30 MB。");}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}chunks.length=0;
  const header=String.fromCharCode(...bytes.subarray(0,12));
  if(size<12||!(mime==="image/jpeg"?header.startsWith("\xff\xd8\xff"):mime==="image/png"?header.startsWith("\x89PNG\r\n\x1a\n"):header.startsWith("RIFF")&&header.slice(8,12)==="WEBP"))fail(400,"原圖格式不正確。");
  await ensureOriginals(env);
  const stageId=crypto.randomUUID();
  let fileId;
  try{
    const access=await getDriveAccess(env);
    if(!access||!cloudId.test(access.folderId))fail(503,"Google Drive 尚未連結，原圖未儲存。");
    const auth={Authorization:"Bearer "+access.accessToken};
    const init=await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size,mimeType",{method:"POST",redirect:"error",headers:{...auth,"Content-Type":"application/json; charset=UTF-8","X-Upload-Content-Type":mime,"X-Upload-Content-Length":String(size)},body:JSON.stringify({name:stageId+"."+TYPES[mime],parents:[access.folderId],mimeType:mime,appProperties:{archive:"two-cities-originals",photo:stageId}})});
    if(!init.ok)throw Error("Drive upload initialization failed");
    const url=new URL(init.headers.get("Location")||"");
    if(url.origin!=="https://www.googleapis.com"||url.pathname!=="/upload/drive/v3/files")throw Error("Unexpected upload endpoint");
    const uploaded=await fetch(url.href,{method:"PUT",redirect:"error",headers:{...auth,"Content-Type":mime,"Content-Length":String(size)},body:bytes});
    if(!uploaded.ok)throw Error("Drive upload failed");
    const result=await uploaded.json();
    if(!cloudId.test(result.id||"")||Number(result.size)!==size||result.mimeType!==mime)throw Error("Drive upload verification failed");
    fileId=result.id;
    await env.DB.prepare("INSERT INTO archive_photo_originals VALUES(?,?,?,?,?,?)").bind("staged",stageId,fileId,mime,size,Math.floor(Date.now()/1000)).run();
  }catch(error){if(error?.status)throw error;fail(503,"Google Drive 原圖上傳失敗，請稍後再試；原有照片未變更。");}
  return json({originalStageId:stageId},201);
}
export async function serveOriginal(env,record,name,download,{fail,secureHeaders}){
  let response;
  try{
    const access=await getDriveAccess(env);
    if(!access||!cloudId.test(record.file_id)||!Object.hasOwn(TYPES,record.mime))throw Error("Drive unavailable");
    response=await fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(record.file_id)+"?alt=media",{headers:{Authorization:"Bearer "+access.accessToken},redirect:"error"});
    if(!response.ok||!response.body)throw Error("Drive read failed");
  }catch{fail(503,"高清原圖暫時無法取得，請稍後再試。");}
  const filename=name+"."+TYPES[record.mime];
  return new Response(response.body,{headers:secureHeaders({"Content-Type":record.mime,"Content-Disposition":download?"attachment; filename*=UTF-8''"+encodeURIComponent(filename).replace(/'/g,"%27"):"inline","Cache-Control":download?"private, no-store, max-age=0":"private, max-age=300"})});
}
