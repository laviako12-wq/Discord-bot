const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text())});
await p.goto('http://localhost:8765/scene2.html');await p.waitForFunction('window.ready',null,{timeout:90000});
const spec={pos:[4.4,1.8,6.9],look:[0,3.0,0],fov:70,player:[1.6,0,2.4],prot:2.9,sub:'barely a hop.'};
await p.evaluate(([t,s])=>window.setShot(t,s),[2.4+0.3,spec]);
await p.screenshot({path:'shot2.jpg',type:'jpeg',quality:92});await b.close()})();
