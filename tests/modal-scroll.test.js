import {test} from "node:test";
import assert from "node:assert/strict";
import {createModalScrollRouter,closeDialog,isDialogClosing} from "../public/modal-scroll.js";
function dialog(){return {open:false,scrollTop:0,clientHeight:500,showModal(){this.open=true;},contains(target){return target?.parent===this;}};}
function wheel(target,deltaY=100,extra={}){return {target,deltaY,deltaMode:0,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...extra};}
test("backdrop wheels scroll only the latest modal and restore the lower modal on close",()=>{
  const router=createModalScrollRouter(),a=dialog(),b=dialog(),page={};
  router.open(a);router.wheel(wheel(page));assert.equal(a.scrollTop,100);
  router.open(b);const e=wheel(a);router.wheel(e);assert.equal(e.defaultPrevented,true);assert.equal(b.scrollTop,100);assert.equal(a.scrollTop,100);
  router.wheel(wheel(b,3,{deltaMode:1}));assert.equal(b.scrollTop,148);
  b.open=false;router.wheel(wheel(page,1,{deltaMode:2}));assert.equal(a.scrollTop,600);
  a.open=false;const final=wheel(page);router.wheel(final);assert.equal(final.defaultPrevented,false);
});
test("nested scroll controls and zoom gestures retain their native behavior",()=>{
  const router=createModalScrollRouter(),a=dialog();router.open(a);
  for(const event of [wheel({parent:a}),wheel({},100,{ctrlKey:true}),wheel({},100,{metaKey:true}),wheel({},100,{defaultPrevented:true})]){
    router.wheel(event);assert.equal(a.scrollTop,0);
  }
});
test("photo backdrop wheel invokes pager without scrolling lower profile",()=>{
  const router=createModalScrollRouter(),a=dialog(),photo=dialog();let count=0;
  router.open(a);router.open(photo);
  const e=wheel({});router.wheel(e,{photoDialog:photo,photoWheel:event=>{count++;event.preventDefault();}});
  assert.equal(count,1);assert.equal(a.scrollTop,0);assert.equal(photo.scrollTop,0);assert.equal(e.defaultPrevented,true);
});

function animatedDialog(reduced=false){
  const listeners=new Map(),props=new Map(),timers=new Map();
  let sequence=0,closed=0;
  const win={matchMedia:()=>({matches:reduced}),setTimeout(fn){timers.set(++sequence,fn);return sequence;},clearTimeout(id){timers.delete(id);}};
  const d={open:true,dataset:{},ownerDocument:{defaultView:win},style:{setProperty:(k,v)=>props.set(k,v),removeProperty:k=>props.delete(k)},
    getBoundingClientRect:()=>({left:70,top:120,width:1100,height:910}),addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name),
    close(){closed++;this.open=false;},showModal(){this.open=true;},
    fire(event){listeners.get("transitionend")?.({target:this,propertyName:"opacity",pseudoElement:"",...event});}};
  return {d,props,timers,get closed(){return closed;}};
}
test("fade-out retains the original open layout and geometry until native close",async()=>{
  const f=animatedDialog();let after=0;
  const promise=closeDialog(f.d,()=>after++);
  assert.equal(f.d.open,true);assert.equal(f.closed,0);assert.equal(f.d.dataset.dialogClosing,"true");
  assert.equal(f.props.get("--dialog-close-width"),"1100px");assert.equal(f.props.get("--dialog-close-height"),"910px");
  assert.equal(f.props.get("--dialog-close-left"),"70px");assert.equal(f.props.get("--dialog-close-top"),"120px");
  assert.equal(isDialogClosing(f.d),true);assert.equal(closeDialog(f.d),promise);
  f.d.fire({propertyName:"height"});f.d.fire({pseudoElement:"::backdrop"});assert.equal(f.d.open,true);
  f.d.fire({});assert.equal(await promise,true);assert.equal(f.closed,1);assert.equal(after,1);assert.equal(f.d.open,false);
  assert.equal(f.props.size,0);assert.equal(f.d.dataset.dialogClosing,undefined);assert.equal(f.timers.size,0);
});
test("a reopened modal cancels an older close and reduced motion closes immediately",async()=>{
  const f=animatedDialog(),router=createModalScrollRouter(),promise=closeDialog(f.d);
  router.open(f.d);assert.equal(await promise,false);assert.equal(f.d.open,true);assert.equal(f.closed,0);assert.equal(f.timers.size,0);
  const instant=animatedDialog(true);assert.equal(await closeDialog(instant.d),true);assert.equal(instant.closed,1);
});

test("zoomed dialog freezes its actual logical size before fading out",async()=>{
  const f=animatedDialog();f.d.currentCSSZoom=1.25;
  const promise=closeDialog(f.d);assert.equal(f.props.get("--dialog-close-width"),"880px");assert.equal(f.props.get("--dialog-close-height"),"728px");
  assert.equal(f.props.get("--dialog-close-left"),"56px");assert.equal(f.props.get("--dialog-close-top"),"96px");
  f.d.fire({});assert.equal(await promise,true);
});

test("nested editors restore the reading panes and the player host, including native closes",async()=>{
  const router=createModalScrollRouter(),layers=[];
  router.onActiveChange(d=>layers.push(d?.id||"page"));
  const make=id=>Object.assign(new EventTarget(),dialog(),{id,close(){this.open=false;this.dispatchEvent(new Event("close"));}});
  const reader=make("profile"),editor=make("editor"),crop=make("crop");
  const body={parent:reader,scrollTop:301,scrollLeft:0},pane={parent:reader,scrollTop:842,scrollLeft:23};
  reader.querySelectorAll=()=>[body,pane];
  router.open(reader);router.open(editor);editor.scrollTop=450;
  router.open(crop);editor.scrollTop=0;crop.close();
  assert.equal(editor.scrollTop,450);
  body.scrollTop=pane.scrollTop=pane.scrollLeft=0;
  await closeDialog(editor);
  assert.deepEqual([body.scrollTop,pane.scrollTop,pane.scrollLeft],[301,842,23]);
  reader.close();
  assert.deepEqual(layers,["page","profile","editor","crop","editor","profile","page"]);
});

test("late layout restores a mobile reading position but yields to a new gesture",async()=>{
  const router=createModalScrollRouter(),frames=[];
  const reader=Object.assign(new EventTarget(),dialog(),{ownerDocument:{defaultView:{requestAnimationFrame:fn=>frames.push(fn)}}});
  const editor={...dialog(),close(){this.open=false;}};
  router.open(reader);reader.scrollTop=345;
  router.open(editor);await closeDialog(editor);
  reader.scrollTop=0;frames.shift()();frames.shift()();
  assert.equal(reader.scrollTop,345);
  router.open(editor);await closeDialog(editor);
  reader.dispatchEvent(new Event("touchstart"));reader.scrollTop=68;
  frames.shift()();frames.shift()();
  assert.equal(reader.scrollTop,68);
});

test("a saved record may replace a pane without scrolling detached content or interrupting the player",async()=>{
  const router=createModalScrollRouter(),reader=dialog(),editor={...dialog(),close(){this.open=false;}};
  const pane={parent:reader,scrollTop:300};
  reader.querySelectorAll=()=>[pane];
  router.open(reader);router.open(editor);
  pane.parent=null;pane.scrollTop=0;await closeDialog(editor);
  assert.equal(pane.scrollTop,0);
  const event=wheel({closest:s=>s==="#musicPlayer"});
  router.wheel(event,{photoDialog:reader,photoWheel:()=>assert.fail("player must not page photos")});
  assert.equal(event.defaultPrevented,false);
  assert.equal(reader.scrollTop,0);
});

test("cancelling an editor holds both window origins even if focus or viewport changes before the click",async()=>{
  const router=createModalScrollRouter(),reader=animatedDialog(),editor=animatedDialog();
  reader.d.open=editor.d.open=false;
  editor.d.classList={contains:name=>name==="fixed-editor"};
  const pane={parent:reader.d,scrollTop:420,scrollLeft:7};
  reader.d.querySelectorAll=()=>[pane];
  reader.d.contains=node=>node.parent===reader.d;
  router.open(reader.d);router.open(editor.d);
  assert.equal(reader.props.get("--dialog-close-top"),"120px");
  assert.equal(editor.props.get("--dialog-close-top"),"120px");
  editor.d.getBoundingClientRect=()=>({left:50,top:70,width:1140,height:1010});
  pane.scrollTop=0;
  const closing=closeDialog(editor.d);
  assert.equal(editor.props.get("--dialog-close-top"),"120px");
  assert.equal(editor.props.get("--dialog-close-left"),"70px");
  assert.equal(reader.d.dataset.dialogPinned,"true");
  editor.d.fire({});await closing;
  assert.equal(router.active(),reader.d);
  assert.equal(pane.scrollTop,420);
  assert.equal(reader.props.get("--dialog-close-top"),"120px");
  assert.equal(editor.props.size,0);
  const done=closeDialog(reader.d);reader.d.fire({});await done;
  assert.equal(reader.props.size,0);
});

test("a real screen resize recalculates pinned geometry but a redundant resize does not",async()=>{
  const router=createModalScrollRouter(),editor=animatedDialog(),win=editor.d.ownerDocument.defaultView;
  let resize;
  win.innerWidth=1240;win.innerHeight=1150;
  win.addEventListener=(type,fn)=>{if(type==="resize")resize=fn;};
  editor.d.open=false;editor.d.classList={contains:()=>true};
  router.open(editor.d);
  editor.d.getBoundingClientRect=()=>({left:10,top:32,width:370,height:736});
  resize();assert.equal(editor.props.get("--dialog-close-top"),"120px");
  win.innerWidth=390;win.innerHeight=800;resize();
  assert.equal(editor.props.get("--dialog-close-top"),"32px");
  assert.equal(editor.props.get("--dialog-close-width"),"370px");
  const closing=closeDialog(editor.d);win.innerHeight=920;resize();
  assert.equal(editor.props.get("--dialog-close-top"),"32px");
  editor.d.fire({});await closing;
});
