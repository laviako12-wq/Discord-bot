// helpers for the stories where the cow bullies the player
const kc=(u,k)=>Math.sin(Math.PI*seg(u,k-.16,k+.24)),kickP=(k)=>({pit:.32*k,y:.12*k,L:[0,0,1.7*k,1.7*k]});
const fly=(a,p,v,g=14,fl=0)=>a<=0?p:[p[0]+v[0]*a,Math.max(fl,p[1]+v[1]*a-g*a*a/2),p[2]+v[2]*a];
const PF=(p,o)=>{const f=o.fx||0,q=.9*Math.sin(f),r=o.ry||0;PP(Object.assign({x:p[0]-q*Math.sin(r),y:p[1]+.9*(1-Math.cos(f)),z:p[2]-q*Math.cos(r)},o))};
const flail=t=>({aR:-2.4+Math.sin(t*23)*.7,aL:-2.4-Math.sin(t*21)*.7,aRz:.6,aLz:.6,lR:.6*Math.sin(t*19),lL:-.6*Math.sin(t*19)});
const hit=(t,k,p,n=12)=>FXq.push(()=>{FX.puff(t,k,p,{tex:'critical_hit',n,r:.2,sp:2.2,life:.45,s:.42,spin:1,col:['#fff','#ffe9a8']});FX.puff(t,k,p,{n:8,r:.3,sp:1.3,life:.6,s:.4})});
const anv=(x,y,z,ry=0,k=1,rz=0)=>{bx('anv',x,y+.12*k,z,.75*k,.24*k,.75*k,ry,0,rz);bx('anv',x,y+.42*k,z,.32*k,.4*k,.46*k,ry,0,rz);bx('anv',x,y+.78*k,z,.6*k,.4*k,1*k,ry,0,rz)};
const subB=sgnMesh(sgnTx(['SUBSCRIBE'],'#c0241a','#ffffff',330,110,58),1.75,.6,.1);extras.push(subB);
const headBox=(i,f)=>{const g=new THREE.Group(),h=cp_(i).hd,m=h.children.find(o=>o.isMesh);m.geometry.computeBoundingBox();const b=m.geometry.boundingBox;f(g);g.position.set(m.position.x,m.position.y+b.max.y,m.position.z+(b.max.z+b.min.z)/2);h.add(g);g.visible=false;return g};
const bxm=(g,c,x,y,z,a,b,d)=>{const q=new THREE.Mesh(new THREE.BoxGeometry(a,b,d),L({color:c}));q.position.set(x,y,z);q.castShadow=true;g.add(q)};
const oWrap=H=>s=>{const w=sWrap(s);return[w[0],w[1],(u,d,t)=>{armR.visible=armL.visible=true;H.forEach(g=>g.visible=false);w[2](u,d,t)}]};
