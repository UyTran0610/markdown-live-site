import * as THREE from 'three';
import { createScene } from './scene.js';
import { createRig } from './rig.js';
import { createUI } from './ui.js';
import { createHologram } from './objects/hologram.js';
import { createDiagram } from './objects/diagram.js';
import { createGlow } from './objects/glow.js';
import { createAtmosphere } from './objects/atmosphere.js';
import { sceneFromDisplay, hexToLinear } from './tone.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ss = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const win = (u, a, b, e = 0.06) => ss(a, a + e, u) * (1 - ss(b - e, b, u));

const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MOBILE = matchMedia('(max-width: 860px)').matches;
const LOWRAM = (navigator.deviceMemory ?? 8) <= 4;

const quality = {
  dpr: MOBILE || LOWRAM ? 1 : Math.min(devicePixelRatio, 2),
  msaa: !MOBILE && !LOWRAM,
  bloom: !MOBILE && !LOWRAM,
};

const THEME = {
  dark:  { bg: 0x0d1117, accent: 0x388bfd, glow: 0x388bfd, fill: 0x1b2c43, amber: 0xd29922, keyI: 2.2, fillI: 1.0, rimI: 1.9, env: 0.85, bloom: 0.42, expo: 1.00, glowI: 0.26, scrimI: 0.78 },
  light: { bg: 0xe4ecf8, accent: 0x0a66c2, glow: 0xffffff, fill: 0xc7dbff, amber: 0x9a6700, keyI: 3.1, fillI: 1.4, rimI: 1.3, env: 1.7,  bloom: 0.00, expo: 1.18, glowI: 1.00, scrimI: 0.50 },
};

const SECTIONS = [...document.querySelectorAll('.sec')];
const NO_POINTER = MOBILE || REDUCE;

let gl = null;

createUI({
  onTheme: (light) => gl?.setTheme(light),
  onPointer: NO_POINTER ? undefined : (nx, ny) => gl?.rig.setPointer(nx, -ny),
});

try {
  gl = init3D();
} catch (err) {
  document.body.classList.add('no-gl');
  console.warn('[markdown-live] WebGL unavailable — static layout only:', err);
}

function init3D() {
  const { renderer, scene, camera, composer, bloom, lights, resize, envRT } =
    createScene(document.getElementById('gl'), quality);

  const rig = createRig(camera, SECTIONS);
  rig.setReducedMotion(REDUCE);

  /* ── dàn vật thể ── */
  const atmosphere = createAtmosphere({ mobile: MOBILE || LOWRAM, dpr: quality.dpr });
  scene.add(atmosphere.object);

  const mathGroup = new THREE.Group();
  mathGroup.position.set(2.95, 0.12, 0.65);
  mathGroup.rotation.y = -0.34;

  const hologram = createHologram();
  hologram.object.position.set(0, 0.72, 0);
  const diagram = createDiagram();
  diagram.object.position.set(0, -0.82, 0);
  mathGroup.add(hologram.object, diagram.object);
  scene.add(mathGroup);

  const glow = createGlow({ size: 19, opacity: 0.26, ground: THEME.light.bg, expo: THEME.light.expo });
  scene.add(glow.object);

  /* ── theme lerp ── */
  const cA = new THREE.Color(), cB = new THREE.Color();
  const out = { bg: new THREE.Color(), accent: new THREE.Color(), amber: new THREE.Color(), glow: new THREE.Color() };
  const L = THREE.MathUtils.lerp;
  const lightBg = new THREE.Color().setRGB(...sceneFromDisplay(hexToLinear(THEME.light.bg), THEME.light.expo));
  const startLight = document.documentElement.dataset.theme === 'light' ? 1 : 0;
  const S = { t: startLight, goal: startLight };

  function applyTheme(dt, force = false) {
    if (!force) {
      if (Math.abs(S.t - S.goal) < 1e-3) return;
      S.t += (S.goal - S.t) * (1 - Math.exp(-dt * 5));
    } else {
      S.t = S.goal;
    }
    const col = (k) => { cA.set(THEME.dark[k]); cB.set(THEME.light[k]); return cA.lerp(cB, S.t); };

    out.bg.copy(cA.set(THEME.dark.bg).lerp(lightBg, S.t));
    out.accent.copy(col('accent'));
    out.amber.copy(col('amber'));
    out.glow.copy(col('glow'));

    scene.background = out.bg;
    scene.fog.color.copy(out.bg);
    lights.key.color.copy(out.accent);  lights.key.intensity  = L(THEME.dark.keyI,  THEME.light.keyI,  S.t);
    lights.fill.color.copy(col('fill')); lights.fill.intensity = L(THEME.dark.fillI, THEME.light.fillI, S.t);
    lights.rim.color.copy(out.amber);   lights.rim.intensity  = L(THEME.dark.rimI,  THEME.light.rimI,  S.t);
    scene.environmentIntensity = L(THEME.dark.env, THEME.light.env, S.t);
    renderer.toneMappingExposure = L(THEME.dark.expo, THEME.light.expo, S.t);
    bloom.strength = L(THEME.dark.bloom, THEME.light.bloom, S.t);

    const isLight = S.t > 0.5;
    hologram.setTheme(out.accent, isLight);
    diagram.setTheme(out.accent, isLight);
    atmosphere.setTheme(out.accent, out.amber, isLight);
    glow.setTheme(out.glow, L(THEME.dark.glowI, THEME.light.glowI, S.t), isLight);
  }
  applyTheme(0, true);

  /* ── đo tọa độ thật của #s-perf để tắt hẳn thẻ 3D trước khi vào 03 ── */
  const perfEl = document.getElementById('s-perf');
  let perfTop = 0;
  let perfEnd = 0;
  const measurePerf = () => {
    if (!perfEl) return;
    perfTop = perfEl.offsetTop;
    perfEnd = perfTop + perfEl.offsetHeight;
  };
  addEventListener('resize', measurePerf);
  addEventListener('load', measurePerf);
  document.addEventListener('toggle', measurePerf, true);
  measurePerf();

  /* ── cổng hiển thị theo scroll ── */
  const scrim = document.querySelector('.scrim');

  function gates() {
    const u = rig.u;
    const mobileScale = MOBILE ? 0.25 : 1.0;

    // tắt dứt điểm hologram/diagram ngay khi #s-perf bắt đầu đi vào màn hình
    const hideForPerf = perfEl
      ? 1 - ss(perfTop - innerHeight * 0.95, perfTop - innerHeight * 0.45, scrollY)
      : 1;
    const inPerf = perfEl
      ? win(scrollY, perfTop - innerHeight * 0.85, perfEnd - innerHeight * 0.15, innerHeight * 0.35)
      : 0;

    const heroFade = MOBILE ? 0 : 0.20 * (1 - ss(0.08, 0.20, u));
    const midFade = win(u, 0.32, 0.56, 0.06) * hideForPerf;
    const cardOp = Math.min(1, heroFade + midFade) * mobileScale;

    hologram.setOpacity(cardOp);
    diagram.setOpacity(cardOp);

    // làm dịu nền lưới & thẻ ký hiệu ở vùng đọc chữ section 03
    const atmBase = MOBILE ? 0.45 : L(0.82, 0.48, inPerf);
    const chipFactor = L(1.0, 0.25, inPerf);
    atmosphere.setOpacity(atmBase, chipFactor);

    if (scrim) {
      const heroBoost = 1 - ss(0.16, 0.36, u);
      const op = L(THEME.dark.scrimI, THEME.light.scrimI, S.t) * (0.48 + 0.52 * heroBoost);
      scrim.style.opacity = op.toFixed(3);
    }
  }

  let t = 0, last = performance.now(), raf = 0, ema = 16, cooldown = 0;

  if (REDUCE) {
    const draw = () => {
      rig.update(0);
      gates();
      composer.render();
    };
    addEventListener('resize', draw);
    addEventListener('scroll', draw, { passive: true });
    draw();
    return {
      rig,
      setTheme(light) { S.goal = light ? 1 : 0; applyTheme(0, true); draw(); },
      requestRender: draw,
    };
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    last = now;
    if (document.hidden) return;

    const dt = Math.min(raw, 0.05);
    ema += (raw * 1000 - ema) * 0.1;

    if (now > cooldown) {
      if (ema > 21 && quality.dpr > 1) {
        quality.dpr = Math.max(1, quality.dpr - 0.25);
        renderer.setPixelRatio(quality.dpr);
        composer.setPixelRatio(quality.dpr);
        atmosphere.setDpr(quality.dpr);
        resize();
        cooldown = now + 2500;
      } else if (ema > 30 && bloom.enabled) {
        bloom.enabled = false;
        cooldown = now + 5000;
      }
    }

    t += dt;
    rig.update(dt);
    applyTheme(dt);
    glow.pulse(t);
    atmosphere.update(t, rig.u);
    hologram.update(t);
    diagram.update(t);

    gates();
    composer.render();
  }
  raf = requestAnimationFrame(frame);

  addEventListener('pagehide', () => {
    cancelAnimationFrame(raf);
    [hologram, diagram, atmosphere, glow].forEach((o) => o.dispose());
    envRT.dispose();
    composer.dispose();
    renderer.dispose();
  });

  return {
    rig,
    setTheme(light) { S.goal = light ? 1 : 0; },
    requestRender() {},
  };
}