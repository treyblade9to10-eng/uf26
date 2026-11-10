// UF26 - live 3D main menu background
import * as THREE from './lib/three.min.js';
import { makeAthlete, animate, makeDisc } from './model.js';
import { buildWorld, fieldDims } from './field.js';

export function startMenuBg(el, team, cards, quality = 'high') {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch (e) { return () => {}; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality === 'high' ? 1.75 : 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8;
  renderer.shadowMap.enabled = quality === 'high'; renderer.shadowMap.type = THREE.PCFShadowMap;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const world = buildWorld(scene, fieldDims(5), team, { name: 'UF26', abbr: 'UF', c1: '#2b2f38', c2: '#f2c14e' }, quality, renderer);
  world.setScore('', '', 'UF26');
  const spots = [[0, 0, 'hold'], [-1.25, 0.75, 'arms'], [1.25, 0.75, 'pose'], [-2.45, 1.55, 'idle'], [2.45, 1.55, 'arms']];
  const P = [];
  cards.slice(0, 5).forEach((c, i) => {
    const m = makeAthlete(c, team); const [x, z, mode] = spots[i];
    m.root.position.set(x, 0, z - 3); m.root.rotation.y = Math.PI + x * 0.08;
    scene.add(m.root); P.push({ m, mode });
    if (mode === 'hold') { const d = makeDisc(); m.handR.add(d); d.position.set(0, -0.13, 0.05); d.rotation.set(1.2, 0, 0.2); }
    for (let k = 0; k < 30; k++) animate(m, { mode, speed: 0 }, 0.05);
  });
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 4000);
  function resize() {
    const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false);
    cam.aspect = w / Math.max(1, h); cam.fov = w / h < 1 ? 46 : 30; cam.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  let raf = 0, last = performance.now(), t0 = last;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = (now - t0) / 1000;
    for (const p of P) animate(p.m, { mode: p.mode, speed: 0 }, dt);
    world.update(dt);
    const wide = cam.aspect >= 1;
    const a = Math.sin(t * 0.12) * 0.25, r = wide ? 8.4 : 11.5;
    const fx = wide ? 2.6 : 0;
    cam.position.set(Math.sin(a) * r + fx * 0.4, (wide ? 1.55 : 1.2) + Math.sin(t * 0.21) * 0.15, -3 - Math.cos(a) * r);
    cam.lookAt(fx, wide ? 1.05 : -1.1, -3);
    renderer.render(scene, cam);
  }
  raf = requestAnimationFrame(frame);
  return function stop() {
    cancelAnimationFrame(raf); removeEventListener('resize', resize);
    renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
  };
}
