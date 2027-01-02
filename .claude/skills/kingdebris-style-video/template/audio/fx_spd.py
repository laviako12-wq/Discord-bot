import numpy as np, wave
sr=44100;D=25.4;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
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


def zipS(t,g=.3,d=.55):
    u=T(d);add(t,np.sin(2*np.pi*np.cumsum(300+2600*(u/d)**2)/sr)*np.sin(np.pi*u/d)*.09);add(t,whoosh(d,g,4));add(t+d*.6,thud(.5,70,.2))
def rush(a,b,g=.16):
    u=T(b-a);add(a,nz(len(u),5)*g*(1+.35*np.sin(2*np.pi*17*u))*np.minimum(1,np.minimum(u/.05,(b-a-u)/.05)))
    for t in np.arange(a,b,.052):add(t,step(.45))
    for t in np.arange(a,b,.021):add(t,tok(90,.05))
def fire(a,b,g=.07):u=T(b-a);add(a,nz(len(u),3)*g*(.6+.4*np.sin(2*np.pi*11*u)))
tune(0,2.55,184,[Am,F,G,E_],'chase',1.2);tune(2.7,5.95,132,[C,F],'goofy',1.1);tune(6.05,7.6,120,[Am,E_],'sneak',1.3);tune(8.6,10.8,120,[C,G],'goofy');tune(10.9,15.3,176,[C,G,Am,F],'chase',1.15);tune(17.6,20.5,88,[Am,E_],'sneak',1.1);tune(20.6,22.9,132,[C,G],'goofy',1.1);tune(23.1,25.4,184,[Am,F,G,E_],'chase',1.2)
rush(0,2.6);fire(0,2.6);add(.6,moo(1.2,.35))
add(2.7,bell(1319,.4,.14));add(2.72,splash(.25,.5));zipS(3.4);zipS(4.1);zipS(4.8);add(5.05,whoosh(.35,.3,4));add(5.35,thud(.8,60,.25));add(5.5,moo(1.45,.4))
u=T(1.65);add(6,(nz(len(u),40)*.5+np.sin(2*np.pi*44*u)*.25)*(u/1.65)**1.5);add(7.65,thud(1.3,34,.9));add(7.65,splash(.7,1.6));add(7.66,tok(100,1.2));zipS(7.66,.35,.4);[add(7.9+i*.13,tok(200+i*23%140,.4*.85**i)) for i in range(9)];add(7.75,moo(1.5,.4))
steps(8.5,9.1,4);add(9.6,bell(1047,.4,.12))
rush(10.9,15.4,.19);fire(10.9,15.4);add(11,whoosh(.6,.35,4));add(13.8,whoosh(.8,.3));add(14.6,thud(1,55,.3));add(12.6,moo(1.35,.35));u=T(3.9);add(11.2,np.sin(2*np.pi*np.cumsum(640+120*np.sin(2*np.pi*6*u))/sr)*.045)
u=T(1.3);add(15.55,np.sin(2*np.pi*np.cumsum(60+240*(u/1.3)**2)/sr)*(u/1.3)*.25);[add(t,step(.4)) for t in 15.6+np.cumsum(np.linspace(.12,.03,17))];zipS(16.9,.55,.5);add(16.92,thud(1.2,40,.6));add(17,moo(1.7,.3));u=T(1.1);add(17,np.sin(2*np.pi*np.cumsum(500+260*np.sin(2*np.pi*3.4*u)*(1-u/1.1))/sr)*.05);fire(17,19,.03);add(18.9,whoosh(1.5,.06))
add(20.65,whoosh(.2,.1));add(20.75,bell(784,.4,.14));add(20.85,bell(1175,.4,.11));u=T(2.45);add(20.65,nz(len(u),6)*.5*(u/2.45)**2.6);[add(20.9+2.2*(k/50)**.8,step(.1+.6*(k/50)**2)) for k in range(50)]
add(23.08,thud(1.3,50,.4));add(23.08,tok(110,1.1));add(23.1,moo(1.2,.55));rush(23.1,25.4);fire(23.1,25.4)
for nm,b,g in (('fx_spd.wav',fxbus,1),('mu_spd.wav',music,1)):
    w=wave.open(nm,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(b*g)*30000).astype(np.int16).tobytes());w.close()
