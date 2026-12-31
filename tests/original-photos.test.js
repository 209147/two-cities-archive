import {test} from "node:test";
import assert from "node:assert/strict";
import {stageOriginalPhoto,showFullPhoto,clearFullPhoto,downloadOriginal,makeOriginalDraft,releaseOriginalDraft,stagePhotoBatch,uploadWithProgress} from "../public/original-photos.js";
test("original file is sent unchanged once and stage is reused on retry",async()=>{
  let count=0;const originalFile=new Blob(["original"],{type:"image/png"}),draft={originalFile};
  const api=async(path,opts)=>{count++;assert.equal(path,"/api/photo-originals/stage");assert.equal(opts.rawBody,originalFile);return {originalStageId:"test-id"};};
  assert.deepEqual(await stageOriginalPhoto(api,draft),{originalStageId:"test-id"});
  assert.deepEqual(await stageOriginalPhoto(api,draft),{originalStageId:"test-id"});assert.equal(count,1);
  assert.deepEqual(await stageOriginalPhoto(api,{}),{});
});
function fakeViewer(){
  const pending=[],sources=[],label={setAttribute(){}};
  const host={dataset:{},style:{removeProperty(){}},setAttribute(){},querySelector:()=>label,insertBefore(){}};
  const image={parentElement:host,style:{},naturalWidth:1600,ownerDocument:{createElement:()=>label},
    set src(v){sources.push(v);this.current=v;},get src(){return this.current;},
    removeAttribute(){this.current=undefined;},
    decode(){return new Promise((resolve,reject)=>pending.push({resolve,reject}));}
  };
  return {image,host,pending,sources,label};
}
test("viewers never paint the preview or a stale photo, loading until the selected original decodes",async()=>{
  const {image,host,pending,sources,label}=fakeViewer();
  const a=showFullPhoto(image,{url:"/preview-a",originalUrl:"/original-a"});
  assert.equal(image.style.visibility,"hidden");assert.equal(host.dataset.photoState,"loading");
  const b=showFullPhoto(image,{url:"/preview-b",originalUrl:"/original-b"});
  pending[0].resolve();assert.equal(await a,false);assert.equal(image.style.visibility,"hidden");
  pending[1].resolve();assert.equal(await b,true);assert.equal(image.style.visibility,"");assert.equal(host.dataset.photoState,"ready");
  assert.deepEqual(sources,["/original-a","/original-b"]);assert.equal(label.hidden,true);
  const c=showFullPhoto(image,{url:"/preview-c",originalUrl:"/original-c"});
  pending[2].reject(Error("network"));assert.equal(await c,false);assert.equal(host.dataset.photoState,"error");assert.equal(image.style.visibility,"hidden");
  const d=showFullPhoto(image,{url:"/legacy"});pending[3].resolve();assert.equal(await d,true);assert.equal(image.src,"/legacy");
  const e=showFullPhoto(image,{url:"/old",originalUrl:"/fresh"});clearFullPhoto(image);pending[4].resolve();assert.equal(await e,false);assert.equal(image.src,undefined);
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
