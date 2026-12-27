// Dedicated city illustrations are separate from the overview map's coordinates.
// Each plaque is calibrated in the native image's pixel coordinates.
export const CITY_MAP_ART={
  "京川市":{src:"./map-jingchuan-compact.webp",width:1672,height:860,plaques:{
    "雲麓":[595,241,176,60],"新原":[1249,226,170,56],"白巷":[356,461,160,55],
    "中城區":[894,452,175,56],"景山":[1374,440,161,54],"明溪":[388,640,171,55],
    "和光":[858,665,163,55],"東城區":[1262,595,166,55]
  }},
  "臨港市":{src:"./map-lingang-compact.webp",width:1672,height:817,plaques:{
    "長平":[343,69,149,52],"海晏":[952,91,148,52],"東岬":[1487,112,149,52],
    "舊城區":[565,198,150,52],"月灣":[899,238,146,52],"重港區":[274,324,151,52],
    "遠津":[476,423,145,51],"南埠":[728,422,146,52]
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

// The overview uses the very same compact twin-city pixels, with Qingling
// placed separately beyond the mountains. Locations are independent of saved records.
const overviewLayout={
  "京川市":{x:1258,y:0,w:1672,h:860},
  "臨港市":{x:1258,y:860,w:1672,h:817},
  "青陵市":{x:25,y:185,w:1120,h:630}
};
export const OVERVIEW_MAP_ART={
  src:"./map-three-cities-compact.webp",width:2930,height:1677,
  plaques:Object.fromEntries(Object.entries(overviewLayout).flatMap(([city,placement])=>{
    const art=CITY_MAP_ART[city],sx=placement.w/art.width,sy=placement.h/art.height;
    return Object.entries(art.plaques).map(([name,[x,y,w,h]])=>[name,[placement.x+x*sx,placement.y+y*sy,w*sx,h*sy]]);
  })),
  cityLabels:{"青陵市":[250,130],"京川市":[1510,98],"臨港市":[2605,1325]}
};
