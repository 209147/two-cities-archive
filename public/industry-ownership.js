// Ownership follows explicit names in the archive, not free-text biographies.
// The legacy alias keeps existing records usable until their group receives an industry profile.
const LEGACY_FACTIONS=new Map([["盛方集團","盛方會"]]);
const clean=value=>String(value||"").trim();
const named=(entries,name)=>entries.filter(entry=>clean(entry.name)===name);
const identity=value=>value;

export function resolveIndustryOwner(factions,industries,owner,format=identity,excludeId=null){
  const name=clean(format(owner));
  if(!name||name==="中立")return undefined;
  const direct=named(factions,name);
  if(direct.length)return direct.length===1?{kind:"factions",record:direct[0]}:undefined;
  const groups=named(industries,name);
  if(groups.length)return groups.length===1&&(!excludeId||groups[0].id!==excludeId)?{kind:"industries",record:groups[0]}:undefined;
  const alias=LEGACY_FACTIONS.get(name),matches=alias?named(factions,alias):[];
  return matches.length===1?{kind:"factions",record:matches[0]}:undefined;
}
function traceIndustryOwnership(factions,industries,owner,format){
  const visited=new Set();
  let name=clean(format(owner));
  while(name){
    if(name==="中立")return {neutral:true};
    if(visited.has(name))return undefined;
    visited.add(name);
    const target=resolveIndustryOwner(factions,industries,name);
    if(!target)return undefined;
    if(target.kind==="factions")return target;
    name=clean(format(target.record.owner));
    // A registered group is authoritative. Only an empty parent may use the old alias.
    if(!name){
      const alias=LEGACY_FACTIONS.get(clean(target.record.name)),matches=alias?named(factions,alias):[];
      return matches.length===1?{kind:"factions",record:matches[0]}:undefined;
    }
  }
}
export function resolveIndustryFaction(factions,owner,industries=[],format=identity){
  return traceIndustryOwnership(factions,industries,owner,format)?.record;
}
export function industrySceneAffiliation(factions,owner,industries=[],format=identity){
  const target=traceIndustryOwnership(factions,industries,owner,format);
  return target?.neutral?"中立":target?.record?.name||"";
}
export function industryOwnerOptions(factions,industries,record,extra=[],format=identity){
  const names=[...extra,...factions.map(f=>f.name),...industries.map(i=>format(i.owner)),...industries.filter(i=>!record||i.id!==record.id).map(i=>i.name),"中立"];
  return [...new Set(names.map(clean).filter(Boolean))].filter(name=>!record||name!==clean(record.name)||named(factions,name).length===1);
}
