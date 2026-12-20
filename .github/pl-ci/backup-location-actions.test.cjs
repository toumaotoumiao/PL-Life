'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const workflow=fs.readFileSync(path.join(root,'.github/workflows/pl-browser-synthetic.yml'),'utf8');

function sourceBetween(start,end){
  const a=html.indexOf(start),b=html.indexOf(end,a+start.length);
  assert.ok(a>=0&&b>a,`missing source bounds ${start}`);
  return html.slice(a,b);
}

test('backup settings offer distinct view and change actions without changing backup schedule contract',()=>{
  const section=sourceBetween('<details class="data-safety-group" data-collapse-key="settings:data:external"','</section></div></details>');
  assert.match(section,/id="viewExternalBackupFilesBtn"/);
  assert.match(section,/id="chooseExternalBackupFolderBtn"/);
  assert.match(section,/id="externalBackupNowBtn"/);
  assert.match(html,/els\.chooseExternalBackupFolder\.addEventListener\("click", \(\) => \{ void changeExternalBackupLocation\(\); \}\)/);
  assert.match(html,/els\.viewExternalBackupFiles\.addEventListener\("click", \(\) => \{ void openExternalBackupLocation\(\); \}\)/);
  assert.match(html,/const name=`\$\{APP_NAME\}_自动备份_\$\{externalBackupStamp\(date\)\}\.zip`/);
  assert.match(html,/await verifyCompleteBackupZipFile\(prior\)/);
});

test('backup location controls distinguish writable handles from browser-managed downloads',()=>{
  const body=sourceBetween('async function updateExternalBackupUI(options = {}) {','async function checkExternalBackupSchedule() {');
  assert.match(body,/"更改保存文件夹"/);
  assert.match(body,/"更改备份文件"/);
  assert.match(body,/"备份列表"/);
  assert.match(body,/"查看下载说明"/);
  assert.match(body,/"使用浏览器下载"/);
  assert.match(body,/chooseExternalBackupFolder.hidden = !directSupported/);
  assert.match(body,/\.hidden = !target&&!mobileMode/);
  assert.match(body,/浏览器下载目录（由浏览器设置管理，网页无法读取完整路径）/);
});

test('browser-download help does not claim to launch an OS folder or change browser settings',()=>{
  const src=sourceBetween('function showExternalBackupDownloadLocationHelp({change=false}={}) {','function getExternalBackupFallbackMode() {');
  const notices=[];
  const context={navigator:{userAgent:'Mozilla/5.0 Edg/157.0'},externalBackupLikelyMobileBrowser:()=>false,appNotice:(msg,title)=>notices.push({msg,title})};
  vm.runInNewContext(src,context);
  assert.equal(context.showExternalBackupDownloadLocationHelp(),true);
  assert.match(notices.at(-1).msg,/Ctrl\+J/);
  assert.match(notices.at(-1).msg,/网页无法直接启动系统文件管理器/);
  context.showExternalBackupDownloadLocationHelp({change:true});
  assert.match(notices.at(-1).msg,/edge:\/\/settings\/downloads/);
  assert.match(notices.at(-1).msg,/旧 ZIP 不会自动移动/);
  context.navigator.userAgent='Mobile Safari';
  context.externalBackupLikelyMobileBrowser=()=>true;
  context.showExternalBackupDownloadLocationHelp();
  assert.match(notices.at(-1).msg,/系统文件管理器/);
});

test('successful fixed-folder backup offers location view; download requests retain separate retry action',()=>{
  const src=sourceBetween('function showExternalBackupSuccessNotice(meta) {','function showMobileBackupVerifiedResult(');
  const retry={hidden:true};
  const els={externalBackupNotice:{hidden:true},externalBackupNoticeText:{textContent:''},externalBackupNoticeTitle:{textContent:''},externalBackupVerify:{hidden:false,textContent:''},externalBackupVerifySaved:{hidden:true},externalBackupMobileDownloadLink:{hidden:true}};
  const context={els,document:{getElementById:id=>id==='externalBackupRetryDownloadBtn'?retry:null},formatSafetyDateTime:()=> '2026/11/11 12:00',APP_NAME:'PL-Life',externalBackupNoticeMode:'',canLocateExternalBackupFolder:()=>true,};
  vm.runInNewContext(src,context);
  context.showExternalBackupSuccessNotice({kind:'directory',fileName:'PL-Life_自动备份_2026-11-11.zip',locationName:'备份目录'});
  assert.equal(els.externalBackupVerify.textContent,'定位文件夹');
  assert.equal(retry.hidden,true);
  assert.equal(els.externalBackupNotice.hidden,false);
  context.showExternalBackupSuccessNotice({kind:'mobile-auto-download',fileName:'file.zip',locationName:'浏览器下载目录'});
  assert.equal(els.externalBackupVerify.textContent,'查看下载说明');
  assert.equal(retry.hidden,false,'download retry is a separate secondary action');
  assert.match(els.externalBackupNoticeTitle.textContent,/已发起自动下载/);
  assert.match(els.externalBackupNoticeText.textContent,/无法确认浏览器是否真正落盘/);
  context.showExternalBackupSuccessNotice({kind:'mobile-user-save',fileName:'file.zip',locationName:'浏览器下载目录'});
  assert.equal(retry.hidden,true);
  assert.equal(els.externalBackupVerify.textContent,'查看下载说明');
});

test('changing a fixed backup folder does not discard old target on cancel or failed test',()=>{
  const choose=sourceBetween('async function chooseExternalBackupTarget() {','async function changeExternalBackupLocation()');
  assert.match(choose,/options\.startIn=current/);
  assert.match(choose,/if\(previous&&!same\)/);
  assert.match(choose,/if\(!proceed\)return false/);
  assert.match(choose,/await restoreExternalBackupTarget\(previous\)/);
  assert.match(html,/tx\.objectStore\(EXTERNAL_BACKUP_STORE_NAME\)\.delete\("target"\)/,'first-time selection failure must not leave a broken target enabled');
  assert.match(choose,/setExternalBackupEnabled\(previousEnabled\)/);
  assert.match(choose,/原保存位置.*不会移动或删除/);
});

test('canceling native re-selection leaves the current backup folder unchanged',async()=>{
  const src=sourceBetween('async function chooseExternalBackupTarget() {','async function changeExternalBackupLocation()');
  const old={kind:'directory',handle:{kind:'directory',name:'old',isSameEntry:async()=>false}};
  const next={kind:'directory',name:'new'};
  let writes=0;
  const context={externalBackupSupported:()=>true,externalBackupDirectPreferred:()=>true,
    externalBackupFolderApiSupported:()=>true,externalBackupTargetCache:old,
    window:{showDirectoryPicker:async()=>next},loadExternalBackupTarget:async()=>old,
    appConfirm:async()=>false,saveExternalBackupTarget:async()=>{writes++;},
    externalBackupPermission:async()=> 'granted'};
  vm.runInNewContext(src,context);
  assert.equal(await context.chooseExternalBackupTarget(),false);
  assert.equal(writes,0,'cancel must not change persisted FileSystemHandle');
});

test('a failed write at the new location restores the previous automatic backup settings',async()=>{
  const src=sourceBetween('async function chooseExternalBackupTarget() {','async function changeExternalBackupLocation()');
  const old={kind:'directory',handle:{kind:'directory',name:'old',isSameEntry:async()=>false}};
  const next={kind:'directory',name:'new'};
  const events=[];
  const context={externalBackupSupported:()=>true,externalBackupDirectPreferred:()=>true,
    externalBackupFolderApiSupported:()=>true,externalBackupTargetCache:old,
    window:{showDirectoryPicker:async()=>next},loadExternalBackupTarget:async()=>old,
    appConfirm:async()=>true,externalBackupPermission:async()=> 'granted',
    getExternalBackupEnabled:()=>false,getExternalBackupPendingAt:()=>1234,getExternalBackupFallbackMode:()=>'',
    saveExternalBackupTarget:async target=>events.push('save:'+target.handle.name),
    restoreExternalBackupTarget:async target=>events.push('restore:'+target.handle.name),
    setExternalBackupFallbackMode:v=>events.push('fallback:'+v),
    setExternalBackupPendingAt:v=>events.push('pending:'+v),
    setExternalBackupEnabled:v=>events.push('enabled:'+v),
    updateExternalBackupUI:async()=>{},writeExternalBackupNow:async()=>false,
    appNotice:()=>{},showToast:()=>{throw Error('must not report success')}};
  vm.runInNewContext(src,context);
  assert.equal(await context.chooseExternalBackupTarget(),false);
  assert.deepEqual(events.slice(0,4),['save:new','fallback:','pending:0','restore:old']);
  assert.ok(events.includes('pending:1234'));
  assert.ok(events.includes('enabled:false'));
});

test('CI runs backup-location guard and real Chromium interactions',()=>{
  assert.match(workflow,/node --test \.github\/pl-ci\/backup-location-actions\.test\.cjs/);
  assert.match(workflow,/node \.github\/pl-ci\/backup-location-actions-browser\.cjs/);
  assert.match(workflow,/BackupLocationActions:\$\{\{ steps\.backup_location_browser\.outcome \}\}/);
});

test('Stage168 locate action starts native picker in authorized directory and discards selection',async()=>{
  const src=sourceBetween('function canLocateExternalBackupFolder(){','async function openExternalBackupLocation(){');
  const target={kind:'directory',handle:{kind:'directory',name:'original'}};
  let calls=[],notices=[];
  const ctx={externalBackupTargetCache:target,window:{showDirectoryPicker:async opts=>{calls.push(opts);return {kind:'directory',name:'different'};}},openExternalBackupLocation:()=>{calls.push('list');return true;},appNotice:(...args)=>notices.push(args)};
  vm.runInNewContext(src,ctx);
  assert.equal(await ctx.locateExternalBackupFolder(),true);
  assert.equal(calls[0].startIn,target.handle);assert.equal(calls[0].mode,'read');assert.equal(ctx.externalBackupTargetCache,target);
  ctx.window.showDirectoryPicker=async()=>{throw Object.assign(new Error('cancel'),{name:'AbortError'});};
  assert.equal(await ctx.locateExternalBackupFolder(),false);assert.equal(notices.length,0);assert.equal(ctx.externalBackupTargetCache,target);
  ctx.window.showDirectoryPicker=undefined;assert.equal(await ctx.locateExternalBackupFolder(),true);assert.equal(calls.at(-1),'list');
});

test('Stage168 backup listing retains only verified numeric summaries and does not reopen contents',async()=>{
  const src=sourceBetween('async function inspectExternalBackupFileObject(file) {','function closeExternalBackupBrowser() {')+sourceBetween('function externalBackupRowSummary(row){','async function openExternalBackupBrowser() {');
  const counts={profiles:3,pcs:4,modules:5,plans:0,records:7};let verified=0,writes=0;
  const file={name:'App_自动备份_2026-11-18.zip',size:12,lastModified:1};
  const ctx={APP_NAME:'App',els:{externalBackupFileList:{innerHTML:''}},externalBackupPermission:async()=> 'granted',verifyCompleteBackupZipFile:async()=>{verified++;return {counts,mediaCount:0,workbookCount:19,manifest:{private:'do not retain'},unlinkedRows:{media:[{}],workbooks:[]}};},formatBackupFileSize:()=> '12 B',formatSafetyDateTime:()=> '2026-11-18',escapeHTML:s=>String(s),i18nCompareText:(a,b)=>a.localeCompare(b)};
  vm.runInNewContext(src,ctx);
  const target={kind:'directory',handle:{entries:async function*(){yield [file.name,{kind:'file',getFile:async()=>file}];}}};
  const result=await ctx.listExternalBackupFiles(target);ctx.renderExternalBackupBrowserRows(result.rows);
  assert.equal(verified,1);assert.equal(result.rows[0].summary.workbookCount,19);assert.equal(result.rows[0].summary.manifest,undefined);
  assert.match(ctx.els.externalBackupFileList.innerHTML,/PL 3 · PC 4 · 模组 5 · 计划 0 · 记录 7 · 图片 0 · Excel 19 · 未关联图片 1/);
  assert.doesNotMatch(ctx.els.externalBackupFileList.innerHTML,/查看内容/);assert.match(ctx.els.externalBackupFileList.innerHTML,/下载副本/);
  ctx.verifyCompleteBackupZipFile=async()=>{throw Error('invalid ZIP');};const bad=await ctx.inspectExternalBackupFileObject(file);assert.equal(bad.ok,false);assert.equal(ctx.externalBackupRowSummary(bad),'');
});

test('Stage168 valid legacy JSON shows archive counts but no fabricated attachment counts',async()=>{
 const src=sourceBetween('async function inspectExternalBackupFileObject(file) {','async function listExternalBackupFiles(')+sourceBetween('function externalBackupRowSummary(row){','function renderExternalBackupBrowserRows(');
 const ctx={assertSafeImportedObject:x=>x,isCanonicalArchive:()=>true,assertCanonicalIntegrity:()=>{},archiveCountsFromPayload:()=>({profiles:2,pcs:0,modules:1,plans:0,records:0})};vm.runInNewContext(src,ctx);
 const row=await ctx.inspectExternalBackupFileObject({name:'a.json',size:2,text:async()=> '{}' });assert.equal(row.ok,true);assert.match(row.integrity,/不含附件/);assert.doesNotMatch(ctx.externalBackupRowSummary(row),/图片|Excel/);
});


test('file-system capability wins over device heuristics, and active download mode overrides retained folder',()=>{
  const source=sourceBetween('function externalBackupDirectPreferred()','function getExternalBackupMobileDeliveryMode()');
  const ctx={externalBackupDirectSupported:()=>true,externalBackupLikelyMobileBrowser:()=>true};
  vm.runInNewContext(source,ctx);assert.equal(ctx.externalBackupDirectPreferred(),true);
  ctx.externalBackupDirectSupported=()=>false;assert.equal(ctx.externalBackupDirectPreferred(),false);
  for(const name of ['writeExternalBackupNow','updateExternalBackupUI','checkExternalBackupSchedule']){
    const start=html.indexOf('async function '+name+'(');const part=html.slice(start,start+1800);
    assert.match(part,/directSupported && !externalBackupMobileConfigured\(\) \? await loadExternalBackupTarget\(\) : null/);
  }
});
test('switch to download preserves folder, enabled setting and existing files; cancel changes nothing',async()=>{
  const src=sourceBetween('async function chooseBrowserDownloadBackup(){','function canLocateExternalBackupFolder(){');
  const events=[];let consent=false;
  const ctx={externalBackupMobileFallbackSupported:()=>true,externalBackupMobileConfigured:()=>false,externalBackupInFlight:false,externalBackupMobileInFlight:false,appConfirm:async()=>consent,setExternalBackupFallbackMode:v=>events.push(v),setExternalBackupPendingAt:v=>events.push(v),clearMobileBackupReadyLink:()=>events.push('clear'),externalBackupMobilePrepared:{},els:{externalBackupNotice:{hidden:false}},updateExternalBackupUI:async()=>{},showToast:()=>{}};
  vm.runInNewContext(src,ctx);assert.equal(await ctx.chooseBrowserDownloadBackup(),false);assert.deepEqual(events,[]);
  consent=true;assert.equal(await ctx.chooseBrowserDownloadBackup(),true);assert.deepEqual(events,['mobile',0,'clear']);assert.equal(ctx.els.externalBackupNotice.hidden,true);
  ctx.externalBackupInFlight=true;assert.equal(await ctx.chooseBrowserDownloadBackup(),false);assert.deepEqual(events,['mobile',0,'clear']);
});

// Backup serialization may compute canonical linked timestamps, but must never
// change live records, even when serialization later fails.
function detachedCanonicalFixture(){
  const clone=x=>JSON.parse(JSON.stringify(x));
  const ctx={clone,settings:{moduleArchive:{}},modules:[{id:'m',name:'Demo',createdAt:100,updatedAt:200,hoSystem:'',future:{v:0}}],runPlans:[{id:'p',moduleId:'m',moduleName:'Stale',createdAt:90,updatedAt:900,legacyHoSlots:1},{id:'n',moduleId:'',moduleName:'Demo',moduleLinkMode:'name-only',createdAt:100,updatedAt:100}],runRecords:[],profiles:[{id:'self',selfIntro:{ref:{name:'Old',id:'m'}}}],pcs:[{id:'pc',future:{zero:0}}],heritageLedger:[],BACKUP_FORMAT:'test',DATA_SCHEMA_VERSION:26,APP_NAME:'test',APP_UI_VERSION:'test',normalizeRichModule:m=>clone(m),normalizePcHoMode:v=>v,canonicalModuleFromRuntime:m=>clone(m),canonicalRunFromRuntime:(r,status,moduleId)=>({...clone(r),status,moduleId}),canonicalProfileFromRuntime:p=>clone(p),canonicalPcFromRuntime:p=>clone(p),selfProfileFrom:list=>list[0],reconcileSelfIntroIntentRefs:intro=>{intro.ref.name='Demo';},assertPcCollectionInputPreserved:()=>{},assertRunLogInputPreserved:()=>{},PLDataHeritage:{prune:()=>({entries:[]})}};
  vm.createContext(ctx);vm.runInContext(sourceBetween('function buildCanonicalCollections(','function isCanonicalArchive('),ctx);return ctx;
}
test('canonical export operates on detached data, including legacy timestamps, HO and references',()=>{
  const c=detachedCanonicalFixture();const snapshot=()=>JSON.stringify([c.profiles,c.pcs,c.modules,c.runPlans,c.runRecords]);const before=snapshot();const a=c.buildCanonicalArchive(true);assert.equal(snapshot(),before);assert.equal(a.data.modules[0].updatedAt,900);assert.equal(a.data.modules[0].hoSystem,'has');assert.equal(a.data.runs[0].moduleName,'Demo');assert.equal(a.data.runs[1].moduleId,'');assert.equal(a.data.runs[1].moduleLinkMode,'name-only');assert.equal(a.data.profiles[0].selfIntro.ref.name,'Demo');assert.equal(a.data.modules[0].future.v,0);
  a.data.modules[0].future.v=99;assert.equal(snapshot(),before);assert.equal(c.buildCanonicalArchive(false).data.modules[0].future.v,0);
  const expected=JSON.stringify(c.buildCanonicalArchive(false).data);const saved=c.buildCanonicalArchive(false,{commitRuntime:true});assert.equal(JSON.stringify(saved.data),expected);assert.equal(c.modules[0].updatedAt,900);assert.equal(c.runPlans[0].moduleName,'Demo');assert.equal(c.profiles[0].selfIntro.ref.name,'Demo');
});
test('canonical export failure leaves live business data untouched',()=>{
  const c=detachedCanonicalFixture();const snapshot=()=>JSON.stringify([c.profiles,c.pcs,c.modules,c.runPlans,c.runRecords]);const before=snapshot();c.PLDataHeritage.prune=()=>{throw Error('synthetic serialization failure');};assert.throws(()=>c.buildCanonicalArchive(true),/synthetic serialization failure/);assert.equal(snapshot(),before);
});
test('legacy schedule IDs are stable during serialization, unique against existing IDs, and do not change source slots',()=>{
  const c={normalizeLogRows:()=>[],normalizePostRunDraft:()=>({}),runCanonicalExtras:()=>({}),RUN_DRAFT_KNOWN_KEYS:new Set(),hasPostRunDraft:()=>false,pcPreserveUnknownJsonProps:(raw,base)=>({...raw,...base}),normalizeRunRuleSnapshot:raw=>raw||{},normalizeTableStatus:(v,d)=>v||d,normalizeParticipantAssignments:()=>[],normalizeExternalParticipants:()=>[],normalizeKpc:()=>({}),normalizePlanSlots:rows=>rows,uid:()=>{throw Error('must not use random slot ID')},RUN_RUNTIME_ONLY_KEYS:new Set()};
  vm.createContext(c);vm.runInContext(sourceBetween('function canonicalRunFromRuntime(','function buildCanonicalCollections('),c);
  const entity={id:'p',createdAt:100,updatedAt:200,timeSlots:[{date:'2026-12-01',future:{zero:0}},{id:'legacy-slot:p:0',date:'2026-12-02'},{date:'2026-12-03'}]};const before=JSON.stringify(entity);const first=c.canonicalRunFromRuntime(entity,'planned',''),second=c.canonicalRunFromRuntime(entity,'planned','');assert.equal(JSON.stringify(first),JSON.stringify(second));assert.equal(JSON.stringify(entity),before);assert.equal(first.schedule[0].id,'legacy-slot:p:0:1');assert.equal(first.schedule[1].id,'legacy-slot:p:0');assert.equal(first.schedule[2].id,'legacy-slot:p:2');assert.equal(first.schedule[0].future.zero,0);
});

test('successful first folder verification does not silently enable a paused schedule',async()=>{
  const src=sourceBetween('async function chooseExternalBackupTarget() {','async function changeExternalBackupLocation()');
  const events=[];const ctx={externalBackupSupported:()=>true,externalBackupDirectPreferred:()=>true,externalBackupFolderApiSupported:()=>true,externalBackupTargetCache:null,window:{showDirectoryPicker:async()=>({kind:'directory',name:'Demo'})},loadExternalBackupTarget:async()=>null,externalBackupPermission:async()=> 'granted',getExternalBackupEnabled:()=>false,getExternalBackupPendingAt:()=>0,getExternalBackupFallbackMode:()=>'',saveExternalBackupTarget:async x=>events.push('save:'+x.handle.name),setExternalBackupFallbackMode:v=>events.push('mode:'+v),setExternalBackupPendingAt:v=>events.push('pending:'+v),updateExternalBackupUI:async()=>{},writeExternalBackupNow:async o=>{events.push('verify:'+o.reason);return true;},setExternalBackupEnabled:v=>events.push('enabled:'+v),showToast:()=>{},appNotice:()=>{throw Error('unexpected notice')}};
  vm.runInNewContext(src,ctx);assert.equal(await ctx.chooseExternalBackupTarget(),true);assert.deepEqual(events,['save:Demo','mode:','pending:0','verify:location-selected','enabled:false']);
  events.length=0;ctx.getExternalBackupEnabled=()=>true;assert.equal(await ctx.chooseExternalBackupTarget(),true);assert.equal(events.at(-1),'enabled:true');
});
