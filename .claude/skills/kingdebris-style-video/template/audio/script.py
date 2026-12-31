# script.py name total : reads name.json [[time,"text with *key* words"],...] -> vo_name.wav (44.1k, placed) + name_vo.js (captions of 2-3 words, in step with the voice)
import sys,json,re,wave,numpy as np
from say import say
n,total=sys.argv[1],float(sys.argv[2]);sr=44100;L=json.load(open(n+'.json'));y=np.zeros(int(total*sr)+sr);prev=0;C=[]
for t,txt,*sp in L:
    a,_=say(txt.replace('*',''),'am_liam',sp[0] if sp else 1.15);nz=np.where(np.abs(a)>.012)[0];a=a[max(0,nz[0]-300):nz[-1]+900];a=a*min(8,.14/np.sqrt(np.mean(a[np.abs(a)>.02]**2)))
    b=np.interp(np.arange(0,len(a),24000/sr),np.arange(len(a)),a);t0=max(t,prev+.06);i=int(t0*sr);y[i:i+len(b)]+=b[:len(y)-i];d=len(b)/sr;prev=t0+d
    W=txt.split();G=[];cur=[]
    for w in W:
        cur.append(w)
        if len(cur)>=3 or re.search(r'[.,!?]$',w.strip('*')) or sum(map(len,cur))>13:G.append(cur);cur=[]
    if cur:G.append(cur)
    tot=sum(len(' '.join(g))+2 for g in G);k=t0
    for g in G:
        s=' '.join(g);s=re.sub(r'\*([^*]+)\*',r'<y>\1</y>',s).replace('*','');C.append([round(k,2),s]);k+=d*(len(' '.join(g))+2)/tot
    C.append([round(prev+.35,2),'']);print(round(t0,2),round(prev,2),'LATE %.2f'%(t0-t) if t0-t>.1 else '',txt)
# drop blanks that a following phrase replaces at once
O=[c for i,c in enumerate(C) if not(c[1]=='' and i+1<len(C) and C[i+1][0]<=c[0])]
open(n+'_vo.js','w').write('const VOX='+json.dumps(O)+';\n')
y=np.clip(y[:int(total*sr)],-1,1);w=wave.open('vo_'+n+'.wav','wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((y*32000).astype(np.int16).tobytes());w.close()
