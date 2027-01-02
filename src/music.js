// D1 is the default for new uploads. Optional R2 support remains for earlier uploads.
import {musicKey,removeMediaObjects} from "./media.js";
import {MUSIC_LYRIC_LIMIT} from "../public/music-lrc.js";
import {translateAndSaveLyrics} from "./music-translate.js";
export {MUSIC_LYRIC_LIMIT};
export const MUSIC_CHUNK_BYTES=512*1024;
export const MUSIC_MAX_BYTES=20*1024*1024;
export const MUSIC_MAX_TRACKS=50;
export const MUSIC_TOTAL_BYTES=150*1024*1024;
const FORMATS={mp3:"audio/mpeg",m4a:"audio/mp4",wav:"audio/wav",ogg:"audio/ogg"};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ready=new WeakSet();
async function ensureMusic(db){
  if(ready.has(db))return;
  await db.prepare(`CREATE TABLE IF NOT EXISTS music_tracks (
    id TEXT PRIMARY KEY, title TEXT NOT NULL, format TEXT NOT NULL, size INTEGER NOT NULL,
    position INTEGER NOT NULL DEFAULT 0, ready INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS music_chunks (
    track_id TEXT NOT NULL REFERENCES music_tracks(id) ON DELETE CASCADE,
    part INTEGER NOT NULL, size INTEGER NOT NULL, payload TEXT NOT NULL,
    PRIMARY KEY(track_id,part)
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS music_r2_tracks (
    track_id TEXT PRIMARY KEY REFERENCES music_tracks(id) ON DELETE CASCADE
  )`).run();
  // Existing songs need no rewrite. A missing row means no singer has been supplied.
  await db.prepare(`CREATE TABLE IF NOT EXISTS music_artists (
    track_id TEXT PRIMARY KEY REFERENCES music_tracks(id) ON DELETE CASCADE,
    artist TEXT NOT NULL DEFAULT ''
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS music_lyrics (
    track_id TEXT PRIMARY KEY REFERENCES music_tracks(id) ON DELETE CASCADE,
    lyrics TEXT NOT NULL DEFAULT '', translation TEXT NOT NULL DEFAULT ''
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS music_translation_cache (
    track_id TEXT PRIMARY KEY REFERENCES music_tracks(id) ON DELETE CASCADE,
    source_hash TEXT NOT NULL, translation TEXT,
    lock_token TEXT NOT NULL DEFAULT '', locked_at INTEGER NOT NULL DEFAULT 0
  )`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS music_translation_quota (
    day TEXT PRIMARY KEY, neurons INTEGER NOT NULL DEFAULT 0
  )`).run();
  ready.add(db);
}
const titleOf=(value,fail)=>{
  if(typeof value!=="string"||!value.trim()||value.trim().length>120)fail(400,"曲名須為 1 至 120 個字。");
  return value.trim();
};
const artistOf=(value,fail)=>{
  if(value===undefined)return undefined;
  if(typeof value!=="string"||value.trim().length>120)fail(400,"歌手名稱最多 120 個字。");
  return value.trim();
};

export function musicLyricsOf(value,fail){
  if(value===undefined)return undefined;
  if(typeof value!=="string"||value.length>MUSIC_LYRIC_LIMIT)fail(400,"原文與翻譯歌詞各最多 "+MUSIC_LYRIC_LIMIT+" 個字。");
  return value.trim();
}
const trackView=t=>({id:t.id,title:t.title,artist:t.artist||"",lyrics:t.lyrics||"",translation:t.translation||"",format:t.format,size:t.size,url:"/api/music/audio/"+t.id});
const validId=(id,fail)=>{if(!UUID.test(id||""))fail(404,"找不到音樂。");};
const bytesToBase64=bytes=>{let text="";for(let i=0;i<bytes.length;i+=0x4000)text+=String.fromCharCode(...bytes.subarray(i,i+0x4000));return btoa(text);};
const base64ToBytes=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
export function isMusicHeader(bytes,format){
  const at=(offset,length)=>String.fromCharCode(...bytes.subarray(offset,offset+length));
  if(bytes.length<12)return false;
  if(format==="mp3")return at(0,3)==="ID3"||(bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0);
  if(format==="m4a")return at(4,4)==="ftyp";
  if(format==="wav")return at(0,4)==="RIFF"&&at(8,4)==="WAVE";
  if(format==="ogg")return at(0,4)==="OggS";
  return false;
}
export function musicRange(header,size){
  if(!header)return {start:0,end:size-1,partial:false};
  const match=/^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if(!match||(!match[1]&&!match[2]))return null;
  let start,end;
  if(!match[1]){
    const length=Number(match[2]);
    if(!Number.isSafeInteger(length)||length<=0)return null;
    start=Math.max(0,size-length);end=size-1;
  }else{
    start=Number(match[1]);end=match[2]?Number(match[2]):size-1;
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||end<start)return null;
    end=Math.min(end,size-1);
  }
  return {start,end,partial:true};
}
async function readChunk(req,expected,fail){
  const supplied=req.headers.get("Content-Length");
  if(supplied!==null&&Number(supplied)!==expected)fail(400,"音樂分段大小不正確。");
  const reader=req.body?.getReader();if(!reader)fail(400,"缺少音樂資料。");
  const result=new Uint8Array(expected);let offset=0;
  while(true){
    const {value,done}=await reader.read();if(done)break;
    if(offset+value.length>expected){await reader.cancel();fail(413,"音樂分段太大。");}
    result.set(value,offset);offset+=value.length;
  }
  if(offset!==expected)fail(400,"音樂分段不完整。");
  return result;
}
async function streamAudio(req,env,id,{fail,secureHeaders}){
  const db=env.DB;
  validId(id,fail);
  const track=await db.prepare("SELECT format,size,EXISTS(SELECT 1 FROM music_r2_tracks WHERE track_id=music_tracks.id) AS external FROM music_tracks WHERE id=? AND ready=1").bind(id).first();
  if(!track)fail(404,"找不到音樂。");
  const range=musicRange(req.headers.get("Range"),track.size);
  const headers=secureHeaders({"Content-Type":FORMATS[track.format],"Accept-Ranges":"bytes","Cache-Control":"private, max-age=3600"});
  if(!range)return new Response(null,{status:416,headers:{...headers,"Content-Range":"bytes */"+track.size}});
  const {start,end,partial}=range;
  headers["Content-Length"]=String(end-start+1);
  if(partial)headers["Content-Range"]="bytes "+start+"-"+end+"/"+track.size;
  if(req.method==="HEAD")return new Response(null,{status:partial?206:200,headers});
  if(track.external){
    if(!env.MEDIA)fail(503,"音樂儲存服務暫時無法使用。");
    const object=await env.MEDIA.get(musicKey(id),partial?{range:{offset:start,length:end-start+1}}:undefined);
    if(!object)fail(404,"找不到音樂檔案。");
    return new Response(object.body,{status:partial?206:200,headers});
  }
  let part=Math.floor(start/MUSIC_CHUNK_BYTES);
  const last=Math.floor(end/MUSIC_CHUNK_BYTES);
  const body=new ReadableStream({
    async pull(controller){
      if(part>last){controller.close();return;}
      const index=part++;
      try{
        const row=await db.prepare("SELECT payload FROM music_chunks WHERE track_id=? AND part=?").bind(id,index).first();
        if(!row)throw Error("Missing music data");
        const bytes=base64ToBytes(row.payload),offset=index*MUSIC_CHUNK_BYTES;
        controller.enqueue(bytes.subarray(Math.max(0,start-offset),Math.min(bytes.length,end-offset+1)));
        if(part>last)controller.close();
      }catch(e){controller.error(e);}
    }
  });
  // Workers use FixedLengthStream to preserve Content-Length for byte-range media responses.
  if(typeof FixedLengthStream!=="undefined"){
    const fixed=new FixedLengthStream(end-start+1);
    body.pipeTo(fixed.writable).catch(()=>{});
    return new Response(fixed.readable,{status:partial?206:200,headers});
  }
  return new Response(body,{status:partial?206:200,headers});
}
export async function handleMusicApi(req,env,path,helpers){
  const {json,parseJson,fail,validSession}=helpers,db=env.DB,method=req.method;
  await ensureMusic(db);
  if(path==="/api/music"&&method==="GET"){
    const rows=(await db.prepare("SELECT id,title,format,size,artist,lyrics,translation FROM music_tracks LEFT JOIN music_artists ON music_artists.track_id=id LEFT JOIN music_lyrics ON music_lyrics.track_id=id WHERE ready=1 ORDER BY position,created_at,id").all()).results||[];
    return json({tracks:rows.map(trackView)});
  }
  const audio=path.match(/^\/api\/music\/audio\/([^/]+)$/);
  if(audio&&["GET","HEAD"].includes(method))return streamAudio(req,env,audio[1],helpers);
  if(!await validSession(req,env))fail(401,"請先輸入編輯密碼。");
  if(path==="/api/music/lyrics/translate"&&method==="POST"){
    const body=await parseJson(req);
    validId(body?.id,fail);
    return json(await translateAndSaveLyrics(env,body.id,body,fail));
  }
  if(path==="/api/music/uploads"&&method==="POST"){
    const body=await parseJson(req),title=titleOf(body?.title,fail),artist=artistOf(body?.artist,fail),format=body?.format,size=body?.size;
    if(!Object.hasOwn(FORMATS,format)||!Number.isInteger(size)||size<12||size>MUSIC_MAX_BYTES)fail(400,"支援 MP3、M4A、WAV、OGG，每首最多 20 MB。");
    const now=Date.now();
    const expiredExternal=(await db.prepare("SELECT track_id FROM music_r2_tracks JOIN music_tracks ON id=track_id WHERE ready=0 AND created_at<?").bind(now-86400000).all()).results||[];
    const expired=await db.prepare("DELETE FROM music_tracks WHERE ready=0 AND created_at<? RETURNING id").bind(now-86400000).all();
    const expiredIds=new Set((expired.results||[]).map(t=>t.id));
    await removeMediaObjects(env,expiredExternal.filter(t=>expiredIds.has(t.track_id)).map(t=>musicKey(t.track_id)));
    const count=await db.prepare("SELECT COUNT(*) AS count,COALESCE(SUM(size),0) AS size FROM music_tracks").first();
    if(count.count>=MUSIC_MAX_TRACKS)fail(400,"播放清單最多 50 首音樂（包含尚未完成的上傳）。");
    if(count.size+size>MUSIC_TOTAL_BYTES)fail(400,"音樂總容量最多 150 MB，請先移除不需要的音樂。");
    const id=crypto.randomUUID();
    const insert=db.prepare("INSERT INTO music_tracks(id,title,format,size,created_at) VALUES(?,?,?,?,?)").bind(id,title,format,size,now);
    const writes=[insert];
    if(artist)writes.push(db.prepare("INSERT INTO music_artists(track_id,artist) VALUES(?,?)").bind(id,artist));
    if(env.MEDIA&&env.MEDIA_UPLOADS==="1"){
      writes.push(db.prepare("INSERT INTO music_r2_tracks(track_id) VALUES(?)").bind(id));
      await db.batch(writes);
      // The existing client honors the server-provided chunk size, so a new R2 upload is a single PUT.
      return json({id,chunkBytes:size},201);
    }
    await db.batch(writes);
    return json({id,chunkBytes:MUSIC_CHUNK_BYTES},201);
  }
  const upload=path.match(/^\/api\/music\/uploads\/([^/]+)(?:\/(\d+|complete))?$/);
  if(upload){
    const [,id,part]=upload;validId(id,fail);
    const track=await db.prepare("SELECT music_tracks.*,artist,EXISTS(SELECT 1 FROM music_r2_tracks WHERE track_id=music_tracks.id) AS external FROM music_tracks LEFT JOIN music_artists ON track_id=id WHERE id=? AND ready=0").bind(id).first();
    if(!track)fail(404,"音樂上傳已完成或失效。");
    if(!part&&method==="DELETE"){
      const removed=await db.prepare("DELETE FROM music_tracks WHERE id=? AND ready=0 RETURNING id").bind(id).all();
      if(track.external&&removed.results?.length)await removeMediaObjects(env,[musicKey(id)]);
      return json({ok:true});
    }
    if(track.external&&!env.MEDIA)fail(503,"音樂儲存服務暫時無法使用。");
    const chunkBytes=track.external?track.size:MUSIC_CHUNK_BYTES;
    const total=Math.ceil(track.size/chunkBytes);
    if(part==="complete"&&method==="POST"){
      if(track.external){
        const object=await env.MEDIA.head(musicKey(id));
        if(!object||object.size!==track.size)fail(409,"音樂尚未完整上傳。");
      }else{
        const count=await db.prepare("SELECT COUNT(*) AS count,COALESCE(SUM(size),0) AS size FROM music_chunks WHERE track_id=?").bind(id).first();
        if(count.count!==total||count.size!==track.size)fail(409,"音樂尚未完整上傳。");
      }
      await db.prepare("UPDATE music_tracks SET ready=1,position=(SELECT COALESCE(MAX(position),-1)+1 FROM music_tracks WHERE ready=1) WHERE id=? AND ready=0").bind(id).run();
      return json({track:trackView(track)},201);
    }
    if(part&&method==="PUT"){
      const index=Number(part);
      if(!Number.isInteger(index)||index<0||index>=total)fail(400,"音樂分段編號不正確。");
      const expected=Math.min(chunkBytes,track.size-index*chunkBytes);
      const bytes=await readChunk(req,expected,fail);
      if(index===0&&!isMusicHeader(bytes,track.format))fail(400,"音樂格式不正確，請確認檔案類型。");
      if(track.external){
        await env.MEDIA.put(musicKey(id),bytes,{httpMetadata:{contentType:FORMATS[track.format]}});
        // A concurrent cancellation may have removed the pending row while bytes were uploading.
        if(!await db.prepare("SELECT id FROM music_tracks WHERE id=?").bind(id).first()){
          await removeMediaObjects(env,[musicKey(id)]);fail(404,"音樂上傳已失效。");
        }
        return json({ok:true});
      }
      await db.prepare("INSERT INTO music_chunks(track_id,part,size,payload) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM music_tracks WHERE id=? AND ready=0) ON CONFLICT(track_id,part) DO UPDATE SET size=excluded.size,payload=excluded.payload").bind(id,index,bytes.length,bytesToBase64(bytes),id).run();
      return json({ok:true});
    }
  }
  if(path==="/api/music/playlist"&&method==="POST"){
    const body=await parseJson(req);
    if(!Array.isArray(body?.tracks)||!Array.isArray(body?.removed)||body.tracks.length+body.removed.length>MUSIC_MAX_TRACKS)fail(400,"播放清單資料不正確。");
    const tracks=body.tracks.map(t=>{if(!t||typeof t.id!=="string"||!UUID.test(t.id))fail(400,"音樂識別碼不正確。");return {id:t.id,title:titleOf(t.title,fail),artist:artistOf(t.artist,fail),lyrics:musicLyricsOf(t.lyrics,fail),translation:musicLyricsOf(t.translation,fail)};});
    const ids=[...tracks.map(t=>t.id),...body.removed];
    if(ids.some(id=>typeof id!=="string"||!UUID.test(id))||new Set(ids).size!==ids.length)fail(400,"播放清單資料不正確。");
    const rows=(await db.prepare("SELECT id FROM music_tracks WHERE ready=1").all()).results||[];
    if(rows.length!==ids.length||rows.some(row=>!ids.includes(row.id)))fail(409,"播放清單已變更，請重新開啟管理視窗。");
    const external=(await db.prepare("SELECT track_id FROM music_r2_tracks WHERE track_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(body.removed)).all()).results||[];
    const encoded=JSON.stringify(tracks.map(({id,title,artist})=>({id,title,artist})));
    // Keep each bound JSON chunk comfortably below D1's value limits.
    // Old clients omitting lyrics must not overwrite saved lyrics.
    const lyricTracks=tracks.filter(t=>t.lyrics!==undefined||t.translation!==undefined);
    const lyricWrites=[];
    for(let i=0;i<lyricTracks.length;i+=5){
      const chunk=JSON.stringify(lyricTracks.slice(i,i+5).map(({id,lyrics,translation})=>({id,lyrics,translation})));
      lyricWrites.push(db.prepare(`INSERT INTO music_lyrics(track_id,lyrics,translation)
        SELECT json_extract(value,'$.id'),COALESCE(json_extract(value,'$.lyrics'),''),COALESCE(json_extract(value,'$.translation'),'') FROM json_each(?) WHERE true
        ON CONFLICT(track_id) DO UPDATE SET
          lyrics=COALESCE((SELECT json_extract(value,'$.lyrics') FROM json_each(?) WHERE json_extract(value,'$.id')=excluded.track_id),music_lyrics.lyrics),
          translation=COALESCE((SELECT json_extract(value,'$.translation') FROM json_each(?) WHERE json_extract(value,'$.id')=excluded.track_id),music_lyrics.translation)`).bind(chunk,chunk,chunk));
    }
    await db.batch([
      db.prepare(`UPDATE music_tracks SET
        title=(SELECT json_extract(value,'$.title') FROM json_each(?) WHERE json_extract(value,'$.id')=music_tracks.id),
        position=(SELECT CAST(key AS INTEGER) FROM json_each(?) WHERE json_extract(value,'$.id')=music_tracks.id)
        WHERE ready=1 AND id IN (SELECT json_extract(value,'$.id') FROM json_each(?))`).bind(encoded,encoded,encoded),
      // An older client that omits artist must not erase saved names.
      db.prepare(`INSERT INTO music_artists(track_id,artist)
        SELECT json_extract(value,'$.id'),json_extract(value,'$.artist') FROM json_each(?)
        WHERE json_type(value,'$.artist')='text'
        ON CONFLICT(track_id) DO UPDATE SET artist=excluded.artist`).bind(encoded),
      ...lyricWrites,
      db.prepare("DELETE FROM music_tracks WHERE ready=1 AND id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(body.removed))
    ]);
    await removeMediaObjects(env,external.map(t=>musicKey(t.track_id)));
    return json({ok:true});
  }
  fail(404,"找不到音樂功能。");
}

