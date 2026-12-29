// Budowa miasta — LINIE ENERGETYCZNE I RURY w obrazie: kształt z `trasaPolaczen.js` wypieczony w jedną siatkę na połączenie, wszystkie na jednym
// materiale. Połączeń jest kilka, więc siatka z wierzchołkami w metrach miasta kosztuje mniej niż osobne pule słupów, przewodów i podpór.
//
//  - WYGLĄD Terra Novy: biały, zwężany maszt ze złotym kołnierzem i skrzydłami na przewody; dwie rury obok siebie (woda i ścieki) na podporach.
//  - PRZEWÓD ma 5 cm, więc z daleka by znikał albo migotał: wierzchołek rozsuwa go do najmniejszej szerokości na ekranie.
//  - BUDOWA: każdy wierzchołek zna swoje miejsce `s` na trasie i punkt, z którego wyrasta (`kotw`). Front budowy (`ustawFront`) jedzie z dronami:
//    słup podnosi się z ziemi, przewód biegnie od poprzedniego słupa, rura układa się po kolei. Gotowe połączenie ma front na nieskończoności.
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, clamp, float, fract, length, max, mix, normalLocal, positionGeometry, sin, smoothstep, step, uniform, varying, vec3 } from 'three/tsl';
import { TRASA_3D, przewodW } from '../../src/game/cityBuilder/trasaPolaczen.js';

/** Części (atrybut `cz.x`). */
const CZ = Object.freeze({ biel: 0, grafit: 1, zloto: 2, izolator: 3, przewod: 4, rura: 5, sciek: 6, beton: 7, lampa: 8 });
export const WYGLAD_POLACZEN = Object.freeze({
  biel: [0.80, 0.78, 0.73], grafit: [0.045, 0.05, 0.055], zloto: [0.78, 0.56, 0.24], izolator: [0.10, 0.34, 0.36], przewod: [0.03, 0.032, 0.035],
  rura: [0.74, 0.76, 0.76], sciek: [0.20, 0.24, 0.24], beton: [0.40, 0.39, 0.37], lampa: [1.0, 0.09, 0.05],
  /** Przewody wzdłuż uniesionych ramion: [odsunięcie od osi, wysokość nad `h` − 2] (pasują do modelu `tn-bo-siec-slup`), długość izolatora; rury: rozstaw osi, boki, kołnierz co [m]. */
  przewody: [-6.4, -4.5, -2.6, 2.6, 4.5, 6.4].map((b) => [b, (Math.abs(b) - 2.6) * 0.579]), izolatorDl: 1.1, rozstawRur: 1.55, bokowRury: 24, kolnierz: 6,
  /** Przewód: promień [m] i najmniejsza szerokość na ekranie [px]. Wyrastanie: na ilu metrach frontu część staje się cała. */
  promien: 0.05, px: 1.1, wyrasta: 14
});
const FRONT_GOTOWE = 1e7;

// ------------------------------------------------------------------------------------------------ geometria

function zbieracz() {
  const P = [], N = [], C = [], K = [], I = [];
  /** Wierzchołek: miejsce, normalna, część, `s` na trasie, punkt wyrastania; `gr` > 0 — przewód rozsuwany do szerokości na ekranie. */
  const v = (p, n, cz, s, k, gr = 0) => { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); C.push(cz, s, gr); K.push(k[0], k[1], k[2]); return P.length / 3 - 1; };
  const q = (a, b, c, d) => I.push(a, b, c, a, c, d);
  /** Graniastosłup wzdłuż osi od A do B: promienie `ra`, `rb`, `n` boków; `U`, `W` — wersory przekroju; `s` i `k` na obu końcach. */
  function walec(A, B, ra, rb, n, U, W, cz, sa, sb, ka, kb, gr = 0, czapka = true) {
    const a = [], b = [], os = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    // przekrój lewoskrętny względem osi odwraca ściany, więc zwrot bierzemy ze znaku (U × W) · oś
    const prawy = (U[1] * W[2] - U[2] * W[1]) * os[0] + (U[2] * W[0] - U[0] * W[2]) * os[1] + (U[0] * W[1] - U[1] * W[0]) * os[2] >= 0;
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nn = [U[0] * c + W[0] * s, U[1] * c + W[1] * s, U[2] * c + W[2] * s];
      a.push(v([A[0] + nn[0] * ra, A[1] + nn[1] * ra, A[2] + nn[2] * ra], nn, cz, sa, ka, gr)); b.push(v([B[0] + nn[0] * rb, B[1] + nn[1] * rb, B[2] + nn[2] * rb], nn, cz, sb, kb, gr));
    }
    for (let i = 0; i < n; i++) if (prawy) q(a[i], a[i + 1], b[i + 1], b[i]); else q(b[i], b[i + 1], a[i + 1], a[i]);
    if (czapka && rb > 0.02) { const l = Math.sqrt(os[0] ** 2 + os[1] ** 2 + os[2] ** 2) || 1, nn = os.map((x) => x / l), o = v(B, nn, cz, sb, kb), r = []; for (let i = 0; i <= n; i++) { const e = b[i] * 3; r.push(v([P[e], P[e + 1], P[e + 2]], nn, cz, sb, kb)); } for (let i = 0; i < n; i++) if (prawy) I.push(o, r[i], r[i + 1]); else I.push(o, r[i + 1], r[i]); }
  }
  /** Prostopadłościan o środku `o`, półosiach `h` w wersorach X, Y poziomych i pionie. */
  function skrzynka(o, h, X, Y, cz, s, k) {
    const Z = [0, 0, 1], osie = [[X, Y, Z, h[0], h[1], h[2]], [Y, Z, X, h[1], h[2], h[0]], [Z, X, Y, h[2], h[0], h[1]]];
    for (const [a, b, c, ha, hb, hc] of osie) for (const z of [-1, 1]) {
      const n = c.map((x) => x * z), w = (i, j) => v([0, 1, 2].map((d) => o[d] + a[d] * ha * i + b[d] * hb * j + c[d] * hc * z), n, cz, s, k);
      const r = [w(-1, -1), w(1, -1), w(1, 1), w(-1, 1)]; if (z > 0) q(...r); else q(r[3], r[2], r[1], r[0]);
    }
  }
  return { v, q, walec, skrzynka, geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(N), 3));
    g.setAttribute('cz', new THREE.BufferAttribute(Float32Array.from(C), 3)); g.setAttribute('kotw', new THREE.BufferAttribute(Float32Array.from(K), 3));
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(I), 1));
    return g;
  }, get trojkaty() { return I.length / 3; } };
}
const X0 = [1, 0, 0], Y0 = [0, 1, 0];

/** Słup: maszt, kołnierz, skrzydła z izolatorami, kotwa kabla tam, gdzie linia schodzi pod ziemię, i lampa na wysokich. */
function slup(Z, w, kabel) {
  const V = WYGLAD_POLACZEN, k = [w.x, w.y, w.z], s = w.s, z = (h) => [w.x, w.y, w.z + h], c = Math.cos(w.kat), d = Math.sin(w.kat), bok = [-d, c, 0], wzdluz = [c, d, 0], H = w.h, f = Math.sqrt(H / TRASA_3D.slup.wys), gora = [0, 0, 1];      // wysoki słup nad rzeką jest też grubszy
  Z.walec(z(-1.2), z(0.55), 1.5 * f, 1.25 * f, 8, X0, Y0, CZ.beton, s, s, k, k);
  Z.walec(z(0.5), z(H - 4.2), 0.62 * f * f, 0.34, 8, X0, Y0, CZ.biel, s, s, k, k, 0, false);
  Z.walec(z(H - 4.2), z(H + 1.6), 0.34, 0.07, 8, X0, Y0, CZ.biel, s, s, k, k);
  Z.walec(z(H * 0.62), z(H * 0.62 + 0.45), 0.52 * f, 0.52 * f, 8, X0, Y0, CZ.zloto, s, s, k, k);
  Z.walec(z(H - 4.4), z(H - 3.7), 0.5, 0.5, 8, X0, Y0, CZ.zloto, s, s, k, k);
  const ramie = (b) => H - 2 + V.izolatorDl + (b - 2.6) * 0.579;
  const naW = (b, h) => [w.x + bok[0] * b, w.y + bok[1] * b, w.z + h];
  for (const m of [-1, 1]) {
    // skrzydło: dwie belki zbiegające się na końcu, lekko w górę
    Z.walec(naW(0.2 * m, ramie(0.2) - 0.7), naW(6.6 * m, ramie(6.6) + 0.1), 0.24, 0.09, 6, wzdluz, gora, CZ.biel, s, s, k, k);
    Z.walec(naW(0.2 * m, H + 1.4), naW(6.6 * m, ramie(6.6) + 0.18), 0.09, 0.06, 5, wzdluz, gora, CZ.grafit, s, s, k, k);
  }
  for (const [b, wyzej] of V.przewody) {
    Z.walec(naW(b, ramie(Math.abs(b))), naW(b, H - 2 + wyzej), 0.13, 0.13, 6, X0, Y0, CZ.izolator, s, s, k, k);
  }
  if (kabel) { Z.skrzynka([w.x + c * 1.1, w.y + d * 1.1, w.z + 1.1], [0.55, 0.9, 1.1], wzdluz, bok, CZ.grafit, s, k); Z.walec([w.x + c * 0.62, w.y + d * 0.62, w.z + 2], [w.x + c * 0.45, w.y + d * 0.45, w.z + H - 4.4], 0.12, 0.12, 5, X0, Y0, CZ.grafit, s, s, k, k); }
  if (H > 30) Z.walec(z(H + 1.5), z(H + 1.95), 0.16, 0.16, 6, X0, Y0, CZ.lampa, s, s, k, k);
}
/** Przewody przęsła A → B; pojawiają się, gdy front minie słup B. */
function przewody(Z, A, B) {
  const V = WYGLAD_POLACZEN, l = B.s - A.s, n = Math.max(6, Math.ceil(l / 9)), ka = [-Math.sin(A.kat), Math.cos(A.kat)], kb = [-Math.sin(B.kat), Math.cos(B.kat)];
  const dx = B.x - A.x, dy = B.y - A.y, d = Math.sqrt(dx * dx + dy * dy) || 1, U = [-dy / d, dx / d, 0], W = [0, 0, 1];
  for (const [b, wyzej] of V.przewody) {
    const p = (t) => [A.x + ka[0] * b + (B.x + kb[0] * b - A.x - ka[0] * b) * t, A.y + ka[1] * b + (B.y + kb[1] * b - A.y - ka[1] * b) * t, przewodW(A.z + A.h - 2, B.z + B.h - 2, l, t) + wyzej], start = p(0);
    for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n; Z.walec(p(t0), p(t1), V.promien, V.promien, 3, U, W, CZ.przewod, B.s + t0 * 20, B.s + t1 * 20, start, start, 1, false); }
  }
}
/** Punkty rury bez tych, które leżą na prostej (do 2 cm), najwyżej co 12 m: na równym gruncie rura ma trzy razy mniej trójkątów. */
function rzadziej(r) {
  const out = [r[0]];
  for (let a = 0, b = 1; b < r.length; b++) {
    const n = r[b + 1], prosta = n && n[3] - r[a][3] <= 12 && r.slice(a + 1, b + 1).every((q) => { const t = (q[3] - r[a][3]) / (n[3] - r[a][3] || 1); return [0, 1, 2].every((k) => Math.abs(r[a][k] + (n[k] - r[a][k]) * t - q[k]) < 0.02); });
    if (!prosta) { out.push(r[b]); a = b; }
  }
  return out;
}
function rury(Z, G, modele) {
  const V = WYGLAD_POLACZEN, R = TRASA_3D.rura, n = V.bokowRury;
  for (const r of G.rury.map(rzadziej)) for (const [o, cz, pr] of [[-V.rozstawRur / 2, CZ.rura, R.r], [V.rozstawRur / 2, CZ.sciek, R.r * 0.82]]) {
    let prz = null;
    for (let i = 0; i < r.length; i++) {
      const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], h = Math.sqrt(dx * dx + dy * dy) || 1, l = Math.sqrt(h * h + dz * dz), bok = [-dy / h, dx / h, 0], gor = [-dx / h * dz / l, -dy / h * dz / l, h / l];
      const q = [r[i][0] + bok[0] * o, r[i][1] + bok[1] * o, r[i][2]], pierscien = [];
      for (let k = 0; k <= n; k++) { const t = (k / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nn = [bok[0] * c + gor[0] * s, bok[1] * c + gor[1] * s, gor[2] * s]; pierscien.push(Z.v([q[0] + nn[0] * pr, q[1] + nn[1] * pr, q[2] + nn[2] * pr], nn, cz, r[i][3], [q[0], q[1], q[2] - 1.2])); }
      if (prz) for (let k = 0; k < n; k++) Z.q(prz[k], prz[k + 1], pierscien[k + 1], pierscien[k]);
      prz = pierscien;
    }
  }
  // kołnierze co kilka metrów: bez nich długa rura nie ma skali
  for (const r of G.rury) for (let s = Math.ceil((r[0][3] + 1) / V.kolnierz) * V.kolnierz, i = 1; s < r.at(-1)[3] - 1; s += V.kolnierz) {
    while (i < r.length - 1 && r[i][3] < s) i++;
    const a = r[i - 1], b = r[i], t = (s - a[3]) / (b[3] - a[3] || 1), q = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t), d = [0, 1, 2].map((k) => b[k] - a[k]), l = Math.sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2) || 1, h = Math.sqrt(d[0] ** 2 + d[1] ** 2) || 1, w = d.map((k) => k / l), bok = [-d[1] / h, d[0] / h, 0], gor = [-w[2] * d[0] / h, -w[2] * d[1] / h, h / l];
    for (const [o, cz, pr] of [[-V.rozstawRur / 2, CZ.rura, R.r], [V.rozstawRur / 2, CZ.sciek, R.r * 0.82]]) {
      const c = [q[0] + bok[0] * o, q[1] + bok[1] * o, q[2]], k = [c[0], c[1], c[2] - 1.2], x = (m) => c.map((v, j) => v + w[j] * m);
      Z.walec(x(-0.12), x(0), pr, pr + 0.09, 14, bok, gor, cz, s, s, k, k, 0, false); Z.walec(x(0), x(0.12), pr + 0.09, pr, 14, bok, gor, cz, s, s, k, k, 0, false);
    }
  }
  if (modele) return;
  for (const p of G.podpory) {
    const c = Math.cos(p.kat), s = Math.sin(p.kat), w = [c, s, 0], bok = [-s, c, 0], g = p.z1 - R.r - 0.1, k = [p.x, p.y, p.z0];
    if (g - p.z0 > 0.2) Z.skrzynka([p.x, p.y, (p.z0 + g) / 2], [0.32, 0.55, (g - p.z0) / 2], w, bok, CZ.beton, p.s, k);
    Z.skrzynka([p.x, p.y, g], [0.4, 1.55, 0.16], w, bok, CZ.beton, p.s, k);
    for (const [o, r] of [[-V.rozstawRur / 2, R.r], [V.rozstawRur / 2, R.r * 0.82]]) { const q = [p.x + bok[0] * o, p.y + bok[1] * o, p.z1], a = 0.17; Z.walec([q[0] - w[0] * a, q[1] - w[1] * a, q[2]], [q[0] + w[0] * a, q[1] + w[1] * a, q[2]], r + 0.05, r + 0.05, 16, bok, [0, 0, 1], CZ.zloto, p.s, p.s, k, k, 0, false); }
  }
  // betonowe gardło tam, gdzie rury wchodzą w ziemię
  G.odcinki.forEach((o, i) => { if (!o.pod) return; for (const [r, konc] of [[G.rury.find((q) => Math.abs(q.at(-1)[3] - o.od) < 0.5), -1], [G.rury.find((q) => Math.abs(q[0][3] - o.do) < 0.5), 0]]) { if (!r) continue; const e = r.at(konc), f = r.at(konc ? -4 : 3) || r.at(konc ? 0 : -1), dx = f[0] - e[0], dy = f[1] - e[1], l = Math.sqrt(dx * dx + dy * dy) || 1, w = [dx / l, dy / l, 0]; Z.skrzynka([e[0] + w[0] * 1.6, e[1] + w[1] * 1.6, e[2] + R.pod - 0.05], [1.7, 1.9, 0.32], w, [-w[1], w[0], 0], CZ.beton, e[3], [e[0], e[1], e[2]]); } });
}
/** `modele` — słupy, podpory i wejścia w ziemię stoją jako modele miasta (`modeleSieci.js`), tu zostają przewody i rury. Bez nich — proste zastępcze.
 *  Siatka jednego połączenia z `geometriaTrasy`. Współrzędne względem pierwszego punktu trasy (float32 kilometry od środka traci centymetry). */
export function siatkaPolaczenia(G, modele = false) {
  const Z = zbieracz();
  if (G.rodzaj === 'linia') {
    const doKabla = new Set(); G.odcinki.forEach((o, i) => { if (o.pod) for (const w of G.slupy) if (Math.abs(w.s - o.od) < 0.5 || Math.abs(w.s - o.do) < 0.5) doKabla.add(w.nr); });
    if (!modele) for (const w of G.slupy) slup(Z, w, doKabla.has(w.nr));
    for (const { a, b } of G.przesla) przewody(Z, G.slupy[a], G.slupy[b]);
  } else rury(Z, G, modele);
  const g = Z.geometria(), p0 = G.slupy[0] || (G.rury[0] ? { x: G.rury[0][0][0], y: G.rury[0][0][1] } : { x: 0, y: 0 }), o = [Math.round(p0.x), Math.round(p0.y)];
  for (const n of ['position', 'kotw']) { const a = g.getAttribute(n).array; for (let i = 0; i < a.length; i += 3) { a[i] -= o[0]; a[i + 1] -= o[1]; } }
  return { geometria: g, srodek: o, trojkaty: Z.trojkaty };
}

// ------------------------------------------------------------------------------------------------ materiał

function material(U) {
  const V = WYGLAD_POLACZEN, m = new THREE.MeshStandardNodeMaterial(), cz = attribute('cz', 'vec3');
  m.name = 'budowa: linie i rury';
  const front = uniform(FRONT_GOTOWE).onObjectUpdate(({ object }) => object.userData.front ?? FRONT_GOTOWE), srodek = uniform(new THREE.Vector3()).onObjectUpdate(({ object }) => object.position);
  m.positionNode = Fn(() => {
    // przewód: odsunięcie od osi rośnie z odległością, żeby zawsze miał `px` pikseli
    const p = positionGeometry.toVar(), d = length(p.add(srodek).sub(U.uOko));
    p.addAssign(normalLocal.mul(cz.z.mul(max(d.mul(U.uPx).mul(V.px * 0.5).sub(V.promien), 0.0))));
    const u = clamp(front.sub(cz.y).div(V.wyrasta), 0.0, 1.0);
    return mix(attribute('kotw', 'vec3'), p, u.mul(u).mul(float(3.0).sub(u.mul(2.0))));
  })();
  const c = varying(cz.x, 'vPoCz').setInterpolation('flat'), s = varying(cz.y, 'vPoS'), jest = (k) => step(abs(c.sub(k)), 0.5);
  const barwa = ['biel', 'grafit', 'zloto', 'izolator', 'przewod', 'rura', 'sciek', 'beton', 'lampa'].reduce((a, n) => a.add(vec3(...V[n]).mul(jest(CZ[n]))), vec3(0.0));
  // rura: spaw obok kołnierza
  const spaw = smoothstep(0.012, 0.02, abs(fract(s.div(6.0)).sub(0.5)));
  m.colorNode = barwa.mul(mix(float(0.72), float(1.0), spaw.add(float(1.0).sub(jest(CZ.rura).add(jest(CZ.sciek)))).min(1.0)));
  m.roughnessNode = float(0.42).add(jest(CZ.beton).mul(0.45)).add(jest(CZ.grafit).mul(0.15)).sub(jest(CZ.zloto).mul(0.12)).sub(jest(CZ.izolator).mul(0.25));
  m.metalnessNode = jest(CZ.zloto).mul(0.9).add(jest(CZ.przewod).mul(0.4));
  // lampa przeszkodowa: łagodny błysk co 2 s, w nocy pełna moc
  m.emissiveNode = vec3(...V.lampa).mul(jest(CZ.lampa)).mul(mix(float(0.6), float(5.0), U.uNoc)).mul(smoothstep(0.2, 0.9, sin(U.uCzas.mul(3.1)).mul(0.5).add(0.5)).mul(0.85).add(0.15));
  return m;
}

/** `uNoc` — uniform nocy miasta. */
export function utworzPolaczenia3D({ uNoc = uniform(0) } = {}) {
  const U = { uNoc, uCzas: uniform(0), uOko: uniform(new THREE.Vector3(0, 0, 500)), uPx: uniform(0.001) }, mat = material(U), grupa = new THREE.Group(), siatki = new Map();
  grupa.name = 'budowa: linie i rury';
  function dodaj(id, G, modele) {
    const { geometria, srodek, trojkaty } = siatkaPolaczenia(G, modele), m = new THREE.Mesh(geometria, mat);
    m.name = `budowa: ${G.rodzaj} ${id}`; m.position.set(srodek[0], srodek[1], 0); m.castShadow = m.receiveShadow = true; m.userData = { front: FRONT_GOTOWE, trojkaty, L: G.L }; m.updateMatrixWorld();
    grupa.add(m); siatki.set(id, m); return m;
  }
  function usun(id) { const m = siatki.get(id); if (!m) return false; grupa.remove(m); m.geometry.dispose(); siatki.delete(id); return true; }
  // Rozgrzewka: małe połączenia obu rodzajów daleko od miasta, żeby pierwsza linia gracza nie kompilowała materiału w klatce.
  const probny = { L: 200, odcinki: [], slupy: [], przesla: [], rury: [], podpory: [] }, daleko = [9e3, 9e3];
  const wzor = { ...probny, rodzaj: 'linia', slupy: [0, 90].map((s, nr) => ({ x: daleko[0] + s, y: daleko[1], z: 0, h: 34, kat: 0, s, nr })), przesla: [{ a: 0, b: 1 }] };
  dodaj('__rozgrzewka', wzor);
  return {
    grupa, material: mat, U,
    /** Nowy albo zmieniony kształt połączenia; front budowy zostaje. */
    ustaw(id, G, modele = false) { const f = siatki.get(id)?.userData.front; usun(id); const m = dodaj(id, G, modele); if (f !== undefined) m.userData.front = f; },
    usun, ma: (id) => siatki.has(id), lista: () => [...siatki.keys()].filter((k) => k !== '__rozgrzewka'),
    /** Front budowy w metrach trasy; null — gotowe. */
    ustawFront(id, s) { const m = siatki.get(id); if (m) m.userData.front = s === null ? FRONT_GOTOWE : s; },
    klatka({ czas, oko, px }) { U.uCzas.value = czas; if (oko) U.uOko.value.copy(oko); if (px) U.uPx.value = px; },
    stats: () => ({ polaczen: siatki.size - 1, trojkaty: [...siatki].reduce((s, [k, m]) => s + (k === '__rozgrzewka' ? 0 : m.userData.trojkaty), 0) })
  };
}
