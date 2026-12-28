// MIEJSCE W PLANIE MIASTA z położenia względem oka — odwrotność `ramaMiasta21.punkt`, z dachem tarasu. Dla materiałów bez
// `adresPlanu` (jezdnie, pojazdy, piesi, latarnie, rabaty, dalekie bryły) i dla egzemplarzy, których adres nie mówi, gdzie
// naprawdę stoją. Woła się w WIERZCHOŁKU, z punktem w osiach sceny względem oka (`wzgledemOka`):
//   miejscePlanu(rel)       → vec4(s, t, h, f): s wzdłuż ringu [m planu, bez zawijania — można interpolować], t w poprzek,
//                             h nad gruntem albo dachem, f — zgięcie tarasu 0…1 (na dachu −1)
//   zgieciePrzyOku(rel)     → samo f, dla materiałów, które s i t mają z `uv`; ważne na całym widocznym ringu
//   wOsiachPlanu(v, Z, rel) → wektor sceny w osiach planu (wzdłuż s, wzdłuż t, w górę); Z — normalna parceli
// Zakres i dokładność: `tests/ring21MiejscePlanu.test.mjs`.
//
// AGENT: `ustawPlanOka` musi iść co klatkę z okiem TEJ kamery, z którą liczą się `modelViewMatrix` i `cameraWorldMatrix`.
// Kształt przekroju powtarza `zgiecie21`, `przekrojMiasta21` i `krawedzTarasu21` (`dzielnice21.js`): zmiana tam idzie i tutaj.
import { Vector4 } from 'three/webgpu';
import { Fn, If, abs, atan, cameraWorldMatrix, clamp, cross, dot, float, floor, max, min, modelViewMatrix, normalize,
  renderGroup, sign, sqrt, step, uint, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { PLAN_TN as P } from '../../game/ringStocznia/dzielnice21.js';
import { POL_OKA21, okoWPlanie21 } from '../../game/ringStocznia/miejscePlanu21.js';

const u4 = (nazwa) => uniform(new Vector4(1, 0, 1, 1)).setName(nazwa).setGroup(renderGroup);
/** Dane oka po cztery liczby, w kolejności `okoWPlanie21`. */
export const PLAN_OKA = { oko: u4('ring21Oko'), rama: u4('ring21OkoRama'), zespol: u4('ring21OkoZespol') };

const _dane = new Float64Array(POL_OKA21);
/** Raz na klatkę, z kamerą renderu. `x, y, z` — oko względem środka ringu [m, double], `u` — `rozwiniecie21(o)`. */
export function ustawPlanOka(x, y, z, o, u) {
  okoWPlanie21(x, y, z, o, u, _dane);
  PLAN_OKA.oko.value.fromArray(_dane, 0);
  PLAN_OKA.rama.value.fromArray(_dane, 4);
  PLAN_OKA.zespol.value.fromArray(_dane, 8);
}

/** (s, t) w metrach planu → współrzędne mapy planu. */
export const uvPlanu = (st) => st.div(vec2(P.L, P.W));
/** Punkt siatki (np. początek egzemplarza) względem oka w osiach sceny. Tylko wierzchołek. */
export const wzgledemOka = (p) => cameraWorldMatrix.mul(vec4(modelViewMatrix.mul(vec4(p, 1)).xyz, 0)).xyz;

// Zmienna o STAŁYM typie. `.toVar()` wyrażenia pyta o typ cały łańcuch pod sobą i budowa samej tej funkcji trwała 2,4 s
// zamiast 0,04 (reguła `webgpu-tsl`, pułapka 40).
const zm = (w, v = float(0).toVar()) => { v.assign(w); return v; };

// Koniec łuku o krzywiźnie `k`: cosinus i sinus kąta, y (sin / k) i wysokość ((1 − cos) / k). Szeregi zamiast `sin` i `cos`
// karty, bo ich błąd jest bezwzględny, a tu dzieli się go przez krzywiznę: na RTX 5080 wychodziły 4 m przy zgięciu .0001
// i 400 m na prawie płaskim tarasie. `atan` tej wady nie ma.
const szereg = (p, w) => w.slice(0, -1).reduceRight((a, b) => a.mul(p).add(b), float(w[w.length - 1]));
function koniecLuku(k) {
  const fm = zm(k.mul(P.dlugoscLuku)), p = zm(fm.mul(fm));
  const c = zm(szereg(p, [1, -1 / 2, 1 / 24, -1 / 720, 1 / 40320, -1 / 3628800]));
  const d = zm(fm.mul(szereg(p, [1, -1 / 6, 1 / 120, -1 / 5040, 1 / 362880, -1 / 39916800])));
  return { fm, c, d, y: zm(d.div(k)), z: zm(d.mul(d).div(c.add(1).mul(k))) };
}

const PROSTA = P.W - P.zalom - P.dlugoscLuku, NA_METR = Math.PI / 2 / P.dlugoscLuku;
// `metropolia21.js` stawia rzeczy na dachu dopiero od zgięcia .829.
const ZGIECIE_DACHU = .8;   // niżej pasaż wiszący do 730 m nad gruntem przechodziłby próg dachu

// Droga od oka wzdłuż ringu [m łuku na osi], y w przekroju i wysokość nad poziomem gruntu. Różnice liczone wprost, bez
// odejmowania promieni ringu (6 tys. km we float32 ma ziarno pół metra).
export function wPrzekroju(punkt) {
  const O = PLAN_OKA.oko, R = PLAN_OKA.rama, rel = zm(punkt, vec3(0).toVar());
  const a = zm(rel.x.mul(O.x).add(rel.y.mul(O.y))), b = zm(rel.x.mul(O.y).sub(rel.y.mul(O.x)));
  const q = zm(b.div(O.z.add(a))), q2 = zm(q.mul(q));
  const ds = zm(O.w.mul(q).mul(q2.mul(q2.mul(.2).sub(1 / 3)).add(1)));
  const y = zm(R.x.add(a).add(b.mul(.5).mul(q).mul(q2.mul(-.25).add(1))));
  // Ponad 600 km (zgięcie dalekiej panoramy) szeregi nie wystarczają: kąt z `atan`, a przyrost promienia √(c² + b²) − c bez odejmowania dużych liczb.
  If(abs(q).greaterThan(.1), () => { const c = zm(O.z.add(a)); ds.assign(O.w.mul(atan(b, c))); y.assign(R.x.add(a).add(b.mul(b).div(sqrt(c.mul(c).add(b.mul(b))).add(c)))); });
  return { ds, y, w: zm(R.y.add(rel.z).sub(P.poziom)) };
}

// `zgiecie21` w miejscu `ds` od oka i jego przyrost na metr.
export function zgiecie(ds) {
  const Z = PLAN_OKA.zespol, x = zm(ds.add(Z.x)), odc = zm(floor(x.div(Z.z).add(.5))), od = zm(x.sub(odc.mul(Z.z)));
  const n = abs(Z.w), j = zm(Z.y.add(odc)), nr = zm(uint(j.sub(floor(j.add(.5).div(n)).mul(n)).add(.5)), uint(0).toVar());
  const los = zm(nr.bitXor(nr.shiftRight(uint(5))).mul(uint(0x9e3779b1)), uint(0).toVar()), klasa = zm(float(los.mod(uint(5))));
  const wys = zm(max(step(float(nr), .5), step(klasa, 2.5).add(step(2.5, klasa).mul(step(klasa, 3.5)).mul(.49))).mul(step(0, Z.w)));
  const spad = zm(float(los.shiftRight(uint(14)).bitAnd(uint(16383))).add(24300));
  const v = zm(clamp(abs(od).sub(float(los.bitAnd(uint(8191))).add(5700)).div(spad), 0, 1));
  return { f: zm(wys.mul(v.mul(v).mul(v.mul(-2).add(3)).oneMinus())), df: wys.mul(-6).mul(v).mul(v.oneMinus()).mul(sign(od)).div(spad) };
}

// Koniec pionowej ściany (y, wysokość) i `nad` — ile punkt jest nad progiem dachu. Próg stoi 600 z 844 m nad końcem ściany:
// niżej są stropy i podpory okapu, wyżej tylko dach.
function dachTarasu(f, k, w) {
  const E = koniecLuku(k), wys = zm(f.mul(.86).add(.14));
  const y = float(P.brzeg - P.zalom).sub(E.y).sub(E.c.mul(PROSTA)), z = zm(E.z.add(E.d.mul(PROSTA)));
  return { y, z, wys, nad: w.sub(z).sub(wys.mul(600)) };
}
/** To samo z samego zgięcia, także zerowego (`cienTarasu21.js`): y ściany od osi kanału, wysokość jej końca nad ulicą i mnożnik wysokości dachu. */
export function koniecSciany(f) {
  const { y, z, wys } = dachTarasu(f, zm(max(f, 1e-4).mul(NA_METR)), float(0));
  return { y: zm(y), z, wys };
}

export const miejscePlanu = /*@__PURE__*/ Fn(([rel]) => {
  const { ds, y, w } = wPrzekroju(rel), { f, df } = zgiecie(ds), skala = PLAN_OKA.rama.w;
  const m = zm(float(P.brzeg - P.zalom).sub(y)), k = zm(f.mul(NA_METR));
  const s = zm(PLAN_OKA.rama.z.add(ds.div(skala))), t = zm(m.add(P.zalom)), h = zm(w);
  If(f.greaterThan(ZGIECIE_DACHU), () => {
    const K = dachTarasu(f, k, w);
    If(K.nad.greaterThan(0), () => {
      // Dach czyta plan przesunięty o .29 okresu i ściśnięty w poprzek — jak `balkon` w `nawierzchnia21.js`.
      const okap = zm(max(0, f.sub(.43).div(.57))), przod = zm(K.y.sub(190).add(okap.mul(okap).mul(3030 * .95)));
      s.addAssign(.29 * P.L);
      t.assign(y.sub(przod).div(float(P.pancerz + 192).sub(przod)).mul(.47).add(.044).mul(P.W));
      h.assign(w.sub(K.z).sub(K.wys.mul(844)));
      f.assign(-1);
    });
  });
  If(m.greaterThan(0).and(f.greaterThan(1e-6)), () => {   // nie na dachu
    const E = koniecLuku(k), x = zm(k.mul(m)), dol = zm(k.mul(w).oneMinus()), fi = zm(atan(x, dol));
    If(fi.lessThanEqual(E.fm), () => {
      t.assign(fi.div(k).add(P.zalom));
      h.assign(w.mul(2).sub(k.mul(w.mul(w).add(m.mul(m)))).div(sqrt(x.mul(x).add(dol.mul(dol))).add(1)));
    }).Else(() => {
      const dm = zm(m.sub(E.y)), dz = zm(w.sub(E.z));
      t.assign(dm.mul(E.c).add(dz.mul(E.d)).add(P.zalom + P.dlugoscLuku));
      h.assign(dz.mul(E.c).sub(dm.mul(E.d)));
    });
    // W pasie zmiany zgięcia normalna gruntu pochyla się wzdłuż ringu, więc punkt h nad gruntem stoi obok swojej parceli
    // (60 m nad gruntem: do 35 m). `g` — nachylenie; pochodne przekroju po krzywiźnie też z szeregów.
    const dk = zm(df.mul(NA_METR)), d = zm(min(t.sub(P.zalom), P.dlugoscLuku)), p = zm(d.mul(k)), p2 = zm(p.mul(p)), d2 = zm(d.mul(d));
    const g = zm(dk.mul(d2.mul(szereg(p2, [1 / 2, -1 / 24, 1 / 720])).add(t.sub(P.zalom).sub(d).mul(P.dlugoscLuku))));
    const n2 = zm(g.mul(g).add(1)), obok = zm(h.mul(g).div(n2));
    s.addAssign(obok.div(skala));
    t.subAssign(obok.mul(dk).mul(d2).mul(p).mul(szereg(p2, [1 / 6, -1 / 120, 1 / 5040])));
    h.divAssign(sqrt(n2));
  });
  return vec4(s, t, h, f);
});

export const zgieciePrzyOku = /*@__PURE__*/ Fn(([rel]) => {
  const { ds, w } = wPrzekroju(rel), { f } = zgiecie(ds);
  If(f.greaterThan(ZGIECIE_DACHU), () => { f.mulAssign(step(dachTarasu(f, zm(f.mul(NA_METR)), w).nad, 0)); });
  return f;
});

/** Osie planu w miejscu `rel`: `es` wzdłuż s i `et` wzdłuż t, w osiach sceny. Trzecią osią jest normalna parceli `Z`. */
export function osiePlanu(Z, rel) {
  const O = PLAN_OKA.oko, r = zm(rel, vec3(0).toVar());
  const q = zm(r.x.mul(O.y).sub(r.y.mul(O.x)).div(O.z.add(r.x.mul(O.x)).add(r.y.mul(O.y))));
  const styczna = zm(vec3(O.y.sub(O.x.mul(q)), O.x.add(O.y.mul(q)).negate(), 0), vec3(0).toVar());
  const es = zm(normalize(styczna.sub(Z.mul(dot(styczna, Z)))), vec3(0).toVar());
  return { es, et: zm(cross(es, Z), vec3(0).toVar()) };
}
export function wOsiachPlanu(v, Z, rel) {
  const { es, et } = osiePlanu(Z, rel);
  return vec3(dot(v, es), dot(v, et), dot(v, Z));
}
