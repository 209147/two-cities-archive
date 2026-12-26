const KINDS=["characters","map","factions","industries","events"];
export function initialArchiveView(url){
  const parsed=new URL(url);
  const tab=parsed.searchParams.get("tab");
  return KINDS.includes(tab)?tab:parsed.hash==="#edit"?"characters":null;
}

export function initArchiveNavigation({activate,mayLeave},doc=document,win=window){
  const $=id=>doc.getElementById(id);
  const welcome=$("welcome"),shell=$("archiveShell"),menu=$("archiveMenu"),toggle=$("archiveMenuToggle");
  const tabs=[...$("archiveTabs").querySelectorAll("[data-tab]")];
  let current=initialArchiveView(win.location.href),busy=false;
  const reduced=()=>win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const top=()=>win.scrollTo({top:0,behavior:"instant"});
  const closeMenu=(focus=false)=>{
    menu.hidden=true;toggle.setAttribute("aria-expanded","false");
    if(focus)toggle.focus();
  };
  const openMenu=()=>{
    menu.hidden=false;toggle.setAttribute("aria-expanded","true");
    (tabs.find(t=>t.getAttribute("aria-selected")==="true")||tabs[0]).focus();
  };
  async function fade(node,enter){
    if(reduced()||!node.animate)return;
    await node.animate(enter?[{opacity:0,transform:"translateY(5px)"},{opacity:1,transform:"translateY(0)"}]:[{opacity:1},{opacity:0}],{duration:enter?320:180,easing:"ease-in-out",fill:enter?"none":"forwards"}).finished.catch(()=>{});
  }
  function resetFade(node){node.getAnimations?.().forEach(a=>a.cancel());}
  async function select(kind){
    if(busy)return;
    if(current===kind){closeMenu(true);return;}
    busy=true;
    const from=current?shell:welcome;
    try{
      closeMenu();
      await fade(from,false);
      if(activate(kind)===false){resetFade(from);toggle.focus();return;}
      current=kind;welcome.hidden=true;shell.hidden=false;resetFade(from);
      top();await fade(shell,true);toggle.focus({preventScroll:true});
    }finally{busy=false;}
  }
  async function home(){
    if(busy||!current||!mayLeave())return;
    busy=true;
    try{
      closeMenu();await fade(shell,false);
      current=null;shell.hidden=true;welcome.hidden=false;resetFade(shell);
      const url=new URL(win.location.href);url.searchParams.delete("tab");win.history.replaceState(null,"",url);
      doc.title="雙城之下｜世界圖鑑";top();await fade(welcome,true);
      welcome.querySelector("button").focus({preventScroll:true});
    }finally{busy=false;}
  }
  if(current){welcome.hidden=true;shell.hidden=false;activate(current,{updateUrl:false,load:false});}
  else{welcome.hidden=false;shell.hidden=true;}
  toggle.addEventListener("click",()=>menu.hidden?openMenu():closeMenu(true));
  $("returnWelcome").addEventListener("click",home);
  welcome.querySelectorAll("[data-enter]").forEach(button=>button.addEventListener("click",()=>select(button.dataset.enter)));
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
  doc.addEventListener("keydown",e=>{if(e.key==="Escape"&&!menu.hidden){e.preventDefault();closeMenu(true);}});
}
