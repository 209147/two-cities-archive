// All four dedicated city images are direct, unresampled crops of the same master artwork.
// Coordinates are centers in the approved 1536 × 1024 master image.
export const CITY_CROPS={
  "青陵市": {
    "src": "./map-qingling-four.webp",
    "rect": [
      0,
      52,
      480,
      240
    ],
    "markers": {
      "蒼梧": [
        242,
        103
      ],
      "茗香": [
        109,
        144
      ],
      "辭寧": [
        341,
        158
      ],
      "陵央": [
        224,
        182
      ],
      "棲霧": [
        78,
        204
      ],
      "文祥": [
        130,
        242
      ],
      "久駒": [
        224,
        247
      ],
      "落啼": [
        339,
        226
      ]
    }
  },
  "京川市": {
    "src": "./map-jingchuan-four.webp",
    "rect": [
      430,
      0,
      680,
      340
    ],
    "markers": {
      "雲麓": [
        638,
        74
      ],
      "新原": [
        904,
        64
      ],
      "白巷": [
        579,
        158
      ],
      "中城區": [
        776,
        144
      ],
      "景山": [
        974,
        149
      ],
      "明溪": [
        568,
        222
      ],
      "和光": [
        764,
        241
      ],
      "東城區": [
        929,
        220
      ]
    }
  },
  "臨港市": {
    "src": "./map-lingang-four.webp",
    "rect": [
      350,
      245,
      728,
      364
    ],
    "markers": {
      "長平": [
        550,
        314
      ],
      "海晏": [
        795,
        327
      ],
      "東岬": [
        1003,
        343
      ],
      "舊城區": [
        612,
        369
      ],
      "月灣": [
        821,
        398
      ],
      "重港區": [
        485,
        417
      ],
      "遠津": [
        609,
        463
      ],
      "南埠": [
        717,
        487
      ]
    }
  },
  "檳州市": {
    "src": "./map-binzhou-four.webp",
    "rect": [
      770,
      592,
      766,
      383
    ],
    "markers": {
      "望海": [
        1034,
        651
      ],
      "清嶼": [
        1201,
        632
      ],
      "帆汀": [
        1410,
        670
      ],
      "椰林": [
        944,
        759
      ],
      "華庭": [
        1175,
        731
      ],
      "白浦": [
        1394,
        809
      ],
      "南沙": [
        969,
        878
      ],
      "錦灣": [
        1194,
        831
      ]
    }
  }
};
const plaque=([x,y])=>[x,y,52,22];
export const CITY_MAP_ART=Object.fromEntries(Object.entries(CITY_CROPS).map(([city,{src,rect:[x,y,width,height],markers}])=>[city,{
  src,width,height,unlabelled:true,plaques:Object.fromEntries(Object.entries(markers).map(([name,[cx,cy]])=>[name,plaque([cx-x,cy-y])]))
}]));
export function cityMapArt(city){return Object.hasOwn(CITY_MAP_ART,city)?CITY_MAP_ART[city]:null;}
export function cityMapMarker(art,name,city){
  const marker=city&&art?.cityPlaques?art.cityPlaques[city]?.[name]:art?.plaques[name];
  if(!marker)return null;
  const [x,y,w,h]=marker;
  return {left:x/art.width*100,top:y/art.height*100,width:w/art.width*100,height:h/art.height*100,custom:!!art.unlabelled};
}
export function mapFitRect(width,height,ratio){
  const source=width/height,w=Math.min(100,source/ratio*100),h=Math.min(100,ratio/source*100);
  return {left:(100-w)/2,top:(100-h)/2,width:w,height:h};
}
const cityPlaques=Object.fromEntries(Object.entries(CITY_CROPS).map(([city,{markers}])=>[city,Object.fromEntries(Object.entries(markers).map(([name,point])=>[name,plaque(point)]))]));
export const OVERVIEW_MAP_ART={
  src:"./map-four-cities.webp",width:1536,height:1024,unlabelled:true,cityPlaques,
  plaques:Object.assign({},...Object.values(cityPlaques)),
  cityLabels:{"青陵市":[232,39],"京川市":[750,22],"臨港市":[900,486],"檳州市":[1248,563]}
};
