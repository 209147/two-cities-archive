import {positionFloatingMenu} from "./floating-menu.js?v=20261228-mobile-picker";

// Curated Unicode symbols: editable plain text, no external library or image dependency.
export const CG_SYMBOL_GROUPS=[
  {
    "name": "開心",
    "symbols": [
      "(˶ᵔ ᵕ ᵔ˶)",
      "(๑˃̵ᴗ˂̵)",
      "(｡･ω･｡)",
      "(◕‿◕)",
      "(≧▽≦)",
      "( ´ ▽ ` )",
      "(❁´◡`❁)",
      "(ˊᗜˋ*)",
      "٩(ˊᗜˋ*)و",
      "(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧",
      "(๑•̀ㅂ•́)و",
      "ヽ(✿ﾟ▽ﾟ)ノ",
      "(∩˃o˂∩)♡",
      "(*´▽`*)",
      "(っ˘ω˘ς )",
      "(｡•̀ᴗ-)✧",
      "(o´ω`o)",
      "(๑´ㅂ`๑)"
    ]
  },
  {
    "name": "愛心",
    "symbols": [
      "♡",
      "♥︎",
      "❥",
      "ღ",
      "ෆ",
      "ʚ♡ɞ",
      "୨୧",
      "꒰♡꒱",
      "₊˚⊹♡",
      "♡‧₊˚",
      "❣︎",
      "❤︎",
      "❦",
      "♡⃛",
      "ᥫ᭡",
      "♡̷̷",
      "♡₊˚",
      "༺♡༻",
      "꒰ა ♡ ໒꒱",
      "──♡──"
    ]
  },
  {
    "name": "星光・花朵",
    "symbols": [
      "✧",
      "✦",
      "☆",
      "★",
      "⋆",
      "⟡",
      "✿",
      "❀",
      "❁",
      "❦",
      "⚘",
      "₊˚⊹",
      "⋆｡˚",
      "✧˖°",
      "✩",
      "✪",
      "✫",
      "✬",
      "✭",
      "✮",
      "✯",
      "✰",
      "✵",
      "✶",
      "✷",
      "✸",
      "✹",
      "✺",
      "✻",
      "✼",
      "✽",
      "✾",
      "❃",
      "❋",
      "❊",
      "❈",
      "❇︎",
      "ꕤ",
      "❀˖°",
      "✧･ﾟ:*",
      "｡⋆୨୧˚"
    ]
  },
  {
    "name": "天空・音樂",
    "symbols": [
      "☾",
      "☽",
      "☁︎",
      "☀︎",
      "☼",
      "☄︎",
      "☂︎",
      "❄︎",
      "♩",
      "♪",
      "♫",
      "♬",
      "♭",
      "♮",
      "♯",
      "𝄞",
      "☽⋆",
      "☾⋆⁺₊",
      "˚☽˚｡⋆",
      "✩°｡⋆⸜"
    ]
  },
  {
    "name": "裝飾",
    "symbols": [
      "∞",
      "・｡・",
      "⊹ ࣪ ˖",
      "⊹",
      "⟢",
      "◇",
      "◆",
      "♢",
      "◈",
      "◊",
      "❖",
      "✢",
      "✣",
      "✤",
      "✥",
      "✴︎",
      "❂",
      "༶",
      "༄",
      "࿐",
      "꒰ა ໒꒱",
      "ʚɞ",
      "୨୧",
      "༺ ༻",
      "『』",
      "「」",
      "【】",
      "〈〉",
      "⋆ ˚｡⋆୨୧˚",
      "──────",
      "═══",
      "┈┈┈",
      "⋯♡⋯",
      "· · ─ ·✶· ─ · ·",
      "꧁༺༻꧂",
      "˚₊‧꒰ა ♡ ໒꒱ ‧₊˚"
    ]
  },
  {
    "name": "動物",
    "symbols": [
      "ฅ^•ﻌ•^ฅ",
      "=^･ω･^=",
      "(ฅ'ω'ฅ)",
      "(=^･^=)",
      "(=｀ω´=)",
      "ฅ( ̳• ·̫ • ̳ฅ)",
      "(=ↀωↀ=)",
      "(ᵔᴥᵔ)",
      "ʕ•ᴥ•ʔ",
      "ʕっ•ᴥ•ʔっ",
      "(ᐢ. .ᐢ)",
      "૮₍ ˶ᵔ ᵕ ᵔ˶ ₎ა",
      "U｡･ｪ･｡U",
      "(•ө•)",
      "(・θ・)",
      "(=①ω①=)",
      "(=^ ◡ ^=)",
      "ฅ(•ㅅ•❀)ฅ"
    ]
  },
  {
    "name": "害羞・撒嬌",
    "symbols": [
      "(づ♡ ᵕ ♡)づ",
      "(♡˙︶˙♡)",
      "(⁄ ⁄•⁄ω⁄•⁄ ⁄)",
      "(〃ω〃)",
      "(〃▽〃)",
      "(⁄ ⁄>⁄ ▽ ⁄<⁄ ⁄)",
      "(♡°▽°♡)",
      "(｡♥︎‿♥︎｡)",
      "(つ≧▽≦)つ",
      "(っ˘з(˘⌣˘ )",
      "(◍•ᴗ•◍)♡",
      "(˶˃ ᵕ ˂˶)",
      "(ᵕ—ᴗ—)",
      "(｡・//ε//・｡)",
      "(づ￣ ³￣)づ",
      "(,,>﹏<,,)"
    ]
  },
  {
    "name": "難過・委屈",
    "symbols": [
      "(｡ŏ_ŏ)",
      "(╥﹏╥)",
      "(ಥ﹏ಥ)",
      "(っ◞‸◟c)",
      "(｡•́︿•̀｡)",
      "(｡•́ - •̀｡)",
      "(つω`｡)",
      "(；ω；)",
      "(T_T)",
      "(๑•́ ₃ •̀๑)",
      "(╯︵╰,)",
      "(ノД`)",
      "(இ﹏இ`｡)",
      "( ; ω ; )",
      "(˘̩̩̩ε˘̩ƪ)",
      "(っ- ‸ - ς)",
      "(つ﹏⊂)"
    ]
  },
  {
    "name": "生氣・吐槽",
    "symbols": [
      "(｀Д´)",
      "(｀へ´)",
      "(╬ Ò﹏Ó)",
      "(ง •̀_•́)ง",
      "(¬_¬)",
      "(¬‿¬)",
      "(눈_눈)",
      "(ー_ー゛)",
      "(￣へ￣)",
      "(￣▽￣;)",
      "(｡•̀⤙•́｡)",
      "(＃`Д´)",
      "(ノಠ益ಠ)ノ",
      "(╯°□°)╯︵ ┻━┻",
      "(＃￣ω￣)",
      "( •̀_•́ )"
    ]
  },
  {
    "name": "驚訝・疲倦",
    "symbols": [
      "(⊙_⊙)",
      "(°ロ°)",
      "(・_・;)",
      "(・・?)",
      "(・・)",
      "(ﾟДﾟ;)",
      "Σ(°△°|||)",
      "(๑•ૅㅁ•๑)",
      "(◎_◎;)",
      "(￣□￣)",
      "(－_－) zzZ",
      "(ᴗ˳ᴗ)",
      "(。-ω-)",
      "(∪｡∪)｡｡｡zzz",
      "(×_×)",
      "(=_=)",
      "(๑•﹏•)",
      "(꒪⌓꒪)"
    ]
  },
  {
    "name": "其他符號",
    "symbols": [
      "☜",
      "☞",
      "☚",
      "☛",
      "☯︎",
      "♠︎",
      "♣︎",
      "♦︎",
      "♧",
      "♤",
      "♔",
      "♕",
      "♚",
      "♛",
      "⚜︎",
      "⚔︎",
      "⚙︎",
      "☘︎",
      "♾︎",
      "⚝",
      "☑︎",
      "✓",
      "✔︎",
      "✕",
      "✖︎",
      "✗",
      "➳",
      "➵",
      "➶",
      "➷",
      "➸",
      "➹",
      "➺",
      "➻",
      "➼",
      "➽",
      "➾",
      "↬",
      "↫"
    ]
  }
];
// Preserve highlighting for symbols saved before the text-only palette update.
const legacySymbols=["☺","☻","♥","❣","❤","🫶","❇","☁","☀","☄","☂","☔","❄","☃","✴","(｡♥‿♥｡)","☝","✌","✋","☻","☯","♠","♣","♦","⚜","⚔","☠","☕","⚓","⚙","☘","♾","☑","✔","✖"];
const symbols=[...new Set([...CG_SYMBOL_GROUPS.flatMap(group=>group.symbols),...legacySymbols])].sort((a,b)=>b.length-a.length);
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
// Punctuation remains ordinary text, with the same font as the surrounding caption.
export function renderCGSymbolText(target,text){
  const doc=target.ownerDocument;
  target.replaceChildren(...cgTextParts(text).map(part=>{
    if(!part.symbol)return doc.createTextNode(part.text);
    const span=doc.createElement("span");span.className="cg-text-symbol";span.textContent=part.text;return span;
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
    const categories=doc.createElement("div");categories.className="cg-symbol-tabs";categories.setAttribute("role","tablist");categories.setAttribute("aria-label","特殊符號與顏文字分類");
    const grid=doc.createElement("div");grid.className="cg-symbol-grid suggestion-options";grid.id=panel.id+"-options";grid.setAttribute("role","tabpanel");
    let selected=0;
    const tabs=CG_SYMBOL_GROUPS.map((group,index)=>{
      const tab=doc.createElement("button");tab.type="button";tab.className="cg-symbol-tab";tab.id=panel.id+"-tab-"+index;tab.textContent=group.name;tab.setAttribute("role","tab");tab.setAttribute("aria-controls",grid.id);
      tab.addEventListener("click",()=>selectGroup(index));
      tab.addEventListener("keydown",event=>{
        let next;
        if(event.key==="ArrowRight")next=(index+1)%tabs.length;
        else if(event.key==="ArrowLeft")next=(index-1+tabs.length)%tabs.length;
        else if(event.key==="Home")next=0;
        else if(event.key==="End")next=tabs.length-1;
        else return;
        event.preventDefault();selectGroup(next);tabs[next].focus({preventScroll:true});tabs[next].scrollIntoView?.({block:"nearest",inline:"nearest"});
      });
      categories.append(tab);return tab;
    });
    const reposition=()=>{if(active===control&&panel.offsetParent)positionFloatingMenu(panel,field,290);};
    const renderGroup=()=>{
      const group=CG_SYMBOL_GROUPS[selected];
      tabs.forEach((tab,index)=>{tab.setAttribute("aria-selected",String(index===selected));tab.tabIndex=index===selected?0:-1;});
      grid.setAttribute("aria-labelledby",tabs[selected].id);
      grid.replaceChildren();grid.scrollTop=0;status.textContent="";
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
      reposition();
    };
    function selectGroup(index){if(index===selected)return;selected=index;renderGroup();}
    panel.append(categories,grid,status);renderGroup();
    toggle.addEventListener("click",()=>{
      if(field.disabled)return;
      if(active===control){close();return;}
      close();active=control;panel.hidden=false;toggle.setAttribute("aria-expanded","true");reposition();
    });
  }
  const repositionActive=()=>{if(!active?.panel.offsetParent)return;const bounds=active.field.getBoundingClientRect(), dialog=active.field.closest("dialog"), clip=dialog?.getBoundingClientRect(), header=dialog?.querySelector(".dialog-header")?.getBoundingClientRect();if(bounds.bottom<=Math.max(0,clip?.top??0,header?.bottom??0)||bounds.top>=Math.min(win.innerHeight,clip?.bottom??win.innerHeight)){close();return;}positionFloatingMenu(active.panel,active.field,290);};
  win.addEventListener?.("resize",repositionActive);
  doc.addEventListener?.("scroll",repositionActive,true);
  form.addEventListener("click",event=>{if(active&&!active.wrapper.contains(event.target))close();});
  form.addEventListener("keydown",event=>{if(event.key==="Escape"&&!event.isComposing&&active){event.preventDefault();event.stopPropagation();close({restoreFocus:true});}});
  return {close,setDisabled(disabled){if(disabled)close();for(const {toggle} of controls)toggle.disabled=disabled;}};
}
