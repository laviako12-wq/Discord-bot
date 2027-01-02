const {chromium}=require('/opt/node-tools/node_modules/playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage({viewport:{width:2560,height:1440}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:8765/banner.html');await p.waitForFunction('window.ready',null,{timeout:60000});
await p.evaluate(()=>window.setBanner());await p.screenshot({path:'banner.png'});await b.close()})();
