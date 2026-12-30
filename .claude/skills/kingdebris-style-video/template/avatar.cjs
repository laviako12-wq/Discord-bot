const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8765/avatar.html');await p.waitForFunction('window.ready',null,{timeout:60000});
await p.evaluate(()=>window.setHT(1));
const V={a:{ry:.3,pos:[.1,1.5,3.75],look:[.2,1.28,0],fov:42},b:{ry:0,pos:[0,1.5,3.6],look:[0,1.3,0],fov:42}};
for(const k in V){await p.evaluate(v=>window.setAvatar(v),V[k]);await p.screenshot({path:`av_${k}.png`,clip:{x:0,y:420,width:1080,height:1080}})}
await b.close()})();
