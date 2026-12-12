import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const code=html.split('// ==== START HANDOFF ====')[1].split('// ==== END START HANDOFF ====')[0];
const id='00000000-0000-4000-8000-000000000011', key='hito_wo_yurusuna:play-start-handoff:v1:'+id;
const at=Date.parse('2026-12-06T14:59:59Z');
function make(rows, now, load) {
 const win={location:{origin:'https://chameleonjp-lab.github.io',pathname:'/hito_wo_yurusuna/'},
  navigator:{onLine:true},setTimeout:()=>1,clearTimeout(){},addEventListener(){},dispatchEvent(){},
  localStorage:{get length(){return rows.size},key:i=>[...rows.keys()][i],setItem:(k,v)=>rows.set(k,v),getItem:k=>rows.get(k)??null,removeItem:k=>rows.delete(k)}};
 // Instantiation of the production default is excluded; tests inject the controlled loader.
 const build=vm.runInNewContext(code.split('const commonPlayStartHandoff')[0]+';createPlayStartHandoff;', {window:win});
 return build(win,{now,load});
}
test('preserves same local UUID, historic timestamp and V1 route across reopen and missed ownership ack',async()=>{
 let time=at,seen=[],accept=false; const rows=new Map();
 const old=make(rows,()=>time,async()=>({recordPlayStart(){assert.fail('do not ask ambiguous pre-durable module to invent an ID')}}));
 old.record(id,at);await old.flush();
 assert.deepEqual(JSON.parse(rows.get(key)),{startedAt:at,legacyAttempted:true});
 time+=60_000;
 const current=make(rows,()=>time,async()=>({PLAY_START_DURABLE_HANDOFF:1,recordPlayStart:(slug,o)=>{seen.push([slug,JSON.parse(JSON.stringify(o))]);return accept}}));
 await current.flush();assert.ok(rows.has(key));
 assert.deepEqual(seen[0],['hito_wo_yurusuna',{id,mode:'default',startedAt:at,legacyOwned:true}]);
 accept=true;time+=60_000;await current.flush();
 assert.deepEqual(seen[0],seen[1]);assert.equal(rows.has(key),false);
});
test('delayed cancelled countdown cannot register a replaced or ended run',()=>{
 const game={receipt:{id},nextTimer:0,over:false};
 let current=game, callback, guard, now=at;const counted=[];
 const actual=html.slice(html.indexOf('function startGame(){'),html.indexOf('function countdown(done,'));
 const sandbox = {
   game:null,resultPayload:null, document:{getElementById:()=>({value:'Fixture'})},
   savePlayerName:n=>n, AudioFX:{unlock(){},play(){}}, newGame:()=>current,
   showScreen(){},lockHistory(){},closeSheet(){},updateNotice(){},updateHud(){},refreshUi(){},
   countdown:(cb,g)=>{callback=cb;guard=g},
   commonPlayStartHandoff:{record:(id,date)=>counted.push([id,date])},Date:{now:()=>now},
 };
 vm.runInNewContext(actual,sandbox);
 sandbox.startGame();
 assert.equal(guard(),true); assert.equal(counted.length,0);
 const oldCallback=callback, oldGuard=guard;
 sandbox.game=null;current={receipt:{id:id.replace('11','12')},over:false};
 sandbox.startGame();now+=4000;
 assert.equal(oldGuard(),false);
 oldCallback(); assert.equal(counted.length,0);
 assert.equal(guard(),true); callback();
 assert.deepEqual(counted,[[current.receipt.id,now]]);
});

for(const trigger of ['timer','pagehide'])test('repairs only local persistence while offline: '+trigger,()=>{
 const entries=new Map(), timers=new Map(), listeners=new Map(); let available=false,serial=0,imports=0;
 const win={navigator:{onLine:false},
  get localStorage(){if(!available)throw Error('temporarily unavailable');return {get length(){return entries.size},key:i=>[...entries.keys()][i],getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)};},
  setTimeout(fn){timers.set(++serial,fn);return serial;},clearTimeout:id=>timers.delete(id),
  addEventListener:(event,fn)=>listeners.set(event,fn),dispatchEvent(){}};
 const build=vm.runInNewContext(code.split('const commonPlayStartHandoff')[0]+';createPlayStartHandoff;', {window:win});
 const q=build(win,{enabled:true,load:async()=>{imports++;throw Error('offline');}});
 const original=at+981;
 q.record(id,original);assert.equal(entries.size,0);
 available=true;
 if(trigger==='timer')for(const [n,fn] of [...timers]){timers.delete(n);fn();}
 else listeners.get('pagehide')();
 assert.deepEqual(JSON.parse(entries.get(key)),{startedAt:original,legacyAttempted:true});
 assert.equal(timers.size,0);assert.equal(imports,0);
});
