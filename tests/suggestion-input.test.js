import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {suggestionOptions,locationSuggestions} from "../public/suggestion-input.js";
const source=name=>readFileSync(new URL("../public/"+name,import.meta.url),"utf8");
test("arrow shows every suggestion even when a current value is already filled",()=>{
  const values=["京川市","臨港市・月灣","臨港市・海晏","臨港市・月灣",""];
  assert.deepEqual(suggestionOptions(values,"臨港市・月灣",true),values.slice(0,3));
  assert.deepEqual(suggestionOptions(values,"臨港市 · 月灣"),["臨港市・月灣"]);
  assert.deepEqual(suggestionOptions(values,"自己輸入"),[]);
  assert.deepEqual(suggestionOptions(["A B","AB"],"",true),["A B","AB"]);
});
test("map suggestions include saved cities and districts, grouped by city",()=>{
  assert.deepEqual(locationSuggestions([{name:"京川市"},{name:"蘭洲市"},{name:"白巷",city:"京川市"},{name:"新區",city:"蘭洲市"}]),["京川市","京川市・白巷","蘭洲市","蘭洲市・新區"]);
});
test("editor forms use explicit suggestions instead of native datalists",()=>{
  assert.doesNotMatch(source("index.html")+source("industry-branches.js"),/<datalist|createElement\("datalist"\)|setAttribute\("list"/);
  assert.match(source("scenes.js"),/attachSuggestedInput\(form.elements.affiliation/);
  assert.match(source("scenes.js"),/attachSuggestedInput\(form.elements.location/);
  assert.match(source("archive-pages.js"),/getLocations:\(\)=>locationSuggestions\(map.directory\(\)\)/);
  assert.match(source("industry-branches.js"),/attachSuggestedInput\(location,/);
  assert.match(source("app.js"),/\["city","family","faction"\]\)attachSuggestedInput/);
  assert.match(source("map-art-editor.js"),/select.disabled=busy\|\|!regions.length;/);
});
test("scene card non-button area opens viewer without intercepting separate edit controls",()=>{
  const scenes=source("scenes.js"),css=source("styles.css");
  assert.match(scenes,/card.addEventListener\("click",event=>\{if\(!event.target.closest\("button,a,input,select,textarea,\[role=button\]"\)\)openViewer\(record\)/);
  assert.match(css,/\.scene-card-clickable:hover,\.faction-card:not\(:disabled\):hover,\.timeline-card:not\(:disabled\):hover\{border-color:#aa9475;transform:translateY\(-3px\)/);
});
