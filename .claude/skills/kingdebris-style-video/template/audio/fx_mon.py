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

def wind(a,b,g=.1):u=T(b-a);add(a,nz(len(u),18)*g*(1+.5*np.sin(1.9*u))*np.minimum(1,np.minimum(u/.2,(b-a-u)/.2)))
tune(0,2.7,150,[C,G,Am,F],'build',1.2);tune(2.8,6.9,144,[C,F,G,C],'build',1.2);tune(8.5,11.3,92,[Am,E_],'sneak',1.2);tune(13.9,16.8,176,[Am,F,G,E_],'chase',1.15);tune(17.5,19.9,112,[C,F],'soft',1.5);tune(20,22,124,[C,G],'goofy',1.1);tune(26.7,27.5,112,[C,G],'goofy')
wind(0,2.8,.09);[add(t,grow(.5,140,90,.12)) for t in (.5,1.4,2.2)];add(1.9,moo(1.2,.35))
q=[(2.8+.1+.17*i+.02*i) for i in range(10)]
for i,t in enumerate(q):add(t,tok(170*1.07**i,.7));land(t,.4);add(t+.02,moo(1.6-.04*i,.18))
for i in range(26):t=4.85+2.05*(i/26)**.72;add(t,tok(300*1.022**i,.45));land(t,.25)
add(5.4,moo(1.3,.3));add(6.5,grow(.5,300,900,.12))
wind(7,11.4,.15);[add(t,grow(.7,150,85,.14)) for t in (7.4,8.6,9.9)];add(9,np.sin(2*np.pi*np.cumsum(900-520*T(1.4)/1.4)/sr)*.05);add(10,stab((311,330),.5,.1))
wind(11.4,13.9,.05);[add(t,whoosh(.25,.12)) for t in (11.6,12.55,13.5)];add(12.9,stab((196,208),.6,.09))
for i in range(44):add(13.9+2.35*(i/44)**.9,step(.35+.01*i))
u=T(2.4);add(13.9,nz(len(u),9)*.16*(u/2.4)**1.4);add(15.2,moo(1.5,.35));add(16.25,whoosh(.5,.35));add(16.86,thud(.9,60,.3));add(16.9,tok(150,1))
[add(16.95+j*.09,bell(f,.8,.15)) for j,f in enumerate((523,659,784,1047,1319))];add(17.1,moo(1.1,.45))
for t in (17.6,18.5,19.4,20.3):add(t,thud(.4,60,.5));add(t+.05,grow(.5,180,320,.08))
add(20.2,whoosh(.2,.1));add(20.3,bell(784,.4,.14));add(20.4,bell(1175,.4,.11));add(21.6,moo(1.35,.25))
add(24.15,whoosh(.2,.3));add(24.25,thud(1.2,52,.4));add(24.25,tok(110,1.1));add(24.3,moo(1.15,.45))
u=T(1.75);add(24.65,nz(len(u),6)*.42*(.4+.6*u/1.75));add(24.65,np.sin(2*np.pi*np.cumsum(1300-950*u/1.75)/sr)*.08)
add(26.4,thud(1.3,40,.7));add(26.4,splash(.5,1.2));[add(26.42+i*.07,moo(.9+.12*i,.3)) for i in range(7)];herd(26.4,27.6,.12,14,1,.5)
for nm,b,g in (('fx_mon.wav',fxbus,1),('mu_mon.wav',music,1)):
    w=wave.open(nm,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(b*g)*30000).astype(np.int16).tobytes());w.close()
