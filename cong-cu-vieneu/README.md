# Dựng lại các file VieNeu cho trình duyệt

Thư mục `public/giong-doc/vieneu/` chứa:

- `sea_g2p.wasm`: lõi Rust của sea-g2p 0.13.0 (Apache-2.0, github.com/pnnbao97/sea-g2p, commit 3c5acd8) biên dịch sang `wasm32-unknown-unknown`, bản C ABI có thêm 4 hàm nạp từ điển từ bộ nhớ (`sea-g2p-wasm.patch`).
- `sea_g2p_vi.gzbin`: từ điển phát âm của sea-g2p, bỏ phần tiếng Thái và Indonesia (`cat-tu-dien.py`), nén gzip.
- `giong.json`: 25 giọng có sẵn của VieNeu-TTS v3 Turbo (x-vector + mã giọng mẫu), lấy từ `vieneu/assets/voices_v3_turbo.json`.
- `mau/*.mp3`: mẫu nghe thử 5 giây của từng giọng, tạo bằng `doc-giong`.

Cách dựng `sea_g2p.wasm`:

```bash
git clone https://github.com/pnnbao97/sea-g2p && cd sea-g2p && git checkout 3c5acd8
patch -p1 < ../sea-g2p-wasm.patch     # bỏ memmap2, từ điển nằm trong bộ nhớ, thêm hàm cho JS
rustup target add wasm32-unknown-unknown
cargo build --release --target wasm32-unknown-unknown --no-default-features --features capi
cp target/wasm32-unknown-unknown/release/sea_g2p_rs.wasm public/giong-doc/vieneu/sea_g2p.wasm
python3 cat-tu-dien.py <site-packages>/sea_g2p/sea_g2p.bin public/giong-doc/vieneu/sea_g2p_vi.gzbin
```

Kiểm so khớp với bản Python: `node --experimental-transform-types kiem-vieneu/kiem-g2p.mts` (kết quả ở `kiem-vieneu/ket-qua-so-khop-g2p.md`).
