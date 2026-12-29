import {sceneBranchKey} from "./scene-branches.js";
import {attachSuggestedInput} from "./suggestion-input.js?v=20261228-picker-scroll";
// Branches remain part of one industry record rather than separately counted entries.
export const MAX_INDUSTRY_BRANCHES=30;
export function industryBranches(record){
  return Array.isArray(record?.branches)?record.branches.filter(b=>b&&typeof b.name==="string"&&typeof b.location==="string").map(b=>({name:b.name,location:b.location,...(b.key?{key:b.key}:{})})):[];
}
export function industryBranchSearch(record){
  return industryBranches(record).map(b=>b.name+" "+b.location).join(" ");
}
export function createIndustryBranchEditor({container,form,branches=[],locations=[]}){
  const doc=container.ownerDocument;
  const make=(tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const section=make("section","industry-branch-editor"),heading=make("div","industry-branch-heading"),list=make("div","industry-branch-rows"),add=make("button","button button-outline","＋ 新增分店／分部");
  add.type="button";heading.append(make("h3","","分店／分部"),add);section.append(heading,list);container.append(section);
  const changed=()=>form.dispatchEvent(new Event("input",{bubbles:true}));
  const sync=()=>{add.disabled=list.children.length>=MAX_INDUSTRY_BRANCHES;};
  function append(branch={},focus=false){
    if(list.children.length>=MAX_INDUSTRY_BRANCHES)return;
    const row=make("div","industry-branch-row"),nameLabel=make("label","","分店／分部名稱"),name=make("input"),locationLabel=make("label","","所在地"),location=make("input"),remove=make("button","button button-outline","移除");
    name.type=location.type="text";name.name="branchName";location.name="branchLocation";name.maxLength=120;location.maxLength=400;name.required=location.required=true;
    name.placeholder="例如：辭寧館";location.placeholder="例如：青陵市・辭寧";
    row.dataset.branchKey=branch.name?sceneBranchKey(branch):crypto.randomUUID();
    name.value=branch.name||"";location.value=branch.location||"";remove.type="button";
    nameLabel.append(name);locationLabel.append(location);row.append(nameLabel,locationLabel,remove);list.append(row);
    attachSuggestedInput(location,()=>typeof locations==="function"?locations():locations,{label:"分店所在地"});
    remove.addEventListener("click",()=>{row.remove();sync();changed();});
    sync();if(focus)name.focus({preventScroll:true});
  }
  function write(value){
    list.replaceChildren();
    for(const branch of industryBranches({branches:value}).slice(0,MAX_INDUSTRY_BRANCHES))append(branch);
    sync();
  }
  function read(){
    return [...list.children].map(row=>({key:row.dataset.branchKey,name:row.querySelector('[name="branchName"]').value,location:row.querySelector('[name="branchLocation"]').value}));
  }
  add.addEventListener("click",()=>{append({},true);changed();});write(branches);
  return {read,write,sync};
}
