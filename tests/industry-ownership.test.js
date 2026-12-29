import test from "node:test";
import assert from "node:assert/strict";
import {resolveIndustryOwner,resolveIndustryFaction,industrySceneAffiliation,industryOwnerOptions} from "../public/industry-ownership.js";
const factions=[{id:"f1",name:"盛方會"},{id:"f2",name:"靳家"}];
const industries=[{id:"g1",name:"盛方集團",owner:"盛方會"},{id:"g2",name:"赤桐集團",owner:"靳家"},{id:"b1",name:"瀾庭",owner:"盛方集團"},{id:"g3",name:"子公司",owner:"赤桐集團"},{id:"b2",name:"品牌",owner:"子公司"}];
test("industry owner links to the immediate group or faction",()=>{
  assert.equal(resolveIndustryOwner(factions,industries,"盛方集團").record.id,"g1");
  assert.equal(resolveIndustryOwner(factions,industries,"靳家").kind,"factions");
  assert.equal(resolveIndustryOwner(factions,industries,"赤桐集團").record.id,"g2");
});
test("scene affiliation follows multiple group levels",()=>{
  assert.equal(industrySceneAffiliation(factions,"盛方集團",industries),"盛方會");
  assert.equal(industrySceneAffiliation(factions,"赤桐集團",industries),"靳家");
  assert.equal(industrySceneAffiliation(factions,"子公司",industries),"靳家");
  assert.equal(industrySceneAffiliation(factions,"獨立",[...industries,{name:"獨立",owner:"中立"}]),"中立");
});
test("legacy aliases work only when no explicit group owner supersedes them",()=>{
  assert.equal(resolveIndustryFaction(factions,"盛方集團").id,"f1");
  assert.equal(industrySceneAffiliation(factions,"盛方集團",[{name:"盛方集團",owner:"靳家"}]),"靳家");
  assert.equal(industrySceneAffiliation(factions,"盛方集團",[{name:"盛方集團",owner:""}]),"盛方會");
});
test("cycles, missing and ambiguous records never select an arbitrary faction",()=>{
  const cycle=[{name:"甲",owner:"乙"},{name:"乙",owner:"甲"}];
  assert.equal(industrySceneAffiliation(factions,"甲",cycle),"");
  assert.equal(industrySceneAffiliation(factions,"未知",industries),"");
  assert.equal(resolveIndustryOwner(factions,[...industries,{id:"duplicate",name:"盛方集團",owner:"靳家"}],"盛方集團"),undefined);
  assert.equal(resolveIndustryOwner(factions,industries,"盛方集團",undefined,"g1"),undefined);
});
test("picker discovers group names even before they have child industries",()=>{
  const group={id:"new",name:"新集團",owner:"靳家"};
  const options=industryOwnerOptions(factions,[...industries,group],industries[2],["外部勢力"]);
  assert.ok(options.includes("新集團"));
  assert.ok(options.includes("盛方集團"));
  assert.ok(options.includes("赤桐集團"));
  assert.ok(!options.includes("瀾庭"));
  assert.ok(options.includes("中立"));
});
