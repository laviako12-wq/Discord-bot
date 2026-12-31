# live.py : livelier speech. Full size model, timbre of one voice + melody of another, energy that follows the sentence, and a small studio chain.
import os,re,subprocess,numpy as np,onnxruntime as ort
D=os.path.dirname(os.path.abspath(__file__))
from kokoro_onnx.tokenizer import Tokenizer
T=Tokenizer();o=ort.SessionOptions();o.intra_op_num_threads=2;S=ort.InferenceSession(D+'/kokoro-fp32.onnx',o,providers=['CPUExecutionProvider'])
VO={f[:-4]:np.fromfile(D+'/voices/'+f,np.float32).reshape(-1,256) for f in os.listdir(D+'/voices') if f.endswith('.bin')}
MEAN=np.mean([VO[k] for k in VO if k[1]=='m'],0)
def mix(d):return sum(VO[k]*w for k,w in d.items())/sum(d.values())
def raw(text,timbre,melody,push=1.0,speed=1.1):
    ids=T.tokenize(T.phonemize(text,lang='en-us'));i=min(len(ids),509);a=mix(timbre)[i].copy();b=mix(melody)[i];m=MEAN[i]
    a[128:]=m[128:]+push*(b[128:]-m[128:])
    return S.run(None,{'input_ids':np.array([[0,*ids,0]],np.int64),'style':a[None].astype(np.float32),'speed':np.array([speed],np.float32)})[0].reshape(-1)
def live(text,timbre,melody,push=1.2,base=1.12,pitch=1.03):
    n=len(text.split());sp,pt=base,pitch
    if text.rstrip().endswith('!'):sp*=1.03;pt*=1.03
    elif text.rstrip().endswith('?'):pt*=1.02
    elif n<=3:sp*=.94;pt*=.985
    a=raw(text,timbre,melody,push,sp/pt)
    return np.interp(np.arange(0,len(a),pt),np.arange(len(a)),a).astype(np.float32)
CHAIN="aresample=44100,highpass=f=75,equalizer=f=180:t=q:w=1:g=2,equalizer=f=420:t=q:w=1.2:g=-2.5,equalizer=f=3200:t=q:w=1:g=2.5,aexciter=amount=2.2:drive=6:freq=6500:ceil=15000,acompressor=threshold=0.09:ratio=3.5:attack=4:release=90:makeup=2,deesser=i=0.3,alimiter=limit=0.9:level=false"
def studio(x,sr=24000):
    p=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(sr),'-ac','1','-i','-','-af',CHAIN,'-f','f32le','-ar','44100','-ac','1','-'],input=x.astype(np.float32).tobytes(),capture_output=True);assert not p.returncode,p.stderr
    return np.frombuffer(p.stdout,np.float32)
def f0(x,sr=24000):
    R=[];w=960
    for i in range(0,len(x)-w*2,240):
        s=x[i:i+w*2]*np.hanning(w*2)
        if np.sqrt(np.mean(s*s))<.02:continue
        F=np.fft.rfft(s,4096);c=np.fft.irfft(np.abs(F)**2);lo,hi=sr//330,sr//75;k=lo+np.argmax(c[lo:hi])
        if c[k]/c[0]>.45:R.append(sr/k)
    q=12*np.log2(np.array(R));return round(2**(np.median(q)/12)),round(float(np.percentile(q,92)-np.percentile(q,8)),1)
