'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');

function sliceBetween(a,b){
  const i=html.indexOf(a);assert(i>=0,`missing ${a}`);
  const j=html.indexOf(b,i+1);assert(j>i,`missing ${b}`);
  return html.slice(i,j);
}

test('integrated module dossier measures real wrapped text before assigning panel height',()=>{
  const body=sliceBetween('function moduleCompleteBlocks(m,state,continuous=false){','function moduleCompleteCanvases(m,state){');
  assert.match(body,/moduleExportFullLines\(measure,text,contentW,bodyFont\)/);
  assert.match(body,/headerH\+top\+Math\.max\(0,contentH\)\+bottom/);
  assert.match(body,/contentTop:top,gapAfter:metrics\.blockGap/);
  assert.doesNotMatch(body,/Math\.ceil\(String\(text\)\.length\//,'long text must not estimate line count from character count');
});

test('all integrated module blocks reserve top, bottom and inter-block whitespace',()=>{
  const body=sliceBetween('function moduleCompleteBlocks(m,state,continuous=false){','async function buildModulePages(m,state){');
  for(const token of [
    'compact:{top:8,bottom:12,blockGap:14',
    'standard:{top:10,bottom:14,blockGap:16',
    'relaxed:{top:12,bottom:16,blockGap:18',
    "add('模组资料',contentH",
    "add(title,contentH",
    "add('个人评分',contentH",
    "add(start?'桌次历史（续）':'桌次历史',contentH"
  ]) assert.ok(body.includes(token),`missing spacing contract: ${token}`);
  assert.match(body,/b\.draw\(ctx,x\+18,by\+\(b\.contentTop\|\|0\),w-36\)/);
  assert.match(body,/y\+=b\.h\+\(i<group\.length-1\?\(b\.gapAfter\|\|14\):0\)/);
  assert.match(body,/ctx\.save\(\)[\s\S]*?b\.draw\([\s\S]*?ctx\.restore\(\)/);
});

test('standalone recruitment page shares measured blocks with continuous export and sizes canvas dynamically',()=>{
  const blocks=sliceBetween('function moduleRecruitBlocks(m){','function moduleRecruitCanvas(m,blocks=');
  const body=sliceBetween('function moduleRecruitCanvas(m,blocks=','function moduleRatingCanvas(m){');
  assert.match(blocks,/moduleExportFullLines\(measure,value,968,font\)/);
  assert.match(blocks,/h:42\+topPad\+safeLines\.length\*lineH\+bottomPad/);
  assert.match(body,/blocks=moduleRecruitBlocks\(m\)/);
  assert.match(body,/const H=Math\.max\(360,198\+bodyH\+48\)/);
  assert.doesNotMatch(body,/H=1180/,'recruitment canvas must not stay at a fixed height');
  assert.match(blocks,/lines\.slice\(i,i\+36\)/);
  assert.match(body,/groups\.map\(\(g,i\)=>moduleRecruitCanvas/);
  assert.match(body,/groups.length>16/);
});

test('PC complete archive keeps its existing measured top/bottom spacing model',()=>{
  const body=sliceBetween('function pcFullArchiveBlocks(pc,state,innerWidth=976){','function pcFullArchiveImageCanvases(pc,state){');
  assert.match(body,/headerH\+metrics\.top\+Math\.max\(0,contentH\)\+metrics\.bottom/);
  assert.match(body,/contentTop:metrics\.top/);
});

test('integrated recruitment groups adjacent short fields and retains every long line',()=>{
  const vm=require('node:vm');
  const long=Array.from({length:85},(_,i)=>`原文第${i+1}行`);
  const input=[['模组简介',long.join('\n')],['推荐技能','侦查'],['推荐职业','记者'],['车卡要求','0'],['备注','完整备注']];
  const ctx={fillText(s,x,y){calls.push({s,x,y})}};let calls=[];
  const sandbox={theme:()=>({}),document:{createElement:()=>({getContext:()=>({})})},moduleComputedScore:()=>null,moduleRuleDisplay:()=>'',moduleCocRecruitment:()=>false,moduleRecruitmentBlocksForExport:()=>input,moduleExportFullLines:(ctx,v,w,font)=>String(v).split('\n'),canvasFillRound(){},canvasTextFit:(ctx,v)=>v};
  const fn=vm.runInNewContext(sliceBetween('function moduleCompleteBlocks(m,state,continuous=false){','function moduleCompleteCanvases(m,state){')+'\nmoduleCompleteBlocks',sandbox);
  for(const density of ['compact','standard','relaxed']){
    calls=[];const blocks=fn({}, {density,showHistory:false});
    for(const b of blocks){const start=calls.length;b.draw(ctx,0,0,976);for(const a of calls.slice(start)){assert(a.y>=0&&a.y<b.h-58-b.contentTop,JSON.stringify(a));}}
    for(const v of [...long,'侦查','记者','0','完整备注'])assert(calls.some(c=>c.s===v),v);
    assert.equal(blocks.filter(b=>b.title==='招募资料').length,density==='relaxed'?0:1);
    assert.equal(blocks.filter(b=>b.title.startsWith('模组简介')).length,Math.ceil(85/({compact:32,standard:28,relaxed:24}[density])));
  }
});
