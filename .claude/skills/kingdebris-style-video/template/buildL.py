# buildL.py world story wide-output : the block world of one short + shared props + a chapter of the long video, in 16:9
import subprocess,sys,re
W,st,cut,out=sys.argv[1:5]
subprocess.run(['python3','buildS.py',W],check=True)
s=open('scene_%s.html'%W).read()
a=s.index("{\n"+open('long.js').read().split("// --- block pools")[0][-1:]*0) if 0 else 0
def rep(x,y,n=1):
    global s
    assert s.count(x)==n,(s.count(x),x[:60]); s=s.replace(x,y)
own=open(W+'.js').read();i=s.index(own);j=s.index("\n}\nwindow.__scene=scene;",i)
head=own[:own.index(cut)] if cut!='-' else ''
eng=open('engine.js').read();e=s.index(eng)+len(eng)
s=s[:e]+"const VOX="+open('../tts/%s_vo.js'%st.replace('a','').replace('b','')).read().split('=',1)[1]+open('herd.js').read()+open('silly.js').read()+open('ouch.js').read()+open('cow8.js').read()+head+open(st+'.js').read()+s[j:]
rep("const W=1080,H=1920;","const W=1920,H=1080;");rep('width="1080" height="1920"','width="1920" height="1080"')
rep("#wrap{position:relative;width:1080px;height:1920px","#wrap{position:relative;width:1920px;height:1080px")
s=re.sub(r"#sub\{[^}]*\}","#sub{position:absolute;left:0;right:0;top:900px;text-align:center;color:#fff;font-size:58px;text-shadow:5px 5px 0 #222;padding:0 40px}",s,1)
s=re.sub(r"#hud\{[^}]*\}","#hud{position:absolute;left:50px;top:36px;font-size:58px;color:#fff;text-shadow:5px 5px 0 #222;line-height:1.2}",s,1)
open('scene_%s.html'%out,'w').write(s)
