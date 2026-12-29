import test from "node:test";
import assert from "node:assert/strict";
import {markdownBlock,markdownMentionSegments} from "../public/markdown-editor.js";
test("inline editor block styles match stored archive Markdown",()=>{
  for(const [raw,kind,text,prefix] of [
    ["# 標題","h1","標題","# "],["## 次標","h2","次標","## "],["### 小標","h3","小標","### "],
    ["> 引用","quote","引用","> "],["-# 小字","subtext","小字","-# "],["- 清單","list","清單","- "],
    ["#傅敬年","plain","#傅敬年",""],["###","plain","###",""],["-#","plain","-#",""],["## ","h2","","## "]
  ])assert.deepEqual(markdownBlock(raw),{kind,text,prefix});
});

test("recognized mentions retain source spelling and block prefix offsets",()=>{
  const raw="- #徐宴兮、#傅敬年",block=markdownBlock(raw);
  const refs=[{start:2,end:6},{start:7,end:11}];
  assert.deepEqual(markdownMentionSegments(block.text,block.prefix.length,refs),[{text:"#徐宴兮",mention:true},{text:"、",mention:false},{text:"#傅敬年",mention:true}]);
  assert.deepEqual(markdownMentionSegments("含 #未知人物",0,[]),[{text:"含 #未知人物",mention:false}]);
});
