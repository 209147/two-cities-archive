import {test} from "node:test";
import assert from "node:assert/strict";
import {compareEvents} from "../public/archive-pages.js";
test("event chronology uses displayed dates, then undated labels",()=>{
  const dates=[
    {title:"late",time:"2026-12-26 12:30"},
    {title:"custom",time:"2026-12-24 08:30",sortTime:"2027-12-24T08:30"},
    {title:"early",time:"2026年12月26日"},
    {title:"undated",time:"後日談"},
    {title:"mid",time:"2026/12/26 08:00"}
  ];
  assert.deepEqual([...dates].sort(compareEvents).map(e=>e.title),["custom","early","mid","late","undated"]);
  assert.deepEqual([...dates].sort((a,b)=>compareEvents(a,b,"desc")).map(e=>e.title),["late","mid","early","custom","undated"]);
});

test("manual character and member order survives renames and appends new entries",async()=>{
  const {orderCharacters,orderMembers}=await import("../public/archive-pages.js");
  assert.deepEqual(orderCharacters([{id:"a",name:"A",directoryOrder:1},{id:"b",name:"Z",directoryOrder:0},{id:"c",name:"B"}]).map(f=>f.id),["b","a","c"]);
  assert.deepEqual(orderMembers({name:"甲會",memberOrder:["y","x","deleted"]},[{id:"x",name:"A",faction:"甲會"},{id:"y",name:"Z",faction:"甲會"},{id:"n",name:"B",faction:"甲會"},{id:"other",name:"A",faction:"乙會"}]).map(c=>c.id),["y","x","n"]);
});

test("archive directories use explicit order, keep normal defaults, and append new records",async()=>{
  const {orderArchiveEntries}=await import("../public/archive-pages.js");
  const events=[{id:"a",title:"A",time:"2026-01-02"},{id:"b",title:"B",time:"2026-01-01"}];
  assert.deepEqual(orderArchiveEntries("events",events).map(e=>e.id),["b","a"]);
  assert.deepEqual(orderArchiveEntries("events",[{...events[0],directoryOrder:0},{...events[1],directoryOrder:1},{id:"c",title:"C",time:"2025-01-01"}]).map(e=>e.id),["a","b","c"]);
  for(const kind of ["factions","industries"]){
    const entries=[{id:"a",name:"A",directoryOrder:1},{id:"b",name:"Z",directoryOrder:0},{id:"c",name:"B"}];
    assert.deepEqual(orderArchiveEntries(kind,entries).map(e=>e.id),["b","a","c"]);
  }
});

test("members match either faction or family once and update as affiliations change",async()=>{
  const {orderMembers,findNamedEntry}=await import("../public/archive-pages.js");
  const faction={id:"f",name:"盛方會",memberOrder:["b","a"]};
  const people=[{id:"a",name:"甲",faction:"盛方會",family:"盛方會"},{id:"b",name:"乙",family:" 盛方會 "},{id:"c",name:"丙",faction:"其他"}];
  assert.deepEqual(orderMembers(faction,people).map(c=>c.id),["b","a"]);
  assert.deepEqual(orderMembers(faction,[{...people[0],faction:"其他",family:"其他"},people[2]]),[]);
  assert.equal(findNamedEntry([faction]," 盛方會 "),faction);
  assert.equal(findNamedEntry([faction],"盛方"),undefined);
});
test("related events link exact titles and preserve unmatched text and delimiters",async()=>{
  const {relatedEventParts}=await import("../public/archive-pages.js");
  const entries=[{id:"a",title:"事件甲"},{id:"b",title:"事件乙"},{id:"c",title:"帶、符號"}];
  const text="事件甲、事件乙，未建立\n帶、符號";
  const parts=relatedEventParts(text,entries,"a");
  assert.equal(parts.map(p=>p.text).join(""),text);
  assert.deepEqual(parts.filter(p=>p.record).map(p=>p.record.id),["b","c"]);
});

test("faction categories are dynamic, deduplicated, and filter by exact type",async()=>{
  const {factionCategoryOptions,archiveCategoryGroups}=await import("../public/archive-pages.js");
  const records=[{id:"a",name:"甲",type:"地下勢力"},{id:"b",name:"乙",type:"政商世家"},{id:"c",name:"丙",type:" 地下勢力 "},{id:"d",name:"丁"}];
  const options=factionCategoryOptions(records);
  assert.deepEqual(new Set(options.map(o=>o.label)),new Set(["不分區","地下勢力","政商世家","未設定類型"]));
  assert.deepEqual(new Set(archiveCategoryGroups("factions",records,"type:地下勢力")[0].entries.map(e=>e.id)),new Set(["a","c"]));
  assert.deepEqual(archiveCategoryGroups("factions",records,"type:")[0].entries.map(e=>e.id),["d"]);
  assert.equal(archiveCategoryGroups("factions",records,"")[0].entries.length,4);
  assert.equal(factionCategoryOptions(records.filter(e=>e.id!=="b")).some(o=>o.label==="政商世家"),false);
});
test("industries automatically group by owner or location while preserving manual order",async()=>{
  const {archiveCategoryGroups}=await import("../public/archive-pages.js");
  const records=[{id:"a",name:"A",owner:"盛方集團",location:"臨港市",directoryOrder:2},{id:"b",name:"B",owner:" 盛方集團 ",location:"京川市",directoryOrder:0},{id:"c",name:"C",owner:"世鼎集團",location:"臨港市",directoryOrder:1},{id:"d",name:"D"}];
  const owners=archiveCategoryGroups("industries",records,"owner");
  assert.deepEqual(owners.find(g=>g.name==="盛方集團").entries.map(e=>e.id),["b","a"]);
  assert.deepEqual(owners.map(g=>g.entries.length),[1,1,2]);
  assert.equal(owners[1].name,"未分類");
  const locations=archiveCategoryGroups("industries",records,"location");
  assert.deepEqual(locations.find(g=>g.name==="臨港市").entries.map(e=>e.id),["c","a"]);
  assert.deepEqual(archiveCategoryGroups("industries",records,"")[0].entries.map(e=>e.id),["b","c","a","d"]);
  assert.equal(archiveCategoryGroups("industries",records,"owner").reduce((n,g)=>n+g.entries.length,0),records.length);
});

test("plain faction leader names resolve to stable character links without #",async()=>{
  const {autoLeaderMentions}=await import("../public/archive-pages.js");
  const people=[{id:"00000000-0000-4000-8000-000000000001",name:"霍謹行"},{id:"00000000-0000-4000-8000-000000000002",name:"傅敬年"}];
  const {decodeMentions}=await import("../public/mentions.js");
  const value="霍謹行、 傅敬年，未收錄";
  const encoded=autoLeaderMentions(value,people);
  assert.equal(decodeMentions(encoded,people).text,"#霍謹行、 #傅敬年，未收錄");
  assert.equal(decodeMentions(encoded,[{...people[0],name:"霍新名"},people[1]]).text,"#霍新名、 #傅敬年，未收錄");
  assert.equal(autoLeaderMentions(encoded,people),encoded);
  assert.equal(autoLeaderMentions("代理首領",people),"代理首領");
  assert.equal(autoLeaderMentions("霍謹行",[...people,{...people[1],name:"霍謹行"}]),"霍謹行");
});

test("industry dropdown lists actual saved owners and locations and filters each independently",async()=>{
  const {industryCategoryOptions,archiveCategoryGroups}=await import("../public/archive-pages.js");
  const records=[{id:"1",name:"A",owner:"盛方集團",location:"臨港市・月灣"},{id:"2",name:"B",owner:"盛方集團",location:"京川市"},{id:"3",name:"C",owner:"世鼎集團",location:"臨港市・月灣"},{id:"4",name:"D"}];
  const options=industryCategoryOptions(records);
  assert.equal(options.filter(o=>o.label==="盛方集團").length,1);
  assert.equal(options.filter(o=>o.label==="臨港市・月灣").length,1);
  assert.deepEqual(archiveCategoryGroups("industries",records,"owner:盛方集團")[0].entries.map(e=>e.id),["1","2"]);
  assert.deepEqual(archiveCategoryGroups("industries",records,"location:臨港市・月灣")[0].entries.map(e=>e.id),["1","3"]);
  assert.deepEqual(archiveCategoryGroups("industries",records,"location:")[0].entries.map(e=>e.id),["4"]);
  assert.equal(industryCategoryOptions([...records,{name:"E",owner:"新集團",location:"新地點"}]).some(o=>o.label==="新集團"),true);
});
test("card reorder moves a full record without mutating the original draft order",async()=>{
  const {moveOrderItem}=await import("../public/archive-pages.js");
  const items=[{id:"a",photos:[{url:"a.jpg"}]},{id:"b"},{id:"c"},{id:"d"}];
  const moved=moveOrderItem(items,0,2);
  assert.deepEqual(moved.map(x=>x.id),["b","c","a","d"]);
  assert.deepEqual(moveOrderItem(moved,3,0).map(x=>x.id),["d","b","c","a"]);
  assert.equal(moved[2],items[0]);
  assert.deepEqual(items.map(x=>x.id),["a","b","c","d"]);
  assert.equal(moveOrderItem(items,0,-1),items);
  assert.equal(moveOrderItem(items,4,0),items);
});

test("character category menu reflects actual city, family and faction values and filters exact matches",async()=>{
  const {characterCategoryOptions,filterCharacterCategory}=await import("../public/archive-pages.js");
  const people=[{id:"1",city:"臨港市",family:"霍家",faction:"盛方會"},{id:"2",city:"京川市",family:"霍家",faction:"世鼎會"},{id:"3",city:" 臨港市 ",family:"無家族",faction:"中立"},{id:"4",city:"京川市",family:"傅家",faction:"霍家"},{id:"5"}];
  const options=characterCategoryOptions(people);
  assert.equal(options.filter(o=>o.value==="city:臨港市").length,1);
  assert.equal(options.filter(o=>o.label==="霍家").length,2);
  assert.deepEqual(filterCharacterCategory(people,"city:臨港市").entries.map(e=>e.id),["1","3"]);
  assert.deepEqual(filterCharacterCategory(people,"family:霍家").entries.map(e=>e.id),["1","2"]);
  assert.deepEqual(filterCharacterCategory(people,"faction:霍家").entries.map(e=>e.id),["4"]);
  assert.equal(filterCharacterCategory(people,"").entries.length,5);
  assert.deepEqual(filterCharacterCategory(people,"city:").entries.map(e=>e.id),["5"]);
  assert.equal(characterCategoryOptions([...people,{city:"新城市"}]).some(o=>o.label==="新城市"),true);
});
test("character involvement uses only named or pinned people, not unrelated descriptions or other archive types",async()=>{
  const {eventsForCharacter}=await import("../public/archive-pages.js");
  const {encodeMentions}=await import("../public/mentions.js");
  const a={id:"11111111-1111-4111-8111-111111111111",name:"傅敬年"};
  const b={id:"22222222-2222-4222-8222-222222222222",name:"傅敬"};
  const faction={id:"33333333-3333-4333-8333-333333333333",name:a.name,kind:"faction"};
  const tagged=encodeMentions("#傅敬年",[a,b]);
  const entries=[
    {id:"one",title:"一",time:"2026-12-01",people:"傅敬年、傅敬"},
    {id:"two",title:"二",time:"2026-12-02",people:tagged},
    {id:"three",title:"三",time:"2026-12-03",people:"傅敬",details:"傅敬年"},
    {id:"four",title:"四",time:"2026-12-04",people:encodeMentions("#傅敬年",[faction])}
  ];
  assert.deepEqual(eventsForCharacter(entries,a,[a,b],[a,b,faction]).map(e=>e.id),["one","two"]);
  const renamed={...a,name:"傅先生"};
  assert.deepEqual(eventsForCharacter(entries,renamed,[renamed,b],[renamed,b,faction]).map(e=>e.id),["two"]);
});

test("industry owner resolves exact faction names and documented group alias without guessing",async()=>{
  const {resolveIndustryFaction}=await import("../public/archive-pages.js");
  const sheng={id:"sheng",name:"盛方會"};
  const other={id:"other",name:"世鼎會"};
  assert.equal(resolveIndustryFaction([sheng,other],"盛方集團"),sheng);
  assert.equal(resolveIndustryFaction([sheng,other]," 世鼎會 "),other);
  assert.equal(resolveIndustryFaction([sheng,other],"世鼎集團"),undefined);
  assert.equal(resolveIndustryFaction([other],"盛方集團"),undefined);
  assert.equal(resolveIndustryFaction([sheng,{...sheng,id:"duplicate"}],"盛方集團"),undefined);
  const exact={id:"group",name:"盛方集團"};
  assert.equal(resolveIndustryFaction([sheng,exact],"盛方集團"),exact);
  assert.equal(resolveIndustryFaction([sheng,exact,{...exact,id:"dup"}],"盛方集團"),undefined);
  assert.equal(resolveIndustryFaction([sheng],""),undefined);
});

test("industry menu supports grouped views and exact value filters; group counts ascend and manual row order is preserved",async()=>{
  const {industryCategoryOptions,archiveCategoryGroups}=await import("../public/archive-pages.js");
  const records=[{id:"1",name:"A",owner:"甲集團",location:"京川市",directoryOrder:3},{id:"2",name:"B",owner:"乙集團",location:"臨港市",directoryOrder:0},{id:"3",name:"C",owner:"甲集團",location:"京川市",directoryOrder:1},{id:"4",name:"D",directoryOrder:2}];
  assert.deepEqual(industryCategoryOptions(records).slice(0,3).map(o=>o.value),["owner","location",""]);
  const groups=archiveCategoryGroups("industries",records,"owner");
  assert.deepEqual(groups.map(g=>g.name),["乙集團","未分類","甲集團"]);
  assert.deepEqual(groups[2].entries.map(e=>e.id),["3","1"]);
  assert.deepEqual(archiveCategoryGroups("industries",records,"")[0].entries.map(e=>e.id),["2","3","4","1"]);
  assert.deepEqual(archiveCategoryGroups("industries",records,"location:京川市")[0].entries.map(e=>e.id),["3","1"]);
});

test("industry group reordering preserves other group positions and rejects cross-group moves",async()=>{
  const {moveGroupedOrderItem,archiveCategoryGroups}=await import("../public/archive-pages.js");
  const entries=[{id:"a",owner:"甲",name:"A"},{id:"b",owner:"乙",name:"B"},{id:"c",owner:"甲",name:"C"},{id:"d",owner:"乙",name:"D"},{id:"e",owner:"甲",name:"E"}];
  const groupOf=item=>item.owner;
  const moved=moveGroupedOrderItem(entries,0,4,groupOf);
  assert.deepEqual(moved.map(x=>x.id),["c","b","e","d","a"]);
  assert.equal(moveGroupedOrderItem(entries,0,1,groupOf),entries);
  const saved=moved.map((item,directoryOrder)=>({...item,directoryOrder}));
  assert.deepEqual(archiveCategoryGroups("industries",saved,"owner").map(g=>g.entries.map(x=>x.id)),[["b","d"],["c","e","a"]]);
});

test("faction directory uses two fixed groups without changing the original type or manual order",async()=>{
  const {factionFamilyGroups}=await import("../public/archive-pages.js");
  const records=[{id:"a",name:"盛方會",type:"地下勢力",directoryOrder:3},{id:"b",name:"傅家",type:"政商世家",directoryOrder:2},{id:"c",name:"夜合會",type:"中立調查勢力",directoryOrder:0},{id:"d",name:"霍家",type:"商貿世家",directoryOrder:1},{id:"e",name:"黎家",type:""}];
  const groups=factionFamilyGroups(records);
  assert.deepEqual(groups.map(g=>g.name),["勢力","世家"]);
  assert.deepEqual(groups.map(g=>g.entries.map(e=>e.id)),[["c","a"],["d","b","e"]]);
  assert.equal(records[1].type,"政商世家");
});
test("industry branch search includes each name and location, without modifying legacy data",async()=>{
  const {industryBranches,industryBranchSearch}=await import("../public/industry-branches.js");
  const legacy={name:"錦陵莊",location:"青陵市・辭寧"};
  assert.deepEqual(industryBranches(legacy),[]);
  const record={...legacy,branches:[{name:"中城館",location:"京川市・中城區"}]};
  assert.match(industryBranchSearch(record),/中城館 京川市・中城區/);
  const copy=industryBranches(record);copy[0].name="改名";
  assert.equal(record.branches[0].name,"中城館");
});

test("character directory dimensions preserve manual card order and prioritize catalog groups",async()=>{
  const {characterDirectoryGroups}=await import("../public/archive-pages.js");
  const people=[
    {id:"a",name:"甲",city:"臨港市",family:"霍家",faction:"盛方會",directoryOrder:2},
    {id:"b",name:"乙",city:"京川市",family:"傅家",faction:"世鼎會",directoryOrder:1},
    {id:"c",name:"丙",city:"臨港市",family:"霍家",faction:"盛方會",directoryOrder:0},
    {id:"d",name:"丁",city:"海外",family:"無家族",faction:"中立"},
    {id:"e",name:"戊"}
  ];
  const orders={city:["京川市","臨港市"],family:["傅家","霍家"],faction:["世鼎會","盛方會"]};
  assert.deepEqual(characterDirectoryGroups(people,"all",orders)[0].entries.slice(0,3).map(p=>p.id),["c","b","a"]);
  assert.deepEqual(characterDirectoryGroups(people,"city",orders).map(g=>g.name),["京川市","臨港市","海外","未分類"]);
  assert.deepEqual(characterDirectoryGroups(people,"family",orders).map(g=>g.name),["傅家","霍家","無家族","未分類"]);
  assert.deepEqual(characterDirectoryGroups(people,"faction",orders).map(g=>g.name),["世鼎會","盛方會","中立","未分類"]);
  assert.deepEqual(characterDirectoryGroups(people,"city",orders)[1].entries.map(p=>p.id),["c","a"]);
});
test("industry city groups use geographic locations and branches without duplicating within a city",async()=>{
  const {industryCityGroups}=await import("../public/archive-pages.js");
  const {mapDirectory}=await import("../public/map-places.js");
  const records=[
    {id:"a",name:"A",location:"京川市・中城區",branches:[{name:"二店",location:"臨港市・月灣"},{name:"三店",location:"京川市・東城區"}],directoryOrder:1},
    {id:"b",name:"B",location:"月灣",directoryOrder:0},
    {id:"c",name:"C",location:"海外"},
    {id:"d",name:"D",location:"不明"},
    {id:"e",name:"E",location:"檳州市・南沙"}
  ];
  const places=mapDirectory([{name:"檳州市",city:""},{name:"南沙",city:"檳州市"}]);
  assert.deepEqual(industryCityGroups(records,places).map(g=>[g.name,g.entries.map(e=>e.id)]),[
    ["京川市",["a"]],["臨港市",["b","a"]],["檳州市",["e"]],["海外",["c"]],["未分類",["d"]]
  ]);
});

test("persona follows the default directory, ignoring old persona ranks, while other groups remain independent",async()=>{
  const {orderCharactersByDimension,characterDirectoryGroups}=await import("../public/archive-pages.js");
  const records=[
    {id:"a",name:"A",city:"京川市",faction:"甲會",family:"甲家",directoryOrder:0,groupOrders:{faction:1,family:0,city:1,persona:1},photos:[{mime:"image/gif"}]},
    {id:"b",name:"B",city:"京川市",faction:"甲會",family:"甲家",directoryOrder:1,groupOrders:{faction:0,family:1,city:0,persona:0},photos:[{mime:"image/png",persona:true}]},
    {id:"c",name:"C",city:"京川市",faction:"甲會",family:"甲家",directoryOrder:2,groupOrders:{},photos:[{mime:"image/png"}]}
  ];
  const ids=dimension=>orderCharactersByDimension(records,dimension).map(e=>e.id);
  assert.deepEqual(ids("all"),["a","b","c"]);assert.deepEqual(ids("faction"),["b","a","c"]);
  assert.deepEqual(ids("family"),["a","b","c"]);assert.deepEqual(ids("city"),["b","a","c"]);
  assert.deepEqual(ids("persona"),["a","b"]);
  assert.deepEqual(characterDirectoryGroups(records,"persona")[0].entries.map(e=>e.id),["a","b"]);
  records[0].directoryOrder=2;records[2].directoryOrder=0;
  assert.deepEqual(ids("persona"),["b","a"]);
  assert.deepEqual(ids("family"),["a","b","c"]);
  delete records[0].directoryOrder;delete records[1].directoryOrder;
  assert.deepEqual(ids("persona"),["a","b"]);
});
test("industry regional sections are ordered by city and district, and cross-region ranks are independent",async()=>{
  const {industryRegionGroups}=await import("../public/archive-pages.js");
  const {mapDirectory}=await import("../public/map-places.js");
  const central=JSON.stringify(["京川市","中城區"]),moon=JSON.stringify(["臨港市","月灣"]);
  const entries=[
    {id:"a",name:"A",location:"京川市・中城區、臨港市・月灣",branches:[{name:"二店",location:"京川市・東城區"},{name:"三店",location:"京川市・中城區"}],directoryOrder:1,regionBaseline:0,regionOrders:{[central]:1,[moon]:0}},
    {id:"b",name:"B",location:"京川市・中城區",branches:[{name:"月灣館",location:"臨港市・月灣"}],directoryOrder:0,regionBaseline:1,regionOrders:{[central]:0,[moon]:1}},
    {id:"c",name:"C",location:"青陵市・陵央"},
    {id:"d",name:"D",location:"檳州市・南沙"},
    {id:"e",name:"E",location:"京川市"},
    {id:"f",name:"F",location:"海外"},
    {id:"g",name:"G",location:"未知"}
  ];
  const result=industryRegionGroups(entries,mapDirectory([{name:"檳州市",city:""},{name:"南沙",city:"檳州市"}]));
  assert.deepEqual(result.map(g=>[g.name,g.entries.map(e=>e.id)]),[
    ["京川市・中城區",["b","a"]],["京川市・東城區",["a"]],["京川市・未指定地區",["e"]],["臨港市・月灣",["a","b"]],["青陵市・陵央",["c"]],["檳州市・南沙",["d"]],["海外",["f"]],["未分類",["g"]]
  ]);
});

test("event timeline cards open the shared profile dialog instead of an inline disclosure",async()=>{
  const {readFileSync}=await import("node:fs");
  const source=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  assert.match(source,/card=archiveCard\(kind,entry,\(\)=>showEntry\(kind,entry\)\);\s*article.append\(card\);\s*if\(canEdit\(\)\)attachCommentButton\(article,entry\);\s*timeline.append\(article\);/);
  assert.match(source,/if\(onClick\)\{card.addEventListener\("click",onClick\);card.setAttribute\("aria-haspopup","dialog"\);\}/);
  assert.match(source,/attachCommentButton\(heading,record,dialog\)/);
  assert.match(source,/Object.assign\(context,\{button,label\}\);container.append\(button\)/);
  assert.match(source,/timelineComments.set\(record.id,context\)/);
  assert.match(source,/timelineComments.clear\(\);\s*root.replaceChildren\(\)/);
});

test("event comment button only displays a parenthesized total above zero",async()=>{
  const {eventCommentLabel}=await import("../public/archive-pages.js");
  assert.equal(eventCommentLabel([]),"");
  assert.equal(eventCommentLabel([{id:"a"}]),"(1)");
  assert.equal(eventCommentLabel([{id:"a"},{id:"b"}]),"(2)");
  assert.equal(eventCommentLabel(Array.from({length:12},(_,i)=>({id:i}))),"(12)");
  assert.equal(eventCommentLabel(undefined),"");
  assert.equal(eventCommentLabel(0),"");
  assert.equal(eventCommentLabel(3),"(3)");
  assert.equal(eventCommentLabel(-1),"");
});
test("event comment shortcut remains accessible without visible text or a frame in either location",async()=>{
  const {readFileSync}=await import("node:fs");
  const source=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(source,/button\.setAttribute\("aria-label","留言版"\+initialLabel\+"｜"\+record\.title\)/);
  assert.match(source,/target\.button\.setAttribute\("aria-label","留言版"\+label\+"｜"\+target\.record\.title\)/);
  assert.match(css,/\.event-comment-count:empty\{display:none\}/);
  assert.match(css,/\.event-comment-button\{[^}]*border:0;background:transparent;box-shadow:none/);
  assert.match(css,/\.event-comment-button:hover,\.event-comment-button:active\{[^}]*border:0;background:transparent;box-shadow:none/);
});
test("event comment popup is a separate native dialog and shares the modal scroll router",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const source=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  assert.match(html,/<dialog id="eventCommentsDialog" class="dialog event-comments-dialog"/);
  assert.match(html,/data-close="eventCommentsDialog"/);
  assert.match(source,/archiveModalScroll.open\(commentsDialog\)/);
  assert.match(source,/setCommentCount\(context,comments\)/);
  assert.match(source,/button.setAttribute\("aria-controls","eventCommentsDialog"\)/);
});

test("archive detail edit controls stay in the fixed profile footer, with inline fallback",async()=>{
  const {readFileSync}=await import("node:fs");
  const source=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  const body=source.slice(source.indexOf("function renderEntry("),source.indexOf("function retireCommentProfile("));
  for(const content of [
    "mountDisplayTextTabs(root,ARCHIVE_TEXT_TABS.factions,record,richText,layout)",
    "if(branches.length){",
    "mountDisplayTextTabs(root,ARCHIVE_TEXT_TABS.events,record,richText,layout)"
  ])assert.ok(body.includes(content),content);
  assert.match(body,/mountDisplayTextTabs\(root,ARCHIVE_TEXT_TABS.industries,/);
  assert.match(body,/else section\(recordEnd,"詳細介紹",record.intro\);[\s\S]*?appendIndustrySceneSection\(main,record\);/);
  assert.equal((body.match(/appendEditActions\(\);/g)||[]).length,1);
  assert.doesNotMatch(body,/archive-profile-footer/);
  assert.match(body,/footer=dialog\?\.querySelector\("\.profile-action-footer"\)/);
  assert.match(body,/function appendEditActions\(\)\{\s*if\(canEdit\(\)\)/);
  assert.match(body,/if\(footer\)\{footer\.append\(edit\);footer\.hidden=false;\}/);
  assert.match(body,/else\{const actions=node\("div","form-actions"\);actions\.append\(edit\);root\.append\(actions\);\}/);
});

test("faction emblem URLs accept only the archive's own media endpoint",async()=>{
  const {factionEmblemUrl}=await import("../public/archive-pages.js");
  const url="/api/faction-emblems/01234567-89ab-cdef-0123-456789abcdef";
  assert.equal(factionEmblemUrl({emblemUrl:url}),url);
  assert.equal(factionEmblemUrl({emblemUrl:"https://example.com/emblem.png"}),null);
  assert.equal(factionEmblemUrl({}),null);
});

test("two persona GIFs remain in original order while character ordering includes each person only once",async()=>{
  const {characterPersonaPhotos,characterDirectoryGroups}=await import("../public/archive-pages.js");
  const person={id:"a",name:"A",photos:[{id:"normal",mime:"image/webp"},{id:"gif1",mime:"image/gif"},{id:"gif2",mime:"image/gif"}]};
  assert.deepEqual(characterPersonaPhotos(person).map(p=>p.id),["gif1","gif2"]);
  const group=characterDirectoryGroups([person],"persona")[0];
  assert.equal(group.entries.length,1);
  const {readFileSync}=await import("node:fs");
  const js=readFileSync(new URL("../public/app.js",import.meta.url),"utf8");
  assert.match(js,/grid\.append\(card\(person,\{persona:characterGrouping==="persona"\}\)\)/);
  assert.match(js,/const photo=personaPhotos\[0\],url=safePhotoUrl\(photo\?\.url\)/);
  assert.match(js,/installCardCarousel\(b,picture,photos,\{prepareImage:\(\)=>\{\}\}\)/);
  assert.match(js,/persona\?openLightbox\(personaPhotos,0\)/);
  assert.match(js,/orderedPhotos=\[\.\.\.state\.photos,\.\.\.state\.gifs\]/);
});

test("all directory grouping controls share the same fixed cell dimensions and mobile sizing",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const scenes=readFileSync(new URL("../public/scenes.js",import.meta.url),"utf8");
  assert.match(html,/id="characterGrouping" class="archive-group-switch"/);
  assert.match(html,/id="industryGrouping" class="archive-group-switch"/);
  assert.match(scenes,/node\("div","archive-group-switch scene-grouping"\)/);
  const map=readFileSync(new URL("../public/map-places.js",import.meta.url),"utf8");
  assert.match(map,/el\("div","archive-group-switch map-city-grouping"\)/);
  assert.match(map,/nav.append\(cityTabs\);[\s\S]*?if\(canEdit\(\)&&loaded\)/);
  assert.match(css,/\.map-city-grouping button\{flex:0 0 var\(--group-button-width\);width:var\(--group-button-width\)\}/);
  assert.match(css,/\.archive-group-switch\{--group-button-width:84px;[^}]*grid-auto-columns:var\(--group-button-width\)/);
  assert.match(css,/\.archive-group-switch button\{[^}]*width:100%;height:38px/);
  assert.match(css,/--group-button-width:min\(84px,calc\(\(100vw - 48px\)\/5\)\)/);
  assert.doesNotMatch(css,/\.scene-grouping button\s*\{|#characterGrouping button\s*\{/);
});

test("faction regions follow map city order, duplicate multi-city records once each and expand 雙城",async()=>{
  const {factionRegionGroups}=await import("../public/archive-pages.js");
  const {mapDirectory}=await import("../public/map-places.js");
  const key=city=>JSON.stringify([city,""]);
  const records=[
    {id:"a",name:"甲",base:"京川市・青陵市",regionOrders:{[key("京川市")]:1}},
    {id:"b",name:"乙",base:"雙城",regionOrders:{[key("京川市")]:0}},
    {id:"c",name:"丙",base:"臨港市、臨港市"},
    {id:"d",name:"丁",base:"海外"},
    {id:"e",name:"戊",base:"檳州市"},
    {id:"f",name:"己",base:""},
  ];
  const grouped=factionRegionGroups(records,mapDirectory([{name:"檳州市",city:""}]));
  assert.deepEqual(grouped.map(g=>g.name),["京川市","臨港市","青陵市","檳州市","海外","未分類"]);
  assert.deepEqual(grouped[0].entries.map(e=>e.id),["b","a"]);
  assert.deepEqual(new Set(grouped[1].entries.map(e=>e.id)),new Set(["b","c"]));
  assert.equal(grouped[1].entries.length,2);
  assert.deepEqual(grouped[2].entries.map(e=>e.id),["a"]);
  assert.equal(grouped.flatMap(g=>g.entries).filter(e=>e.id==="a").length,2);
  assert.equal(records.length,6);
});

test("faction mention options carry their current emblem URLs while other target kinds remain unchanged",async()=>{
  const {archiveMentionTarget}=await import("../public/archive-pages.js");
  const url="/api/faction-emblems/12345678-1234-1234-1234-123456789abc",base={id:"f",name:"盛方會"};
  assert.deepEqual(archiveMentionTarget("factions",{...base,emblemUrl:url}),{...base,kind:"faction",emblemUrl:url});
  assert.deepEqual(archiveMentionTarget("factions",base),{...base,kind:"faction",emblemUrl:null});
  assert.deepEqual(archiveMentionTarget("factions",{...base,emblemUrl:"https://invalid.example/logo.png"}),{...base,kind:"faction",emblemUrl:null});
  assert.deepEqual(archiveMentionTarget("industries",{...base,emblemUrl:url}),{...base,kind:"industry"});
  assert.deepEqual(archiveMentionTarget("events",{id:"e",title:"事件"}),{id:"e",name:"事件",kind:"event"});
  const {readFileSync}=await import("node:fs");
  const js=readFileSync(new URL("../public/app.js",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(js,/url=emblem\?factionEmblemUrl\(c\):safePhotoUrl\(characterPortraitPhotos\(c\)\[0\]\?\.url\)/);
  assert.match(js,/avatar.classList.remove\("mention-emblem"\);avatar.textContent=c.name.slice\(0,1\)/);
  assert.match(css,/\.mention-avatar\.mention-emblem img\{object-fit:contain/);
});


test("emblem artwork bounds ignore transparent margins without distorting proportions",async()=>{
  const {emblemAlphaBounds}=await import("../public/archive-pages.js");
  const w=20,h=20,pixels=new Uint8ClampedArray(w*h*4);
  for(let y=6;y<14;y++)for(let x=7;x<13;x++)pixels[(y*w+x)*4+3]=255;
  assert.deepEqual(emblemAlphaBounds(pixels,w,h),{x:5,y:4,width:10,height:12});
  assert.equal(emblemAlphaBounds(new Uint8ClampedArray(16),2,2),null);
  assert.deepEqual(emblemAlphaBounds(new Uint8ClampedArray(16).fill(255),2,2),{x:0,y:0,width:2,height:2});
});

test("emblem display waits for its normalized source and reuses that final image without a scale jump",async()=>{
  const {setEmblemArtwork}=await import("../public/archive-pages.js");
  class Img{
    constructor(){this.style={};this.dataset={};this.events={};this.src="";}
    addEventListener(event,callback){(this.events[event]??=[]).push(callback);}
    fire(event){const callbacks=this.events[event]||[];this.events[event]=[];callbacks.forEach(fn=>fn());}
  }
  const url="/api/faction-emblems/stable-test",crop="data:image/png;base64,normalized";
  const thumb=new Img();
  setEmblemArtwork(thumb,url,{normalize:()=>crop});
  assert.equal(thumb.style.visibility,"hidden");assert.equal(thumb.src,url);
  thumb.fire("load");
  assert.equal(thumb.src,crop);assert.equal(thumb.style.visibility,"hidden");
  thumb.fire("load");
  assert.equal(thumb.style.visibility,"");assert.equal(thumb.dataset.emblemReady,"true");
  const viewer=new Img();
  setEmblemArtwork(viewer,url,{normalize:()=>{throw Error("cached emblem should not be re-trimmed");}});
  assert.equal(viewer.src,crop);assert.equal(viewer.style.visibility,"hidden");viewer.fire("load");
  assert.equal(viewer.style.visibility,"");assert.equal(viewer.dataset.emblemReady,"true");
  const earlyViewer=new Img();
  setEmblemArtwork(earlyViewer,"/api/faction-emblems/uncached",{preferredSource:crop,normalize:()=>{throw Error("preferred source should not be re-trimmed");}});
  assert.equal(earlyViewer.src,crop);earlyViewer.fire("load");assert.equal(earlyViewer.style.visibility,"");
});

test("shared branch editors show classification tabs only when branches exist and retain the stand-alone location",async()=>{
  const {readFileSync}=await import("node:fs");
  const code=readFileSync(new URL("../public/industry-branches.js",import.meta.url),"utf8");
  assert.match(code,/makeTab\(main,"本館"\)/);
  assert.match(code,/makeTab\(common,"通用背景"\)/);
  assert.doesNotMatch(code,/headingTitle/);
  assert.match(code,/mainInput.name="mainName"/);
  assert.match(code,/const commonAvailable=\(\)=>includeCommon&&rows.length>0/);
  assert.match(code,/if\(!hasBranches\)selected=0/);
  assert.match(code,/r.row.hidden=!active/);
  assert.match(code,/select\(rows.length\)/);
  assert.match(code,/const hasBranches=rows.length>0,showTabs=hasBranches,showMain=showTabs/);
  assert.match(code,/tabs.hidden=!showTabs;list.hidden=!showMain/);
  assert.match(code,/main.hidden=!showMain\|\|selected!==0/);
  assert.match(code,/showMain&&locationWrap.parentNode!==main\)main.append\(locationWrap\)/);
  assert.match(code,/!showMain&&locationAnchor.nextSibling!==locationWrap\)locationAnchor.after\(locationWrap\)/);
  assert.match(code,/section.hidden=inherited&&!showMain/);
  const {industryBranchSearch}=await import("../public/industry-branches.js");
  assert.match(industryBranchSearch({mainName:"南埠本館",branches:[]}),/南埠本館/);
});

test("industry details group hall and branch names above their locations, and scroll only branches",async()=>{
  const {readFileSync}=await import("node:fs");
  const source=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  const body=source.slice(source.indexOf("function renderEntry("),source.indexOf("function retireCommentProfile("));
  assert.match(body,/meta\(metadata,\[\["所屬集團／勢力",record\.owner,[^\n]+!branches\.length\?\[\["所在地",record\.location\]\]/);
  assert.match(body,/siteGroup\("本館",\[\{name:record\.mainName\|\|record\.name,location:record\.location\}\]\);\s*siteGroup\("分部",branches,true\);/);
  assert.doesNotMatch(body,/本館名稱|industry-branch-display-row/);
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(css,/\.industry-location-grid\{display:grid;grid-template-columns:minmax\(0,1fr\)/);
  assert.doesNotMatch(css.match(/\.industry-location-grid\{[^}]*\}/)?.[0]||"",/border-top/);
  assert.match(body,/row.append\(node\("div","industry-site-name",site.name\|\|"未設定"\),location\)/);
  assert.match(body,/siteList.setAttribute\("aria-label","分部清單"\)/);
  assert.match(css,/\.industry-branch-list\{[^}]*overflow-y:auto;[^}]*scrollbar-width:none/);
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(theme,/\.industry-profile \.industry-branch-list\{flex:1 1 0;min-height:0\}/);
  assert.match(theme,/\.industry-profile.is-meta-expanded \.industry-branch-list\{max-height:26dvh\}/);
});

test("persona view distinguishes PNG personae from regular PNG photos",async()=>{
  const {characterPersonaPhotos,characterPortraitPhotos}=await import("../public/archive-pages.js");
  const png={mime:"image/png",persona:true}, gif={mime:"image/gif"}, ordinary={mime:"image/png"};
  assert.deepEqual(characterPersonaPhotos({photos:[ordinary,png,gif]}),[png,gif]);
  const photos=[png,ordinary,gif,{mime:"image/webp"}];
  assert.deepEqual(characterPortraitPhotos({photos}),[ordinary,photos[3]]);
  assert.deepEqual(characterPortraitPhotos({photos:[png,gif]}),[]);
  assert.deepEqual(characterPortraitPhotos({}),[]);
  assert.deepEqual(photos,[png,ordinary,gif,photos[3]]);
});

test("industry creation and editing keep save and progress in the shared footer, below the scrollable gallery",async()=>{
  const {readFileSync}=await import("node:fs");
  const read=file=>readFileSync(new URL("../public/"+file,import.meta.url),"utf8");
  const form=read("index.html").match(/<form id="entryForm"[\s\S]*?<\/form>/)[0];
  const footer=form.slice(form.indexOf('<footer class="editor-footer">'));
  assert.match(footer,/id="entryStatus"[\s\S]*id="deleteEntry"[\s\S]*id="saveEntry" type="submit"[\s\S]*>取消</);
  const js=read("archive-pages.js");
  const editor=js.slice(js.indexOf("function openEditor(kind"),js.indexOf("function mayClose(id)"));
  assert.match(editor,/if\(!record\?\.id\)appendIndustrySceneSection\(root,record\)/);
  assert.doesNotMatch(editor,/bottomActions|saveActions|\bentryStatus\b|\.append\(save\)/);
});

test("selection marks track text size while the top navigation stays frameless",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  const marks=css.slice(css.indexOf("/* The text is centered"),css.indexOf("/* Avatar placeholder:"));
  for(const group of ["archive-group-switch","cg-category-tabs","city-region-tablist","industry-branch-tablist","cg-symbol-tabs","map-area-grid","editor-text-tablist"]){
    for(const side of ["before","after"]){
      assert.ok(marks.includes("."+group),group);
      assert.match(marks,new RegExp("::"+side+"[,{]"));
    }
  }
  assert.match(marks,/width:var\(--archive-mark-width\);height:1em/);
  assert.match(marks,/\.archive-tabs button\[aria-selected=true\]::before\{[^}]*height:1em/);
  assert.match(css,/#archiveShell \.archive-navigation :is\(\.archive-events-button,\.archive-menu-toggle\)::before\{content:none;display:none\}/);
});

test("paired marks expand outward, with a single fixed left mark in the menu",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(css,/--archive-mark-width:2px/);
  assert.match(css,/--mark-gap:11px/);
  assert.match(css,/padding-inline:calc\(var\(--mark-gap\) \+ 1px\)/);
  assert.match(css,/::before\{\s*left:calc\(0px - var\(--mark-gap\)\);opacity:\.85/);
  assert.match(css,/::after\{\s*left:calc\(100% \+ var\(--mark-gap\)\);opacity:\.85/);
  assert.match(css,/\.archive-menu \.archive-tabs button\[aria-selected=true\]::after\{display:none\}/);
  assert.match(css,/\.archive-menu \.archive-tabs button\[aria-selected=true\]::before\{[^}]*left:0/);
  assert.match(css,/\.archive-group-switch,\.cg-category-tabs\{--group-button-width:100px/);
  assert.match(css,/\.scene-viewer \.scene-branch-tabs\{[^}]*margin:0;padding:0/);
});

test("CG sorting reuses the regular gallery grid and does not inset the cards",async()=>{
  const {readFileSync}=await import("node:fs");
  const source=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  const gallery=readFileSync(new URL("../public/cg-gallery.js",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(source,/kind==="cg"\?"cg-grid order-card-grid"/);
  assert.match(source,/kind==="cg"\?" cg-order-panel":""/);
  assert.match(gallery,/grid=el\("div","cg-grid"\)/);
  assert.match(css,/\.cg-grid\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\);gap:14px/);
  assert.match(css,/@media\(max-width:700px\)\{\s*\.cg-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\);gap:8px/);
  assert.match(css,/\.order-panel\.cg-order-panel\{margin:0;border:0;background:transparent\}/);
});

test("all record sorting modes use a dedicated touch handle and existing group-aware movement",async()=>{
  const {readFileSync}=await import("node:fs");
  const source=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(source,/attachOrderTouchHandle\(card,\{/);
  assert.match(source,/onMove:\(x,y\)=>\{dragScroll\.update\(x,y\);highlightDragTarget\(x,y\);\}/);
  assert.match(source,/clearDrag\(\);if\(destination&&from>=0\)move\(from,destination\.to,destination\.index\)/);
  assert.match(css,/\.order-touch-handle\{[^}]*touch-action:none/);
  assert.match(css,/@media\(max-width:700px\),\(pointer:coarse\),\(hover:none\)\{\s*\.order-card>\.order-touch-handle\{display:grid\}/);
});

test("directory reordering has no inner category frames and a square toolbar",async()=>{
  const {readFileSync}=await import("node:fs");
  const js=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  const order=js.slice(js.indexOf("function orderPanel("),js.indexOf("const panel=[...scope.querySelectorAll"));
  assert.match(order,/node\("section","order-category"\)/);
  assert.doesNotMatch(order,/group-panel archive-category-panel/);
  assert.match(theme,/\.order-panel\.group-panel,\.order-panel \.order-toolbar\{border-radius:0\}/);
});


test("industry tabs stay visible beside the shared photo gallery without hiding the gallery or moving edit controls",async()=>{
  const {readFileSync}=await import("node:fs");
  const source=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  const body=source.slice(source.indexOf("function renderEntry("),source.indexOf("function retireCommentProfile("));
  assert.match(body,/recordEnd=layout\?\.content\|\|root/);
  assert.match(body,/layout=inline\?null:mountProfileColumns\(root\)/);
  assert.match(body,/recordEnd.replaceWith\(main\);main.append\(recordEnd\)/);
  assert.match(body,/appendIndustrySceneSection\(main,record\)/);
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(theme,/\.industry-profile-main>\.archive-display-text-content\{\s*flex:1 1 0/);
  assert.match(theme,/\.character-photo-strip,\.industry-profile-main>\.industry-scene-section\)\{[^}]*--photo-row-height:/);
  assert.match(theme,/\.character-photo-strip \.gallery button\{[^}]*flex:0 0 var\(--photo-row-height\)/);
  assert.match(theme,/\.industry-profile-main \.industry-scene-scroll\{[^}]*height:var\(--photo-row-height\);[^}]*scrollbar-width:none/);
  assert.match(theme,/\.industry-profile-main \.industry-scene-scroll\{[^}]*overflow-y:auto/);
  assert.ok(body.indexOf("appendIndustrySceneSection(main,record)")<body.indexOf("appendEditActions();"));
});

test("faction titles share a row with the emblem, only portraits share the menu, event titles span the sidebar",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(css,/\.profile-sidebar:has\(\.detail-top\)\{grid-template-columns:/);
  assert.doesNotMatch(css,/\.profile-sidebar:has\(\.detail-top,\.faction-detail-emblem-trigger/);
  assert.match(css,/\.profile-sidebar \.faction-detail-heading\{flex-direction:row;align-items:center/);
  assert.match(css,/\.profile-sidebar:has\(\.faction-detail-heading\) \.profile-sidebar-nav\{padding-block:/);
  assert.match(css,/\.event-entry-heading>\.entry-name\{\s*grid-column:1\/-1/);
  assert.match(css,/\.event-entry-heading>\.event-comment-button\{grid-row:2/);
  assert.match(css,/\.profile-sidebar \.faction-detail-emblem-trigger\{width:min\(100px,43%\);margin:0 0 0 auto/);
});

test("event profile anchors its chapter navigation and metadata while only related events scroll",async()=>{
  const {readFileSync}=await import("node:fs");
  const js=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(js,/if\(kind==="events"&&layout\)layout.frame.classList.add\("event-profile"\)/);
  assert.match(js,/related.setAttribute\("aria-label","關聯事件清單"\)/);
  assert.match(theme,/\.event-profile \.related-event-list\{[^}]*overflow-y:auto;[^}]*scrollbar-width:none/);
  assert.match(theme,/\.event-profile \.profile-sidebar-meta\{[^}]*overflow:visible/);
  assert.match(theme,/\.event-profile \.profile-sidebar-meta>\.entry-meta\{flex:0 0 auto\}/);
  assert.match(theme,/\.event-profile \.event-related-section>\.related-event-list\{flex:1 1 0\}/);
  assert.match(theme,/\.event-profile.is-meta-expanded \.related-event-list\{max-height:26dvh\}/);
});


test("faction member links match the font size and face of regular character mentions",async()=>{
  const {readFileSync}=await import("node:fs");
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(theme,/\.linked-members\{font-size:14px;line-height:1\.85\}/);
  assert.match(theme,/\.linked-members>\.character-mention\{font-family:var\(--archive-display\);font-size:inherit;font-weight:700;line-height:inherit\}/);
});
