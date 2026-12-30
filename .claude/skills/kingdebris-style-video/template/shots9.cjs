const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8765/scene9.html');await p.waitForFunction('window.ready',null,{timeout:60000});let i=0;
for(const t of [.8,2.5,4.5,6.8,8,10.5,12.5,14.5,17.5,20,22,25,27.5,29.3,33,35,36.5,38,39.6,40.6]){const a=Date.now();await p.evaluate(t=>window.setDT(t),t);await p.screenshot({path:`d_${String(i++).padStart(2,'0')}.jpg`,type:'jpeg',quality:80});if(i%5==0)console.log(t,Date.now()-a,'ms')}
await b.close()})();
