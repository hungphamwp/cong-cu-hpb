# Chép lại bằng whisper-cli rồi tính tỉ lệ chữ khớp (LCS theo từ, bỏ dấu câu, chuẩn hoá số bằng sea-g2p).
import json, subprocess, sys, re, os, unicodedata
from sea_g2p import Normalizer
n = Normalizer()
def chu(s): 
    s = unicodedata.normalize('NFC', n.normalize(s).lower())
    return re.findall(r'\w+', s)
def lcs(a, b):
    d = [[0]*(len(b)+1) for _ in range(len(a)+1)]
    for i in range(len(a)):
        for j in range(len(b)):
            d[i+1][j+1] = d[i][j]+1 if a[i]==b[j] else max(d[i][j+1], d[i+1][j])
    return d[-1][-1]
bang = json.load(open(sys.argv[1]))
tong = khop = 0
theo = {}
for m in bang:
    w16 = m['tep'].replace('.wav', '.16k.wav')
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',m['tep'],'-ar','16000','-ac','1',w16], check=True)
    ra = subprocess.run(['whisper-cli','-m',os.path.expanduser('~/websites/whisper-models/ggml-small.bin'),'-l','vi','-nt','-np','-f',w16], capture_output=True, text=True).stdout.strip()
    a, b = chu(m['cau']), chu(ra)
    k = lcs(a, b); tong += len(a); khop += k
    theo.setdefault(m['giong'], [0,0]); theo[m['giong']][0] += k; theo[m['giong']][1] += len(a)
    m['whisper'] = ra; m['khop'] = k / len(a)
    print(f"{m['giong']:<10} {100*k/len(a):5.1f}%  {ra}")
print('TỔNG', f'{100*khop/tong:.1f}%', {g: f'{100*v[0]/v[1]:.1f}%' for g, v in theo.items()})
json.dump(bang, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
