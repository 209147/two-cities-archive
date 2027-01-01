import {preserveTabPosition,revealTab} from "./editor-tabs.js?v=20270101-modal-125";
// Keep these faces recognizable in older captions without offering them for insertion.
const retiredFaces=[
  "ヽ(✿ﾟ▽ﾟ)ノ",
  "(੭*ˊ꒳\u200bˋ)੭♡",
  "ᵕ᷄≀ ̠ᵕ᷅",
  "•᷄ᯅ•᷅",
  "( ･᷅ὢ･᷄ )",
  "⁝(ᵒ̴̶̷᷄൧̑ ᵒ̴̶̷᷅ )⁝",
  "(・᷄ ᵌ・᷅)",
  "(⑉･̆⌓･̆⑉)",
  "( ⑉¯ ꇴ ¯⑉ )",
  "( \u00a0･᷄֊･᷅ )",
  "₍₍ (̨̡ ‾᷄⌂‾᷅ )̧̢ ₎₎",
  "(,, -᷅ ̫̈-᷄ ,,)",
  "(⌯˃̶᷄ ⁻̫ ˂̶᷄⌯)",
  "( ;ᯅ; )",
  "｡°(°¯᷄◠¯᷅°)° ｡",
  "( ߹꒳\u200b߹ )",
  "(  ˃᷄˶˶̫˶˂᷅  )",
  "( ᵒ̴̶̷᷄꒳ᵒ̴̶̷᷅ )",
  "(๑⃙⃘·́ω·̀๑⃙⃘)"
];

// Keep the default list and caption-only faces together for a stable emotional order.
const faceGroups=[
  // 微笑、滿足
  {base:["(●´◡`●)", "(❛◡❛✿)", "(˶ᵔ ᵕ ᵔ˶)", "´͈ ᵕ `͈", "(ʘᴗʘ)", "(•̤̀ᵕ•̤́๑)", "⁼̴̤̆◡̶͂⁼̴̤̆", "( ˊ̱˂˃ˋ̱ )", "( \u00a0ૢ⁼̴̤̆ ꇴ ⁼̴̤̆ ૢ)", "(శωశ)", "(๑´ڡ`๑)", "ଘ(੭ˊᵕˋ)੭"],
   used:["(｡･ω･｡)", "(◕‿◕)", "( ´ ▽ ` )", "(❁´◡`❁)", "(*´▽`*)", "(っ˘ω˘ς )", "(o´ω`o)", "(๑´ㅂ`๑)", "(ᵕ—ᴗ—)"]},
  // 開心、興奮
  {base:["⸜(｡˃ ᵕ ˂ )⸝♡", "(˶˃ ᵕ ˂˶)♡", "٩(｡˃ ᵕ ˂ )و", "٩(๑˃̵ᴗ˂̵๑)۶", "٩( ´ω`* )و", "٩(✿∂‿∂✿)۶", "٩(˃̶͈̀௰˂̶͈́)و", "⁽⁽٩(๑˃̶͈̀ ᗨ ˂̶͈́)۶⁾⁾", "ᕕ( ᐛ ) ᕗ", "∠( ᐛ 」∠)_"],
   used:["(๑˃̵ᴗ˂̵)", "(≧▽≦)", "(ˊᗜˋ*)", "٩(ˊᗜˋ*)و", "(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧"]},
  // 偷笑、調皮
  {base:["(*´艸`*)", "ꉂ(ˊᗜˋ*)", "ꉂ(°▹｡)", "(σ′▽‵)′▽‵)σ", "σ`∀´)σ", "థ౪థ", "(΄◞ิ౪◟ิ‵)", "( ՞ټ՞)", "(･ิω･ิ)", "ʅ(´◔౪◔)ʃ"],
   used:["(¬‿¬)"]},
  // 害羞、心動、抱抱
  {base:["( ⸝⸝´꒳`⸝⸝)", "( ⸝⸝⸝⁼̴́◡︎⁼̴̀⸝⸝⸝)", "(〃∀〃)", "（ ´///_ゝ///｀）", "(灬ºωº灬)♡", "♡(ӦｖӦ｡)", "(づ♡ ᵕ ♡)づ"],
   used:["(⁄ ⁄•⁄ω⁄•⁄ ⁄)", "(〃ω〃)", "(〃▽〃)", "(⁄ ⁄>⁄ ▽ ⁄<⁄ ⁄)", "(♡˙︶˙♡)", "(♡°▽°♡)", "(｡♥︎‿♥︎｡)", "(｡♥‿♥｡)", "(◍•ᴗ•◍)♡", "(˶˃ ᵕ ˂˶)", "(∩˃o˂∩)♡", "(つ≧▽≦)つ", "(っ˘з(˘⌣˘ )", "(｡・//ε//・｡)", "(づ￣ ³￣)づ"]},
  // 動物、可愛
  {base:["≽^• ˕ • ྀི≼", "𐔌՞. .՞𐦯", "˙𐃷˙", "(•ө•)", "(｢･ω･)｢"],
   used:["ฅ^•ﻌ•^ฅ", "=^･ω･^=", "(ฅ'ω'ฅ)", "(=^･^=)", "(=｀ω´=)", "ฅ( ̳• ·̫ • ̳ฅ)", "(=ↀωↀ=)", "(ᵔᴥᵔ)", "ʕ•ᴥ•ʔ", "ʕっ•ᴥ•ʔっ", "(ᐢ. .ᐢ)", "૮₍ ˶ᵔ ᵕ ᵔ˶ ₎ა", "U｡･ｪ･｡U", "(・θ・)", "(=①ω①=)", "(=^ ◡ ^=)", "ฅ(•ㅅ•❀)ฅ"]},
  // 加油、打氣
  {base:["୧(๑•̀ᴗ•́๑)୨", "(ง •_•)ง", "ᕙ(˵ ಠ ਊ ಠ ˵)ᕗ", "( • ̀ω•́ )"],
   used:["(๑•̀ㅂ•́)و", "(｡•̀ᴗ-)✧", "(ง •̀_•́)ง", "( •̀_•́ )"]},
  // 疑惑、無奈、放空
  {base:["( ・◇・)", "(´_ゝ`)", "(´,_ゝ`)"],
   used:["(・・)", "(・・?)", "(・_・;)", "(￣▽￣;)", "(=_=)", "(ᴗ˳ᴗ)", "(。-ω-)", "(－_－) zzZ", "(∪｡∪)｡｡｡zzz", "(×_×)"]},
  // 驚訝、驚恐
  {base:["(´ﾟдﾟ`)", "(ﾟДﾟ;)", "Σ(ﾟДﾟ)", "Σ(°△°|||)", "(꒪꒫꒪|||)", "(꒪ཫ꒪; )", "Σ(*ﾟдﾟﾉ)ﾉ", "(つд⊂)"],
   used:["(⊙_⊙)", "(°ロ°)", "(￣□￣)", "(๑•ૅㅁ•๑)", "(◎_◎;)", "(꒪⌓꒪)"]},
  // 擔心、委屈
  {base:["ヾ(´･_･`)ノ", "(｡ŏ_ŏ)", "(｡ŏ﹏ŏ)", "(｡í _ ì｡)", "( •̥́ ˍ •̀ू )", "( ⸝⸝>⤚<)"],
   used:["(๑•﹏•)", "(,,>﹏<,,)", "(っ◞‸◟c)", "(｡•́︿•̀｡)", "(｡•́ - •̀｡)", "(๑•́ ₃ •̀๑)", "(╯︵╰,)", "(っ- ‸ - ς)"]},
  // 難過、哭泣
  {base:["ಥ_ಥ", "థ◡ಥ", "╰(；▽；)╯", "｡ﾟ(ﾟ´ω`ﾟ)ﾟ｡", "(˘̩̩̩ε˘̩ƪ)", "(˚ ˃̣̣̥⌓˂̣̣̥ )", "(꒦໊ྀㅇ꒦໊ི )", "(*꒦ິ⌓꒦ີ)", "( ´༎ຶㅂ༎ຶ`)", "(;´༎ຶД༎ຶ`)", "｡ﾟヽ(ﾟ´Д`)ﾉﾟ｡", "◟꒰◍´Д‵◍꒱◞", "╰(〒皿〒)╯"],
   used:["(╥﹏╥)", "(ಥ﹏ಥ)", "(つω`｡)", "(；ω；)", "(T_T)", "(ノД`)", "(இ﹏இ`｡)", "( ; ω ; )", "(つ﹏⊂)"]},
  // 不滿、生氣、暴怒
  {base:["( ˘•ω•˘ )", "(ಠ_ಠ)", "(҂ `з´ )", "٩(๑`н´๑)۶", "-`д´-", "*(ಠ益ಠ)*", "(╬•̀皿•́)ง", "(੭ु `Д´ )੭ु⁾⁾"],
   used:["(¬_¬)", "(눈_눈)", "(ー_ー゛)", "(￣へ￣)", "(｡•̀⤙•́｡)", "(＃￣ω￣)", "(｀Д´)", "(｀へ´)", "(╬ Ò﹏Ó)", "(＃`Д´)", "(ノಠ益ಠ)ノ", "(╯°□°)╯︵ ┻━┻"]},
];
const pickerFaces=faceGroups.flatMap(group=>group.base);
const legacyFaces=faceGroups.flatMap(group=>group.used);

// Curated Unicode symbols: editable plain text, no external library or image dependency.
// Curated text-only entries from https://emojidb.org/aesthetic-emojis (ranked page, accessed 2026-12-30).
export const CG_SYMBOL_GROUPS=[
  {
    "name": "愛心",
    "symbols": [
      "♡",
      "❤︎",
      "𖹭 ֶָ֢",
      "𐙚⋆°｡⋆♡",
      "𖹭",
      "𑣲ᢉ𐭩",
      "𑣲",
      "₊˚⊹ᰔ",
      "ᢉ𐭩",
      "♥︎",
      "ꨄ︎",
      "‹𝟹",
      "₊˚⊹♡",
      "ᯓᡣ𐭩",
      "<𝟑 .ᐟ"
    ]
  },
  {
    "name": "星光",
    "symbols": [
      "⋆˚꩜｡",
      "⊹ ࣪ ˖",
      "✮⋆˙",
      "⋆˙⟡",
      "★",
      "ᯓ★",
      "⋆˚࿔",
      "๋࣭ ⭑⚝",
      "☆",
      "✶⋆.˚",
      ".✦ ݁˖",
      "⋆˚꩜｡ּ",
      "⋆",
      "⋆.˚",
      "₊⊹",
      "⋆✴︎˚｡⋆",
      "✮",
      "⋆⭒˚.⋆",
      "✰",
      "⚝",
      "˙⋆✮",
      "ִ ࣪𖤐"
    ]
  },
  {
    "name": "花草",
    "symbols": [
      ".⋆❀°",
      ".☘︎ ݁˖",
      "𓍯 ִֶָ",
      ".˚❆ .˚",
      "˚˖𓍢ִ໋❀",
      "❀",
      "𓇢𓆸",
      "✿",
      "ꫂ❁"
    ]
  },
  {
    "name": "其他",
    "symbols": [
      "˚. ᵎᵎ",
      "ᝰ.ᐟ",
      "𖦹",
      "ᶻ 𝗓 𐰁 .ᐟ",
      "ˎˊ˗",
      "｡𖦹°‧",
      ".ᐟ",
      "ּ ֶָ֢.",
      "ֶָ֢",
      "ഒ·˚",
      ".⋆♱",
      "☾",
      "☽"
    ]
  },
  {
    "name": "蝴蝶結",
    "symbols": [
      "⋆.𐙚 ̊",
      "˚.⋆꒰১ ໒꒱⋆.˚",
      "ꪮৎ",
      ". ݁⋆ ۶ৎ ݁˖ . ݁",
      "𑣲⋆",
      "𐙚",
      "ꫂ᭪݁",
      "𝜗ৎ",
      "ᨳଓ",
      "⋆𐙚 ̊.",
      "𐙚⋆",
      "⋆˚𝜗𝜚˚⋆",
      "༘˚⋆𐙚｡⋆𖦹.✧˚",
      "⋆𐙚 ̊",
      "୨ৎ",
      "ʚɞ",
      "𑁤",
      "⊹ ࣪ ˖ ໒꒱",
      "݁ ˖Ი𐑼⋆"
    ]
  },
  {
    "name": "顏文字",
    "symbols": pickerFaces
  }
];
// Retired options are kept for rendering already-saved captions, not offered as choices.
const retiredSymbols=["────୨ৎ────","── .✦","────۶ৎ────","⋮ ⌗ ┆","﹌﹌﹌﹌﹌﹌﹌﹌","⏔⏔⏔ ꒰ ᧔ෆ᧓ ꒱ ⏔⏔⏔","──── ୨୧ ────","╰┈➤","˖ ݁♬⋆.˚𝄞","𓏲ּ𝄢","▶︎ •၊၊||၊|။||||| 0:10","𝄞","⊹₊˚‧︵‿₊୨ᰔ୧₊‿︵‧˚₊⊹",". ݁₊ ⊹ . ݁ ⟡ ݁ . ⊹ ₊ ݁.","✮ ⋆ ˚｡𖦹 ⋆｡°✩","𓇼 ⋆.˚ 𓆉 𓆝 𓆡⋆.˚ 𓇼","°❀⋆.ೃ࿔*:･°❀⋆.ೃ࿔*:･","𓆝 𓆟 𓆞 𓆝 𓆟","°❀⋆.ೃ࿔*:･","𓇼","ꕤ","࣪ ִֶָ☾.","𓍼","⡞⠳⣄⣀⣠⠞⢷ ֹ۪","𖾕𖾝𖽙𖾟","༘⋆","⤷ ゛ ˎˊ˗","ᵗ᷒ᰰ","⋆.˚໑ ݁༝ ۫ ׅ","᭪༊","𓍯𓂃𓏧♡","ᥫ᭡.","ᥫ᭡.ִֶָ𓂃","ᥫ᭡","ᥬᩤ","𐔌՞ ܸ.ˬ.ܸ՞𐦯",">ᴗ<"];
// Former palette entries are kept solely as a recognition dictionary for captions already saved.
// They are not offered unless an existing CG actually uses them.
const legacyByCategory=[["♡","♥︎","❥","ღ","ෆ","ʚ♡ɞ","꒰♡꒱","₊˚⊹♡","♡‧₊˚","❣︎","❤︎","♡⃛","ᥫ᭡","♡̷̷","♡₊˚","༺♡༻","꒰ა ♡ ໒꒱","♥","❣","❤"],["୨୧","꒰ა ໒꒱","ʚɞ","⋆ ˚｡⋆୨୧˚","˚₊‧꒰ა ♡ ໒꒱ ‧₊˚"],["✧","✦","☆","★","⋆","⟡","₊˚⊹","⋆｡˚","✧˖°","✩","✪","✫","✬","✭","✮","✯","✰","✵","✶","✷","✸","✹","✺","✻","✧･ﾟ:*","｡⋆୨୧˚"],["❦","✿","❀","❁","⚘","✼","✽","✾","❃","❋","❊","❈","❇︎","ꕤ","❀˖°","☾","☽","☁︎","☀︎","☼","☄︎","☂︎","❄︎","☽⋆","☾⋆⁺₊","˚☽˚｡⋆","✩°｡⋆⸜","❇","☁","☀","☄","☂","❄"],["──♡──","──────","═══","┈┈┈","· · ─ ·✶· ─ · ·"],legacyFaces,["♩","♪","♫","♬","♭","♮","♯","𝄞"],["∞","・｡・","⊹ ࣪ ˖","⊹","⟢","◇","◆","♢","◈","◊","❖","✢","✣","✤","✥","✴︎","❂","༶","༄","࿐","༺ ༻","『』","「」","【】","〈〉","⋯♡⋯","꧁༺༻꧂","☜","☞","☚","☛","☯︎","♠︎","♣︎","♦︎","♧","♤","♔","♕","♚","♛","⚜︎","⚔︎","⚙︎","☘︎","♾︎","⚝","☑︎","✓","✔︎","✕","✖︎","✗","➳","➵","➶","➷","➸","➹","➺","➻","➼","➽","➾","↬","↫","☺","☻","🫶","☔","☃","✴","☝","✌","✋","☯","♠","♣","♦","⚜","⚔","☠","☕","⚓","⚙","☘","♾","☑","✔","✖"]];
const legacySymbols=[...legacyByCategory.flat(),...retiredSymbols,...retiredFaces];
const symbols=[...new Set([...CG_SYMBOL_GROUPS.flatMap(group=>group.symbols),...legacySymbols])].sort((a,b)=>b.length-a.length);
const isTextOption=value=>typeof value==="string"&&!!value.trim()&&!/[\p{Emoji_Presentation}\uFE0F☺☻☃☝✌☠]/u.test(value);
const asTextOption=value=>Array.from(value).map((ch,i,chars)=>/\p{Emoji}/u.test(ch)&&/\p{Extended_Pictographic}/u.test(ch)&&chars[i+1]!=="\uFE0E"?ch+"\uFE0E":ch).join("");
// Scan only the live CG captions, without sending their text anywhere or modifying it.
export function collectCGUsedSymbols(entries){
  const captions=(entries||[]).flatMap(entry=>[entry.title,entry.description]).filter(value=>typeof value==="string");
  return [...new Set(symbols.filter(isTextOption).filter(symbol=>captions.some(caption=>caption.includes(symbol))).map(asTextOption))];
}
// Merge only previously used text symbols into their matching aesthetic categories.
export function mergeCGSymbolGroups(entries){
  const groups=CG_SYMBOL_GROUPS.map(group=>({...group,symbols:[...group.symbols]}));
  const existing=new Set(groups.flatMap(group=>group.symbols));
  // Legacy category order: heart, bow, star, nature, divider, kaomoji, music, other.
  const categoryIndexes=[0,4,1,2,-1,5,-1,3];
  const categoryBySymbol=new Map(legacyByCategory.flatMap((items,index)=>items.map(symbol=>[asTextOption(symbol),categoryIndexes[index]])));
  const retired=new Set([...retiredSymbols,...retiredFaces].map(asTextOption));
  const graphemes=typeof Intl.Segmenter==="function"?new Intl.Segmenter("zh",{granularity:"grapheme"}):null;
  for(const symbol of collectCGUsedSymbols(entries)){
    if(existing.has(symbol)||retired.has(symbol))continue;
    const category=categoryBySymbol.get(symbol);
    if(category===undefined||category<0)continue;
    const length=graphemes?[...graphemes.segment(symbol)].length:Array.from(symbol).length;
    if(groups[category].name!=="顏文字"&&length>=12)continue;
    groups[category].symbols.push(symbol);existing.add(symbol);
  }
  // Reinsert legacy faces next to their closest expressions, never in caption order.
  const faces=groups[categoryIndexes[5]];
  const available=new Set(faces.symbols);
  const seen=new Set();
  faces.symbols=faceGroups.flatMap(group=>[...group.base,...group.used.map(asTextOption)]).filter(face=>{
    const key=face.normalize("NFC").replace(/\uFE0E/g,"");
    if(!available.has(face)||seen.has(key))return false;
    seen.add(key);return true;
  });
  return groups;
}
const escapeRegex=s=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const emojiAtom=String.raw`\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?`;
// A caption may use only part of an aesthetic ornament (for example a left
// half before the title and a right half after it). Match those fragments
// as well, while ordinary letters, punctuation and ellipses remain plain.
const fragmentSegmenter=typeof Intl.Segmenter==="function"?new Intl.Segmenter("zh",{granularity:"grapheme"}):null;
function symbolGraphemes(value){return fragmentSegmenter?[...fragmentSegmenter.segment(value)].map(part=>part.segment):Array.from(value);}
function distinctiveGlyph(value){
  if(/^[\x00-\x7F\s…⋯・。．，、！？：；（）「」『』【】〈〉《》—–－]+$/u.test(value))return false;
  if(/^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{M}]+$/u.test(value)&&!/[\u02b0-\u02ff\u1d00-\u1dff]/u.test(value))return false;
  return true;
}
const fragments=new Set(symbols);
for(const symbol of symbols){
  // Faces and ornaments can be split and recombined. Only distinctive fragments are highlighted.
  const units=symbolGraphemes(symbol);
  for(let start=0;start<units.length;start++){
    if(/^\s+$/u.test(units[start]))continue;
    let hasDecoration=false,fragment="";
    for(let end=start;end<units.length;end++){
      fragment+=units[end];hasDecoration||=distinctiveGlyph(units[end]);
      if(hasDecoration&&!/^\s+$/u.test(units[end]))fragments.add(fragment);
    }
  }
}
const highlightTokens=[...fragments].sort((a,b)=>b.length-a.length);
const pattern=new RegExp([...highlightTokens.filter(s=>s.length>1).map(escapeRegex),emojiAtom+String.raw`(?:\u200D`+emojiAtom+")*",...highlightTokens.filter(s=>s.length===1).map(escapeRegex)].join("|"),"gu");

// Recognize edited and recombined faces, even when the exact string is not
// present in the picker. Only known face glyphs are accepted within brackets;
// normal words, numbers and Chinese/English punctuation remain uncolored.
const faceGlyphs=new Set([...CG_SYMBOL_GROUPS.find(group=>group.name==="顏文字").symbols,...legacyByCategory[5],...retiredFaces,...CG_SYMBOL_GROUPS.flatMap(group=>group.symbols)].flatMap(value=>Array.from(value)));
const customFacePattern=/[（(]([^()（）\r\n]{1,64})[)）]/gu;
function customFaceRanges(source){
  const ranges=[];
  for(const match of source.matchAll(customFacePattern)){
    const inner=match[1],units=symbolGraphemes(inner);
    if(!Array.from(inner).every(ch=>faceGlyphs.has(ch)||/^[\p{M}\p{Zs}]$/u.test(ch)))continue;
    if(!units.some(unit=>distinctiveGlyph(unit))&&!/[・･•·_][ωθдД][・･•·_]/u.test(inner))continue;
    if(/[A-Za-z]{2,}|[0-9]{2,}/u.test(inner))continue;
    ranges.push([match.index,match.index+match[0].length]);
  }
  return ranges;
}

export function cgTextParts(text){
  const source=String(text??""),parts=[];let last=0;
  const ranges=[...source.matchAll(pattern)].map(match=>[match.index,match.index+match[0].length]);
  ranges.push(...customFaceRanges(source));
  ranges.sort((a,b)=>a[0]-b[0]||b[1]-a[1]);
  const merged=[];
  for(const range of ranges){
    const previous=merged.at(-1);
    if(previous&&range[0]<previous[1])previous[1]=Math.max(previous[1],range[1]);
    else merged.push(range);
  }
  for(const [start,end] of merged){
    if(start>last)parts.push({text:source.slice(last,start),symbol:false});
    parts.push({text:source.slice(start,end),symbol:true});last=end;
  }
  if(last<source.length)parts.push({text:source.slice(last),symbol:false});
  return parts;
}
// Unrelated punctuation remains ordinary caption text; decorations use the existing warm-gold span.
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

// Font fallback differs by device. Compare text drawn in the actual editor font
// against the browser's missing-glyph box; never change the stored captions.
export function createFaceFilter(field){
  const doc=field.ownerDocument;
  const font=doc.defaultView?.getComputedStyle?.(field)?.fontFamily;
  if(!font)return ()=>true;
  try{
    const canvas=doc.createElement("canvas");
    canvas.width=48;canvas.height=48;
    const ctx=canvas.getContext?.("2d",{willReadFrequently:true});
    if(!ctx)return ()=>true;
    ctx.font="24px "+font;
    const pixels=char=>{
      ctx.clearRect(0,0,48,48);ctx.fillText(char,8,32);
      return ctx.getImageData(0,0,48,48).data;
    };
    const box=pixels("\u0378");
    if(!box.some(v=>v)||!pixels("\u0379").every((v,i)=>v===box[i]))return ()=>true;
    const supported=new Map();
    return face=>{
      try{
        for(const char of face){
          if(/[\x00-\x7f\s\u200b\ufe0e]/u.test(char))continue;
          if(!supported.has(char)){
            const data=pixels(char);
            supported.set(char,!data.every((v,i)=>v===box[i]));
          }
          if(!supported.get(char))return false;
        }
      }catch{return true;}
      return true;
    };
  }catch{return ()=>true;}
}

// One visible editing surface: the exact same glyphs are used for display,
// caret, selection and typing. The original form control is only a hidden
// backing value for the existing draft/save listeners.
function attachCGFieldColors(source){
  const doc=source.ownerDocument,win=doc.defaultView,wrap=source.parentElement;
  if(!wrap?.classList.contains("cg-symbol-input-wrap")){
    // Native fallback for environments without the styled editor container.
    return {field:source,refresh(){},setDisabled(){},insert(symbol){
      const result=cgSymbolInsertion(source.value,source.selectionStart,source.selectionEnd,symbol,source.maxLength);
      if(!result)return false;
      const left=source.scrollLeft??0,top=source.scrollTop??0;
      source.focus({preventScroll:true});
      source.setRangeText(symbol,result.start,result.end,"end");
      source.setSelectionRange(result.caret,result.caret);
      source.scrollLeft=left;source.scrollTop=top;
      source.dispatchEvent(new win.Event("input",{bubbles:true}));return true;
    }};
  }
  const multiline=source.tagName==="TEXTAREA",editor=doc.createElement("div");
  editor.className="cg-symbol-editor";editor.dataset.multiline=String(multiline);
  editor.id=source.id+"Visible";
  try{editor.contentEditable="plaintext-only";}catch{editor.contentEditable="true";}
  const editableMode=editor.contentEditable;
  editor.setAttribute("role","textbox");editor.setAttribute("aria-multiline",String(multiline));
  editor.setAttribute("spellcheck","false");editor.setAttribute("aria-placeholder",source.placeholder||"");
  editor.dataset.placeholder=source.placeholder||"";
  const label=wrap.parentElement.querySelector("label");
  if(label){
    label.id=source.id+"Label";editor.setAttribute("aria-labelledby",label.id);
    label.addEventListener("click",event=>{event.preventDefault();if(!source.disabled)editor.focus({preventScroll:true});});
  }
  wrap.insertBefore(editor,source);source.hidden=true;source.tabIndex=-1;source.setAttribute("aria-hidden","true");
  let composing=false,committing=false,lastSelection={start:0,end:0},lastValue="";
  const highlightName=multiline?"cg-description-gold":"cg-title-gold";
  const highlights=win.CSS?.highlights,HighlightClass=win.Highlight;
  const supportsHighlight=!!(highlights&&HighlightClass);
  const normalize=value=>String(value??"").replace(/\r\n?/g,"\n").replace(multiline?/\u0000/g:/[\n\u0000]/g,multiline?"":" ");
  const bounded=value=>{
    if(source.maxLength<0||value.length<=source.maxLength)return value;
    let end=source.maxLength;if(/[\uD800-\uDBFF]/u.test(value[end-1])&&/[\uDC00-\uDFFF]/u.test(value[end]||""))end--;
    return value.slice(0,end);
  };
  function readText(){return normalize(editor.querySelector("div,br,p")?editor.innerText:editor.textContent);}
  function readSelection(){
    const selection=doc.getSelection();
    if(!selection?.rangeCount)return null;
    const range=selection.getRangeAt(0);
    if(!editor.contains(range.startContainer)||!editor.contains(range.endContainer))return null;
    const prefix=doc.createRange();prefix.selectNodeContents(editor);
    prefix.setEnd(range.startContainer,range.startOffset);const start=prefix.toString().length;
    prefix.setEnd(range.endContainer,range.endOffset);const end=prefix.toString().length;
    return {start,end};
  }
  function pointAt(offset){
    const walker=doc.createTreeWalker(editor,4);let n,remaining=Math.max(0,offset);
    while((n=walker.nextNode())){if(remaining<=n.length)return [n,remaining];remaining-=n.length;}
    return [editor,editor.childNodes.length];
  }
  function rangeAt(start,end){
    const range=doc.createRange(),a=pointAt(start),b=pointAt(end);
    range.setStart(...a);range.setEnd(...b);return range;
  }
  function restoreSelection(selection){
    lastSelection=selection;
    if(doc.activeElement!==editor)return;
    const active=doc.getSelection();active.removeAllRanges();active.addRange(rangeAt(selection.start,selection.end));
  }
  function paint(value,selection,preserveDOM=false){
    const left=editor.scrollLeft,top=editor.scrollTop;
    if(supportsHighlight){
      // The CSS Highlight API colors real native text ranges without
      // changing the DOM, so regular typing and native undo stay intact.
      if(!preserveDOM||editor.textContent!==value)editor.textContent=value;
      const ranges=[];let offset=0;
      for(const part of cgTextParts(value)){
        if(part.symbol)ranges.push(rangeAt(offset,offset+part.text.length));
        offset+=part.text.length;
      }
      highlights.set(highlightName,new HighlightClass(...ranges));
    }else{
      // Older browsers use inline spans in this SAME editable element,
      // never an absolute-positioned replica.
      renderCGSymbolText(editor,value);
    }
    editor.dataset.empty=String(!value);
    if(selection)restoreSelection(selection);
    editor.scrollLeft=left;editor.scrollTop=top;
  }
  function commit(value,selection,preserveDOM=false){
    value=bounded(normalize(value));
    selection={start:Math.min(value.length,selection.start),end:Math.min(value.length,selection.end)};
    lastValue=value;source.value=value;paint(value,selection,preserveDOM);
    committing=true;try{source.dispatchEvent(new win.Event("input",{bubbles:true}));}finally{committing=false;}
  }
  function refresh(){
    if(committing||composing)return;
    const value=normalize(source.value);
    if(value===lastValue&&editor.textContent===value)return;
    lastValue=value;paint(value,{start:value.length,end:value.length});
  }
  function insert(symbol){
    if(source.disabled)return false;
    let selection=readSelection()||lastSelection;
    const result=cgSymbolInsertion(source.value,selection.start,selection.end,normalize(symbol),source.maxLength);
    if(!result)return false;
    const left=editor.scrollLeft,top=editor.scrollTop;
    editor.focus({preventScroll:true});restoreSelection(selection);
    // Use the browser's own edit operation when supported to retain undo.
    let inserted=false;
    if(supportsHighlight&&doc.execCommand){
      try{inserted=doc.execCommand("insertText",false,normalize(symbol));}catch{}
    }
    if(!inserted||source.value!==result.value)commit(result.value,{start:result.caret,end:result.caret});
    editor.scrollLeft=left;editor.scrollTop=top;return true;
  }
  editor.addEventListener("input",event=>{
    event.stopPropagation();
    if(composing||event.isComposing)return;
    const value=readText(),selection=readSelection()||{start:value.length,end:value.length};
    commit(value,selection,!editor.querySelector("div,br,p"));
  });
  editor.addEventListener("compositionstart",()=>{composing=true;});
  editor.addEventListener("compositionend",()=>{
    composing=false;const value=readText();commit(value,readSelection()||{start:value.length,end:value.length},!editor.querySelector("div,br,p"));
  });
  editor.addEventListener("beforeinput",event=>{
    if(event.isComposing||composing)return;
    if(event.inputType==="insertParagraph"||event.inputType==="insertLineBreak"){
      event.preventDefault();if(multiline)insert("\n");return;
    }
    if(event.inputType?.startsWith("insert")&&typeof event.data==="string"){
      const selection=readSelection()||lastSelection;
      if(!cgSymbolInsertion(source.value,selection.start,selection.end,normalize(event.data),source.maxLength))event.preventDefault();
    }
  });
  editor.addEventListener("paste",event=>{
    event.preventDefault();const text=event.clipboardData?.getData("text/plain");if(text!==undefined&&text!=="")insert(text);
  });
  editor.addEventListener("drop",event=>{event.preventDefault();});
  editor.addEventListener("focus",()=>{if(!readSelection())restoreSelection(lastSelection);});
  doc.addEventListener("selectionchange",()=>{const selection=readSelection();if(selection)lastSelection=selection;});
  source.addEventListener("input",refresh);
  const setDisabled=disabled=>{editor.contentEditable=disabled?"false":editableMode;editor.setAttribute("aria-disabled",String(disabled));editor.tabIndex=disabled?-1:0;};
  setDisabled(source.disabled);paint(normalize(source.value),{start:source.value.length,end:source.value.length});lastValue=normalize(source.value);
  return {field:editor,refresh,insert,setDisabled};
}

export function attachCGSymbolPickers(form){
  const doc=form.ownerDocument,win=doc.defaultView,controls=[];
  let active=null;
  let pickerGroups=mergeCGSymbolGroups([]);
  const close=({restoreFocus=false}={})=>{
    if(!active)return false;
    const current=active;active=null;current.panel.hidden=true;current.toggle.setAttribute("aria-expanded","false");current.status.textContent="";
    if(restoreFocus)current.toggle.focus({preventScroll:true});return true;
  };
  for(const wrapper of form.querySelectorAll(".cg-symbol-field")){
    const source=wrapper.querySelector("input,textarea"),toggle=wrapper.querySelector(".cg-symbol-toggle"),panel=wrapper.querySelector(".cg-symbol-picker");
    if(!source||!toggle||!panel)continue;
    const editing=attachCGFieldColors(source),field=editing.field;
    const status=doc.createElement("p");status.className="cg-symbol-status";status.setAttribute("role","status");
    const control={field,source,toggle,panel,status,wrapper,refreshColors:editing.refresh,setDisabled:editing.setDisabled};controls.push(control);
    const categories=doc.createElement("div");categories.className="cg-symbol-tabs";categories.setAttribute("role","tablist");categories.setAttribute("aria-label","特殊符號與顏文字分類");
    const grid=doc.createElement("div");grid.className="cg-symbol-grid suggestion-options";grid.id=panel.id+"-options";grid.setAttribute("role","tabpanel");
    let selected=0,faceFilter;
    // Mouse interaction with the palette must not blur the native editor or reset its scroll.
    for(const target of [toggle,panel])target.addEventListener("mousedown",event=>{if(doc.activeElement===field)event.preventDefault();});
    const tabs=pickerGroups.map((group,index)=>{
      const tab=doc.createElement("button");tab.type="button";tab.className="cg-symbol-tab";tab.id=panel.id+"-tab-"+index;tab.textContent=group.name;tab.setAttribute("role","tab");tab.setAttribute("aria-controls",grid.id);
      tab.addEventListener("click",()=>selectGroup(index));
      tab.addEventListener("keydown",event=>{
        let next;
        if(event.key==="ArrowRight")next=(index+1)%tabs.length;
        else if(event.key==="ArrowLeft")next=(index-1+tabs.length)%tabs.length;
        else if(event.key==="Home")next=0;
        else if(event.key==="End")next=tabs.length-1;
        else return;
        event.preventDefault();selectGroup(next);tabs[next].focus({preventScroll:true});revealTab(categories,tabs[next]);
      });
      categories.append(tab);return tab;
    });
    const reveal=()=>{if(active===control&&panel.offsetParent)panel.scrollIntoView?.({block:"nearest",inline:"nearest"});};
    const renderGroup=(showPicker=true)=>{
      const group=pickerGroups[selected];
      tabs.forEach((tab,index)=>{tab.setAttribute("aria-selected",String(index===selected));tab.tabIndex=index===selected?0:-1;});
      grid.setAttribute("aria-labelledby",tabs[selected].id);
      grid.replaceChildren();grid.scrollTop=0;status.textContent="";
      for(const symbol of group.symbols){
        if(group.name==="顏文字"){
          faceFilter??=createFaceFilter(field);
          if(!faceFilter(symbol))continue;
        }
        const option=doc.createElement("button");option.type="button";option.className="cg-symbol-option";option.textContent=symbol;option.setAttribute("aria-label","插入 "+symbol);
        option.addEventListener("click",()=>{
          if(source.disabled)return;
          if(!editing.insert(symbol)){status.textContent="已達文字長度上限";return;}
          status.textContent="";
        });
        grid.append(option);
      }
      if(showPicker)reveal();
    };
    function selectGroup(index){
      if(index===selected)return;
      preserveTabPosition(categories,()=>{selected=index;renderGroup(false);});
    }
    control.refreshUsed=()=>{renderGroup();};
    panel.append(categories,grid,status);renderGroup();
    toggle.addEventListener("click",()=>{
      if(source.disabled)return;
      if(active===control){close();return;}
      close();active=control;panel.hidden=false;toggle.setAttribute("aria-expanded","true");reveal();
    });
  }
  const repositionActive=()=>{if(!active?.panel.offsetParent)return;const bounds=active.field.getBoundingClientRect(), dialog=active.field.closest("dialog"), clip=dialog?.getBoundingClientRect(), header=dialog?.querySelector(".dialog-header")?.getBoundingClientRect();if(bounds.bottom<=Math.max(0,clip?.top??0,header?.bottom??0)||bounds.top>=Math.min(win.innerHeight,clip?.bottom??win.innerHeight)){close();return;}};
  win.addEventListener?.("resize",repositionActive);
  doc.addEventListener?.("scroll",repositionActive,true);
  form.addEventListener("click",event=>{if(active&&!active.wrapper.contains(event.target))close();});
  form.addEventListener("keydown",event=>{if(event.key==="Escape"&&!event.isComposing&&active){event.preventDefault();event.stopPropagation();close({restoreFocus:true});}});
  return {close,refreshColors(){for(const control of controls)control.refreshColors();},setUsedEntries(entries){pickerGroups=mergeCGSymbolGroups(entries);for(const control of controls)control.refreshUsed();},setDisabled(disabled){if(disabled)close();for(const control of controls){control.toggle.disabled=disabled;control.setDisabled(disabled);}}};
}
