const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text())});
await p.goto('http://localhost:8765/scene8.html');await p.waitForFunction('window.ready',null,{timeout:60000});
for(const [n,t] of [['A',27.5],['B',28.9],['C',30.2],['D',31]]){await p.evaluate(t=>window.setHT(t),t);await p.screenshot({path:`e_${n}.jpg`,type:'jpeg',quality:90})}
await b.close()})();
