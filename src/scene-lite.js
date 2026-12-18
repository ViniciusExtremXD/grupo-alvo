/**
 * A mesma cena do scene.js, para celular e computador modesto.
 *
 * Lá cada pixel da tela procura os anéis (bonito e caro). Aqui os anéis, a
 * esfera e a flecha são malhas comuns: a placa só pinta os pixels do metal.
 * A luz é a mesma; só não há uma peça refletida na outra.
 */
import { STUDIO, MAX_RINGS, gpuOk } from "./scene.js";

const PROJECT = `
uniform vec2 uView, uCenter;  // tela e centro da cena, em px
uniform float uFocal, uCz;
vec4 project(vec3 p) {
  float w = uCz - p.z;
  return vec4((uFocal * p.x + (uCenter.x - uView.x * 0.5) * w) / (uView.x * 0.5),
              (uFocal * p.y + (uView.y * 0.5 - uCenter.y) * w) / (uView.y * 0.5),
              w * 1.0004 - 0.04, w);
}`;

// a: posição na malha · b: normal (anel: ângulos e lado da faixa)
const VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a;
layout(location = 1) in vec3 b;
uniform int uKind;         // 0 anel, 1 malha comum
uniform vec3 uC;
uniform mat3 uM;
uniform vec4 uShape;       // anel: raio, tubo, faixa, meia abertura · malha: escala
${PROJECT}
out vec3 vN, vP;
void main() {
  vec3 l, n;
  if (uKind == 0) {
    float u = a.x * uShape.w;
    vec3 d = vec3(sin(u), cos(u), 0.0);
    float cv = cos(a.y), sv = sin(a.y);
    l = d * (uShape.x + a.z * uShape.z + cv * uShape.y) + vec3(0.0, 0.0, sv * uShape.y);
    n = d * cv + vec3(0.0, 0.0, sv);
  } else { l = a * uShape.x; n = b; }
  vP = uC + uM * l;
  vN = uM * n;
  gl_Position = project(vP);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vN, vP;
uniform float uCz;
uniform vec2 uEnv;
out vec4 o;
${STUDIO}
void main() {
  vec3 rd = normalize(vP - vec3(0.0, 0.0, uCz)), n = normalize(vN);
  if (dot(n, rd) > 0.0) n = -n;
  vec3 c = studio(reflect(rd, n)) * mix(0.9, 1.0, pow(1.0 - max(dot(n, -rd), 0.0), 5.0));
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
  o = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}`;

const BG_VERT = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 1.0, 1.0); }`;
const BG_FRAG = `#version 300 es
precision highp float;
uniform vec2 uView, uCenter;
uniform float uFocal, uCz, uDpr, uDay, uDayIn, uIris;
uniform vec3 uPc, uPn;
out vec4 o;
void main() {
  vec2 px = gl_FragCoord.xy / uDpr, uv = vec2(px.x - uCenter.x, px.y - (uView.y - uCenter.y)) / uFocal;
  float day = uDay;
  if (uIris > 0.0) {
    vec3 ro = vec3(0.0, 0.0, uCz), rd = vec3(uv, -1.0);
    float t = dot(uPc - ro, uPn) / dot(rd, uPn);
    if (t > 0.0) day = mix(uDay, uDayIn, 1.0 - smoothstep(uIris - t / uFocal, uIris + t / uFocal, length(ro + rd * t - uPc)));
  }
  vec3 c = mix(vec3(0.043, 0.043, 0.047) + exp(-dot(uv, uv) * 7.0) * vec3(0.032, 0.034, 0.046), vec3(0.945, 0.937, 0.918), day);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.014;
  o = vec4(c, 1.0);
}`;

const PI = Math.PI;

function ringMesh(nu = 112, side = 9) {
  const v = [], idx = [], row = side * 2;
  for (let i = 0; i <= nu; i++) for (const s of [1, -1]) for (let j = 0; j < side; j++) {
    // dois meios tubos; o vão entre eles vira a face plana da faixa
    v.push((i / nu) * 2 - 1, (s === 1 ? -PI / 2 : PI / 2) + (j / (side - 1)) * PI, s, 0, 0, 0);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < row; j++) {
    const a = i * row + j, b = i * row + ((j + 1) % row);
    idx.push(a, a + row, b, b, a + row, b + row);
  }
  return { v, idx };
}
function ballMesh(nu = 40, nv = 24, r = 1, at = [0, 0, 0]) {
  const v = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const t = (j / nv) * PI, p = (i / nu) * 2 * PI, n = [Math.sin(t) * Math.cos(p), Math.cos(t), Math.sin(t) * Math.sin(p)];
    v.push(n[0] * r + at[0], n[1] * r + at[1], n[2] * r + at[2], ...n);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  return { v, idx };
}
/** Flecha com a ponta na origem e a haste em +z (mesmas medidas do scene.js) */
function arrowMesh() {
  const v = [], idx = [], base = () => v.length / 6;
  const tube = (z0, r0, z1, r1, n = 16) => {
    const b = base(), slope = (r0 - r1) / (z1 - z0), k = 1 / Math.hypot(1, slope);
    for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * PI, c = Math.cos(a), s = Math.sin(a); v.push(c * r0, s * r0, z0, c * k, s * k, slope * k, c * r1, s * r1, z1, c * k, s * k, slope * k); }
    for (let i = 0; i < n; i++) { const a = b + i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  };
  tube(0, 0.0001, 0.4, 0.12); tube(0.4, 0.12, 0.42, 0.03); tube(0.3, 0.03, 2.62, 0.03);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 2 * PI, c = Math.cos(a), s = Math.sin(a), b = base(), n = [-s, c, 0.12];
    for (const [r, z] of [[0.02, 2.08], [0.185, 2.26], [0.185, 2.6], [0.02, 2.42]]) v.push(c * r, s * r, z, ...n);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const ball = ballMesh(14, 10, 0.042, [0, 0, 2.64]), b = base();
  v.push(...ball.v); idx.push(...ball.idx.map((i) => i + b));
  return { v, idx };
}

export function createLite(canvas, force) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: !force });
  if (!gl || !gpuOk(gl, force)) return null;

  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error("Cena leve:", gl.getShaderInfoLog(s));
    }
    gl.linkProgram(p);
    const loc = {};
    return { p, ok: gl.getProgramParameter(p, gl.LINK_STATUS), u: (n) => (n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n))) };
  };
  const metal = program(VERT, FRAG), bg = program(BG_VERT, BG_FRAG);
  if (!metal.ok || !bg.ok) return null;

  const mesh = ({ v, idx }) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
    return { vao, n: idx.length };
  };
  const ring = mesh(ringMesh()), ball = mesh(ballMesh()), arrow = mesh(arrowMesh()), empty = gl.createVertexArray();
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  let dpr = 1;

  const common = (P, f) => {
    gl.useProgram(P.p);
    gl.uniform2f(P.u("uView"), f.w, f.h); gl.uniform2f(P.u("uCenter"), f.cx, f.cy);
    gl.uniform1f(P.u("uFocal"), f.focal); gl.uniform1f(P.u("uCz"), f.cz);
  };
  const put = (m, kind, c, M, shape) => {
    gl.bindVertexArray(m.vao);
    gl.uniform1i(metal.u("uKind"), kind); gl.uniform3fv(metal.u("uC"), c); gl.uniformMatrix3fv(metal.u("uM"), false, M); gl.uniform4fv(metal.u("uShape"), shape);
    gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0);
  };

  return {
    canvas, lite: true,
    resize(w, h, s) {
      dpr = s;
      canvas.width = Math.max(1, Math.round(w * s)); canvas.height = Math.max(1, Math.round(h * s));
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(f) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      common(bg, f);
      const P = f.portal;
      gl.uniform1f(bg.u("uDpr"), dpr); gl.uniform1f(bg.u("uDay"), f.day);
      gl.uniform1f(bg.u("uDayIn"), P ? P.day : 0); gl.uniform1f(bg.u("uIris"), P ? P.r : 0);
      if (P) { gl.uniform3fv(bg.u("uPc"), P.c); gl.uniform3fv(bg.u("uPn"), P.n); }
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.DEPTH_TEST);
      common(metal, f);
      gl.uniform2f(metal.u("uEnv"), f.envX, f.envY);
      f.rings.slice(0, MAX_RINGS).forEach((g, i) => {
        const open = i === 0 && (f.arc ?? 4) < PI, half = open ? f.arc : PI;
        put(ring, 0, g.c, g.m, [g.R, g.tube, g.band || 0, half]);
        if (open) for (const s of [1, -1]) { // pontas arredondadas do arco
          const x = Math.sin(half * s) * g.R, y = Math.cos(half * s) * g.R, M = g.m;
          put(ball, 1, [0, 1, 2].map((k) => g.c[k] + M[k] * x + M[k + 3] * y), I, [g.tube, 0, 0, 0]);
        }
      });
      if (f.sphere) put(ball, 1, f.sphere.slice(0, 3), I, [f.sphere[3], 0, 0, 0]);
      if (f.arrow) put(arrow, 1, f.arrow.tip, f.arrow.m, [f.arrow.s, 0, 0, 0]);
    },
    onLost(cb) { canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cb(); }); },
  };
}
