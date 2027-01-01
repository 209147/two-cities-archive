import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CG_SYMBOL_GROUPS,collectCGUsedSymbols,mergeCGSymbolGroups,cgTextParts,cgSymbolInsertion,renderCGSymbolText,attachCGSymbolPickers,createFaceFilter} from "../public/cg-symbols.js";

test("every offered cute symbol is preserved verbatim, including multi-character decorations and emoji",()=>{
  for(const group of CG_SYMBOL_GROUPS)for(const symbol of group.symbols){
    assert.deepEqual(cgTextParts("前"+symbol+"後"),[{text:"前",symbol:false},{text:symbol,symbol:true},{text:"後",symbol:false}],symbol);
  }
  const value="性感小野貓♡\n\n雪夜 ✧ 👩‍❤️‍👨 <b>原文字</b>";
  assert.equal(cgTextParts(value).map(p=>p.text).join(""),value);
  assert.ok(cgTextParts(value).some(p=>p.symbol&&p.text==="👩‍❤️‍👨"));
  assert.deepEqual(cgTextParts("未裝飾的CG"),[{text:"未裝飾的CG",symbol:false}]);
});
test("insertion respects the caret, selected text and maxlength without truncating Unicode",()=>{
  assert.deepEqual(cgSymbolInsertion("小野貓",2,2,"♡",120),{value:"小野♡貓",caret:3,start:2,end:2});
  assert.deepEqual(cgSymbolInsertion("聖誕快樂",0,2,"✧",120),{value:"✧快樂",caret:1,start:0,end:2});
  assert.equal(cgSymbolInsertion("123",3,3,"♡",3),null);
  assert.equal(cgSymbolInsertion("123",1,3,"♡",3).value,"1♡");
  assert.equal(cgSymbolInsertion("A",1,1,"👩‍❤️‍👨",2),null);
});
class FakeNode extends EventTarget{
  constructor(doc,tag=""){super();this.ownerDocument=doc;this.tagName=tag;this.children=[];this.attrs={};this.hidden=false;this.textContent="";this.disabled=false;}
  append(...items){this.children.push(...items);}
  replaceChildren(...items){this.children=items;}
  setAttribute(k,v){this.attrs[k]=v;}
  contains(target){return this===target||this.children.some(child=>child.contains?.(target));}
  focus(){this.focused=true;}
  click(){this.dispatchEvent(new Event("click",{bubbles:true}));}
}
function mockDoc(){const doc={defaultView:{Event},createElement:tag=>new FakeNode(doc,tag),createTextNode:text=>({textContent:text})};return doc;}
test("rendering uses text nodes, and only special symbols gain the cute visual span",()=>{
  const doc=mockDoc(),target=doc.createElement("span");
  renderCGSymbolText(target,"<script>不執行</script>♡");
  assert.equal(target.children[0].textContent,"<script>不執行</script>");
  assert.equal(target.children[1].className,"cg-text-symbol");
  assert.equal(target.children[1].textContent,"♡");
});
test("both editor pickers insert safely, notify normal input listeners, toggle and disable independently",()=>{
  const doc=mockDoc(),form=doc.createElement("form");
  function createField(tag){
    const wrapper=doc.createElement("div"),field=doc.createElement(tag),toggle=doc.createElement("button"),panel=doc.createElement("div");
    Object.assign(field,{value:"小野貓",selectionStart:2,selectionEnd:2,maxLength:120,
      scrollLeft:15,scrollTop:8,
      setRangeText(symbol,start,end){this.value=this.value.slice(0,start)+symbol+this.value.slice(end);this.scrollLeft=80;this.scrollTop=50;},
      setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;}});
    panel.hidden=true;wrapper.append(field,toggle,panel);
    wrapper.querySelector=selector=>selector==="input,textarea"?field:selector===".cg-symbol-toggle"?toggle:panel;
    return {wrapper,field,toggle,panel};
  }
  const a=createField("input"),b=createField("textarea");
  form.querySelectorAll=()=>[a.wrapper,b.wrapper];
  const picker=attachCGSymbolPickers(form);let count=0;
  a.field.addEventListener("input",()=>count++);
  a.toggle.click();assert.equal(a.panel.hidden,false);assert.equal(a.toggle.attrs["aria-expanded"],"true");
  const categories=a.panel.children[0];assert.equal(categories.attrs.role,"tablist");assert.equal(categories.children.length,CG_SYMBOL_GROUPS.length);assert.equal(categories.children[0].attrs["aria-selected"],"true");assert.ok(!categories.children.some(tab=>tab.textContent==="已使用"));picker.setUsedEntries([{title:"美好♡",description:"(╥﹏╥)"}]);categories.children[5].click();assert.equal(categories.children[5].attrs["aria-selected"],"true");assert.ok(a.panel.children[1].children.some(option=>option.textContent==="(╥﹏╥)"));categories.children[0].click();assert.equal(categories.children[0].attrs["aria-selected"],"true");const heart=a.panel.children[1].children[0];heart.click();
  assert.equal(a.field.value,"小野♡貓");assert.equal(a.field.selectionStart,3);assert.equal(a.field.scrollLeft,15);assert.equal(a.field.scrollTop,8);assert.equal(count,1);assert.equal(b.field.value,"小野貓");
  a.field.maxLength=a.field.value.length;heart.click();assert.equal(a.field.value,"小野♡貓");assert.equal(count,1);assert.equal(a.panel.children.at(-1).textContent,"已達文字長度上限");
  b.toggle.click();assert.equal(a.panel.hidden,true);assert.equal(b.panel.hidden,false);
  picker.setDisabled(true);assert.equal(b.panel.hidden,true);assert.equal(a.toggle.disabled,true);assert.equal(b.toggle.disabled,true);
  picker.setDisabled(false);assert.equal(a.toggle.disabled,false);
});
test("CG title and description expose accessible symbol buttons and decorate the card and viewer",()=>{
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const source=readFileSync(new URL("../public/cg-gallery.js",import.meta.url),"utf8");
  for(const id of ["cgTitleSymbols","cgDescriptionSymbols"]){assert.match(html,new RegExp('aria-controls="'+id+'"[^>]*>♡</button>'));assert.match(html,new RegExp('id="'+id+'"[^>]*hidden'));}
  assert.match(source,/renderCGSymbolText\(title,entry.title\)/);
  assert.match(source,/renderCGSymbolText\(\$\("cgViewerTitle"\)/);
  assert.match(source,/const description=\$\("cgViewerDescription"\)/);
  assert.match(source,/renderCGSymbolText\(description,entry.description/);
});

test("ASCII and Chinese ellipses stay exactly as entered and inherit the surrounding font",()=>{
  const doc=mockDoc(),target=doc.createElement("span");
  for(const value of ["妳的禮物是……","徐宴兮：爹地......已經穿好了。","原本⋯⋯"]){
    renderCGSymbolText(target,value);
    assert.equal(target.children.length,1);
    assert.equal(target.children[0].textContent,value);
    assert.equal(target.children[0].className,undefined);
  }
});
test("symbol buttons are positioned inside both input boxes, with space reserved for text",()=>{
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
 assert.match(html,/<div class="cg-symbol-input-wrap"><input id="cgTitleInput"[^>]*><button[^>]*aria-controls="cgTitleSymbols"/);
 assert.match(html,/<div class="cg-symbol-input-wrap cg-symbol-input-wrap-multiline"><textarea id="cgDescriptionInput"[^>]*><\/textarea><button[^>]*aria-controls="cgDescriptionSymbols"/);
 assert.match(css,/\.cg-symbol-input-wrap input,\.cg-symbol-input-wrap textarea\{[^}]*padding-right:48px/);
 assert.match(css,/\.cg-symbol-toggle\.button\{position:absolute;right:7px;top:50%/);
 assert.match(css,/\.cg-symbol-input-wrap-multiline \.cg-symbol-toggle\.button\{top:7px;transform:none/);
});

test("CG dropdown floats instead of expanding the editor and offers tabbed categories",()=>{
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(css,/\.cg-symbol-picker\{position:absolute[^}]*top:calc\(100% \+ 5px\)[^}]*max-height:min\(290px,42dvh\)/);
  assert.doesNotMatch(css,/\.cg-symbol-picker\[data-side=above\]/);
  assert.match(css,/\.cg-symbol-picker \.cg-symbol-grid\{[^}]*overflow:auto/);
  assert.match(css,/\.cg-symbol-picker\[hidden\]\{display:none\}/);
  assert.equal(CG_SYMBOL_GROUPS.length,6);
  assert.ok(new Set(CG_SYMBOL_GROUPS.flatMap(group=>group.symbols)).size>=80);
});

test("the symbol palette has text presentation only, with no emoji presentation characters or colored emoji selectors",()=>{
  for(const group of CG_SYMBOL_GROUPS)for(const symbol of group.symbols){
    assert.doesNotMatch(symbol,/[\p{Emoji_Presentation}\uFE0F☺☻]/u);
    for(const [index,char] of Array.from(symbol).entries())if(/\p{Emoji}/u.test(char)&&/\p{Extended_Pictographic}/u.test(char))assert.equal(Array.from(symbol)[index+1],"\uFE0E",symbol);
  }
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  for(const button of html.match(/<button[^>]*class="cg-symbol-toggle[^>]*>[^<]*<\/button>/g)){assert.doesNotMatch(button,/\stitle=/);assert.match(button,/>♡<\/button>$/);}
});

test("legacy options appear in existing categories only when present in actual CG captions",()=>{
  const used=collectCGUsedSymbols([{title:"測試♡ (╥﹏╥)",description:"✿"}]);
  assert.ok(used.includes("♡"));
  assert.ok(used.includes("(╥﹏╥)"));
  assert.ok(used.includes("✿"));
  assert.ok(!used.includes("(¬_¬)"));
  assert.deepEqual(collectCGUsedSymbols([{title:"常規文字",description:"🎀"}]),[]);
  assert.ok(!CG_SYMBOL_GROUPS.some(group=>group.symbols.includes("(╥﹏╥)")));
  const merged=mergeCGSymbolGroups([{title:"♡",description:"(╥﹏╥)"}]);assert.deepEqual(merged.map(group=>group.name),CG_SYMBOL_GROUPS.map(group=>group.name));assert.ok(merged.find(group=>group.name==="顏文字").symbols.includes("(╥﹏╥)"));assert.ok(!merged.flatMap(group=>group.symbols).includes("(¬_¬)"));
});

test("removed divider and music choices do not reappear through saved-caption merging",()=>{
 const groups=mergeCGSymbolGroups([{title:"♫ ────୨ৎ────",description:"☾ ☽ . ݁₊ ⊹ . ݁ ⟡ ݁ . ⊹ ₊ ݁."}]);
 assert.deepEqual(groups.map(g=>g.name),["愛心","星光","花草","其他","蝴蝶結","顏文字"]);
 const options=groups.flatMap(g=>g.symbols);
 for(const sym of ["♫","────୨ৎ────",". ݁₊ ⊹ . ݁ ⟡ ݁ . ⊹ ₊ ݁."])assert.ok(!options.includes(sym),sym);
 assert.ok(!groups.find(g=>g.name==="花草").symbols.includes("☾"));
 assert.ok(!groups.find(g=>g.name==="花草").symbols.includes("☽"));
 assert.ok(groups.find(g=>g.name==="其他").symbols.includes("☾"));
 assert.ok(groups.find(g=>g.name==="其他").symbols.includes("☽"));
 assert.equal(cgTextParts("♫ ────୨ৎ────").map(p=>p.text).join(""),"♫ ────୨ৎ────");
});

test("manually removed symbols are not returned by used-caption merging",()=>{
 const deleted=["𓆝 𓆟 𓆞 𓆝 𓆟","°❀⋆.ೃ࿔*:･","𓇼","ꕤ","࣪ ִֶָ☾.","𓍼","⡞⠳⣄⣀⣠⠞⢷ ֹ۪","𖾕𖾝𖽙𖾟","༘⋆","⤷ ゛ ˎˊ˗","ᵗ᷒ᰰ","⋆.˚໑ ݁༝ ۫ ׅ","᭪༊","𓍯𓂃𓏧♡","ᥫ᭡.","ᥫ᭡.ִֶָ𓂃","ᥫ᭡"];
 const palette=mergeCGSymbolGroups([{title:deleted.join(" "),description:"ꕤ"}]);
 const options=palette.flatMap(group=>group.symbols);
 for(const symbol of deleted)assert.ok(!options.includes(symbol),symbol);
 assert.equal(cgTextParts(deleted.join(" ")).map(p=>p.text).join(""),deleted.join(" "));
});

test("the ten requested kaomoji are always available exactly as provided",()=>{
 const requested=["(శωశ)","(๑´ڡ`๑)","(❛◡❛✿)","( • ̀ω•́ )","-`д´-","｡ﾟ(ﾟ´ω`ﾟ)ﾟ｡","(｡í _ ì｡)","(｡ŏ_ŏ)","(•ө•)","( ⸝⸝´꒳`⸝⸝)"];
 const faces=mergeCGSymbolGroups([]).find(group=>group.name==="顏文字").symbols;
 for(const symbol of requested){assert.equal(faces.filter(value=>value===symbol).length,1);assert.deepEqual(cgTextParts("前"+symbol+"後"),[{text:"前",symbol:false},{text:symbol,symbol:true},{text:"後",symbol:false}]);}
});

test("the three selected faces are retired but hugging heart kaomoji stays available",()=>{
 const removed=["ᥬᩤ","𐔌՞ ܸ.ˬ.ܸ՞𐦯",">ᴗ<"];
 const groups=mergeCGSymbolGroups([{title:removed.join(" "),description:"(づ♡ ᵕ ♡)づ"}]);
 const options=groups.flatMap(group=>group.symbols);for(const face of removed){assert.ok(!options.includes(face),face);}
 assert.ok(groups.find(group=>group.name==="顏文字").symbols.includes("(づ♡ ᵕ ♡)づ"));
 assert.ok(CG_SYMBOL_GROUPS.find(group=>group.name==="顏文字").symbols.includes("(づ♡ ᵕ ♡)づ"));
});

test("split aesthetic ornaments retain their warm-gold symbol parts without changing title punctuation",()=>{
 const left="˚.⋆꒰১",right="໒꒱⋆.˚",title="妳的禮物是......";
 assert.deepEqual(cgTextParts(left+title+right),[{text:left,symbol:true},{text:title,symbol:false},{text:right,symbol:true}]);
 assert.deepEqual(cgTextParts("✮ ⋆ ˚雪夜｡𖦹"),[{text:"✮ ⋆ ˚",symbol:true},{text:"雪夜",symbol:false},{text:"｡𖦹",symbol:true}]);
 assert.deepEqual(cgTextParts("正常的英文 abc、標點......、中文……"),[{text:"正常的英文 abc、標點......、中文……",symbol:false}]);
});

test("three additional user kaomoji stay exact and highlighted",()=>{
 const faces=mergeCGSymbolGroups([]).find(group=>group.name==="顏文字").symbols;
 for(const symbol of ["♡(ӦｖӦ｡)","(҂ `з´ )","ଘ(੭ˊᵕˋ)੭"]){assert.equal(faces.filter(value=>value===symbol).length,1);assert.deepEqual(cgTextParts("前"+symbol+"後"),[{text:"前",symbol:false},{text:symbol,symbol:true},{text:"後",symbol:false}]);}
});

test("new faces remain complete, unique and available before any captions are loaded",()=>{
  const faces=mergeCGSymbolGroups([]).find(g=>g.name==="顏文字").symbols;
  assert.equal(new Set(faces).size,faces.length);
  for(const face of ["◟꒰◍´Д‵◍꒱◞","(*´艸`*)","( ⸝⸝>⤚<)","(ಠ_ಠ)","(´,_ゝ`)"]){
    assert.ok(faces.includes(face),face);
    assert.deepEqual(cgTextParts("前"+face+"後"),[{text:"前",symbol:false},{text:face,symbol:true},{text:"後",symbol:false}]);
  }
  assert.ok(faces.every(face=>!/[\u202a\ufeff]/u.test(face)));
});

test("retired faces cannot reappear in the picker from old titles or descriptions",()=>{
  const retired=["(๑⃙⃘·́ω·̀๑⃙⃘)","( ⑉¯ ꇴ ¯⑉ )","( ᵒ̴̶̷᷄꒳ᵒ̴̶̷᷅ )","(  ˃᷄˶˶̫˶˂᷅  )","( ;ᯅ; )"];
  const groups=mergeCGSymbolGroups([{title:retired.join(""),description:retired.join(" ")}]);
  const options=groups.find(g=>g.name==="顏文字").symbols;
  for(const face of retired){
    assert.ok(!options.includes(face));
    assert.deepEqual(cgTextParts(face),[{text:face,symbol:true}]);
  }
  assert.ok(options.includes("(*´艸`*)"));
});

test("the font check skips missing characters and keeps supported faces, including without a canvas",()=>{
  let glyph;
  const ctx={clearRect(){},fillText(c){glyph=c;},getImageData(){return {data:[0,1,["\u0378","\u0379","ᯅ"].includes(glyph)?2:3]};}};
  const field={ownerDocument:{defaultView:{getComputedStyle:()=>({fontFamily:"sans-serif"})},createElement:()=>({getContext:()=>ctx})}};
  const supported=createFaceFilter(field);
  assert.equal(supported("( ;ᯅ; )"),false);
  assert.equal(supported("(〃∀〃)"),true);
  assert.equal(createFaceFilter({ownerDocument:{}})("(〃∀〃)"),true);
});

 test("warm-gold editor uses a single selectable text surface instead of a duplicate mirror",()=>{
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const js=readFileSync(new URL("../public/cg-symbols.js",import.meta.url),"utf8");
  assert.match(css,/\.cg-symbol-editor \.cg-text-symbol\{[^}]*color:var\(--gold2\)/);
  assert.match(css,/::highlight\(cg-title-gold\)/);
  assert.match(css,/\.cg-symbol-editor::selection/);
  assert.match(js,/editor.contentEditable="plaintext-only"/);
  assert.match(js,/source.hidden=true/);
  assert.match(js,/highlights.set\(highlightName,new HighlightClass\(\.\.\.ranges\)\)/);
  assert.doesNotMatch(css,/\.cg-symbol-mirror|\.cg-symbol-colored/);
  assert.doesNotMatch(js,/cg-symbol-mirror|cg-symbol-colored/);
});

 test("recombined and split faces remain gold without coloring ordinary captions",()=>{
   for(const face of ["٩(๑♡ᵕ♡๑)۶","(♡ˊᵕˋ♡)","(・ω・)","(๑´艸`๑)","(ಠ♡ಠ)"]){
     assert.deepEqual(cgTextParts("前"+face+"後"),[{text:"前",symbol:false},{text:face,symbol:true},{text:"後",symbol:false}],face);
   }
   for(const plain of ["普通文字(中文說明)","(Hello)","(2026)","正常文字……"])assert.deepEqual(cgTextParts(plain),[{text:plain,symbol:false}]);
 });

 test("photo viewer columns remain stable as the open attribute is removed during fade-out",()=>{
 const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
 assert.match(css,/\:is\(\.scene-viewer,\.cg-viewer,\.lightbox\)\{[^}]*flex-direction:column/);
 assert.match(css,/\:is\(\.scene-viewer,\.cg-viewer,\.lightbox\)\[open\]\{display:flex\}/);
 });

test("all 15 requested faces appear once even with repeated captions, and the boxed face stays retired",()=>{
  const requested=["(ﾟДﾟ;)","Σ(ﾟДﾟ)","Σ(°△°|||)","(꒪꒫꒪|||)","(꒪ཫ꒪; )","(｡ŏ﹏ŏ)",
    "٩(๑˃̵ᴗ˂̵๑)۶","٩(｡˃ ᵕ ˂ )و","(灬ºωº灬)♡","(˶ᵔ ᵕ ᵔ˶)","(˶˃ ᵕ ˂˶)♡",
    "( ˘•ω•˘ )","(ಠ益ಠ)","(╬•̀皿•́)ง","(੭ु `Д´ )੭ु⁾⁾"];
  const retired="ヽ(✿ﾟ▽ﾟ)ノ";
  const text=[...requested,retired,"*(ಠ益ಠ)*","(｡♥︎‿♥︎｡)","(｡♥‿♥｡)"].join(" ");
  for(const entries of [[],[{title:text,description:text}]]){
    const faces=mergeCGSymbolGroups(entries).find(g=>g.name==="顏文字").symbols;
    assert.equal(faces.length,new Set(faces.map(f=>f.replace(/\uFE0E/g,""))).size);
    for(const face of requested)assert.equal(faces.filter(f=>f===face).length,1,face);
    assert.ok(!faces.includes(retired));
    assert.ok(!faces.includes("*(ಠ益ಠ)*"));
  }
  assert.deepEqual(cgTextParts(retired),[{text:retired,symbol:true}]);
});

test("caption-only faces stay with their emotion, without changing the default selection",()=>{
  const faces=entries=>mergeCGSymbolGroups(entries).find(g=>g.name==="顏文字").symbols;
  const defaults=faces([]);
  const merged=faces([{description:"(╥﹏╥) (｀Д´) (⊙_⊙) (≧▽≦)"}]);
  assert.deepEqual(merged.filter(f=>defaults.includes(f)),defaults);
  for(const [start,extra,end] of [
    ["٩(๑˃̵ᴗ˂̵๑)۶","(≧▽≦)","(*´艸`*)"],
    ["Σ(ﾟДﾟ)","(⊙_⊙)","(｡ŏ﹏ŏ)"],
    ["ಥ_ಥ","(╥﹏╥)","( ˘•ω•˘ )"],
    ["(ಠ_ಠ)","(｀Д´)",null]
  ]){
    assert.ok(merged.indexOf(start)<merged.indexOf(extra));
    if(end)assert.ok(merged.indexOf(extra)<merged.indexOf(end));
  }
});
