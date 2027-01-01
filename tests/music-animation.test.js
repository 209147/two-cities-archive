import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=name=>readFileSync(new URL("../public/"+name,import.meta.url),"utf8");
test("play button has staggered ripples only while playing, with reduced motion support",()=>{
  const css=read("styles.css");
  assert.match(css,/\.music-player\.is-playing \.music-play:not\(:disabled\)::before,\.music-player\.is-playing \.music-play:not\(:disabled\)::after\{animation:music-play-ripple[^}]+infinite/);
  assert.match(css,/\.music-player\.is-playing \.music-play:not\(:disabled\)::after\{animation-delay:-\.9s\}/);
  assert.match(css,/\.music-play::before,\.music-play::after\{[^}]*pointer-events:none[^}]*opacity:0/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{\.music-player\.is-playing \.music-play::before,\.music-player\.is-playing \.music-play::after\{animation:none!important\}/);
});
test("play and pause icons remain in the DOM and follow the current playback state",()=>{
  const html=read("index.html"),js=read("music-player.js"),css=read("styles.css");
  assert.match(html,/id="musicPlay"[^>]+aria-label="播放"><svg class="music-play-symbol"[^]*?<svg class="music-pause-symbol"/);
  assert.match(js,/player\.classList\.toggle\("is-playing",on\)/);
  assert.match(js,/\$\("musicPlay"\)\.setAttribute\("aria-label",on\?"暫停":"播放"\)/);
  assert.doesNotMatch(js,/\$\("musicPlay"\)\.textContent/);
  assert.match(css,/\.music-player\.is-playing \.music-play \.music-pause-symbol\{opacity:1/);
});
test("only the current playlist row can scroll; inactive titles stay at the start",()=>{
  const css=read("styles.css");
  const selectors=css.match(/([^{}]+)\{animation:music-marquee/)[1].trim().split(/,\s*/);
  assert.deepEqual(selectors,[".music-player.is-playing .music-title-wrap .music-line.is-overflowing>span",".music-player.is-playing .music-list-item.active .music-track-name.is-overflowing>span"]);
  assert.match(css,/\.music-list-item:not\(\.active\) \.music-track-name>span\{[^}]*text-overflow:ellipsis/);
});

test("playlist is always visible, shows five full rows and hides the scrollbar",()=>{
  const html=read("index.html"),css=read("styles.css"),js=read("music-player.js");
  assert.doesNotMatch(html,/id="musicListToggle"/);
  assert.match(html,/id="musicList" class="music-list" aria-label="歌曲清單"/);
  assert.match(css,/max-height:calc\(5 \* var\(--music-list-row\) \+ 7px\)/);
  assert.match(css,/\.music-list\{[^}]*scrollbar-width:none/);
  assert.match(js,/root.hidden=managerOpen/);
});
