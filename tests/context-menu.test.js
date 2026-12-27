import {test} from "node:test";
import assert from "node:assert/strict";
import {isEditableContext,handleArchiveContextMenu,installArchiveContextMenu} from "../public/context-menu.js";

test("ordinary archive content suppresses the native context menu, including dynamically rendered photos",()=>{
  for(const target of [null,{closest:()=>null},{nodeType:3,parentElement:{closest:()=>null}}]){
    let prevented=false;
    handleArchiveContextMenu({target,preventDefault(){prevented=true;}});
    assert.equal(prevented,true);
  }
});
test("editable text keeps native editing context menu",()=>{
  const field={closest:()=>field};
  assert.equal(isEditableContext(field),true);
  assert.equal(isEditableContext({nodeType:3,parentElement:field}),true);
  let prevented=false;
  handleArchiveContextMenu({target:field,preventDefault(){prevented=true;}});
  assert.equal(prevented,false);
});
test("context-menu listener is registered at document capture and can be removed",()=>{
  const calls=[];
  const root={addEventListener(...args){calls.push(args)},removeEventListener(...args){calls.push(args)}};
  const cleanup=installArchiveContextMenu(root);
  assert.deepEqual(calls[0],["contextmenu",handleArchiveContextMenu,{capture:true,passive:false}]);
  cleanup();
  assert.deepEqual(calls[1],["contextmenu",handleArchiveContextMenu,true]);
});
