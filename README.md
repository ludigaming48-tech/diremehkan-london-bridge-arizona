# london-bridge-arizona — serial "Yang Diremehkan, Ternyata…"

Komposisi: `LondonBridgeShort` (Remotion 4 + Three.js, 1080×1920, 30 fps, 1952 frame = 65.067 dtk).
Dibuat dari template Kentang v3 (`../template/`, lihat `../SETUP.md`).

- Dunia 3D: `src/videos/london-bridge-arizona/` (world/paint/build/cast/lights/grade/story/words/Bridge).
- Audio: `../audio/mix.wav` — TIDAK ikut di repo ini; mux di VM setelah render.

## Cara render

1. Tab **Actions** > **Render LondonBridgeShort chunks** > **Run workflow** > mode `test`
   (30 frame pertama — validasi pipeline: npm ci + Chrome + LondonBridgeShort jalan).
2. Kalau test lolos, Run workflow > mode `full` (10 job paralel).
3. Download 10 artifact `london-bridge-arizona-p*.zip`, taruh di `out/london-bridge-arizona/frames-*/`,
   rakit mp4 bisu, lalu mux `../audio/mix.wav` di VM:
   `ffmpeg -framerate 30 -i out/london-bridge-arizona/frames-%04d.jpg -i ../audio/mix.wav -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest london-bridge-arizona-final.mp4`
   (lalu loudnorm -14 LUFS seperti Kentang v3 bila perlu).

## Rentang chunk (dihitung dari TOTAL=1952, bukan copy-paste Kentang)

| chunk | range |
|-------|-------|
| p01 | 0-195 |
| p02 | 196-391 |
| p03 | 392-587 |
| p04 | 588-783 |
| p05 | 784-979 |
| p06 | 980-1175 |
| p07 | 1176-1371 |
| p08 | 1372-1567 |
| p09 | 1568-1763 |
| p10 | 1764-1951 |
