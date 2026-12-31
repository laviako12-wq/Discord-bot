// shared props for the long "cows replaced humans" video (16:9)
const hatC=(g,k=1,c=0x1b1b1f)=>{bxm(g,c,0,.03,0,.74,.06,.62);bxm(g,c,0,.06+.2*k,0,.46,.4*k,.4);bxm(g,0xd0241b,0,.12,0,.48,.09,.42)};
const HT=[0,1,2,3,4,5,6,7,8,9].map(i=>headBox(i,g=>hatC(g))),STR=headBox(10,g=>{bxm(g,0xe0b84a,0,.03,0,1.0,.07,.9);bxm(g,0xe0b84a,0,.15,0,.5,.22,.46);bxm(g,0xd0241b,0,.1,0,.52,.06,.48)}),BIG=headBox(11,g=>{for(let k=0;k<5;k++){bxm(g,0x1b1b1f,0,.04+k*.5,0,.95-k*.09,.07,.85-k*.09);bxm(g,0x1b1b1f,0,.28+k*.5,0,.6-k*.06,.46,.52-k*.06);bxm(g,0xffc91f,0,.14+k*.5,0,.62-k*.06,.1,.54-k*.06)}}),
GLS=headBox(9,g=>{for(const s of [-1,1]){bxm(g,0x111111,s*.15,-.1,.25,.26,.04,.04);bxm(g,0x111111,s*.15,-.3,.25,.26,.04,.04);bxm(g,0x111111,s*.27,-.2,.25,.04,.22,.04);bxm(g,0x111111,s*.04,-.2,.25,.04,.22,.04)}}),HZ=[...HT,STR,BIG,GLS];
const W8=H=>s=>kWrap(oWrap(HZ.concat(H||[]))(s));
const SG={},sig=(k,l,x,y,z,o={})=>{if(!SG[k]){SG[k]=sgnMesh(sgnTx(l,o.bg||'#fbfaf2',o.fg||'#24180b',o.pw||400,o.ph||200,o.fs||64),o.w||2,o.h||1,.08);extras.push(SG[k])}show(SG[k],x,y,z,o.ry||0,o.rx||0,o.rz||0,o.k??1)};
const SGp=(L)=>L.forEach(a=>{sig(...a);SG[a[0]].visible=false});
const moo_=(u,k,d=1,s='MOO.')=>{if(u>k&&u<k+d)SUBX='<span class="y" style="font-size:110px">'+s+'</span>'};
const cap=s=>HUDT='<span class="y">'+s+'</span>';
const carrot=(x,y,z,k=1,half=0,ry=0)=>{const c=Math.cos(ry),s=Math.sin(ry);const n=half?2:4;for(let i=0;i<n;i++)bx('ora',x+(i-.5)*.2*k*c,y,z-(i-.5)*.2*k*s,.21*k,(.24-.045*i)*k,(.24-.045*i)*k,ry);bx('leaf',x-.32*k*c,y+.04*k,z+.32*k*s,.25*k,.2*k,.2*k,ry)};
const LOC=(x,z,ry)=>{const c=Math.cos(ry),s=Math.sin(ry);return(k,a,y,b,w,h,d,o=0)=>bx(k,x+a*c+b*s,y,z-a*s+b*c,w,h,d,ry,o)};
const car=(x,z,ry,c,i=-1,o={})=>{const P=LOC(x,z,ry),y=o.y||0;P(c,0,.62+y,0,1.9,.55,3.5);P(c,0,1.0+y,-1.2,1.8,.35,.9);P('glass',0,1.2+y,.85,1.7,.6,.1);P('goldB',-.6,.66+y,1.77,.34,.2,.06);P('goldB',.6,.66+y,1.77,.34,.2,.06);P('iron',0,.42+y,1.78,1.6,.14,.08);for(const a of [-.9,.9])for(const b of [-1.1,1.1])for(let q=0;q<2;q++)P('bcon',a,.36+y,b,.3,.66,.42,q*Math.PI/2+(o.w||0));if(i>=0){const s=Math.sin(ry),k=Math.cos(ry);CR[i].p(Object.assign({x:x-.15*s,z:z-.15*k,y:.42+y,ry,k:.86},o.cow||{}))}};
const mooN=(t,x,y,z,n=4,r=.5)=>FXq.push(()=>{for(let i=0;i<n;i++){const a=(t*1.1+i/n)%1;FX.spr('note',x+(nh(i,1,8)-.5)*r*2+.2*Math.sin(t*5+i),y+a*1.2,z,.3*Math.sin(a*3.14),['#ffe03a','#ff6b5e','#6fd6ff','#9bea6a'][i%4])}});
const heartsF=(t,x,y,z,n=6,r=.8)=>FXq.push(()=>{for(let i=0;i<n;i++){const a=(t*.8+i/n)%1;FX.spr('heart',x+(nh(i,1,5)-.5)*r*2,y+a*1.1,z,.28*(a>.75?(1-a)*4:Math.min(1,a*6)))}});
const crowdG=(t,n,sx,sz,cx,cz,o={})=>{for(let i=0;i<n;i++){const x=cx+(nh(i,1,31)-.5)*sx,z=cz+(nh(i,2,31)-.5)*sz;if(o.skip&&o.skip(x,z))continue;const s=nh(i,3,31);K(x,(o.y||0)+(o.b||.05)*Math.abs(Math.sin(t*(o.f||4)+s*9)),z+(o.v?((t*o.v+s*3)%3):0),o.look?Math.atan2(o.look[0]-x,o.look[1]-z):(o.ry||0)+(s-.5)*(o.rr??.6),0,0,o.k||1)}};
const SUB=(x,y,z,u,k=1)=>show(subB,x,y,z,0,0,.04*Math.sin(u*5),k*E.back(seg(u,.1,.35)));
