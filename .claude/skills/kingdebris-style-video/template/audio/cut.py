import wave,numpy as np,sys
f=wave.open(sys.argv[1]);x=np.frombuffer(f.readframes(f.getnframes()),np.int16)/32768
h=441;e=np.array([np.sqrt(np.mean(x[i:i+h]**2)) for i in range(0,len(x)-h,h)]);on=e>.004
R=[];st=None;last=0
for i,o in enumerate(on):
    if o:
        if st is None: st=i
        last=i
    elif st is not None and i-last>18:
        if last-st>5:R.append((st/100,last/100))
        st=None
if st is not None:R.append((st/100,last/100))
print(len(R));print(R)
