import {test} from "node:test";
import assert from "node:assert/strict";
import {profileFieldPairs,splitCharacterField,formatCharacterField,serializeCharacterField,mountCharacterMultiField} from "../public/character-multi-fields.js";

test("legacy title punctuation and separate aliases are displayed with requested separators",()=>{
  assert.deepEqual(splitCharacterField("role","世盟會長 · HHG集團CEO ・ 霍家家主"),["世盟會長","HHG集團CEO","霍家家主"]);
  assert.equal(formatCharacterField("role","世盟會長 · HHG集團CEO · 霍家家主"),"世盟會長．HHG集團CEO．霍家家主");
  assert.equal(formatCharacterField("alias","小霍爺、謹行 ⸝ Mr. H"),"小霍爺 ⸝ 謹行 ⸝ Mr. H");
  assert.equal(serializeCharacterField("role",["CEO/COO"," HK Ltd. ",""]),"CEO/COO．HK Ltd.");
  assert.equal(serializeCharacterField("alias",[" 小霍爺 ","","代號"]),"小霍爺⸝代號");
  assert.deepEqual(splitCharacterField("alias",null),[]);
});
test("profile pairs preserve order, lone entries and punctuation inside each item",()=>{
  assert.deepEqual(profileFieldPairs("role","世盟會長．HHG集團CEO．霍家家主"),["世盟會長｜HHG集團CEO","霍家家主"]);
  assert.deepEqual(profileFieldPairs("alias","小霍爺⸝謹行⸝Mr. H⸝霍先生⸝H"),["小霍爺｜謹行","Mr. H｜霍先生","H"]);
  assert.deepEqual(profileFieldPairs("alias","小霍爺｜謹行｜霍先生｜H"),["小霍爺｜謹行","霍先生｜H"]);
  assert.deepEqual(profileFieldPairs("role","CEO/COO"),["CEO/COO"]);
  assert.deepEqual(profileFieldPairs("alias","  "),[]);
});
class Element {
  constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.handlers={};this.attrs={};this.value="";this.hidden=false;}
  append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
  replaceChildren(){for(const n of this.children)n.parent=null;this.children=[];}
  remove(){this.parent.children.splice(this.parent.children.indexOf(this),1);this.parent=null;}
  closest(){return this.parent;}
  querySelector(selector){return this.children.find(n=>n.className===selector.slice(1));}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,fn){(this.handlers[k]??=[]).push(fn);}
  dispatchEvent(e){for(const fn of this.handlers[e.type]||[])fn(e);if(e.bubbles)this.parent?.dispatchEvent(e);return true;}
  setCustomValidity(value){this.error=value;}
  focus(){this.ownerDocument.active=this;}
}
function fixture(kind,initial){
  const doc={createElement:tag=>new Element(tag,doc)},root=doc.createElement("div"),field=doc.createElement("input"),list=doc.createElement("div"),add=doc.createElement("button");
  field.value=initial;list.className="character-multi-rows";add.className="character-multi-add";root.append(field,list,add);
  mountCharacterMultiField(field,kind);
  return {doc,root,field,list,add};
}
test("add, remove, edit and rehydrate rows without changing untouched legacy strings",()=>{
  const {doc,root,field,list,add}=fixture("role","A · B");
  assert.equal(field.value,"A · B");
  const inputs=()=>list.children.map(r=>r.children[0]);
  const edit=(input,value)=>{input.value=value;input.dispatchEvent(new Event("input",{bubbles:true}));};
  let inputEvents=0;root.addEventListener("input",()=>inputEvents++);
  assert.deepEqual(inputs().map(i=>i.value),["A","B"]);
  add.dispatchEvent(new Event("click"));assert.equal(doc.active,inputs()[2]);
  edit(inputs()[2],"C");assert.equal(field.value,"A．B．C");
  list.children[0].children[1].dispatchEvent(new Event("click"));
  assert.equal(field.value,"B．C");assert.equal(inputEvents,2);
  field.value="原草稿·再一項";field.dispatchEvent(new Event("archive-value-change"));
  assert.deepEqual(inputs().map(i=>i.value),["原草稿","再一項"]);assert.equal(field.value,"原草稿·再一項");
  edit(inputs()[0],"x".repeat(160));assert.match(inputs()[0].error,/160/);
  edit(inputs()[0],"短");assert.equal(inputs()[0].error,"");
  field.value="";field.dispatchEvent(new Event("archive-value-change"));
  assert.equal(inputs().length,1);assert.equal(list.children[0].children[1].hidden,true);
});
test("alias rows can be edited and saved independently of role",()=>{
  const {field,list,add}=fixture("alias","小霍爺⸝代號");
  add.dispatchEvent(new Event("click"));
  const third=list.children[2].children[0];third.value="常用稱呼";third.dispatchEvent(new Event("input",{bubbles:true}));
  assert.equal(field.value,"小霍爺⸝代號⸝常用稱呼");
});
