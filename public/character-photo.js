// Keep small originals just like scene photos; only large originals need a canvas.
const IMAGE_TYPES=["image/jpeg","image/png","image/webp"];
const MAX_ORIGINAL_BYTES=30_000_000;
const MAX_DIRECT_BYTES=1_080_000;
const MAX_DATA_LENGTH=1_440_000;

function readOriginal(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>{
      const prefix="data:"+file.type+";base64,";
      const value=String(reader.result);
      if(!value.startsWith(prefix)||value.length<=prefix.length)reject(Error("讀取圖片格式失敗。"));
      else resolve({mime:file.type,data:value.slice(prefix.length)});
    };
    reader.onerror=reader.onabort=()=>reject(Error("讀取照片失敗。"));
    reader.readAsDataURL(file);
  });
}
function loadImage(url){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>img.naturalWidth&&img.naturalHeight?resolve(img):reject(Error("無法讀取圖片尺寸。"));
    img.onerror=()=>reject(Error("瀏覽器無法讀取此圖片，請確認圖片可正常開啟。"));
    img.src=url;
  });
}
function encodedPhoto(value,allowed){
  const match=/^data:(image\/(?:webp|png|jpeg));base64,([A-Za-z0-9+/]+=*)$/.exec(value);
  return match&&allowed.includes(match[1])&&match[2].length<=MAX_DATA_LENGTH?{mime:match[1],data:match[2]}:null;
}
export async function prepareCharacterPhoto(file){
  if(!IMAGE_TYPES.includes(file.type))throw Error("僅支援 JPG、PNG、WebP。");
  if(!file.size)throw Error("圖片檔案為空。");
  if(file.size>MAX_ORIGINAL_BYTES)throw Error("原圖請小於 30 MB。");
  if(file.size<=MAX_DIRECT_BYTES)return readOriginal(file);

  const url=URL.createObjectURL(file);
  try{
    const img=await loadImage(url);
    let max=1600,quality=.85,webpSupported=true;
    for(let attempt=0;attempt<9;attempt++){
      const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      try{
        const ctx=canvas.getContext("2d");
        if(!ctx)continue;
        ctx.drawImage(img,0,0,canvas.width,canvas.height);
        if(webpSupported){
          let value="";
          try{value=canvas.toDataURL("image/webp",quality);}catch{}
          const photo=encodedPhoto(value,["image/webp","image/png"]);
          if(photo)return photo;
          if(!value.startsWith("data:image/webp;base64,"))webpSupported=false;
        }
        if(!webpSupported){
          // JPEG cannot store transparency; give transparent pixels a neutral background.
          ctx.globalCompositeOperation="destination-over";
          ctx.fillStyle="#fff";
          ctx.fillRect(0,0,canvas.width,canvas.height);
          const photo=encodedPhoto(canvas.toDataURL("image/jpeg",quality),["image/jpeg"]);
          if(photo)return photo;
        }
      }catch{
        // Some mobile browsers refuse a canvas at larger dimensions; retry smaller.
      }finally{
        canvas.width=0;canvas.height=0;
        max=Math.floor(max*.82);quality=Math.max(.5,quality-.06);
      }
    }
    throw Error("瀏覽器無法壓縮此圖片，請改用 1.08 MB 以內的 JPG、PNG 或 WebP 原圖。");
  }finally{URL.revokeObjectURL(url);}
}
