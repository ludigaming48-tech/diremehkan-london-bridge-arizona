// Render LondonBridgeShort frames to disk on CPU (SwiftShader) — adapted from the
// proven scripts/render-frames-fast.mjs in ludigaming48-tech/perbedaan-saham-vs-kripto
// (FOMO lane: Actions 13/13 v2 + 9/9 v3). GitHub runners have NO GPU, so the
// Colab T4 script (london-bridge-arizona-render-gpu.mjs, ANGLE/Vulkan) cannot run here;
// this uses gl:"swangle" + --enable-unsafe-swiftshader instead.
// Usage: node scripts/london-bridge-arizona-render-cpu.mjs <compId> <outDir> <frameRange> [inputPropsJson]
//   frameRange like "0-187". CHROME_EXECUTABLE env must point at chrome-headless-shell
//   (the workflow locates it via `npx remotion browser ensure`).
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderFrames, selectComposition } from "@remotion/renderer";

const remTmp = process.env.REMOTION_TMP || "/tmp/remotion-tmp";
fs.mkdirSync(remTmp, { recursive: true });
process.env.TEMP = process.env.TMP = process.env.REMOTION_TMP = remTmp;

const compId = process.argv[2] || "LondonBridgeShort";
const outDir = path.resolve(process.argv[3] || "out/demo/frames");
const frameRange = process.argv[4] ? process.argv[4].split("-").map(Number) : undefined;
const inputProps = process.argv[5] ? JSON.parse(process.argv[5]) : {};
fs.mkdirSync(outDir, { recursive: true });

const browserExecutable = (() => {
	// GOTCHA (b): chrome-headless-shell WAJIB dicari via glob, bukan path hardcode.
	// Path hardcode (mis. chromium-1255) adalah penyebab test run pertama gagal:
	// nomor build Chromium berubah tiap `remotion browser ensure`.
	// Urutan: env CHROME_EXECUTABLE (dipakai workflow Actions) -> glob lokal.
	if (process.env.CHROME_EXECUTABLE) return process.env.CHROME_EXECUTABLE;
	const cands = [
		...fs.globSync("node_modules/.remotion/chrome-headless-shell/**/chrome-headless-shell"),
		...fs.globSync(`${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell`),
		...fs.globSync(`${process.env.HOME}/.cache/ms-playwright/chromium-*/chrome-linux64/chrome`),
	];
	const hit = cands.find((p) => { try { fs.accessSync(p, fs.constants.X_OK); return true; } catch { return false; } });
	if (hit) { console.log(`chrome-headless-shell (glob): ${hit}`); return hit; }
	console.error("chrome-headless-shell TIDAK ditemukan: jalankan `npx remotion browser ensure` atau set CHROME_EXECUTABLE");
	process.exit(1);
})();
// CPU render (SwiftShader) — same chromiumOptions as the proven FOMO script.
const chromiumOptions = { gl: "swangle", flags: { "enable-unsafe-swiftshader": true } };

console.log(`inputProps: ${JSON.stringify(inputProps)}`);
console.log("Bundling...");
const serveUrl = await bundle({
  entryPoint: path.resolve("src/index.ts"),
  publicDir: path.resolve("public"),
});

console.log(`Selecting composition ${compId}...`);
const composition = await selectComposition({
  serveUrl,
  id: compId,
  browserExecutable,
  chromiumOptions,
  inputProps,
});

const t0 = Date.now();
console.log(`Rendering frames ${compId} ${frameRange ? frameRange[0] + ".." + frameRange[1] : "all"} -> ${outDir} ...`);
await renderFrames({
  composition,
  serveUrl,
  outputDir: outDir,
  imageFormat: "jpeg",
  jpegQuality: 85,
  concurrency: 1,
  frameRange,
  browserExecutable,
  chromiumOptions,
  inputProps,
  timeoutInMilliseconds: 600000,
  onProgress: ({ renderedFrames, progress }) => {
    if (renderedFrames % 10 === 0 || progress === 1) {
      const el = ((Date.now() - t0) / 1000).toFixed(0);
      console.log(`Progress: ${(progress * 100).toFixed(1)}% (rendered ${renderedFrames}/${composition.durationInFrames}, ${el}s elapsed)`);
    }
  },
});
console.log(`Frames done in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${outDir}`);
