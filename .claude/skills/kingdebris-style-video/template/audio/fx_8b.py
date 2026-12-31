import numpy as np, wave
sr=44100;D=286.7;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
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


def fanf(t):
    for k,(f,d) in enumerate(((523,.12),(523,.12),(784,.4))):u=T(d+.05);add(t+k*.13,np.tanh(3*np.sin(2*np.pi*f*u+.3*np.sin(2*np.pi*6*u)))*np.exp(-u*3)*.13)
def horn(t,d=.5,p=1,g=.5):add(t,moo(p,g));u=T(d);add(t,np.tanh(2*(np.sin(2*np.pi*349*p*u)+np.sin(2*np.pi*440*p*u)))*np.minimum(1,(d-u)/.05)*g*.1)
def rocketS(t,d,g=1):
    u=T(d);add(t,nz(len(u),20)*np.minimum(1,u/.4)*np.minimum(1,(d-u)/.5)*.7*g);add(t,np.sin(2*np.pi*41*u)*.25*g*np.minimum(1,u/.4)*np.minimum(1,(d-u)/.5))
def burpS(t,p=1,g=.35):u=T(.7);f=95*p*(1-.25*u/.7);add(t,np.tanh(5*np.sin(2*np.pi*np.cumsum(f+14*np.sin(2*np.pi*31*u))/sr))*np.sin(np.pi*u/.7)**.5*g)
def typ(a,b):[add(t,tok(1400+300*(k%3),.12)) for k,t in enumerate(np.arange(a,b,.09))]
def clock(a,b,s=.5):[add(t,tok(1100 if k%2 else 850,.2)) for k,t in enumerate(np.arange(a,b,s))]
# ---- 1 city
O=0
tune(0,10.4,118,[C,G,Am,F],'build',.9);tune(10.5,12.6,90,[Am,F],'soft',1.3);tune(14.1,16.7,92,[Am,E_],'sneak',1.4);tune(16.9,24.4,112,[C,F,G,C],'goofy');tune(26.8,31,160,[C,G,Am,F],'chase',.8);tune(31.2,38.6,104,[C,F,Dm,G],'goofy');tune(38.8,46.5,112,[C,G,F,C],'goofy');tune(48.6,51.1,76,[Am,F],'soft',1.4)
[add(.3+k*.35,moo(.95+.12*(k%4),.16)) for k in range(18)];add(12.8,bell(1047,.6,.12));add(14.2,moo(.9,.3));add(16.9,bell(784,.5,.12));add(18.6,whoosh(.4,.2))
[add(19.4+k*.35,tok(260,.25)) for k in range(8)];[horn(22.35+k,.45,1+.03*i) for i,k in enumerate((1.9,2.6,3.1,3.5,3.85))]
for k in range(26):horn(26.85+k*.165,.3,.8+.09*(k*7%6),.2)
add(32,bell(1319,.6,.12));add(34.3,moo(1.2,.3));[add(36.5+k*.25,splash(.09,.4)) for k in range(9)];add(38.7,whoosh(1.2,.35));add(39.9,tok(200,.5));add(40.9,bell(880,.4,.12));add(46.9,moo(.8,.9));add(47.9,whoosh(1.7,.35));[add(48.7+k*.36,step(.4)) for k in range(7)]
# ---- 2 office
O=51.2
tune(O,O+5.8,112,[C,F,G,C],'goofy');tune(O+5.9,O+13,100,[C,F],'goofy',.9);tune(O+13.1,O+15.2,88,[Am,F],'march',1.2);tune(O+17.4,O+23,112,[C,G],'goofy');tune(O+23.2,O+25.7,96,[F,C],'soft',1.6);tune(O+25.8,O+31.3,120,[C,F,Dm,G],'goofy');tune(O+31.4,O+37,70,[F,Dm],'soft',1.3);tune(O+37,O+42.8,112,[C,F,G,C],'build',.9);tune(O+43,O+48.6,84,[Am,F],'goofy',.9)
typ(O+3.3,O+5.8);add(O+6.2,moo(.9,.3));add(O+11.7,stab((196,208),.5,.09));add(O+15.45,moo(.75,.9));[add(O+17.5+k*.35,step(.35)) for k in range(5)];boingS(O+22.9,220,.3,.15);u=T(2.5);add(O+23.2,nz(len(u),40)*.12);add(O+24.4,moo(1.2,.3))
add(O+25.9,bell(880,.6,.14));[add(O+28.2+k*.3,splash(.08,.25)) for k in range(4)];add(O+29.4,thud(1.1,55,.3));[add(O+30+k*.22,splash(.09,.3)) for k in range(6)];clock(O+31.4,O+35,.25);[add(O+31.6+k*.4,splash(.08,.2)) for k in range(12)];[add(O+35.2+k*.9,whoosh(.7,.08)) for k in range(2)]
add(O+38.9,whoosh(.5,.15));yay(O+40.65);slide(O+42,700,250,.6,.1);[add(O+43.1+k*.3,step(.3)) for k in range(4)];add(O+45.6,tok(300,.9));add(O+45.62,splash(.12,.6));[add(O+45.9+k*.25,splash(.08,.35)) for k in range(5)];bad(O+47)
# ---- 3 government
O=100
tune(O+.6,O+6.8,112,[C,G,F,G],'march',1.4);tune(O+6.9,O+9.4,132,[C,G],'build',1);tune(O+9.9,O+15.7,104,[C,G],'march',1.4);tune(O+15.8,O+18.3,138,[C,G],'goofy',1.1);tune(O+18.4,O+26.2,80,[F,C,Dm,G],'soft',1.8);tune(O+26.3,O+28.2,76,[Am],'soft',1.6);tune(O+29.2,O+32.4,104,[C,G],'march',1.4);tune(O+32.6,O+37,92,[Am,E_],'sneak',1.4);tune(O+37.1,O+39.7,124,[C,G],'goofy');tune(O+39.8,O+44.2,130,[Am,E_],'march',1.6)
fanf(O+.05);[add(O+3.4+k*.9,tok(260,.6)) for k in range(4)];[add(O+3.7+k*.9,moo(1+.1*k,.25)) for k in range(4)]
for k in range(12):add(O+6.9+k*.18,moo(.85+.1*(k*5%6),.2))
fanf(O+9.6);fanf(O+13.1);add(O+14.25,tok(200,.9));add(O+14.27,thud(.9,60,.25));yay(O+15.85);fanf(O+18.4);[add(O+19.8+k*.5,bell(f,.6,.07)) for k,f in enumerate((784,988,1175))];good_=[add(O+21.75+j*.08,bell(f,.6,.14)) for j,f in enumerate((784,988,1175))]
add(O+26.5,moo(.8,.35));add(O+27.1,moo(1.25,.35));add(O+28.6,bell(1175,.7,.13));fanf(O+29.2);add(O+31,stab((116,123),.9,.13));add(O+32.7,stab((110,117),.8,.11));patter(O+33,O+35,14,.08);add(O+37.2,bell(784,.4,.14));add(O+37.3,bell(1175,.4,.11))
[add(O+40.6+k*.225,step(.6)) for k in range(16)];add(O+41.2,moo(.8,.5));add(O+42.9,moo(1.05,.5))
# ---- 4 farm
O=144.3
tune(O,O+7,108,[C,F,Dm,G],'goofy');tune(O+8.2,O+10,100,[C,F],'goofy');tune(O+10.1,O+17.1,96,[F,C,G,C],'goofy');tune(O+17.2,O+20.4,120,[C,G,F,C],'goofy',1.1);tune(O+22.8,O+26.6,78,[F,C],'soft',1.8);tune(O+26.7,O+29.7,88,[Am,E_],'sneak',1.4);tune(O+29.8,O+32.2,140,[Am,E_],'chase',.8);tune(O+34.7,O+37.9,112,[C,F],'goofy',1.1)
[add(O+k,bell(988,.3,.12)) for k in (.55,1.05,1.55)];[add(O+3.8+k*.5,tok(380,.35)) for k in range(5)];slide(O+7.2,900,250,.7,.13);add(O+7.95,thud(1.1,60,.3));boingS(O+7.97,180,.5,.2);add(O+10.2,moo(1.5,.35));add(O+10.6,moo(1.7,.3));add(O+12,whoosh(.5,.3));add(O+12.5,splash(.4,.5))
[add(O+13.5+k*.3,splash(.09,.3)) for k in range(12)];[add(O+17.4+k*.3,moo(1.3+.2*(k%3),.18)) for k in range(6)];add(O+21.3,stab((330,415,494),.5,.1));yay(O+21.35);[add(O+21.5+k*.18,moo(1.2+.15*(k%4),.25)) for k in range(6)]
[add(O+23.7+k*.4,bell(1319 if k%2 else 1047,.4,.06)) for k in range(6)];add(O+27,tok(700,.4));add(O+28,moo(.8,.3));[squeak(O+29.8+k*.2,.08) for k in range(9)];clock(O+32.3,O+34.6,.23);add(O+35.3,whoosh(.4,.2));add(O+35.7,tok(500,.6));add(O+36.55,moo(1.25,.5));yay(O+36.6)
# ---- 5 gas and rocket
O=182.3
tune(O,O+7,108,[C,F,G,C],'goofy');tune(O+7.1,O+13.9,100,[C,F,Am,G],'build',.8);tune(O+14.1,O+18.2,104,[Am,E_],'march',1.3);tune(O+18.4,O+20.6,72,[Am],'sneak',1.3);tune(O+20.7,O+27,92,[C,Dm,F,G],'sneak',1.3);tune(O+29.3,O+32,76,[F,C],'soft',1.8);tune(O+32.2,O+37.9,132,[C,G,Am,F],'build',1);
[burpS(O+1.3+k*.33,1+.2*(k%3),.22) for k in range(5)];[burpS(O+2.8+k,.75,.45) for k in (.5,1.9,3.3)];[burpS(O+8.4+k*.8,1,.22) for k in range(4)];slide(O+7.7,200,700,1.8,.08)
[burpS(O+11.4+k*.13,.8+.12*(k*5%6),.12) for k in range(19)];slide(O+15.2,200,900,1.7,.1);add(O+17,thud(1,50,.3));u=T(2.3);add(O+18.4,nz(len(u),3)*.06);[add(O+19+k*.4,bell(2400-300*k,.12,.05)) for k in range(4)]
[add(O+23.6+k*.16,tok(900,.2)) for k in range(5)];clock(O+25.2,O+27.2,.4);add(O+28,moo(.8,.9));[add(O+28.4+j*.08,bell(f,.6,.14)) for j,f in enumerate((784,988,1175))];add(O+30.4,moo(1.1,.25))
[add(O+32.4+k*.2,tok(300+40*(k%4),.45)) for k in range(16)];[add(O+36+k*.22,splash(.09,.3)) for k in range(9)];[add(O+38.25+k*.38,bell(440,.3,.16)) for k in range(3)];rocketS(O+38.8,2.2,.8);add(O+39.55,moo(.85,.7))
# ---- 6 alone, moon
O=223.3
u=T(6);add(O,nz(len(u),35)*.1*(1+.5*np.sin(2*np.pi*.3*u)));tune(O+6.2,O+16.3,136,[C,G,Am,F],'goofy',1.1);tune(O+16.5,O+20.9,62,[Am,F],'soft',1.4);tune(O+25.1,O+27.3,140,[C,G],'build',1);tune(O+30,O+36.9,88,[F,C,G,C],'soft',1.8);tune(O+37.2,O+39.4,120,[C,G],'build',1);tune(O+39.6,O+51,84,[F,C,Dm,G],'soft',1.9);tune(O+51.1,O+58.5,124,[C,G,Am,F],'goofy',1.1);tune(O+58.6,O+61,96,[Am,E_],'sneak',1.3)
yay(O+6.3);[add(O+9.1+k*.67,whoosh(.6,.35)) for k in range(3)];[boingS(O+11.1+k*.42,240+30*k,.25,.2) for k in range(4)];fanf(O+12.8);clock(O+16.5,O+20,.55);add(O+22.6,moo(1,.07));add(O+23.5,bell(1319,.6,.12));[add(O+25.2+k*.16,tok(300+40*(k%4),.45)) for k in range(7)];rocketS(O+26.3,3.2,.8);add(O+29.1,thud(1.2,45,.4))
[add(O+30.1+k*.3,moo(.9+.1*(k%5),.2)) for k in range(7)];[add(O+32.8+k*.35,step(.3)) for k in range(6)];add(O+35.4,moo(.85,.4));yay(O+37.3)
[add(O+42.6+k*.22,moo(.8+.1*(k*5%7),.22)) for k in range(8)];[add(O+47+k*.5,bell(f,.7,.07)) for k,f in enumerate((784,988,1175,1568))];add(O+50,tok(200,.7));add(O+51.3,bell(784,.4,.14));add(O+51.4,bell(1175,.4,.11));add(O+54,moo(1.1,.3));[pop(O+55.9+i*.07,.3) for i in range(14)];[add(O+58.6+k*.3,splash(.12,.45)) for k in range(8)];bad(O+60.2);add(O+61.3,moo(.8,1.1))
for nm,b,g in (('fx_8b.wav',fxbus,1),('mu_8b.wav',music,1)):
    w=wave.open(nm,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(b*g)*30000).astype(np.int16).tobytes());w.close()
