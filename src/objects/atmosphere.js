import * as THREE from 'three';

const GLYPHS = [
  { t: '#',   x: -4.8, y:  1.85, z: -2.0, s: 0.70, p: 0.0 },
  { t: '**',  x:  4.9, y:  2.00, z: -2.4, s: 0.74, p: 1.1 },
  { t: '∑',   x: -5.1, y: -1.00, z: -1.6, s: 0.72, p: 2.3 },
  { t: '</>', x:  5.2, y: -1.20, z: -1.8, s: 0.80, p: 3.1 },
  { t: '[ ]', x: -3.9, y:  2.55, z: -3.4, s: 0.64, p: 4.0 },
  { t: '→',   x:  4.2, y: -2.20, z: -3.0, s: 0.66, p: 4.9 },
  { t: '```', x: -5.4, y:  0.45, z: -3.2, s: 0.76, p: 1.7 },
  { t: 'λ',   x:  5.4, y:  0.40, z: -2.8, s: 0.68, p: 2.8 },
  { t: '✓',   x: -4.1, y: -2.25, z: -2.6, s: 0.64, p: 5.4 },
  { t: 'H1',  x:  4.0, y:  2.45, z: -3.3, s: 0.70, p: 0.6 },
];

function drawChip(cv, text, light) {
  cv.width = 256;
  cv.height = 176;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);

  const r = 28;
  g.beginPath();
  g.moveTo(10 + r, 10);
  g.arcTo(246, 10, 246, 166, r);
  g.arcTo(246, 166, 10, 166, r);
  g.arcTo(10, 166, 10, 10, r);
  g.arcTo(10, 10, 246, 10, r);
  g.closePath();

  // Dùng kính xanh mờ ở nền sáng để tránh ô trắng bị ACES làm xám đục
  g.fillStyle = light ? 'rgba(10, 102, 194, 0.16)' : 'rgba(22, 27, 34, 0.56)';
  g.fill();
  g.lineWidth = light ? 4 : 2.5;
  g.strokeStyle = light ? 'rgba(10, 102, 194, 0.72)' : 'rgba(56, 139, 253, 0.32)';
  g.stroke();

  g.fillStyle = light ? '#c98a0e' : '#d29922';
  g.beginPath();
  g.arc(38, 36, light ? 6 : 5, 0, Math.PI * 2);
  g.fill();

  g.font = '700 66px ui-monospace, "Cascadia Code", Consolas, monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = light ? '#0854a0' : '#79b8ff';
  g.fillText(text, 128, 96);
}

export function createAtmosphere({ mobile = false, dpr = 1 } = {}) {
  const group = new THREE.Group();

  /* ── 1. Lưới chấm sóng dịu mắt ─────────────────────────── */
  const gridGeo = new THREE.PlaneGeometry(34, 24, mobile ? 36 : 64, mobile ? 24 : 44);
  const gridMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime:   { value: 0 },
      uScroll: { value: 0 },
      uColor:  { value: new THREE.Color(0x388bfd) },
      uAlpha:  { value: 0.14 },
      uLight:  { value: 0 },
    },
    vertexShader: /* glsl */`
      uniform float uTime, uScroll;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vUv = uv;
        vec3 p = position;
        float w1 = sin(p.x * 0.48 + uTime * 0.65 + uScroll * 4.2);
        float w2 = cos(p.y * 0.56 - uTime * 0.48);
        float wave = (w1 + w2) * 0.32;
        p.z += wave;
        vWave = wave;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform float uAlpha, uLight;
      varying vec2 vUv;
      varying float vWave;
      void main() {
        vec2 cell = fract(vUv * vec2(46.0, 32.0)) - 0.5;
        // chấm mảnh hơn để không tranh sự chú ý với chữ; nới nhẹ ở nền sáng
        float dist = length(cell) * (1.0 - 0.16 * uLight);
        float dotMask = 1.0 - smoothstep(0.035, 0.095, dist);

        vec2 edge = vUv - 0.5;
        float radial = 1.0 - smoothstep(0.14, 0.50, length(edge));
        float lift = 0.72 + 0.28 * vWave;

        float a = dotMask * radial * uAlpha * lift;
        // bù nén vùng sáng của ACES trên nền HDR (#fbfdff..#e4ecf8)
        float aLight = 1.0 - pow(max(1.0 - clamp(a, 0.0, 1.0), 0.0001), 3.4);
        a = mix(a, aLight, uLight);
        if (a < 0.004) discard;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });
  const grid = new THREE.Mesh(gridGeo, gridMat);
  grid.rotation.x = -Math.PI * 0.42;
  grid.position.set(0, -2.5, -3.8);
  grid.renderOrder = 0;
  group.add(grid);

  /* ── 2. Bụi sáng parallax ──────────────────────────────── */
  const count = mobile ? 50 : 115;
  const pos = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3 + 0] = (Math.random() - 0.5) * 18;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 10;
    pos[i * 3 + 2] = -Math.random() * 8 + 1.5;
    seeds[i] = Math.random() * Math.PI * 2;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const pMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime:   { value: 0 },
      uDpr:    { value: dpr },
      uColorA: { value: new THREE.Color(0x388bfd) },
      uColorB: { value: new THREE.Color(0xd29922) },
      uAlpha:  { value: 0.36 },
      uLight:  { value: 0 },
    },
    vertexShader: /* glsl */`
      attribute float aSeed;
      uniform float uTime, uDpr, uLight;
      varying float vMix;
      varying float vTwinkle;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.35 + aSeed) * 0.42;
        p.x += cos(uTime * 0.28 + aSeed * 1.4) * 0.28;
        vMix = step(0.8, fract(aSeed * 3.17));
        vTwinkle = 0.55 + 0.45 * sin(uTime * 1.6 + aSeed * 4.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float sizeScale = 1.0 + 0.42 * uLight;
        gl_PointSize = (2.4 + vMix * 1.8) * sizeScale * uDpr * (6.2 / max(1.5, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColorA, uColorB;
      uniform float uAlpha, uLight;
      varying float vMix;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = (1.0 - smoothstep(0.08, 0.5, d)) * uAlpha * vTwinkle;
        // hạt vàng cần alpha cao hơn chút trên nền xanh nhạt để khỏi bệt xám
        float aBase = clamp(a * (1.0 + 0.28 * vMix * uLight), 0.0, 1.0);
        float aLight = 1.0 - pow(max(1.0 - aBase, 0.0001), 3.8);
        a = mix(a, aLight, uLight);
        if (a < 0.006) discard;
        vec3 c = mix(uColorA, uColorB, vMix);
        gl_FragColor = vec4(c, a);
      }
    `,
  });
  const points = new THREE.Points(pGeo, pMat);
  points.renderOrder = 1;
  group.add(points);

  /* ── 3. Thẻ ký hiệu Markdown ở rìa ─────────────────────── */
  const chips = [];
  const chipGeo = new THREE.PlaneGeometry(1.12, 0.77);
  const chipList = mobile ? GLYPHS.slice(0, 4) : GLYPHS;

  for (const g of chipList) {
    const cv = document.createElement('canvas');
    drawChip(cv, g.t, false);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 2;

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.40,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(chipGeo, mat);
    mesh.position.set(g.x, g.y, g.z);
    mesh.scale.setScalar(g.s);
    mesh.renderOrder = 2;
    group.add(mesh);
    chips.push({ mesh, mat, tex, cv, spec: g });
  }

  let isLight = false;
  let globalOpacity = 1;
  let chipScale = 1;

  return {
    object: group,

    setDpr(nextDpr) {
      pMat.uniforms.uDpr.value = nextDpr;
    },

    setOpacity(v, chipFactor = 1) {
      globalOpacity = v;
      chipScale = chipFactor;
      gridMat.uniforms.uAlpha.value = (isLight ? 0.46 : 0.15) * v;
      pMat.uniforms.uAlpha.value = (isLight ? 0.44 : 0.36) * v;
      const vis = Math.min(1, Math.max(0, v * chipFactor));
      const chipOp = isLight
        ? 0.88 * (1 - Math.pow(1 - vis, 2.5))
        : 0.40 * v * chipFactor;
      for (const c of chips) {
        c.mat.opacity = chipOp;
        c.mesh.visible = chipOp > 0.01;
      }
    },

    setTheme(accent, amber, light) {
      gridMat.uniforms.uColor.value.copy(accent);
      pMat.uniforms.uColorA.value.copy(accent);
      pMat.uniforms.uColorB.value.copy(amber);
      if (light) pMat.uniforms.uColorB.value.set(0xd49000);
      if (light === isLight) return;
      isLight = light;
      gridMat.uniforms.uLight.value = light ? 1 : 0;
      pMat.uniforms.uLight.value = light ? 1 : 0;
      for (const c of chips) {
        drawChip(c.cv, c.spec.t, light);
        c.tex.needsUpdate = true;
      }
      this.setOpacity(globalOpacity, chipScale);
    },

    update(t, scrollU = 0) {
      gridMat.uniforms.uTime.value = t;
      gridMat.uniforms.uScroll.value = scrollU;
      pMat.uniforms.uTime.value = t;
      points.rotation.y = scrollU * 0.24;
      points.position.y = (scrollU - 0.5) * 1.1;

      for (const c of chips) {
        if (!c.mesh.visible) continue;
        const s = c.spec;
        c.mesh.position.y = s.y + Math.sin(t * 0.72 + s.p) * 0.22;
        c.mesh.position.x = s.x + Math.cos(t * 0.44 + s.p) * 0.14;
        c.mesh.rotation.y = Math.sin(t * 0.48 + s.p) * 0.32 + (s.x < 0 ? 0.18 : -0.18);
        c.mesh.rotation.x = Math.cos(t * 0.38 + s.p) * 0.14;
        c.mesh.rotation.z = Math.sin(t * 0.30 + s.p) * 0.08;
      }
    },

    dispose() {
      gridGeo.dispose();
      gridMat.dispose();
      pGeo.dispose();
      pMat.dispose();
      chipGeo.dispose();
      for (const c of chips) {
        c.mat.dispose();
        c.tex.dispose();
      }
    },
  };
}