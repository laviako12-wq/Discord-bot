const {chromium}=require('/opt/node-tools/node_modules/playwright');const [,,sc,fn,ts,P]=process.argv;
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(m.type()=='error')console.log('C',m.text())});
await p.goto(`http://localhost:8765/scene_${sc}.html`);await p.waitForFunction('window.ready',null,{timeout:40000});let i=0;
for(const t of ts.split(',').map(Number)){try{await p.evaluate(([f,t])=>window[f](t),[fn,t])}catch(e){console.log('T',t,e.message.slice(0,200))}await p.screenshot({path:`${P}_${String(i++).padStart(2,'0')}.jpg`,type:'jpeg',quality:75})}await b.close()})();
