import {sceneBranchKey,sceneBranchOptions,MAIN_SCENE_BRANCH,COMMON_SCENE_BRANCH} from "./scene-branches.js?v=20261229-tab-upload";
import {attachSuggestedInput} from "./suggestion-input.js?v=20261228-picker-scroll";
// Branches remain part of one industry record rather than separately counted entries.
export const MAX_INDUSTRY_BRANCHES=30;
export function industryBranches(record){
  return Array.isArray(record?.branches)?record.branches.filter(b=>b&&typeof b.name==="string"&&typeof b.location==="string").map(b=>({name:b.name,location:b.location,...(b.key?{key:b.key}:{})})):[];
}
export function industryBranchSearch(record){
  return [record?.mainName||"",...industryBranches(record).map(b=>b.name+" "+b.location)].join(" ");
}
let branchEditorSequence=0;
export function createIndustryBranchEditor({container,form,branches=[],locations=[],mainName="",mainLocationField=form.elements.location,photoTabs=false,includeCommon=photoTabs}){
  const doc=container.ownerDocument,id="branch-editor-"+(++branchEditorSequence);
  const make=(tag,cls,text)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const section=make("section","industry-branch-editor"),heading=make("div","industry-branch-heading"),tabs=make("div","editor-text-tablist industry-branch-tablist"),list=make("div","industry-branch-rows"),add=make("button","button button-outline","＋ 新增分店／分部");
  const main=make("div","industry-branch-row industry-main-row"),mainLabel=make("label","","本館名稱"),mainInput=make("input"),hint=make("p","record-meta industry-branch-inherited","館名及分店資料由連結產業帶入");
  mainInput.type="text";mainInput.name="mainName";mainInput.maxLength=120;mainInput.placeholder="例如：南埠本館（選填）";mainInput.value=mainName||"";mainLabel.append(mainInput);main.append(mainLabel);
  const locationWrap=mainLocationField?.closest(".suggested-field")||mainLocationField?.closest("label");
  // Keep the standalone location in its original form grid until a branch exists.
  const locationAnchor=locationWrap?doc.createComment("industry-main-location"):null;
  if(locationAnchor)locationWrap.before(locationAnchor);
  add.type="button";heading.append(add);
  tabs.setAttribute("role","tablist");tabs.setAttribute("aria-label","場景與據點分類");
  section.append(heading,tabs,hint,list);container.append(section);list.append(main);
  const rows=[];let selected=0,sequence=0,inherited=false,invalidInCycle=false;
  const changed=()=>form.dispatchEvent(new Event("input",{bubbles:true}));
  const allTabs=()=>[mainTab,...rows.map(r=>r.tab),...(includeCommon?[commonTab]:[])];
  function makeTab(panel,label){
    const tab=make("button","",label),base=id+"-"+(++sequence);
    tab.type="button";tab.id=base+"-tab";panel.id=base+"-panel";tab.setAttribute("role","tab");tab.setAttribute("aria-controls",panel.id);panel.setAttribute("role","tabpanel");panel.setAttribute("aria-labelledby",tab.id);
    tab.addEventListener("click",()=>select(allTabs().indexOf(tab)));
    tab.addEventListener("keydown",e=>{const all=allTabs(),i=all.indexOf(tab),next=e.key==="ArrowRight"?i+1:e.key==="ArrowLeft"?i-1:e.key==="Home"?0:e.key==="End"?all.length-1:null;if(next===null||e.isComposing)return;e.preventDefault();select(next,true);});
    tabs.append(tab);return tab;
  }
  const mainTab=makeTab(main,"本館"),common=make("div","industry-common-panel"),commonTab=includeCommon?makeTab(common,"通用背景"):null;
  if(includeCommon)list.append(common);
  const activeKey=()=>selected===0?MAIN_SCENE_BRANCH:includeCommon&&selected===rows.length+1?COMMON_SCENE_BRANCH:rows[selected-1]?.row.dataset.branchKey||MAIN_SCENE_BRANCH;
  function sync(){
    const hasBranches=rows.length>0,showTabs=hasBranches||includeCommon,showMain=hasBranches||photoTabs||includeCommon;
    // Industry records without branches use ordinary, unboxed fields above the add button.
    const plainMain=photoTabs&&!includeCommon&&!hasBranches;
    section.hidden=inherited&&!showMain;tabs.hidden=!showTabs;list.hidden=!showMain||plainMain;heading.hidden=inherited;
    if(plainMain){
      if(main.parentNode!==container)container.prepend(main);
      main.className="form-grid";main.style.marginTop="15px";
    }else{
      if(main.parentNode!==list)list.prepend(main);
      main.className="industry-branch-row industry-main-row";main.style.marginTop="";
    }
    const options=sceneBranchOptions({name:form.elements.name?.value,location:mainLocationField?.value,mainName:mainInput.value,branches:read()},true);
    mainTab.textContent=photoTabs?options[0].name:mainInput.value.trim()?options[0].name:"本館";mainTab.title=mainTab.textContent;
    if(locationWrap){
      if(showMain&&locationWrap.parentNode!==main)main.append(locationWrap);
      else if(!showMain&&locationAnchor.nextSibling!==locationWrap)locationAnchor.after(locationWrap);
    }
    add.disabled=inherited||rows.length>=MAX_INDUSTRY_BRANCHES;add.hidden=inherited;hint.hidden=!inherited||!showMain||activeKey()===COMMON_SCENE_BRANCH;mainInput.readOnly=inherited;
    main.hidden=!showMain||selected!==0;
    if(showTabs){main.setAttribute("role","tabpanel");main.setAttribute("aria-labelledby",mainTab.id);}else{main.removeAttribute("role");main.removeAttribute("aria-labelledby");}
    mainTab.tabIndex=selected===0?0:-1;mainTab.setAttribute("aria-selected",String(selected===0));
    rows.forEach((r,i)=>{
      const active=selected===i+1,label=options[i+1].name;
      r.row.hidden=!active;r.tab.textContent=label;r.tab.title=label;r.tab.tabIndex=active?0:-1;r.tab.setAttribute("aria-selected",String(active));
      r.name.readOnly=r.location.readOnly=inherited;r.remove.hidden=inherited;r.remove.disabled=inherited;
      for(const button of r.location.closest(".suggestion-input")?.querySelectorAll("button")||[])button.hidden=inherited;
    });
    if(includeCommon){const active=activeKey()===COMMON_SCENE_BRANCH;common.hidden=!active;commonTab.tabIndex=active?0:-1;commonTab.setAttribute("aria-selected",String(active));if(tabs.lastElementChild!==commonTab)tabs.append(commonTab);}
  }
  function select(index,focusTab=false){
    const count=allTabs().length;selected=(index+count)%count;sync();
    const tab=allTabs()[selected];
    if(count>1){tab.scrollIntoView({block:"nearest",inline:"nearest"});if(focusTab)tab.focus({preventScroll:true});}
    changed();
  }
  function append(branch={},focus=false){
    if(rows.length>=MAX_INDUSTRY_BRANCHES)return;
    const row=make("div","industry-branch-row"),nameLabel=make("label","","分店／分部名稱"),name=make("input"),locationLabel=make("label","","所在地"),location=make("input"),remove=make("button","button button-outline","移除");
    name.type=location.type="text";name.name="branchName";location.name="branchLocation";name.maxLength=120;location.maxLength=400;name.required=location.required=true;
    name.placeholder="例如：辭寧館";location.placeholder="例如：青陵市・辭寧";
    row.dataset.branchKey=branch.name?sceneBranchKey(branch):crypto.randomUUID();
    name.value=branch.name||"";location.value=branch.location||"";remove.type="button";
    const tab=makeTab(row,name.value||"分店／分部 "+(rows.length+1));
    nameLabel.append(name);locationLabel.append(location);row.append(nameLabel,locationLabel,remove);list.append(row);
    attachSuggestedInput(location,()=>typeof locations==="function"?locations():locations,{label:"分店所在地"});
    rows.push({row,tab,name,location,remove});
    name.addEventListener("input",sync);
    remove.addEventListener("click",()=>{if(inherited)return;const i=rows.findIndex(r=>r.row===row);if(i<0)return;rows.splice(i,1);row.remove();tab.remove();selected=Math.min(i+1,rows.length);sync();changed();});
    if(focus){select(rows.length);name.focus({preventScroll:true});}else sync();
  }
  function write(value){
    for(const r of rows){r.row.remove();r.tab.remove();}rows.length=0;selected=0;
    for(const branch of industryBranches({branches:value}).slice(0,MAX_INDUSTRY_BRANCHES))append(branch);
    sync();
  }
  function read(){return rows.map(r=>({key:r.row.dataset.branchKey,name:r.name.value,location:r.location.value}));}
  function setMainName(value){mainInput.value=value||"";sync();}
  mainInput.addEventListener("input",sync);
  function selectKey(key){const index=key===MAIN_SCENE_BRANCH?0:key===COMMON_SCENE_BRANCH&&includeCommon?rows.length+1:rows.findIndex(r=>r.row.dataset.branchKey===key)+1;select(index);}
  function setInherited(value){inherited=!!value;sync();}
  // Required fields in inactive tabs must become visible if browser validation targets them.
  section.addEventListener("invalid",e=>{if(invalidInCycle)return;invalidInCycle=true;queueMicrotask(()=>invalidInCycle=false);const i=e.target.closest('[role="tabpanel"]');if(i===main)select(0);else{const index=rows.findIndex(r=>r.row===i);if(index>=0)select(index+1);}},true);
  add.addEventListener("click",()=>{if(inherited)return;append({},true);changed();});write(branches);
  return {read,write,sync,mainName:()=>mainInput.value,setMainName,setInherited,activeKey,selectKey};
}
