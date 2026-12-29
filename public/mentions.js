const tokenPattern = /#\[([^\]\r\n]*)\]\((character|faction|industry|event):([0-9a-f-]{36})\)/gi;
const validId = id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const kindOf = target => target.kind || "character";
const lookup = (characters,id,kind) => characters.find(c=>c.id===id&&kindOf(c)===kind);
const token = (name,id,kind='character') => '#['+encodeURIComponent(name)+']('+kind+':'+id+')';

export function decodeMentions(value,characters){
  let text='',cursor=0;const refs=[];
  for(const m of String(value||'').matchAll(tokenPattern)){
    if(!validId(m[3]))continue;
    let oldName;try{oldName=decodeURIComponent(m[1]);}catch{continue;}
    if(!oldName)continue;
    text+=value.slice(cursor,m.index);
    const name=lookup(characters,m[3],m[2].toLowerCase())?.name||oldName,start=text.length;
    text+='#'+name;
    refs.push({start,end:text.length,id:m[3],name,...(m[2].toLowerCase()==="character"?{}:{kind:m[2].toLowerCase()})});
    cursor=m.index+m[0].length;
  }
  text+=String(value||'').slice(cursor);
  return {text,refs};
}

export function updateRefs(oldText,newText,refs){
  if(oldText===newText)return refs;
  let start=0,end=0;
  while(start<oldText.length&&start<newText.length&&oldText[start]===newText[start])start++;
  while(end<oldText.length-start&&end<newText.length-start&&oldText[oldText.length-1-end]===newText[newText.length-1-end])end++;
  const oldEnd=oldText.length-end,delta=newText.length-oldText.length;
  return refs.flatMap(r=>r.end<=start?[r]:r.start>=oldEnd?[{...r,start:r.start+delta,end:r.end+delta}]:[]);
}

export function findMentions(text,characters,refs=[]){
  const matches=[],byStart=new Map(refs.map(r=>[r.start,r]));
  const names=characters.filter(c=>c.name&&validId(c.id)).sort((a,b)=>b.name.length-a.name.length);
  for(let i=0;i<text.length;i++){
    if(text[i]!=='#'||text[i-1]==='#'||text[i+1]==='#'||/\s/.test(text[i+1]||''))continue;
    const pinned=byStart.get(i);
    if(pinned&&text.slice(i,pinned.end)==='#'+pinned.name){matches.push({...pinned});i=pinned.end-1;continue;}
    const match=names.find(c=>text.startsWith('#'+c.name,i));
    if(!match)continue;
    // Identical names require choosing a specific character from the suggestion list.
    if(names.filter(c=>c.name===match.name).length!==1)continue;
    // Avoid treating an English name as a partial match of a longer English word.
    const end=i+1+match.name.length;
    if(/[A-Za-z0-9_]$/.test(match.name)&&/[A-Za-z0-9_]/.test(text[end]||''))continue;
    matches.push({start:i,end,id:match.id,name:match.name,...(kindOf(match)==="character"?{}:{kind:kindOf(match)})});i=end-1;
  }
  return matches;
}

export function encodeMentions(text,characters,refs=[]){
  let result='',cursor=0;
  for(const r of findMentions(text,characters,refs)){
    result+=text.slice(cursor,r.start)+token(r.name,r.id,r.kind);cursor=r.end;
  }
  return result+text.slice(cursor);
}

export function suggestionQuery(text,caret){
  const before=text.slice(0,caret),start=before.lastIndexOf('#');
  if(start<0||before[start-1]==='#')return null;
  const query=before.slice(start+1);
  if(/[\s#，。！？、；：,.!?;:()（）「」【】]/u.test(query))return null;
  return {start,end:caret,query};
}

// Leader fields are names rather than prose: only complete, uniquely matched
// delimited names are auto-linked, never partial substrings or duplicate names.
const leaderSeparator=/[、，,；;\r\n]/;
export function findPlainLeaderMentions(text,characters){
  const out=[];let offset=0;
  for(const part of String(text||"").split(/([、，,；;\r\n])/)){
    const name=part.trim(),matches=name&&!leaderSeparator.test(part)?characters.filter(c=>kindOf(c)==="character"&&c.name?.trim()===name):[];
    if(matches.length===1&&validId(matches[0].id)){
      const start=offset+part.match(/^\s*/)[0].length;out.push({start,end:start+name.length,id:matches[0].id,name:matches[0].name});
    }
    offset+=part.length;
  }
  return out;
}
export function leaderSuggestionQuery(text,caret){
  const value=String(text||""),position=Math.max(0,Math.min(value.length,caret)),before=value.slice(0,position),after=value.slice(position);
  const segmentStart=before.search(/[^、，,；;\r\n]*$/),rest=after.search(leaderSeparator),segmentEnd=rest<0?value.length:position+rest;
  const segment=value.slice(segmentStart,segmentEnd),start=segmentStart+segment.match(/^\s*/)[0].length,end=segmentEnd-segment.match(/\s*$/)[0].length;
  const query=value.slice(start,position).trim();if(!query||query.includes("#")||position<start)return null;
  return {start,end:Math.max(position,end),query,plain:true};
}
