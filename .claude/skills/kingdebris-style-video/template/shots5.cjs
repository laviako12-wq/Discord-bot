const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text())});
await p.goto('http://localhost:8765/scene5.html');await p.waitForFunction('window.ready',null,{timeout:120000});
const shots=[
 ['A',{fall:-1,pool:0,fire:false,pos:[-3,2.2,9],look:[0,3,0],fov:64,player:[-.6,3.4],prot:.35,armUp:false,hud:'0',sub:'what if it rained <span class="y">lava</span>'}],
 ['B',{fall:1.2,pool:0,fire:false,pos:[1,1.4,8],look:[0,12,0],fov:80,player:[-1,4],prot:.3,armUp:true,hud:'100',sub:'on a whole <span class="y">village</span>?'}],
 ['C',{fall:3.4,pool:0,fire:true,pos:[1,9,15],look:[4,3,-8],fov:68,player:[-1.4,5],prot:.3,armUp:false,hud:'1,000',sub:'okay. run.'}],
 ['D',{fall:6,pool:2.6,poolR:40,fire:true,pos:[2.5,6.5,9],look:[0,3.4,0],fov:64,player:[0,0],pillar:5,prot:.4,armUp:false,hud:'10,000',sub:'the village is <span class="y">gone</span>.'}]];
for(const [n,s] of shots){await p.evaluate(s=>window.setL(s),s);await p.screenshot({path:`l_${n}.jpg`,type:'jpeg',quality:90})}
await b.close()})();
