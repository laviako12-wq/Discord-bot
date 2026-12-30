import numpy as np, wave
sr=44100;D=40.4;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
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

C=[60,64,67];Am=[57,60,64];F=[53,57,60];G=[55,59,62];E_=[52,56,59];Dm=[50,53,57]
tune(.1,3.3,126,[C,G],'goofy',1.2);tune(3.4,9.3,100,[Am,E_],'sneak',1.1);tune(9.9,15.3,122,[C,F],'goofy');tune(16.4,18.6,122,[C,G],'goofy')
tune(18.7,21.2,140,[C,G,Am,F],'build',1.1);tune(21.3,23.7,84,[C,F],'soft',1.3);tune(25.2,32.2,100,[Am,Dm,E_],'sneak',1.1);tune(32.3,34.3,122,[C,G],'goofy');tune(35.9,38,176,[Am,G],'chase',1.1);tune(38.4,40.3,92,[C,G],'goofy',.8)
def steps(a,b,f=3.4,g=.35):
    for t in np.arange(a,b,1/f):add(t,step(g));add(t,splash(.1,g*.7))   # crunchy snow
def hoof(a,b,f=2,g=.5):
    for t in np.arange(a,b,1/f):
        for j in(0,.07,.19,.26):add(t+j,step(g))
add(1.8,moo(1.1,.4))
for i in range(3):add(4.5+i*.55,moo(1.75+.12*i,.4));add(4.5+i*.55,bell(880+110*i,.35,.13))
steps(3.8,6.4,4,.25);hoof(8.2,9.3,1.6,.4);add(9.6,stab((330,349),.35,.1));add(9.65,whoosh(.3,.15));add(9.7,moo(1.05,.5));add(10.1,step(.5))
hoof(12.9,14.7,1.6,.4);[add(14.75+j*.17,splash(.1,.25)) for j in range(4)];add(15.35,whoosh(.2,.18));add(15.45,tok(150,1));add(15.45,splash(.3,.8))
for j in range(5):add(15.75+j*.28,tok(320,.45));add(15.75+j*.28,splash(.08,.4))
add(17.9,moo(1.2,.35))
for i in range(17):add(18.75+i*.122,tok(180+i*9,.5));add(18.75+i*.122,splash(.09,.35))
steps(18.6,21.1,5,.25);add(20.8,bell(1047,.5,.15))
add(23.6,stab((147,156),.9,.1));add(23.9,moo(1.1,.45));add(24.25,whoosh(.2,.15))
hoof(25.3,26.7,1.8,.3);add(27,whoosh(.25,.08));hoof(28.95,29.6,1.8,.35);hoof(30.25,30.9,1.8,.35);add(31.3,moo(1.25,.35))
add(32.6,whoosh(.2,.1));add(32.7,bell(784,.4,.14));add(32.8,bell(1175,.4,.11))
u=T(5.8);e=np.where(u<3,(u/3)**2,np.exp(-(u-3)*.28))*np.minimum(1,(5.8-u)/.6);add(32.8,(nz(len(u),34)*.42+np.sin(2*np.pi*41*u)*.18)*e)
for j in range(12):add(33.2+2.6*(j/12)**.7,thud(.25+.05*j,45,.2))
add(35.8,thud(1.1,34,.9));add(35.8,splash(.5,1.1));add(35.85,moo(1.35,.45));u=T(1.7);add(35.9,np.sin(2*np.pi*np.cumsum(620+300*np.sin(2*np.pi*1.2*u))/sr)*.06*np.minimum(1,(1.7-u)/.3))
add(38,thud(.8,40,.6));add(38,splash(.4,.8));add(39.4,moo(1,.5));[add(38.2+j*.24,bell(1568+(j%2)*200,.2,.05)) for j in range(8)]
for nm,b,g in (('fx.wav',fxbus,1),('music.wav',music,1)):
    w=wave.open(nm,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(b*g)*30000).astype(np.int16).tobytes());w.close()
