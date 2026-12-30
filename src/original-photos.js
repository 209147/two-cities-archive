// Private R2 originals. Only local archive IDs are exposed to clients.
const TYPES={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
const MAX=30_000_000;
const objectKey=/^r2\/[0-9a-f-]{36}\.(jpg|png|webp)$/;
const ready=new WeakSet();
export async function ensureOriginals(env){
  if(ready.has(env.DB))return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS archive_photo_originals (kind TEXT NOT NULL, photo_id TEXT NOT NULL, file_id TEXT NOT NULL UNIQUE, mime TEXT NOT NULL, size INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(kind,photo_id))").run();
  ready.add(env.DB);
}
export function originalRecord(env,kind,id){
  return env.DB.prepare("SELECT file_id,mime,size FROM archive_photo_originals WHERE kind=? AND photo_id=? AND file_id LIKE 'r2/%'").bind(kind,id).first();
}
export async function stageOriginal(req,env,{fail,json,expectedSha256}){
  const mime=req.headers.get("Content-Type");
  if(!Object.hasOwn(TYPES,mime))fail(415,"原圖僅支援 JPG、PNG、WebP。");
  if(Number(req.headers.get("Content-Length")||0)>MAX)fail(413,"原圖不得超過 30 MB。");
  const reader=req.body?.getReader();if(!reader)fail(400,"沒有原圖資料。");
  const chunks=[];let size=0;
  while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX){await reader.cancel();fail(413,"原圖不得超過 30 MB。");}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}chunks.length=0;
  const header=String.fromCharCode(...bytes.subarray(0,12));
  if(size<12||!(mime==="image/jpeg"?header.startsWith("\xff\xd8\xff"):mime==="image/png"?header.startsWith("\x89PNG\r\n\x1a\n"):header.startsWith("RIFF")&&header.slice(8,12)==="WEBP"))fail(400,"原圖格式不正確。");
  if(expectedSha256){const actual=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");if(actual!==expectedSha256)fail(409,"原始檔案與比對清單不一致。");}
  await ensureOriginals(env);
  const stageId=crypto.randomUUID();
  if(!env.ORIGINALS)fail(503,"R2 原圖儲存尚未啟用；原有照片未變更。");
  const fileId="r2/"+stageId+"."+TYPES[mime];
  try{
    const stored=await env.ORIGINALS.put(fileId,bytes,{httpMetadata:{contentType:mime}});
    if(!stored||stored.size!==size)throw Error("R2 upload verification failed");
  }catch{fail(503,"R2 原圖上傳失敗，請稍後再試；原有照片未變更。");}
  try{
    await env.DB.prepare("INSERT INTO archive_photo_originals VALUES(?,?,?,?,?,?)").bind("staged",stageId,fileId,mime,size,Math.floor(Date.now()/1000)).run();
  }catch{fail(503,"原圖紀錄儲存失敗，請稍後再試；原有照片未變更。");}
  return json({originalStageId:stageId},201);
}
export async function serveOriginal(env,record,name,download,{fail,secureHeaders}){
  let object;
  try{
    if(!env.ORIGINALS||!objectKey.test(record.file_id)||!Object.hasOwn(TYPES,record.mime))throw Error("R2 unavailable");
    object=await env.ORIGINALS.get(record.file_id);
    if(!object||!object.body||object.size!==record.size)throw Error("R2 read failed");
  }catch{fail(503,"高清原圖暫時無法取得，請稍後再試。");}
  const filename=name+"."+TYPES[record.mime];
  return new Response(object.body,{headers:secureHeaders({"Content-Type":record.mime,"Content-Length":String(object.size),"Content-Disposition":download?"attachment; filename*=UTF-8''"+encodeURIComponent(filename).replace(/'/g,"%27"):"inline","Cache-Control":download?"private, no-store, max-age=0":"private, max-age=300"})});
}
