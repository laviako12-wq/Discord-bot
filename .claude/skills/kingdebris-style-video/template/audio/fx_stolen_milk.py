import numpy as np, wave
sr=44100;D=36.2;n=int(D*sr);x=np.zeros(n);r=np.random.default_rng(6)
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
# tiptoe: plucked notes on each sneaky step
for j,f in enumerate([196,233,220,262,247,294,277,311]):add(.25+j*.34,bell(f,.3,.3));add(.25+j*.34,step(.18))
for j in range(6):add(3.3+j*.08,drip(.25));add(3.33+j*.08,splash(.12,.25))
add(3.7,moo(1.7,.45))
for j,f in enumerate((784,988,1175,1568)):add(4.75+j*.07,bell(f,.4,.2))
for j in range(8):add(5.75+j*.14,drip())
# the stare: three hits closer and closer
for k,f in ((7.15,110),(7.87,104),(8.5,98)):add(k,stab((f,f*1.06,f*2.01),.65,.13));add(k,thud(.9,34,.6))
for i in range(9):k=10.2+i*.17;add(k-.05,whoosh(.12,.07));add(k,tok(165*1.05**i,.75))
for k in (11.9,12.07,12.25):add(k,tok(420,.3))
for i,k in enumerate((14.15,14.75,15.35)):add(k,grow(.32,180*1.3**i,420*1.3**i,.3));add(k+.05,moo(1.5-.12*i,.42));add(k+.3,thud(.5))
add(16.15,whoosh(.35,.15));add(16.5,step(.6))
# chase
for j in range(24):add(17.75+j*.178,step(.55))
for k in range(9):
    for j in (0,.07,.2,.26):add(17.8+k*.49+j,step(.75))
add(18.6,moo(1.3,.4));add(20.3,moo(1.45,.4))
for i in range(33):                      # fast little chase riff
    t0=17.7+i*.13;t=T(.11);f=[196,233,262,233,294,262,233,196][i%8]*(1 if i<16 else 1.122);add(t0,np.sign(np.sin(2*np.pi*f*t))*np.exp(-t*18)*.11)
    if i%2==0:t=T(.12);add(t0,np.sin(2*np.pi*np.cumsum(50+100*np.exp(-t*30))/sr)*np.exp(-t*18)*.45)
for i,k in enumerate((22.5,23.1,23.7)):
    add(k-.15,whoosh(.22,.14));add(k,tok(230-25*i,.9));add(k,splash(.35,.6));add(k+.2,thud(.45))
for j,k in enumerate((24.6,25.3,26)):add(k,bell(1900,.05,.04))
add(26.8,stab((92,98),1.1,.12));add(26.85,moo(1.05,.55))
for j,f in enumerate((523,659)):add(28.4+j*.1,bell(f,.4,.16))
add(30.55,whoosh(.4,.15))
L=int(2.3*sr);u=np.arange(L)/sr;y=nz(L,9)*(.10+.03*np.sin(2*np.pi*7*u))*np.minimum(1,u/.15)*np.minimum(1,(2.3-u)/.3);add(30.75,y,1.3)
for j in range(13):add(30.9+j*.16,drip(.16+.1*r.random()))
add(33,splash(.45,.9));add(33.25,bell(330,.5,.15))
add(33.55,moo(1.55,.25));add(35.35,moo(1.75,.35))
w=wave.open('fx.wav','wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.tanh(x)*30000).astype(np.int16).tobytes());w.close()
