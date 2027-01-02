import numpy as np, wave
sr=44100;D=38.6;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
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


def chomp(t,g=1):add(t-.03,tok(150,.9*g));add(t,splash(.22,.7*g));add(t+.09,tok(260,.4*g))
def plop(t,g=1):add(t,splash(.7,1.3*g));add(t,thud(.7*g,60,.3));[add(t+.2+j*.11,drip(.25*g)) for j in range(5)]
u=T(38.6);M(1);add(0,nz(len(u),30)*.035*(1+.6*np.sin(.9*u)));M(0)
tune(0,2.6,176,[Am,F],'chase',1.1);tune(2.7,8.4,122,[C,F,C,G],'goofy',1.1);tune(8.6,10.9,100,[C,F],'goofy');tune(12.1,14.1,116,[C,G],'goofy',.8);tune(14.2,20.8,164,[C,G,Am,F],'build',1.15);tune(21,26.7,84,[Am,E_],'sneak',1.2);tune(26.9,29.3,122,[C,G],'goofy');tune(31.7,35.2,96,[C,F],'soft',1.4);tune(36.9,38.5,122,[C,G],'goofy',.9)
for t in (.35,1,1.65):chomp(t);add(t+.1,drip(.3))
add(.05,stab((440,466),.35,.09));add(2,moo(1.15,.35))
for q in range(9):chomp(2.95+(q+1)/3.6,.75)
chomp(7.35);add(6.2,moo(1.3,.25));[add(5.8+i*.21,tok(330,.3)) for i in range(7)]
add(9.3,moo(1.25,.25));add(11,whoosh(.55,.4));add(11.47,thud(1,48,.4));add(11.5,tok(120,1));add(11.52,splash(.4,.9));add(11.1,grow(.4,260,90,.25))
[add(11.9+i*.21,tok(300,.4)) for i in range(9)];add(13.6,moo(.85,.35))
s0=0
for i in range(40):
    # each bite and each new block follows the picture
    pass
import math
k=0
for u_ in np.arange(0,6.7,.01):
    s=1.6*u_+.21*u_*u_+.55
    if math.floor(s)>k and s-math.floor(s)>=.45:k=math.floor(s);chomp(14.2+u_,.6)
k=0
for u_ in np.arange(0,6.7,.01):
    q=min(1,max(0,(u_-.8)/5.6));q=q*q*(3-2*q);l=1.6*u_+.21*u_*u_+3.7+(1.3-3.7)*q+.8
    if math.floor(l)>k:k=math.floor(l);add(14.2+u_,tok(210,.6))
add(21,stab((196,208),.6,.09));add(23.1,moo(1.5,.2));add(25,stab((98,104),1.2,.11))
add(27.1,whoosh(.2,.1));add(27.2,bell(784,.4,.14));add(27.3,bell(1175,.4,.11));chomp(29.4,1.2)
u=T(.55);add(29.65,np.sin(2*np.pi*np.cumsum(900-500*u/.55)/sr)*.09*np.minimum(1,u/.05));add(30.15,whoosh(.5,.2));plop(30.65,1.1)
for t in np.arange(31.7,38,1.1):add(t,drip(.18));add(t+.3,splash(.4,.18))
add(34.4,grow(.8,80,170,.3));u=T(.75);add(35.27,np.tanh(3*np.sin(2*np.pi*np.cumsum(95-35*u/.75+18*np.sin(2*np.pi*23*u))/sr))*np.exp(-u*2.2)*np.minimum(1,u/.02)*.42);add(35.3,whoosh(.9,.25))
add(36.3,thud(1.1,55,.35));add(36.3,tok(140,1));add(36.32,splash(.5,.9));add(37.2,moo(1.1,.5))
for nm,b,g in (('fx_isl.wav',fxbus,1),('mu_isl.wav',music,1)):
    w=wave.open(nm,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(b*g)*30000).astype(np.int16).tobytes());w.close()
