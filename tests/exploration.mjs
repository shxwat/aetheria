// Run against a local Vite server: node tests/exploration.mjs http://localhost:5173
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('../', import.meta.url));
const url = new URL(process.argv[2] || 'http://localhost:5173');
url.searchParams.set('qa', '1');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const output = path.resolve(root, 'validation', stamp);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--disable-backgrounding-occluded-windows'] });
const page = await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
page.setDefaultTimeout(60000);
const errors = [];
page.on('pageerror', e=>errors.push(e.message));
const results = {};
try {
  await page.goto(url.href, { waitUntil:'domcontentloaded', timeout:120000 });
  await page.waitForFunction(()=>window.aetheria?.explorer,undefined,{timeout:150000});
  const keys=await page.evaluate(()=>Object.keys(window.aetheria.validationViews));
  assert.equal(keys.length,7);
  for (const key of keys) {
    const img=await page.evaluate(key=>{
      const a=window.aetheria;
      const savedPosition=a.camera.position.clone(), savedRotation=a.camera.quaternion.clone();
      const view=a.validationViews[key];
      a.camera.position.copy(view.position);a.camera.lookAt(view.target);
      a.camera.updateMatrixWorld(true);
      a.renderer.render(a.scene,a.camera);
      const image=a.renderer.domElement.toDataURL('image/png').split(',')[1];
      a.camera.position.copy(savedPosition);a.camera.quaternion.copy(savedRotation);
      return image;
    },key);
    await writeFile(path.join(output,key+'.png'),Buffer.from(img,'base64'));
  }
  console.log('Captured seven views in', output);
  const routes = await page.evaluate(()=>window.aetheria.routes);
  const feet = ()=>page.evaluate(()=>window.aetheria.explorer.feet.toArray());
  const mode = ()=>page.evaluate(()=>window.aetheria.explorer.mode);
  const advance = seconds=>page.evaluate(duration=>{
    const {explorer}=window.aetheria;
    for(let i=0;i<Math.ceil(duration*90);i++) explorer.update(1/90);
  },seconds);
  // Use actual DOM keyboard and mouse listeners, with fixed simulation steps
  // so test duration and movement are independent of the host GPU.
  const walkTo = async ([x,z])=>{
    const result=await page.evaluate(({x,z})=>{
      const {explorer:e,camera}=window.aetheria;
      const key=(type,code)=>window.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}));
      const step=n=>{for(let i=0;i<n;i++)e.update(1/90);};
      key('keyup','KeyW');
      step(45);
      const steer=()=>{
        const a=e.feet;
        const desired=Math.atan2(-(x-a.x),-(z-a.z));
        const dir=camera.getWorldDirection(a.clone());
        const yaw=Math.atan2(-dir.x,-dir.z);
        const difference=Math.atan2(Math.sin(desired-yaw),Math.cos(desired-yaw));
        window.dispatchEvent(new MouseEvent('mousemove',{movementX:Math.round(-difference/.00225),bubbles:true}));
      };
      steer();
      step(45);
      key('keydown','KeyW');
      let frames=0;
      for(;frames<2400;frames++){
        if(Math.hypot(e.feet.x-x,e.feet.z-z)<.23) break;
        if(frames>0 && frames%24===0) steer();
        e.update(1/90);
      }
      key('keyup','KeyW');
      step(50);
      return {feet:e.feet.toArray(),distance:Math.hypot(e.feet.x-x,e.feet.z-z),frames,mode:e.mode,paused:e.paused,locked:!!document.pointerLockElement};
    },{x,z});
    assert.ok(result.distance<.8,`Cannot reach ${x},${z}: ${JSON.stringify(result)}`);
  };
  const interact=async pattern=>{
    const prompt=await page.evaluate(()=>window.aetheria.explorer.state.prompt);
    assert.match(prompt,pattern, `unexpected interaction: ${prompt}`);
    await page.keyboard.press('e');
    await advance(.15);
    return prompt;
  };
  await page.locator('#explore').click();
  await page.waitForFunction(()=>window.aetheria.explorer.mode==='walk' && !!document.pointerLockElement);
  await advance(2);
  let p=await feet();
  await page.keyboard.down('Space');await advance(.14);await page.keyboard.up('Space');
  assert.ok((await feet())[1]>p[1]+.28,'Jump must raise the player');
  await advance(1);
  for(const point of routes.A.slice(1)) {
    await walkTo(point);
    if(point[1]===9) await interact(/fireflies|lantern/i);
  }
  results.A={end:await feet(),interaction:await interact(/fountain|ripple/i)};
  for(const point of routes.B.slice(1)) await walkTo(point);
  results.B={end:await feet()};
  console.log('Verified entrance, fountain, bridge and mill');
  for(const point of routes.C.slice(1)) {
    await walkTo(point);
    if (point[1]===-34) { await interact(/gate/i);await page.waitForTimeout(2100); }
  }
  results.C={end:await feet()};
  for(const point of routes.D.slice(1)) {
    await walkTo(point);
    if(point[0]===43) await interact(/tree|ancient|awaken|energy/i);
  }
  await interact(/portal|island|cross|travel/i);
  p=await feet();
  assert.ok(Math.hypot(p[0]+43,p[2]+21)<7 && p[1]>20, 'Portal must move player to floating island');
  results.D={end:p};
  await page.keyboard.press('v');
  assert.equal(await mode(),'aerial');
  await advance(2);
  const before=await page.evaluate(()=>window.aetheria.camera.position.toArray());
  await page.keyboard.down('w');await page.keyboard.down('r');await advance(1.1);await page.keyboard.up('w');await page.keyboard.up('r');
  const after=await page.evaluate(()=>window.aetheria.camera.position.toArray());
  assert.ok(Math.hypot(...after.map((v,i)=>v-before[i]))>4);
  await page.keyboard.press('v');
  await advance(2);
  assert.equal(await mode(),'walk');
  const returned=await feet();
  assert.ok(Math.hypot(p[0]-returned[0],p[2]-returned[2])<.2);
  await page.keyboard.down('w');await advance(.35);await page.keyboard.up('w');
  const moved=await feet();
  assert.ok(Math.hypot(returned[0]-moved[0],returned[2]-moved[2])>.45);
  results.E={saved:p,returned,moved};
  await page.keyboard.press('r');await advance(.5);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>window.aetheria.explorer.paused);
  await page.locator('#tour').evaluate(button=>button.click());
  await advance(2);
  assert.equal(await mode(),'tour');
  const shots=await page.evaluate(()=>{
    const {explorer:e}=window.aetheria;
    const names=new Set();
    let maxSpeed=0,last;
    for(let t=0;t<e.tourDuration;t+=0.05){
      const sample=e.sampleTour(t/e.tourDuration);
      if(!sample.position.toArray().every(Number.isFinite)||!sample.target.toArray().every(Number.isFinite))throw Error('Non-finite tour frame');
      if(last)maxSpeed=Math.max(maxSpeed,sample.position.distanceTo(last)/.05);
      last=sample.position;
      names.add(sample.label);
      e.update(.05);
    }
    e.update(.1);
    return {names:[...names],maxSpeed,endMode:e.mode,duration:e.tourDuration};
  });
  assert.equal(shots.endMode,'aerial');
  assert.ok(shots.names.length>=10 && shots.maxSpeed<45,JSON.stringify(shots));
  await page.locator('#tour').evaluate(button=>button.click());
  await advance(4);
  await page.keyboard.press('v');await advance(2);
  assert.equal(await mode(),'walk');
  results.F=shots;
  const flags=await page.evaluate(()=>window.aetheria.flags);
  assert.ok(flags.ripples>=1 && flags.gate && flags.tree && flags.portal>=1 && flags.fireflies>=1);
  results.interactions=flags;
  assert.deepEqual(errors,[]);
  await writeFile(path.join(output,'routes.json'),JSON.stringify({routes:results,errors},null,2));
  console.log(JSON.stringify({output,results},null,2));
} finally { await browser.close(); }
