import * as THREE from 'three';

const CW = 1024, CH = 380;

const LINES = [
  { t: 'E = mc²', s: 96 },
  { t: '∫₀^∞ e^(−x²) dx = √π ⁄ 2', s: 56 },
];

function drawCard(g, light) {
  const r = 28;
  g.beginPath();
  g.moveTo(16 + r, 16);
  g.arcTo(CW - 16, 16, CW - 16, CH - 16, r);
  g.arcTo(CW - 16, CH - 16, 16, CH - 16, r);
  g.arcTo(16, CH - 16, 16, 16, r);
  g.arcTo(16, 16, CW - 16, 16, r);
  g.closePath();

  g.fillStyle = light ? 'rgba(255, 255, 255, 0.72)' : 'rgba(13, 21, 34, 0.62)';
  g.fill();
  g.lineWidth = light ? 4.5 : 3;
  g.strokeStyle = light ? 'rgba(10, 102, 194, 0.68)' : 'rgba(56, 139, 253, 0.45)';
  g.stroke();

  g.font = '700 22px ui-monospace, "Cascadia Code", Consolas, monospace';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillStyle = light ? '#0a66c2' : '#58a6ff';
  g.fillText('KATEX · LATEX', 48, 38);
}

function raster(cv, light) {
  cv = cv || document.createElement('canvas');
  cv.width = CW; cv.height = CH;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, CW, CH);
  drawCard(g, light);

  const ink = light ? '#1f2328' : '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  LINES.forEach((l, i) => {
    g.font = `italic ${l.s}px "Cambria Math", "Times New Roman", Georgia, serif`;
    g.fillStyle = ink;
    g.fillText(l.t, CW / 2, CH * (i === 0 ? 0.43 : 0.76));
  });
  return cv;
}

export function createHologram({ width = 3.05, height = 1.13 } = {}) {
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
        vec4 s = texture2D(uMap, vUv);
        if (s.a < 0.004) discard;

        // nâng riêng phần kính trắng ở nền sáng để khỏi ngả xám dưới ACES
        vec3 c = s.rgb;
        float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c *= mix(vec3(1.0), vec3(1.75, 2.0, 2.6), uLight * smoothstep(0.75, 0.96, lum));

        float sweep = exp(-pow((fract(uTime * 0.18) * 1.6 - 0.3 - (vUv.x * 0.7 + vUv.y * 0.3)) * 5.2, 2.0));
        c = mix(c + uAccent * sweep * 0.18, mix(c, uAccent, sweep * 0.40), uLight);
        c *= 0.94 + 0.06 * sin(vUv.y * 420.0 - uTime * 2.4);

        float op = mix(uOpacity, 1.0 - pow(max(1.0 - clamp(uOpacity, 0.0, 1.0), 0.0001), 2.0), uLight);
        gl_FragColor = vec4(c, s.a * op);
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
      mesh.position.y = 0.72 + Math.sin(t * 0.9) * 0.06;
      mesh.rotation.y = Math.sin(t * 0.55) * 0.07;
      mesh.rotation.x = Math.cos(t * 0.48) * 0.04;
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