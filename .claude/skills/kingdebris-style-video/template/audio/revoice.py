# revoice.py name total [free] : speak name.json with the chosen lively voice. Without "free" every phrase keeps the length the old voice had, so baked-in captions stay in step.
import sys,json,re,soundfile as sf;from live import *
V=({'am_liam':1},{'am_liam':1},1.15)
def trim(a):z=np.where(np.abs(a)>.012)[0];return a[max(0,z[0]-200):z[-1]+900]
def speak(text,dur=None):
    a=trim(live(text,*V))
    if dur:
        k=len(a)/24000/dur
        if abs(k-1)>.03:a=trim(live(text,*V,base=1.12*min(1.25,max(.8,k))))
    return a*min(8,.12/np.sqrt(np.mean(a[np.abs(a)>.02]**2)))
if __name__=='__main__':
    n,total=sys.argv[1],float(sys.argv[2]);keep=len(sys.argv)<4
    if keep:
        from say import say
    y=np.zeros(int((total+1)*24000));prev=0;W=0
    for t,txt,*sp in json.load(open(n+'.json')):
        p=txt.replace('*','');d=None
        if keep:o_=say(p,'am_liam',sp[0] if sp else 1.15)[0];z=np.where(np.abs(o_)>.012)[0];d=(z[-1]+900-max(0,z[0]-300))/24000
        a=speak(p,d);t0=max(t,prev+.04);i=int(t0*24000);y[i:i+len(a)]+=a[:len(y)-i];prev=t0+len(a)/24000
        if d:W=max(W,abs(len(a)/24000-d),t0-t)
    s=studio(y)[:int(total*44100)]
    r=np.sqrt(np.mean(s[np.abs(s)>.02]**2));s=np.clip(s*.15/r,-.98,.98);sf.write('new/vo_%s.wav'%n,s,44100,subtype='PCM_16');print(n,'worst timing difference',round(W,2),'end',round(prev,2),'of',total)
