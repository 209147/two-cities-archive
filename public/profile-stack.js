import {archiveModalScroll} from "./modal-scroll.js?v=20261227-modal-scroll";
// Shared stack for profile dialogs. Editors and photo lightboxes are separate workflows.
export function createProfileStack({limit=2,canClose=()=>true}={}){
  let order=[];
  function active(){
    order=order.filter(dialog=>dialog.open);
    return [...order];
  }
  function open(dialog,render=()=>{}){
    const stack=active();
    if(stack.at(-1)===dialog){
      render();dialog.scrollTop=0;return true;
    }
    const others=stack.filter(item=>item!==dialog);
    const retired=others.slice(0,Math.max(0,others.length-limit+1));
    const closing=[...retired,...(dialog.open?[dialog]:[])];
    if(closing.some(item=>!canClose(item)))return false;
    for(const item of closing)item.close();
    render();
    archiveModalScroll.open(dialog);dialog.scrollTop=0;
    order=[...others.filter(item=>item.open),dialog];
    return true;
  }
  return {active,open};
}
