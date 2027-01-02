# act.py name total : speech with feelings and several characters.
# name.json: [[time,"text with *key* words","mood","who"],...]  mood: normal shout panic whisper flat sad happy angry ; who: me mom
# writes new/vo_name.wav (stereo, 44.1k) and name_vo.js: VOX captions + AM {who:[loudness 0..9 at 30 fps]} for the moving mouths
import sys,json,re,soundfile as sf,pyworld as pw;from live import *
WHO={'me':({'am_liam':1},{'am_liam':1},1.15,1.03),'mom':({'af_heart':.6,'af_bella':.4},{'af_bella':1},1.25,1.0),'rep':({'bm_george':1},{'bm_george':.6,'bm_fable':.4},1.2,1.0)}
TAG={'me':('',''),'mom':('<m>','</m>'),'rep':('<q>','</q>')}
#        speed pitch melody gain
MOOD={'normal':(1,1,1,1),'shout':(1.0,1.07,1.3,1.35),'panic':(1.16,1.1,1.35,1.2),'whisper':(.94,1,1,.62),'flat':(.93,.97,.7,.95),'sad':(.88,.95,1.1,.85),'happy':(1.05,1.05,1.3,1.1),'angry':(.95,.98,1.25,1.25)}
def bend(a,up,key=None):
    """wider melody around the middle pitch, and a lift on the key word (start, end as parts of the line)"""
    x=a.astype(np.float64);f,t=pw.harvest(x,24000,70,500);f=pw.stonemask(x,f,t,24000);sp=pw.cheaptrick(x,f,t,24000);ap=pw.d4c(x,f,t,24000)
    v=f>0
    if v.sum()<8:return a
    m=np.exp(np.mean(np.log(f[v])));g=f.copy();g[v]=m*(f[v]/m)**up
    if key:
        p=np.linspace(0,1,len(f));c,w=(key[0]+key[1])/2,max(.06,(key[1]-key[0])*.75);g*=1+.13*np.exp(-((p-c)/w)**2)
    return pw.synthesize(g,sp,ap,24000).astype(np.float32)
def hush(a):
    """whisper: noise shaped like the voice"""
    x=a.astype(np.float64);f,t=pw.harvest(x,24000);sp=pw.cheaptrick(x,f,t,24000);ap=np.ones_like(sp)
    return (.85*pw.synthesize(np.zeros_like(f),sp,ap,24000)[:len(a)]*1.6+.15*a[:len(x)]).astype(np.float32) if 0 else (.55*a+.9*pw.synthesize(np.zeros_like(f),sp,ap,24000)[:len(a)]).astype(np.float32)
def trim(a):z=np.where(np.abs(a)>.012)[0];return a[max(0,z[0]-200):z[-1]+900]
def line(txt,mood,who):
    sp,pt,up,g=MOOD[mood];ti,me,pu,bp=WHO[who];plain=txt.replace('*','')
    a=trim(live(plain,ti,me,pu,1.12*sp,bp*pt));m=re.search(r'\*([^*]+)\*',txt);k=None
    if m:L=len(plain);s=m.start();k=(s/L,(s+len(m[1]))/L)
    if mood!='normal' and mood!='whisper':a=trim(bend(a,up,k))
    if mood=='whisper':a=hush(a)
    a=a*min(8,.12/np.sqrt(np.mean(a[np.abs(a)>.02]**2)))*g
    return np.tanh(a*1.6)/1.5 if mood in('shout','panic','angry') else a
if __name__=='__main__':
    n,total=sys.argv[1],float(sys.argv[2]);N=int((total+1)*24000);B={w:np.zeros(N) for w in WHO};C=[];prev=0
    for t,txt,*r in json.load(open(n+'.json')):
        mood=(r+['normal'])[0];who=(r+['normal','me'])[1] if len(r)>1 else 'me';a=line(txt,mood,who);t0=max(t,prev+.05);i=int(t0*24000);B[who][i:i+len(a)]+=a[:N-i];d=len(a)/24000;prev=t0+d
        G=[];cur=[]
        for w in txt.split():
            cur.append(w)
            if len(cur)>=3 or re.search(r'[.,!?]$',w.strip('*')) or sum(map(len,cur))>13:G.append(cur);cur=[]
        if cur:G.append(cur)
        tot=sum(len(' '.join(g))+2 for g in G);k=t0
        for g in G:s=re.sub(r'\*([^*]+)\*',r'<y>\1</y>',' '.join(g)).replace('*','');C.append([round(k,2),TAG[who][0]+s+TAG[who][1]]);k+=d*(len(' '.join(g))+2)/tot
        C.append([round(prev+.35,2),'']);print(round(t0,2),round(prev,2),'LATE' if t0-t>.1 else '',who,mood,txt)
    O=[c for i,c in enumerate(C) if not(c[1]=='' and i+1<len(C) and C[i+1][0]<=c[0])]
    AM={}
    for w,y in B.items():
        e=np.array([np.sqrt(np.mean(y[int(f*800):int(f*800)+1000]**2)) for f in range(int(total*30)+1)]);AM[w]=[int(v) for v in np.clip(e/.13*9,0,9)]
    open(n+'_vo.js','w').write('const VOX='+json.dumps(O)+';\nconst AM='+json.dumps(AM,separators=(',',':'))+';\n')
    out=np.zeros((int(total*44100),2))
    for w,y in B.items():
        if not np.any(y):continue
        s=studio(y)[:len(out)];s=np.concatenate([s,np.zeros(len(out)-len(s))]);s*=.15/np.sqrt(np.mean(s[np.abs(s)>.02]**2));p={'me':0,'mom':.35,'rep':0}[w];out+=np.stack([s*(1-max(0,p)*.6),s*(1+min(0,p)*.6)],1)
        sf.write('new/vo_%s_%s.wav'%(n,w),s,44100,subtype='PCM_16')
    sf.write('new/vo_%s.wav'%n,np.clip(out,-.98,.98),44100,subtype='PCM_16')
