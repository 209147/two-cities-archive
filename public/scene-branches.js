import {sceneLocation} from "./scene-regions.js?v=20270101-linked-scenes";
export const MAIN_SCENE_BRANCH="main", UNASSIGNED_SCENE_BRANCH="unassigned", COMMON_SCENE_BRANCH="common";
// Preserve saved photo assignments for old branches that predate stable IDs.
export const sceneBranchKey=b=>b.key||"legacy:"+JSON.stringify([String(b.name||"").trim(),sceneLocation(b.location)]);
const shortName=(record,b)=>String(b.name||"").trim().replace(new RegExp("^"+String(record.name||"").replace(/[.*+?^$${}()|[\]\\]/g,"\\$&")+"[・．·\\s]+","i"),"");
export function sceneBranchOptions(record,includeIncomplete=false){
  const branches=(record.branches||[]).filter(b=>b&&(includeIncomplete||b.name?.trim()&&b.location?.trim()));
  const city=sceneLocation(record.location).split("・")[0].replace(/市$/,"");
  const suffix=branches.map(b=>shortName(record,b)).map(n=>n.match(/(館|旗艦店|分店|店|分部)$/)?.[1]).find(s=>s==="館");
  return [{key:MAIN_SCENE_BRANCH,name:String(record.mainName||"").trim()?shortName(record,{name:record.mainName}):suffix?city+"館":"主要據點",location:sceneLocation(record.location)},...branches.map((b,i)=>({key:sceneBranchKey(b),name:shortName(record,b)||"新據點 "+(i+1),location:sceneLocation(b.location)})),{key:COMMON_SCENE_BRANCH,name:"通用背景",location:""}];
}
const normalize=s=>String(s||"").normalize("NFKC").replace(/[\s・．·。:：—－-]/g,"").toLocaleLowerCase();
export function inferScenePhotoBranch(record,photo,options=sceneBranchOptions(record)){
  if(photo.branchKey!==undefined&&photo.branchKey!==null){
    if(options.some(b=>b.key===photo.branchKey))return photo.branchKey;
    if(photo.branchKey.startsWith("legacy:")){
      try{
        const [name,location]=JSON.parse(photo.branchKey.slice(7)),key=sceneBranchKey({name,location});
        if(options.some(b=>b.key===key))return key;
      }catch{}
    }
    return COMMON_SCENE_BRANCH;
  }
  if(options.length===2)return MAIN_SCENE_BRANCH;
  const caption=normalize(photo.caption);
  if(!caption)return COMMON_SCENE_BRANCH;
  const matches=options.filter(b=>b.key!==COMMON_SCENE_BRANCH&&b.name!=="主要據點"&&normalize(b.name)&&caption.startsWith(normalize(b.name)));
  return matches.length===1?matches[0].key:COMMON_SCENE_BRANCH;
}
export function scenePhotoGroups(record){
  const options=sceneBranchOptions(record),photos=record.photos||[];
  const groups=options.map(b=>({...b,photos:[]}));
  for(const photo of photos)(groups.find(b=>b.key===inferScenePhotoBranch(record,photo,options))||groups.at(-1)).photos.push(photo);
  return groups;
}

// For presentation only: a single-location scene has one gallery even if legacy photos
// carry a common/removed-branch key. Keep all original photo objects and assignments.
export function sceneDisplayGroups(record){
  if((record.branches||[]).some(b=>b?.name?.trim()&&b?.location?.trim()))return scenePhotoGroups(record);
  const [main]=sceneBranchOptions(record);
  return [{...main,photos:record.photos||[]}];
}
