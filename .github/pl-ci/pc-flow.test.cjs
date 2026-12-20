const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.resolve(__dirname,'../../index.html'),'utf8');
const cut=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)+a.length));
test('PCFlow bulk ownership explicit; no fallback to first PL; per-row choice retained',()=>{
 const batch=cut('let pcBatchExcelEntries=', 'async function pcBatchExcelCommit()');
 assert.doesNotMatch(batch,/selfProfileId\(\)\|\|profiles\[0\]/);
 assert.match(batch,/ownerId:String\(selfProfileId\(\)\|\|''\)/);
 assert.match(batch,/item\.ownerId\?\?defaultOwner/);
 const bind=cut('function initPcBatchExcelDrop()', 'function initPcArchive');
 assert.match(bind,/pcBatchOwnerApply.*addEventListener\('click'/);
 assert.match(bind,/if\(pcBatchExcelBusy\|\|!profileById\(owner\)\)return/);
 assert.match(bind,/if\(item.error\|\|!item.parsed\)continue;item.ownerId=owner/);
});
test('PCFlow retains mandatory originals and revalidates duplicate ownership before writing',()=>{
 const batch=cut('function pcBatchExcelRefresh()', 'function initPcBatchExcelDrop()');
 assert.match(batch,/retain.checked=required\|\|pcBatchRetainPreference/);
 assert.match(batch,/retain.disabled=required\|\|pcBatchExcelBusy/);
 assert.match(batch,/selected.some\(\(\{entry\}\)=>entry.parsed\?\._excelAudit\?\.requiresOriginal\)/);
 assert.match(batch,/keys.has\(key\)\|\|pcCandidatesByOwnerName\(owner,name\).length/);
 assert.match(batch,/if\(ownerSelect\)\{ownerSelect.disabled=pcBatchExcelBusy\|\|Boolean\(item.error\)/);
});
test('PCFlow template state separates pending saved missing unavailable, guards stale lookup',()=>{
 const fn=cut('async function syncPcDndTemplateExportUi(', 'function pcGenericRuleEditorHTML(');
 assert.match(fn,/revision!==pcDndTemplateUiRevision/);
 assert.match(fn,/ready\?\(pending\?'pending':'saved'\):\(readFailed\?'unavailable':'missing'\)/);
 assert.match(fn,/button.disabled=readFailed/);assert.match(fn,/mapButton.hidden=!ready/);
 assert.match(fn,/acceptButton.hidden=acceptButton.disabled/);
 assert.match(html,/else pcStartEditorExcelExport\(\)/);
});
test('PCFlow read-only attachment overview precedes protected cleanup; original guard retained',()=>{
 const section=cut('id="pcAttachmentManagerDetails"','id="advancedEncryptedActions"');
 assert.ok(section.indexOf('id="pcAttachmentOverviewDetails"')<section.indexOf('id="verifyPcCleanupBackupBtn"'));
 assert.match(section,/id="cleanupPcMediaOrphansBtn"[^>]*disabled/);
 assert.match(section,/id="cleanupPcOrphanWorkbooksBtn"[^>]*disabled/);
});
