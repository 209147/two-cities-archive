import {characterOriginal,setDisplayImage,makeOriginalDraft,releaseOriginalDraft,draftPhotoSource,uploadWithProgress,stagePhotoBatch,showFullPhoto,clearFullPhoto,preloadNearbyPhotos,preloadFullPhoto} from "./original-photos.js?v=20261231-photo-quality";
import {characterAffiliations} from "./character-affiliations.js?v=20261230-affiliations";
import {mountCharacterMultiField,profileFieldPairs,formatCharacterField} from "./character-multi-fields.js?v=20270101-mobile-summary";
import {createMarkdownEditor} from "./markdown-editor.js?v=20261229-live-mention-style";
import {attachPhotoSort} from "./photo-sort.js?v=20261229-photo-drag";
import {mountEditorTextTabs,mountDisplayTextTabs,mountProfileColumns,CHARACTER_TEXT_TABS} from "./editor-tabs.js?v=20270101-modal-125";
import {positionFloatingMenu} from "./floating-menu.js?v=20270101-modal-125";
import {attachSuggestedInput} from "./suggestion-input.js?v=20270101-modal-125";
import {initMusicPlayer} from "./music-player.js?v=20270102-manual-lyrics-overlay";
import {bindTextDraft,draftKey} from "./text-drafts.js?v=20270102-draft-layout";
import {installArchiveContextMenu} from "./context-menu.js?v=20261227-context-lock";
import {installPickerCursor} from "./picker-cursor.js?v=20270102-all-file-pickers";
import {handleArchiveEscape} from "./archive-escape.js?v=20261227-escape-layout";
import {archiveModalScroll,closeDialog,isDialogClosing} from "./modal-scroll.js?v=20270102-drag-position";
import {hasArchiveValue,showArchiveField} from "./archive-display.js?v=20261227-refined-archive";
import {installCardCarousel} from "./card-carousel.js?v=20270102-drag-position";
import {initScrollButtons} from "./back-to-top.js?v=20261230-scroll-fade";
import {openEditorAtTop} from "./editor-position.js?v=20270102-drag-position";
import {wrapPhotoIndex,createWheelPager,installPhotoNavigation,downloadPhoto} from "./photo-viewer.js?v=20270102-drag-position";
import {createProfileStack,captureProfileView,restoreProfileView} from "./profile-stack.js?v=20270102-drag-position";
import {createGroupTransition} from "./group-transition.js?v=20261228-directory-groups";
import {initArchivePages,orderCharactersByDimension,characterDirectoryGroups,characterPersonaPhoto,characterPersonaPhotos,characterPortraitPhotos,isPersonaPhoto,factionEmblemUrl} from "./archive-pages.js?v=20270102-artist-create";
import {initArchiveNavigation,initAccountAction} from "./archive-navigation.js?v=20261230-account-action";
import {compareNames,zoomValue,coverGeometry,parseInline} from "./format.js";
import {decodeMentions,updateRefs,findMentions,encodeMentions,suggestionQuery,findPlainLeaderMentions,leaderSuggestionQuery} from "./mentions.js?v=20261229-leader-name-auto";
(() => {
  "use strict";
  installPickerCursor();
  // Keep real, keyboard-accessible links, but navigate on the surrounding mouse/touch target.
  for(const item of document.querySelectorAll(".welcome-policy-link")){
    const link=item.querySelector("a[href]");if(!link)continue;
    const hit=document.createElement("button");hit.type="button";hit.className="welcome-policy-hit";hit.tabIndex=-1;hit.setAttribute("aria-hidden","true");
    hit.addEventListener("click",event=>{event.preventDefault();if(event.ctrlKey||event.metaKey)window.open(link.href,"_blank","noopener,noreferrer");else location.assign(link.href);});
    item.classList.add("preview-disabled");item.append(hit);
  }
  // Suppress native hover tooltips, including those created by later dialogs.
  // Visible text, accessible names and the document title remain unchanged.
  const removeHoverTitles=root=>{
    if(root.nodeType!==1)return;
    if(root.hasAttribute("title"))root.removeAttribute("title");
    for(const element of root.querySelectorAll("[title]"))element.removeAttribute("title");
  };
  // Keep the archive's own suggestion menus; only disable browser form history.
  // The login's current-password field must remain available to password managers.
  const historyFields='form:not(#loginForm),textarea,input:not([type]),input:is([type="text"],[type="search"],[type="email"],[type="tel"],[type="url"],[type="number"])';
  function disableFormHistory(root){
    if(root.nodeType!==1)return;
    if(root.matches(historyFields)&&!root.closest("#loginForm"))root.setAttribute("autocomplete","off");
    for(const field of root.querySelectorAll(historyFields)){
      if(!field.closest("#loginForm"))field.setAttribute("autocomplete","off");
    }
  }
  removeHoverTitles(document.documentElement);
  disableFormHistory(document.documentElement);
  new MutationObserver(records=>{
    for(const record of records){
      if(record.type==="attributes"){
        if(record.target.hasAttribute("title"))record.target.removeAttribute("title");
      }else for(const node of record.addedNodes){removeHoverTitles(node);disableFormHistory(node);}
    }
  }).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["title"]});
  installArchiveContextMenu();
  const $ = id => document.getElementById(id);
  const MAX_PHOTOS = 16;
  const characterTransition=createGroupTransition($("characters"));
  let characterGrouping="all",lastCharacterQuery="";
  const collapsedCharacterGroups=new Set(),searchCollapsedCharacterGroups=new Set();
  const MAX_GIF_BYTES = 102_400, MAX_GIFS = 2;
  const fields = ["name","role","alias","city","family","faction","age","persona","bio","appearance","personality","relations"];
  const labels = {city:"城市",family:"家族",faction:"勢力",age:"年齡",persona:"人素",bio:"人物經歷",appearance:"人物外貌",personality:"人物個性",relations:"人物關係"};
  const profileStack=createProfileStack({canClose:dialog=>archivePages.mayClose(dialog.id)&&(!dialog.querySelector(".order-panel")||confirm("尚有未儲存的成員排序，確定離開？"))});
  const state = {characters:[], authorized:false, editing:null, photos:[], gifs:[], loading:true, uploading:false, saving:false, lightbox:[], lightboxIndex:0,frameDraft:null,frameDrag:null,editBaseline:null};
  function el(tag, className, text){
    const node=document.createElement(tag);
    if(className)node.className=className;
    if(text!==undefined)node.textContent=text;
    return node;
  }
  function button(text,cls,click){
    const b=el("button",cls,text);b.type="button";b.addEventListener("click",click);return b;
  }
  let noticeTimer=0,noticeFade=0;
  function status(text="",error=false){
    const n=$("notice");clearTimeout(noticeTimer);clearTimeout(noticeFade);
    n.classList.remove("notice-leaving");n.textContent=text;n.hidden=!text;n.classList.toggle("error",error);
    const success=!!text&&!error&&/已(?:儲存|刪除|更新|新增|移除|完成)/.test(text);
    n.classList.toggle("notice-toast",success);
    if(success){
      noticeTimer=setTimeout(()=>{n.classList.add("notice-leaving");noticeFade=setTimeout(()=>{n.hidden=true;n.classList.remove("notice-leaving","notice-toast");},240);},3000);
    }
  }
  function formStatus(text="",error=false){
    const n=$("editStatus");n.textContent=text;n.classList.toggle("error",error);
  }
  function safePhotoUrl(url){
    if(typeof url!=="string")return "";
    if(/^\/api\/photos\/[0-9a-f-]{36}$/i.test(url))return new URL(url,location.origin).href;
    return "";
  }
  async function api(path,options={}){
    const method=options.method||"GET";
    const headers={"Accept":"application/json"};
    if(method!=="GET"){headers["X-Archive-Client"]="1";if(options.rawBody)headers["Content-Type"]=options.rawBody.type;else if(options.body)headers["Content-Type"]="application/json";}
    if(options.rawBody&&options.onProgress)return uploadWithProgress(path,{method,headers,body:options.rawBody,onProgress:options.onProgress});
    const response=await fetch(path,{method,headers,credentials:"same-origin",cache:"no-store",body:options.rawBody??(options.body?JSON.stringify(options.body):undefined)});
    let data;
    try{data=await response.json();}catch{throw new Error("無法連接資料庫，請確認網站已完成部署。");}
    if(!response.ok){const e=new Error(data.error||"操作失敗。");e.status=response.status;throw e;}
    return data;
  }
  function mode(){return location.hash==="#edit";}
  const setAccountAuthorized=initAccountAction($("accountAction"),{
    onManage:()=>{
      if(mode()){if($("gate").open)$("password").focus({preventScroll:true});else void syncMode();}
      else location.hash="#edit";
    },
    onLogout:async()=>{
      await api("/api/logout",{method:"POST"});
      state.authorized=false;
      if(mode())location.hash="";
      else await syncMode();
    },
    onError:error=>status(error.message,true)
  });
  const loginDialog=$("gate");
  function loginStatus(message=""){
    const node=$("loginStatus");node.textContent=message;node.hidden=!message;
  }
  function dismissLogin(){
    if($("loginForm").querySelector('button[type="submit"]').disabled)return;
    if(mode())location.hash="";
    void closeDialog(loginDialog);
  }
  loginDialog.addEventListener("close",()=>{if(!loginDialog.open){$("password").value="";loginStatus();}});
  let sessionRequest=0;
  async function syncMode(){
    const request=++sessionRequest;
    status();
    let sessionError="";
    if(mode()){
      try{
        const result=await api("/api/session");
        if(request!==sessionRequest)return;
        state.authorized=result.authorized===true;
      }catch(e){
        if(request!==sessionRequest)return;
        state.authorized=false;
        if(mode())sessionError=e.message;
      }
    }else state.authorized=false;
    const needsLogin=mode()&&!state.authorized;
    const wasEditing=!$("adminbar").hidden;
    $("adminbar").hidden=!(mode()&&state.authorized);
    music.syncMode();setAccountAuthorized(mode()&&state.authorized);
    if(!needsLogin||wasEditing){render();archivePages.render();}
    if(needsLogin){
      if(!loginDialog.open||isDialogClosing(loginDialog)){loginStatus(sessionError);archiveModalScroll.open(loginDialog);}
      else if(sessionError)loginStatus(sessionError);
    }else if(loginDialog.open)void closeDialog(loginDialog);
  }
  let welcomeTimeout;
  function welcomeFailed(){
    if($("welcomeLoading").hidden||$("welcome").hidden)return;
    clearTimeout(welcomeTimeout);
    $("welcomeMessage").textContent="圖鑑尚未載入完成，請再試一次。";
    $("welcomeRetry").hidden=false;
  }
  function updateStats(){
    const buttons=$("welcome").querySelectorAll(".compass-links [data-enter]");
    let ready=buttons.length===7;
    for(const button of buttons){
      const n=button.querySelector(".compass-count");
      const kind=button.dataset.enter;
      const value=kind==="characters"?(state.loading?null:state.characters.length):archivePages.count(kind);
      const valid=Number.isSafeInteger(value)&&value>=0;
      if(!valid)ready=false;
      const text=valid?String(value):"";
      if(n.textContent!==text)n.textContent=text;
    }
    if(ready&&!$("welcomeLoading").hidden){
      clearTimeout(welcomeTimeout);
      $("welcomeLoading").hidden=true;
      $("welcomeContent").hidden=false;
    }
  }
  const frameValue=value=>typeof value==="number"&&Number.isFinite(value)?Math.min(100,Math.max(0,value)):50;
  function applyFrame(img,photo){
    const pos=frameValue(photo?.frameX)+"% "+frameValue(photo?.frameY)+"%";
    img.style.objectPosition=pos;img.style.transformOrigin=pos;img.style.transform="scale("+(zoomValue(photo?.frameZoom)/100)+")";
  }
  function photoSource(p){return p?.previewUrl|| (p?.data?draftPhotoSource(p):safePhotoUrl(p?.url));}
  function groupTitle(name,count,collapse){
    const title=el(collapse?"button":"div","group-title"+(collapse?" industry-group-heading character-group-heading":"")),label=el("span","",name);
    label.append(document.createTextNode(" "),el("small","",count+" 位人物"));title.append(label);
    if(collapse){
      title.type="button";title.id=collapse.id+"-toggle";
      title.setAttribute("aria-expanded",String(!collapse.closed));title.setAttribute("aria-controls",collapse.id);
      title.addEventListener("click",collapse.toggle);
    }
    return title;
  }
  function portrait(c,photos){
    const wrap=el("div","portrait");
    const url=safePhotoUrl(photos?.[0]?.url);
    if(url){
      const img=el("img");img.loading="lazy";img.decoding="async";img.alt=c.name;img.src=url;applyFrame(img,photos[0]);img.addEventListener("error",()=>{img.remove();wrap.prepend(placeholder());});wrap.append(img);
    }else wrap.append(placeholder());
    if(photos?.length>1)wrap.append(el("span","photo-number",photos.length+" 張照片"));
    return wrap;
  }
  function placeholder(){const p=el("div","placeholder");p.append(el("span","person-icon"),el("span","","尚未設定照片"));return p;}
  function card(c,{reorder=false,persona=false}={}){
    const b=el("button","card");b.type="button";b.setAttribute("aria-label","查看 "+c.name);
    const ordinary=persona?[]:characterPortraitPhotos(c);
    const picture=persona?el("div","portrait persona-portrait"):portrait(c,ordinary);
    const personaPhotos=persona?characterPersonaPhotos(c):[];
    if(persona){
      const photo=personaPhotos[0],url=safePhotoUrl(photo?.url);
      if(url){const img=el("img");img.loading="lazy";img.alt=c.name+" 人素 1";img.src=url;picture.append(img);}
      if(!reorder&&url){
        const photos=personaPhotos.map(p=>({...p,url:safePhotoUrl(p.url)})).filter(p=>p.url);
        installCardCarousel(b,picture,photos,{prepareImage:()=>{}});
      }
      if(personaPhotos.length>1)picture.append(el("span","photo-number",personaPhotos.length+" 張人素"));
    }
    b.append(picture);
    if(!persona&&!reorder&&safePhotoUrl(ordinary[0]?.url)){
      const photos=ordinary.map(p=>({...p,url:safePhotoUrl(p.url)})).filter(p=>p.url);
      installCardCarousel(b,picture,photos,{prepareImage:applyFrame,excludeGif:true});
    }
    const info=el("div","card-info");
    if(persona){
      b.classList.add("persona-card");
      const personaName=decodeMentions(c.persona||"",mentionTargets()).text.trim();
      info.append(el("h3","card-name",personaName||"未設定人素名"),el("p","persona-character-name",c.name));
    }else info.append(el("h3","card-name",c.name));
    b.append(info);
    if(!reorder)b.addEventListener("click",()=>persona?openLightbox(personaPhotos,0):showDetail(c));return b;
  }
  let characterOrderDraft=null;
  function closeCharacterOrder(){
    characterOrderDraft?.remove();characterOrderDraft=null;$("characters").hidden=false;
  }
  function canOrderCharacters(){
    return mode()&&state.authorized&&characterGrouping!=="persona"&&state.characters.length>0&&!characterOrderDraft;
  }
  function openCharacterOrder(){
    if(!canOrderCharacters())return;
    characterTransition.cancel();
    $("search").value="";syncSearchIndicator();setSearchOpen(false);
    const dimension=characterGrouping,items=orderCharactersByDimension(state.characters,dimension);
    if(!items.length)return;
    const groups=["faction","family","city"].includes(dimension)?characterDirectoryGroups(state.characters,dimension,archivePages.characterGroupOrder()):null;
    characterOrderDraft=archivePages.orderPanel("調整人物名錄順序",items,async ids=>{
      await api("/api/characters/order",{method:"POST",body:{ids,dimension}});closeCharacterOrder();await refresh();status("人物名錄順序已儲存。");
    },()=>{closeCharacterOrder();render();$("characterOrderButton").focus({preventScroll:true});},{groups,sharedGroups:["city","faction"].includes(dimension),viewLabel:{all:"全部人物",faction:"勢力",family:"家族",city:"城市"}[dimension]});
    $("characters").before(characterOrderDraft);render();characterOrderDraft.focus({preventScroll:true});
  }
  function render(){
    if(state.loading)return;
    const allowed=mode()&&state.authorized;
    if(!allowed&&characterOrderDraft)closeCharacterOrder();
    const available=characterGrouping==="persona"?state.characters.filter(characterPersonaPhoto):state.characters;
    $("characterOrderButton").hidden=!canOrderCharacters();
    $("characters").hidden=!!characterOrderDraft;
    $("characterGrouping").hidden=!!characterOrderDraft;
    for(const button of $("characterGrouping").querySelectorAll("[data-character-group]"))button.setAttribute("aria-pressed",String(button.dataset.characterGroup===characterGrouping));
    if(characterOrderDraft){$("resultCount").textContent="共 "+available.length+" 位人物";return;}
    const query=$("search").value.trim().toLowerCase();
    // No text decoding or relationship lookup is needed for an unfiltered directory.
    const terms=query?query.split(/\s+/):[],targets=query?mentionTargets():[];
    const filtered=terms.length?available.filter(c=>{
      const haystack=fields.map(f=>decodeMentions(c[f]||"",targets).text).join(" ").toLowerCase();
      return terms.every(term=>haystack.includes(term));
    }):available;
    if(lastCharacterQuery!==query){searchCollapsedCharacterGroups.clear();lastCharacterQuery=query;}
    const groups=characterDirectoryGroups(filtered,characterGrouping,archivePages.characterGroupOrder());
    $("resultCount").textContent="共 "+filtered.length+" 位人物"+(characterGrouping==="persona"?" · "+filtered.reduce((sum,c)=>sum+characterPersonaPhotos(c).length,0)+" 張人素":"");
    const root=$("characters");root.replaceChildren();
    if(!filtered.length){
      const panel=el("section","group-panel");panel.append(groupTitle(characterGrouping==="persona"?"人素":"全部人物",0),el("div","empty",characterGrouping==="persona"&&!available.length?"目前尚無人物上傳人素照片。":state.characters.length?"沒有符合目前篩選條件的人物。":mode()&&state.authorized?"尚無人物檔案，點擊「新增人物」開始建立。":"目前尚無人物檔案。"));root.append(panel);return;
    }
    for(const [index,group] of groups.entries()){
      const panel=el("section","group-panel"),grid=el("div","cards");
      const key=JSON.stringify([characterGrouping,group.key]),saved=query?searchCollapsedCharacterGroups:collapsedCharacterGroups;
      const id="character-group-"+index,grouped=!["all","persona"].includes(characterGrouping),closed=grouped&&saved.has(key);
      panel.append(groupTitle(group.name,group.entries.length,grouped?{id,closed,toggle:()=>{
        if(closed)saved.delete(key);else saved.add(key);
        render();$(id+"-toggle")?.focus({preventScroll:true});
      }}:null));
      if(grouped){grid.id=id;grid.hidden=closed;}
      if(!closed)for(const person of group.entries){
        grid.append(card(person,{persona:characterGrouping==="persona"}));
      }
      panel.append(grid);root.append(panel);
    }
  }
  async function refresh(dataPromise=api("/api/characters")){
    const data=await dataPromise;
    state.characters=Array.isArray(data.characters)?data.characters:[];state.loading=false;updateStats();render();archivePages.render();archivePages.refreshMembers();
  }
  const mentionTargets=()=>archivePages.targets();
  const mentionLabel=kind=>({character:"人物",faction:"勢力",industry:"產業",event:"事件"})[kind||"character"];
  const mentionEditors=new WeakMap();let mentionMenuId=0;
  function appendRich(root,nodes){
    for(const node of nodes){
      if(node.type==="text"){root.append(document.createTextNode(node.text));continue;}
      if(node.type==="mention"){
        const target=mentionTargets().find(c=>c.id===node.ref.id&&(c.kind||"character")===(node.ref.kind||"character"));
        if(target){const link=button(target.name,"character-mention",()=>{
          if(!target.kind||target.kind==="character"){const person=state.characters.find(c=>c.id===target.id);if(person)showDetail(person);}
          else archivePages.openTarget(target);
        });link.setAttribute("aria-label","查看"+mentionLabel(target.kind)+" "+target.name);root.append(link);}
        else root.append(document.createTextNode(node.text));
        continue;
      }
      const tag=node.type==="strong-em"?"strong":node.type;
      const child=el(tag);
      if(node.type==="strong-em"){const em=el("em");appendRich(em,node.children);child.append(em);}
      else appendRich(child,node.children);
      root.append(child);
    }
  }
  function richText(value){
    const root=el("div","rich-text"),decoded=decodeMentions(value,mentionTargets());
    const refs=findMentions(decoded.text,mentionTargets(),decoded.refs);
    let offset=0;
    for(const line of decoded.text.split("\n")){
      const match=line.match(/^(#{1,3}|-#|>|-) +/);
      const type=match?.[1],prefix=match?.[0].length||0;
      const tag=type==="#"?"h3":type==="##"?"h4":type==="###"?"h5":type===">"?"blockquote":"div";
      const row=el(tag,"rich-line"+(type==="-#"?" rich-subtext":type==="-"?" rich-list":""));
      if(type==="-")row.append(document.createTextNode("• "));
      appendRich(row,parseInline(line.slice(prefix),refs,offset+prefix));
      if(!line)row.append(el("br"));
      root.append(row);offset+=line.length+1;
    }
    return root;
  }
  function closeMentionMenu(editor){editor.menu.hidden=true;editor.active=-1;editor.options=[];editor.control.setAttribute("aria-expanded","false");editor.control.removeAttribute("aria-activedescendant");}
  function selectMention(editor,character){
    const field=editor.field,q=editor.query;if(!q)return;
    const text=field.value,insert="#"+character.name;
    // Replace the query, preserving the surrounding text and its linked IDs.
    const next=text.slice(0,q.start)+insert+text.slice(q.end);
    if(field.maxLength>0&&next.length>field.maxLength)return;
    editor.refs=updateRefs(editor.text,next,editor.refs).filter(r=>r.end<=q.start||r.start>=q.start+insert.length);
    editor.refs.push({start:q.start,end:q.start+insert.length,id:character.id,name:character.name,...(character.kind?{kind:character.kind}:{})});
    editor.text=next;field.value=next;closeMentionMenu(editor);
    if(editor.markdown)editor.markdown.setRaw(next,q.start+insert.length);
    else{field.focus();field.setSelectionRange(q.start+insert.length,q.start+insert.length);}
    field.dispatchEvent(new Event("input",{bubbles:true}));
  }
  function highlightMention(editor,index){
    const count=editor.options.length;if(!count)return;
    editor.active=(index+count)%count;
    [...editor.menu.children].forEach((node,i)=>node.setAttribute("aria-selected",String(i===editor.active)));
    const selected=editor.menu.children[editor.active];
    if(selected){editor.control.setAttribute("aria-activedescendant",selected.id);selected.scrollIntoView({block:"nearest"});}
  }
  function showMentionMenu(editor){
    const field=editor.field,control=editor.control,selection=editor.markdown?.selection()||{start:field.selectionStart,end:field.selectionEnd};
    if(document.activeElement!==control||editor.composing||selection.start!==selection.end){closeMentionMenu(editor);return;}
    const leader=field.name==="leader",targets=leader?state.characters:mentionTargets();
    const q=suggestionQuery(field.value,selection.start)||(leader?leaderSuggestionQuery(field.value,selection.start):null);
    if(!q||editor.refs.some(r=>q.start===r.start&&q.end===r.end)||q.plain&&findPlainLeaderMentions(field.value,targets).some(r=>r.start===q.start&&r.end===q.end)){closeMentionMenu(editor);return;}
    const query=q.query.toLocaleLowerCase();
    const options=targets.filter(c=>c.name?.toLocaleLowerCase().includes(query)).sort((a,b)=>Number(!a.name.toLocaleLowerCase().startsWith(query))-Number(!b.name.toLocaleLowerCase().startsWith(query))||compareNames(a.name,b.name)).slice(0,12);
    if(!options.length){closeMentionMenu(editor);return;}
    editor.query=q;editor.options=options;editor.active=0;editor.menu.replaceChildren();
    options.forEach((c,i)=>{
      const b=button("","mention-option",()=>selectMention(editor,c));
      b.id=editor.menu.id+"-"+i;b.setAttribute("role","option");b.setAttribute("aria-selected",String(i===0));b.tabIndex=-1;
      const emblem=c.kind==="faction",avatar=el("span","mention-avatar"),url=emblem?factionEmblemUrl(c):safePhotoUrl(characterPortraitPhotos(c)[0]?.url);
      if(url){const img=el("img");img.src=url;img.alt="";if(emblem)avatar.classList.add("mention-emblem");img.addEventListener("error",()=>{img.remove();avatar.classList.remove("mention-emblem");avatar.textContent=c.name.slice(0,1);},{once:true});avatar.append(img);}
      else avatar.textContent=c.name.slice(0,1);
      b.append(avatar,el("span","mention-name",c.name));
      b.append(el("span","mention-role",mentionLabel(c.kind)+(c.role?" · "+formatCharacterField("role",c.role):"")));
      b.addEventListener("pointerdown",e=>e.preventDefault());
      editor.menu.append(b);
    });
    editor.menu.hidden=false;positionFloatingMenu(editor.menu,control,250);control.setAttribute("aria-expanded","true");
    control.setAttribute("aria-activedescendant",editor.menu.children[0].id);
  }
  function initMentionEditor(field){
    if(!field||mentionEditors.has(field))return;
    const menu=el("div","mention-menu");menu.id="mentions-"+field.name+"-"+(++mentionMenuId);menu.hidden=true;menu.setAttribute("role","listbox");menu.setAttribute("aria-label","搜尋人物、勢力、產業、事件");
    let markdown=null;
    if(field.tagName==="TEXTAREA"&&!field.closest(".suggestion-input"))try{markdown=createMarkdownEditor(field,{getMentions:raw=>{const leader=field.name==="leader";if(!leader&&!raw.includes("#"))return [];const current=mentionEditors.get(field),refs=current?updateRefs(current.text,raw,current.refs):[],targets=leader?state.characters:mentionTargets();const linked=findMentions(raw,targets,refs);if(!leader)return linked;return [...linked,...findPlainLeaderMentions(raw,targets).filter(r=>!linked.some(x=>x.start<r.end&&r.start<x.end))].sort((x,y)=>x.start-y.start);}});}catch(err){field.hidden=false;if(field.nextElementSibling?.classList.contains("markdown-editor"))field.nextElementSibling.remove();console.warn("Markdown editor fallback",err);}
    const control=markdown?.view||field;
    const anchor=field.closest(".suggestion-input")||control;anchor.parentElement.classList.add("mention-anchor");anchor.after(menu);control.setAttribute("aria-controls",menu.id);control.setAttribute("aria-expanded","false");control.setAttribute("aria-autocomplete","list");
    const editor={field,control,markdown,menu,text:field.value,refs:[],options:[],active:-1,composing:false};mentionEditors.set(field,editor);
    const changed=()=>{editor.refs=updateRefs(editor.text,field.value,editor.refs);editor.text=field.value;showMentionMenu(editor);};
    field.addEventListener("input",changed);
    control.addEventListener("compositionstart",()=>{editor.composing=true;closeMentionMenu(editor);});
    control.addEventListener("compositionend",()=>{editor.composing=false;changed();});
    control.addEventListener("click",()=>showMentionMenu(editor));
    control.addEventListener("blur",()=>closeMentionMenu(editor));
    control.addEventListener("keydown",e=>{
      if(editor.composing||e.isComposing||editor.menu.hidden)return;
      if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();highlightMention(editor,editor.active+(e.key==="ArrowDown"?1:-1));}
      else if(e.key==="Enter"||e.key==="Tab"){e.preventDefault();selectMention(editor,editor.options[editor.active]);}
      else if(e.key==="Escape"){e.preventDefault();e.stopPropagation();closeMentionMenu(editor);}
    });
  }
  function setMentionValue(field,value){
    const editor=mentionEditors.get(field);
    if(!editor){field.value=value;field.dispatchEvent(new Event("archive-value-change"));return;}
    const decoded=decodeMentions(value,mentionTargets());editor.text=decoded.text;editor.refs=decoded.refs;field.value=decoded.text;closeMentionMenu(editor);field.dispatchEvent(new Event("archive-value-change"));
  }
  function getMentionValue(field){
    const editor=mentionEditors.get(field),text=field.value;
    if(!editor)return text.trim();
    const refs=updateRefs(editor.text,text,editor.refs);
    return encodeMentions(text,mentionTargets(),refs).trim();
  }
  function showDetail(c){
    const dialog=$("detailDialog");
    profileStack.open(dialog,savedScroll=>renderCharacterDetail(state.characters.find(item=>item.id===c.id)||c,dialog,savedScroll),{key:"character:"+c.id,label:c.name,capture:()=>dialog.querySelector(".person-event-list")?.scrollTop||0});
  }
  function renderCharacterDetail(c,dialog,savedEventScroll=0){
    dialog.dataset.profileId=c.id;
    const root=dialog.querySelector(".dialog-body"),footer=dialog.querySelector(".profile-action-footer");root.replaceChildren();footer.replaceChildren();footer.hidden=true;
    const layout=mountProfileColumns(root);
    const top=el("div","detail-top"),info=el("div");
    const photos=characterPortraitPhotos(c);
    const first=safePhotoUrl(photos[0]?.url);
    if(first){
      const b=button("","detail-image-button",()=>openLightbox(photos,0)),img=el("img","detail-image");img.alt=c.name;setDisplayImage(img,first,characterOriginal(photos[0]));applyFrame(img,photos[0]);b.append(img);top.append(b);
    }else top.append(portrait(c,photos));
    const editable=mode()&&state.authorized;
    const title=el("h3","detail-name",c.name);
    const age=String(c.age??"").trim().replace(/^[（(]\s*|\s*[）)]$/gu,"").replace(/^(\d+)\s*[歲岁]$/u,"$1");
    if(hasArchiveValue(age))title.append(el("span","detail-name-extra","（"+age+"）"));
    info.append(title);
    const aliases=profileFieldPairs("alias",c.alias);
    if(aliases.length){
      const alias=el("p","detail-alias");
      for(const pair of aliases)alias.append(el("span","detail-alias-pair",pair));
      info.append(alias);
    }
    if(showArchiveField(c.role,editable)){
      const role=el("p","detail-role"),pairs=profileFieldPairs("role",c.role);
      for(const pair of pairs.length?pairs:["身分未設定"])role.append(el("span","detail-role-pair",pair));
      info.append(role);
    }
    const meta=el("div","detail-meta");
    for(const f of ["city","family","faction"]){
      if(!showArchiveField(c[f],editable))continue;
      const d=el("div","detail-field detail-"+f),isList=f==="city"||f==="faction";
      const value=el("span",isList?"detail-affiliation-list":"",isList?"":c[f]||"未設定");
      d.append(el("small","",labels[f]),value);meta.append(d);
      if(isList||f==="family"&&c[f]){
        const names=isList?characterAffiliations(c[f]):[c[f]];
        value.replaceChildren();
        for(const [index,name] of (names.length?names:["未設定"]).entries()){
          if(index)value.append(document.createTextNode("｜"));
          const item=el("span","",name);value.append(item);
          if(f==="city"||!names.length)continue;
          archivePages.lookupFaction(name).then(record=>{
            if(!record||!item.isConnected)return;
            const link=button(name,"character-mention",()=>archivePages.openFaction(record));
            link.setAttribute("aria-label","查看勢力 "+record.name);item.replaceWith(link);
          });
        }
      }
    }
    if(meta.childElementCount)layout.meta.append(meta);
    if(editable){footer.append(button("編輯人物","button button-gold",()=>openEditor(c)));footer.hidden=false;}
    top.append(info);layout.identity.append(top);
    const eventBlock=el("section","section-block detail-events"),events=el("div","person-event-list");
    events.tabIndex=0;events.setAttribute("role","region");events.setAttribute("aria-label","涉及事件清單");
    eventBlock.append(el("h3","","涉及事件"),events);layout.meta.append(eventBlock);
    events.append(el("p","record-meta","正在載入事件…"));
    archivePages.relatedEvents(c).then(records=>{
      if(!events.isConnected)return;events.replaceChildren();
      if(!records.length){if(editable)events.append(el("p","record-meta","尚無已收錄事件。"));else eventBlock.remove();return;}
      for(const record of records){
        const link=button("","person-event-link",()=>archivePages.showEntry("events",record));
        link.append(el("span","",record.title),el("small","",record.time||""));events.append(link);
      }
      if(savedEventScroll)events.scrollTop=savedEventScroll;
    }).catch(()=>{if(events.isConnected)events.replaceChildren(el("p","record-meta","事件暫時無法載入。"));});
    // Only the chapter scrolls. The photo strip stays available on every tab.
    const main=el("div","character-profile-main");
    layout.content.replaceWith(main);main.append(layout.content);
    mountDisplayTextTabs(root,CHARACTER_TEXT_TABS,c,richText,layout);
    if(photos?.length){
      const block=el("section","section-block character-photo-strip"),gallery=el("div","gallery");
      block.append(el("h3","","人物照片 · "+photos.length+" 張"),gallery);
      photos.forEach((p,i)=>{const url=safePhotoUrl(p.url);if(!url)return;const b=button("","",()=>openLightbox(photos,i)),img=el("img");img.alt=c.name+" 照片 "+(i+1);img.src=url;img.loading="lazy";applyFrame(img,p);b.append(img);gallery.append(b);b.addEventListener("pointerenter",()=>preloadFullPhoto(p));});main.append(block);
    }


  }
  const photoWheel=createWheelPager(stepLightbox);
  const photoNav=installPhotoNavigation($("lightboxImage"),stepLightbox);
  const lightboxDownload=$("lightboxDownload");
  let visiblePhotoUrl="";
  lightboxDownload.addEventListener("click",()=>{if(visiblePhotoUrl)downloadPhoto(visiblePhotoUrl+"/download");});
  const lightboxViewer=$("lightbox"),lightboxImmersive=$("lightboxImmersive"),lightboxRail=$("lightboxThumbnails");
  function setLightboxImmersive(enabled){
    lightboxViewer.classList.toggle("lightbox-immersive",enabled);
    lightboxImmersive.setAttribute("aria-pressed",String(enabled));
    lightboxImmersive.setAttribute("aria-label",enabled?"顯示縮圖":"沉浸式瀏覽");
    if(!enabled)selectLightboxThumbnail();
  }
  lightboxImmersive.addEventListener("click",()=>setLightboxImmersive(!lightboxViewer.classList.contains("lightbox-immersive")));
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>{if(lightboxViewer.open)selectLightboxThumbnail();}).observe(lightboxRail);
  lightboxRail.addEventListener("wheel",event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
    if(lightboxRail.scrollWidth>lightboxRail.clientWidth&&lightboxRail.scrollHeight<=lightboxRail.clientHeight){lightboxRail.scrollLeft+=event.deltaY;event.preventDefault();}
  },{passive:false});
  function mountLightboxThumbnails(){
    const strip=$("lightboxThumbnails");strip.replaceChildren();strip.hidden=state.lightbox.length<2;lightboxImmersive.disabled=strip.hidden;setLightboxImmersive(false);
    if(strip.hidden)return;
    state.lightbox.forEach((photo,i)=>{
      const thumb=button("","scene-thumbnail lightbox-thumbnail",()=>{state.lightboxIndex=i;updateLightbox();});
      thumb.setAttribute("aria-label","查看第 "+(i+1)+" 張照片");
      const img=el("img");img.src=safePhotoUrl(photo.url);img.alt="";img.loading="lazy";img.draggable=false;
      if(isPersonaPhoto(photo))thumb.classList.add("gif-thumbnail");
      thumb.addEventListener("pointerenter",()=>preloadFullPhoto(photo));thumb.append(img);strip.append(thumb);
    });
  }
  function openLightbox(photos,i){
    if(!photos.length)return;
    visiblePhotoUrl="";lightboxDownload.disabled=true;
    clearFullPhoto($("lightboxImage"));state.lightbox=photos;state.lightboxIndex=i;photoWheel.reset();photoNav.reset();
    mountLightboxThumbnails();updateLightbox();archiveModalScroll.open($("lightbox"));$("lightbox").scrollTop=0;selectLightboxThumbnail();
  }
  function stepLightbox(step){if(state.lightbox.length<2)return;state.lightboxIndex=wrapPhotoIndex(state.lightboxIndex,step,state.lightbox.length);updateLightbox();}
  function selectLightboxThumbnail(){
    const strip=$("lightboxThumbnails");
    [...strip.children].forEach((thumb,i)=>thumb.setAttribute("aria-pressed",String(i===state.lightboxIndex)));
    const active=strip.children[state.lightboxIndex];if(!active||!strip.clientWidth)return;
    const bounds=strip.getBoundingClientRect(),rect=active.getBoundingClientRect(),z=strip.currentCSSZoom||1;
    if(rect.left<bounds.left)strip.scrollLeft+=(rect.left-bounds.left)/z-3;
    else if(rect.right>bounds.right)strip.scrollLeft+=(rect.right-bounds.right)/z+3;
    if(rect.top<bounds.top)strip.scrollTop+=(rect.top-bounds.top)/z-3;
    else if(rect.bottom>bounds.bottom)strip.scrollTop+=(rect.bottom-bounds.bottom)/z+3;
  }
  function updateLightbox(){
    const p=state.lightbox[state.lightboxIndex],image=$("lightboxImage");
    const renderDetails=()=>{
      $("lightboxTitle").textContent="人物照片 "+(state.lightboxIndex+1)+" / "+state.lightbox.length;
      selectLightboxThumbnail();
    };
    if(!$("lightbox").open||image.style.visibility==="hidden")renderDetails();
    void showFullPhoto(image,p,()=>{
      visiblePhotoUrl=safePhotoUrl(p.url);
      lightboxDownload.disabled=!visiblePhotoUrl;
      renderDetails();preloadNearbyPhotos(state.lightbox,state.lightboxIndex);
    });
    photoNav.setCount(state.lightbox.length);
  }
  let characterDraft=null,characterTextTabs;
  function openEditor(c=null){
    if(!state.authorized||!mode())return;
    characterDraft?.close();characterDraft=null;
    state.editing=c?.id||null;state.photos=characterPortraitPhotos(c||{}).map(p=>({id:p.id,url:p.url,originalUrl:p.originalUrl,mime:p.mime||"image/webp",frameX:frameValue(p.frameX),frameY:frameValue(p.frameY),frameZoom:zoomValue(p.frameZoom)}));state.gifs=characterPersonaPhotos(c||{}).map(p=>({...p}));state.saving=false;
    $("editTitle").textContent=c?"編輯人物":"新增人物";characterTextTabs?.reset();
    for(const f of fields)setMentionValue($("editForm").elements[f],c?.[f]||"");
    $("deleteCharacter").hidden=!c;$("photoInput").value="";$("gifInput").value="";formStatus();renderPhotos();renderGif();state.editBaseline=editSignature();
    characterDraft=bindTextDraft({form:$("editForm"),key:draftKey("characters",c?.id||null),
      read:()=>Object.fromEntries(fields.map(f=>[f,getMentionValue($("editForm").elements[f])])),
      write:values=>{for(const f of fields)setMentionValue($("editForm").elements[f],values[f]||"");}});
    openEditorAtTop($("editDialog"));
  }
  function renderPhotos(){
    const list=$("photoList");list.replaceChildren();$("photoCount").textContent=state.photos.length+" / "+MAX_PHOTOS+" 張";
    state.photos.forEach((p,i)=>{
      const tile=el("div","photo-tile"),img=el("img"),crop=el("div","photo-crop");img.src=photoSource(p);img.alt="照片 "+(i+1);crop.append(img);tile.append(crop);
      applyFrame(img,p);
      const adjust=button(i===0?"封面 · 調整取景":"調整取景","cover-label cover-adjust"+(i===0?"":" photo-adjust-secondary"),()=>openCoverEditor(p,i));
      adjust.setAttribute("aria-label","調整第 "+(i+1)+" 張照片取景");tile.append(adjust);
      const tools=el("div","photo-tools");
      tools.append(button("移除","",()=>{releaseOriginalDraft(p);state.photos.splice(i,1);renderPhotos();}));tile.append(tools);list.append(tile);
      attachPhotoSort({list,tile,preview:crop,index:i,records:state.photos,render:renderPhotos,canSort:()=>!state.saving&&!state.uploading});
    });
  }
  function updateCoverPreview(){
    const frame=state.frameDraft;if(!frame)return;
    applyFrame($("coverPreviewImage"),frame);
    $("coverX").value=frame.frameX;$("coverY").value=frame.frameY;$("coverZoom").value=frame.frameZoom;$("zoomReadout").textContent=Math.round(frame.frameZoom)+"%";$("zoomOut").disabled=frame.frameZoom<=100;$("zoomIn").disabled=frame.frameZoom>=300;
  }
  function openCoverEditor(photo,index){
    if(state.saving)return;
    state.frameDraft={photo,frameX:frameValue(photo.frameX),frameY:frameValue(photo.frameY),frameZoom:zoomValue(photo.frameZoom)};
    state.frameDrag=null;
    $("coverDialogTitle").textContent=index===0?"調整封面取景":"調整第 "+(index+1)+" 張照片取景";
    setDisplayImage($("coverPreviewImage"),photoSource(photo),characterOriginal(photo));updateCoverPreview();
    archiveModalScroll.open($("coverDialog"));
  }
  function startCoverDrag(e){
    const frame=state.frameDraft,img=$("coverPreviewImage");
    if(!frame||!img.naturalWidth||e.button!==0||!e.isPrimary)return;
    const geometry=coverGeometry(img.clientWidth,img.clientHeight,img.naturalWidth,img.naturalHeight,frame.frameZoom);
    state.frameDrag={id:e.pointerId,x:e.clientX,y:e.clientY,frameX:frame.frameX,frameY:frame.frameY,...geometry,scale:img.currentCSSZoom||1};
    $("coverPreview").setPointerCapture(e.pointerId);$("coverPreview").classList.add("dragging");e.preventDefault();
  }
  function moveCoverDrag(e){
    const drag=state.frameDrag,frame=state.frameDraft;
    if(!drag||!frame||drag.id!==e.pointerId)return;
    if(drag.overX>1)frame.frameX=frameValue(drag.frameX-(e.clientX-drag.x)*100/(drag.overX*drag.scale));
    if(drag.overY>1)frame.frameY=frameValue(drag.frameY-(e.clientY-drag.y)*100/(drag.overY*drag.scale));
    updateCoverPreview();
  }
  function endCoverDrag(e){
    if(state.frameDrag?.id!==e.pointerId)return;
    state.frameDrag=null;$("coverPreview").classList.remove("dragging");
  }
  function renderGif(){
    const list=$("gifList");list.replaceChildren();
    $("gifCount").textContent=state.gifs.length+" / "+MAX_GIFS+" 張";
    const full=state.gifs.length>=MAX_GIFS;
    $("gifInput").disabled=full;
    $("gifUploadArea").hidden=full;
    state.gifs.forEach((p,i)=>{
      const tile=el("div","photo-tile"),img=el("img");
      img.src=p.data?"data:"+p.mime+";base64,"+p.data:safePhotoUrl(p.url);img.alt="人素照片 "+(i+1);tile.append(img,el("div","cover-label","人素照片 "+(i+1)));
      const tools=el("div","photo-tools");
      tools.append(button("移除","",()=>{state.gifs.splice(i,1);renderGif();}));
      tile.append(tools);list.append(tile);
      attachPhotoSort({list,tile,preview:img,index:i,records:state.gifs,render:renderGif,canSort:()=>!state.saving&&!state.uploading});
    });
  }
  async function uploadGif(files){
    if(!files?.length||state.uploading||state.saving)return;
    if(state.gifs.length>=MAX_GIFS){formStatus("人素照片已達 2 張上限。",true);return;}
    state.uploading=true;$("saveCharacter").disabled=true;formStatus("正在處理人素照片…");
    const errors=[];
    try{
      for(const file of files){
        if(state.gifs.length>=MAX_GIFS){errors.push("已達 2 張人素照片上限，部分照片未加入。");break;}
        try{
          if(file.size>MAX_GIF_BYTES)throw new Error("請選擇 100KB 以內的 GIF 或 PNG 人素照片。");
          const bytes=new Uint8Array(await file.slice(0,8).arrayBuffer());
          const signature=String.fromCharCode(...bytes);
          const mime=signature.startsWith("GIF87a")||signature.startsWith("GIF89a")?"image/gif":signature==="\x89PNG\r\n\x1a\n"?"image/png":null;
          if(!mime)throw new Error("請選擇正確的 GIF 或 PNG 檔案。");
          const dataUrl=await new Promise((resolve,reject)=>{
            const reader=new FileReader();
            reader.onload=()=>resolve(String(reader.result));
            reader.onerror=()=>reject(new Error("無法讀取人素照片。"));
            reader.readAsDataURL(file);
          });
          state.gifs.push({mime,persona:true,data:dataUrl.split(",")[1]});
        }catch(e){errors.push(file.name+"："+e.message);}
      }
      renderGif();formStatus(errors.length?errors.join("\n"):"人素照片已準備完成，請儲存人物。",errors.length>0);
    }finally{state.uploading=false;$("saveCharacter").disabled=false;renderGif();}
  }
  async function loadImage(file){
    const url=URL.createObjectURL(file);
    try{const img=new Image();img.src=url;await img.decode();return img;}
    finally{URL.revokeObjectURL(url);}
  }
  async function compress(file,maxSize=1600,maxDataLength=1_440_000){
    if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("僅支援 JPG、PNG、WebP。");
    if(file.size>30_000_000)throw new Error("原圖請小於 30 MB。");
    const img=await loadImage(file);let max=maxSize,quality=.92;
    for(let attempt=0;attempt<9;attempt++){
      const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const ctx=canvas.getContext("2d");ctx.imageSmoothingQuality="high";ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const data=canvas.toDataURL("image/webp",quality);
      if(data.startsWith("data:image/webp;base64,")&&data.length<maxDataLength)return {mime:"image/webp",data:data.split(",")[1]};
      if(quality>.86)quality=.86;else max=Math.floor(max*.82);
    }
    throw new Error("無法壓縮此圖片，請換一張較小的圖片。");
  }
  async function upload(files){
    if(state.uploading||state.saving)return;
    const room=MAX_PHOTOS-state.photos.length;if(!room){formStatus("已達照片上限。",true);return;}
    state.uploading=true;$("saveCharacter").disabled=true;formStatus("正在處理照片…");const errors=[];
    for(const file of [...files].slice(0,room)){try{state.photos.push(makeOriginalDraft(file));renderPhotos();}catch(e){errors.push(file.name+"："+e.message);}}
    if(files.length>room)errors.push("已達 16 張照片上限，部分照片未加入。");
    state.uploading=false;$("saveCharacter").disabled=false;renderPhotos();formStatus(errors.length?errors.join("\n"):"照片已準備完成，請儲存人物。",errors.length>0);
  }
  async function save(e){
    e.preventDefault();if(state.uploading||state.saving)return;
    state.saving=true;$("saveCharacter").disabled=true;formStatus("正在儲存人物與照片…");
    const controls=[...$("editForm").querySelectorAll("input,textarea,button")].filter(el=>!el.disabled);controls.forEach(el=>el.disabled=true);
    const creating=!state.editing;
    const character=Object.fromEntries(fields.map(f=>[f,getMentionValue($("editForm").elements[f])]));
    if(state.editing)character.id=state.editing;
    try{
      const orderedPhotos=[...state.photos,...state.gifs];
      const refs=await stagePhotoBatch(api,orderedPhotos,"/api/photos/stage",compress,formStatus);
      const photos=refs.map((ref,i)=>{const p=orderedPhotos[i];return {...ref,...(isPersonaPhoto(p)?{persona:true}:{frameX:frameValue(p.frameX),frameY:frameValue(p.frameY),frameZoom:zoomValue(p.frameZoom)})};});
      formStatus("正在儲存人物…");
      const result=await api("/api/characters",{method:"POST",body:{character,photos}});
      characterDraft?.complete();characterDraft=null;
      state.editing=result.id;
      const saved=orderedPhotos.map((p,i)=>{const id=photos[i].id||photos[i].stageId;return {id,url:"/api/photos/"+id,...(photos[i].originalStageId||p.originalUrl?{originalUrl:"/api/photos/"+id+"/original"}:{}),mime:p.mime,...(isPersonaPhoto(p)?{persona:true}:{frameX:photos[i].frameX,frameY:photos[i].frameY,frameZoom:photos[i].frameZoom})};});
      const record={...state.characters.find(c=>c.id===result.id),...character,id:result.id,photos:saved};
      state.characters=[...state.characters.filter(c=>c.id!==record.id),record];
      let message="人物資料已儲存。",warning=false;
      try{await refresh();}catch(err){updateStats();render();archivePages.render();archivePages.refreshMembers();message="人物已儲存，但名錄重新載入失敗："+err.message;warning=true;}
      if(!creating){
        const updated=state.characters.find(c=>c.id===record.id)||record;
        for(const dialog of [$("detailDialog"),$("detailDialog2")]){
          if(!dialog.open||dialog.dataset.profileId!==record.id)continue;
          const view=captureProfileView(dialog);
          const events=dialog.querySelector(".person-event-list")?.scrollTop||0;
          renderCharacterDetail(updated,dialog,events);
          restoreProfileView(dialog,view);
        }
      }
      await closeDialog($("editDialog"));state.editing=null;state.editBaseline=null;
      status(message,warning);
    }
    catch(e){formStatus(e.message,true);if(e.status===401){$("editDialog").close();await syncMode();status("編輯登入已過期，請重新輸入密碼。",true);}}
    finally{controls.forEach(el=>el.disabled=false);state.saving=false;$("saveCharacter").disabled=false;}
  }
  async function remove(){
    if(!state.editing||state.saving||!confirm("確定刪除此人物及所有照片？此操作無法復原。"))return;
    state.saving=true;$("saveCharacter").disabled=$("deleteCharacter").disabled=true;
    try{const id=state.editing;await api("/api/characters/"+encodeURIComponent(id),{method:"DELETE"});characterDraft?.complete();characterDraft=null;state.characters=state.characters.filter(c=>c.id!==id);status("人物已刪除。");try{await refresh();}catch{updateStats();render();archivePages.render();}await closeDialog($("editDialog"));for(const dialog of [$("detailDialog"),$("detailDialog2")])if(dialog.open&&dialog.dataset.profileId===id)dialog.close();state.editing=null;state.editBaseline=null;}
    catch(e){formStatus(e.message,true);}
    finally{state.saving=false;$("saveCharacter").disabled=$("deleteCharacter").disabled=false;}
  }
  function syncSearchIndicator(){
    const active=Boolean($("search").value.trim()),toggle=$("searchToggle");
    toggle.classList.toggle("has-query",active);
    toggle.setAttribute("aria-label",active?"搜尋人物（已有搜尋條件）":"搜尋人物");
  }
  function setSearchOpen(open,focus=true){
    $("searchPanel").hidden=!open;$("searchToggle").setAttribute("aria-expanded",String(open));
    if(focus){if(open)$("search").focus();else $("searchToggle").focus();}
  }
  $("characterOrderButton").addEventListener("click",openCharacterOrder);
  $("searchToggle").addEventListener("click",()=>setSearchOpen($("searchPanel").hidden));
  $("search").addEventListener("input",()=>{syncSearchIndicator();render();});

  $("characterGrouping").addEventListener("click",event=>{
    const button=event.target.closest("[data-character-group]");if(!button)return;
    const next=button.dataset.characterGroup;
    if(next===characterGrouping){characterTransition.cancel();return;}
    characterTransition.run(()=>{characterGrouping=next;render();});
  });
  $("reset").addEventListener("click",()=>{$("search").value="";syncSearchIndicator();render();$("search").focus();});
  $("backToRead").addEventListener("click",dismissLogin);
  $("loginForm").addEventListener("submit",async e=>{
    e.preventDefault();const b=e.target.querySelector('button[type="submit"]');if(b.disabled)return;
    b.disabled=true;loginStatus();
    const controls=[$("backToRead"),loginDialog.querySelector(".login-close")];controls.forEach(control=>control.disabled=true);
    $("password").readOnly=true;
    try{
      await api("/api/login",{method:"POST",body:{password:$("password").value}});
      $("password").value="";
      await syncMode();
      await refresh();
    }catch(e){if(loginDialog.open&&!isDialogClosing(loginDialog))loginStatus(e.message);else status(e.message,true);}
    finally{b.disabled=false;$("password").readOnly=false;controls.forEach(control=>control.disabled=false);}
  });
  for(const f of ["role","alias"])mountCharacterMultiField($("editForm").elements[f],f);
  for(const f of ["persona","appearance","personality","bio","relations"])initMentionEditor($("editForm").elements[f]);
  characterTextTabs=mountEditorTextTabs($("editForm"),CHARACTER_TEXT_TABS);
  $("newCharacter").addEventListener("click",()=>openEditor());
  $("photoInput").addEventListener("change",async e=>{await upload(e.target.files);e.target.value="";});
  $("gifInput").addEventListener("change",async e=>{await uploadGif(e.target.files);e.target.value="";});
  $("coverPreview").addEventListener("pointerdown",startCoverDrag);
  $("coverPreview").addEventListener("pointermove",moveCoverDrag);
  for(const type of ["pointerup","pointercancel","lostpointercapture"])$("coverPreview").addEventListener(type,endCoverDrag);
  for(const [id,key] of [["coverX","frameX"],["coverY","frameY"],["coverZoom","frameZoom"]])$(id).addEventListener("input",()=>{if(state.frameDraft){state.frameDraft[key]=Number($(id).value);updateCoverPreview();}});
  function adjustZoom(delta){if(state.frameDraft){state.frameDraft.frameZoom=zoomValue(state.frameDraft.frameZoom+delta);updateCoverPreview();}}
  $("zoomOut").addEventListener("click",()=>adjustZoom(-10));
  $("zoomIn").addEventListener("click",()=>adjustZoom(10));
  $("coverPreview").addEventListener("wheel",e=>{if(state.frameDraft){e.preventDefault();adjustZoom(e.deltaY<0?5:-5);}}, {passive:false});
  $("centerCover").addEventListener("click",()=>{if(state.frameDraft){state.frameDraft.frameX=50;state.frameDraft.frameY=50;state.frameDraft.frameZoom=100;updateCoverPreview();}});
  $("applyCover").addEventListener("click",()=>{const frame=state.frameDraft;if(frame){frame.photo.frameX=frame.frameX;frame.photo.frameY=frame.frameY;frame.photo.frameZoom=frame.frameZoom;renderPhotos();} void closeDialog($("coverDialog"));});
  $("coverDialog").addEventListener("close",()=>{state.frameDraft=null;state.frameDrag=null;$("coverPreview").classList.remove("dragging");$("coverPreviewImage").removeAttribute("src");});
  $("editDialog").addEventListener("close",()=>{if(!$("editDialog").open){characterDraft?.close();characterDraft=null;state.photos.forEach(releaseOriginalDraft);}});
  $("editForm").addEventListener("submit",save);$("deleteCharacter").addEventListener("click",remove);
  function editSignature(){
    return JSON.stringify([fields.map(f=>getMentionValue($("editForm").elements[f])),state.photos.map(p=>[p.id||"new",frameValue(p.frameX),frameValue(p.frameY),zoomValue(p.frameZoom)]),state.gifs.map(p=>p.id||p.data||"new")]);
  }
  function requestClose(dialog){
    if(!dialog.open||isDialogClosing(dialog))return;
    if(dialog===loginDialog){dismissLogin();return;}
    if(dialog.id==="musicManager"){music.requestClose();return;}
    if(!archivePages.mayClose(dialog.id))return;
    if(dialog.id==="editDialog"){
      if(state.uploading||state.saving)return;
      if(editSignature()!==state.editBaseline&&!confirm("尚有未正式儲存的修改，確定離開？文字草稿將保留，照片變更不會保留。"))return;
    }
    if(dialog.id==="coverDialog"&&state.frameDraft){
      const f=state.frameDraft,p=f.photo;
      if((f.frameX!==frameValue(p.frameX)||f.frameY!==frameValue(p.frameY)||f.frameZoom!==zoomValue(p.frameZoom))&&!confirm("尚未套用取景，確定關閉？"))return;
    }
    if(dialog.id==="entryEditor"){archivePages.cancelModalEditor();return;}
    if(dialog.id==="editDialog"){
      characterDraft?.close();characterDraft=null;void closeDialog(dialog);state.editing=null;state.editBaseline=null;
      return;
    }
    if(!profileStack.close(dialog))void closeDialog(dialog);
  }
  document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>requestClose($(b.dataset.close))));
  for(const dialog of document.querySelectorAll("dialog")){
    let outsideDown=false;
    const outside=e=>{const r=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom);};
    dialog.addEventListener("pointerdown",e=>{outsideDown=outside(e);});
    dialog.addEventListener("click",e=>{if(outsideDown&&outside(e))requestClose(dialog);outsideDown=false;});
    dialog.addEventListener("cancel",e=>{e.preventDefault();if(!archivePages.cancelOrder(dialog))requestClose(dialog);});
    // Scroll positions belong to the editable body, not the fixed action bar.
    if(dialog.classList.contains("fixed-editor"))dialog.addEventListener("close",()=>{if(!dialog.open){const body=dialog.querySelector(".editor-scroll");if(body)body.scrollTop=0;}});
  }
  $("lightbox").addEventListener("close",()=>{if(!$("lightbox").open){clearFullPhoto($("lightboxImage"));$("lightboxThumbnails").replaceChildren();$("lightboxThumbnails").hidden=true;setLightboxImmersive(false);}});
  $("lightbox").addEventListener("wheel",event=>{if(!isDialogClosing($("lightbox"))&&!lightboxRail.contains(event.target)&&!event.target.closest?.("#musicPlayer"))photoWheel.handle(event);},{passive:false});
  document.addEventListener("wheel",event=>{
    if(event.target.closest?.("#musicPlayer"))return;
    const dialog=archiveModalScroll.active();if(dialog===lightboxViewer&&lightboxRail.contains(event.target))return;if(isDialogClosing(dialog)){event.preventDefault();return;}const body=dialog?.classList.contains("fixed-editor")?dialog.querySelector(".editor-scroll"):dialog?.matches(".fixed-profile,.scene-viewer,.cg-viewer")?dialog.querySelector(".dialog-body"):null;
    // Wheel over the fixed header/footer or backdrop still scrolls the active editor.
    // Fields and other scrollable descendants inside the body retain native scrolling.
    if(body&&!event.defaultPrevented&&!event.ctrlKey&&!event.metaKey&&!body.contains(event.target)&&!event.target.closest?.(".form-status")&&event.deltaY){
      event.preventDefault();body.scrollTop+=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?body.clientHeight:1);return;
    }
    archiveModalScroll.wheel(event,{photoDialog:$("lightbox"),photoWheel:e=>photoWheel.handle(e)});
  },{passive:false});
  const archivePages=initArchivePages({api,compressPhoto:compress,canEdit:()=>mode()&&state.authorized,characters:()=>state.characters,richText,initMentionEditor,setMentionValue,getMentionValue,showCharacter:showDetail,openProfile:(dialog,render,options)=>profileStack.open(dialog,render,options),activeProfiles:()=>profileStack.active(),renderCharacterCard:card,cancelCharacterOrder:()=>{if(characterOrderDraft){closeCharacterOrder();render();}},renderCharacters:render,resetCharacterSearch:()=>{characterTransition.cancel();characterGrouping="all";collapsedCharacterGroups.clear();searchCollapsedCharacterGroups.clear();$("search").value="";syncSearchIndicator();setSearchOpen(false,false);render();},onCounts:updateStats,status,onUnauthorized:async()=>{state.authorized=false;for(const id of ["eventCommentsDialog","entryEditor","entryDetail","entryDetail2"])if($(id).open)$(id).close();await syncMode();status("編輯登入已過期，請重新輸入密碼。",true);}});
  attachSuggestedInput($("editForm").elements.family,()=>archivePages.characterSuggestions("family"),{label:labels.family});
  for(const field of ["city","faction"])mountCharacterMultiField($("editForm").elements[field],field,{configureInput:input=>attachSuggestedInput(input,()=>archivePages.characterSuggestions(field),{label:labels[field]})});
  const music=initMusicPlayer({api,openManagerDialog:dialog=>archiveModalScroll.open(dialog),closeManagerDialog:dialog=>closeDialog(dialog),canEdit:()=>mode()&&state.authorized,onUnauthorized:async()=>{state.authorized=false;await syncMode();status("編輯登入已過期，請重新輸入密碼。",true);}});
  archiveModalScroll.onActiveChange(music.hostIn);
  initScrollButtons($("backToTop"),$("backToBottom"));
  const navigation=initArchiveNavigation({activate:archivePages.activate});
  if(!$("welcome").hidden){
    $("welcomeRetry").addEventListener("click",()=>location.reload());
    welcomeTimeout=setTimeout(welcomeFailed,15000);
  }
  document.addEventListener("keydown",event=>handleArchiveEscape(event,[
    ()=>music.cancelPanel(),
    ()=>{
      const dialog=archiveModalScroll.active();
      if(!dialog)return false;
      if(!archivePages.cancelOrder(dialog))requestClose(dialog);
      return true;
    },
    ()=>navigation.cancelMenu(),
    ()=>archivePages.cancelCategoryMenu(),
    ()=>archivePages.cancelOrder(),
    ()=>archivePages.cancelPageAction(),
    ()=>{
      if($("archiveShell").hidden||$("characterPanel").hidden||$("archive").hidden)return false;
      if($("searchPanel").hidden&&!$("search").value)return false;
      $("search").value="";syncSearchIndicator();setSearchOpen(false);render();return true;
    }
  ]));
  window.addEventListener("hashchange",()=>syncMode());
  (async()=>{try{await syncMode();
    // Start the character request first, in parallel with the cross-reference
    // directories. Commit once all are ready so links and group order are correct.
    const galleries=archivePages.loadGalleryCounts();
    const [data]=await Promise.all([api("/api/characters"),...["factions","industries","events"].map(kind=>archivePages.refresh(kind)),archivePages.refreshMap()]);
    await refresh(Promise.resolve(data));
    await galleries;
    if(!$("welcomeLoading").hidden)welcomeFailed();
  }catch(e){welcomeFailed();state.loading=false;status(e.message,true);const panel=el("section","group-panel");panel.append(groupTitle("全部人物",0),el("div","empty","無法載入人物資料。請確認雲端資料庫已完成設定。"));$("characters").replaceChildren(panel);$("resultCount").textContent="載入失敗";}})();
})();




