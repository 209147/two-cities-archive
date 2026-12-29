import {characterMemberships} from "./character-affiliations.js?v=20261230-affiliations";
import {decodeMentions,findMentions} from "./mentions.js?v=20261227-cross-archive";
import {placeKey,placeRelations} from "./map-places.js?v=20261230-character-affiliations";

const KINDS=["characters","map","factions","industries","events"];
const SINGULAR={characters:"character",factions:"faction",industries:"industry",events:"event"};
const TEXT_FIELDS={
  characters:["role","persona","appearance","personality","bio","relations","family","faction"],
  factions:["leader","intro","history","structure","outposts"],
  industries:["owner","intro"],
  events:["people","relatedEvents","background","details","otherRelated"],
  map:["intro","details"]
};
export const recordKey=(kind,record)=>kind+":"+(kind==="map"?placeKey(record):record.id);
const title=(kind,r)=>kind==="events"?r.title:r.name;
const escapeRegex=s=>s.replace(/[.*+?^$${}()|[\]\\]/g,"\\$&");

// Relationships are direct and reciprocal; sharing a city or a faction does not
// imply that every member knows every other member or participated in an event.
export function archiveRelations(data,places,resolveOwner){
  const records={...data,map:places};
  const entries=KINDS.flatMap(kind=>(records[kind]||[]).map(record=>({kind,record,key:recordKey(kind,record),name:title(kind,record)})));
  const graph=new Map(entries.map(e=>[e.key,new Set()]));
  const connect=(a,b)=>{if(a===b||!graph.has(a)||!graph.has(b))return;graph.get(a).add(b);graph.get(b).add(a);};
  const targets=entries.filter(e=>e.kind!=="map").map(e=>({id:e.record.id,name:e.name,kind:SINGULAR[e.kind]}));
  // Match only unique known names, longest first. Pinned mentions still resolve by ID.
  const byName=new Map();
  for(const e of entries.filter(e=>e.kind!=="map"&&e.name?.trim().length>=2)){
    const name=e.name.trim();if(!byName.has(name))byName.set(name,[]);byName.get(name).push(e);
  }
  const names=[...byName.keys()].sort((a,b)=>b.length-a.length);
  const pattern=names.length?new RegExp(names.map(escapeRegex).join("|"),"gu"):null;
  const byTarget=new Map(entries.filter(e=>SINGULAR[e.kind]).map(e=>[SINGULAR[e.kind]+":"+e.record.id,e]));
  for(const e of entries){
    for(const field of TEXT_FIELDS[e.kind]||[]){
      const value=String(e.record[field]||"");
      if(!value)continue;
      const decoded=decodeMentions(value,targets),refs=findMentions(decoded.text,targets,decoded.refs);
      let plain=decoded.text;
      for(const ref of [...refs].reverse()){
        const linked=byTarget.get((ref.kind||"character")+":"+ref.id);
        if(linked)connect(e.key,linked.key);
        plain=plain.slice(0,ref.start)+" ".repeat(ref.end-ref.start)+plain.slice(ref.end);
      }
      // Dedicated family/faction and owner fields use exact matching, not fragments.
      if(["family","faction","owner"].includes(field))continue;
      if(pattern)for(const m of plain.matchAll(pattern)){
        const name=m[0],match=byName.get(name);
        if(match.length!==1)continue;
        if(/^[A-Za-z0-9_]/.test(name)&&/[A-Za-z0-9_]/.test(plain[m.index-1]||""))continue;
        if(/[A-Za-z0-9_]$/.test(name)&&/[A-Za-z0-9_]/.test(plain[m.index+name.length]||""))continue;
        connect(e.key,match[0].key);
      }
    }
  }
  for(const c of data.characters||[]){
    for(const name of characterMemberships(c)){
      const matches=(data.factions||[]).filter(f=>f.name?.trim()===String(name||"").trim()&&name);
      if(matches.length===1)connect(recordKey("characters",c),recordKey("factions",matches[0]));
    }
  }
  for(const i of data.industries||[]){
    const f=resolveOwner?.(data.factions||[],i.owner);
    if(f)connect(recordKey("industries",i),recordKey("factions",f));
  }
  for(const p of places){
    const k=recordKey("map",p);
    for(const [kind,related] of Object.entries(placeRelations(p,places,data)))
      for(const r of related)connect(k,recordKey(kind,r));
    if(p.city){const city=places.find(x=>!x.city&&x.name===p.city);if(city)connect(k,recordKey("map",city));}
  }
  return (kind,record)=>{
    const links=graph.get(recordKey(kind,record))||new Set();
    return Object.fromEntries(KINDS.map(k=>[k,entries.filter(e=>e.kind===k&&links.has(e.key)).map(e=>e.record)]));
  };
}
