const collator = new Intl.Collator("zh-Hant-TW-u-co-zhuyin",{numeric:true,sensitivity:"variant"});
export const compareNames = (a,b) => collator.compare(String(a||""),String(b||""));
export const zoomValue = v=>typeof v==="number"&&Number.isFinite(v)?Math.min(300,Math.max(100,v)):100;
export function coverGeometry(width,height,naturalWidth,naturalHeight,zoom){
  const scale=Math.max(width/naturalWidth,height/naturalHeight)*zoomValue(zoom)/100;
  return {overX:Math.max(0,naturalWidth*scale-width),overY:Math.max(0,naturalHeight*scale-height)};
}
const markers=[["***","strong-em"],["**","strong"],["__","u"],["~~","s"],["*","em"],["_","em"],["`","code"]];
export function parseInline(text,refs=[],offset=0,depth=0){
  const out=[],startRefs=new Map(refs.map(r=>[r.start-offset,r]));
  let pos=0,plain="";
  const flush=()=>{if(plain){out.push({type:"text",text:plain});plain="";}};
  while(pos<text.length){
    const ref=startRefs.get(pos);
    if(ref&&ref.end-offset<=text.length){
      flush();out.push({type:"mention",ref,text:text.slice(pos,ref.end-offset)});pos=ref.end-offset;continue;
    }
    if(text[pos]==="\\"&&/[\\*_~`]/.test(text[pos+1]||"")){plain+=text[pos+1];pos+=2;continue;}
    let matched=false;
    if(depth<12)for(const [mark,type] of markers){
      if(!text.startsWith(mark,pos)||!text[pos+mark.length]||/\s/.test(text[pos+mark.length]))continue;
      if(mark==="_"&&/[A-Za-z0-9]/.test(text[pos-1]||""))continue;
      let end=text.indexOf(mark,pos+mark.length);
      while(end!==-1&&(end===pos+mark.length||/\s/.test(text[end-1])||text[end-1]==="\\"||startRefs.has(end)||refs.some(r=>r.start-offset<end&&r.end-offset>end)))end=text.indexOf(mark,end+mark.length);
      if(end<0)continue;
      flush();
      const content=text.slice(pos+mark.length,end);
      out.push({type,children:type==="code"?[{type:"text",text:content}]:parseInline(content,refs,offset+pos+mark.length,depth+1)});
      pos=end+mark.length;matched=true;break;
    }
    if(!matched){plain+=text[pos];pos++;}
  }
  flush();return out;
}
