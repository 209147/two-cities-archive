import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decodeMentions,encodeMentions,findMentions,suggestionQuery,updateRefs,findPlainLeaderMentions,leaderSuggestionQuery} from '../public/mentions.js';
const a={id:'11111111-1111-4111-8111-111111111111',name:'徐晏兮'};
const b={id:'22222222-2222-4222-8222-222222222222',name:'徐晏'};
test('direct names link to the exact longest matching name; headings and unknown names stay text',()=>{
  const input='# 人物介紹\n## 副標題\n傅敬年與 #徐晏兮 相識多年。 #陌生人';
  const saved=encodeMentions(input,[a,b]);
  assert.match(saved,new RegExp(a.id));
  assert.ok(saved.includes('# 人物介紹\n## 副標題'));
  assert.ok(saved.endsWith('#陌生人'));
  assert.equal(decodeMentions(saved,[a,b]).text,input);
  assert.equal(findMentions(input,[a,b]).length,1);
});
test('stored ID survives rename, edit and missing target',()=>{
  const saved=encodeMentions('與 #徐晏兮 相識',[a,b]);
  const renamed={...a,name:'徐宴兮'};
  const decoded=decodeMentions(saved,[renamed,b]);
  assert.equal(decoded.text,'與 #徐宴兮 相識');
  assert.equal(findMentions(decoded.text,[renamed,b],decoded.refs)[0].id,a.id);
  const next='多年以前，'+decoded.text;
  const refs=updateRefs(decoded.text,next,decoded.refs);
  assert.match(encodeMentions(next,[renamed,b],refs),new RegExp(a.id));
  const missing=decodeMentions(saved,[b]);
  assert.equal(missing.text,'與 #徐晏兮 相識');
  assert.equal(findMentions(missing.text,[b],missing.refs)[0].id,a.id);
});
test('same-name characters are selected by stable ID, not guessed',()=>{
  const duplicate={...b,name:a.name};
  assert.equal(encodeMentions('#徐晏兮',[a,duplicate]),'#徐晏兮');
  const refs=[{start:0,end:4,id:b.id,name:a.name}];
  assert.match(encodeMentions('#徐晏兮',[a,duplicate],refs),new RegExp(b.id));
});
test('suggestions work for # and partial names without intercepting heading syntax',()=>{
  assert.deepEqual(suggestionQuery('#',1),{start:0,end:1,query:''});
  assert.deepEqual(suggestionQuery('與 #徐',4),{start:2,end:4,query:'徐'});
  assert.equal(suggestionQuery('# 標題',4),null);
  assert.equal(suggestionQuery('##',2),null);
});
test('edited name removes obsolete pinned reference',()=>{
  const decoded=decodeMentions(encodeMentions('#徐晏兮',[a]),[a]);
  const refs=updateRefs(decoded.text,'#徐晏',decoded.refs);
  assert.equal(refs.length,0);
  assert.match(encodeMentions('#徐晏',[a,b],refs),new RegExp(b.id));
});
test('four archive types preserve typed IDs, disambiguate identical names, and survive rename',()=>{
  const faction={...a,kind:'faction'},industry={...b,kind:'industry',name:'瀾庭'},event={id:'33333333-3333-4333-8333-333333333333',kind:'event',name:'會議'};
  const targets=[a,faction,industry,event];
  assert.equal(encodeMentions('#徐晏兮',targets),'#徐晏兮');
  const pinned=[{start:0,end:4,id:faction.id,kind:'faction',name:faction.name}];
  const s=encodeMentions('#徐晏兮、#瀾庭、#會議',targets,pinned);
  assert.match(s,/\(faction:/);assert.match(s,/\(industry:/);assert.match(s,/\(event:/);
  const decoded=decodeMentions(s,[a,{...faction,name:'新勢力'},industry,event]);
  assert.equal(decoded.text,'#新勢力、#瀾庭、#會議');
  assert.deepEqual(decoded.refs.map(r=>r.kind),['faction','industry','event']);
  assert.equal(encodeMentions(decoded.text,[a,{...faction,name:'新勢力'},industry,event],decoded.refs).includes('(faction:'),true);
  assert.equal(decodeMentions(encodeMentions('#徐晏兮',[a]),[a,faction]).refs[0].kind,undefined);
});

test("plain leader names resolve only exact unique character matches and keep offsets",()=>{
  const input="徐晏兮、 徐晏，未知";
  assert.deepEqual(findPlainLeaderMentions(input,[a,b]),[
    {start:0,end:3,id:a.id,name:a.name},{start:5,end:7,id:b.id,name:b.name}
  ]);
  assert.equal(findPlainLeaderMentions("徐晏兮",[a,{...b,name:a.name}]).length,0);
  assert.equal(findPlainLeaderMentions("徐晏兮的好友、#徐晏兮",[a,b]).length,0);
  assert.equal(findPlainLeaderMentions("徐晏兮",[{...a,kind:"faction"}]).length,0);
});
test("leader suggestions accept plain names and replace the current delimited name",()=>{
  assert.deepEqual(leaderSuggestionQuery("徐晏",2),{start:0,end:2,query:"徐晏",plain:true});
  assert.deepEqual(leaderSuggestionQuery("徐晏兮、 傅敬年",6),{start:5,end:8,query:"傅",plain:true});
  assert.equal(leaderSuggestionQuery("#徐晏",3),null);
  assert.equal(leaderSuggestionQuery("徐晏兮、 ",5),null);
});
