# Tạo sea_g2p.bin chỉ giữ phần Việt/Anh (bỏ mục tiếng Thái, Indonesia), định dạng SEAP v1
import struct, sys, gzip
src, dst = sys.argv[1], sys.argv[2]
d = open(src,'rb').read()
v,sc,mc,cc,so,mp,cp = struct.unpack('<7I', d[4:32])
base = 48 if v >= 2 else 32
offs = struct.unpack_from(f'<{sc}I', d, so)
def s(i):
    a = base + offs[i]; b = d.index(b'\0', a); return d[a:b]
merged = [struct.unpack_from('<2I', d, mp+i*8) for i in range(mc)]
common = [struct.unpack_from('<3I', d, cp+i*12) for i in range(cc)]
used = {}
pool = bytearray(); newoffs = []
def nid(i):
    if i not in used:
        used[i] = len(newoffs); newoffs.append(len(pool)); pool.extend(s(i)+b'\0')
    return used[i]
m2 = [(nid(w), nid(p)) for w,p in merged]
c2 = [(nid(w), nid(a), nid(b)) for w,a,b in common]
n = len(newoffs)
pool_end = 32 + len(pool)
offs_pos = pool_end
merged_pos = offs_pos + 4*n
common_pos = merged_pos + 8*len(m2)
out = bytearray(b'SEAP') + struct.pack('<7I', 1, n, len(m2), len(c2), offs_pos, merged_pos, common_pos)
out += pool + struct.pack(f'<{n}I', *newoffs)
for w,p in m2: out += struct.pack('<2I', w, p)
for w,a,b in c2: out += struct.pack('<3I', w, a, b)
open(dst.replace('.gz',''),'wb').write(out)
with gzip.open(dst, 'wb', compresslevel=9) as f: f.write(out)
print('chuỗi', sc, '->', n, '; byte', len(d), '->', len(out))
