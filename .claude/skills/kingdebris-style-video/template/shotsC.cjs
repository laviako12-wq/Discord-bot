const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text())});
await p.goto('http://localhost:8765/scene6.html');await p.waitForFunction('window.ready',null,{timeout:180000});
const shots=[
 ['A',{t:0,fall:0,heap:0,pos:[-3,2.2,9],look:[0,3,0],fov:64,prot:.35,armUp:true,hud:'0',sub:'what if it rained <span class="y">cows</span>'}],
 ['B',{t:2.3,fall:140,heap:0,pos:[2,1.6,7],look:[0,14,0],fov:78,prot:.3,armUp:true,hud:'100',sub:'on a whole <span class="y">village</span>?'}],
 ['C',{t:4.1,fall:250,heap:150,pos:[1,6,15],look:[0,3,-4],fov:68,prot:.3,armUp:false,hud:'1,000',sub:'okay. this is fine.'}],
 ['D',{t:6,fall:60,heap:850,pillar:5,pos:[5,'P',11],look:[-.6,5.5,3.2],fov:62,prot:.4,armUp:false,hud:'10,000',sub:'the village is <span class="y">gone</span>.'}]];
for(const [n,s] of shots){if(s.pos[1]==='P')s.pos[1]=7;await p.evaluate(s=>window.setC(s),s);await p.screenshot({path:`c_${n}.jpg`,type:'jpeg',quality:90})}
await b.close()})();
