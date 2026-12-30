# Nhân bản giọng bằng bản Python (có và không khử nhiễu) để so với bản JS.
import json, sys, numpy as np, soundfile as sf
from vieneu.v3turbo import V3TurboVieNeuTTS
tts = V3TurboVieNeuTTS(backend='onnx')
ra = {}
for kn in (False, True):
    emb, codes = tts.engine.prepare_reference(V3TurboVieNeuTTS._preclean_reference_audio(sys.argv[1]), denoise=kn)
    ra['kn' if kn else 'tho'] = {'emb': np.asarray(emb).tolist(), 'codes': np.asarray(codes).tolist()}
    print('khử nhiễu' if kn else 'thô', len(codes), 'khung')
w, sr = sf.read(sys.argv[1], dtype='float32')
import librosa
t, _ = librosa.effects.trim(w, top_db=30)
ra['cat'] = [len(w), len(t)]
json.dump(ra, open(sys.argv[2], 'w'))
