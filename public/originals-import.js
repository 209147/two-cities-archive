const $=id=>document.getElementById(id);
const session=$("session"),status=$("status"),start=$("start"),stop=$("stop"),progress=$("progress"),results=$("results");
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,hex=/^[0-9a-f]{64}$/;
const kinds=new Set(["character","scene","cg","emblem","cover","map"]),covers=new Set(["muse","kiss","forbidden"]);
let selected=null,running=false,stopping=false,authorized=false;
async function api(path,options={}){
  const res=await fetch(path,{cache:"no-store",credentials:"same-origin",...options});
  let data;try{data=await res.json();}catch{throw Error("伺服器回應異常。");}
  if(!res.ok){const err=Error(data.error||"操作失敗。");err.status=res.status;throw err;}
  return data;
}
async function checkSession(){
  try{authorized=(await api("/api/session")).authorized===true;session.textContent=authorized?"編輯權限已確認。":"請使用圖鑑既有編輯密碼登入。";$("login").hidden=authorized;$("tools").hidden=!authorized;start.disabled=!authorized||!selected||running;}
  catch{session.textContent="無法確認編輯權限，請重新整理。";}
}
$("login").addEventListener("submit",async event=>{
  event.preventDefault();const input=$("password");const password=input.value;input.value="";
  try{await api("/api/login",{method:"POST",headers:{"Content-Type":"application/json","X-Archive-Client":"1"},body:JSON.stringify({password})});await checkSession();}
  catch(error){session.textContent=error.message;}
});
function validate(data){
  if(data?.version!==1||!Array.isArray(data.entries)||!data.entries.length||data.entries.length>1000)throw Error("比對清單格式不正確。");
  const seen=new Set();
  for(const item of data.entries){
    if(!kinds.has(item.kind)||(item.kind==="cover"?!covers.has(item.id):!uuid.test(item.id))||!hex.test(item.previewHash)||!hex.test(item.originalHash)||typeof item.filename!=="string"||!Number.isInteger(item.size)||item.size<12||item.size>30_000_000||!["image/png","image/jpeg","image/webp"].includes(item.mime))throw Error("比對項目格式不正確。");
    const key=item.kind+"/"+item.id;if(seen.has(key))throw Error("比對清單有重複目標。");seen.add(key);
  }
  return data.entries;
}
async function readPackage(file){
  const prefix=new Uint8Array(await file.slice(0,12).arrayBuffer());
  if(prefix.length!==12||new TextDecoder().decode(prefix.slice(0,8))!=="TCORIG1\n")throw Error("原圖補存包格式不正確。");
  const length=new DataView(prefix.buffer).getUint32(8,true);
  if(length<2||length>1_000_000||12+length>file.size)throw Error("補存包清單長度不正確。");
  const entries=validate(JSON.parse(await file.slice(12,12+length).text()));
  let pos=12+length;
  const jobs=entries.map(item=>{const begin=pos,end=pos+item.size;pos=end;return {...item,file:()=>file.slice(begin,end,item.mime)};});
  if(pos!==file.size)throw Error("補存包大小不一致。");
  return jobs;
}
async function readFolder(file,folder){
  const entries=validate(JSON.parse(await file.text())),byPath=new Map();
  for(const f of folder){const rel=f.webkitRelativePath.split("/").slice(1).join("/").normalize("NFC");if(rel)byPath.set(rel,f);}
  return entries.map(item=>{const f=byPath.get(item.filename.normalize("NFC"));return {...item,file:()=>f?f.slice(0,f.size,item.mime):null};});
}
async function select(){
  if(running)return;selected=null;start.disabled=true;results.replaceChildren();progress.value=0;
  try{
    const packageFile=$("package").files[0],manifest=$("manifest").files[0],folder=$("folder").files;
    if(packageFile)selected=await readPackage(packageFile);
    else if(manifest&&folder.length)selected=await readFolder(manifest,folder);
    if(selected){progress.max=selected.length;status.textContent="已準備 "+selected.length+" 張已比對原圖。";start.disabled=!authorized;}
    else status.textContent="請選擇完整補存包，或同時選擇比對清單與原始圖片資料夾。";
  }catch(error){status.textContent=error.message;}
}
$("package").addEventListener("change",()=>{if($("package").files.length){$("manifest").value="";$("folder").value="";}void select();});
for(const id of ["manifest","folder"])$(id).addEventListener("change",()=>{$("package").value="";void select();});
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await b.arrayBuffer())),x=>x.toString(16).padStart(2,"0")).join("");
function row(text,failed=false){const item=document.createElement("li");item.textContent=text;if(failed)item.classList.add("error");results.append(item);item.scrollIntoView({block:"nearest"});}
start.addEventListener("click",async()=>{
  if(running||!selected||!authorized)return;
  running=true;stopping=false;start.disabled=true;stop.disabled=false;results.replaceChildren();progress.value=0;
  for(const id of ["package","manifest","folder"])$(id).disabled=true;
  let restored=0,already=0,failed=0,done=0;
  try{
    for(const item of selected){
      if(stopping)break;
      status.textContent="正在確認 "+(done+1)+"/"+selected.length+"："+item.filename;
      try{
        const blob=item.file();
        if(!blob||blob.size!==item.size||await digest(blob)!==item.originalHash)throw Error("找不到一致的原始檔案。");
        const r=await api("/api/photo-originals/restore/"+item.kind+"/"+item.id,{method:"POST",headers:{"Content-Type":item.mime,"X-Archive-Client":"1","X-Archive-Preview-SHA256":item.previewHash,"X-Archive-Original-SHA256":item.originalHash},body:blob});
        if(r.status==="restored")restored++;else if(r.status==="already")already++;else throw Error("無法確認補存成功。");
        row(item.filename+"："+(r.status==="already"?"原圖已存在且相同":"原圖已補存"));
      }catch(error){failed++;row(item.filename+"："+error.message,true);if(error.status===401){stopping=true;authorized=false;}}
      done++;progress.value=done;
    }
  }finally{
    running=false;stop.disabled=true;for(const id of ["package","manifest","folder"])$(id).disabled=false;
    start.disabled=!selected||!authorized;
    status.textContent=(stopping?"已暫停":"批次處理完成")+"｜新補存 "+restored+" 張、已存在 "+already+" 張、未完成 "+failed+" 張｜處理 "+done+"/"+selected.length;
    if(!authorized)await checkSession();
  }
});
stop.addEventListener("click",()=>{stopping=true;stop.disabled=true;});
void checkSession();
