// Full render of LondonBridgeShort on Colab T4 (see london-bridge-arizona/colab/COLAB-RUN-BRIEF.md).
// Usage (Colab): CHROME_EXECUTABLE=/usr/bin/google-chrome-stable REMOTION_TMP=/content/remotion-tmp \
//   node scripts/london-bridge-arizona-render-gpu.mjs [/content/london-bridge-arizona-silent.mp4]
// Renders 1080x1920 @30fps, 1875 frames, silent H.264 mp4; the VM muxes audio/mix.wav afterwards.
import fs from "node:fs";
import path from "node:path";
if (process.env.REMOTION_TMP) { fs.mkdirSync(process.env.REMOTION_TMP, { recursive: true }); process.env.TEMP = process.env.TMP = process.env.REMOTION_TMP; }
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";

const out = process.argv[2] || "/content/london-bridge-arizona-silent.mp4";
const browserExecutable = process.env.CHROME_EXECUTABLE || "/usr/bin/google-chrome-stable";
// T4 Vulkan via ANGLE (colab-gpu-render skill): NO swiftshader/swangle anywhere in this file.
const chromiumOptions = {
  gl: "angle",
  flags: {
    "use-angle": "vulkan",
    "enable-features": "Vulkan",
    "disable-vulkan-surface": true,
    "enable-unsafe-webgpu": true,
    "ignore-gpu-blocklist": true,
  },
};
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts"), publicDir: path.resolve("public") });
const composition = await selectComposition({ serveUrl, id: "LondonBridgeShort", browserExecutable, chromiumOptions });
console.log("composition:", composition.id, composition.width + "x" + composition.height, composition.fps + "fps", composition.durationInFrames + " frames");
await renderMedia({
  composition, serveUrl, codec: "h264", outputLocation: out, crf: 18,
  imageFormat: "jpeg", jpegQuality: 88, scale: 1, concurrency: 1,
  browserExecutable, chromiumOptions, timeoutInMilliseconds: 600000,
  onProgress: ({ progress, renderedFrames, encodedFrames }) =>
    console.log(`progress ${(progress * 100).toFixed(1)}% rendered ${renderedFrames} encoded ${encodedFrames}`),
  onBrowserLog: (l) => { if (l.type === "error") console.log("[browser-error]", l.text.slice(0, 300)); },
});
console.log("DONE", out, fs.statSync(out).size, "bytes");
