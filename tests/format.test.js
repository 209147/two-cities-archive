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
