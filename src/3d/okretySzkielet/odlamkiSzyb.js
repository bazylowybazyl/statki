// TŁUCZENIE SZYB W OBRAZIE (TSL): pajęczyna pęknięć na całej tafli i odłamki po stłuczeniu. Rdzeń: `plyty/szklo.js`.
//
// Podział tafli na kawałki (`podzialSzyb.js`, worker, raz na model) daje dwie rzeczy:
//  - punkty podziału w puli karty: szkło, które rdzeń zarysował, liczy z nich krawędzie kawałków w pikselu i rysuje je jako
//    pęknięcia rozchodzące się od miejsca uderzenia (`pekniecieTSL`) — bez żadnej dodatkowej geometrii;
//  - prawdziwe kawałki: gdy tafla się stłucze, znika z rysunku szyb, a w jej miejscu pojawiają się dokładnie te kawałki, po
//    których szły pęknięcia. Lot każdego liczy karta z rekordu lotu tafli (chwila, poza, prędkość ramy, punkt uderzenia,
//    ciśnienie za szybą): im więcej powietrza, tym mocniej wylatują na zewnątrz. Część kawałków przy ramie w niej zostaje.
// Na okręt przypada jeden rysunek z krótkim indeksem stłuczonych tafli; okręt bez uszkodzonych szyb nie rysuje nic.
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, abs, attribute, cos, cross, dFdx, dFdy, dot, exp, float, floor, fract, hash, int, length, max, min, mix, normalGeometry,
  normalLocal, normalize, positionGeometry, select, sin, smoothstep, step, storage, varying, vec2, vec3, vec4, atan
} from 'three/tsl';
import { LOT_FLOAT, ODLAMKI_SZKLA_S, POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { zUgieciem } from './drganiaTSL.js';
import { NAGLOWEK, NA_KAWALEK, PUNKTOW, rozbijTafle } from './podzialSzyb.js';
import { zbierzZakresy } from '../zakresyWysylki.js';

/** Pojemność puli podziałów (wektory vec4, wszystkie modele z szybami; jacht „Stella Nova” ~62 tys.). */
export const PULA_SZKLA = 131072;

export class PulaSzkla {
  constructor(pojemnosc = PULA_SZKLA) {
    this.cap = pojemnosc; this.n = 0;
    this.atr = new THREE.StorageBufferAttribute(new Float32Array(pojemnosc * 4), 4);
    this.atr.name = 'statkiSzkielet/podzial szyb (pula)';
    this.wezel = storage(this.atr, 'vec4', pojemnosc).toReadOnly().setName('podzialSzyb');
  }
  /** Wektory modelu do puli → pierwszy wektor albo −1 (pełna). */
  dopisz(dane) {
    const n = dane.length / 4, baza = this.n;
    if (baza + n > this.cap) return -1;
    this.atr.array.set(dane, baza * 4);
    this.n += n;
    zbierzZakresy(this.atr, baza * 4, dane.length);
    return baza;
  }
}

// Worker podziału (jeden na stronę); bez Workera (testy w Node) — od razu.
let _w = null, _nr = 0;
const _czeka = new Map();
export function podzielWWorkerze(zadanie, gotowe) {
  const naWatku = () => gotowe(rozbijTafle(zadanie.G, zadanie.nOb, zadanie.objMat, zadanie.tylko));
  if (typeof Worker === 'undefined') { naWatku(); return; }
  try {
    if (!_w) {
      _w = new Worker(new URL('./odlamki.worker.js', import.meta.url), { type: 'module', name: 'odlamki-szyb' });
      _w.onmessage = ({ data }) => {
        const f = _czeka.get(data.id);
        _czeka.delete(data.id);
        if (data.blad) console.warn(`[szyby] podział na odłamki: ${data.blad}`);
        else f?.(data.R, Math.round(data.ms));
      };
    }
    const id = ++_nr;
    _czeka.set(id, gotowe);
    _w.postMessage({ id, ...zadanie });
  } catch (e) {
    console.warn(`[szyby] podział na odłamki bez workera: ${e?.message || e}`);
    naWatku();
  }
}

/** Geometria kawałków modelu: wspólne atrybuty, zakresy tafli w indeksie źródłowym. */
export class KawalkiModelu {
  constructor(R, pula) {
    this.baza = pula.dopisz(R.pula);
    this.kawalkiOd = this.baza + R.kawalkiOd; this.naglowkiOd = R.naglowkiOd;
    this.start = R.start; this.lotne = R.lotne; this.ile = R.ile; this.idx = R.idx;
    this.wolne = [];                 // geometrie po usuniętych okrętach (dispose zwolniłoby też atrybuty wspólne dla modelu)
    this.kawOd = R.kawOd; this.kawIle = R.kawIle; this.srodki = R.pula.subarray(R.kawalkiOd * 4);
    this.atrybuty = {
      position: new THREE.BufferAttribute(R.pos, 3), normal: new THREE.BufferAttribute(R.nor, 4, true), skinA: new THREE.BufferAttribute(R.skA, 4, true),
      skinB: new THREE.BufferAttribute(R.skB, 4, true), obj: new THREE.BufferAttribute(R.obj, 1), kaw: new THREE.BufferAttribute(R.kaw, 1)
    };
  }
  /** Środek losowego kawałka tafli `o` (układ tafli, u — 0…1) → out; false — tafla bez podziału. */
  punkt(o, u, out) {
    const n = this.kawIle[o];
    if (!n) return false;
    const k = (this.kawOd[o] + Math.min(n - 1, Math.floor(u * n))) * NA_KAWALEK * 4;
    out[0] = this.srodki[k]; out[1] = this.srodki[k + 1]; out[2] = this.srodki[k + 2];
    return true;
  }
  /** Geometria okrętu: atrybuty modelu i własny indeks od razu na wszystkie tafle (1,6 MB przy jachcie). */
  geometria() {
    if (this.wolne.length) return this.wolne.pop();
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(this.atrybuty)) g.setAttribute(k, a);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx.length), 1));
    g.setDrawRange(0, 0);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    return g;
  }
}

/** Trójkąt w układzie atrybutów kawałków — do rozgrzewki materiału, zanim worker odda podział. */
export function geometriaProbna() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(12), 4, true));
  g.setAttribute('skinA', new THREE.BufferAttribute(new Uint8Array(12), 4, true)); g.setAttribute('skinB', new THREE.BufferAttribute(new Uint8Array(12), 4, true));
  g.setAttribute('obj', new THREE.BufferAttribute(new Float32Array(3), 1)); g.setAttribute('kaw', new THREE.BufferAttribute(new Float32Array(3), 1));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array([0, 1, 2]), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  return g;
}

/** Kawałki jednego okrętu: lista stłuczonych tafli, indeks tylko z nich. */
export class KawalkiOkretu {
  /** P — `PartiePlyt`, K — `KawalkiModelu`, material — klon wspólnego materiału z wartościami okrętu. */
  constructor(P, K, material) {
    this.K = K; this.lot = P.lot; this.u = P.u; this.material = material;
    this.stluczone = new Map();      // tafla → { t0, lata }
    this.nowe = [];                  // dopisane od ostatniej klatki
    this.odNowa = false;             // coś wypadło: indeks od początku
    this.n = 0; this.sprawdzono = -1e9;
    const G = this.G = K.geometria();
    this.siatka = new THREE.Mesh(G, material);
    this.siatka.name = 'odłamki szyb';
    this.siatka.frustumCulled = false;                 // kawałki zostają daleko za okrętem
    this.siatka.castShadow = this.siatka.receiveShadow = false;
    this.siatka.userData.bezOdlamkow = true;
    // Dane kawałków (kilkanaście MB przy jachcie) idą na kartę od razu, rysunkiem jednego trójkąta bez pola. Inaczej szłyby
    // w klatce, w której pęka pierwsza szyba (22.12: 10,4 zamiast 3,5 ms).
    this.siatka.onAfterRender = () => { G.userData.wgrana = true; };
    this.widac = true;                                 // LOD: z daleka bez kawałków
    this._widok();
  }

  _widok() {
    const g = this.G;
    if (g.userData.wgrana) { g.setDrawRange(0, this.n); this.siatka.visible = this.widac && this.n > 0; return; }
    if (this.n === 0) g.index.array.fill(0, 0, 3);
    g.setDrawRange(0, this.n || 3);
    this.siatka.visible = true;
  }

  /** Rekord lotu tafli `o` się zmienił. */
  zmien(o) {
    const L = this.lot, b = o * LOT_FLOAT;
    if (L[b + 7] < 1.5) { if (this.stluczone.delete(o)) this.odNowa = true; return; }
    if (this.K.ile[o] === 0) return;
    const s = this.stluczone.get(o);
    if (s) { s.t0 = L[b + 3]; return; }                // nowa baza czasu — ten sam lot
    this.stluczone.set(o, { t0: L[b + 3], lata: true });
    this.nowe.push(o);
  }

  wyczysc() { this.stluczone.clear(); this.nowe.length = 0; this.odNowa = true; }

  /** Raz na klatkę: nowe tafle dopisują się na końcu indeksu; te, które już zgasły, zostawiają tylko kawałki w ramie. */
  aktualizuj() {
    const t = this.u.t.value;
    if (this.stluczone.size && Math.abs(t - this.sprawdzono) > 0.5) {
      this.sprawdzono = t;
      for (const s of this.stluczone.values()) if (s.lata && t - s.t0 > ODLAMKI_SZKLA_S) { s.lata = false; this.odNowa = true; }
    }
    if (this.odNowa || this.nowe.length) this._indeks();
    this._widok();
  }

  _dopisz(o, lata) {
    const K = this.K, a = K.start[o] + (lata ? 0 : K.lotne[o]), b = K.start[o] + K.ile[o];
    this.G.index.array.set(K.idx.subarray(a, b), this.n);
    this.n += b - a;
  }

  _indeks() {
    const od = this.odNowa ? 0 : this.n;
    this.n = od;
    if (this.odNowa) for (const [o, s] of this.stluczone) this._dopisz(o, s.lata);
    else for (const o of this.nowe) this._dopisz(o, true);
    this.odNowa = false; this.nowe.length = 0;
    if (this.n > od) zbierzZakresy(this.G.index, od, this.n - od);
  }

  zwolnij() {
    this.siatka.removeFromParent();
    this.K.wolne.push(this.G);
    this.material.dispose();
  }
}

// ------------------------------------------------------------------------------------------------- karta

/** Zmienne tafli dla piksela: miejsce na płaszczyźnie tafli, siatka punktów, siła i środek pęknięć. */
function daneTafli(Z, objMat) {
  const K = Z.pulaSzkla.wezel, P = Z.wezelPoz, U = Z.u;
  const jest = step(-0.5, U.bazaSzkla), baza = int(max(U.bazaSzkla, 0.0));
  const o = int(attribute('obj', 'float')).mod(objMat), tab = K.element(baza.add(o.div(4))), q = o.mod(4);
  const nr = select(q.equal(0), tab.x, select(q.equal(1), tab.y, select(q.equal(2), tab.z, tab.w)));
  const h = baza.add(int(U.naglowki)).add(int(max(nr, 0.0)).mul(NAGLOWEK));
  const osU = K.element(h), osV = K.element(h.add(1)), siatka = K.element(h.add(2)), od = K.element(h.add(3)).x;
  const p = o.add(int(U.bazaOb)).mul(POZA_FLOAT / 4);
  const rysa = P.element(p.add(4)).w, x = vec3(P.element(p.add(5)).w, P.element(p.add(6)).w, P.element(p.add(7)).w);
  const naTafli = (v) => vec2(dot(v, osU.xyz).sub(osU.w), dot(v, osV.xyz).sub(osV.w));
  return {
    uv: varying(naTafli(positionGeometry), 'vTaflaUV'),
    siatka: varying(siatka, 'vTaflaSiatka').setInterpolation('flat'),
    pek: varying(vec4(od.add(float(baza)), rysa.mul(jest).mul(step(-0.5, nr)), naTafli(x)), 'vTaflaPek').setInterpolation('flat')
  };
}

/** Najbliższy punkt podziału i odległość do krawędzi jego komórki [j.] → vec3(odległość, hasz komórki, hasz tej krawędzi). */
function komorkaTafli(K, uv, siatka, od) {
  const punkt = (i) => { const w = K.element(od.add(i.div(2))); return select(i.mod(2).equal(0), w.xy, w.zw); };
  const poSasiadach = (gx, gy, nx, ny, nazwa, f) => Loop({ start: 0, end: 9 * PUNKTOW, type: 'int', condition: '<', name: nazwa }, (q) => {
    const i = q[nazwa], c = i.div(PUNKTOW), x = gx.add(c.div(3)).sub(1).toVar(), y = gy.add(c.mod(3)).sub(1).toVar();
    If(x.greaterThanEqual(0).and(x.lessThan(nx)).and(y.greaterThanEqual(0)).and(y.lessThan(ny)), () => f(x.mul(ny).add(y).mul(PUNKTOW).add(i.mod(PUNKTOW)).toVar()));
  });
  return Fn(() => {
    const p = vec2(0).toVar(); p.assign(uv);
    const nx = int(siatka.z).toVar(), ny = int(siatka.w).toVar();
    const gx = int(floor(p.x.mul(siatka.x))).toVar(), gy = int(floor(p.y.mul(siatka.y))).toVar();
    const naj = float(1e9).toVar(), s = vec2(0).toVar(), nr = int(0).toVar();
    poSasiadach(gx, gy, nx, ny, 'ka', (i) => {
      const a = vec2(punkt(i)).toVar(), d = a.sub(p), r = float(dot(d, d)).toVar();
      If(r.lessThan(naj), () => { naj.assign(r); s.assign(a); nr.assign(i); });
    });
    const brzeg = float(9).toVar(), nr2 = int(0).toVar();
    poSasiadach(gx, gy, nx, ny, 'kb', (i) => {
      const a = vec2(punkt(i)).toVar(), w = vec2(a.sub(s)).toVar(), l = float(dot(w, w)).toVar();
      If(l.greaterThan(1e-6).and(l.lessThan(1e6)), () => {
        const b = float(dot(a.add(s).mul(0.5).sub(p), w.div(l.sqrt()))).toVar();
        If(b.lessThan(brzeg), () => { brzeg.assign(b); nr2.assign(i); });
      });
    });
    return vec3(max(brzeg, 0.0), hash(float(nr).add(17.3)), hash(float(min(nr, nr2)).mul(3.0).add(float(max(nr, nr2))).add(5.9)));
  })();
}

/**
 * Pęknięcie w pikselu → vec4(linia 0…1, zmatowienie 0…1, przechył kawałka x, y). Cała tafla: pajęczyna od punktu uderzenia tak
 * daleko, jak każe siła z rdzenia. Kawałek po stłuczeniu (`kawalek`): tylko jego własne krawędzie cięcia.
 */
export function pekniecieTSL(Z, objMat, kawalek = false) {
  const K = Z.pulaSzkla.wezel, D = daneTafli(Z, objMat);
  return () => Fn(() => {
    // rozmiar piksela na tafli — przed gałęzią (pułapki 15 i 29)
    const px = float(0).toVar(); px.assign(max(length(dFdx(D.uv)), length(dFdy(D.uv))));
    const wy = vec4(0).toVar(), rysa = D.pek.y;
    If(rysa.greaterThan(0.01), () => {
      const k = vec3(komorkaTafli(K, D.uv, D.siatka, int(D.pek.x))).toVar();
      // rysa cienka jak włos: z daleka nie grubsza niż piksel, tylko bledsza
      const kreska = (d, w) => smoothstep(w, w.add(px.mul(0.9)), d).oneMinus().mul(min(float(1), w.mul(2.0).add(px.mul(0.3)).div(max(px, 1e-4))));
      if (kawalek) {
        // odłamek to tafelka z jasną krawędzią cięcia, a nie sam kontur; co któryś jest zmatowiony
        const mat = smoothstep(0.45, 1.0, fract(k.y.mul(91.3))).mul(0.34).add(0.10);
        wy.assign(vec4(kreska(k.x, float(0.012)).mul(k.z.mul(0.35).add(0.25)), mat, k.y.sub(0.5).mul(0.05), fract(k.y.mul(37.7)).sub(0.5).mul(0.05)));
        return;
      }
      const r = vec2(D.uv.sub(D.pek.zw)).toVar(), d = float(length(r)).toVar();
      const rozmiar = length(D.siatka.zw.div(max(D.siatka.xy, 1e-6)));
      const zasieg = float(rysa.mul(rysa).mul(rozmiar).mul(1.15).add(rysa.mul(2.2)).add(0.5)).toVar();
      // krawędzie kawałków: pełna sieć przy uderzeniu, dalej coraz rzadsze pęknięcia
      const siec = smoothstep(zasieg.mul(0.35), zasieg, d.add(k.y.sub(0.5).mul(zasieg).mul(0.7))).oneMinus();
      const l1 = kreska(k.x, float(0.006).add(rysa.mul(0.020))).mul(siec).mul(k.z.mul(0.65).add(0.35));
      // promienie od punktu uderzenia
      const kat = atan(r.y, r.x).mul(11 / (2 * Math.PI)).add(sin(d.mul(0.9).add(D.pek.x)).mul(0.11)).toVar(), nr = floor(kat);
      const bok = abs(fract(kat).sub(0.5)).oneMinus().sub(0.5).mul(2 * Math.PI / 11).mul(d);
      const dl = zasieg.mul(hash(nr.add(D.pek.x).add(3.1)).mul(0.75).add(0.55));
      const l2 = kreska(bok, float(0.006).add(rysa.mul(0.015))).mul(smoothstep(dl.mul(0.55), dl, d).oneMinus());
      const lej = exp(d.mul(d).mul(-1.1)).mul(rysa);
      wy.assign(vec4(max(l1, l2).mul(0.95), lej.add(siec.mul(rysa).mul(0.06)), k.y.sub(0.5).mul(siec).mul(rysa).mul(0.09), fract(k.y.mul(37.7)).sub(0.5).mul(siec).mul(rysa).mul(0.09)));
    });
    return wy;
  })();
}

/** Wierzchołek kawałka: w ramie (poza tafli z chwili stłuczenia) albo w locie z rekordu tafli. Ustawia `normalLocal`. */
export function pozycjaKawalka(Z, objMat) {
  const P = Z.wezelPoz, L = Z.wezelLot, K = Z.pulaSzkla.wezel, U = Z.u;
  return Fn(() => {
    const ob = int(attribute('obj', 'float')).mod(objMat).add(int(U.bazaOb)).toVar(), o = ob.mul(POZA_FLOAT / 4).toVar();
    const kw = int(U.bazaKaw).add(int(attribute('kaw', 'float')).mul(NA_KAWALEK)).toVar();
    const s = vec4(K.element(kw)).toVar(), N = vec4(K.element(kw.add(1))).toVar();
    const zostaje = float(step(1.5, s.w)).toVar(), z = float(s.w.sub(zostaje.mul(2.0))).toVar();
    const v = vec3(positionGeometry).toVar(), n = vec3(normalGeometry).toVar();
    // — kawałek w ramie: jak płyta na mocowaniach (`ZasobyPlyt._pozycja`)
    const wa = vec4(attribute('skinA', 'vec4')).toVar(), wb = vec4(attribute('skinB', 'vec4')).toVar();
    const suma = float(max(wa.x.add(wa.y).add(wa.z).add(wa.w).add(wb.x).add(wb.y), 1e-4)).toVar();
    const d = vec3(P.element(o.add(3)).xyz.mul(wa.x)).toVar();
    d.addAssign(P.element(o.add(4)).xyz.mul(wa.y)); d.addAssign(P.element(o.add(5)).xyz.mul(wa.z)); d.addAssign(P.element(o.add(6)).xyz.mul(wa.w));
    d.addAssign(P.element(o.add(7)).xyz.mul(wb.x)); d.addAssign(P.element(o.add(8)).xyz.mul(wb.y));
    const r0 = vec4(P.element(o)).toVar(), r1 = vec4(P.element(o.add(1))).toVar(), r2 = vec4(P.element(o.add(2))).toVar();
    const vA = vec3(v.add(d.div(suma))).toVar();
    const nA = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)).toVar();
    const pA = vec3(zUgieciem(vec3(dot(r0.xyz, vA).add(r0.w), dot(r1.xyz, vA).add(r1.w), dot(r2.xyz, vA).add(r2.w)), Z.drg, float(1.0).sub(P.element(o.add(3)).w))).toVar();
    // — lot
    const l = ob.mul(LOT_FLOAT / 4).toVar();
    const L0 = vec4(L.element(l)).toVar(), L1 = vec4(L.element(l.add(1))).toVar(), L2 = vec4(L.element(l.add(2))).toVar();
    const srodek = vec3(L.element(l.add(4)).xyz).toVar(), uderzenie = vec3(L.element(l.add(3)).xyz).toVar();
    const q = vec4(L2.div(max(length(L2), 1e-9))).toVar(), qw = float(q.x).toVar(), qv = vec3(q.yzw).toVar();
    const obroc = (r) => r.add(cross(qv, cross(qv, r).add(r.mul(qw))).mul(2.0));
    const h = (k) => hash(z.mul(8191.0).add(k));
    const h1 = float(h(1.7)).toVar(), h2 = float(h(5.3)).toVar(), h3 = float(h(9.1)).toVar(), h4 = float(h(13.9)).toVar(), h5 = float(h(21.1)).toVar(), h6 = float(h(33.3)).toVar();
    const cis = float(max(L1.w.sub(2.0), 0.0).mul(2.0)).toVar();
    const r = vec3(s.xyz.sub(uderzenie)).toVar();
    r.subAssign(N.xyz.mul(dot(r, N.xyz)));
    const odl = float(length(r)).toVar(), blisko = float(exp(odl.div(-7.0))).toVar();
    // pęknięcie biegnie od miejsca uderzenia: dalsze kawałki puszczają chwilę później
    const dt = float(max(U.t.sub(L0.w), 0.0)).toVar(), t = float(max(dt.sub(min(odl.div(110.0), 0.22)), 0.0)).toVar();
    const droga = float(t.sub(exp(t.div(-0.1)).oneMinus().mul(0.1))).toVar();
    // bez powietrza za szybą część kawałków wpada do środka
    const strona = float(select(h6.lessThan(mix(0.42, 0.0, min(cis.mul(4.0), 1.0))), float(-0.6), float(1.0))).toVar();
    const vN = float(cis.mul(46.0).add(5.0).mul(h1.mul(0.75).add(0.3)).add(blisko.mul(11.0).mul(h2))).mul(strona);
    const bok = float(mix(1.5, 13.0, blisko).add(cis.mul(5.0)).mul(h3.mul(0.8).add(0.25)));
    const vL = vec3(N.xyz.mul(vN).add(r.div(max(odl, 0.5)).mul(bok)).add(vec3(h4, h5, h1).sub(0.5).mul(cis.mul(9.0).add(3.5)))).toVar();
    // koziołkowanie wokół losowej osi
    const os = vec3(normalize(vec3(h2, h4, h6).sub(0.5).add(vec3(0.001, 0.002, 0.003)))).toVar();
    const kat = float(t.mul(h5.mul(6.5).add(1.2)).mul(select(h3.greaterThan(0.5), float(1.0), float(-1.0)))).toVar(), ck = float(cos(kat)).toVar(), sk = float(sin(kat)).toVar();
    const wokol = (w) => w.mul(ck).add(cross(os, w).mul(sk)).add(os.mul(dot(os, w)).mul(ck.oneMinus()));
    const skala = float(smoothstep(ODLAMKI_SZKLA_S - 6, ODLAMKI_SZKLA_S - 0.5, dt.add(h4.mul(4.0))).oneMinus()).toVar();
    const wzgl = vec3(s.xyz.sub(srodek).add(vL.mul(droga)).add(wokol(v.sub(s.xyz)).mul(skala))).toVar();
    const pL = vec3(U.rmT.mul(obroc(wzgl).add(L0.xyz).add(L1.xyz.mul(dt)).sub(U.pm))).toVar();
    const nL = vec3(U.rmT.mul(obroc(wokol(n)))).toVar();
    normalLocal.assign(normalize(mix(nL, nA, zostaje)));
    return select(L1.w.lessThan(1.5), vec3(0.0), mix(pL, pA, zostaje));
  })();
}
