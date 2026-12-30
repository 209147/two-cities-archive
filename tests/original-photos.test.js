import {test} from "node:test";
import assert from "node:assert/strict";
import {stageOriginalPhoto,upgradeOriginal,downloadOriginal} from "../public/original-photos.js";
test("original file is sent unchanged once and stage is reused on retry",async()=>{
  let count=0;const originalFile=new Blob(["original"],{type:"image/png"}),draft={originalFile};
  const api=async(path,opts)=>{count++;assert.equal(path,"/api/photo-originals/stage");assert.equal(opts.rawBody,originalFile);return {originalStageId:"test-id"};};
  assert.deepEqual(await stageOriginalPhoto(api,draft),{originalStageId:"test-id"});
  assert.deepEqual(await stageOriginalPhoto(api,draft),{originalStageId:"test-id"});assert.equal(count,1);
  assert.deepEqual(await stageOriginalPhoto(api,{}),{});
});
test("a delayed original never replaces a different photo and failed loading leaves the preview",()=>{
  const image={src:"preview"},pending={};let current=true;
  upgradeOriginal(image,"/original",()=>current,()=>{},()=>pending);
  assert.equal(image.src,"preview");current=false;pending.onload();assert.equal(image.src,"preview");
  current=true;pending.onload();assert.equal(image.src,"/original");
});
test("downloads original file format and bytes without canvas conversion",async()=>{
  const blob=new Blob(["original"],{type:"image/jpeg"});let actual,link;
  await downloadOriginal("/download","scene",{fetchPhoto:async()=>new Response(blob,{headers:{"Content-Disposition":"attachment; filename*=UTF-8''scene.jpg"}}),doc:{createElement:()=>link={click(){},remove(){}},body:{append(){}}},urls:{createObjectURL:b=>{actual=b;return "blob:test";},revokeObjectURL(){}},schedule:f=>f()});
  assert.equal(link.download,"scene.jpg");assert.equal(await actual.text(),"original");assert.equal(actual.type,"image/jpeg");
});
