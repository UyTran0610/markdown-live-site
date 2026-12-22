import * as THREE from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/**
 * Mỗi section DOM có đúng 1 keyframe -> KEYS.length = sections.length.
 * Đã mở rộng cung lượn camera để chuyển cảnh giữa 5 section sinh động hơn.
 */
const KEYS = [
  // px    py    pz   fov  lookX lookY lookZ
  [  0.0, 0.35, 8.2, 40,   0.0, -0.05, 0.0 ],  // hero  — toàn cảnh rộng có chiều sâu
  [ -0.8, 0.15, 6.4, 38,   0.4, -0.10, 0.0 ],  // split — lướt nhẹ sang trái
  [  0.8, 0.45, 4.9, 42,   1.8,  0.10, 0.8 ],  // math  — tiến gần cụm thẻ KaTeX & Mermaid bên phải
  [ -0.9, 0.20, 6.0, 40,  -1.1,  0.00, 0.6 ],  // perf  — mở thoáng sang trái
  [  0.0, 0.70, 9.2, 43,   0.0,  0.05, 0.0 ],  // play  — lùi rộng cho bộ sưu tập ảnh & CTA
];

export function createRig(camera, sections) {
  const N = sections.length;
  const v3 = (i, o) => new THREE.Vector3(KEYS[i][o], KEYS[i][o + 1], KEYS[i][o + 2]);

  const posCurve = new THREE.CatmullRomCurve3(
    KEYS.map((_, i) => v3(i, 0)), false, 'catmullrom', 0.35
  );
  const lookCurve = new THREE.CatmullRomCurve3(
    KEYS.map((_, i) => v3(i, 4)), false, 'catmullrom', 0.35
  );
  const fovCurve = new THREE.CatmullRomCurve3(
    KEYS.map((_, i) => new THREE.Vector3(KEYS[i][3], 0, 0)), false, 'catmullrom', 0.35
  );

  const S = { u: 0, uSmooth: 0, section: 0 };
  const P = new THREE.Vector3(), L = new THREE.Vector3(), T = new THREE.Vector3();
  const par = { x: 0, y: 0, tx: 0, ty: 0 };
  let reduce = false;

  let docH = 0;
  const measure = () => { docH = document.documentElement.scrollHeight; };
  addEventListener('resize', measure);
  addEventListener('load', measure);
  measure();

  function read() {
    const max = Math.max(1, docH - innerHeight);
    const y = clamp(scrollY, 0, max);
    let i = 0;
    for (let k = 0; k < N; k++) if (y >= sections[k].offsetTop) i = k;
    const a = sections[i].offsetTop;
    const b = i + 1 < N ? sections[i + 1].offsetTop : max;
    S.section = i;
    S.u = (i + clamp((y - a) / Math.max(1, b - a), 0, 1)) / N;
  }

  return {
    get u() { return S.uSmooth; },
    get section() { return S.section; },

    setPointer(nx, ny) { par.tx = nx; par.ty = ny; },
    setReducedMotion(on) { reduce = on; },

    update(dt) {
      read();
      S.uSmooth += (S.u - S.uSmooth) * (1 - Math.exp(-dt * 5.8));
      par.x += (par.tx - par.x) * (1 - Math.exp(-dt * 4));
      par.y += (par.ty - par.y) * (1 - Math.exp(-dt * 4));
      if (reduce) { par.x = par.y = 0; S.uSmooth = S.u; }

      posCurve.getPoint(S.uSmooth, P);
      lookCurve.getPoint(S.uSmooth, L);
      fovCurve.getPoint(S.uSmooth, T);

      P.x += par.x * 0.42;
      P.y += par.y * 0.26;

      camera.position.copy(P);
      camera.lookAt(L);
      if (Math.abs(camera.fov - T.x) > 0.01) {
        camera.fov = T.x;
        camera.updateProjectionMatrix();
      }
      return S.uSmooth;
    },
  };
}