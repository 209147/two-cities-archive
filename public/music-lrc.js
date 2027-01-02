export const MUSIC_LYRIC_LIMIT=12000;
export function parseMusicLrc(value){
  const text=typeof value==="string"?value.replace(/^\uFEFF/,""):"";
  const suppliedOffset=Number(text.match(/^\s*\[offset:([+-]?\d+)\]\s*$/mi)?.[1]||0);
  const offset=Number.isSafeInteger(suppliedOffset)&&Math.abs(suppliedOffset)<=86400000?suppliedOffset:0;
  const cues=new Map();
  for(const raw of text.split(/\r?\n/)){
    let line=raw.trim(),times=[];
    const tag=/^\[(\d{1,4}):([0-5]\d)(?:[.:](\d{1,3}))?\]/;
    for(let match; (match=tag.exec(line));){
      const [,min,sec,fraction=""]=match;
      times.push(Math.max(0,(Number(min)*60+Number(sec))*1000+Number(fraction.padEnd(3,"0"))+offset));
      line=line.slice(match[0].length);
    }
    for(const time of times)cues.set(time,line.trim());
  }
  return [...cues].sort((a,b)=>a[0]-b[0]).map(([time,text])=>({time,text}));
}
