import numpy as np, wave
sr=44100;D=37.6;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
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


def beat(t,g=.5):add(t,thud(g,38,.3));add(t+.24,thud(g*.7,34,.3))
def growl(t,d,g=.3,f=62):
    u=T(d);y=np.tanh(3*np.sin(2*np.pi*np.cumsum(f+14*np.sin(2*np.pi*5*u)+10*np.sin(2*np.pi*31*u))/sr))+nz(len(u),22)*.8;add(t,y*np.sin(np.pi*u/d)**.6*g)
u=T(37.6);M(1);add(0,nz(len(u),80)*.09*(1+.3*np.sin(.5*u)));add(2.8,padn([N(33),N(40)],14.5,.045));add(26.4,padn([N(36),N(43)],7,.035));M(0)
tune(0,2.7,180,[Am,E_],'chase',1.1);tune(2.9,6.5,72,[Am,Bb],'sneak',1.2);tune(6.7,9.9,112,[C,F],'goofy');tune(15.3,17.3,104,[C,G],'goofy',.8);tune(22.2,26.3,180,[Am,G,F,E_],'chase',1.15);tune(28.7,30.9,122,[C,G],'goofy');tune(34.5,37.5,96,[C,G],'goofy',.9)
growl(.05,1.6,.35,70);hoof(0,2.8,2.7,.4);steps(0,2.8,7,.3);[add(t,thud(.8,40,.3)) for t in np.arange(.1,2.8,.33)]
for t in (3.5,4.3,5.1,5.9):add(t,tok(180,1));add(t,bell(600,.5,.07));add(t+.12,tok(180,.35));add(t+.24,tok(180,.15))
for t in np.arange(3,17,1.35):beat(t,.42)
add(4.6,np.sin(2*np.pi*190*T(.5))*np.exp(-T(.5)*6)*.08)
add(7.15,whoosh(.3,.2));[add(7.15+j*.08,bell(f,.5,.13)) for j,f in enumerate((784,988,1175,1568))];add(9,splash(.12,.25));add(9.3,moo(1.35,.3))
[add(t,thud(.6,40,.35)) for t in (10.6,11.15,11.7)]
for t in np.arange(12.5,14.8,.62):add(t,whoosh(.3,.12,4))          # the warden sniffs
growl(11.9,1,.1,48);u=T(2);add(12.8,np.sin(2*np.pi*1750*u)*.012*(u/2));[add(t,thud(.5,40,.35)) for t in (15.1,15.65,16.2)]
[add(18.4+i*.42,whoosh(.35,.09+.03*i,5)) for i in range(3)]
add(19.72,splash(.35,1.5));add(19.74,thud(.8,90,.3));[add(19.75+.32*i,splash(.3,.7*.5**i)) for i in range(1,5)]
add(20.1,stab((98,104),1.1,.14));growl(21,1.1,.32,66)
hoof(22.2,26.3,2.6,.35);steps(22.2,26.3,7,.35);[add(t,thud(.95,38,.35)) for t in np.arange(22.3,26.3,.27)];growl(23.2,1.1,.28,74);growl(25,1.1,.3,68)
[add(26.6+i*.36,whoosh(.28,.12,5)) for i in range(4)]
add(28.95,whoosh(.2,.12));add(29.1,bell(784,.4,.14));add(29.2,bell(1175,.4,.11));[add(t,bell(1568,.3,.07)) for t in (29.4,29.9,30.5)]
for t in np.arange(30.2,32.8,.52):beat(t,.7)
growl(31.6,1.2,.22,50);add(32.6,whoosh(.4,.35));add(32.95,thud(1.3,42,.5));add(32.95,tok(100,1.2));u=T(.9);add(33,np.sin(2*np.pi*np.cumsum(900-300*u)/sr)*.09)
add(34.02,thud(1.3,36,.6));add(34.02,splash(.6,1.3));add(34.05,tok(90,1));[add(34.3+j*.24,bell(1568+(j%2)*200,.2,.045)) for j in range(9)];add(35.7,moo(1.2,.45));growl(36.3,.7,.1,58)
for nm,b,g in (('fx_war.wav',fxbus,1),('mu_war.wav',music,1)):
    w=wave.open(nm,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(b*g)*30000).astype(np.int16).tobytes());w.close()
