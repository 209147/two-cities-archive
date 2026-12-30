// Keep the browser's untouched File separate from the lightweight preview.
export async function stageOriginalPhoto(api,draft){
  if(!draft?.originalFile)return {};
  if(!draft.originalStageId){
    const result=await api("/api/photo-originals/stage",{method:"POST",rawBody:draft.originalFile});
    if(!result.originalStageId)throw Error("未取得原圖暫存識別碼。");
    draft.originalStageId=result.originalStageId;
  }
  return {originalStageId:draft.originalStageId};
}
// Load only the visible original; keep the existing preview if R2 is slow or unavailable.
// The caller supplies an identity guard so a delayed image cannot replace the next slide.
export function upgradeOriginal(image,url,isCurrent,onReady=()=>{},createImage=()=>new Image()){
  if(!url)return;
  const pending=createImage();
  pending.onload=()=>{
    if(!isCurrent())return;
    image.src=url;onReady();
  };
  pending.src=url;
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

// Display-only derivative. A failed resize must not discard the original; keep an existing safe preview instead.
export async function displayPhoto(draft,compressPhoto,maxSize=640,maxDataLength=220000){
  if(!draft?.originalFile)return {mime:draft.mime,data:draft.data};
  try{return await compressPhoto(draft.originalFile,maxSize,maxDataLength);}
  catch{return {mime:draft.mime,data:draft.data};}
}
