# london-bridge-arizona — serial "Yang Diremehkan, Ternyata…"

Komposisi: `LondonBridgeShort` (Remotion 4 + Three.js, 1080×1920, 30 fps, 1748 frame = 58.267 dtk).
Dibuat dari template Kentang v3 (`../template/`, lihat `../SETUP.md`).

- Dunia 3D: `src/videos/london-bridge-arizona/` (world/paint/build/cast/lights/grade/story/words/Bridge).
- Audio: `../audio/mix-v2.wav` — TIDAK ikut di repo ini; mux di VM setelah render.

## Cara render

1. Tab **Actions** > **Render LondonBridgeShort chunks** > **Run workflow** > mode `test`
   (30 frame pertama — validasi pipeline: npm ci + Chrome + LondonBridgeShort jalan).
2. Kalau test lolos, Run workflow > mode `full` (10 job paralel).
3. Download 10 artifact `london-bridge-arizona-p*.zip`, taruh di `out/london-bridge-arizona/frames-*/`,
   rakit mp4 bisu, lalu mux `../audio/mix-v2.wav` di VM:
   `ffmpeg -framerate 30 -i out/london-bridge-arizona/frames-%04d.jpg -i ../audio/mix-v2.wav -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest london-bridge-arizona-final.mp4`
   (lalu loudnorm -14 LUFS seperti Kentang v3 bila perlu).

## Rentang chunk (dihitung dari TOTAL=1748, bukan copy-paste Kentang)

| chunk | range |
|-------|-------|
| p01 | 0-174 |
| p02 | 175-349 |
| p03 | 350-524 |
| p04 | 525-699 |
| p05 | 700-874 |
| p06 | 875-1049 |
| p07 | 1050-1224 |
| p08 | 1225-1399 |
| p09 | 1400-1574 |
| p10 | 1575-1747 |
