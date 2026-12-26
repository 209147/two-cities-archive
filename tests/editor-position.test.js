import test from "node:test";
import assert from "node:assert/strict";
import {openEditorAtTop,scrollInlineEditorToTop} from "../public/editor-position.js";

test("each modal editor opens at top even after native autofocus restores a prior position",()=>{
  const focusArgs=[];
  const dialog={
    scrollTop:830,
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
