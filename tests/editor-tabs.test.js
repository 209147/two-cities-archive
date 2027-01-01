import test from "node:test";
import assert from "node:assert/strict";
import {revealTab,mountEditorTextTabs,mountDisplayTextTabs,mountProfileColumns,restoreProfileSummary,CHARACTER_TEXT_TABS,ARCHIVE_TEXT_TABS} from "../public/editor-tabs.js";

class Element {
  constructor(tagName,doc){this.tagName=tagName;this.ownerDocument=doc;this.childNodes=[];this.attrs={};this.listeners={};this.hidden=false;this.rows=3;this.nodeType=1;}
  append(...children){for(const child of children){child.remove();child.parent=this;this.childNodes.push(child);}}
  before(child){const parent=this.parent;child.remove();child.parent=parent;parent.childNodes.splice(parent.childNodes.indexOf(this),0,child);}
  remove(){if(this.parent){this.parent.childNodes.splice(this.parent.childNodes.indexOf(this),1);this.parent=null;}}
  closest(tag){return this.tagName===tag?this:this.parent?.closest(tag);}
  setAttribute(key,value){this.attrs[key]=String(value);}
  addEventListener(key,fn){this.listeners[key]=fn;}
  focus(){this.ownerDocument.activeElement=this;}
}
function fixture(definitions){
  const doc={createElement:tag=>new Element(tag,doc)},form=doc.createElement("form");
  form.elements={};
  for(const [name,label] of [["type","類型"],...definitions]){
    const wrapper=doc.createElement("label"),field=doc.createElement("textarea"),text=doc.createElement("text");
    text.nodeType=3;text.textContent=label;field.value="原本的 "+name;wrapper.append(text,field);form.append(wrapper);form.elements[name]=field;
  }
  return form;
}
for(const [kind,definitions] of Object.entries({characters:CHARACTER_TEXT_TABS,...ARCHIVE_TEXT_TABS})){
  test(kind+" text tabs preserve every field, leave choice fields outside and reset independently",()=>{
    const form=fixture(definitions),choice=form.elements.type,fields=definitions.map(([name])=>form.elements[name]);
    const tabs=mountEditorTextTabs(form,definitions),section=form.childNodes[1],buttons=section.childNodes[0].childNodes,panels=section.childNodes.slice(1);
    assert.equal(choice.parent.parent,form);
    assert.equal(buttons.length,definitions.length);
    assert.equal(panels.filter(p=>!p.hidden).length,1);
    fields[0].value="新文字";
    buttons[1].listeners.click();
    assert.equal(panels[0].hidden,true);assert.equal(panels[1].hidden,false);
    assert.equal(form.elements[definitions[0][0]],fields[0]);assert.equal(fields[0].value,"新文字");
    fields[1].value="另一段";
    buttons[1].listeners.keydown({key:"End",preventDefault(){},stopPropagation(){}});
    assert.equal(panels.at(-1).hidden,false);
    assert.equal(form.ownerDocument.activeElement,buttons.at(-1));
    tabs.reset();assert.equal(panels[0].hidden,false);assert.equal(fields[1].value,"另一段");
    assert.equal(buttons[0].attrs["aria-selected"],"true");
    assert.equal(buttons[0].type,"button");
  });
}
test("industry introductions toggle with branch presence without losing draft text",()=>{
  const form=fixture(ARCHIVE_TEXT_TABS.industries),tabs=mountEditorTextTabs(form,ARCHIVE_TEXT_TABS.industries);
  const section=form.childNodes[1],list=section.childNodes[0];
  tabs.setTabbed(false);
  assert.equal(list.hidden,true);assert.equal(section.childNodes[1].textContent,"詳細介紹");
  tabs.setTabbed(true);assert.equal(list.hidden,false);
  assert.equal(list.childNodes[1].textContent,"據點內容");
  list.childNodes[1].listeners.click();form.elements.branchIntro.value="分部草稿";
  tabs.setTabbed(false);assert.equal(section.childNodes[3].hidden,true);
  assert.equal(section.childNodes[2].hidden,false);
  tabs.setTabbed(true);assert.equal(form.elements.branchIntro.value,"分部草稿");
  assert.equal(section.childNodes[1].hidden,true);
});
test("short forms remain unchanged",()=>{
  const form=fixture([]);mountEditorTextTabs(form,undefined).reset();assert.equal(form.childNodes.length,1);
});

test("shared text editors and Markdown previews fit short screens while retaining their desktop height",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  for(const selector of [".editor-text-panel textarea",".editor-text-panel .markdown-editor"]){
    const definition=css.slice(css.indexOf(selector+"{")+selector.length).split("}")[0];
    assert.match(definition,/height:350px;min-height:150px/);
  }
  assert.match(css,/\.editor-text-panel \.markdown-editor,[^{]*\.editor-text-panel textarea,[^{]*\{\s*height:clamp\(150px,42dvh,350px\);min-height:140px/);
});

for(const [kind,definitions] of Object.entries({characters:CHARACTER_TEXT_TABS,...ARCHIVE_TEXT_TABS})){
  test(kind+" read tabs hide empty sections and leave basic data intact",()=>{
    const root=fixture([]),doc=root.ownerDocument,basics=root.childNodes[0],rich=value=>{const node=doc.createElement("div");node.textContent=value;return node;};
    assert.equal(mountDisplayTextTabs(root,definitions,{},rich),null);
    const [one,two,three]=definitions.length===2?[["empty","空白欄位"],...definitions]:definitions;
    let section=mountDisplayTextTabs(root,definitions,{[one[0]]:"  ",[two[0]]:"原本的 Markdown"},rich);
    assert.equal(section.childNodes[0].tagName,"h3");assert.equal(section.childNodes[0].textContent,two[1]);assert.equal(section.childNodes[1].textContent,"原本的 Markdown");section.remove();
    section=mountDisplayTextTabs(root,definitions,{[one[0]]:"", [two[0]]:"## 第一段",[three[0]]:"#人物"},rich);
    const buttons=section.childNodes[0].childNodes,panels=section.childNodes[1].childNodes;
    assert.deepEqual(buttons.map(b=>b.textContent),[two[1],three[1]]);assert.equal(root.childNodes[0],basics);
    assert.equal(panels[0].hidden,false);assert.equal(panels[1].hidden,true);assert.equal(panels[0].childNodes[0].textContent,"## 第一段");
    buttons[1].listeners.click();assert.equal(panels[0].hidden,true);assert.equal(panels[1].childNodes[0].textContent,"#人物");
    buttons[1].listeners.keydown({key:"Home",preventDefault(){},stopPropagation(){}});assert.equal(panels[0].hidden,false);assert.equal(doc.activeElement,buttons[0]);
  });
}

test("reading tabs restart the chapter without moving the outer profile",()=>{
  const root=fixture([]),doc=root.ownerDocument,dialog=doc.createElement("dialog"),header=doc.createElement("header");
  dialog.style={setProperty(){}};dialog.querySelector=()=>header;header.getBoundingClientRect=()=>({height:57});
  dialog.append(root);
  const section=mountDisplayTextTabs(root,CHARACTER_TEXT_TABS,{appearance:"長內容",personality:"另一頁"},value=>{const el=doc.createElement("div");el.textContent=value;return el;});
  const [tabs,pane]=section.childNodes,[first,second]=tabs.childNodes;
  root.scrollTop=278;pane.scrollTop=720;
  tabs.closest=()=>root;
  Object.defineProperty(pane.childNodes[0],"hidden",{set(){root.scrollTop=0;}});
  second.listeners.click();
  assert.equal(root.scrollTop,278);assert.equal(pane.scrollTop,0);
  assert.equal(pane.childNodes[1].hidden,false);
  pane.scrollTop=100;second.listeners.click();assert.equal(pane.scrollTop,0);
  pane.scrollTop=80;
  second.listeners.keydown({key:"ArrowUp",preventDefault(){},stopPropagation(){}});
  assert.equal(root.scrollTop,278);assert.equal(pane.scrollTop,0);assert.equal(doc.activeElement,first);
  first.listeners.keydown({key:"ArrowDown",preventDefault(){},stopPropagation(){}});
  assert.equal(doc.activeElement,second);
});

test("expanded mobile reading starts below the tabs rather than at the profile header",()=>{
  const root=fixture([]),doc=root.ownerDocument,profile=mountProfileColumns(root);
  doc.defaultView={getComputedStyle:()=>({paddingTop:"12px"})};
  profile.frame.classList={contains:name=>name==="is-meta-expanded"};
  root.scrollTop=480;root.clientTop=1;root.getBoundingClientRect=()=>({top:80});
  profile.nav.getBoundingClientRect=()=>({top:393-root.scrollTop});
  mountDisplayTextTabs(root,CHARACTER_TEXT_TABS,{appearance:"第一頁",personality:"第二頁"},()=>doc.createElement("div"),profile);
  const tabs=profile.nav.childNodes[0];tabs.closest=()=>root;
  assert.equal(root.scrollTop,480);
  tabs.childNodes[1].listeners.click();
  assert.equal(root.scrollTop,300);
  assert.equal(profile.nav.getBoundingClientRect().top,93);
});

test("editor tab clicks, keyboard navigation and reset preserve the scroll position",()=>{
  const form=fixture(CHARACTER_TEXT_TABS),doc=form.ownerDocument;
  const controls=mountEditorTextTabs(form,CHARACTER_TEXT_TABS);
  const section=form.childNodes[1],tabs=section.childNodes[0];
  doc.defaultView={getComputedStyle:()=>({paddingTop:"0px"})};
  form.clientHeight=500;form.clientTop=0;form.scrollTop=0;
  form.getBoundingClientRect=()=>({top:75});
  section.clientTop=0;section.classList={add(){}};
  section.getBoundingClientRect=()=>({top:298-form.scrollTop});
  tabs.closest=()=>form;
  // Simulate the browser dropping the former scroll anchor when a panel hides.
  for(const panel of section.childNodes.slice(1)){
    let hidden=panel.hidden;
    Object.defineProperty(panel,"hidden",{get:()=>hidden,set(value){hidden=value;if(value)form.scrollTop=0;}});
  }
  form.scrollTop=164;
  tabs.childNodes[1].listeners.click();
  assert.equal(form.scrollTop,164);
  form.scrollTop=128;
  tabs.childNodes[1].listeners.keydown({key:"ArrowRight",preventDefault(){},stopPropagation(){}});
  assert.equal(form.scrollTop,128);
  form.scrollTop=5;
  controls.reset();
  assert.equal(form.scrollTop,5);
});

test("profile chapters scroll without inline shortcuts or a reserved spacer",()=>{
  const root=fixture([]),doc=root.ownerDocument;
  root.tagName=".dialog-body";root.matches=selector=>selector==="dialog.fixed-profile > .dialog-body";
  const render=value=>{const node=doc.createElement("div");node.textContent=value;return node;};
  for(const definitions of [CHARACTER_TEXT_TABS,...Object.values(ARCHIVE_TEXT_TABS)]){
    const profile=mountProfileColumns(root);
    const record=Object.fromEntries(definitions.map(([key])=>[key,"長內容"]));
    mountDisplayTextTabs(root,definitions,record,render,profile);
    assert.equal(profile.content.childNodes.length,definitions.length);
    assert.ok(profile.content.childNodes.every(node=>node.attrs.role==="tabpanel"));
    assert.equal(profile.content.tabIndex,0);
    profile.content.scrollTop=600;profile.meta.scrollTop=50;
    profile.nav.childNodes[0].childNodes[1].listeners.click();
    assert.equal(profile.content.scrollTop,0);assert.equal(profile.meta.scrollTop,50);
  }
});

test("reading profiles keep a stable viewport height without forcing short chapters to fill it",async()=>{
  const {readFileSync}=await import("node:fs");
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(theme,/dialog\.dialog,dialog\.fixed-editor\[data-stable-editor-size\]\{[^}]*width:min\(1000px,90vw\);[^}]*height:min\(820px,86dvh\)/);
  assert.doesNotMatch(theme,/\.is-reading-tab/);
  assert.match(theme,/grid-template-columns:minmax\(205px,28%\) minmax\(0,1fr\)/);
  assert.match(theme,/\.archive-display-text-content\{[^}]*overflow-y:auto/);
  assert.match(theme,/@media\(max-width:700px\)\{\s*\.profile-columns\{[^}]*grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css,/\.dialog\{[^}]*max-height:min\(94dvh,100dvh - 24px\)/);
  assert.match(css,/dialog\.fixed-profile>\.dialog-body\{[^}]*overflow:auto/);
  assert.match(css,/\*\{scrollbar-width:none/);
  assert.match(css,/dialog\.fixed-profile>\.profile-action-footer,\.viewer-action-footer\{flex:0 0 auto/);
});


test("both clickable faction emblems use the original compass cursor",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(css,/--archive-click-cursor:var\(--archive-pointer\),pointer/);
  const rule=css.match(/\.faction-card-emblem-trigger,\.faction-detail-emblem-trigger\{([^}]+)\}/);
  assert.ok(rule);
  assert.match(rule[1],/cursor:var\(--archive-click-cursor,pointer\)/);
  assert.doesNotMatch(rule[1],/zoom-in/);
});
test("vertical and mobile reading tabs inherit the paired animated selection marks",async()=>{
  const {readFileSync}=await import("node:fs");
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.doesNotMatch(theme,/\.archive-display-tablist>button::(?:before|after)/);
  assert.match(theme,/\.editor-text-tablist\)>button:is\(\[aria-selected=true\],\[aria-pressed=true\],:hover,:focus-visible\)::before\{\s*left:calc\(0px - var\(--mark-gap\)\)/);
  assert.match(theme,/\.editor-text-tablist\)>button:is\(\[aria-selected=true\],\[aria-pressed=true\],:hover,:focus-visible\)::after\{\s*left:calc\(100% \+ var\(--mark-gap\)\)/);
});

test("full profile columns keep identity and metadata separate from chapters, including empty and single-section profiles",()=>{
  const root=fixture([]),doc=root.ownerDocument,layout=mountProfileColumns(root),rich=value=>{const e=doc.createElement("div");e.textContent=value;return e;};
  const title=rich("姓名"),meta=rich("關聯資料");layout.identity.append(title);layout.meta.append(meta);
  assert.equal(layout.nav.hidden,true);
  assert.equal(mountDisplayTextTabs(root,CHARACTER_TEXT_TABS,{},rich,layout),null);
  mountDisplayTextTabs(root,CHARACTER_TEXT_TABS,{appearance:"單頁文字"},rich,layout);
  assert.equal(layout.nav.hidden,true);assert.equal(layout.content.childNodes[0].childNodes[1].textContent,"單頁文字");
  const another=mountProfileColumns(root);
  mountDisplayTextTabs(root,CHARACTER_TEXT_TABS,{appearance:"第一頁",personality:"第二頁"},rich,another);
  assert.equal(another.nav.hidden,false);
  const buttons=another.nav.childNodes[0].childNodes;another.content.scrollTop=123;another.meta.scrollTop=49;
  buttons[1].listeners.click();assert.equal(another.content.scrollTop,0);assert.equal(another.meta.scrollTop,49);
  assert.equal(another.content.childNodes[1].hidden,false);
  assert.equal(layout.identity.childNodes[0],title);assert.equal(layout.meta.childNodes[0],meta);
});

test("mobile profiles show only the disclosure for short and long metadata, keeping the original links",()=>{
  const root=fixture([]),doc=root.ownerDocument,media={matches:true,addEventListener(_,fn){this.change=fn;},removeEventListener(){}};
  let mutate;
  doc.defaultView={matchMedia:()=>media,MutationObserver:class{constructor(fn){mutate=fn;}observe(){}disconnect(){}}};
  const create=doc.createElement;
  doc.createElement=tag=>{
    const e=create(tag);
    e.classList={toggle:(name,on)=>{e.expanded=on;}};
    e.children=e.childNodes;
    return e;
  };
  const {frame,meta}=mountProfileColumns(root),sidebar=frame.childNodes[0],toggle=sidebar.childNodes[3];
  assert.equal(toggle.hidden,true);assert.equal(toggle.tagName,"button");
  const info=doc.createElement("section");info.hidden=true;meta.append(info);
  mutate();assert.equal(toggle.hidden,true);
  info.hidden=false;info.textContent="城市 臨港市";mutate();
  assert.equal(toggle.hidden,false);assert.equal(toggle.textContent,"查看全部資料");
  assert.equal(sidebar.childNodes.length,4);assert.equal(toggle.childNodes.length,0);
  assert.equal(toggle.attrs["aria-controls"],meta.id);
  const link=doc.createElement("button");link.textContent="涉及事件";info.append(link);mutate();
  toggle.listeners.click();
  assert.equal(frame.expanded,true);assert.equal(toggle.attrs["aria-expanded"],"true");assert.equal(toggle.textContent,"收合");
  assert.equal(doc.activeElement,meta);assert.equal(info.childNodes[0],link);
  root.scrollTop=120;toggle.listeners.click();
  assert.equal(frame.expanded,false);assert.equal(root.scrollTop,0);assert.equal(doc.activeElement,toggle);
  toggle.listeners.click();media.matches=false;media.change();
  assert.equal(toggle.hidden,true);assert.equal(frame.expanded,false);
  info.hidden=true;media.matches=true;media.change();assert.equal(toggle.hidden,true);
  restoreProfileSummary(root,135);assert.equal(frame.expanded,false);
  info.hidden=false;mutate();
  assert.equal(frame.expanded,true);assert.equal(root.scrollTop,135);
  assert.equal(toggle.attrs["aria-expanded"],"true");
  info.remove();mutate();assert.equal(toggle.hidden,true);assert.equal(frame.expanded,false);
});

test("collapsed mobile metadata occupies no space and the desktop layout remains intact",async()=>{
  const {readFileSync}=await import("node:fs");
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  assert.match(theme,/\.profile-mobile-toggle\{display:none\}\s*@media\(max-width:700px\)\{\s*\.profile-columns:not\(\.is-meta-expanded\) \.profile-sidebar-meta\{display:none\}/);
  assert.doesNotMatch(theme,/profile-mobile-preview/);
  assert.match(theme,/\.profile-columns.is-meta-expanded \.profile-mobile-toggle\{grid-row:3\}/);
});

test("wide editor tab rows reveal only the selected button horizontally",()=>{
  const row={scrollTop:126,scrollLeft:0,clientWidth:200,clientLeft:0,scrollWidth:480,getBoundingClientRect:()=>({left:20})};
  revealTab(row,{getBoundingClientRect:()=>({left:200,right:290})});
  assert.equal(row.scrollLeft,70);
  revealTab(row,{getBoundingClientRect:()=>({left:10,right:110})});
  assert.equal(row.scrollLeft,60);assert.equal(row.scrollTop,126);
});

test("character profiles pin basic information and scroll only the related-event list on the left",async()=>{
  const {readFileSync}=await import("node:fs");
  const theme=readFileSync(new URL("../public/noir-theme.css",import.meta.url),"utf8");
  const app=readFileSync(new URL("../public/app.js",import.meta.url),"utf8");
  assert.match(theme,/dialog\.detail-dialog \.person-event-list\{[^}]*overflow-y:auto;[^}]*scrollbar-width:none/);
  assert.match(theme,/dialog\.detail-dialog \.profile-sidebar-meta\{\s*display:flex;flex-direction:column;min-height:0;overflow:visible/);
  assert.match(theme,/dialog\.detail-dialog \.profile-sidebar-meta>\.detail-meta\{flex:0 0 auto\}/);
  assert.match(theme,/dialog\.detail-dialog \.detail-events>\.person-event-list\{flex:1 1 0\}/);
  assert.match(app,/capture:\(\)=>dialog.querySelector\("\.person-event-list"\)\?\.scrollTop\|\|0/);
  assert.match(app,/if\(savedEventScroll\)events.scrollTop=savedEventScroll/);
});
