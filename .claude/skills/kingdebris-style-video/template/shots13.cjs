const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8765/scene13.html');await p.waitForFunction('window.ready',null,{timeout:60000});let i=0;
for(const t of [23.9,25.4,27.4,28.9,30,31.8,32.8,35]){const a=Date.now();await p.evaluate(t=>window.setMT(t),t);await p.screenshot({path:`k_${String(i++).padStart(2,'0')}.jpg`,type:'jpeg',quality:80});if(i%5==0)console.log(t,Date.now()-a,'ms')}
await b.close()})();
