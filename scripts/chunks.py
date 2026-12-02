#!/usr/bin/env python3
"""Hitung 10 rentang chunk render dari TOTAL di story.ts — JANGAN copy-paste 1875 frame Kentang.

GOTCHA (c): tiap video beda durasi; rentang di .github/workflows/render-<slug>.yml
WAJIB dihitung dari TOTAL video itu sendiri (new-video.sh memanggil script ini
saat membuat repo video baru).

Usage: python3 scripts/chunks.py [path/story.ts] [n_chunks=10]
Output: satu baris per chunk: p01 0-187
"""
import math, re, sys

path = sys.argv[1] if len(sys.argv) > 1 else "src/videos/london-bridge-arizona/story.ts"
n = int(sys.argv[2]) if len(sys.argv) > 2 else 10
src = open(path, encoding="utf-8").read()
m = re.search(r"export const TOTAL = (\d+)", src)
assert m, f"TOTAL tidak ditemukan di {path}"
total = int(m.group(1))
size = math.ceil(total / n)
for i in range(n):
    a = i * size
    b = min(total, (i + 1) * size) - 1
    if a >= total:
        break
    print(f"p{i + 1:02d} {a}-{b}")
print(f"# TOTAL={total} frames, {n} chunks, chunk_size={size}", file=sys.stderr)
