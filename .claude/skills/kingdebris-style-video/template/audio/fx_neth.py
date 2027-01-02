import numpy as np, wave
sr=44100;D=36.4;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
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

u=T(36.4);M(1);add(0,nz(len(u),60)*.07*(1+.4*np.sin(.7*u)));add(.2,padn([N(33),N(40),N(45)],11.8,.05));add(12.1,padn([N(33),N(39)],5,.06));M(0)
tune(3.5,7,84,[Am,Bb],'sneak');tune(7.1,9.4,160,[Am,Bb],'chase',.8);tune(9.6,12,84,[Am,Dm],'sneak');tune(19.4,21.3,116,[C,G],'goofy');tune(21.5,27.8,104,[C,F,G,C],'march',1.1);tune(28.1,30.7,116,[C,G],'goofy');tune(33.9,36.3,104,[C,G],'goofy',.8)
u=T(1.6);add(.05,np.sin(2*np.pi*np.cumsum(180+260*np.abs(np.sin(3*u)))/sr)*np.exp(-u*1.6)*.16);add(.1,whoosh(1,.2));steps(.3,2.3,2.6);hoof(.4,2.4,1.2,.3);add(2.6,moo(1.15,.35))
steps(3.5,6,2.4);hoof(3.8,7,1.1,.3)
for t in np.arange(7,12,.29):add(t,drip(.22));add(t+.1,thud(.12,70,.2))
u=T(5);add(7,nz(len(u),7)*.05);add(7.05,stab((311,330),.45,.12));add(11.2,moo(1.2,.35))
def ghast(t,d,g=.13,b=620):
    u=T(d);f=b+160*np.sin(2*np.pi*1.7*u)+40*np.sin(2*np.pi*6*u)-120*u/d;add(t,(np.sin(2*np.pi*np.cumsum(f)/sr)+.4*np.sin(4*np.pi*np.cumsum(f)/sr))*np.sin(np.pi*u/d)**.7*g)
ghast(12.2,1.3);steps(13.1,13.9,5);add(12.3,stab((104,110),.9,.12));ghast(15,.7,.17,760);add(16.4,whoosh(.5,.1))
add(16.95,moo(.75,.95));add(16.98,moo(.8,.5));add(17,thud(.6,40,1.2))
ghast(17.9,1.7,.15,900);add(18.1,whoosh(1.4,.28));add(19.2,bell(1047,.5,.14));add(19.3,bell(1568,.5,.12))
for j,f in enumerate((523,659,784,1047)):add(21.45+j*.13,stab((f,f*1.5),.35,.05));add(21.45+j*.13,bell(f,.7,.12))
for t in (22.6,25.4):ghast(t,.7,.06,560)
steps(24,24.7,3);add(25.9,moo(1.3,.35));add(26.5,moo(1.45,.3))
add(28.4,whoosh(.2,.1));add(28.5,bell(784,.4,.14));add(28.6,bell(1175,.4,.11));ghast(30.6,.5,.17,820)
u=T(1.3);add(30.95,nz(len(u),6)*(u/1.3)*.3);add(31.3,stab((330,349),.35,.1));boom(32.15,1.3);u=T(3);add(33,nz(len(u),2)*.03*np.exp(-u*.6))
add(34.9,splash(.2,.3));add(35.3,moo(1.15,.45))
for nm,b,g in (('fx_neth.wav',fxbus,1),('mu_neth.wav',music,1)):
    w=wave.open(nm,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(b*g)*30000).astype(np.int16).tobytes());w.close()
