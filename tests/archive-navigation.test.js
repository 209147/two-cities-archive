import {test} from "node:test";
import assert from "node:assert/strict";
import {initialArchiveView,archiveWelcomeReloadUrl,initArchiveNavigation} from "../public/archive-navigation.js";
test("root opens welcome, while explicit links and edit mode preserve direct access",()=>{
  const root="https://example.com/";
  assert.equal(initialArchiveView(root),null);
  for(const tab of ["characters","map","factions","industries","scenes","events","cg"])
    assert.equal(initialArchiveView(root+"?tab="+tab),tab);
  assert.equal(initialArchiveView(root+"#edit"),"characters");
  assert.equal(initialArchiveView(root+"?tab=map#edit"),"map");
  assert.equal(initialArchiveView(root+"?tab=invalid"),null);
});

test("refresh always returns to welcome, including direct archive URLs and edit mode",()=>{
  for(const url of ["https://example.com/","https://example.com/?tab=map","https://example.com/?tab=characters#edit","https://example.com/#edit"])
    assert.equal(initialArchiveView(url,"reload"),null);
  assert.equal(initialArchiveView("https://example.com/?tab=map","navigate"),"map");
});

test("archive navigation puts characters first and events outside the dropdown",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const expected=["characters","map","factions","industries","scenes","events","cg"];
  for(const attr of ["data-enter","data-tab"])assert.deepEqual([...html.matchAll(new RegExp(attr+'="([^"]+)"',"g"))].map(m=>m[1]),expected);
  const menu=html.match(/<div id="archiveMenu"[^>]*>([\s\S]*?)<\/nav>\s*<\/div>/)[1];
  assert.deepEqual([...menu.matchAll(/data-tab="([^"]+)"/g)].map(m=>m[1]),expected.slice(0,-2));
  assert.match(html,/<\/nav>\s*<\/div>\s*<button[^>]*id="tabEvents"[^>]*aria-pressed="false"[^>]*data-tab="events"/);
});

test("menu switcher shows an explicit expand marker and seven labelled archive icons",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(html,/id="archiveMenuLabel"[^>]*>[^<]+<\/span><span class="archive-menu-chevron" aria-hidden="true"/);
  assert.equal((html.match(/class="archive-tab-icon" aria-hidden="true"/g)||[]).length,7);
  assert.match(css,/archive-menu-toggle\[aria-expanded=true\] \.archive-menu-chevron/);
  assert.match(css,/archive-menu \.archive-tabs button\[aria-selected=true\]::after/);
});

test("refresh returns to welcome while retaining the deliberate editor hash",()=>{
  assert.equal(archiveWelcomeReloadUrl("https://example.com/?tab=map#edit").href,"https://example.com/#edit");
  assert.equal(archiveWelcomeReloadUrl("https://example.com/?tab=map").href,"https://example.com/");
});

test("standalone events and CG switches close the menu and keeps the dropdown keyboard navigation within its five entries",async()=>{
  const node=(dataset={})=>{
    const listeners=new Map(),attrs=new Map();
    return {dataset,hidden:false,focused:false,addEventListener:(k,fn)=>listeners.set(k,fn),setAttribute:(k,v)=>attrs.set(k,v),getAttribute:k=>attrs.get(k),focus(){this.focused=true;},fire:(k,e)=>listeners.get(k)?.(e)};
  };
  const menuTabs=["characters","map","factions","industries","scenes"].map(tab=>node({tab}));
  const nodes=Object.fromEntries(["welcome","archiveShell","archiveMenu","archiveMenuToggle","archiveTabs","tabEvents","tabCG"].map(id=>[id,node()]));
  nodes.archiveMenu.hidden=true;
  nodes.archiveTabs.querySelectorAll=()=>menuTabs;
  nodes.welcome.querySelectorAll=()=>[];
  const doc={getElementById:id=>nodes[id],addEventListener(){}};
  const win={location:{href:"https://example.com/?tab=scenes"},matchMedia:()=>({matches:true}),scrollTo(){}};
  const calls=[];
  initArchiveNavigation({activate:kind=>{calls.push(kind);for(const t of menuTabs)t.setAttribute("aria-selected",String(t.dataset.tab===kind));}},doc,win);
  nodes.archiveMenuToggle.fire("click");
  assert.equal(nodes.archiveMenu.hidden,false);
  menuTabs[4].fire("keydown",{key:"ArrowDown",preventDefault(){}});
  assert.equal(menuTabs[0].focused,true);
  await nodes.tabEvents.fire("click");
  assert.deepEqual(calls,["scenes","events"]);
  assert.equal(nodes.archiveMenu.hidden,true);
  assert.equal(nodes.tabEvents.focused,true);
  nodes.archiveMenuToggle.fire("click");
  await nodes.tabCG.fire("click");
  assert.deepEqual(calls,["scenes","events","cg"]);
  assert.equal(nodes.tabCG.focused,true);
  nodes.archiveMenuToggle.fire("click");
  await menuTabs[0].fire("click");
  assert.deepEqual(calls,["scenes","events","cg","characters"]);
  assert.equal(nodes.archiveMenu.hidden,true);
});

test("archive switcher icon follows the current archive without becoming a menu tab",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  const pages=readFileSync(new URL("../public/archive-pages.js",import.meta.url),"utf8");
  assert.match(html,/id="archiveMenuIcon" data-archive-icon="characters"/);
  assert.match(pages,/\$\("archiveMenuIcon"\)\.dataset\.archiveIcon=\["events","cg"\]\.includes\(kind\)\?"world":kind/);
  for(const kind of ["map","characters","factions","industries","scenes","world"])assert.ok(css.includes("[data-archive-icon="+kind+"]"),kind);
});


test("the mobile header keeps every archive icon and exposes account actions without wrapping",async()=>{
  const {readFileSync}=await import("node:fs");
  const read=name=>readFileSync(new URL("../public/"+name,import.meta.url),"utf8");
  const css=read("styles.css"),app=read("app.js");
  assert.match(read("index.html"),/id="tabCG"[^>]*><span class="archive-tab-icon"/);
  assert.doesNotMatch(css,/\.archive-(?:tab-icon|current-icon)\s*\{[^}]*display:none/);
  assert.match(css,/#archiveShell \.nav\{[^}]*flex-wrap:nowrap/);
  assert.match(css,/\.account-toggle\[aria-expanded=false\]\+\.account-actions\{display:none\}/);
  assert.match(app,/toggle\.setAttribute\("aria-controls","accountActions"\)/);
  assert.match(app,/closeAccountMenu\(true\)/);
  assert.match(app,/actions\.append\(read,button\("登出"/);
});
