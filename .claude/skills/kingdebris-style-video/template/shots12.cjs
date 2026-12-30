const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8765/scene12.html');await p.waitForFunction('window.ready',null,{timeout:60000});let i=0;
for(const t of [.4,7.4,25.6,27.7,30.3,31.95,32.6,33]){const a=Date.now();await p.evaluate(t=>window.setGT(t),t);await p.screenshot({path:`g_${String(i++).padStart(2,'0')}.jpg`,type:'jpeg',quality:80});if(i%5==0)console.log(t,Date.now()-a,'ms')}
await b.close()})();
