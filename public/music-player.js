import {MUSIC_LYRIC_LIMIT,parseMusicLrc} from "./music-lrc.js?v=20270102";
export {MUSIC_LYRIC_LIMIT,parseMusicLrc};
const STORAGE_KEY="two-cities-music-v1";
const MODES=["all","one"];
export function normalizeMusicPrefs(value={}){
  return {
    trackId:typeof value?.trackId==="string"?value.trackId:"",
    volume:Number.isFinite(value?.volume)?Math.min(1,Math.max(0,value.volume)):.35,
    shuffle:value?.shuffle===true,repeat:MODES.includes(value?.repeat)?value.repeat:"all",
    expanded:value?.expanded===true,lyricsVisible:value?.lyricsVisible!==false
  };
}
export function musicTime(seconds){
  if(!Number.isFinite(seconds)||seconds<0)return "0:00";
  const t=Math.floor(seconds);return Math.floor(t/60)+":"+String(t%60).padStart(2,"0");
}
export function nextMusicTrack(ids,current,{direction=1,shuffle=false,played=[],repeat="all",automatic=false,random=Math.random}={}){
  if(!ids.length)return null;
  if(automatic&&repeat==="one"&&ids.includes(current))return current;
  if(shuffle&&direction>0){
    let pool=ids.filter(id=>id!==current&&!played.includes(id));
    if(!pool.length){
      if(automatic&&repeat==="off")return null;
      pool=ids.filter(id=>id!==current);
    }
    return pool.length?pool[Math.min(pool.length-1,Math.floor(random()*pool.length))]:ids[0];
  }
  const i=ids.indexOf(current),next=i<0?0:i+direction;
  if(automatic&&repeat==="off"&&next>=ids.length)return null;
  return ids[(next+ids.length)%ids.length];
}

// Accept standard UTF-8 LRC and BOM-marked UTF-16 files without introducing garbled text.
export async function readMusicLrcFile(file){
  if(!/\.lrc$/i.test(file?.name||""))throw Error("請選擇 .lrc 歌詞檔。");
  if(file.size>100*1024)throw Error("歌詞檔不得超過 100 KB。");
  const bytes=new Uint8Array(await file.arrayBuffer());
  const encoding=bytes[0]===0xff&&bytes[1]===0xfe?"utf-16le":bytes[0]===0xfe&&bytes[1]===0xff?"utf-16be":"utf-8";
  let text;
  try{text=new TextDecoder(encoding,{fatal:true}).decode(bytes).replace(/^\uFEFF/,"").replace(/\r\n/g,"\n").trim();}
  catch{throw Error("無法讀取歌詞編碼，請將 .lrc 另存為 UTF-8。");}
  if(text.length>MUSIC_LYRIC_LIMIT)throw Error("歌詞最多 "+MUSIC_LYRIC_LIMIT+" 個字。");
  if(!parseMusicLrc(text).some(cue=>cue.text))throw Error("檔案沒有有效的 LRC 歌詞時間標記。");
  return text;
}
export function musicLyricCues(original,translation){
  const lyrics=parseMusicLrc(original),translated=parseMusicLrc(translation);
  const byTime=new Map(translated.map(cue=>[cue.time,cue.text]));
  const plain=translated.length?[]:String(translation||"").split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  let line=0;
  return lyrics.map(cue=>({...cue,translation:cue.text?(translated.length?(byTime.get(cue.time)||""):(plain[line++]||"")):""}));
}
export function activeMusicLyric(cues,seconds){
  if(!Number.isFinite(seconds)||seconds<0)return null;
  let lo=0,hi=cues.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(cues[mid].time<=seconds*1000+0.0001)lo=mid+1;else hi=mid;}
  return lo?cues[lo-1]:null;
}
export function validateMusicLyrics(original,translation){
  const lyrics=String(original||"").trim(),translated=String(translation||"").trim();
  if(lyrics.length>MUSIC_LYRIC_LIMIT||translated.length>MUSIC_LYRIC_LIMIT)return "原文與翻譯各最多 "+MUSIC_LYRIC_LIMIT+" 個字。";
  if(!lyrics)return translated?"請先輸入有時間標記的原文歌詞。":"";
  const cues=parseMusicLrc(lyrics);
  if(!cues.some(cue=>cue.text))return "原文請使用 LRC 時間標記，例如 [00:12.50] 歌詞。";
  if(translated){
    const timed=parseMusicLrc(translated);
    if(timed.length){
      const times=new Set(cues.map(cue=>cue.time));
      if(timed.some(cue=>!times.has(cue.time)))return "翻譯的時間標記必須與原文相同。";
    }else if(translated.split(/\r?\n/).filter(line=>line.trim()).length!==cues.filter(cue=>cue.text).length)return "未加時間標記的翻譯須與原文有效歌詞行數一致。";
  }
  return "";
}
const formatOf=file=>String(file.name||"").split(".").at(-1).toLowerCase();
const supported=["mp3","m4a","wav","ogg"];
const fileTitle=file=>String(file.name||"").replace(/\.[^.]+$/,"").trim().slice(0,120)||"未命名音樂";
// Keep displacement relative to the site's original bottom-right anchor.
// The audio element, playlist, and saved preferences never participate in a drag.
export function installMusicDrag(player,win,onPosition=()=>{}){
  if(!win)return ()=>{};
  let x=0,y=0,gesture=null,ignoreClick=false,safeHeight="";
  const nav=win.document.querySelector?.("#archiveShell .topbar");
  function place(nextX=x,nextY=y){
    const zoom=player.currentCSSZoom||1;
    // The welcome page has no visible header; reserve the actual sticky
    // navigation bounds only while it is present, including at mobile widths.
    const navBox=nav?.getBoundingClientRect();
    const safeTop=navBox?.width&&navBox.height?Math.max(8,navBox.bottom+8):8;
    const height=win.innerHeight;
    const available=Math.max(0,(height-safeTop-8)/zoom)+"px";
    if(available!==safeHeight){
      safeHeight=available;
      player.style.setProperty?.("--music-safe-height",available);
    }
    // Measure after applying the maximum height so expanded/management panels
    // can scroll internally instead of extending underneath the navigation.
    const box=player.getBoundingClientRect();
    if(!box.width||!box.height)return;
    const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
    const width=win.document.documentElement.clientWidth||win.innerWidth;
    x=clamp(nextX,x+8-box.left,x+width-8-box.right);
    y=clamp(nextY,y+safeTop-box.top,y+height-8-box.bottom);
    player.style.translate=x||y?x/zoom+"px "+y/zoom+"px":"";
    onPosition();
  }
  const fit=()=>place();
  win.addEventListener("resize",fit);
  win.addEventListener("scroll",fit,{passive:true});
  if(win.ResizeObserver){
    const observer=new win.ResizeObserver(fit);
    observer.observe(player);
    if(nav)observer.observe(nav);
  }
  player.addEventListener("pointerdown",event=>{
    if(!event.isPrimary||event.button!==0)return;
    ignoreClick=false;
    const grip=event.target.closest(".music-toggle,.music-heading");
    if(!grip||event.target.closest("button:not(.music-toggle)"))return;
    gesture={id:event.pointerId,startX:event.clientX,startY:event.clientY,x,y,dragging:false};
    grip.setPointerCapture(event.pointerId);
  });
  player.addEventListener("pointermove",event=>{
    if(!gesture||event.pointerId!==gesture.id)return;
    const dx=event.clientX-gesture.startX,dy=event.clientY-gesture.startY;
    if(!gesture.dragging&&Math.hypot(dx,dy)<5)return;
    gesture.dragging=true;player.dataset.dragging="true";
    place(gesture.x+dx,gesture.y+dy);
  });
  function finish(event){
    if(!gesture||event.pointerId!==gesture.id)return;
    ignoreClick=gesture.dragging&&event.type==="pointerup";
    gesture=null;delete player.dataset.dragging;
  }
  for(const type of ["pointerup","pointercancel","lostpointercapture"])player.addEventListener(type,finish);
  player.addEventListener("click",event=>{
    if(!ignoreClick||event.detail===0)return;
    ignoreClick=false;event.preventDefault();event.stopImmediatePropagation();
  },true);
  return fit;
}
export function musicLabel(track){
  return track.artist?track.artist+"．"+track.title:track.title;
}
// A single copy of each line travels just far enough to reveal its end.
// ResizeObserver catches font loads, resized panels and newly shown lists.
export function musicMarquee(viewportWidth,textWidth){
  const distance=textWidth-viewportWidth;
  if(!viewportWidth||distance<=0)return null;
  return {travel:-distance,period:Math.max(3.5,distance/30/.8)};
}
function observeMusicLines(win){
  const observer=win?.ResizeObserver&&new win.ResizeObserver(entries=>{
    const lines=new Set(entries.map(({target})=>target.parentElement?.classList.contains("music-line")?target.parentElement:target));
    for(const line of lines){
      const motion=musicMarquee(line.clientWidth,line.firstElementChild.offsetWidth);
      line.classList.toggle("is-overflowing",!!motion);
      if(motion){
        line.style.setProperty("--music-travel",motion.travel+"px");
        line.style.setProperty("--music-period",motion.period+"s");
      }
    }
  });
  return (line,watch=true)=>{
    if(!observer||!line)return;
    const action=watch?"observe":"unobserve";
    observer[action](line);observer[action](line.firstElementChild);
  };
}
// Move the original object, so edited artist/title and its identity travel together.
export function moveMusicTrack(items,from,to){
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=items.length||to>=items.length||from===to)return false;
  items.splice(to,0,items.splice(from,1)[0]);
  return true;
}
// Pointer capture works with both touch and mouse; only the grip starts sorting.
// While dragging, move the existing row rather than rebuilding editable inputs.
export function installMusicOrderDrag(root,panel,win,onMove,onCancel){
  if(!win)return;
  let drag=null,frame=0;
  const rows=()=>Array.from(root.querySelectorAll(".music-manager-row"));
  function preview(){
    if(!drag)return;
    const others=rows().filter(row=>row!==drag.row);
    const before=others.find(row=>drag.y<row.getBoundingClientRect().top+row.getBoundingClientRect().height/2);
    if(before!==drag.row.nextElementSibling)root.insertBefore(drag.row,before||null);
  }
  function tick(){
    if(!drag)return;
    const box=root.getBoundingClientRect(),outer=panel.getBoundingClientRect();
    const top=Math.max(box.top,outer.top),bottom=Math.min(box.bottom,outer.bottom);
    const edge=40;
    const speed=drag.y<top+edge?-Math.min(20,Math.max(0,(top+edge-drag.y)/2)):drag.y>bottom-edge?Math.min(20,Math.max(0,(drag.y-bottom+edge)/2)):0;
    if(speed){
      const old=root.scrollTop;
      root.scrollTop+=speed;
      if(root.scrollTop===old)panel.scrollTop+=speed;
      preview();
    }
    frame=win.requestAnimationFrame(tick);
  }
  root.addEventListener("pointerdown",event=>{
    if(drag||!event.isPrimary||event.button!==0)return;
    const grip=event.target.closest(".music-manager-grip");
    if(!grip||grip.disabled)return;
    const row=grip.closest(".music-manager-row"),from=rows().indexOf(row);
    if(from<0)return;
    drag={row,from,id:event.pointerId,y:event.clientY,startY:event.clientY,active:false};
    root.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  root.addEventListener("pointermove",event=>{
    if(!drag||drag.id!==event.pointerId)return;
    drag.y=event.clientY;
    if(!drag.active&&Math.abs(drag.y-drag.startY)<5)return;
    if(!drag.active){drag.active=true;drag.row.classList.add("is-sorting");frame=win.requestAnimationFrame(tick);}
    preview();
  });
  function finish(event){
    if(!drag||drag.id!==event.pointerId)return;
    const {row,from,active}=drag, to=rows().indexOf(row);
    drag=null;win.cancelAnimationFrame(frame);frame=0;
    row.classList.remove("is-sorting");
    if(root.hasPointerCapture(event.pointerId))root.releasePointerCapture(event.pointerId);
    if(active){if(event.type==="pointerup")onMove(from,to);else onCancel();}
  }
  for(const type of ["pointerup","pointercancel","lostpointercapture"])root.addEventListener(type,finish);
  root.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&drag){event.preventDefault();event.stopPropagation();finish({type:"pointercancel",pointerId:drag.id});}
  });
}
// Prefer the left edge of the actual player, including when it is dragged.
// A narrow screen with the controls expanded can use the nearby free vertical space.
export function musicLyricsPlacement(box,width,height,safeTop=8){
  const gap=10,edge=8,minimum=Math.min(155,width-2*edge);
  const left=box.left-gap-edge,right=width-box.right-gap-edge;
  const bottom=Math.max(edge,Math.min(height-safeTop-48,height-box.bottom));
  if(left>=minimum)return {side:"left",left:"auto",right:width-box.left+gap,bottom,maxWidth:Math.min(490,left)};
  if(right>=minimum)return {side:"right",left:box.right+gap,right:"auto",bottom,maxWidth:Math.min(490,right)};
  const above=box.top-gap-safeTop,below=height-box.bottom-gap-edge;
  if(above>=50&&above>=below)return {side:"above",left:edge,right:edge,bottom:height-box.top+gap,maxWidth:width-edge*2};
  if(below>=50)return {side:"below",left:edge,right:edge,bottom:Math.max(edge,height-box.bottom-gap-50),maxWidth:width-edge*2};
  return {side:"hidden",left:edge,right:edge,bottom:edge,maxWidth:width-edge*2};
}
export function initMusicPlayer({api,canEdit,onUnauthorized,openManagerDialog=dialog=>dialog.showModal(),closeManagerDialog=dialog=>dialog.close()},doc=document){
  const $=id=>doc.getElementById(id),audio=$("archiveAudio"),manager=$("musicManager");
  const player=$("musicPlayer"),panel=$("musicPanel"),lyricsBox=$("musicLyrics"),lyricOriginal=$("musicLyricOriginal"),lyricTranslation=$("musicLyricTranslation"),lyricsToggle=$("musicLyricsToggle");
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||"{}");}catch{}
  const prefs=normalizeMusicPrefs(saved);
  let tracks=[],current=null,desired=true,blocked=false,playPending=false,generation=0,loadError="",playError="";
  let played=[],history=[],draft=[],removed=[],baseline="",managerBusy=false;
  let loading=true,sourceReady=false,managerOpen=false,managerClosing=false;
  const openLyricEditors=new Set();
  const setPrefs=()=>{try{localStorage.setItem(STORAGE_KEY,JSON.stringify(prefs));}catch{}};
  const node=(tag,cls,text)=>{const el=doc.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
  const button=(label,cls,fn)=>{const b=node("button",cls,label);b.type="button";b.addEventListener("click",fn);return b;};
  const status=(text="",error=false)=>{const line=$("musicManagerStatus");line.textContent=text;line.classList.toggle("error",error);};
  const playing=()=>!!current&&!audio.paused&&!audio.ended;
  audio.volume=prefs.volume;
  // showModal makes everything outside the top dialog inert. Move only the
  // controls, leaving the audio element and its playback state untouched.
  const home=player.parentNode,anchor=player.nextSibling,lyricsHome=lyricsBox.parentNode;
  let lyricTrack=null,lyricCues=[],lastCue=null;
  function positionLyrics(){
    const win=doc.defaultView;
    if(!win||lyricsBox.hidden||managerOpen)return;
    const rect=player.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    const width=doc.documentElement.clientWidth||win.innerWidth,height=win.innerHeight;
    const nav=doc.querySelector("#archiveShell .topbar")?.getBoundingClientRect();
    const safeTop=nav?.height&&nav.width?Math.max(8,nav.bottom+8):8;
    const position=musicLyricsPlacement(rect,width,height,safeTop),zoom=lyricsBox.currentCSSZoom||1;
    const size=value=>typeof value==="number"?value/zoom+"px":value;
    const set=(key,value)=>{if(lyricsBox.style.getPropertyValue(key)!==value)lyricsBox.style.setProperty(key,value);};
    lyricsBox.dataset.placement=position.side;
    set("--lyrics-left",size(position.left));set("--lyrics-right",size(position.right));
    set("--lyrics-bottom",size(position.bottom));set("--lyrics-width",size(position.maxWidth));
    if(position.side==="hidden")return;
    // Avoid the archive's bottom/top shortcuts without losing the left-of-player anchor.
    let box=lyricsBox.getBoundingClientRect(),bottom=position.bottom;
    if(position.side==="below"){
      bottom=height-rect.bottom-10-box.height;
      if(bottom<8){lyricsBox.dataset.placement="hidden";return;}
    }else if(box.top<safeTop){
      if(position.side==="above"||height-safeTop-box.height<8){lyricsBox.dataset.placement="hidden";return;}
      bottom=height-safeTop-box.height;
    }
    if(bottom!==position.bottom){
      set("--lyrics-bottom",size(bottom));
      box=lyricsBox.getBoundingClientRect();
    }
    for(const control of doc.querySelectorAll(".back-to-top.is-visible")){
      const key=control.getBoundingClientRect();
      if(key.width&&key.height&&box.right>key.left&&box.left<key.right&&box.bottom>key.top&&box.top<key.bottom){
        const adjusted=height-key.top+8;
        if(height-adjusted-box.height>=safeTop&&position.side!=="below")bottom=Math.max(bottom,adjusted);
        else lyricsBox.dataset.placement="hidden";
      }
    }
    set("--lyrics-bottom",size(bottom));
  }
  const fitPlayer=installMusicDrag(player,doc.defaultView,positionLyrics);
  function hostIn(dialog){
    if(dialog===manager)dialog=null;
    const host=dialog||home;
    if(!host||player.parentNode===host)return;
    if(player.showPopover&&player.matches(":popover-open"))player.hidePopover();
    player.removeAttribute("popover");
    host.insertBefore(player,dialog?null:anchor);
    if(dialog&&player.showPopover){
      player.setAttribute("popover","manual");
      player.showPopover();
    }
    if(lyricsHome){
      if(lyricsBox.matches?.(":popover-open"))lyricsBox.hidePopover();
      lyricsBox.removeAttribute("popover");
      (dialog||lyricsHome).insertBefore(lyricsBox,dialog?null:player);
      if(dialog&&lyricsBox.showPopover)lyricsBox.setAttribute("popover","manual");
      syncLyrics();
    }
    fitPlayer();
  }
  function setPanel(open,focus=false){
    prefs.expanded=open;panel.hidden=!open;$("musicToggle").hidden=open;
    $("musicToggle").setAttribute("aria-expanded",String(open));setPrefs();fitPlayer();
    if(focus)(open?$("musicCollapse"):$("musicToggle")).focus({preventScroll:true});
  }
  setPanel(prefs.expanded);
  function syncLyrics(){
    if(lyricTrack!==current){
      lyricTrack=current;lyricCues=musicLyricCues(current?.lyrics,current?.translation);lastCue=null;
    }
    const cue=activeMusicLyric(lyricCues,audio.currentTime);
    const visible=!!(!managerOpen&&prefs.lyricsVisible&&current&&cue?.text&&(playing()||audio.currentTime>0)&&!audio.ended);
    lyricsBox.hidden=!visible;
    if(lyricsBox.hasAttribute?.("popover")&&lyricsBox.showPopover){
      if(visible&&!lyricsBox.matches(":popover-open"))lyricsBox.showPopover();
      else if(!visible&&lyricsBox.matches(":popover-open"))lyricsBox.hidePopover();
    }
    if(cue!==lastCue){
      lyricOriginal.textContent=cue?.text||"";
      lyricTranslation.textContent=cue?.translation||"";
      lyricTranslation.hidden=!cue?.translation;
      lastCue=cue;
      if(visible&&!doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches){
        for(const animation of lyricsBox.getAnimations?.()||[])animation.cancel();
        lyricsBox.animate?.([{opacity:.15,transform:"translateY(3px)"},{opacity:1,transform:"translateY(0)"}],{duration:220,easing:"ease-out"});
      }
    }
    if(visible)positionLyrics();
    lyricsToggle.setAttribute("aria-pressed",String(prefs.lyricsVisible));
    lyricsToggle.setAttribute("aria-label",prefs.lyricsVisible?"隱藏同步歌詞":"顯示同步歌詞");
  }
  function updateTime(){
    const finite=Number.isFinite(audio.duration)&&audio.duration>0;
    $("musicElapsed").textContent=musicTime(audio.currentTime);
    $("musicDuration").textContent=musicTime(audio.duration);
    $("musicSeek").disabled=!current||!finite;
    $("musicSeek").value=finite?Math.round(1000*audio.currentTime/audio.duration):0;
    syncLyrics();
  }
  const watchLine=observeMusicLines(doc.defaultView);
  const title=$("musicTitle"),artist=$("musicArtist");
  watchLine(title.parentElement);watchLine(artist.parentElement);
  function displayLine(el,text){
    if(el.textContent===text)return;
    el.textContent=text;
    // Equal-width titles do not trigger ResizeObserver. Restart the existing motion.
    for(const animation of el.getAnimations?.()||[])animation.currentTime=0;
    if(el===artist&&el.parentElement)el.parentElement.hidden=!text;
  }
  let listedTracks=null,listedId=null;
  function renderList(){
    const root=$("musicList");root.hidden=false;
    if(tracks===listedTracks&&listedId===current?.id)return;
    listedTracks=tracks;listedId=current?.id;
    const scrollTop=root.scrollTop;
    for(const line of root.querySelectorAll?.(".music-line")||[])watchLine(line,false);
    root.replaceChildren();
    if(!tracks.length){root.append(node("p","music-status","尚無音樂。"));return;}
    for(const [index,track] of tracks.entries()){
      const b=button("","music-list-item",()=>select(track.id,true));
      const line=node("span","music-line music-track-name");
      line.append(node("span","",musicLabel(track)));
      b.append(node("span","music-track-number",String(index+1)),line);
      watchLine(line);
      if(track.id===current?.id){b.classList.add("active");b.setAttribute("aria-current","true");}
      root.append(b);
    }
    root.scrollTop=scrollTop;
  }
  function render(){
    displayLine(artist,current?.artist||"");
    displayLine(title,current?.title||(loading?"正在載入音樂…":"尚無音樂"));
    const on=playing();player.classList.toggle("is-playing",on);
    $("musicToggle").setAttribute("aria-label",on?"背景音樂播放中，展開播放器":"展開音樂播放器");
    $("musicPlay").setAttribute("aria-label",on?"暫停":"播放");
    for(const id of ["musicPlay","musicPrev","musicNext","musicShuffle","musicRepeat"])$(id).disabled=!tracks.length;
    $("musicShuffle").setAttribute("aria-pressed",String(prefs.shuffle));
    $("musicRepeat").setAttribute("aria-label","重複循環");
    $("musicRepeat").setAttribute("aria-pressed",String(prefs.repeat==="one"));$("musicRepeatOne").hidden=prefs.repeat!=="one";
    $("musicVolume").value=Math.round(prefs.volume*100);$("musicVolumeValue").textContent=Math.round(prefs.volume*100)+"%";
    const text=loadError||playError||(blocked&&desired?"點擊播放，或操作頁面以開始音樂。":"");
    $("musicStatus").hidden=!text;$("musicStatus").textContent=text;
    updateTime();renderList();
  }
  async function attemptPlay(){
    if(!current||!desired||playPending)return;
    const stamp=generation;
    playPending=true;playError="";
    try{
      await audio.play();
      if(stamp===generation){blocked=false;if(!desired)audio.pause();}
    }catch(e){
      if(stamp===generation&&desired){
        blocked=e?.name==="NotAllowedError";
        if(!blocked&&e?.name!=="AbortError")playError="無法播放此曲，請選擇其他音樂。";
      }
    }finally{if(stamp===generation){playPending=false;render();}}
  }
  function select(id,autoplay=desired,{fromHistory=false}={}){
    const track=tracks.find(t=>t.id===id);if(!track)return;
    desired=autoplay;blocked=false;playError="";
    if(current?.id!==id||!sourceReady){
      if(current&&!fromHistory)history.push(current.id);
      generation++;playPending=false;current=track;sourceReady=true;
      audio.src=track.url;audio.loop=prefs.repeat==="one";audio.load();
      if(!played.includes(id))played.push(id);
    }else if(audio.ended)audio.currentTime=0;
    prefs.trackId=id;setPrefs();render();
    if(autoplay)attemptPlay();else audio.pause();
  }
  function advance(direction,automatic=false){
    if(!tracks.length)return;
    const ids=tracks.map(t=>t.id);
    if(prefs.shuffle&&direction<0){
      while(history.length){const id=history.pop();if(ids.includes(id)&&id!==current?.id){select(id,desired,{fromHistory:true});return;}}
    }
    const next=nextMusicTrack(ids,current?.id,{direction,shuffle:prefs.shuffle,played,repeat:prefs.repeat,automatic});
    if(!next){desired=false;render();return;}
    if(prefs.shuffle&&direction>0&&played.includes(next))played=[];
    if(next===current?.id&&automatic)audio.currentTime=0;
    select(next,automatic?true:desired);
  }
  function setTracks(value){
    tracks=Array.isArray(value)?value.filter(t=>t&&typeof t.id==="string"&&typeof t.title==="string"&&t.url==="/api/music/audio/"+t.id).map(t=>({...t,artist:typeof t.artist==="string"?t.artist.trim():"",lyrics:typeof t.lyrics==="string"?t.lyrics:"",translation:typeof t.translation==="string"?t.translation:""})):[];
    if(!tracks.length){
      generation++;playPending=false;current=null;sourceReady=false;audio.pause();audio.removeAttribute("src");audio.load();
    }else{
      const old=tracks.find(t=>t.id===current?.id);
      if(old)current=old;
      else select(tracks.find(t=>t.id===prefs.trackId)?.id||tracks[0].id,desired);
    }
    played=played.filter(id=>tracks.some(t=>t.id===id));history=history.filter(id=>tracks.some(t=>t.id===id));
    render();
  }
  async function refresh(){
    try{const data=await api("/api/music");loading=false;loadError="";setTracks(data.tracks);}
    catch(e){loading=false;loadError="音樂清單載入失敗。";render();throw e;}
  }
  $("musicToggle").addEventListener("click",()=>{syncMode();setPanel(true,true);});
  $("musicCollapse").addEventListener("click",()=>setPanel(false,true));
  // Capture clicks outside the player without stealing the clicked control's focus/action.
  doc.addEventListener("click",event=>{
    if(!managerOpen&&!panel.hidden&&!player.contains(event.target))setPanel(false);
  },true);
  $("musicPlay").addEventListener("click",()=>{
    if(!current)return;
    if(playing()||playPending&&desired){desired=false;blocked=false;audio.pause();render();}
    else{desired=true;attemptPlay();}
  });
  lyricsToggle.addEventListener("click",()=>{prefs.lyricsVisible=!prefs.lyricsVisible;setPrefs();syncLyrics();});
  $("musicPrev").addEventListener("click",()=>advance(-1));
  $("musicNext").addEventListener("click",()=>advance(1));
  $("musicShuffle").addEventListener("click",()=>{prefs.shuffle=!prefs.shuffle;played=current?[current.id]:[];history=[];setPrefs();render();});
  $("musicRepeat").addEventListener("click",()=>{prefs.repeat=MODES[(MODES.indexOf(prefs.repeat)+1)%MODES.length];audio.loop=prefs.repeat==="one";setPrefs();render();});
  $("musicVolume").addEventListener("input",()=>{prefs.volume=Number($("musicVolume").value)/100;audio.volume=prefs.volume;setPrefs();$("musicVolumeValue").textContent=Math.round(prefs.volume*100)+"%";});
  $("musicSeek").addEventListener("input",()=>{if(current&&Number.isFinite(audio.duration)&&audio.duration>0)audio.currentTime=Number($("musicSeek").value)/1000*audio.duration;updateTime();});
  for(const type of ["timeupdate","durationchange","loadedmetadata","seeking","seeked","emptied"])audio.addEventListener(type,updateTime);
  audio.addEventListener("play",render);audio.addEventListener("pause",render);audio.addEventListener("ended",()=>advance(1,true));
  audio.addEventListener("error",()=>{if(current){playError="無法播放此曲，請選擇其他音樂。";render();}});
  // Browsers may decline autoplay until a trusted user gesture. A manual pause is never overridden.
  function gesture(event){
    if(event.isTrusted===false||event.key==="Escape"||event.target?.closest?.("#musicPlay,.music-list-item"))return;
    if(blocked&&desired)attemptPlay();
  }
  doc.addEventListener("pointerup",gesture,true);doc.addEventListener("click",gesture,true);doc.addEventListener("keydown",gesture,true);
  const trackSignature=t=>[t.id,t.title,t.artist||"",t.lyrics||"",t.translation||""];
  const signature=()=>JSON.stringify([draft.map(trackSignature),removed]);
  const syncSaveButton=()=>{$("musicSave").disabled=managerBusy;};
  async function autoTranslate(track){
    if(managerBusy||!managerOpen||!canEdit()||!draft.includes(track))return;
    const original=(track.lyrics||"").trim().replace(/\r\n/g,"\n"),error=validateMusicLyrics(original,"");
    if(!original||error){status(error||"請先匯入原文 LRC 歌詞。",true);return;}
    const saved=JSON.parse(baseline),previous=saved[0].find(row=>row[0]===track.id);
    if(!previous){status("請先完成音樂上傳。",true);return;}
    if(original===previous[3]&&track.translation){
      status("這首歌已有翻譯，不需再次翻譯；手動修改請儲存清單。");return;
    }
    if(track.translation&&original!==previous[3]){
      if(!confirm("原文已變更，是否以新原文重新產生翻譯？已儲存的版本會保留至翻譯成功。"))return;
      track.translation="";
    }
    openLyricEditors.add(track.id);managerBusy=true;drawManager();
    status("正在辨識語言並翻譯 "+track.title+"…");
    try{
      const result=await api("/api/music/lyrics/translate",{method:"POST",body:{id:track.id,lyrics:original,expectedLyrics:previous[3]||"",expectedTranslation:previous[4]||""}});
      if(typeof result?.lyrics!=="string"||typeof result?.translation!=="string")throw Error("翻譯服務回傳資料不正確。");
      track.lyrics=result.lyrics;track.translation=result.translation;
      // The server committed lyrics immediately. Keep unrelated title/order
      // edits in the draft and update the cancellation baseline for lyrics only.
      previous[3]=result.lyrics;previous[4]=result.translation;baseline=JSON.stringify(saved);
      setTracks(tracks.map(t=>t.id===track.id?{...t,lyrics:result.lyrics,translation:result.translation}:t));
      status(result.skipped?"原文已儲存，不需要重複顯示中文翻譯。":result.reused?"已載入並儲存既有翻譯，未再次使用 AI。":"已完成繁體中文翻譯並自動儲存。");
    }catch(e){
      status("原文已保留於編輯草稿。"+e.message+" 可稍後重試或手動儲存。",true);
      if(e.status===401)onUnauthorized?.();
    }finally{managerBusy=false;drawManager();}
  }
  function drawManager(focusGrip=false,focusIndex=-1){
    const root=$("musicManagerRows"),scrollTop=root.scrollTop;root.replaceChildren();
    $("musicTrackCount").textContent=draft.length+" / 50 首";
    $("musicFiles").disabled=managerBusy;
    $("musicCancel").disabled=managerBusy;
    $("musicManagerClose").disabled=managerBusy;
    $("musicUploadLabel").classList.toggle("is-disabled",managerBusy);
    if(!draft.length)root.append(node("p","empty","尚無音樂，請上傳音樂建立播放清單。"));
    for(const [i,track] of draft.entries()){
      const row=node("div","music-manager-row"),num=node("button","music-manager-number music-manager-grip",String(i+1)),fields=node("div","music-track-fields"),actions=node("div","music-manager-actions");
      for(const [key,label] of [["artist","歌手"],["title","歌名"]]){
        const input=node("input","music-track-input");
        input.type="text";input.maxLength=120;input.value=track[key]||"";input.placeholder=label;
        input.setAttribute("aria-label","第 "+(i+1)+" 首"+label);input.disabled=managerBusy;
        input.addEventListener("input",()=>{track[key]=input.value;syncSaveButton();});
        fields.append(input);
      }
      num.type="button";num.disabled=managerBusy;num.setAttribute("aria-label","拖曳第 "+(i+1)+" 首；也可按上下方向鍵移動");
      const move=step=>{const target=i+step;if(!moveMusicTrack(draft,i,target))return;drawManager(true,target);};
      num.addEventListener("keydown",event=>{
        if(event.key!=="ArrowUp"&&event.key!=="ArrowDown")return;
        event.preventDefault();move(event.key==="ArrowUp"?-1:1);
      });
      const up=button("↑","button button-outline",()=>move(-1)),down=button("↓","button button-outline",()=>move(1)),remove=button("移除","button button-outline",()=>{removed.push(track.id);draft.splice(i,1);drawManager();});
      up.setAttribute("aria-label","將第 "+(i+1)+" 首往上移");down.setAttribute("aria-label","將第 "+(i+1)+" 首往下移");remove.setAttribute("aria-label","移除 "+track.title);
      up.disabled=managerBusy||i===0;down.disabled=managerBusy||i===draft.length-1;remove.disabled=managerBusy;
      actions.append(up,down,remove);row.append(num,fields,actions);
      const lyricEditor=node("details","music-lyric-editor"),summary=node("summary","","同步歌詞");
      lyricEditor.open=openLyricEditors.has(track.id);
      lyricEditor.addEventListener("toggle",()=>{if(lyricEditor.open)openLyricEditors.add(track.id);else openLyricEditors.delete(track.id);});
      const lyricGrid=node("div","music-lyric-columns");
      lyricEditor.append(summary,node("p","photo-help","匯入原文 .lrc 後，外語歌詞會由 Cloudflare AI 翻成繁體中文並自動儲存。也可以手動匯入或修改翻譯。"),lyricGrid);
      for(const [key,label] of [["lyrics","原文歌詞（LRC）"],["translation","翻譯歌詞（LRC 或逐行文字）"]]){
        const field=node("label","music-lyric-field",label),input=node("textarea","music-lyric-input");
        input.value=track[key]||"";input.rows=6;input.maxLength=MUSIC_LYRIC_LIMIT;input.disabled=managerBusy;
        input.setAttribute("aria-label","第 "+(i+1)+" 首"+label);
        input.placeholder=key==="lyrics"?"[00:12.50] 歌詞":"[00:12.50] 翻譯";
        input.addEventListener("input",()=>{track[key]=input.value;syncSaveButton();});
        const importRow=node("div","music-lyric-import"),upload=node("input",""),importButton=button("匯入 .lrc","button button-outline",()=>upload.click());
        upload.type="file";upload.accept=".lrc,text/plain";upload.hidden=true;upload.disabled=managerBusy;
        importButton.disabled=managerBusy;importButton.setAttribute("aria-label","匯入第 "+(i+1)+" 首"+label+"的 LRC 檔");
        upload.addEventListener("change",async()=>{
          const file=upload.files?.[0];upload.value="";
          if(!file||managerBusy||!managerOpen)return;
          try{
            const text=await readMusicLrcFile(file);
            if(!managerOpen||!draft.includes(track)||managerBusy)return;
            if(key==="lyrics"){
              const changed=(track.lyrics||"").trim()!==text.trim();
              if(changed&&track.translation){
                if(!confirm("更換原文歌詞並重新翻譯？已儲存的翻譯會保留到新翻譯成功。"))return;
                track.translation="";
              }
              track.lyrics=text;input.value=text;syncSaveButton();
              await autoTranslate(track);
            }else{
              track[key]=text;input.value=text;syncSaveButton();
              status("已匯入 "+file.name+"，儲存清單後套用。");
            }
          }catch(error){status(error.message,true);}
        });
        importRow.append(importButton,upload);
        if(key==="lyrics"){
          const translateButton=button("自動翻譯","button button-gold",()=>autoTranslate(track));
          translateButton.disabled=managerBusy;translateButton.setAttribute("aria-label","自動翻譯第 "+(i+1)+" 首歌詞並儲存");
          importRow.append(translateButton);
        }
        const column=node("div","music-lyric-column");
        field.append(input);column.append(field,importRow);lyricGrid.append(column);
      }
      row.append(lyricEditor);root.append(row);
    }
    root.scrollTop=scrollTop;
    if(focusGrip)root.children[focusIndex]?.querySelector?.(".music-manager-grip")?.focus({preventScroll:true});
    syncSaveButton();
  }
  installMusicOrderDrag($("musicManagerRows"),manager,doc.defaultView,(from,to)=>{
    if(!managerBusy)moveMusicTrack(draft,from,to);
    drawManager();
  },()=>drawManager());
  async function showManager(){
    if(!canEdit()||managerOpen||managerBusy||managerClosing)return;
    openLyricEditors.clear();managerOpen=true;
    $("musicManage").setAttribute("aria-expanded","true");
    render();draft=tracks.map(t=>({...t}));removed=[];baseline=signature();status("正在載入清單…");managerBusy=true;drawManager();
    $("musicManagerRows").scrollTop=0;openManagerDialog(manager);
    manager.focus({preventScroll:true});
    try{await refresh();draft=tracks.map(t=>({...t}));removed=[];baseline=signature();status();}
    catch(e){status(e.message,true);}
    finally{managerBusy=false;drawManager();}
  }
  function closeManager(focus=true){
    if(!managerOpen||managerClosing)return;
    managerClosing=true;
    Promise.resolve(closeManagerDialog(manager)).finally(()=>{
      managerOpen=false;managerClosing=false;
      $("musicManage").setAttribute("aria-expanded","false");
      render();fitPlayer();
      if(focus&&!panel.hidden&&canEdit())$("musicManage").focus({preventScroll:true});
    });
  }
  function requestClose(){
    if(!managerOpen||managerBusy||managerClosing)return false;
    if(signature()!==baseline&&!confirm("播放清單尚未儲存，確定取消修改？已上傳的音樂及自動儲存的歌詞仍會保留。"))return false;
    closeManager();return true;
  }
  async function putChunk(id,part,blob){
    const response=await fetch("/api/music/uploads/"+id+"/"+part,{method:"PUT",body:blob,credentials:"same-origin",headers:{"Content-Type":"application/octet-stream","X-Archive-Client":"1"}});
    if(!response.ok){let message="音樂分段上傳失敗。";try{message=(await response.json()).error||message;}catch{}const e=Error(message);e.status=response.status;throw e;}
  }
  async function uploadFiles(files){
    if(managerBusy||!canEdit()||!files.length)return;
    managerBusy=true;drawManager();let uploaded=0;const errors=[];
    for(const file of files){
      let uploadId="";
      try{
        const format=formatOf(file);
        if(!supported.includes(format)||file.size<12||file.size>20*1024*1024)throw Error("支援 MP3、M4A、WAV、OGG，每首最多 20 MB。");
        status("準備上傳 "+file.name+"…");
        const start=await api("/api/music/uploads",{method:"POST",body:{title:fileTitle(file),format,size:file.size}});
        uploadId=start.id;const chunkBytes=start.chunkBytes;
        if(!Number.isInteger(chunkBytes)||chunkBytes<=0)throw Error("上傳設定不正確。");
        for(let offset=0,part=0;offset<file.size;offset+=chunkBytes,part++){
          await putChunk(uploadId,part,file.slice(offset,offset+chunkBytes));
          status("上傳 "+file.name+" · "+Math.round(Math.min(file.size,offset+chunkBytes)/file.size*100)+"%");
        }
        const result=await api("/api/music/uploads/"+uploadId+"/complete",{method:"POST"});
        uploadId="";uploaded++;
        // Uploaded tracks are committed immediately; keep any unsaved edits as a separate draft.
        const original=JSON.parse(baseline);original[0].push(trackSignature(result.track));baseline=JSON.stringify(original);
        draft.push({...result.track});setTracks([...tracks,result.track]);
      }catch(e){
        if(uploadId)try{await api("/api/music/uploads/"+uploadId,{method:"DELETE"});}catch{}
        errors.push(file.name+"："+e.message);
        if(e.status===401){onUnauthorized?.();break;}
      }
    }
    managerBusy=false;drawManager();
    status([uploaded?"已上傳 "+uploaded+" 首音樂。":"",...errors].filter(Boolean).join("\n"),errors.length>0);
  }
  $("musicManage").addEventListener("click",showManager);
  $("musicCancel").addEventListener("click",requestClose);
  $("musicFiles").addEventListener("change",event=>{const files=[...event.target.files];event.target.value="";uploadFiles(files);});
  $("musicSave").addEventListener("click",async()=>{
    if(managerBusy||!canEdit()||!managerOpen)return;
    if(signature()===baseline){closeManager();return;}
    if(draft.some(t=>!t.title.trim())){status("曲名不得空白。",true);return;}
    for(const track of draft){
      const error=validateMusicLyrics(track.lyrics,track.translation);
      if(error){status(track.title+"："+error,true);return;}
    }
    if(removed.length&&!confirm("確定移除 "+removed.length+" 首音樂？儲存後將從播放清單及雲端刪除。"))return;
    managerBusy=true;drawManager();status("正在儲存播放清單…");
    try{
      const saved=draft.map(t=>({...t,title:t.title.trim(),artist:(t.artist||"").trim(),lyrics:(t.lyrics||"").trim(),translation:(t.translation||"").trim()}));
      const previousLyrics=new Map(JSON.parse(baseline)[0].map(row=>[row[0],row]));
      const payload=saved.map(({id,title,artist,lyrics,translation})=>{
        const old=previousLyrics.get(id);
        return !old||lyrics!==old[3]||translation!==old[4]?{id,title,artist,lyrics,translation}:{id,title,artist};
      });
      await api("/api/music/playlist",{method:"POST",body:{tracks:payload,removed}});
      setTracks(saved);
      draft=tracks.map(t=>({...t}));removed=[];baseline=signature();closeManager();
    }catch(e){status(e.message,true);if(e.status===401)onUnauthorized?.();}
    finally{managerBusy=false;drawManager();}
  });
  function syncMode(){
    $("musicManageEntry").hidden=!canEdit();
    if(!canEdit()&&managerOpen)closeManager(false);
  }
  function cancelPanel(){
    if(managerOpen||panel.hidden||(!player.closest("dialog")&&!player.contains(doc.activeElement)))return false;
    setPanel(false,true);
    return true;
  }
  syncMode();render();refresh().catch(()=>{});
  return {syncMode,requestClose,cancelPanel,hostIn};
}

