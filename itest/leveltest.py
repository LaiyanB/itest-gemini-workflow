import sys, wave, subprocess, math
sys.path.insert(0, r'D:\AI\vb-cable\pylibs')
import numpy as np
import sounddevice as sd

text = "This is a level test for the speaking examination. Please listen carefully and repeat after me."
# Piper bryce -> raw 22050Hz
p = subprocess.run([r'D:\AI\ucampus-elc1\piper_win\piper\piper.exe','--model',r'D:\AI\ucampus-elc1\en_US-bryce-medium.onnx','--output-raw'],
                   input=text.encode(), capture_output=True)
raw = np.frombuffer(p.stdout, dtype=np.int16).astype(np.float64)/32768.0
print('piper samples', len(raw), 'sr 22050 dur', round(len(raw)/22050,2))
# resample 22050->16000 linear
n16 = int(len(raw)*48000/22050)
x = np.interp(np.linspace(0,len(raw)-1,n16), np.arange(len(raw)), raw)
# pad 0.7s silence head/tail
pad = np.zeros(int(0.7*48000))
x = np.concatenate([pad,x,pad])
peak = np.max(np.abs(x)); target = 10**(-2/20)
x = x * (target/peak)
print('src peak dB', round(20*math.log10(np.max(np.abs(x))),2))
with wave.open(r'D:\AI\vb-cable\tts-test-16k.wav','wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    w.writeframes((x*32767).astype(np.int16).tobytes())

devs = sd.query_devices()
out_dev = in_dev = None
for i,d in enumerate(devs):
    api = sd.query_hostapis(d['hostapi'])['name']
    if 'WASAPI' in api and 'CABLE Input' in d['name'] and d['max_output_channels']>0: out_dev=i
    if 'WASAPI' in api and 'CABLE Output' in d['name'] and d['max_input_channels']>0: in_dev=i
print('out_dev',out_dev,devs[out_dev]['name'],'in_dev',in_dev,devs[in_dev]['name'])
rec = sd.playrec(x.astype(np.float32), samplerate=48000, channels=1,
                 device=(in_dev,out_dev), dtype='float32', blocking=True)
r48 = rec[:,0].astype(np.float64)
r = r48[::3].copy()
pk = np.max(np.abs(r)); rms = np.sqrt(np.mean(r**2))
# voice segment rms: top 50% energy frames
frames = [np.sqrt(np.mean(r[i:i+1600]**2)) for i in range(0,len(r)-1600,1600)]
frames.sort(reverse=True); vrms = np.mean(frames[:max(1,len(frames)//2)])
print('recorded samples',len(r))
print('peak dBFS', round(20*math.log10(pk),2) if pk>0 else 'silent')
print('rms dBFS', round(20*math.log10(rms),2) if rms>0 else 'silent')
print('voice rms dBFS', round(20*math.log10(vrms),2) if vrms>0 else 'silent')
with wave.open(r'D:\AI\vb-cable\recorded-test-16k.wav','wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
    w.writeframes((np.clip(r,-1,1)*32767).astype(np.int16).tobytes())
