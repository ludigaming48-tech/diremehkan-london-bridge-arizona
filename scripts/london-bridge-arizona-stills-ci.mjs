// §8 stills on CI (GitHub Actions, SwiftShader) — bundle once, renderStill per frame.
// Modelled on scripts/london-bridge-arizona-render-cpu.mjs (the proven Actions path:
// gl:"swangle" + --enable-unsafe-swiftshader, chrome via CHROME_EXECUTABLE env / glob).
// The local stills script (london-bridge-arizona-stills.mjs) is LOCAL ONLY (hardcoded
// Playwright chrome + gl angle) — never use it for this lane; stills + FULL go via Actions.
// Usage: node scripts/london-bridge-arizona-stills-ci.mjs <outDir> [frame,frame,...]
//   no frame list = default §8 gate set (34 frames: defect keys + new cuts + H1 percentiles).
//   scale 1.0, jpeg 88 — same pixels as the full render (stills ARE the mapping proof).
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";

const remTmp = process.env.REMOTION_TMP || "/tmp/remotion-tmp";
fs.mkdirSync(remTmp, { recursive: true });
process.env.TEMP = process.env.TMP = process.env.REMOTION_TMP = remTmp;

const outDir = path.resolve(process.argv[2] || "out/stills");
const frames = (process.argv[3] || "1612,1597,914,837,237,173,600,616,416,430,150,510,512,519,526,560,1070,1650,1695,1700,1740,1400,1464,64,1148,1260,386,87,437,874,1311,1660,825,831,20,470,730,820,1560,1596")
  .split(",").map(Number);
fs.mkdirSync(outDir, { recursive: true });

const browserExecutable = (() => {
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
// CPU render (SwiftShader) — same chromiumOptions as the proven render-cpu script.
const chromiumOptions = { gl: "swangle", flags: { "enable-unsafe-swiftshader": true } };

console.log(`Stills: ${frames.length} frames -> ${outDir}`);
console.log("Bundling...");
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts"), publicDir: path.resolve("public") });
const composition = await selectComposition({ serveUrl, id: "LondonBridgeShort", browserExecutable, chromiumOptions });
const onBrowserLog = (l) => { if (l.type === "error" || l.type === "warning") console.log(`[${l.type}]`, l.text.slice(0, 300)); };
for (const f of frames) {
  const t0 = Date.now();
  await renderStill({ composition, serveUrl, frame: f, output: path.join(outDir, `f${f}.jpg`), imageFormat: "jpeg", jpegQuality: 88, scale: 1.0,
    browserExecutable, chromiumOptions, timeoutInMilliseconds: 600000, onBrowserLog });
  console.log("still", f, ((Date.now() - t0) / 1000).toFixed(1) + "s");
}
console.log(`Stills done: ${frames.length} frames -> ${outDir}`);
