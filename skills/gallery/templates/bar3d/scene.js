// The bar in 3D: back wall, lit glass shelves, a bottle per project, a bartender, the counter.
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const SHELF_W = 6.4, SHELF_Z = -1.9, COUNTER_Y = 1.05, COUNTER_Z = 1.5;
const PROFILES = {
  daisy:     [[0, 0], [.16, 0], [.17, .04], [.17, .5], [.13, .6], [.06, .66], [.055, .82], [.065, .86], [.065, .9], [0, .9]],
  tulip:     [[0, 0], [.12, 0], [.19, .12], [.2, .3], [.14, .5], [.06, .58], [.05, .72], [.06, .76], [0, .76]],
  rose:      [[0, 0], [.11, 0], [.12, .04], [.12, .52], [.09, .6], [.04, .68], [.035, .95], [.045, .98], [0, .98]],
  sunflower: [[0, 0], [.19, 0], [.2, .03], [.2, .46], [.17, .5], [.07, .53], [.07, .64], [.08, .67], [0, .67]],
  bluebell:  [[0, 0], [.15, 0], [.16, .05], [.15, .36], [.1, .5], [.05, .56], [.045, .72], [.055, .75], [0, .75]],
  clover:    [[0, 0], [.2, 0], [.22, .06], [.22, .3], [.15, .4], [.07, .44], [.07, .52], [.0, .52]],
};
const GLYPHS = Object.keys(PROFILES);
const lathe = (pts, s = 1) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * s, y)), 40);
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

function labelTexture(title, kind, color) {
  // 1024 × 640 label; text stays in the middle 60%, which faces the camera, so the
  // curve of the bottle never bends or hides a letter.
  const W = 1024, H = 640, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#f4ead6"; g.fillRect(0, 0, W, H);
  g.strokeStyle = color; g.lineWidth = 14; g.strokeRect(150, 40, W - 300, H - 80);
  g.lineWidth = 4; g.strokeRect(168, 58, W - 336, H - 116);
  g.fillStyle = "#2e1b10"; g.textAlign = "center"; g.textBaseline = "middle";
  const maxW = W - 400, serif = (s) => `700 ${s}px "Cormorant Garamond", Georgia, serif`;
  const words = String(title).toUpperCase().split(/\s+/).filter(Boolean);
  const width = (l, s) => { g.font = serif(s); return g.measureText(l).width; };
  const fitSize = (ls, max) => { let s = max; while (s > 30 && ls.some((l) => width(l, s) > maxW)) s -= 2; return s; };
  let lines = [words.join(" ")], size = fitSize(lines, 150);
  if (size < 110 && words.length > 1) {
    for (let k = 1; k < words.length; k++) {
      const ls = [words.slice(0, k).join(" "), words.slice(k).join(" ")], s2 = fitSize(ls, 130);
      if (s2 > size) { lines = ls; size = s2; }
    }
  }
  g.font = serif(size);
  const lh = size * 1.02, block = lh * lines.length, y0 = H * .44 - block / 2 + lh / 2;
  lines.forEach((l, i) => g.fillText(l, W / 2, y0 + i * lh));
  g.font = '600 46px Inter, sans-serif'; g.fillStyle = "#8a6a4a";
  g.fillText(String(kind).toUpperCase().split("").join(" "), W / 2, H - 130);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}

function glowTexture() {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(.35, "rgba(255,255,255,.35)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function woodTexture(base, dark, vertical) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 512;
  const g = c.getContext("2d"); g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = dark; g.globalAlpha = 0.08 + (i % 5) * 0.03; g.lineWidth = 1 + (i % 3);
    g.beginPath(); const p = (i * 37) % 512;
    if (vertical) { g.moveTo(p, 0); g.bezierCurveTo(p + 12, 170, p - 12, 340, p + 6, 512); }
    else { g.moveTo(0, p); g.bezierCurveTo(170, p + 10, 340, p - 10, 512, p + 4); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function createBar(canvas, { items, accent, reduced, topInset = () => 0 }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.3;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#140a06");
  scene.fog = new THREE.Fog("#140a06", 9, 18);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
  const accentC = new THREE.Color(accent);

  // Reflections: a small warm room baked into an environment map.
  const pm = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: "#2a1810", side: THREE.BackSide })));
  [[0, 4, 0, "#ffe2b0", 6], [-4, 1, -2, accent, 3], [4, 2, 3, "#ffd9a0", 4]].forEach(([x, y, z, col, s]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s * .4), new THREE.MeshBasicMaterial({ color: col }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m);
  });
  scene.environment = pm.fromScene(envScene, 0.04).texture;

  // ---- room ---------------------------------------------------------------
  scene.add(new THREE.HemisphereLight("#ffdcb0", "#20100a", 0.55));
  const wallMat = new THREE.MeshStandardMaterial({ map: woodTexture("#3a2214", "#1a0d06", true), roughness: .8 });
  wallMat.map.repeat.set(8, 5);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), wallMat);
  wall.position.set(0, 6, SHELF_Z - .35); wall.receiveShadow = true; scene.add(wall);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: woodTexture("#2a160c", "#120804", false), roughness: .6 }));
  floor.material.map.repeat.set(10, 10); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 0); floor.receiveShadow = true; scene.add(floor);
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(SHELF_W + .4, 3.3), new THREE.MeshStandardMaterial({ color: "#1c1512", metalness: 1, roughness: .18 }));
  mirror.position.set(0, 2.3, SHELF_Z - .33); scene.add(mirror);
  const frameMat = new THREE.MeshStandardMaterial({ color: "#5b351d", roughness: .55 });
  [[0, 3.98, SHELF_W + .7, .14], [0, .66, SHELF_W + .7, .14]].forEach(([x, y, w, h]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, .12), frameMat); b.position.set(x, y, SHELF_Z - .28); scene.add(b); });
  [-1, 1].forEach((s) => { const b = new THREE.Mesh(new THREE.BoxGeometry(.14, 3.45, .12), frameMat); b.position.set(s * (SHELF_W / 2 + .28), 2.32, SHELF_Z - .28); scene.add(b); });

  const lampGlow = glowTexture();
  [-2.4, 0, 2.4].forEach((x) => {
    const spot = new THREE.SpotLight("#ffcf8f", 22, 9, .62, .55, 1.6);
    spot.position.set(x, 4.3, .1); spot.target.position.set(x * .8, 1.2, -1); spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0008;
    scene.add(spot, spot.target);
    if (x === 0) return; // the sign hangs in the middle
    const shade = new THREE.Mesh(new THREE.ConeGeometry(.28, .22, 24, 1, true), new THREE.MeshStandardMaterial({ color: "#1d130b", side: THREE.DoubleSide, metalness: .6, roughness: .4 }));
    shade.position.set(x, 4.4, .1); scene.add(shade);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, 1.2), new THREE.MeshBasicMaterial({ color: "#0a0a0a" }));
    cord.position.set(x, 5.1, .1); scene.add(cord);
    const bulb = new THREE.Sprite(new THREE.SpriteMaterial({ map: lampGlow, color: "#ffd28a", blending: THREE.AdditiveBlending, depthWrite: false }));
    bulb.scale.set(.5, .5, 1); bulb.position.set(x, 4.3, .1); scene.add(bulb);
  });

  // ---- shelves and bottles -------------------------------------------------
  const n = items.length, rows = n > 16 ? 3 : n > 7 ? 2 : 1;
  const SLOTS = [2.75, 1.8, 0.98];
  const rowY = rows === 3 ? SLOTS : rows === 2 ? SLOTS.slice(0, 2) : [SLOTS[1]];
  const perRow = Math.ceil(Math.max(n, 1) / rows);
  const ledMat = new THREE.MeshBasicMaterial({ color: accentC.clone().lerp(new THREE.Color("#fff"), .35) });
  const glassShelf = new THREE.MeshPhysicalMaterial({ color: "#d8e8e4", transparent: true, opacity: .35, roughness: .05, metalness: 0, clearcoat: 1 });
  const allRows = SLOTS; // spare shelves are stocked with dim bottles
  allRows.forEach((y) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(SHELF_W, .035, .55), glassShelf); s.position.set(0, y - .02, SHELF_Z); scene.add(s);
    const led = new THREE.Mesh(new THREE.BoxGeometry(SHELF_W, .012, .02), ledMat); led.position.set(0, y - .045, SHELF_Z + .26); scene.add(led);
    const p = new THREE.PointLight(accentC, 1.6, 3.2, 2); p.position.set(0, y - .2, SHELF_Z + .3); scene.add(p);
  });

  const bottles = [];
  const makeBottle = (item, i, filler) => {
    const glyph = PROFILES[item.glyph] ? item.glyph : GLYPHS[i % GLYPHS.length];
    const prof = PROFILES[glyph], g = new THREE.Group();
    const col = new THREE.Color(item.color);
    const glass = new THREE.MeshPhysicalMaterial({ color: filler ? col.clone().multiplyScalar(.6) : col.clone().lerp(new THREE.Color("#ffffff"), .55), transparent: true, opacity: filler ? .28 : .32, roughness: .04, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false });
    const liquid = new THREE.MeshStandardMaterial({ color: col, roughness: .25, emissive: col, emissiveIntensity: filler ? 0 : .3, transparent: true, opacity: filler ? .5 : .95 });
    const outer = new THREE.Mesh(lathe(prof), glass);
    const fill = prof.filter(([, y]) => y <= prof[prof.length - 1][1] * .62);
    const inner = new THREE.Mesh(lathe(fill.concat([[0, fill[fill.length - 1][1]]]), .9), liquid);
    inner.position.y = .01; inner.castShadow = true;
    const capY = prof[prof.length - 1][1], neckR = prof[prof.length - 2][0];
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(neckR * 1.15, neckR * 1.15, .06, 20), new THREE.MeshStandardMaterial({ color: filler ? "#3a2a1c" : "#2b1a10", metalness: .5, roughness: .4 }));
    cap.position.y = capY + .02;
    g.add(inner, outer, cap);
    let label = null;
    if (!filler) {
      const r = Math.max(...prof.slice(1, 4).map(([x]) => x)) * 1.015;
      const bodyTop = prof.find(([x, y]) => y > .1 && x < r * .9)?.[1] || .4;
      const h = Math.min(r * 2.4 / 1.6, bodyTop * .72);
      label = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 48, 1, true, -1.2, 2.4), new THREE.MeshStandardMaterial({ map: labelTexture(item.title, item.kind, item.color), roughness: .7, transparent: !!item.draft, opacity: item.draft ? .7 : 1 }));
      label.position.y = Math.max(.08 + h / 2, bodyTop * .48);
      g.add(label);
    }
    g.userData = { glyph, height: capY + .05 };
    return g;
  };

  items.forEach((item, i) => {
    const r = Math.floor(i / perRow), k = i % perRow, cnt = r < rows - 1 ? perRow : n - r * perRow;
    const x = -SHELF_W / 2 + SHELF_W * (k + .5) / cnt;
    const g = makeBottle(item, i, false);
    const sc = Math.min(1.35, .8 / g.userData.height); g.scale.set(sc * 1.35, sc, sc * 1.35);
    g.position.set(x, rowY[r], SHELF_Z);
    g.rotation.y = 0;
    if (item.draft) g.traverse((m) => { if (m.material) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity *= .82; } });
    scene.add(g);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, g.userData.height, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = g.userData.height / 2; g.add(hit);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: lampGlow, color: new THREE.Color(item.color), blending: THREE.AdditiveBlending, depthWrite: false, opacity: .55 }));
    halo.scale.set(1.1, 1.1, 1); halo.position.set(x, rowY[r] + .4, SHELF_Z - .25); scene.add(halo);
    bottles.push({ group: g, hit, halo, home: g.position.clone(), homeScale: g.scale.clone(), lift: 0, item, i });
  });

  // Dim stock, in the gaps and on spare shelves, so it reads as a real back bar.
  const FILL = ["#6b3b1e", "#3f5a3a", "#4a3b5c", "#7a5a1f", "#5a2a2a", "#2f4a5a", "#7b4a2a"];
  allRows.forEach((y, r) => {
    const taken = bottles.filter((b) => Math.abs(b.home.y - y) < .01).map((b) => b.home.x);
    for (let x = -SHELF_W / 2 + .3; x < SHELF_W / 2 - .2; x += .5) {
      if (taken.some((t) => Math.abs(t - x) < .7)) continue;
      const f = makeBottle({ glyph: GLYPHS[Math.abs(r * 7 + Math.round(x * 10)) % 6], color: FILL[Math.abs(Math.round(x * 13 + r)) % FILL.length] }, Math.abs(Math.round(x * 3)), true);
      f.scale.setScalar(Math.min(.82 / f.userData.height, .8 + ((Math.abs(Math.round(x * 31 + r * 7)) % 5) * .05)));
      f.position.set(x, y, SHELF_Z - .12); scene.add(f);
    }
  });

  // ---- counter, rail, stools ----------------------------------------------
  const topMat = new THREE.MeshStandardMaterial({ map: woodTexture("#8a5530", "#3a1f0e", false), roughness: .32, metalness: .05 });
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(12, .1, 1.1), topMat);
  counterTop.position.set(0, COUNTER_Y, COUNTER_Z); counterTop.receiveShadow = true; scene.add(counterTop);
  const frontMat = new THREE.MeshStandardMaterial({ map: woodTexture("#3d2212", "#160a04", true), roughness: .7 });
  frontMat.map.repeat.set(6, 1);
  const front = new THREE.Mesh(new THREE.BoxGeometry(12, COUNTER_Y, .1), frontMat);
  front.position.set(0, COUNTER_Y / 2, COUNTER_Z + .5); scene.add(front);
  const brass = new THREE.MeshStandardMaterial({ color: "#c9a04a", metalness: 1, roughness: .22 });
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 12, 16), brass);
  rail.rotation.z = Math.PI / 2; rail.position.set(0, .35, COUNTER_Z + .68); scene.add(rail);
  [-3, -1, 1, 3].forEach((x) => {
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(.26, .24, .09, 28), new THREE.MeshStandardMaterial({ color: "#6e1f1a", roughness: .5 }));
    seat.position.set(x, .78, COUNTER_Z + 1.25); seat.castShadow = true;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .78, 12), brass); post.position.set(x, .39, COUNTER_Z + 1.25);
    scene.add(seat, post);
  });
  const glass = new THREE.Mesh(lathe([[0, 0], [.07, 0], [.075, .005], [.085, .16], [0, .16]]), new THREE.MeshPhysicalMaterial({ color: "#fff", transparent: true, opacity: .3, roughness: .05, clearcoat: 1, side: THREE.DoubleSide }));
  glass.position.set(-1.1, COUNTER_Y + .05, COUNTER_Z - .1); scene.add(glass);

  // ---- bartender ------------------------------------------------------------
  const skin = new THREE.MeshStandardMaterial({ color: "#e2aa82", roughness: .6 });
  const shirt = new THREE.MeshStandardMaterial({ color: "#efe9df", roughness: .8 });
  const vest = new THREE.MeshStandardMaterial({ color: "#20232c", roughness: .6 });
  const tender = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.27, .55, 8, 20), shirt); torso.position.y = 1.2; torso.castShadow = true;
  const vestM = new THREE.Mesh(new THREE.CapsuleGeometry(.285, .42, 8, 20, 1), vest); vestM.position.y = 1.15; vestM.scale.set(1, 1, .92);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.2, 32, 24), skin); head.position.y = 1.86; head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(.205, 32, 16, 0, Math.PI * 2, 0, Math.PI * .52), new THREE.MeshStandardMaterial({ color: "#2a1a12", roughness: .9 }));
  hair.position.y = 1.88; hair.rotation.x = -.25;
  const bow = new THREE.Mesh(new THREE.TorusGeometry(.04, .02, 8, 16), new THREE.MeshStandardMaterial({ color: accentC, roughness: .5 }));
  bow.position.set(0, 1.6, .26); bow.scale.set(1.6, .8, .6);
  const eyes = [-.07, .07].map((x) => { const e = new THREE.Mesh(new THREE.SphereGeometry(.022, 12, 8), new THREE.MeshBasicMaterial({ color: "#1a1210" })); e.position.set(x, 1.89, .18); return e; });
  tender.add(torso, vestM, head, hair, bow, ...eyes);
  const arm = (side) => {
    const pivot = new THREE.Group(); pivot.position.set(side * .32, 1.5, 0);
    const up = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .42, 6, 12), shirt); up.position.y = -.26; up.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(.075, 16, 12), skin); hand.position.y = -.55;
    pivot.add(up, hand); pivot.rotation.z = side * .12; tender.add(pivot);
    return { pivot, hand };
  };
  const armL = arm(-1), armR = arm(1);
  let restX = SHELF_W / 2 + .75;
  tender.position.set(restX, 0, -.25);
  scene.add(tender);

  // ---- camera fit ------------------------------------------------------------
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const portrait = w / h < 1;
    camera.fov = portrait ? 52 : 38;
    restX = portrait ? SHELF_W / 2 + 1.6 : SHELF_W / 2 + .75; // on a phone he waits off to the side and walks in
    if (!tweens.length && served < 0) tender.position.x = restX;
    const halfW = portrait ? SHELF_W / 2 + .15 : restX + .85; // the bartender's arms stay in frame
    const dist = Math.max(7.2, halfW / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect)) + 2;
    camera.position.set(0, portrait ? 2.1 : 2.25, SHELF_Z + dist);
    // Pull back until the top of the back bar sits below the sign, so nothing overlaps.
    let d = dist;
    const top = new THREE.Vector3();
    camera.clearViewOffset();
    const place = () => {
      camera.position.set(0, portrait ? 2.1 : 2.25, SHELF_Z + d);
      camera.lookAt(0, 1.95, SHELF_Z); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      top.set(0, 4.06, SHELF_Z - .28).project(camera);
      return (1 - top.y) / 2 * h;
    };
    for (let k = 0; k < 30 && place() < topInset() + 10; k++) d += .35;
    // Slide the picture up (no change of angle) so the bar sits just under the sign.
    place(); top.set(-2.4, 4.62, .1).project(camera); // the lamps' tops
    const gap = (1 - top.y) / 2 * h - (topInset() + 16);
    if (gap > 0) camera.setViewOffset(w, h, 0, gap, w, h);
    scene.fog.near = d + 1; scene.fog.far = d + 12;
  };

  // ---- picking and projection ------------------------------------------------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const pick = (x, y) => {
    ndc.set((x / canvas.clientWidth) * 2 - 1, -(y / canvas.clientHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(bottles.map((b) => b.hit), false)[0];
    return hit ? bottles.findIndex((b) => b.hit === hit.object) : -1;
  };
  const v = new THREE.Vector3();
  const screenOf = (i, top = true) => {
    const b = bottles[i]; if (!b) return null;
    b.group.updateMatrixWorld();
    v.set(0, top === 'base' ? 0 : top ? b.group.userData.height : b.group.userData.height / 2, 0).applyMatrix4(b.group.matrixWorld).project(camera);
    return { x: (v.x + 1) / 2 * canvas.clientWidth, y: (1 - v.y) / 2 * canvas.clientHeight };
  };

  // ---- animation ----------------------------------------------------------------
  let hover = -1, anim = null, t0 = performance.now(), served = -1, moving = -1;
  const tweens = [];
  const tween = (ms, step) => new Promise((done) => { if (reduced) { step(1); return done(); } tweens.push({ start: performance.now(), ms, step, done }); });
  const handWorld = new THREE.Vector3();
  const serveSpot = () => new THREE.Vector3(camera.aspect < 1 ? -.35 : -.9, COUNTER_Y + .05, COUNTER_Z - .05);

  async function walkTo(x) {
    const from = tender.position.x; if (Math.abs(from - x) < .01) return;
    await tween(Math.min(900, 260 + Math.abs(from - x) * 160), (u) => { const e = ease(u); tender.position.x = from + (x - from) * e; tender.position.y = Math.abs(Math.sin(u * Math.PI * 4)) * .04; });
    tender.position.y = 0;
  }
  async function serve(i) {
    const b = bottles[i]; served = i; moving = i;
    await walkTo(b.home.x + (b.home.x > 0 ? -.45 : .45));
    const side = b.home.x > tender.position.x ? armR : armL;
    const reach = side === armR ? 1 : -1;
    await tween(320, (u) => { side.pivot.rotation.z = reach * (0.12 + ease(u) * 2.3); side.pivot.rotation.x = -ease(u) * .5; });
    const start = b.group.position.clone(), startS = b.group.scale.clone();
    await tween(260, (u) => { side.hand.getWorldPosition(handWorld); b.group.position.lerpVectors(start, handWorld.clone().add(new THREE.Vector3(0, -.15, .1)), ease(u)); });
    const dest = serveSpot();
    const carry = walkTo(camera.aspect < 1 ? .35 : -.1);
    await tween(300, (u) => { side.pivot.rotation.z = reach * (2.42 - ease(u) * 1.5); side.pivot.rotation.x = -.5 + ease(u) * .2; side.hand.getWorldPosition(handWorld); b.group.position.copy(handWorld).add(new THREE.Vector3(0, -.2, .12)); });
    await carry;
    const mid = b.group.position.clone();
    await tween(520, (u) => { const e = ease(u); b.group.position.lerpVectors(mid, dest, e); b.group.position.y += Math.sin(u * Math.PI) * .25; b.group.scale.copy(startS).multiplyScalar(1 + .3 * e); b.group.rotation.y = e * .25; side.pivot.rotation.z = reach * (.92 - e * .8); side.pivot.rotation.x = -.3 + e * .3; });
  }
  async function putBack() {
    const i = served; if (i < 0) return; const b = bottles[i]; served = -1; moving = i;
    const from = b.group.position.clone(), s0v = b.group.scale.clone();
    const walking = walkTo(b.home.x + (b.home.x > 0 ? -.45 : .45));
    await tween(780, (u) => { const e = ease(u); b.group.position.lerpVectors(from, b.home, e); b.group.position.y += Math.sin(u * Math.PI) * .5; b.group.scale.lerpVectors(s0v, b.homeScale, e); b.group.rotation.y = .25 * (1 - e); });
    await walking;
    moving = -1;
    await walkTo(restX);
  }

  function frame(now) {
    const t = (now - t0) / 1000;
    for (let k = tweens.length - 1; k >= 0; k--) {
      const tw = tweens[k], u = Math.min(1, (now - tw.start) / tw.ms);
      tw.step(u); if (u >= 1) { tweens.splice(k, 1); tw.done(); }
    }
    bottles.forEach((b, i) => {
      if (i === served || i === moving) { b.halo.visible = false; return; }
      const target = i === hover ? 1 : 0; b.lift += (target - b.lift) * .18;
      b.halo.material.opacity = .45 + b.lift * .5; b.halo.visible = true;
      { b.group.position.y = b.home.y + b.lift * .09; b.group.rotation.y = Math.sin(t * 1.5) * .06 * b.lift; }
    });
    if (!reduced) {
      head.rotation.y = Math.sin(t * .6) * .15; torso.scale.y = 1 + Math.sin(t * 1.8) * .008;
      if (!tweens.length && served < 0) { armR.pivot.rotation.z = .12 + Math.sin(t * 2.2) * .15; armR.pivot.rotation.x = -.6 - Math.sin(t * 2.2) * .1; }
      const blink = (t % 4.3) < .12 ? .1 : 1; eyes.forEach((e) => (e.scale.y = blink));
    }
    renderer.render(scene, camera);
    anim = requestAnimationFrame(frame);
  }
  fit();
  anim = requestAnimationFrame(frame);

  return {
    pick, screenOf, serve, putBack, resize: fit,
    setHover(i) { hover = i; },
    busy: () => tweens.length > 0,
    count: bottles.length,
  };
}
