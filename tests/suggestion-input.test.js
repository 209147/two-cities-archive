import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {suggestionOptions,locationSuggestions,appendMultiValue,hasMultiValue} from "../public/suggestion-input.js";
const source=name=>readFileSync(new URL("../public/"+name,import.meta.url),"utf8");
test("arrow shows every suggestion even when a current value is already filled",()=>{
  const values=["京川市","臨港市・月灣","臨港市・海晏","臨港市・月灣",""];
  assert.deepEqual(suggestionOptions(values,"臨港市・月灣",true),values.slice(0,3));
  assert.deepEqual(suggestionOptions(values,"臨港市 · 月灣"),["臨港市・月灣"]);
  assert.deepEqual(suggestionOptions(values,"自己輸入"),[]);
  assert.deepEqual(suggestionOptions(["A B","AB"],"",true),["A B","AB"]);
});
test("map suggestions include saved cities and districts, grouped by city",()=>{
  assert.deepEqual(locationSuggestions([{name:"京川市"},{name:"檳州市"},{name:"白巷",city:"京川市"},{name:"新區",city:"檳州市"}]),["京川市","京川市・白巷","檳州市","檳州市・新區"]);
});
test("editor forms use explicit suggestions instead of native datalists",()=>{
  assert.doesNotMatch(source("index.html")+source("industry-branches.js"),/<datalist|createElement\("datalist"\)|setAttribute\("list"/);
  assert.match(source("scenes.js"),/attachSuggestedInput\(form.elements.affiliation/);
  assert.match(source("scenes.js"),/attachSuggestedInput\(form.elements.location/);
  assert.match(source("archive-pages.js"),/getLocations:\(\)=>locationSuggestions\(map.directory\(\)\)/);
  assert.match(source("industry-branches.js"),/attachSuggestedInput\(location,/);
  assert.match(source("app.js"),/\["city","faction"\]\)mountCharacterMultiField[^\n]*configureInput:input=>attachSuggestedInput/);
  assert.match(source("app.js"),/attachSuggestedInput\(\$\("editForm"\)\.elements\.family/);
  assert.match(source("map-art-editor.js"),/select.disabled=busy\|\|!regions.length;/);
});
test("scene card non-button area opens viewer without intercepting separate edit controls",()=>{
  const scenes=source("scenes.js"),css=source("styles.css");
  assert.match(scenes,/card.addEventListener\("click",event=>\{if\(!event.target.closest\("button,a,input,select,textarea,\[role=button\]"\)\)openViewer\(record,0,regionalGroup\?\.key\)/);
  assert.match(css,/\.scene-card-clickable:hover,\.faction-card:not\(:disabled\):hover,\.timeline-card:not\(:disabled\):hover\{border-color:#9e9589;transform:translateY\(-3px\)/);
  assert.match(css,/\.scene-card-clickable:focus-within,\.faction-card:focus-visible,\.timeline-card:focus-visible\{border-color:#9e9589;/);
});

import {floatingMenuPlacement} from "../public/floating-menu.js";
test("dropdowns fit below or flip above without changing field layout",()=>{
  assert.equal(floatingMenuPlacement({top:100,bottom:140,clipTop:40,clipBottom:600,contentHeight:200}).side,"below");
  assert.deepEqual(floatingMenuPlacement({top:400,bottom:440,clipTop:60,clipBottom:480,contentHeight:300}),{side:"above",height:250});
  assert.match(source("styles.css"),/\.suggestion-menu\{position:absolute/);
  assert.match(source("styles.css"),/\.mention-menu\{[^}]*position:absolute/);
});
test("event selections append names with enumeration comma and events with newline",()=>{
  assert.equal(appendMultiValue("霍謹行","傅敬年","、"),"霍謹行、傅敬年");
  assert.equal(appendMultiValue("霍謹行、傅敬年","傅敬年","、"),"霍謹行、傅敬年");
  assert.equal(appendMultiValue("#霍謹行","霍謹行","、"),"#霍謹行");
  assert.equal(appendMultiValue("事件一","事件二","\n"),"事件一\n事件二");
  assert.equal(hasMultiValue("事件一\n事件二","事件二","\n"),true);
  const card=source("archive-pages.js").split("function archiveCard(")[1].split('}else if(kind==="industries")')[0];
  assert.match(card,/entry.time/);assert.match(card,/entry.title/);assert.match(card,/entry.people/);assert.doesNotMatch(card,/entry.location/);
  assert.match(source("archive-pages.js"),/multipleSeparator:"、"/);
  assert.match(source("archive-pages.js"),/multipleSeparator:"\\n"/);
});
test("scene editor persists branch rows and no redundant preview button",()=>{
  assert.match(source("scenes.js"),/branches:branchEditor.read/);
  assert.match(source("scenes.js"),/branches:JSON.stringify\(branchEditor.read\(\)\)/);
  assert.match(source("scenes.js"),/industryBranchSearch\(record\)/);
  assert.doesNotMatch(source("scenes.js"),/瀏覽照片/);
});

test("partial location keywords, including Chinese IME commits, narrow the dropdown",async()=>{
  const {showAllSuggestions}=await import("../public/suggestion-input.js");
  const values=["京川市・雲麓","檳州市・雲港","臨港市・重港區"];
  assert.deepEqual(suggestionOptions(values,"雲"),values.slice(0,2));
  assert.equal(showAllSuggestions(values,"雲"),false);
  assert.equal(showAllSuggestions(values,"京川市・雲麓"),true);
  assert.equal(showAllSuggestions(values,""),true);
  assert.match(source("suggestion-input.js"),/compositionend.*filterTypedValue/);
  assert.match(source("suggestion-input.js"),/typingInput.focus\(\{preventScroll:true\}\);open\(true\)/);
  assert.match(source("select-menu.js"),/query.addEventListener\("compositionend",render\)/);
});
test("multi-selection creates visible hashtags and pins the exact chosen archive target",async()=>{
  const {tagArchiveChoices}=await import("../public/archive-pages.js");
  const {decodeMentions}=await import("../public/mentions.js");
  const targets=[{id:"12345678-1234-1234-1234-123456789abc",name:"京川龍蛇之爭",kind:"event"},{id:"12345678-1234-1234-1234-123456789abd",name:"霍家家族內鬥",kind:"event"}];
  const tagged=tagArchiveChoices("京川龍蛇之爭\n霍家家族內鬥\n其他說明",targets);
  const decoded=decodeMentions(tagged,targets);
  assert.equal(decoded.text,"#京川龍蛇之爭\n#霍家家族內鬥\n其他說明");
  assert.equal(decoded.refs.length,2);
  assert.equal(tagArchiveChoices(tagged,targets),tagged);
  assert.match(source("archive-pages.js"),/onMultiSelect:value=>pickMention/);
});

test("removable selection chips retain separators and unrelated tagged values",async()=>{
  const {multiValueParts,removeMultiValue}=await import("../public/suggestion-input.js");
  const text="#霍謹行、#傅敬年、#裴令儀";
  assert.deepEqual(multiValueParts(text,"、").map(p=>p.value),["#霍謹行","#傅敬年","#裴令儀"]);
  assert.equal(removeMultiValue(text,"、",1),"#霍謹行、#裴令儀");
  assert.equal(removeMultiValue(text,"、",0),"#傅敬年、#裴令儀");
  assert.equal(removeMultiValue(text,"、",2),"#霍謹行、#傅敬年");
  assert.equal(removeMultiValue("#事件一\n#事件二","\n",0),"#事件二");
  assert.equal(removeMultiValue("#事件一","\n",0),"");
  assert.match(source("suggestion-input.js"),/suggestion-chip-remove/);
  assert.match(source("styles.css"),/\.suggestion-chip:hover \.suggestion-chip-remove/);
  assert.match(source("archive-pages.js"),/kind==="factions"&&key==="type"/);
  assert.match(source("archive-pages.js"),/kind==="factions"&&key==="base"/);
  const {normalizeCityScope}=await import("../public/archive-pages.js");
  assert.equal(normalizeCityScope("京川市・青陵市、海外",["京川市","青陵市"]),"京川市、青陵市、海外");
  assert.equal(normalizeCityScope("雙城",["京川市","臨港市"]),"雙城");
});

test("touch pickers suppress implicit keyboards while preserving explicit text search",async()=>{
  const {mobileSuggestionMode}=await import("../public/suggestion-input.js");
  assert.equal(mobileSuggestionMode({defaultView:{matchMedia:q=>({matches:q.includes("any-pointer: coarse")})}}),true);
  assert.equal(mobileSuggestionMode({defaultView:{matchMedia:()=>({matches:false})}}),false);
  assert.equal(mobileSuggestionMode({}),false);
  const picker=source("suggestion-input.js");
  assert.match(picker,/typingInput.inputMode="none"/);
  assert.match(picker,/mobileTyping=true;typingInput.inputMode="text";typingInput.focus/);
  assert.match(picker,/function focusAfterChoice\(\)\{if\(mobileSuggestionMode\(doc\)\)focusPicker/);
  assert.match(picker,/if\(multi\)\{const position=captureSuggestionScroll\(optionsList,option\);addMulti\(value\);focusAfterChoice\(\);render\(position\)/);
  assert.match(source("styles.css"),/@media\(max-width:700px\),\(hover:none\),\(any-pointer:coarse\)\{\s*\.suggestion-chip-remove\{opacity:1/);
  assert.match(source("select-menu.js"),/if\(mobileSuggestionMode\(doc\)\)\{lockKeyboard\(\);trigger.focus/);
});
test("event location chips use map options and retain custom locations",async()=>{
  const {normalizeLocationChoices}=await import("../public/suggestion-input.js");
  const locations=["京川市","京川市・雲麓","臨港市","臨港市・月灣"];
  assert.equal(normalizeLocationChoices("京川市．雲麓、臨港市 · 月灣\n海外某處",locations),"京川市・雲麓\n臨港市・月灣\n海外某處");
  assert.equal(normalizeLocationChoices("海外、未知地點",locations),"海外、未知地點");
  assert.equal(appendMultiValue("京川市・雲麓","臨港市・月灣","\n"),"京川市・雲麓\n臨港市・月灣");
  assert.match(source("archive-pages.js"),/kind==="events"&&key==="location"\)\{\s*attachSuggestedInput\(field,\(\)=>locationSuggestions\(map.directory\(\)\),\{label,multipleSeparator:"\\n"\}/);
});

test("editable dropdowns share the same placeholder and new faction names use plain text",async()=>{
  const {SUGGESTION_PLACEHOLDER}=await import("../public/suggestion-input.js");
  assert.equal(SUGGESTION_PLACEHOLDER,"自行輸入或選擇既有項目");
  const picker=source("suggestion-input.js"),archive=source("archive-pages.js");
  assert.match(picker,/field.placeholder=SUGGESTION_PLACEHOLDER/);
  assert.match(picker,/queryInput.placeholder=SUGGESTION_PLACEHOLDER/);
  assert.doesNotMatch(archive,/kind==="factions"&&key==="name"/);
  assert.match(archive,/if\(kind==="industries"&&key==="owner"\)\{\s*const ownerPicker=attachSuggestedInput\(field,\(\)=>industryOwnerOptions\(/);
});

test("multi-picker restores scroll position and keeps the chosen option anchored when results expand",async()=>{
  const {captureSuggestionScroll,restoreSuggestionScroll}=await import("../public/suggestion-input.js");
  const list={scrollTop:420,getBoundingClientRect:()=>({top:100}),querySelectorAll:()=>[option]};
  let offset=470;
  const option={textContent:"謝霆川",getBoundingClientRect:()=>({top:100+offset-list.scrollTop})};
  const position=captureSuggestionScroll(list,option);
  assert.deepEqual(position,{top:420,anchor:"謝霆川",offset:50});
  list.scrollTop=0;restoreSuggestionScroll(list,position);assert.equal(list.scrollTop,420);
  offset=720;list.scrollTop=0;restoreSuggestionScroll(list,position);assert.equal(list.scrollTop,670);
  restoreSuggestionScroll(list,{top:250});assert.equal(list.scrollTop,250);
  restoreSuggestionScroll(list);assert.equal(list.scrollTop,0);
  const picker=source("suggestion-input.js");
  assert.match(picker,/positionFloatingMenu\(menu,row,multi\?280:210\);restoreSuggestionScroll\(optionsList,position\)/);
  assert.match(picker,/custom.addEventListener\("click",\(\)=>\{const position=captureSuggestionScroll/);
  assert.match(picker,/if\(!menu.hidden\)render\(position\)/);
});

test("chip removal control keeps a centered cross with theme-matched hover",()=>{
  const css=source("styles.css");
  assert.match(css,/\.suggestion-chip-remove\{[^}]*display:inline-grid;place-items:center/);
  assert.match(css,/\.suggestion-chip-remove::before,\.suggestion-chip-remove::after\{[^}]*inset:0;margin:auto/);
  assert.match(css,/\.suggestion-chip-remove:hover,\.suggestion-chip-remove:focus-visible\{background:#4b4b4b;color:var\(--gold2\)/);
  assert.match(css,/\.suggestion-chip-remove:focus-visible\{opacity:1\}/);
});

