import {test} from "node:test";
import assert from "node:assert/strict";
import {showArchiveField} from "../public/archive-display.js";
test("empty fields are hidden in read-only mode but retained in editor",()=>{
  for(const value of [undefined,null,"","  \n"]){assert.equal(showArchiveField(value,false),false);assert.equal(showArchiveField(value,true),true);}
  for(const value of ["無家族","中立","0","尚未設定",0])assert.equal(showArchiveField(value,false),true);
});

test("member names reserve three characters without changing their stored text",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(css,/\.linked-members>\.character-mention\{[^}]*min-inline-size:3em;[^}]*text-align-last:justify/);
});

test("profile identity uses separate paired rows and keeps persona text out of the profile identity",async()=>{
  const {readFileSync}=await import("node:fs");
  const js=readFileSync(new URL("../public/app.js",import.meta.url),"utf8");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  assert.match(js,/const fields = \["name","role","alias","city"/);
  assert.match(js,/if\(hasArchiveValue\(age\)\)title\.append\(el\("span","detail-name-extra","（"\+age\+"）"\)\)/);
  assert.ok(js.includes('profileFieldPairs("alias",c.alias)'));
  assert.ok(js.includes('profileFieldPairs("role",c.role)'));
  assert.doesNotMatch(js,/archive-profile-footer/);
  const fields=html.match(/<form id="editForm"[^>]*>([^]*?)<label class="block-label">人物外貌/)?.[1];
  assert.deepEqual([...fields.matchAll(/name="([^"]+)"/g)].map(m=>m[1]),["name","age","family","persona","role","alias","city","faction"]);
  assert.match(js,/for\(const f of \["city","family","faction"\]\)/);
  const profile=js.slice(js.indexOf("function renderCharacterDetail("),js.indexOf("const eventBlock=",js.indexOf("function renderCharacterDetail(")));
  assert.ok(profile.indexOf("info.append(title)")<profile.indexOf("info.append(alias)"));
  assert.ok(profile.indexOf("info.append(alias)")<profile.indexOf("info.append(role)"));
  assert.doesNotMatch(profile,/title\.append\([^\n]*alias|persona/);
  assert.match(js,/const personaName=decodeMentions\(c\.persona/);
  assert.match(js,/info\.append\(el\("h3","card-name",personaName\|\|"未設定人素名"\),el\("p","persona-character-name",c\.name\)\)/);
  assert.match(js,/else info\.append\(el\("h3","card-name",c\.name\)\)/);
  assert.match(html,/data-character-group="persona"/);
  assert.match(js,/persona\?openLightbox\(personaPhotos,0\)/);
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(theme,/\.detail-alias-pair,\.detail-role-pair\{display:block\}/);
});

test("character narratives use the shared tabs and hide empty sections; standalone introductions retain their placeholder",async()=>{
  const {readFileSync}=await import("node:fs");
  const app=readFileSync(new URL("../public/app.js",import.meta.url),"utf8");
  const archive=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  assert.match(app,/mountDisplayTextTabs\(root,CHARACTER_TEXT_TABS,c,richText,layout\)/);
  const {CHARACTER_TEXT_TABS,mountDisplayTextTabs}=await import("../public/editor-tabs.js");
  assert.equal(mountDisplayTextTabs({},CHARACTER_TEXT_TABS,{appearance:" ",bio:"",relations:null},()=>assert.fail("empty section rendered")),null);
  assert.match(archive,/richText\(value\|\|"尚未設定"\)/);
  assert.doesNotMatch(app,/這個人很懶/);
});

test("character editor groups fields and keeps save and delete in the fixed footer below both photo managers",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const form=html.match(/<form id="editForm"[^>]*>([^]*?)<\/form>/)[1];
  const group=id=>form.match(new RegExp('aria-labelledby="'+id+'">([^]*?)</section>'))[1];
  for(const [id,names] of [["characterBasicsHeading",["name","age","family","persona"]],["characterIdentityHeading",["role","alias"]],["characterAffiliationHeading",["city","faction"]]]){
    assert.deepEqual([...group(id).matchAll(/name="([^"]+)"/g)].map(m=>m[1]),names);
  }
  const ordered=['name="relations"','id="photoList"','id="gifList"','<footer class="editor-footer">','id="deleteCharacter"','id="saveCharacter"'].map(token=>form.indexOf(token));
  assert.ok(ordered.every((n,i)=>n>=0&&(!i||n>ordered[i-1])));
  assert.match(form,/<div class="editor-scroll">/);
  assert.match(css,/dialog\.fixed-editor \.editor-footer\{flex:0 0 auto/);
  assert.match(css,/dialog\.fixed-editor :is\(\.form-grid,\.entry-form-grid,\.cg-editor-classification\)\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

test("reading typography grows only in roomy desktop profiles without scaling dialogs",async()=>{
  const {readFileSync}=await import("node:fs");
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(theme,/@media\(min-width:1025px\) and \(min-height:651px\)\{\s*dialog\.fixed-profile\{\s*--reading-type-increase:clamp\(0px,min\(calc\(\.45vw - 4\.608px\),calc\(\.8dvh - 4\.64px\)\),3\.5px\)/);
  assert.match(theme,/--reading-body-size:calc\(14px \+ var\(--reading-type-increase\)\)/);
  assert.match(theme,/dialog\.fixed-profile \.archive-display-text-content \.rich-text,[^{}]+?\{\s*font-size:var\(--reading-body-size\)/);
  assert.match(theme,/--reading-title-size:calc\(26px \+ var\(--reading-type-increase\) \* 1\.7\)/);
  assert.doesNotMatch(theme,/\bzoom\s*:/);
});
