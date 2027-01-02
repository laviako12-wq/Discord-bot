// shared player for short stories: run(name,{end,vo,shots,env,hud})
await document.fonts.load('700 60px Pix');
const sgnTx=(lines,bg,fg,w=256,h=128,fs=58)=>{const c=cvs(w,h),g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,w,h);g.fillStyle=fg;g.font='700 '+fs+'px Pix';g.textAlign='center';g.textBaseline='middle';lines.forEach((l,i)=>g.fillText(l,w/2,h/2+(i-(lines.length-1)/2)*fs*.95));const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.NearestFilter;return t};
const sgnMesh=(tx,w,h,d)=>{const s=L({color:0x8a6a3a}),f=mk(tx),m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),[s,s,s,s,f,f]);m.castShadow=true;m.visible=false;scene.add(m);return m};
const extras=[];const SUNF=y=>y>40?y-3:0;const show=(m,x,y,z,ry=0,rx=0,rz=0,k=1)=>{m.visible=true;m.position.set(x,y,z);m.rotation.order='YXZ';m.rotation.set(rx,ry,rz);m.scale.setScalar(k)};
let HUDT='',SUBX='',SUNY=0;
const charred=k=>{const c='#'+new THREE.Color('#ffffff').lerp(new THREE.Color('#17130f'),k).getHexString();skinBase.color.set(c);skinOver.color.set(c)};
function run(name,S){window[name]=function(t){
 const cr=comp.render;comp.render=()=>{};window.setHT(1);comp.render=cr;
 cowInst.concat(dParts).forEach(m=>m.visible=false);dome.visible=buckets.visible=projM.visible=dropM.visible=false;pillarBlocks.concat(BL,tntB,cowS,extras).forEach(m=>m.visible=false);stoneB.visible=crack.visible=cowBaby.visible=tnt.visible=milkP.visible=milkBig.visible=cow.visible=pitG.visible=false;pitTop.forEach(q=>q[0].visible=false);hold('');glow.intensity=0;water.visible=true;skinBase.color.set('#fff');skinOver.color.set('#fff');
 S.env();for(const k in PL)PL[k].n=0;CR.forEach(c=>{c.c.visible=false});FXq=[];EMS=[];SH=0;FL=0;HUDT='';SUBX='';pOn=false;player.visible=false;player.rotation.set(0,0,0);
 const s=S.shots.find(s=>t>=s[0]&&t<s[1])||S.shots[S.shots.length-1];s[2](t-s[0],s[1]-s[0],t);player.visible=pOn;
 for(const k in PL){PL[k].m.count=PL[k].n;PL[k].m.instanceMatrix.needsUpdate=true}
 let pos=CAMP;if(SH>0)pos=pos.map((p,i)=>p+(nh(Math.round(t*24),i,77)-.5)*SH*2);if(S.env2)S.env2();sun.position.y+=SUNY||SUNF(CAML[1]);sun.target.position.set(CAML[0],SUNY||SUNF(CAML[1]),CAML[2]);sun.target.updateMatrixWorld();sun.position.x+=CAML[0];sun.position.z+=CAML[2];
 dust(t,EMS);cam.position.set(...pos);cam.fov=CAMF;cam.updateProjectionMatrix();cam.lookAt(...CAML);cam.updateMatrixWorld();player.updateMatrixWorld(true);FX.begin();FXq.forEach(f=>f());FX.end();
 let sb=SUBX;if(!sb)for(let i=0;i<S.vo.length;i++){const nx=S.vo[i+1]?S.vo[i+1][0]:1e9;if(t>=S.vo[i][0]-.03&&t<Math.min(nx,S.vo[i][0]+2.1))sb=S.vo[i][1]}$('sub').innerHTML=sb.replace(/<y>/g,'<span class="y">').replace(/<r>/g,'<span style="color:'+(S.red||'#ff4b3e')+'">').replace(/<\/[yr]>/g,'</span>');
 $('hud').innerHTML=HUDT;$('flash').style.opacity=FL;let f=0;if(!S.loop){if(t<.12)f=1-t/.12;if(t>S.end-.4)f=(t-S.end+.4)/.4}$('fade').style.background='#000';$('fade').style.opacity=f;comp.render();return true}}
const skyG=(a,b,c)=>{const g=skyC.getContext('2d'),gr=g.createLinearGradient(0,0,0,256);gr.addColorStop(0,a);gr.addColorStop(.6,b);gr.addColorStop(1,c);g.fillStyle=gr;g.fillRect(0,0,2,256);skyT.needsUpdate=true};
