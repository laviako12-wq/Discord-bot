const {chromium}=require('/opt/node-tools/node_modules/playwright');const [,,sc,fn,from,to,step]=process.argv;const fs=require('fs');const D='frames_'+sc;fs.mkdirSync(D,{recursive:true});
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']});
const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(`http://localhost:8765/scene_${sc}.html`);await p.waitForFunction('window.ready',null,{timeout:120000});
for(let f=+from;f<+to;f+=+step){const o=`${D}/f${String(f).padStart(5,'0')}.jpg`;if(fs.existsSync(o))continue;await p.evaluate(([n,t])=>window[n](t),[fn,f/30]);await p.screenshot({path:o,type:'jpeg',quality:90})}
await b.close()})();
