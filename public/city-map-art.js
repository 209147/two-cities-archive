// Dedicated city illustrations are separate from the overview map's coordinates.
// Each plaque is calibrated in the native image's pixel coordinates.
export const CITY_MAP_ART={
  "京川市":{src:"./map-jingchuan.webp",width:1672,height:941,plaques:{
    "雲麓":[595,241,176,60],"新原":[1249,226,170,56],"白巷":[356,461,160,55],
    "中城區":[894,452,175,56],"景山":[1374,440,161,54],"明溪":[388,640,171,55],
    "和光":[858,665,163,55],"東城區":[1262,595,166,55]
  }},
  "臨港市":{src:"./map-lingang-four-links.webp",width:1672,height:941,plaques:{
    "長平":[343,193,149,52],"海晏":[952,215,148,52],"東岬":[1487,236,149,52],
    "舊城區":[565,322,150,52],"月灣":[899,362,146,52],"重港區":[274,448,151,52],
    "遠津":[476,547,145,51],"南埠":[728,546,146,52]
  }},
  "青陵市":{src:"./map-qingling.webp",width:1672,height:941,plaques:{
    "蒼梧":[995,183,184,56],"茗香":[466,277,182,56],"辭寧":[1381,329,190,56],
    "陵央":[898,427,203,60],"棲霧":[406,497,185,56],"文祥":[533,701,183,56],
    "久駒":[926,710,184,56],"落啼":[1324,633,184,56]
  }}
};
export function cityMapArt(city){return Object.hasOwn(CITY_MAP_ART,city)?CITY_MAP_ART[city]:null;}
export function cityMapMarker(art,name){
  const plaque=art?.plaques[name];
  if(!plaque)return null;
  const [x,y,w,h]=plaque;
  return {left:x/art.width*100,top:y/art.height*100,width:w/art.width*100,height:h/art.height*100};
}
