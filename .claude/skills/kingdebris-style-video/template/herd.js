// one merged cow mesh, drawn thousands of times: K(x,y,z,ry,rx,rz,k)
const {mergeGeometries}=await import('three/addons/utils/BufferGeometryUtils.js');
const KN=9000;const kGeo=(()=>{const c=CR[11].c;c.position.set(0,0,0);c.rotation.set(0,0,0);c.scale.setScalar(1);c.updateMatrixWorld(true);const A=[];c.traverse(o=>{if(!o.isMesh||o.material!==CR[11].mt)return;const g=o.geometry.clone();g.applyMatrix4(o.matrixWorld);for(const n of Object.keys(g.attributes))if(!['position','normal','uv'].includes(n))g.deleteAttribute(n);A.push(g.index?g:g)});return mergeGeometries(A)})();
const kM=new THREE.InstancedMesh(kGeo,cowMat,KN);kM.frustumCulled=false;kM.castShadow=true;kM.receiveShadow=true;scene.add(kM);extras.push(kM);let kk=0;const kO=new THREE.Object3D();kO.rotation.order='YXZ';
const K=(x,y,z,ry=0,rx=0,rz=0,k=1)=>{if(kk>=KN)return;kO.position.set(x,y,z);kO.rotation.set(rx,ry,rz);kO.scale.setScalar(k);kO.updateMatrix();kM.setMatrixAt(kk++,kO.matrix)};
const kWrap=s=>[s[0],s[1],(u,d,t)=>{kk=0;s[2](u,d,t);kM.count=kk;kM.visible=kk>0;kM.instanceMatrix.needsUpdate=true}];
const cowsN=n=>HUDT='cows: <span class="y">'+Math.round(n).toLocaleString('en')+'</span>';
