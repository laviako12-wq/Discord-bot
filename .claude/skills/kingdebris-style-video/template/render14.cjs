const {chromium}=require('/opt/node-tools/node_modules/playwright');
const [,, from, to, step]=process.argv;
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
const p=await b.newPage({viewport:{width:1920,height:1080}});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text())});
await p.goto('http://localhost:8765/scene14.html');await p.waitForFunction('window.ready',null,{timeout:120000});
const fs=require('fs');fs.mkdirSync('framesX',{recursive:true});
for(let f=+from;f<+to;f+=+(step||1)){if(fs.existsSync(`framesX/f${String(f).padStart(5,'0')}.jpg`))continue;await p.evaluate(t=>window.setLT2(t),f/30);await p.screenshot({path:`framesX/f${String(f).padStart(5,'0')}.jpg`,type:'jpeg',quality:90})}
await b.close()})();
