const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8765/scene3.html');await p.waitForFunction('window.ready',null,{timeout:90000});
const shots=[
 ['A',0.5,{pos:[3.4,1.5,7.6],look:[0,2.6,0],fov:62,player:[-1.5,0,0.7],prot:0.6,sub:'how many <span class="y">TNT</span>'}],
 ['B',1.8,{pos:[2.8,1.3,5.2],look:[0,2.2,0],fov:70,player:[-2.2,0,0.6],prot:1.4,sub:'light the fuse...'}],
 ['C',2.7,{pos:[4.4,1.8,6.9],look:[0,3.0,0],fov:70,player:[1.6,0,2.4],prot:2.9,sub:'barely a hop.'}],
 ['D',3.6,{pos:[3.0,1.0,5.0],look:[0,5.0,0],fov:80,player:[-1.6,0,0.9],prot:0.8,sub:'6 blocks.'}]];
for(const [n,t,s] of shots){await p.evaluate(([t,s])=>window.setShot(t,s),[t,s]);await p.screenshot({path:`shot_${n}.jpg`,type:'jpeg',quality:90})}
await b.close()})();
