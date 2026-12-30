import numpy as np, wave
sr=44100;D=28.0;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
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


def groan(t,f=85,d=.9,g=.1):
    u=T(d);s=np.sin(2*np.pi*np.cumsum(f+12*np.sin(2*np.pi*1.3*u)-14*u/d)/sr);add(t,(np.tanh(4*s)*.6+nz(len(u),16)*.5)*np.sin(np.pi*u/d)**.6*g)
def pow_(t,g=1):add(t,thud(1.1*g,65,.28));add(t,tok(120,1.1*g));add(t+.02,whoosh(.4,.16*g))
def baby(t,d=.3,g=.09,f=420):u=T(d);add(t,np.tanh(2*np.sin(2*np.pi*np.cumsum(f+90*np.sin(np.pi*u/d))/sr))*np.sin(np.pi*u/d)*g)
tune(0,2.8,150,[Am,Bb],'chase',1.15);tune(2.95,7,138,[C,G,Am,F],'march',1.3);tune(7.15,11.2,172,[C,G,Am,F],'chase',1.15);tune(14.6,18,184,[Am,G,F,E_],'chase',1.2);tune(19.3,21.7,124,[C,F,G,C],'goofy',1.1);tune(21.9,24.3,132,[C,G],'goofy',1.1);tune(24.9,27.9,138,[C,G,F,C],'dance',1)
r2=np.random.default_rng(3)
for i in range(20):groan(.02+i*.13,70+r2.random()*45,.8+r2.random()*.6,.1)
for i in range(26):add(.05+i*.1,step(.3))
add(1.5,moo(1.05,.4))
for i in range(12):groan(3+i*.33,70+r2.random()*50,.7,.06)
for k in (.4,.95,1.5,2.05,2.6,3.15,3.7):pow_(2.9+k);[groan(2.95+k+q*.07,150+r2.random()*90,.35,.07) for q in range(3)]
add(4.1,moo(1.35,.3));add(6.2,moo(1.25,.3))
u=T(4.1);e=np.minimum(1,u/.6)*np.minimum(1,(4.1-u)/.35);add(7.15,nz(len(u),7)*.34*e*(1+.5*np.sin(2*np.pi*2.7*u)));add(7.15,np.sin(2*np.pi*np.cumsum(120+90*np.sin(2*np.pi*2.7*u))/sr)*.12*e)
for i in range(29):add(7.55+i*.084,tok(130+(i*37)%80,.4));groan(9+i*.06,170+r2.random()*110,.35,.035)
for k in np.arange(9,10.75,.12):add(k,whoosh(.35,.08))
add(8.6,moo(1.5,.4));add(11.3,thud(.8,50,.3));u=T(1.9);add(11.4,nz(len(u),40)*.05)
baby(12.75);add(12.7,bell(1319,.3,.06));baby(13.5,.5,.14,520);add(13.5,stab((311,330),.45,.12))
for t in np.arange(14.55,18,.055):add(t,step(.22))
hoof=hoof;hoof(14.6,18,2.6,.45);steps(14.6,18,7,.35);[baby(14.8+i*.5,.28,.12,460+40*(i%3)) for i in range(7)];add(16.2,moo(1.45,.4))
add(18.65,whoosh(.5,.2));add(19.25,thud(.6,80,.2));add(19.25,moo(1.25,.4));[add(19.4+j*.16,bell(f,.4,.1)) for j,f in enumerate((784,988,1175,1319,1568))];baby(20.6,.4,.12,600);baby(21.1,.4,.12,640)
hoof(22.1,24.4,2.7,.55);baby(22.3,.35,.12,560);baby(23.6,.5,.15,620)
add(24.38,thud(1.3,55,.4));add(24.38,tok(110,1.1));add(24.4,moo(1.15,.5));u=T(.5);add(24.45,np.sin(2*np.pi*np.cumsum(700+500*u)/sr)*.08);add(24.95,splash(.8,1.6));add(24.95,thud(.9,60,.3))
for i in range(22):groan(25.2+i*.12,110+r2.random()*90,.4,.05)
[baby(25.4+i*.55,.3,.1,560+30*i) for i in range(4)];add(27.1,moo(1.1,.45))
for nm,b,g in (('fx_zom.wav',fxbus,1),('mu_zom.wav',music,1)):
    w=wave.open(nm,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(b*g)*30000).astype(np.int16).tobytes());w.close()
