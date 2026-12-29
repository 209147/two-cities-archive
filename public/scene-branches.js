import {sceneLocation} from "./scene-regions.js";
export const MAIN_SCENE_BRANCH="main", UNASSIGNED_SCENE_BRANCH="unassigned", COMMON_SCENE_BRANCH="common";
export const sceneBranchKey=b=>b.key||"legacy:"+JSON.stringify([String(b.name||"").trim(),sceneLocation(b.location)]);
const shortName=(record,b)=>String(b.name||"").trim().replace(new RegExp("^"+String(record.name||"").replace(/[.*+?^$${}()|[\]\\]/g,"\\$&")+"[・．·\\s]+","i"),"");
export function sceneBranchOptions(record){
  const branches=(record.branches||[]).filter(b=>b?.name?.trim()&&b?.location?.trim());
  const city=sceneLocation(record.location).split("・")[0].replace(/市$/,"");
  const suffix=branches.map(b=>shortName(record,b)).map(n=>n.match(/(館|旗艦店|分店|店|分部)$/)?.[1]).find(s=>s==="館");
  return [{key:MAIN_SCENE_BRANCH,name:String(record.mainName||"").trim()?shortName(record,{name:record.mainName}):suffix?city+"館":"主要據點",location:sceneLocation(record.location)},...branches.map(b=>({key:sceneBranchKey(b),name:shortName(record,b),location:sceneLocation(b.location)})),{key:COMMON_SCENE_BRANCH,name:"通用背景",location:""}];
}
const normalize=s=>String(s||"").normalize("NFKC").replace(/[\s・．·。:：—－-]/g,"").toLocaleLowerCase();
export function inferScenePhotoBranch(record,photo){
  const options=sceneBranchOptions(record);
  if(photo.branchKey!==undefined&&photo.branchKey!==null)return options.some(b=>b.key===photo.branchKey)?photo.branchKey:UNASSIGNED_SCENE_BRANCH;
  if(options.length===2)return MAIN_SCENE_BRANCH;
  const caption=normalize(photo.caption);
  if(!caption)return UNASSIGNED_SCENE_BRANCH;
  const matches=options.filter(b=>b.key!==COMMON_SCENE_BRANCH&&b.name!=="主要據點"&&normalize(b.name)&&caption.startsWith(normalize(b.name)));
  return matches.length===1?matches[0].key:UNASSIGNED_SCENE_BRANCH;
}
export function scenePhotoGroups(record){
  const options=sceneBranchOptions(record),photos=record.photos||[];
  const groups=options.map(b=>({...b,photos:[]}));
  const other={key:UNASSIGNED_SCENE_BRANCH,name:"未分類",location:"",photos:[]};
  for(const photo of photos)(groups.find(b=>b.key===inferScenePhotoBranch(record,photo))||other).photos.push(photo);
  if(other.photos.length)groups.splice(groups.length-1,0,other);
  return groups;
}
