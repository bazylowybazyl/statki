// ŚWIATŁO MIASTA NA KARCIE: neony, ekrany, okna i latarnie oświetlają ulicę i ściany, zasłaniają je budynki, a światło odbija się raz
// między ścianami i ziemią. W dzień to samo pole mówi, ile nieba widać i ile Słońca odbijają sąsiednie ściany.
// WebGPU w przeglądarce nie ma sprzętowego śledzenia promieni, więc promienie idą po uproszczonym modelu miasta (wysokości co 2 m
// z piętrami maksimów, `src/game/cityBuilder/swiatloMiasta.js`). Liczą się tylko bloki 64 m, w których coś się zmieniło.
//
// Klatka zlecenia (kilka bloków): `poczatek` — skąd ruszają promienie punktu, `zrodla` — źródła i ich cienie, `promienie` — odbicie,
// niebo i Słońce, `zbior` — suma do bufora przejść. `przejscie` dopisuje ją do tekstur przez ułamek sekundy, żeby światło nie skakało.
//   noc (3 tekstury 3D, po jednej na barwę): średnia po kuli i wektor kierunku, jednostka E / π na barwę powierzchni 1
//   dzien (1): widoczność nieba — średnia i wektor; slonce (1): odbite Słońce tak samo
//   grunt (2D, co 2 m): światło na ziemi i ile nieba widać
//
// AGENT: grunt planety ma zajęte 16 próbników, więc bierze to pole wyłącznie przez `textureLoad` (`naZiemi`).
import * as THREE from 'three/webgpu';
import {
  Break, Fn, If, Loop, Return, clamp, cos, dot, float, floor, fract, instanceIndex, int, ivec2, ivec3, length, max, min, mix, normalize, positionWorld, pow, property, select, sin,
  smoothstep, sqrt, step, storage, texture, texture3D, textureLoad, textureStore, uint, uniform, uniformArray, uvec2, uvec3, varying, vec2, vec3, vec4, normalWorld, log2, renderGroup
} from 'three/tsl';
import { ObiegSlonca, PRZED_ZRODLEM, SIATKA, SwiatloMiasta, WYSOKOSCI, latarnieDrog, latarniePropow, swiatloOkien } from '../../src/game/cityBuilder/swiatloMiasta.js';
import { KIERUNKI, NAD_DACHEM } from '../../src/game/cityBuilder/swiatloMiastaPromien.js';
import { modeleSwiatla } from './swiatloMiastaModele.js';

const { BLOK, BLOKOW, X0, SOND, WARSTW, GRUNT, PORCJA, PIETRA, NA_METR } = SIATKA;
const SOND_BLOKU = SOND * SOND * WARSTW, PUNKTOW = SOND_BLOKU + GRUNT * GRUNT;
const NA_KLATKE = 6, PORCJI = 72, PRZEJSC = 48, GRUP_PROMIENI = 8, W_GRUPIE = 8, GRUPA = 64, KAFLI = 64;
/** Obieg Słońca: bloków na klatkę, bloków w przejściu, promieni na sondę (co drugi z pełnego liczenia, więc wynik jest ten sam). */
const SLONCE_NA_KLATKE = 8, SLONCE_PRZEJSC = 256, SLONCE_PRZEJSCIE = 0.7, SLONCE_PROMIENI = 32;
/** Mapa: odległość odczytu od ściany [m]. Mniejsza bierze sondy zza ściany, większa przeskakuje wąski zaułek. */
const OD_SCIANY = 4.5;

const wspolny = (v, t) => uniform(v, t).setGroup(renderGroup);
export const SWIATLO_MIASTA_U = Object.freeze({
  moc: wspolny(1),                 // 1 nowe, 0 dawne; między nimi płynne przejście przełącznika
  noc: wspolny(0),                 // jaka część lamp i okien się świeci: 0 dzień … 1 noc
  lokalne: wspolny(0.6), odbicie: uniform(1), sufit: wspolny(0.6), cien: wspolny(1),
  slonce: wspolny(new THREE.Vector3(1, 0.87, 0.71))      // barwa · moc / π
});

const zm = (w, v = float(0).toVar()) => { v.assign(w); return v; };
const v2 = () => vec2(0).toVar(), v3 = () => vec3(0).toVar(), v4 = () => vec4(0).toVar();
const bufor = (n, typ, ile) => storage(new THREE.StorageBufferAttribute(typ === 'uint' ? new Uint32Array(n) : new Float32Array(n * ile), ile), typ, n);

/** `slotow` — ile bloków 64 m mieści pole (wielokrotność 64, domyślnie jak dotąd), `przejscie` — sekundy łagodnej zmiany światła bloku, `pole` — `PoleZabudowy`, `wysokosci` — tekstura wysokości gruntu miasta (`utworzTerenMiasta`), `doMiasta` — uniform Matrix4 scena → miasto. */
export function utworzSwiatloMiasta({ pole, wysokosci, doMiasta, slotow: SLOTOW = SIATKA.SLOTOW, przejscie: PRZEJSCIE = 0.35 }) {
  const U = SWIATLO_MIASTA_U, stan = new SwiatloMiasta(SLOTOW), WIERSZY = SLOTOW / KAFLI;

  // ------------------------------------------------------------------------------------------------ zasoby
  const bryla = (nazwa) => {
    const t = new THREE.Storage3DTexture(KAFLI * SOND, WIERSZY * SOND, WARSTW);
    t.name = 'Miasto — ' + nazwa; t.type = THREE.HalfFloatType; t.format = THREE.RGBAFormat; t.generateMipmaps = false;
    t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping;
    return t;
  };
  const X = { r: bryla('światło czerwone'), g: bryla('światło zielone'), b: bryla('światło niebieskie'), niebo: bryla('widoczność nieba'), slonce: bryla('odbite Słońce') };
  const ziemia = new THREE.StorageTexture(KAFLI * GRUNT, WIERSZY * GRUNT);
  ziemia.name = 'Miasto — światło na ziemi'; ziemia.type = THREE.HalfFloatType; ziemia.generateMipmaps = false;
  ziemia.minFilter = ziemia.magFilter = THREE.NearestFilter;      // z filtrem liniowym three dołożyłby gruntowi siedemnasty próbnik
  // slot + 1 w dwóch bajtach: tę samą tabelę czyta grunt planety, więc bez próbnika
  const daneTabeli = new Uint8Array(4 * BLOKOW * BLOKOW), tTabela = new THREE.DataTexture(daneTabeli, BLOKOW, BLOKOW, THREE.RGBAFormat, THREE.UnsignedByteType);
  tTabela.name = 'Miasto — tabela bloków światła'; tTabela.minFilter = tTabela.magFilter = THREE.NearestFilter; tTabela.generateMipmaps = false; tTabela.needsUpdate = true;

  const B = {
    tabela: storage(new THREE.StorageBufferAttribute(stan.tabela, 1), 'uint', BLOKOW * BLOKOW).toReadOnly().setName('swTabela'),
    wysokosci: storage(new THREE.StorageBufferAttribute(stan.wysokosci, 1), 'uint', SLOTOW * PIETRA).toReadOnly().setName('swWysokosci'),
    zrodla: storage(new THREE.StorageBufferAttribute(new Float32Array(PORCJI * PORCJA * 12), 4), 'vec4', PORCJI * PORCJA * 3).toReadOnly().setName('swZrodla'),
    punkty: bufor(NA_KLATKE * PUNKTOW, 'vec4', 4).setName('swPunkty'),
    czesci: bufor(PORCJI * PUNKTOW * 3, 'vec4', 4).setName('swCzesci'),
    promienie: bufor(NA_KLATKE * PUNKTOW * GRUP_PROMIENI * 5, 'vec4', 4).setName('swPromienie'),
    przejscia: bufor(PRZEJSC * PUNKTOW * 10, 'vec4', 4).setName('swPrzejscia'),
    sloneczne: bufor(SLONCE_PRZEJSC * SOND_BLOKU * 2, 'vec4', 4).setName('swSloneczne')
  };
  const czworki = (n, nazwa) => uniformArray(Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)), 'vec4').setName(nazwa);
  const K = {
    bloki: czworki(NA_KLATKE, 'swBloki'),            // i, j, slot, przejście
    porcje: czworki(NA_KLATKE, 'swPorcjeBloku'),     // pierwsza porcja, ile porcji
    porcja: czworki(PORCJI, 'swPorcje'),             // blok zlecenia, ile źródeł
    biegna: czworki(PRZEJSC, 'swBiegna'),            // slot, przejście, ile gotowe 0…1
    slonce: czworki(SLONCE_NA_KLATKE, 'swBlokiSlonca'),   // i, j, slot, przejście
    biegnaS: czworki(SLONCE_PRZEJSC, 'swBiegnaSlonce'),   // slot, przejście, ile gotowe 0…1
    ile: uniform(0, 'uint'), doSlonca: uniform(new THREE.Vector3(0, 0, 1))
  };
  const tX = Object.fromEntries(Object.entries(X).map(([k, t]) => [k, texture3D(t, vec3(0))])), tZiemia = texture(ziemia, vec2(0));
  const wys = uniformArray([...WYSOKOSCI], 'float').setName('swWarstwy');

  // ------------------------------------------------------------------------------------------------ marsz promienia
  // Współrzędne promieni: metry od rogu mapy (0…12288), wysokość nad gruntem.
  const slotW = (x, y) => select(x.lessThan(0).or(y.lessThan(0)).or(x.greaterThanEqual(BLOKOW)).or(y.greaterThanEqual(BLOKOW)), uint(0), B.tabela.element(uint(clamp(y, int(0), int(BLOKOW - 1)).mul(BLOKOW).add(clamp(x, int(0), int(BLOKOW - 1))))));
  const komorka = (ix, iy) => {      // surowy wpis najniższego piętra
    const s = zm(slotW(ix.shiftRight(int(5)), iy.shiftRight(int(5))), uint(0).toVar()), w = uint(0).toVar();
    If(s.greaterThan(uint(0)), () => { w.assign(B.wysokosci.element(s.sub(1).mul(PIETRA).add(uint(iy.bitAnd(int(31)).mul(32).add(ix.bitAnd(int(31))))))); });
    return w;
  };
  const wysokoscW = (p) => float(komorka(int(floor(p.x.div(2))), int(floor(p.y.div(2)))).bitAnd(uint(65535))).div(NA_METR);
  /**
   * Pierwsza przeszkoda od `P` w kierunku `d` do `dal` metrów. Zwraca { t, co (0 nic, 1 bryła, 2 ziemia), os (1 — ściana prostopadła do x,
   * 2 — do y, 0 — promień ruszył z wnętrza), wpis }. Skacze po piętrach: pusty blok 64 m to jeden krok.
   */
  function marsz(P, d, dal, limit, nazwa) {
    const t = float(0).toVar(), co = int(0).toVar(), os = int(0).toVar(), lv = int(3).toVar(), wpis = uint(0).toVar(), kon = float(0).toVar();
    kon.assign(dal);
    const doZiemi = zm(select(d.z.lessThan(-1e-5), P.z.negate().div(min(d.z, -1e-5)), float(1e9)));
    Loop({ start: int(0), end: int(limit), type: 'int', condition: '<', name: nazwa }, () => {
      If(t.greaterThanEqual(min(kon, doZiemi)), () => { Break(); });
      const p = zm(P.xy.add(d.xy.mul(t.add(4e-3))), v2()), s = zm(float(int(2).shiftLeft(lv))), c = zm(floor(p.div(s)), v2());
      const kr = zm(c.add(step(0, d.xy)).mul(s).sub(P.xy).div(d.xy), v2()), te = zm(max(min(min(kr.x, kr.y), min(kon, doZiemi)), t.add(4e-3)));
      const ix = zm(int(c.x), int(0).toVar()), iy = zm(int(c.y), int(0).toVar()), wBl = zm(int(5).sub(lv), int(0).toVar()), bok = zm(int(32).shiftRight(lv), int(0).toVar());
      const sl = zm(slotW(ix.shiftRight(wBl), iy.shiftRight(wBl)), uint(0).toVar()), h = float(0).toVar(), w = uint(0).toVar();
      If(sl.greaterThan(uint(0)), () => {
        const od = int(4096).sub(int(4096).shiftRight(lv.mul(2))).div(int(3));
        w.assign(B.wysokosci.element(sl.sub(1).mul(PIETRA).add(uint(od.add(iy.bitAnd(bok.sub(1)).mul(bok)).add(ix.bitAnd(bok.sub(1)))))));
        h.assign(float(w.bitAnd(uint(65535))).div(NA_METR));
      });
      // Ostatni krok przed ziemią schodzi o włos pod zero, a to nie jest trafienie w bryłę.
      If(h.greaterThan(0).and(min(P.z.add(d.z.mul(t)), P.z.add(d.z.mul(te))).lessThan(h)), () => {
        If(lv.equal(int(0)), () => { co.assign(1); wpis.assign(w); Break(); });
        lv.subAssign(1);
      }).Else(() => {
        os.assign(select(kr.x.lessThan(kr.y), int(1), int(2))); t.assign(te);
        lv.assign(min(lv.add(1), select(sl.equal(uint(0)), int(5), int(4))));
      });
    });
    If(co.equal(int(0)).and(doZiemi.lessThan(kon)), () => { co.assign(2); t.assign(doZiemi); });
    return { t, co, os, wpis };
  }
  const bezZera = (v) => v.add(step(v.abs(), vec3(1e-5)).mul(2e-5));
  const barwa565 = (w) => { const k = w.shiftRight(uint(16)); return vec3(float(k.shiftRight(uint(11))).div(31), float(k.shiftRight(uint(5)).bitAnd(uint(63))).div(63), float(k.bitAnd(uint(31))).div(31)); };

  // ------------------------------------------------------------------------------------------------ odczyt pola
  const uvSond = (slot, q, w) => vec3(float(slot.mod(uint(KAFLI))).mul(SOND).add(q.x.mul(SOND - 1)).add(0.5).div(KAFLI * SOND), float(slot.div(uint(KAFLI))).mul(SOND).add(q.y.mul(SOND - 1)).add(0.5).div(WIERSZY * SOND), w.add(0.5).div(WARSTW));
  const nrWarstwy = (h) => clamp(log2(max(h, 0).div(3).add(1)).mul(1.25), 0, WARSTW - 1);
  /** Natężenie / π dla normalnej z tekstury (średnia, wektor). Dla jednego kierunku daje pełny cosinus, dla równego światła stałą. */
  const zWektora = (a, n) => {
    const s = zm(a, v4()), dl = zm(sqrt(dot(s.yzw, s.yzw).add(1e-12))), r = zm(clamp(dl.div(max(s.x, 1e-6)), 0, 1)), q = clamp(dot(s.yzw, n).div(dl).mul(0.5).add(0.5), 1e-3, 1), p = zm(r.mul(2).add(1));
    const w = zm(r.oneMinus().div(r.add(1)));
    return max(s.x, 0).mul(w.add(w.oneMinus().mul(p.add(1)).mul(pow(q, p))));
  };

  // ------------------------------------------------------------------------------------------------ kernele
  const adres = (nr) => { const e = K.bloki.element(int(nr)); return { x: e.x, y: e.y, slot: uint(e.z), przejscie: uint(e.w) }; };
  /** Miejsce sondy albo punktu ziemi `pkt` w bloku `A`: { P, jest }. */
  const punkt = (A, pkt) => {
    const P = v3(), jest = float(0).toVar(), dal = int(4).toVar();
    If(pkt.lessThan(uint(SOND_BLOKU)), () => {
      const q = pkt.mod(uint(SOND * SOND));
      P.assign(vec3(float(q.mod(uint(SOND))).mul(BLOK / (SOND - 1)), float(q.div(uint(SOND))).mul(BLOK / (SOND - 1)), wys.element(int(pkt.div(uint(SOND * SOND))))));
    }).Else(() => { const q = pkt.sub(uint(SOND_BLOKU)); P.assign(vec3(float(q.mod(uint(GRUNT))).mul(2), float(q.div(uint(GRUNT))).mul(2), 0.15)); dal.assign(3); });
    // Metr w głąb oczka, a nie na jego krawędzi, bo tam decydowałoby zaokrąglenie.
    P.xy.addAssign(vec2(A.x, A.y).mul(BLOK).add(0.013));
    const dach = zm(wysokoscW(P.xy)), wyzej = zm(select(pkt.lessThan(uint(SOND_BLOKU - SOND * SOND)), wys.element(int(min(pkt.div(uint(SOND * SOND)).add(1), uint(WARSTW - 1)))), float(0)));
    If(dach.lessThanEqual(P.z), () => { jest.assign(1); }).Else(() => {
      // Kolejność jak w `wolnyPunkt`: oczko obok, nad dach, dalsze oczka, w ostateczności i tak nad dach.
      const dobre = v2();
      Loop({ start: int(1), end: dal.add(1), type: 'int', condition: '<', name: 'pierscien' }, ({ pierscien }) => {
        If(jest.greaterThan(0).or(pierscien.equal(int(2)).and(dach.lessThan(wyzej))), () => { Break(); });
        for (const [a, b] of KIERUNKI) If(jest.lessThan(0.5), () => { const c = zm(P.xy.add(vec2(a, b).mul(float(pierscien).mul(2))), v2()); If(wysokoscW(c).lessThanEqual(P.z), () => { dobre.assign(c); jest.assign(1); }); });
      });
      If(jest.greaterThan(0), () => { P.xy.assign(dobre); }).Else(() => { P.z.assign(dach.add(NAD_DACHEM)); jest.assign(1); });
    });
    return { P, jest };
  };
  const poczatek = Fn(() => {
    If(instanceIndex.greaterThanEqual(K.ile.mul(PUNKTOW)), () => { Return(); });
    const pkt = zm(instanceIndex.mod(uint(PUNKTOW)), uint(0).toVar()), { P, jest } = punkt(adres(instanceIndex.div(uint(PUNKTOW))), pkt);
    B.punkty.element(instanceIndex).assign(vec4(P, jest));
  });

  const zrodla = Fn(() => {
    const nrP = zm(instanceIndex.div(uint(PUNKTOW)), uint(0).toVar()), pkt = zm(instanceIndex.mod(uint(PUNKTOW)), uint(0).toVar());
    If(nrP.greaterThanEqual(K.ile), () => { Return(); });
    const por = zm(K.porcja.element(int(nrP)), v4()), start = zm(B.punkty.element(uint(por.x).mul(PUNKTOW).add(pkt)), v4()), r = v4(), g = v4(), b = v4();
    If(start.w.greaterThan(0.5), () => {
      Loop({ start: int(0), end: int(por.y), type: 'int', condition: '<', name: 'zr' }, ({ zr }) => {
        const o = zm(nrP.mul(PORCJA).add(uint(zr)).mul(3), uint(0).toVar()), z0 = zm(B.zrodla.element(o), v4()), z1 = zm(B.zrodla.element(o.add(1)), v4());
        const dv = zm(z0.xyz.sub(start.xyz), v3()), d2 = zm(dot(dv, dv)), d = zm(sqrt(d2)), l = zm(bezZera(dv.div(max(d, 1e-3))), v3()), c = zm(dot(l, z1.xyz).negate());
        If(c.greaterThan(0).and(d.lessThan(z1.w)), () => {
          const wolne = float(1).toVar();
          If(d.greaterThan(PRZED_ZRODLEM), () => { const m = marsz(start.xyz, l, d.sub(PRZED_ZRODLEM), 40, 'krokZrodla'); If(m.co.equal(int(1)), () => { wolne.assign(0); }); });
          If(wolne.greaterThan(0), () => {
            const q = zm(d.div(z1.w)), q2 = zm(q.mul(q)), w = q2.mul(q2).oneMinus(), e = zm(c.div(d2.add(z0.w)).mul(w).mul(w).mul(0.25)), I = zm(B.zrodla.element(o.add(2)).xyz.mul(e), v3());
            r.addAssign(vec4(1, l).mul(I.x)); g.addAssign(vec4(1, l).mul(I.y)); b.addAssign(vec4(1, l).mul(I.z));
          });
        });
      });
    });
    const o = instanceIndex.mul(3);
    B.czesci.element(o).assign(r); B.czesci.element(o.add(1)).assign(g); B.czesci.element(o.add(2)).assign(b);
  });

  const RAZEM = GRUP_PROMIENI * W_GRUPIE;
  const normalna = (m, d) => zm(select(m.co.equal(int(2)), vec3(0, 0, 1), select(m.os.equal(int(1)), vec3(d.x.sign().negate(), 0, 0), vec3(0, d.y.sign().negate(), 0))), v3());
  const barwaTrafienia = (m) => zm(select(m.co.equal(int(2)), vec3(0.13, 0.13, 0.125), barwa565(m.wpis)), v3());
  /** Dodaje do `slo` Słońce odbite w miejscu `p` trafionym promieniem `d`. */
  const sloncem = (slo, d, p, N, L, alb) => {
    const nl = zm(dot(N, L));
    If(nl.greaterThan(1e-3).and(L.z.greaterThan(0.01)), () => {
      const c = marsz(p.add(N.mul(0.06)), bezZera(L), float(400), 48, 'krokSlonca');
      If(c.co.equal(int(0)), () => { slo.addAssign(vec4(1, d).mul(nl.mul(dot(alb, vec3(0.3, 0.6, 0.1))).mul(RAZEM / SLONCE_PROMIENI))); });
    });
  };
  const promienie = Fn(() => {
    const wgr = zm(instanceIndex.div(uint(GRUP_PROMIENI)), uint(0).toVar()), gr = zm(instanceIndex.mod(uint(GRUP_PROMIENI)), uint(0).toVar());
    If(wgr.greaterThanEqual(K.ile.mul(PUNKTOW)), () => { Return(); });
    const start = zm(B.punkty.element(wgr), v4()), naZiemiP = zm(wgr.mod(uint(PUNKTOW)).greaterThanEqual(uint(SOND_BLOKU)).select(float(1), float(0)));
    const r = v4(), g = v4(), b = v4(), niebo = v4(), slo = v4(), L = zm(normalize(K.doSlonca), v3());
    If(start.w.greaterThan(0.5), () => {
      Loop({ start: int(0), end: int(W_GRUPIE), type: 'int', condition: '<', name: 'pr' }, ({ pr }) => {
        // spirala: sondy na całej kuli, ziemia w górę z wagą cosinusa
        const n = zm(float(int(gr).mul(W_GRUPIE).add(pr)).add(0.5)), f = zm(fract(n.mul(0.6180339887)).mul(2 * Math.PI)), u = zm(n.div(RAZEM));
        const zz = zm(mix(u.mul(-2).add(1), sqrt(u.oneMinus()), naZiemiP)), pz = sqrt(max(0, zz.mul(zz).oneMinus())), d = zm(bezZera(vec3(cos(f).mul(pz), sin(f).mul(pz), zz)), v3());
        const m = marsz(start.xyz, d, float(420), 72, 'krokPromienia');
        If(m.co.equal(int(0)), () => { niebo.addAssign(vec4(1, d).mul(step(0, d.z))); }).Else(() => {
          const N = normalna(m, d), p = zm(start.xyz.add(d.mul(m.t)), v3()), alb = barwaTrafienia(m);
          // światło nocne trafionego miejsca z tekstur poprzedniego przebiegu
          const q = zm(p.add(N.mul(3)), v3()), bl = zm(floor(q.xy.div(BLOK)), v2()), sl = zm(slotW(int(bl.x), int(bl.y)), uint(0).toVar());
          If(sl.greaterThan(uint(0)).and(m.os.notEqual(int(0)).or(m.co.equal(int(2)))), () => {
            const uvw = zm(uvSond(sl.sub(1), q.xy.div(BLOK).sub(bl), nrWarstwy(q.z)), v3());
            const e = zm(vec3(zWektora(tX.r.sample(uvw).level(0), N), zWektora(tX.g.sample(uvw).level(0), N), zWektora(tX.b.sample(uvw).level(0), N)).mul(alb), v3());
            r.addAssign(vec4(1, d).mul(e.x)); g.addAssign(vec4(1, d).mul(e.y)); b.addAssign(vec4(1, d).mul(e.z));
          });
          // Ziemia bierze odbite Słońce z sond, więc jej punkty go nie liczą.
          If(naZiemiP.lessThan(0.5).and(pr.mod(int(2)).equal(int(0))), () => { sloncem(slo, d, p, N, L, alb); });
        });
      });
    });
    const o = instanceIndex.mul(5);
    [r, g, b, niebo, slo].forEach((v, k) => B.promienie.element(o.add(uint(k))).assign(v.div(RAZEM)));
  });

  const naTeksel = (slot, pkt) => {      // sonda: teksel 3D; ziemia: teksel 2D
    const kx = slot.mod(uint(KAFLI)), ky = slot.div(uint(KAFLI)), q = pkt.mod(uint(SOND * SOND)), z = pkt.sub(uint(SOND_BLOKU));
    return { sonda: uvec3(kx.mul(SOND).add(q.mod(uint(SOND))), ky.mul(SOND).add(q.div(uint(SOND))), pkt.div(uint(SOND * SOND))), ziemia: uvec2(kx.mul(GRUNT).add(z.mod(uint(GRUNT))), ky.mul(GRUNT).add(z.div(uint(GRUNT)))) };
  };
  const zbior = Fn(() => {
    If(instanceIndex.greaterThanEqual(K.ile.mul(PUNKTOW)), () => { Return(); });
    const nr = zm(instanceIndex.div(uint(PUNKTOW)), uint(0).toVar()), pkt = zm(instanceIndex.mod(uint(PUNKTOW)), uint(0).toVar()), A = adres(nr), por = zm(K.porcje.element(int(nr)), v4());
    const S = [v4(), v4(), v4(), v4(), v4()];
    Loop({ start: uint(0), end: uint(por.y), type: 'uint', condition: '<', name: 'por' }, ({ por: k }) => { const o = uint(por.x).add(k).mul(PUNKTOW).add(pkt).mul(3); for (let c = 0; c < 3; c++) S[c].addAssign(B.czesci.element(o.add(uint(c)))); });
    Loop({ start: uint(0), end: uint(GRUP_PROMIENI), type: 'uint', condition: '<', name: 'gp' }, ({ gp }) => { const o = instanceIndex.mul(GRUP_PROMIENI).add(gp).mul(5); for (let c = 0; c < 5; c++) S[c].addAssign(B.promienie.element(o.add(uint(c))).mul(c < 3 ? U.odbicie : float(1))); });
    // ziemia zna swoją normalną: od razu natężenie w górę
    const T = naTeksel(A.slot, pkt), byly = [v4(), v4(), v4(), v4(), v4()];
    If(pkt.lessThan(uint(SOND_BLOKU)), () => { ['r', 'g', 'b', 'niebo', 'slonce'].forEach((k, c) => byly[c].assign(tX[k].load(ivec3(T.sonda)))); }).Else(() => {
      const gora = vec3(0, 0, 1), E = zm(vec3(zWektora(S[0], gora), zWektora(S[1], gora), zWektora(S[2], gora)), v3());
      S[0].assign(vec4(E, S[3].x)); byly[0].assign(tZiemia.load(ivec2(T.ziemia)));
    });
    const o = A.przejscie.mul(PUNKTOW).add(pkt).mul(10);
    for (let c = 0; c < 5; c++) { B.przejscia.element(o.add(uint(c))).assign(byly[c]); B.przejscia.element(o.add(uint(5 + c))).assign(S[c]); }
  });
  const przejscie = (skladniki, naZiemie) => Fn(() => {
    const ile = naZiemie ? GRUNT * GRUNT : SOND_BLOKU, od = naZiemie ? SOND_BLOKU : 0;
    If(instanceIndex.greaterThanEqual(K.ile.mul(ile)), () => { Return(); });
    const e = zm(K.biegna.element(int(instanceIndex.div(uint(ile)))), v4()), pkt = zm(instanceIndex.mod(uint(ile)).add(uint(od)), uint(0).toVar()), T = naTeksel(uint(e.x), pkt), o = zm(uint(e.y).mul(PUNKTOW).add(pkt).mul(10), uint(0).toVar());
    const w = (c) => mix(B.przejscia.element(o.add(uint(c))), B.przejscia.element(o.add(uint(5 + c))), e.z);
    if (naZiemie) textureStore(ziemia, T.ziemia, w(0)); else for (const [k, c] of skladniki) textureStore(X[k], T.sonda, w(c));
  });
  // Obieg Słońca: same sondy i samo odbite Słońce, bez źródeł, nieba i ziemi.
  const slonce = Fn(() => {
    If(instanceIndex.greaterThanEqual(K.ile.mul(SOND_BLOKU)), () => { Return(); });
    const pkt = zm(instanceIndex.mod(uint(SOND_BLOKU)), uint(0).toVar()), e = zm(K.slonce.element(int(instanceIndex.div(uint(SOND_BLOKU)))), v4()), { P } = punkt(e, pkt), slo = v4(), L = zm(normalize(K.doSlonca), v3());
    Loop({ start: int(0), end: int(SLONCE_PROMIENI), type: 'int', condition: '<', name: 'pr' }, ({ pr }) => {
      const n = zm(float(pr.mul(RAZEM / SLONCE_PROMIENI)).add(0.5)), f = zm(fract(n.mul(0.6180339887)).mul(2 * Math.PI)), zz = zm(n.div(RAZEM).mul(-2).add(1)), pz = sqrt(max(0, zz.mul(zz).oneMinus())), d = zm(bezZera(vec3(cos(f).mul(pz), sin(f).mul(pz), zz)), v3());
      const m = marsz(P, d, float(420), 72, 'krokPromienia');
      If(m.co.notEqual(int(0)), () => { sloncem(slo, d, zm(P.add(d.mul(m.t)), v3()), normalna(m, d), L, barwaTrafienia(m)); });
    });
    const o = uint(e.w).mul(SOND_BLOKU).add(pkt).mul(2);
    B.sloneczne.element(o).assign(tX.slonce.load(ivec3(naTeksel(uint(e.z), pkt).sonda))); B.sloneczne.element(o.add(1)).assign(slo.div(RAZEM));
  });
  const przejscieSlonca = Fn(() => {
    If(instanceIndex.greaterThanEqual(K.ile.mul(SOND_BLOKU)), () => { Return(); });
    const e = zm(K.biegnaS.element(int(instanceIndex.div(uint(SOND_BLOKU)))), v4()), pkt = zm(instanceIndex.mod(uint(SOND_BLOKU)), uint(0).toVar()), o = zm(uint(e.y).mul(SOND_BLOKU).add(pkt).mul(2), uint(0).toVar());
    textureStore(X.slonce, naTeksel(uint(e.x), pkt).sonda, mix(B.sloneczne.element(o), B.sloneczne.element(o.add(1)), e.z));
  });
  const kernel = (f, nazwa) => { const n = f().compute(0, [GRUPA]).setName('swiatloMiasta_' + nazwa); n.name = 'Światło miasta — ' + nazwa; return n; };
  const Q = {
    poczatek: kernel(poczatek, 'poczatek'), zrodla: kernel(zrodla, 'zrodla'), promienie: kernel(promienie, 'promienie'), zbior: kernel(zbior, 'zbior'),
    noc: kernel(przejscie([['r', 0], ['g', 1], ['b', 2]], false), 'przejscie_noc'), dzien: kernel(przejscie([['niebo', 3], ['slonce', 4]], false), 'przejscie_dzien'), ziemia: kernel(przejscie(null, true), 'przejscie_ziemia'),
    slonce: kernel(slonce, 'slonce'), slonceZmiana: kernel(przejscieSlonca, 'przejscie_slonce')
  };
  const licz = (r, n, watkow, ile) => { K.ile.value = ile; n.count = [Math.ceil(watkow / GRUPA), 1, 1]; r.compute(n); };

  // ------------------------------------------------------------------------------------------------ zmiany w mieście
  const naMapie = new Map(), partieBrudne = new Set(), czekaja = new Map(), latarnie = new Set(), lampy = new Set();
  const modele = modeleSwiatla({ gotowy: (n) => { const P = czekaja.get(n); czekaja.delete(n); if (P) partieBrudne.add(P); } });
  /** Hak `budynki3D.js`: partia właśnie przepisała rekordy. `druk` — budynki w druku, te jeszcze nie świecą i nie zasłaniają; `okna(id)` — udział zajętych mieszkań. */
  function partia(P, druk, ziarno, okna = null) { P.swDruk = druk; P.swZiarno = ziarno; P.swOkna = okna; partieBrudne.add(P); }
  function przejrzyj(P) {
    const m = P.lista.size ? modele.dla(P) : null;
    if (P.lista.size && !m) { czekaja.set(P.nazwa, P); return; }
    const stare = P.swBudynki ??= new Map(), okna = (id) => swiatloOkien(P.swOkna?.(id));
    for (const [id, k] of stare) { const b = P.lista.get(id); if (!b || P.swDruk.has(id) || k !== klucz(b, okna(id))) { stare.delete(id); if (naMapie.get(id) === P) { naMapie.delete(id); stan.zdejmij(id); } } }
    for (const [id, b] of P.lista) if (!stare.has(id) && !P.swDruk.has(id) && (b.stan || 0) < 2) { stare.set(id, klucz(b, okna(id))); naMapie.set(id, P); stan.postaw(id, { x: b.x, y: b.y, obrot: b.obrot, kappa: b.luk?.kappa, yF: b.luk?.yF, ziarno: P.swZiarno(id), model: m, okna: okna(id) }); }
  }
  const klucz = (b, okna) => `${b.x},${b.y},${b.obrot},${b.luk?.kappa || 0},${b.stan || 0},${okna ?? ''}`;
  /** Drogi stanu: latarnie wzdłuż jezdni. */
  /** `zModelami` — przy drogach stoją prawdziwe latarnie (propy z polem `klasa`), więc światło co stały odstęp gaśnie. */
  const drogi = (stanMiasta, teren = null, { zModelami = false } = {}) => podmien(latarnie, zModelami ? [] : latarnieDrog(stanMiasta, teren));
  /** Lampy z propów (osiedla, place, parki): `z` nad gruntem. `klosze` — opis z modeli, domyślnie `KLOSZE`. */
  const propy = (lista, klosze) => podmien(lampy, latarniePropow(lista, klosze));
  function podmien(sa, lista) {
    const nowe = new Map(lista.map((q) => [q.klucz, q]));
    for (const k of sa) if (!nowe.has(k)) { sa.delete(k); stan.zdejmij(k); }
    for (const [k, q] of nowe) if (!sa.has(k)) { sa.add(k); stan.postaw(k, { zrodla: q.zrodla }); }
  }
  /** Bryła bez świateł (cytadela): słup o promieniu `r` i wysokości `h`. */
  function bryla3D(nazwa, x, y, r, h) {
    const n = 2 * Math.ceil(r), wysB = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if ((i + 0.5 - n / 2) ** 2 + (j + 0.5 - n / 2) ** 2 < r * r) wysB[j * n + i] = h;
    stan.postaw(nazwa, { x, y, obrot: 0, model: { x0: -n / 2, y0: -n / 2, w: n, h: n, wys: wysB, barwa: [0.5, 0.5, 0.49], zrodla: new Float32Array(0) } });
  }

  // ------------------------------------------------------------------------------------------------ klatka
  const biegna = [], wolnePrzejscia = Array.from({ length: PRZEJSC }, (_, k) => k), oko = { x: 0, y: 0 }, doSlonca = new THREE.Vector3(0, 0, 1);
  const obieg = new ObiegSlonca(), biegnaS = [], wolneS = Array.from({ length: SLONCE_PRZEJSC }, (_, k) => k), kier = [0, 0, 1];
  const L = { zlecen: 0, porcji: 0, cpuMs: 0, cpuMaks: 0, slonecznych: 0 };
  let czas = 0, tPop = 0, wlaczone = true;
  const zakres = (b, od, ile) => { const a = b.value; a.addUpdateRange(od, ile); a.needsUpdate = true; };
  /** Materiały widzą blok dopiero po pierwszym policzeniu: puste tekstury znaczą „nie widać nieba”, czyli czerń. */
  function tabelaMaterialow() {
    daneTabeli.fill(0);
    for (const b of stan.bloki.values()) if (b.gotowy) { daneTabeli[4 * b.nr] = (b.slot + 1) & 255; daneTabeli[4 * b.nr + 1] = (b.slot + 1) >> 8; }
    tTabela.needsUpdate = true;
  }
  function wyslijMape() {
    const zostalo = stan.odswiezBryly(40);
    if (stan.doWyslania.size) {
      B.wysokosci.value.clearUpdateRanges();
      for (const s of stan.doWyslania) zakres(B.wysokosci, s * PIETRA, PIETRA);
      stan.doWyslania.clear();
    }
    if (stan.zmianaTabeli) {
      stan.zmianaTabeli = false;
      B.tabela.value.needsUpdate = true; tabelaMaterialow();
    }
    return !zostalo;
  }
  /** Zleca najwyżej `ile` bloków w jednej klatce. Zwraca, ile poszło. */
  function zlecenie(r, ile, porcji) {
    let zajete = 0;
    const lista = stan.wez(Math.min(ile, NA_KLATKE, wolnePrzejscia.length), oko.x, oko.y, (n) => { const p = Math.max(1, Math.ceil(n / PORCJA)); if (zajete && zajete + p > porcji) return false; zajete += Math.min(p, PORCJI); return true; });
    if (!lista.length) return 0;
    const Z = B.zrodla.value.array; let por = 0;
    lista.forEach(({ blok, zrodla: q }, nr) => {
      const n = Math.min(q.length / 12, (PORCJI - por) * PORCJA), od = por, p = wolnePrzejscia.pop();
      for (let k = 0; k < n; k += PORCJA, por++) {
        const m = Math.min(PORCJA, n - k); K.porcja.array[por].set(nr, m, 0, 0);
        for (let a = 0; a < m * 12; a += 12) { const c = por * PORCJA * 12 + a, d = k * 12 + a; for (let e = 0; e < 12; e++) Z[c + e] = q[d + e]; Z[c] -= X0; Z[c + 1] -= X0; }
      }
      K.bloki.array[nr].set(blok.i, blok.j, blok.slot, p); K.porcje.array[nr].set(od, por - od, 0, 0);
      const i = biegna.findIndex((e) => e.blok === blok);
      if (i >= 0) { wolnePrzejscia.push(biegna[i].p); biegna.splice(i, 1); }
      const s = biegnaS.findIndex((e) => e.blok === blok);      // pełne liczenie zawiera Słońce
      if (s >= 0) { wolneS.push(biegnaS[s].p); biegnaS.splice(s, 1); }
      biegna.push({ blok, slot: blok.slot, p, t: 0, czas: blok.gotowy ? PRZEJSCIE : 0.001 });
    });
    if (por) { B.zrodla.value.clearUpdateRanges(); zakres(B.zrodla, 0, por * PORCJA * 12); }
    licz(r, Q.poczatek, lista.length * PUNKTOW, lista.length);
    if (por) licz(r, Q.zrodla, por * PUNKTOW, por);
    licz(r, Q.promienie, lista.length * PUNKTOW * GRUP_PROMIENI, lista.length);
    licz(r, Q.zbior, lista.length * PUNKTOW, lista.length);
    L.zlecen += lista.length; L.porcji += por;
    return lista.length;
  }
  function przejscia(r, dt) {
    if (!biegna.length) return;
    let n = 0, nowe = false;
    for (const e of biegna) { if (!e.blok.gotowy) e.blok.gotowy = nowe = true; e.t = Math.min(1, e.t + dt / e.czas); K.biegna.array[n++].set(e.slot, e.p, e.t * e.t * (3 - 2 * e.t), 0); }
    licz(r, Q.noc, n * SOND_BLOKU, n); licz(r, Q.dzien, n * SOND_BLOKU, n); licz(r, Q.ziemia, n * GRUNT * GRUNT, n);
    if (nowe) tabelaMaterialow();
    for (let i = biegna.length - 1; i >= 0; i--) if (biegna[i].t >= 1) { wolnePrzejscia.push(biegna[i].p); biegna.splice(i, 1); }
  }
  /** Odbite Słońce idzie za dobą: kilka bloków na klatkę, każdy z przejściem. */
  function sloncePorcja(r, dt, wolno) {
    kier[0] = doSlonca.x; kier[1] = doSlonca.y; kier[2] = doSlonca.z;
    let licza = false; for (const b of stan.bloki.values()) if (b.gotowy) { licza = true; break; }
    if (!licza) { obieg.odRazu(kier); K.doSlonca.value.copy(doSlonca); return; }
    if (obieg.krok(kier, dt, U.slonce.value.x > 1e-3, stan.bloki.values(), oko.x, oko.y)) K.doSlonca.value.copy(doSlonca);
    if (wolno && obieg.lista.length) {
      const lista = obieg.wez(dt, Math.min(SLONCE_NA_KLATKE, wolneS.length), (b) => (stan.bloki.get(b.nr) !== b || stan.kolejka.has(b.nr) ? -1 : biegna.some((e) => e.blok === b) || biegnaS.some((e) => e.blok === b) ? 0 : 1));
      if (lista.length) {
        lista.forEach((b, nr) => { const p = wolneS.pop(); K.slonce.array[nr].set(b.i, b.j, b.slot, p); biegnaS.push({ blok: b, slot: b.slot, p, t: 0 }); });
        licz(r, Q.slonce, lista.length * SOND_BLOKU, lista.length); L.slonecznych += lista.length;
      }
    }
    for (let i = biegnaS.length - 1; i >= 0; i--) if (stan.bloki.get(biegnaS[i].blok.nr) !== biegnaS[i].blok) { wolneS.push(biegnaS[i].p); biegnaS.splice(i, 1); }      // slot mógł już dostać inny blok
    if (!biegnaS.length) return;
    let n = 0; for (const e of biegnaS) { e.t = Math.min(1, e.t + dt / SLONCE_PRZEJSCIE); K.biegnaS.array[n++].set(e.slot, e.p, e.t * e.t * (3 - 2 * e.t), 0); }
    licz(r, Q.slonceZmiana, n * SOND_BLOKU, n);
    for (let i = biegnaS.length - 1; i >= 0; i--) if (biegnaS[i].t >= 1) { wolneS.push(biegnaS[i].p); biegnaS.splice(i, 1); }
  }
  const krok = {
    name: 'Miasto — światło',
    warm({ renderer: r }) { for (const n of Object.values(Q)) licz(r, n, 0, 0); },
    update({ renderer: r }) {
      const t0 = performance.now(), dt = Math.min(0.1, (t0 - tPop) / 1000); tPop = t0; czas += dt;
      const cel = wlaczone ? 1 : 0; U.moc.value += Math.sign(cel - U.moc.value) * Math.min(Math.abs(cel - U.moc.value), dt / 0.35);
      if (!wlaczone) return;
      // najwyżej kilka partii na klatkę: wczytane miasto ma ich setki
      let n = 0; for (const P of partieBrudne) { partieBrudne.delete(P); przejrzyj(P); if (++n >= 4 && performance.now() - t0 > 1) break; }
      const mapaGotowa = wyslijMape();
      // duża zaległość (wczytane miasto) idzie całą porcją, pojedynczy dom najwyżej dwoma blokami na klatkę
      if (mapaGotowa && stan.kolejka.size) zlecenie(r, stan.kolejka.size > 60 ? NA_KLATKE : 2, stan.kolejka.size > 60 ? PORCJI : 28);
      przejscia(r, dt);
      sloncePorcja(r, dt, mapaGotowa && stan.kolejka.size <= 60);      // wczytane miasto ma pierwszeństwo
      L.cpuMs = performance.now() - t0; L.cpuMaks = Math.max(L.cpuMaks, L.cpuMs);
    }
  };

  // ------------------------------------------------------------------------------------------------ odbiorcy
  const slotT = (bl) => { const v = zm(textureLoad(tTabela, ivec2(clamp(bl, 0, BLOKOW - 1))).setSampler(false), v4()); return v.x.mul(255).add(v.y.mul(255 * 256)).add(0.5).floor(); };
  const zKratki = (xy) => {      // wysokość gruntu miasta: jak `podZabudowa` w `terenMiasta.tsl.js`
    const q = xy.sub(pole.x0).div(pole.oczko).sub(0.5).toVar(), i = floor(q).toVar(), f = fract(q).toVar(), o = (a, b) => textureLoad(wysokosci, ivec2(clamp(i.add(vec2(a, b)), 0, pole.N - 1))).setSampler(false).x;
    return mix(mix(o(0, 0), o(1, 0), f.x), mix(o(0, 1), o(1, 1), f.x), f.y);
  };
  /** Mapa ziemi w bloku `sl` w miejscu `u` 0…1, dwuliniowo z czterech odczytów. */
  const zZiemi = (sl, u) => {
    const t = zm(u.mul(GRUNT - 1), v2()), i = zm(clamp(floor(t), 0, GRUNT - 2), v2()), f = zm(t.sub(i), v2()), rog = zm(vec2(float(sl.mod(uint(KAFLI))), float(sl.div(uint(KAFLI)))).mul(GRUNT).add(i), v2());
    const o = (a, b) => textureLoad(ziemia, ivec2(rog.add(vec2(a, b)))).setSampler(false);
    return mix(mix(o(0, 0), o(1, 0), f.x), mix(o(0, 1), o(1, 1), f.x), f.y);
  };
  /**
   * Światło pola dla materiału miasta: { niebo (węzeł do `aoNode`), dodaj(barwa) }. `niebo` liczy się przed wyjściem materiału i zostawia
   * resztę wyniku w zmiennych. `ulica` — materiał ulic i placów: płaskie miejsca biorą gęstą mapę ziemi. Dwa grafy na całe miasto.
   */
  function utworzOdbiorce(ulica) {
    const noc = property('vec3', 'swMiastoNoc'), dzien = property('float', 'swMiastoSlonce'), miejsce = doMiasta.mul(vec4(positionWorld, 1)).xyz;
    const nad = varying(Fn(() => { const p = miejsce.toVar(); return p.z.sub(zKratki(p.xy)); })(), 'vSwNad');
    const niebo = Fn(() => {
      const v = float(1).toVar(); noc.assign(vec3(0)); dzien.assign(0);
      If(U.moc.greaterThan(0), () => {
        const N = zm(normalize(doMiasta.mul(vec4(normalWorld, 0)).xyz), v3()), p = zm(miejsce, v3()), h = zm(max(nad, 0));
        const plasko = ulica ? zm(smoothstep(0.7, 0.9, N.z).mul(smoothstep(1.5, 3, h).oneMinus())) : null;
        const q = zm(p.xy.add(N.xy.mul(OD_SCIANY)).sub(X0).div(BLOK), v2()), bl = zm(floor(q), v2()), s = zm(slotT(bl));
        If(s.greaterThan(0.5), () => {
          const sl = zm(uint(s.sub(1)), uint(0).toVar()), uvw = zm(uvSond(sl, q.sub(bl), nrWarstwy(h.add(N.z.mul(1.5)))), v3());
          const zz = ulica ? zm(zZiemi(sl, q.sub(bl)), v4()) : null;
          // Światło lokalne w dzień ginie w słonecznym, więc go wtedy nie czytamy.
          If(U.noc.greaterThan(0.01), () => {
            noc.assign(vec3(zWektora(tX.r.sample(uvw).level(0), N), zWektora(tX.g.sample(uvw).level(0), N), zWektora(tX.b.sample(uvw).level(0), N)));
            if (ulica) noc.assign(mix(noc, zz.rgb, plasko));
            noc.mulAssign(U.noc.mul(U.lokalne).mul(U.moc));
          });
          const a = zm(tX.niebo.sample(uvw).level(0), v4()), otwarte = max(N.z.mul(0.5).add(0.5), 0.12);
          v.assign(clamp(a.x.add(dot(a.yzw, N).mul(2)).div(otwarte), 0, 1));
          if (ulica) v.assign(mix(v, clamp(zz.a, 0, 1), plasko));
          v.assign(mix(1, v, U.moc.mul(U.cien)));
          If(U.slonce.x.greaterThan(1e-3), () => { dzien.assign(max(zWektora(tX.slonce.sample(uvw).level(0), N), 0).mul(U.moc)); });
        });
      });
      return v;
    })();
    /** Światło lokalne i odbite na powierzchni o barwie `barwa`. Do połowy sufitu bez zmian, wyżej ściśnięte: różnice i barwy zostają, bloom się nie zapala. */
    const dodaj = (barwa) => {
      const e = zm(barwa.mul(noc.add(U.slonce.mul(dzien))), v3()), m = zm(max(e.x, max(e.y, max(e.z, 1e-5)))), k = zm(U.sufit.mul(0.5)), nad = zm(max(m.sub(k), 0));
      return e.mul(min(m, k).add(nad.div(nad.div(k).add(1)))).div(m);
    };
    return { niebo, dodaj };
  }
  const odbiorcy = { miasto: utworzOdbiorce(false), ulica: utworzOdbiorce(true) };
  /** Światło na ziemi w punkcie miasta `xy`, bez próbnika: grunt i rośliny planety. rgb — E / π, a — czy blok istnieje. */
  const ziemiaBezProbnika = (xy) => {
    const w = v4();
    If(U.moc.mul(U.noc).greaterThan(0.01), () => {
      const q = zm(xy.sub(X0).div(BLOK), v2()), bl = zm(floor(q), v2()), s = zm(slotT(bl));
      If(s.greaterThan(0.5), () => {
        w.assign(vec4(zZiemi(zm(uint(s.sub(1)), uint(0).toVar()), q.sub(bl)).rgb.mul(U.lokalne), 1));
      });
    });
    return w;
  };

  return {
    U, stan, krok, odbiorcy, ziemia: ziemiaBezProbnika, partia, drogi, propy, bryla: bryla3D, kernele: Q, bufory: B, tekstury: { ...X, ziemia }, modele,
    /** Raz na klatkę: punkt patrzenia i kierunek do Słońca w osiach miasta, jaka część okien i latarń już się świeci 0…1, barwa · moc Słońca (nocą 0). */
    ustaw(x, y, slonce, lampy, barwa, moc) { oko.x = x; oko.y = y; doSlonca.copy(slonce).normalize(); U.noc.value = lampy; U.slonce.value.set(barwa.r, barwa.g, barwa.b).multiplyScalar(moc / Math.PI); },
    wlacz(tak = !wlaczone) { wlaczone = !!tak; return wlaczone; },
    get wlaczone() { return wlaczone; },
    /** Czeka, aż wszystko się policzy (zrzuty, wczytanie miasta). */
    get gotowe() { return !stan.kolejka.size && !biegna.length && !partieBrudne.size && !modele.wToku; },
    odNowa: () => stan.odNowa(2), obieg,
    stats: () => ({ wlaczone, blokow: stan.bloki.size, rzeczy: stan.rzeczy.size, zrodel: [...stan.rzeczy.values()].reduce((s, q) => s + q.zrodla.length / 12, 0), kolejka: stan.kolejka.size, przejsc: biegna.length, slonce: { obiegow: obieg.obiegow, zostalo: obieg.lista.length, przejsc: biegnaS.length }, brakMiejsca: stan.brakMiejsca, modele: { ...modele.czasy, wToku: modele.wToku }, ...L })
  };
}
