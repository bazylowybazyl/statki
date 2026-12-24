// ============================================================
// NOWE SŁOŃCE — grafy TSL tarczy i korony (nowa gra, `Core3D.jedenSwiat`; wariant „nowe” w `slonceWybory.js`).
//
// Kod przetłumaczony z GLSL na TSL z projektu Worldsmith (© 2026 Ovidiu Ionescu, licencja MIT — nota i pełny tekst
// licencji: `docs/ZASLUGI.md`): program `SUN_FS` w `src/render/sky.js` (`starlimb`, `photosphere`, `granules`,
// `prominences`, korona `starDisc`; opis `docs/SKY.md`). Wzorzec rysuje tarczę w passie nieba; tu kula i kwadrat korony
// w świecie (nasze), wzory, stałe i kolejność warstw prawie 1:1:
//   TARCZA (kula, nieprzezroczysta, zapis głębi — planeta przed Słońcem je zasłania, ring za nim nie wychodzi na tarczę):
//     pociemnienie brzegowe 1 − (0,50; 0,62; 0,78)(1 − μ^0,8); fotosfera tylko na dużej tarczy (> ~7 px promienia,
//     płynnie): granulacja z komórek (pokolenia 19 / 62 / 200 komórek na promień, każde gaśnie poniżej ~3 px na komórkę
//     i powyżej ~100 px), cętkowanie, plamy z półcieniem w pasie średnich szerokości, pochodnie ku brzegowi;
//   KORONA (kwadrat twarzą do kamery w środku Słońca, addytywnie, test głębi bez zapisu — kula zasłania jego środek):
//     wysokość h = kąt od środka / promień kątowy, jasna korona wewnętrzna e^(−8(h−1)), zewnętrzna h^−3,1 z równikowymi
//     strugami i drobnymi promieniami (szum w (kierunek, log h)), aureola, a na dużej tarczy chromosfera i protuberancje.
// Uproszczenia wobec wzorca (koszt pełnego kadru 5120 × 1440): mniej oktaw szumu, odkształcenie granulacji sinusami
// zamiast pola szumu, pole plam i niskie oktawy cętkowania liczone w wierzchołkach (kula 512 × 256), protuberancje
// i żywopłot chromosfery z 3 oktawami.
//
// Wszystko HDR (emiter > 1 — bierze go JEDEN bloom Core3D, bez kolan). Bez pow() z ujemną podstawą (potęgi przez
// mnożenie albo exp / log z dodatnich), wyjścia nieujemne. Graf RAZ na moduł (jeden materiał tarczy, jeden korony —
// jedno Słońce); wartości w uniformach `SLONCE_U` (`.value`). Pozycja Słońca w `mesh.position` (duże liczby na CPU).
// ============================================================
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, abs, atan, clamp, dot, exp, float, floor, fract, int, ivec3, length, log, max, min, mix, normalize, normalView,
  positionLocal, positionViewDirection, select, sin, smoothstep, sqrt, uint, uniform, uvec3, varying, vec2, vec3, vec4
} from 'three/tsl';
import { blendAddytywnePremul } from '../tsl/mieszanie.js';
import { ZNACZNIK_PUSTKI, ZNACZNIK_TARCZY } from './slonceWybory.js';

/** Uniformy obu materiałów (`.value`; ustawia `SlonceNowe` co klatkę). Wektory od zer (pułapka 46). */
export const SLONCE_U = {
  czas: uniform(0),
  // tarcza
  rad: uniform(new THREE.Vector3(0, 0, 0)),       // HDR radiancja środka tarczy (barwa × jasność × energia)
  px: uniform(0),                                  // promień rysowanej tarczy [px]
  // korona
  dR: uniform(4),                                  // odległość oka od środka / promień rysowanej kuli
  kat: uniform(0.01),                              // promień kątowy rysowanej tarczy [rad]
  rhoMax: uniform(10),                             // pół boku kwadratu korony [promienie, w płaszczyźnie środka]
  hMax: uniform(18),                               // zasięg kwadratu korony [h]: korona i aureola gasną do zera przy nim
  blask: uniform(5),                               // luminancja korony (max(luminancja tarczy, 5) — wzorzec)
  zasieg: uniform(3),                              // h, do którego liczona jest struktura korony
  barwa: uniform(new THREE.Vector3(0, 0, 0)),      // odcień (radiancja / luminancja)
  aa: uniform(0.01),                               // kąt piksela / promień kątowy
  duza: uniform(0),                                // 0–1: tarcza duża na ekranie (chromosfera, protuberancje)
  aureola: uniform(0)                              // współczynnik aureoli (wzorzec: blask · (kąt / 0,0047)² · 1,6e−6)
};

const LUM = vec3(0.2126, 0.7152, 0.0722);
const TAU = Math.PI * 2;

// ── Szum (czyste funkcje; hasz wklejany — pułapka 35) ─────────────────────────────
const haszU = (c) => {
  const q = uvec3(c).mul(uvec3(1597334673, 3812015801, 2798796415)).toVar();
  const h = q.x.bitXor(q.y).bitXor(q.z).mul(uint(1597334673)).toVar();
  h.assign(h.bitXor(h.shiftRight(uint(16))));
  h.assign(h.mul(uint(2246822519)));
  h.assign(h.bitXor(h.shiftRight(uint(13))));
  return h;
};

/** Szum gradientowy 3D, wygładzenie kwintyczne; wynik ~[−1, 1]. */
export const slonceSzum = /*@__PURE__*/ Fn(([p]) => {
  const i = ivec3(floor(p)).toVar();
  const f = fract(p).toVar();
  const u = f.mul(f).mul(f).mul(f.mul(f.mul(6.0).sub(15.0)).add(10.0)).toVar();
  const g = (x, y, z) => {
    const h = haszU(i.add(ivec3(x, y, z)));
    const gr = vec3(
      float(h.bitAnd(uint(1023))),
      float(h.shiftRight(uint(10)).bitAnd(uint(1023))),
      float(h.shiftRight(uint(20)).bitAnd(uint(1023)))
    ).mul(2.0 / 1023.0).sub(1.0);
    return dot(gr, f.sub(vec3(x, y, z)));
  };
  return mix(
    mix(mix(g(0, 0, 0), g(1, 0, 0), u.x), mix(g(0, 1, 0), g(1, 1, 0), u.x), u.y),
    mix(mix(g(0, 0, 1), g(1, 0, 1), u.x), mix(g(0, 1, 1), g(1, 1, 1), u.x), u.y),
    u.z
  ).mul(1.5);
}).setLayout({ name: 'slonceSzum', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });

/** Komórki (Worley 3 × 3 × 3): vec3(F1, F2, jasność komórki). */
export const slonceKomorki = /*@__PURE__*/ Fn(([p]) => {
  const ip = ivec3(floor(p)).toVar();
  const fp = fract(p).toVar();
  const f1 = float(9.0).toVar();
  const f2 = float(9.0).toVar();
  const r1 = float(0.5).toVar();
  Loop(
    { start: -1, end: 1, condition: '<=', name: 'kz' },
    { start: -1, end: 1, condition: '<=', name: 'ky' },
    { start: -1, end: 1, condition: '<=', name: 'kx' },
    ({ kx, ky, kz }) => {
      const c = ivec3(kx, ky, kz).toVar();
      const h = haszU(ip.add(c)).toVar();
      const o = vec3(
        float(h.bitAnd(uint(1023))),
        float(h.shiftRight(uint(10)).bitAnd(uint(1023))),
        float(h.shiftRight(uint(20)).bitAnd(uint(1023)))
      ).mul(0.84 / 1023.0).add(0.08);
      const d = vec3(c).add(o).sub(fp).toVar();
      const dd = dot(d, d).toVar();
      r1.assign(select(dd.lessThan(f1), float(h.mul(uint(747796405)).shiftRight(uint(24))).div(255.0), r1));
      f2.assign(min(f2, max(f1, dd)));
      f1.assign(min(f1, dd));
    }
  );
  return vec3(sqrt(f1), sqrt(f2), r1);
}).setLayout({ name: 'slonceKomorki', type: 'vec3', inputs: [{ name: 'p', type: 'vec3' }] });

/**
 * Komórki TANIO (2 × 2 × 2 — najgęstsze pokolenie granulacji): komórki kraty najbliższe punktowi w każdej osi (z połowy
 * komórki, w której leży punkt). Punkt komórki z tego samego haszu co `slonceKomorki`; daleki sąsiad bywa pominięty
 * (rzadko złe F2 — przy amplitudzie 0,18 i komórce kilku px niewidoczne). vec3(F1, F2, jasność komórki).
 */
export const slonceKomorki8 = /*@__PURE__*/ Fn(([p]) => {
  const ip = ivec3(floor(p.sub(0.5))).toVar();
  const fp = p.sub(vec3(ip)).toVar();
  const f1 = float(9.0).toVar();
  const f2 = float(9.0).toVar();
  const r1 = float(0.5).toVar();
  Loop(
    { start: 0, end: 1, condition: '<=', name: 'mz' },
    { start: 0, end: 1, condition: '<=', name: 'my' },
    { start: 0, end: 1, condition: '<=', name: 'mx' },
    ({ mx, my, mz }) => {
      const c = ivec3(mx, my, mz).toVar();
      const h = haszU(ip.add(c)).toVar();
      const o = vec3(
        float(h.bitAnd(uint(1023))),
        float(h.shiftRight(uint(10)).bitAnd(uint(1023))),
        float(h.shiftRight(uint(20)).bitAnd(uint(1023)))
      ).mul(0.84 / 1023.0).add(0.08);
      const d = vec3(c).add(o).sub(fp).toVar();
      const dd = dot(d, d).toVar();
      r1.assign(select(dd.lessThan(f1), float(h.mul(uint(747796405)).shiftRight(uint(24))).div(255.0), r1));
      f2.assign(min(f2, max(f1, dd)));
      f1.assign(min(f1, dd));
    }
  );
  return vec3(sqrt(f1), sqrt(f2), r1);
}).setLayout({ name: 'slonceKomorki8', type: 'vec3', inputs: [{ name: 'p', type: 'vec3' }] });

/** fbm n oktaw (stała liczba — rozwinięte w JS), wzmocnienie `gain`, częstość × 2,02; amplituda od 0,5. */
const fbm = (p0, n, gain) => {
  let s = null;
  let amp = 0.5;
  const p = vec3(p0);
  for (let k = 0; k < n; k++) {
    const t = slonceSzum(k === 0 ? p : p.mul(Math.pow(2.02, k))).mul(amp);
    s = s ? s.add(t) : t;
    amp *= gain;
  }
  return s;
};

// ── Tarcza ─────────────────────────────────────────────────────────────────────────
function granulacja(p, t, tanio = false) {
  // tanie odkształcenie dziedziny (wzorzec: pole szumu) — brzegi komórek faliste
  const wp = p.add(vec3(sin(p.y.mul(1.7).add(p.z).add(t)), sin(p.z.mul(1.9).add(p.x).sub(t)), sin(p.x.mul(1.5).add(p.y)))
    .mul(0.35)).toVar();
  const w = (tanio ? slonceKomorki8 : slonceKomorki)(wp.add(vec3(0.0, t.mul(3.0), 0.0))).toVar();
  return smoothstep(0.0, 0.42, w.y.sub(w.x)).sub(0.68).add(w.z.sub(0.5).mul(0.25));
}

/** Pokolenia granulacji: komórki na promień, amplituda, tempo, wyszukiwanie 2 × 2 × 2 (najgęstsze). */
const POKOLENIA = [[19, 0.42, 1.0, false], [62, 0.26, 2.0, false], [200, 0.18, 3.0, true]];
/** Pokolenie gaśnie poniżej ~3 px na komórkę (wzorzec) i powyżej `GRANULACJA_PX_MAX` (następne już jest — koszt);
 * przy brzegu (μ < ~0,3, komórki ściśnięte skrótem w nitki) granulacji nie ma. */
export const GRANULACJA_PX_MAX = Object.freeze([40, 80]);
export const GRANULACJA_MU = Object.freeze([0.2, 0.35]);

function budujTarcze() {
  const U = SLONCE_U;
  const n0 = normalize(positionLocal);
  // pole plam i niskie oktawy cętkowania — w wierzchołkach (skala ≥ 1/11 promienia; kula 512 × 256)
  const tV = U.czas.mul(0.018);
  const wypacz = vec3(slonceSzum(n0.mul(6.0)), slonceSzum(n0.mul(6.0).add(5.2)), slonceSzum(n0.mul(6.0).add(9.7))).mul(0.35);
  const vPlamy = varying(fbm(n0.mul(2.7).add(wypacz).add(11.0), 3, 0.55).sub(0.04), 'vSloncePlamy');
  const vCetki = varying(fbm(n0.mul(5.2).add(tV), 2, 0.62), 'vSlonceCetki');
  const vN = varying(n0, 'vSlonceN');

  const fragmentNode = Fn(() => {
    const n = normalize(vN).toVar();
    const mu = clamp(dot(normalize(normalView), positionViewDirection), 0.0, 1.0).toVar();
    // pociemnienie brzegowe wzorca (μ^0,8 przez exp / log z dodatniej podstawy)
    const mu08 = exp(log(max(mu, 1e-5)).mul(0.8));
    const limb = vec3(1.0).sub(vec3(0.5, 0.62, 0.78).mul(float(1.0).sub(mu08))).toVar();
    const px = U.px;
    const t = U.czas.mul(0.018).toVar();
    const level = float(1.0).toVar();
    // granulacja: pokolenie gaśnie poniżej ~3 px na komórkę (wzorzec) i powyżej ~100 px (koszt — następne już jest)
    const brzegG = smoothstep(GRANULACJA_MU[0], GRANULACJA_MU[1], mu).toVar();
    POKOLENIA.forEach(([g, amp, tempo, tanio], k) => {
      const naKom = px.div(g);
      const w = smoothstep(2.2, 5.5, naKom).mul(float(1.0).sub(smoothstep(GRANULACJA_PX_MAX[0], GRANULACJA_PX_MAX[1], naKom)))
        .mul(brzegG).toVar();
      If(w.greaterThan(0.001), () => {
        level.mulAssign(float(1.0).add(w.mul(granulacja(n.mul(g).add(7.0 * k), t.mul(tempo), tanio)).mul(amp)));
      });
    });
    // cętkowanie (wyższe oktawy na fragment), plamy, pochodnie — od ~7 px promienia
    const wM = smoothstep(7.0, 26.0, px).toVar();
    const cool = 0.5;   // gwiazda 5800 K (wzorzec: 1 − smoothstep(4200, 7200, T))
    const cetki = vCetki.add(fbm(n.mul(5.2 * 4.04).add(t), 2, 0.62).mul(0.62 * 0.62)).toVar();
    level.mulAssign(float(1.0).add(wM.mul(cetki).mul(0.55 + 0.45 * cool)));
    const s = vPlamy.sub(0.08 * (1 - cool)).toVar();
    const pas = float(1.0).sub(smoothstep(0.3, 0.7, abs(n.z))).toVar();
    const pol = smoothstep(0.19, 0.235, s).mul(pas).toVar();
    const cien = smoothstep(0.262, 0.30, s).mul(pas).toVar();
    const wlokna = float(1.0).toVar();
    If(pol.mul(wM).greaterThan(0.001), () => { wlokna.assign(float(1.0).add(fbm(n.mul(38.0), 2, 0.6).mul(0.6))); });
    level.mulAssign(float(1.0).sub(wM.mul(clamp(pol.mul(0.45).mul(wlokna).add(cien.mul(0.45)), 0.0, 1.0))));
    level.assign(max(level, 0.0));
    const pochodnie = float(0.0).toVar();
    const brzeg = float(1.0).sub(mu).toVar();
    If(wM.mul(brzeg).greaterThan(0.02), () => {
      const plage = smoothstep(0.08, 0.19, s).mul(float(1.0).sub(pol)).mul(pas);
      pochodnie.assign(wM.mul(clamp(fbm(n.mul(14.0), 2, 0.6).mul(3.0), 0.0, 1.0)).mul(plage.add(0.2)).mul(brzeg.mul(sqrt(brzeg))));
    });
    const ton = mix(vec3(1.0, 0.5, 0.24), vec3(1.0), clamp(level.mul(level).mul(1.05), 0.0, 1.0));
    const foto = ton.mul(level).add(vec3(pochodnie.mul(0.6))).toVar();
    // fotosfera od ~7 px promienia (wzorzec: próg 7 px) — płynnie, bez wyskoku
    const surf = limb.mul(mix(vec3(1.0), foto, smoothstep(5.0, 9.0, px)));
    // alfa = ZNACZNIK TARCZY (slonceWybory.js) — maska smug i sonda zasłonięcia czytają z niej widoczną część tarczy
    return vec4(max(U.rad.mul(surf), vec3(0.0)), ZNACZNIK_TARCZY);
  })();
  return fragmentNode;
}

/** Zasięg korony i aureoli [promienie kątowe tarczy] — wzorzec 26 (gaśnie od 14); u nas 18 (od ~10): kwadrat korony
 * pokrywa mniej kadru przy dużej tarczy, poza 10 h jasność < 1 % brzegowej. */
export const KORONA_H = 18;

// ── Korona ─────────────────────────────────────────────────────────────────────────
// Protuberancje: stałe sześciu łuków z haszu (deterministycznie, bez Math.random).
function haszStaly(i, j) {
  let h = Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(j + 7, 0x85ebca6b);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const LUKI = Array.from({ length: 6 }, (_, i) => ({
  x: haszStaly(i, 11), y: haszStaly(i, 5), z: haszStaly(i, 17), x2: haszStaly(i, 23), y2: haszStaly(i, 9), z2: haszStaly(i, 31)
}));

function protuberancje(dir, z, t) {
  const ang = atan(dir.y, dir.x.add(1e-12)).toVar();   // atan2(0, 0) — bezpiecznik
  const suma = float(0.0).toVar();
  LUKI.forEach((r, i) => {
    if (r.y2 < 0.2) return;
    const w = 0.045 + (0.2 - 0.045) * r.y * r.y;
    const tall = w * (0.5 + 0.75 * r.z);
    // a = ang − kąt łuku (zawinięte do [−π, π)), dryf w czasie
    const a0 = ang.sub(r.x * TAU).sub(t.mul(0.15 * (r.x2 - 0.5))).add(Math.PI);
    const a = a0.sub(floor(a0.div(TAU)).mul(TAU)).sub(Math.PI).toVar();
    If(abs(a).lessThan(w * 1.8).and(z.lessThan(tall * 1.8)), () => {
      const q = vec2(a.add(z.mul(r.z2 - 0.5)).div(w), z.div(tall)).toVar();
      const nz = fbm(vec3(a.mul(26.0), z.mul(34.0).sub(t.mul(5.0)), i * 3.1), 3, 0.6).toVar();
      const d = length(q).sub(1.0).add(nz.mul(0.5)).toVar();
      const d2 = d.add(0.34);
      const nic = exp(d.mul(d).div(-0.018)).add(exp(d2.mul(d2).div(-0.01)).mul(0.55)).add(exp(d.mul(d).div(-0.18)).mul(0.12));
      const wl = clamp(fbm(vec3(atan(q.y, q.x.add(1e-12)).mul(2.2), length(q).add(nz.mul(0.3)).mul(13.0).sub(t.mul(2.0)), i), 2, 0.62).mul(2.4).add(0.5), 0.0, 1.0);
      suma.addAssign(nic.mul(wl).mul(0.45 + 0.75 * r.y2));
    });
  });
  const zyw = smoothstep(0.06, 0.34, fbm(vec3(dir.mul(13.0), z.mul(34.0).sub(t.mul(4.0))), 3, 0.62)).mul(exp(z.mul(-34.0)));
  const miejsce = smoothstep(-0.05, 0.22, slonceSzum(vec3(dir.mul(2.6), t.mul(0.5))));
  return suma.add(zyw.mul(miejsce).mul(0.9));
}

function budujKorone() {
  const U = SLONCE_U;
  const vQ = varying(positionLocal.xy, 'vSlonceKorona');
  const fragmentNode = Fn(() => {
    const q = vQ.mul(U.rhoMax).toVar();                 // [promienie] w płaszczyźnie środka, prostopadłej do wzroku
    const rho = max(length(q), 1e-6).toVar();
    const dir = q.div(rho).toVar();
    const h = atan(rho, U.dR).div(max(U.kat, 1e-6)).toVar();   // kąt od środka / promień kątowy (1 — brzeg tarczy)
    const hh = max(h, 1.0).toVar();
    const lh = log(hh).toVar();
    const t = U.czas.mul(0.012).toVar();
    const duza = U.duza;
    // struktura korony tylko tam, gdzie korona jest dość jasna (wzorzec: reach)
    const smuga = float(0.0).toVar();
    const promienie = float(0.0).toVar();
    If(hh.lessThan(U.zasieg), () => {
      const zanik = float(1.0).sub(smoothstep(U.zasieg.mul(0.6), U.zasieg, hh));
      // strugi: fbm w (kierunek, log h) — wzorzec odkształca dziedzinę polem szumu (3 szumy więcej na piksel); tu tanio:
      // przesunięcie log h o jeden szum kierunku (strugi zginają się, koszt ~1/3)
      const sp = vec3(dir.mul(1.7), lh.mul(0.9).sub(t)).toVar();
      const zgiecie = slonceSzum(vec3(dir.mul(2.2), t.mul(0.5)));
      smuga.assign(fbm(sp.add(vec3(0.0, 0.0, zgiecie.mul(0.45))), 3, 0.55).mul(zanik));
      promienie.assign(fbm(vec3(dir.mul(11.0), lh.mul(1.6).sub(t.mul(2.0))), 3, 0.6).mul(zanik));
    });
    const ax = abs(dir.x);
    const rownik = ax.mul(ax).mul(ax).mul(0.7).add(0.65);
    const wew = exp(hh.sub(1.0).mul(-8.0)).mul(0.03);
    const zew = exp(lh.mul(-3.1)).mul(0.0052).mul(rownik);   // h^−3,1
    const koniec = float(1.0).sub(smoothstep(U.hMax.mul(0.7), U.hMax, hh)).toVar();
    const k = wew.add(zew).mul(max(smuga.mul(2.1).add(promienie.mul(1.1)).add(1.0), 0.12)).mul(mix(0.75, 1.0, duza)).mul(koniec);
    const kol = mix(U.barwa, vec3(0.92, 0.95, 1.0), smoothstep(1.0, 2.6, hh).mul(0.7)).mul(U.blask).mul(k).toVar();
    // aureola: słaba szeroka poświata pyłu
    const katA = hh.mul(U.kat);
    kol.addAssign(U.barwa.mul(U.aureola).div(katA.mul(katA).mul(40.0).add(0.012)).mul(koniec));
    // chromosfera i protuberancje na dużej tarczy
    If(duza.greaterThan(0.001).and(hh.lessThan(1.45)), () => {
      const x = hh.sub(1.006).div(U.aa.add(0.006));
      const rant = exp(x.mul(x).negate());
      const wl = clamp(fbm(vec3(dir.mul(70.0), hh.sub(1.0).mul(25.0)), 2, 0.6).mul(2.5).add(1.0), 0.0, 1.0);
      const prom = protuberancje(dir, hh.sub(1.0), t);
      kol.addAssign(vec3(1.0, 0.17, 0.14).mul(U.blask).mul(duza).mul(rant.mul(0.14).mul(wl).add(prom.mul(0.16))));
    });
    // wnętrze tarczy (h < 1) leży za przodem kuli — odrzuca je test głębi; na wszelki wypadek bez światła
    const poza = smoothstep(0.98, 1.0, h);
    return vec4(max(kol.mul(poza), vec3(0.0)), 0.0);
  })();
  return fragmentNode;
}

let _grafy = null;
/** Grafy (raz na moduł). */
export function grafySlonca() {
  if (!_grafy) _grafy = { tarcza: budujTarcze(), korona: budujKorone() };
  return _grafy;
}

/** Materiał tarczy: nieprzezroczysty, zapis głębi, bez świateł. */
export function materialTarczySlonca() {
  const m = new THREE.NodeMaterial();
  m.name = 'SlonceNoweTarcza';
  m.lights = false;
  m.fog = false;
  m.fragmentNode = grafySlonca().tarcza;
  return m;
}

/** Materiał korony: addytywnie (One, One), test głębi bez zapisu, jeden rysunek. */
export function materialKoronySlonca() {
  const m = new THREE.NodeMaterial();
  m.name = 'SlonceNoweKorona';
  m.lights = false;
  m.fog = false;
  m.transparent = true;
  m.depthWrite = false;
  m.depthTest = true;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  blendAddytywnePremul(m);
  m.fragmentNode = grafySlonca().korona;
  return m;
}

/**
 * Materiał TŁA ZA SŁOŃCEM (smugi z całej poświaty): kwadrat w płaszczyźnie środka Słońca, test głębi bez zapisu, kolor
 * celu bez zmian (Zero, One), alfa := ZNACZNIK_PUSTKI (One, Zero). Wszystko ZA płaszczyzną środka (planeta, ring, skały
 * po drugiej stronie Słońca) dostaje w alfie „pusto” — poświata leży przed nim, więc nie rzuca klinów; to, co przed
 * Słońcem, test głębi odrzuca (zasłania), a tarcza (przód kuli bliżej) zostaje z ZNACZNIKIEM TARCZY.
 * Planety liczą swoją stronę same (`zaSloncem.tsl.js`), bo z daleka krok głębi jest większy niż ich odległość od Słońca.
 */
export function materialTlaZaSloncem() {
  const m = new THREE.NodeMaterial();
  m.name = 'SlonceNoweTloZa';
  m.lights = false;
  m.fog = false;
  m.transparent = true;
  m.depthWrite = false;
  m.depthTest = true;
  // ŚCIŚLE mniejsza głębia: przy Słońcu daleko (Neptun ×10) przód kuli i płaszczyzna środka kwantują się do tej samej
  // wartości 24-bitowej głębi — przy LessEqual kwadrat nadpisywał znacznik TARCZY i tarcza czytała się jako zasłonięta
  m.depthFunc = THREE.LessDepth;
  // Odsunięty od oka: rzut z daleka gubi w float32 po ok. 1,7 kroku głębi na kwadracie i na kuli, więc bez zapasu kwadrat
  // nadpisywał w kreskach ciało stojące PRZED Słońcem.
  m.polygonOffset = true;
  m.polygonOffsetFactor = 0;
  m.polygonOffsetUnits = 8;
  m.side = THREE.DoubleSide;
  m.forceSinglePass = true;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation;
  m.blendSrc = THREE.ZeroFactor;
  m.blendDst = THREE.OneFactor;
  m.blendEquationAlpha = THREE.AddEquation;
  m.blendSrcAlpha = THREE.OneFactor;
  m.blendDstAlpha = THREE.ZeroFactor;
  m.fragmentNode = vec4(0.0, 0.0, 0.0, ZNACZNIK_PUSTKI);
  return m;
}
