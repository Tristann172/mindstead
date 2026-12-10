import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, open, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, basename, join } from 'node:path';

const local = path => new URL(path,import.meta.url);
const chromePath = process.env.MINDSTEAD_CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
assert(chromePath,'Set MINDSTEAD_CHROME to a Chromium executable.');
const profile = await mkdtemp(join(tmpdir(),'mindstead-woodland-'));
const chrome = spawn(chromePath,[
  '--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-port=0',
  '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',
  '--user-data-dir='+profile,'about:blank',
],{ windowsHide:true, stdio:['ignore','ignore','pipe'] });
let ws;
try {
  const port = await new Promise((done,fail) => {
    let log = '';
    const timeout = setTimeout(() => fail(new Error(log || 'Chrome startup timeout')),20000);
    chrome.stderr.on('data',data => {
      log = (log+data).slice(-4000);
      const found = log.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);
      if (found) { clearTimeout(timeout); done(found[1]); }
    });
    chrome.once('error',fail);
  });
  const tabs = await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await new Promise((done,fail) => {
    ws.addEventListener('open',done,{once:true});
    ws.addEventListener('error',fail,{once:true});
  });
  const pending = new Map();
  let id = 0;
  ws.onmessage = event => {
    const message = JSON.parse(event.data), entry = pending.get(message.id);
    if (!entry) return;
    pending.delete(message.id);
    clearTimeout(entry.timeout);
    if (message.error) entry.fail(message.error);
    else entry.done(message.result);
  };
  function call(method,params={}) {
    return new Promise((done,fail) => {
      const requestId = ++id;
      const timeout = setTimeout(() => fail(new Error(method+' timed out')),90000);
      pending.set(requestId,{done,fail,timeout});
      ws.send(JSON.stringify({id:requestId,method,params}));
    });
  }
  async function run(expression) {
    const result = await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }

  const width=1600,height=1050;
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await call('Page.navigate',{url:local('../../dist/map-mindstead/xem-map-mindstead-3d.html').href});
  await run(`new Promise((resolve,reject)=>{
    const start=Date.now();
    function check(){
      if(window.previewMindstead)resolve(true);
      else if(Date.now()-start>23000)reject(new Error(document.querySelector('#notice')?.textContent||'Viewer timeout'));
      else setTimeout(check,120);
    }
    check();
  })`);
  for(const [view,file] of [['map','01-toan-canh-map.jpg'],['garden','02-khu-vuon.jpg'],['river','03-cau-va-ben-be.jpg'],['camp','04-khu-trai.jpg'],['campContext','05-vi-tri-khu-trai.jpg'],['ponds','06-ho-bo-say.jpg'],['mines','07-ham-doi-xam.jpg'],['pondSouth','08-ho-bo-lieu.jpg'],['mineSouth','09-ham-da-reu.jpg'],['village','10-cac-diem-trong-lang.jpg']]){
    const info=await run(`window.previewMindstead(${JSON.stringify(view)},true)`);
    assert(info.ok&&info.active===view&&info.triangles>600000&&info.draws<175,JSON.stringify(info));
    const captured=await call('Page.captureScreenshot',{format:'jpeg',quality:95});
    await writeFile(local('../../dist/map-mindstead/'+file),Buffer.from(captured.data,'base64'));
    console.log(file, JSON.stringify(info));
  }
  if(process.argv.includes('--resources')){
    const dir=local('../../dist/map-mindstead/tai-nguyen/');
    await mkdir(dir,{recursive:true});
    const overview=await run("window.previewMindstead('resources',true)");
    assert(overview.ok && overview.active==='resources');
    const mapShot=await call('Page.captureScreenshot',{format:'jpeg',quality:94});
    await writeFile(new URL('00-so-do-14-diem.jpg',dir),Buffer.from(mapShot.data,'base64'));
    await call('Emulation.setDeviceMetricsOverride',{width:960,height:680,deviceScaleFactor:1,mobile:false});
    assert.equal(await run("document.querySelectorAll('#resourcePoint optgroup option').length"),14);
    for(let i=1;i<=14;i++){
      const number=String(i).padStart(2,'0');
      const info=await run(`window.previewMindstead('resource-${number}',true)`);
      assert(info.ok&&info.active==='resource-'+number&&info.triangles>100000);
      const shot=await call('Page.captureScreenshot',{format:'jpeg',quality:94});
      await writeFile(new URL(number+'-diem-tai-nguyen.jpg',dir),Buffer.from(shot.data,'base64'));
    }
    await run("const menu=document.querySelector('#resourcePoint');menu.value='resource-03';menu.dispatchEvent(new Event('change'))");
    assert.equal(await run("document.querySelector('#resourcePoint').value"),'resource-03');
    console.log('Resource overview and 14 separate viewpoints verified.');
  }
  await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:profile});
  await run("window.previewMindstead('map');document.querySelector('#download').click()");
  const download=join(profile,'thung-lung-mindstead.glb');
  const expected=await stat(local('../../dist/map-mindstead/thung-lung-mindstead.glb'));
  for(let attempt=0;attempt<60;attempt++){
    const info=await stat(download).catch(()=>null);
    if(info?.size===expected.size)break;
    await new Promise(done=>setTimeout(done,100));
  }
  assert.equal((await stat(download)).size,expected.size);
  const file=await open(download);
  try {
    const magic=Buffer.alloc(4);
    await file.read(magic,0,4,0);
    assert.equal(magic.toString(),'glTF');
  }finally{await file.close();}
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert((await run("window.previewMindstead('map')")).ok);
  await run("document.querySelector('#zoomIn').click();document.querySelector('canvas').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))");
  assert.equal(await run("document.querySelector('canvas').getContext('webgl2').getError()"),0);
  console.log('Offline preview and controls verified on desktop and mobile.');

} finally {
  ws?.close();
  chrome.kill();
  const [resolvedProfile,resolvedTemp] = await Promise.all([realpath(profile),realpath(tmpdir())]);
  if (dirname(resolvedProfile) === resolvedTemp && basename(resolvedProfile).startsWith('mindstead-woodland-')) {
    await rm(resolvedProfile,{recursive:true,force:true,maxRetries:2}).catch(() => {});
  }
}

