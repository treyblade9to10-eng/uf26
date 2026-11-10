// UF26 - stadium, sky, lighting, crowd, field
import * as THREE from './lib/three.min.js';
import { M } from './model.js';

export function fieldDims(n) {
  const t = (n - 3) / 7; // 3v3 -> 0, 10v10 -> 1
  return { L: Math.round(32 + t * 32), W: Math.round(22 + t * 15), E: Math.round(10 + t * 8) };
}
const rnd = (a, b) => a + Math.random() * (b - a);

function canvas(w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); return cv; }
function grassMaps(L, W, E) {
  const tot = L / 2 + E;
  const map = new THREE.CanvasTexture(canvas(2048, 1024, (x, w, h) => {
    const bands = Math.round((tot * 2 + 12) / 4);
    for (let i = 0; i < bands; i++) {
      const g = x.createLinearGradient(0, 0, 0, h);
      const a = i % 2 ? ['#2f7329', '#357a2e'] : ['#3a8233', '#408938'];
      g.addColorStop(0, a[0]); g.addColorStop(0.5, a[1]); g.addColorStop(1, a[0]);
      x.fillStyle = g; x.fillRect(i * w / bands, 0, w / bands + 1, h);
    }
    const img = x.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 22; d[i] += n * 0.5; d[i + 1] += n; d[i + 2] += n * 0.3; }
    x.putImageData(img, 0, 0);
    // a little wear down the middle
    for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(120,100,60,${Math.random() * 0.05})`; x.beginPath(); x.ellipse(w / 2 + (Math.random() - 0.5) * w * 0.7, h / 2 + (Math.random() - 0.5) * h * 0.35, rnd(10, 60), rnd(6, 24), 0, 0, 7); x.fill(); }
  }));
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  // tiled normal map from noise -> blades catch the light
  const nm = new THREE.CanvasTexture(canvas(256, 256, (x, w, h) => {
    const hgt = new Float32Array(w * h); for (let i = 0; i < hgt.length; i++) hgt[i] = Math.random();
    for (let p = 0; p < 2; p++) for (let y = 0; y < h; y++) for (let k = 0; k < w; k++) { const i = y * w + k; hgt[i] = (hgt[i] * 2 + hgt[y * w + (k + 1) % w] + hgt[((y + 1) % h) * w + k]) / 4; }
    const img = x.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let k = 0; k < w; k++) {
      const i = y * w + k, dx = hgt[y * w + (k + 1) % w] - hgt[y * w + (k + w - 1) % w], dy = hgt[((y + 1) % h) * w + k] - hgt[((y + h - 1) % h) * w + k];
      img.data[i * 4] = 128 + dx * 600; img.data[i * 4 + 1] = 128 + dy * 600; img.data[i * 4 + 2] = 255; img.data[i * 4 + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  }));
  nm.wrapS = nm.wrapT = THREE.RepeatWrapping; nm.repeat.set(tot * 1.2, W * 0.6);
  return { map, nm };
}
function textTex(lines, w = 1024, h = 256, color = '#ffffff', font = 900) {
  const t = new THREE.CanvasTexture(canvas(w, h, (x) => {
    x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
    const sz = Math.min(h * 0.86, (w * 1.6) / Math.max(...lines.map((l) => l.length)));
    x.font = `${font} italic ${sz}px "Barlow Condensed", "Arial Black", sans-serif`;
    lines.forEach((l, i) => x.fillText(l, w / 2, h * (i + 0.5) / lines.length));
  }));
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildWorld(scene, dims, homeTeam, awayTeam, quality, renderer) {
  const { L, W, E } = dims, half = L / 2, tot = half + E, hi = quality === 'high';
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 38), THREE.MathUtils.degToRad(215));
  // sky
  const sky = new THREE.Sky(); sky.scale.setScalar(3000);
  const u = sky.material.uniforms;
  u.turbidity.value = 4.5; u.rayleigh.value = 1.2; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8; u.sunPosition.value.copy(sunDir);
  scene.add(sky);
  if (renderer) {
    const pm = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene(); const s2 = new THREE.Sky(); s2.scale.setScalar(1000); s2.material.uniforms.sunPosition.value.copy(sunDir); s2.material.uniforms.turbidity.value = 4.5; s2.material.uniforms.rayleigh.value = 1.2; envScene.add(s2);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 16), new THREE.MeshBasicMaterial({ color: '#3d6b35' })); ground.rotation.x = -Math.PI / 2; ground.position.y = -1; envScene.add(ground);
    scene.environment = pm.fromScene(envScene, 0.04).texture; scene.environmentIntensity = 0.38; pm.dispose();
  }
  scene.fog = new THREE.Fog('#bcd3e6', 140, 420);

  const hemi = new THREE.HemisphereLight('#dceeff', '#47603a', 0.45); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff1de', 2.3);
  sun.position.copy(sunDir).multiplyScalar(90);
  if (hi) {
    sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
    const s = sun.shadow.camera; s.left = -tot - 6; s.right = tot + 6; s.top = W / 2 + 14; s.bottom = -W / 2 - 14; s.near = 20; s.far = 220;
    sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.025; sun.shadow.radius = 2.5;
  }
  scene.add(sun); scene.add(sun.target);

  // ground + field
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(900, 700), M('#2f5f29', 1)); outer.rotation.x = -Math.PI / 2; outer.position.y = -0.03; outer.receiveShadow = true; scene.add(outer);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(tot * 2 + 30, W + 22), M('#336b2d', 1)); apron.rotation.x = -Math.PI / 2; apron.position.y = -0.015; apron.receiveShadow = true; scene.add(apron);
  const gm = grassMaps(L, W, E);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(tot * 2 + 12, W + 12), new THREE.MeshStandardMaterial({ map: gm.map, normalMap: gm.nm, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 1 }));
  grass.rotation.x = -Math.PI / 2; grass.receiveShadow = true; scene.add(grass);
  // end zones
  const ez = (cx, team, flip) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(E, W), new THREE.MeshStandardMaterial({ color: team.c1, transparent: true, opacity: 0.2, roughness: 1, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(cx, 0.006, 0); m.receiveShadow = true; scene.add(m);
    const name = team.name.split(' ').slice(-1)[0].toUpperCase();
    const t = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.85, E * 0.55), new THREE.MeshStandardMaterial({ map: textTex([name], 1024, 256, '#ffffff'), transparent: true, opacity: 0.55, depthWrite: false, roughness: 0.9 }));
    t.rotation.x = -Math.PI / 2; t.rotation.z = flip ? -Math.PI / 2 : Math.PI / 2; t.position.set(cx, 0.009, 0); t.receiveShadow = true; scene.add(t);
  };
  ez(-half - E / 2, homeTeam, false); ez(half + E / 2, awayTeam, true);
  // midfield logo
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.6), new THREE.MeshStandardMaterial({ map: textTex(['UF26'], 1024, 300), transparent: true, opacity: 0.38, depthWrite: false }));
  logo.rotation.x = -Math.PI / 2; logo.rotation.z = Math.PI; logo.position.y = 0.008; scene.add(logo);
  // lines
  const lineM = new THREE.MeshStandardMaterial({ color: '#f7f7f2', roughness: 0.75 });
  const line = (x1, z1, x2, z2, w = 0.12) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len + w, w), lineM);
    m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(z2 - z1, x2 - x1);
    m.position.set((x1 + x2) / 2, 0.012, (z1 + z2) / 2); m.receiveShadow = true; scene.add(m);
  };
  line(-tot, -W / 2, tot, -W / 2); line(-tot, W / 2, tot, W / 2);
  line(-tot, -W / 2, -tot, W / 2); line(tot, -W / 2, tot, W / 2);
  line(-half, -W / 2, -half, W / 2, 0.16); line(half, -W / 2, half, W / 2, 0.16);
  for (const bx of [-half + E * 0.9, half - E * 0.9]) { line(bx - 0.5, -0.5, bx + 0.5, 0.5, 0.1); line(bx - 0.5, 0.5, bx + 0.5, -0.5, 0.1); }
  const coneG = new THREE.ConeGeometry(0.17, 0.42, 16);
  for (const cx of [-tot, -half, half, tot]) for (const cz of [-W / 2, W / 2]) { const c = new THREE.Mesh(coneG, M('#ff6d1f', 0.5)); c.position.set(cx, 0.21, cz); c.castShadow = hi; scene.add(c); }

  // ---------- stands ----------
  const concrete = M('#9aa3ad', 0.95), seatM = M('#2a3446', 0.7);
  const seats = []; // [x, y, z, facing]
  const gap = hi ? 0.55 : 0.8;
  const zFront = W / 2 + 5.5, rowsMain = 12, standLen = tot * 2 + 18;
  for (let r = 0; r < rowsMain; r++) {
    const y = 0.6 + r * 0.48, z = zFront + r * 0.95;
    const step = new THREE.Mesh(new THREE.BoxGeometry(standLen, y, 0.95), r % 2 ? concrete : M('#8e97a2', 0.95));
    step.position.set(0, y / 2, z); step.receiveShadow = true; scene.add(step);
    for (let x = -standLen / 2 + 0.6; x < standLen / 2 - 0.6; x += gap) seats.push([x + rnd(-0.06, 0.06), y, z, Math.PI]);
  }
  const backZ = zFront + rowsMain * 0.95;
  const wall = new THREE.Mesh(new THREE.BoxGeometry(standLen, 9.5, 0.5), M('#3a4352', 0.9)); wall.position.set(0, 4.75, backZ + 0.2); wall.castShadow = hi; scene.add(wall);
  // roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(standLen + 2, 0.35, rowsMain * 0.95 + 4), M('#d9dee5', 0.5, { metalness: 0.3 }));
  roof.position.set(0, 10.6, backZ - (rowsMain * 0.95) / 2 - 1.5); roof.rotation.x = -0.06; roof.castShadow = hi; scene.add(roof);
  for (let x = -standLen / 2 + 4; x <= standLen / 2 - 4; x += 16) { const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 10.6, 10), M('#c9ced6', 0.4, { metalness: 0.4 })); col.position.set(x, 5.3, backZ - 0.4); scene.add(col); }
  // end stands
  for (const sx of [-1, 1]) {
    const x0 = sx * (tot + 7.5), len = W + 14;
    for (let r = 0; r < 7; r++) {
      const y = 0.5 + r * 0.45, x = x0 + sx * r * 0.95;
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.95, y, len), r % 2 ? concrete : M('#8e97a2', 0.95)); step.position.set(x, y / 2, 0); step.receiveShadow = true; scene.add(step);
      for (let z = -len / 2 + 0.6; z < len / 2 - 0.6; z += gap) seats.push([x, y, z + rnd(-0.06, 0.06), sx > 0 ? -Math.PI / 2 : Math.PI / 2]);
    }
  }
  // crowd (instanced)
  const fill = hi ? 0.82 : 0.6, people = seats.filter(() => Math.random() < fill);
  const N = people.length;
  const bodyG = new THREE.CapsuleGeometry(0.17, 0.3, 3, 8); bodyG.translate(0, 0.32, 0);
  const headG = new THREE.SphereGeometry(0.11, 10, 8); headG.translate(0, 0.72, 0);
  const bodies = new THREE.InstancedMesh(bodyG, new THREE.MeshStandardMaterial({ roughness: 0.85 }), N);
  const heads = new THREE.InstancedMesh(headG, new THREE.MeshStandardMaterial({ roughness: 0.6 }), N);
  const shirt = ['#ffffff', '#202329', '#e53935', '#1e88e5', '#fdd835', '#43a047', '#8e24aa', '#fb8c00', '#90a4ae', '#f06292'];
  const skins = ['#f1c9a5', '#e0b28a', '#c99872', '#a8714a', '#8d5a3b', '#5b3a24'];
  const tm = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
  const base = new Float32Array(N * 4);
  people.forEach(([x, y, z, f], i) => {
    const s = rnd(0.88, 1.08); sc.set(s, s, s); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), f + rnd(-0.3, 0.3));
    tm.compose(new THREE.Vector3(x, y, z), q, sc); bodies.setMatrixAt(i, tm); heads.setMatrixAt(i, tm);
    const r = Math.random(); bodies.setColorAt(i, col.set(r < 0.42 ? homeTeam.c1 : r < 0.6 ? awayTeam.c1 : shirt[(Math.random() * shirt.length) | 0]));
    heads.setColorAt(i, col.set(skins[(Math.random() * skins.length) | 0]));
    base[i * 4] = x; base[i * 4 + 1] = y; base[i * 4 + 2] = z; base[i * 4 + 3] = f;
  });
  bodies.castShadow = heads.castShadow = false; bodies.receiveShadow = heads.receiveShadow = hi;
  scene.add(bodies, heads);
  // LED ribbon + jumbotron
  const ledTex = new THREE.CanvasTexture(canvas(2048, 128, (x, w, h) => {
    x.fillStyle = '#0b0e14'; x.fillRect(0, 0, w, h);
    const items = ['UF26', homeTeam.name.toUpperCase(), 'ULTIMATE FRISBEE', awayTeam.name.toUpperCase()];
    x.font = '900 italic 84px "Barlow Condensed", "Arial Black", sans-serif'; x.textBaseline = 'middle';
    let px = 30; let k = 0;
    while (px < w) { const t = items[k % items.length]; x.fillStyle = k % 2 ? '#f2c14e' : '#ffffff'; x.fillText(t, px, h / 2 + 4); px += x.measureText(t).width + 90; x.fillStyle = '#d7263d'; x.fillRect(px - 55, h / 2 - 8, 16, 16); k++; }
  }));
  ledTex.colorSpace = THREE.SRGBColorSpace; ledTex.wrapS = THREE.RepeatWrapping; ledTex.repeat.set(standLen / 40, 1);
  const led = new THREE.Mesh(new THREE.PlaneGeometry(standLen, 0.9), new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false }));
  led.position.set(0, 0.45, zFront - 0.55); led.rotation.y = Math.PI; scene.add(led);
  const ledBack = new THREE.Mesh(new THREE.BoxGeometry(standLen, 0.95, 0.12), M('#14171d', 0.8)); ledBack.position.set(0, 0.47, zFront - 0.45); scene.add(ledBack);
  const sbCv = document.createElement('canvas'); sbCv.width = 512; sbCv.height = 256;
  const sbTex = new THREE.CanvasTexture(sbCv); sbTex.colorSpace = THREE.SRGBColorSpace;
  const setScore = (a, b, note = '') => {
    const x = sbCv.getContext('2d'); x.fillStyle = '#06080c'; x.fillRect(0, 0, 512, 256);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = homeTeam.c1; x.fillRect(0, 0, 256, 18); x.fillStyle = awayTeam.c1; x.fillRect(256, 0, 256, 18);
    x.font = '900 italic 46px "Barlow Condensed", "Arial Black", sans-serif'; x.fillStyle = '#fff';
    x.fillText(homeTeam.abbr, 128, 60); x.fillText(awayTeam.abbr, 384, 60);
    x.font = '900 italic 120px "Barlow Condensed", "Arial Black", sans-serif'; x.fillStyle = '#f2c14e'; x.fillText(a, 128, 160); x.fillText(b, 384, 160);
    x.font = '800 italic 30px "Barlow Condensed", sans-serif'; x.fillStyle = '#9aa3b2'; x.fillText(note || 'UF26', 256, 232);
    sbTex.needsUpdate = true;
  };
  setScore(0, 0);
  const jumbo = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(11, 5.8, 0.6), M('#1a1e26', 0.6)); jumbo.add(frame);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 5.2), new THREE.MeshBasicMaterial({ map: sbTex, toneMapped: false })); scr.position.z = -0.31; scr.rotation.y = Math.PI; jumbo.add(scr);
  for (const sx of [-3.5, 3.5]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 9, 0.4), M('#5b6370', 0.5)); leg.position.set(sx, -6, 0.2); jumbo.add(leg); }
  jumbo.position.set(0, 14.5, backZ + 1.2); scene.add(jumbo);
  // light towers
  for (const lx of [-tot - 4, tot + 4]) for (const lz of [backZ + 1.5, -W / 2 - 16]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 26, 10), M('#7b8492', 0.5, { metalness: 0.4 })); p.position.set(lx, 13, lz); p.castShadow = hi; scene.add(p);
    const head = new THREE.Group();
    const back = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.4, 0.4), M('#2a2f38', 0.6)); head.add(back);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.36, 14), new THREE.MeshBasicMaterial({ color: '#fffbe8', toneMapped: false })); l.position.set(-1.5 + j, -0.75 + i * 0.75, 0.21); head.add(l); }
    head.position.set(lx, 26.5, lz); head.lookAt(0, 0, 0); scene.add(head);
  }
  // sideline benches + bags on the near side
  for (const sx of [-1, 1]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(7, 0.45, 0.6), M(sx < 0 ? homeTeam.c1 : awayTeam.c1, 0.6)); bench.position.set(sx * half * 0.45, 0.23, -W / 2 - 4); bench.castShadow = hi; scene.add(bench);
    const tent = new THREE.Mesh(new THREE.ConeGeometry(3.4, 1.6, 4, 1, true), M(sx < 0 ? homeTeam.c1 : awayTeam.c1, 0.8, { side: THREE.DoubleSide })); tent.rotation.y = Math.PI / 4; tent.position.set(sx * half * 0.45, 3.1, -W / 2 - 4); tent.castShadow = hi; scene.add(tent);
    for (const px of [-2.2, 2.2]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), M('#ccc', 0.4)); pole.position.set(sx * half * 0.45 + px, 1.2, -W / 2 - 4 + (px > 0 ? 2.2 : -2.2) * 0); scene.add(pole); }
    for (let i = 0; i < 6; i++) { const cooler = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.35), M(['#e53935', '#1e88e5', '#f4f4f4', '#2e7d32'][i % 4], 0.5)); cooler.position.set(sx * half * 0.45 - 3 + i * 1.2, 0.18, -W / 2 - 5.4); scene.add(cooler); }
  }
  // trees + hills
  const trunkG = new THREE.CylinderGeometry(0.25, 0.4, 4, 7), topG = new THREE.IcosahedronGeometry(2.8, 1);
  const tMats = ['#2f6b2a', '#3a7d33', '#2a5f2a', '#467f37'].map((c) => M(c, 0.95));
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2, rx = tot + 40 + Math.random() * 45, rz = W / 2 + 40 + Math.random() * 35;
    const x = Math.cos(a) * rx, z = Math.sin(a) * rz;
    const g = new THREE.Group(); const tr = new THREE.Mesh(trunkG, M('#5b4130', 1)); tr.position.y = 2; g.add(tr);
    const tp = new THREE.Mesh(topG, tMats[i % 4]); tp.position.y = 5.2; tp.scale.set(1, 1.25, 1); g.add(tp);
    g.position.set(x, 0, z); g.scale.setScalar(0.9 + Math.random()); scene.add(g);
  }
  for (let i = 0; i < 9; i++) { const h = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), M('#4f7a48', 1)); const a = (i / 9) * Math.PI * 2; h.position.set(Math.cos(a) * 300, -20, Math.sin(a) * 240); h.scale.set(rnd(60, 120), rnd(30, 50), rnd(40, 70)); scene.add(h); }

  // crowd animation
  let cheerT = 0, ledOff = 0;
  const pos = new THREE.Vector3();
  function update(dt) {
    ledOff += dt * 0.03; ledTex.offset.x = ledOff;
    if (cheerT > 0) {
      cheerT -= dt; const t = performance.now() / 1000;
      for (let i = 0; i < N; i++) {
        const jump = cheerT > 0 ? Math.max(0, Math.sin(t * 9 + i * 1.7)) * 0.32 : 0;
        pos.set(base[i * 4], base[i * 4 + 1] + jump, base[i * 4 + 2]); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), base[i * 4 + 3]);
        tm.compose(pos, q, sc.set(1, 1, 1)); bodies.setMatrixAt(i, tm); heads.setMatrixAt(i, tm);
      }
      bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
    }
  }
  return { sun, update, cheer: (s = 3) => { cheerT = s; }, setScore };
}

// blob shadow (fast mode)
let blobTex = null;
export function blobShadow(r = 0.45) {
  if (!blobTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
    const g = x.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); blobTex = new THREE.CanvasTexture(cv);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.02; return m;
}
export function ring(color, r = 0.55, w = 0.07) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r - w, r, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.03; return m;
}
