const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text())});
await p.goto('http://localhost:8765/scene7.html');await p.waitForFunction('window.ready',null,{timeout:180000});
// player runs toward angle a (direction (sin a, cos a)); camera behind-side
const shots=[
 ['A',{mode:'chase',t:.4,a:3.4,px:0,pz:0,run:false,pry:2.6,armUp:false,n:1,nb:1,gap:7,depth:.1,spread:0,hud:'1',pos:[3,2,-5],look:[0,1.6,2],fov:64,sub:'one cow wants to give me <span class="y">milk</span>'}],
 ['B',{mode:'chase',t:1.1,a:3.4,px:0,pz:0,run:true,n:100,nb:100,gap:3,depth:20,spread:.25,hud:'100',pos:[-6,2.2,4.5],look:[-1,1.8,2],fov:70,sub:'okay. thats a lot of cows.'}],
 ['C',{mode:'chase',t:1.7,a:3.4,px:0,pz:0,run:true,n:900,nb:300,gap:3,depth:60,spread:.35,hud:'1,000,000',pos:[2,26,9],look:[2,0,14],fov:64,sub:'they just want to give me <span class="y">milk</span>.'}],
 ['D',{mode:'ring',t:2.2,a:0,px:0,pz:0,run:false,pillar:5,armUp:true,pry:.5,n:900,nb:300,depth:14,hud:'1,000,000',pos:[5,7.5,9],look:[0,5.6,0],fov:62,sub:'...fine. ill take the milk.'}]];
for(const [n,s] of shots){await p.evaluate(s=>window.setH(s),s);await p.screenshot({path:`h_${n}.jpg`,type:'jpeg',quality:90})}
await b.close()})();
