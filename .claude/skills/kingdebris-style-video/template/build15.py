import re
s=open('scene13.html').read()
def rep(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:80]); s=s.replace(a,b)
i=s.index("'cow','skin'");s=s[:i]+"'iron_block','red_concrete','glowstone','lime_wool','magenta_wool','light_blue_wool','orange_wool','bricks','oak_door_top','oak_door_bottom','carved_pumpkin','packed_ice','ice',"+s[i:]
# --- snowy mountains, land all the way to the horizon ---
rep("const N=90;","const N=125;")
a=s.index("const hf=(x,z)=>{");b=s.index("const cols=[]")
s=s[:a]+'''const hf=(x,z)=>{const r=Math.hypot(x,z);const k=sstep(17,38,r);const rolling=(fbm(x*.05+7,z*.05+3)-.42)*9;const back=sstep(16,62,-z)*sstep(46,8,Math.abs(x))*15;const ring=sstep(44,96,r)*(20+22*fbm(x*.055+2,z*.055+8));const lake=sstep(0,1,1-Math.hypot(x-30,z+14)/17)*9;return Math.round((rolling+Math.max(back,ring)-lake)*k)};
'''+s[b:]
rep("let top='grass';if(h<0)top='sand';else if(h>=20)top='snow';else if(h>=13||slope>=4)top=(hash(x*3,z*5)<.25?'gravel':'stone');","let top='snow';if(slope>=4)top='stone';")
rep("if(top==='grass'&&rr0>14.2&&rr0<16.4)top='path'","")
rep("(top==='grass'||top==='sand'||top==='path')?3:0","(top==='snow')?2:0")
rep("new THREE.PlaneGeometry(400,400),new THREE.MeshLambertMaterial({map:tWater,transparent:true,opacity:.82})","new THREE.PlaneGeometry(400,400),new THREE.MeshLambertMaterial({map:toTex(IMG.packed_ice,{rep:400})})")
rep("i<2200;i++){const x","i<5200;i++){const x")
rep("if(r0<7||(r0>10&&r0<20))continue;","if(r0<19||(Math.abs(x)<5&&z<0&&z>-60))continue;")
rep("if(h<=0||h>15)continue;const dn=fbm(x*.07+20,z*.07);if(dn<.34)continue;","if(h<0||h>30)continue;const dn=fbm(x*.07+20,z*.07);if(dn<.36)continue;")
rep("const t=h>7?'s':(hash(i,3)<.35?'b':'o');","const t='s';")
rep("inst(lm(tSprLeaf),TL.sprLeaf)","inst([lm(tSprLeaf),lm(tSprLeaf),mk(tSnow),lm(tSprLeaf),lm(tSprLeaf),lm(tSprLeaf)],TL.sprLeaf)")
rep("if(r<.55)PL.tall.push(p)","if(r<.9)continue;PL.fern.push(p);continue;if(r<.55)PL.tall.push(p)")
rep('inst(six(tSnowSide,tSnow,tDirt),lists.snow)','inst(mk(tSnow),lists.snow)')
# carve list reads big instanced layers only when used
L=open('long.js').read()
kit=L[L.index("// --- block pools"):L.index("// --- the shot list")]
kit=kit.replace("snow:mk(tSnow),","snow:mk(tSnow),sprL:six(tSprLogSide,tSprTop),sprF:[lm(tSprLeaf),lm(tSprLeaf),mk(tSnow),lm(tSprLeaf),lm(tSprLeaf),lm(tSprLeaf)],ice:mk(raw('packed_ice')),coal:L({color:0x1c1c1c}),carv:[mk(tPump),mk(tPump),mk(tPumpTop),mk(tPumpTop),mk(raw('carved_pumpkin')),mk(tPump)],")
assert 'sprL' in kit
s=s.replace("window.__scene=scene;","{\n"+kit+open('hide.js').read()+"\n}\nwindow.__scene=scene;",1)
open('scene15.html','w').write(s)
