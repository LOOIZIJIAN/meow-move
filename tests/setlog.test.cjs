const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),root=__dirname+'/../app/src/main/assets/';
const M=require(root+'model.js'),T=require(root+'training.js'),G=require(root+'goals.js'),B=M.Measures;
const seed=require(root+'seed.json');
test('legacy upgrades retain the log and notification history, never revive retired collectibles',()=>{
 const legacy=M.clone(seed);
 legacy.preferences.theme='mint';
 legacy.preferences.catName='old';
 legacy.preferences.costume='classic';
 legacy.pet={ledger:[{id:'goal:g1',amount:20},{id:'training:one',amount:10}],furniture:['bowl']};
 const e=legacy.catalog[0];
 const g=G.upsert(legacy,{id:'g1',title:'test',muscle:e.muscle,exerciseIds:[e.id],kind:'total',targetReps:5,targetWeight:45,startDate:'2020-01-01',deadline:'2021-01-01'});
 legacy.sessions.push({id:'one',title:'log',muscles:[e.muscle],date:'2020-02-01',exercises:[{exerciseId:e.id,sets:[{id:'set',weight:50,reps:6,kind:'total',unit:'kg'}]}]});
 B.save(legacy,'2020-01-01',{weight:72});
 const original=M.clone(legacy);
 const fresh=M.migrate(M.validate(legacy));
 assert.equal(fresh.pet,undefined);assert.equal(fresh.preferences.catName,undefined);
 assert.ok(G.evaluate(fresh,g).attained);
 assert.deepEqual(T.observeGoals(fresh),[]);
 assert.deepEqual(fresh.notifiedGoals,['g1']);
 const repeated=M.merge(M.migrate(fresh),original).state;
 assert.equal(repeated.pet,undefined);
 for(const k of ['theme','costume','catName','paper','glassMaterial'])assert.equal(repeated.preferences[k],undefined);
 for(const k of ['goals','sessions','measures','catalog','templates'])assert.deepEqual(repeated[k],original[k]);
 assert.match(M.exportMarkdown(repeated),/^# Setlog/);
 assert.doesNotMatch(M.exportMarkdown(repeated),/猫粮|喵练|猫咪/);
});
test('the app ships no pet graphics or reward actions and new journals have no ledger',()=>{
 assert.equal(M.blank().pet,undefined);
 assert.equal(seed.pet,undefined);
 for(const n of ['feed','purchase','reward','balance','furniture','owned','SHOP'])assert.equal(T[n],undefined);
 for(const name of fs.readdirSync(root)){
  assert.doesNotMatch(name,/cat\.webp|mint-|crystal-|glass\.css/);
  if(!/\.(js|css|html)$/.test(name)||name==='lucide.min.js')continue;
  assert.doesNotMatch(fs.readFileSync(root+name,'utf8'),/猫粮|猫咪|喵练|猫窝|petRoom|petBuy|petFeed|petEquip|paw-print|mf-paw|mf-hero-cat|crystal-logo/);
 }
});
