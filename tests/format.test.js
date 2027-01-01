import {test} from "node:test";
import assert from "node:assert/strict";
import {compareNames,zoomValue,coverGeometry,parseInline} from "../public/format.js";
import {findMentions} from "../public/mentions.js";
test("Taiwan Zhuyin ordering uses the full surname and name; English alphabetic",()=>{
  assert.deepEqual(["謝景川","毛晚棠","林予安","傅敬年","Aaron","Bill","凱特","時與"].sort(compareNames),["毛晚棠","傅敬年","林予安","凱特","謝景川","時與","Aaron","Bill"]);
});
test("cover zoom is bounded and allows movement on both axes at 200%",()=>{
  assert.equal(zoomValue(0),100);assert.equal(zoomValue(999),300);assert.equal(zoomValue(undefined),100);
  assert.deepEqual(coverGeometry(200,300,400,600,100),{overX:0,overY:0});
  assert.deepEqual(coverGeometry(200,300,400,600,200),{overX:200,overY:300});
});
test("inline markdown and a direct character mention in running Chinese text",()=>{
  const person={name:"許承彥",id:"11111111-1111-4111-8111-111111111111"};
  const text="**粗體** *斜體* __底線__ ~~刪除~~ ***粗斜體*** #許承彥的兄弟。";
  const nodes=parseInline(text,findMentions(text,[person]));
  assert.deepEqual(nodes.filter(n=>n.type!=="text").map(n=>n.type),["strong","em","u","s","strong-em","mention"]);
  assert.equal(nodes.at(-2).ref.id,person.id);
  assert.equal(nodes.at(-1).text,"的兄弟。");
  assert.equal(parseInline("**#許承彥**",findMentions("**#許承彥**",[person]))[0].children[0].type,"mention");
});

test("all ordinary character photos expose framing controls and crop thumbnails independently",async()=>{
  const {readFileSync}=await import("node:fs");
  const js=readFileSync(new URL("../public/app.js",import.meta.url),"utf8");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  assert.match(js,/state\.photos\.forEach\(\(p,i\)=>\{[\s\S]*?applyFrame\(img,p\);\s*const adjust=button\(i===0\?"封面 · 調整取景":"調整取景"/);
  assert.match(js,/openCoverEditor\(p,i\)/);
  const detail=js.slice(js.indexOf("function renderCharacterDetail("),js.indexOf("const photoWheel="));
  assert.match(detail,/const photos=characterPortraitPhotos\(c\)/);
  assert.match(detail,/openLightbox\(photos,0\)/);
  assert.match(detail,/openLightbox\(photos,i\)/);
  assert.doesNotMatch(detail,/c\.photos/);
  assert.match(detail,/applyFrame\(img,p\);b\.append\(img\);gallery\.append\(b\)/);
  assert.match(html,/id="coverDialogTitle"/);
});

function luminance(hex){
  assert.match(hex,/^#[0-9a-f]{6}$/i);
  const [r,g,b]=hex.slice(1).match(/../g).map(pair=>{
    const channel=parseInt(pair,16)/255;
    return channel<=0.04045?channel/12.92:((channel+0.055)/1.055)**2.4;
  });
  return 0.2126*r+0.7152*g+0.0722*b;
}

test("Markdown heading colors are distinct from archive field headings and body text",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  assert.match(html,/href="\.\/styles\.css[^"]*"[\s\S]*href="\.\/noir-theme\.css/);
  assert.match(css,/\.rich-text h3\.rich-line,\.rich-text h4\.rich-line,\.rich-text h5\.rich-line\{[^}]*color:var\(--markdown-heading\)/);
  assert.match(theme,/\.section-block h3,[^{]*\{color:var\(--archive-muted-gold\)/);
  // Resolve the final palette, not the fallback values before the theme loads.
  const colors=new Map();
  for(const [,root] of (css+theme).matchAll(/:root\{([^}]+)\}/g)){
    for(const [,key,value] of root.matchAll(/--([\w-]+):([^;}]+)/g))colors.set(key,value.trim());
  }
  const body=css.match(/\.rich-text\{[^}]*color:(#[\da-f]{6});/i)?.[1];
  const background=theme.match(/\.dialog\{background:(#[\da-f]{6});/i)?.[1];
  const text=[body,colors.get("markdown-heading"),colors.get("archive-muted-gold")];
  assert.equal(new Set(text).size,3);
  for(const color of [...text,colors.get("mention"),colors.get("mention-hover"),colors.get("quote")]){
    assert.ok((luminance(color)+0.05)/(luminance(background)+0.05)>=4.5,color+" lacks contrast on "+background);
  }
  assert.match(css,/--mention-hover:var\(--mention\);/);
  assert.match(theme,/--quote:#a1a09e;--quote-border:#5d5c5a/);
  assert.match(css,/\.character-mention\{[^}]*color:var\(--mention\)/);
  assert.match(css,/\.character-mention\{[^}]*text-decoration-color:var\(--mention-underline\)/);
  assert.match(css,/--mention-underline:#d1c7b785;/);
  assert.match(css,/\.character-mention:hover,\.character-mention:focus-visible\{[^}]*text-decoration-color:var\(--gold2\)/);
  assert.doesNotMatch(css,/text-decoration-color:#5d91a28c/);
  assert.match(css,/\.character-mention:hover,\.character-mention:focus-visible\{[^}]*color:var\(--mention-hover\)/);
  assert.match(css,/\.rich-text blockquote\.rich-line\{[^}]*border-left:2px solid var\(--quote-border\);[^}]*color:var\(--quote\)/);
});
