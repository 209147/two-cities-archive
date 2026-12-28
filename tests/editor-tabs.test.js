import test from "node:test";
import assert from "node:assert/strict";
import {mountEditorTextTabs,CHARACTER_TEXT_TABS,ARCHIVE_TEXT_TABS} from "../public/editor-tabs.js";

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
