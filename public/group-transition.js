export function createGroupTransition(container,{reduced=()=>globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches}={}){
  let token=0,animation=null;
  function cancel(){token++;animation?.cancel();animation=null;}
  async function run(commit){
    cancel();const id=token;
    if(reduced()||!container.animate){commit();return;}
    animation=container.animate([{opacity:1},{opacity:0}],{duration:130,easing:"ease-in",fill:"forwards"});
    await animation.finished.catch(()=>{});
    if(id!==token)return;
    animation.cancel();commit();
    animation=container.animate([{opacity:0},{opacity:1}],{duration:200,easing:"ease-out"});
    await animation.finished.catch(()=>{});
    if(id===token)animation=null;
  }
  return {run,cancel};
}
