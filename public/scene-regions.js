export const SCENE_PHOTO_LIMIT=16;
// Shared by the directory and its order-validation API.
const cities=["京川市","臨港市","青陵市","檳州市"];
export function sceneLocation(value){
  const location=String(value||"").trim();
  const city=cities.find(name=>location.startsWith(name))||location.match(/^(.+?市)[\s・·．•‧･∙⋅.﹒／/，、-]/)?.[1];
  if(city){
    const district=location.slice(city.length).replace(/^[\s・·．•‧･∙⋅.﹒／/，、-]+/,"").trim();
    return district?city+"・"+district:city;
  }
  return location||"未設定所在地";
}
export function sceneRegionNames(record){
  return [...new Set([sceneLocation(record.location),...(Array.isArray(record.branches)?record.branches:[]).filter(branch=>typeof branch?.location==="string"&&branch.location.trim()).map(branch=>sceneLocation(branch.location))])];
}
