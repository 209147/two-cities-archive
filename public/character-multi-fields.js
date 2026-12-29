// Existing records and local drafts still use strings. Only explicit list separators
// are interpreted, so punctuation inside titles and names remains intact.
const CONFIG={
  role:{label:"身分／職位",placeholder:"例如：家族繼承人",split:/[．·・‧•、]|\s+\/\s+/u,join:"．"},
  alias:{label:"別名",placeholder:"暱稱或代號、常用稱呼",split:/[⸝、]|\s+\/\s+/u,join:"⸝"}
};
const LIMIT=160;
export function splitCharacterField(kind,value){
  return String(value??"").split(CONFIG[kind].split).map(item=>item.trim()).filter(Boolean);
}
export function formatCharacterField(kind,value){
  return splitCharacterField(kind,value).join(kind==="alias"?" ⸝ ":CONFIG[kind].join);
}
export function serializeCharacterField(kind,values){
  return values.flatMap(value=>splitCharacterField(kind,value)).join(CONFIG[kind].join);
}

export function mountCharacterMultiField(field,kind){
  const config=CONFIG[kind],doc=field.ownerDocument;
  const root=field.closest(".character-multi-field");
  const list=root.querySelector(".character-multi-rows"),add=root.querySelector(".character-multi-add");
  let rows=[];
  function updateButtons(){
    rows.forEach(({input,remove},i)=>{
      input.setAttribute("aria-label",config.label+" "+(i+1));
      remove.setAttribute("aria-label","移除"+config.label+" "+(i+1));
      remove.hidden=rows.length===1;
    });
  }
  function validate(value){
    rows.forEach(({input})=>input.setCustomValidity(""));
    if(value.length>LIMIT)rows[0].input.setCustomValidity(config.label+"合計不可超過 "+LIMIT+" 字（含分隔符號）。");
  }
  function sync(){
    field.value=serializeCharacterField(kind,rows.map(row=>row.input.value));
    validate(field.value);
  }
  function changed(){
    sync();
    field.dispatchEvent(new Event("input",{bubbles:true}));
  }
  function append(value="",focus=false){
    const row=doc.createElement("div");row.className="character-multi-row";
    const input=doc.createElement("input");input.type="text";input.spellcheck=false;input.maxLength=LIMIT;input.placeholder=config.placeholder;input.value=value;
    const remove=doc.createElement("button");remove.type="button";remove.className="button button-outline character-multi-remove";remove.textContent="×";
    const record={row,input,remove};rows.push(record);
    input.addEventListener("input",sync);
    remove.addEventListener("click",()=>{
      if(rows.length===1)return;
      const index=rows.indexOf(record);rows.splice(index,1);row.remove();updateButtons();changed();rows[Math.max(0,index-1)].input.focus();
    });
    row.append(input,remove);list.append(row);updateButtons();if(focus)input.focus();
  }
  function render(){
    const values=splitCharacterField(kind,field.value);
    rows=[];list.replaceChildren();for(const value of values.length?values:[""])append(value);
    // Keep legacy strings and draft baselines byte-for-byte until edited.
    validate(field.value);
  }
  add.addEventListener("click",()=>append("",true));
  field.addEventListener("archive-value-change",render);
  render();
}
