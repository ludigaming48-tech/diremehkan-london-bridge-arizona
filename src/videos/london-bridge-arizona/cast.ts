// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so soldiers marching in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, townsfolk, KID, FARMER, ENGINEER, MCCULLOCH,
  fxBurst, fxCreak, fxRing, fxShadow, fxContact, fxPuff, fxStone, fxTruck, fxSection, fxCoin, fxCheck, fxRoute, fxBeam, fxPlank,
  Outfit, Expr, FrontOpts, SideOpts,
} from "./toon";
import {
  FPS, D0, SHOTS,
  V3, BridgeState, clamp01,
} from "./story";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
export const SU_SWING = 2.3 / 1830; // swing canvas: rope of 1830 units = 2.3 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
/** world roots that hold actors (to find the scene's sun when world.ts does not pass it) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows (dims to the bright floor only), casts its silhouette
 *  when world.ts says so (golden). Drawn after the contact blobs (renderOrder 1). */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    // rim width is in output pixels: tell the card shader the render height (1920 = 1080 x 1920 frame)
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      // no mipmaps: at grazing views the mip chain averages the blob with its white surround and it fades out
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => townsfolk(v));
/** head-shape seed: 7 shapes, so marching soldiers in step still share canvases */
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.66, 0.53, -0.53).normalize(); // el ~32 deg, matches LIGHTS day el (long shadows, photo-like)
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" | "night" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
/** the sun of the world that is calling: the attached root whose sun target sits on this camera's view axis */
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
/** canvas angle the sun comes FROM on an upright card facing the camera, in 45-degree steps (small texture cache) */
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

/** front / side view and mirroring for someone at (x, z) walking along (dx, dz); fs = foreshortening of the walk */
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// ---------------- life: blinks and reaction timing ----------------
/** reference expression and action changes land 0-3 f before the word onset */
const LEAD = 2 / FPS;
/** eyelid 0 open .. 1 shut. Reference: gaps 0.5-2.3 s, 4-frame blink half / shut / shut / half, plus a blink across
 *  every expression swap (the shut frames hide the swap) */
const LID = [0.5, 1, 1, 0.5];
const SWAPS: Record<number, number[]> = {};
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13)); // next blink 0.5-2.3 s later
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

type Who = { i: number; o: Outfit; okey: string };
/** one character drawing in the 600 x 1000 design space, sized by distance, lit from the scene's sun */
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)),
    size: [w, h, k],
  };
};

/** ground shadow under a standing / sitting card (review rounds 2-4), multiply, blue-violet: a TIGHT contact pool right under
 *  the feet (~.5 on screen at the core) so nobody floats, plus by day (cards cast no real shadow) a lighter soft tail
 *  stretched AWAY from the sun, length ~1.6 m / tan(sun elevation), capped. Golden: world.ts casts real card shadows. */
const CONTACT: Record<"day" | "golden" | "night", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33], night: [0.12, 0.13, 0.25] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h; // feet at v = .2 of the card
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
      w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.62 * sc, h: 0.48 * sc, flat: true, rot }); // was 0.52 x 0.40: contact pool too small to ground the feet (bridge element-100)
};

// ---------------- crowd by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };

/** a standing character helper: front view, timed expression + optional acting (wave / hammer prop / tilt) */
const stand = (cam: CamInfo, t: number, out: Stage, who: Who, x: number, z: number, expr: Expr, scale = 1, y = D0, extra: Partial<FrontOpts> = {}) => {
  out.places.push(person(cam, who, x, y, z, { side: false, mirror: false },
    { mode: "stand", expr, blink: lidAt(t, who.i), ...extra }, {}, scale));
  blob(out, x, y, z, scale);
};

/** side-view character: push (handshake / pointing / shoving — pose 0..1 leans in + reaches to `hand`,
 *  in design units, x toward the facing direction) or stand. mirror=true faces screen-left.
 *  NOTE: side "swing" is SEATED (the swing kid) — never use it for a standing worker; hammering uses
 *  the front hammer prop instead. */
const sidePose = (cam: CamInfo, t: number, out: Stage, who: Who, x: number, z: number, expr: Expr,
  mode: "push" | "stand", pose = 0, mirror = false, hand?: [number, number], scale = 1, y = D0) => {
  out.places.push(person(cam, who, x, y, z, { side: true, mirror },
    {}, { mode, expr, pose, blink: lidAt(t, who.i), hand }, scale));
  blob(out, x, y, z, scale);
};

/** front hammer-prop strike 0..1 oscillating at 1.5 Hz (quantized to 12 steps/frame-budget).
 *  KIT LIMIT (recorded): no standing hammer animation exists — this prop + oscillation is the approximation. */
const hammer = (t: number) => q(0.5 - 0.5 * Math.cos(2 * Math.PI * 1.5 * t), 12);

/** cheering crowd on the bridge deck (shot 9): townsfolk + a kid, waving on "dibuka kembali" */
const CHEER_T = 53.22; // "dibuka" starts 53.22 s (words-v2)
const deckCrowd = (cam: CamInfo, t: number, out: Stage) => {
  const on = t >= CHEER_T - LEAD;
  for (let i = 0; i < 14; i++) { // v4: 14 (was 10) — z -24+i*3.8, x capped ±2.48 (deck is 5 m wide)
    const x = (i % 2 ? 1 : -1) * Math.min(2.48, 0.8 + (i >> 1) * 0.35), z = -24 + i * 3.8;
    const kid = i === 4; // jumping kid at (-1.5, -8.8) — S9b aims at him
    const who: Who = { i: 200 + i, o: kid ? KID : FOLK[i % 6], okey: kid ? "kid" : `f${i % 6}` };
    const expr: Expr = on ? (i % 3 ? "laugh" : "grin") : "smile";
    const hop = kid && on ? Math.max(0, Math.sin(t * 7 + i)) * 0.18 : 0;
    const fo: FrontOpts = { mode: "stand", expr, wave: !on || i % 3 !== 2 ? undefined : q(Math.sin(t * 9 + i * 1.3), 30), blink: lidAt(t, 200 + i) };
    out.places.push(person(cam, who, x, D0 + hop, z, { side: false, mirror: false }, fo, {}, kid ? 0.72 : 1));
    blob(out, x, D0, z, kid ? 0.72 : 1, hop > 0 ? 0.6 : 1);
  }
};

/** everything with a face in shot `id` at time t — London Bridge di Arizona (10 scenes).
 *  Times below are VO seconds from audio/words-v2.json (161 kata, 58.26 dtk). */
export const stage = (id: number, t: number, b: BridgeState, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  LNAME = s.light;
  findSun(cam, SUN);
  const ENG: Who = { i: 1, o: ENGINEER, okey: "eng" };
  const MAC: Who = { i: 2, o: MCCULLOCH, okey: "mac" };
  const WORK: Who = { i: 3, o: FARMER, okey: "work" };
  if (id === 1) { // HOOK: senja di Thames — DUA pria MENUNJUK jembatan (v4: keduanya terlihat + beraksi)
    stand(cam, t, out, ENG, -1.6, 38, "neutral", 1, D0, { wave: 1, headTilt: 6, facing: 1 });
    stand(cam, t, out, { i: 4, o: FOLK[1], okey: "f1" }, 0.5, 38.5, "smile", 1, D0, { wave: 1, headTilt: 6 });
  } else if (id === 2) { // 1831: insinyur di atas dek mengangkat batu granit ("dibangun tahun 1831")
    const lift = t >= 10.65; // "dibangun" (words-v2)
    // v4-§8: ENG MENGANGKAT — wave:1 (lengan kanan terangkat ke batu) saat lift; v4 lengan turun (D5)
    stand(cam, t, out, ENG, 0, 0, lift ? "grin" : "neutral", 1, D0, lift ? { wave: 1 } : {});
    if (lift) out.fx.push({ key: "stone-lift", cw: 300, ch: 300, draw: (p) => fxStone(p, "1831"), x: 0, y: D0 + 2.15, z: 0, w: 0.5, h: 0.5 }); // v4-§8r2: batu 0,42→0,5 (lebih terbaca; tetap di atas kepala)
    stand(cam, t, out, WORK, -1.2, -1.5, "neutral", 1, D0, { prop: ["hammer", hammer(t)] }); // v4-§8r2: pekerja MEMALU batu (di samping ENG, utuh di frame S2b)
    stand(cam, t, out, { i: 6, o: FOLK[0], okey: "f0" }, 2.2, -2.5, "smile");
  } else if (id === 3) { // TENGGELAM: insinyur ukur di tepi, warga khawatir; retak berdenyut di pilar ("tenggelam… tidak kuat")
    const alarm = t >= 16.49; // "tenggelam" — insinyur mengangkat tangan (alarm)
    // v4-§8 S3c (t≥17,53): ENG MENGUKUR retak — sidePose push ke pilar (mirror=true = menghadap
    // screen-left = arah pilar dari kamera S3c; pose 0,6, tangan [560,850] masuk frame di 3,2 m)
    if (t >= 17.53) sidePose(cam, t, out, ENG, 2, 34, "pained", "push", 0.6, true, [520, 550]); // v4-§8r2: tangan horizontal setinggi dada ke arah pilar (bukan [560,850] ke bawah → sudut frame)
    else stand(cam, t, out, ENG, 2, 34, t >= 17.54 ? "pained" : "nervous", 1, D0, alarm ? { wave: 1 } : {});
    stand(cam, t, out, { i: 10, o: FOLK[0], okey: "f0" }, -3.7, 33.5, "stern");
    stand(cam, t, out, { i: 11, o: FOLK[2], okey: "f2" }, -1.1, 34.5, "nervous");
    stand(cam, t, out, { i: 12, o: FOLK[5], okey: "f5" }, 4.4, 33.8, "nervous");
    // v4: +3 warga khawatir di latar depan S3a (kiri-tengah frame)
    // v4-§8 D7: wanita pink (−2,5, 36) TERPOTONG tepi kanan S3b (f510) → pindah (−3,2, 35,2), ke tengah frame
    stand(cam, t, out, { i: 19, o: FOLK[1], okey: "f1" }, -3.2, 35.2, "nervous");
    stand(cam, t, out, { i: 20, o: FOLK[3], okey: "f3" }, -4.5, 37, "nervous");
    stand(cam, t, out, { i: 21, o: FOLK[4], okey: "f4" }, -0.5, 37.5, "stern");
    if (t >= 16.49) creakFx(t, [[-2.95, D0 - 2.5, 18], [2.4, D0 - 2.5, -18], [0, D0 - 3.5, 0]] as V3[], out, 0.9); // v4-§8r2: retak 1 pindah ke muka BARAT pier (di (-2,4,18) ia DI DALAM pier = tak terlihat dari mana pun)
  } else if (id === 4) { // DIJUAL: papan DIJUAL di alun-alun -> CUT: McCulloch di gurun ("April 1968… membelinya")
    if (t < 21.66) { // CUT pada "April" (McCulloch muncul)
      const point = t >= 20.10; // warga menunjuk papan + koin pada "dijual"
      stand(cam, t, out, { i: 13, o: FOLK[1], okey: "f1" }, 2.2, 41.5, "neutral", 1, D0, point ? { wave: 1 } : {});
      stand(cam, t, out, { i: 14, o: FOLK[4], okey: "f4" }, 7.4, 41.5, "nervous", 1, D0, point ? { wave: 1 } : {});
      if (t >= 20.10) out.fx.push({ key: "coin", cw: 300, ch: 300, draw: fxCoin, x: 5, y: D0 + 2.6, z: 40, w: 0.3, h: 0.3 });
    } else {
      // v4: McCulloch MENUNJUK ke barat (ke London) — side push, pose naik 21.66→22.16
      const pose = q(clamp01((t - 21.66) / 0.5) * 0.85, 30);
      sidePose(cam, t, out, MAC, 172, 70, t >= 24.72 ? "grin" : "neutral", "push", pose, false, [560, 800]);
    }
  } else if (id === 5) { // TARUHAN: McCulloch mempertaruhkan seluruh kota gurun barunya (spark pada "mempertaruhkan")
    // v4: JABAT TANGAN — McCulloch + pejabat, side push berhadapan (pose naik 5.78→6.3, lalu goyang jabat)
    const u = clamp01((t - 5.78) / 0.52);
    const shake = t >= 6.3 ? 0.06 * Math.sin((t - 6.3) * 10) : 0;
    const pose = q(Math.max(0, Math.min(1, u + shake)), 30);
    const hexpr: Expr = t >= 6.3 ? "grin" : "neutral";
    sidePose(cam, t, out, MAC, 170.8, 70, hexpr, "push", pose, true, [560, 850]);
    sidePose(cam, t, out, { i: 18, o: FOLK[4], okey: "f4" }, 171.7, 70, hexpr, "push", pose, false, [560, 850]);
    if (t >= 5.78 && t < 6.58) { // spark di atas kepala pada "mempertaruhkan" (v1: "rencana gila")
      const su = q((t - 5.78) / 0.8, 30);
      out.fx.push({ key: `spark${su}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, su), x: 171, y: D0 + 2.5, z: 70, w: 0.8, h: 0.8 });
    }
    // v4-§8: cek $2.460.000 DI ATAS kepala (muncul setelah spark selesai, t≥6,6) — D3: cek v4
    // di (171,2, D0+1,35) menutupi kedua pria + tangan (tangan di ~D0+0,9, terhalang peti);
    // di atas kepala (2,33–2,78 m) tangan + kedua wajah bebas; kartu deal mengambang = bahasa
    // visual film (koin S4a melayang di D0+2,6, spark di D0+2,5)
    if (t >= 6.6) out.fx.push({ key: "check", cw: 500, ch: 300, draw: fxCheck, x: 171.2, y: D0 + 2.55, z: 69.2, w: 0.75, h: 0.45 });
    out.fx.push({ key: "route", cw: 700, ch: 520, draw: fxRoute, x: 185, y: D0 + 2.4, z: 75, w: 5.0, h: 3.71 });
    const skept = t >= 8.8; // skeptis tertawa pada "kota gurun"
    stand(cam, t, out, { i: 15, o: FOLK[2], okey: "f2" }, 168.6, 68.5, skept ? "laugh" : "smile");
    stand(cam, t, out, { i: 16, o: FOLK[4], okey: "f4" }, 174.2, 68.8, skept ? "laugh" : "smile");
    if (t < 5.77) { // v4-§8 D6: kru construction-yard — HANYA S5a (S5b = close-up jabat tangan)
      stand(cam, t, out, WORK, 166, 63, "neutral", 1, D0, { prop: ["hammer", hammer(t)] }); // memalu di tumpukan papan
      stand(cam, t, out, { i: 23, o: FOLK[0], okey: "f0" }, 172, 65, "grin", 1, D0, { wave: 1 }); // bawa papan di bahu
      out.fx.push({ key: "plank-carry", cw: 320, ch: 110, draw: fxPlank, x: 172, y: D0 + 1.85, z: 65, w: 1.3, h: 0.45 });
    }
  } else if (id === 6) { // PERJALANAN: truk melintasi gurun + pekerja memberi nomor pada batu
    const tx = 168 + Math.min(24, (t - 27.43) * 2.4); // truk berjalan +x pelan sepanjang shot
    out.fx.push({ key: "truck", cw: 600, ch: 300, draw: fxTruck, x: tx, y: D0 + 0.55, z: 60, w: 3.6, h: 1.8 });
    // v4: balok granit "FRAGILE" di atas bak truk (ikut truk; z +0.15 supaya tidak z-fight dgn kartu truk)
    out.fx.push({ key: "stone-fragile", cw: 300, ch: 300, draw: (p) => fxStone(p, "FRAGILE"), x: tx + 0.8, y: D0 + 1.35, z: 60.15, w: 0.5, h: 0.5 });
    stand(cam, t, out, WORK, 180, 61.5, "neutral", 1, D0, { prop: t >= 27.89 ? ["hammer", hammer(t)] : null }); // v4: MEMALU batu 247 (mulai saat batunya muncul, bersamaan CUT S6b)
    stand(cam, t, out, { i: 17, o: FOLK[0], okey: "f0" }, 177.5, 58.5, "smile");
    if (t >= 27.89) out.fx.push({ key: "stone-num", cw: 300, ch: 300, draw: (p) => fxStone(p, "247"), x: 180, y: D0 + 0.28, z: 60, w: 0.5, h: 0.5 });
    if (t >= 28.63) out.fx.push({ key: "stone-num2", cw: 300, ch: 300, draw: (p) => fxStone(p, "248"), x: 182.5, y: D0 + 0.28, z: 62, w: 0.5, h: 0.5 });
  } else if (id === 7) { // PIVOT/KOREKSI: diagram potongan GRANIT vs BETON BARU -> pekerja menempel batu ke rangka beton
    if (t < 48.79) { // CUT pada "ditempel"
      // diagram potongan besar, dibillboard di depan jembatan — v4: kartu dikecilkan (3.4→3.1 m) + kamera
      // mundur (S7a), supaya label tidak mepet tepi frame
      out.fx.push({ key: "section", cw: 700, ch: 520, draw: fxSection, x: 0, y: D0 + 2.2, z: 6, w: 3.1, h: 2.30 });
    } else {
      // v4-§8 [11]: pekerja MENEMPEL batu — lengan terangkat (wave:1) ke kartu batu di atasnya
      stand(cam, t, out, WORK, 1, 4, "neutral", 1, D0, { wave: 1 });
      out.fx.push({ key: "stone-place", cw: 300, ch: 300, draw: (p) => fxStone(p, "247"), x: 1, y: D0 + 1.9, z: 4, w: 0.45, h: 0.45 });
      stand(cam, t, out, ENG, -2, 5, "smile");
      // v4: pekerja ke-3 mengangkat batu "248" (di atas kepala, seperti lift 1831)
      stand(cam, t, out, { i: 22, o: FOLK[0], okey: "f0" }, 2.5, 5, "grin", 1, D0, { wave: 1 });
      out.fx.push({ key: "stone-lift2", cw: 300, ch: 300, draw: (p) => fxStone(p, "248"), x: 2.5, y: D0 + 2.15, z: 5, w: 0.45, h: 0.45 });
    }
  } else if (id === 8) { // TANAH KERING + KANAL: jembatan di atas tanah kering, pekerja menggali -> air mengalir
    if (t < 38.26) { // CUT pada "dialiri"
      // v4: penggali 1 MEMALU, penggali 2 MENDORONG sekop (side push ke arah parit), penggali 3 khawatir
      stand(cam, t, out, { i: 30, o: FARMER, okey: "work" }, 16, 6, "neutral", 1, D0, { prop: ["hammer", hammer(t)] });
      sidePose(cam, t, out, { i: 31, o: FOLK[1], okey: "f1" }, 19.2, 8.5, "neutral", "push", 0.6, true, [560, 920]);
      stand(cam, t, out, { i: 32, o: FOLK[2], okey: "f2" }, 22.4, 11, "nervous");
      if (t >= 37.07) { // debu galian pada "kanal digali"
        const u = q((t - 37.07) / 0.62, 30);
        out.fx.push({ key: `dig${u}`, cw: 300, ch: 300, draw: (p) => fxPuff(p, u), x: 20, y: D0 + 0.4, z: 8, w: 1.2, h: 1.2 });
      }
    } else {
      // air mengalir di bawah jembatan: cincin air di permukaan kanal — v4: posisi v3 DIPERTAHANKAN
      // (rencana pindah ke (0,22)/(-2,26)/(2,30) dihitung di luar frame S8b; posisi v3 terpusat di frame)
      const u = q(((t - 38.26) / 1.0) % 1, 30);
      for (const [x, z] of [[-2, -8], [2, 4], [0, 14]] as const)
        out.fx.push({ key: `ring${u}`, cw: 600, ch: 600, draw: (p) => fxRing(p, u), x, y: 0.03, z, w: 3.0, h: 3.0, flat: true });
    }
  } else if (id === 9) { // 1971: dibuka kembali — kerumunan di atas dek + McCulloch & insinyur
    deckCrowd(cam, t, out);
    // v4-§8 [14]: MAC + ENG MELAMBAI saat sorak (t≥CHEER_T) — v4 hanya tertawa diam
    const cheer = t >= CHEER_T ? { wave: 1, headTilt: 6 } : {};
    stand(cam, t, out, MAC, -2, 6, "laugh", 1, D0, cheer);
    stand(cam, t, out, ENG, 2, -4, "laugh", 1, D0, cheer);
  } else if (id === 10) { // TWIST v4-§8: DUA insinyur MENGANGKAT balok granit DI ATAS JEMBATAN
    // (§8-3 — v4 dua pria di gurun + papan ARIZONA tidak memenuhi twist; kamera S10a kini di dek)
    // ENG (kiri, menghadap kanan) + MAC (kanan, menghadap kiri) push ke balok di antara mereka;
    // balok naik 0→0,08 m selama S10a (lift); balok di z=−0,15 (di belakang pria, tangan di depannya)
    const liftU = clamp01((t - 54.5) / 1.5);
    sidePose(cam, t, out, ENG, -1.3, 0, "grin", "push", 0.6, false);
    sidePose(cam, t, out, MAC, 1.3, 0, "grin", "push", 0.6, true);
    out.fx.push({ key: `beam${q(liftU, 30)}`, cw: 780, ch: 200, draw: (p) => fxBeam(p), x: 0, y: D0 + 1.15 + 0.08 * liftU, z: -0.15, w: 2.6, h: 0.5 });
    // 4 warga di dek (terbaca di wide senja S10b; di S10a: (1,5, 4) TERPOTONG tepi kanan —
    // setengah-lebar frame di 7 m hanya 1,55 m — dipindah ke (1,5, −2), utuh di kedua shot)
    stand(cam, t, out, { i: 40, o: FOLK[0], okey: "f0" }, 1.5, -12, "smile");
    stand(cam, t, out, { i: 41, o: FOLK[2], okey: "f2" }, -1.5, -4, "smile");
    stand(cam, t, out, { i: 42, o: FOLK[3], okey: "f3" }, 1.5, -2, "laugh");
    stand(cam, t, out, { i: 43, o: FOLK[5], okey: "f5" }, -1.5, 12, "smile");
  }
  return out;
};

// ---------------- one-off effects ----------------
/** three jittering strain ticks at the sinking piers (shot 3) */
export const creakFx = (t: number, pts: V3[], out: Stage, size = 0.8) =>
  pts.forEach(([x, y, z], i) => {
    const u = q((t * 1.3 + i * 0.37) % 1, 30);
    out.fx.push({ key: `creak${u}`, cw: 300, ch: 300, draw: (p) => fxCreak(p, u), x, y, z, w: size, h: size, rot: i * 0.6 - 0.6 });
  });
export { FPS };
