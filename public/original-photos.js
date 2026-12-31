import {prepareCharacterPhoto} from "./character-photo.js?v=20261230-photo-compat";

// The original File is never converted; only the separate directory derivative is encoded.
export function makeOriginalDraft(file){
  if(!["image/jpeg","image/png","image/webp"].includes(file?.type))throw Error("僅支援 JPG、PNG、WebP。");
  if(!file.size)throw Error("圖片檔案為空。");
  if(file.size>30_000_000)throw Error("原圖請小於 30 MB。");
  return {mime:file.type,originalFile:file,previewUrl:URL.createObjectURL(file)};
}
export function releaseOriginalDraft(draft){
  if(draft?.previewUrl){URL.revokeObjectURL(draft.previewUrl);delete draft.previewUrl;}
}
export function draftPhotoSource(draft){
  return draft?.previewUrl||(draft?.data?"data:"+draft.mime+";base64,"+draft.data:draft?.url||"");
}

// Use the same authenticated endpoint, with real network upload progress.
export function uploadWithProgress(path,{method,headers,body,onProgress},createRequest=()=>new XMLHttpRequest()){
  return new Promise((resolve,reject)=>{
    const xhr=createRequest();xhr.open(method,path);
    for(const [key,value] of Object.entries(headers))xhr.setRequestHeader(key,value);
    xhr.upload.onprogress=e=>onProgress(e.loaded);
    xhr.onload=()=>{
      let data;try{data=JSON.parse(xhr.responseText);}catch{reject(Error("無法連接資料庫，請稍後重試。"));return;}
      if(xhr.status<200||xhr.status>=300){const e=Error(data.error||"操作失敗。");e.status=xhr.status;reject(e);}
      else resolve(data);
    };
    xhr.onerror=xhr.onabort=xhr.ontimeout=()=>reject(Error("圖片上傳連線中斷，請重試。"));
    xhr.send(body);
  });
}

export async function stageOriginalPhoto(api,draft,onProgress=()=>{}){
  if(!draft?.originalFile)return {};
  if(!draft.originalStageId){
    const result=await api("/api/photo-originals/stage",{method:"POST",rawBody:draft.originalFile,onProgress});
    if(!result.originalStageId)throw Error("未取得原圖暫存識別碼。");
    draft.originalStageId=result.originalStageId;
  }
  onProgress(draft.originalFile.size);
  return {originalStageId:draft.originalStageId};
}

export const uploadProgressText=(loaded,total)=>total?"正在上傳高清原圖… "+Math.min(100,Math.floor(loaded/total*100))+"%（完成後確認儲存）":"正在準備照片…";
export const singleUploadProgress=(draft,report)=>n=>report(uploadProgressText(n,draft.originalFile?.size||0));
export async function preparePhotoUpload(api,draft,prepare,report){
  const [original,preview]=await Promise.allSettled([
    stageOriginalPhoto(api,draft,singleUploadProgress(draft,report)),prepare()
  ]);
  if(original.status==="rejected")throw original.reason;
  if(preview.status==="rejected")throw preview.reason;
  return {...original.value,...preview.value};
}

// Cache the staged preview for a retry, and keep at most two files in flight.
export async function stagePhotoBatch(api,drafts,endpoint,compressPhoto,report=()=>{}){
  const result=new Array(drafts.length),loaded=new Map();
  const total=drafts.reduce((n,p)=>n+(!p.id?(p.originalFile?.size||0):0),0);
  let next=0,failed=null;
  const update=(p,n)=>{loaded.set(p,n);report(uploadProgressText([...loaded.values()].reduce((a,b)=>a+b,0),total));};
  report(uploadProgressText(0,total));
  async function worker(){
    while(!failed&&next<drafts.length){
      const i=next++,p=drafts[i];
      if(p.id){result[i]={id:p.id};continue;}
      try{
        // Start transmitting while the lightweight derivative is prepared.
        const [original,preview]=await Promise.allSettled([
          stageOriginalPhoto(api,p,n=>update(p,n)),
          (async()=>{
            if(p.previewStageId&&Date.now()-p.previewStageTime<23*60*60*1000)return {stageId:p.previewStageId};
            const body=await displayPhoto(p,compressPhoto);
            const saved=await api(endpoint,{method:"POST",body});
            if(!saved.stageId)throw Error("未取得照片暫存識別碼。");
            p.previewStageId=saved.stageId;p.previewStageTime=Date.now();return saved;
          })()
        ]);
        if(original.status==="rejected")throw original.reason;
        if(preview.status==="rejected")throw preview.reason;
        result[i]={...original.value,...preview.value};
      }catch(e){failed??=e;}
    }
  }
  await Promise.all([worker(),worker()]);
  if(failed)throw failed;
  return result;
}

// The viewer clears its previous frame immediately and only reveals a decoded image.
const viewerTokens=new WeakMap();
function viewerStatus(image,state){
  const host=image.parentElement;if(!host)return;
  host.dataset.photoState=state;
  host.setAttribute("aria-busy",String(state==="loading"));
  let label=host.querySelector(".photo-load-status");
  if(!label){label=image.ownerDocument.createElement("span");label.className="photo-load-status";label.setAttribute("role","status");host.insertBefore(label,image);}
  label.textContent=state==="loading"?"載入圖片中…":state==="error"?"圖片載入失敗，請重新開啟照片。":"";
  label.hidden=!label.textContent;
}
export function clearFullPhoto(image){
  viewerTokens.delete(image);
  image.style.visibility="hidden";image.removeAttribute("src");image.parentElement?.style.removeProperty("--photo-height-ratio");
  viewerStatus(image,"");
}
export async function showFullPhoto(image,photo,onReady=()=>{}){
  clearFullPhoto(image);
  const url=photo?.originalUrl||photo?.url;if(!url)return false;
  const token={};viewerTokens.set(image,token);viewerStatus(image,"loading");
  try{
    image.src=url;
    await image.decode();
    if(viewerTokens.get(image)!==token)return false;
    if(!image.naturalWidth)throw Error("圖片載入失敗");
    viewerStatus(image,"ready");image.style.visibility="";onReady();return true;
  }catch{
    if(viewerTokens.get(image)===token)viewerStatus(image,"error");
    return false;
  }
}
// Preload only nearby full images, never the entire album. Browser HTTP cache is reused.
const nearby=new Map();
export function preloadFullPhoto(photo){
  const url=photo?.originalUrl;
  if(!url||nearby.has(url)||[...nearby.values()].filter(p=>!p.complete).length>=2)return;
  const p=new Image();p.fetchPriority="low";nearby.set(url,p);
  p.onerror=()=>nearby.delete(url);p.src=url;
  while(nearby.size>6){const key=nearby.keys().next().value;nearby.delete(key);}
}
export function preloadNearbyPhotos(photos,index){
  if(photos.length<2||index<0)return;
  for(const offset of [1,-1])preloadFullPhoto(photos[(index+offset+photos.length)%photos.length]);
}

export async function downloadOriginal(url,fallbackName="照片",{fetchPhoto=globalThis.fetch,doc=globalThis.document,urls=globalThis.URL,schedule=globalThis.setTimeout}={}){
  const response=await fetchPhoto(url);
  if(!response.ok)throw Error("高清原圖暫時無法取得，請稍後再試。");
  const blob=await response.blob();
  const ext={"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[blob.type];
  if(!ext)throw Error("無法取得原始圖片。");
  const encoded=response.headers.get("Content-Disposition")?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  let name=fallbackName+"."+ext;
  if(encoded){try{name=decodeURIComponent(encoded);}catch{}}
  name=name.replace(/[\\/:*?"<>|]/g,"_");
  const objectURL=urls.createObjectURL(blob);
  try{const link=doc.createElement("a");link.href=objectURL;link.download=name;doc.body.append(link);try{link.click();}finally{link.remove();}}
  finally{schedule(()=>urls.revokeObjectURL(objectURL),30000);}
}

// Compute the directory derivative only once; keep the original File untouched.
const previews=new WeakMap();
export async function displayPhoto(draft,compressPhoto,maxSize=640,maxDataLength=220000){
  if(!draft?.originalFile)return {mime:draft.mime,data:draft.data};
  if(previews.has(draft))return previews.get(draft);
  const pending=(async()=>{try{return await compressPhoto(draft.originalFile,maxSize,maxDataLength);}
    catch{return draft.data?{mime:draft.mime,data:draft.data}:await prepareCharacterPhoto(draft.originalFile);}})();
  previews.set(draft,pending);
  try{return await pending;}catch(e){previews.delete(draft);throw e;}
}
