/**
 * A cena do Grupo Alvo: WebGL2 puro, sem bibliotecas.
 *
 * Anéis de metal (o alvo), uma esfera (a mosca) e uma flecha, traçados por
 * pixel num fragment shader. O estúdio de luz usa as cores do logo (azul-lavanda
 * de um lado, rosa do outro). Um anel pode ser um portal: o fundo dentro dele é
 * claro e fora é escuro (ou o contrário), e a câmera passa por dentro.
 *
 * O shader não conhece o roteiro: quem move as peças é o film.js.
 */

export const MAX_RINGS = 5;

/** O estúdio de luz, com as cores do logo. Precisa de "uniform vec2 uEnv". Usado também pela cena leve. */
export const STUDIO = `
float box(vec3 d, vec3 t, vec2 s, float soft) {
  float f = dot(d, t);
  if (f <= 0.0) return 0.0;
  vec3 u = normalize(cross(vec3(0.0, 1.0, 0.01), t)), v = cross(t, u);
  vec2 q = abs(vec2(dot(d, u), dot(d, v)) / f) - s;
  return (1.0 - smoothstep(-soft, soft, q.x)) * (1.0 - smoothstep(-soft, soft, q.y));
}
vec3 studio(vec3 d) {
  float cy = cos(uEnv.x), sy = sin(uEnv.x), cx = cos(uEnv.y), sx = sin(uEnv.y);
  d.xz = mat2(cy, -sy, sy, cy) * d.xz;
  d.yz = mat2(cx, -sx, sx, cx) * d.yz;
  float up = smoothstep(-1.0, 1.0, d.y);
  vec3 c = vec3(0.008) + vec3(0.135, 0.145, 0.19) * pow(up, 2.4);
  c += vec3(0.27, 0.30, 0.46) * exp(-pow((d.y + 0.10) * 6.0, 2.0)) * smoothstep(0.9, -0.7, d.z);
  c += vec3(0.085, 0.06, 0.10) * smoothstep(-0.25, -0.95, d.y);
  c += box(d, normalize(vec3(-0.30, 0.90, 0.32)), vec2(0.95, 0.42), 0.10) * vec3(1.45, 1.46, 1.55);
  c += box(d, normalize(vec3(0.95, 0.06, 0.30)), vec2(0.24, 1.15), 0.07) * vec3(1.25, 0.74, 1.16);
  c += box(d, normalize(vec3(-0.88, -0.10, 0.10)), vec2(0.20, 1.05), 0.07) * vec3(0.46, 0.60, 1.42);
  c += box(d, normalize(vec3(0.25, -0.75, 0.60)), vec2(0.60, 0.10), 0.08) * vec3(0.16, 0.14, 0.20);
  return c;
}`;

/** Recusa desenho sem placa de vídeo, a não ser que a pessoa peça o filme (force) */
export function gpuOk(gl, force) {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return force || !/swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
}

const VERT = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
#define MAXR ${MAX_RINGS}
uniform vec2 uCenter;      // onde a origem da cena cai na tela (px, origem embaixo)
uniform float uFocal, uCz;
uniform int uN;
uniform vec4 uRc[MAXR];    // anel: centro e raio
uniform mat3 uRm[MAXR];    // anel: orientação
uniform vec2 uRt[MAXR];    // anel: raio do tubo e largura da faixa
uniform float uArc;        // meia abertura do anel 0 (pi = inteiro)
uniform vec4 uS;           // esfera: centro e raio
uniform vec3 uAp;          // flecha: ponta
uniform mat3 uAm;
uniform float uAs;         // flecha: escala (0 = sem flecha)
uniform float uDay, uDayIn, uIris;
uniform vec3 uPc, uPn;     // portal: centro e normal
uniform vec4 uBound;
uniform float uT;
uniform vec2 uEnv;
uniform float uBounce;
out vec4 o;

float ring(vec3 p, int i) {
  vec3 l = (p - uRc[i].xyz) * uRm[i];
  float R = uRc[i].w;
  if (i == 0 && uArc < 3.14) {
    l.x = abs(l.x);
    vec2 sc = vec2(sin(uArc), cos(uArc));
    if (sc.y * l.x > sc.x * l.y) return length(vec3(l.xy - sc * R, l.z)) - uRt[i].x;
  }
  vec2 q = vec2(max(abs(length(l.xy) - R) - uRt[i].y, 0.0), l.z);
  return length(q) - uRt[i].x;
}
float arrow(vec3 p) {
  vec3 l = ((p - uAp) * uAm) / uAs;
  float r = length(l.xy);
  float d = length(vec3(l.xy, l.z - clamp(l.z, 0.25, 2.6))) - 0.030;
  d = min(d, max(dot(vec2(r, l.z), vec2(0.958, -0.287)), l.z - 0.40));
  d = min(d, length(vec3(l.xy, l.z - 2.64)) - 0.042);
  float a = atan(l.y, l.x);
  a = mod(a + 1.0472, 2.0944) - 1.0472;
  vec3 v = vec3(r * cos(a), r * sin(a), l.z - 2.24 - r * 1.1);
  vec3 b = abs(v - vec3(0.10, 0.0, 0.0)) - vec3(0.085, 0.004, 0.17);
  d = min(d, (length(max(b, 0.0)) + min(max(b.x, max(b.y, b.z)), 0.0) - 0.005) * 0.62);
  return d * uAs;
}
float map(vec3 p) {
  float d = uS.w > 0.0 ? length(p - uS.xyz) - uS.w : 1e3;
  for (int i = 0; i < uN; i++) d = min(d, ring(p, i));
  if (uAs > 0.0) d = min(d, arrow(p));
  return d;
}
vec3 nrm(vec3 p, float h) {
  vec2 e = vec2(1.0, -1.0) * h;
  return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}

${STUDIO}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uT) * 43758.5453); }

vec3 shade(vec3 p, vec3 rd, float t) {
  vec3 n = nrm(p, max(0.0007, 0.5 * t / uFocal)), r = reflect(rd, n), c;
  c = studio(r);
  if (uBounce > 0.5) {
    // uma peça refletida na outra. m = quão perto o raio passou, medido contra a própria
    // superfície de onde ele saiu: assim a borda é suave e o raio rasante não acusa a si mesmo
    float s = 0.05, m = 1.0, sm = s, own = max(dot(r, n), 0.0) + 0.03;
    for (int i = 0; i < 26; i++) {
      float d = map(p + n * 0.01 + r * s), k = d / (s * own);
      if (k < m) { m = k; sm = s; }
      if (d < 0.003 || s > 4.0) break;
      s += max(d, 0.012);
    }
    float w = (1.0 - smoothstep(0.02, 0.45, m)) * smoothstep(0.08, 0.35, dot(n, -rd));
    if (w > 0.0) c = mix(c, studio(reflect(r, nrm(p + r * sm, 0.003))) * 0.8, w);
  }
  c *= mix(0.9, 1.0, pow(1.0 - max(dot(n, -rd), 0.0), 5.0));
  c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
  return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
}

void main() {
  vec2 uv = (gl_FragCoord.xy - uCenter) / uFocal;
  vec3 ro = vec3(0.0, 0.0, uCz), rd = normalize(vec3(uv, -1.0));

  float day = uDay;
  if (uIris > 0.0) {
    float t = dot(uPc - ro, uPn) / dot(rd, uPn);
    if (t > 0.0) day = mix(uDay, uDayIn, 1.0 - smoothstep(uIris - t / uFocal, uIris + t / uFocal, length(ro + rd * t - uPc)));
  }
  vec2 g = uv - uBound.xy / max(uCz, 0.5);
  float glow = exp(-dot(g, g) * 5.0);
  vec3 col = mix(vec3(0.043, 0.043, 0.047) + glow * vec3(0.040, 0.042, 0.056), vec3(0.945, 0.937, 0.918), day);

  vec3 oc = ro - uBound.xyz;
  float b = dot(oc, rd), h = b * b - dot(oc, oc) + uBound.w * uBound.w;
  if (h > 0.0) {
    float sq = sqrt(h), t = max(-b - sq, 0.02), tEnd = -b + sq;
    float px = 1.2 / uFocal, best = 1e9, tBest = t;
    bool hit = false;
    for (int i = 0; i < 88; i++) {
      float d = map(ro + rd * t), k = d / max(t, 1e-3);
      if (k < best) { best = k; tBest = t; }
      if (d < 0.0005 * t) { hit = true; break; }
      t += d * 0.95;
      if (t > tEnd) break;
    }
    float a = hit ? 1.0 : 1.0 - smoothstep(0.0, px, best);
    if (a > 0.0) { float th = hit ? t : tBest; col = mix(col, shade(ro + rd * th, rd, th), a); }
  }
  col += (hash(gl_FragCoord.xy) - 0.5) * 0.018;
  o = vec4(col, 1.0);
}`;

/** force: aceita até desenho sem placa de vídeo (lento), quando a pessoa pede o filme */
export function createScene(canvas, force) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: !force });
  if (!gl || !gpuOk(gl, force)) return null;

  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram(), fs = compile(gl.FRAGMENT_SHADER, FRAG);
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error("Cena 3D:", gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(prog));
    return null;
  }
  gl.useProgram(prog);
  gl.bindVertexArray(gl.createVertexArray());
  const U = new Proxy({}, { get: (c, n) => (n in c ? c[n] : (c[n] = gl.getUniformLocation(prog, n))) });
  const rc = new Float32Array(MAX_RINGS * 4), rm = new Float32Array(MAX_RINGS * 9), rt = new Float32Array(MAX_RINGS * 2);

  let scale = 1;
  return {
    canvas,
    resize(w, h, s) {
      scale = s;
      canvas.width = Math.max(1, Math.round(w * s));
      canvas.height = Math.max(1, Math.round(h * s));
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(f) {
      const n = Math.min(MAX_RINGS, f.rings.length);
      // o volume que envolve tudo, para o shader pular o fundo
      const pts = [];
      f.rings.slice(0, n).forEach((g, i) => {
        rc.set([...g.c, g.R], i * 4); rm.set(g.m, i * 9); rt.set([g.tube, g.band || 0], i * 2);
        pts.push([g.c, g.R + g.tube + (g.band || 0)]);
      });
      if (f.sphere) pts.push([f.sphere, f.sphere[3]]);
      if (f.arrow) { const a = f.arrow, z = a.m.slice(6); pts.push([[0, 1, 2].map((k) => a.tip[k] + z[k] * 1.4 * a.s), 1.5 * a.s]); }
      const c = [0, 0, 0];
      if (pts.length) for (let k = 0; k < 3; k++) c[k] = (Math.min(...pts.map(([p, r]) => p[k] - r)) + Math.max(...pts.map(([p, r]) => p[k] + r))) / 2;
      const B = pts.length ? Math.max(...pts.map(([p, r]) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) + r)) + 0.05 : 0;

      gl.uniform2f(U.uCenter, f.cx * scale, (f.h - f.cy) * scale);
      gl.uniform1f(U.uFocal, f.focal * scale);
      gl.uniform1f(U.uCz, f.cz);
      gl.uniform1i(U.uN, n);
      gl.uniform4fv(U.uRc, rc); gl.uniformMatrix3fv(U.uRm, false, rm); gl.uniform2fv(U.uRt, rt);
      gl.uniform1f(U.uArc, f.arc ?? 4);
      gl.uniform4fv(U.uS, f.sphere || [0, 0, 0, 0]);
      gl.uniform1f(U.uAs, f.arrow ? f.arrow.s : 0);
      if (f.arrow) { gl.uniform3fv(U.uAp, f.arrow.tip); gl.uniformMatrix3fv(U.uAm, false, f.arrow.m); }
      const P = f.portal;
      gl.uniform1f(U.uDay, f.day); gl.uniform1f(U.uDayIn, P ? P.day : 0); gl.uniform1f(U.uIris, P ? P.r : 0);
      if (P) { gl.uniform3fv(U.uPc, P.c); gl.uniform3fv(U.uPn, P.n); }
      gl.uniform4f(U.uBound, ...c, B);
      gl.uniform1f(U.uT, f.t % 600);
      gl.uniform2f(U.uEnv, f.envX, f.envY);
      gl.uniform1f(U.uBounce, f.bounce ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    onLost(cb) { canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cb(); }); },
  };
}
