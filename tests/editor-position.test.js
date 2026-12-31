import test from "node:test";
import assert from "node:assert/strict";
import {openEditorAtTop,scrollInlineEditorToTop} from "../public/editor-position.js";

test("each modal editor opens at top even after native autofocus restores a prior position",()=>{
  const focusArgs=[];
  const dialog={
    scrollTop:830,
    classList:{add(){}},
    showModal(){this.scrollTop=460;},
    querySelector(selector){assert.equal(selector,".dialog-header button");return {focus:options=>focusArgs.push(options)};}
  };
  openEditorAtTop(dialog);
  assert.equal(dialog.scrollTop,0);
  dialog.scrollTop=690;
  openEditorAtTop(dialog);
  assert.equal(dialog.scrollTop,0);
  assert.deepEqual(focusArgs,[{preventScroll:true},{preventScroll:true}]);
});

test("inline editor aligns its own start and focuses the header without scrolling first",()=>{
  const calls=[];
  const host={scrollIntoView:options=>calls.push(["scroll",options])};
  const header={focus:options=>calls.push(["focus",options])};
  scrollInlineEditorToTop(host,header);
  assert.equal(header.tabIndex,-1);
  assert.deepEqual(calls,[["focus",{preventScroll:true}],["scroll",{block:"start",behavior:"instant"}]]);
});

test("every record editor restores the list position after closing",()=>{
  const actions=[],listeners=[];
  const previousWindow=globalThis.window;
  globalThis.window={scrollX:12,scrollY:830,scrollTo:options=>actions.push(options)};
  const dialog={open:false,scrollTop:200,
    classList:{add:name=>actions.push(name)},
    showModal(){this.open=true;this.scrollTop=100;},
    querySelector(){return null;},
    addEventListener:(name,fn,options)=>{assert.equal(name,"close");assert.equal(options.once,true);listeners.push(fn);}
  };
  try{
    openEditorAtTop(dialog);
    assert.equal(dialog.scrollTop,0);
    dialog.open=false;listeners.shift()();
    assert.deepEqual(actions,["archive-editor-dialog",{left:12,top:830,behavior:"instant"}]);
    openEditorAtTop(dialog);
    assert.equal(actions.at(-1),"archive-editor-dialog");
    assert.equal(listeners.length,1);
    dialog.open=false;listeners.shift()();
    assert.deepEqual(actions.at(-1),{left:12,top:830,behavior:"instant"});
  }finally{if(previousWindow===undefined)delete globalThis.window;else globalThis.window=previousWindow;}
});

test("an image editor locks its measured session height without growing when a preview or progress appears",()=>{
  const styles=new Map();let height=620;
  const dialog={open:false,scrollTop:0,dataset:{},classList:{add(){},contains:key=>key==="fixed-editor"},
    style:{setProperty:(k,v)=>styles.set(k,v),removeProperty:k=>styles.delete(k)},
    querySelector:selector=>selector==='input[type="file"]'?{}:null,showModal(){this.open=true;},getBoundingClientRect:()=>({height})};
  openEditorAtTop(dialog,{win:null});
  assert.equal(dialog.dataset.stableEditorSize,"true");assert.equal(styles.get("--editor-session-height"),"620px");
  height=910;assert.equal(styles.get("--editor-session-height"),"620px");
  dialog.open=false;openEditorAtTop(dialog,{win:null});assert.equal(styles.get("--editor-session-height"),"910px");
});
