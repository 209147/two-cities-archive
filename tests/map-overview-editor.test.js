import test from 'node:test';
import assert from 'node:assert/strict';
import {OVERVIEW_MAP_KEY, overviewMarkerKey, defaultCityMarkers, resolveCityArtwork, artworkMarker} from '../public/map-art-editor.js';

test('overview starts from all 32 existing district positions',()=>{
  const markers=defaultCityMarkers(OVERVIEW_MAP_KEY);
  assert.equal(markers.length,32);
  assert.equal(new Set(markers.map(p=>p.name)).size,32);
  const art=resolveCityArtwork(OVERVIEW_MAP_KEY);
  assert.equal(art.src,'./map-four-cities-labelled.webp');
  for(const point of markers){
    const [city,name]=JSON.parse(point.name);
    const mark=artworkMarker(art,name,city);
    assert.equal(mark.left,point.x);
    assert.equal(mark.top,point.y);
  }
});

test('saved overview markers are separate from city maps and support duplicate district names',()=>{
  const before=artworkMarker(resolveCityArtwork('京川市'),'雲麓');
  const record={markers:[
    {name:overviewMarkerKey('京川市','雲麓'),x:21,y:31},
    {name:overviewMarkerKey('青陵市','雲麓'),x:40,y:50}
  ]};
  const art=resolveCityArtwork(OVERVIEW_MAP_KEY,record);
  assert.equal(artworkMarker(art,'雲麓','京川市').left,21);
  assert.equal(artworkMarker(art,'雲麓','青陵市').left,40);
  assert.equal(artworkMarker(art,'新原','京川市'),null);
  assert.deepEqual(artworkMarker(resolveCityArtwork('京川市'),'雲麓'),before);
  assert.equal(defaultCityMarkers('京川市').length,8);
});

test('an uploaded overview uses its own image and marker coordinates',()=>{
  const art=resolveCityArtwork(OVERVIEW_MAP_KEY,{src:'/api/map-art/image/example',width:2000,height:1000,markers:[{name:overviewMarkerKey('臨港市','月灣'),x:70,y:60}]});
  assert.equal(art.width,2000);
  assert.equal(art.height,1000);
  assert.equal(artworkMarker(art,'月灣','臨港市').top,60);
  assert.equal(artworkMarker(art,'月灣','臨港市').custom,true);
});
