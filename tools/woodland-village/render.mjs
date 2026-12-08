import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, basename, join } from 'node:path';

const local = path => new URL(path,import.meta.url);
const output = local('../../dist/woodland-village/');
const entries = JSON.parse(await readFile(new URL('manifest.json',output)));
const draft = process.argv.includes('--draft');
const resultDir = new URL(draft ? 'draft/' : 'renders/',output);
const allowed = new Map([['/',local('presentation.html')],['/output/manifest.json',new URL('manifest.json',output)]]);
for (const { output: path } of entries) allowed.set('/output/'+path,new URL(path,output));
for (const file of ['three.module.js','three.core.js']) allowed.set('/three/'+file,local('../../client/vendor/three/'+file));
const contentTypes = { html:'text/html',js:'text/javascript',json:'application/json',glb:'model/gltf-binary' };
const server = createServer(async (request,response) => {
  const path = allowed.get(request.url);
  if (!path) { response.writeHead(404).end(); return; }
  try {
    const info = await stat(path);
    const type = contentTypes[path.pathname.split('.').at(-1)];
    response.writeHead(200,{'Content-Type':type,'Content-Length':info.size});
    createReadStream(path).pipe(response);
  } catch { response.writeHead(500).end(); }
});
const chromePath = process.env.MINDSTEAD_CHROME || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
assert(chromePath,'Set MINDSTEAD_CHROME to a Chromium executable.');
await mkdir(resultDir,{recursive:true});
await new Promise(done => server.listen(0,'127.0.0.1',done));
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
  const width = draft ? 960 : 3840, height = draft ? 540 : 2160;
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await call('Page.navigate',{url:'http://127.0.0.1:'+server.address().port});
  await run(`new Promise((resolve,reject) => {
    const start=Date.now();
    const check = () => {
      if (window.showModel) resolve();
      else if (Date.now()-start>15000) reject(new Error('Presentation page did not initialize'));
      else setTimeout(check,100);
    };
    check();
  })`);
  const selected = process.argv.includes('--village') ? entries.slice(-1) : entries;
  for (const { name } of selected) {
    for (const view of name === 'woodland-village' ? ['overview','street'] : ['front','rear']) {
      const info = await run('window.showModel('+JSON.stringify(name)+','+JSON.stringify(view)+')');
      assert(info.width === width && info.height === height && info.triangles > 1000);
      const result = await call('Page.captureScreenshot',{format:'jpeg',quality:draft ? 88:95});
      const file = name+'-'+view+'.jpg';
      await writeFile(new URL(file,resultDir),Buffer.from(result.data,'base64'));
      console.log(file, width+'x'+height);
    }
  }
} finally {
  ws?.close();
  chrome.kill();
  server.closeAllConnections();
  server.close();
  const [resolvedProfile,resolvedTemp] = await Promise.all([realpath(profile),realpath(tmpdir())]);
  if (dirname(resolvedProfile) === resolvedTemp && basename(resolvedProfile).startsWith('mindstead-woodland-')) {
    await rm(resolvedProfile,{recursive:true,force:true,maxRetries:2}).catch(() => {});
  }
}
