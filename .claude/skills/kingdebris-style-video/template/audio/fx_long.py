import numpy as np, wave
sr=44100;D=318.5;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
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
js=open('../vid/long.js').read()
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
C=[60,64,67];Am=[57,60,64];F=[53,57,60];G=[55,59,62];Dm=[50,53,57];E_=[52,56,59];Em=[52,55,59]
tune(.3,6.9,100,[Am,E_],'sneak');tune(7,10,130,[C,G],'goofy',1.2)
tune(11.7,39.4,112,[C,F,C,G],'goofy');tune(41.3,66.5,118,[C,Am,F,G],'goofy');tune(66.6,79.4,92,[Am,E_],'sneak')
tune(79.7,83.7,118,[C,G],'goofy',.8);tune(85.6,101.6,100,[Dm,Am],'sneak');tune(101.8,112.3,132,[C,G,Am,F],'build',1.1)
tune(112.4,119,96,[C,F],'soft');tune(119,123.3,120,[F,G,C],'build',1.2);tune(123.4,137.8,112,[C,F,C,G],'goofy',.8)
tune(139.6,157.2,90,[Am,Dm,E_],'sneak');tune(166,174.9,168,[Am,G,F,E_],'chase');tune(176.6,186.3,96,[Am,Dm],'sneak')
tune(188,203.6,92,[Am,E_],'sneak');tune(203.8,215,132,[Am,F,C,G],'dance',1.25);tune(217.7,226,172,[Am,G,F,E_],'chase',1.1)
tune(227.8,239.9,108,[Am,Am,F,E_],'march');tune(253.4,258.8,76,[Am,E_],'soft');tune(265.4,276,96,[Am,Dm,E_],'sneak')
tune(276.3,282.3,126,[C,G,Am,F],'build',1.2);tune(287,293.8,88,[F,C,G,C],'soft',1.2);tune(294,298.7,66,[Am,Em],'soft')
tune(298.8,311.3,112,[C,F,C,G],'goofy',1)
M(1);add(159,padn([N(38),N(39)],7,.05));add(260.6,padn([N(45),N(51)],5,.035));add(276.2,padn([N(48),N(55),N(64)],8,.03));add(282.4,padn([N(41),N(48),N(57),N(64)],11,.04));add(311.4,padn([N(33),N(39),N(45)],3.7,.09));M(0)
# day cards: bell + boom
for k in (10,39.6,84,138,175,226.2,259):add(k+.08,thud(.8,40,.6));[add(k+.12+j*.07,bell(f,.5,.12)) for j,f in enumerate((523,659,784))]
def boom(t,g=1):add(t,thud(1.1*g,30,1.1));u=T(1.8);add(t,nz(len(u),14)*np.exp(-u*3.2)*.32*g)
def steps(a,b,f=3.4,g=.35):
    for t in np.arange(a,b,1/f):add(t,step(g))
def hoof(a,b,f=2,g=.55,n_=1):
    for t in np.arange(a,b,1/f):
        for q in range(n_):
            for j in(0,.07,.19,.26):add(t+j+q*.031,step(g))
def slam(t,g=.8):add(t,tok(110,g));add(t,thud(.5*g,60,.18))
def creak(t,g=.1):u=T(.5);add(t,np.sign(np.sin(2*np.pi*np.cumsum(90+50*np.sin(9*u)+40*u)/sr))*np.sin(np.pi*u/.5)*g*.5)
# cold open
steps(.4,4.3,2.2,.18);add(4.4,whoosh(.25,.15));add(5,whoosh(.25,.1))
for j,f in enumerate((392,494,587,784)):add(7.15+j*.08,bell(f,.6,.14))
add(8.1,moo(1,.4))
# day 1
add(12.0,moo(1.25,.22));add(15.4,moo(1.5,.22))
for i in range(4):add(16.6+i*1.25+.62,tok(150,.9));add(16.6+i*1.25+.62,bell(900,.2,.06))
add(18.7,moo(1.6,.3))
def bonk(a,b):
    for k in range(int(a/.95),int(b/.95)+1):
        t=k*.95+.52
        if a<=t<b:add(t,tok(120,.75));add(t,thud(.3,70,.15))
bonk(20.6,33);steps(26,27.5);[add(28+j*.3,step(.3)) for j in range(6)]
add(34,moo(1.1,.3));add(36.9,bell(1319,.9,.22));add(37.0,bell(1976,.9,.15))
# day 2
for i in range(26):t=42.2+i*.272;add(t,tok(200+(i%5)*14,.55))
add(49.65,bell(784,.4,.15));creak(51.1);slam(51.55);[add(51.85+j*.2,step(.3)) for j in range(4)];steps(53.5,55.2)
steps(55.8,57.1,5);creak(57.5);slam(57.88);creak(60.4,.13);hoof(61.5,64,.9,.3);add(62.4,stab((220,233),.4,.09));add(64.6,moo(1.3,.35))
add(71.8,whoosh(.3,.1));hoof(72.3,73.5,.9,.25);[add(73.9+j*.5,whoosh(.2,.05)) for j in range(3)];add(76.9,tok(300,.6));creak(77.0,.16);add(77.4,bell(1047,.5,.16));hoof(77.8,79.6,.9,.25);add(78.3,moo(1.4,.35))
hoof(79.7,83.8,1,.28,2);add(81.3,moo(1.2,.25))
# day 3
for h in (88.2,88.8,89.4,90.0,90.6):add(h,tok(260,.35))
add(86.6,whoosh(.4,.1))
for h in (.3,.95,1.6,2.25,2.9):add(91+h,tok(290,.85));add(91+h,splash(.15,.4))
add(94.4,whoosh(.2,.12));add(98.3,tok(290,.8));add(99.1,moo(1.15,.35));add(101.1,tok(290,.85))
for i in range(66):t=102.7+i*.132;add(t,tok(170+(i*37)%90,.42))
add(111.6,bell(1047,.8,.2));add(111.7,bell(1568,.8,.15))
add(117.5,whoosh(.35,.12));slam(117.86,1);add(117.9,splash(.3,.6))
for j,f in enumerate((523,659,784,1047)):add(119.1+j*.1,bell(f,1,.16))
steps(126,128.3,2.6,.2);[add(128.4+j*.29,tok(310,.3)) for j in range(3)];creak(129.3);add(130.4,moo(1.1,.45));slam(132.83,1.2);add(135.1,bell(196,.6,.2))
# day 4
add(141.6,whoosh(.4,.1));add(144.4,stab((147,156),.8,.09));add(145.5,moo(1.4,.25));steps(147,148.8);creak(149.4);slam(150.65,1);creak(153.3);slam(154.25,1.2);add(155.6,moo(1.2,.3))
creak(157.8);hoof(157.8,160.5,1,.35);add(160.5,stab((98,104),1.2,.12));hoof(162.4,164.3,.8,.35);add(162.5,moo(.8,.45));add(164.35,stab((330,349),.5,.1))
steps(166,175,7,.35);hoof(166,175,2.6,.5);[add(t,drip(.2)) for t in np.arange(166.3,175,.31)];add(168.9,moo(1.2,.35));add(172.4,moo(1.35,.4))
# day 5
for h in (.8,1.5,2.2,2.9,3.6,4.3):add(176.6+h,tok(210,.8));add(176.6+h,splash(.3,.5))
for t in (177.5,180.2):u=T(1.3);add(t,nz(len(u),18)*np.sin(np.pi*u/1.3)**2*.12)
for k in range(11):add(181.8+k*.42+.27,tok(230,.75));add(181.8+k*.42+.27,splash(.2,.4))
boom(186.75,.5);add(189.6,stab((196,208),.7,.1));add(190,moo(1.2,.3));add(192.4,whoosh(.3,.1));steps(195,197,3,.2)
add(198.9,moo(.95,.4));add(199.2,bell(988,.4,.12));hoof(200.2,203.7,1,.25,2)
[add(t,moo(1.5+.2*(i%2),.2)) for i,t in enumerate((207.3,211.1,213.7))]
u=T(.5);add(215,np.sign(np.sin(2*np.pi*np.cumsum(700*np.exp(-u*5)+60)/sr))*np.exp(-u*5)*.2);add(215,nz(len(u),3)*np.exp(-u*9)*.15)
add(216.25,moo(.7,.6));add(216.25,stab((110,117),.7,.13));steps(217.7,226.2,7,.35);hoof(217.7,226.2,2.4,.4,3);add(219.6,moo(1.1,.35));add(222.6,moo(1.4,.35));add(224.6,moo(.9,.35))
# day 6
for i in range(25):add(227.85+i*.06,tok(130+i*3,.3))
add(228.7,whoosh(.25,.15));add(229,bell(880,.7,.1));add(235.2,moo(1.3,.3));add(238.7,tok(170,.8));u=T(5.0);add(239.6,nz(len(u),2)*.045*(1+.5*np.sin(40*u)))
steps(240.2,241.4,6);[add(t,bell(440,.25,.14)) for t in (240.4,241.3,242.2)];hoof(240.8,243,1,.3);add(244.35,thud(1,60,.25));add(244.35,tok(110,1));add(244.4,whoosh(.9,.2));add(244.5,moo(1.2,.3))
u=T(1.5);add(245.6,np.sin(2*np.pi*np.cumsum(1400-600*u)/sr)*.07*np.minimum(1,u/.1));add(247.1,tok(120,.9));add(247.5,tok(130,.5));u=T(3.6);add(245.7,nz(len(u),2)*.05*(1+u/3))
for t,g in ((249.4,1.3),(249.75,.8),(250,.9),(250.35,.8),(250.7,1),(251,.9)):boom(t,g)
u=T(2.2);add(249.6,np.sin(2*np.pi*np.cumsum(500+500*np.sin(np.pi*u/2.2))/sr)*.07)
add(253.4,tok(200,.6));add(254.95,whoosh(.2,.12));add(255,bell(659,.5,.12));add(257.7,moo(1.1,.35))
# day 7
u=T(4.8);add(260.6,nz(len(u),40)*.12*np.sin(np.pi*u/4.8)*(1+.4*np.sin(2*u)));[add(t,tok(280,.28)) for t in np.arange(265.6,270.1,.5)]
for i in range(28):add(270.3+i*.21,tok(330+(i*53)%120,.35));add(270.3+i*.21,bell(1200+(i%4)*150,.12,.05))
add(273.9,stab((110,165),.8,.08));add(276.3,thud(1,40,.8));hoof(277.4,282.3,1.2,.28,2);add(278.6,moo(1.3,.3));add(281,moo(1.45,.3))
u=T(9.5);e=np.minimum(1,u/1.2)*np.where(u<4,1,np.exp(-(u-4)*.45));add(282.9,(nz(len(u),30)*.34+nz(len(u),8)*.07)*e);add(284.2,thud(1.1,28,1.4));add(286,moo(1.5,.2))
add(294.6,noise_low(4,40,.05));steps(298.9,300.4,5.5);bonk(298.8,311.4);[add(t,bell(1319,.4,.09)) for t in (303.4,304,304.6,305.2)]
add(307.9,whoosh(.2,.1));add(308,bell(784,.4,.13));add(308.1,bell(1175,.4,.11))
u=T(3.7);add(311.4,nz(len(u),30)*.4*(u/3.7)**2);add(313.2,np.sin(2*np.pi*np.cumsum(900-330*T(1.9))/sr)*.08)
boom(315.1,1.4);add(316.3,moo(1.05,.5));add(317.1,moo(1.4,.3));add(316,bell(392,.5,.13))
for nm,b,g in (('fx.wav',fxbus,1),('music.wav',music,1)):
    w=wave.open(nm,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(b*g)*30000).astype(np.int16).tobytes());w.close()
