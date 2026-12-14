import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function cut(from,to){
  const a=html.indexOf(from),b=html.indexOf(to,a+1);
  assert.ok(a>=0&&b>a,from);return html.slice(a,b);
}
function boot(){
  let now=0,id=0,next=0;
  const timers=new Map(),events=new Map(),starts=[];
  const noop=()=>{},el={classList:{add:noop,remove:noop}};
  const dom={getElementById:()=>el,hidden:false,visibilityState:'visible',
    addEventListener:(k,fn)=>events.set(k,fn),removeEventListener:(k,fn)=>{if(events.get(k)===fn)events.delete(k)}};
  const c={game:null,resultPayload:null,document:dom,window:dom,$:()=>el,T:{text:s=>s},
    savePlayerName:noop,AudioFX:{unlock:noop,play:noop},showScreen:noop,lockHistory:noop,
    closeSheet:noop,updateNotice:noop,updateHud:noop,refreshUi:noop,
    newGame:()=>({receipt:{id:++id},phase:'prep',nextTimer:10,gameTime:0,paused:false,speed:1,shots:[],floaters:[]}),
    commonPlayStartHandoff:{record:(k,t)=>starts.push([k,t])},
    Date:{now:()=>now},performance:{now:()=>now},clearTimeout:k=>timers.delete(k),
    setTimeout(fn,ms){timers.set(++next,{fn,at:now+ms});return next}};
  vm.runInNewContext([cut('function startGame(){','function startWave(){'),
    cut('function update(dt){','function finishWave(){'),
    cut('$("btnPause").onclick','$("btnSpeed").onclick')].join('\n'),c);
  c.startGame();
  function advance(ms){
    const until=now+ms;
    for(;;){
      const timer=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!timer||timer[1].at>until)break;
      timers.delete(timer[0]);now=timer[1].at;timer[1].fn();
    }
    now=until;
  }
  function emit(event){
    if(event==='hide'||event==='show'){
      dom.hidden=event==='hide';dom.visibilityState=dom.hidden?'hidden':'visible';
      event='visibilitychange';
    }
    events.get(event)?.({type:event});
  }
  return {c,advance,emit,starts,pause:el.onclick,latest:()=>[...timers.values()].at(-1)?.fn};
}
for(const [leave,back,at] of [['hide','show',640],['hide','show',2399],['pagehide','pageshow',2000],['pause','resume',2399]]){
  test(leave+' at '+at+'ms preserves remaining countdown and actual start time',()=>{
    const {c,advance,emit,starts,pause,latest}=boot();
    advance(at);const stale=latest();
    leave==='pause'?pause():emit(leave);
    advance(8000);assert.deepEqual(starts,[]);
    back==='resume'?pause():(emit(back),emit(back));
    stale();advance(2399-at);assert.deepEqual(starts,[]);
    advance(1);assert.deepEqual(starts,[[1,10400]]);
    pause();emit('hide');emit('show');pause();advance(6000);
    assert.deepEqual(starts,[[1,10400]]);
  });
}
test('preparation clock is not spent during countdown',()=>{
  const {c,advance,starts}=boot();
  c.update(.05);assert.equal(c.game.nextTimer,10);assert.equal(c.game.gameTime,0);
  advance(2400);assert.deepEqual(starts,[[1,2400]]);
});
test('pause survives return; old pending callback cannot claim a replacement',()=>{
  const {c,advance,emit,pause,starts,latest}=boot();
  advance(2300);const old=latest();pause();emit('hide');emit('show');advance(3000);
  assert.deepEqual(starts,[]);
  c.game.over=true;c.startGame();old();advance(2400);assert.deepEqual(starts,[[2,7700]]);
});
