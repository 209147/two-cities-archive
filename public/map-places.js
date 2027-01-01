import {preserveTabPosition,revealTab} from "./editor-tabs.js?v=20270101-modal-125";
import {characterAffiliations} from "./character-affiliations.js?v=20261230-affiliations";
import {industryBranches} from "./industry-branches.js?v=20270101-modal-125";
import {openEditorAtTop} from "./editor-position.js?v=20270102-drag-position";
import {bindTextDraft,draftKey} from "./text-drafts.js?v=20270102-draft-layout";
import {waitForMapArtwork} from "./map-image-ready.js?v=20261227-map-label-load";
import {mapFitRect} from "./city-map-art.js?v=20261229-map-art-fit";
import {initMapArtEditor,resolveCityArtwork,artworkMarker,OVERVIEW_MAP_KEY} from "./map-art-editor.js?v=20270102-drag-position";
import {showArchiveField} from "./archive-display.js?v=20261227-refined-archive";
import {createGroupTransition} from "./group-transition.js?v=20261228-directory-groups";
import {defaultMapZoom,installMapZoom} from "./map-zoom.js?v=20261227-map-reading";
// Coordinates are relative to the approved preview artwork, not real-world geography.
const WIDTH=1619,HEIGHT=971;
const cities=[
  {name:"京川市",city:"",x:1004,y:205,bounds:[775,175,844,382],
    intro:"京川市是雙城的政治、金融與商業核心，匯聚政府機關、跨國企業、金融機構及豪門世家。城市以繁榮的商業經濟與高端服務產業聞名，政商人脈、資本與地方勢力在此交織，亦具備完善的教育、醫療、藝術及科技發展體系。",
    details:"市中心以中城區的行政機關、金融大樓與企業總部為核心，東城區為繁華商業地帶；雲麓依山分布半山別墅與私人莊園，明溪聚集高等學府，景山以醫療設施聞名，白巷與新原則分別為藝術文化及科技發展區。"},
  {name:"臨港市",city:"",x:1429,y:730,bounds:[690,550,929,380],
    intro:"臨港市是雙城主要的海運貿易與交通門戶，以國際商港、航運物流、重工業及濱海娛樂產業聞名。港口經濟帶動商業發展，傳統地方商號、港口勢力與現代企業共同構成城市獨特的社會風貌。入夜後，濱海商圈的燈火與繁忙港區形成鮮明對比。",
    details:"城市沿海發展，南埠坐擁國際商港，與遠津貨櫃物流中心及重港區的船舶修造、工業園區相互銜接；東岬設有臨港國際機場，月灣為濱海娛樂商圈，海晏分布海景住宅與遊艇設施，舊城區則保留傳統老街與市場。"},
  {name:"青陵市",city:"",x:242,y:99,bounds:[12,50,790,448],
    intro:"青陵市是一座具有深厚歷史與宗族文化的山地城市，以百年世家、傳統商號、茶產業及文化教育聞名。相較於京川的政商繁華與臨港的港口經濟，青陵更重視家族傳承、地方人脈與土地資源，傳統產業與現代商業並存，保有較為悠緩的生活步調。",
    details:"城市環繞山林與丘陵發展，陵央為行政與商業核心，蒼梧分布世家祖宅及私人山林，辭寧保留歷史老街與百年商號。茗香盛產高山茶葉，棲霧以溫泉及山間度假設施聞名，文祥匯聚書院與藏書樓，落啼則為主要的實業發展區。"}
];
const DISTRICT_DETAILS={
  "京川市":{
    "中城區":"金融機構、企業總部、跨國集團、頂級商場、高級私人會所，高端消費及商務活動為主\n市政府、法院、行政機關、議會、政府辦公大樓",
    "東城區":"百貨商場、購物中心、餐廳、咖啡廳、電影院，一般市民經常逛街、聚餐、約會的地方",
    "明溪":"大學、知名學府、研究機構、圖書館、教育中心",
    "景山":"國際醫院、私人診所、醫療中心、生技研究機構",
    "雲麓":"高級住宅區，半山別墅、私人莊園、豪門世家、頂級住宅",
    "和光":"一般住宅、生活區，學校、公園、社區商圈",
    "白巷":"美術館、藝廊、劇院、展覽中心、設計工作室",
    "新原":"科技園區、研發中心、新興企業、新興住宅"
  },
  "臨港市":{
    "月灣":"夜店、酒吧、高級酒店、私人會所、濱海商圈",
    "海晏":"高級住宅區，海景別墅、高級公寓、私人沙灘、遊艇俱樂部",
    "長平":"一般住宅、生活區，學校、醫院、公園、在地商圈",
    "東岬":"臨港國際機場、航空公司、商務酒店、航空物流園區",
    "南埠":"航運公司、貿易集團、港務機構、國際商港",
    "遠津":"貨櫃集散中心、物流公司、大型倉庫、貨運轉運站",
    "重港區":"大型工廠、船舶修造、重工業、工業園區",
    "舊城區":"歷史老街、傳統市場、老字號商家、老牌幫派發源地"
  }
};
const DISTRICT_INTROS={
  "京川市":{
    "中城區":"京川最重要的行政與經濟核心，政府機關、金融機構與大型企業總部集中於此。商務活動與高端消費十分活躍，是政商人士往來頻繁的地區，也是城市權力與資本匯聚之處。",
    "東城區":"京川主要的商業及休閒區，百貨商場、餐飲與娛樂設施相當集中。相較於中城區的高端商務氛圍，東城區更貼近日常生活，是市民逛街、聚餐與約會的熱門去處。",
    "明溪":"京川的教育與學術核心，聚集多所高等學府及研究機構，學術氛圍濃厚。學生、教師與研究人員往來頻繁，也是知識交流及人才培育的重要區域。",
    "景山":"京川的醫療與生技發展核心，國際醫院、私人診所及專業研究機構集中於此，提供各類醫療服務，亦是城市重要的醫學研究及生物科技發展區。",
    "雲麓":"依山而建的高級住宅區，以半山別墅、私人莊園及頂級住宅為主。環境清幽，重視居住品質與隱私，是京川豪門世家及高資產人士偏好的居住區域。",
    "和光":"京川居民的主要生活區域之一，以一般住宅及社區生活設施為主。學校、公園及在地商圈融入日常，生活氣息濃厚，與繁忙的商務核心形成鮮明對比。",
    "白巷":"京川的藝術與文化聚集地，藝廊、美術館、劇院及設計工作室交織成獨特的街區風貌，是藝術創作、設計交流與文化展演的重要場所。",
    "新原":"京川的新興科技與產業發展區，聚集科技企業、研發機構及創新人才。隨著新興住宅與園區發展，逐漸形成兼具工作、研究及居住機能的現代化城區。"
  },
  "臨港市":{
    "月灣":"臨港最具夜生活氛圍的濱海商業區，高級酒店、私人會所、夜店及酒吧沿海分布。白天以商務與觀光活動為主，入夜後則成為城市娛樂與社交活動的重要聚集地。",
    "海晏":"臨港沿海的高級住宅區，以海景別墅、高級公寓及私密的濱海休閒設施為特色。環境較為清幽，是重視居住品質、海岸景觀與私人生活空間的人士偏好的區域。",
    "長平":"臨港居民主要的日常生活區域，住宅、學校、醫療設施與社區商圈相互交織。區內生活機能完善，保有在地人熟悉的生活節奏與鄰里氛圍。",
    "東岬":"以臨港國際機場為核心的航空交通區，聚集航空公司、商務酒店及航空物流設施。是臨港對外往來的重要門戶，承接旅客、商務及航空貨運活動。",
    "南埠":"臨港的重要國際商港與海運貿易核心，航運公司、貿易集團及港務機構集中在此。海上運輸與商業往來密切，是城市港口經濟的重要支柱。",
    "遠津":"臨港的物流與貨運轉運區，貨櫃集散中心、大型倉庫及物流企業相當集中。與南埠商港相互銜接，負責貨物儲存、集散及陸路轉運，是港口供應鏈的重要環節。",
    "重港區":"臨港的重工業與實業發展核心，以大型工廠、船舶修造及工業園區為主。不同於月灣繁華的濱海風貌，重港區保有明顯的工業特色，是城市製造與港口產業的重要基礎。",
    "舊城區":"臨港最具歷史氣息的城區之一，傳統市場、老街與老字號商家保留了昔日城市風貌。也是早期地方幫派發源的地區，累積了深厚的市井文化與地方人際關係。"
  }
};
const districts=[
  ["京川市","雲麓",1049,296],["京川市","新原",1350,285],["京川市","白巷",939,383],
  ["京川市","中城區",1195,383],["京川市","景山",1411,371],["京川市","明溪",957,455],
  ["京川市","和光",1183,470],["京川市","東城區",1348,439],
  ["臨港市","長平",861,619],["臨港市","海晏",1204,622],["臨港市","東岬",1503,628],
  ["臨港市","舊城區",992,672],["臨港市","月灣",1172,686],["臨港市","重港區",829,732],
  ["臨港市","遠津",945,769],["臨港市","南埠",1086,774]
].map(([city,name,x,y])=>({city,name,x,y,details:DISTRICT_DETAILS[city][name],intro:DISTRICT_INTROS[city][name]}));
// Qingling retains its editable descriptions and now has calibrated hotspots.
export const QINGLING_DISTRICTS=[
  ["陵央","市政府、行政機關、金融機構、企業辦公大樓、商業中心、高級酒店。","青陵的現代化市中心，聚集地方企業、政府機關及主要商業設施，雖不及京川繁華，卻是青陵主要的經濟與行政核心。"],
  ["蒼梧","山麓莊園、百年祖宅、宗族祠堂、私人山林、古老世家。","位於青陵北部山區，環境清幽，土地多由歷史悠久的家族世代持有，青陵最具底蘊的幾個世家皆在此設有祖宅。\n外地富商即使擁有雄厚財力，也未必能在此取得土地。"],
  ["辭寧","歷史老街、百年商號、傳統茶樓、古董店、舊式宅院。","青陵最早發展的城區，保留大量傳統建築與歷史街道，也是昔日江湖勢力及地方商會的發源地。\n老一輩居民至今仍習慣以家族姓氏與商號辨認彼此的身分。"],
  ["茗香","茶園、山林、農業莊園、天然水源、傳統製茶產業。","青陵重要的傳統產業區，以高山茶葉、林業及特色農產品聞名，不少百年世家最早皆由此類產業起家。"],
  ["棲霧","溫泉酒店、山間度假村、私人別墅、療養中心、高級休閒場所。","依山而建的高端渡假區，遠離市中心，環境私密清幽，京川與臨港的豪門人士經常前往此處度假或休養。"],
  ["文祥","書院、博物館、古籍收藏館、文化研究機構、傳統工藝。","青陵的文化與教育核心，保留多所歷史悠久的書院及私人藏書樓，聚集學者、藝術家與傳統工藝世家。"],
  ["久駒","一般住宅、學校、醫院、公園、傳統市場、社區商圈。","青陵居民主要生活區域，生活節奏緩慢，具有濃厚的地方人情味。"],
  ["落啼","傳統製造業、農產品加工、木材加工、物流園區、現代工業。","青陵的主要實業發展區，兼具傳統產業與現代化製造業，是地方經濟的重要支柱。"]
].map(([name,details,intro],index)=>{
  const [x,y]=[[421,267],[466,145],[647,218],[228,194],[201,297],[254,398],[444,399],[622,358]][index];
  return {name,city:"青陵市",intro,details,x,y};
});
export const MAP_SEEDS=[...cities,...districts,...QINGLING_DISTRICTS];
const CITY_ORDER=["京川市","臨港市","青陵市"];
const HIDDEN_CITY="海外";
export function mapCityOptions(places){
  const rank=name=>{const i=CITY_ORDER.indexOf(name);return i<0?Infinity:i;};
  return places.filter(p=>!p.city&&p.name!==HIDDEN_CITY).sort((a,b)=>(a.cityOrder??Infinity)-(b.cityOrder??Infinity)||rank(a.name)-rank(b.name)||a.name.localeCompare(b.name,"zh-Hant"));
}
// Keep geographic archive sections in the same canonical city/district order.
export function orderedRegionPlaces(places){
  const districtOrder={"京川市":["中城區","東城區","明溪","景山","雲麓","和光","白巷","新原"],"臨港市":["月灣","海晏","長平","東岬","南埠","遠津","重港區","舊城區"]};
  return [...mapCityOptions(places),{name:"海外",city:""}].map(city=>{
    const ranks=new Map((districtOrder[city.name]||[]).map((name,i)=>[name,i]));
    const districts=places.filter(p=>p.city===city.name).sort((a,b)=>(ranks.get(a.name)??Infinity)-(ranks.get(b.name)??Infinity));
    return {city,districts};
  });
}
export function regionDirectoryOrder(places){
  return orderedRegionPlaces(places).flatMap(({city,districts})=>[...districts.map(d=>city.name+"・"+d.name),city.name]);
}
export function mapHotspotPlaces(places,current){
  return places.filter(p=>p.city&&p.x!==undefined&&(!current||p.city===current.name));
}
export function mapUnmappedDistricts(places,current,art){
  if(!current)return [];
  if(art!==undefined)return places.filter(p=>p.city===current.name&&!artworkMarker(art,p.name));
  const mapped=new Set(current.bounds?mapHotspotPlaces(places,current):[]);
  return places.filter(p=>p.city===current.name&&!mapped.has(p));
}
export const placeKey=place=>JSON.stringify([place.city||"",place.name]);
export const DEFAULT_CITY_REGIONS=1,MAX_CITY_REGIONS=30;
export function cityCreationPayload(name,rows,intro="",details=""){
  const city=String(name||"").trim(),regions=[],names=new Set();
  if(!city||city===HIDDEN_CITY||/[\r\n]/.test(city))throw Error("請輸入有效的城市名稱。");
  if(rows.length>MAX_CITY_REGIONS)throw Error("一次最多新增 30 個區域。");
  for(const [i,row] of rows.entries()){
    const name=String(row.name||"").trim(),intro=String(row.intro||""),details=String(row.details||"");
    if(!name){
      if(intro.trim()||details.trim())throw Error("請填寫第 "+(i+1)+" 個區域的名稱。");
      continue;
    }
    if(name===city||/[\r\n]/.test(name))throw Error("區域名稱不正確："+name);
    if(names.has(name))throw Error("區域名稱重複："+name);
    names.add(name);regions.push({name,intro,details});
  }
  return {name:city,regions,intro:String(intro||""),details:String(details||"")};
}
export function mapDirectory(saved=[],characters=[],hiddenCities=[],cityOrder=[]){
  const hidden=new Set(hiddenCities);
  const all=new Map(MAP_SEEDS.map(p=>[placeKey(p),{...p,seed:true}]));
  for(const person of characters)for(const name of characterAffiliations(person.city)){
    if(name&&name!==HIDDEN_CITY&&!all.has(placeKey({name})))all.set(placeKey({name}),{name,city:"",discovered:true});
  }
  for(const record of saved){
    if(record.city===HIDDEN_CITY||(!record.city&&record.name===HIDDEN_CITY))continue;
    const key=placeKey(record),previous=all.get(key);
    const merged={...previous,...record};
    // Older saved records may predate the introductions. Keep nonblank edits.
    if(!record.city&&previous?.seed)for(const field of ["intro","details"]){if(!String(merged[field]||"").trim()&&previous[field])merged[field]=previous[field];}
    if(!String(merged.intro||"").trim()&&DISTRICT_INTROS[record.city]?.[record.name])merged.intro=DISTRICT_INTROS[record.city][record.name];
    all.set(key,merged);
    if(record.city&&!all.has(placeKey({name:record.city})))all.set(placeKey({name:record.city}),{name:record.city,city:"",discovered:true});
  }
  const ranks=new Map(cityOrder.map((name,index)=>[name,index]));
  return [...all.values()].filter(p=>!hidden.has(p.city||p.name)).map(p=>!p.city&&ranks.has(p.name)?{...p,cityOrder:ranks.get(p.name)}:p);
}
function locationMatches(text,place,directory){
  const city=place.city||place.name;
  const cityNames=[HIDDEN_CITY,...directory.filter(p=>!p.city).map(p=>p.name)];
  const regions=directory.filter(p=>p.city);
  return String(text||"").split(/[\r\n；;。]+/).some(line=>{
    const namedCities=cityNames.filter(name=>line.includes(name));
    const ownCity=namedCities.includes(city);
    if(place.city){
      if(!line.includes(place.name))return false;
      if(namedCities.length)return ownCity&&namedCities.length===1;
      return regions.filter(p=>p.name===place.name).length===1;
    }
    if(ownCity)return true;
    return !namedCities.length&&regions.some(r=>r.city===city&&line.includes(r.name)&&regions.filter(p=>p.name===r.name).length===1);
  });
}
export function placeRelations(place,directory,data){
  return {
    characters:place.city?[]:(data.characters||[]).filter(c=>characterAffiliations(c.city).includes(place.name)),
    factions:(data.factions||[]).filter(e=>locationMatches(e.base,place,directory)||locationMatches(e.outposts,place,directory)),
    industries:(data.industries||[]).filter(e=>locationMatches(e.location,place,directory)||industryBranches(e).some(b=>locationMatches(b.location,place,directory))),
    events:(data.events||[]).filter(e=>locationMatches(e.location,place,directory))
  };
}
// The map is a geographic index, not a general text-reference graph.
export function mapBusinessRelations(place,directory,data){
  const {factions,industries}=placeRelations(place,directory,{factions:data.factions,industries:data.industries});
  return {factions,industries};
}
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const button=(text,cls,fn)=>{const b=el("button",cls,text);b.type="button";b.addEventListener("click",fn);return b;};
export function appendMapBusinessRelations(root,place,directory,data,openRecord){
  const relations=mapBusinessRelations(place,directory,data),grid=el("div","map-relations");
  const labels={factions:"相關勢力",industries:"相關產業"};
  for(const [kind,records] of Object.entries(relations)){
    if(!records.length)continue;
    const section=el("section","section-block"),links=el("div","map-related-links");
    section.append(el("h3","",labels[kind]),links);
    for(const record of records)links.append(button(record.name,"character-mention",()=>openRecord(kind,record)));
    grid.append(section);
  }
  if(grid.childElementCount)root.append(grid);
}
export function initMapPlaces({api,canEdit,data,openRecord,richText,initMentionEditor,setMentionValue,getMentionValue,status,orderPanel,onCounts}){
  const panel=document.getElementById("mapPanel"),placeDialog=document.getElementById("mapPlaceEditor"),placeBody=document.getElementById("mapPlaceEditorBody");
  let saved=[],hiddenCities=[],cityOrder=[],cityOrderDraft=null,loaded=false,pending=null,error="",city="",selected=null,editing=null,busy=false,signature="",mapZoom=defaultMapZoom();
  const mapContent=el("div","map-switch-content"),mapTransition=createGroupTransition(mapContent);
  const createActions=document.getElementById("mapCreateActions");
  const nav=el("nav","map-nav"),cityTabs=el("div","archive-group-switch map-city-grouping"),cityButtons=new Map();
  nav.setAttribute("aria-label","地圖城市");
  cityTabs.setAttribute("role","group");cityTabs.setAttribute("aria-label","選擇城市");nav.append(cityTabs);
  let cityTabsSignature="";
  const directory=()=>mapDirectory(saved,data().characters,hiddenCities,cityOrder);
  const searchPanel=el("div","search-panel"),searchRow=el("div","search-row"),searchBox=el("div","search"),search=el("input"),searchResults=el("div","map-search-results");
  const searchToggle=button("","button search-toggle",()=>setMapSearchOpen(searchPanel.hidden));
  searchToggle.setAttribute("aria-label","搜尋地圖");searchToggle.setAttribute("aria-controls","mapSearchPanel");
  const magnifier=el("span","magnifier");magnifier.setAttribute("aria-hidden","true");searchToggle.append(magnifier);
  searchPanel.id="mapSearchPanel";search.type="search";search.placeholder="搜尋城市或區域";search.setAttribute("aria-label",search.placeholder);search.spellcheck=false;
  searchBox.append(search);searchRow.append(searchBox,button("清除","button button-outline",()=>{search.value="";updateMapSearch();search.focus();}));searchPanel.append(searchRow);
  searchResults.setAttribute("aria-label","地圖搜尋結果");searchResults.setAttribute("role","region");
  search.addEventListener("input",updateMapSearch);
  function setMapSearchOpen(open,focus=true){
    searchPanel.hidden=!open;searchToggle.setAttribute("aria-expanded",String(open));updateMapSearch();
    if(focus)(open?search:searchToggle).focus({preventScroll:true});
  }
  function updateMapSearch(){
    const query=search.value.trim().toLocaleLowerCase();searchToggle.classList.toggle("has-query",!!query);searchResults.replaceChildren();searchResults.hidden=searchPanel.hidden||!query;
    if(searchResults.hidden)return;
    const matches=directory().filter(p=>[p.name,p.city].some(v=>String(v||"").toLocaleLowerCase().includes(query))||[p.city,p.name].filter(Boolean).join("・").toLocaleLowerCase().includes(query));
    if(!matches.length){searchResults.append(el("p","muted","找不到符合的地點"));return;}
    for(const p of matches)searchResults.append(button(p.city?p.city+"・"+p.name:p.name,"button button-outline",()=>{search.value="";setMapSearchOpen(false,false);selectPlace(p,{toggle:true});}));
  }
  setMapSearchOpen(false,false);
  let artRecords=new Map(),artLoaded=false,artError="";
  const artwork=name=>resolveCityArtwork(name,artRecords.get(name));
  const artEditor=initMapArtEditor({api,canEdit,status,onSaved:(name,record)=>{if(record)artRecords.set(name,record);else artRecords.delete(name);mapZoom=defaultMapZoom();render();}});
  const field=(name,label,required=false,textarea=false)=>{
    const wrap=el("label","block-label",label),input=el(textarea?"textarea":"input");input.name=name;input.required=required;input.maxLength=textarea?16000:120;if(textarea)input.rows=5;wrap.append(input);return [wrap,input];
  };
  function resetEdit(){editing?.draft?.close();editing=null;signature="";if(placeDialog.open)placeDialog.close();}
  function mayClosePlace(){
    return !busy&&(!editing||editing.signature()===signature||confirm("尚有未正式儲存的地點修改，確定離開並保留文字草稿？"));
  }
  placeDialog.addEventListener("close",()=>{if(!placeDialog.open&&editing)resetEdit();});
  function mayLeave(){
    if(busy)return false;
    if(editing&&editing.signature()!==signature&&!confirm("尚有未正式儲存的地點修改，確定離開並保留文字草稿？"))return false;
    mapTransition.cancel();resetEdit();cityOrderDraft=null;return true;
  }
  async function refresh(){
    if(pending)return pending;
    pending=(async()=>{try{const [places,art]=await Promise.allSettled([api("/api/map-places"),api("/api/map-art")]);if(places.status==="fulfilled"){saved=places.value.places||[];hiddenCities=places.value.hiddenCities||[];cityOrder=places.value.cityOrder||[];loaded=true;error="";}else error=places.reason.message;if(art.status==="fulfilled"){artRecords=new Map((art.value.maps||[]).map(m=>[m.city,m]));artLoaded=true;artError="";}else artError=art.reason.message;}finally{pending=null;if(!panel.hidden)render();}})();
    return pending;
  }
  function selectCity(name){
    if(!mayLeave())return;
    const commit=()=>{city=name;mapZoom=defaultMapZoom();selected=null;render();};
    if(city===name)commit();else void mapTransition.run(commit);
  }
  const scrollBehavior=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth";
  function scrollToMap(){
    const board=panel.querySelector(".map-board");
    board?.scrollIntoView({block:"start",behavior:scrollBehavior()});
    const target=panel.querySelector(".map-hotspot.is-selected")||panel.querySelector(".map-nav [aria-pressed=true]");
    target?.focus({preventScroll:true});
  }
  function selectPlace(place,{scroll=true,toggle=false}={}){
    if(!mayLeave())return;
    if(!place.city){
      const commit=()=>{city=place.name;selected=null;mapZoom=defaultMapZoom();render();if(scroll)scrollToMap();};
      if(city===place.name)commit();else void mapTransition.run(commit);return;
    }
    const key=placeKey(place),nextCity=city&&city!==place.city?place.city:city;
    const commit=()=>{
      city=nextCity;
      // Only district hotspots open a profile; city search results switch the map.
      selected=toggle&&selected===key?null:key;mapZoom=defaultMapZoom();render();
      if(selected&&scroll){
        requestAnimationFrame(()=>{const detail=document.getElementById("mapPlaceDetail");if(panel.hidden||!detail||selected!==key)return;detail.focus({preventScroll:true});detail.scrollIntoView({block:"start",behavior:scrollBehavior()});});
      }
    };
    if(nextCity===city)commit();else void mapTransition.run(commit);
  }
  function closeDetail(){if(!mayLeave())return;selected=null;render();scrollToMap();}
  function mountPlaceEditor(form,actions,message){
    // Keep the form controls and their listeners intact; only the field area scrolls.
    const scroll=el("div","editor-scroll"),footer=el("footer","editor-footer");
    actions.classList.add("editor-footer-actions");
    actions.querySelector('button[type="submit"]').textContent="儲存";
    const cancel=button("取消","button button-outline",()=>placeDialog.querySelector(".dialog-header [data-close]").click());
    const remove=actions.querySelector(".button-danger");
    if(remove)actions.prepend(remove);
    actions.append(cancel);
    for(const child of [...form.childNodes])if(child!==actions&&child!==message)scroll.append(child);
    footer.append(message,actions);form.append(scroll,footer);
    placeBody.replaceChildren(form);openEditorAtTop(placeDialog);
  }
  function beginCityEdit(){
    if(!canEdit()||!loaded||!mayLeave())return;
    const form=el("form","map-place-modal-form city-create-form");
    const [nameWrap,name]=field("name","城市名稱",true);
    form.append(nameWrap);
    const [introWrap,cityIntro]=field("intro","城市介紹",false,true),[detailsWrap,cityDetails]=field("details","地理環境／重要地標",false,true);
    form.append(introWrap,detailsWrap);initMentionEditor(cityIntro);initMentionEditor(cityDetails);
    const section=el("section","industry-branch-editor city-region-editor"),heading=el("div","industry-branch-heading"),tabs=el("div","editor-text-tablist city-region-tablist"),list=el("div","city-region-rows");
    tabs.setAttribute("role","tablist");tabs.setAttribute("aria-label","城市區域分頁");
    const add=button("＋ 新增區域","button button-outline",()=>{if(busy)return;appendRegion({},true);changed();});
    heading.append(el("h3","","區域"),add);section.append(heading,tabs,list);form.append(section);
    const rows=[];let selectedRegion=0,regionSequence=0;
    const changed=()=>form.dispatchEvent(new Event("input",{bubbles:true}));
    function sync(){
      add.disabled=rows.length>=MAX_CITY_REGIONS;
      rows.forEach((row,i)=>{const active=i===selectedRegion,title=row.name.value.trim()||"區域 "+(i+1);row.title.textContent=title;row.tab.textContent=title;row.tab.title=title;row.tab.setAttribute("aria-selected",String(active));row.tab.tabIndex=active?0:-1;row.box.hidden=!active;row.remove.disabled=rows.length<=1;row.remove.setAttribute("aria-label","移除 "+title);});
    }
    function selectRegion(index,focusTab=false){
      if(!rows.length)return;
      preserveTabPosition(tabs,()=>{
        selectedRegion=(index+rows.length)%rows.length;sync();
        const row=rows[selectedRegion];revealTab(tabs,row.tab);if(focusTab)row.tab.focus({preventScroll:true});
      });
    }
    function appendRegion(value={},focus=false){
      if(rows.length>=MAX_CITY_REGIONS)return;
      const box=el("section","city-region-row"),top=el("div","industry-branch-heading"),title=el("h4"),tab=el("button");
      const id="city-region-"+(++regionSequence);tab.type="button";tab.id=id+"-tab";tab.setAttribute("role","tab");tab.setAttribute("aria-controls",id+"-panel");box.id=id+"-panel";box.setAttribute("role","tabpanel");box.setAttribute("aria-labelledby",tab.id);
      const [nameWrap,regionName]=field("regionName","區域名稱"),[introWrap,intro]=field("regionIntro","區域介紹",false,true),[detailsWrap,details]=field("regionDetails","地理環境／重要地標",false,true);
      intro.rows=details.rows=3;
      const remove=button("移除","button button-outline",()=>{
        if(busy||rows.length<=1)return;const i=rows.findIndex(r=>r.box===box);if(i<0)return;rows.splice(i,1);box.remove();tab.remove();selectedRegion=Math.min(i,rows.length-1);sync();changed();
      });
      top.append(title,remove);box.append(top,nameWrap,introWrap,detailsWrap);tabs.append(tab);list.append(box);
      regionName.value=value.name||"";initMentionEditor(intro);setMentionValue(intro,value.intro||"");initMentionEditor(details);setMentionValue(details,value.details||"");
      rows.push({box,title,tab,remove,name:regionName,intro,details});
      regionName.addEventListener("input",sync);
      tab.addEventListener("click",()=>selectRegion(rows.findIndex(r=>r.tab===tab)));
      tab.addEventListener("keydown",e=>{const i=rows.findIndex(r=>r.tab===tab),next=e.key==="ArrowRight"?i+1:e.key==="ArrowLeft"?i-1:e.key==="Home"?0:e.key==="End"?rows.length-1:null;if(next===null||e.isComposing)return;e.preventDefault();selectRegion(next,true);});
      if(focus){selectRegion(rows.length-1);regionName.focus({preventScroll:true});}else sync();
    }
    function readRegions(){return rows.map(r=>({name:r.name.value,intro:getMentionValue(r.intro),details:getMentionValue(r.details)}));}
    function writeRegions(values){
      list.replaceChildren();tabs.replaceChildren();rows.length=0;selectedRegion=0;
      const restored=values.slice(0,MAX_CITY_REGIONS);if(!restored.length)restored.push({});
      for(const value of restored)appendRegion(value);
      sync();
    }
    writeRegions(Array.from({length:DEFAULT_CITY_REGIONS},()=>({})));
    const actions=el("div","form-actions"),submit=el("button","button button-gold","儲存城市"),message=el("p","form-status");
    submit.type="submit";actions.append(submit);
    form.append(actions,message);
    const read=()=>({name:name.value,intro:getMentionValue(cityIntro),details:getMentionValue(cityDetails),regions:JSON.stringify(readRegions())});
    editing={form,signature:()=>JSON.stringify(read())};signature=editing.signature();
    editing.draft=bindTextDraft({form,key:draftKey("map",["new-city"]),read,write:values=>{
      name.value=values.name;setMentionValue(cityIntro,values.intro||"");setMentionValue(cityDetails,values.details||"");try{const regions=JSON.parse(values.regions);if(Array.isArray(regions))writeRegions(regions);}catch{}
    }});
    form.addEventListener("submit",async e=>{
      e.preventDefault();if(busy||!canEdit())return;
      let body;
      try{
        body=cityCreationPayload(name.value,readRegions(),getMentionValue(cityIntro),getMentionValue(cityDetails));
        if(directory().some(r=>!r.city&&r.name===body.name))throw Error("已有相同城市，請從該城市新增區域。");
      }catch(err){message.textContent=err.message;message.classList.add("error");return;}
      busy=true;submit.disabled=true;message.classList.remove("error");message.textContent="正在儲存…";
      try{
        const result=await api("/api/map-cities",{method:"POST",body});
        hiddenCities=hiddenCities.filter(n=>n!==body.name);saved=[...saved,...result.places];city=body.name;selected=null;mapZoom=defaultMapZoom();
        editing?.draft?.complete();resetEdit();render();status("城市及 "+body.regions.length+" 個區域已儲存。");
      }catch(err){message.textContent=err.message;message.classList.add("error");}finally{busy=false;submit.disabled=false;}
    });
    document.getElementById("mapPlaceEditorTitle").textContent="新增城市";mountPlaceEditor(form,actions,message);
  }
  function beginCityProfileEdit(place){
    if(!canEdit()||!loaded||!mayLeave())return;
    const form=el("form","map-place-modal-form"),[nameWrap,name]=field("name","城市名稱",true);
    name.value=place.name;name.readOnly=!!place.seed;form.append(nameWrap);
    const [introWrap,intro]=field("intro","城市介紹",false,true),[detailsWrap,details]=field("details","地理環境／重要地標",false,true);
    form.append(introWrap,detailsWrap);initMentionEditor(intro);initMentionEditor(details);setMentionValue(intro,place.intro||"");setMentionValue(details,place.details||"");
    const actions=el("div","form-actions"),submit=el("button","button button-gold","儲存城市"),message=el("p","form-status");
    submit.type="submit";actions.append(submit);
    const read=()=>({name:name.value,intro:getMentionValue(intro),details:getMentionValue(details)});
    editing={form,signature:()=>JSON.stringify(read())};signature=editing.signature();
    editing.draft=bindTextDraft({form,key:draftKey("map",["city",place.name]),read,write:values=>{if(!place.seed)name.value=values.name;setMentionValue(intro,values.intro);setMentionValue(details,values.details);}});
    const remove=button("刪除城市","button button-danger",async()=>{
      const count=directory().filter(p=>p.city===place.name).length;
      if(busy||!canEdit()||!confirm("確定刪除「"+place.name+"」及 "+count+" 個區域、城市地圖設定？人物、勢力、產業及事件資料不會刪除。此操作無法復原。"))return;
      busy=true;submit.disabled=remove.disabled=true;message.textContent="正在刪除…";
      try{
        await api("/api/map-cities",{method:"DELETE",body:{name:place.name}});
        saved=saved.filter(r=>r.city!==place.name&&(r.city||r.name!==place.name));hiddenCities=[...new Set([...hiddenCities,place.name])];artRecords.delete(place.name);cityOrder=cityOrder.filter(n=>n!==place.name);
        city="";selected=null;mapZoom=defaultMapZoom();editing?.draft?.complete();resetEdit();render();status("城市已刪除。");
      }catch(err){message.textContent=err.message;message.classList.add("error");}finally{busy=false;submit.disabled=remove.disabled=false;}
    });
    actions.append(remove);form.append(actions,message);
    form.addEventListener("submit",async e=>{
      e.preventDefault();if(busy||!canEdit())return;
      const body={...read(),name:name.value.trim(),city:"",type:place.type||""};
      if(!body.name||body.name===HIDDEN_CITY||/[\r\n]/.test(body.name)){message.textContent="城市名稱不正確。";return;}
      if(body.name!==place.name&&directory().some(p=>!p.city&&p.name===body.name)){message.textContent="已有相同城市。";return;}
      const renamed=body.name!==place.name;
      busy=true;submit.disabled=remove.disabled=true;message.textContent="正在儲存…";
      try{
        if(renamed){
          await api("/api/map-cities",{method:"PUT",body:{...body,oldName:place.name}});
          hiddenCities=[...new Set([...hiddenCities.filter(n=>n!==body.name),place.name])];cityOrder=cityOrder.map(n=>n===place.name?body.name:n);
          saved=saved.filter(r=>r.city||r.name!==place.name).map(r=>r.city===place.name?{...r,city:body.name}:r);
          const art=artRecords.get(place.name);if(art){artRecords.delete(place.name);artRecords.set(body.name,{...art,city:body.name});}
        }else await api("/api/map-places",{method:"POST",body});
        saved=[...saved.filter(r=>r.city||r.name!==body.name),{...body,saved:true}];city=body.name;selected=null;editing?.draft?.complete();resetEdit();render();status("城市已儲存。");
      }catch(err){message.textContent=err.message;message.classList.add("error");}finally{busy=false;submit.disabled=remove.disabled=false;}
    });
    document.getElementById("mapPlaceEditorTitle").textContent="編輯城市";mountPlaceEditor(form,actions,message);
  }
  function beginEdit(place=null){
    if(!canEdit()||!loaded||!mayLeave())return;
    const parent=place?.city??city;
    if(!parent)return;
    const label=place?"編輯"+place.name:"新增區域",form=el("form","map-place-modal-form");
    const [nameWrap,name]=field("name","區域名稱",true);
    name.value=place?.name||"";name.readOnly=!!place;form.append(nameWrap);
    form.append(el("p","record-meta","所屬城市："+parent));
    const [introWrap,intro]=field("intro","區域介紹",false,true);form.append(introWrap);initMentionEditor(intro);setMentionValue(intro,place?.intro||"");
    const [detailsWrap,details]=field("details","地理環境／重要地標",false,true);form.append(detailsWrap);initMentionEditor(details);setMentionValue(details,place?.details||"");
    const actions=el("div","form-actions"),submit=el("button","button button-gold","儲存地點"),message=el("p","form-status");
    submit.type="submit";actions.append(submit);
    const payload=()=>({name:name.value.trim(),city:parent,type:place?.type||"",intro:getMentionValue(intro),details:getMentionValue(details)});
    editing={form,signature:()=>JSON.stringify(payload())};signature=editing.signature();
    editing.draft=bindTextDraft({form,key:draftKey("map",place?["place",placeKey(place)]:["new",parent]),
      read:()=>({name:name.value,intro:getMentionValue(intro),details:getMentionValue(details)}),
      write:values=>{if(!place)name.value=values.name;setMentionValue(intro,values.intro);setMentionValue(details,values.details);}});
    if(place?.saved)actions.append(button(place.seed||place.discovered?"清除自訂設定":"刪除地點","button button-danger",async()=>{
      if(busy||!confirm("確定移除此地點的自訂資料？"))return;
      busy=true;try{await api("/api/map-places",{method:"DELETE",body:{name:place.name,city:place.city}});saved=saved.filter(r=>placeKey(r)!==placeKey(place));editing?.draft?.complete();resetEdit();if(!directory().some(r=>placeKey(r)===selected))selected=null;if(!directory().some(r=>!r.city&&r.name===city))city="";render();status("地點資料已移除。");}catch(e){message.textContent=e.message;}finally{busy=false;}
    }));
    form.append(actions,message);
    form.addEventListener("submit",async e=>{
      e.preventDefault();if(busy||!canEdit())return;
      const body=payload(),key=placeKey(body);
       if(!place&&directory().some(r=>placeKey(r)===key)){message.textContent="已有相同地點，請開啟該地點編輯。";return;}
      busy=true;submit.disabled=true;message.textContent="正在儲存…";
      try{await api("/api/map-places",{method:"POST",body});saved=[...saved.filter(r=>placeKey(r)!==key),{...body,saved:true}];editing?.draft?.complete();render();resetEdit();status("地點已儲存。");}
      catch(err){message.textContent=err.message;message.classList.add("error");}finally{busy=false;submit.disabled=false;}
    });
    document.getElementById("mapPlaceEditorTitle").textContent=label;mountPlaceEditor(form,actions,message);
  }
  function mapImage(root,places,current){
    const art=artwork(current?current.name:OVERVIEW_MAP_KEY);
    const overview=!current;
    const bounds=art?[0,0,art.width,art.height]:(current?.bounds||[0,0,WIDTH,HEIGHT]);
    const [x,y,w,h]=bounds;
    const frame=el("div","map-image-frame"),ratio=w/h,fit=mapFitRect(w,h,ratio);frame.style.aspectRatio=String(ratio);if(overview&&Array.isArray(art.markers))frame.classList.add("map-overview-custom");
    const scene=el("div","map-zoom-scene");frame.append(scene);
    const image=el("img","map-image");const source=art?art.src:"./map-three-cities-coast.webp";image.alt=current?current.name+"夜景地圖":"四城夜景地圖：京川市、臨港市、青陵市與檳州市";image.draggable=false;
    image.style.width=((art?art.width:WIDTH)/w*fit.width)+"%";image.style.height=((art?art.height:HEIGHT)/h*fit.height)+"%";image.style.left=(fit.left-x/w*fit.width)+"%";image.style.top=(fit.top-y/h*fit.height)+"%";
    scene.append(image);
    if(overview)for(const [name,[cx,cy]] of Object.entries(art.cityLabels||{})){
      if(hiddenCities.includes(name))continue;
      const cityLabel=el("span","map-static-city-label",name);
      cityLabel.style.left=cx/art.width*100+"%";cityLabel.style.top=cy/art.height*100+"%";
      scene.append(cityLabel);
    }
    for(const p of (current?places.filter(p=>p.city===current.name):places.filter(p=>p.city))){
      const marker=art?(artworkMarker(art,p.name,overview?p.city:undefined)):{left:(p.x-x)/w*100,top:(p.y-y)/h*100,width:96/w*100,height:36/h*100};
      if(!marker)continue;
      const hot=button(p.name,"map-hotspot"+(art?" map-city-label":"")+(marker.custom?" map-custom-label":"")+(overview?" map-overview-label":"")+(selected===placeKey(p)?" is-selected":""),()=>selectPlace(p,{toggle:true}));
      hot.style.left=(fit.left+marker.left/100*fit.width)+"%";hot.style.top=(fit.top+marker.top/100*fit.height)+"%";
      hot.style.width=(marker.width/100*fit.width)+"%";hot.style.height=(marker.height/100*fit.height)+"%";
      hot.setAttribute("aria-label","查看"+(p.city?p.city+"・":"")+p.name);hot.setAttribute("aria-expanded",String(selected===placeKey(p)));if(selected===placeKey(p))hot.setAttribute("aria-controls","mapPlaceDetail");hot.title=p.name;scene.append(hot);
    }
    frame.setAttribute("aria-busy","true");
    waitForMapArtwork(image,source,{
      onReady:()=>{frame.classList.add("map-art-ready");frame.setAttribute("aria-busy","false");},
      onError:()=>{frame.setAttribute("aria-busy","false");const message=el("div","map-art-error","地圖暫時無法載入");message.append(button("重新載入","button button-outline",render));frame.append(message);}
    });
    root.append(frame);
    // The frame is attached below; initialize after layout, including preserved zoom.
    requestAnimationFrame(()=>{if(frame.isConnected)installMapZoom(frame,scene,{initial:mapZoom,onChange:view=>{mapZoom=view;}});});
  }
  function closeCityOrder(){cityOrderDraft=null;render();}
  function openCityOrder(){
    if(!canEdit()||!loaded||pending||cityOrderDraft||!mayLeave())return;
    const items=mapCityOptions(directory()).map(place=>({...place,id:place.name}));
    if(items.length<2)return;
    search.value="";setMapSearchOpen(false,false);
    cityOrderDraft=orderPanel("調整城市順序",items,async names=>{
      await api("/api/map-cities/order",{method:"POST",body:{names}});
      cityOrder=names;closeCityOrder();status("城市順序已儲存。");
    },closeCityOrder,{kind:"map",renderItem:place=>{
      const card=el("button","map-city-order-card"),art=artwork(place.name);card.type="button";
      if(art?.src){const image=el("img","map-city-order-preview");image.src=art.src;image.alt=place.name+"地圖";image.loading="lazy";image.draggable=false;card.append(image);}
      else card.append(el("div","map-city-order-preview","尚未配置地圖"));
      card.append(el("h3","faction-name",place.name));return card;
    }});
    render();
  }
  function render(){
    onCounts?.();
    if(panel.hidden)return;
    if(!canEdit()&&editing)resetEdit();
    if(cityOrderDraft){
      if(canEdit()){if(!panel.contains(cityOrderDraft))panel.replaceChildren(cityOrderDraft);return;}
      cityOrderDraft=null;
    }
    const places=directory(),current=places.find(p=>!p.city&&p.name===city),place=places.find(p=>placeKey(p)===selected);
    const currentArt=current?artwork(current.name):null;
    const header=el("div","section-heading"),title=el("div","heading-title"),titleLine=el("div","title-line");titleLine.append(el("h2","",city||"雙城地圖"),searchToggle,searchPanel);title.append(titleLine);header.append(title);if(canEdit()&&loaded&&mapCityOptions(places).length>1)header.append(button("調整城市順序","button button-outline directory-order-button",openCityOrder));
    // Keep the navigation and fading content mounted when switching cities.
    if(panel.children.length===4&&panel.children[1]===searchResults&&panel.children[2]===nav&&panel.children[3]===mapContent)panel.firstElementChild.replaceWith(header);
    else panel.replaceChildren(header,searchResults,nav,mapContent);
    updateMapSearch();
    const options=[{name:"全地圖",value:""},...mapCityOptions(places).map(p=>({name:p.name,value:p.name}))],tabsSignature=JSON.stringify(options);
    if(tabsSignature!==cityTabsSignature){
      cityButtons.clear();cityTabs.replaceChildren();
      for(const p of options){const b=button(p.name,"",()=>selectCity(p.value));cityButtons.set(p.value,b);cityTabs.append(b);}
      cityTabsSignature=tabsSignature;
    }
    for(const [value,b] of cityButtons)b.setAttribute("aria-pressed",String(city===value));
    createActions.replaceChildren();
    mapContent.replaceChildren();
    if(canEdit()&&loaded){
      createActions.append(button("＋ 新增城市","button button-gold",beginCityEdit));
      if(current)createActions.append(button("＋ 新增區域","button button-outline",()=>beginEdit()));
    }
    if(error){const warning=el("div","notice",error);warning.append(button("重新載入","button button-outline",refresh));mapContent.append(warning);}

    if(artError){const warning=el("div","notice","地圖圖片設定載入失敗："+artError);warning.append(button("重新載入","button button-outline",refresh));mapContent.append(warning);}
    const map=el("section","map-board");
    if(!loaded&&!error){const loading=el("p","map-loading","正在載入地點設定…");loading.setAttribute("role","status");map.append(loading);}
    if(!current||currentArt)mapImage(map,places,current);
    else map.append(el("div","map-unmapped","尚未配置 "+current.name+" 的地圖"));
    mapContent.append(map);
    // Anchor the control to the board, not the transformed map layer.
    if(canEdit()&&loaded&&artLoaded){
      const edit=button(!current||currentArt?"編輯地圖":"上傳地圖","button button-gold map-edit-button",()=>{
        if(!mayLeave())return;
        const name=current?current.name:OVERVIEW_MAP_KEY;
        render();artEditor.open(name,directory(),artRecords.get(name));
      });
      map.append(edit);
    }
    const unmapped=mapUnmappedDistricts(places,current,currentArt);
    if(unmapped.length){
      const areas=el("section","map-area-selector group-panel"),heading=el("div","group-title");
      heading.append(el("span","",canEdit()?"尚未標記的區域":"行政區域"));
      areas.append(heading);const choices=el("div","map-area-grid");
      for(const area of unmapped){
        const b=button(area.name,"button button-outline",()=>selectPlace(area,{toggle:true}));b.setAttribute("aria-pressed",String(placeKey(area)===selected));choices.append(b);
      }
      areas.append(choices);mapContent.append(areas);
    }
    // A selected district replaces the city profile; deselecting restores it.
    const detailPlace=place||current;
    if(detailPlace)mapContent.append(placeDetail(detailPlace,!detailPlace.city));
  }
  function placeDetail(place,isCityProfile){
    const detail=el("section","map-place-detail inline-entry"),heading=el("div","map-detail-heading");
    detail.id=isCityProfile?"mapCityDetail":"mapPlaceDetail";detail.tabIndex=-1;detail.setAttribute("aria-label",place.name+"介紹");
    const titleBlock=el("div");titleBlock.append(el("h3","entry-name",place.name));const subtitle=place.city;if(subtitle)titleBlock.append(el("p","entry-type",subtitle));heading.append(titleBlock);
    const detailActions=el("div","map-detail-actions"),content=el("div","map-place-content");
    if(canEdit()&&loaded)detailActions.append(button("編輯"+(place.city?"區域":"城市"),"button button-gold",()=>isCityProfile?beginCityProfileEdit(place):beginEdit(place)));
    if(isCityProfile)content.id="mapCityDetailContent";
    detail.append(heading,content);
    for(const [label,value] of [[place.city?"區域介紹":"城市介紹",place.intro],["地理環境／重要地標",place.details]]){
      if(!isCityProfile&&!showArchiveField(value,canEdit()))continue;
      const section=el("section","section-block");section.append(el("h3","",label),richText(value||"尚未設定"));content.append(section);
    }
    appendMapBusinessRelations(content,place,directory(),data(),openRecord);
    if(detailActions.childElementCount)detail.append(detailActions);
    return detail;
  }
  function cancelAction(){
    if(panel.hidden)return false;
    if(editing){if(mayLeave()){render();panel.querySelector(".map-place-detail")?.focus({preventScroll:true});}return true;}
    if(!searchPanel.hidden||search.value){search.value="";setMapSearchOpen(false);return true;}
    if(mapZoom.scale>1){mapZoom=defaultMapZoom();render();return true;}
    if(selected){closeDetail();return true;}
    return false;
  }
  return {render,refresh,count:()=>loaded?mapCityOptions(directory()).length:null,mayLeave,directory,cancelAction,mayCloseArt:artEditor.mayClose,mayClosePlace};
}
