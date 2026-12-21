"use strict";
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const code=fs.readFileSync(path.join(root,'index.html'),'utf8');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');

test('tablet module batch controls are not covered by the more-actions popover',()=>{
  const start=code.indexOf('function setModuleBatchMode(enabled)');
  const end=code.indexOf('function toggleModuleBatchSelection',start);
  const part=code.slice(start,end);
  assert.match(part,/els\.moduleToolbarMore\.open\s*=\s*false/);
  assert.match(read('module-toolbar-actions-browser.cjs'),/batch mode must close the toolbar menu/);
  assert.match(read('module-toolbar-actions-browser.cjs'),/moduleBatchDoneBtn'\)\.click/);
});

test('native modal dialog is the active focus and inert surface when open',()=>{
  const start=code.indexOf('function visibleDialog()');
  const end=code.indexOf('function dialogInteractionRoot',start);
  assert.match(code.slice(start,end),/dialog\[open\]/);
  assert.match(code.slice(start,end),/matches\(':modal'\)/);
  const script=code.slice(code.indexOf("function close(){if(dialog.close)dialog.close()"));
  assert.match(script.slice(0,1100),/syncDialogInert/);
  assert.match(script.slice(0,1100),/dialog\.showModal\(\)/);
  assert.match(read('round290-migration-closeout-browser.py'),/heritageReviewClose'\)\.click\(timeout=10000\)/);
});

test('backup actions use the visible mobile settings entry at phone widths',()=>{
  const testScript=read('backup-location-actions-browser.cjs');
  assert.match(testScript,/\[data-mobile-settings\]/);
  assert.match(testScript,/settingsEntry\.isVisible\(\)/);
  assert.match(testScript,/viewExternalBackupFilesBtn/);
});

test('copy test explicitly opens the collapsed backup section before asserting help text',()=>{
  const script=read('stage163-ui-copy-browser.cjs');
  assert.match(script,/settings:data:external/);
  assert.match(script,/externalBackupSection'\)\.waitFor/);
  assert.match(script,/完整 ZIP：档案、图片及原始 Excel/);
  assert.match(script,/保存档案、PC 图片及原始 Excel/);
  assert.match(script,/externalBackupLocationText/);
});

test('advanced-tool responsive acceptance requires an in-app origin bridge',()=>{
  const script=read('stage165-responsive-copy-browser.cjs');
  assert.match(script,/UnifiedTRPGBridge/);
  assert.match(script,/stage165AdvancedFrame/);
  assert.match(script,/frameLocator\('#stage165AdvancedFrame'\)/);
  assert.doesNotMatch(script,/page\.goto\(origin\+'\/module-tools\.html'/);
  assert.match(script,/advanced tool entered read-only fault state/);
});
