import numpy as np, wave
sr=44100;D=34;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
def rd(p):f=wave.open(p);return np.frombuffer(f.readframes(f.getnframes()),np.int16)/32768
T=lambda d:np.arange(int(d*sr))/sr
PAN=0.;REV=.12;LR=np.zeros((2,n));SEND=np.zeros((2,n));MUS=False
def at(pan=0.,rev=.12):
    global PAN,REV
    PAN,REV=pan,rev
def add(t,y,g=1):
    i=int(t*sr);e=min(n,i+len(y))
    if not 0<=i<n:return
    y=np.asarray(y[:e-i])*g
    if x is fxbus:
        a=(PAN+1)*np.pi/4;c=np.array([np.cos(a),np.sin(a)])*1.414
        LR[:,i:e]+=c[:,None]*y;SEND[:,i:e]+=c[:,None]*y*REV
    else:x[i:e]+=y
def room(sig,T60=.55,pre=.012,bright=3,seed=1):
    q=np.random.default_rng(seed);L=int(T60*1.3*sr);out=[]
    for c in range(2):
        h=np.convolve(q.standard_normal(L),np.ones(bright)/bright,'same')*np.exp(-6.9*np.arange(L)/sr/T60);h[:int(.004*sr)]=0
        for d,g in ((.009+.003*c,.9),(.017-.002*c,.7),(.029+.004*c,.5),(.041,.35)):h[int(d*sr)]+=g*6
        h/=np.sqrt((h**2).sum());N=len(sig[c])+L;y=np.fft.irfft(np.fft.rfft(sig[c],N)*np.fft.rfft(h,N),N)[:len(sig[c])];k=int(pre*sr);out.append(np.concatenate([np.zeros(k),y[:-k]]))
    return np.array(out)
def nz(L,k):return np.convolve(r.standard_normal(L),np.ones(k)/k,'same')*np.sqrt(k)
def tok(f=190,g=.8):t=T(.13);return (np.sin(2*np.pi*f*t)*np.exp(-t*42)*.7+nz(len(t),5)*np.exp(-t*60)*.35)*g
def step(g=.6):t=T(.12);return (nz(len(t),9)*np.exp(-t*45)*.2+np.sin(2*np.pi*70*t)*np.exp(-t*35)*.5)*g
def whoosh(d,g=.16,k=12):L=int(d*sr);u=np.linspace(0,1,L);return nz(L,k)*np.sin(np.pi*u)**2*g
def thud(g=.9,f=45,d=.35):t=T(d);return np.sin(2*np.pi*np.cumsum(f+90*np.exp(-t*20))/sr)*np.exp(-t*4.2/d)*g
def bell(f,d=.3,g=.07):t=T(d);return np.sin(2*np.pi*f*t)*np.exp(-t*9)*g
m=rd('../vgrow/moo.wav')[int(3.9*sr):int(6.35*sr)];m=m/np.abs(m).max()
def moo(rate,g):i=np.arange(0,len(m)-1,rate);return np.interp(i,np.arange(len(m)),m)*g   # rate>1: smaller cow
def grow(d,f0,f1,g=.35):t=T(d);u=t/d;f=f0*(f1/f0)**u;return np.sin(2*np.pi*np.cumsum(f)/sr)*np.sin(np.pi*u)**.6*(1+.4*np.sin(2*np.pi*14*t))*g

def drip(g=.3):t=T(.12);return np.sin(2*np.pi*np.cumsum(260+500*t/.12)/sr)*np.sin(np.pi*t/.12)*g
def splash(d=.3,g=.4):t=T(d);return nz(len(t),6)*np.exp(-t*9/d*.6)*np.minimum(1,t/.01)*g*.5
def stab(fs,d,g):t=T(d);return sum(np.sign(np.sin(2*np.pi*f*t)) for f in fs)*np.exp(-t*3/d)*g*np.minimum(1,t/.005)

import re,subprocess
def noise_low(d,k,g):L=int(d*sr);return nz(L,k)*g
def pluck(f,d=.35,g=.2):t=T(d);return (np.sin(2*np.pi*f*t)+.35*np.sin(4*np.pi*f*t)+.12*np.sin(6*np.pi*f*t))*np.exp(-t*7/d)*g*np.minimum(1,t/.003)
def bass(f,d=.3,g=.22):t=T(d);return np.tanh(2*np.sin(2*np.pi*f*t))*np.exp(-t*4/d)*g*np.minimum(1,t/.004)
def kick(g=.5):t=T(.16);return np.sin(2*np.pi*np.cumsum(48+130*np.exp(-t*32))/sr)*np.exp(-t*16)*g
def hat(g=.08):t=T(.05);return np.diff(r.standard_normal(len(t)+1))*np.exp(-t*90)*g
def snare(g=.2):t=T(.14);return (nz(len(t),2)*.5+np.sin(2*np.pi*190*t)*.4)*np.exp(-t*26)*g
def padn(fs,d,g):t=T(d);e=np.minimum(1,np.minimum(t/.8,(d-t)/.8));return sum(np.sin(2*np.pi*f*t+i)+.4*np.sin(2*np.pi*f*1.004*t) for i,f in enumerate(fs))*e*g
N=lambda s:440*2**((s-69)/12)
fxbus=x;music=np.zeros(n)
def M(on):
    global x
    x=music if on else fxbus
def tune(t0,t1,bpm,chords,style,g=1):
    M(1);b=60/bpm;k=0;t=t0
    while t<t1-.05:
        c=chords[(k//8)%len(chords)];i=k%8;fade=min(1,(t1-t)/1.2)*g
        if style=='goofy':
            if i%4==0:add(t,bass(N(c[0]-12),.25,.2*fade))
            if i%4==2:
                for q in c:add(t,pluck(N(q),.14,.07*fade))
            if i in(1,3,4,6,7) and (k//8)%2==0 or i in(0,2,5):add(t,pluck(N(c[[0,1,2,1,2,0,2,1][i]]+12),.2,.09*fade))
        if style=='build':
            if i%2==0:add(t,kick(.3*fade))
            if i%4==2:add(t,snare(.16*fade))
            add(t,pluck(N(c[[0,2,1,2,0,2,1,2][i]]+12),.18,.09*fade))
            if i%4==0:add(t,bass(N(c[0]-12),.4,.18*fade))
        if style=='chase':
            if i%2==0:add(t,kick(.45*fade))
            if i%4==2:add(t,snare(.22*fade))
            add(t,hat(.05*fade));add(t,bass(N(c[[0,0,2,0,1,0,2,1][i]]-12),.13,.17*fade));add(t,pluck(N(c[[2,1,0,1,2,0,1,2][i]]+12),.12,.06*fade))
        if style=='sneak':
            if i in(0,3,6):add(t,pluck(N(c[[0,0,0,1,0,0,2,0][i]]-12),.3,.24*fade))
            if i==4:add(t,hat(.05*fade))
        if style=='march':
            if i%4==0:add(t,kick(.45*fade))
            if i in(2,3,6):add(t,snare(.17*fade))
            if i%4==0:
                for q in c:add(t,bass(N(q),.35,.07*fade))
        if style=='soft':
            add(t,pluck(N(c[[0,1,2,1,2,1,2,1][i]]+(12 if i in(4,5) else 0)),.7,.1*fade))
        if style=='dance':
            if i%2==0:add(t,kick(.62*fade))
            else:add(t,hat(.13*fade));add(t,bass(N(c[0]-12),.16,.24*fade))
            if i%4==2:add(t,snare(.26*fade))
            add(t,pluck(N(c[[0,2,1,2,0,1,2,1][i]]+12+(12 if (k//32)%2 and i%3==0 else 0)),.16,.13*fade))
            if i in(0,3,6):
                for q in c:add(t,pluck(N(q),.18,.07*fade))
        k+=1;t+=b/2
    M(0)

C=[60,64,67];Am=[57,60,64];F=[53,57,60];G=[55,59,62];E_=[52,56,59];Dm=[50,53,57];Bb=[58,61,65]
def boom(t,g=1):add(t,thud(1.1*g,30,1.1));u=T(1.8);add(t,nz(len(u),14)*np.exp(-u*3.2)*.32*g)
def steps(a,b,f=3.4,g=.35):
    for t in np.arange(a,b,1/f):add(t,step(g))
def hoof(a,b,f=2,g=.5):
    for t in np.arange(a,b,1/f):
        for j in(0,.07,.19,.26):add(t+j,step(g))


def boingS(t,f0=140,d=.7,g=.3):u=T(d);add(t,np.sin(2*np.pi*np.cumsum(f0*(1+.55*np.sin(2*np.pi*11*u)*np.exp(-u*3.2))+90*np.exp(-u*9))/sr)*np.exp(-u*4.2)*g)
def slide(t,a,b,d,g=.12):u=T(d);f=a*(b/a)**(u/d);add(t,(np.sin(2*np.pi*np.cumsum(f)/sr)+.3*np.sin(4*np.pi*np.cumsum(f)/sr))*np.sin(np.pi*u/d)**.4*g)
def quack(t,g=.2,f=330):u=T(.2);add(t,np.tanh(4*np.sin(2*np.pi*np.cumsum(f-70*u/.2+14*np.sin(2*np.pi*38*u))/sr))*np.sin(np.pi*u/.2)**.5*g)
def pop(t,g=.5):u=T(.09);add(t,np.sin(2*np.pi*np.cumsum(300+900*np.exp(-u*60))/sr)*np.exp(-u*45)*g)
def squeak(t,g=.12):u=T(.14);add(t,np.sin(2*np.pi*np.cumsum(900+700*np.sin(np.pi*u/.14))/sr)*np.sin(np.pi*u/.14)*g)
def patter(a,b,f=26,g=.3):
    for k,t in enumerate(np.arange(a,b,1/f)):add(t,tok(420+60*(k%4),g))


def hiss(a,b,g=.12):u=T(b-a);add(a,(nz(len(u),2)*.6+np.diff(r.standard_normal(len(u)+1))*.4)*g*(.25+.75*u/(b-a))*np.minimum(1,(b-a-u)/.02))
def boom(t,g=1):add(t,thud(1.2*g,32,1.0));u=T(1.5);add(t,nz(len(u),13)*np.exp(-u*3.6)*.36*g);add(t,tok(90,.8*g))
def hurtS(t):add(t,moo(1.5,.4));add(t,tok(240,.6))

def clang(t,g=.5):
    for f,a in ((523,1),(1187,.7),(1846,.5),(2790,.35)):u=T(.9);add(t,np.sin(2*np.pi*f*u)*np.exp(-u*(5+f/500))*a*g*.3)
    add(t,thud(.8*g*2,60,.25));add(t,tok(300,.8*g))
def bonk(t,g=.6):add(t,tok(420,g));add(t+.02,thud(g,90,.2));boingS(t+.05,260,.35,.14)
def kickS(t,g=1):add(t-.12,whoosh(.16,.25));add(t,thud(1.1*g,62,.28));add(t,tok(240,.8*g));boingS(t+.03,300,.4,.18)
def away(t,d=1):slide(t,1300,260,d,.13)
def giggle(t,g=.3):[add(t+k*.17,moo(1.9+.12*(k%2),g*(1-.12*k))) for k in range(4)]
def yay(t):[add(t+j*.09,bell(f,.6,.13)) for j,f in enumerate((523,659,784,1047))]
def bad(t):
    for k,f in enumerate((150,142)):u=T(.42 if k else .2);add(t+.24*k,np.sign(np.sin(2*np.pi*f*u))*np.minimum(1,(len(u)/sr-u)/.03)*.14)
def pour(t,d,g=.25):u=T(d);add(t,nz(len(u),7)*np.sin(np.pi*u/d)**.4*g);[add(t+k*.13,splash(.15,g)) for k in range(int(d/.13))]



def ding(t,g=.16):add(t,bell(1047,.4,g));add(t+.07,bell(1568,.6,g))
def plop(t,g=.6):add(t,thud(g*1.6,58,.3));add(t,splash(.5,g*1.4));boingS(t+.03,200,.35,.16)

def showr(a,b,g=.12):u=T(b-a);add(a,nz(len(u),3)*g*np.minimum(1,u/.05)*np.minimum(1,(b-a-u)/.05))
def knock(t):[add(t+k*.16,tok(210,.8)) for k in range(3)]

def blip(t,f,d=.06,g=.06):u=T(d);add(t,np.sign(np.sin(2*np.pi*f*u))*np.exp(-u*14)*g)
def chip(a,b,g=.045):
    N=[523,659,784,659,587,698,880,698];t=a;k=0
    while t<b:blip(t,N[k%8]*(2 if k%16>11 else 1),.09,g);t+=.125;k+=1
def jump(t):u=T(.16);add(t,np.sign(np.sin(2*np.pi*np.cumsum(300+500*u/.16)/sr))*np.exp(-u*9)*.05)
def cloth(t,d=.25,g=.1):u=T(d);add(t,np.convolve(r.standard_normal(len(u)),np.ones(4)/4,'same')*np.sin(np.pi*u/d)**2*g)
def foot(t,g=.5):add(t,thud(.55*g,85,.09));add(t+.005,nz(int(.05*sr),6)*np.exp(-T(.05)*80)*.3*g)
def sub(t,g=.8):u=T(.9);add(t,np.sin(2*np.pi*np.cumsum(38+34*np.exp(-u*14))/sr)*np.exp(-u*4.5)*g)
def riser(a,b,g=.16):u=T(b-a);add(a,np.convolve(r.standard_normal(len(u)),np.ones(3)/3,'same')*(u/(b-a))**2.2*g);add(a,np.sin(2*np.pi*np.cumsum(180+700*(u/(b-a))**2)/sr)*(u/(b-a))**2*g*.5)
def clink(t):[add(t+k*.04,bell(f,.5,.05)) for k,f in enumerate((2637,3520))]

def brass(t,f,d=.2,g=.1):
    u=T(d);y=sum(np.sin(2*np.pi*f*k*u*(1+.002*np.sin(2*np.pi*5*u)))/k for k in range(1,7));add(t,y*np.minimum(1,u/.02)*np.exp(-u*(1.2/d))*g)
def jingle(t,g=1):
    for k,(f,d) in enumerate(((392,.13),(392,.13),(392,.13),(523,.28),(494,.14),(523,.55))):
        q=[0,.14,.28,.42,.72,.87][k];brass(t+q,f,d+.08,.1*g);brass(t+q,f*1.25,d+.08,.06*g);brass(t+q,f/2,d+.08,.08*g);add(t+q,thud(.7*g,70,.15))
def beat(a,b,bpm=124,g=.5):
    s_=60/bpm/2
    for k,t in enumerate(np.arange(a,b,s_)):
        if k%4==0:add(t,thud(.8*g,58,.18))
        if k%4==2:add(t,nz(int(.1*sr),3)*np.exp(-T(.1)*38)*.22*g)
        add(t,np.sin(2*np.pi*[98,98,98,117,131,131,117,98][k%8]*T(.16))*np.exp(-T(.16)*12)*.16*g);add(t,tok(2400,.05*g))
def swish(t):add(t,whoosh(.28,.26));add(t+.2,bell(1568,.3,.05))
tune(15.95,19.5,104,[F,C],'soft',1.5);tune(22.9,24.3,138,[C,G],'goofy',1.1);tune(24.4,27.4,70,[Am,F],'soft',1.3);tune(30.6,32.4,92,[Am,E_],'sneak',1.4)
M(0)
at(0,.3);jingle(0);beat(1.6,7.4);at(0,.2);[swish(t) for t in (3.75,5.85,15.95,22.85,27.45)];at(.35,.2);add(2.95,moo(1.1,.25));add(5.05,moo(1.35,.5))
at(0,.3)
for k in range(5):u=T(.22);add(7.45+k*.45,np.sign(np.sin(2*np.pi*(880 if k%2 else 660)*u))*.05*np.minimum(1,(.22-u)/.03))
sub(7.45,1);add(7.46,stab((98,147,196),.9,.16));beat(7.5,9.9,152,.6);at(.4,.25);[add(8+k*.45,moo(1.5+.1*k,.4)) for k in range(4)]
at(0,.3);swish(9.95);riser(10.6,11.75,.12);add(11.72,nz(int(.35*sr),2)*np.exp(-T(.35)*9)*.3)
at(0,.03);u=T(4.2);add(11.75,nz(len(u),60)*.5*(1+.4*np.sin(2*np.pi*.5*u))*np.minimum(1,(4.2-u)/.1));at(-.6,.1)
for t,f in ((12.3,3100),(12.5,3400),(13.1,2900),(13.3,3300)):u=T(.09);add(t,np.sin(2*np.pi*np.cumsum(f+900*np.sin(np.pi*u/.09))/sr)*np.sin(np.pi*u/.09)*.05)
at(.5,.1);add(13.3,moo(1.05,.35));[add(14.1+k*.12,nz(int(.07*sr),7)*np.hanning(int(.07*sr))*.28*(1-.09*k)) for k in range(9)];add(15.4,moo(.75,.35))
at(.4,.25);[add(16.4+k*.28,thud(.9,58,.2)) for k in range(5)];add(18.2,moo(.8,.3));at(-.2,.2);[squeak(18.5+k*.25,.05) for k in range(4)];[foot(18.8+k*.35,.6) for k in range(3)]
for k in range(20):
    at(-.8+1.6*((k*7)%10)/9,.3);add(20.0+k*.14,thud(.9,50+6*(k%4),.2));add(19.75+k*.16,moo(.9+.13*(k*3%7),.2))
at(0,.1);u=T(3.2);add(19.65,nz(len(u),60)*.5);at(-.1,.3);slide(21.5,1500,250,.68,.13);add(22.2,thud(1.4,50,.35));sub(22.2,1);boingS(22.25,120,.5,.25);add(22.45,moo(.85,.5))
at(0,.3);jingle(22.85,.6);at(0,.5);u=T(3);add(24.4,nz(len(u),30)*.06);at(.3,.3);add(25.2,bell(1568,.2,.07));add(25.4,bell(1568,.5,.07));u=T(.6)
for k in range(2):add(25.95+k*.18,np.sin(2*np.pi*2900*T(.14))*np.sin(2*np.pi*38*T(.14))*.07)
at(.2,.2);cloth(27.6,.35,.16);cloth(28.1,.25,.14);at(0,.4);add(29.25,stab((98,104,147),1.2,.17));sub(29.25,1);at(.4,.3);add(29.9,moo(1.2,.3))
at(-.3,.2);add(31.75,whoosh(.5,.3));slide(31.8,500,1100,.6,.08);[foot(31.8+k*.11,.8) for k in range(6)];at(0,.35);[add(32.1+k*.16,thud(.7,66,.14)) for k in range(3)];add(32.85,moo(.85,1.1));jingle(33.0-.05,.55)

wet=room(SEND,.5)*.9
d=int(.011*sr);mm=music;ms=np.stack([mm,np.concatenate([np.zeros(d),mm[:-d]])*.55+mm*.45])
fx2=LR+wet
for nm,b in (('fx_news.wav',fx2),('mu_news.wav',ms)):
    w=wave.open(nm,'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(b.T)*30000).astype(np.int16).tobytes());w.close()
