import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizeMusicPrefs,musicTime,nextMusicTrack,installMusicDrag,musicLabel,musicMarquee} from "../public/music-player.js";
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
  assert.deepEqual(normalizeMusicPrefs(),{trackId:"",volume:.35,shuffle:false,repeat:"all",expanded:false});
  assert.deepEqual(normalizeMusicPrefs({trackId:"track",volume:.7,repeat:"one",shuffle:true,expanded:true}),{trackId:"track",volume:.7,repeat:"one",shuffle:true,expanded:true});
  assert.equal(normalizeMusicPrefs({volume:3}).volume,1);
  assert.equal(normalizeMusicPrefs({volume:-1}).volume,0);
  assert.equal(normalizeMusicPrefs(null).repeat,"all");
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
  let editor=false,savedPlaylist;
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
    return {tracks:[{id:"a",title:"A",url:"/api/music/audio/a"},{id:"b",title:"B",artist:"歌手乙",url:"/api/music/audio/b"}]};
  },canEdit:()=>editor},doc);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(audio.plays,1);assert.equal(audio.paused,true);assert.equal(audio.src,"/api/music/audio/a");
  doc.emit("click");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(audio.plays,2);assert.equal(audio.paused,false);
  assert.equal(get("musicRepeat")["aria-pressed"],"false");
  get("musicRepeat").emit("click");assert.equal(audio.loop,true);assert.equal(get("musicRepeat")["aria-pressed"],"true");
  get("musicRepeat").emit("click");assert.equal(audio.loop,false);assert.equal(get("musicRepeat")["aria-pressed"],"false");
  player.contains=target=>[player,panel,get("musicToggle"),get("musicPlay"),get("musicListToggle"),get("musicCollapse")].includes(target);
  get("musicToggle").emit("click");
  assert.equal(panel.hidden,false);
  audio.currentTime=18;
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
  get("musicNext").emit("click");assert.equal(audio.src,"/api/music/audio/b");assert.equal(audio.paused,true);
  assert.equal(get("musicManageEntry").hidden,true,"read-only mode hides management");
  editor=true;get("musicToggle").emit("click");
  assert.equal(get("musicManageEntry").hidden,false,"opening player rechecks edit mode");
  get("musicManage").emit("click");
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(get("musicManager").hidden,false,"management opens inside the player");
  assert.equal(get("musicSave").disabled,false,"unchanged playlists can be confirmed");
  get("musicSave").emit("click");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(get("musicManager").hidden,true);
  assert.equal(savedPlaylist,undefined,"no-op confirmation skips database write");
  get("musicManage").emit("click");await new Promise(resolve=>setImmediate(resolve));
  const [singer,title]=get("musicManagerRows").children[0].children[1].children;
  assert.equal(singer.placeholder,"歌手");assert.equal(title.placeholder,"歌名");
  singer.value=" 歌手甲 ";singer.emit("input");
  title.value="編輯曲名";title.emit("input");
  assert.equal(get("musicSave").disabled,false);
  doc.emit("click",{target:new Element()});
  assert.equal(panel.hidden,true);assert.equal(get("musicManager").hidden,false,"outside click preserves the draft");
  get("musicToggle").emit("click");
  assert.equal(get("musicManagerRows").children[0].children[1].children[1].value,"編輯曲名");
  get("musicSave").emit("click");await new Promise(resolve=>setImmediate(resolve));
  assert.equal(savedPlaylist.tracks[0].title,"編輯曲名");
  assert.equal(savedPlaylist.tracks[0].artist,"歌手甲");
  assert.equal(savedPlaylist.tracks[1].artist,"歌手乙");
  assert.equal(get("musicArtist").textContent,"歌手乙");
  assert.equal(get("musicTitle").textContent,"B");
  get("musicListToggle").emit("click");
  assert.equal(get("musicList").children[0].children[1].children[0].textContent,"歌手甲．編輯曲名");
  assert.equal(get("musicList").children[1].children[1].children[0].textContent,"歌手乙．B");
  assert.equal(get("musicManager").hidden,true);
  assert.equal(audio.src,"/api/music/audio/b");assert.equal(audio.paused,true);
  editor=false;controller.syncMode();assert.equal(get("musicManageEntry").hidden,true);
});

test("player controls have accessibility labels instead of mouse-hover preview text",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const player=html.split('<aside id="musicPlayer"')[1].split("</aside>")[0];
  assert.doesNotMatch(player,/ title="/);
  assert.doesNotMatch(player,/archiveAudio/);
  assert.match(html,/<\/aside>\s*<audio id="archiveAudio"/);
  const dialogs=html.match(/<dialog\b[^>]*>[\s\S]*?<\/dialog>/g);
  for(const dialog of dialogs)assert.match(dialog,/<header class="dialog-header">[^]*?data-close="[^"]+"[^]*?<\/header>/);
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
