# Chạy engine ONNX Python với temperature 0 (tham lam, tất định) để so mã khung với bản JS.
import json, sys, numpy as np, time
from vieneu.v3turbo import V3TurboVieNeuTTS
from vieneu_utils.phonemize_text import phonemize_text_with_emotions
prec = sys.argv[1]; out = sys.argv[2]
tts = V3TurboVieNeuTTS(backend='onnx', precision=prec, babble_retries=0)
eng = tts.engine
cap = {}
orig = eng._decode_codes
def dc(c):
    cap['codes'] = np.asarray(c).tolist(); w = orig(c); cap['wav'] = w; return w
eng._decode_codes = dc
ra = []
for giong, cau in [("Trúc Ly", "Xin chào các bạn, hôm nay trời đẹp quá."), ("Thái Sơn", "Giá vàng hôm nay tăng 1,5%.")]:
    v = tts.get_preset_voice(giong)
    ph = phonemize_text_with_emotions(cau)
    t = time.time()
    w = eng.infer(phonemes=ph, speaker_emb=v['speaker_emb'], ref_codes=v['codes'], temperature=0.0)
    ra.append({"giong": giong, "ph": ph, "codes": cap['codes'], "wav_rms": float(np.sqrt((w**2).mean())), "wav_len": len(w), "wav_head": w[:2000:50].tolist(), "giay": time.time()-t})
    print(giong, len(cap['codes']), 'khung', len(w)/48000, 'giây âm', time.time()-t, 'giây xử lý')
json.dump(ra, open(out, 'w'))
