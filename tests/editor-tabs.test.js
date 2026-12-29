import test from "node:test";
import assert from "node:assert/strict";
import {mapTextTabs,mountEditorTextTabs,mountDisplayTextTabs,CHARACTER_TEXT_TABS,ARCHIVE_TEXT_TABS} from "../public/editor-tabs.js";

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
test("short forms remain unchanged",()=>{
  const form=fixture([]);mountEditorTextTabs(form,undefined).reset();assert.equal(form.childNodes.length,1);
});

test("all shared tabbed text editors use the enlarged height",async()=>{
  const {readFileSync}=await import("node:fs");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(css,/\.editor-text-panel textarea\{[^}]*height:400px;min-height:150px/);
});

for(const [kind,definitions] of Object.entries({characters:CHARACTER_TEXT_TABS,...ARCHIVE_TEXT_TABS})){
  test(kind+" read tabs hide empty sections and leave basic data intact",()=>{
    const root=fixture([]),doc=root.ownerDocument,basics=root.childNodes[0],rich=value=>{const node=doc.createElement("div");node.textContent=value;return node;};
    assert.equal(mountDisplayTextTabs(root,definitions,{},rich),null);
    const [one,two,three]=definitions;
    let section=mountDisplayTextTabs(root,definitions,{[one[0]]:"  ",[two[0]]:"原本的 Markdown"},rich);
    assert.equal(section.childNodes[0].tagName,"h3");assert.equal(section.childNodes[0].textContent,two[1]);assert.equal(section.childNodes[1].textContent,"原本的 Markdown");section.remove();
    section=mountDisplayTextTabs(root,definitions,{[one[0]]:"", [two[0]]:"## 第一段",[three[0]]:"#人物"},rich);
    const buttons=section.childNodes[0].childNodes,panels=section.childNodes.slice(1);
    assert.deepEqual(buttons.map(b=>b.textContent),[two[1],three[1]]);assert.equal(root.childNodes[0],basics);
    assert.equal(panels[0].hidden,false);assert.equal(panels[1].hidden,true);assert.equal(panels[0].childNodes[0].textContent,"## 第一段");
    buttons[1].listeners.click();assert.equal(panels[0].hidden,true);assert.equal(panels[1].childNodes[0].textContent,"#人物");
    buttons[1].listeners.keydown({key:"Home",preventDefault(){},stopPropagation(){}});assert.equal(panels[0].hidden,false);assert.equal(doc.activeElement,buttons[0]);
  });
}

test("switching a pinned read tab returns to the beginning of its new content",()=>{
  const root=fixture([]),doc=root.ownerDocument,dialog=doc.createElement("dialog"),header=doc.createElement("header");
  dialog.style={setProperty(key,value){dialog.offset=[key,value];}};dialog.querySelector=()=>header;header.getBoundingClientRect=()=>({height:57,bottom:57});
  dialog.append(root);
  const section=mountDisplayTextTabs(root,CHARACTER_TEXT_TABS,{appearance:"長內容",personality:"另一頁"},value=>{const el=doc.createElement("div");el.textContent=value;return el;});
  assert.deepEqual(dialog.offset,["--archive-sticky-header","57px"]);
  let top=100,scrolls=0;section.getBoundingClientRect=()=>({top});section.scrollIntoView=()=>scrolls++;
  const [first,second]=section.childNodes[0].childNodes;
  second.listeners.click();assert.equal(scrolls,0);
  top=-300;first.listeners.click();assert.equal(scrolls,1);assert.equal(section.childNodes[1].hidden,false);
});

test("map city and district details use the same read tab layout and hide empty tabs",()=>{
 for(const place of [{city:""},{city:"臨港市"}]){
 const definitions=mapTextTabs(place),root=fixture([]),doc=root.ownerDocument,render=value=>{const el=doc.createElement("div");el.textContent=value;return el;};
 const section=mountDisplayTextTabs(root,definitions,{intro:"介紹",details:"地標"},render);assert.deepEqual(section.childNodes[0].childNodes.map(b=>b.textContent),[place.city?"區域介紹":"城市介紹","地理環境／重要地標"]);section.childNodes[0].childNodes[1].listeners.click();assert.equal(section.childNodes[2].hidden,false);section.remove();
 const only=mountDisplayTextTabs(root,definitions,{intro:"介紹",details:""},render);assert.equal(only.childNodes[0].tagName,"h3");assert.equal(only.childNodes[0].textContent,definitions[0][1]);
 }
});
