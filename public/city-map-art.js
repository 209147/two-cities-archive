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
// Overview coordinates are independent of the four city-specific maps.
const overviewMarkers={
  "青陵市": {
    "蒼梧": [
      231,
      108
    ],
    "茗香": [
      108,
      139
    ],
    "辭寧": [
      331,
      158
    ],
    "陵央": [
      217,
      174
    ],
    "棲霧": [
      86,
      208
    ],
    "文祥": [
      139,
      235
    ],
    "久駒": [
      222,
      238
    ],
    "落啼": [
      307,
      225
    ]
  },
  "京川市": {
    "雲麓": [
      582,
      68
    ],
    "新原": [
      837,
      68
    ],
    "白巷": [
      521,
      157
    ],
    "中城區": [
      739,
      165
    ],
    "景山": [
      891,
      155
    ],
    "明溪": [
      544,
      233
    ],
    "和光": [
      732,
      235
    ],
    "東城區": [
      848,
      223
    ]
  },
  "臨港市": {
    "長平": [
      545,
      304
    ],
    "海晏": [
      748,
      301
    ],
    "東岬": [
      959,
      334
    ],
    "舊城區": [
      547,
      355
    ],
    "月灣": [
      743,
      379
    ],
    "重港區": [
      447,
      398
    ],
    "遠津": [
      533,
      445
    ],
    "南埠": [
      675,
      475
    ]
  },
  "檳州市": {
    "望海": [
      1021,
      539
    ],
    "清嶼": [
      1176,
      521
    ],
    "帆汀": [
      1374,
      556
    ],
    "椰林": [
      949,
      635
    ],
    "華庭": [
      1151,
      618
    ],
    "白浦": [
      1352,
      685
    ],
    "南沙": [
      965,
      727
    ],
    "錦灣": [
      1171,
      713
    ]
  }
};
const cityPlaques=Object.fromEntries(Object.entries(overviewMarkers).map(([city,markers])=>[city,Object.fromEntries(Object.entries(markers).map(([name,point])=>[name,plaque(point)]))]));
export const OVERVIEW_MAP_ART={
  src:"./map-four-cities-labelled.webp",width:1585,height:992,unlabelled:true,cityPlaques,
  plaques:Object.assign({},...Object.values(cityPlaques)),
  // City names are part of the supplied artwork; do not add duplicate overlay titles.
  cityLabels:{}
};
