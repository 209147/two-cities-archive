import {preparePhotoUpload,makeOriginalDraft,releaseOriginalDraft} from "./original-photos.js?v=20261231-stable-dialog";
import {enhanceSelect} from "./select-menu.js?v=20261228-picker-scroll";
import {cityMapArt,cityMapMarker,OVERVIEW_MAP_ART} from "./city-map-art.js?v=20261229-map-art-fit";
import {closeDialog} from "./modal-scroll.js?v=20261231-stable-dialog";
import {openEditorAtTop} from "./editor-position.js?v=20261231-stable-dialog";
export const OVERVIEW_MAP_KEY="__world_overview__";
export const overviewMarkerKey=(city,name)=>JSON.stringify([city,name]);
const builtinArtwork=city=>city===OVERVIEW_MAP_KEY?OVERVIEW_MAP_ART:cityMapArt(city);
export function defaultCityMarkers(city){
  const art=builtinArtwork(city);
  if(city===OVERVIEW_MAP_KEY)return Object.entries(art.cityPlaques).flatMap(([name,plaques])=>Object.keys(plaques).map(region=>{const m=cityMapMarker(art,region,name);return {name:overviewMarkerKey(name,region),x:m.left,y:m.top};}));
  return art?Object.keys(art.plaques).map(name=>{const m=cityMapMarker(art,name);return {name,x:m.left,y:m.top};}):[];
}
// Keep the pre-redraw upload untouched in storage, but use the new crop and matched markers.
export function isLegacyCityArtwork(city,override){return city==="檳州市"&&override?.revision==="e02f313d-40f9-4929-b7ba-8a483fba0e6c";}
export function resolveCityArtwork(city,override){
  const builtin=builtinArtwork(city);
  if(isLegacyCityArtwork(city,override))return builtin;
  if(override?.src)return {src:override.src,width:override.width,height:override.height,markers:override.markers,uploaded:true};
  if(!builtin)return null;
  return override?{...builtin,markers:override.markers}:builtin;
}
export function artworkMarker(art,name,city){
  if(!art)return null;
  if(!Array.isArray(art.markers))return cityMapMarker(art,name,city);
  const key=city?overviewMarkerKey(city,name):name;
  const point=art.markers.find(p=>p.name===key);
  if(!point)return null;
  const original=art.uploaded?null:cityMapMarker(art,name,city);
  const unchanged=original&&Math.abs(original.left-point.x)<.001&&Math.abs(original.top-point.y)<.001;
  return {left:point.x,top:point.y,width:unchanged?original.width:12,height:unchanged?original.height:5,custom:!unchanged||!!original?.custom||!!art.unlabelled};
}
export function mapPoint(rect,x,y){
  const pct=(p,start,extent)=>Math.round(Math.max(0,Math.min(100,(p-start)/extent*100))*10000)/10000;
  if(rect.width<=0||rect.height<=0)return null;
  return {x:pct(x,rect.left,rect.width),y:pct(y,rect.top,rect.height)};
}
async function prepareMapImage(file){
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>30_000_000)throw Error("請選擇 30 MB 以下的 JPG、PNG 或 WebP。");
  const url=URL.createObjectURL(file),img=new Image();
  try{
    await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error("無法讀取地圖圖片。"));img.src=url;});
    let max=3000,quality=.93;
    for(let attempt=0;attempt<12;attempt++){
      const ratio=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
      const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const encoded=canvas.toDataURL("image/webp",quality);
      if(encoded.startsWith("data:image/webp;base64,")&&encoded.length<1_440_000)return {mime:"image/webp",data:encoded.split(",")[1],width:canvas.width,height:canvas.height};
      if(quality>.72)quality-=.07;else{max=Math.floor(max*.8);quality=.86;}
    }
    throw Error("地圖仍太大，請使用較小的圖片。");
  }finally{URL.revokeObjectURL(url);}
}
export function initMapArtEditor({api,canEdit,status,onSaved}){
  const $=id=>document.getElementById(id),dialog=$("mapArtEditor"),file=$("mapArtFile"),select=$("mapArtRegion"),stage=$("mapArtStage"),img=$("mapArtPreview"),layer=$("mapArtMarkers"),message=$("mapArtStatus");
  const regionMenu=enhanceSelect(select);
  let city="",regions=[],regionLabels=new Map(),markerLabels=new Map(),existing=null,markers=[],draftImage=undefined,source=null,baseline="",busy=false,drag=null,reset=false;
  const signature=()=>JSON.stringify([draftImage===undefined?"keep":draftImage===null?"reset":draftImage.previewUrl,markers,reset]);
  const say=text=>{message.textContent=text;};
  const exists=name=>markers.some(m=>m.name===name);
  const selected=()=>select.value;
  function setMarker(name,point){
    if(!name||!point||!regions.includes(name))return;
    const old=markers.find(m=>m.name===name);
    if(old)Object.assign(old,point);else markers.push({name,...point});
  }
  function updateOptions(){
    const old=selected();
    select.replaceChildren();
    for(const name of regions){const o=document.createElement("option");o.value=name;o.textContent=(regionLabels.get(name)||name)+(exists(name)?" · 已標記":" · 未標記");select.append(o);}
    if(!regions.length){const placeholder=document.createElement("option");placeholder.textContent="尚無行政區";placeholder.value="";select.append(placeholder);}
    if(regions.includes(old))select.value=old;
    $("mapArtRemoveMarker").disabled=busy||!exists(selected());
    $("mapArtMarkerCount").textContent=markers.filter(m=>regions.includes(m.name)).length+" / "+regions.length+" 個行政區已標記";
    select.disabled=busy||!regions.length;regionMenu.sync();
  }
  function drawMarkers(){
    layer.replaceChildren();
    for(const point of markers){
      if(!regions.includes(point.name))continue;
      const b=document.createElement("button");b.type="button";b.className="map-editor-marker"+(selected()===point.name?" is-selected":"");b.textContent=markerLabels.get(point.name)||point.name;b.style.left=point.x+"%";b.style.top=point.y+"%";b.dataset.name=point.name;
      b.setAttribute("aria-label","移動 "+(regionLabels.get(point.name)||point.name)+" 標記");
      b.addEventListener("pointerdown",e=>{
        if(busy||e.button!==0)return;e.preventDefault();e.stopPropagation();select.value=point.name;drag={id:e.pointerId,name:point.name,button:b};b.setPointerCapture(e.pointerId);
        for(const el of layer.children)el.classList.toggle("is-selected",el===b);
        updateOptions();
      });
      b.addEventListener("pointermove",e=>{
        if(!drag||e.pointerId!==drag.id)return;
        const pos=mapPoint(stage.getBoundingClientRect(),e.clientX,e.clientY);setMarker(drag.name,pos);if(pos){b.style.left=pos.x+"%";b.style.top=pos.y+"%";}
      });
      const finish=e=>{if(drag?.id===e.pointerId){drag=null;updateOptions();drawMarkers();}};
      b.addEventListener("pointerup",finish);b.addEventListener("pointercancel",finish);b.addEventListener("lostpointercapture",finish);
      b.addEventListener("click",e=>e.stopPropagation());
      b.addEventListener("keydown",e=>{
        const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!d||busy)return;e.preventDefault();
        setMarker(point.name,{x:Math.max(0,Math.min(100,point.x+d[0])),y:Math.max(0,Math.min(100,point.y+d[1]))});
        b.style.left=point.x+"%";b.style.top=point.y+"%";select.value=point.name;updateOptions();
      });
      layer.append(b);
    }
  }
  function redraw(){
    stage.hidden=!source;$("mapArtEmpty").hidden=!!source;
    $("mapArtReset").hidden=!!builtinArtwork(city)||(!source&&!existing);
    if(source){if(img.getAttribute("src")!==source)img.src=source;}
    else img.removeAttribute("src");
    updateOptions();drawMarkers();$("mapArtSave").disabled=busy||(!source&&!reset);
  }
  function setBusy(v){busy=v;file.disabled=v;$("mapArtReset").disabled=v;redraw();}
  function open(name,places,override){
    if(!canEdit()||busy)return;
    city=name;
    const overview=city===OVERVIEW_MAP_KEY;
    const districts=places.filter(p=>overview?!!p.city:p.city===city);
    const key=p=>overview?overviewMarkerKey(p.city,p.name):p.name;
    regions=districts.map(key);
    regionLabels=new Map(districts.map(p=>[key(p),overview?p.city+"・"+p.name:p.name]));
    markerLabels=new Map(districts.map(p=>[key(p),p.name]));
    stage.classList.toggle("map-editor-overview",overview);
    existing=override||null;draftImage=undefined;reset=false;drag=null;
    const legacy=isLegacyCityArtwork(city,existing),art=resolveCityArtwork(city,existing);source=art?.src||null;markers=((legacy?null:existing?.markers)??defaultCityMarkers(city)).filter(m=>regions.includes(m.name)).map(m=>({...m}));
    if(legacy){draftImage=null;reset=true;}
    $("mapArtTitle").textContent=(overview?"全地圖":city)+" · 地圖編輯";
    file.value="";say("");baseline=signature();redraw();openEditorAtTop(dialog);
  }
  function mayClose(){return !busy&&(signature()===baseline||confirm("地圖與標記尚未儲存，確定取消？"));}
  select.addEventListener("change",()=>{updateOptions();drawMarkers();});
  stage.addEventListener("click",e=>{
    if(busy||!source||!selected()||e.target.closest(".map-editor-marker"))return;
    setMarker(selected(),mapPoint(stage.getBoundingClientRect(),e.clientX,e.clientY));updateOptions();drawMarkers();
  });
  $("mapArtRemoveMarker").addEventListener("click",()=>{if(busy)return;markers=markers.filter(m=>m.name!==selected());updateOptions();drawMarkers();});
  file.addEventListener("change",async()=>{
    const picked=file.files[0];file.value="";if(!picked||busy)return;
    if(markers.length&&!confirm("更換圖片後需要重新標記行政區，確定更換？"))return;
    setBusy(true);say("正在處理地圖圖片…");
    try{const next=makeOriginalDraft(picked);releaseOriginalDraft(draftImage);draftImage=next;source=draftImage.previewUrl;markers=[];reset=false;say("圖片已準備完成，請設定標記後儲存。");}
    catch(e){say(e.message);}finally{setBusy(false);}
  });
  $("mapArtReset").addEventListener("click",()=>{
    if(busy||builtinArtwork(city)||!confirm("確定移除地圖與標記？城市與行政區介紹不會刪除。"))return;
    releaseOriginalDraft(draftImage);draftImage=null;reset=true;source=builtinArtwork(city)?.src||null;markers=defaultCityMarkers(city).filter(p=>regions.includes(p.name));redraw();say("請按儲存套用變更。");
  });
  $("mapArtForm").addEventListener("submit",async e=>{
    e.preventDefault();if(busy||!canEdit()||(!source&&!reset))return;
    setBusy(true);say("正在儲存地圖…");
    try{
      const revision=existing?.revision||null,defaults=defaultCityMarkers(city).filter(p=>regions.includes(p.name));
      if(reset&&JSON.stringify(markers)===JSON.stringify(defaults)){
        await api("/api/map-art",{method:"DELETE",body:{city,revision}});onSaved(city,null);
      }else{
        const body={city,revision,markers};if(draftImage!==undefined)body.image=draftImage?await preparePhotoUpload(api,draftImage,async()=>draftImage.derivative??=await prepareMapImage(draftImage.originalFile),say):null;
        say("正在確認儲存地圖…");const result=await api("/api/map-art",{method:"POST",body});onSaved(city,result.map);
      }
      await closeDialog(dialog);status(city===OVERVIEW_MAP_KEY?"全地圖及標記已儲存。":"城市地圖及標記已儲存。");
    }catch(e){say(e.message);}finally{setBusy(false);}
  });
  dialog.addEventListener("close",()=>{if(!dialog.open){releaseOriginalDraft(draftImage);draftImage=undefined;source=null;markers=[];drag=null;img.removeAttribute("src");layer.replaceChildren();}});
  return {open,mayClose};
}
