import {test} from "node:test";
import assert from "node:assert/strict";
import {initialArchiveView,archiveWelcomeReloadUrl} from "../public/archive-navigation.js";
test("root opens welcome, while explicit links and edit mode preserve direct access",()=>{
  const root="https://example.com/";
  assert.equal(initialArchiveView(root),null);
  for(const tab of ["characters","map","factions","industries","scenes","events"])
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

test("both archive navigation menus put the map first",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const expected=["map","characters","factions","industries","scenes","events"];
  for(const attr of ["data-enter","data-tab"])assert.deepEqual([...html.matchAll(new RegExp(attr+'="([^"]+)"',"g"))].map(m=>m[1]),expected);
});

test("menu switcher shows an explicit expand marker and six labelled archive icons",async()=>{
  const {readFileSync}=await import("node:fs");
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
  const css=readFileSync(new URL("../public/styles.css",import.meta.url),"utf8");
  assert.match(html,/id="archiveMenuLabel"[^>]*>[^<]+<\/span><span class="archive-menu-chevron" aria-hidden="true"/);
  assert.equal((html.match(/class="archive-tab-icon" aria-hidden="true"/g)||[]).length,6);
  assert.match(css,/archive-menu-toggle\[aria-expanded=true\] \.archive-menu-chevron/);
  assert.match(css,/archive-menu \.archive-tabs button\[aria-selected=true\]::after/);
});

test("refresh returns to welcome while retaining the deliberate editor hash",()=>{
  assert.equal(archiveWelcomeReloadUrl("https://example.com/?tab=map#edit").href,"https://example.com/#edit");
  assert.equal(archiveWelcomeReloadUrl("https://example.com/?tab=map").href,"https://example.com/");
});
