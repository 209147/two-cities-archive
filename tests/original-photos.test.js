import {test} from "node:test";
import assert from "node:assert/strict";
import {setDisplayImage,characterOriginal,displayPhoto,stageOriginalPhoto,showFullPhoto,clearFullPhoto,downloadOriginal,makeOriginalDraft,releaseOriginalDraft,stagePhotoBatch,uploadWithProgress} from "../public/original-photos.js";
test("original file is sent unchanged once and stage is reused on retry",async()=>{
  let count=0;const originalFile=new Blob(["original"],{type:"image/png"}),draft={originalFile};
  const api=async(path,opts)=>{count++;assert.equal(path,"/api/photo-originals/stage");assert.equal(opts.rawBody,originalFile);return {originalStageId:"test-id"};};
  assert.deepEqual(await stageOriginalPhoto(api,draft),{originalStageId:"test-id"});
  assert.deepEqual(await stageOriginalPhoto(api,draft),{originalStageId:"test-id"});assert.equal(count,1);
  assert.deepEqual(await stageOriginalPhoto(api,{}),{});
});
function fakeViewer(){
  const pending=[],sources=[],label={setAttribute(){}},ratios=[];
  const host={dataset:{},style:{removeProperty(key){ratios.push([key,null]);},setProperty(key,value){ratios.push([key,value]);}},setAttribute(){},querySelector:()=>label,insertBefore(){}};
  const image={parentElement:host,style:{},naturalWidth:1600,naturalHeight:980,ownerDocument:{createElement:()=>label},
    set src(v){sources.push(v);this.current=v;},get src(){return this.current;},
    getAttribute(){return this.current;},removeAttribute(){this.current=undefined;},
    decode(){return Promise.resolve();}
  };
  const load=url=>new Promise((resolve,reject)=>pending.push({url,resolve,reject}));
  const show=(photo,onReady)=>showFullPhoto(image,photo,onReady,load);
  return {image,host,pending,sources,label,ratios,show};
}
test("viewers never paint the preview or a stale pending request",async()=>{
  const {image,host,pending,sources,label,show}=fakeViewer();
  const a=show({url:"/preview-a",originalUrl:"/original-a"});
  assert.equal(image.style.visibility,"hidden");assert.equal(host.dataset.photoState,"loading");
  const b=show({url:"/preview-b",originalUrl:"/original-b"});
  pending[0].resolve();assert.equal(await a,false);assert.equal(image.style.visibility,"hidden");
  pending[1].resolve();assert.equal(await b,true);assert.equal(image.style.visibility,"");assert.equal(host.dataset.photoState,"ready");
  assert.deepEqual(sources,["/original-b"]);assert.equal(label.hidden,true);
  const c=show({url:"/preview-c",originalUrl:"/original-c"});
  pending[2].reject(Error("network"));assert.equal(await c,false);assert.equal(host.dataset.photoState,"error");assert.equal(image.style.visibility,"");assert.equal(image.src,"/original-b");
  const d=show({url:"/legacy"});pending[3].resolve();assert.equal(await d,true);assert.equal(image.src,"/legacy");
  const e=show({url:"/old",originalUrl:"/fresh"});clearFullPhoto(image);pending[4].resolve();assert.equal(await e,false);assert.equal(image.src,undefined);
});
test("cached switching retains the sharp frame and its dimensions until the next original is decoded",async()=>{
  const {image,host,pending,sources,label,ratios,show}=fakeViewer();let visible="";
  const a=show({originalUrl:"/a"},()=>visible="a");pending[0].resolve();await a;
  const prior=ratios.slice();
  const b=show({originalUrl:"/b"},()=>visible="b");
  assert.equal(image.src,"/a");assert.equal(image.style.visibility,"");assert.equal(label.hidden,true);assert.equal(visible,"a");
  assert.equal(host.dataset.photoState,"pending");assert.deepEqual(ratios,prior);
  pending[1].resolve();assert.equal(await b,true);assert.equal(image.src,"/b");assert.equal(image.style.visibility,"");assert.equal(visible,"b");
  assert.deepEqual(sources,["/a","/b"]);assert.equal(host.dataset.photoState,"ready");
  assert.ok(ratios.every(([,v])=>v!==null));
});
test("a slow switch displays only a small progress indicator, and closing prevents old-frame reuse",async()=>{
  const {image,host,pending,label,show}=fakeViewer();
  const a=show({originalUrl:"/a"});pending[0].resolve();await a;
  const b=show({originalUrl:"/b"});await new Promise(r=>setTimeout(r,210));
  assert.equal(host.dataset.photoState,"switching");assert.equal(host.dataset.photoRetained,"true");assert.equal(label.hidden,false);assert.equal(image.src,"/a");assert.equal(image.style.visibility,"");
  clearFullPhoto(image);assert.equal(image.src,undefined);assert.equal(image.style.visibility,"hidden");
  const c=show({originalUrl:"/c"});pending[1].resolve();assert.equal(await b,false);assert.equal(image.src,undefined);
  pending[2].resolve();assert.equal(await c,true);assert.equal(image.src,"/c");
});
test("new drafts immediately use a local URL and preserve the actual File",()=>{
  const file=new File(["abc"],"photo.png",{type:"image/png"}),draft=makeOriginalDraft(file);
  assert.equal(draft.originalFile,file);assert.match(draft.previewUrl,/^blob:/);assert.equal(draft.data,undefined);
  releaseOriginalDraft(draft);assert.equal(draft.previewUrl,undefined);
  assert.throws(()=>makeOriginalDraft(new File([],"empty.png",{type:"image/png"})),/空/);
});
test("parallel stages preserve order, report transmitted bytes, and reuse successful stages",async()=>{
  const drafts=[0,1,2].map(i=>({originalFile:new File(["1234"],i+".png",{type:"image/png"}),mime:"image/png"}));
  drafts.splice(1,0,{id:"existing"});
  let inflight=0,peak=0,raw=0,previews=0,derivatives=0;
  const api=async(path,opts)=>{
    if(opts.rawBody){raw++;inflight++;peak=Math.max(peak,inflight);opts.onProgress(2);await new Promise(r=>setTimeout(r,10));inflight--;return {originalStageId:opts.rawBody.name};}
    previews++;return {stageId:opts.body.data};
  };
  const compress=async file=>{derivatives++;return {mime:"image/webp",data:file.name};};
  const progress=[];
  const refs=await stagePhotoBatch(api,drafts,"/stage",compress,msg=>progress.push(msg));
  assert.deepEqual(refs.map(p=>p.id||p.stageId),["0.png","existing","1.png","2.png"]);
  assert.equal(peak,2);assert.equal(raw,3);assert.equal(previews,3);assert.equal(derivatives,3);
  assert.match(progress.at(-1),/100%/);assert.ok(progress.some(p=>/16%/.test(p)));
  assert.deepEqual(await stagePhotoBatch(api,drafts,"/stage",compress),refs);
  assert.equal(raw,3);assert.equal(previews,3);assert.equal(derivatives,3);
});
test("binary upload sends the unmodified Blob and reports XHR progress",async()=>{
  const body=new Blob(["raw"],{type:"image/png"}),progress=[];
  const xhr={upload:{},open(method,path){assert.equal(method,"POST");assert.equal(path,"/stage");},setRequestHeader(){},send(actual){assert.equal(actual,body);this.upload.onprogress({loaded:2});this.status=201;this.responseText='{"originalStageId":"ready"}';this.onload();}};
  assert.deepEqual(await uploadWithProgress("/stage",{method:"POST",headers:{"Content-Type":body.type},body,onProgress:n=>progress.push(n)},()=>xhr),{originalStageId:"ready"});
  assert.deepEqual(progress,[2]);
});
test("downloads original file format and bytes without canvas conversion",async()=>{
  const blob=new Blob(["original"],{type:"image/jpeg"});let actual,link;
  await downloadOriginal("/download","scene",{fetchPhoto:async()=>new Response(blob,{headers:{"Content-Disposition":"attachment; filename*=UTF-8''scene.jpg"}}),doc:{createElement:()=>link={click(){},remove(){}},body:{append(){}}},urls:{createObjectURL:b=>{actual=b;return "blob:test";},revokeObjectURL(){}},schedule:f=>f()});
  assert.equal(link.download,"scene.jpg");assert.equal(await actual.text(),"original");assert.equal(actual.type,"image/jpeg");
});

test("character detail selects only a matching original; legacy and persona photos keep their own source",()=>{
  const url="/api/photos/"+crypto.randomUUID(),originalUrl=url+"/original";
  const photo={url,originalUrl,frameX:38,frameY:61,frameZoom:140};
  assert.equal(characterOriginal(photo),originalUrl);
  assert.equal(characterOriginal({url}),"");
  assert.equal(characterOriginal({...photo,persona:true}),"");
  assert.equal(characterOriginal({...photo,originalUrl:"https://example.org/other"}),"");
  assert.equal(characterOriginal({...photo,originalUrl:"/api/photos/"+crypto.randomUUID()+"/original"}),"");
  assert.deepEqual([photo.frameX,photo.frameY,photo.frameZoom],[38,61,140]);
});

test("inline originals fall back once, and a reused editor never picks up a previous preview",()=>{
  const image=Object.assign(new EventTarget(),{getAttribute(){return this.src;},removeAttribute(){delete this.src;}});
  setDisplayImage(image,"/preview","/original");
  assert.equal(image.src,"/original");
  image.dispatchEvent(new Event("error"));assert.equal(image.src,"/preview");
  image.dispatchEvent(new Event("error"));assert.equal(image.src,"/preview");
  setDisplayImage(image,"/previous","/old");
  setDisplayImage(image,"blob:new");
  image.dispatchEvent(new Event("error"));assert.equal(image.src,"blob:new");
  setDisplayImage(image,null);assert.equal(image.src,undefined);
});

test("high-resolution directory preview is separate from the byte-for-byte original",async()=>{
  const originalFile=new File(["raw"],"photo.png",{type:"image/png"}),draft={originalFile};
  const preview=await displayPhoto(draft,async(file,side,limit)=>{
    assert.equal(file,originalFile);assert.equal(side,1280);assert.ok(limit<1450000);
    return {mime:"image/webp",data:"preview"};
  });
  assert.equal(preview.data,"preview");assert.equal(await draft.originalFile.text(),"raw");
});
