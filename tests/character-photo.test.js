import {test} from "node:test";
import assert from "node:assert/strict";
import {prepareCharacterPhoto} from "../public/character-photo.js";

test("small character JPG, PNG and WebP are read as-is without image decoding or canvas",async t=>{
  t.mock.method(globalThis.URL,"createObjectURL",()=>{throw Error("must not decode");});
  const prev=globalThis.FileReader;
  globalThis.FileReader=class{readAsDataURL(file){this.result="data:"+file.type+";base64,YWJjZA==";this.onload();}};
  try{
    for(const type of ["image/jpeg","image/png","image/webp"]){
      assert.deepEqual(await prepareCharacterPhoto({type,size:1_080_000}),{mime:type,data:"YWJjZA=="});
    }
    await assert.rejects(prepareCharacterPhoto({type:"image/gif",size:20}),/僅支援/);
    await assert.rejects(prepareCharacterPhoto({type:"image/png",size:30_000_001}),/30 MB/);
  }finally{globalThis.FileReader=prev;}
});

test("large photos use onload, keep 1600px limit, and fall back from unsupported WebP to JPEG",async t=>{
  const globals={Image:globalThis.Image,document:globalThis.document};
  t.mock.method(URL,"createObjectURL",()=>"blob:test");
  const revoked=t.mock.method(URL,"revokeObjectURL",()=>{});
  globalThis.Image=class{set src(v){this.naturalWidth=2400;this.naturalHeight=3000;this.onload();}decode(){throw Error("not supported");}};
  const calls=[];
  let mode="jpeg";
  const canvases=[];
  globalThis.document={createElement(){
    const canvas={width:0,height:0,getContext(){return {drawImage(){},fillRect(){}};},
      toDataURL(type){calls.push([type,this.width,this.height]);if(type==="image/webp")return mode==="webp"?"data:image/webp;base64,YWJjZA==":"data:image/png;base64,"+"A".repeat(1_440_004);return "data:image/jpeg;base64,YWJjZA==";}};
    canvases.push(canvas);return canvas;
  }};
  try{
    assert.deepEqual(await prepareCharacterPhoto({type:"image/png",size:2_000_000}),{mime:"image/jpeg",data:"YWJjZA=="});
    assert.deepEqual(calls,[["image/webp",1280,1600],["image/jpeg",1280,1600]]);
    assert.equal(revoked.mock.callCount(),1);
    assert.ok(canvases.every(c=>c.width===0&&c.height===0));
    mode="webp";calls.length=0;
    assert.equal((await prepareCharacterPhoto({type:"image/png",size:2_000_000})).mime,"image/webp");
    assert.deepEqual(calls,[["image/webp",1280,1600]]);
  }finally{Object.assign(globalThis,globals);}
});

test("failed image load reports decoding rather than size and releases the blob URL",async t=>{
  const prev=globalThis.Image;
  t.mock.method(URL,"createObjectURL",()=>"blob:test");
  const revoked=t.mock.method(URL,"revokeObjectURL",()=>{});
  globalThis.Image=class{set src(v){this.onerror();}};
  try{
    await assert.rejects(prepareCharacterPhoto({type:"image/png",size:2_000_000}),/無法讀取此圖片/);
    assert.equal(revoked.mock.callCount(),1);
  }finally{globalThis.Image=prev;}
});
