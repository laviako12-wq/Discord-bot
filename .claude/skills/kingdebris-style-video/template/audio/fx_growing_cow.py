import numpy as np, wave
sr=44100;D=37.4;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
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
m=rd('moo.wav')[int(3.9*sr):int(6.35*sr)];m=m/np.abs(m).max()
def moo(rate,g):i=np.arange(0,len(m)-1,rate);return np.interp(i,np.arange(len(m)),m)*g   # rate>1: smaller cow
def grow(d,f0,f1,g=.35):t=T(d);u=t/d;f=f0*(f1/f0)**u;return np.sin(2*np.pi*np.cumsum(f)/sr)*np.sin(np.pi*u)**.6*(1+.4*np.sin(2*np.pi*14*t))*g
add(.35,moo(1.9,.35))
for i,h in enumerate((3.45,6.05,10.0)):
    add(h-.14,whoosh(.26,.3));add(h,thud(.7));add(h,tok(120,.6));add(h+.06,grow(.5,260/(1.5**i),620/(1.5**i)));add(h+.12,moo((1.6,1.25,.95)[i],.4+.08*i));add(h+.45,thud(.5+.2*i,40-4*i,.5))
for k in (13.0,13.4,13.8):add(k-.1,whoosh(.2,.1));add(k,tok(150))
L=int(2.9*sr);u=np.linspace(0,1,L);add(14.1,np.diff(r.standard_normal(L+1))*(.04+.09*u)*(.6+.4*np.sin(2*np.pi*19*np.arange(L)/sr)))
for j in range(13):add(14.25+j*.2,step(.6))
b=rd('../vanim/boom.wav');b=b/np.abs(b).max();add(17,b,1.3);add(17.08,b,.7);add(17.4,grow(1,150,45,.5));add(18.2,thud(1.1,30,.9));add(19.2,moo(.62,.6))
for i in range(4):k=21.5+i*.46;add(k,whoosh(.3,.1));add(k+.2,tok(170*1.06**i));add(k+.42,step())
for i in range(4):k=24.2+i*.5;add(k,whoosh(.3,.1));add(k+.2,tok(210*1.06**i));add(k+.42,step())
add(24,whoosh(2.4,.05,30));add(27.7,grow(.35,300,430,.18))
add(31.3,whoosh(.85,.4,20))
g=moo(.5,1);add(32.2,g,1.0);add(32.22,moo(.38,1),.6);add(32.2,whoosh(2,.55,16));add(32.2,thud(1,32,1.2));add(32.5,grow(1.4,900,260,.13))
add(34.3,grow(.6,1100,300,.22));add(34.9,thud(1.2,42,.5));add(34.9,step(1))
for j in range(12):add(35.2+j*.13,bell(1500+(j%3)*220))
w=wave.open('fx.wav','wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(x)*30000).astype(np.int16).tobytes());w.close()
