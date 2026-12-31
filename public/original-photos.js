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

// Large inline images use their stored original. Keep a single preview fallback
// for old records and failed R2 requests, including reused editor image nodes.
export function characterOriginal(photo){
  const path=photo?.url;
  if(!/^\/api\/photos\/[0-9a-f-]{36}$/i.test(path)||photo.originalUrl!==path+"/original"||photo.persona||photo.mime==="image/gif")return "";
  return photo.originalUrl;
}
const previewFallbacks=new WeakMap();
export function setDisplayImage(image,preview,original){
  const previous=previewFallbacks.get(image);
  if(previous)image.removeEventListener("error",previous);
  previewFallbacks.delete(image);
  if(!preview&&!original){image.removeAttribute("src");return;}
  if(original&&preview&&original!==preview){
    const fallback=()=>{
      previewFallbacks.delete(image);
      if(image.getAttribute("src")===original)image.src=preview;
    };
    previewFallbacks.set(image,fallback);
    image.addEventListener("error",fallback,{once:true});
  }
  image.src=original||preview;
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

// Keep a fully decoded frame visible while preparing the next original.
// Opening or closing an album clears all previous frames and pending selections.
const viewerTokens=new WeakMap();
function viewerStatus(image,state,retained=false){
  const host=image.parentElement;if(!host)return;
  host.dataset.photoState=state;
  host.dataset.photoRetained=String(retained);
  host.setAttribute("aria-busy",String(["loading","pending","switching"].includes(state)));
  let label=host.querySelector(".photo-load-status");
  if(!label){label=image.ownerDocument.createElement("span");label.className="photo-load-status";label.setAttribute("role","status");host.insertBefore(label,image);}
  label.textContent=state==="loading"||state==="switching"?"載入圖片中…":state==="error"?"圖片載入失敗，請重新開啟照片。":"";
  label.hidden=!label.textContent;
}
export function clearFullPhoto(image){
  clearTimeout(viewerTokens.get(image)?.timer);
  viewerTokens.delete(image);
  image.style.visibility="hidden";image.removeAttribute("src");image.parentElement?.style.removeProperty("--photo-height-ratio");
  viewerStatus(image,"");
}

// Keep a small cache of decoded originals, prioritizing a selected photo over
// speculative adjacent requests. Never substitute a directory thumbnail.
const nearby=new Map();
function getDecodedPhoto(url,priority="high"){
  let item=nearby.get(url);
  if(item){
    nearby.delete(url);nearby.set(url,item);
    if(priority==="high")item.image.fetchPriority="high";
    return item.promise;
  }
  const image=new Image();image.fetchPriority=priority;
  item={image,ready:false};nearby.set(url,item);
  image.src=url;
  item.promise=image.decode().then(()=>{
    if(!image.naturalWidth)throw Error("圖片載入失敗");
    item.ready=true;return image;
  }).catch(error=>{if(nearby.get(url)===item)nearby.delete(url);throw error;});
  while(nearby.size>6)nearby.delete(nearby.keys().next().value);
  return item.promise;
}
export async function showFullPhoto(image,photo,onReady=()=>{},load=getDecodedPhoto){
  const previous=viewerTokens.get(image);
  clearTimeout(previous?.timer);
  const url=photo?.originalUrl||photo?.url;
  if(!url){clearFullPhoto(image);return false;}
  const retained=!!previous?.displayed&&image.style.visibility!=="hidden";
  const token={displayed:retained?previous.displayed:"",timer:null};
  viewerTokens.set(image,token);
  if(!retained){
    image.style.visibility="hidden";image.removeAttribute("src");
    viewerStatus(image,"loading");
  }else{
    // No blank frame, size reset or opacity animation for cached switches.
    viewerStatus(image,"pending",true);
    token.timer=setTimeout(()=>{
      if(viewerTokens.get(image)===token&&!image.closest?.("dialog")?.dataset.dialogClosing)viewerStatus(image,"switching",true);
    },180);
  }
  try{
    if(token.displayed!==url||image.getAttribute("src")!==url){
      await load(url,"high");
      if(viewerTokens.get(image)!==token||image.closest?.("dialog")?.dataset.dialogClosing)return false;
      image.src=url;
      await image.decode();
      if(viewerTokens.get(image)!==token||image.closest?.("dialog")?.dataset.dialogClosing)return false;
      if(!image.naturalWidth)throw Error("圖片載入失敗");
    }
    clearTimeout(token.timer);
    token.displayed=url;
    // Update aspect ratio in the same frame as the selected photo and metadata.
    if(image.naturalWidth&&image.naturalHeight)image.parentElement?.style.setProperty("--photo-height-ratio",String(image.naturalHeight/image.naturalWidth));
    viewerStatus(image,"ready");image.style.visibility="";onReady();return true;
  }catch{
    if(viewerTokens.get(image)===token){
      clearTimeout(token.timer);
      const keep=retained&&image.getAttribute("src")===token.displayed;
      if(!keep){image.style.visibility="hidden";token.displayed="";}
      viewerStatus(image,"error",keep);
    }
    return false;
  }
}
export function preloadFullPhoto(photo){
  const url=photo?.originalUrl;
  if(!url||nearby.has(url)||[...nearby.values()].filter(p=>!p.ready).length>=2)return;
  void getDecodedPhoto(url,"low").catch(()=>{});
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
export async function displayPhoto(draft,compressPhoto,maxSize=1280,maxDataLength=720000){
  if(!draft?.originalFile)return {mime:draft.mime,data:draft.data};
  if(previews.has(draft))return previews.get(draft);
  const pending=(async()=>{try{return await compressPhoto(draft.originalFile,maxSize,maxDataLength);}
    catch{return draft.data?{mime:draft.mime,data:draft.data}:await prepareCharacterPhoto(draft.originalFile);}})();
  previews.set(draft,pending);
  try{return await pending;}catch(e){previews.delete(draft);throw e;}
}
