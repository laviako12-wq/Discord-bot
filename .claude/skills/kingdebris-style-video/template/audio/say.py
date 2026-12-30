# say.py voice speed out.wav "phrase one" "phrase two" ... : each phrase is spoken on its own, with silence between
import sys,re,wave,os,numpy as np,onnxruntime as ort
D=os.path.dirname(os.path.abspath(__file__))
from kokoro_onnx.tokenizer import Tokenizer
T=Tokenizer();S=ort.InferenceSession(D+'/kokoro-q8.onnx',providers=['CPUExecutionProvider'])
def say(text,voice,speed=1.0):
    ph=T.phonemize(text,lang='en-us');ids=T.tokenize(ph)
    v=np.fromfile(f'{D}/voices/{voice}.bin',np.float32).reshape(-1,1,256)[min(len(ids),509)]
    a=S.run(None,{'input_ids':np.array([[0,*ids,0]],np.int64),'style':v.astype(np.float32),'speed':np.array([speed],np.float32)})[0].reshape(-1)
    return a,ph
if __name__=='__main__':
    voice,speed,out,*P=sys.argv[1:];O=[]
    for p in P:
        a,ph=say(p,voice,float(speed));nz=np.where(np.abs(a)>.01)[0];a=a[max(0,nz[0]-600):nz[-1]+1500];O+=[a,np.zeros(int(24000*.45),np.float32)];print(round(len(a)/24000,2),p,'|',ph)
    x=np.concatenate(O);x=x/max(1e-6,np.abs(x).max())*.9
    w=wave.open(out,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(24000);w.writeframes((x*32767).astype(np.int16).tobytes());w.close()
