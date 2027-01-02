import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizeMusicPrefs,musicTime,nextMusicTrack,installMusicDrag,musicLabel,musicMarquee,moveMusicTrack,installMusicOrderDrag,parseMusicLrc,musicLyricCues,activeMusicLyric,validateMusicLyrics} from "../public/music-player.js";
import {musicRange,isMusicHeader,MUSIC_CHUNK_BYTES} from "../src/music.js";
test("playlist labels omit the separator without an artist and scroll only the overflow distance",()=>{
  assert.equal(musicLabel({artist:"賀宗源",title:"一身風流債"}),"賀宗源．一身風流債");
  assert.equal(musicLabel({title:"無歌手"}),"無歌手");
  assert.equal(musicLabel({artist:"",title:"舊歌名"}),"舊歌名");
  assert.equal(musicMarquee(200,200),null);
  assert.equal(musicMarquee(0,300),null);
  assert.equal(musicMarquee(220,300).travel,-80);
  assert.ok(musicMarquee(220,600).period>musicMarquee(220,300).period);
});
test("music preferences remember song, volume and modes with safe defaults",()=>{
  assert.deepEqual(normalizeMusicPrefs(),{trackId:"",volume:.35,shuffle:false,repeat:"all",expanded:false,lyricsVisible:true});
  assert.deepEqual(normalizeMusicPrefs({trackId:"track",volume:.7,repeat:"one",shuffle:true,expanded:true}),{trackId:"track",volume:.7,repeat:"one",shuffle:true,expanded:true,lyricsVisible:true});
  assert.equal(normalizeMusicPrefs({volume:3}).volume,1);
  assert.equal(normalizeMusicPrefs({volume:-1}).volume,0);
  assert.equal(normalizeMusicPrefs(null).repeat,"all");
  assert.equal(normalizeMusicPrefs({lyricsVisible:false}).lyricsVisible,false);
  assert.equal(normalizeMusicPrefs({repeat:"off"}).repeat,"all");
  assert.equal(musicTime(65.2),"1:05");assert.equal(musicTime(Infinity),"0:00");
});
test("music next/previous, repeat and shuffle obey the selected play mode",()=>{
  const ids=["a","b","c"];
  assert.equal(nextMusicTrack(ids,"b"),"c");
  assert.equal(nextMusicTrack(ids,"a",{direction:-1}),"c");
  assert.equal(nextMusicTrack(ids,"c",{automatic:true,repeat:"all"}),"a");
  assert.equal(nextMusicTrack(ids,"c",{automatic:true,repeat:"off"}),null);
  assert.equal(nextMusicTrack(ids,"b",{automatic:true,repeat:"one"}),"b");
  assert.equal(nextMusicTrack(ids,"a",{shuffle:true,played:["a","b"],random:()=>0}),"c");
  assert.equal(nextMusicTrack(ids,"c",{shuffle:true,played:ids,automatic:true,repeat:"off"}),null);
  assert.notEqual(nextMusicTrack(ids,"c",{shuffle:true,played:ids,automatic:true,repeat:"all",random:()=>0}),"c");
  assert.equal(nextMusicTrack([],"a"),null);
});
test("audio range supports normal seeks, suffix requests and invalid ranges",()=>{
  assert.deepEqual(musicRange(null,100),{start:0,end:99,partial:false});
  assert.deepEqual(musicRange("bytes=10-30",100),{start:10,end:30,partial:true});
  assert.deepEqual(musicRange("bytes=10-",100),{start:10,end:99,partial:true});
  assert.deepEqual(musicRange("bytes=-10",100),{start:90,end:99,partial:true});
  assert.deepEqual(musicRange("bytes=0-1000",100),{start:0,end:99,partial:true});
  assert.equal(musicRange("bytes=100-",100),null);
  assert.equal(musicRange("bytes=30-10",100),null);
  assert.equal(musicRange("bytes=1-2,4-5",100),null);
  assert.equal(musicRange("bytes=-0",100),null);
  assert.equal(MUSIC_CHUNK_BYTES,524288);
});
test("upload format checking recognizes container headers and rejects unrelated data",()=>{
  const bytes=s=>new TextEncoder().encode(s);
  assert.equal(isMusicHeader(bytes("ID3xxxxxxxxx"),"mp3"),true);
  assert.equal(isMusicHeader(bytes("xxxxftypxxxx"),"m4a"),true);
  assert.equal(isMusicHeader(bytes("RIFFxxxxWAVE"),"wav"),true);
  assert.equal(isMusicHeader(bytes("OggSxxxxxxxx"),"ogg"),true);
  assert.equal(isMusicHeader(bytes("RIFFxxxxWEBP"),"wav"),false);
});

test("autoplay rejection is retried on interaction, manual pause persists, and opening controls does not reload audio",async()=>{
  const {initMusicPlayer}=await import("../public/music-player.js");
  class Element{
    constructor(){this.handlers={};this.classList={toggle(){},add(){},remove(){}};this.children=[];this.paused=true;this.ended=false;this.currentTime=0;this.duration=60;this.loads=0;this.plays=0;}
    addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);}
    emit(type,event={}){for(const fn of this.handlers[type]||[])fn({target:this,isTrusted:true,...event});}
    setAttribute(name,value){this[name]=value;}
    removeAttribute(name){delete this[name];}
    append(...items){this.children.push(...items);}
    replaceChildren(){this.children=[];}
    focus(){}
    showModal(){this.open=true;}
    close(){this.open=false;this.emit("close");}
    closest(){return null;}
    contains(){return false;}
    load(){this.loads++;this.paused=true;}
    async play(){
      this.plays++;
      if(this.plays===1){const e=Error("Autoplay blocked");e.name="NotAllowedError";throw e;}
      this.paused=false;this.emit("play");
    }
    pause(){this.paused=true;this.emit("pause");}
  }
  const elements=new Map(),doc=new Element();
  doc.getElementById=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
  doc.createElement=()=>new Element();
  const get=id=>doc.getElementById(id),audio=get("archiveAudio");
  let editor=false,savedPlaylist,autoRequest;
  const player=get("musicPlayer"),panel=get("musicPanel");
  const host=()=>({insertBefore(node,anchor){node.parentNode=this;this.anchor=anchor;}});
  const home=host(),dialog=host();
  player.parentNode=home;player.nextSibling=audio;
  player.closest=s=>s==="dialog"&&player.parentNode===dialog?dialog:null;
  player.matches=s=>s===":popover-open"&&!!player.showing;
  player.showPopover=()=>{player.showing=true;};
  player.hidePopover=()=>{player.showing=false;};
  const controller=initMusicPlayer({api:async(path,options)=>{
    if(path==="/api/music/playlist"){savedPlaylist=options.body;return {ok:true};}
    if(path==="/api/music/lyrics/translate"){autoRequest=options.body;return {lyrics:options.body.lyrics,translation:"[00:01.000]測試已翻譯",reused:false,skipped:false};}
    return {tracks:[{id:"a",title:"A",url:"/api/music/audio/a",lyrics:"[00:01] First\n[00:15] Second",translation:"第一句\n第二句"},{id:"b",title:"B",artist:"歌手乙",url:"/api/music/audio/b"}]};
  },canEdit:()=>editor},doc);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(audio.plays,1);assert.equal(audio.paused,true);assert.equal(audio.src,"/api/music/audio/a");
  doc.emit("click");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(audio.plays,2);assert.equal(audio.paused,false);
  assert.equal(get("musicRepeat")["aria-pressed"],"false");
  get("musicRepeat").emit("click");assert.equal(audio.loop,true);assert.equal(get("musicRepeat")["aria-pressed"],"true");
  get("musicRepeat").emit("click");assert.equal(audio.loop,false);assert.equal(get("musicRepeat")["aria-pressed"],"false");
  player.contains=target=>[player,panel,get("musicToggle"),get("musicPlay"),get("musicCollapse")].includes(target);
  get("musicToggle").emit("click");
  assert.equal(panel.hidden,false);
  audio.currentTime=18;audio.emit("timeupdate");
  assert.equal(get("musicLyrics").hidden,false);
  assert.equal(get("musicLyricOriginal").textContent,"Second");
  assert.equal(get("musicLyricTranslation").textContent,"第二句");
  get("musicLyricsToggle").emit("click");assert.equal(get("musicLyrics").hidden,true);
  get("musicLyricsToggle").emit("click");assert.equal(get("musicLyrics").hidden,false);
  audio.currentTime=2;audio.emit("seeked");
  assert.equal(get("musicLyricOriginal").textContent,"First");
  audio.currentTime=18;audio.emit("seeked");
  controller.hostIn(dialog);
  assert.equal(player.parentNode,dialog);
  assert.equal(dialog.anchor,null);
  assert.equal(player.showing,true);
  get("musicVolume").value=60;get("musicVolume").emit("input");
  assert.equal(audio.volume,0.6);
  get("musicSeek").value=500;get("musicSeek").emit("input");
  assert.equal(audio.currentTime,30);
  assert.equal(controller.cancelPanel(),true);
  assert.equal(player.showing,true);
  assert.equal(panel.hidden,true);
  get("musicToggle").emit("click");
  controller.hostIn(null);
  assert.equal(player.parentNode,home);
  assert.equal(home.anchor,audio);
  assert.equal(player.showing,false);
  assert.equal(audio.currentTime,30);
  assert.equal(audio.loads,1);
  assert.equal(audio.paused,false);
  doc.emit("click",{target:get("musicToggle")});
  assert.equal(panel.hidden,false);
  doc.emit("click",{target:get("musicPlay")});
  assert.equal(panel.hidden,false,"internal controls do not collapse player");
  doc.emit("click",{target:new Element()});
  assert.equal(panel.hidden,true,"outside click collapses the player");
  assert.equal(get("musicToggle").hidden,false);
  get("musicToggle").emit("click");get("musicCollapse").emit("click");
  assert.equal(audio.loads,1);assert.equal(audio.paused,false);
  get("musicPlay").emit("click");doc.emit("click");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(audio.plays,2);assert.equal(audio.paused,true);
  get("musicNext").emit("click");assert.equal(audio.src,"/api/music/audio/b");assert.equal(audio.paused,true);assert.equal(get("musicLyrics").hidden,true);
  assert.equal(get("musicManageEntry").hidden,true,"read-only mode hides management");
  editor=true;get("musicToggle").emit("click");
  assert.equal(get("musicManageEntry").hidden,false,"opening player rechecks edit mode");
  get("musicManage").emit("click");
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(get("musicManager").open,true,"management opens in an independent native modal");
  assert.equal(get("musicList").hidden,false,"manager does not replace the playback list");
  assert.equal(get("musicSave").disabled,false,"unchanged playlists can be confirmed");
  get("musicSave").emit("click");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(get("musicManager").open,false);
  assert.equal(savedPlaylist,undefined,"no-op confirmation skips database write");
  get("musicManage").emit("click");await new Promise(resolve=>setImmediate(resolve));
  const [singer,title]=get("musicManagerRows").children[0].children[1].children;
  assert.equal(singer.placeholder,"歌手");assert.equal(title.placeholder,"歌名");
  singer.value=" 歌手甲 ";singer.emit("input");
  title.value="編輯曲名";title.emit("input");
  assert.equal(get("musicSave").disabled,false);
  doc.emit("click",{target:new Element()});
  assert.equal(panel.hidden,false);assert.equal(get("musicManager").open,true,"modal interaction preserves the player and draft");
  assert.equal(get("musicManagerRows").children[0].children[1].children[1].value,"編輯曲名");
  get("musicSave").emit("click");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(savedPlaylist.tracks[0].title,"編輯曲名");
  assert.equal(savedPlaylist.tracks[0].artist,"歌手甲");
  assert.equal(savedPlaylist.tracks[1].artist,"歌手乙");
  assert.equal(get("musicArtist").textContent,"歌手乙");
  assert.equal(get("musicTitle").textContent,"B");
  assert.equal(get("musicList").hidden,false,"playlist is always shown outside management");
  assert.equal(get("musicList").children[0].children[1].children[0].textContent,"歌手甲．編輯曲名");
  assert.equal(get("musicList").children[1].children[1].children[0].textContent,"歌手乙．B");
  assert.equal(get("musicManager").open,false);
  assert.equal(audio.src,"/api/music/audio/b");assert.equal(audio.paused,true);
  get("musicManage").emit("click");await new Promise(resolve=>setImmediate(resolve));
  const lyricDetails=get("musicManagerRows").children[1].children[3];
  const importRow=lyricDetails.children[2].children[0].children[1],fileInput=importRow.children[1];
  fileInput.files=[new File(["[00:01] Test line"],"test.lrc")];fileInput.emit("change");
  await new Promise(resolve=>setImmediate(resolve));await new Promise(resolve=>setImmediate(resolve));
  assert.equal(autoRequest.id,"b");assert.equal(autoRequest.lyrics,"[00:01] Test line");
  assert.equal(get("musicManagerStatus").textContent,"已完成繁體中文翻譯並自動儲存。");
  const savedBefore=savedPlaylist;get("musicSave").emit("click");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(savedPlaylist,savedBefore,"automatic translation updates the save baseline without a second write");
  editor=false;controller.syncMode();assert.equal(get("musicManageEntry").hidden,true);
});

test("player controls have accessibility labels instead of mouse-hover preview text",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const player=html.split('<aside id="musicPlayer"')[1].split("</aside>")[0];
  assert.doesNotMatch(player,/ title="/);
  assert.doesNotMatch(player,/archiveAudio/);
  assert.match(html,/<\/aside>\s*<audio id="archiveAudio"/);
  assert.doesNotMatch(player,/id="musicManager"/);
  assert.match(html,/<dialog id="musicManager"[^>]*aria-labelledby="musicManagerTitle"/);
  const dialogs=html.match(/<dialog\b[^>]*>[\s\S]*?<\/dialog>/g);
  for(const dialog of dialogs){
    if(dialog.startsWith('<dialog id="gate"'))assert.match(dialog,/data-close="gate"/);
    else assert.match(dialog,/<header class="dialog-header">[^]*?data-close="[^"]+"[^]*?<\/header>/);
  }
  assert.match(player,/id="musicRepeat"[^>]*aria-label="重複循環"/);
});

test("mouse and touch drag work on the player only, stay in bounds and do not toggle on release",()=>{
  const handlers={},events={},player={dataset:{},style:{},addEventListener(type,fn){handlers[type]=fn;}};
  const win={innerHeight:800,innerWidth:390,document:{documentElement:{clientWidth:390}},addEventListener(type,fn){events[type]=fn;}};
  let width=44,height=44;
  player.getBoundingClientRect=()=>{
    const [x,y]=(player.style.translate||"0 0").split(" ").map(parseFloat);
    const right=win.innerWidth-12+x,bottom=win.innerHeight-12+y;
    return {width,height,left:right-width,top:bottom-height,right,bottom};
  };
  const grip={closest(selector){return selector.startsWith(".music-toggle")?this:null;},setPointerCapture(){}};
  const send=(type,x,y,target=grip,pointerType="touch")=>handlers[type]({type,target,pointerType,isPrimary:true,button:0,pointerId:1,clientX:x,clientY:y});
  const fit=installMusicDrag(player,win);
  fit();assert.equal(player.style.translate,"");
  send("pointerdown",350,755);send("pointermove",352,756);send("pointerup",352,756);
  let blocked=0;
  const click=detail=>handlers.click({detail,preventDefault(){blocked++;},stopImmediatePropagation(){}});
  click(1);assert.equal(blocked,0);
  send("pointerdown",350,755);send("pointermove",220,520);send("pointerup",220,520);
  assert.equal(player.style.translate,"-130px -235px");
  click(0);click(1);assert.equal(blocked,1);
  const slider={closest:()=>null};
  send("pointerdown",10,10,slider);send("pointermove",200,200,slider);send("pointerup",200,200,slider);
  assert.equal(player.style.translate,"-130px -235px");
  width=300;height=310;fit();
  assert.equal(player.getBoundingClientRect().left,8);
  send("pointerdown",30,400,grip,"mouse");send("pointermove",-100,-900,grip,"mouse");send("pointercancel",0,0,grip,"mouse");
  assert.equal(player.getBoundingClientRect().top,8);
  assert.equal(player.dataset.dragging,undefined);
  win.innerHeight=560;events.resize();
  assert.equal(player.getBoundingClientRect().top,8);
});

test("dragging allows the first track to move directly to the last, preserving metadata",()=>{
  const tracks=Array.from({length:50},(_,i)=>({id:String(i),artist:"artist "+i,title:"title "+i}));
  const first=tracks[0];first.title="edited title";
  assert.equal(moveMusicTrack(tracks,0,49),true);
  assert.equal(tracks[49],first);
  assert.equal(tracks[49].title,"edited title");
  assert.equal(tracks[49].artist,"artist 0");
  assert.equal(moveMusicTrack(tracks,49,0),true);
  assert.equal(tracks[0],first);
  assert.equal(moveMusicTrack(tracks,0,50),false);
});

// Simulate captured pointer movement and edge scrolling across a long manager list.
test("manager pointer sorting scrolls to the final row and commits only on release",()=>{
  const handlers={}, items=Array.from({length:50},(_,i)=>({i,classList:{add(){},remove(){}}}));
  let scroll=0,scrolled=0,frame,move,cancelled=false;
  const root={
    addEventListener(type,fn){handlers[type]=fn;},querySelectorAll(){return items;},
    get scrollTop(){return scroll;},set scrollTop(value){scroll=Math.max(0,Math.min(50*60-300,value));scrolled=Math.max(scrolled,scroll);},
    getBoundingClientRect(){return {top:0,bottom:300};},setPointerCapture(){},hasPointerCapture(){return true;},releasePointerCapture(){},
    insertBefore(row,before){items.splice(items.indexOf(row),1);items.splice(before?items.indexOf(before):items.length,0,row);}
  };
  for(const item of items){
    item.getBoundingClientRect=()=>({top:items.indexOf(item)*60-scroll,height:60});
    Object.defineProperty(item,"nextElementSibling",{get:()=>items[items.indexOf(item)+1]||null});
  }
  const panel={scrollTop:0,getBoundingClientRect:()=>({top:0,bottom:300})};
  const win={requestAnimationFrame(fn){frame=fn;return 1;},cancelAnimationFrame(){frame=null;}};
  const first=items[0],grip={disabled:false,closest:()=>first};
  installMusicOrderDrag(root,panel,win,(from,to)=>{move=[from,to];},()=>{cancelled=true;});
  handlers.pointerdown({target:{closest:()=>grip},isPrimary:true,button:0,pointerId:1,clientY:30,preventDefault(){}});
  handlers.pointermove({pointerId:1,clientY:299});
  for(let i=0;i<200;i++)frame();
  assert.equal(move,undefined);
  assert.equal(scrolled,2700);
  handlers.pointerup({type:"pointerup",pointerId:1});
  assert.deepEqual(move,[0,49]);assert.equal(items.at(-1),first);assert.equal(cancelled,false);
});

test("player reserves the visible navigation bar on welcome-to-archive transitions, resize and drag",()=>{
  const handlers={},events={},observed=[],css={};
  let navHeight=0,panelHeight=44,resizeCallback;
  const nav={getBoundingClientRect:()=>({width:navHeight?390:0,height:navHeight,bottom:navHeight})};
  const player={dataset:{},style:{setProperty(key,value){css[key]=value;}},addEventListener(type,fn){handlers[type]=fn;}};
  const win={innerHeight:800,innerWidth:390,document:{documentElement:{clientWidth:390},querySelector:()=>nav},
    addEventListener(type,fn){events[type]=fn;},
    ResizeObserver:class{constructor(fn){resizeCallback=fn;}observe(el){observed.push(el);}}};
  player.getBoundingClientRect=()=>{
    const [x,y]=(player.style.translate||"0 0").split(" ").map(parseFloat);
    const height=Math.min(panelHeight,parseFloat(css["--music-safe-height"]||"800"));
    const right=win.innerWidth-12+x,bottom=win.innerHeight-12+y;
    return {width:44,height,left:right-44,top:bottom-height,right,bottom};
  };
  const grip={closest(selector){return selector.startsWith(".music-toggle")?this:null;},setPointerCapture(){}};
  const send=(type,y)=>handlers[type]({type,target:grip,isPrimary:true,button:0,pointerId:1,clientX:350,clientY:y});
  const fit=installMusicDrag(player,win);
  assert.deepEqual(observed,[player,nav]);
  fit();send("pointerdown",755);send("pointermove",0);send("pointerup",0);
  assert.equal(player.getBoundingClientRect().top,8,"welcome has no header");
  navHeight=59;resizeCallback();
  assert.equal(player.getBoundingClientRect().top,67,"entering the archive rescues player from header");
  send("pointerdown",80);send("pointermove",-100);send("pointerup",-100);
  assert.equal(player.getBoundingClientRect().top,67,"drag stops below header");
  panelHeight=900;resizeCallback();
  assert.equal(player.getBoundingClientRect().top,67);
  assert.equal(player.getBoundingClientRect().bottom,792);
  assert.equal(css["--music-safe-height"],"725px");
  win.innerHeight=500;navHeight=85;events.resize();
  assert.equal(player.getBoundingClientRect().top,93,"wrapped mobile navigation height is measured");
  assert.equal(player.getBoundingClientRect().bottom,492);
  navHeight=0;resizeCallback();
  assert.equal(player.getBoundingClientRect().top,8);
});


test("LRC supports repeated time tags, offsets, blank instrumental cues and bilingual timing",()=>{
  const source="[offset:100]\n[00:01.25][00:04.25] First test line\n[00:02.00] Second test line\n[00:06]";
  const translated="[00:01.350] 第一測試句\n[00:02.100] 第二測試句\n[00:04.350] 重複測試句";
  const cues=musicLyricCues(source,translated);
  assert.equal(validateMusicLyrics(source,translated),"");
  assert.equal(activeMusicLyric(cues,1.2),null);
  assert.equal(activeMusicLyric(cues,1.35).translation,"第一測試句");
  assert.equal(activeMusicLyric(cues,2.1).text,"Second test line");
  assert.equal(activeMusicLyric(cues,4.35).translation,"重複測試句");
  assert.equal(activeMusicLyric(cues,6.1).text,"");
  assert.equal(activeMusicLyric(cues,1.4).text,"First test line","seeking backwards");
  assert.equal(parseMusicLrc("[00:02.1] Two")[0].time,2100);
  assert.equal(musicLyricCues("[00:01] One\n[00:02] Two","一\n二")[1].translation,"二");
  assert.notEqual(validateMusicLyrics("[00:01] One","[00:02] 二"),"");
  assert.notEqual(validateMusicLyrics("untimed","翻譯"),"");
  assert.notEqual(validateMusicLyrics("[00:01] One\n[00:02] Two","只有一行"),"");
});

test("lyrics storage upgrades an existing playlist, protects edits, and preserves legacy clients",async()=>{
  const {DatabaseSync}=await import("node:sqlite");
  const {handleMusicApi}=await import("../src/music.js");
  const sqlite=new DatabaseSync(":memory:");sqlite.exec("PRAGMA foreign_keys=ON");
  const db={prepare(sql){
    const build=(params=[])=>({bind:(...p)=>build(p),first:async()=>sqlite.prepare(sql).get(...params),all:async()=>({results:sqlite.prepare(sql).all(...params)}),run:async()=>sqlite.prepare(sql).run(...params)});
    return build();
  },async batch(stmts){sqlite.exec("BEGIN");try{for(const stmt of stmts)await stmt.all();sqlite.exec("COMMIT");}catch(e){sqlite.exec("ROLLBACK");throw e;}}};
  let authorized=true;
  const helpers={json:(object,status=200)=>Response.json(object,{status}),parseJson:req=>req.json(),fail:(status,message)=>{throw Object.assign(Error(message),{status});},validSession:async()=>authorized};
  const env={DB:db};
  const call=async(path,body)=>handleMusicApi(new Request("https://example.test"+path,body?{method:"POST",body:JSON.stringify(body)}:{}),env,path,helpers);
  await call("/api/music");
  const id=crypto.randomUUID();
  sqlite.prepare("INSERT INTO music_tracks(id,title,format,size,ready,created_at) VALUES(?,?,?,?,1,1)").run(id,"Track","mp3",12);
  const read=async()=>((await (await call("/api/music")).json()).tracks[0]);
  const save=fields=>call("/api/music/playlist",{tracks:[{id,title:"Track",...fields}],removed:[]});
  assert.equal((await read()).lyrics,"");
  authorized=false;await assert.rejects(save({lyrics:"[00:01] Test"}),{status:401});authorized=true;
  await save({lyrics:"[00:01] Test",translation:"[00:01] 測試"});
  assert.equal((await read()).lyrics,"[00:01] Test");
  assert.equal((await read()).translation,"[00:01] 測試");
  await save({title:"Updated"});
  assert.equal((await read()).translation,"[00:01] 測試");
  await save({lyrics:"[00:01] Changed"});
  assert.equal((await read()).lyrics,"[00:01] Changed");
  assert.equal((await read()).translation,"[00:01] 測試");
  await assert.rejects(save({translation:42}),{status:400});
  await save({lyrics:"",translation:""});
  assert.equal((await read()).lyrics,"");
  assert.equal((await read()).translation,"");
  await save({lyrics:"[00:01] Test"});
  await call("/api/music/playlist",{tracks:[],removed:[id]});
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM music_lyrics").get().n,0);
  sqlite.close();
});


test("LRC file imports support Unicode, reject invalid formats and detect invalid encoding",async()=>{
  const {readMusicLrcFile}=await import("../public/music-player.js");
  const lrc="[00:01.50] 測試歌詞";
  assert.equal(await readMusicLrcFile(new File([lrc],"lyrics.lrc")),lrc);
  assert.equal(await readMusicLrcFile(new File([Buffer.concat([Buffer.from([0xff,0xfe]),Buffer.from(lrc,"utf16le")])],"翻譯.LRC")),lrc);
  await assert.rejects(readMusicLrcFile(new File([lrc],"lyrics.txt")),/\.lrc/);
  await assert.rejects(readMusicLrcFile(new File(["無時間標記"],"bad.lrc")),/有效/);
  await assert.rejects(readMusicLrcFile(new File([new Uint8Array([0x80,0x80])],"bad.lrc")),/UTF-8/);
});

test("automatic lyrics translation persists results, reuses existing translations, and enforces a daily quota",async()=>{
  const {DatabaseSync}=await import("node:sqlite");
  const {handleMusicApi}=await import("../src/music.js");
  const {DAILY_TRANSLATION_NEURONS,TRANSLATION_MODEL}=await import("../src/music-translate.js");
  const sqlite=new DatabaseSync(":memory:");sqlite.exec("PRAGMA foreign_keys=ON");
  const db={prepare(sql){
    const build=(params=[])=>({bind:(...p)=>build(p),first:async()=>sqlite.prepare(sql).get(...params),all:async()=>({results:sqlite.prepare(sql).all(...params)}),run:async()=>sqlite.prepare(sql).run(...params)});
    return build();
  },async batch(stmts){sqlite.exec("BEGIN");try{for(const stmt of stmts)await stmt.all();sqlite.exec("COMMIT");}catch(e){sqlite.exec("ROLLBACK");throw e;}}};
  let authorized=true,calls=0,badOutput=false;
  const helpers={json:(object,status=200)=>Response.json(object,{status}),parseJson:req=>req.json(),fail:(status,message)=>{throw Object.assign(Error(message),{status});},validSession:async()=>authorized};
  const env={DB:db,AI:{async run(model,body){
    assert.equal(model,TRANSLATION_MODEL);calls++;
    const lines=JSON.parse(body.messages[1].content);
    assert.ok(lines.every(line=>!/^\[\d+:/.test(line)),"time tags do not go to the AI");
    return {response:{translations:badOutput?[]:lines.map(line=>line==="Testing sky"?"測試天空":"測試街道")},usage:{prompt_tokens:100,completion_tokens:20}};
  }}};
  const call=async(path,body)=>handleMusicApi(new Request("https://example.test"+path,body?{method:"POST",body:JSON.stringify(body)}:{}),env,path,helpers);
  await call("/api/music");
  const id=crypto.randomUUID(),chinese=crypto.randomUUID(),duplicate=crypto.randomUUID();
  for(const track of [id,chinese,duplicate])sqlite.prepare("INSERT INTO music_tracks(id,title,format,size,ready,created_at) VALUES(?,?,?,?,1,1)").run(track,"Track","mp3",12);
  const list=async()=>(await (await call("/api/music")).json()).tracks;
  const find=async track=>(await list()).find(t=>t.id===track);
  const translate=async(track,lyrics,expectedLyrics="",expectedTranslation="")=>(await call("/api/music/lyrics/translate",{id:track,lyrics,expectedLyrics,expectedTranslation})).json();
  const source="[offset:100]\n[00:01.00][00:04.50] Testing sky\n[00:03] Testing road\n[00:06]";
  authorized=false;await assert.rejects(translate(id,source),{status:401});authorized=true;
  const result=await translate(id,source);
  assert.equal(calls,1);
  assert.equal(result.translation,"[00:01.100]測試天空\n[00:03.100]測試街道\n[00:04.600]測試天空");
  assert.equal((await find(id)).translation,result.translation,"the response is persisted, not just returned to the editor");
  assert.equal((await translate(id,source,source,result.translation)).reused,true);
  assert.equal(calls,1);
  await translate(duplicate,source);
  assert.equal(calls,1,"a second track with identical LRC uses the saved translation");
  const zh="[00:01] 測試天空\n[00:03] 測試街道";
  assert.equal((await translate(chinese,zh)).skipped,true);
  assert.equal((await find(chinese)).lyrics,zh);
  assert.equal(calls,1,"Chinese lyrics do not call AI");
  const manual="[00:01.100]手動修改";
  const playlist=(await list()).map(t=>t.id===id?{id:t.id,title:t.title,translation:manual}:{id:t.id,title:t.title});
  await call("/api/music/playlist",{tracks:playlist,removed:[]});
  assert.equal((await translate(id,source,source,manual)).translation,manual);
  assert.equal(calls,1,"manual edits are preserved on identical source import");
  badOutput=true;
  await assert.rejects(translate(id,"[00:02] Changed text",source,manual),{status:502});
  assert.equal((await find(id)).translation,manual,"failed AI output does not overwrite saved translation");
  assert.equal((await find(id)).lyrics,source);
  sqlite.prepare("UPDATE music_translation_quota SET neurons=?").run(DAILY_TRANSLATION_NEURONS);
  badOutput=false;const before=calls;
  await assert.rejects(translate(id,"[00:02] New test text",source,manual),{status:429});
  assert.equal(calls,before,"quota is enforced before AI runs");
  await assert.rejects(translate(id,"[00:03] Other change","stale",""),{status:409});
  assert.equal((await find(id)).translation,manual);
  const remaining=(await list()).filter(t=>t.id!==id).map(t=>({id:t.id,title:t.title}));
  await call("/api/music/playlist",{tracks:remaining,removed:[id]});
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM music_translation_cache WHERE track_id=?").get(id).n,0);
  sqlite.close();
});

test("lyrics prioritize the actual player's left side and avoid overlapping the controls",async()=>{
  const {musicLyricsPlacement}=await import("../public/music-player.js");
  const desktop=musicLyricsPlacement({left:1534,right:1582,top:834,bottom:882},1600,900);
  assert.equal(desktop.side,"left");assert.equal(desktop.right,76);assert.equal(desktop.bottom,18);
  assert.ok(desktop.maxWidth<=490);
  const mobile=musicLyricsPlacement({left:300,right:348,top:578,bottom:626},360,640);
  assert.equal(mobile.side,"left");assert.ok(mobile.maxWidth<=282);
  const expanded=musicLyricsPlacement({left:40,right:348,top:310,bottom:626},360,640,60);
  assert.equal(expanded.side,"above");assert.equal(expanded.bottom,340);
  assert.equal(musicLyricsPlacement({left:8,right:56,top:100,bottom:148},360,640).side,"right");
  assert.equal(musicLyricsPlacement({left:10,right:350,top:68,bottom:630},360,640,60).side,"hidden");
});
