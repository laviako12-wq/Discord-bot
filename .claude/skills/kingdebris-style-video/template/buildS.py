import sys
which=sys.argv[1]
s=open('scene13.html').read()
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:80]); s=s.replace(a,b)
T="iron_block red_concrete glowstone lime_wool magenta_wool light_blue_wool orange_wool bricks oak_door_top oak_door_bottom yellow_wool cactus_side cactus_top dead_bush sandstone sandstone_top cut_sandstone red_sand orange_terracotta netherrack nether_bricks obsidian nether_portal gold_block magma crimson_stem crimson_stem_top nether_wart_block ghast ghast_shooting deepslate deepslate_top sculk cobbled_deepslate deepslate_tiles white_wool red_wool sea_lantern warden warden_bioluminescent_layer red_terracotta terracotta yellow_terracotta white_terracotta brown_terracotta zombie gray_concrete light_gray_concrete white_concrete cyan_terracotta cherry_log cherry_log_top cherry_leaves pink_petals end_stone smooth_stone yellow_concrete stone_bricks wheat_stage7 jungle_log jungle_log_top jungle_leaves black_concrete creeper mycelium_top mycelium_side red_mushroom_block mushroom_stem brown_mushroom_block red_mushroom brown_mushroom light_blue_concrete wheat anvil".split()
i=s.index("'cow','skin'");s=s[:i]+"".join("'%s',"%t for t in T)+s[i:]
def hf(expr):
    global s
    a=s.index("const hf=(x,z)=>{");b=s.index("const cols=[]");s=s[:a]+expr+"\n"+s[b:]
rep("let top='grass';if(h<0)top='sand';else if(h>=20)top='snow';else if(h>=13||slope>=4)top=(hash(x*3,z*5)<.25?'gravel':'stone');","let top='sand';")
rep("if(top==='grass'&&rr0>14.2&&rr0<16.4)top='path'","")
rep("(top==='grass'||top==='sand'||top==='path')?3:0","99")
rep("for(let i=0;i<70;i++){const s=new THREE.Mesh(new THREE.BoxGeometry(10+hash(i,1)*18","for(let i=0;i<%d;i++){const s=new THREE.Mesh(new THREE.BoxGeometry(10+hash(i,1)*18"%{'taxi':24,'island':40,'speed':30,'city':26,'moon':0,'long2':34,'legs2':30,'creep':26,'class':30,'kick':24,'anvil':26,'prank':28,'queen':30,'train':30,'doctor':30,'chase':34,'boat':34,'shower':30}.get(which,0))
if which not in('island','zombies','moon','long2','class','doctor','boat','chase','shower','pause','news','prank','queen'):rep("const t=h>7?'s':(hash(i,3)<.35?'b':'o');","const t='s';")
a=s.index("function spruce(x,z,b){");b=s.index("for(let i=0;i<2200;i++)")
if which=='taxi':
    rep("const N=90;","const N=110;")
    hf("const hf=(x,z)=>{const flat=1-sstep(9,30,Math.abs(z)),fx=1-sstep(74,92,Math.abs(x)),k=1-flat*fx;const dune=Math.abs(fbm(x*.04+5,z*.07)-.47)*26;const ring=sstep(46,92,Math.max(Math.abs(z),Math.abs(x)*.92))*(14+20*fbm(x*.06+3,z*.06));return Math.round((dune+ring)*k)};")
    a=s.index("function spruce(x,z,b){");b=s.index("for(let i=0;i<2200;i++)")
    s=s[:a]+"const CA=[];function spruce(x,z,b){const th=2+Math.floor(hash(x,z+5)*3);for(let y=0;y<th;y++)CA.push([x,b+y+.5,z])}\n"+s[b:]
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(Math.abs(z)<13||hash(i,31)>.55)continue;")
    rep("if(h<=0||h>15)continue;const dn","if(h<0||h>15)continue;const dn")
    rep("// plants\n","inst([mk(V('cactus_side'),{alphaTest:.5}),mk(V('cactus_side'),{alphaTest:.5}),mk(V('cactus_top')),mk(V('cactus_top')),mk(V('cactus_side'),{alphaTest:.5}),mk(V('cactus_side'),{alphaTest:.5})],CA);\n// plants\n")
    rep("tFern=V('fern',GT)","tFern=V('dead_bush')")
    rep("if(r0<2.4||(r0>13.7&&r0<16.9))continue}","if(Math.abs(z)<2.6)continue}")
    rep("if(r<.55)PL.tall.push(p)","if(r<.72)continue;PL.fern.push(p);continue;if(r<.55)PL.tall.push(p)")
elif which=='speed':
    rep("const N=90;","const N=122;")
    rep("let top='sand';","let top=h<=0?'sand':['dirt','stone','dirt','coal','dirt','stone','iron','gravel'][((h%8)+8)%8];")
    hf("const hf=(x,z)=>{const a=Math.abs(z),e=8.5+4.5*fbm(x*.09+4,z>0?9:3)+(z>0?7:0);const st=q=>sstep(q,q+1.6,a);const m=fbm(x*.05+2,z*.05);return Math.round(st(e)*6+st(e+5+5*m)*6+st(e+14+9*m)*(4+9*m)+sstep(40,90,a)*8*m)};")
    rep("tSand=V('sand')","tSand=V('red_sand')")
    rep("const r=hash(x*7+y,z*13-y);t=r<.035?'coal':(r<.05?'iron':'stone')","t=0")
    rep("if(d<=dirtDepth)t=top==='sand'?'sand':'dirt';","if(d<=1)t='sand';else t=['dirt','stone','dirt','coal','stone','gravel','dirt','iron'][((y%8)+8)%8];if(1);")
    rep("tDirt=V('dirt')","tDirt=V('orange_terracotta')");rep("tStone=V('stone')","tStone=V('red_terracotta')");rep("tCoal=V('coal_ore')","tCoal=V('yellow_terracotta')");rep("tIron=V('iron_ore')","tIron=V('white_terracotta')");rep("tGravel=V('gravel')","tGravel=V('brown_terracotta')")
    rep("for(let i=0;i<2200;i++)","for(let i=0;i<0;i++)")
    rep("tFern=V('fern',GT)","tFern=V('dead_bush')")
    rep("if(r0<2.4||(r0>13.7&&r0<16.9))continue}","if(Math.abs(z)<2.6)continue}")
    rep("if(r<.55)PL.tall.push(p)","if(r<.78)continue;PL.fern.push(p);continue;if(r<.55)PL.tall.push(p)")
elif which=='shower':
    rep("const N=90;","const N=112;");rep("tStone=V('stone')","tStone=V('gray_concrete')")
    hf("const hf=(x,z)=>{const r=Math.hypot(x*.75,z);const k=sstep(24,48,r);return Math.max(0,Math.round(((fbm(x*.05+47,z*.05+52)-.36)*17+sstep(50,95,r)*16*fbm(x*.04+2,z*.04))*k))};")
    rep("let top='sand';","let top=(Math.abs(z-2.6)<=2.6&&h===0&&Math.abs(x)<32)?'stone':'grass';")
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(Math.abs(x)<30&&z>-15&&z<24)continue;");rep("if(h<=0||h>15)continue;const dn","if(h<0||h>24)continue;const dn")
    rep("if(r0<2.4||(r0>13.7&&r0<16.9))continue}","if(Math.abs(x)<13&&z>-13&&z<9||Math.abs(z-2.6)<4)continue}")
elif which=='chase':
    rep("const N=90;","const N=118;")
    hf("const hf=(x,z)=>{const e=Math.max(Math.abs(x)-34,0);const k=sstep(0,40,Math.max(e,-z-66,z-40));return Math.max(0,Math.round(((fbm(x*.045+33,z*.045+2)-.3)*22+4)*k))};")
    rep("let top='sand';","let top=(Math.abs(x)<=2&&h===0)?'path':'grass';")
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(h_(x,z)||hash(i,31)>.6)continue;");rep("for(let i=0;i<2200;i++)","const h_=(x,z)=>gh(x,z)<2;for(let i=0;i<2200;i++)")
    rep("for(let i=0;i<5000;i++){const x","for(let x=-32;x<=32;x++)for(let z=-88;z<=44;z++){if(Math.abs(x)<4||gh(x,z)!==0||((x+90)%5)===0)continue;const c=Math.floor((x+90)/5)%4;[PL.r,PL.y,PL.p,PL.w][c].push([x+(hash(x,z)-.5)*.3,0,z+(hash(z,x)-.5)*.3])}for(let i=0;i<0;i++){const x")
elif which=='train':
    rep("const N=90;","const N=126;");rep("const GT=[145,189,89],OAKL=[119,171,47]","const GT=[201,186,92],OAKL=[168,178,62]");rep("SPRL=[97,153,97]","SPRL=[160,172,60]")
    hf("const hf=(x,z)=>{const e=Math.abs(x)-11;const k=sstep(0,34,e);return Math.max(0,Math.round(((fbm(x*.045+13,z*.045+22)-.36)*18+sstep(30,90,e)*18*fbm(x*.04+6,z*.04+1))*k+sstep(88,124,-z)*20*fbm(x*.06,3)))};")
    rep("let top='sand';","let top=(fbm(x*.08+9,z*.08)>.62&&Math.abs(x)>4)?'path':'grass';")
    rep("tSprLogSide=V('spruce_log'),tSprTop=V('spruce_log_top')","tSprLogSide=V('oak_log'),tSprTop=V('oak_log_top')")
    a=s.index("function spruce(x,z,b){");c0=s.index("for(let i=0;i<2200;i++)")
    s=s[:a]+"function spruce(x,z,b){const th=5+Math.floor(hash(x,z+5)*3),dx=hash(x,z)<.5?1:-1;for(let y=0;y<th;y++)TL.sprLog.push([x+(y>2?dx*Math.min(2,y-2):0),b+y+.5,z]);const X=x+dx*2;for(let y=0;y<2;y++){const r=3-y;for(let p=-r;p<=r;p++)for(let q=-r;q<=r;q++){if(Math.abs(p)===r&&Math.abs(q)===r)continue;TL.sprLeaf.push([X+p,b+th+y+.5,z+q])}}}\n"+s[c0:]
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(Math.abs(x)<13||hash(i,31)>.3)continue;");rep("if(h<=0||h>15)continue;const dn","if(h<0||h>24)continue;const dn")
    rep("if(r0<2.4||(r0>13.7&&r0<16.9))continue}","if(Math.abs(x)<2.4)continue}")
elif which=='kick':
    rep("const N=90;","const N=118;");rep("const dirtDepth=99;","const dirtDepth=1;")
    hf("const hf=(x,z)=>{const r=Math.hypot(x,z);const k=sstep(24,80,r);return Math.max(0,Math.round((fbm(x*.035+5,z*.035+14)*92-12)*k*(z<0?1:.6)))};")
    rep("let top='sand';","let top=(slope>=2&&hash(x*3,z*5)<.34)?'stone':'snow';")
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(r0<30||hash(i,31)>.3)continue;");rep("if(h<=0||h>15)continue;const dn","if(h<0||h>16)continue;const dn");rep("inst(six(tSnowSide,tSnow,tDirt),lists.snow)","inst(mk(tSnow),lists.snow)");rep("const dirtDepth=1;","const dirtDepth=0;")
    rep("for(let i=0;i<5000;i++){const x","for(let i=0;i<0;i++){const x")
elif which=='anvil':
    rep("const N=90;","const N=96;");rep("const GT=[145,189,89]","const GT=[104,196,66]")
    hf("const hf=(x,z)=>{const r=Math.hypot(x,z);const k=sstep(15,34,r);return Math.max(0,Math.round((fbm(x*.05+41,z*.05+8)*26-6+sstep(45,90,r)*12)*k))};")
    rep("let top='sand';","let top='grass';")
    rep("tSprLogSide=V('spruce_log'),tSprTop=V('spruce_log_top')","tSprLogSide=V('jungle_log'),tSprTop=V('jungle_log_top')");rep("tSprLeaf=V('spruce_leaves',SPRL)","tSprLeaf=V('jungle_leaves',[72,181,24])")
    a=s.index("function spruce(x,z,b){");c0=s.index("for(let i=0;i<2200;i++)")
    s=s[:a]+"function spruce(x,z,b){const th=6+Math.floor(hash(x,z+5)*8);for(let y=0;y<th;y++)TL.sprLog.push([x,b+y+.5,z]);for(let y=0;y<3;y++){const r=[2,3,1][y];for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++){if(Math.abs(dx)===r&&Math.abs(dz)===r)continue;TL.sprLeaf.push([x+dx,b+th-1+y+.5,z+dz])}}}\n"+s[c0:]
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(r0<13||(z>4&&r0<24)||hash(i,31)>.62)continue;");rep("if(h<=0||h>15)continue;const dn","if(h<0||h>30)continue;const dn")
    rep("if(r0<2.4||(r0>13.7&&r0<16.9))continue}","if(r0<3.4)continue}")
elif which=='prank':
    rep("const N=90;","const N=108;");rep("const GT=[145,189,89],OAKL=[119,171,47]","const GT=[186,176,84],OAKL=[226,112,34]");rep("BIRL=[128,167,85]","BIRL=[238,184,48]");rep("SPRL=[97,153,97]","SPRL=[190,62,34]")
    hf("const hf=(x,z)=>{const r=Math.hypot(x,z);const k=sstep(22,46,r);return Math.max(0,Math.round(((fbm(x*.05+27,z*.05+12)-.36)*17+sstep(50,95,r)*16*fbm(x*.04+2,z*.04))*k))};")
    rep("let top='sand';","let top='grass';")
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(r0<20)continue;");rep("if(h<=0||h>15)continue;const dn","if(h<0||h>24)continue;const dn")
    rep("if(r0<2.4||(r0>13.7&&r0<16.9))continue}","if(Math.abs(x)<13&&z>-17&&z<9)continue}")
elif which=='queen':
    rep("const N=90;","const N=112;")
    hf("const hf=(x,z)=>{const r=Math.hypot(x*.9,z+6);const k=sstep(28,50,r);return Math.max(0,Math.round(((fbm(x*.05+37,z*.05+32)-.36)*17+sstep(50,100,r)*18*fbm(x*.04+5,z*.04))*k))};")
    rep("let top='sand';","let top='grass';")
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(r0<30)continue;")
    rep("if(r0<2.4||(r0>13.7&&r0<16.9))continue}","if(Math.abs(x)<14&&z>-26&&z<13)continue}")
    rep("// plants\n","{const A=[],B=[],R=[],F=[],D=[];const w=(x,y,z)=>A.push([x,y+.5,z]);for(let x=-12;x<=12;x++)for(let z=-12;z<=12;z++)F.push([x,-.47,z]);for(let x=-13;x<=13;x++){for(let y=0;y<7;y++)w(x,y,-13);if(x%2===0)w(x,7,-13)}for(const s of [-13,13])for(let z=-13;z<=3;z++){for(let y=0;y<5;y++)w(s,y,z);if(z%2===0)w(s,5,z)}const tw=(cx,cz,r,h,c)=>{for(let y=0;y<h;y++)for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){if(Math.max(Math.abs(a),Math.abs(b))<r||(Math.abs(a)===r&&Math.abs(b)===r))continue;(y%5===3&&a===0?D:A).push([cx+a,y+.5,cz+b])}for(let k=0;k<=r+1;k++)for(let y=0;y<2;y++)for(let a=-(r+1-k);a<=r+1-k;a++)for(let b=-(r+1-k);b<=r+1-k;b++)if(Math.max(Math.abs(a),Math.abs(b))===r+1-k)c.push([cx+a,h+k*2+y+.5,cz+b])};tw(-13,-14,3,13,R);tw(13,-14,3,13,R);tw(-6,-21,3,18,B);tw(6,-21,3,18,B);for(let x=-5;x<=5;x++)for(let y=0;y<13;y++)((y%5===3&&Math.abs(x)%3===1)?D:A).push([x,y+.5,-19]);for(let x=-5;x<=5;x+=2)w(x,13,-19);inst(mk(V('stone_bricks')),A);inst(mk(V('red_wool')),R);inst(mk(V('light_blue_wool')),B);inst(mk(V('smooth_stone')),F,false);inst(mk(V('black_concrete')),D)}\n// plants\n")
elif which=='creep':
    rep("const N=90;","const N=126;")
    hf("const hf=(x,z)=>{const r=Math.hypot(x,z);const k=sstep(58,88,r);const lake=sstep(0,1,1-Math.hypot(x-66,z+52)/30)*9+sstep(0,1,1-Math.hypot(x+74,z+30)/26)*9;return Math.round((fbm(x*.05+31,z*.05+4)*26-3)*k-lake)};")
    rep("let top='sand';","let top=h<0?'sand':'grass';")
    rep("tGrassSide=(()=>{","tGrassSide0=(()=>{");rep("tPlank=V('oak_planks')","tGrassSide=V('mycelium_side'),tPlank=V('oak_planks')");rep("tGrass=V('grass_block_top',GT)","tGrass=V('mycelium_top')")
    a=s.index("function spruce(x,z,b){");c0=s.index("for(let i=0;i<2200;i++)")
    s=s[:a]+"const SHR=[[],[]];function spruce(x,z,b){const th=5+Math.floor(hash(x,z+5)*5),R=hash(x+9,z)<.5?2:3,K=SHR[hash(x,z+31)<.6?0:1];for(let y=0;y<th;y++)TL.sprLog.push([x,b+y+.5,z]);for(let a=-R;a<=R;a++)for(let c=-R;c<=R;c++){const e=Math.max(Math.abs(a),Math.abs(c));if(Math.abs(a)===R&&Math.abs(c)===R)continue;K.push([x+a,b+th+(e<R?.5:-.5),z+c])}}\n"+s[c0:]
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(r0<64||hash(i,31)>.3)continue;")
    rep("if(h<=0||h>15)continue;const dn","if(h<0||h>30)continue;const dn")
    rep("tSprLogSide=V('spruce_log'),tSprTop=V('spruce_log_top')","tSprLogSide=V('mushroom_stem'),tSprTop=V('mushroom_stem')")
    rep("// plants\n","inst(mk(V('red_mushroom_block')),SHR[0]);inst(mk(V('brown_mushroom_block')),SHR[1]);\n// plants\n")
    rep("tTall=V('short_grass',GT),tFern=V('fern',GT)","tTall=V('red_mushroom'),tFern=V('brown_mushroom')")
    rep("if(r0<2.4||(r0>13.7&&r0<16.9))continue}","if(r0<4)continue}")
    rep("if(r<.55)PL.tall.push(p)","if(r<.86)continue;(r<.93?PL.tall:PL.fern).push(p);continue;if(r<.0)PL.tall.push(p)")
elif which in('class','doctor','pause','news'):
    rep("const N=90;","const N=112;")
    hf("const hf=(x,z)=>{const r=Math.hypot(x,z);const k=sstep(20,46,r);return Math.max(0,Math.round(((fbm(x*.05+17,z*.05+22)-.36)*17+sstep(50,95,r)*16*fbm(x*.04+2,z*.04))*k))};")
    rep("let top='sand';","let top='grass';")
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(r0<17)continue;")
    rep("if(r0<2.4||(r0>13.7&&r0<16.9))continue}","if(Math.abs(x)<9&&Math.abs(z)<10)continue}")
elif which=='long2':
    rep("const N=90;","const N=118;")
    hf("const hf=(x,z)=>{const e=Math.max(Math.abs(x)*.27-24,Math.abs(z+6)*.9-26);const k=sstep(0,26,e);return Math.max(0,Math.round(((fbm(x*.045+3,z*.045+9)-.38)*15+sstep(20,62,e)*17*fbm(x*.04,z*.04+3))*k))};")
    rep("let top='sand';","let top='grass';")
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(Math.abs(x)*.27<28&&Math.abs(z+6)*.9<30)continue;")
    rep("tTall=V('short_grass',GT)","tTall=V('wheat_stage7')")
    rep("for(let i=0;i<5000;i++){const x","for(let x=-60;x<=60;x++)for(let z=-34;z<=-7;z++)if((((x+100)%26)>4)&&(((z+60)%14)>2)&&gh(x,z)===0&&!(x>-17&&x<-2&&z<-9)&&!(Math.abs(x)<6))PL.tall.push([x,0,z]);for(let i=0;i<2600;i++){const x")
    rep("if(r0<2.4||(r0>13.7&&r0<16.9))continue}","if(z>-34&&z<4&&Math.abs(x)<84)continue}")
    rep("if(r<.55)PL.tall.push(p)","if(r<.55)continue;if(r<.0)PL.tall.push(p)")
elif which=='legs2':
    rep("const N=90;","const N=126;")
    hf("const hf=(x,z)=>{const isl=(cx,cz,R,H)=>sstep(0,1,1-Math.hypot(x-cx,z-cz)/R)*H;const v=Math.max(isl(-52,-78,30,20),isl(30,-94,34,22),isl(88,-58,28,18),isl(-104,-40,30,18));const n=fbm(x*.07+3,z*.07+8);const shoreZ=-10.5+2.2*Math.sin(x*.16)+(x>12&&x<40?6*sstep(12,15,x):0);const land=z>shoreZ?0:-1-Math.min(6,(shoreZ-z)*.45);const back=sstep(14,40,z)*(4+14*fbm(x*.05,z*.05));return Math.round(Math.max(land+back,-7+v+(n-.45)*(v>3?9:2)))};")
    rep("let top='sand';","let top=(h>1)?'grass':'sand';")
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(z>-20&&z<17)continue;")
    rep("if(h<=0||h>15)continue;const dn","if(h<=1||h>24)continue;const dn")
    rep("new THREE.PlaneGeometry(400,400)","new THREE.PlaneGeometry(1400,1400)");rep("{rep:200}","{rep:700}")
    rep("for(let i=0;i<5000;i++){const x","for(let i=0;i<0;i++){const x")
elif which=='city':
    rep("const N=90;","const N=126;")
    hf("const hf=(x,z)=>0;")
    rep("let top='sand';","const mx=((x+63)%18+18)%18-9,mz=((z+63)%18+18)%18-9;const inX=Math.abs(mx)<=3,inZ=Math.abs(mz)<=3;let top=(inX||inZ)?((inX&&!inZ&&mx===0&&((z%4)+4)%4<2)||(inZ&&!inX&&mz===0&&((x%4)+4)%4<2)?'snow':'stone'):'gravel';")
    rep("tStone=V('stone')","tStone=V('gray_concrete')");rep("tSnow=V('snow')","tSnow=V('white_concrete')");rep("tGravel=V('gravel')","tGravel=V('light_gray_concrete')")
    rep("for(let i=0;i<2200;i++)","for(let i=0;i<0;i++)");rep("for(let i=0;i<5000;i++){const x","for(let i=0;i<0;i++){const x")
elif which=='moon':
    rep("const N=90;","const N=120;")
    hf("const hf=(x,z)=>{const r=Math.hypot(x,z);const k=sstep(15,34,r);return Math.max(0,Math.round(((fbm(x*.05+21,z*.05+5)-.4)*15+sstep(40,95,r)*26*fbm(x*.045+3,z*.045))*k))};")
    rep("let top='sand';","let top='grass';")
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(r0<20||hash(i,41)<.35)continue;")
    rep("if(h<=0||h>15)continue;const dn","if(h<0||h>24)continue;const dn")
    rep("tLogSide=V('oak_log'),tLogTop=V('oak_log_top')","tLogSide=V('cherry_log'),tLogTop=V('cherry_log_top')")
    rep("tLeaf=V('oak_leaves',OAKL)","tLeaf=V('cherry_leaves')");rep("tBirLeaf=V('birch_leaves',BIRL)","tBirLeaf=V('cherry_leaves')");rep("tSprLeaf=V('spruce_leaves',SPRL)","tSprLeaf=V('cherry_leaves')")
    rep("if(r0<2.4||(r0>13.7&&r0<16.9))continue}","if(r0<3)continue}")
elif which=='zombies':
    rep("const N=90;","const N=112;")
    hf("const hf=(x,z)=>{const r=Math.hypot(x*.8,z);const k=sstep(21,44,r);return Math.max(0,Math.round(((fbm(x*.05+11,z*.05+2)-.36)*16+sstep(55,100,r)*16*fbm(x*.04,z*.04+7))*k))};")
    rep("let top='sand';","let top='grass';if(Math.abs(z-1.2+Math.sin(x*.3)*.7)<1.7&&Math.abs(x)<34&&h===0)top='path';")
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(r0<24)continue;")
    rep("if(r0<2.4||(r0>13.7&&r0<16.9))continue}","if(Math.abs(z-1)<4.2||hash(i,77)<.45)continue}")
elif which in('island','boat'):
    rep("const N=90;","const N=130;")
    hf("const hf=(x,z)=>{const r=Math.hypot(x,z);const isl=(cx,cz,R,H)=>sstep(0,1,1-Math.hypot(x-cx,z-cz)/R)*H;const n=fbm(x*.07+3,z*.07+8);const v=Math.max(isl(-46,-70,30,19),isl(38,-88,34,24),isl(92,-30,30,18),isl(-98,-14,32,20),isl(70,66,34,20),isl(-60,76,34,20),isl(4,-116,30,26),isl(4,112,34,20),isl(112,28,26,15),isl(-108,48,26,16));return Math.round(-6+v+(n-.45)*(v>3?9:3)-3*sstep(60,0,r))};")
    rep("let top='sand';","let top=h<=1?'sand':'grass';")
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(r0<30)continue;")
    rep("if(h<=0||h>15)continue;const dn","if(h<=1||h>22)continue;const dn")
    rep("new THREE.PlaneGeometry(400,400)","new THREE.PlaneGeometry(1400,1400)");rep("{rep:200}","{rep:700}")
else:
    rep("const N=90;","const N=78;")
    W=which=='warden'
    hf("const hf=(x,z)=>{const ro=Math.abs(fbm(x*.09,z*.09+9)-.4)*26;const k=z<0?sstep(7,15,-z):sstep(15,22,z);const ring=sstep(38,60,Math.hypot(x,z))*16;return Math.round((ro+sstep(9,20,z<0?-z:z-7)*5)*Math.min(1,k)+ring)};" if W else "const hf=(x,z)=>{const r=Math.hypot(x,z);const k=sstep(11,24,r);const lake=sstep(0,1,1-Math.hypot((x-1)/1.9,z+15)/9.5)*9;const l2=sstep(.5,.66,fbm(x*.045+30,z*.045))*10*sstep(18,30,r);const ro=Math.abs(fbm(x*.07,z*.07+9)-.4)*22+sstep(34,66,r)*(10+16*fbm(x*.08,z*.08));return Math.round(ro*k-l2*k-lake)};")
    rep("tSand=V('sand')","tSand=V('deepslate_top')" if W else "tSand=V('netherrack')")
    rep("tSprLogSide=V('spruce_log'),tSprTop=V('spruce_log_top')","tSprLogSide=V('crimson_stem'),tSprTop=V('crimson_stem_top')")
    rep("tSprLeaf=V('spruce_leaves',SPRL)","tSprLeaf=V('nether_wart_block')")
    a=s.index("function spruce(x,z,b){");b=s.index("for(let i=0;i<2200;i++)")
    s=s[:a]+"const GLO=[];function spruce(x,z,b){const th=4+Math.floor(hash(x,z+5)*4);for(let y=0;y<th;y++)TL.sprLog.push([x,b+y+.5,z]);for(let y=-1;y<3;y++){const r=y<1?2:y<2?1:0;for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++){if(y===-1&&Math.max(Math.abs(dx),Math.abs(dz))<2)continue;if(y===-1&&hash(x+dx*3,z+dz*5)<.45)continue;TL.sprLeaf.push([x+dx,b+th+y+.5,z+dz])}}}\n"+s[b:]
    rep("if(r0<7||(r0>10&&r0<20))continue;","if(r0<17||hash(i,31)>(%s))continue;"%('0' if W else '.3')+"")
    rep("if(h<=0||h>15)continue;const dn","if(h<0||h>15)continue;const dn")
    rep("// plants\n","{const R=[],G2=[];for(let x=-N;x<=N;x++)for(let z=-N;z<=N;z++){const y=Math.round(25-fbm(x*.06+50,z*.06)*13);R.push([x,y,z]);if(fbm(x*.16+9,z*.16+4)>"+('.99' if W else '.66')+"){G2.push([x,y-1,z]);if(hash(x,z)>.4)G2.push([x,y-2,z])}}inst(mk("+("V('deepslate_tiles')" if W else 'tSand')+"),R,false);inst(new THREE.MeshBasicMaterial({map:V('glowstone')}),G2,false)}\n// plants\n")
    rep("for(let i=0;i<5000;i++){const x","for(let i=0;i<0;i++){const x")
    rep("new THREE.PlaneGeometry(400,400),new THREE.MeshLambertMaterial({map:tWater,transparent:true,opacity:.82})","new THREE.PlaneGeometry(400,400),new THREE.MeshBasicMaterial({map:(()=>{const c=cvs(16,16);c.getContext('2d').drawImage(IMG.lava_still,0,0,16,16,0,0,16,16);return toTex(c,{rep:400})})()})")
L=open('long.js').read()
kit=L[L.index("// --- block pools"):L.index("// --- the shot list")]
kit=kit.replace("snow:mk(tSnow),","snow:mk(tSnow),yel:mk(raw('yellow_wool')),cact:[mk(V('cactus_side'),{alphaTest:.5}),mk(V('cactus_side'),{alphaTest:.5}),mk(V('cactus_top')),mk(V('cactus_top')),mk(V('cactus_side'),{alphaTest:.5}),mk(V('cactus_side'),{alphaTest:.5})],sst:six(V('sandstone'),V('sandstone_top')),cut:mk(V('cut_sandstone')),ter:mk(V('orange_terracotta')),nbr:mk(V('nether_bricks')),gold:mk(V('gold_block')),goldB:new THREE.MeshBasicMaterial({color:0xffcc33}),mag:new THREE.MeshBasicMaterial({map:V('magma')}),obs:mk(V('obsidian')),leaf:lm(tLeaf),deep:six(V('deepslate'),V('deepslate_top')),tile:mk(V('deepslate_tiles')),cobd:mk(V('cobbled_deepslate')),scu:mk(V('sculk')),rtr:mk(V('red_terracotta')),rcon:mk(V('red_concrete')),wcon:mk(V('white_concrete')),bcon:mk(V('black_concrete')),ylc:mk(V('yellow_concrete')),EY:new THREE.MeshBasicMaterial({color:0xffffff,fog:false}),EB:new THREE.MeshBasicMaterial({color:0x3a9be8,fog:false}),EK:new THREE.MeshBasicMaterial({color:0x000000,fog:false}),anv:mk(V('anvil')),rwl:mk(V('red_wool')),lbc:mk(V('light_blue_concrete')),stem:mk(V('mushroom_stem')),rsh:mk(V('red_mushroom_block')),bsh:mk(V('brown_mushroom_block')),jlog:six(V('jungle_log'),V('jungle_log_top')),jleaf:lm(V('jungle_leaves',[72,181,24])),sst2:mk(V('stone_bricks')),cloud:new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.92}),ytr:mk(V('yellow_terracotta')),wtr:mk(V('white_terracotta')),sea:new THREE.MeshBasicMaterial({map:V('sea_lantern'),color:0xc8ffff}),port:new THREE.MeshBasicMaterial({map:V('nether_portal'),transparent:true,opacity:.88}),")
assert 'goldB' in kit
s=s.replace("window.__scene=scene;","{\n"+kit+open('engine.js').read()+(open('herd.js').read() if which in('city','moon','chase','boat','shower','pause','news') else '')+(open('../tts/%s_vo.js'%which[:-1]).read()+open('silly.js').read() if which in('long2','legs2') else '')+(open('../tts/%s_vo.js'%which).read()+(open('silly.js').read() if which=='class' else "const MG=await import('three/addons/utils/BufferGeometryUtils.js');\n") if which in('creep','class') else '')+(open('../tts/%s_vo.js'%which).read()+open('silly.js').read()+open('ouch.js').read() if which in('kick','anvil','prank','queen','train','doctor','chase','boat','shower','pause','news') else '')+(open('cow8.js').read() if which in('shower','pause','news') else '')+(open('pro.js').read() if which in('pause','news') else '')+(open('class.js').read().split('const NS_=')[0] if which=='doctor' else '')+open(which+'.js').read()+"\n}\nwindow.__scene=scene;",1)
open('scene_%s.html'%which,'w').write(s)
