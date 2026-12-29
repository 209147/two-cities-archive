const KINDS=["map","characters","factions","industries","scenes","events","cg"];
export function initialArchiveView(url,navigationType){
  if(navigationType==="reload")return null;
  const parsed=new URL(url);
  const tab=parsed.searchParams.get("tab");
  return KINDS.includes(tab)?tab:parsed.hash==="#edit"?"characters":null;
}

export function archiveWelcomeReloadUrl(href){
  const url=new URL(href);
  url.searchParams.delete("tab");
  return url;
}

// One action on all screen sizes. Keep the session state until logout succeeds.
export function initAccountAction(button,{onManage,onLogout,onError}){
  let authorized=false;
  function setAuthorized(value){
    authorized=!!value;
    button.textContent=authorized?"登出":"管理";
  }
  button.addEventListener("click",async()=>{
    if(button.disabled)return;
    if(!authorized){onManage();return;}
    button.disabled=true;
    try{
      await onLogout();
      setAuthorized(false);
    }catch(error){onError(error);}
    finally{button.disabled=false;}
  });
  setAuthorized(false);
  return setAuthorized;
}

export function initArchiveNavigation({activate},doc=document,win=window){
  const $=id=>doc.getElementById(id);
  const welcome=$("welcome"),shell=$("archiveShell"),menu=$("archiveMenu"),toggle=$("archiveMenuToggle");
  const tabs=[...$("archiveTabs").querySelectorAll("[data-tab]")],events=$("tabEvents"),cg=$("tabCG");
  const focusSelection=kind=>(kind==="events"?events:kind==="cg"?(cg||toggle):toggle).focus({preventScroll:true});
  const navigationType=win.performance?.getEntriesByType?.("navigation")?.[0]?.type;
  let current=initialArchiveView(win.location.href,navigationType),busy=false;
  if(navigationType==="reload"){
    // Refresh still shows welcome, but a deliberate authenticated editing session stays in edit mode.
    win.history.replaceState(null,"",archiveWelcomeReloadUrl(win.location.href));
  }
  const reduced=()=>win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const top=()=>win.scrollTo({top:0,behavior:"instant"});
  const closeMenu=(focus=false)=>{
    menu.hidden=true;toggle.setAttribute("aria-expanded","false");
    if(focus)toggle.focus({preventScroll:true});
  };
  const openMenu=()=>{
    menu.hidden=false;toggle.setAttribute("aria-expanded","true");
    (tabs.find(t=>t.getAttribute("aria-selected")==="true")||tabs[0]).focus({preventScroll:true});
  };
  async function fade(node,enter){
    if(reduced()||!node.animate)return;
    await node.animate(enter?[{opacity:0},{opacity:1}]:[{opacity:1},{opacity:0}],{duration:enter?320:180,easing:"ease-in-out",fill:enter?"none":"forwards"}).finished.catch(()=>{});
  }
  function resetFade(node){node.getAnimations?.().forEach(a=>a.cancel());}
  async function select(kind){
    if(busy)return;
    if(current===kind){closeMenu();focusSelection(kind);return;}
    busy=true;
    const from=current?shell:welcome;
    try{
      closeMenu();
      await fade(from,false);
      if(activate(kind)===false){resetFade(from);toggle.focus({preventScroll:true});return;}
      current=kind;welcome.hidden=true;shell.hidden=false;
      top();focusSelection(kind);
      resetFade(from);await fade(shell,true);
    }finally{busy=false;}
  }
  if(current){welcome.hidden=true;shell.hidden=false;activate(current,{updateUrl:false,load:false});}
  else{welcome.hidden=false;shell.hidden=true;}
  toggle.addEventListener("click",()=>menu.hidden?openMenu():closeMenu(true));
  welcome.querySelectorAll("[data-enter]").forEach(button=>button.addEventListener("click",()=>select(button.dataset.enter)));
  events.addEventListener("click",()=>select("events"));
  cg?.addEventListener("click",()=>select("cg"));
  tabs.forEach((tab,i)=>{
    // All menu choices remain directly accessible by keyboard.
    tab.addEventListener("click",()=>select(tab.dataset.tab));
    tab.addEventListener("keydown",e=>{
      if(!["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
      e.preventDefault();
      const next=e.key==="Home"?0:e.key==="End"?tabs.length-1:(i+((e.key==="ArrowDown"||e.key==="ArrowRight")?1:-1)+tabs.length)%tabs.length;
      tabs[next].focus();
    });
  });
  doc.addEventListener("pointerdown",e=>{if(!menu.hidden&&!$("archiveNavigation").contains(e.target))closeMenu();});
  return {cancelMenu:()=>{if(menu.hidden)return false;closeMenu(true);return true;}};
}

