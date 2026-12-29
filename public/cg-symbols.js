// Curated Unicode symbols: editable plain text, no external library or image dependency.
export const CG_SYMBOL_GROUPS=[
  {name:"愛心",symbols:["♡","♥","❥","ღ","ෆ","ʚ♡ɞ","୨୧","꒰♡꒱","₊˚⊹♡","♡‧₊˚"]},
  {name:"星光・花朵",symbols:["✧","✦","☆","★","⋆","⟡","✿","❀","❁","❦","⚘","₊˚⊹","⋆｡˚","✧˖°"]},
  {name:"裝飾",symbols:["☾","☽","☁","♫","♬","∞","ꕤ","꒰ა ♡ ໒꒱","・｡・","──♡──","⊹ ࣪ ˖"]},
  {name:"可愛顏文字",symbols:["ฅ^•ﻌ•^ฅ","=^･ω･^=","(ฅ'ω'ฅ)","(=^･^=)","(｡･ω･｡)","(˶ᵔ ᵕ ᵔ˶)","(づ♡ ᵕ ♡)づ","(๑˃̵ᴗ˂̵)","(♡˙︶˙♡)","(๑•̀ㅂ•́)و"]}
];
const symbols=[...new Set(CG_SYMBOL_GROUPS.flatMap(group=>group.symbols))].sort((a,b)=>b.length-a.length);
const escapeRegex=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const emojiAtom=String.raw`\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?`;
const pattern=new RegExp([...symbols.filter(s=>s.length>1).map(escapeRegex),emojiAtom+String.raw`(?:\u200D`+emojiAtom+")*",...symbols.filter(s=>s.length===1).map(escapeRegex)].join("|"),"gu");

export function cgTextParts(text){
  const source=String(text??""),parts=[];let last=0;
  for(const match of source.matchAll(pattern)){
    if(match.index>last)parts.push({text:source.slice(last,match.index),symbol:false});
    parts.push({text:match[0],symbol:true});last=match.index+match[0].length;
  }
  if(last<source.length)parts.push({text:source.slice(last),symbol:false});
  return parts;
}
// Render ellipsis at the CJK midline while leaving the stored and editable text untouched.
export function cgEllipsisDisplay(text){
  if(/^\.{3,}$/.test(text))return "⋯".repeat(Math.floor(text.length/3))+"·".repeat(text.length%3);
  return text.replace(/…/g,"⋯");
}
export function renderCGSymbolText(target,text){
  const doc=target.ownerDocument;
  target.replaceChildren(...cgTextParts(text).flatMap(part=>{
    if(part.symbol){const span=doc.createElement("span");span.className="cg-text-symbol";span.textContent=part.text;return [span];}
    return part.text.split(/(\.{3,}|[…⋯]+)/gu).filter(Boolean).map(segment=>{
      if(!/^(?:\.{3,}|[…⋯]+)$/u.test(segment))return doc.createTextNode(segment);
      const span=doc.createElement("span");span.className="cg-ellipsis";span.textContent=cgEllipsisDisplay(segment);return span;
    });
  }));
}

// Insert at current selection, keeping the original text intact if maxlength would be exceeded.
export function cgSymbolInsertion(value,start,end,symbol,maxLength=-1){
  start=Math.max(0,Math.min(value.length,start??value.length));end=Math.max(start,Math.min(value.length,end??start));
  const next=value.slice(0,start)+symbol+value.slice(end);
  if(maxLength>=0&&next.length>maxLength)return null;
  return {value:next,caret:start+symbol.length,start,end};
}

export function attachCGSymbolPickers(form){
  const doc=form.ownerDocument,win=doc.defaultView,controls=[];
  let active=null;
  const close=({restoreFocus=false}={})=>{
    if(!active)return false;
    const current=active;active=null;current.panel.hidden=true;current.toggle.setAttribute("aria-expanded","false");current.status.textContent="";
    if(restoreFocus)current.toggle.focus({preventScroll:true});return true;
  };
  for(const wrapper of form.querySelectorAll(".cg-symbol-field")){
    const field=wrapper.querySelector("input,textarea"),toggle=wrapper.querySelector(".cg-symbol-toggle"),panel=wrapper.querySelector(".cg-symbol-picker");
    if(!field||!toggle||!panel)continue;
    const status=doc.createElement("p");status.className="cg-symbol-status";status.setAttribute("role","status");
    const control={field,toggle,panel,status,wrapper};controls.push(control);
    for(const group of CG_SYMBOL_GROUPS){
      const section=doc.createElement("section");section.className="cg-symbol-group";
      const title=doc.createElement("div");title.className="cg-symbol-group-name";title.textContent=group.name;
      const grid=doc.createElement("div");grid.className="cg-symbol-grid";
      for(const symbol of group.symbols){
        const option=doc.createElement("button");option.type="button";option.className="cg-symbol-option";option.textContent=symbol;option.setAttribute("aria-label","插入 "+symbol);
        option.addEventListener("click",()=>{
          if(field.disabled)return;
          const result=cgSymbolInsertion(field.value,field.selectionStart,field.selectionEnd,symbol,field.maxLength);
          if(!result){status.textContent="已達文字長度上限";return;}
          field.setRangeText(symbol,result.start,result.end,"end");
          field.dispatchEvent(new win.Event("input",{bubbles:true}));field.focus({preventScroll:true});field.setSelectionRange(result.caret,result.caret);status.textContent="";
        });
        grid.append(option);
      }
      section.append(title,grid);panel.append(section);
    }
    panel.append(status);
    toggle.addEventListener("click",()=>{
      if(field.disabled)return;
      if(active===control){close();return;}
      close();active=control;panel.hidden=false;toggle.setAttribute("aria-expanded","true");
    });
  }
  form.addEventListener("click",event=>{if(active&&!active.wrapper.contains(event.target))close();});
  form.addEventListener("keydown",event=>{if(event.key==="Escape"&&!event.isComposing&&active){event.preventDefault();event.stopPropagation();close({restoreFocus:true});}});
  return {close,setDisabled(disabled){if(disabled)close();for(const {toggle} of controls)toggle.disabled=disabled;}};
}
