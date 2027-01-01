import {test} from "node:test";
import assert from "node:assert/strict";
import {characterAffiliations,characterMemberships} from "../public/character-affiliations.js";
import {characterDirectoryGroups,characterCategoryOptions,filterCharacterCategory,moveGroupedOrderItem,orderMembers} from "../public/archive-pages.js";
import {mapDirectory,placeRelations} from "../public/map-places.js";
import {archiveRelations} from "../public/archive-relations.js";
import {serializeCharacterField} from "../public/character-multi-fields.js";
const person={id:"p",name:"測試",city:"京川市 | 臨港市｜京川市",faction:"墨宸會 | 黑色秩序",family:"霍家"};
test("separate existing pipe values, keep district punctuation and ignore duplicate memberships",()=>{
 assert.deepEqual(characterAffiliations(person.city),["京川市","臨港市"]);
 assert.deepEqual(characterAffiliations("法國・巴黎西郊・安利莊園｜京川市"),["法國・巴黎西郊・安利莊園","京川市"]);
 assert.deepEqual(characterMemberships(person),["霍家","墨宸會","黑色秩序"]);
 assert.equal(serializeCharacterField("city",["京川市","臨港市","京川市"]),"京川市｜臨港市");
 assert.equal(serializeCharacterField("faction",["墨宸會","黑色秩序"]),"墨宸會｜黑色秩序");
});
test("one character appears in every city and faction, but only once in all-person view",()=>{
 for(const [field,names] of [["city",["京川市","臨港市"]],["faction",["墨宸會","黑色秩序"]]]){
  const groups=characterDirectoryGroups([person],field);
  assert.deepEqual(new Set(groups.map(g=>g.key)),new Set(names));
  assert.ok(groups.every(g=>g.entries.length===1&&g.entries[0]===person));
  assert.ok(names.every(n=>filterCharacterCategory([person],field+":"+n).entries[0]===person));
  assert.ok(names.every(n=>characterCategoryOptions([person]).some(o=>o.value===field+":"+n)));
 }
 assert.equal(characterDirectoryGroups([person],"all")[0].entries.length,1);
});
test("map and archive relationships resolve each city and faction separately",()=>{
 const factions=[{id:"f1",name:"墨宸會"},{id:"f2",name:"黑色秩序"}],data={characters:[person],factions};
 const places=mapDirectory([],data.characters);
 assert.ok(!places.some(p=>p.name===person.city));
 for(const name of ["京川市","臨港市"]){
  assert.equal(placeRelations(places.find(p=>p.name===name&&!p.city),places,data).characters[0],person);
 }
 assert.deepEqual(factions.map(f=>orderMembers(f,[person]).map(p=>p.id)),[["p"],["p"]]);
 const related=archiveRelations(data,places)("characters",person);
 assert.deepEqual(related.factions.map(f=>f.id),["f1","f2"]);
});
test("shared group sorting keeps a unique rank list and reorders only occupied group slots",()=>{
 const other={id:"q",city:"京川市"},outside={id:"r",city:"青陵市"},items=[person,outside,other];
 const sorted=moveGroupedOrderItem(items,0,2,p=>characterAffiliations(p.city).includes("京川市"));
 assert.deepEqual(sorted.map(p=>p.id),["q","r","p"]);
});

test("city and faction lists use non-clickable separators only between entries, and metadata aligns at the top",async()=>{
 const {readFileSync}=await import("node:fs");
 const app=readFileSync(new URL("../public/app.js",import.meta.url),"utf8"),css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
 assert.match(app,/isList=f==="city"\|\|f==="faction"/);
 assert.match(app,/for\(const \[index,name\] of \(names.length\?names:\["未設定"\]\)\.entries\(\)\)/);
 assert.match(app,/if\(index\)value.append\(document.createTextNode\("｜"\)\)/);
 assert.match(app,/if\(f==="city"\|\|!names.length\)continue/);
 assert.match(app,/item.replaceWith\(link\)/);
 assert.doesNotMatch(app,/join\(" ｜ "\)|createTextNode\(" ｜ "\)/);
 const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
 assert.match(theme,/\.detail-dialog \.detail-affiliation-list\{display:block;[^}]*overflow-wrap:anywhere/);
 assert.match(css,/\.detail-meta\{align-items:start\}/);
 assert.match(css,/\.detail-meta>\.detail-field\{align-self:start;align-content:start\}/);
});
