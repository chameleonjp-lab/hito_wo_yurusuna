const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {resolve}=require('node:path');
const {chromium,webkit}=require('playwright');
const origin='https://chameleonjp-lab.github.io';
const begin=Date.parse('2026-12-06T14:59:59Z');
const id='93f1e99b-1546-4a6f-8870-001123456789';
const modernId='93f1e99b-1546-4a6f-8870-001123456790';
const root=resolve(__dirname,'..');
const dbName='chameleonjp-lab:pre-client-start-backup:v1:hito_wo_yurusuna';
async function main(){
 const engine=process.env.BROWSER_ENGINE==='webkit'?webkit:chromium;
 const browser=await (engine===webkit?webkit.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}));
 const context=await browser.newContext({serviceWorkers:'block'});
 const unexpected=[];
 try{
  const source=await readFile(resolve(root,'index.html'),'utf8');
  const start=source.indexOf('const slug = "hito_wo_yurusuna";');
  const finish=source.indexOf('const commonPlayStartHandoff = createPlayStartHandoff(window, { batchEnabled:false });',start);
  assert.ok(start>=0 && finish>start);
  const body=source.slice(start,finish);
  const html=`<script type="module">
   const createFixture=(() => {${body}
     return createPlayStartHandoff;
   })();
   window.calls=[];window.confirmed=[];window.loads=0;window.events={timers:0};window.backupRetryCallbacks=[];window.localRecoveryCallbacks=[];
   window.handoff=createFixture({
    get localStorage(){if(window.denied)throw new DOMException('fixture denies storage','SecurityError');return window.localStorage;},
    get indexedDB(){
      if(window.deniedBackupProperty)throw new DOMException("fixture denies access to the backup API","SecurityError");
      return window.noBackupAPI?undefined:{open(...args){
      if(args[0]===${JSON.stringify(dbName)}&&window.failBackupScan>0){
        window.backupReadRefusals=(window.backupReadRefusals||0)+1;
        throw new DOMException("fixture temporarily blocks a backup read","InvalidStateError");
      }
      return indexedDB.open(...args);
    }};},crypto,navigator:{locks:window.navigator.locks,get onLine(){return !window.offline;}},document,
    addEventListener:window.addEventListener.bind(window),dispatchEvent:window.dispatchEvent.bind(window),
    clearTimeout(){},setTimeout(fn,ms){window.events.timers++;if(window.captureReadTimers)window.backupRetryCallbacks.push({fn,ms});if(window.captureLocalRecovery)window.localRecoveryCallbacks.push({fn,ms});return 1;},
   },{enabled:true,now:()=>window.clock,
      load:async()=>{
       window.loads++;
       if(window.pauseImport) await new Promise(resolve=>window.resumeImport=resolve);
       if(window.flaky && window.loads===1) throw new Error("Fixture first import stalled");
       const recordPlayStart=(slug,options)=>{
        const receipt={slug,options};window.calls.push(receipt);
        if(options.id===window.heldId){
         if(window.finishAck) return false;
         return new Promise(resolve=>window.finishAck=resolve);
        }
        if(options.id===window.deferId)throw Error('isolated receipt failure');
        if(!window.acknowledge)return false;
        window.confirmed.push(receipt);return true;
       };
       if(window.modern)recordPlayStart.durable=async (slug,options)=>{
         window.calls.push({slug,options});
         const committed=window.pauseImport || await new Promise(resolve=>window.finishSharedSave=resolve);
         if(committed)window.confirmed.push({slug,options});
         return committed;
       };
       return {PLAY_START_DURABLE_HANDOFF:1,recordPlayStart};
      }
   });
   </script>`;
  await context.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin===origin){
    if(u.pathname==='/fixture')return route.fulfill({contentType:'text/html',body:html});
    if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
   }
   unexpected.push(u.href);return route.abort();
  });
  await context.addInitScript(({begin})=>{
   const p=new URLSearchParams(location.search);
   window.denied=p.has('denied');
   window.offline=p.has('offline');
   window.acknowledge=!p.has('later');
   window.modern=p.has('modern');
   window.flaky=p.has('flaky');
   window.pauseImport=p.has('pauseImport');
   window.noBackupAPI=p.has('noBackupAPI');
   window.deniedBackupProperty=p.has('deniedBackupProperty');
   window.captureReadTimers=p.has('failBackupScan');
   window.failBackupScan=window.captureReadTimers?1:0;
   window.blockProbe=p.has('blockProbe');
   if(window.blockProbe){
     const get=IDBObjectStore.prototype.get;
     IDBObjectStore.prototype.get=function(...args){
       if(window.blockProbe&&this.name==='receipts'&&this.transaction.db.name==='chameleonjp-lab:pre-client-start-backup:v1:hito_wo_yurusuna')
         throw new DOMException('fixture blocks point read','InvalidStateError');
       return get.apply(this,args);
     };
   }
   window.clock=begin+(p.has('later')?120000:0);
  },{begin});
  async function open(query,settle=true){const page=await context.newPage();await page.goto(origin+'/fixture?'+query);await page.waitForFunction(()=>window.handoff);if(settle)await page.evaluate(()=>window.handoff.flush());return page;}
  const empty=await open('denied');
  assert.deepEqual(await empty.evaluate(()=>({calls,loads})),{calls:[],loads:0});
  await empty.close();

  const localOnly=await open('noBackupAPI');
  assert.deepEqual(await localOnly.evaluate(()=>({loads,calls})),{loads:0,calls:[]});
  const localOnlyID='93f1e99b-1546-4a6f-8870-001123456792';
  await localOnly.evaluate(async id=>{handoff.record(id);await handoff.flush();},localOnlyID);
  assert.deepEqual(await localOnly.evaluate(()=>confirmed),
    [{slug:'hito_wo_yurusuna',options:{id:localOnlyID,mode:'default',startedAt:begin,legacyOwned:true}}]);
  assert.equal(await localOnly.evaluate(id=>localStorage.getItem('hito_wo_yurusuna:play-start-handoff:v1:'+id),localOnlyID),null);
  await localOnly.close();

  const repairId='93f1e99b-1546-4a6f-8870-001123456776';
  const repairKey='hito_wo_yurusuna:play-start-handoff:v1:'+repairId;
  const repair=await open('denied&offline&deniedBackupProperty');
  await repair.evaluate(async ({id,startedAt})=>{
   window.captureLocalRecovery=true;
   handoff.record(id,startedAt);
   await handoff.flush();
  },{id:repairId,startedAt:begin+981});
  await repair.waitForFunction(()=>localRecoveryCallbacks.length===1);
  const restored=await repair.evaluate(({repairKey,begin})=>{
   if(localStorage.getItem(repairKey)!==null)throw Error('receipt was unexpectedly durable before recovery');
   window.denied=false;
   const timer=localRecoveryCallbacks.shift();
   window.clock=begin+2000;
   timer.fn();
   return {receipt:JSON.parse(localStorage.getItem(repairKey)),loads,calls};
  },{repairKey,begin});
  assert.deepEqual(restored,{receipt:{startedAt:begin+981,legacyAttempted:true},loads:0,calls:[]});
  await repair.close();
  const repairReopened=await open('offline&noBackupAPI');
  assert.deepEqual(await repairReopened.evaluate(key=>JSON.parse(localStorage.getItem(key)),repairKey),restored.receipt);
  await repairReopened.evaluate(key=>localStorage.removeItem(key),repairKey);
  await repairReopened.close();


  const deniedKeyID='93f1e99b-1546-4a6f-8870-001123456791';
  const deniedKey='hito_wo_yurusuna:play-start-handoff:v1:'+deniedKeyID;
  const propertySource=await open('denied&offline');
  await propertySource.evaluate(async({id,key,begin})=>{
    handoff.record(id);await handoff.flush();
    localStorage.setItem(key,JSON.stringify({startedAt:begin+2000,legacyAttempted:false}));
  },{id:deniedKeyID,key:deniedKey,begin});
  const propertyDenied=await open('deniedBackupProperty&failBackupScan');
  assert.deepEqual(await propertyDenied.evaluate(()=>({loads,calls,delays:backupRetryCallbacks.map(t=>t.ms)})),
    {loads:0,calls:[],delays:[15_000]},'a throwing storage property is not the same as an absent API');
  await propertyDenied.evaluate(()=>{
    const timer=backupRetryCallbacks.shift();window.clock+=timer.ms;
    window.failBackupScan=0;window.deniedBackupProperty=false;void timer.fn();
  });
  await propertyDenied.evaluate(()=>handoff.flush());
  assert.deepEqual(await propertyDenied.evaluate(()=>calls),[]);
  assert.equal(await propertyDenied.evaluate(key=>JSON.parse(localStorage.getItem(key)).startedAt,deniedKey),begin+2000);
  await propertySource.evaluate(key=>localStorage.removeItem(key),deniedKey);
  await propertySource.close();await propertyDenied.close();
  const propertyRecovery=await open('denied&modern',false);
  await propertyRecovery.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await propertyRecovery.evaluate(async()=>{finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await propertyRecovery.evaluate(()=>confirmed),
    [{slug:'hito_wo_yurusuna',options:{id:deniedKeyID,mode:'default',startedAt:begin,legacyOwned:true}}]);
  await propertyRecovery.close();

  const readId='93f1e99b-1546-4a6f-8870-001123456797';
  const beforeRead=await open('denied&offline');
  await beforeRead.evaluate(async id=>{handoff.record(id);await handoff.flush();},readId);
  await beforeRead.close();
  const readRetry=await open('denied&modern&failBackupScan',false);
  await readRetry.waitForFunction(()=>window.backupRetryCallbacks.length===1);
  assert.deepEqual(await readRetry.evaluate(()=>({loads,calls,delays:backupRetryCallbacks.map(t=>t.ms)})),
    {loads:0,calls:[],delays:[15_000]});
  await readRetry.evaluate(async()=>{
    for(const name of ['pageshow','online','visibilitychange','online'])window.dispatchEvent(new Event(name));
    await handoff.flush();
  });
  assert.deepEqual(await readRetry.evaluate(()=>({refusals:backupReadRefusals,queued:backupRetryCallbacks.length,calls: calls.length})),
    {refusals:1,queued:1,calls:0},'repeated lifecycle events must not bypass the local retry wait');
  await readRetry.evaluate(()=>{const timer=backupRetryCallbacks.shift();window.clock+=timer.ms;window.failBackupScan=0;void timer.fn();});
  await readRetry.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await readRetry.evaluate(async()=>{finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await readRetry.evaluate(()=>confirmed),
    [{slug:'hito_wo_yurusuna',options:{id:readId,mode:'default',startedAt:begin,legacyOwned:true}}]);
  await readRetry.close();

  const offlineId='93f1e99b-1546-4a6f-8870-001123456794';
  const beforeOffline=await open('denied&offline');
  await beforeOffline.evaluate(async id=>{handoff.record(id);await handoff.flush();},offlineId);
  await beforeOffline.close();
  const switching=await open('denied&modern&failBackupScan',false);
  await switching.waitForFunction(()=>window.backupRetryCallbacks.length===1);
  await switching.evaluate(async()=>{
    window.offline=true;
    const timer=backupRetryCallbacks.shift();
    window.clock+=timer.ms;
    window.failBackupScan=0;
    void timer.fn();
    await handoff.flush();
  });
  assert.deepEqual(await switching.evaluate(()=>({loads,calls,delays:backupRetryCallbacks.map(t=>t.ms)})),
    {loads:0,calls:[],delays:[]},'a successful local read is not permission to send while offline');
  await switching.evaluate(()=>{window.offline=false;window.dispatchEvent(new Event('online'));});
  await switching.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await switching.evaluate(async()=>{finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await switching.evaluate(()=>confirmed),
    [{slug:'hito_wo_yurusuna',options:{id:offlineId,mode:'default',startedAt:begin,legacyOwned:true}}]);
  await switching.close();

  const initialOfflineId='93f1e99b-1546-4a6f-8870-001123456793';
  const coldSource=await open('denied&offline');
  await coldSource.evaluate(async id=>{handoff.record(id);await handoff.flush();},initialOfflineId);
  await coldSource.close();
  const cold=await open('denied&modern&offline&failBackupScan');
  assert.deepEqual(await cold.evaluate(()=>({calls,delays:backupRetryCallbacks.map(t=>t.ms)})),
    {calls:[],delays:[]});
  await cold.evaluate(()=>{window.failBackupScan=0;window.offline=false;window.dispatchEvent(new Event('online'));});
  await cold.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await cold.evaluate(async()=>{finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await cold.evaluate(()=>confirmed),
    [{slug:'hito_wo_yurusuna',options:{id:initialOfflineId,mode:'default',startedAt:begin,legacyOwned:true}}]);
  await cold.close();

  const dualId='93f1e99b-1546-4a6f-8870-001123456780';
  const dualSource=await open('denied&offline');
  await dualSource.evaluate(async id=>{handoff.record(id);await handoff.flush();},dualId);
  await dualSource.close();
  const dual=await open('denied&modern&flaky&failBackupScan',false);
  await dual.waitForFunction(()=>window.backupRetryCallbacks.length===1);
  await dual.evaluate(async()=>{
    const timer=backupRetryCallbacks.shift();window.clock+=timer.ms;
    window.failBackupScan=0;void timer.fn();
  });
  await dual.waitForFunction(()=>window.backupRetryCallbacks.length>0);
  const firstAttempt=await dual.evaluate(()=>({loads,calls,delays:backupRetryCallbacks.map(t=>t.ms)}));
  assert.equal(firstAttempt.loads,1);
  assert.deepEqual(firstAttempt.calls,[]);
  assert.deepEqual(firstAttempt.delays,[30_000]);
  await dual.evaluate(()=>{const timer=backupRetryCallbacks.shift();window.clock+=timer.ms;void timer.fn();});
  await dual.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await dual.evaluate(async()=>{finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await dual.evaluate(()=>confirmed),
    [{slug:'hito_wo_yurusuna',options:{id:dualId,mode:'default',startedAt:begin,legacyOwned:true}}]);
  await dual.close();

  const limitId='93f1e99b-1546-4a6f-8870-001123456798';
  const beforeLimit=await open('denied&offline');
  await beforeLimit.evaluate(async id=>{handoff.record(id);await handoff.flush();},limitId);
  await beforeLimit.close();
  const exhausted=await open('denied&modern&failBackupScan',false);
  for(const ms of [15_000,30_000,60_000]){
    await exhausted.waitForFunction(()=>window.backupRetryCallbacks.length===1);
    assert.deepEqual(await exhausted.evaluate(()=>backupRetryCallbacks.map(t=>t.ms)),[ms]);
    await exhausted.evaluate(async()=>{
      const timer=backupRetryCallbacks.shift();window.clock+=timer.ms;void timer.fn();
      await handoff.flush(); // join the IndexedDB attempt before checking the next delay
    });
  }
  assert.deepEqual(await exhausted.evaluate(()=>({loads,calls,delays:backupRetryCallbacks.map(t=>t.ms)})),
    {loads:0,calls:[],delays:[]});
  await exhausted.close();
  const laterRead=await open('denied&modern',false);
  await laterRead.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await laterRead.evaluate(async()=>{finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await laterRead.evaluate(()=>confirmed),
    [{slug:'hito_wo_yurusuna',options:{id:limitId,mode:'default',startedAt:begin,legacyOwned:true}}]);
  await laterRead.close();

  const ambiguousId='93f1e99b-1546-4a6f-8870-001123456799';
  const localKey='hito_wo_yurusuna:play-start-handoff:v1:'+ambiguousId;
  const sourceAmbiguous=await open('denied&offline');
  await sourceAmbiguous.evaluate(async ({id,key,begin})=>{
    handoff.record(id);await handoff.flush();
    localStorage.setItem(key,JSON.stringify({startedAt:begin+2000,legacyAttempted:false}));
  },{id:ambiguousId,key:localKey,begin});
  const ambiguous=await open('failBackupScan');
  assert.deepEqual(await ambiguous.evaluate(()=>({loads,calls,delays:backupRetryCallbacks.map(t=>t.ms)})),
    {loads:0,calls:[],delays:[15_000]},'do not offer the local copy when the backup is unreadable');
  await ambiguous.evaluate(()=>{const timer=backupRetryCallbacks.shift();window.clock+=timer.ms;window.failBackupScan=0;void timer.fn();});
  await ambiguous.evaluate(()=>handoff.flush());
  assert.deepEqual(await ambiguous.evaluate(()=>calls),[],'both copies conflict even after read recovery');
  assert.equal(await ambiguous.evaluate(key=>JSON.parse(localStorage.getItem(key)).startedAt,localKey),begin+2000);
  // Remove the conflicting value only in this isolated browser fixture; the
  // separate real receipt must still be available after reopening.
  await sourceAmbiguous.evaluate(key=>localStorage.removeItem(key),localKey);
  await sourceAmbiguous.close();await ambiguous.close();
  const preserved=await open('denied&modern',false);
  await preserved.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await preserved.evaluate(async()=>{finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await preserved.evaluate(()=>confirmed),
    [{slug:'hito_wo_yurusuna',options:{id:ambiguousId,mode:'default',startedAt:begin,legacyOwned:true}}]);
  await preserved.close();

  const first=await open('denied&offline');
  await first.evaluate(async id=>{handoff.record(id);await handoff.flush();},id);
  assert.deepEqual(await first.evaluate(()=>({calls,loads})),{calls:[],loads:0});
  await first.close();

  const resumed=await open('denied&later');
  const stored=page=>page.evaluate(async name=>{
   const req=indexedDB.open(name);
   const db=await new Promise((r,j)=>{req.onsuccess=()=>r(req.result);req.onerror=()=>j(req.error);});
   try{
    const q=db.transaction('receipts','readonly').objectStore('receipts').getAll();
    return await new Promise((r,j)=>{q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error);});
   }finally{db.close();}
  },dbName);
  assert.deepEqual((await stored(resumed)).map(JSON.parse),[{startedAt:begin,legacyAttempted:true}]);
  assert.deepEqual(await resumed.evaluate(()=>({calls,timers:events.timers})),{calls:[],timers:0});
  await resumed.evaluate(async()=>{
     window.denied=false;
     window.dispatchEvent(new Event('online'));
     await handoff.flush();
  });
  const receipt={slug:'hito_wo_yurusuna',options:{id,mode:'default',startedAt:begin,legacyOwned:true}};
  assert.deepEqual(await resumed.evaluate(()=>({calls,confirmed})),{calls:[receipt],confirmed:[]});
  assert.equal((await stored(resumed)).length,1,'no durable acknowledgment means backup stays');
  await resumed.evaluate(async()=>{
    window.acknowledge=true;
    await handoff.flush(); // immediate retry must respect backoff
  });
  assert.equal(await resumed.evaluate(()=>calls.length),1);
  await resumed.evaluate(async()=>{window.clock+=61_000;await handoff.flush();});
  assert.deepEqual(await resumed.evaluate(()=>({calls,confirmed})),{calls:[receipt,receipt],confirmed:[receipt]});
  assert.equal((await stored(resumed)).length,0);
  await resumed.close();
  const cleared=await open('later');
  assert.deepEqual(await cleared.evaluate(()=>({calls,loads})),{calls:[],loads:0});
  await cleared.close();
  const restricted=await open('denied&offline');
  await restricted.evaluate(async id=>{handoff.record(id);await handoff.flush();},modernId);
  await restricted.close();
  const modern=await open('denied&later&modern',false);
  await modern.waitForFunction(()=>typeof window.finishSharedSave==='function');
  assert.equal((await stored(modern)).length,1,'the sender must preserve its copy while the shared write is pending');
  const modernReceipt={slug:'hito_wo_yurusuna',options:{id:modernId,mode:'default',startedAt:begin,legacyOwned:true}};
  await modern.evaluate(async()=>{window.finishSharedSave(false);await handoff.flush();});
  assert.equal((await stored(modern)).length,1,'a shared write failure does not acknowledge or remove the original');
  await modern.waitForFunction(()=>events.timers>0,undefined,{timeout:5000});
  await modern.evaluate(()=>{window.clock+=61_000;void handoff.flush();});
  await modern.waitForFunction(()=>calls.length===2);
  await modern.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await modern.evaluate(()=>({calls,confirmed,denied})),{calls:[modernReceipt,modernReceipt],confirmed:[modernReceipt],denied:true});
  assert.equal((await stored(modern)).length,0,'a committed shared write permits removing only the old copy');
  await modern.close();
  {
  // Tab B has already read the backup, but A commits before B acquires
  // the per-ID lock. The old cached receipt must not be transferred again.
  const raceId='93f1e99b-1546-4a6f-8870-0011234567c5';
  const seedRace=await open('denied&offline');
  await seedRace.evaluate(async id=>{handoff.record(id);await handoff.flush();},raceId);
  await seedRace.close();
  const stale=await open('denied&later&modern&pauseImport',false);
  await stale.waitForFunction(()=>typeof window.resumeImport==='function');
  const owner=await open('denied&later&modern',false);
  await owner.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await owner.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await owner.evaluate(()=>confirmed),[{slug:'hito_wo_yurusuna',options:{id:raceId,mode:'default',legacyOwned:true,startedAt:begin}}]);
  assert.deepEqual(await stored(owner),[]);
  await stale.evaluate(async()=>{window.resumeImport();await handoff.flush();});
  assert.deepEqual(await stale.evaluate(()=>calls),[],'stale tab must not submit the receipt after a different tab commits it');
  await owner.close();
  await stale.close();
  // A different value under the same key cannot be assumed to be the
  // previously read start. Retain it untouched and let a fresh tab read it.
  const conflictId='93f1e99b-1546-4a6f-8870-0011234567c6';
  const seedConflict=await open('denied&offline');
  await seedConflict.evaluate(async id=>{handoff.record(id);await handoff.flush();},conflictId);
  const conflicted=await open('denied&later&modern&pauseImport',false);
  await conflicted.waitForFunction(()=>typeof window.resumeImport==='function');
  const updated={startedAt:begin+1000,legacyAttempted:true};
  await seedConflict.evaluate(async ({name,id,value})=>{
    const req=indexedDB.open(name);
    const db=await new Promise((r,j)=>{req.onsuccess=()=>r(req.result);req.onerror=()=>j(req.error);});
    try {
      await new Promise((r,j)=>{
        const tx=db.transaction('receipts','readwrite');
        tx.oncomplete=r;tx.onabort=()=>j(tx.error);
        tx.objectStore('receipts').put(JSON.stringify(value),id);
      });
    } finally {db.close();}
  },{name:dbName,id:conflictId,value:updated});
  await conflicted.evaluate(async()=>{window.resumeImport();await handoff.flush();});
  assert.deepEqual(await conflicted.evaluate(()=>calls),[],'a changed on-disk identity must not use a stale snapshot');
  assert.deepEqual((await stored(seedConflict)).map(JSON.parse),[updated]);
  await conflicted.close();
  await seedConflict.close();
  const fresh=await open('denied&later&modern',false);
  await fresh.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await fresh.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await fresh.evaluate(()=>confirmed),[{slug:'hito_wo_yurusuna',options:{id:conflictId,mode:'default',legacyOwned:true,startedAt:begin+1000}}]);
  assert.deepEqual(await stored(fresh),[]);
  await fresh.close();
  console.log('PASS '+(engine===webkit?'WebKit':'Chromium')+': stale-tab commit not reissued; changed receipt kept and handed off by a fresh tab.');
  const unreadId='93f1e99b-1546-4a6f-8870-0011234567c7';
  const seedUnread=await open('denied&offline');
  await seedUnread.evaluate(async id=>{handoff.record(id);await handoff.flush();},unreadId);
  await seedUnread.close();
  const unread=await open('denied&later&modern&blockProbe');
  assert.deepEqual(await unread.evaluate(()=>calls),[],'a read failure is not a proof of absence');
  assert.deepEqual((await stored(unread)).map(JSON.parse),[{startedAt:begin,legacyAttempted:true}]);
  await unread.evaluate(()=>{window.blockProbe=false;window.clock+=61_000;void handoff.flush();});
  await unread.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await unread.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await unread.evaluate(()=>confirmed),[{slug:'hito_wo_yurusuna',options:{id:unreadId,mode:'default',legacyOwned:true,startedAt:begin}}]);
  assert.deepEqual(await stored(unread),[]);
  await unread.close();
  console.log('PASS '+(engine===webkit?'WebKit':'Chromium')+': locked point-read failure retains the receipt until the next successful handoff.');
  }
  {
  const localRaceId='93f1e99b-1546-4a6f-8870-0011234567d1';
  const seedLocal=await open('offline');
  await seedLocal.evaluate(async id=>{handoff.record(id);await handoff.flush();},localRaceId);
  await seedLocal.close();
  const staleLocal=await open('pauseImport',false);
  await staleLocal.waitForFunction(()=>typeof window.resumeImport==='function');
  const firstLocal=await open('');
  assert.deepEqual(await firstLocal.evaluate(()=>confirmed),[{slug:'hito_wo_yurusuna',options:{id:localRaceId,mode:'default',startedAt:begin,legacyOwned:true}}]);
  await staleLocal.evaluate(async()=>{window.resumeImport();await handoff.flush();});
  assert.deepEqual(await staleLocal.evaluate(()=>calls),[],'a second tab must not recreate the acknowledged localStorage receipt');
  await firstLocal.close();
  await staleLocal.close();
  console.log('PASS '+(engine===webkit?'WebKit':'Chromium')+': stale LocalStorage receipt is not re-created after confirmed handoff.');
  }
  const flakyId='93f1e99b-1546-4a6f-8870-001123456791';
  const seeded=await open('denied&offline');
  await seeded.evaluate(async id=>{handoff.record(id);await handoff.flush();},flakyId);
  await seeded.close();
  const flaky=await open('denied&later&modern&flaky');
  assert.deepEqual(await flaky.evaluate(()=>({loads,calls})),{loads:1,calls:[]});
  await flaky.waitForFunction(()=>events.timers>0,undefined,{timeout:5000});
  assert.equal((await stored(flaky)).length,1);
  await flaky.evaluate(async()=>{await handoff.flush();});
  assert.equal(await flaky.evaluate(()=>loads),1,'retry backoff stays in effect');
  await flaky.evaluate(()=>{window.clock+=61_000;void handoff.flush();});
  await flaky.waitForFunction(()=>typeof window.finishSharedSave==='function');
  await flaky.evaluate(async()=>{window.finishSharedSave(true);await handoff.flush();});
  assert.deepEqual(await flaky.evaluate(()=>confirmed),[{slug:'hito_wo_yurusuna',options:{id:flakyId,mode:'default',startedAt:begin,legacyOwned:true}}]);
  assert.equal((await stored(flaky)).length,0);
  // The game backup is now empty. The next home must still wake the
  // shared sender using its own pending outbox marker, not a new play.
  await flaky.evaluate(async()=>{
    async function seed(name,store,entry,keyPath){
      const req=indexedDB.open(name,1);
      req.onupgradeneeded=()=>req.result.createObjectStore(store,{keyPath});
      const db=await new Promise((r,j)=>{req.onsuccess=()=>r(req.result);req.onerror=()=>j(req.error);});
      try{
        const tx=db.transaction(store,'readwrite');
        const done=new Promise((r,j)=>{tx.oncomplete=r;tx.onabort=()=>j(tx.error);});
        tx.objectStore(store).put(entry);await done;
      }finally{db.close();}
    }
    await seed('chameleonjp-lab-play-start-fallback-v1','receipts',{id:'batch-used',used:true},'id');
    await seed('chameleonjp-lab-play-start-batch-v2','buckets',{key:'fixture-pending',total:1,ack:0},'key');
  });
  await flaky.close();
  const markerOnly=await open('denied&later&modern');
  assert.deepEqual(await markerOnly.evaluate(()=>({loads,calls,denied})),{loads:1,calls:[],denied:true});
  await markerOnly.close();
  const stalled=await open('offline');
  const older='93f1e99b-1546-4a6f-8870-001123456792';
  const later='93f1e99b-1546-4a6f-8870-001123456793';
  const prefix='hito_wo_yurusuna:play-start-handoff:v1:';
  await stalled.evaluate(async ({older,later})=>{
   window.deferId=older;
   handoff.record(older);
   window.clock+=1000;
   handoff.record(later);
   window.offline=false;
   await handoff.flush();
  },{older,later});
  const read=await stalled.evaluate(({older,later,prefix})=>({confirmed,old:JSON.parse(localStorage.getItem(prefix+older))?.startedAt,next:localStorage.getItem(prefix+later)}),{older,later,prefix});
  assert.deepEqual(read,{confirmed:[{slug:'hito_wo_yurusuna',options:{id:later,mode:'default',startedAt:begin+1000,legacyOwned:true}}],old:begin,next:null});
  await stalled.close();
  const a=await open('offline');
  const tab=await open('offline');
  const held='93f1e99b-1546-4a6f-8870-001123456794';
  await a.evaluate(({held,prefix,begin})=>{
   window.heldId=held;
   localStorage.setItem(prefix+held,JSON.stringify({startedAt:begin,legacyAttempted:false}));
   window.offline=false;void handoff.flush();
  },{held,prefix,begin});
  await a.waitForFunction(()=>typeof window.finishAck==='function');
  await tab.evaluate(({prefix,held,begin})=>{
   localStorage.setItem(prefix+held,JSON.stringify({startedAt:begin,legacyAttempted:true}));
  },{prefix,held,begin});
  // The other tab's write must be visible to the tab processing the ACK.
  // WebKit may apply a cross-process storage update on a later event-loop turn.
  await a.waitForFunction(({prefix,held,begin})=>{
   const raw=localStorage.getItem(prefix+held);
   return raw===JSON.stringify({startedAt:begin,legacyAttempted:true});
  },{prefix,held,begin},{polling:50,timeout:5000});
  await a.evaluate(async()=>{finishAck(true);await handoff.flush();});
  const changed=await tab.evaluate(({prefix,held})=>JSON.parse(localStorage.getItem(prefix+held)),{prefix,held});
  assert.deepEqual(changed,{startedAt:begin,legacyAttempted:true});
  await a.close();await tab.close();
  assert.deepEqual(unexpected,[]);
  console.log('PASS '+(engine===webkit?'WebKit':'Chromium')+': original play receipt survives offline/denied tab close, sends once after durable handoff is possible, no external traffic.');
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
