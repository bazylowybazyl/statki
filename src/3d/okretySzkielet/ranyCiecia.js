// RANA PO CIĘCIU GORĄCĄ WIĄZKĄ na okręcie (użytkownik 2026-12-27: „zasklepiona po obu stronach, metal się rozpuścił i świeci, żarzy”).
// Zapis cięcia z rdzenia (`okrety-szkielet/walka/rzaz.js`) daje tu trzy rzeczy:
// 1. SZCZELINĘ I ŻAR BRZEGU na płytach: zapis idzie do puli śladów, a shader płyt odrzuca wypalone piksele (`sladyTrafienTSL.js`).
// 2. ŚCIANĘ zakrzepłego metalu w przekroju (`siatkaRzazu.js`): osobna siatka dla każdej części, która ją niesie. Jedzie z tą częścią,
//    a gdy połówka pęka dalej, dzieli się razem z nią (wierzchołek trzyma się najbliższego żywego węzła po swojej stronie).
// 3. DRUGĄ POŁOWĘ PRZECIĘTEJ PŁYTY: płyta w rdzeniu zostaje przy jednej części, więc kawałek za szczeliną rysuje jej kopia przypięta do
//    drugiej. Kopia to te same wierzchołki i ten sam program, tylko własny zakres póz w puli.
import * as THREE from 'three/webgpu';
import { POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { TYP_RZAZU, czescPlyty, odRzazu, plaskaRana, pozaCzesci, pudloRzazu, stronaCzesci, zRekordu } from '../../okrety-szkielet/walka/rzaz.js';
import { zbierzZakresy } from '../zakresyWysylki.js';
import { klonZHakami } from './swiatloKadluba.js';
import { NA_CYFRY, NA_OBIEKT, NA_PLYTE, SLAD } from './sladyTrafien.js';
import { siatkaRzazu } from './siatkaRzazu.js';

/** Jak daleko od brzegu szczeliny [j.] płyta może się żarzyć i być osmalona. */
const ZASIEG_ZARU = 62;
/** Wierzchołek ściany dalej od żywego węzła [j.] traci oparcie: ten kawałek wyleciał razem ze szkieletem. */
const OPARCIE = 75;
/** Przydział do części najwyżej co tyle klatek (wybuch reaktora zrywa węzły przez kilka kroków z rzędu). */
const CO_KLATEK = 4;

/** Ściana trzyma się węzłów płatami tej wielkości [j.]; płat pamięta tyle najbliższych węzłów. */
const PLAT = 22, WEZLOW_PLATA = 6;

const _w = new Float64Array(2);

/**
 * Geometria na wierzchołkach `zrodlo` z własnym indeksem na `ile` liczb. AGENT: nie wołaj na niej `dispose()`, dopóki źródło żyje: three
 * kasuje wtedy z karty także WSPÓLNE wierzchołki, a kopia kadłuba na stronie jest już oddana, więc znikają wszystkie płyty okrętu.
 */
function naWierzcholkach(zrodlo, ile) {
  const g = new THREE.BufferGeometry();
  for (const k in zrodlo.attributes) g.setAttribute(k, zrodlo.attributes[k]);
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(Math.max(3, ile)), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
  return g;
}
function ustawIndeks(g, dane, ile) { g.index.array.set(dane.length > ile ? dane.subarray(0, ile) : dane); g.index.needsUpdate = true; g.setDrawRange(0, ile); }

/** Podział ściany na płaty: numer płata wierzchołka i najbliższe węzły płata po stronie ściany (−1 — już żadnego w zasięgu `OPARCIE`). */
function platy(z, strona, G, P0) {
  const n = G.pos.length / 3, D = G.dane, plaska = plaskaRana(z), plat = new Uint16Array(n);
  let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
  for (let i = 0; i < n; i++) { const u = D[i * 4], v = D[i * 4 + 1]; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; }
  const krok = Math.max(PLAT, Math.sqrt((u1 - u0) * (v1 - v0) / 900)), nu = Math.floor((u1 - u0) / krok) + 1, ile = nu * (Math.floor((v1 - v0) / krok) + 1);
  const S = new Float64Array(ile * 4), wezly = new Int32Array(ile * WEZLOW_PLATA).fill(-1), odl = new Float64Array(WEZLOW_PLATA), blisko = [];
  for (let i = 0; i < n; i++) {
    const q = plat[i] = Math.floor((D[i * 4 + 1] - v0) / krok) * nu + Math.floor((D[i * 4] - u0) / krok);
    S[q * 4] += G.pos[i * 3]; S[q * 4 + 1] += G.pos[i * 3 + 1]; S[q * 4 + 2] += G.pos[i * 3 + 2]; S[q * 4 + 3]++;
  }
  for (let k = 0; k * 3 < P0.length; k++) {
    const d = odRzazu(z, P0[k * 3], P0[k * 3 + 1], P0[k * 3 + 2]);
    if (plaska ? d * strona > 0 && Math.abs(d) < z.r + OPARCIE : d < z.r + OPARCIE) blisko.push(k);
  }
  for (let q = 0; q < ile; q++) {
    const w = S[q * 4 + 3];
    if (!w) continue;
    const x = S[q * 4] / w, y = S[q * 4 + 1] / w, h = S[q * 4 + 2] / w, od = q * WEZLOW_PLATA;
    odl.fill(OPARCIE * OPARCIE);
    for (let i = 0; i < blisko.length; i++) {
      const k = blisko[i], a = P0[k * 3] - x, b = P0[k * 3 + 1] - y, c = P0[k * 3 + 2] - h, d = a * a + b * b + c * c;
      let j = WEZLOW_PLATA - 1;
      if (d >= odl[j]) continue;
      for (; j > 0 && odl[j - 1] > d; j--) { odl[j] = odl[j - 1]; wezly[od + j] = wezly[od + j - 1]; }
      odl[j] = d; wezly[od + j] = k;
    }
  }
  return { plat, wezly, czescPlata: new Int16Array(ile).fill(-2) };
}

/** Rachunki rany na sucho przy ładowaniu: w walce pierwsze cięcie liczyłby powolny, nieskompilowany kod (kilkadziesiąt ms w jednej klatce). */
export function rozgrzejRany(ok) {
  const st = ok.stan, M = ok.d.M, A = ok.d.glb.trafienia?.aabb, T = new Float64Array(12);
  if (!A || !ok.d.mapa) return;
  for (let t = 0; t < 8; t++) {
    const z = { typ: t % 4 === 3 ? TYP_RZAZU.TUNEL : TYP_RZAZU.SZCZELINA, nr: t % 6, N: t % 2 ? [1, 0, 0] : [0, 1, 0], C: [6 * t - 20, 5 * t - 16, 0], S: [0, 0, 0.001], s0: 0, r: 14 };
    const G = siatkaRzazu(z, ok.d.mapa, ok.d.obrys, t & 1 ? 1 : -1);
    if (G) platy(z, t & 1 ? 1 : -1, G, st.P0);
    for (let o = 0; o < st.n; o++) { pudloRzazu(z, A, o * 6, _w); czescPlyty(M, o, ok.X, ok.czescWezla); }
    pozaCzesci(st.P0, ok.X, ok.czescWezla, 0, T); stronaCzesci(z, st.P0, ok.X, ok.czescWezla, 0);
  }
}

export class RanyCiecia {
  /** P — `PartiePlyt` okrętu, zasoby — `ZasobyPlyt` (pule, materiał ściany). */
  constructor(P, zasoby) {
    this.P = P; this.zasoby = zasoby;
    this.zapisy = []; this.sciany = []; this.czekaja = []; this.czesci = new Map();
    this.kopie = []; this.baza = -1; this.siatkaKopii = null; this.slady = null;
    this.podpis = NaN; this.odPrzydzialu = 0; this.belki = null; this.doPrzydzialu = 0; this.pelna = false;
  }

  /** Rekord migawki `ZD_RZAZU` od pozycji i. */
  rekord(ok, D, i) {
    const nr = D[i + 1], S = this.P.slady;
    if (D[i + 2] === TYP_RZAZU.KONIEC) {
      const z = this.zapisy[nr];
      if (z) { z.koniec = D[i + 13]; S.rzaz(z); this.podpis = NaN; if (z.typ === TYP_RZAZU.NADCIECIE) this.czekaja.push([z, 1], [z, -1]); }
      return;
    }
    const stary = this.zapisy[nr];
    if (stary && D[i + 2] === TYP_RZAZU.NADCIECIE) {                             // kolejny impuls: ta sama rana, dłuższa i znów gorąca
      stary.S = D.slice(i + 10, i + 13); stary.s0 = D[i + 13]; S.rzaz(stary);
      return;
    }
    const z = zRekordu(D, i), A = ok.d.glb.trafienia.aabb, M = ok.d.M, st = ok.stan;
    if (!S.rzaz(z)) return;
    this.zapisy[nr] = z;
    z.plyty = []; z.przeciete = new Uint8Array(st.n);
    const plaski = plaskaRana(z);
    for (let o = 0; o < st.n; o++) {
      if (st.stan[o] !== 0) continue;
      pudloRzazu(z, A, o * 6, _w);
      if (_w[0] > z.r + ZASIEG_ZARU || (plaski && _w[1] < -z.r - ZASIEG_ZARU) || czescPlyty(M, o, ok.X, ok.czescWezla) !== z.czesc) continue;
      z.plyty.push(o); S.cyfra(o, nr, 1);
      if (plaski && _w[0] < -z.r - 1.5 && _w[1] > z.r + 1.5) z.przeciete[o] = 1;
    }
    // ściana nadcięcia powstaje dopiero, gdy przejdzie ono przez cały przekrój: wcześniej zakryłaby cały środek okrętu
    if (z.typ === TYP_RZAZU.SZCZELINA) this.czekaja.push([z, 1], [z, -1]); else if (!plaski) this.czekaja.push([z, 1]);
    this._belki(ok, z);
  }

  /** Belki przecięte wiązką: końce giną w ścianie, więc ich kikuty się nie rysują (`belki3D.js`). */
  _belki(ok, z) {
    const sz = ok.sz, P0 = ok.stan.P0, B = this.belki && this.belki.length === sz.a.length ? this.belki : (this.belki = new Uint8Array(sz.a.length));
    for (let e = 0; e < B.length; e++) {
      const a = sz.a[e] * 3, b = sz.b[e] * 3, x = P0[a], y = P0[a + 1], w = P0[a + 2], da = odRzazu(z, x, y, w), db = odRzazu(z, P0[b], P0[b + 1], P0[b + 2]);
      if (plaskaRana(z)) { if (da * db <= 0 || Math.min(Math.abs(da), Math.abs(db)) < z.r) B[e] = 1; continue; }
      for (let t = 0; t <= 4; t++) if (odRzazu(z, x + (P0[b] - x) * t / 4, y + (P0[b + 1] - y) * t / 4, w + (P0[b + 2] - w) * t / 4) < z.r) { B[e] = 1; break; }
    }
  }

  /** Co klatkę, po pozach płyt. `ruch` — przyszły nowe położenia węzłów. Ciężka praca idzie po jednej czynności na klatkę. */
  klatka(ok, ruch) {
    if (!this.zapisy.length) return;
    this.odPrzydzialu++;
    if (this.czekaja.length) { this._zbuduj(ok, ...this.czekaja.shift()); ruch = true; } else if (this.baza < 0 && !this.pelna && this.zapisy.some((z) => z && plaskaRana(z))) this._miejsceKopii();
    else if (this.doPrzydzialu > 0) {
      this._przydziel(ok, this.sciany[--this.doPrzydzialu]); ruch = true;
    } else if ((ruch && this.odPrzydzialu >= CO_KLATEK) || this.podpis !== this.podpis) {
      const p = this._podpis(ok);
      if (p !== this.podpis) { this.podpis = p; this.odPrzydzialu = 0; this._strony(ok); this.doPrzydzialu = this.sciany.length; ruch = true; }
    }
    if (ruch) this._ustaw(ok);
  }

  /** Suma, która zmienia się z podziałem na części i z każdym zniszczonym węzłem. */
  _podpis(ok) {
    const C = ok.czescWezla, X = ok.X;
    let s = 0;
    for (let k = 0; k < C.length; k++) s += (k + 1) * (X[k * 3] === X[k * 3] ? C[k] + 1 : 0);
    return s;
  }

  _zbuduj(ok, z, strona) {
    const G = siatkaRzazu(z, ok.d.mapa, ok.d.obrys, strona);
    if (!G) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(G.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(G.nor, 3));
    g.setAttribute('rzaz', new THREE.BufferAttribute(G.dane, 4));
    const s = { z, strona, g, idx: G.idx, pos: G.pos, dane: G.dane, siatki: new Map(), lista: new Uint32Array(G.idx.length), ...platy(z, strona, G, ok.stan.P0) };
    this.sciany.push(s);
    this._przydziel(ok, s);
  }

  /** Płaty ściany do części ich najbliższego żywego węzła, trójkąty do siatek części. Na granicy części zostaje pęknięcie. */
  _przydziel(ok, s) {
    const X = ok.X, C = ok.czescWezla, K = s.wezly, P = s.czescPlata;
    let zmiana = s.siatki.size === 0;
    for (let q = 0; q < P.length; q++) {
      let c = -1;
      for (let i = q * WEZLOW_PLATA; i < (q + 1) * WEZLOW_PLATA && K[i] >= 0; i++) if (X[K[i] * 3] === X[K[i] * 3]) { c = C[K[i]]; break; }
      if (c !== P[q]) { P[q] = c; zmiana = true; }
    }
    if (!zmiana) return;
    const I = s.idx, L = s.lista, plat = s.plat;
    for (const m of s.siatki.values()) m.geometry.setDrawRange(0, 0);
    for (let c = 0; c < 256; c++) {
      if (!P.includes(c)) continue;
      let n = 0;
      for (let t = 0; t < I.length; t += 3) if (P[plat[I[t]]] === c && P[plat[I[t + 1]]] === c && P[plat[I[t + 2]]] === c) { L[n++] = I[t]; L[n++] = I[t + 1]; L[n++] = I[t + 2]; }
      if (!n) continue;
      let m = s.siatki.get(c);
      if (!m) {
        s.siatki.set(c, m = new THREE.Mesh(naWierzcholkach(s.g, I.length), this.zasoby.materialRzazu));
        m.name = 'ściana cięcia'; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = false; m.frustumCulled = false;
        this.P.grupa.add(m);
      }
      ustawIndeks(m.geometry, L, n);
    }
  }

  /** Po rozpadzie płyta w szczelinie zostaje po stronie swojej części, a jej drugi kawałek dostaje kopię. */
  _strony(ok) {
    const S = this.P.slady, st = ok.stan, M = ok.d.M, P0 = st.P0, X = ok.X, C = ok.czescWezla;
    this.kopie.length = 0;
    for (const z of this.zapisy) {
      if (!z || !plaskaRana(z) || z.koniec === Infinity) continue;
      const strony = new Map();
      for (const o of z.plyty) {
        if (st.stan[o] === 0) {
          const c = czescPlyty(M, o, X, C);
          if (c < 0) continue;
          let s = strony.get(c);
          if (s === undefined) strony.set(c, s = stronaCzesci(z, P0, X, C, c));
          if (s) S.cyfra(o, z.nr, s > 0 ? 2 : 3);
        }
        const cyfra = Math.floor(S.cyfry[o] / 4 ** z.nr) % 4;
        if (cyfra < 2 || !z.przeciete[o] || st.stan[o] === 2) continue;
        const c = this._czescObok(ok, z, o, cyfra === 2 ? -1 : 1);
        if (c >= 0) this.kopie.push({ o, czesc: c, cyfry: S.cyfry[o] + (cyfra === 2 ? 1 : -1) * 4 ** z.nr });
      }
    }
    this._siatkaKopii();
  }

  /** Część z węzłem najbliższym płycie o po stronie `strona` szczeliny; −1 — nic tam nie zostało. */
  _czescObok(ok, z, o, strona) {
    const P0 = ok.stan.P0, X = ok.X, C = ok.d.M.srodek, zasieg = OPARCIE + ok.d.M.rozmiar[o] / 2;
    let naj = zasieg * zasieg, c = -1;
    for (let k = 0; k * 3 < P0.length; k++) {
      if (!(X[k * 3] === X[k * 3])) continue;
      const a = P0[k * 3] - C[o * 3], b = P0[k * 3 + 1] - C[o * 3 + 1], e = P0[k * 3 + 2] - C[o * 3 + 2], d = a * a + b * b + e * e;
      if (d < naj && odRzazu(z, P0[k * 3], P0[k * 3 + 1], P0[k * 3 + 2]) * strona > 0) { naj = d; c = ok.czescWezla[k]; }
    }
    return c;
  }

  /** Zakres póz i materiał kopii: osobna klatka, zanim połówki się rozejdą. */
  _miejsceKopii() {
    const P = this.P, Z = this.zasoby, n = P.nOb, S = P.slady;
    this.baza = P.G.zlom ? Z.przydziel(n) : -1;
    if (this.baza < 0) { this.pelna = true; return; }
    const od = this.baza * NA_OBIEKT + n * NA_PLYTE * SLAD + S.ukladD.ran;
    // te same rany i dziury co oryginał, własny indeks cięć (druga strona szczeliny)
    this.slady = { indeks: od, get od() { return S.od; }, get aktywny() { return S.aktywny; }, belki: 0, ileBelek: 0, dziury: od, blokiD: S.blokiD, rzazyD: S.rzazyD };
    const mat = this.material = klonZHakami(Z.material);
    mat.uniforms = { ...P.u, bazaOb: { value: this.baza }, slady: { value: this.slady } };
    P.materialy.push(mat);                                                      // obrót mapy otoczenia i zwolnienie razem z resztą
    const s = this.siatkaKopii = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    s.name = 'płyty za szczeliną'; s.castShadow = s.receiveShadow = true; s.frustumCulled = false; s.visible = false;
    P.grupa.add(s);
  }

  _siatkaKopii() {
    const P = this.P, G = P.G, Z = this.zasoby, n = P.nOb, zlom = G.zlom?.pelny;
    if (this.siatkaKopii) this.siatkaKopii.visible = this.kopie.length > 0;
    if (!this.kopie.length || !zlom) return;
    if (this.baza < 0) this._miejsceKopii();
    if (this.baza < 0) { this.kopie.length = 0; return; }                       // pula pełna: brakuje tylko kawałków za szczeliną
    this.siatkaKopii.visible = true;
    const Pz = Z.atrPoz.array, L = Z.atrLot.array, W = P.slady.pula, n4 = POZA_FLOAT;
    Pz.fill(0, this.baza * n4, (this.baza + n) * n4);
    L.fill(0, this.baza * (Z.atrLot.array.length / Z.cap), (this.baza + n) * (Z.atrLot.array.length / Z.cap));
    zbierzZakresy(Z.atrPoz, this.baza * n4, n * n4);
    zbierzZakresy(Z.atrLot, this.baza * (L.length / Z.cap), n * (L.length / Z.cap));
    W.dane.fill(0, this.slady.indeks, this.slady.indeks + n);
    let ile = 0;
    for (const k of this.kopie) { ile += zlom.triStart[k.o + 1] - zlom.triStart[k.o]; W.dane[this.slady.indeks + k.o] = P.slady.blokP[k.o] + NA_CYFRY * k.cyfry; }
    W.zmiana(this.slady.indeks, n);
    const idx = new Uint32Array(ile), s = this.siatkaKopii, pula = G.pulaKopii ||= [];
    let j = 0;
    for (const k of this.kopie) for (let i = zlom.triStart[k.o]; i < zlom.triStart[k.o + 1]; i++) idx[j++] = zlom.tri[i];
    if (!s.geometry.index || s.geometry.index.count < ile || s.geometry.attributes.position !== G.geo.attributes.position) {
      if (s.geometry.index) pula.push(s.geometry);
      const wolna = pula.findIndex((g) => g.index.count >= ile && g.attributes.position === G.geo.attributes.position);
      s.geometry = wolna < 0 ? naWierzcholkach(G.geo, 2 * ile) : pula.splice(wolna, 1)[0];
    }
    ustawIndeks(s.geometry, idx, ile);
  }

  /** Położenia części (P0 → rama M) do macierzy ścian i póz kopii. */
  _ustaw(ok) {
    const T = this.czesci, poza = (c) => {
      let t = T.get(c);
      if (!t) T.set(c, t = { m: new Float64Array(12).fill(NaN), nr: -1 });
      if (t.nr !== this._nr) { t.nr = this._nr; pozaCzesci(ok.stan.P0, ok.X, ok.czescWezla, c, t.m); }
      return t.m;
    };
    this._nr = (this._nr || 0) + 1;
    for (const s of this.sciany) for (const [c, m] of s.siatki) {
      const t = poza(c);
      m.visible = t[0] === t[0] && m.geometry.drawRange.count > 0;
      if (!m.visible) continue;
      m.matrix.set(t[0], t[1], t[2], t[9], t[3], t[4], t[5], t[10], t[6], t[7], t[8], t[11], 0, 0, 0, 1);
      m.matrixWorldNeedsUpdate = true;
    }
    if (this.baza < 0 || !this.kopie.length) return;
    const A = this.zasoby.atrPoz;
    for (const k of this.kopie) {
      const t = poza(k.czesc), b = (this.baza + k.o) * POZA_FLOAT, a = A.array;
      if (!(t[0] === t[0])) continue;
      for (let r = 0; r < 3; r++) { a[b + r * 4] = t[r * 3]; a[b + r * 4 + 1] = t[r * 3 + 1]; a[b + r * 4 + 2] = t[r * 3 + 2]; a[b + r * 4 + 3] = t[9 + r]; }
      a[b + 15] = k.czesc ? 1 : 0;                                              // odcięta część nie ugina się z kadłubem
      zbierzZakresy(A, b, 16);
    }
  }

  /** Punkt na świeżo stopionej ścianie (świat fizyki) → out, albo false. Iskry i krople. */
  swiezyPunkt(ok, czas, los, out) {
    if (!this.sciany.length) return false;
    const s = this.sciany[Math.floor(los() * this.sciany.length)], v = Math.floor(los() * s.plat.length), wiek = czas - s.dane[v * 4 + 3], c = s.czescPlata[s.plat[v]];
    if (wiek < 0 || wiek > 1.6 || s.dane[v * 4 + 3] > s.z.koniec || c < 0) return false;
    const t = this.czesci.get(c)?.m, x = s.pos[v * 3], y = s.pos[v * 3 + 1], z = s.pos[v * 3 + 2];
    if (!t || !(t[0] === t[0])) return false;
    ok.model.zRamy(t[0] * x + t[1] * y + t[2] * z + t[9], t[3] * x + t[4] * y + t[5] * z + t[10], t[6] * x + t[7] * y + t[8] * z + t[11], out);
    return true;
  }

  /** Okręt naprawiony, wymieniony albo F9. */
  reset() {
    for (const s of this.sciany) { for (const m of s.siatki.values()) { m.removeFromParent(); m.geometry.dispose(); } s.g.dispose(); }
    this.sciany.length = this.zapisy.length = this.czekaja.length = this.kopie.length = 0;
    this.czesci.clear(); this.podpis = NaN; this.belki = null; this.doPrzydzialu = 0;
    if (this.siatkaKopii) this.siatkaKopii.visible = false;
  }

  zwolnij() {
    this.reset();
    if (this.baza < 0) return;
    if (this.siatkaKopii.geometry.index) this.P.G.pulaKopii.push(this.siatkaKopii.geometry);
    this.siatkaKopii.removeFromParent(); this.siatkaKopii = null;
    this.P.slady.pula.dane.fill(0, this.slady.indeks, this.slady.indeks + this.P.nOb); this.P.slady.pula.zmiana(this.slady.indeks, this.P.nOb);
    this.zasoby.zwolnij(this.baza, this.P.nOb); this.baza = -1;
  }
}
