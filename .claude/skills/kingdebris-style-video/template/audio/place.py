# usage: place.py in.wav out.wav total t0 t1 ... ; cuts speech at real silences and places each phrase
import wave,numpy as np,sys,subprocess,ast
R=ast.literal_eval(subprocess.run(['python3',sys.path[0]+'/cut.py',sys.argv[1]],capture_output=True,text=True).stdout.splitlines()[1])
T=list(map(float,sys.argv[4:]));assert len(T)==len(R),(len(T),len(R))
f=wave.open(sys.argv[1]);x=np.frombuffer(f.readframes(f.getnframes()),np.int16)/32768;sr=44100
y=np.zeros(int(float(sys.argv[3])*sr));prev=0
for (a,b),t in zip(R,T):
    s=x[max(0,int((a-.05)*sr)):int((b+.1)*sr)].copy();n=441;s[:n]*=np.linspace(0,1,n);s[-n:]*=np.linspace(1,0,n)
    s*=min(6,.13/np.sqrt(np.mean(s**2)));t=max(t,prev+.05);i=int(t*sr);s=s[:len(y)-i];y[i:i+len(s)]+=s;prev=t+len(s)/sr
    print(round(t,2),round(prev,2),end=' | ')
f=wave.open(sys.argv[2],'wb');f.setnchannels(1);f.setsampwidth(2);f.setframerate(sr);f.writeframes((np.clip(y,-1,1)*32000).astype(np.int16).tobytes())
