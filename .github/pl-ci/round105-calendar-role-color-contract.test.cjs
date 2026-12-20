'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');

function extractFunction(name){
  const start=html.indexOf(`function ${name}(`);assert(start>=0,`missing ${name}`);
  const brace=html.indexOf('{',start);let depth=0,quote='',escape=false;
  for(let i=brace;i<html.length;i++){
    const ch=html[i];
    if(quote){if(escape){escape=false;continue;}if(ch==='\\'){escape=true;continue;}if(ch===quote){quote='';continue;}continue;}
    if(ch==='"'||ch==="'"||ch==='`'){quote=ch;continue;}
    if(ch==='{')depth++;else if(ch==='}'&&--depth===0)return html.slice(start,i+1);
  }
  throw new Error(`unterminated ${name}`);
}

test('live annual calendar uses semantic role backgrounds instead of K/P glyphs in every event',()=>{
  const fn=extractFunction('statsYearCalendarHTML');
  assert.match(fn,/role-\$\{escapeHTML\(item\.roleKey/);
  assert.doesNotMatch(fn,/<b>\$\{escapeHTML\(item\.role/);
  assert.match(fn,/class="kp"><\/i>我做 KP/);
  assert.match(fn,/class="pl"><\/i>我做 PL/);
  assert.match(html,/\.stats-day-event\.role-kp[^{]*\{/);
  assert.match(html,/\.stats-day-event\.role-pl[^{]*\{/);
  assert.match(html,/\.stats-day-event\.role-both[^{]*\{/);
});

test('calendar grouping carries semantic role keys and merges mixed identities without rendering letters',()=>{
  const src=[extractFunction('statsCalendarRoleKey'),extractFunction('statsCalendarMergeRole'),extractFunction('statsCalendarDisplayItems')].join('\n');
  const context={Map,Set,String,Boolean,Math};vm.createContext(context);vm.runInContext(src,context);
  const rows=[
    {runId:'a',moduleName:'甲',roles:{kp:true,pl:false},archived:true},
    {runId:'b',moduleName:'乙',roles:{kp:false,pl:true},archived:true},
    {runId:'c',moduleName:'丙',roles:{kp:true,pl:true},archived:false},
    {runId:'d',moduleName:'丁',roles:{kp:true,pl:false},archived:true},
    {runId:'d',moduleName:'丁',roles:{kp:false,pl:true},archived:true}
  ];
  const out=context.statsCalendarDisplayItems(rows,99);
  assert.deepEqual(Array.from(out.all,row=>row.roleKey),['kp','pl','both','both']);
});

test('statistics and planner canvas calendars spend date-cell width on module names, not identity/status letters',()=>{
  const stats=extractFunction('drawStatsStoryCalendar');
  const overview=extractFunction('drawPlannerYearCalendarBlock');
  const complete=extractFunction('drawPlannerCompleteCalendarPage');
  assert.match(stats,/drawCalendarCanvasItem\(ctx,item/);
  assert.match(complete,/drawCalendarCanvasItem\(ctx,item/);
  assert.doesNotMatch(stats,/prefix=item\.role|fillText\([^\n]*\bK\b|fillText\([^\n]*\bP\b/);
  assert.doesNotMatch(overview,/plannerCalendarStatusCode|fillText\([^\n]*[`"']计/);
  assert.doesNotMatch(complete,/`计划 \$\{item\.label|\$\{item\.role/);
});

test('role colors are theme semantic, mixed-role is dual-color, and plans remain dashed/weakened',()=>{
  const palette=extractFunction('calendarCanvasRolePalette');
  const item=html.slice(html.indexOf('function drawCalendarCanvasItem('),html.indexOf('function drawStatsStoryCalendar('));
  assert.match(html,/--t-role-kp:/);
  assert.match(html,/--t-role-pl:/);
  assert.match(palette,/statsExportRoleColors\(theme\)/);
  assert.match(palette,/key==="both"\?colorMixForCanvas\(colors\.kp,colors\.pl/);
  assert.match(item,/setLineDash\(\[3,2\]\)/);
  assert.match(item,/if\(plan\)[\s\S]*?globalAlpha=\.84/);
});

test('dense textual agenda keeps explicit KP/PL identity and Round105 is wired into GitHub Actions',()=>{
  const agenda=extractFunction('drawPlannerYearAgendaBlock');
  assert.match(agenda,/statsEventRoleLabel\(event\)/);
  const workflow=fs.readFileSync(path.join(root,'.github/workflows/pl-browser-synthetic.yml'),'utf8');
  assert(workflow.includes('round105-calendar-role-color-contract.test.cjs'));
});


test('plan filters include same-table dual role without changing stored plans',()=>{
  const bridge=require('../../plan-query-bridge.js').create();
  const base={moduleName:'合成模组',kpProfileId:'',plIds:[],timeSlots:[]},selfId='self';
  const plans=[{...base,id:'k',kpProfileId:selfId},{...base,id:'p',plIds:[selfId]},{...base,id:'b',kpProfileId:selfId,plIds:[selfId]},{...base,id:'o'}];
  const data={plans,profiles:[{id:selfId,name:'我'}],modules:[],pcs:[],records:[]};
  const before=JSON.stringify(data);
  const query=role=>[...bridge.query({data,selfId,now:'2026-12-09T13:00',legacy:{role}}).ids].sort();
  assert.deepEqual(query('kp'),['b','k']);assert.deepEqual(query('pl'),['b','p']);assert.deepEqual(query('other'),['o']);assert.deepEqual(query('both'),['b']);assert.deepEqual(query(''),['b','k','o','p']);assert.equal(JSON.stringify(data),before);
});
test('retired dual-role filter does not reappear from saved view preferences',()=>{
  const selector=html.match(/<select[^>]*id="planRoleFilter"[^>]*>(.*?)<\/select>/s)[1];
  assert.deepEqual([...selector.matchAll(/<option value="([^"]*)"/g)].map(m=>m[1]),['','kp','pl','other']);
  assert.match(html,/id==='planRoleFilter'&&value==='both'\?'':String\(value\|\|''\)/);
});
test('compact calendar differentiates different-role tables from actual dual role',()=>{
  const c={planSelfRoleInfo:p=>({key:p.role})};vm.createContext(c);vm.runInContext(extractFunction('compactDaypartRoleClass'),c);
  const r=(...keys)=>c.compactDaypartRoleClass(keys.map(role=>({plan:{role}})));
  assert.equal(r('kp','pl'),'plan-role-mixed');assert.equal(r('both'),'plan-role-both');assert.equal(r('kp','kp'),'plan-role-kp');assert.equal(r('pl'),'plan-role-pl');assert.equal(r('other'),'');
});
test('calendar legend reflects actual displayed roles, year, month and overview limit',()=>{
  const a=html.indexOf('function statsCalendarLegendUsage('),b=html.indexOf('let statsCalendarShowEmptyMonths',a);
  const c={};vm.createContext(c);vm.runInContext([extractFunction('statsCalendarRoleKey'),extractFunction('statsCalendarMergeRole'),extractFunction('statsCalendarDisplayItems'),html.slice(a,b)].join('\n'),c);
  const make=(runId,date,kp,pl,archived=true)=>({runId,date,moduleName:runId,roles:{kp,pl},archived});
  const base=[make('k','2026-01-01',true,false),make('p','2026-01-01',false,true)],both=[...base,make('b','2026-02-01',true,true,false)];
  assert.equal(c.statsCalendarLegendText(base,2026),'KP 暖色 · PL 冷色');assert.equal(c.statsCalendarLegendText(both,2026,[1]),'KP 暖色 · PL 冷色');assert.equal(c.statsCalendarLegendText(both,2026,[2]),'兼任双色 · 计划虚线');assert.equal(c.statsCalendarLegendText(base,2026,undefined,1),'KP 暖色');assert.equal(c.statsCalendarLegendText(both,2025),'');
});
test('stats dashboard shows a factual dual count only when present',()=>{
  const a=html.indexOf('archive.append(roles);const dualCount='),b=html.indexOf('top.append(archive);',a);assert.ok(a>=0&&b>a);
  const src=html.slice(a,b);const make=runs=>{const seen=[];const c={runs,roles:'roles',archive:{append:(...a)=>seen.push(...a)},el:(tag,cls,text)=>text,statsRunRoles:r=>r};vm.createContext(c);vm.runInContext(src,c);return seen};
  assert.deepEqual(make([{kp:true,pl:false},{kp:false,pl:true}]),['roles']);assert.deepEqual(make([{kp:true,pl:true},{kp:false,pl:true}]),['roles','其中 1 桌兼任 KP、PL']);
});
