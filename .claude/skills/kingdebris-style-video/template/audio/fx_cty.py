import numpy as np, wave
sr=44100;D=27.6;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
def rd(p):f=wave.open(p);return np.frombuffer(f.readframes(f.getnframes()),np.int16)/32768
T=lambda d:np.arange(int(d*sr))/sr
def add(t,y,g=1):
    i=int(t*sr);e=min(n,i+len(y))
    if i<n:x[i:e]+=y[:e-i]*g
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


r2=np.random.default_rng(5)
def herd(a,b,g=.3,dens=14,e0=.4,e1=1):          # stampede: rumble, hooves and many moos
    u=T(b-a);env=e0+(e1-e0)*u/(b-a);add(a,(nz(len(u),32)*.55+np.sin(2*np.pi*43*u)*.2)*env*g*np.minimum(1,u/.05)*np.minimum(1,(b-a-u)/.05))
    n=int((b-a)*dens)
    for i in range(n):q=r2.random();add(a+q*(b-a),step((.25+.35*r2.random())*(e0+(e1-e0)*q)))
    for i in range(int((b-a)*3.2)):q=r2.random();add(a+q*(b-a),moo(.85+.95*r2.random(),(.1+.16*r2.random())*(e0+(e1-e0)*q)))
def press(t):add(t,tok(420,.8));add(t+.06,tok(300,.5));add(t,bell(660,.25,.12))
def land(t,g=.4):add(t,thud(g,70,.16))

tune(0,2.65,180,[Am,F,G,E_],'chase',1.2);tune(2.8,6,120,[C,F],'goofy',1.1);tune(6.1,10.4,132,[Am,E_],'goofy',1.15);tune(10.5,15.1,174,[Am,G,F,E_],'chase',1.15);tune(15.3,17.2,108,[C,F],'goofy');tune(17.4,19.5,96,[Am,E_],'sneak',1.3);tune(19.7,23.3,132,[C,G,Am,F],'build',1.1);tune(23.4,27.5,132,[C,G,Am,F],'dance',1.1)
herd(0,2.7,.42,26,.7,1)
press(3.32);add(3.4,stab((233,247),.6,.09))
for i in range(38):t=3.75+i*.06;add(t,whoosh(.4,.035));land(t+1.1 if t+1.1<6 else 5.9,.3)
for t in (4.3,4.9,5.4):add(t,moo(1.1+r2.random()*.5,.35))
for t in (6.65,7.1,7.5,8.65):press(t)
for i in range(44):land(6.2+i*.095,.22+.004*i)
herd(6.2,10.5,.2,10,.3,1);add(8.75,stab((104,110),1.2,.15));add(8.8,thud(1,40,.8))
herd(10.5,15.2,.24,14,.7,1)
for i in range(12):add(10.75+i*.36,tok(190+i*9,.8));add(10.55+i*.36,whoosh(.2,.07))
herd(15.2,19.6,.12,6,.6,1);add(15.3,bell(1047,.6,.13))
for k in (16.7,17.3,17.7,18.1,18.0,18.5):add(k,tok(300,.4));add(k+.02,moo(1+.5*r2.random(),.3))
add(17.25,stab((196,208),.6,.1))
herd(19.6,23.4,.17,9,.5,1);add(19.75,whoosh(.2,.1));add(19.85,bell(784,.4,.14));add(19.95,bell(1175,.4,.11));add(21.5,grow(1,110,240,.22))
herd(23.4,27.6,.26,18,.9,.8);[add(25.2+i*.3,bell(1047+130*i,.3,.05)) for i in range(7)];add(26.9,moo(1.05,.5))
for nm,b,g in (('fx_cty.wav',fxbus,1),('mu_cty.wav',music,1)):
    w=wave.open(nm,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(b*g)*30000).astype(np.int16).tobytes());w.close()
