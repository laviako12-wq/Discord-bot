const {chromium}=require('playwright');
const [,, from, to, step]=process.argv; const fps=30;
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
 const p=await b.newPage({viewport:{width:1080,height:1920}});
 p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(m.type()==='error')console.log('CON',m.text())});
 await p.goto('http://localhost:8765/index.html');await p.waitForFunction('window.ready',null,{timeout:60000});
 const fs=require('fs');fs.mkdirSync('frames',{recursive:true});
 for(let f=+from;f<+to;f+=+(step||1)){
  await p.evaluate(t=>window.setT(t),f/fps);
  await p.screenshot({path:`frames/f${String(f).padStart(5,'0')}.jpg`,type:'jpeg',quality:90});
 }
 await b.close();
})();
