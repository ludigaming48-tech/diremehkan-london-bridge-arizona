// The whole place as one three.js scene: sky, river (Thames in shots 1-4, the Lake Havasu canal in
// shots 5-10), banks, London town, the granite arch bridge (5 arches, 1831), the Arizona desert east of
// town, and the cast. update(id, f, camera) poses everything for shot `id` at frame f (pure function of id + f).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, buildTown, house, flagTex, Kit, Ray, kitClone } from "./build";
import { bed, ctex, stoneHD, cobbleHD, grassHD, sandHD, planksHD, sackTex, waterNear, waterFar, cloudHD, beamHD, dirtHD } from "./paint";
import { Pen } from "./toon";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, LFB, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import { FPS, D0, SHOTS, GATE, camAt, bridgeState, BridgeState, V3, smooth, FOREGROUND, ShotDef } from "./story";

// ---------------- assets ----------------
const KENNEY = ["tree_oak", "tree_default", "tree_detailed", "tree_fat", "tree_cone", "tree-high-round", "tree", "plant_bushLarge", "plant_bushDetailed",
  "plant_bush", "hedge", "flower_redA", "flower_yellowA", "flower_purpleA", "grass_large", "grass", "lily_large", "lantern", "cart", "stall-red",
  "stall-green", "stall-bench", "banner-red", "banner-green", "windmill", "canoe"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};

// ---------------- granite arch bridge (London Bridge 1831: 5 semi-elliptical arches) ----------------
// Deck spans z -30..30 at y = D0; 4 piers at z = -18, -6, 6, 18; 5 arch openings of 12 m each.
// Each arch is a stone plate (extruded shape with a semi-elliptical hole) at x = +/-2.1..2.5.
const PIERS = [-18, -6, 6, 18];
const ARCH_CENTERS = [-24, -12, 0, 12, 24];
const ARCH_HALF = 6; // half-span
const ARCH_RISE = 4.2; // springing (y 0.8) -> crown (y 5.0)
const ARCH_SPRING = 0.8;
const archGeo = (() => {
  const shape = new THREE.Shape();
  shape.moveTo(-ARCH_HALF, ARCH_SPRING);
  shape.lineTo(-ARCH_HALF, 5.4);
  shape.lineTo(ARCH_HALF, 5.4);
  shape.lineTo(ARCH_HALF, ARCH_SPRING);
  shape.closePath();
  const hole = new THREE.Path();
  hole.absellipse(0, ARCH_SPRING, ARCH_HALF, ARCH_RISE, 0, Math.PI, false);
  hole.closePath();
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false });
  const uv = g.attributes.uv as THREE.BufferAttribute; // shape coords are metres: tile the stone every 4 m
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25, uv.getY(i) * 0.25);
  return g;
})();

/** sun disc (solid, soft rim) and the flat golden halo (lighting.md 6 / depth.md 6.4: r50 13-26 % of the frame width) */
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
/** per-shot sun override (lighting.md 9.1 notes: front-light the town wide); story.ts ShotDef sunAz/sunEl win if present */
const SUN_SHOT: Record<number, { az?: number; el?: number }> = { 2: { az: 120 } };
const smokeTex = () => ctex("smoke", 256, 256, (g) => {
  const p = new Pen(g);
  for (const [x, y, r, c] of [[90, 150, 60, "#8f8d96"], [150, 120, 70, "#a3a1aa"], [170, 165, 55, "#8f8d96"], [120, 100, 50, "#b4b2ba"]] as const) p.ell(x, y, r, r * 0.85, c, 0);
});

/** every lens position of the film looking at its subject: centre, sides and top of frame (houses there are left out) */
const sightLines = (): Ray[] => {
  const out: Ray[] = [];
  for (const s of SHOTS) for (let f = s.a - 8; f < s.b + 8; f += 2) {
    const c = camAt(s.id, Math.max(0, f)), o = V(...c.pos), look = V(...c.look);
    const fw = look.clone().sub(o), len = fw.length();
    fw.normalize();
    const rt = fw.clone().cross(V(0, 1, 0)).normalize(), up = rt.clone().cross(fw);
    const ty = Math.tan((c.fov * Math.PI) / 360), tx = ty * (9 / 16);
    for (const [sx, sy] of [[0, 0], [-0.6, 0], [0.6, 0], [0, 0.6], [0, -0.4]])
      out.push({ o, d: fw.clone().addScaledVector(rt, sx * tx).addScaledVector(up, sy * ty), len, core: sx === 0 && sy === 0 });
  }
  return out;
};

type Mats = Record<string, THREE.Material>;

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private WU: Record<string, THREE.IUniform>;
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden" | "night", THREE.Texture[]>;
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private flags: THREE.Mesh[] = [];
  private smoke: { m: THREE.Mesh; mat: THREE.MeshLambertMaterial; top: V3; k: number }[] = [];
  private clouds: THREE.Mesh[] = [];
  private saleSign = new THREE.Group();
  private digPiles = new THREE.Group();
  private diagProps = new THREE.Group(); // v4: shot-7 foreground pile (granite stack + cement sack)
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root, M: Mats = {};
    // ---- sky + light ----
    // sky: 5 colour stops by elevation (textures.md 5.2 #5 + depth.md 2/6.5), written as tone-map-inverted linear values
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)), night: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.night.cloud)) };
    // 9 far ring clouds (bridge) + 5 nearer, lower, larger ones so the field/desert skies actually show
    // cumulus instead of empty blue — the near ones sit east/south, in the desert cameras' view.
    // [azimuth rad, distance m, height m, width m]
    const CLOUDS: [number, number, number, number][] = [
      ...Array.from({ length: 9 }, (_, i) => [(i / 9) * Math.PI * 2 + 0.3, 620 + (i % 3) * 60, 120 + (i % 4) * 38, 130 + (i % 4) * 30] as [number, number, number, number]),
      [0.15, 560, 180, 220], [0.5, 520, 200, 240], [0.85, 520, 160, 190], [1.57, 600, 190, 240], [2.6, 560, 180, 220],
    ];
    for (let i = 0; i < CLOUDS.length; i++) {
      const [a, d, y, w] = CLOUDS[i];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      m.position.set(Math.cos(a) * d, y, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m); R.add(m);
    }

    // ---- ground, river, quays (static batch) ----
    const b = new Batch();
    // HD painted textures (textures.md 5.1/5.2); every material is two-tone via lam() (shade.ts)
    M.grass = lam("grassHD", () => ({ map: grassHD() }));
    M.cobble = lam("cobbleHD", () => ({ map: cobbleHD() }));
    M.wall = lam("wallHD", () => ({ map: stoneHD("wallHD", ["#c9bcaa", "#bfb19f", "#d1c5b4", "#b8aa97"], "#958776") }));
    M.cope = lam("copeHD", () => ({ map: stoneHD("copeHD", ["#e6dccd", "#ddd3c3", "#ece4d6", "#d6cbba"], "#aea293") }));
    M.granite = lam("graniteHD", () => ({ map: stoneHD("graniteHD", ["#b9b3a8", "#a8a29a", "#c4beb2", "#9d978c"], "#8a8378") }));
    // iron: a coloured dark (navy, L* 16-22 in shade, never black) with one soft metal highlight (lighting.md 9.3)
    M.iron = twoTone(new THREE.MeshPhongMaterial({ color: "#3d414c", specular: "#8a8a8a", shininess: 60 }), 0.15);
    M.wood = lam("woodHD", () => ({ map: beamHD() })); // v4-§8: beam() lama → beamHD (serat + sambungan)
    M.bed = lam("bed", () => ({ map: bed() }));
    M.sand = lam("sand", () => ({ map: sandHD() })); // v4: textured sand (was flat #e2c992 — the "empty orange ground")
    M.road = lam("road", () => ({ map: sandHD(), color: "#b98d5f" })); // sandHD tinted darker for the desert road
    M.planks = lam("planksHD", () => ({ map: planksHD() })); // v4: crate / water-tower tank (was flat wood)
    M.cactus = lam("cactus", () => ({ color: "#4f7d3c" }));
    M.sack = lam("sack", () => ({ map: sackTex() })); // v4: burlap cement sack, CEMENT stencil
    M.dirt = lam("dirtHD", () => ({ map: dirtHD() })); // v4-§8: tanah galian bertekstur (was flat #8a6a4a — piramida gelap f1070)
    M.lamp = lam("lamp", () => ({ color: "#ffe2b0", emissive: "#ff9a3c", emissiveIntensity: 0.5 }));
    for (const s of [-1, 1]) {
      const zn = s * 30, zf = s * 900;
      b.add(s < 0 ? quadUp(-900, 900, zf, zn, 450, 217.5) : quadUp(-900, 900, zn, zf, 450, 217.5), M.grass);
      b.add(s < 0 ? quadUp(-160, 160, -36.5, -30, 80, 1.625, 0.012) : quadUp(-160, 160, 30, 36.5, 80, 1.625, 0.012), M.cobble);
      b.add(s < 0 ? quadUp(-6, 6, -170, -36.5, 3, 33.375, 0.012) : quadUp(-6, 6, 36.5, 170, 3, 33.375, 0.012), M.cobble);
      // embankment wall facing the river, parapet with a gap for the bridge
      b.add(s < 0 ? wallQuad(-900, 900, -30, 1) : wallQuad(900, -900, 30, -1), M.wall);
      for (const [x0, x1] of [[-600, -4.6], [4.6, 600]]) b.add(boxGeo(V(x0, D0, s < 0 ? -30.5 : 30), V(x1, D0 + 0.75, s < 0 ? -30 : 30.5), 2), M.cope);
      b.add(boxGeo(V(-600, D0 - 0.05, s < 0 ? -30.6 : 29.4), V(600, D0 + 0.02, s < 0 ? -29.4 : 30.6), 2), M.cope);
    }
    b.add(quadUp(-900, 900, -30, 30, 225, 7.5, -0.6 - D0), M.bed);
    // ---- the granite arch bridge (static): piers, deck slab, roadway, parapets, lamp posts, flag poles ----
    for (const zc of PIERS) b.add(boxGeo(V(-2.8, 0, zc - 0.9), V(2.8, 5.4, zc + 0.9), 2), M.granite);
    b.add(boxGeo(V(-2.5, 5.4, -30), V(2.5, D0, 30), 2), M.granite); // deck slab
    b.add(quadUp(-2.5, 2.5, -30, 30, 1.25, 15, 0.01), M.cobble); // roadway on the deck
    for (const sx of [-1, 1]) {
      b.add(boxGeo(V(sx * 2.5, D0, -30), V(sx * 2.78, D0 + 1.0, 30), 2), M.granite); // parapet
      b.add(boxGeo(V(sx * 2.45, D0 + 1.0, -30), V(sx * 2.83, D0 + 1.15, 30), 2), M.cope); // coping
      for (const zc of ARCH_CENTERS) { // lamp posts on the parapet
        b.add(boxGeo(V(sx * 2.55, D0 + 1.15, zc - 0.06), V(sx * 2.67, D0 + 3.1, zc + 0.06), 1), M.iron);
        b.add(boxGeo(V(sx * 2.5, D0 + 3.1, zc - 0.16), V(sx * 2.72, D0 + 3.4, zc + 0.16), 1), M.lamp);
      }
      for (const zc of [-29, 29]) b.add(boxGeo(V(sx * 2.55, D0, zc - 0.05), V(sx * 2.65, D0 + 4.0, zc + 0.05), 1), M.iron); // flag poles
    }
    b.build(R);
    // arch plates (extruded, rotated into the z-y plane): the outer stone faces of the bridge
    for (const zc of ARCH_CENTERS) for (const sx of [1, -1]) {
      const m = new THREE.Mesh(archGeo, M.granite);
      m.rotation.y = Math.PI / 2;
      m.position.set(sx > 0 ? 2.1 : -2.5, 0, zc);
      m.castShadow = true; m.receiveShadow = true;
      R.add(m);
    }
    buildTown(R, kit, sightLines());

    // ---- Arizona desert east of town: sand (split so the river/canal stays open), dirt road, rocks,
    // dry bushes, Lake Havasu houses, ranch fence; a distant farmhouse far south-east ----
    const db = new Batch();
    db.add(quadUp(140, 900, -60, -30, 190, 7.5, 0.012), M.sand);
    db.add(quadUp(140, 900, 30, 170, 190, 35, 0.012), M.sand);
    db.add(quadUp(148, 212, 55, 65, 16, 2.5, 0.014), M.road); // desert road the truck drives on
    db.build(R);
    const dj = (n: number) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
    // rocks scattered across the desert (deterministic jitter so every render matches)
    {
      const rb = new Batch();
      for (let k = 0; k < 14; k++) {
        const x = 152 + dj(k + 3) * 110, z = k % 2 ? -52 + dj(k + 11) * 18 : 40 + dj(k + 17) * 120;
        const s = 0.5 + dj(k + 29) * 1.6;
        rb.add(boxGeo(V(x - s / 2, D0 - 0.25, z - s / 2), V(x + s / 2, D0 - 0.25 + s * 0.7, z + s / 2), 2), M.granite);
      }
      rb.build(R);
    }
    for (let k = 0; k < 10; k++) {
      const o = kitClone(kit, "plant_bush", 0.8 + dj(k + 50) * 0.7);
      if (!o) continue;
      const z = k % 2 ? -48 + dj(k + 61) * 14 : 42 + dj(k + 71) * 110;
      o.position.set(155 + dj(k + 81) * 100, D0, z); o.rotation.y = dj(k + 91) * 6; R.add(o);
    }
    // Lake Havasu City houses under construction (shot 5 wide)
    {
      const hb = new Batch();
      house(hb, 188, 80, Math.PI / 2, 8, 7, 6, 0);
      house(hb, 208, 96, -Math.PI / 2, 9, 8, 6, 0);
      house(hb, 170, 98, 0, 8, 7, 5, 0);
      house(hb, 254, 143, -Math.PI / 2, 9, 8, 7, 0); // distant farmhouse far south-east
      hb.build(R);
    }
    // wooden fence along the desert's west + south edges (ranch fence)
    {
      const fence = new Batch();
      const post = (x: number, z: number) => fence.add(boxGeo(V(x - 0.06, D0, z - 0.06), V(x + 0.06, D0 + 1.1, z + 0.06), 1), M.wood);
      for (let z = 48; z <= 94; z += 3.25) {
        post(149.5, z);
        if (z + 3.25 <= 94.01) for (const [y0, y1] of [[0.55, 0.67], [0.9, 1.02]] as const)
          fence.add(boxGeo(V(149.45, D0 + y0, z), V(149.55, D0 + y1, z + 3.25), 1), M.wood);
      }
      for (let x = 150; x <= 208; x += 3.25) {
        post(x, 47.5);
        if (x + 3.25 <= 208.01) for (const [y0, y1] of [[0.55, 0.67], [0.9, 1.02]] as const)
          fence.add(boxGeo(V(x, D0 + y0, 47.45), V(x + 3.25, D0 + y1, 47.55), 1), M.wood);
      }
      fence.build(R);
    }
    // LAKE HAVASU sign at the desert gate (double-sided: readable from the town side and the desert side)
    const havasuTex = ctex("havasuSign", 700, 300, (g) => {
      g.fillStyle = "#8a5a3a"; g.fillRect(0, 0, 700, 300);
      g.fillStyle = "#f6ecd2"; g.fillRect(14, 14, 672, 272);
      g.fillStyle = "#2e2a36"; g.font = "bold 96px serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("LAKE HAVASU", 350, 118);
      g.font = "bold 52px serif"; g.fillText("CITY • ARIZONA", 350, 218);
    });
    const havasuBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.73),
      new THREE.MeshBasicMaterial({ map: havasuTex, color: 0xe6e6e6, side: THREE.DoubleSide }));
    havasuBoard.layers.set(NOINK);
    havasuBoard.position.set(GATE[0], D0 + 1.9, GATE[2]); havasuBoard.rotation.y = -Math.PI / 2;
    const havasuBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.79, 1.76), M.wood);
    havasuBack.position.set(GATE[0] + 0.04, D0 + 1.9, GATE[2]);
    const havasuPost = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 0.12), M.wood);
    havasuPost.position.set(GATE[0], D0 + 1.15, GATE[2]);
    R.add(havasuBoard, havasuBack, havasuPost);
    // ---- v4 desert density: saguaro cacti + ARIZONA sign + water tower + crates + route-board posts ----
    // (the twist must read as DESERT: cactus + textured sand + written signs — L 05:03 + 05:32 per-object texture)
    // Cactus placement (frame math, 05:36): (158,47) sits on the S10a sightline BEHIND the men (background cactus
    // between them) — the first spot (146,54) covered the engineer; (168,68)/(200,68) sit NORTH of the truck road
    // (z 55..65) so they read in the S6a background instead of colliding with the tracking camera path (z 52).
    {
      const cb = new Batch();
      const cactus = (x: number, z: number, s: number) => {
        const T = 0.55 * s, H = 2.6 * s;
        cb.add(boxGeo(V(x - T / 2, D0, z - T / 2), V(x + T / 2, D0 + H, z + T / 2), 2), M.cactus);
        for (const [sx, ay] of [[-1, D0 + H * 0.45], [1, D0 + H * 0.58]] as const) {
          const ax0 = x + sx * T / 2, ax1 = x + sx * (T / 2 + 0.75 * s);
          cb.add(boxGeo(V(Math.min(ax0, ax1), ay, z - T * 0.3), V(Math.max(ax0, ax1), ay + T * 0.62, z + T * 0.3), 2), M.cactus);
          const vx = x + sx * (T / 2 + 0.58 * s);
          cb.add(boxGeo(V(vx - T * 0.3, ay, z - T * 0.3), V(vx + T * 0.3, ay + 1.05 * s, z + T * 0.3), 2), M.cactus);
        }
      };
      // kept off the truck road (z 55..65, x 148..212) and away from houses/fence/signs
      for (const [x, z, s] of [[158, 47, 1.1], [168, 68, 0.9], [180, 68, 1.25], [178, 72, 1.0], [192, 70, 0.85],
        [200, 68, 1.15], [215, 75, 1.3], [160, 100, 1.0], [195, 100, 0.9], [170, 110, 1.2]] as const) cactus(x, z, s);
      cb.build(R);
    }
    // ARIZONA sign at the desert gate (double-sided, like the Havasu sign)
    const arizTex = ctex("arizonaSign", 700, 300, (g) => {
      g.fillStyle = "#8a5a3a"; g.fillRect(0, 0, 700, 300);
      g.fillStyle = "#f6ecd2"; g.fillRect(14, 14, 672, 272);
      g.fillStyle = "#2e2a36"; g.font = "bold 110px serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("ARIZONA", 350, 118);
      g.font = "bold 52px serif"; g.fillText("LONDON BRIDGE • 2 MI", 350, 218);
    });
    const arizBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.73),
      new THREE.MeshBasicMaterial({ map: arizTex, color: 0xe6e6e6, side: THREE.DoubleSide }));
    arizBoard.layers.set(NOINK);
    arizBoard.position.set(152, D0 + 1.9, 49.5); arizBoard.rotation.y = -Math.PI / 2;
    const arizBack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.79, 1.76), M.wood);
    arizBack.position.set(152.04, D0 + 1.9, 49.5);
    R.add(arizBoard, arizBack);
    for (const pz of [49.0, 50.0]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 0.12), M.wood); p.position.set(152, D0 + 1.15, pz); R.add(p); }
    // water tower (200, 90): 4 legs + planks tank + iron roof cap + WATER board on the road-facing side
    {
      const wb = new Batch();
      for (const [dx, dz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]] as const)
        wb.add(boxGeo(V(200 + dx - 0.12, D0, 90 + dz - 0.12), V(200 + dx + 0.12, D0 + 5.2, 90 + dz + 0.12), 2), M.wood);
      for (const y0 of [2.2, 4.0]) {
        wb.add(boxGeo(V(198.9, D0 + y0, 88.9), V(201.1, D0 + y0 + 0.18, 89.1), 2), M.wood);
        wb.add(boxGeo(V(198.9, D0 + y0, 90.9), V(201.1, D0 + y0 + 0.18, 91.1), 2), M.wood);
      }
      wb.add(boxGeo(V(198.4, D0 + 5.2, 88.4), V(201.6, D0 + 7.8, 91.6), 2), M.planks);
      wb.add(boxGeo(V(198.2, D0 + 7.8, 88.2), V(201.8, D0 + 8.1, 91.8), 2), M.iron);
      wb.build(R);
    }
    const waterTex = ctex("waterSign", 500, 200, (g) => {
      g.fillStyle = "#3b3f52"; g.fillRect(0, 0, 500, 200);
      g.fillStyle = "#f6ecd2"; g.font = "bold 104px serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("WATER", 250, 108);
    });
    const waterBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.64),
      new THREE.MeshBasicMaterial({ map: waterTex, color: 0xe6e6e6 }));
    waterBoard.layers.set(NOINK);
    waterBoard.position.set(200, D0 + 6.5, 88.32); waterBoard.rotation.y = Math.PI;
    R.add(waterBoard);
    // wooden crates beside the bet table (the cheque sits on the big crate, shot 5)
    {
      const cb = new Batch();
      cb.add(boxGeo(V(170.75, D0, 68.75), V(171.65, D0 + 0.9, 69.65), 2), M.planks);
      cb.add(boxGeo(V(171.9, D0, 68.9), V(172.5, D0 + 0.55, 69.5), 2), M.planks);
      cb.build(R);
    }
    // v4-§8 D6: construction-yard cluster di sightline S5a — gurun kosong di f150 (bidang oranye
    // datar ~60% frame) diisi tumpukan papan + rangka rumah setengah jadi + gerobak; 2 pekerja
    // ditambah di cast.ts (t<5,77, hanya S5a). Statis (terlihat juga di latar S6a/S4b — wajar:
    // ini halaman konstruksi di tepi jalan gurun, bukan prop khusus shot).
    {
      const cy = new Batch();
      cy.add(boxGeo(V(165.2, D0, 61.7), V(166.8, D0 + 0.18, 62.3), 2), M.planks); // tumpukan papan lapis 1
      cy.add(boxGeo(V(165.4, D0 + 0.18, 61.8), V(166.6, D0 + 0.36, 62.2), 2), M.planks); // lapis 2
      cy.add(boxGeo(V(165.5, D0 + 0.36, 61.9), V(166.5, D0 + 0.54, 62.1), 2), M.planks); // lapis 3
      for (const [px, pz] of [[173.2, 66], [174.8, 66], [173.2, 67.6], [174.8, 67.6]] as const) // rangka rumah: 4 tiang
        cy.add(boxGeo(V(px - 0.06, D0, pz - 0.06), V(px + 0.06, D0 + 2.4, pz + 0.06), 1), M.wood);
      cy.add(boxGeo(V(173.2, D0 + 2.4, 65.94), V(174.8, D0 + 2.55, 66.06), 1), M.wood); // balok atas (z=66)
      cy.add(boxGeo(V(173.2, D0 + 2.4, 67.54), V(174.8, D0 + 2.55, 67.66), 1), M.wood); // balok atas (z=67,6)
      cy.add(boxGeo(V(173.94, D0 + 2.4, 66), V(174.06, D0 + 2.55, 67.6), 1), M.wood); // balok silang
      cy.build(R);
      const cart = kitClone(kit, "cart", 1.1); // gerobak Kenney di tepi jalan (162, 58)
      if (cart) { cart.position.set(162, D0, 58); cart.rotation.y = -0.5; R.add(cart); }
    }
    // route-board posts (the fxRoute board hangs between them, shot 5)
    for (const px of [183.2, 186.8]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.14), M.wood);
      p.position.set(px, D0 + 0.55, 75); p.castShadow = true; R.add(p);
    }
    // shot-7 foreground: material pile flanking the reveal diagram (visible ONLY in shot 7 —
    // the pile would sit mid-deck in other shots; toggled in update() like saleSign/digPiles)
    {
      const g1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), M.granite);
      g1.position.set(0.9, D0 + 0.35, 10);
      const g2 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.7, 0.6), M.granite);
      g2.position.set(0.9, D0 + 1.05, 10);
      const sk = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.9), M.sack);
      sk.position.set(-0.9, D0 + 0.275, 9.5);
      this.diagProps.add(g1, g2, sk);
      this.diagProps.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
      this.diagProps.visible = false;
      R.add(this.diagProps);
    }
    // granite block stack near the south bridge end (construction material, shot 7)
    {
      const gb = new Batch();
      gb.add(boxGeo(V(3.2, D0, 32.4), V(4.4, D0 + 0.7, 33.4), 2), M.granite);
      gb.add(boxGeo(V(3.4, D0 + 0.7, 32.6), V(4.2, D0 + 1.4, 33.2), 2), M.granite);
      gb.build(R);
    }
    // DIJUAL sign at the square (shot 4 only): "Kota London pun memutuskan menjualnya" — $2.460.000 (STUDY.md)
    const saleTex = ctex("saleSign", 700, 520, (g) => {
      g.fillStyle = "#f6ecd2"; g.fillRect(0, 0, 700, 520);
      g.strokeStyle = "#241726"; g.lineWidth = 14; g.strokeRect(14, 14, 672, 492);
      g.fillStyle = "#2e2a36"; g.font = "bold 130px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("DIJUAL", 350, 150);
      g.font = "bold 84px Arial, sans-serif"; g.fillText("$2.460.000", 350, 290);
      g.font = "bold 44px Arial, sans-serif"; g.fillText("LONDON BRIDGE • 1968", 350, 410);
    });
    const saleBoard = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.04),
      new THREE.MeshBasicMaterial({ map: saleTex, color: 0xe6e6e6 }));
    saleBoard.layers.set(NOINK);
    // v4-§8 D4: rot.y=π menghadap utara, menjauhi kamera S4a (z=48) — yang terlihat = punggung
    // kayu kosong (f600). rot.y=0 menghadap selatan (kamera); saleBack + tiang ke z=39,96.
    saleBoard.position.set(5, D0 + 1.62, 40); saleBoard.rotation.y = 0;
    const saleBack = new THREE.Mesh(new THREE.BoxGeometry(1.46, 1.1, 0.06), M.wood);
    saleBack.position.set(5, D0 + 1.62, 39.96);
    this.saleSign.add(saleBoard, saleBack);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.15, 0.12), M.wood); p.position.set(5 + s * 0.52, D0 + 1.07, 39.96); this.saleSign.add(p); }
    this.saleSign.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    this.saleSign.visible = false;
    R.add(this.saleSign);
    // canal-digging dirt piles + trench east of the bridge (shot 8 only)
    {
      // v4-§8r3: timbunan DITINGGIKAN (scale y 0,55→0,85 — sisi curam tangkap matahari,
      // terbaca cokelat; r2: terlalu datar 0,57 m, menyatu dgn pelat abu-abu) + ubin
      // tanah diperkasar (tile 1,5→4 — blotch cokelat ~1 m terlihat, spt quad r1)
      for (const [x, z, r] of [[18, 12, 1.3], [23, 15, 1.0], [14, 18, 0.9]] as const) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r, r * 0.8, 12), M.dirt);
        cone.position.set(x, D0 + r * 0.34, z); // alas tetap di D0 setelah scale y 0,85
        cone.scale.set(1.35, 0.85, 1.35);
        cone.castShadow = true; cone.receiveShadow = true;
        this.digPiles.add(cone);
        for (const [dx, dz, s] of [[0.9, 0.5, 0.45], [-0.8, 0.7, 0.38], [0.2, -0.95, 0.42]] as const) {
          const rock = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.7, s), M.granite);
          rock.position.set(x + dx * r, D0 + s * 0.3, z + dz * r);
          rock.rotation.y = (x * 7 + z * 13 + dx * 31) % 1.2; rock.rotation.x = 0.25; rock.rotation.z = -0.15; // v4-§8r2: batu lebih besar + miring multi-sumbu (bukan papan datar)
          this.digPiles.add(rock);
        }
      }
      const trench = new THREE.Mesh(boxGeo(V(10, 0, 6), V(40, D0 + 0.014, 20), 4), M.dirt); // v4-§8r2: tebing kanal PADAT (bukan pelat mengambang); z 6..20 menutup semua kerucut (z 12/15/18) + alasnya di garis air; v4-§8r3: tile 1,5→4 (blotch cokelat terlihat)
      trench.receiveShadow = true;
      this.digPiles.add(trench);
    }
    this.digPiles.visible = false;
    R.add(this.digPiles);

    // water: its own mesh so the ripples can drift
    // river: depression-angle gradient + sparse marks (textures.md 5.2 #4), sun visibility captured for the bridge shadow
    const wNear = waterNear(), wFar = waterFar();
    for (const t of [wNear, wFar]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.needsUpdate = true; }
    this.WU = {
      wNearC: { value: new THREE.Color() }, wMidC: { value: new THREE.Color() }, wFarC: { value: new THREE.Color() },
      wCrest: { value: new THREE.Color() }, wTrough: { value: new THREE.Color() }, wGlint: { value: new THREE.Color() },
      wShade: { value: new THREE.Vector3(0.5, 0.56, 0.72) }, wNearTex: { value: wNear }, wFarTex: { value: wFar }, wTime: { value: 0 },
    };
    const waterM = new THREE.MeshLambertMaterial({ color: 0xffffff });
    waterM.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.WU);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", WATER_DECL)
        .replace("#include <map_fragment>", WATER_COL)
        .replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.directDiffuse = diffuseColor.rgb * mix(wShade, vec3(1.0), sunVis);\n  reflectedLight.indirectDiffuse = vec3(0.0);");
    };
    waterM.customProgramCacheKey = () => "river1";
    const wm = new THREE.Mesh(quadUp(-900, 900, -30, 30, 1, 1, -D0), waterM);
    wm.receiveShadow = true;
    R.add(wm);

    // ---- flags on the bridge abutments (waved every frame by poseBridge) ----
    const flagM = lam("flagM", () => ({ map: flagTex(), side: THREE.DoubleSide }));
    for (const [x, zc] of [[-2.6, -29], [2.6, -29], [-2.6, 29], [2.6, 29]] as const) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.0, 12, 1), flagM);
      f.position.set(x, D0 + 3.6, zc); f.castShadow = true; f.frustumCulled = false;
      this.flags.push(f); R.add(f);
    }
    // chimney smoke
    const smokeT = smokeTex();
    for (const [top, n] of [[[-22, D0 + 30.6, -77], 7], [[-80, D0 + 24.6, 93], 6]] as const)
      for (let k = 0; k < n; k++) {
        const mat = new THREE.MeshLambertMaterial({ map: smokeT, transparent: true, depthWrite: false });
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
        m.layers.set(NOINK);
        this.smoke.push({ m, mat, top: top as unknown as V3, k: k / n }); R.add(m);
      }
    // the CAM agent's near framing objects: built once, never passed through the sight-line filter, toggled per frame
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }

  /** camera-relative sun, frozen per shot: the shot's mean view direction turned by az toward screen right, lifted by el */
  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const ss = s as ShotDef & { sunAz?: number; sunEl?: number };
    const az = THREE.MathUtils.degToRad(ss.sunAz ?? SUN_SHOT[id]?.az ?? L.az), el = THREE.MathUtils.degToRad(ss.sunEl ?? SUN_SHOT[id]?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az); // screen right = (-fz, fx)
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], b = bridgeState(id, t), L = LIGHTS[s.light];
    // ---- camera ----
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK); // sky, clouds, smoke and sun sprites live on the no-ink layer but are still rendered
    // ---- light rig (lighting.md 9.4): camera-relative sun frozen per shot, two-tone uniforms, shadow fit ----
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30); // el 7: 2 m cards throw ~16 m shadows, houses much longer
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0; // not used by the two-tone shading
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    // ---- sky, fog (colour = horizon colour, linear fogNear -> fogFar), sun disc + halo, clouds ----
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.visible = s.light !== "night";
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
    }
    // ---- river colours (on-screen targets, tone-map-inverted) ----
    const W = this.WU, wc = K.water;
    untone(wc.near, W.wNearC.value); untone(wc.mid, W.wMidC.value); untone(wc.far, W.wFarC.value);
    untone(wc.crest, W.wCrest.value); untone(wc.trough, W.wTrough.value); untone(wc.glint, W.wGlint.value);
    W.wShade.value.set(...wc.shade); W.wTime.value = t;
    // ---- foreground framing objects: inside their frames AND their own shot (so a crossfade layer never shows them) ----
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;
    // ---- bridge flags + shot-toggled props ----
    this.poseBridge(t);
    this.saleSign.visible = id === 4; // DIJUAL sign only in the sale shot
    this.digPiles.visible = id === 8; // dirt piles + trench only while the canal is dug
    this.diagProps.visible = id === 7; // v4: material pile only flanking the reveal diagram
    for (const sm of this.smoke) {
      const u = (t * 0.11 + sm.k) % 1, sz = 3 + u * 9;
      sm.m.position.set(sm.top[0] - u * 18, sm.top[1] + u * 13 + u * u * 4, sm.top[2] + u * 3);
      sm.m.scale.set(sz, sz, 1); sm.m.quaternion.copy(cam.quaternion);
      sm.mat.opacity = 0.85 * (1 - u) ** 1.2;
    }
    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, b, { pos: cam.position, right });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "golden" ? "#ffcf9e" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint); // legacy emissive card until the CHAR agent's cardShade lands
      a.mesh.castShadow = L.actorShadow; // day: soft contact blobs instead (CHAR agent)
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e = this.fx(fi++);
      e.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e.use(!!p.soft);
      e.mesh.visible = true;
      e.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e.mesh.quaternion.copy(cam.quaternion); e.mesh.rotateZ(p.rot ?? 0); }
      e.mesh.scale.set(p.w, p.h, 1);
      fused.push(e);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e of fused) e.bind();
    return focus;
  }

  /** the bridge is static granite; only the abutment flags wave */
  private poseBridge(t: number) {
    for (const fl of this.flags) {
      const p = fl.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const u = (i % 13) / 12, y = i < 13 ? 0.5 : -0.5;
        p.setXYZ(i, -u * 1.7, y + 0.05 * u * Math.sin(t * 4 - u * 3), 0.24 * u * Math.sin(t * 5.5 - u * 5 + fl.position.z));
      }
      p.needsUpdate = true;
    }
  }
}

const WATER_DECL = `#include <common>
varying vec3 vWP;
uniform vec3 wNearC, wMidC, wFarC, wCrest, wTrough, wGlint, wShade;
uniform sampler2D wNearTex, wFarTex;
uniform float wTime;`;
const WATER_COL = `
  vec3 wV = vWP - cameraPosition;
  float wd = length(wV);
  float wDep = asin(clamp(-wV.y / wd, 0.0, 1.0));       // depression angle of the view ray
  float wf = 1.0 - smoothstep(0.0, 0.42, wDep);         // 1 at the horizon .. 0 at 24 deg down
  vec3 wc = mix(mix(wNearC, wMidC, smoothstep(0.0, 0.55, wf)), wFarC, smoothstep(0.55, 1.0, wf));
  vec2 wp = vWP.xz + vec2(0.35 * wTime, 0.0);           // slow river along +x
  vec4 mk = mix(texture2D(wNearTex, wp / 8.0), texture2D(wFarTex, wp / 40.0 + 0.37), smoothstep(25.0, 90.0, wd));
  wc = mix(wc, wTrough, mk.g * 0.6);
  wc = mix(wc, wCrest, mk.r * 0.7);
  wc = mix(wc, wGlint, mk.b * (0.3 + 0.5 * wf));
  diffuseColor.rgb = wc;`;

/** horizontal quad facing up at height D0 + dy covering x0..x1, z0..z1 (z0 < z1) */
function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, dy = 0) {
  const y = D0 + dy, g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
/** embankment wall from the river bed to the bank top at z, facing +z (dir 1) or -z (dir -1) */
function wallQuad(x0: number, x1: number, z: number, dir: number) {
  const g = new THREE.BufferGeometry(), y0 = -0.6, y1 = D0;
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y0, z, x1, y0, z, x1, y1, z, x0, y0, z, x1, y1, z, x0, y1, z], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(Array(6).fill([0, 0, dir]).flat(), 3));
  const u = Math.abs(x1 - x0) / 4, v = (y1 - y0) / 4;
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
