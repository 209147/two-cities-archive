import {preparePhotoUpload,stagePhotoBatch,releaseOriginalDraft,makeOriginalDraft,draftPhotoSource,displayPhoto,showFullPhoto,clearFullPhoto} from "./original-photos.js?v=20261231-photo-quality";
import {characterFieldGroups,characterMemberships} from "./character-affiliations.js?v=20261230-affiliations";
import {sceneDisplayGroups,sceneBranchOptions,MAIN_SCENE_BRANCH,COMMON_SCENE_BRANCH,inferScenePhotoBranch} from "./scene-branches.js?v=20270101-linked-scenes";
import {mountEditorTextTabs,mountDisplayTextTabs,mountProfileColumns,restoreProfileSummary,ARCHIVE_TEXT_TABS} from "./editor-tabs.js?v=20270101-modal-125";
import {attachSuggestedInput,locationSuggestions,appendMultiValue,normalizeLocationChoices} from "./suggestion-input.js?v=20270101-modal-125";
import {createGroupTransition} from "./group-transition.js?v=20261228-directory-groups";
import {industryBranches,industryBranchSearch,createIndustryBranchEditor} from "./industry-branches.js?v=20270101-modal-125";
import {bindTextDraft,draftKey} from "./text-drafts.js?v=20270101-draft-reset";
import {initScenes,sceneLocation,readScenePhotoFiles,renderScenePhotoDrafts} from "./scenes.js?v=20270101-modal-125";
import {showArchiveField} from "./archive-display.js?v=20261227-refined-archive";
import {initMapPlaces,placeKey,appendMapBusinessRelations,mapCityOptions,mapBusinessRelations,orderedRegionPlaces,regionDirectoryOrder} from "./map-places.js?v=20270101-modal-125";
import {openEditorAtTop} from "./editor-position.js?v=20270101-modal-125";
import {archiveModalScroll,closeDialog} from "./modal-scroll.js?v=20270101-modal-125";
import {compareNames} from "./format.js";
import {decodeMentions,findMentions,encodeMentions} from "./mentions.js?v=20261229-leader-name-auto";
import {resolveIndustryOwner,industryOwnerOptions} from "./industry-ownership.js?v=20261229-industry-ownership";

import {initCGGallery} from "./cg-gallery.js?v=20270101-modal-125";
import {createOrderDragScroll,attachOrderTouchHandle} from "./order-drag-scroll.js?v=20270101-touch-order";

const PAGE_NAMES={cg:"CG大賞",characters:"人物圖鑑",factions:"勢力圖鑑",industries:"產業圖鑑",scenes:"場景圖鑑",events:"事件紀錄",map:"地圖圖鑑"};
const ITEM_NAMES={cg:"CG",factions:"勢力",industries:"產業",scenes:"場景",events:"事件"};
const FACTION_FIELDS=[
  ["name","勢力名稱",120,"text",true],["type","勢力類型",120,"text"],
  ["leader","現任首領",240,"textarea"],["established","成立時間",160,"text"],["base","活動範圍",240,"text"],
  ["intro","勢力介紹",16000,"textarea"],["history","勢力經歷",16000,"textarea"],
  ["structure","勢力架構",12000,"textarea"],
  ["outposts","勢力據點",12000,"textarea"]
];
const INDUSTRY_FIELDS=[
  ["name","產業／品牌名稱",120,"text",true],["type","產業類型",120,"text"],
  ["owner","所屬集團／勢力",240,"text"],["location","所在地",400,"text"],
  ["intro","詳細介紹",24000,"textarea"],["branchIntro","據點內容",24000,"textarea"]
];
const EVENT_FIELDS=[
  ["title","事件名稱",240,"text",true],["time","發生時間",240,"text",true],
  ["location","地點",400,"textarea"],
  ["people","涉及人物",8000,"textarea"],["relatedEvents","關聯事件",8000,"textarea"],
  ["background","事件背景",24000,"textarea"],["details","詳細內容",24000,"textarea"],["otherRelated","其他相關",16000,"textarea"]
];
function eventTime(entry){
  const value=entry.time||"";
  const m=value.match(/^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})(?:日)?(?:[T\s]+(\d{1,2}):(\d{2}))?\s*$/);
  if(!m)return null;
  const year=Number(m[1]),month=Number(m[2]),day=Number(m[3]),hour=Number(m[4]||0),minute=Number(m[5]||0);
  if(month<1||month>12||day<1||day>31||hour>23||minute>59)return null;
  return (((year*100+month)*100+day)*100+hour)*100+minute;
}
export function compareEvents(a,b,order="asc"){
  const t1=eventTime(a),t2=eventTime(b);
  if(t1===null&&t2!==null)return 1;
  if(t2===null&&t1!==null)return -1;
  const result=t1!==null?t1-t2:compareNames(a.time,b.time);
  return (order==="desc"?-1:1)*result||String(a.created_at||"").localeCompare(String(b.created_at||""));
}
export function orderCharacters(entries){
  const rank=f=>Number.isInteger(f.directoryOrder)&&f.directoryOrder>=0?f.directoryOrder:Infinity;
  return [...entries].sort((a,b)=>(rank(a)-rank(b))||compareNames(a.name,b.name));
}
export function orderArchiveEntries(kind,entries){
  const rank=e=>Number.isInteger(e.directoryOrder)&&e.directoryOrder>=0?e.directoryOrder:Infinity;
  const fallback=kind==="events"?compareEvents:(a,b)=>compareNames(a.name,b.name);
  return [...entries].sort((a,b)=>(rank(a)-rank(b))||fallback(a,b));
}
export const orderFactions=orderCharacters;
const categoryValue=value=>String(value||"").trim();
export function factionCategoryOptions(entries){
  const types=[...new Set(entries.map(e=>categoryValue(e.type)))];
  return [{value:"",label:"不分區"},...types.filter(Boolean).sort(compareNames).map(type=>({value:"type:"+type,label:type})),...(types.includes("")?[{value:"type:",label:"未設定類型"}]:[])];
}
const CHARACTER_CATEGORIES=[["city","城市"],["family","家族"],["faction","勢力"]];
export function characterCategoryOptions(entries){
  const options=[{value:"",label:"不分區"}];
  for(const [field,group] of CHARACTER_CATEGORIES){
    const values=[...new Set(entries.flatMap(e=>characterFieldGroups(e,field)))];
    for(const value of values.filter(Boolean).sort(compareNames))options.push({value:field+":"+value,label:value,group});
    if(values.includes(""))options.push({value:field+":",label:"未設定"+group,group});
  }
  return options;
}
export function filterCharacterCategory(entries,selection){
  const colon=selection.indexOf(":"),field=selection.slice(0,colon),value=selection.slice(colon+1);
  const category=CHARACTER_CATEGORIES.find(([key])=>key===field);
  if(colon<0||!category)return {name:"全部人物",entries};
  return {name:value||"未設定"+category[1],entries:entries.filter(c=>characterFieldGroups(c,field).includes(value))};
}
export const isPersonaPhoto=photo=>photo?.mime==="image/gif"||photo?.persona===true;
export const characterPortraitPhotos=record=>(record.photos||[]).filter(photo=>!isPersonaPhoto(photo));
export const characterPersonaPhotos=record=>(record.photos||[]).filter(isPersonaPhoto);
export const characterPersonaPhoto=record=>characterPersonaPhotos(record)[0];
const orderRank=value=>Number.isInteger(value)&&value>=0?value:Infinity;
export function orderCharactersByDimension(entries,dimension){
  if(dimension==="all")return orderCharacters(entries);
  if(dimension==="persona")return orderCharacters(entries.filter(characterPersonaPhoto));
  const rank=entry=>orderRank(entry.groupOrders===undefined?entry.directoryOrder:entry.groupOrders[dimension]);
  return [...entries].sort((a,b)=>rank(a)-rank(b)||compareNames(a.name,b.name));
}
export function characterDirectoryGroups(entries,dimension,orders={}){
  const sorted=orderCharactersByDimension(entries,dimension);
  if(dimension==="persona")return [{key:"",name:"人素",entries:sorted}];
  if(!["city","family","faction"].includes(dimension))return [{key:"",name:"全部人物",entries:sorted}];
  const groups=new Map(),catalog=new Map((orders[dimension]||[]).map((name,i)=>[name,i]));
  const last={city:"海外",family:"無家族",faction:"中立"}[dimension];
  for(const person of sorted){
    for(const key of characterFieldGroups(person,dimension)){
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(person);
    }
  }
  const rank=key=>!key?Infinity:key===last?1e9:catalog.get(key)??1e8;
  return [...groups].sort(([a],[b])=>rank(a)-rank(b)||compareNames(a,b)).map(([key,entries])=>({key,name:key||"未分類",entries}));
}
export function industryCityGroups(entries,places){
  const sorted=orderArchiveEntries("industries",entries),matched=new Set(),groups=[];
  const cities=[...mapCityOptions(places).filter(p=>p.name!=="海外"),{name:"海外",city:""}];
  for(const city of cities){
    const records=mapBusinessRelations(city,places,{industries:sorted}).industries;
    if(records.length){groups.push({name:city.name,entries:records});records.forEach(record=>matched.add(record));}
  }
  const unmatched=sorted.filter(record=>!matched.has(record));
  if(unmatched.length)groups.push({name:"未分類",entries:unmatched});
  return groups;
}
// Geographic sections follow the map's city and district order; one brand may appear in several districts.
export function industryRegionGroups(entries,places){
  const groups=new Map(),matched=new Set();
  const keyFor=(city,district)=>JSON.stringify([city,district]);
  function add(city,district,name,record){
    const key=keyFor(city,district);
    if(!groups.has(key))groups.set(key,{key,name,entries:new Set()});
    groups.get(key).entries.add(record);matched.add(record);
  }
  const orderedPlaces=orderedRegionPlaces(places);
  for(const record of entries){
    const locations=[record.location,...industryBranches(record).map(branch=>branch.location)].flatMap(value=>String(value||"").split(/[、，,；;。\r\n]+/)).filter(Boolean);
    for(const location of locations){
      const data={industries:[{location}]};
      for(const {city,districts} of orderedPlaces){
        if(!mapBusinessRelations(city,places,data).industries.length)continue;
        const regions=districts.filter(d=>mapBusinessRelations(d,places,data).industries.length);
        if(regions.length)regions.forEach(region=>add(city.name,region.name,city.name+"・"+region.name,record));
        else add(city.name,"",city.name==="海外"?"海外":city.name+"・未指定地區",record);
      }
    }
  }
  for(const record of entries)if(!matched.has(record))add("","", "未分類",record);
  const keys=orderedPlaces.flatMap(({city,districts})=>[...districts.map(d=>keyFor(city.name,d.name)),keyFor(city.name,"")]);keys.push(keyFor("",""));
  const baseline=entry=>orderRank(entry.regionBaseline===undefined?entry.directoryOrder:entry.regionBaseline);
  return keys.filter(key=>groups.has(key)).map(key=>{
    const group=groups.get(key),rank=entry=>orderRank(entry.regionOrders?.[key]);
    return {...group,entries:[...group.entries].sort((a,b)=>rank(a)-rank(b)||baseline(a)-baseline(b)||compareNames(a.name,b.name))};
  });
}
export function industryCategoryOptions(entries,format=value=>value){
  const options=[{value:"owner",label:"依集團／勢力"},{value:"location",label:"依所在地"},{value:"",label:"不分區"}];
  for(const [field,group] of [["owner","所屬集團／勢力"],["location","所在地"]]){
    const values=[...new Set(entries.map(e=>categoryValue(format(e[field]||""))))];
    for(const value of values.filter(Boolean).sort(compareNames))options.push({value:field+":"+value,label:value,group});
    if(values.includes(""))options.push({value:field+":",label:"未設定"+group,group});
  }
  return options;
}
export function moveOrderItem(items,from,to){
  if(!Number.isInteger(from)||!Number.isInteger(to)||from===to||from<0||to<0||from>=items.length||to>=items.length)return items;
  const next=[...items];next.splice(to,0,next.splice(from,1)[0]);return next;
}
// Reorder only the matching group's slots; other groups retain their exact positions.
export function moveGroupedOrderItem(items,from,to,groupOf){
  if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=items.length||to>=items.length||from===to)return items;
  const group=groupOf(items[from]);
  if(groupOf(items[to])!==group)return items;
  const slots=items.map((item,i)=>groupOf(item)===group?i:-1).filter(i=>i>=0);
  const moved=moveOrderItem(slots.map(i=>items[i]),slots.indexOf(from),slots.indexOf(to));
  const next=[...items];slots.forEach((slot,i)=>{next[slot]=moved[i];});return next;
}
export function factionFamilyGroups(entries){
  const sorted=orderArchiveEntries("factions",entries),groups=[{name:"勢力",entries:[]},{name:"世家",entries:[]}];
  for(const record of sorted){
    const type=String(record.type||"").trim(),name=String(record.name||"").trim();
    const family=/世家|家族|世族/.test(type)||(!type&&/家$/.test(name));
    groups[family?1:0].entries.push(record);
  }
  return groups;
}
// Regional faction groups are city-level only. A shared faction appears once in each city.
export function factionRegionGroups(entries,places,format=value=>value){
  const cities=[...mapCityOptions(places),{name:"海外",city:""}],matched=new Set(),groups=[];
  const baseline=entry=>orderRank(entry.regionBaseline===undefined?entry.directoryOrder:entry.regionBaseline);
  const sorted=(records,key)=>[...records].sort((a,b)=>orderRank(a.regionOrders?.[key])-orderRank(b.regionOrders?.[key])||baseline(a)-baseline(b)||compareNames(a.name,b.name));
  for(const city of cities){
    const key=JSON.stringify([city.name,""]);
    const records=entries.filter(entry=>{
      const base=format(entry.base||"");
      return (base.includes("雙城")&&["京川市","臨港市"].includes(city.name))||
        mapBusinessRelations(city,places,{factions:[{base}]}).factions.length>0;
    });
    if(records.length){groups.push({key,name:city.name,entries:sorted(records,key)});records.forEach(record=>matched.add(record));}
  }
  const unmatched=entries.filter(entry=>!matched.has(entry));
  if(unmatched.length){const key=JSON.stringify(["",""]);groups.push({key,name:"未分類",entries:sorted(unmatched,key)});}
  return groups;
}
export function archiveCategoryGroups(kind,entries,selection,format=value=>value){
  const sorted=orderArchiveEntries(kind,entries);
  if(kind==="factions"){
    if(!selection.startsWith("type:"))return [{name:"全部勢力",entries:sorted}];
    const type=selection.slice(5);
    return [{name:type||"未設定類型",entries:sorted.filter(e=>categoryValue(e.type)===type)}];
  }
  if(kind==="industries"&&/^(owner|location):/.test(selection)){
    const colon=selection.indexOf(":"),field=selection.slice(0,colon),value=selection.slice(colon+1);
    return [{name:value||("未設定"+(field==="owner"?"所屬集團／勢力":"所在地")),entries:sorted.filter(entry=>categoryValue(format(entry[field]||""))===value)}];
  }
  if(kind!=="industries"||!["owner","location"].includes(selection))return [{name:"全部產業",entries:sorted}];
  const groups=new Map();
  for(const entry of sorted){
    const key=categoryValue(format(entry[selection]||""));
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(entry);
  }
  const manualOrder=sorted.some(e=>Number.isInteger(e.directoryOrder)&&e.directoryOrder>=0);
  return [...groups].sort(([a,aEntries],[b,bEntries])=>aEntries.length-bEntries.length||(a===b?0:!a?1:!b?-1:manualOrder?0:compareNames(a,b))).map(([name,entries])=>({name:name||"未分類",entries}));
}
export function orderMembers(record,characters){
  const order=new Map((Array.isArray(record.memberOrder)?record.memberOrder:[]).map((id,i)=>[id,i]));
  const rank=c=>order.get(c.id)??Infinity;
  return characters.filter(c=>characterMemberships(c).includes(record.name.trim())).sort((a,b)=>(rank(a)-rank(b))||compareNames(a.name,b.name));
}
export function findNamedEntry(entries,name,key="name"){
  const value=String(name||"").trim();
  const matches=value?entries.filter(e=>e[key]?.trim()===value):[];
  return matches.length===1?matches[0]:undefined;
}
// Keep these exports compatible with existing consumers and tests.
export {resolveIndustryFaction,industrySceneAffiliation} from "./industry-ownership.js?v=20261229-industry-ownership";
export function autoLeaderMentions(value,characters){
  return String(value||"").split(/([、，,；;\r\n])/).map(part=>{
    const person=findNamedEntry(characters,part);
    if(!person)return part;
    const leading=part.match(/^\s*/)[0],trailing=part.match(/\s*$/)[0];
    const encoded=encodeMentions("#"+person.name,characters);
    return encoded.startsWith("#[")?leading+encoded+trailing:part;
  }).join("");
}
// Match explicit involvement, not incidental mentions in event descriptions.
export function eventsForCharacter(events,character,characters,targets=characters){
  return orderArchiveEntries("events",events.filter(event=>{
    const decoded=decodeMentions(event.people||"",targets);
    const refs=findMentions(decoded.text,targets,decoded.refs);
    if(refs.some(ref=>(!ref.kind||ref.kind==="character")&&ref.id===character.id))return true;
    // Remove pinned/tagged names before matching unmarked, delimited names.
    let plain=decoded.text;
    for(const ref of [...refs].reverse())plain=plain.slice(0,ref.start)+" "+plain.slice(ref.end);
    return plain.split(/[、，,；;／/\r\n]+/).some(part=>findNamedEntry(characters,part)?.id===character.id);
  }));
}
export function relatedEventParts(value,entries,currentId){
  const candidates=entries.filter(e=>e.id!==currentId);
  return String(value||"").split(/(\r?\n)/).flatMap(line=>{
    const whole=findNamedEntry(candidates,line,"title");
    return (whole?[line]:line.split(/([、，,；;])/)).map(text=>({text,record:findNamedEntry(candidates,text,"title")}));
  });
}
// Upgrade only whole, unambiguous names; keep existing pinned IDs and free text.
export function normalizeCityScope(value,cities){
  const names=new Set(cities);
  return [...new Set(String(value||"").split(/[、，,；;\r\n]+/).flatMap(part=>{
    const text=part.trim();if(!text)return [];
    const split=text.split(/\s*[・·．／/]\s*/);
    return split.length>1&&split.every(city=>names.has(city))?split:[text];
  }))].join("、");
}
export function tagArchiveChoices(value,candidates){
  const tag=part=>{
    const name=part.trim().replace(/^#/,""),matches=candidates.filter(target=>target.name===name);
    if(matches.length!==1)return part;
    const encoded=encodeMentions("#"+name,matches);
    if(!encoded.startsWith("#["))return part;
    return part.match(/^\s*/)[0]+encoded+part.match(/\s*$/)[0];
  };
  return String(value||"").split(/(\r?\n)/).map(line=>{
    const whole=tag(line);return whole!==line?whole:line.split(/([、，,；;])/).map(tag).join("");
  }).join("");
}
export function eventCommentLabel(comments){
  const count=Array.isArray(comments)?comments.length:comments;
  return Number.isSafeInteger(count)&&count>0?"("+count+")":"";
}
const $=id=>document.getElementById(id);
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const btn=(text,cls,fn)=>{const b=node("button",cls,text);b.type="button";b.addEventListener("click",fn);return b;};

export function factionEmblemUrl(record){
  const url=record?.emblemUrl;
  return typeof url==="string"&&/^\/api\/faction-emblems\/[0-9a-f-]{36}$/i.test(url)?url:null;
}
export function archiveMentionTarget(kind,record){
  return {id:record.id,name:kind==="events"?record.title:record.name,
    kind:({factions:"faction",industries:"industry",events:"event"})[kind],
    ...(kind==="factions"?{emblemUrl:factionEmblemUrl(record)}:{})};
}
// Normalize artwork bounds, not only the image element, when uploads include transparent margins.
export function emblemAlphaBounds(pixels,width,height){
  let left=width,top=height,right=-1,bottom=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    if(pixels[(y*width+x)*4+3]<=8)continue;
    left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
  }
  if(right<left)return null;
  const pad=2;
  left=Math.max(0,left-pad);top=Math.max(0,top-pad);
  right=Math.min(width-1,right+pad);bottom=Math.min(height-1,bottom+pad);
  return {x:left,y:top,width:right-left+1,height:bottom-top+1};
}
function croppedEmblemSource(img){
  try{
    const width=img.naturalWidth,height=img.naturalHeight;if(!width||!height)return null;
    const canvas=node("canvas");canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)return null;
    ctx.drawImage(img,0,0);
    const bounds=emblemAlphaBounds(ctx.getImageData(0,0,width,height).data,width,height);
    if(!bounds||(bounds.width===width&&bounds.height===height))return null;
    const crop=node("canvas");crop.width=bounds.width;crop.height=bounds.height;
    const cropCtx=crop.getContext("2d");if(!cropCtx)return null;
    cropCtx.drawImage(canvas,bounds.x,bounds.y,bounds.width,bounds.height,0,0,bounds.width,bounds.height);
    return crop.toDataURL("image/png");
  }catch{return null;}
}
const normalizedEmblemCache=new Map();
function cacheEmblem(url,source){
  normalizedEmblemCache.set(url,source);
  if(normalizedEmblemCache.size>48)normalizedEmblemCache.delete(normalizedEmblemCache.keys().next().value);
}
// Never paint an untrimmed emblem and then replace it at a different optical scale.
export function setEmblemArtwork(img,url,{preferredSource=null,normalize=croppedEmblemSource,onError=()=>{}}={}){
  img.style.visibility="hidden";
  const ready=()=>{img.dataset.emblemReady="true";img.style.visibility="";};
  img.addEventListener("error",()=>{normalizedEmblemCache.delete(url);img.style.visibility="";onError();},{once:true});
  const showFinal=source=>{img.addEventListener("load",ready,{once:true});img.src=source;};
  const cached=preferredSource||normalizedEmblemCache.get(url);
  if(cached){showFinal(cached);return;}
  img.addEventListener("load",()=>{
    const cropped=normalize(img),source=cropped||url;
    cacheEmblem(url,source);
    if(cropped)showFinal(source);else ready();
  },{once:true});
  img.src=url;
}
function emblemImage(record,cls,onError){
  const url=factionEmblemUrl(record);if(!url)return null;
  const img=node("img",cls);img.alt="";img.loading="lazy";img.draggable=false;
  setEmblemArtwork(img,url,{onError:()=>{if(onError)onError();else{img.parentElement?.classList.remove("with-faction-emblem");img.remove();}}});
  return img;
}
function openEmblemPreview(record,thumbnail){
  const url=factionEmblemUrl(record);if(!url)return;
  const dialog=$("factionEmblemDialog"),host=$("factionEmblemViewer");
  $("factionEmblemTitle").textContent=record.name+"｜徽章";
  const img=node("img");img.alt=record.name+"的徽章";img.draggable=false;
  host.replaceChildren(img);
  void showFullPhoto(img,{url,originalUrl:record.emblemOriginalUrl});
  if(!dialog.open)archiveModalScroll.open(dialog);
}
function emblemTrigger(record,img,cls){
  const trigger=btn("",cls,event=>{event.stopPropagation();openEmblemPreview(record,img);});
  trigger.setAttribute("aria-label","放大查看"+record.name+"的徽章");
  trigger.setAttribute("aria-haspopup","dialog");trigger.append(img);
  return trigger;
}
export function initArchivePages({api,canEdit,characters,richText,initMentionEditor,setMentionValue,getMentionValue,showCharacter,openProfile,backProfile,activeProfiles,renderCharacterCard,cancelCharacterOrder,resetCharacterSearch,renderCharacters,onCounts,status,onUnauthorized,compressPhoto}){
  const list={factions:null,industries:null,events:null},errors={},pending={},directoryDrafts={},categorySelections={industries:"owner",factions:"category"};
  const collapsedIndustryGroups=new Set(),searchCollapsedIndustryGroups=new Set(),collapsedFactionGroups=new Set(),searchCollapsedFactionGroups=new Set();let lastIndustryQuery="",lastFactionQuery="";
  let active="characters",editing=null,editingKind=null,busy=false,baseline="",commentBusy=false,commentField=null,detailGeneration=0,orderBusy=false,expanded=null;
  const fieldsFor=kind=>kind==="factions"?FACTION_FIELDS:kind==="industries"?INDUSTRY_FIELDS:EVENT_FIELDS;
  const nameOf=(kind,record)=>kind==="events"?record.title:record.name;
  const targets=()=>[...characters(),...["factions","industries","events"].flatMap(kind=>(list[kind]||[]).map(record=>archiveMentionTarget(kind,record)))];
  const display=value=>decodeMentions(value||"",targets()).text;
  const profileRecords=new WeakMap(),profileComments=new WeakMap(),timelineComments=new Map();
  const commentsDialog=$("eventCommentsDialog");let commentPopup=null;
  const commentCounts=new Map(),commentCountRevisions=new Map();
  let commentCountPending=false,lastCommentCountCheck=0;
  const profileDialogs=()=>[$("entryDetail"),$("entryDetail2")];
  function preview(value){
    const decoded=decodeMentions(value||"",targets()),refs=findMentions(decoded.text,targets(),decoded.refs);
    let text=decoded.text;
    for(const ref of [...refs].reverse())if(targets().some(c=>c.id===ref.id&&(c.kind||"character")===(ref.kind||"character")))text=text.slice(0,ref.start)+text.slice(ref.start+1);
    return text;
  }
  $("factionEmblemDialog").addEventListener("close",()=>{const host=$("factionEmblemViewer"),image=host.querySelector("img");if(image&&!$("factionEmblemDialog").open){clearFullPhoto(image);host.replaceChildren();}});
  const tabs=[...document.querySelectorAll("[data-tab]")],entryForm=$("entryForm"),entryDialog=$("entryEditor");
  const industryGrouping=$("industryGrouping"),factionGrouping=$("factionGrouping"),industryTransition=createGroupTransition($("recordList")),factionTransition=createGroupTransition($("recordList"));
  const recordSearch=$("recordSearch"),recordControls=recordSearch.parentElement,recordHeading=$("recordHeading");
  const titleLine=node("div","title-line"),searchButton=btn("","button search-toggle",()=>setEventSearchOpen(eventSearchPanel.hidden));
  const eventSearchPanel=node("div","search-panel"),searchRow=node("div","search-row"),searchBox=node("div","search");
  const resetSearch=btn("清除","button button-outline",()=>{recordSearch.value="";syncSearchIndicator();render();recordSearch.focus();});
  searchButton.id="eventSearchToggle";searchButton.setAttribute("aria-label","搜尋事件");searchButton.setAttribute("aria-expanded","false");
  searchButton.setAttribute("aria-controls","eventSearchPanel");searchButton.append(node("span","magnifier"));searchButton.hidden=true;
  eventSearchPanel.id="eventSearchPanel";eventSearchPanel.hidden=true;searchRow.append(searchBox,resetSearch);eventSearchPanel.append(searchRow);
  const directoryOrderButton=btn("調整名錄順序","button button-outline directory-order-button",openDirectoryOrder);
  directoryOrderButton.id="archiveOrderButton";directoryOrderButton.hidden=true;
  recordHeading.before(titleLine);titleLine.append(recordHeading,searchButton,eventSearchPanel);recordHeading.closest(".section-heading").append(directoryOrderButton);
  const allData=()=>({characters:characters(),factions:list.factions||[],industries:list.industries||[],events:list.events||[]});
  const scenes=initScenes({api,canEdit,compressPhoto,status,onUnauthorized,lookupFaction,openFaction,lookupIndustry,openIndustry,openProfile,backProfile,orderPanel,onIndustrySaved:refreshLinkedIndustry,onChange:()=>{refreshIndustrySceneSections();onCounts?.();},getLocations:()=>locationSuggestions(map.directory()),getRegionOrder:()=>regionDirectoryOrder(map.directory()),loadMapDirectory:()=>map.refresh(),formatAffiliation:display,lookupOwner:async name=>{await ensureIndustryOwnershipData();return resolveIndustryOwner(list.factions||[],list.industries||[],name);},loadAffiliations:async()=>{await ensureIndustryOwnershipData();return [...factionFamilyGroups(list.factions||[]).flatMap(g=>g.entries.map(f=>f.name)),...(list.industries||[]).map(i=>i.name)];}});
  const map=initMapPlaces({api,canEdit,data:allData,openRecord:showEntry,richText,initMentionEditor,setMentionValue,getMentionValue,status,orderPanel,onCounts});

  const cg=initCGGallery({api,canEdit,compressPhoto,status,onUnauthorized,orderPanel,onCounts});

  function characterGroupOrder(){
    const [factions,families]=factionFamilyGroups(list.factions||[]);
    return {city:mapCityOptions(map.directory()).map(p=>p.name),family:families.entries.map(e=>e.name),faction:factions.entries.map(e=>e.name)};
  }
  industryGrouping.addEventListener("click",event=>{
    const button=event.target.closest("[data-industry-group]");
    if(!button)return;
    const selection=button.dataset.industryGroup;
    if(selection===categorySelections.industries){industryTransition.cancel();return;}
    industryTransition.run(()=>{categorySelections.industries=selection;render();});
  });
  factionGrouping.addEventListener("click",event=>{
    const button=event.target.closest("[data-faction-group]");
    if(!button)return;
    const selection=button.dataset.factionGroup;
    if(selection===categorySelections.factions){factionTransition.cancel();return;}
    factionTransition.run(()=>{categorySelections.factions=selection;render();});
  });
  function categoryPanel(root,name,count,first,{collapse}={}){
    const panel=node("section","group-panel archive-category-panel"),heading=node(collapse?"button":"div","group-title"+(collapse?" industry-group-heading":"")),left=node("span","",name),right=node("div","group-title-actions");
    if(count>0)left.append(document.createTextNode(" "),node("small","",count+" 筆"+(active==="factions"&&categorySelections.factions==="category"?name:ITEM_NAMES[active])));
    if(collapse){
      heading.type="button";
      heading.id=collapse.id+"-toggle";
      heading.setAttribute("aria-label",(collapse.closed?"展開":"收合")+name);
      heading.setAttribute("aria-expanded",String(!collapse.closed));
      heading.setAttribute("aria-controls",collapse.id);
      heading.disabled=collapse.disabled;
      heading.addEventListener("click",collapse.toggle);
    }
    heading.append(left);if(right.childElementCount)heading.append(right);panel.append(heading);root.append(panel);return panel;
  }
  function syncSearchIndicator(){
    const hasQuery=Boolean(recordSearch.value.trim());
    searchButton.classList.toggle("has-query",hasQuery);
    const label="搜尋"+(ITEM_NAMES[active]||"事件");
    searchButton.setAttribute("aria-label",hasQuery?label+"（已有搜尋條件）":label);
  }
  function setEventSearchOpen(open,focus=true){
    eventSearchPanel.hidden=!open;searchButton.setAttribute("aria-expanded",String(open));
    if(focus){if(open)recordSearch.focus();else searchButton.focus();}
  }
  function setSearchMode(kind){
    searchButton.hidden=kind==="characters";
    searchBox.append(recordSearch);recordControls.hidden=true;
    setEventSearchOpen(false,false);syncSearchIndicator();
  }

  const titleFor=kind=>kind==="map"?"地點檔案":ITEM_NAMES[kind]+"檔案";
  const formStatus=(message="",error=false)=>{const p=entryForm.querySelector("#entryStatus");p.textContent=message;p.classList.toggle("error",error);};
  function mayLeave(){
    return !orderBusy && (active!=="map"||map.mayLeave()) &&
      (!expanded||canCloseExpanded());
  }
  function resetPageState(){
    if(active==="characters"){cancelCharacterOrder?.();resetCharacterSearch?.();}
    else if(active==="scenes")scenes.closeOrder();
    else if(active==="cg")cg.resetPage();
    else if(directoryDrafts[active]){directoryDrafts[active].remove();delete directoryDrafts[active];}
    clearExpanded();if(active==="industries"){industryTransition.cancel();categorySelections.industries="owner";collapsedIndustryGroups.clear();searchCollapsedIndustryGroups.clear();}if(active==="factions"){factionTransition.cancel();categorySelections.factions="category";collapsedFactionGroups.clear();searchCollapsedFactionGroups.clear();}$("recordSearch").value="";
    setEventSearchOpen(false,false);syncSearchIndicator();
  }
  function leaveForWelcome(){
    if(!mayLeave())return false;
    resetPageState();render();return true;
  }
  function activate(kind,{updateUrl=true,load=true}={}){
    if(!Object.hasOwn(PAGE_NAMES,kind))kind="characters";
    if(active!==kind){
      if(!mayLeave())return false;
      resetPageState();active=kind;setSearchMode(kind);
    }else if(kind!=="characters"&&kind!=="map"&&recordSearch.parentElement!==searchBox)setSearchMode(kind);
    tabs.forEach(tab=>{const selected=tab.dataset.tab===kind;tab.setAttribute(["events","cg"].includes(tab.dataset.tab)?"aria-pressed":"aria-selected",String(selected));tab.tabIndex=0;});
    $("characterPanel").hidden=kind!=="characters";$("recordPanel").hidden=["characters","map","scenes","cg"].includes(kind);$("scenePanel").hidden=kind!=="scenes";$("cgPanel").hidden=kind!=="cg";$("mapPanel").hidden=kind!=="map";
    $("recordPanel").setAttribute("aria-labelledby",kind==="events"?"tabEvents":kind==="industries"?"tabIndustries":"tabFactions");
    $("footerTab").textContent=PAGE_NAMES[kind];$("archiveMenuLabel").textContent=["events","cg"].includes(kind)?"世界圖鑑":PAGE_NAMES[kind];$("archiveMenuIcon").dataset.archiveIcon=["events","cg"].includes(kind)?"world":kind;
    document.title="雙城之下｜"+PAGE_NAMES[kind];
    $("newCharacter").hidden=kind!=="characters";$("newArchiveEntry").hidden=kind==="characters"||kind==="map";
    $("newArchiveEntry").textContent=kind==="characters"||kind==="map"?"":"＋ 新增"+ITEM_NAMES[kind];
    $("timelineOrderControl").hidden=true;
    if(updateUrl){const url=new URL(location.href);url.searchParams.set("tab",kind);history.replaceState(null,"",url);}
    render();
    if(kind==="characters")renderCharacters?.();
    if(kind==="map")map.refresh();
    else if(kind==="scenes")scenes.refresh();
    else if(kind==="cg")cg.refresh();
    else if(load&&kind!=="characters"&&!pending[kind])refresh(kind);
    if(load&&kind==="industries"&&!list.factions&&!pending.factions)refresh("factions");
    if(load&&kind==="industries")scenes.load();
    return true;
  }
  function refresh(kind,{keepCachedOnError=false}={}){
    if(kind==="scenes")return scenes.refresh();
    if(kind==="cg")return cg.refresh();
    if(kind==="characters")return Promise.resolve();
    if(pending[kind])return pending[kind];
    delete errors[kind];
    pending[kind]=(async()=>{
      try{const data=await api("/api/"+kind);list[kind]=Array.isArray(data.entries)?data.entries:[];}
      catch(e){if(keepCachedOnError&&list[kind])status(ITEM_NAMES[kind]+"已儲存，但名錄重新載入失敗："+e.message,true);else errors[kind]=e.message;}
      finally{pending[kind]=false;if(active===kind)render();onCounts?.();}
    })();
    if(active===kind)render();return pending[kind];
  }
  async function lookupFaction(name){
    if(!name?.trim())return;
    if(!list.factions)await refresh("factions");
    return findNamedEntry(list.factions||[],name);
  }
  function openFaction(record){showEntry("factions",record);}
  async function lookupIndustry(id){
    if(!id)return;
    if(!list.industries)await refresh("industries");
    return (list.industries||[]).find(e=>e.id===id);
  }
  function openIndustry(record){
    showEntry("industries",record);
  }
  function refreshMembers(){
    for(const dialog of profileDialogs()){
      const detail=profileRecords.get(dialog);
      if(dialog.open&&detail?.kind==="factions"&&!dialog.querySelector(".order-panel"))
        renderEntry("factions",detail.record,dialog.querySelector(".dialog-body"),false);
    }
  }
  function openTarget(target){
    const kind=({faction:"factions",industry:"industries",event:"events"})[target.kind];
    const record=list[kind]?.find(e=>e.id===target.id);
    if(record)showEntry(kind,record);
  }
  async function relatedEvents(character){
    if(!list.events)await refresh("events");
    if(!list.events)throw Error(errors.events||"無法載入事件");
    return eventsForCharacter(list.events,character,characters(),targets());
  }
  function orderPanel(title,items,onSave,onCancel,{kind="characters",groups=null,sharedGroups=false,hideOwner=!!groups,hideLocation=false,renderItem=null,viewLabel=""}={}){
    const gridClass=kind==="characters"?"cards order-card-grid":kind==="scenes"?"scene-grid order-card-grid":kind==="cg"?"cg-grid order-card-grid":kind==="events"?"event-timeline order-card-grid":"faction-grid order-card-grid";
    if(viewLabel)title+=" · "+viewLabel;
    const panel=node("section","group-panel order-panel"+(kind==="cg"?" cg-order-panel":"")),heading=node("h3","",title),rows=node("div",groups?"industry-order-groups":gridClass),actions=node("div","order-actions"),message=node("p","form-status"),toolbar=node("div","order-toolbar"),intro=node("div","order-intro");
    let saving=false,dragId=null,selectedId=null,dragGroup=null,selectedGroup=null,draft=[...items];
    const groupIds=new Map(groups?.flatMap((group,i)=>group.entries.map(item=>[item.id,i]))||[]);
    const groupOf=item=>groupIds.get(item.id);
    const closedGroups=new Set();
    const members=groups?.map(g=>new Set(g.entries.map(item=>item.id)));
    const belongs=(item,index)=>sharedGroups?members[index]?.has(item.id):groupOf(item)===index;
    const canMoveTo=(id,item,index,origin)=>!groups||(sharedGroups?origin===index&&members[index]?.has(id)&&belongs(item,index):groupIds.get(id)===groupOf(item));
    panel.tabIndex=-1;panel.setAttribute("aria-label",title);
    message.setAttribute("role","status");
    const save=btn("儲存順序","button button-gold",async()=>{
      if(saving||orderBusy||!canEdit())return;
      clearDrag();saving=orderBusy=true;save.disabled=cancel.disabled=true;draw();message.classList.remove("error");message.textContent="正在儲存…";
      try{await onSave(draft.map(item=>item.id));}
      catch(e){message.textContent=e.message;message.classList.add("error");if(e.status===401)onUnauthorized();}
      finally{saving=orderBusy=false;save.disabled=cancel.disabled=false;if(panel.isConnected)draw();}
    });
    const cancel=btn("取消","button button-outline",()=>{if(!saving){clearDrag();onCancel();}});
    orderCancel.set(panel,()=>{if(!saving){clearDrag();onCancel();}});
    const label=item=>kind==="events"?item.title:item.name;
    function dragTargetAt(x,y){
      if(!dragId||saving||!canEdit())return null;
      const target=panel.ownerDocument.elementFromPoint(x,y)?.closest(".order-card");
      const to=target&&rows.contains(target)?draft.findIndex(e=>String(e.id)===target.dataset.orderId):-1;
      const index=Number(target?.dataset.orderGroup),item=draft[to];
      return item&&item.id!==dragId&&canMoveTo(dragId,item,index,dragGroup)?{target,to,index}:null;
    }
    function highlightDragTarget(x,y){
      rows.querySelectorAll(".is-drop-target").forEach(c=>c.classList.remove("is-drop-target"));
      dragTargetAt(x,y)?.target.classList.add("is-drop-target");
    }
    const dragScroll=createOrderDragScroll(panel,{onScroll:highlightDragTarget});
    const clearDrag=()=>{dragScroll.stop();dragId=null;dragGroup=null;rows.querySelectorAll(".is-dragging,.is-drop-target").forEach(c=>c.classList.remove("is-dragging","is-drop-target"));};
    function move(from,to,index){
      if(saving)return;
      const classifier=sharedGroups?item=>belongs(item,index)?index:-1:groupOf;
      const next=groups?moveGroupedOrderItem(draft,from,to,classifier):moveOrderItem(draft,from,to);
      if(next===draft)return;
      const item=draft[from];draft=next;selectedId=null;selectedGroup=null;draw(item.id,index);
      message.classList.remove("error");message.textContent=label(item)+" 已移至"+(groups?"分類內":"")+"第 "+(groups?draft.slice(0,to+1).filter(x=>classifier(x)===classifier(item)).length:to+1)+" 位（尚未儲存）";
    }
    function draw(focusId,focusGroup){
      rows.replaceChildren();
      const renderCard=(item,i,target,index)=>{
        const card=renderItem?renderItem(item):kind==="characters"?renderCharacterCard(item,{reorder:true}):archiveCard(kind,item,undefined,{hideOwner,hideLocation:hideLocation&&groups?.[groupOf(item)]?.name!=="未分類"});
        card.classList.add("order-card");card.dataset.orderId=item.id;card.dataset.orderGroup=String(index);card.draggable=!saving;card.disabled=saving;
        card.setAttribute("aria-label","移動 "+label(item));card.setAttribute("aria-pressed",String(selectedId===item.id&&(!sharedGroups||selectedGroup===index)));
        card.title="拖曳調整順序，或點擊後選擇目標卡片";
        card.querySelectorAll("img").forEach(img=>img.draggable=false);
        function beginCardDrag(){
          dragId=item.id;dragGroup=index;selectedId=null;selectedGroup=null;
          rows.querySelectorAll("[aria-pressed=true]").forEach(c=>c.setAttribute("aria-pressed","false"));
          card.classList.add("is-dragging");dragScroll.start();
        }
        attachOrderTouchHandle(card,{
          canStart:()=>!saving&&!orderBusy&&canEdit()&&card.isConnected&&draft.length>1,
          onStart:beginCardDrag,
          onMove:(x,y)=>{dragScroll.update(x,y);highlightDragTarget(x,y);},
          onDrop:(x,y)=>{
            const destination=dragTargetAt(x,y),from=draft.findIndex(e=>e.id===dragId);
            clearDrag();if(destination&&from>=0)move(from,destination.to,destination.index);
          },
          onCancel:clearDrag
        });
        card.addEventListener("dragstart",e=>{
          if(saving||!canEdit()||e.target.closest?.(".order-touch-handle")){e.preventDefault();return;}
          beginCardDrag();
          e.dataTransfer.setData("text/plain",item.id);e.dataTransfer.effectAllowed="move";
        });
        card.addEventListener("dragend",clearDrag);
        card.addEventListener("dragover",e=>{
          if(!dragId||saving||!canMoveTo(dragId,item,index,dragGroup))return;
          e.preventDefault();e.dataTransfer.dropEffect="move";
          rows.querySelectorAll(".is-drop-target").forEach(c=>c.classList.remove("is-drop-target"));
          if(dragId!==item.id)card.classList.add("is-drop-target");
        });
        card.addEventListener("dragleave",e=>{if(!card.contains(e.relatedTarget))card.classList.remove("is-drop-target");});
        card.addEventListener("drop",e=>{
          if(!dragId||saving||!canMoveTo(dragId,item,index,dragGroup))return;
          e.preventDefault();const from=draft.findIndex(x=>x.id===dragId);clearDrag();move(from,i,index);
        });
        card.addEventListener("click",()=>{
          if(saving)return;
          if(selectedId&&selectedId!==item.id&&canMoveTo(selectedId,item,index,selectedGroup)){move(draft.findIndex(x=>x.id===selectedId),i,index);return;}
          selectedId=selectedId===item.id&&(!sharedGroups||selectedGroup===index)?null:item.id;selectedGroup=selectedId?index:null;
          rows.querySelectorAll(".order-card").forEach(c=>c.setAttribute("aria-pressed",String(c.dataset.orderId===selectedId&&(!sharedGroups||c.dataset.orderGroup===String(selectedGroup)))));
          message.classList.remove("error");message.textContent=selectedId?"已選擇 "+label(item)+"，再點擊目標卡片。":"";
        });
        card.addEventListener("keydown",e=>{
          if(saving||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
          e.preventDefault();const step=["ArrowLeft","ArrowUp"].includes(e.key)?-1:1;
          let to=i+step;
          if(groups)while(to>=0&&to<draft.length&&!belongs(draft[to],index))to+=step;
          move(i,to,index);
        });
        if(kind==="events"){const row=node("article","timeline-item");row.append(card);target.append(row);}else target.append(card);
      };
      if(groups)groups.forEach((group,index)=>{
        const section=node("section","order-category"),grid=node("div",gridClass),title=node("span","",group.name);
        title.append(document.createTextNode(" "),node("small","",group.entries.length+(kind==="characters"?" 位人物":kind==="scenes"?" 個場景":" 筆"+(kind==="factions"?(categorySelections.factions==="region"?"勢力":group.name):"產業"))));
        const toggle=btn("","group-title industry-group-heading",()=>{
          if(closedGroups.has(index))closedGroups.delete(index);else closedGroups.add(index);
          if(selectedId&&(sharedGroups?selectedGroup===index:groupIds.get(selectedId)===index)){selectedId=null;grid.querySelectorAll("[aria-pressed=true]").forEach(c=>c.setAttribute("aria-pressed","false"));message.textContent="";}
          grid.hidden=closedGroups.has(index);toggle.setAttribute("aria-expanded",String(!grid.hidden));
        });
        toggle.append(title);grid.id="industry-order-group-"+index;toggle.setAttribute("aria-controls",grid.id);
        grid.hidden=closedGroups.has(index);toggle.setAttribute("aria-expanded",String(!grid.hidden));
        draft.forEach((item,i)=>{if(belongs(item,index))renderCard(item,i,grid,index);});
        section.append(toggle,grid);rows.append(section);
      });
      else draft.forEach((item,i)=>renderCard(item,i,rows));
      if(focusId)[...rows.querySelectorAll(".order-card")].find(card=>card.dataset.orderId===focusId&&(!sharedGroups||card.dataset.orderGroup===String(focusGroup)))?.focus({preventScroll:true});
    }
    draw();intro.append(heading,node("p","record-meta",groups?(sharedGroups?"拖曳或點選卡片調整分類內的順序；跨分類人物共用此排序。":"點選分類展開，拖曳或點選卡片調整分類內的順序。"):"拖曳卡片，或點選卡片再點目標位置。"));actions.append(cancel,save);toolbar.append(intro,actions);panel.append(toolbar,rows,message);return panel;
  }
  const orderCancel=new WeakMap();
  function cancelOrder(scope=document){
    const panel=[...scope.querySelectorAll(".order-panel")].find(p=>p.getClientRects().length&&orderCancel.has(p));
    if(!panel)return false;
    orderCancel.get(panel)();return true;
  }
  function directoryOrderLabel(kind){return kind==="events"?"調整事件時間線順序":"調整"+ITEM_NAMES[kind]+"名錄順序";}
  function openDirectoryOrder(){
    const kind=active;
    if(!canEdit()||!list[kind]?.length||directoryDrafts[kind]||pending[kind])return;
    if(kind==="industries")industryTransition.cancel();
    if(kind==="factions")factionTransition.cancel();
    recordSearch.value="";setEventSearchOpen(false,false);syncSearchIndicator();
    const regional=["industries","factions"].includes(kind)&&categorySelections[kind]==="region";
    let items=orderArchiveEntries(kind,list[kind]);
    let groups=kind==="industries"?archiveCategoryGroups(kind,items,"owner",preview):kind==="factions"?factionFamilyGroups(items).filter(g=>g.entries.length):null;
    if(regional){
      groups=(kind==="factions"?factionRegionGroups(items,map.directory(),display):industryRegionGroups(items,map.directory())).map(group=>({...group,entries:group.entries.map(entry=>({...entry,id:JSON.stringify([group.key,entry.id])}))}));
      items=groups.flatMap(group=>group.entries);
    }
    directoryDrafts[kind]=orderPanel(directoryOrderLabel(kind),items,async ids=>{
      let body={ids};
      if(regional){
        const draft=new Map(groups.map(group=>[group.key,[]]));
        for(const item of ids){const [key,id]=JSON.parse(item);draft.get(key).push(id);}
        body={dimension:"region",groups:[...draft].map(([key,ids])=>({key,ids}))};
      }
      await api("/api/"+kind+"/order",{method:"POST",body});
      delete directoryDrafts[kind];await refresh(kind);status(ITEM_NAMES[kind]+"順序已儲存。");
    },()=>{delete directoryDrafts[kind];render();directoryOrderButton.focus({preventScroll:true});},{kind,groups,hideOwner:kind==="industries"&&!regional,hideLocation:regional,viewLabel:kind==="events"?"":regional?"地區":kind==="factions"?"類別":"勢力"});
    render();directoryDrafts[kind].focus({preventScroll:true});
  }
  function canCloseExpanded(){
    if(commentBusy)return false;
    return !commentField?.value.trim()||confirm("尚有未送出的留言，確定收合？");
  }
  function clearExpanded(){
    if(!expanded)return;
    expanded.panel?.remove();expanded=null;
    detailGeneration++;commentField=null;commentBusy=false;
  }
  const isMobileDisclosure=()=>window.matchMedia("(max-width:740px)").matches;
  function toggleInline(kind,record,{clearSearch=false}={}){
    const same=expanded?.kind===kind&&expanded.id===record.id;
    if(expanded&&!canCloseExpanded())return;
    clearExpanded();
    if(clearSearch){recordSearch.value="";syncSearchIndicator();}
    if(!same)expanded={kind,id:record.id,panel:null,record:null,editable:null};
    render();
    const summary=$("recordList").querySelector('[data-entry-id="'+record.id+'"]');
    const focusTarget=!same&&isMobileDisclosure()?expanded?.panel?.querySelector(".mobile-inline-collapse"):summary;
    focusTarget?.focus({preventScroll:true});
    if(!same&&expanded?.panel&&expanded.panel.getBoundingClientRect().top>window.innerHeight-100)expanded.panel.scrollIntoView({block:"start",behavior:"smooth"});
  }
  function prepareInlineCard(card,kind,record){
    card.dataset.entryId=record.id;
    const open=expanded?.kind===kind&&expanded.id===record.id;
    card.setAttribute("aria-expanded",String(open));
    if(open)card.setAttribute("aria-controls","inline-"+kind+"-"+record.id);
    return open;
  }
  function inlineDetail(kind,record){
    if(expanded.panel&&expanded.record===record&&expanded.editable===canEdit())return expanded.panel;
    if(expanded.panel&&commentBusy&&expanded.editable===canEdit())return expanded.panel;
    const draft=canEdit()&&commentField?getMentionValue(commentField):"";
    const panel=node("section","inline-entry "+(kind==="events"?"inline-event"+(canEdit()?" has-comments":""):"inline-industry"));
    panel.id="inline-"+kind+"-"+record.id;panel.setAttribute("aria-label",nameOf(kind,record)+"詳細內容");
    expanded.panel=panel;expanded.record=record;expanded.editable=canEdit();
    renderEntry(kind,record,panel,true);
    if(draft&&commentField)setMentionValue(commentField,draft);
    return panel;
  }
  function archiveCard(kind,entry,onClick,{hideOwner=false,hideLocation=false}={}){
    const card=node("button",kind==="events"?"timeline-card":"faction-card");card.type="button";
    card.setAttribute("aria-label","查看"+ITEM_NAMES[kind]+" "+nameOf(kind,entry));
    if(onClick){card.addEventListener("click",onClick);card.setAttribute("aria-haspopup","dialog");}
    if(kind==="events"){
      card.append(node("div","timeline-time",entry.time),node("h3","timeline-title",entry.title));
      if(entry.people)card.append(node("p","record-meta","涉及人物："+preview(entry.people)));
    }else if(kind==="industries"){
      if(showArchiveField(entry.type,canEdit()))card.append(node("div","faction-type",entry.type||"類型未設定"));
      card.append(node("h3","faction-name",entry.name));
      if(!hideOwner&&entry.owner)card.append(node("p","record-meta",preview(entry.owner)));
      if(!hideLocation&&entry.location)card.append(node("p","record-meta",preview(entry.location)));
    }else{
      if(showArchiveField(entry.type,canEdit()))card.append(node("div","faction-type",entry.type||"類型未設定"));
      card.append(node("h3","faction-name",entry.name));
      if(entry.base)card.append(node("p","record-meta",preview(entry.base)));
      if(entry.leader)card.append(node("p","record-meta","首領："+preview(autoLeaderMentions(entry.leader,characters()))));
      let trigger;
      const emblem=emblemImage(entry,"faction-card-emblem",()=>{card.classList.remove("with-faction-emblem");if(trigger)trigger.remove();else emblem.remove();});
      if(emblem){
        const copy=node("div","faction-card-copy");copy.append(...card.childNodes);card.append(copy);card.classList.add("with-faction-emblem");
        // Keep the two actions as sibling buttons; sorting mode retains one draggable card.
        if(onClick){
          const shell=node("div","faction-card-shell");
          trigger=emblemTrigger(entry,emblem,"faction-card-emblem-trigger");shell.append(card,trigger);return shell;
        }
        card.append(emblem);
      }
    }
    return card;
  }
  function render(){
    if(!canEdit()){for(const kind of Object.keys(directoryDrafts))delete directoryDrafts[kind];}
    factionGrouping.hidden=active!=="factions"||!!directoryDrafts.factions;
    for(const button of factionGrouping.querySelectorAll("[data-faction-group]"))button.setAttribute("aria-pressed",String(button.dataset.factionGroup===categorySelections.factions));
    industryGrouping.hidden=active!=="industries"||!!directoryDrafts.industries;
    for(const button of industryGrouping.querySelectorAll("[data-industry-group]"))button.setAttribute("aria-pressed",String(button.dataset.industryGroup===categorySelections.industries));
    directoryOrderButton.hidden=active==="characters"||!canEdit()||!list[active]||!!errors[active]||!!directoryDrafts[active];
    directoryOrderButton.disabled=!!pending[active]||!list[active]?.length;
    if(active==="map"){map.render();return;}
    if(active==="scenes"){scenes.render();return;}
    if(active==="cg"){cg.render();return;}
    if(active==="characters")return;
    directoryOrderButton.textContent=directoryOrderLabel(active);
    const kind=active,root=$("recordList"),label=ITEM_NAMES[kind];
    if(expanded?.kind===kind&&list[kind]&&!list[kind].some(e=>e.id===expanded.id))clearExpanded();
    $("recordHeading").textContent=kind==="events"?"事件時間線":label+"名錄";
    $("recordSearch").placeholder=kind==="factions"?"搜尋勢力名稱或關鍵字":kind==="industries"?"搜尋產業、品牌、集團或所在地":"搜尋事件、時間、涉及人物或地點";
    timelineComments.clear();
    root.replaceChildren();
    if(directoryDrafts[kind]){$("recordCount").textContent="共 "+list[kind].length+" 筆"+label;root.append(directoryDrafts[kind]);return;}
    if(errors[kind]){
      $("recordCount").textContent="載入失敗";
      const panel=node("div","group-panel"),empty=node("div","empty",errors[kind]);empty.append(node("p","","請稍後再試。"),btn("重新載入","button button-outline",()=>refresh(kind)));panel.append(empty);root.append(panel);return;
    }
    if(!list[kind]){$("recordCount").textContent="載入中…";root.append(node("div","group-panel empty","正在載入"+label+"資料…"));return;}
    const query=$("recordSearch").value.trim().toLocaleLowerCase();
    if(kind==="industries"&&lastIndustryQuery!==query){searchCollapsedIndustryGroups.clear();lastIndustryQuery=query;}
    if(kind==="factions"&&lastFactionQuery!==query){searchCollapsedFactionGroups.clear();lastFactionQuery=query;}
    const entries=list[kind].filter(entry=>!query||[...fieldsFor(kind).map(([key])=>display(entry[key])),kind==="industries"?industryBranchSearch(entry):""].join(" ").toLocaleLowerCase().includes(query));
    if(kind!=="events"){
      const groups=kind==="factions"?(categorySelections.factions==="region"?factionRegionGroups(entries,map.directory(),display):factionFamilyGroups(entries)):categorySelections[kind]==="region"?industryRegionGroups(entries,map.directory()):archiveCategoryGroups(kind,entries,categorySelections[kind],preview);
      const count=entries.length;
      $("recordCount").textContent="共 "+count+" 筆"+label;
      if(!count){
        const panel=categoryPanel(root,groups[0]?.name||"全部"+label,0,true);
        const msg=list[kind].length?"沒有符合目前分類或搜尋條件的"+label+"。":canEdit()?"尚無"+label+"，點擊「新增"+label+"」建立第一筆紀錄。":"目前尚無"+label+"紀錄。";
        panel.append(node("div","empty",msg));
      }
      for(const [index,group] of groups.entries()){
        if(!group.entries.length)continue;
        const industry=kind==="industries",selection=categorySelections[kind];
        const grouped=!industry||["owner","region","location"].includes(selection);
        const key=JSON.stringify([selection,group.key??group.name]),saved=industry?(query?searchCollapsedIndustryGroups:collapsedIndustryGroups):(query?searchCollapsedFactionGroups:collapsedFactionGroups);
        const groupId=kind+"-group-"+index;
        const closed=grouped&&saved.has(key);
        const collapse=grouped?{id:groupId,closed,disabled:false,toggle:()=>{
          if(closed)saved.delete(key);else saved.add(key);
          render();$(groupId+"-toggle")?.focus({preventScroll:true});
        }}:undefined;
        const panel=categoryPanel(root,group.name,group.entries.length,index===0,{collapse});
        const grid=node("div","faction-grid");
        if(grouped){grid.id=groupId;grid.hidden=closed;}
        panel.append(grid);
        for(const entry of group.entries){
          const card=archiveCard(kind,entry,()=>showEntry(kind,entry),{
            hideOwner:industry&&(selection==="owner"||selection.startsWith("owner:")),
            hideLocation:industry&&(selection==="location"||selection.startsWith("location:")||(selection==="region"&&group.name!=="未分類"))
          });
          grid.append(card);
        }
      }
    }else{
      $("recordCount").textContent="共 "+entries.length+" 筆"+label;
      if(!entries.length){const message=query?"沒有符合搜尋條件的"+label+"。":canEdit()?"尚無"+label+"，點擊「新增"+label+"」建立第一筆紀錄。":"目前尚無"+label+"紀錄。";root.append(node("div","group-panel empty",message));return;}
      const timeline=node("div","event-timeline");
      for(const entry of orderArchiveEntries(kind,entries)){
        const article=node("article","timeline-item"),card=archiveCard(kind,entry,()=>showEntry(kind,entry));
        article.append(card);
        if(canEdit())attachCommentButton(article,entry);
        timeline.append(article);
      }
      root.append(timeline);
      refreshOpenCommentCounts();
    }
  }
  function section(root,title,value){
    if(!showArchiveField(value,canEdit()))return null;
    const b=node("section","section-block");b.append(node("h3","",title),richText(value||"尚未設定"));root.append(b);return b;
  }
  function meta(root,items){
    const grid=node("div","entry-meta");
    for(const [label,value,renderValue] of items){if(!showArchiveField(value,canEdit()))continue;const box=node("div","entry-meta-item");box.append(node("small","",label),renderValue?renderValue(value):richText(value||"未設定"));grid.append(box);}
    grid.hidden=!grid.childElementCount;root.append(grid);return grid;
  }
  function ensureIndustryOwnershipData(){
    return Promise.all(["factions","industries"].map(kind=>list[kind]!==null?Promise.resolve():pending[kind]||refresh(kind)));
  }
  function industryOwnerValue(value,source){
    const content=richText(value||"未設定");
    const resolve=()=>{
      const target=resolveIndustryOwner(list.factions||[],list.industries||[],value,display,source?.id);
      if(!target)return;
      const {kind,record}=target;
      const link=btn(display(value).trim(),"character-mention",()=>kind==="industries"?openIndustry(record):openFaction(record));
      link.setAttribute("aria-label","查看"+ITEM_NAMES[kind]+" "+record.name);
      content.replaceChildren(link);
    };
    if(list.factions!==null&&list.industries!==null)resolve();
    else ensureIndustryOwnershipData().then(resolve);
    return content;
  }
  function renderPlaceProfile(record,container){
    container.replaceChildren();
    const footer=container.closest("dialog")?.querySelector(".profile-action-footer");if(footer){footer.replaceChildren();footer.hidden=true;}
    const layout=mountProfileColumns(container),heading=node("div","entry-heading");
    heading.append(node("h3","entry-name",record.city?record.name:record.name+"全區"));
    if(record.city)heading.append(node("p","entry-type",record.city));
    layout.identity.append(heading);
    section(layout.content,record.city?"區域介紹":"城市介紹",record.intro);
    section(layout.content,"地理環境／重要地標",record.details);
    appendMapBusinessRelations(layout.meta,record,map.directory(),allData(),showEntry);
  }
  function lookupCity(name){return map.directory().find(p=>!p.city&&p.name===String(name||"").trim());}
  function showEntry(kind,record){
    const dialog=$("entryDetail"),id=kind==="map"?placeKey(record):record.id;
    openProfile(dialog,()=>{
      const latest=(kind==="map"?map.directory().find(item=>placeKey(item)===id):list[kind]?.find(item=>item.id===id))||record;
      profileRecords.set(dialog,{kind,record:latest});
      dialog.querySelector(".dialog-header h2").textContent=titleFor(kind);
      if(kind==="map"){retireCommentProfile(dialog);renderPlaceProfile(latest,dialog.querySelector(".dialog-body"));}
      else renderEntry(kind,latest,dialog.querySelector(".dialog-body"),false);
    },{key:kind+":"+id,label:nameOf(kind,record)});
  }
  const industrySceneRecords=new WeakMap();
  function refreshOpenProfiles(kind,updated){
    for(const dialog of profileDialogs()){
      const current=profileRecords.get(dialog);
      if(!dialog.open||current?.kind!==kind||current.record.id!==updated.id)continue;
      const body=dialog.querySelector(".dialog-body"),scroll=body.scrollTop,comment=profileComments.get(dialog)?.field,draft=comment?getMentionValue(comment):"";
      const expanded=!!body.querySelector(".profile-mobile-toggle[aria-expanded=true]"),tab=body.querySelector(".archive-display-tablist [aria-selected=true]")?.textContent,paneScroll=body.querySelector(".archive-display-text-content")?.scrollTop||0,photoScroll=body.querySelector(".industry-scene-scroll")?.scrollTop||0,metaScroll=body.querySelector(".profile-sidebar-meta")?.scrollTop||0,identityScroll=body.querySelector(".profile-sidebar-identity")?.scrollTop||0,relatedScroll=body.querySelector(".event-profile .related-event-list")?.scrollTop||0,branchScroll=body.querySelector(".industry-branch-list")?.scrollTop||0;
      renderEntry(kind,updated,body,false);
      if(tab)[...body.querySelectorAll(".archive-display-tablist button")].find(button=>button.textContent===tab)?.click();
      const field=profileComments.get(dialog)?.field;if(field&&draft)setMentionValue(field,draft);
      if(expanded)restoreProfileSummary(body,scroll);
      body.scrollTop=scroll;
      const pane=body.querySelector(".archive-display-text-content");if(pane)pane.scrollTop=paneScroll;
      const gallery=body.querySelector(".industry-scene-scroll");if(gallery)gallery.scrollTop=photoScroll;
      const metadata=body.querySelector(".profile-sidebar-meta"),identity=body.querySelector(".profile-sidebar-identity");if(metadata)metadata.scrollTop=metaScroll;if(identity)identity.scrollTop=identityScroll;
      const related=body.querySelector(".event-profile .related-event-list");if(related)related.scrollTop=relatedScroll;
      const branchList=body.querySelector(".industry-branch-list");if(branchList)branchList.scrollTop=branchScroll;
    }
  }
  async function refreshLinkedIndustry(id){
    if(pending.industries)await pending.industries;
    await refresh("industries",{keepCachedOnError:true});
    const updated=list.industries?.find(record=>record.id===id);
    if(updated)refreshOpenProfiles("industries",updated);
  }
  async function openIndustrySceneEditor(record){
    await ensureIndustryOwnershipData();
    record=list.industries?.find(item=>item.id===record.id)||record;
    const affiliation=display(record.owner).trim();
    return scenes.openIndustryEditor({...record,location:display(record.location),affiliation,branches:industryBranches(record).map(b=>({...b,location:display(b.location)}))});
  }
  function drawIndustrySceneSection(host){
    const record=industrySceneRecords.get(host);if(!record)return;
    const scene=scenes.forIndustry(record.id),photos=scene?.photos||[],editable=canEdit();
    const footer=host.closest("dialog.fixed-profile")?.querySelector(".profile-action-footer");
    footer?.querySelector(".industry-scene-footer-edit")?.remove();
    const scroll=host.querySelector(".industry-scene-scroll")?.scrollTop||0;
    host.replaceChildren();host.hidden=!editable&&!photos.length;
    const heading=node("div","industry-scene-heading");
    heading.append(node("h3","","場景照片"+(photos.length?"（"+photos.length+" 張）":"")));
    host.append(heading);
    if(photos.length){
      const groups=sceneDisplayGroups(scene),strip=node("div","industry-scene-scroll");
      strip.setAttribute("role","region");strip.setAttribute("aria-label","場景照片");strip.tabIndex=0;
      host.append(strip);
      for(const group of groups){
        if(!group.photos.length)continue;
        if(groups.length>1)strip.append(node("p","scene-gallery-branch-label",group.name+"（"+group.photos.length+" 張）"));
        const gallery=node("div","industry-scene-gallery");
        for(const photo of group.photos){
          const i=photos.indexOf(photo),thumb=btn("","industry-scene-thumb",()=>scenes.openViewer(scene,i,group.key));
          thumb.setAttribute("aria-label","查看場景照片 "+(i+1));thumb.setAttribute("aria-haspopup","dialog");
          const img=node("img");img.src=photo.url;img.alt=record.name+" 場景 "+(i+1);img.loading="lazy";img.draggable=false;
          thumb.append(img);gallery.append(thumb);
        }
        if(group.photos.length)strip.append(gallery);
      }
      strip.scrollTop=scroll;
    }else if(editable)host.append(node("p","record-meta","尚無場景照片。"));
    if(editable){
      const edit=btn(scene?"編輯場景照片":"＋ 添加場景照片","button button-outline",()=>openIndustrySceneEditor(record));
      if(scene&&footer){edit.classList.add("industry-scene-footer-edit");footer.append(edit);footer.hidden=false;}
      else{const actions=node("div","industry-scene-actions");actions.append(edit);host.append(actions);}
    }
    if(footer)footer.hidden=!footer.childElementCount;
  }
  function refreshIndustrySceneSections(){
    for(const host of document.querySelectorAll(".industry-scene-section[data-industry-id]"))drawIndustrySceneSection(host);
  }
  function appendIndustrySceneSection(root,record){
    const host=node("section","section-block industry-scene-section");root.append(host);
    if(!record?.id){
      const heading=node("div","industry-scene-heading"),count=node("small","record-meta"),list=node("div","scene-drafts"),input=node("input"),upload=node("label","upload-area"),drafts=industryPhotoDrafts;
      heading.append(node("h3","","場景照片"),count);
      input.type="file";input.accept="image/jpeg,image/png,image/webp";input.multiple=true;input.hidden=true;input.id="newIndustrySceneInput";
      upload.htmlFor=input.id;upload.append(node("span","upload-plus","＋"),node("span","","選擇照片"));
      host.append(heading,node("div","photo-help","拖曳照片右上角調整順序；支援 JPG、PNG、WebP，儲存時同步至場景圖鑑。"),list,upload,input);
      const draw=()=>{
        const record={name:entryForm.elements.name?.value,location:display(entryForm.elements.location?.value||""),mainName:branchEditor?.mainName()||"",branches:branchEditor?.read()||[]},options=sceneBranchOptions(record,true).filter(b=>b.key!==COMMON_SCENE_BRANCH),key=branchEditor?.activeKey()||MAIN_SCENE_BRANCH;
        // If a draft branch was removed, keep its photos visible under the main hall.
        for(const photo of drafts)if(!options.some(b=>b.key===photo.branchKey))photo.branchKey=MAIN_SCENE_BRANCH;
        upload.lastElementChild.textContent=record.branches.length?"選擇照片｜"+(options.find(b=>b.key===key)?.name||"本館"):"選擇照片";
        renderScenePhotoDrafts(list,count,drafts,busy,draw,()=>!busy,options,key);
      };
      input.addEventListener("change",async()=>{
        const files=[...input.files],key=branchEditor?.activeKey()||MAIN_SCENE_BRANCH;input.value="";if(!files.length||busy)return;
        busy=true;$("saveEntry").disabled=true;input.disabled=true;draw();formStatus("正在處理照片…");
        const errors=[];
        try{await readScenePhotoFiles(files,drafts,compressPhoto,errors,key);formStatus(errors.join(" / "),!!errors.length);}
        finally{busy=false;$("saveEntry").disabled=false;input.disabled=false;draw();}
      });
      const syncDraftBranches=e=>{if(!host.isConnected){entryForm.removeEventListener("input",syncDraftBranches);entryForm.removeEventListener("change",syncDraftBranches);return;}if(e.target===entryForm||e.target.matches?.("[name=branchName],[name=branchLocation],[name=location],[name=name],[name=mainName]"))draw();};
      entryForm.addEventListener("input",syncDraftBranches);entryForm.addEventListener("change",syncDraftBranches);
      draw();return host;
    }
    host.dataset.industryId=record.id;industrySceneRecords.set(host,record);drawIndustrySceneSection(host);
    scenes.load().then(ok=>{if(host.isConnected){drawIndustrySceneSection(host);if(!ok&&canEdit())host.append(node("p","record-meta","場景資料暫時無法載入。"));}});
    return host;
  }
  function renderEntry(kind,record,container,inline){
    const dialog=inline?null:container.closest("dialog"),footer=dialog?.querySelector(".profile-action-footer");
    if(footer){footer.replaceChildren();footer.hidden=true;}
    if(inline){detailGeneration++;commentField=null;commentBusy=false;}
    else {retireCommentProfile(dialog);profileRecords.set(dialog,{kind,record});}
    container.replaceChildren();
    const root=inline?node("div","inline-entry-main"+(kind==="events"?" inline-event-main":"")):container;
    if(root!==container)container.append(root);
    const layout=inline?null:mountProfileColumns(root),identity=layout?.identity||root,metadata=layout?.meta||root,recordEnd=layout?.content||root;
    if(kind==="events"&&layout)layout.frame.classList.add("event-profile");
    const heading=node("div","entry-heading");heading.append(node("h3","entry-name",nameOf(kind,record)));
    if(inline){
      const collapse=btn("收合","button button-outline mobile-inline-collapse",()=>toggleInline(kind,record));
      collapse.setAttribute("aria-label","收合"+ITEM_NAMES[kind]+" "+nameOf(kind,record));heading.append(collapse);
    }
    if(kind!=="events"&&record.type)heading.append(node("p","entry-type",record.type));
    if(kind==="events"){
      heading.append(node("p","entry-type",record.time));
      if(!inline){
        heading.classList.add("event-entry-heading");
        if(canEdit())attachCommentButton(heading,record,dialog);
      }
    }
    if(kind==="factions"){
      let trigger;
      const emblem=emblemImage(record,"faction-detail-emblem",()=>trigger?.remove());
      if(emblem){const wrap=node("div","faction-detail-heading");trigger=emblemTrigger(record,emblem,"faction-detail-emblem-trigger");wrap.append(heading,trigger);identity.append(wrap);}else identity.append(heading);
    }else identity.append(heading);
    function appendEditActions(){
      if(canEdit()){
        const edit=btn("編輯"+ITEM_NAMES[kind],"button button-gold",()=>{if(inline?commentBusy:profileComments.get(dialog)?.busy)return;if(orderBusy||dialog?.querySelector(".order-panel")){status("請先儲存或取消成員排序。",true);return;}openEditor(kind,record);});
        if(footer){footer.append(edit);footer.hidden=false;}
        else{const actions=node("div","form-actions");actions.append(edit);root.append(actions);}
      }
    }
    if(kind==="factions"){
      const basics=meta(metadata,[["成立時間",record.established],["活動範圍",record.base],["現任首領",autoLeaderMentions(record.leader,characters())]]);
      const members=node("div","entry-meta-item"),memberHeading=node("div","member-order-heading");memberHeading.append(node("small","","勢力成員"));members.append(memberHeading);
      const linked=orderMembers(record,characters());
      if(linked.length||canEdit()){basics.hidden=false;basics.append(members);}
      if(linked.length){const group=node("div","linked-members");group.style.marginTop="0";for(const c of linked)group.append(btn(c.name,"character-mention",()=>showCharacter(c)));members.append(group);}else members.append(node("p","record-meta","尚無已收錄成員。"));
      if(canEdit()&&linked.length){
        const reorder=btn("調整成員順序","button button-outline",()=>{
          reorder.hidden=true;
          const panel=orderPanel("調整成員順序",linked,async ids=>{
            await api("/api/factions/order",{method:"POST",body:{factionId:record.id,ids}});
            const updated={...record,memberOrder:ids};
            if(list.factions)list.factions=list.factions.map(f=>f.id===record.id?{...f,memberOrder:ids}:f);
            showEntry(kind,updated);status("成員順序已儲存。");
          },()=>{panel.remove();reorder.hidden=false;reorder.focus({preventScroll:true});});
          basics.after(panel);panel.focus({preventScroll:true});
        });
        memberHeading.append(reorder);
      }
      mountDisplayTextTabs(root,ARCHIVE_TEXT_TABS.factions,record,richText,layout);
    }else if(kind==="industries"){
      const branches=industryBranches(record);
      const basics=meta(metadata,[["所屬集團／勢力",record.owner,value=>industryOwnerValue(value,record)],...(!branches.length?[["所在地",record.location]]:[])]);
      basics.classList.add("industry-entry-meta");
      if(branches.length){
        if(layout)layout.frame.classList.add("industry-profile");
        const siteGroup=(label,sites,isBranch=false)=>{
          const group=node("div","industry-location-grid"+(isBranch?" industry-branch-sites":" industry-main-site"));
          const siteList=node("div",isBranch?"industry-site-list industry-branch-list":"industry-site-list");
          if(isBranch){siteList.tabIndex=0;siteList.setAttribute("role","region");siteList.setAttribute("aria-label","分部清單");}
          group.append(node("small","",label),siteList);
          for(const site of sites){
            const row=node("div","industry-site-row"),location=richText(site.location||"未設定");
            location.classList.add("industry-site-location");
            row.append(node("div","industry-site-name",site.name||"未設定"),location);siteList.append(row);
          }
          basics.append(group);
        };
        siteGroup("本館",[{name:record.mainName||record.name,location:record.location}]);
        siteGroup("分部",branches,true);
        basics.hidden=false;
      }
      if(branches.length){
        mountDisplayTextTabs(root,ARCHIVE_TEXT_TABS.industries,{
          intro:record.intro?.trim()||"尚未設定",branchIntro:record.branchIntro?.trim()||"尚未設定"
        },richText,layout);
      }else section(recordEnd,"詳細介紹",record.intro);
      // Keep the gallery outside the reading pane, including on single-section records.
      const main=layout?node("div","industry-profile-main"):root;
      if(layout){recordEnd.replaceWith(main);main.append(recordEnd);}
      appendIndustrySceneSection(main,record);
    }else{
      meta(metadata,[["地點",record.location],["涉及人物",autoLeaderMentions(record.people,characters())]]);
      if(showArchiveField(record.relatedEvents,canEdit())){
      const relations=node("section","section-block event-related-section"),related=node("div","related-event-list");
      if(layout){related.tabIndex=0;related.setAttribute("role","region");related.setAttribute("aria-label","關聯事件清單");}
      relations.append(node("h3","","關聯事件"),related);metadata.append(relations);
      const relatedText=relatedEventParts(record.relatedEvents||"尚未設定",list.events||[],record.id).map(part=>{
        if(!part.record)return part.text;
        const name=part.record.title,leading=part.text.match(/^\s*/)[0],trailing=part.text.match(/\s*$/)[0];
        return leading+"#["+encodeURIComponent(name)+"](event:"+part.record.id+")"+trailing;
      }).join("");
      related.append(richText(relatedText));
      }
      mountDisplayTextTabs(root,ARCHIVE_TEXT_TABS.events,record,richText,layout);
    }
    appendEditActions();
  }
  function retireCommentProfile(dialog){
    const context=profileComments.get(dialog);
    if(commentPopup&&commentPopup===context)closeEventComments();
    profileComments.delete(dialog);
  }
  function closeEventComments(){
    if(commentsDialog.open)commentsDialog.close();
    if(commentPopup){commentPopup.field=null;commentPopup.busy=false;commentPopup=null;}
  }
  function commentContextValid(context){
    if(!canEdit()||!context.button.isConnected)return false;
    return context.owner?context.owner.open&&profileComments.get(context.owner)===context:
      timelineComments.get(context.record.id)===context;
  }
  function updateCommentCount(id,count){
    commentCounts.set(id,count);
    const label=eventCommentLabel(count);
    const targets=[timelineComments.get(id),...profileDialogs().map(dialog=>profileComments.get(dialog))];
    for(const target of targets){
      if(target?.record.id!==id)continue;
      target.label.textContent=label;
      target.button.setAttribute("aria-label","留言版"+label+"｜"+target.record.title);
    }
  }
  function invalidateCommentCount(id){
    commentCountRevisions.set(id,(commentCountRevisions.get(id)||0)+1);
  }
  function setCommentCount(context,comments){
    const id=context.record.id;
    invalidateCommentCount(id);
    updateCommentCount(id,comments.length);
  }
  function attachCommentButton(container,record,owner=null){
    const context={record,owner,busy:false,field:null};
    const button=btn("","button button-outline event-comment-button",()=>openEventComments(context));
    const initialLabel=eventCommentLabel(commentCounts.get(record.id));
    const icon=node("span","event-comment-icon"),label=node("span","event-comment-count",initialLabel);
    icon.setAttribute("aria-hidden","true");
    button.append(icon,label);
    button.setAttribute("aria-haspopup","dialog");button.setAttribute("aria-controls","eventCommentsDialog");button.setAttribute("aria-label","留言版"+initialLabel+"｜"+record.title);
    Object.assign(context,{button,label});container.append(button);
    if(owner){
      profileComments.set(owner,context);
      // openProfile renders before showModal; wait until the profile is visible.
      queueMicrotask(refreshOpenCommentCounts);
    }else{
      timelineComments.set(record.id,context);
    }
  }
  function openEventComments(context){
    if(!commentContextValid(context))return;
    if(commentsDialog.open){
      if(!mayClose("eventCommentsDialog"))return;
      closeEventComments();
    }
    invalidateCommentCount(context.record.id);
    commentPopup=context;context.field=null;context.busy=false;context.openToken=Symbol();
    $("eventCommentsTitle").textContent="留言版｜"+context.record.title;
    const root=$("eventCommentsContent");root.replaceChildren();
    archiveModalScroll.open(commentsDialog);commentsDialog.scrollTop=0;
    appendComments(root,context);
  }
  commentsDialog.addEventListener("close",()=>{
    if(!commentsDialog.open&&commentPopup){const context=commentPopup;commentPopup=null;context.field=null;context.busy=false;refreshOpenCommentCounts({force:true});}
  });
  async function refreshOpenCommentCounts({force=false}={}){
    if(document.hidden||!canEdit()||commentCountPending)return;
    const visibleTimeline=active==="events"&&[...timelineComments.values()].some(commentContextValid);
    const visibleProfile=profileDialogs().some(dialog=>{const context=profileComments.get(dialog);return context&&commentContextValid(context);});
    if(!visibleTimeline&&!visibleProfile)return;
    if(!force&&Date.now()-lastCommentCountCheck<2000)return;
    lastCommentCountCheck=Date.now();commentCountPending=true;
    const revisions=new Map(commentCountRevisions);
    try{
      const data=await api("/api/events/comment-counts");
      if(!canEdit())return;
      for(const [id,count] of Object.entries(data.counts||{})){
        // Older count requests must not overwrite a freshly opened or edited thread.
        if(commentPopup?.record.id===id||revisions.get(id)!==commentCountRevisions.get(id))continue;
        if(Number.isSafeInteger(count)&&count>=0)updateCommentCount(id,count);
      }
    }catch(e){if(e.status===401&&canEdit())onUnauthorized();}
    finally{commentCountPending=false;}
  }
  window.setInterval(refreshOpenCommentCounts,10000);
  document.addEventListener("visibilitychange",refreshOpenCommentCounts);
  window.addEventListener("focus",refreshOpenCommentCounts);
  async function appendComments(root,context){
    const record=context.record,token=context.openToken;
    const valid=()=>commentsDialog.open&&commentPopup===context&&context.openToken===token&&commentContextValid(context);
    const isBusy=()=>context.busy;
    const setBusy=value=>{if(valid())context.busy=value;};
    const block=node("section","event-comments"),items=node("div","comment-list");block.append(items);root.append(block);
    const commentStatus=node("p","form-status");items.textContent="正在載入留言…";
    async function loadComments(){
      try{
        const data=await api("/api/events/"+record.id+"/comments");if(!valid())return;
        const comments=data.comments||[];
        setCommentCount(context,comments);
        items.replaceChildren();
        if(!comments.length){items.append(node("p","record-meta","目前尚無留言。"));return;}
        for(const c of comments){
          const row=node("article","event-comment"),top=node("div","comment-heading");top.append(node("time","record-meta",new Date(c.created_at).toLocaleString("zh-TW",{timeZone:"Asia/Taipei",hour12:false})));
          if(canEdit())top.append(btn("刪除","quiet-link comment-delete",async()=>{
            if(isBusy()||!canEdit()||!confirm("確定刪除這則留言？"))return;
            setBusy(true);try{await api("/api/events/"+record.id+"/comments/"+c.id,{method:"DELETE"});await loadComments();}catch(e){commentStatus.textContent=e.message;if(e.status===401&&valid())onUnauthorized();}finally{setBusy(false);}
          }));
          row.append(top,richText(c.body));items.append(row);
        }
      }catch(e){if(valid()){items.textContent=e.message;if(e.status===401)onUnauthorized();}}
    }
    if(canEdit()){
      const form=node("form","comment-form"),body=node("textarea"),bodyLabel=node("label","block-label","留言");
      body.name="commentBody";body.rows=3;body.maxLength=8000;body.required=true;body.spellcheck=false;body.placeholder="輸入留言";bodyLabel.append(body);
      const submit=node("button","button button-gold","送出留言");submit.type="submit";
      form.append(bodyLabel,submit,commentStatus);block.append(form);context.field=body;initMentionEditor(body);setMentionValue(body,"");
      form.addEventListener("submit",async e=>{
        e.preventDefault();if(isBusy()||!canEdit())return;
        const value=getMentionValue(body);if(!value)return;
        setBusy(true);submit.disabled=true;commentStatus.textContent="正在送出…";
        try{await api("/api/events/"+record.id+"/comments",{method:"POST",body:{body:value}});setMentionValue(body,"");commentStatus.textContent="留言已送出。";await loadComments();}
        catch(err){commentStatus.textContent=err.message;if(err.status===401)onUnauthorized();}
        finally{setBusy(false);submit.disabled=false;}
      });
    }
    await loadComments();
  }
  function fieldValue(key){return getMentionValue(entryForm.elements[key]);}
  let branchEditor=null,emblemChange,industryPhotoDrafts=[];
  function addEmblemEditor(root,record){
    const field=node("section","faction-emblem-editor"),label=node("span","faction-emblem-label","家徽／會徽（選填）"),row=node("div","faction-emblem-row"),preview=node("div","faction-emblem-preview"),tools=node("div","faction-emblem-tools"),input=node("input");
    input.type="file";input.accept="image/png,image/jpeg,image/webp";input.hidden=true;
    const choose=btn("選擇徽章","button button-outline",()=>input.click());
    const remove=btn("移除徽章","button button-outline",()=>{releaseOriginalDraft(emblemChange);emblemChange=null;draw();formStatus("徽章將於儲存後移除。");});
    function draw(){
      preview.replaceChildren();
      const url=emblemChange===undefined?factionEmblemUrl(record):emblemChange?draftPhotoSource(emblemChange):null;
      preview.hidden=!url;remove.hidden=!url;
      if(url){const img=node("img");img.src=url;img.alt="徽章預覽";preview.append(img);}
      choose.textContent=url?"更換徽章":"選擇徽章";
    }
    input.addEventListener("change",async()=>{
      const file=input.files?.[0];input.value="";if(!file||busy)return;
      busy=true;$("saveEntry").disabled=true;choose.disabled=remove.disabled=true;formStatus("正在處理徽章…");
      try{const next=makeOriginalDraft(file);releaseOriginalDraft(emblemChange);emblemChange=next;draw();formStatus("徽章已準備完成，請儲存資料。");}
      catch(err){formStatus(err.message,true);}
      finally{busy=false;$("saveEntry").disabled=false;choose.disabled=remove.disabled=false;}
    });
    tools.append(choose,remove,input,node("small","field-help","支援 JPG、PNG、WebP，透明底會保留；最多一張。"));
    row.append(preview,tools);field.append(label,row);root.append(field);draw();
  }
  function editorValues(kind){
    const fields=Object.fromEntries(fieldsFor(kind).map(([key])=>[key,fieldValue(key)]));
    if(kind==="industries"){fields.mainName=branchEditor?.mainName()||"";fields.branches=JSON.stringify(branchEditor?.read()||[]);}
    return fields;
  }
  function signature(){return JSON.stringify([editorValues(editingKind),editingKind==="factions"&&emblemChange!==undefined,editingKind==="industries"?industryPhotoDrafts.map(p=>[p.previewUrl||p.data,p.caption||"",p.branchKey]):null]);}
  let entryDraft=null,entryTextTabs=null;
  function syncIndustryIntroTabs(){
    if(editingKind==="industries")entryTextTabs?.setTabbed(branchEditor.read().length>0);
  }
  entryForm.addEventListener("input",syncIndustryIntroTabs);
  function openEditor(kind,record=null){
    if(!canEdit()||busy)return;
    if(directoryDrafts[kind]){status("請先儲存或取消名錄排序。",true);return;}
    if(entryDialog.open)return;
    entryDraft?.close();entryDraft=null;
    editing=record;editingKind=kind;busy=false;formStatus();
    const root=$("entryFields");
    // Keep the shared submit button and upload status in the fixed form footer.
    root.replaceChildren();branchEditor=null;releaseOriginalDraft(emblemChange);emblemChange=undefined;industryPhotoDrafts.forEach(releaseOriginalDraft);industryPhotoDrafts=[];
    $("entryEditorTitle").textContent=(record?"編輯":"新增")+ITEM_NAMES[kind];
    $("saveEntry").textContent="儲存";$("deleteEntry").textContent="刪除"+ITEM_NAMES[kind];$("deleteEntry").hidden=!record;
    const basic=node("div","form-grid"+(kind==="factions"?" faction-editor-grid":""));root.append(basic);
    const choices=key=>key==="people"?characters():key==="relatedEvents"?(list.events||[]).filter(e=>e.id!==record?.id).map(e=>archiveMentionTarget("events",e)):[];
    const taggedValue=(key,value)=>kind==="events"&&key==="location"?normalizeLocationChoices(value,locationSuggestions(map.directory())):kind==="events"&&["people","relatedEvents"].includes(key)?tagArchiveChoices(value,choices(key)):kind==="factions"&&key==="base"?normalizeCityScope(value,mapCityOptions(map.directory()).map(p=>p.name)):value;
    const pickMention=(field,key,value,separator)=>{
      const targets=choices(key).filter(t=>t.name===value);
      if(targets.length!==1)return false;
      const token=encodeMentions("#"+value,targets);
      if(!token.startsWith("#["))return false;
      setMentionValue(field,appendMultiValue(getMentionValue(field),token,separator));return true;
    };
    for(const [key,label,max,type,required] of fieldsFor(kind)){
      const inBasic=type!=="textarea"||kind==="factions"&&key==="leader";
      const field=node(type==="textarea"?"textarea":"input"),wrapper=node("label",inBasic?"":"block-label",label);
      if(required)wrapper.append(node("span","required"," *"));
      field.name=key;field.required=Boolean(required);field.spellcheck=false;
      if(type==="textarea"){field.rows=key==="leader"?1:key==="location"?2:4;field.maxLength=max;}
      else{field.type=type;if(type!=="datetime-local")field.maxLength=max;}
      if(key==="people")field.placeholder="點選右側箭頭加入人物，或自行輸入";
      if(key==="relatedEvents")field.placeholder="點選右側箭頭加入事件，或每行輸入一個事件名稱";
      if(key==="time")field.placeholder="例如：2026-12-26 23:30 或劇情時間";
      wrapper.append(field);(inBasic?basic:root).append(wrapper);
      if(kind==="industries"&&key==="owner"){
        const ownerPicker=attachSuggestedInput(field,()=>industryOwnerOptions(list.factions||[],list.industries||[],record,characters().flatMap(characterMemberships),display),{label});
        ensureIndustryOwnershipData().then(()=>{if(field.isConnected)ownerPicker.refresh();});
      }else if(kind==="factions"&&key==="type"){
        attachSuggestedInput(field,()=>orderArchiveEntries("factions",list.factions||[]).map(f=>f.type),{label});
      }else if(kind==="factions"&&key==="base"){
        attachSuggestedInput(field,()=>mapCityOptions(map.directory()).map(p=>p.name),{label,multipleSeparator:"、"});
      }else if(kind==="industries"&&key==="location"){
        attachSuggestedInput(field,()=>locationSuggestions(map.directory()),{label,mention:true});
      }else if(kind==="events"&&key==="location"){
        attachSuggestedInput(field,()=>locationSuggestions(map.directory()),{label,multipleSeparator:"\n"});
      }else if(kind==="events"&&key==="people"){
        attachSuggestedInput(field,()=>orderCharacters(characters()).map(person=>person.name),{label,multipleSeparator:"、",mention:true,onMultiSelect:value=>pickMention(field,key,value,"、")});
      }else if(kind==="events"&&key==="relatedEvents"){
        attachSuggestedInput(field,()=>orderArchiveEntries("events",(list.events||[]).filter(e=>e.id!==record?.id)).map(e=>e.title),{label,multipleSeparator:"\n",mention:true,onMultiSelect:value=>pickMention(field,key,value,"\n")});
      }
      if(type==="textarea"||key==="base"||(kind==="industries"&&key==="location")){initMentionEditor(field);setMentionValue(field,taggedValue(key,record?.[key]||""));}else field.value=record?.[key]||"";
    }
    if(kind==="factions"){const emblemHost=node("div");basic.after(emblemHost);addEmblemEditor(emblemHost,record);}
    if(kind==="industries"){
      const branchHost=node("div");
      basic.after(branchHost);
      branchEditor=createIndustryBranchEditor({container:branchHost,form:entryForm,branches:industryBranches(record),mainName:record?.mainName||"",locations:()=>locationSuggestions(map.directory()),photoTabs:true,includeCommon:false});
      if(!record?.id)appendIndustrySceneSection(root,record);
    }
    entryTextTabs=mountEditorTextTabs(entryForm,ARCHIVE_TEXT_TABS[kind]);
    syncIndustryIntroTabs();
    baseline=signature();
    entryDraft=bindTextDraft({form:entryForm,key:draftKey(kind,record?.id||null),
      read:()=>editorValues(kind),
      write:(values,{discard=false}={})=>{
        for(const [key] of fieldsFor(kind))setMentionValue(entryForm.elements[key],discard?values[key]||"":taggedValue(key,values[key]||""));
        if(kind==="industries"){
          branchEditor.setMainName(values.mainName??record?.mainName??"");
          try{branchEditor.write(JSON.parse(values.branches||"[]"));}catch{branchEditor.write(industryBranches(record));}
          if(discard)for(const photo of industryPhotoDrafts)photo.caption="";
          syncIndustryIntroTabs();
          entryForm.dispatchEvent(new Event("input",{bubbles:true}));
        }
      }});
    openEditorAtTop(entryDialog);
  }
  function mayClose(id){
    if(id==="mapArtEditor")return map.mayCloseArt();
    if(id==="mapPlaceEditor")return map.mayClosePlace();
    if(id==="sceneEditor")return scenes.mayClose();
    if(id==="cgEditor")return cg.mayClose();
    if(id==="cgWorkEditor")return cg.mayCloseWork();
    if(id==="entryEditor"){if(busy)return false;if(editingKind&&signature()!==baseline&&!confirm("尚有未正式儲存的修改，確定離開？文字草稿會保留，尚未儲存的圖片變更不會保留。"))return false;}
    if(id==="eventCommentsDialog"||id==="entryDetail"||id==="entryDetail2"){
      if(id!=="eventCommentsDialog"&&orderBusy)return false;
      const context=id==="eventCommentsDialog"?commentPopup:profileComments.get($(id));
      if(context?.busy)return false;
      if(context?.field?.value.trim()&&!confirm("尚有未送出的留言，確定關閉？"))return false;
    }
    return true;
  }
  entryForm.addEventListener("submit",async e=>{
    e.preventDefault();if(busy||!canEdit()||!editingKind)return;
    busy=true;$("saveEntry").disabled=true;formStatus("正在儲存…");
    const kind=editingKind,body=editorValues(kind);
    if(kind==="industries"){
      body.branches=JSON.parse(body.branches);
      if(!body.branches.length)delete body.branchIntro;
    }
    if(kind==="factions"){body.leader=autoLeaderMentions(body.leader,characters());if(emblemChange!==undefined)body.emblem=emblemChange;}
    if(editing){body.id=editing.id;if(kind==="events"&&editing.sortTime)body.sortTime=editing.sortTime;if(kind==="factions")for(const key of ["size","scope","members"])if(Object.hasOwn(editing,key))body[key]=editing[key];}
    const controls=[...entryForm.querySelectorAll("input,textarea,button,select")].filter(el=>!el.disabled);controls.forEach(el=>el.disabled=true);
    try{
      if(pending[kind])await pending[kind];
      if(kind==="factions"&&emblemChange){body.emblem=await preparePhotoUpload(api,emblemChange,()=>displayPhoto(emblemChange,compressPhoto,640,360000),formStatus);formStatus("正在確認儲存徽章…");}
      if(kind==="industries"&&!editing&&industryPhotoDrafts.length){
        const refs=await stagePhotoBatch(api,industryPhotoDrafts,"/api/scenes/photos/stage",compressPhoto,formStatus);
        const photos=refs.map((ref,i)=>({...ref,caption:(industryPhotoDrafts[i].caption||"").trim(),branchKey:industryPhotoDrafts[i].branchKey||MAIN_SCENE_BRANCH}));
        await ensureIndustryOwnershipData();
        const affiliation=display(body.owner).trim();
        body.sceneDraft={scene:{location:sceneLocation(display(body.location)),mainName:body.mainName,affiliation,branches:body.branches.map(b=>({...b,location:sceneLocation(display(b.location))}))},photos};
        formStatus("正在儲存產業與場景照片…");
      }
      const result=await api("/api/"+kind,{method:"POST",body});
      entryDraft?.complete();entryDraft=null;
      const {emblem,sceneDraft,...textBody}=body;
      const record={...editing,...textBody,...(Object.hasOwn(result,"emblemUrl")?{emblemUrl:result.emblemUrl,emblemOriginalUrl:result.emblemOriginalUrl}:{}),id:result.id,created_at:editing?.created_at||new Date().toISOString()};
      const creating=!editing;
      list[kind]=[...(list[kind]||[]).filter(e=>e.id!==record.id),record];
      status(ITEM_NAMES[kind]+"資料已儲存。");
      await refresh(kind,{keepCachedOnError:true});
      const updated=list[kind]?.find(e=>e.id===record.id)||record;
      if(!list[kind]?.some(e=>e.id===record.id))list[kind]=[...(list[kind]||[]),record];
      if(!creating){
        refreshOpenProfiles(kind,updated);
      }
      render();await closeDialog(entryDialog);
      editing=null;editingKind=null;baseline="";
      if(kind==="industries")await scenes.refresh();

    }
    catch(err){formStatus(err.message,true);if(err.status===401)onUnauthorized();}
    finally{controls.forEach(el=>el.disabled=false);busy=false;$("saveEntry").disabled=false;}
  });
  $("deleteEntry").addEventListener("click",async()=>{
    if(!editing||busy||!canEdit()||!confirm("確定刪除此"+ITEM_NAMES[editingKind]+"？"+(editingKind==="events"?"留言也會一併刪除。":"")))return;
    busy=true;const kind=editingKind;formStatus("正在刪除…");
    try{
      const id=editing.id;await api("/api/"+kind+"/"+id,{method:"DELETE"});
      entryDraft?.complete();entryDraft=null;list[kind]=(list[kind]||[]).filter(e=>e.id!==id);
      status(ITEM_NAMES[kind]+"已刪除。");await refresh(kind,{keepCachedOnError:true});render();
      await closeDialog(entryDialog);
      for(const dialog of profileDialogs()){const current=profileRecords.get(dialog);if(dialog.open&&current?.kind===kind&&current.record.id===id)dialog.close();}
      editing=null;editingKind=null;baseline="";
    }
    catch(err){formStatus(err.message,true);if(err.status===401)onUnauthorized();}
    finally{busy=false;}
  });
  entryDialog.addEventListener("close",()=>{if(!entryDialog.open){entryDraft?.close();entryDraft=null;editing=null;editingKind=null;baseline="";releaseOriginalDraft(emblemChange);industryPhotoDrafts.forEach(releaseOriginalDraft);industryPhotoDrafts=[];}});
  for(const dialog of profileDialogs())dialog.addEventListener("close",()=>{if(!dialog.open){profileRecords.delete(dialog);retireCommentProfile(dialog);}});
  recordSearch.addEventListener("input",()=>{syncSearchIndicator();render();});
  function cancelPageAction(){
    if(active==="map")return map.cancelAction();
    if(active==="scenes")return scenes.cancelAction();
    if(active==="cg")return cg.cancelAction();
    if(active==="characters")return false;
    if(!eventSearchPanel.hidden){
      recordSearch.value="";syncSearchIndicator();setEventSearchOpen(false);render();return true;
    }
    if(expanded){
      if(canCloseExpanded()){
        const id=expanded.id;clearExpanded();render();
        [...$("recordList").querySelectorAll("[data-entry-id]")].find(card=>card.dataset.entryId===id)?.focus({preventScroll:true});
      }
      return true;
    }
    if(recordSearch.value){recordSearch.value="";syncSearchIndicator();render();return true;}
    if(active==="industries"||active==="factions"){
      const group=document.activeElement?.closest(".archive-category-panel");
      const heading=group?.querySelector(".industry-group-heading[aria-expanded=true]");
      if(heading&&!heading.disabled){heading.click();return true;}
    }
    return false;
  }
  function cancelModalEditor(){
    entryDraft?.close();entryDraft=null;void closeDialog(entryDialog);editing=null;editingKind=null;baseline="";
  }
  $("newArchiveEntry").addEventListener("click",()=>{if(active==="scenes")scenes.openEditor();else if(active==="cg")cg.openEditor();else if(active!=="characters"&&active!=="map")openEditor(active);});
  let galleryCounts={};
  async function loadGalleryCounts(){
    try{galleryCounts=await api("/api/gallery-counts");}
    catch{return;} // Keep unknown totals as dashes until each gallery loads.
    onCounts?.();
  }
  function count(kind){
    if(kind==="map")return map.count()??"—";
    if(kind==="scenes"||kind==="cg"){
      const current=kind==="scenes"?scenes.count():cg.count();
      return current??galleryCounts[kind]??"—";
    }
    return list[kind]?.length??"—";
  }
  return {activate,leaveForWelcome,render,characterGroupOrder,characterSuggestions:field=>[...(characterGroupOrder()[field]||[]),...characters().flatMap(c=>characterFieldGroups(c,field))],mayClose,cancelOrder,cancelPageAction,cancelModalEditor,cancelCategoryMenu:()=>false,refresh,refreshMap:map.refresh,lookupCity,orderPanel,lookupFaction,openFaction,refreshMembers,targets,openTarget,relatedEvents,showEntry,count,loadGalleryCounts,initial:()=>activate(new URL(location.href).searchParams.get("tab")||"characters",{updateUrl:false})};
}



