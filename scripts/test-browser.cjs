// Requires Node 22+ and an installed Chrome. Start the HTTP server before running.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const os = require('node:os');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'christmas-browser-'));
const baseUrl = process.env.TEST_URL || 'http://127.0.0.1:8765/';
const chromePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const wait = ms => new Promise(r=>setTimeout(r,ms));
const chrome = spawn(chromePath, [
  '--headless=new','--remote-debugging-port=0','--remote-allow-origins=*',
  '--user-data-dir='+path.join(out,'chrome-profile'),'--no-first-run','--no-default-browser-check',
  '--use-angle=swiftshader','--enable-unsafe-swiftshader','about:blank'
], {windowsHide:true,stdio:'ignore'});
let ws, id=0; const pending=new Map(), events=[]; const results=[];
function check(name,pass,detail){results.push({name,pass,detail}); console.log(JSON.stringify(results.at(-1)));}
async function connect(){
 for(let i=0;i<50;i++){try{let port=fs.readFileSync(path.join(out,'chrome-profile','DevToolsActivePort'),'utf8').split('\n')[0];let targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();let t=targets.find(t=>t.type==='page');if(t){ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});break;}}catch{}await wait(200);}
 if(!ws)throw Error('Chrome CDP did not start');
 ws.onmessage=e=>{let msg=JSON.parse(e.data);if(msg.id){let p=pending.get(msg.id);pending.delete(msg.id);msg.error?p.reject(Error(JSON.stringify(msg.error))):p.resolve(msg.result);}else events.push(msg);};
}
function cmd(method,params={}){return new Promise((resolve,reject)=>{let n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));});}
async function ev(expression){let r=await cmd('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
const probes = `
window.__probe={rafs:new Set(),timers:new Set(),listeners:[],contexts:[],renders:0,disposedGeo:0,disposedMat:0};
const p=window.__probe;
let three;
Object.defineProperty(window, 'THREE', {configurable:true,get(){return three},set(value){
 three=value;let Ctor;
 Object.defineProperty(value,'WebGLRenderer',{configurable:true,get(){return Ctor},set(C){
 Ctor=class extends C {constructor(...args){super(...args);p.renderer=this;const render=this.render;this.render=(scene,camera)=>{p.scene=scene;p.camera=camera;p.renders++;return render.call(this,scene,camera)};}}
 }});
}});
const raf=window.requestAnimationFrame.bind(window),caf=window.cancelAnimationFrame.bind(window);
window.requestAnimationFrame=cb=>{let id=raf(t=>{p.rafs.delete(id);cb(t)});p.rafs.add(id);return id;};
window.cancelAnimationFrame=id=>{p.rafs.delete(id);caf(id)};
const st=window.setTimeout.bind(window),ct=window.clearTimeout.bind(window);
window.setTimeout=(cb,ms,...args)=>{let id=st(()=>{p.timers.delete(id);cb(...args)},ms);p.timers.add(id);return id;};
window.clearTimeout=id=>{p.timers.delete(id);ct(id)};
const add=EventTarget.prototype.addEventListener,remove=EventTarget.prototype.removeEventListener;
EventTarget.prototype.addEventListener=function(type,cb,opt){p.listeners.push({target:this,type,cb,capture:typeof opt==='boolean'?opt:!!opt?.capture});return add.call(this,type,cb,opt)};
EventTarget.prototype.removeEventListener=function(type,cb,opt){let capture=typeof opt==='boolean'?opt:!!opt?.capture;p.listeners=p.listeners.filter(x=>!(x.target===this&&x.type===type&&x.cb===cb&&x.capture===capture));return remove.call(this,type,cb,opt)};
const AC=window.AudioContext;window.AudioContext=class extends AC{constructor(...a){super(...a);p.contexts.push(this)}};
`;
async function load(width,height,mobile=false){
 await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:mobile?3:1,mobile});
 await cmd('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5});
 await cmd('Page.navigate',{url:baseUrl});
 for(let i=0;i<100;i++){try{if(await ev("!!globalThis.THREE && !!document.querySelector('#btn-regrow') && document.readyState==='complete'"))break;}catch{}await wait(100);}
 await ev(`(()=>{const p=__probe;const gd=THREE.BufferGeometry.prototype.dispose;THREE.BufferGeometry.prototype.dispose=function(){p.disposedGeo++;return gd.call(this)};const md=THREE.Material.prototype.dispose;THREE.Material.prototype.dispose=function(){p.disposedMat++;return md.call(this)}})()`);
 await wait(4500);
}
async function snap(name){let r=await cmd('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name+'.png'),Buffer.from(r.data,'base64'));}
async function click(selector){await ev(`document.querySelector(${JSON.stringify(selector)}).click()`);}
async function circle(width,height){for(let i=0;i<=32;i++){let a=i/32*Math.PI*2;await cmd('Input.dispatchMouseEvent',{type:'mouseMoved',x:width/2+60*Math.cos(a),y:height/2+60*Math.sin(a)});}}
async function runViewport(name,w,h,mobile){
 await load(w,h,mobile);
 let base=await ev(`(()=>{let counts=[];__probe.scene.traverse(o=>{if(o.isPoints)counts.push(o.geometry.attributes.position.count)});return {counts,renders:__probe.renders,width:innerWidth,height:innerHeight,canvas:[document.querySelector('canvas').width,document.querySelector('canvas').height],dpr:devicePixelRatio}})()`);
 check(name+' scene and particles',base.width===w&&base.height===h&&base.renders>0&&[18000,1200,900,1100,750,140].every(n=>base.counts.includes(n)),base);
 await snap(name);
 let growth=await ev(`(()=>{let t;__probe.scene.traverse(o=>{if(o.isPoints&&o.geometry.attributes.position.count===18000)t=o});return Array.from(t.geometry.attributes.aAlpha.array).filter(a=>a>0).length})()`);
 check(name+' opening growth',growth>15000,{lit:growth});
 await click('#btn-auto-heal');check(name+' auto heal toggle',await ev("!document.querySelector('#btn-auto-heal').classList.contains('active')"));await click('#btn-auto-heal');
 await click('#btn-touch-mode');check(name+' lock toggle',await ev("document.querySelector('#btn-touch-mode').classList.contains('active')"));await click('#btn-touch-mode');
 await click('#btn-hide-ui');let hidden=await ev("document.body.classList.contains('ui-hidden') && getComputedStyle(document.querySelector('#btn-restore-ui')).display!=='none'");await click('#btn-restore-ui');check(name+' hide restore',hidden&&await ev("!document.body.classList.contains('ui-hidden')"));
 await cmd('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyH',key:'h'});let kh=await ev("document.body.classList.contains('ui-hidden')");await cmd('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyH',key:'h'});check(name+' H shortcut',kh);
 await cmd('Input.dispatchKeyEvent',{type:'keyDown',code:'Space',key:' '});let reset=await ev(`(()=>{let t;__probe.scene.traverse(o=>{if(o.isPoints&&o.geometry.attributes.position.count===18000)t=o});return Array.from(t.geometry.attributes.aAlpha.array).filter(a=>a===0).length})()`);check(name+' Space regrow',reset>10000,{unlit:reset});
 await click('#btn-regrow');check(name+' regrow button',await ev("document.querySelector('#btn-regrow')!==null"));
 await cmd('Input.dispatchKeyEvent',{type:'keyDown',code:'KeyM',key:'m'});await wait(600);let audio=await ev("({paused:document.querySelector('audio').paused,time:document.querySelector('audio').currentTime,contexts:__probe.contexts.map(c=>c.state)})");check(name+' M music playback',!audio.paused&&audio.time>0,audio);await click('#btn-music');check(name+' music pause',await ev("document.querySelector('audio').paused"));
 let before=await ev("__probe.camera.position.toArray()");if(mobile){await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:15,y:400,id:1}]});await cmd('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:85,y:430,id:1}]});await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cmd('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:50,y:400,id:1},{x:200,y:400,id:2}]});await cmd('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:25,y:400,id:1},{x:230,y:400,id:2}]});await cmd('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}else{await cmd('Input.dispatchMouseEvent',{type:'mouseWheel',x:50,y:400,deltaY:-120,deltaX:0});}await wait(150);let after=await ev("__probe.camera.position.toArray()");check(name+' orbit/zoom input',JSON.stringify(before)!==JSON.stringify(after),{before,after});
 if(mobile){
 await click('#btn-touch-mode');
 await ev(`(()=>{const canvas=document.querySelector('canvas');for(let i=0;i<=32;i++){const a=i/32*Math.PI*2;const touch=new Touch({identifier:7,target:canvas,clientX:innerWidth/2+60*Math.cos(a),clientY:innerHeight/2+60*Math.sin(a)});canvas.dispatchEvent(new TouchEvent(i===0?'touchstart':'touchmove',{touches:[touch],targetTouches:[touch],changedTouches:[touch],bubbles:true,cancelable:true}));}canvas.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[],bubbles:true}));})()`);
 }else{await circle(w,h);}
 await wait(330);let fw=await ev("({toast:document.querySelector('#gesture-toast').innerText,groups:__probe.scene.children.filter(o=>o.type==='Group').length})");check(name+' circle three fireworks',fw.toast.includes('3D')&&fw.groups>=5,fw);
 await snap(name+'-fireworks');
 let ctx=await ev("__probe.contexts.map(c=>c.state)");check(name+' fireworks audio context',ctx.includes('running'),ctx);
 let beforeClean=await ev("({raf:__probe.rafs.size,timers:__probe.timers.size,listeners:__probe.listeners.length})");
 await ev(`import('./src/main.js').then(m=>{for(let i=0;i<=32;i++){const a=i/32*Math.PI*2;window.dispatchEvent(new MouseEvent('mousemove',{clientX:innerWidth/2+60*Math.cos(a),clientY:innerHeight/2+60*Math.sin(a)}));}window.__pendingAtDispose=__probe.timers.size;m.app.dispose();m.app.dispose()})`);await wait(400);let cleaned=await ev("({raf:__probe.rafs.size,timers:__probe.timers.size,listeners:__probe.listeners.length,children:__probe.scene.children.length,geo:__probe.disposedGeo,mat:__probe.disposedMat,contexts:__probe.contexts.map(c=>c.state),paused:document.querySelector('audio').paused,renders:__probe.renders})");await wait(150);let renders=await ev('__probe.renders');check(name+' dispose resources',cleaned.raf===0&&cleaned.timers===0&&cleaned.children===0&&cleaned.geo>0&&cleaned.mat>0&&cleaned.contexts.every(x=>x==='closed')&&cleaned.paused&&renders===cleaned.renders&&cleaned.listeners<beforeClean.listeners,{beforeClean,cleaned,renders,pendingAtDispose:await ev('__pendingAtDispose')});
}
(async()=>{try{
 await connect();await cmd('Page.enable');await cmd('Runtime.enable');await cmd('Log.enable');await cmd('Page.addScriptToEvaluateOnNewDocument',{source:probes});
 await runViewport('desktop',1440,900,false);
 await runViewport('mobile',390,844,true);

 const fireworkChecks = await ev("import('./scripts/test-fireworks.js').then(module => module.runFireworksChecks())");
 for (const result of fireworkChecks) check(result.name, result.pass, result.detail);
 let particleChecks=await ev(`(async()=>{
 const {createParticleSystem}=await import('./src/particles/particleSystem.js');
 const {disposeScene}=await import('./src/engine/resources.js');
 const scene=new THREE.Scene();const particles=createParticleSystem({scene,pixelRatio:1});
 const points=[];scene.traverse(o=>{if(o.isPoints)points.push(o)});
 const tree=points.find(o=>o.geometry.attributes.position.count===18000);
 const streams=points.find(o=>o.geometry.attributes.position.count===1100);
 const snow=points.find(o=>o.geometry.attributes.position.count===750);
 const trail=points.find(o=>o.geometry.attributes.position.count===140);
 const positions=tree.geometry.attributes.position.array;
 const original=positions.slice();const alpha=tree.geometry.attributes.aAlpha.array;
 const start=performance.now()*0.001;
 particles.updateTree(start+0.5,0.05,true);
 const partial=Array.from(alpha).filter(x=>x>0).length;
 const flowing=Array.from(streams.geometry.attributes.aAlpha.array).some(x=>x>0);
 particles.updateTree(start+6,0.05,true);
 const grown=Array.from(alpha).filter(x=>x>0.9).length;
 scene.updateMatrixWorld(true);
 const world=tree.localToWorld(new THREE.Vector3().fromArray(original));
 particles.explodeNear(world,0.01,1.18);particles.updateTree(start+6.05,0.05,false);
 const moved=positions[0]!==original[0]||positions[1]!==original[1]||positions[2]!==original[2];
 for(let i=0;i<60;i++)particles.updateTree(start+6.1+i*0.05,0.05,false);
 const faded=alpha[0]===0;
 particles.updateTree(start+10,0.05,true);
 const healed=positions[0]===original[0]&&positions[1]===original[1]&&positions[2]===original[2]&&alpha[0]>0.9;
 particles.regrow();const reset=Array.from(alpha).every(x=>x===0);
 const snowPos=snow.geometry.attributes.position.array;snowPos[1]=-21;
 particles.spawnCursorSpark(new THREE.Vector3(0,1,0));particles.updateBackground(start+1);
 const spark=Array.from(trail.geometry.attributes.aAlpha.array).some(x=>x>0);
 const recycled=snowPos[1]===24;
 for(let i=0;i<25;i++)particles.updateBackground(start+2+i*0.05);
 const trailExpired=Array.from(trail.geometry.attributes.aAlpha.array).every(x=>x===0);
 particles.setPixelRatio(2.25);
 const ratios=points.map(o=>o.material.uniforms.uPixelRatio.value);
 const count=points.reduce((sum,o)=>sum+o.geometry.attributes.position.count,0);
 const distinctGeometry=new Set(points.map(o=>o.geometry));const distinctMaterial=new Set(points.map(o=>o.material));
 let disposedGeometry=0,disposedMaterial=0;for(const g of distinctGeometry)g.addEventListener('dispose',()=>disposedGeometry++);for(const m of distinctMaterial)m.addEventListener('dispose',()=>disposedMaterial++);
 disposeScene(scene);disposeScene(scene);
 return {partial,flowing,grown,moved,faded,healed,reset,spark,recycled,trailExpired,ratios,count,disposedGeometry,disposedMaterial,children:scene.children.length};})()`);
 check('A2 progressive growth and original particle counts',particleChecks.count===22090&&particleChecks.partial>0&&particleChecks.partial<18000&&particleChecks.flowing&&particleChecks.grown===18000,particleChecks);
 check('A2 explosion moves particles then fades with autoHeal off',particleChecks.moved&&particleChecks.faded,particleChecks);
 check('A2 autoHeal restores original target and regrow resets all',particleChecks.healed&&particleChecks.reset,particleChecks);
 check('A2 snow recycling and cursor spark expiration',particleChecks.recycled&&particleChecks.spark&&particleChecks.trailExpired,particleChecks);
 check('A2 all six particle systems receive DPR',particleChecks.ratios.length===6&&particleChecks.ratios.every(x=>x===2.25),particleChecks);
 check('A2 particle resources dispose once including shared materials',particleChecks.disposedGeometry===6&&particleChecks.disposedMaterial===2&&particleChecks.children===0,particleChecks);
 let modules=await ev(`(async()=>{
 const {createSceneEngine}=await import('./src/engine/scene.js');
 const {createLifetime}=await import('./src/engine/lifetime.js');
 const {disposeScene}=await import('./src/engine/resources.js');
 const canvas=document.createElement('canvas');document.body.append(canvas);const e=createSceneEngine({canvas});
 const before=e.camera.position.toArray();e.cancelOrbitGesture();const after=e.camera.position.toArray();
 e.resize({width:600,height:400,pixelRatio:2});const aspect=e.camera.aspect;const ratio=e.DPR;
 let invalid=0;for(const size of [{width:0,height:400,pixelRatio:1},{width:NaN,height:400,pixelRatio:1},{width:600,height:400,pixelRatio:Infinity}]){try{e.resize(size)}catch(err){if(err.code==='INVALID_ARGUMENT')invalid++}}
 const unchanged=e.camera.aspect===aspect&&e.DPR===ratio;
 const sc=new THREE.Scene(),g=new THREE.BufferGeometry(),m=new THREE.PointsMaterial();let gd=0,md=0;g.addEventListener('dispose',()=>gd++);m.addEventListener('dispose',()=>md++);sc.add(new THREE.Points(g,m),new THREE.Points(g,m));disposeScene(sc);disposeScene(sc);
 const l=createLifetime();let callbacks=0;const target=new EventTarget();l.listen(target,'x',()=>callbacks++);l.requestFrame(()=>callbacks++);l.scheduleTimeout(()=>callbacks++,20);l.dispose();l.dispose();target.dispatchEvent(new Event('x'));await new Promise(r=>setTimeout(r,60));
 e.dispose();canvas.remove();return {before,after,aspect,ratio,invalid,unchanged,gd,md,callbacks,disposed:l.disposed};})()`);
 check('A1 controls cancellation preserves camera',modules.before.every((v,i)=>Math.abs(v-modules.after[i])<1e-8),modules);
 check('A1 renderer validates viewport without mutation',modules.invalid===3&&modules.unchanged&&modules.ratio===2&&modules.aspect===1.5,modules);
 check('A1 shared GPU resource disposal is unique',modules.gd===1&&modules.md===1,modules);
 check('A1 lifetime cancels RAF timer and listener',modules.callbacks===0&&modules.disposed,modules);
 // Isolated engine: actual browser DOM/WebGL, DPR changes, failure and duplicate dispose.
 let isolated=await ev(`(async()=>{let {createSceneEngine}=await import('./src/engine/scene.js');let codes=[];for(const canvas of [null,document.createElement('div')]){try{createSceneEngine({canvas})}catch(e){codes.push(e.code)}}let canvas=document.createElement('canvas');document.body.append(canvas);let eng=createSceneEngine({canvas});let mat=new THREE.ShaderMaterial(),geo=new THREE.BufferGeometry();eng.scene.add(new THREE.Points(geo,mat));Object.defineProperty(window,'devicePixelRatio',{value:1.75,configurable:true});eng.update();let dpr=eng.DPR;Object.defineProperty(window,'devicePixelRatio',{value:4,configurable:true});eng.resize();let capped=eng.DPR;eng.dispose();eng.dispose();let bad=document.createElement('canvas');bad.getContext=()=>null;try{createSceneEngine({canvas:bad})}catch(e){codes.push(e.code)}canvas.remove();return {codes,dpr,capped,state:eng.lifecycle}})()`);check('canvas validation, WebGL init failure, live/capped DPR, idempotent dispose',isolated.codes.join(',')==='INVALID_ARGUMENT,INVALID_ARGUMENT,WEBGL_INIT_FAILED'&&isolated.dpr===1.75&&isolated.capped===2.5&&isolated.state==='disposed',isolated);
 await load(1440,900,false);
 await cmd('Emulation.setDeviceMetricsOverride',{width:1100,height:720,deviceScaleFactor:2,mobile:false});await wait(200);
 let resized=await ev(`(()=>{let ratios=[];__probe.scene.traverse(o=>{if(o.material?.uniforms?.uPixelRatio)ratios.push(o.material.uniforms.uPixelRatio.value)});return {aspect:__probe.camera.aspect,canvas:[document.querySelector('canvas').width,document.querySelector('canvas').height],ratios}})()`);
 check('application resize updates canvas camera and shader DPR',resized.canvas[0]===2200&&resized.canvas[1]===1440&&resized.ratios.every(x=>x===2)&&Math.abs(resized.aspect-1100/720)<1e-8,resized);
 for(let i=0;i<3;i++){await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:550,y:360,button:'left',clickCount:1});await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:550,y:360,button:'left',clickCount:1});}await wait(400);
 check('three effective clicks auto BGM',await ev("!document.querySelector('audio').paused && document.querySelector('audio').volume===0.85"));
 let fatal=await ev(`(async()=>{const m=await import('./src/main.js');__probe.renderer.getContext().getExtension('WEBGL_lose_context').loseContext();await new Promise(r=>setTimeout(r,200));return {lifecycle:m.app.lifecycle,raf:__probe.rafs.size,children:__probe.scene.children.length}})()`);check('WebGL context loss stops app',fatal.lifecycle==='disposed'&&fatal.raf===0&&fatal.children===0,fatal);
 }catch(e){check('harness execution',false,e.stack)}finally{let logs=events.filter(e=>['Runtime.exceptionThrown','Runtime.consoleAPICalled','Log.entryAdded'].includes(e.method));fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({results,logs},null,2));console.log('ARTIFACTS '+out);if(ws){try{await cmd('Browser.close')}catch{}ws.close()}chrome.kill();process.exitCode=results.some(r=>!r.pass)?1:0;}})();