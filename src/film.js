/**
 * O roteiro. A rolagem conduz tudo: p vai de 0 a 1 no filme, q de 0 a 1 no final.
 *
 *  0.00–0.08  abertura    anéis soltos, cada um para um lado, em volta da mosca
 *  0.08–0.18  a mira      os anéis se alinham e viram um alvo
 *  0.18–0.26  o acerto    a flecha crava no centro
 *  0.26–0.33  o portal    o centro se abre, a flecha segue e a câmera vai atrás: claro
 *  0.33–0.55  resultados  um túnel de anéis, com um print em cada um
 *  0.55–0.70  serviços    três anéis, e a esfera passa por dentro de cada um
 *  0.70–0.77  portal      o anel do meio leva de volta ao escuro
 *  0.77–0.89  processo    a esfera desenha o anel em quatro etapas
 *  0.89–1.00  sócios      dois anéis emolduram os retratos
 *  final      o anel rola e encaixa como o "O" de ALVO
 */
import { createScene } from "./scene.js";
import { createLite } from "./scene-lite.js";
import { track } from "./track.js";

const root = document.documentElement;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const { PI, sin, cos, min, max, abs, floor, hypot } = Math;
const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const ramp = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lin = (x, a, b) => clamp((x - a) / (b - a));

// matrizes 3x3 em colunas (eixos locais no mundo)
const mul = (A, B) => { const o = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o.push(A[r] * B[c * 3] + A[r + 3] * B[c * 3 + 1] + A[r + 6] * B[c * 3 + 2]); return o; };
const rot = (yaw, pitch = 0, roll = 0) => {
  const a = cos(yaw), b = sin(yaw), c = cos(pitch), d = sin(pitch), e = cos(roll), f = sin(roll);
  return mul(mul([a, 0, -b, 0, 1, 0, b, 0, a], [1, 0, 0, 0, c, d, 0, -d, c]), [e, f, 0, -f, e, 0, 0, 0, 1]);
};
const apply = (M, v) => [0, 1, 2].map((r) => M[r] * v[0] + M[r + 3] * v[1] + M[r + 6] * v[2]);

const HIT = 0.215, CROSS = 0.325, CASE0 = 0.347, CASE_STEP = 0.042, PASS = [0.622, 0.646, 0.67], CROSS2 = 0.765;
const STEP_AT = [0.798, 0.818, 0.838, 0.858];
const TARGET = [0.55, 1.0, 1.45];

// No celular o filme é mais curto e cada trecho ganha a rolagem que merece: [até p, telas x 100]
const PACE = [[0.075, 32], [0.178, 62], [0.215, 20], [0.262, 48], [0.347, 48], [0.389, 52], [0.431, 52], [0.473, 46], [0.540, 6], [0.600, 30], [0.700, 70], [0.766, 38], [0.782, 22], [0.862, 150], [0.945, 48], [1, 30]];
const PACE_TOTAL = PACE.reduce((s, x) => s + x[1], 0);
/** fração da rolagem -> posição no roteiro (e o contrário) */
const pace = (f) => {
  let y = f * PACE_TOTAL, p0 = 0;
  for (const [p1, v] of PACE) { if (y <= v) return p0 + (p1 - p0) * (y / v); y -= v; p0 = p1; }
  return 1;
};
const unpace = (p) => {
  let y = 0, p0 = 0;
  for (const [p1, v] of PACE) { if (p <= p1) return (y + v * ((p - p0) / (p1 - p0))) / PACE_TOTAL; y += v; p0 = p1; }
  return 1;
};

export function startFilm(force) {
  // celular e tablet usam a cena leve; o computador começa na completa e troca se não acompanhar
  const light = innerWidth <= 860 || matchMedia("(pointer: coarse)").matches;
  let scene = (light ? createLite : createScene)($(".scene"), force);
  if (!scene) return false;
  root.classList.add("is-live");

  const film = $(".film"), sheet = $(".sheet"), last = $(".last");
  const chapters = $$(".chapter", film).map((el) => ({
    el, still: el.hasAttribute("data-still"),
    wide: [el.dataset.in, el.dataset.out].map((x) => x.split(" ").map(Number)),
    phone: [el.dataset.inM || el.dataset.in, el.dataset.outM || el.dataset.out].map((x) => x.split(" ").map(Number)),
  }));
  const finale = $(".finale"), allCases = $$(".case", film), heroEnd = $("#topo .actions");
  const services = $$(".services li"), steps = $$(".steps li"), bar = $(".bar i");
  const anchors = { services: services.map((li) => $(".slot", li)), people: $$(".photo"), o: $(".o-slot") };

  const S = { w: 1, h: 1, p: 0, q: 0, v: 0, t: 0, scale: 1, mx: 0, my: 0, tmx: 0, tmy: 0, hitAt: -9, wasHit: false, seen: false, A: {}, cases: [] };

  // ---------- medidas ----------
  const disc = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; };
  function measure() {
    S.w = innerWidth; S.h = scene.canvas.clientHeight || innerHeight; S.wide = S.w > 860;
    S.A = { services: anchors.services.map(disc), people: anchors.people.map(disc), o: disc(anchors.o) };
    S.yFilm = film.offsetHeight; S.yLast = last.offsetTop; S.hLast = last.offsetHeight;
    S.heroEnd = S.p < 0.02 || !S.heroEnd ? heroEnd.getBoundingClientRect().bottom : S.heroEnd;
    S.listEnd = services[services.length - 1].getBoundingClientRect().bottom;
    S.cases = allCases.filter((c) => S.wide || !c.classList.contains("desk")).map((el) => ({ el, shot: $(".shot", el), copy: $(".case-copy", el) }));
    allCases.forEach((c) => { c.style.visibility = "hidden"; });
    const V = tunnelView();
    root.style.setProperty("--ring", `${V.r}px`); root.style.setProperty("--ring-y", `${V.y}px`);
    S.cases.forEach((c) => { c.shot.style.height = `${V.r * 1.62}px`; });
  }
  // no celular a barra do navegador some e volta: só refaz a tela quando o tamanho muda de verdade
  let sized = "";
  function resize() {
    measure();
    const now = `${S.w}x${S.h}`;
    if (now !== sized) { sized = now; scene.resize(S.w, S.h, S.scale); }
  }
  const readP = () => clamp(scrollY / max(1, S.yFilm - S.h));
  const readQ = () => clamp((scrollY - (S.yLast - S.h)) / max(1, S.hLast));

  $$("[data-go]").forEach((el) => el.addEventListener("click", (e) => {
    e.preventDefault();
    const p = Number(el.dataset.go);
    scrollTo({ top: (S.wide ? p : unpace(p)) * (S.yFilm - S.h), behavior: "smooth" });
  }));
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    S.tmx = e.clientX / S.w - 0.5; S.tmy = e.clientY / S.h - 0.5;
  }, { passive: true });

  // posição no túnel: parada em cada caso, aceleração entre eles
  const tunnel = (p) => {
    const u = (p - CASE0) / CASE_STEP;
    if (u < 0) return mix(-1, 0, 1 - (1 - lin(p, CROSS, CASE0)) ** 2);
    const end = S.cases.length - 1, i = min(floor(u), end);
    return i + ramp(u - i, 0.3, 1.0) * (i === end ? 1.6 : 1);
  };
  const tunnelView = () => {
    const { w, h, wide } = S;
    return wide ? { x: 0.31 * w, y: 0.5 * h, r: min(0.40 * h, 0.235 * w) } : phoneRing(w, h);
  };
  // anel que emoldura o texto no celular; em tela baixa ele desce para não encostar no título
  const phoneRing = (w, h) => { const r = min(0.27 * h, 0.425 * w); return { x: 0.5 * w, y: max(0.47 * h, 178 + r * 1.07), r }; };
  const ZS = 5;
  const tunnelCenter = (p) => {
    const V = tunnelView(), e = ramp(p, CROSS, CASE0), out = ramp(p, 0.535, 0.552);
    return [mix(mix(S.w / 2, V.x, e), S.w / 2, out), mix(mix(S.h / 2, V.y, e), S.h / 2, out)];
  };

  S.scale = min(devicePixelRatio || 1, scene.lite ? 2 : 1.5);
  resize();
  addEventListener("resize", resize);
  new ResizeObserver(measure).observe(sheet);
  document.fonts?.ready.then(measure);
  S.raw = readP(); S.p = S.wide ? S.raw : pace(S.raw); S.q = readQ();
  // os prints e retratos já entram carregados na cena
  if (S.wide) addEventListener("load", () => $$("img", film).forEach((i) => { i.loading = "eager"; }), { once: true });

  // ---------- textos ----------
  function texts(p, q, atEnd) {
    const { wide } = S;
    for (const c of chapters) {
      const [from, to] = wide ? c.wide : c.phone;
      const a = from[0] < 0 ? 1 : ramp(p, from[0], from[1]), z = to[0] > 1 ? 0 : ramp(p, to[0], to[1]), o = atEnd ? 0 : a * (1 - z);
      c.el.style.visibility = o > 0.01 ? "visible" : "hidden";
      c.el.style.opacity = o.toFixed(3);
      c.el.inert = o < 0.5;
      if (!c.still) c.el.style.transform = `translate3d(0, ${(((1 - a) - z) * (wide ? 46 : 22)).toFixed(1)}px, 0)`;
    }
    const s = tunnel(p), V = tunnelView(), focal = S.h * 1.539, df = focal / V.r, [tx, ty] = tunnelCenter(p);
    S.cases.forEach(({ el, shot, copy }, i) => {
      const near = abs(s - i), o = 1 - (wide ? ramp(near, 0.2, 0.46) : ramp(near, 0.12, 0.34));
      el.inert = o < 0.5; el.style.visibility = near < (wide ? 1.3 : 0.4) ? "visible" : "hidden";
      copy.style.opacity = o.toFixed(3);
      if (!wide) { copy.style.transform = `scale(${clamp(1 + (s - i) * 0.5, 0.6, 1.4).toFixed(4)})`; return; } // cresce junto com o anel
      copy.style.transform = `translate3d(0, ${((i - s) * 60).toFixed(1)}px, 0)`;
      const k = df / max(0.05, df + (i - s) * ZS), vis = k > 0 && k < 3 ? ramp(k, 0.56, 0.82) * (1 - ramp(k, 1.25, 1.75)) : 0;
      shot.style.opacity = vis.toFixed(3);
      shot.style.transform = `translate3d(${tx}px, ${ty}px, 0) translate(-50%, -50%) scale(${min(k, 3).toFixed(4)})`;
    });
    services.forEach((li, i) => li.style.setProperty("--on", ramp(p, PASS[i] - 0.012, PASS[i] + 0.006).toFixed(3)));
    steps.forEach((li, i) => {
      // no celular aparece uma etapa por vez, dentro do anel
      const a = STEP_AT[i] - 0.017, b = i < 3 ? STEP_AT[i + 1] - 0.017 : 9;
      li.style.setProperty("--on", (wide ? ramp(p, STEP_AT[i] - 0.012, STEP_AT[i]) : ramp(p, a, a + 0.005) * (1 - ramp(p, b - 0.005, b))).toFixed(3));
    });

    const f = atEnd ? ramp(q, 0.46, 0.62) : 0;
    finale.style.visibility = atEnd ? "visible" : "hidden";
    finale.inert = f < 0.5;
    finale.style.setProperty("--letters", (atEnd ? ramp(q, 0.34, 0.52) : 0).toFixed(3));
    finale.style.setProperty("--rest", (atEnd ? ramp(q, 0.60, 0.74) : 0).toFixed(3));

    bar.style.setProperty("--p", (atEnd ? 1 : p).toFixed(4));
    const box = sheet.getBoundingClientRect(), covered = box.top < 40;
    root.classList.toggle("is-day", covered || (p > 0.303 && p < (wide ? 0.755 : 0.744)));
    root.classList.toggle("is-sheet", covered && box.bottom > 80);
    root.classList.toggle("is-moving", p > 0.008);
    if (!S.seen && p > 0.34) { S.seen = true; track("ViewContent", { content_name: "resultados" }); }
  }

  // ---------- cena ----------
  function compose(p, q, t, atEnd) {
    const { w, h, wide, A } = S;
    const focal = h * 1.539; // campo de visão de 36°
    const f = { w, h, t, focal, cx: w / 2, cy: h / 2, cz: 7, rings: [], day: 0, envX: S.mx * 0.9, envY: S.my * 0.5, bounce: wide };
    const at = (x, y, z = 0) => [((x - f.cx) / focal) * (f.cz - z), ((f.cy - y) / focal) * (f.cz - z), z];
    const wr = (px) => (px / focal) * f.cz;

    if (atEnd) { // ---------- o "O" de ALVO ----------
      const e = ramp(q, 0.12, 0.60), O = A.o, R = wr(O.r);
      const x = mix(w + O.r * 2.4, O.x, e), y = O.y - sin(e * PI) * 0.05 * h;
      const roll = -(1 - e) * 7, yaw = (1 - e) * 1.1 + S.mx * 0.35 + 0.10 * sin(t * 0.7) * e, tube = 0.11;
      f.day = 1; f.envX += 0.5 + (1 - e) * 2;
      f.rings.push({ c: at(x, y), R: R * (1 - tube * 1.5), tube: R * tube, band: R * tube * 0.5, m: rot(yaw + 0.18, S.my * 0.3 - 0.06, roll) });
      return f;
    }

    if (p < CROSS) { // ---------- o alvo ----------
      const align = ramp(p, 0.07, 0.165), aim = ramp(p, 0.15, 0.19), dive = lin(p, 0.268, CROSS), d2 = dive * dive * (3 - 2 * dive);
      const size = wide ? min(0.27 * w, 0.415 * h) : min(0.40 * w, 0.225 * h);
      const back = ramp(p, 0.255, 0.295), turn = aim * (1 - back);
      const cz0 = (1.56 * focal) / size;
      f.cz = mix(cz0, 0, dive ** 1.7 * (2 - dive ** 1.7));
      const home = wide ? [0.70 * w, 0.5 * h] : [0.5 * w, mix(max(S.heroEnd + size * 1.12, 0.70 * h), max(0.60 * h, 264 + size), ramp(p, 0.055, 0.12))];
      f.cx = mix(home[0], w / 2, back); f.cy = mix(home[1], h / 2, back);
      const G = rot(-0.70 * turn + S.mx * 0.25 * (1 - d2), 0.20 * turn + S.my * 0.2 * (1 - d2));

      // ao cravar, o alvo recua e os anéis vibram
      const tau = t - S.hitAt, ring = p > HIT ? Math.exp(-4.2 * tau) : 0;
      const open = ramp(p, 0.262, 0.290), free = 1 - align;
      for (let i = 0; i < 3; i++) {
        const dir = i % 2 ? -1 : 1;
        const own = rot(([1.25, 0.95, 0.5][i] + 0.28 * sin(t * 0.5 + i * 2) + p * 9) * dir * free, ([0.3, 0.95, -0.5][i] + 0.25 * sin(t * 0.42 + i)) * free);
        const c = apply(G, [0, 0, -0.16 * ring * cos(22 * tau - i * 1.3)]);
        f.rings.push({ c, R: TARGET[i] + open * [0, 0.15, 0.4][i], tube: [0.062, 0.066, 0.072][i], band: 0.05 * align, m: mul(G, own) });
      }
      const s = 0.23 * (1 - open) * (1 + 0.05 * sin(t * 1.6) * free);
      if (s > 0.002) f.sphere = [...apply(G, [0, 0, -0.1 * ring * cos(22 * tau)]), s];

      // a flecha: chega, crava e, quando o centro abre, segue em frente
      const fly = lin(p, 0.178, HIT), go = ramp(p, 0.266, 0.318);
      if (fly > 0) {
        const D = (1 - fly) ** 1.25 * 11 - go * 15;
        const wob = p > HIT ? 0.05 * Math.exp(-5 * tau) * sin(46 * tau) : 0;
        const m = mul(G, rot(wob, -0.04 + wob * 0.6, p * 30 * (1 - fly) - go * 6)), z = m.slice(6);
        f.arrow = { tip: [0, 1, 2].map((k) => z[k] * (D + 0.12)), m, s: 0.95 };
      }
      f.portal = { c: [0, 0, 0], n: G.slice(6), r: open * (TARGET[0] + 0.01), day: 1 };
      // o primeiro anel do túnel já espera lá dentro
      const V = tunnelView(), df = focal / V.r;
      if (open > 0.5 && wide) f.rings.push({ c: [0, 0, -(df + ZS)], R: 1, tube: 0.05, band: 0.03, m: rot(0.5, 0.2) });
      f.envX += p * 5;
      return f;
    }

    if (p < 0.552) { // ---------- túnel de resultados ----------
      const s = tunnel(p), V = tunnelView();
      f.day = 1; f.cz = focal / V.r;
      [f.cx, f.cy] = tunnelCenter(p);
      for (let k = max(0, floor(s) - 1); k < S.cases.length && f.rings.length < 4; k++) {
        const z = (s - k) * ZS, off = clamp(k - s, -1, 1), side = k % 2 ? -1 : 1;
        // no celular, só o anel da vez: o próximo espera e o que passou sai logo da tela
        const R = wide ? 1 : (1 - ramp(k - s, 0.25, 0.8)) * (1 + 3.2 * ramp(s - k, 0.22, 0.75));
        if (z > f.cz - 0.05 || R < 0.01) continue;
        f.rings.push({ c: [0, 0, z], R, tube: 0.05 * R, band: 0.03 * R, m: rot(side * 0.5 * off + S.mx * 0.3 + 0.05 * sin(t * 0.8 + k), 0.2 * off + S.my * 0.25, 0) });
      }
      f.envX += p * 5;
      return f;
    }

    if (p < CROSS2) { // ---------- serviços e o portal de volta ----------
      const exit = ramp(p, 0.700, 0.728), thru = lin(p, 0.712, CROSS2) ** 2.2;
      f.day = 1;
      if (!wide) { // celular: um anel só, quieto no rodapé, até virar o portal
        const e = ramp(p, 0.552, 0.602), R = wr(0.36 * w), c = mix3(mix3([0, 0, -46], at(0.5 * w, max(0.985 * h, S.listEnd + 0.36 * w)), e), [0, 0, 0], exit);
        c[2] = mix(c[2], f.cz, thru);
        const m = rot((0.45 + 0.25 * sin(t * 0.5) + (p - 0.65) * 6) * (1 - exit), 0.35 * (1 - exit));
        f.rings.push({ c, R, tube: R * 0.075, band: R * 0.035, m });
        f.portal = { c, n: m.slice(6), r: R * ramp(p, 0.716, 0.738), day: 0 };
        f.envX += p * 5;
        return f;
      }
      const L = A.services.map((a) => ({ ...a, c: at(a.x, a.y), R: wr(a.r) }));
      L.forEach((l, i) => {
        const e = ramp(p, 0.552 + i * 0.008, 0.600 + i * 0.008), spin = PI * ramp(p, PASS[i] - 0.008, PASS[i] + 0.024);
        const tilt = 1.0 * e * (i === 1 ? 1 - exit : 1) + (1 - e) * 2.4;
        let c = mix3([0, 0, -46], l.c, e), R = l.R;
        if (i === 1) c = mix3(c, [0, 0, 0], exit), c[2] = mix(c[2], f.cz, thru);
        else c = mix3(c, [c[0] + (i - 1) * 9, c[1], 2], exit);
        const m = rot(tilt + spin, 0.08, 0);
        f.rings.push({ c, R, tube: R * 0.075, band: R * 0.035, m });
      });
      const mid = f.rings[1];
      f.portal = { c: mid.c, n: mid.m.slice(6), r: mid.R * ramp(p, 0.716, 0.738) * 1.0, day: 0 };
      // a esfera passa pelos três anéis
      const u = (p - PASS[0]) / (PASS[1] - PASS[0]), i = clamp(floor(u), 0, 1), v = u - i, a = L[i].c, b = L[i + 1].c;
      if (u > -2.5 && u < 5) f.sphere = [mix(a[0], b[0], v), mix(a[1], b[1], v) + 0.10 * sin(u * PI) * L[0].R, 0, L[0].R * 0.27];
      f.envX += p * 5;
      return f;
    }

    // ---------- processo e sócios ----------
    const C = wide ? { x: 0.275 * w, y: 0.5 * h, r: min(0.31 * h, 0.185 * w) } : tunnelView();
    const part = ramp(p, 0.886, 0.935), R = wr(C.r), c0 = at(C.x, C.y);
    const arc = STEP_AT.reduce((s, x) => s + ramp(p, x - 0.016, x + 0.001), 0) / 4;
    const [pa, pb] = A.people, flip = part * PI * 2;
    if (arc > 0.004) {
      const Ra = mix(R, wr(pa.r) * 1.075, part);
      f.arc = arc >= 0.999 ? 4 : arc * PI;
      f.rings.push({ c: mix3(c0, at(pa.x, pa.y), part), R: Ra, tube: mix(R * 0.07, Ra * 0.036, part), band: arc >= 0.999 ? mix(R * 0.03, Ra * 0.015, part) : 0, m: rot(flip + S.mx * 0.3, S.my * 0.25, arc >= 0.999 ? 0 : -arc * PI) });
    }
    if (part > 0) {
      const Rb = mix(R, wr(pb.r) * 1.075, part);
      f.rings.push({ c: mix3(c0, at(pb.x, pb.y), part), R: Rb, tube: mix(R * 0.07, Rb * 0.036, part), band: Rb * 0.015, m: rot(-flip + S.mx * 0.3, S.my * 0.25) });
    }
    const come = 1 - (1 - lin(p, CROSS2, 0.785)) ** 3, done = wide ? ramp(p, 0.862, 0.880) : 0, th = arc * 2 * PI;
    let s = mix3([0, 0, -60], [c0[0] + sin(th) * R, c0[1] + cos(th) * R, 0], come);
    s = mix3(s, c0, done); // no celular o centro é do texto
    s = mix3(s, at((pa.x + pb.x) / 2, (pa.y + pb.y) / 2), part);
    f.sphere = [...s, mix(mix(R * (wide ? 0.15 : 0.10), R * 0.24, done), wr(wide ? 0.018 * w : 0.026 * w), part)];
    f.envX += p * 5;
    return f;
  }

  // ---------- quadro ----------
  let prevT = 0, slow = 0, raf = 0;
  function frame(now) {
    raf = 0;
    if (document.hidden) return;
    const ms = prevT ? now - prevT : 16, dt = min(0.05, ms / 1000);
    prevT = now; S.t += dt;
    if (ms > 27) slow += ms > 120 ? 6 : 1; else slow = max(0, slow - 0.5);
    if (slow > 18 && S.scale > 0.5) {
      slow = 0;
      S.scale *= 0.82;
      if (!scene.lite && S.scale < 0.85) swap(); // o computador não acompanha: passa para a cena leve
      scene.resize(S.w, S.h, S.scale);
    }

    const P = readP(), Q = readQ(), ease = 1 - Math.exp(-dt * (S.wide ? 5.5 : 9)); // no dedo, resposta mais direta
    S.raw = abs(P - S.raw) < 0.00004 ? P : S.raw + (P - S.raw) * ease;
    S.p = S.wide ? S.raw : pace(S.raw);
    S.q = abs(Q - S.q) < 0.0002 ? Q : S.q + (Q - S.q) * ease;
    S.mx += (S.tmx - S.mx) * (1 - Math.exp(-dt * 3)); S.my += (S.tmy - S.my) * (1 - Math.exp(-dt * 3));
    if (S.p > HIT !== S.wasHit) { S.wasHit = S.p > HIT; if (S.wasHit) S.hitAt = S.t; }

    const box = sheet.getBoundingClientRect(), atEnd = box.top <= 0 && box.bottom <= S.h * 1.05;
    texts(S.p, S.q, atEnd);
    if (box.top > 0 || atEnd) scene.draw(compose(S.p, S.q, S.t, atEnd)); // atrás da folha não desenha
    root.classList.add("is-ready");
    raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf && !document.hidden) { prevT = 0; raf = requestAnimationFrame(frame); } };
  document.addEventListener("visibilitychange", wake);
  const lost = () => { cancelAnimationFrame(raf); raf = -1; root.classList.remove("is-live", "is-ready", "is-day", "is-sheet"); };
  scene.onLost(lost);
  function swap() {
    const old = scene.canvas, next = old.cloneNode();
    const lite = createLite(next, true);
    if (!lite) return;
    old.replaceWith(next);
    scene = lite; S.scale = min(devicePixelRatio || 1, 1.5);
    lite.onLost(lost);
  }
  wake();
  return true;
}
