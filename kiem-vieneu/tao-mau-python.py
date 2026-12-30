# Sinh kết quả tham chiếu bằng bản Python (sea-g2p + vieneu_utils) để so với bản trình duyệt.
import json, sys
from sea_g2p import Normalizer, SEAPipeline
from vieneu_utils.phonemize_text import normalize_to_chunks_v3_with_gaps, phonemize_text_with_emotions
from vieneu_utils.core_utils import max_expected_frames
from tokenizers import Tokenizer
tok = Tokenizer.from_file(sys.argv[2])
cau = [l.strip() for l in open(sys.argv[1], encoding='utf-8') if l.strip()]
dai = [
  "\n".join(cau[:12]),
  " ".join(cau[12:40]),
  "Chương 1.\nMở đầu câu chuyện [cười] rất vui. Anh ấy [thở dài] rồi nói tiếp: không sao đâu.\nHết.",
]
n = Normalizer(); p = SEAPipeline()
ra = {"cau": [], "dai": []}
for c in cau:
    ra["cau"].append({"chu": c, "norm": n.normalize(c), "ph": p.run(c, punc_norm=True)})
for t in cau + dai:
    ch, g = normalize_to_chunks_v3_with_gaps(t, max_chars=256)
    phs = [phonemize_text_with_emotions(x) for x in ch]
    ra["dai"].append({"chu": t, "doan": ch, "ngat": g, "ph": phs, "ids": [tok.encode(x, add_special_tokens=False).ids for x in phs], "tran": [max_expected_frames(x) for x in phs]})
json.dump(ra, open(sys.argv[3], 'w'), ensure_ascii=False, indent=0)
print(len(ra["cau"]), len(ra["dai"]))
