// Preserve the original Markdown in the form textarea while displaying block styles inline.
export function markdownBlock(line){
  const match=String(line).match(/^(#{1,3}|-#|>|-) +/);
  return {prefix:match?.[0]||"",kind:({"#":"h1","##":"h2","###":"h3",">":"quote","-#":"subtext","-":"list"})[match?.[1]]||"plain",text:String(line).slice(match?.[0].length||0)};
}
// Split a visual line into ordinary text and recognized archive references. Offsets
// remain in original Markdown coordinates, including the hidden block prefix.
export function markdownMentionSegments(text,offset,refs=[]){
  const end=offset+text.length,out=[];let cursor=offset;
  for(const ref of refs){
    if(ref.start<cursor||ref.end>end||ref.start>=end||ref.end<=ref.start)continue;
    if(ref.start>cursor)out.push({text:text.slice(cursor-offset,ref.start-offset),mention:false});
    out.push({text:text.slice(ref.start-offset,ref.end-offset),mention:true});cursor=ref.end;
  }
  if(cursor<end)out.push({text:text.slice(cursor-offset),mention:false});
  return out;
}
export function createMarkdownEditor(field,{getMentions=()=>[]}={}){
  const doc=field.ownerDocument,view=doc.createElement("div");
  view.className="markdown-editor";view.dataset.field=field.name;
  view.contentEditable="plaintext-only";view.setAttribute("role","textbox");view.setAttribute("aria-multiline","true");view.setAttribute("aria-label",field.getAttribute("aria-label")||field.closest("label")?.textContent.trim()||field.name);
  view.setAttribute("aria-placeholder",field.placeholder||"");view.dataset.placeholder=field.placeholder||"";
  view.spellcheck=field.spellcheck;view.style.setProperty("--editor-rows",String(Math.max(1,field.rows)));
  field.hidden=true;field.after(view);
  let composing=false,last=field.value,history=[],future=[],restoring=false;
  const normalized=s=>s.replace(/\r\n?/g,"\n").replace(/\u00a0/g," ");
  const rows=()=>Array.from(view.children);
  function render(raw){
    const top=view.scrollTop,fragment=doc.createDocumentFragment(),refs=getMentions(raw);let offset=0;
    for(const line of raw.split("\n")){
      const block=markdownBlock(line),row=doc.createElement("div");
      row.className="markdown-editor-line markdown-editor-"+block.kind;row.dataset.prefix=block.prefix;
      for(const part of markdownMentionSegments(block.text,offset+block.prefix.length,refs)){
        if(part.mention){const span=doc.createElement("span");span.className="markdown-editor-mention";span.textContent=part.text;row.append(span);}
        else row.append(doc.createTextNode(part.text));
      }
      if(!block.text)row.append(doc.createElement("br"));
      fragment.append(row);offset+=line.length+1;
    }
    view.replaceChildren(fragment);view.scrollTop=top;view.dataset.empty=String(raw==="");
  }
  function rowText(row){return normalized(row.textContent||"");}
  function read(){
    // Native typing keeps each block as a direct child; Enter and paste are handled below.
    return Array.from(view.childNodes,n=>n.nodeType===1?(n.dataset.prefix||"")+rowText(n):normalized(n.textContent||"")).join("\n");
  }
  function rawOffset(node,offset){
    const all=Array.from(view.childNodes);
    if(node===view){let n=0;for(let i=0;i<Math.min(offset,all.length);i++)n+=(all[i].dataset?.prefix||"").length+rowText(all[i]).length+1;return Math.min(read().length,n);}
    let row=node;while(row&&row.parentNode!==view)row=row.parentNode;
    if(!row)return 0;
    let start=0;for(const r of all){if(r===row)break;start+=(r.dataset?.prefix||"").length+rowText(r).length+1;}
    if(row.nodeType!==1)return start+offset;
    const range=doc.createRange();range.selectNodeContents(row);range.setEnd(node,offset);
    return start+(row.dataset.prefix||"").length+normalized(range.toString()).length;
  }
  function selection(){
    const sel=doc.getSelection();if(!sel?.rangeCount||!view.contains(sel.anchorNode)||!view.contains(sel.focusNode))return {start:field.value.length,end:field.value.length};
    const a=rawOffset(sel.anchorNode,sel.anchorOffset),b=rawOffset(sel.focusNode,sel.focusOffset);let start=Math.min(a,b),end=Math.max(a,b);
    if(start!==end&&read().slice(start,end).includes("\n")){const lineStart=start===0?0:read().lastIndexOf("\n",start-1)+1;const block=markdownBlock(read().slice(lineStart).split("\n")[0]);if(start===lineStart+block.prefix.length)start=lineStart;}
    return {start,end};
  }
  function point(index){
    let start=0;const all=rows();
    for(let i=0;i<all.length;i++){
      const row=all[i],prefix=row.dataset.prefix||"",text=rowText(row),end=start+prefix.length+text.length;
      if(index<=end||i===all.length-1){
        const offset=Math.max(0,Math.min(text.length,index-start-prefix.length));
        const walker=doc.createTreeWalker(row,4);let remain=offset,node;
        while(node=walker.nextNode()){if(remain<=node.length)return [node,remain];remain-=node.length;}
        return [row,0];
      }start=end+1;
    }return [view,0];
  }
  function setSelection(start,end=start){
    const range=doc.createRange(),a=point(start),b=point(end),sel=doc.getSelection();range.setStart(...a);range.setEnd(...b);sel.removeAllRanges();sel.addRange(range);
  }
  function dispatch(){field.dispatchEvent(new Event("input",{bubbles:true}));}
  function compatible(raw){
    const lines=raw.split("\n"),refs=getMentions(raw);let offset=0;
    return view.childNodes.length===lines.length&&rows().length===lines.length&&rows().every((row,i)=>{
      const b=markdownBlock(lines[i]),expected=markdownMentionSegments(b.text,offset+b.prefix.length,refs);
      offset+=lines[i].length+1;
      if(row.dataset.prefix!==b.prefix||rowText(row)!==b.text)return false;
      let cursor=0;const actual=[];
      for(const child of row.childNodes){
        const text=normalized(child.textContent||"");
        if(child.nodeType===1&&child.classList.contains("markdown-editor-mention"))actual.push([cursor,text]);
        cursor+=text.length;
      }
      cursor=0;const wanted=[];
      for(const part of expected){if(part.mention)wanted.push([cursor,part.text]);cursor+=part.text.length;}
      return JSON.stringify(actual)===JSON.stringify(wanted);
    });
  }
  function update(raw,start,end=start,{record=true,emit=true,force=false}={}){
    raw=normalized(raw);
    if(field.maxLength>=0&&raw.length>field.maxLength){raw=raw.slice(0,field.maxLength);start=Math.min(start,raw.length);end=Math.min(end,raw.length);}
    const old=last;
    if(record&&!restoring&&old!==raw){history.push({raw:old,caret:Math.min(start,old.length)});if(history.length>100)history.shift();future=[];}
    last=raw;field.value=raw;
    if(force||!compatible(raw)){render(raw);if(doc.activeElement===view)setSelection(start,end);}
    view.dataset.empty=String(raw==="");
    if(emit&&old!==raw)dispatch();
  }
  function replace(start,end,text){const raw=field.value;const value=raw.slice(0,start)+text+raw.slice(end),caret=start+text.length;update(value,caret,caret,{force:true});}
  function input(){if(composing)return;const pos=selection();update(read(),pos.start,pos.end);}
  view.addEventListener("input",input);
  view.addEventListener("click",e=>e.preventDefault());
  view.addEventListener("compositionstart",()=>{composing=true;});
  view.addEventListener("compositionend",()=>{composing=false;input();});
  view.addEventListener("paste",e=>{if(field.disabled||field.readOnly)return;e.preventDefault();const pos=selection();replace(pos.start,pos.end,normalized(e.clipboardData?.getData("text/plain")||""));});
  view.addEventListener("drop",e=>e.preventDefault());
  view.addEventListener("beforeinput",e=>{
    if(composing||e.isComposing||field.disabled||field.readOnly)return;
    const type=e.inputType,pos=selection(),raw=field.value;
    if(type==="insertParagraph"||type==="insertLineBreak"){e.preventDefault();replace(pos.start,pos.end,"\n");return;}
    if(type==="deleteContentBackward"||type==="deleteContentForward"){
      if(pos.start!==pos.end&&raw.slice(pos.start,pos.end).includes("\n")){e.preventDefault();replace(pos.start,pos.end,"");return;}
      if(pos.start!==pos.end)return;
      const lineStart=raw.lastIndexOf("\n",pos.start-1)+1,block=markdownBlock(raw.slice(lineStart).split("\n")[0]);
      if(type==="deleteContentBackward"&&block.prefix&&pos.start===lineStart+block.prefix.length){e.preventDefault();replace(lineStart,pos.start,"");return;}
      if(type==="deleteContentBackward"&&pos.start===lineStart&&lineStart>0){e.preventDefault();replace(lineStart-1,lineStart,"");return;}
      if(type==="deleteContentForward"&&raw[pos.start]==="\n"){const next=markdownBlock(raw.slice(pos.start+1).split("\n")[0]);e.preventDefault();replace(pos.start,pos.start+1+next.prefix.length,"");return;}
    }
  });
  view.addEventListener("keydown",e=>{
    if(composing||e.isComposing||!(e.ctrlKey||e.metaKey))return;
    const undo=e.key.toLowerCase()==="z"&&!e.shiftKey,redo=e.key.toLowerCase()==="y"||e.key.toLowerCase()==="z"&&e.shiftKey;
    if(!undo&&!redo)return;e.preventDefault();
    const from=undo?history:future,to=undo?future:history,step=from.pop();if(!step)return;
    to.push({raw:field.value,caret:selection().start});restoring=true;update(step.raw,step.caret,step.caret,{record:false,force:true});restoring=false;
  });
  function sync(){last=field.value;history=[];future=[];render(last);}
  field.addEventListener("archive-value-change",sync);
  field.addEventListener("invalid",e=>{e.preventDefault();view.focus();view.setAttribute("aria-invalid","true");});
  view.addEventListener("input",()=>view.removeAttribute("aria-invalid"));
  const updateDisabled=()=>{view.contentEditable=field.disabled||field.readOnly?"false":"plaintext-only";view.setAttribute("aria-disabled",String(field.disabled));};
  new MutationObserver(updateDisabled).observe(field,{attributes:true,attributeFilter:["disabled","readonly"]});updateDisabled();
  render(last);
  return {view,selection,select(start,end=start){view.focus();setSelection(start,end);},setRaw(raw,caret){view.focus();update(raw,caret,caret,{force:true,emit:false});}};
}
