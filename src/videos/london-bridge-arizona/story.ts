// Timeline of the potato short (Kentang Parmentier): shots timed to audio/words.json (151 words, 62.48 s),
// camera grammar from the bridge template: continuous slow push-ins; symmetric ease-in-out glides ~23 f;
// big reframes are cuts; impacts are 7-frame kicks that flip sign every frame; no hand-held float.
// Year shown on screen: 1780 (STUDY-KENTANG.md §6 — the original shows 1708, a render bug; we show 1780).
// Places (bridge world coords, ground y = D0 = 6): town square around [0, D0, 44] (cobble quay + house fronts),
// potato field east of town centred [180, D0, 70], gate + PARIS sign at [150, D0, 48].
export const FPS = 30;
export const TOTAL = 1875; // ceil(62.484 * 30)
export const D0 = 6.0; // ground height (m)
export const HALF = 27;
export const FILES = [-1.65, -0.55, 0.55, 1.65];
export const ROW_GAP = 1.3;
export const COUNT = 74;
export const PARK: V3 = [70, D0, -75];
export const FIELD: V3 = [180, D0, 70]; // potato field centre
export const GATE: V3 = [150, D0, 48]; // field gate + PARIS sign
export const SQUARE: V3 = [0, D0, 44]; // town square
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
const lin = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
};

// ---------------- story physics (kept from the bridge template; potato uses no deck physics) ----------------
export const front = (tau: number) => 26 - 1.6 * (tau - 4.4);
export const marchPhase = (tau: number) => ((tau % 1) + 1) % 1;
export const SNAP = 55.66; // "dijarah!" — the field is found empty; also the impact kick time
export const DROP0 = 36.35, DROP1 = 36.95;
export const amp = (tau: number) =>
  lin([[14.85, 0], [17.8, 0.07], [21.4, 0.13], [27.4, 0.26], [33.0, 0.46], [SNAP, 0.55], [SNAP + 0.35, 0.0]], tau);
export const stomp = (tau: number) => lin([[21.4, 1.0], [27.4, 1.35], [33, 1.5]], tau);
export const shapeZ = (z: number) => (Math.abs(z) < HALF ? Math.cos((Math.PI * z) / (2 * HALF)) : 0);
export const dropW = (z: number) => smooth((20 - z) / 26);
export const dropU = (tau: number) => (tau < DROP0 ? 0 : Math.min(1, ((tau - DROP0) / (DROP1 - DROP0)) ** 2));
export const DROP_H = 6.6;

export type BridgeState = { bounce: number; drop: number; snap: number; collapsed: boolean };
export const deckY = (z: number, b: BridgeState) => D0 + b.bounce * shapeZ(z) - b.drop * DROP_H * dropW(z);

// ---------------- shots (frames from words.json; see STUDY-KENTANG.md §4) ----------------
export type Light = "day" | "golden" | "night";
export type Crowd = "field" | "square" | "garden" | "nightfield" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number; towns?: boolean };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 188, light: "golden", crowd: "field", tau: (t) => t }, // HOOK: dusk field, farmer + Parmentier
  { id: 2, a: 188, b: 418, light: "day", crowd: "square", tau: (t) => t, towns: true }, // 1780-an: flash -> square, Parmentier lifts potato
  { id: 3, a: 418, b: 615, light: "day", crowd: "square", tau: (t) => t, towns: true }, // PENOLAKAN: folded arms, pig, green face, thrown potato
  { id: 4, a: 615, b: 740, light: "golden", crowd: "garden", tau: (t) => t }, // BANGSAWAN: golden garden feast, flower in hair
  { id: 5, a: 740, b: 788, light: "day", crowd: "square", tau: (t) => t }, // IDE LICIK: Parmentier chin + spark + sly smile
  { id: 6, a: 788, b: 1052, light: "day", crowd: "field", tau: (t) => t }, // LADANG: rows grow, guards march in, stomp "ketat", gold "emas"
  { id: 7, a: 1052, b: 1226, light: "day", crowd: "field", tau: (t) => t }, // BERBISIK: 3 CUs — coin "mahal", lick "enak", crown "raja"
  { id: 8, a: 1226, b: 1601, light: "night", crowd: "nightfield", tau: (t) => t }, // MALAM: guards yawn + leave, kid + cookie jar, sneaking/digging/sacks
  { id: 9, a: 1601, b: 1736, light: "day", crowd: "field", tau: (t) => t }, // PAGI: crane up over empty holed field, guard panics
  { id: 10, a: 1736, b: TOTAL, light: "day", crowd: "field", tau: (t) => t }, // TWIST: music stops, gardens sprout across the village
];
/** crossfades (frames) at place/time changes; a white 4-frame flash at the start of shot 2 (the 1780 card) */
export const XFADE: Record<number, number> = { 2: 8, 4: 8, 6: 8, 8: 8, 9: 8, 10: 8 };
export const FLASH_AT = 188;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
/** layers to draw at frame f: base shot, plus the next shot fading in during a crossfade */
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

/** potato world is static: no deck bounce, no collapse, no snap */
export const bridgeState = (id: number, t: number): BridgeState => ({ bounce: 0, drop: 0, snap: 0, collapsed: false });

// ---------------- camera ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
/** reference camera ease: symmetric smootherstep (attack = release, ~10 f each on a 23 f move) */
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;
const Fz = (id: number, f: number) => front(SHOTS[id - 1].tau(T(f)));
/** push-in factor since f0: the subject grows ~rate per frame; `punch` raises it (with 8 f soft edges) for the first n frames */
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
/** dolly push: camera slides toward the look point by factor k */
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
/** zoom push (camera stays put, for lenses next to walls/houses): tan(fov/2) shrinks by k */
const zoom = (pos: V3, look: V3, fov: number, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos, look, fov: (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * k), ...rest });
/** a roll-only move on top of an existing framing */
const rolled = (s: (f: number) => Shot, roll: number) => (f: number): Shot => ({ ...s(f), roll });

// near-left anchorage where the bolt lives (kept for world.ts; inert in the potato world)
export const ANCHOR: V3 = [-2.7, D0 + 0.62, -37];
export const snapEnd = (snap: number): V3 => {
  const u = easeOut(snap);
  return [ANCHOR[0] - 0.6 * u, ANCHOR[1] + 5.5 * u - 2.0 * u * u, ANCHOR[2] + 4.5 * u];
};

// ---- framings (f -> camera); each pushes in from the frame its key starts ----
// shot 1 (hook, golden field): wide of Parmentier + farmer among the rows -> MS of the two
const S1a = (f: number) => dolly([173, D0 + 2.4, 59], [180, D0 + 1.6, 70], pushK(f, 0, 0.0025), { fov: 44 });
const S1b = (f: number) => dolly([177.2, D0 + 1.7, 63.5], [180, D0 + 1.5, 70], pushK(f, 40, 0.002), { fov: 40, roll: -0.03 });
// shot 2 (1780 square): high crane down the main street (looking +z, away from the river/bridge) -> street level,
// Parmentier lifts a potato on "misi" (f ~330). Square action sits on the street, z 49-52.
const S2a = (f: number) => zoom([0, D0 + 9, 36], [-1, D0 + 2, 54], 50, pushK(f, 188, 0.002));
const S2b = (f: number) => zoom([0, D0 + 5.5, 45], [-1, D0 + 1.5, 51], 40, pushK(f, 262, 0.002));
const S2c = (f: number) => dolly([0.5, D0 + 3.5, 43], [-1.5, D0 + 1.9, 52], pushK(f, 335, 0.002, 0.006, 30), { fov: 42 });
// shot 3 (rejection): villagers MS -> pig low -> worried villager CU (green face, hand on belly)
const S3a = (f: number) => dolly([-4.5, D0 + 1.7, 46], [-1.5, D0 + 1.4, 51], pushK(f, 418, 0.0025), { fov: 40 });
const S3b = (f: number) => dolly([0, D0 + 1.4, 44.5], [-1.5, D0 + 0.5, 50], pushK(f, 480, 0.002), { fov: 42 });
const S3c = (f: number) => dolly([-0.9, D0 + 1.78, 47.5], [-1.5, D0 + 1.7, 50.3], pushK(f, 540, 0.0025), { fov: 34 });
// shot 4 (golden garden): feast wide (hedges + flowers in frame) -> noblewoman CU (flower to hair on "rambut", f ~723)
const S4a = (f: number) => dolly([153, D0 + 2.2, 48], [160, D0 + 1.5, 56], pushK(f, 615, 0.002), { fov: 44 });
const S4b = (f: number) => dolly([158.2, D0 + 1.6, 53], [160.5, D0 + 1.6, 56], pushK(f, 680, 0.002, 0.005, 30), { fov: 36 });
// shot 5 (idea): Parmentier CU, punch push on "licik" (f ~778)
const S5a = (f: number) => dolly([-0.7, D0 + 1.9, 46], [-1.5, D0 + 1.7, 49.5], pushK(f, 740, 0.002, 0.006, 35), { fov: 36 });
// shot 6 (field day): wide rows -> guards march in -> golden potato CU on "emas" (f ~1032)
const S6a = (f: number) => dolly([167, D0 + 6, 52], [182, D0 + 1, 72], pushK(f, 788, 0.002), { fov: 44 });
const S6b = (f: number) => dolly([172, D0 + 1.8, 62], [180, D0 + 1.3, 70], pushK(f, 880, 0.002), { fov: 40 });
const S6c = (f: number) => dolly([172, D0 + 2.5, 58], [180, D0 + 1.2, 67], pushK(f, 990, 0.0025), { fov: 40, roll: 0.03 });
// shot 7 (whispers): three CUs, cuts on "mahal" (f 1141) and "raja" (f 1184)
const S7a = (f: number) => dolly([176.5, D0 + 1.75, 66.5], [178.5, D0 + 1.7, 69.5], pushK(f, 1052, 0.0025), { fov: 34 });
const S7b = (f: number) => dolly([179.5, D0 + 1.75, 67.5], [181.5, D0 + 1.7, 70.5], pushK(f, 1141, 0.0025), { fov: 34 });
const S7c = (f: number) => dolly([182.5, D0 + 1.75, 66.5], [184.5, D0 + 1.7, 69.5], pushK(f, 1184, 0.0025), { fov: 34, roll: -0.03 });
// shot 8 (night): field wide (guards yawn + leave) -> child insert at the square cupboard -> sneaking in the field
const S8a = (f: number) => dolly([172, D0 + 2.5, 52], [180, D0 + 1.2, 64], pushK(f, 1226, 0.002), { fov: 44 });
const S8b = (f: number) => dolly([-4.6, D0 + 1.3, 47.5], [-4.6, D0 + 1.1, 52.5], pushK(f, 1330, 0.002), { fov: 38 });
const S8c = (f: number) => dolly([170, D0 + 2.2, 58], [164, D0 + 1.2, 66], pushK(f, 1420, 0.002), { fov: 42 });
// shot 9 (morning): crane-up wide over the empty holed field -> guard panic CU at the gate (sign seen edge-on from the east)
const S9a = (f: number) => dolly([172, D0 + 6, 50], [184, D0 + 3, 76], pushK(f, 1601, 0.002), { fov: 48 });
const S9b = (f: number) => dolly([157, D0 + 1.8, 45.5], [152.5, D0 + 1.6, 47.5], pushK(f, 1670, 0.0025), { fov: 34 });
// shot 10 (twist): high wide over field + town, gardens sprouting
const S10a = (f: number) => dolly([164, D0 + 12, 44], [185, D0 + 1, 75], pushK(f, 1736, 0.0016), { fov: 44 });

const CAMS: Record<number, Key[]> = {
  1: [
    { f: 0, s: S1a },
    { f: 40, dur: 30, s: S1b },
  ],
  2: [
    { f: 188, s: S2a },
    { f: 262, dur: 18, s: S2b },
    { f: 335, dur: 20, s: S2c },
  ],
  3: [
    { f: 418, s: S3a },
    { f: 480, cut: true, s: S3b }, // cut on "babi"
    { f: 540, cut: true, s: S3c }, // cut on "sakit"
  ],
  4: [
    { f: 615, s: S4a },
    { f: 680, dur: 24, s: S4b },
  ],
  5: [{ f: 740, s: S5a }],
  6: [
    { f: 788, s: S6a },
    { f: 880, cut: true, s: S6b }, // cut on "tentara"
    { f: 990, cut: true, s: S6c }, // cut on "ketat"
  ],
  7: [
    { f: 1052, s: S7a },
    { f: 1141, cut: true, s: S7b }, // cut on "mahal"
    { f: 1184, cut: true, s: S7c }, // cut on "raja"
  ],
  8: [
    { f: 1226, s: S8a },
    { f: 1330, cut: true, s: S8b }, // cut to the child + cookie jar
    { f: 1420, cut: true, s: S8c }, // cut back to the field: sneaking
  ],
  9: [
    { f: 1601, s: S9a },
    { f: 1670, cut: true, s: S9b }, // cut on "panik"
  ],
  10: [{ f: 1736, s: S10a }],
};

// impact kicks: the image offset flips sign every frame, decays to 0 in 7 f; they start on the first frame
// at/after the event. One kick: "dijarah!" (55.66 s, f 1670) — the camera shakes as the guard reports.
const KICKS: [number, number][] = [[SNAP, 1.2]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(T(f));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
/** frame at which the current key's move has finished (for picking billboard views per key, not per frame) */
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};

// ---------------- lens: depth of field + foreground framing ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
const eyesAt = (x: number, z: number) => (f: number): V3 => [x, D0 + 1.6, z];
export const DOF: Dof[] = [
  { f: 0, cInf: 12, focus: eyesAt(180, 70) }, // hook MS: the two men sharp, field soft
  { f: 40, dur: 30, cInf: 14, focus: eyesAt(180, 70) },
  { f: 188, cInf: 0 }, // square aerial (establishing)
  { f: 335, dur: 20, cInf: 10, focus: eyesAt(-1.5, 50) }, // Parmentier lifts the potato
  { f: 418, cInf: 0 }, // villagers wide
  { f: 480, cInf: 12, focus: () => [-1.5, D0 + 0.5, 50] }, // pig low
  { f: 540, cInf: 14, focus: eyesAt(-1.5, 50.3) }, // worried villager CU
  { f: 615, cInf: 0 }, // garden wide
  { f: 680, dur: 24, cInf: 12, focus: eyesAt(160.5, 56) }, // noblewoman CU
  { f: 740, cInf: 14, focus: eyesAt(-1.5, 49.5) }, // idea CU
  { f: 788, cInf: 0 }, // field wide
  { f: 880, cInf: 10, focus: eyesAt(180, 70) }, // guards march in
  { f: 990, cInf: 12, focus: () => [181, D0 + 1.0, 71] }, // golden potato
  { f: 1052, cInf: 14, focus: eyesAt(178.5, 69.5) }, // whisper CU 1
  { f: 1141, cInf: 14, focus: eyesAt(181.5, 70.5) }, // whisper CU 2
  { f: 1184, cInf: 14, focus: eyesAt(184.5, 69.5) }, // whisper CU 3
  { f: 1226, cInf: 0 }, // night field wide
  { f: 1330, cInf: 12, focus: eyesAt(-4.6, 52.2) }, // child CU
  { f: 1420, cInf: 10, focus: eyesAt(181, 70) }, // sneaking
  { f: 1601, cInf: 0 }, // morning crane wide
  { f: 1670, cInf: 14, focus: eyesAt(150, 47.5) }, // guard panic CU
  { f: 1736, cInf: 0 }, // twist wide
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
/** what the lens focuses on (DOF): the DOF table's focus point, else the camera look point */
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};

/** near framing objects: none in v1 (field/square framings are kept clear of the lens) */
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
