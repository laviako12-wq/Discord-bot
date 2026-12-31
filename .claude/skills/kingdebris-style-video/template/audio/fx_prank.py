import numpy as np, wave
sr=44100;D=31;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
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

tune(0,1.8,132,[C,F,G,C],'goofy',1.1);tune(1.9,3.5,112,[C,F],'goofy');tune(4,5.7,118,[C,G],'goofy');tune(6.2,7.1,100,[Am],'sneak',1.3);tune(8.6,9.4,100,[Am],'sneak',1.3);tune(9.6,11.3,150,[C,G],'chase',.9);tune(11.4,13.3,112,[C,F],'goofy');tune(13.5,14.3,104,[Am],'sneak',1.3);tune(15.4,18,116,[C,F,Am,E_],'goofy');tune(18.6,22.9,124,[C,F,G,C],'march',1.3);tune(24.8,27.2,120,[C,G],'goofy',1.1);tune(27.4,29.5,150,[C,G],'chase',.9);tune(29.7,30.9,72,[Am],'soft',1.4)
giggle(.3);slide(2.95,1100,250,.65,.12);add(3.62,thud(1.1,60,.3));boingS(3.65,200,.4,.2);giggle(3.75,.2);add(5.2,tok(200,.5));slide(5.25,900,300,.4,.1);add(5.65,thud(1.2,55,.4));bonk(5.67)
add(6.7,tok(180,.5));clang(7.1,.2);pour(7.15,1.3,.3);giggle(7.6,.25);add(9.05,tok(180,.5));pour(9.45,1.9,.6);boom(9.5,.5);add(10.4,moo(1.3,.3))
boingS(12.1,170,.4,.2);add(12.9,moo(.8,.25));pop(13.45,1);add(13.5,moo(1.1,.5));kickS(14.35);bonk(14.6,.8);slide(14.65,900,300,.5,.08)
[add(15.6+k*.33,splash(.08,.35)) for k in range(5)]
t=16.9;st=.3
while t<18.05:add(t,tok(1200,.35));t+=st;st*=.84
boom(18.1,1.2);giggle(18.5,.15);[add(18.7+k*.2,tok(320,.35)) for k in range(6)];[add(20.6+k*.28,step(.4)) for k in range(7)];add(22.45,moo(1.3,.3));[add(22.25+k*.25,step(.4)) for k in range(4)]
slide(23.2,1300,400,.55,.12);clang(23.78,1);boingS(23.8,130,.8,.3);giggle(24.05,.3)
yay(24.9);u=T(2.6);add(27.4,nz(len(u),30)*.4*np.sin(np.pi*u/2.6));[add(27.4+k*.11,step(.4)) for k in range(20)];add(27.7,moo(1.2,.4));add(29,stab((196,208),.8,.1))
for nm,b,g in (('fx_prank.wav',fxbus,1),('mu_prank.wav',music,1)):
    w=wave.open(nm,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(b*g)*30000).astype(np.int16).tobytes());w.close()
