// OSŁONY SILNIKÓW I CIĄG WSTECZNY — obraz (`okrety-szkielet/ciagWsteczny.js` liczy stan w rdzeniu). Pierścień wysuwa się
// z gardzieli za wylot, dwanaście płatków składa się w stożek i zamyka silnik, a gaz wychodzi szczeliną między wylotem
// a pierścieniem: na boki i do przodu. Dysza szczelinowa (Mars) ma zamiast pierścienia prostokątną ramę, a zamiast płatków
// dwie kolumny skrzydeł (`SKRZYDLA`); okrągła osłona wystawała poza jej obudowę i odsłaniała rogi. Tylko okręt gracza. Miejsce i poza dyszy przychodzą z `DyszeObraz.dodaj`, więc
// osłona jedzie z tą samą płytą co struga i znika razem z nią.
import * as THREE from 'three/webgpu';
import { createShipMaterial } from '../ships3d/shipMaterials3D.tsl.js';
import { SHIP3D_MAT as M } from '../ships3d/meshBuilder3D.js';
import { zastosujSwiatloKadluba } from './swiatloKadluba.js';
import { widokWAtmosferze } from './atmosfera.js';
import { PLATKI, SKRZYDLA, barwaPancerza, pierscienSilnika, platekSilnika, ramaSzczeliny, skrzydloSzczeliny, wymiarySzczeliny } from './brylyMechanizacji.js';

/** Strugi wsteczne na silnik i ich kierunek: tyle do przodu, reszta na boki. */
export const STRUGI_WSTECZ = Object.freeze({ ile: 6, przod: 0.6, bok: 0.8, promien: 0.24, dl: 6.5 });
const SILNIKOW = 12;
/**
 * Wysokość przez szerokość wylotów MAIN modelu: Mars ma pionowe szczeliny 56 × 148 (naped.py), pozostałe okręty — koła.
 * „Olimp” ma cztery szczeliny o dwóch kształtach i okrągłe dysze: osłony dostają szczeliny (rozciągane do swojej wysokości).
 */
export const proporcjaWylotow = d => d.klucz === 'supercapital-mars' ? 74 / 28 : d.klucz === 'olimp-mars' ? 2.75 : 1;
const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const KRAWEDZIE = new WeakMap();
/** Krawędź wylotu dyszy MAIN: { x — od punktu żaru ku rufie, r — promień wewnętrzny }, oba w metrach, z trójkątów modelu. */
export function krawedzWylotu(d, n) {
  let m = KRAWEDZIE.get(d.glb);
  if (!m) KRAWEDZIE.set(d.glb, m = new Map());
  const klucz = n.p.join();
  if (m.has(klucz)) return m.get(klucz);
  const P = d.glb.trafienia?.pos || [], N = 16, pasy = new Map();
  for (let i = 0; i < P.length; i += 3) {
    const y = (P[i + 1] - n.p[1]) / n.r, z = (P[i + 2] - n.p[2]) / (n.r * (n.proporcja || 1)), R = Math.sqrt(y * y + z * z), x = (n.p[0] - P[i]) / n.r;
    if (R < 0.85 || R > 1.75 || x < -0.3 || x > 5) continue;
    const b = Math.floor(x * 4);
    let e = pasy.get(b);
    if (!e) pasy.set(b, e = new Float64Array(N).fill(Infinity));
    const s = Math.floor((Math.atan2(z, y) / (2 * Math.PI) + 0.5) * N) % N;
    if (R < e[s]) e[s] = R;
  }
  // Najdalszy pas, w którym blacha obiega oś dookoła. Dalej są tylko osłony i lotki po jednej stronie.
  let wynik = { x: 0, r: n.r };
  for (const [b, e] of [...pasy].sort((a, c) => c[0] - a[0])) {
    const R = [...e].filter(Number.isFinite).sort((a, c) => a - c);
    if (R.length < 0.75 * N) continue;
    wynik = { x: Math.max(0, (b + 0.5) / 4 * n.r), r: R[R.length >> 1] * n.r };
    break;
  }
  m.set(klucz, wynik);
  return wynik;
}

export class OslonySilnikow {
  /** `okrety` — `SwiatOkretow3D` (mapa otoczenia i jej obrót), `d` — model gracza. */
  constructor(okrety, d) {
    this.d = d;
    const c = barwaPancerza(d), farba = f => '#' + new THREE.Color(c[0] * f, c[1] * f, c[2] * f).getHexString();
    const mat = this.material = widokWAtmosferze(zastosujSwiatloKadluba(createShipMaterial({ panelW: 9, panelH: 5, name: 'okręt — osłony silników',
      palette: { [M.PAINT]: { color: farba(0.72), rough: 0.55 }, [M.PANEL]: { color: '#3b3a3d', rough: 0.42, metal: 0.75 } } }), { tag: 'oslony' }));
    mat.envMap = okrety.envMapNowy || okrety.envMap;
    mat.envMapRotation = okrety.obrotOtoczenia;
    const prop = proporcjaWylotow(d), szczelina = prop > 1;
    this.wymiary = szczelina ? wymiarySzczeliny(prop) : null;       // null — wylot okrągły
    this.prop = prop;
    this.platki = new THREE.InstancedMesh((szczelina ? skrzydloSzczeliny(prop) : platekSilnika()).toGeometry(THREE), mat, PLATKI.ile * SILNIKOW);
    this.pierscienie = new THREE.InstancedMesh((szczelina ? ramaSzczeliny(prop) : pierscienSilnika()).toGeometry(THREE), mat, SILNIKOW);
    this.siatki = [this.platki, this.pierscienie];
    for (const s of this.siatki) { s.frustumCulled = false; s.visible = false; s.count = 0; s.receiveShadow = true; }
    this.platki.name = 'osłony silników: płatki'; this.pierscienie.name = 'osłony silników: pierścienie';
    this.n = 0;
    this.k = 0;               // otwarcie do obrazu: krok fizyki ma 60 Hz, obraz bywa szybszy
    this.t = NaN;
    // osie dyszy w świecie: od rufy, w bok, w górę przekroju; środek pierścienia, promienie
    this.X = new Float64Array(3); this.Y = new Float64Array(3); this.Z = new Float64Array(3); this.S = new Float64Array(3);
    this.r = 0; this.szczelina = 0; this.zz = 1;   // zz — wysokość tej szczeliny względem wzorca
  }
  poczatek(ox, oy, oz, cel, czas) {
    const dt = Number.isFinite(this.t) ? Math.min(0.25, Math.max(0, czas - this.t)) : 0;
    this.t = czas; this.n = 0;
    this.k += Math.min(2.2 * dt, Math.max(-2.2 * dt, cel - this.k));
    for (const s of this.siatki) if (s.position.x !== ox || s.position.y !== oy || s.position.z !== oz) { s.position.set(ox, oy, oz); s.updateMatrixWorld(); }
  }
  /** Dysza `n` w punkcie `p` (względem początku pul), oś wydechu `d`, pion przekroju `g` — wszystko w świecie. */
  dodaj(n, p, d, g) {
    if (this.k <= 0.001 || this.n >= SILNIKOW || (this.wymiary && !(n.proporcja > 1))) return false;
    const { X, Y, Z, S } = this, w = krawedzWylotu(this.d, n), P = PLATKI;
    const q = g[0] * d[0] + g[1] * d[1] + g[2] * d[2];
    for (let i = 0; i < 3; i++) { X[i] = d[i]; Z[i] = g[i] - q * d[i]; }
    const l = Math.sqrt(Z[0] * Z[0] + Z[1] * Z[1] + Z[2] * Z[2]) || 1;
    for (let i = 0; i < 3; i++) Z[i] /= l;
    Y[0] = Z[1] * X[2] - Z[2] * X[1]; Y[1] = Z[2] * X[0] - Z[0] * X[2]; Y[2] = Z[0] * X[1] - Z[1] * X[0];
    const Q = this.wymiary, zz = this.zz = Q ? n.proporcja / this.prop : 1, E = Q ? SKRZYDLA : P, r = this.r = Q ? E.szer * n.r : 0.96 * w.r / (P.promien + 0.075), zawias = Q ? E.zawias : P.promien;
    const wysun = gladko(0, 0.45, this.k), x = w.x + r * (wysun * (E.schowek + E.wysuw) - E.schowek), kat = P.kat * gladko(0.34, 1, this.k);
    for (let i = 0; i < 3; i++) S[i] = p[i] + X[i] * x;
    this.szczelina = (w.x - x) * 0.5;       // środek szczeliny względem pierścienia
    const A = this.pierscienie.instanceMatrix.array, B = this.platki.instanceMatrix.array, c = Math.cos(kat), s = Math.sin(kat);
    kolumny(A, this.n * 16, X, r, Y, r, Z, r * zz, S[0], S[1], S[2]);
    for (let j = 0; j < P.ile; j++) {
      // Płatki stoją na okręgu; skrzydła szczeliny w rzędach, pierwsza połowa przy boku +Y, druga przy −Y.
      const f = j / P.ile * 2 * Math.PI, rz = SKRZYDLA.rzedow, cy = Q ? (j < rz ? 1 : -1) : Math.cos(f), cz = Q ? 0 : Math.sin(f);
      const o = (this.n * P.ile + j) * 16, dz = Q ? (2 * (j % rz) + 1 - rz) * Q.w * r * zz : 0;
      for (let i = 0; i < 3; i++) {
        const pr = Y[i] * cy + Z[i] * cz, st = -Y[i] * cz + Z[i] * cy;
        B[o + i] = (X[i] * c - pr * s) * r;
        B[o + 4 + i] = -st * r * zz;
        B[o + 8 + i] = (X[i] * s + pr * c) * r;
        B[o + 12 + i] = S[i] + pr * zawias * r + Z[i] * dz;
      }
      B[o + 3] = B[o + 7] = B[o + 11] = 0; B[o + 15] = 1;
    }
    this.n++;
    return true;
  }
  /** Struga wsteczna `j` ostatniej dyszy → out: punkt 3, kierunek 3, promień. */
  struga(j, out) {
    const { X, Y, Z, S, wymiary: Q } = this, W = STRUGI_WSTECZ, f = (j + 0.5) / W.ile * 2 * Math.PI, pol = W.ile / 2;
    // przy szczelinie po połowie strug na dłuższy bok
    const cy = Q ? (j < pol ? 1 : -1) : Math.cos(f), cz = Q ? 0 : Math.sin(f), R = this.r * (Q ? 1 : PLATKI.promien), dz = Q ? (2 * (j % pol) + 1 - pol) / pol * 0.93 * Q.H * this.r * this.zz : 0;
    for (let i = 0; i < 3; i++) {
      const pr = Y[i] * cy + Z[i] * cz;
      out[i] = S[i] + X[i] * this.szczelina + pr * R * 0.98 + Z[i] * dz;
      out[3 + i] = pr * W.bok - X[i] * W.przod;
    }
    out[6] = this.r * W.promien;
    return out;
  }
  koniec() {
    this.platki.count = this.n * PLATKI.ile; this.pierscienie.count = this.n;
    for (const s of this.siatki) { s.visible = this.n > 0; if (this.n) s.instanceMatrix.needsUpdate = true; }
  }
  doRozgrzewki() {
    const m = new THREE.Matrix4();
    for (const s of this.siatki) { s.count = 2; s.setMatrixAt(0, m); s.setMatrixAt(1, m); s.instanceMatrix.needsUpdate = true; }
  }
}
function kolumny(M4, o, X, a, Y, b, Z, c, x, y, z) {
  for (let i = 0; i < 3; i++) { M4[o + i] = X[i] * a; M4[o + 4 + i] = Y[i] * b; M4[o + 8 + i] = Z[i] * c; }
  M4[o + 3] = M4[o + 7] = M4[o + 11] = 0; M4[o + 12] = x; M4[o + 13] = y; M4[o + 14] = z; M4[o + 15] = 1;
}
