// Małe kratery w wierzchołku i pikselu gruntu. Ten sam wzór co `src/game/planeta21/kratery.js` (fizyka i kamera).
import { If, Loop, abs, dot, float, floor, int, ivec3, ivec4, max, mix, sign, smoothstep, sqrt, step, texture3D, vec3, vec4 } from 'three/tsl';
import { ELIPSA_KRATERU, GRZBIET_KRATERU, MISA_KRATERU, PROMIEN_KRATERU, WAL_KRATERU, ZASIEG_KRATERU } from '../../src/game/planeta21/kratery.js';
import { N } from './pole.js';

const DNO = 0.4;
// Środek krateru leży najwyżej 0,2 komórki od środka swojej komórki w każdej osi. Dalej niż tyle żaden nie sięga punktu.
const LUZ = 0.2, WZDLUZ = 0.36, W_POPRZEK = (ZASIEG_KRATERU * (PROMIEN_KRATERU[0] + PROMIEN_KRATERU[1]) + LUZ * Math.sqrt(3) + 0.01) ** 2;

/** Przy rzadkich kraterach odrzucamy od razu te narożniki komórki szumu, których próg przewyższa największy
 * udział w profilu. Jeden bajt na osiem kandydatów. Zapas uwzględnia zaokrąglenie iloczynu w shaderze. */
export function kandydaciKraterow(szum, prog) {
  // Mars ma cztery górne granice K. Każdy kanał RGBA to osiem bitów tej samej komórki.
  if (Array.isArray(prog)) {
    const rgba = new Uint8Array(4 * N ** 3);
    for (let j = 0; j < 4; j++) {
      const kanal = kandydaciKraterow(szum, prog[j]);
      for (let i = 0; i < kanal.length; i++) rgba[i * 4 + j] = kanal[i];
    }
    return rgba;
  }
  const bity = new Uint8Array(N ** 3), kres = Math.ceil(prog * 255 / 0.9);
  for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
    if (((5 * szum[i] + 11 * szum[i + 1] + 17 * szum[i + 2] + 29 * szum[i + 3]) & 255) > kres) continue;
    const a = (x - 13) & (N - 1), b = (y - 19) & (N - 1), c = (z - 23) & (N - 1);
    const j = N * (y + N * z), k = N * (b + N * z), l = N * (y + N * c), m = N * (b + N * c);
    bity[x + j] |= 1; bity[a + j] |= 2; bity[x + k] |= 4; bity[a + k] |= 8;
    bity[x + l] |= 16; bity[a + l] |= 32; bity[x + m] |= 64; bity[a + m] |= 128;
  }
  return bity;
}

export const PROGI_KRATEROW = [0.10, 0.25, 0.43, 0.66];

/** Pierwsza maska, której próg pokrywa K. Powyżej ostatniego progu zostaje osiem bitów. */
export function wybierzMaskeKraterow(T, rgba, K, progi) {
  const miesci = T.step(T.vec4(K), T.vec4(...progi)).toVar();
  return T.dot(rgba, miesci.sub(T.vec4(0, miesci.xyz))).add(miesci.w.oneMinus());
}

export const silaKraterow = (mnoznik, susza, piasek, szorstkosc, brzeg) => smoothstep(0.34, 0.91, susza).mul(mnoznik)
  .mul(piasek.oneMinus()).mul(smoothstep(0.05, 0.36, szorstkosc).mul(0.62).add(0.38)).mul(smoothstep(0.05, 0.2, brzeg));

/**
 * Jedna oktawa: `q` — położenie w komórkach (faza lokalna), `wezel` — całkowity początek adresu, `pion` — kierunek
 * w górę w tym samym odbitym układzie. Wynik: xyz nachylenie [m/m] w odbitym układzie, w wysokość w komórkach.
 * `zatarcie` i `odmiana` jak w `oktawaKraterow`. `dodatek` dostaje zmienne każdego krateru pod punktem (cień wału, świeżość)
 * `ksztalt(t, wiek)` zastępuje profil krateru: vec2(wysokość, pochodna po t) w promieniach (kopuły lawy). `dodatek` dostaje też
 * `wzdluz(s)`: współczynniki a, b równania brzegu na prostej w poziomym kierunku `s`, w promieniach krateru.
 */
export function krateryOktawy(szum, q, wezel, pion, K, { zatarcie = 0, odmiana = 0, dodatek = null, ksztalt = null, kandydaci = null, progi = null } = {}) {
  const poczatek = floor(q.sub(0.5)).toVar(), wynik = vec4(0).toVar();
  const wzdluz = dot(abs(pion), vec3(LUZ)).add(WZDLUZ).toVar();
  const komorka = kom => {
    const adres = ivec3(kom.add(wezel)).mul(ivec3(13, 19, 23));
    const los = texture3D(szum, (odmiana ? adres.add(ivec3(odmiana)) : adres).bitAnd(ivec3(N - 1))).setSampler(false).toVar();
    const b = ivec4(los.mul(255).add(0.5)).toVar();
    const prog = float(b.x.mul(5).add(b.y.mul(11)).add(b.z.mul(17)).add(b.w.mul(29)).bitAnd(255)).mul(0.9 / 255).toVar();
    const d = q.sub(kom).sub(0.3).sub(los.xyz.mul(0.4)).toVar();
    const w = dot(d, pion).toVar();
    const r = los.w.mul(los.w).mul(PROMIEN_KRATERU[1]).add(PROMIEN_KRATERU[0]).toVar();
    const wPoziomie = d.sub(pion.mul(w)).toVar();
    const os = zatarcie ? los.yzx.mul(2).sub(1).toVar() : null, naOsi = os && dot(wPoziomie, os).toVar();
    const t = sqrt(os ? dot(wPoziomie, wPoziomie).add(naOsi.mul(naOsi).mul(ELIPSA_KRATERU)) : max(0, dot(wPoziomie, wPoziomie))).div(r).toVar();
    If(K.greaterThan(prog).and(abs(w).lessThan(0.35)).and(t.lessThan(ZASIEG_KRATERU)), () => {
      const los2 = float(b.x.mul(7).add(b.y.mul(13)).add(b.z.mul(3)).add(b.w.mul(19)).bitAnd(255)).div(255).toVar();
      const kwadrat = los2.mul(los2), wiek = (zatarcie > 1 ? kwadrat.pow(zatarcie) : kwadrat).toVar();
      const misa = wiek.mul(MISA_KRATERU[1]).add(MISA_KRATERU[0]), wal = wiek.mul(WAL_KRATERU[1]).add(WAL_KRATERU[0]).toVar();
      const waga = smoothstep(prog, prog.add(0.1), K).mul(smoothstep(0.2, 0.35, abs(w)).oneMinus()).toVar();
      // x — wysokość, y — pochodna po t. Wewnątrz misa z zasypanym dnem, na zewnątrz opadający wał.
      const z = float(0).toVar(), dz = float(0).toVar();
      if (ksztalt) { const k = ksztalt(t, wiek).toVar(); z.assign(k.x); dz.assign(k.y); }
      else If(t.lessThan(1), () => {
        const s = t.mul(t).oneMinus().toVar(), u = max(0, t.sub(DNO)).div(1 - DNO).toVar();
        const dno = u.mul(u).mul(u.mul(-2).add(3)).oneMinus();
        const dDno = u.mul(u.oneMinus()).mul(-6 / (1 - DNO));
        z.assign(wal.mul(t).mul(t).mul(t).mul(t).sub(misa.mul(mix(dno, s.mul(s), wiek))));
        dz.assign(wal.mul(4).mul(t).mul(t).mul(t).sub(misa.mul(mix(dDno, t.mul(s).mul(-4), wiek))));
      }).Else(() => {
        const s = float(ZASIEG_KRATERU).sub(t).div(ZASIEG_KRATERU - 1).toVar();
        z.assign(wal.mul(s).mul(s).mul(s));
        dz.assign(wal.mul(s).mul(s).mul(-3 / (ZASIEG_KRATERU - 1)));
      });
      if (!ksztalt) {
        const g = max(0, float(GRZBIET_KRATERU).sub(abs(t.sub(1)))).toVar();
        z.subAssign(wal.mul(g).mul(g).mul(2 / GRZBIET_KRATERU));
        dz.addAssign(wal.mul(g).mul(sign(t.sub(1))).mul(4 / GRZBIET_KRATERU));
      }
      const odSrodka = os ? wPoziomie.add(os.sub(pion.mul(dot(os, pion))).mul(naOsi.mul(ELIPSA_KRATERU))) : wPoziomie;
      wynik.addAssign(vec4(odSrodka.mul(dz.div(max(t, 0.001).mul(r))), z.mul(r)).mul(waga));
      dodatek?.({ r, t, z, wal, wiek, waga, wzdluz(s) {
        const sOs = dot(s, os).toVar();
        return { a: sOs.mul(sOs).mul(ELIPSA_KRATERU).add(1).toVar(), b: dot(wPoziomie, s).add(naOsi.mul(sOs).mul(ELIPSA_KRATERU)).div(r).toVar() };
      } });
    });
  };
  // Osiem komórek sprawdzonych naraz do maski bitowej (bit = x + 2y + 4z). Prawie połowa odpada przed odczytem
  // tekstury, a pętla idzie tylko po reszcie.
  const f = q.sub(0.5).sub(poczatek).toVar(), g = f.oneMinus().toVar(), rzut = dot(f, pion).toVar();
  const a = f.mul(f).toVar(), b = g.mul(g).toVar();
  const wzdluzPionu = rzut.sub(vec4(0, pion.x, pion.y, pion.x.add(pion.y))).toVar();
  const kwadrat = vec4(a.x.add(a.y), b.x.add(a.y), a.x.add(b.y), b.x.add(b.y)).toVar();
  const wZasiegu = (w, d) => dot(step(abs(w), vec4(wzdluz)).mul(step(d.sub(w.mul(w)), vec4(W_POPRZEK))), vec4(1, 2, 4, 8));
  const maska = int(wZasiegu(wzdluzPionu, kwadrat.add(a.z)).add(wZasiegu(wzdluzPionu.sub(pion.z), kwadrat.add(b.z)).mul(16)).add(0.5)).toVar();
  if (kandydaci) {
    const adres = ivec3(poczatek.add(wezel)).mul(ivec3(13, 19, 23)).add(ivec3(odmiana)).bitAnd(ivec3(N - 1));
    const rgba = texture3D(kandydaci, adres).setSampler(false);
    const kanal = progi ? wybierzMaskeKraterow({ step, vec4, dot }, rgba, K, progi) : rgba.r;
    maska.assign(maska.bitAnd(int(kanal.mul(255).add(0.5))));
  }
  Loop(maska.notEqual(int(0)), () => {
    const bit = maska.bitAnd(maska.negate()).toVar();
    maska.assign(maska.bitXor(bit));
    const os = m => bit.bitAnd(int(m)).equal(int(0)).select(0, 1);
    komorka(poczatek.add(vec3(os(0xaa), os(0xcc), os(0xf0))).toVar());
  });
  return wynik;
}
