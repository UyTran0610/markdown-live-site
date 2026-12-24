import * as THREE from 'three';

/**
 * Thẻ kính sơ đồ Mermaid "sống": vẽ sẵn khung bo góc + flowchart thật vào canvas,
 * có sóng tín hiệu chạy dọc theo luồng editor -> parser -> preview.
 */
const CW = 1024, CH = 620;

const NODES = [
  { id: 'editor',  x:  74, y: 158, w: 204, h: 64, label: 'editor' },
  { id: 'parser',  x: 410, y: 158, w: 204, h: 64, label: 'parser' },
  { id: 'preview', x: 746, y: 158, w: 204, h: 64, label: 'preview' },
  { id: 'katex',   x: 410, y: 374, w: 204, h: 64, label: 'katex' },
  { id: 'mermaid', x: 746, y: 374, w: 204, h: 64, label: 'mermaid.js' },
];
const EDGES = [
  ['editor', 'parser'], ['parser', 'preview'],
  ['katex', 'parser'], ['mermaid', 'preview'],
];
const PALETTE = {
  dark:  { card: 'rgba(13,21,34,0.62)', border: 'rgba(56,139,253,0.45)', accent: '#388bfd', fill: 'rgba(56,139,253,.14)', ink: '#e6edf3', tag: '#58a6ff' },
  light: { card: 'rgba(255,255,255,0.74)', border: 'rgba(10,102,194,0.68)', accent: '#0a66c2', fill: 'rgba(10,102,194,.20)', ink: '#1f2328', tag: '#0a66c2' },
};

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function route(A, B) {
  const ax = A.x + A.w / 2, bx = B.x + B.w / 2;
  if (Math.abs(ax - bx) < 2) {
    const down = B.y > A.y;
    const y1 = down ? A.y + A.h : A.y;
    const y2 = down ? B.y : B.y + B.h;
    return { pts: [[ax, y1], [ax, y2]], dx: 0, dy: down ? 1 : -1 };
  }
  const x1 = A.x + A.w, y1 = A.y + A.h / 2;
  const x2 = B.x,       y2 = B.y + B.h / 2;
  return { pts: [[x1, y1], [x2, y2]], dx: 1, dy: 0 };
}

function raster(cv, light) {
  const P = PALETTE[light ? 'light' : 'dark'];
  cv = cv || document.createElement('canvas');
  cv.width = CW; cv.height = CH;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, CW, CH);
  const at = (id) => NODES.find((n) => n.id === id);

  // nền thẻ kính
  roundRect(g, 16, 16, CW - 32, CH - 32, 30);
  g.fillStyle = P.card;
  g.fill();
  g.lineWidth = light ? 4.5 : 3;
  g.strokeStyle = P.border;
  g.stroke();

  g.font = '700 22px ui-monospace, "Cascadia Code", Consolas, monospace';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillStyle = P.tag;
  g.fillText('MERMAID · FLOWCHART', 48, 42);

  g.lineWidth = 4;
  g.lineJoin = 'round';
  g.strokeStyle = P.accent;
  g.fillStyle = P.accent;

  const AH = 14, AW = 7;
  for (const [a, b] of EDGES) {
    const { pts, dx, dy } = route(at(a), at(b));
    const [tx, ty] = pts[pts.length - 1];

    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    g.lineTo(tx - dx * AH * 0.6, ty - dy * AH * 0.6);
    g.stroke();

    const bx = tx - dx * AH, by = ty - dy * AH;
    const px = -dy, py = dx;
    g.beginPath();
    g.moveTo(tx, ty);
    g.lineTo(bx + px * AW, by + py * AW);
    g.lineTo(bx - px * AW, by - py * AW);
    g.closePath();
    g.fill();
  }

  for (const n of NODES) {
    roundRect(g, n.x, n.y, n.w, n.h, 12);
    g.fillStyle = P.card;
    g.fill();
    g.fillStyle = P.fill;
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = P.accent;
    g.stroke();

    g.fillStyle = P.ink;
    g.font = '600 26px ui-sans-serif, system-ui, "Segoe UI", Roboto, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(n.label, n.x + n.w / 2, n.y + n.h / 2 + 1);
  }
  return cv;
}

export function createDiagram({ width = 3.05, height = 1.85 } = {}) {
  const cv = raster(null, false);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  let isLight = false;

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uMap:     { value: tex },
      uTime:    { value: 0 },
      uAccent:  { value: new THREE.Color(0x388bfd) },
      uOpacity: { value: 1 },
      uLight:   { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap;
      uniform float uTime, uOpacity, uLight;
      uniform vec3 uAccent;
      varying vec2 vUv;

      void main() {
        vec4 t = texture2D(uMap, vUv);
        if (t.a < 0.004) discard;

        // chỉ nâng phần nền thẻ trắng ở nền sáng, giữ nguyên màu node xanh và chữ tối
        vec3 c = t.rgb;
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c *= mix(vec3(1.0), vec3(1.75, 2.0, 2.6), uLight * smoothstep(0.75, 0.96, lum));

        float wave = exp(-pow((fract(uTime * 0.24) * 1.4 - 0.2 - vUv.x) * 6.0, 2.0));
        c = mix(c + uAccent * wave * 0.22, mix(c, uAccent, wave * 0.42), uLight);

        float op = mix(uOpacity, 1.0 - pow(max(1.0 - clamp(uOpacity, 0.0, 1.0), 0.0001), 2.0), uLight);
        gl_FragColor = vec4(c, t.a * op);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  mesh.renderOrder = 4;

  return {
    object: mesh,
    material: mat,
    update(t) {
      mat.uniforms.uTime.value = t;
      mesh.position.y = -0.82 + Math.sin(t * 0.8 + 1.4) * 0.06;
      mesh.rotation.y = Math.cos(t * 0.45) * 0.07;
      mesh.rotation.x = Math.sin(t * 0.40) * 0.03;
    },
    setOpacity(v) {
      mat.uniforms.uOpacity.value = v;
      mesh.visible = v > 0.004;
    },
    setTheme(c, light) {
      mat.uniforms.uAccent.value.copy(c);
      if (light === isLight) return;
      isLight = light;
      mat.uniforms.uLight.value = light ? 1 : 0;
      raster(cv, light);
      tex.needsUpdate = true;
    },
    dispose() {
      mesh.geometry.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}