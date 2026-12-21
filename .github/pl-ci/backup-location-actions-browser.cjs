'use strict';
// Anonymous and isolated fresh origins only. No access to personal browser downloads.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const {prepareSyntheticOrigin}=require('./synthetic-browser-origin.cjs');

async function openBackupSettings(page){
  await page.locator('#onboardingLaterBtn').click({timeout:10000});
  await page.locator('#onboardingBackdrop').waitFor({state:'hidden'});
  const settingsEntry=page.locator('[data-mobile-settings]');
  if(await settingsEntry.isVisible()) await settingsEntry.click();
  else await page.locator('#settingsBtn').click();
  await page.locator('.settings-overview-grid [data-settings-target="data"]').click();
  await page.locator('[data-collapse-key="settings:data:external"] > summary').click();
  await page.locator('#externalBackupSection').waitFor({state:'visible'});
}

async function captureFailure(page,label){
  const dir=process.env.PL_SYNTHETIC_REPORT_DIR;
  if(!dir)return;
  fs.mkdirSync(dir,{recursive:true});
  await page.screenshot({path:path.join(dir,`stage162-backup-location-${label}.png`),fullPage:true}).catch(()=>{});
}

(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.PL_CI_CHROMIUM_EXECUTABLE?{executablePath:process.env.PL_CI_CHROMIUM_EXECUTABLE}:{})});
  try{
    for(const width of [390,1024]){
      const page=await browser.newPage({viewport:{width,height:900}});
      const errors=[];page.on('pageerror',e=>errors.push(String(e)));
      try{
        // Simulates browsers without File System Access, including the user's screenshot fallback mode.
        await page.addInitScript(()=>{
          Object.defineProperty(window,'showDirectoryPicker',{value:undefined,configurable:true});
          Object.defineProperty(window,'showSaveFilePicker',{value:undefined,configurable:true});
        });
        const origin=await prepareSyntheticOrigin(page);
        await page.goto(origin+'/index.html',{waitUntil:'domcontentloaded',timeout:60000});
        await openBackupSettings(page);
        await page.evaluate(async()=>{
          window.__backupNotices=[];
          window.appNotice=(message,title)=>window.__backupNotices.push({message,title});
          setExternalBackupFallbackMode('mobile');
          await updateExternalBackupUI();
        });
        assert.equal(await page.locator('#viewExternalBackupFilesBtn').isVisible(),true);
        assert.match(await page.locator('#viewExternalBackupFilesBtn').innerText(),/查看下载说明/);
        assert.equal(await page.locator('#chooseExternalBackupFolderBtn').isVisible(),false);
        await page.locator('#viewExternalBackupFilesBtn').click();
        const notices=await page.evaluate(()=>window.__backupNotices);
        assert.equal(notices.length,1);
        assert.match(notices[0].message,/下载记录/);
        assert.match(notices[0].message,/更改目录/);
        await page.evaluate(()=>showExternalBackupSuccessNotice({kind:'mobile-auto-download',fileName:'synthetic.zip',locationName:'浏览器下载目录'}));
        assert.equal(await page.locator('#externalBackupVerifyBtn').innerText(),'查看下载说明');
        assert.equal(await page.locator('#externalBackupRetryDownloadBtn').isVisible(),true);
        assert.equal(errors.length,0,`page errors at ${width}px: ${errors.slice(0,2)}`);
        console.log(`Stage162 ${width}px fallback: location and change actions, success notice / retry PASS`);
      }catch(err){await captureFailure(page,`fallback-${width}`);throw err;}
      finally{await page.close();}
    }

    const page=await browser.newPage({viewport:{width:1024,height:900}});
    try{
      const origin=await prepareSyntheticOrigin(page);
      await page.goto(origin+'/index.html',{waitUntil:'domcontentloaded',timeout:60000});
      await openBackupSettings(page);
      await page.evaluate(async()=>{
        const filename='PL收集梦想生活_自动备份_2026-11-11.zip';
        const jsonName='PL收集梦想生活_自动备份_2026-11-10.json';
        const archive=JSON.stringify(buildCanonicalArchive());
        window.__locateOptions=null;window.showDirectoryPicker=async options=>{window.__locateOptions=options;return {kind:'directory',name:'ignored-selection'};};
        const handle={kind:'directory',name:'Stage162匿名备份文件夹',queryPermission:async()=> 'granted',entries:async function*(){yield [filename,{kind:'file',getFile:async()=>new File(['synthetic-invalid-zip'],filename,{type:'application/zip'})}];yield [jsonName,{kind:'file',getFile:async()=>new File([archive],jsonName,{type:'application/json'})}];}};
        externalBackupTargetCache={kind:'directory',handle,displayName:handle.name};
        setExternalBackupFallbackMode('');
        await updateExternalBackupUI();
      });
      assert.equal(await page.locator('#viewExternalBackupFilesBtn').innerText(),'备份列表');
      assert.equal(await page.locator('#chooseExternalBackupFolderBtn').innerText(),'更改保存文件夹');
      await page.locator('#viewExternalBackupFilesBtn').click();
      await page.locator('#externalBackupBrowserBackdrop').waitFor({state:'visible'});
      // The dialog opens before the directory enumeration and ZIP inspection finish.
      await page.locator('#externalBackupBrowserLocation').filter({hasText:/Stage162匿名备份文件夹/}).waitFor({state:'visible',timeout:10000});
      await page.locator('#externalBackupFileList').filter({hasText:/自动备份_2026-11-11\.zip/}).waitFor({state:'visible',timeout:10000});
      assert.match(await page.locator('#externalBackupBrowserLocation').innerText(),/Stage162匿名备份文件夹/);
      assert.match(await page.locator('#externalBackupFileList').innerText(),/自动备份_2026-11-11\.zip/);
      assert.match(await page.locator('#externalBackupFileList').innerText(),/校验失败/);
      assert.equal(await page.locator('[data-external-backup-view]').count(),0);
      assert.equal(await page.locator('#locateExternalBackupFolderBtn').isVisible(),true);
      assert.match(await page.locator('#externalBackupFileList').innerText(),/PL \d+ · PC \d+ · 模组 \d+ · 计划 \d+ · 记录 \d+/);
      {
        await page.locator('#locateExternalBackupFolderBtn').click();
        const result=await page.evaluate(()=>({mode:window.__locateOptions?.mode,start:window.__locateOptions?.startIn?.name,target:externalBackupTargetCache?.handle?.name}));
        assert.deepEqual(result,{mode:'read',start:'Stage162匿名备份文件夹',target:'Stage162匿名备份文件夹'});
      }
      console.log('Stage168 1024px folder list: re-select, read-only picker routing and invalid ZIP state PASS');
    }catch(err){await captureFailure(page,'folder-1024');throw err;}
    finally{await page.close();}
  }finally{await browser.close();}
})().catch(err=>{console.error(err.stack||err);process.exitCode=1;});
