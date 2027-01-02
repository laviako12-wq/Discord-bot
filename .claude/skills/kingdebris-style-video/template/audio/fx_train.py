import numpy as np, wave
sr=44100;D=31.4;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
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


def chug(a,b,f0=9.,f1=9.,g=.22):
    t=a
    while t<b:q=(t-a)/(b-a);add(t,splash(.07,g));add(t,tok(150,g*1.4));t+=1/(f0+(f1-f0)*q)
def whistle(t,d=.8,g=.13):
    u=T(d);v=1+.012*np.sin(2*np.pi*6*u)
    for f in (587,740,880):add(t,np.sin(2*np.pi*np.cumsum(f*v)/sr)*np.minimum(1,u/.05)*np.minimum(1,(d-u)/.12)*g)
tune(0,8.5,150,[C,G,Am,F],'chase',.9);tune(8.6,14.3,150,[C,F,G,C],'goofy');tune(14.4,16.1,150,[Am],'chase',.9);tune(16.2,18.1,112,[C,F],'goofy');tune(18.2,21.5,158,[C,G,Am,F],'chase',.95);tune(21.6,23.9,104,[F,C],'soft',1.6);tune(24,25.9,92,[C,F],'goofy');tune(26,28.4,164,[Am,E_],'chase')
chug(0,21.5);chug(21.5,23.9,9,2,.2);chug(26,29.3,9,12)
u=T(21.5);add(0,nz(len(u),25)*.1);u=T(3.3);add(26,nz(len(u),18)*.13);whistle(.1);add(.35,moo(1.2,.4));add(3.0,moo(1,.3));add(6.7,moo(1.3,.35))
for k,h in enumerate((.45,1.55,1.85,2.1,2.35,2.6)):bonk(8.55+h,.8);add(8.55+h,splash(.12,.5))
slide(11.8,300,900,.6,.08);add(12.45,splash(.5,.9));add(12.45,thud(.6,80,.2));add(12.6,moo(1.4,.25));[add(16.2+k*.25,tok(1500,.25)) for k in range(7)];add(17.4,moo(1.1,.35));bonk(19.5,1);add(19.55,bell(784,.6,.16));add(19.65,bell(1175,.6,.13))
u=T(2.1);add(21.7,np.sin(2*np.pi*np.cumsum(2300-500*u/2.1+60*np.sin(2*np.pi*23*u))/sr)*np.sin(np.pi*u/2.1)*.06);add(23.9,splash(.6,.5));[add(24.1+k*.25,splash(.09,.35)) for k in range(7)];whistle(26,.6)
slide(27.6,300,1300,1.6,.1);boom(29.3,1.4);boingS(29.4,110,.8,.3);[add(29.6+k*.14,tok(260-20*k,.3)) for k in range(5)];add(30.55,moo(.8,1))
for nm,b,g in (('fx_train.wav',fxbus,1),('mu_train.wav',music,1)):
    w=wave.open(nm,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(b*g)*30000).astype(np.int16).tobytes());w.close()
