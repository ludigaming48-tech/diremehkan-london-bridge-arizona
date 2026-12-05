// Timeline of the London Bridge short (serial "Yang Diremehkan, Ternyata…" #6): shots timed to
// audio/words-v2.json (142 chunk / 161 kata, 58.26 dtk, Edge TTS ArdiNeural), re-time SEMANTIK v3:
// urutan narasi v2: hook -> taruhan McCulloch -> 1831 -> tenggelam -> dijual -> pembelian +
// perjalanan -> tanah kering + kanal -> reveal kulit batu -> 1971 -> twist.
// Shot 5 (taruhan) tayang SEBELUM shot 2 (1831); shot 8 (kanal) sebelum shot 7 (reveal).
// Array SHOTS tetap urutan id (SHOTS[id-1] dipakai world/cast), bukan urutan waktu.
// Camera grammar from the Kentang v3 template: continuous
// slow push-ins; symmetric ease-in-out glides ~23 f; big reframes are cuts; impacts are 7-frame kicks
// that flip sign every frame; no hand-held float.
// Years shown on screen: 1831 (shot 2, flash) and 1971 (shot 9, flash) — the reopening in Arizona.
// Places (world coords, ground y = D0 = 6): the granite arch bridge spans the river z -30..30 at x ~0;
// London town square around [0, D0, 44] (cobble quay + house fronts); the Arizona desert east of town
// centred [180, D0, 70], gate + LAKE HAVASU sign at [150, D0, 48].
// FAKTA WAJIB (STUDY.md): yang pindah HANYA kulit batu granit; rangka di Arizona adalah beton baru.
// Koreksi itu divisualkan eksplisit di shot 7 (diagram potongan: GRANIT vs BETON BARU). Hook penutup
// shot 10 ("Jembatan London yang asli, ternyata kini berdiri di Arizona") hanya dibaca SETELAH koreksi
// itu — JANGAN pakai hook itu sendirian di visual/teks lain tanpa kualifikasi. Laju tenggelam TIDAK
// disebut angkanya (sumber bertentangan: 1 inci/8 thn vs 1 inci/thn).
export const FPS = 30;
export const TOTAL = 1748; // ceil(58.26 * 30) -> 1748 frame (58.26 dtk; 1748/30 = 58.267 dtk, selisih 7 ms vs mix-v2)
export const D0 = 6.0; // ground height (m)
export const SQUARE: V3 = [0, D0, 44]; // London town square
export const BRIDGE: V3 = [0, D0, 0]; // granite arch bridge centre (deck top y = D0)
export const DESERT: V3 = [180, D0, 70]; // Lake Havasu desert centre
export const GATE: V3 = [150, D0, 48]; // desert gate + LAKE HAVASU sign
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- story physics (the arch bridge is static: no bounce, no collapse) ----------------
export type BridgeState = { bounce: number; drop: number; snap: number; collapsed: boolean };
export const deckY = (z: number, b: BridgeState) => D0;

// ---------------- shots (frames from words-v2.json; kalimat berakhir di akhir kata terakhirnya) ----------------
export type Light = "day" | "golden" | "night";
export type Crowd = "bridge" | "square" | "desert" | "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number; towns?: boolean };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 128, light: "golden", crowd: "bridge", tau: (t) => t }, // HOOK (0-4,27 dtk): Bayangkan — jembatan London yang asli, tapi dicari di London tidak ketemu
  { id: 2, a: 301, b: 447, light: "day", crowd: "bridge", tau: (t) => t }, // 1831 (10,02-14,89 dtk): flash -> kartu 1831, insinyur angkat batu granit di atas dek
  { id: 3, a: 447, b: 582, light: "day", crowd: "square", tau: (t) => t, towns: true }, // TENGGELAM (14,89-19,40 dtk): insinyur ukur, warga khawatir, retak di pilar
  { id: 4, a: 582, b: 813, light: "day", crowd: "square", tau: (t) => t, towns: true }, // DIJUAL (19,40-27,10 dtk): papan DIJUAL $2.460.000 -> cut: McCulloch di gurun
  { id: 5, a: 128, b: 301, light: "golden", crowd: "desert", tau: (t) => t }, // TARUHAN (4,27-10,02 dtk): McCulloch mempertaruhkan seluruh kota gurun barunya
  { id: 6, a: 813, b: 992, light: "day", crowd: "desert", tau: (t) => t }, // PERJALANAN (27,10-33,07 dtk): truk + batu bernomor melintasi gurun
  { id: 7, a: 1283, b: 1518, light: "day", crowd: "bridge", tau: (t) => t }, // REVEAL (42,76-50,59 dtk): diagram potongan GRANIT vs BETON BARU -> pekerja tempel batu ke rangka beton
  { id: 8, a: 992, b: 1283, light: "golden", crowd: "bridge", tau: (t) => t }, // TANAH KERING + KANAL (33,07-42,76 dtk): jembatan di atas tanah kering, pekerja gali, air mengalir
  { id: 9, a: 1518, b: 1628, light: "day", crowd: "bridge", tau: (t) => t, towns: true }, // 1971 (50,59-54,28 dtk): dibuka kembali — kerumunan di atas dek, bendera
  { id: 10, a: 1628, b: TOTAL, light: "golden", crowd: "bridge", tau: (t) => t }, // TWIST (54,28-58,26 dtk): wide senja — jembatan + kanal + gurun, insinyur & McCulloch
];
/** crossfades (frames) at place/time changes; a white 4-frame flash at the start of shot 2 (kartu 1831)
 *  and at the start of shot 9 (lompat waktu ke 1971) */
export const XFADE: Record<number, number> = { 2: 8, 5: 8, 9: 8, 10: 8 };
export const FLASH_AT = 301;
export const FLASH2_AT = 1518;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
/** layers to draw at frame f: base shot, plus the next shot fading in during a crossfade */
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) {
      const prev = SHOTS.find((p) => p.b === s.a); // prev menurut WAKTU (v3: shot 5 sebelum shot 2, shot 8 sebelum shot 7)
      return [{ id: prev ? prev.id : s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
    }
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

/** the arch bridge never moves */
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

// ---- framings (f -> camera); each pushes in from the frame its key starts ----
// shot 1 (hook, golden Thames): wide of the granite bridge over the river -> MS of the two men on the bank
const S1a = (f: number) => dolly([16, D0 + 4.5, 64], [0, D0 + 2.5, 0], pushK(f, 0, 0.0025), { fov: 46 });
// v4: S1b digeser + dilebar (fov 40→44) supaya KEDUA pria muat — v3: insinyur di luar frame kiri
const S1b = (f: number) => dolly([3, D0 + 2.2, 46], [-0.55, D0 + 1.6, 38], pushK(f, 40, 0.002), { fov: 44, roll: -0.03 });
// shot 2 (1831, day): high view down at the bridge (flash + year card) -> engineer on the deck with a granite block
const S2a = (f: number) => zoom([0, D0 + 9, 36], [0, D0 + 2, 0], 50, pushK(f, 301, 0.002));
// v4: S2b LOW ANGLE dari permukaan dek (memandang ke atas ke insinyur yang mengangkat batu)
const S2b = (f: number) => dolly([2.2, D0 + 0.6, 9], [0, D0 + 2.6, 0], pushK(f, 386, 0.002), { fov: 40 });
// shot 3 (sinking, day): bridge end + bank, engineer measuring, worried townsfolk -> CU worried villager -> CU engineer
const S3a = (f: number) => dolly([-7, D0 + 2, 46], [0, D0 + 1, 32], pushK(f, 447, 0.0025), { fov: 42 });
// v4-§8: S3b2 CUT f512 — CU retak di pilar (klaster cepat 495/512/526 bersama S3b+S3c)
const S3b2 = (f: number) => dolly([-8, D0 - 0.5, 22], [-2.95, D0 - 2.5, 18], pushK(f, 512, 0.0025), { fov: 30 }); // v4-§8r2: kamera di BARAT di atas air, menatap muka barat pier (retak kini di sana, bukan di dalam pier)
// v4: S3b mundur (z 38→41) + look ke pilar (z 33→28) supaya retak di pilar terbaca di belakang warga
const S3b = (f: number) => dolly([-4.5, D0 + 2.0, 41], [-1.5, D0 + 1.0, 28], pushK(f, 495, 0.002), { fov: 34 });
// v4-§8: S3c CU insinyur MENGUKUR retak — kamera 3,2 m (bukan 2,3 m: di 2,3 m tangan push
// terpotong tepi frame; wajah ~12%H, tangan masuk frame — ukur > angka wajah).
// ENG di sini sidePose push (cast.ts, t≥17,53), mirror=true = menghadap pilar (screen-left).
const S3c = (f: number) => dolly([2, D0 + 1.7, 37.2], [2, D0 + 1.5, 34], pushK(f, 526, 0.0025), { fov: 36 });
// shot 4 (sold, day): square + DIJUAL sign -> CUT to McCulloch in the desert (wide, pointing west)
const S4a = (f: number) => dolly([-4, D0 + 2, 48], [3, D0 + 1.5, 40], pushK(f, 582, 0.002), { fov: 40 });
const S4b = (f: number) => dolly([168, D0 + 3, 60], [172, D0 + 1.5, 70], pushK(f, 650, 0.002), { fov: 44 });
// shot 5 (taruhan, golden desert): wide desert + new houses + lake -> MS McCulloch pointing at the lake (spark di cast pada "mempertaruhkan")
const S5a = (f: number) => dolly([150, D0 + 5, 48], [185, D0 + 1.5, 72], pushK(f, 128, 0.002), { fov: 46 });
// v4: S5b lebih dekat ke jabat tangan (8.1→6.0 m; rencana 5.0 m DITOLAK hitungan frame — pasangan 2,05 m
// butuh half-width ≥1,03 m → jarak ≥6 m di fov 38, kalau tidak tepi kartu terpotong)
const S5b = (f: number) => dolly([168, D0 + 2.1, 65], [171.2, D0 + 1.4, 70], pushK(f, 173, 0.002, 0.005, 30), { fov: 38 });
// shot 6 (journey, day desert): wide desert road — truck + workers + numbered stones -> CU numbered stone
// v4-§8: S6a2 CUT f825 — CU truk (klaster cepat 813/825/837 bersama S6a+S6b); tx ikut truk
const S6a2 = (f: number) => { const tx = 168 + Math.min(24, (T(f) - 27.43) * 2.4); return dolly([tx - 3.5, D0 + 1.6, 55.5], [tx + 0.3, D0 + 0.9, 60], pushK(f, 825, 0.0025), { fov: 36 }); }; // v4-§8r2: mundur 1 m (bak + FRAGILE + roda utuh)
// v4: S6a TRACKING — kamera mengikuti truk (x = tx-7, z 52), bukan wide statis
const S6a = (f: number) => { const tx = 168 + Math.min(24, (T(f) - 27.43) * 2.4); return dolly([tx - 7, D0 + 3, 52], [tx, D0 + 1, 60], pushK(f, 813, 0.002), { fov: 44 }); };
// v4-§8: S6b EXTREME CU batu bernomor — kamera MENUNDUK ke batu (D2: v4 memandang lurus di
// 1,2 m, batu di tanah 0,03–0,53 m jatuh di bawah frame; pekerja tetap di (180, 61,5),
// di belakang batu dari sudut ini, torso + palu terbaca di atas/di belakang batu)
const S6b = (f: number) => dolly([178.2, D0 + 2.6, 56.6], [180, D0 + 1.2, 60.5], pushK(f, 837, 0.0015), { fov: 40 }); // v4-§8r2: mundur+naik+lebar+rate 0,0015 — kepala (12%H f837 / 8,5%H f914) + batu (83%H / 90%H) masuk frame; kamera bersih dari truk (tx 175,3 di f914)
// shot 7 (pivot, day): CU of the cross-section card (GRANIT vs BETON BARU) -> worker placing a granite block on the deck
// v4: S7a mundur 1.5 m + fov 36→38 (kartu 3.1 m + tumpukan foreground muat tanpa label mepet tepi)
const S7a = (f: number) => dolly([0, D0 + 2.4, 16.5], [0, D0 + 2.2, 6], pushK(f, 1283, 0.002), { fov: 38 });
const S7b = (f: number) => dolly([5, D0 + 2.2, 12], [1, D0 + 1.4, 4], pushK(f, 1464, 0.002), { fov: 38 });
// shot 8 (dry land + canal, golden): bridge side view (arches) + dry foreground + diggers -> low over the water, canal full
const S8a = (f: number) => dolly([34, D0 + 3.5, 22], [0, D0 + 2, 0], pushK(f, 992, 0.002), { fov: 46 });
// v4: S8b lebih rendah (D0+1.6→D0+1.2) + fov 42→44 — "low over water". CATATAN: rencana "[18,1.2,44]" dibaca
// sebagai D0+1.2 — y=1.2 absolut akan menenggelamkan kamera 4,8 m DI BAWAH tanah (D0=6) di z=44.
const S8b = (f: number) => dolly([8, D0 + 1.2, 28], [0, D0 - 1, 0], pushK(f, 1148, 0.002), { fov: 44 }); // v4-§8r2: kamera maju ke atas kanal + geser barat (x 18→8) — ketiga cincin air masuk frame (dari x=18, cincin (2,4)/(-2,-8) terhalang tebing box); tebing kanal di kanan
// shot 9 (1971, day): wide bridge + crowd on the deck, flags -> CU cheering townsfolk on the deck
const S9a = (f: number) => dolly([12, D0 + 6, 52], [0, D0 + 2, 0], pushK(f, 1518, 0.0016), { fov: 48 });
// v4-§8: S9b GROUND-LEVEL di atas dek — kamera PINDAH ke (−0,14, −6,94) (D1: kamera v4
// (2,0, −4) terhalang warga i=5 di (1,5, −5,0), 1,1 m di depan lensa; kamera baru menaruh
// i=5 di BELAKANG lensa; sightline ke anak bersih — i=3 cross-track 4,39 m, di luar frame).
// Look ke PUSAT anak (D0+0,9), bukan kepala: frame 1,58 m di 2,3 m; anak 1,56 m + hop 0,18 m
// hanya muat bila frame berpusat di tengah anak (kaki menyentuh tepi bawah saat diam, utuh
// saat melompat; wajah ~15% — aksi lompat diprioritaskan atas angka wajah 20%).
const S9b = (f: number) => dolly([-0.14, D0 + 0.5, -6.94], [-1.5, D0 + 0.87, -8.8], pushK(f, 1597, 0.0025), { fov: 42 }); // v4-§8r2: fov 38→42 + look 0,87 — kaki saat diam + kepala saat hop muat (frame 1,77 m)
// shot 10 (twist, golden): v4-§8 — DUA insinyur MENGANGKAT balok granit DI ATAS JEMBATAN
// (§8-3: twist wide HARUS menunjukkan 2 orang mengangkat balok di atas jembatan; v4 dua pria
// di gurun + papan ARIZONA tidak memenuhi) -> CUT f1695 ke wide senja (framing v3)
const S10a = (f: number) => dolly([0, D0 + 2.0, 11], [0, D0 + 1.3, 0], pushK(f, 1628, 0.0016), { fov: 42 });
const S10b = (f: number) => dolly([42, D0 + 9, 58], [0, D0 + 2.5, 0], pushK(f, 1695, 0.0016), { fov: 46 });

const CAMS: Record<number, Key[]> = {
  1: [
    { f: 0, s: S1a },
    { f: 40, dur: 30, s: S1b },
  ],
  2: [
    { f: 301, s: S2a },
    { f: 386, dur: 20, s: S2b },
  ],
  3: [
    { f: 447, s: S3a },
    { f: 495, cut: true, s: S3b }, // cut on "tenggelam"
    { f: 512, cut: true, s: S3b2 }, // v4-§8: CUT ke CU retak (klaster cepat 495/512/526)
    { f: 526, cut: true, s: S3c }, // cut on "tak kuat"
  ],
  4: [
    { f: 582, s: S4a },
    { f: 650, cut: true, s: S4b }, // cut on "April" — London -> Arizona
  ],
  5: [
    { f: 128, s: S5a },
    { f: 173, dur: 24, s: S5b },
  ],
  6: [
    { f: 813, s: S6a },
    { f: 825, cut: true, s: S6a2 }, // v4-§8: CUT ke CU truk (klaster cepat 813/825/837)
    { f: 837, cut: true, s: S6b }, // cut on "diberi nomor"
  ],
  7: [
    { f: 1283, s: S7a },
    { f: 1464, cut: true, s: S7b }, // cut on "ditempel" — dari diagram ke pekerja
  ],
  8: [
    { f: 992, s: S8a },
    { f: 1148, cut: true, s: S8b }, // cut on "dialiri air"
  ],
  9: [
    { f: 1518, s: S9a },
    { f: 1597, cut: true, s: S9b }, // cut on "dibuka kembali"
  ],
  10: [
    { f: 1628, s: S10a }, // v4-§8: angkat balok di atas dek — dua insinyur + balok granit
    { f: 1695, cut: true, s: S10b }, // v4: CUT ke wide senja (framing v3)
  ],
};

// impact kicks: the image offset flips sign every frame, decays to 0 in 7 f; they start on the first frame
// at/after the event. One kick: the pivot reveal — "Tapi inilah yang jarang diceritakan" (42.76 s, f 1283).
const KICKS: [number, number][] = [[42.76, 1.2]];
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
  { f: 0, cInf: 0 }, // hook wide: bridge + river sharp
  { f: 40, dur: 30, cInf: 12, focus: eyesAt(-0.55, 38) }, // the two men sharp, bridge soft (v4: fokus di tengah pasangan)
  { f: 301, cInf: 0 }, // 1831 high view (establishing)
  { f: 386, dur: 20, cInf: 10, focus: eyesAt(0, 0) }, // engineer + granite block
  { f: 447, cInf: 0 }, // sinking wide
  { f: 495, cInf: 14, focus: eyesAt(-1.5, 33) }, // worried villager CU
  { f: 512, cInf: 14, focus: () => [-2.95, D0 - 2.5, 18] }, // v4-§8r2: crack CU — retak di muka barat pier
  { f: 526, cInf: 14, focus: eyesAt(2, 34) }, // engineer CU
  { f: 582, cInf: 0 }, // square + DIJUAL sign wide
  { f: 650, cInf: 10, focus: eyesAt(172, 70) }, // McCulloch in the desert
  { f: 128, cInf: 0 }, // desert city wide
  { f: 173, dur: 24, cInf: 12, focus: eyesAt(171.2, 70) }, // handshake MS (v4: fokus di titik jabat)
  { f: 813, cInf: 0 }, // journey wide
  { f: 825, cInf: 12, focus: (f) => { const tx = 168 + Math.min(24, (T(f) - 27.43) * 2.4); return [tx, D0 + 0.9, 60]; } }, // v4-§8: truck CU (S6a2)
  { f: 837, cInf: 12, focus: () => [180, D0 + 0.6, 60] }, // numbered stone CU (v4-§8r2: fokus tengah batu+pekerja)
  { f: 1283, cInf: 10, focus: () => [0, D0 + 2.2, 6] }, // cross-section card
  { f: 1464, cInf: 12, focus: eyesAt(1, 4) }, // worker placing the block
  { f: 992, cInf: 0 }, // dry-land bridge side wide
  { f: 1148, cInf: 0 }, // canal water wide
  { f: 1518, cInf: 0 }, // 1971 wide
  { f: 1597, cInf: 14, focus: eyesAt(-1.5, -8.8) }, // jumping kid CU (v4: posisi anak ikut crowd baru)
  { f: 1628, cInf: 10, focus: eyesAt(0, 0) }, // v4-§8: angkat balok — dua insinyur + balok tajam
  { f: 1695, cInf: 0 }, // v4: twist wide (CUT f1695)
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

/** near framing objects: none in v1 (framings are kept clear of the lens) */
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
