// Ruchome roboty gryzu: wózki na torach tarasów, wahadła na mostach, ramiona przy piecach i składach, drony transportowe.
// Wszystkie leżą w jednej siatce, a ruch liczy shader wierzchołków z zegara `tn.czas`, więc to jeden rysunek i zero pracy CPU.
import { BufferAttribute } from 'three/webgpu';
import { Fn, If, abs, attribute, cos, float, floor, fract, min, mix, normalLocal, normalize, positionLocal, sin, smoothstep, vec3 } from 'three/tsl';
import { plantVar as zm } from '../../earthBitePlantCommon.tsl.js';
import { krawedzTSL } from './material.js';
import { RODZAJ as K, TARASY, UKLAD } from './uklad.js';
import { Bryly, GORA, pt, zaokraglony } from './zestaw.js';

/** Rodzaje ruchu. `aRuch2.w` = rodzaj · 8 + człon ramienia. */
export const RUCH = Object.freeze({ WOZEK: 0, RAMIE: 1, DRON: 2, WAHADLO: 3 });
/** Ramię przy skali 1: wysokość barku, długości członów. */
const BARK = 0.0021, L1 = 0.0052, L2 = 0.0046;
/** Czas przelotu drona tam i z powrotem [s] i pułap łuku. */
const OKRES_DRONA = 74, PULAP = 0.02;
const X = [1, 0, 0], Z = [0, 0, 1];

// ── Kształty (X — przód, Y — góra) ──

function wozek(B, tygiel) {
  const q = (w, h, y) => zaokraglony(w, h, Math.min(w, h) * 0.32, 1, (sx, sy) => sy > 0 ? K.PORCELANA : K.SATYNA, { b: 0.3 }).map(a => ({ ...a, y: a.y + y }));
  const ramy = [[-0.0017, 0.8], [-0.0014, 1], [0.0014, 1], [0.0017, 0.8]].map(([x, s]) => ({ P: [x, 0, 0], X: [0, 0, s], Y: [0, 1, 0], s: x }));
  B.ciag(q(0.0017, 0.0007, 0.0006), ramy, { ziarno: 0.3, zamknij: true, denka: K.JON });
  if (tygiel) B.obrot([pt(0.0006, 0.0009, K.SATYNA), pt(0.00078, 0.0013, K.ZLOTO), pt(0.00086, 0.0018, K.PORCELANA), pt(0.00074, 0.0019, K.GRAFIT), pt(0.00068, 0.0017, K.ZAR, { p: 2.85 }), pt(0, 0.0017)], 14, { ziarno: 0.4 });
  else for (const s of [-1, 1]) B.ciag(zaokraglony(0.0011, 0.0011, 0.0002, 1, s > 0 ? K.PORCELANA : K.ZLOTO).map(a => ({ ...a, y: a.y + 0.0015 })), [0.0001, 0.0013].map(x => ({ P: [s * x, 0, 0], X: Z, Y: GORA, s: x })), { ziarno: 0.5 + s * 0.2, zamknij: true, denka: K.GRAFIT });
}
function dron(B) {
  B.obrot([pt(0, -0.0024, K.JON, { p: 1 }), pt(0.0003, -0.0024, K.ZLOTO), pt(0.0006, -0.002, K.PORCELANA, { g: true }), pt(0.0008, -0.0008, K.ZLOTO), pt(0.0008, -0.0004, K.SATYNA, { p: 0.0005 }), pt(0.0008, 0.0008, K.PORCELANA), pt(0.0006, 0.002, K.PORCELANA, { g: true }), pt(0.0003, 0.0024, K.JON, { p: 1 }), pt(0, 0.0024)], 12, { X: GORA, Y: X, Z, ziarno: 0.2 });
  for (const s of [-1, 1]) B.obrot([pt(0.0004, -0.0004, K.JON, { p: 1.5 }), pt(0.0007, -0.0004, K.ZLOTO), pt(0.0008, 0, K.PORCELANA), pt(0.0007, 0.0004, K.PORCELANA), pt(0.0004, 0.0003, K.GRAFIT), pt(0.0004, -0.0004)], 12, { srodek: [0, 0.0001, s * 0.0014], ziarno: 0.3 });
  B.ciag(zaokraglony(0.0013, 0.0009, 0.0002, 1, K.SATYNA), [-0.0011, 0.0011].map(x => ({ P: [x, -0.0012, 0], X: Z, Y: GORA, s: x })), { ziarno: 0.7, zamknij: true, denka: K.ZLOTO });
}
/** Człony ramienia, każdy względem swojego przegubu: podstawa, obrotnica, ramię, przedramię, chwytak. */
const CZLONY = [
  B => B.obrot([pt(0.0019, 0, K.SATYNA, { b: 0.4 }), pt(0.0019, 0.0004, K.ZLOTO, { b: 0.5 }), pt(0.0015, 0.0005, K.PORCELANA), pt(0.0014, 0.0011, K.GRAFIT), pt(0, 0.0011)], 16, { ziarno: 0.1 }),
  B => B.obrot([pt(0.0012, 0.0011, K.PORCELANA), pt(0.0012, 0.0017, K.PORCELANA, { g: true }), pt(0.0008, 0.0024, K.PORCELANA, { g: true }), pt(0, 0.0025)], 14, { ziarno: 0.2 }),
  B => czlon(B, L1, 0.0013, 0.0009, 0.0011),
  B => czlon(B, L2, 0.001, 0.0006, 0.0009),
  B => {
    B.obrot([pt(0.0004, 0.0004, K.ZLOTO), pt(0.0004, -0.0007, K.JON, { p: 1.2 }), pt(0.0004, -0.0009, K.PORCELANA), pt(0.0008, -0.001, K.PORCELANA), pt(0.0008, -0.0013, K.GRAFIT), pt(0, -0.0013)].reverse(), 12, { ziarno: 0.6 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; B.plyta([[0.0004, -0.0012], [0.0009, -0.0012], [0.0011, -0.0021], [0.0006, -0.0027], [0.0005, -0.0024], [0.0008, -0.002]], [0, 0, 0], [Math.cos(a), 0, -Math.sin(a)], GORA, 0.0003, K.PORCELANA, K.ZLOTO, { ziarno: 0.6 }); }
  }
];
function czlon(B, l, w0, w1, r) {
  B.ciag(i => zaokraglony([w0, w0 * 1.15, w1][i], [w0, w0 * 0.9, w1][i] * 0.8, w1 * 0.25, 1, (sx, sy) => sy > 0 ? K.PORCELANA : K.SATYNA), [0, 0.35 * l, l].map(y => ({ P: [0, y, 0], X, Y: Z, s: y })), { ziarno: 0.35, zamknij: true, pion: true });
  const g = w0 * 0.62;
  B.obrot([pt(0, -g, K.ZLOTO), pt(0.6 * r, -g, K.ZLOTO), pt(r * 0.8, -0.8 * g, K.PORCELANA), pt(r * 0.8, 0.8 * g, K.ZLOTO), pt(0.6 * r, g, K.JON, { p: 0.8 }), pt(0.3 * r, g, K.ZLOTO), pt(0, g)], 12, { X, Y: Z, Z: [0, -1, 0], ziarno: 0.45 });
}

/** Siatka z listy robotów { rodzaj, a: [4], b: [3], s: skala, tygiel }. */
export function siatkaRobotow(lista) {
  const wzory = new Map(), wzor = (nazwa, f) => { if (!wzory.has(nazwa)) { const B = new Bryly(1 << 12); f(B); wzory.set(nazwa, B); } return wzory.get(nazwa); };
  const czesci = [];
  for (const r of lista) {
    if (r.rodzaj === RUCH.RAMIE) CZLONY.forEach((f, i) => czesci.push([wzor('ramie' + i, f), r, i]));
    else if (r.rodzaj === RUCH.DRON) czesci.push([wzor('dron', dron), r, 0]);
    else czesci.push([r.tygiel ? wzor('tygiel', B => wozek(B, true)) : wzor('wozek', B => wozek(B, false)), r, 0]);
  }
  const B = new Bryly(czesci.reduce((s, c) => s + c[0].v, 0) + 1), R1 = new Float32Array(B.max * 4), R2 = new Float32Array(B.max * 4);
  B.I = new Uint32Array(czesci.reduce((s, c) => s + c[0].n, 0) + 3);
  for (const [W, r, nr] of czesci) {
    const baza = B.v, s = r.s ?? 1;
    for (let i = 0; i < W.v * 3; i++) { B.P[baza * 3 + i] = W.P[i] * s; B.N[baza * 3 + i] = W.N[i]; }
    for (let i = 0; i < W.v * 2; i++) B.U[baza * 2 + i] = W.U[i] * s;
    B.A.set(W.A.subarray(0, W.v * 4), baza * 4);
    for (let i = 0; i < W.v; i++) { R1.set(r.a, (baza + i) * 4); R2.set(r.b, (baza + i) * 4); R2[(baza + i) * 4 + 3] = r.rodzaj * 8 + nr; }
    for (let i = 0; i < W.n; i++) B.I[B.n + i] = W.I[i] + baza;
    B.v += W.v; B.n += W.n;
  }
  const g = B.geometria();
  g.setAttribute('aRuch1', new BufferAttribute(R1.slice(0, B.v * 4), 4));
  g.setAttribute('aRuch2', new BufferAttribute(R2.slice(0, B.v * 4), 4));
  return g;
}

/** Położenie i normalna wierzchołka w ramie gryzu. Woła się wewnątrz `Fn` wierzchołka. */
export function ruchRobotow(czas) {
  const r1 = attribute('aRuch1', 'vec4').toVar(), r2 = attribute('aRuch2', 'vec4').toVar(), q = positionLocal.toVar(), n = normalLocal.toVar();
  const rodzaj = floor(r2.w.div(8).add(0.01)).toVar(), czl = r2.w.sub(rodzaj.mul(8)).toVar();
  // Baza robota: środek, przód T (poziomo albo wzdłuż jezdni), góra U.
  const C = vec3(0).toVar(), T = vec3(1, 0, 0).toVar(), U = vec3(0, 1, 0).toVar();
  const kier = phi => vec3(cos(phi), 0, sin(phi).negate());
  If(rodzaj.equal(RUCH.WOZEK), () => {
    // a: azymut startu, odsunięcie od krawędzi, prędkość kątowa, numer tarasu (4 = tor elektrowni).
    const phi = r1.x.add(r1.z.mul(czas)).toVar(), nr = r1.w, wyb = (f, inny) => TARASY.reduce((w, t, i) => nr.sub(i).abs().lessThan(0.5).select(float(f(t)), w), float(inny));
    const t = { h: zm(wyb(o => o.h, UKLAD.poklady[0])), szer: zm(wyb(o => o.szer, 0)), ile: zm(wyb(o => o.ile, 1)), faza: zm(wyb(o => o.faza, 0)), w: zm(wyb(o => o.w, 0)) };
    const poz = f => kier(f).mul(nr.greaterThan(3.5).select(float(0), krawedzTSL(t, f)).add(r1.y));
    C.assign(poz(phi)); C.y.assign(t.h);
    T.assign(normalize(poz(phi.add(0.002)).sub(poz(phi.sub(0.002)))));
  }).ElseIf(rodzaj.equal(RUCH.WAHADLO), () => {
    // a: azymut mostu, promień początku i końca, faza; b: odsunięcie w bok, wysokość końca, łuk.
    const e = abs(fract(czas.div(64).add(r1.w)).mul(2).sub(1)).toVar(), f = smoothstep(0.04, 0.96, e).toVar(), y1 = UKLAD.poklady[0];
    const poz = u => kier(r1.x).mul(mix(r1.y, r1.z, u)).add(vec3(0, mix(float(y1), r2.y, u.mul(u).mul(float(3).sub(u.mul(2)))).add(sin(u.mul(Math.PI)).mul(r2.z)), 0));
    C.assign(poz(f)); T.assign(normalize(poz(f.add(0.01)).sub(poz(f.sub(0.01))))); 
    C.addAssign(vec3(sin(r1.x).negate(), 0, cos(r1.x).negate()).mul(r2.x));
    U.assign(normalize(vec3(0, 1, 0).sub(T.mul(T.y))));
  }).ElseIf(rodzaj.equal(RUCH.DRON), () => {
    // a: skąd i faza; b: dokąd. Postój na obu końcach, potem łuk.
    const f = fract(czas.div(OKRES_DRONA).add(r1.w)).toVar(), e = smoothstep(0.08, 0.46, f).sub(smoothstep(0.56, 0.94, f)).toVar(), d = r2.xyz.sub(r1.xyz).toVar();
    C.assign(r1.xyz.add(d.mul(e))); C.y.addAssign(min(e.mul(e.oneMinus()).mul(4), 1).mul(PULAP).add(sin(czas.mul(0.7).add(r1.w.mul(40))).mul(0.0003)).add(0.0032));
    T.assign(normalize(vec3(d.x, 0, d.z)));
  }).Else(() => {
    // a: podstawa i faza; b: azymut pracy, skala, okres cyklu.
    const s = r2.y, tau = fract(czas.div(r2.z).add(r1.w)).toVar(), S = smoothstep(0.16, 0.38, tau).sub(smoothstep(0.66, 0.88, tau)).toVar(), ruch = S.mul(S.oneMinus()).mul(4).toVar();
    const a1 = mix(float(0.78), 0.3, ruch).toVar(), a2 = a1.add(mix(float(1.28), 1.02, ruch)).toVar(), kat = float(0).toVar(), o = vec3(0).toVar();
    If(czl.greaterThan(1.5), () => { o.assign(vec3(0, float(BARK).mul(s), 0)); kat.assign(a1); });
    If(czl.greaterThan(2.5), () => { o.addAssign(vec3(sin(a1), cos(a1), 0).mul(s.mul(L1))); kat.assign(a2); });
    If(czl.greaterThan(3.5), () => { o.addAssign(vec3(sin(a2), cos(a2), 0).mul(s.mul(L2))); kat.assign(0); });
    const c = cos(kat).toVar(), z = sin(kat).toVar(), obr = v => vec3(v.x.mul(c).add(v.y.mul(z)), v.y.mul(c).sub(v.x.mul(z)), v.z);
    q.assign(obr(q).add(o)); n.assign(obr(n));
    C.assign(r1.xyz);
    T.assign(kier(r2.x.add(czl.greaterThan(0.5).select(S.mul(2).sub(1).mul(1.15), float(0)))));
  });
  const W = T.cross(U).toVar(), osadz = v => T.mul(v.x).add(U.mul(v.y)).add(W.mul(v.z));
  return { p: C.add(osadz(q)), n: osadz(n) };
}
