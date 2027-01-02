src=open('build14.py').read()
L=open('long.js').read()
def r(a,b):
    global L
    assert L.count(a)==1,(L.count(a),a); L=L.replace(a,b)
r("glow:new THREE.MeshBasicMaterial(","coal:new THREE.MeshBasicMaterial({color:0x101010}),glow:new THREE.MeshBasicMaterial(")
r("const NW=['','one'",open('thumb.js').read()+"const NW=['','one'")
r("if(t>LEND-.6)f=","if(t>LEND-.6&&t<1000)f=")
r("dn&&!cd?","t<1000&&dn&&!cd?")
open('long_t.js','w').write(L)
exec(src.replace("long.js","long_t.js").replace("scene14.html","scene14t.html"))
