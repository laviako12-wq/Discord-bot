const {chromium}=require('/opt/node-tools/node_modules/playwright');const T=process.argv[2].split(',').map(Number),P=process.argv[3];
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage({viewport:{width:1920,height:1080}});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(m.type()=='error')console.log('C',m.text())});
await p.goto('http://localhost:8765/scene14t.html');await p.waitForFunction('window.ready',null,{timeout:30000});let i=0;
for(const t of T){try{await p.evaluate(t=>window.setLT2(t),t)}catch(e){console.log('T',t,e.message.slice(0,200))}await p.screenshot({path:`${P}_${String(i++).padStart(2,'0')}.jpg`,type:'jpeg',quality:95})}await b.close()})();
