// NOWA GRA (krok 1, 2026-12-13): obraz okrętów na szkielecie w Core3D — kopia `dema/statki-szkielet/obraz/belki3D.js` (demo zostaje
// bez zmian, ocenia w nim użytkownik). Zmiany względem dema opisane w `src/3d/okretySzkielet/obrazOkretow.js` i regule `gra-3d`.
// Demo „okręt na szkielecie z płytami” — BELKI FIZYKI JAKO BRYŁY (12-09, użytkownik: „szkielet jest czymś innym niż
// »prawdziwe« wnętrze — czemu te czarne wręgi nie mogą być naszym fizycznym środkiem?”).
//
// Każda belka grafu fizyki to prostopadłościan o przekroju z danych (`przekroj` = w·h → bok √przekroju; stężenia —
// cieńsze zastrzały), rozpięty w wierzchołku między WĘZŁAMI (rama M) — gnie się z węzłami. Zerwana belka = dwa kikuty
// przy swoich węzłach (35% długości spoczynkowej, najwyżej 35% bieżącej odległości końców). JEDNA partia na okręt:
// instancja na pół belki (pół od każdego końca — kikuty zerwanej belki to te same instancje), geometria i atrybuty
// stałe; pozycje węzłów w teksturze (RGBA32F, wysyłka tylko po ruchu węzłów), stan belek (cała / zerwana) w atrybucie
// instancji (wysyłka po zerwaniu). Barwa: ciemna stal wręg, oświetlenie z kierunku słońca sceny (Lambert + otoczenie).
// Części `czesc__kratownica` (konstrukcja pocięta w komórki) są ukryte (`StanPlyt.ukryj`) — konstrukcję rysuje fizyka.
// WIDOCZNOŚĆ (12-09, optymalizacja): instancje to tylko połówki WIDOCZNE (`widocznoscBelek.js` — z zewnątrz w stanie
// nietkniętym, odsłonięte, zerwane, z odjechanym węzłem); lista zwarta, dopisywana na końcu (wysyłka tylko dopisanego
// zakresu), `instanceCount` = liczba widocznych. Do czasu wyniku liczenia (worker) — wszystkie połówki, jak dawniej.
import * as THREE from 'three/webgpu';
import { widokWAtmosferze } from './atmosfera.js';
import { Fn, abs, attribute, cross, dot, float, int, ivec2, length, max, min, modelWorldMatrix, normalGeometry, normalize, positionGeometry, select, textureLoad, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import { K } from '../../okrety-szkielet/fizyka/szkielet.js';
import { WidocznoscBelek } from '../../okrety-szkielet/obraz/widocznoscBelek.js';
import { zUgieciem } from './drganiaTSL.js';
import { teksturaObiektu } from '../tsl/teksturaObiektu.js';
import { swiatloBelek } from './swiatloKadluba.js';
import { Core3D } from '../core3d.js';

const SZER = 256;                          // szerokość tekstury węzłów
export const STROJ_BELEK_3D = Object.freeze({ grubosc: 1, gruboscStezen: 0.7, kikut: 0.35 });
/** Barwy (liniowe) klas: główna, drugorzędna, trzeciorzędna, łącznik, stężenie — ciemna stal wręg. */
const BARWA_KLASY = [[0.075, 0.08, 0.09], [0.065, 0.07, 0.08], [0.06, 0.062, 0.07], [0.07, 0.075, 0.08], [0.05, 0.055, 0.065]];

let _zast = null;
const ZASTEPCZA = () => (_zast ||= teksturaWezlow(1));

export function teksturaWezlow(n) {
  const H = Math.max(1, Math.ceil(n / SZER));
  const t = new THREE.DataTexture(new Float32Array(SZER * H * 4), SZER, H, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = THREE.NearestFilter; t.magFilter = THREE.NearestFilter; t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/**
 * Materiał partii belek. GRA (krok 3): graf RAZ — `tex` null → tekstura węzłów per obiekt (`teksturaObiektu`, klucz
 * `tekWezlow` w `material.uniforms` rysowanej partii), drgania z węzłów wspólnych (`uniformyDrganObiektu`); partia okrętu
 * dostaje kopię materiału (`clone()` — ten sam program) z własnymi wartościami. `tex` podana — dawny materiał na okręt.
 */
export function materialBelek(tex, kierunekSlonca = null, drg = null, { nowyWyglad = false, slady = null } = {}) {
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = 'statkiSzkielet/belki (bryły)';
  const A = attribute('iBelka', 'vec4');      // od, do, długość spoczynkowa, pół grubości
  const S = attribute('iStan', 'vec2');       // 0 cała, 1 zerwana (kikut), 2 przecięta wiązką (bez kikuta: koniec w ścianie), klasa
  const vN = varyingProperty('vec3', 'vBkN'), vK = varyingProperty('float', 'vBkK');
  const punkt = slady && varyingProperty('vec3', 'vBkP');
  const ia = int(A.x), ib = int(A.y);
  const ladunek = (i) => (tex ? textureLoad(tex, ivec2(i.mod(SZER), i.div(SZER)))
    : teksturaObiektu('tekWezlow', ZASTEPCZA(), ivec2(i.mod(SZER), i.div(SZER))).setSampler(false));
  const la = ladunek(ia);
  const lb = ladunek(ib);
  m.positionNode = Fn(() => {
    const pa = la.toVar(), pb = lb.toVar();
    const d = pb.xyz.sub(pa.xyz).toVar();
    const len = length(d).toVar();
    const ax = d.div(max(len, 1e-4)).toVar();
    const up = select(abs(ax.z).lessThan(0.95), vec3(0.0, 0.0, 1.0), vec3(0.0, 1.0, 0.0));
    const s1 = normalize(cross(ax, up)).toVar();
    const s2 = cross(ax, s1).toVar();
    // cała belka: połowa od tego końca do środka; zerwana: kikut
    const L = select(S.x.greaterThan(1.5), float(0.0), select(S.x.greaterThan(0.5), min(A.z.mul(STROJ_BELEK_3D.kikut), len.mul(STROJ_BELEK_3D.kikut)), len.mul(0.5))).toVar();
    const g = positionGeometry, n = normalGeometry, w = A.w.mul(2.0);
    const p = pa.xyz.add(ax.mul(g.x.mul(L))).add(s1.mul(g.y.mul(w))).add(s2.mul(g.z.mul(w))).toVar();
    vN.assign(ax.mul(n.x).add(s1.mul(n.y)).add(s2.mul(n.z)));
    vK.assign(S.y);
    if (punkt) punkt.assign(p);
    // węzeł zniszczony (w = 0) — pół belki zwinięte do punktu (trójkąty zdegenerowane)
    const wynik = select(pa.w.mul(pb.w).greaterThan(0.5), p, pa.xyz);
    // w = 2 — węzeł odciętej części: bez ugięcia sprężystości kadłuba (ugięcie tylko ciała głównego)
    return drg ? zUgieciem(wynik, drg, select(pa.w.greaterThan(1.5), float(0.0), float(1.0))) : wynik;     // sprężystość: ugięcie kadłuba z postaci drgań (rama M)
  })();
  // kierunek DO słońca sceny (Vector3 sceny — wspólny obiekt: zmiana słońca działa bez przebudowy)
  const uSlonce = uniform(kierunekSlonca && kierunekSlonca.isVector3 ? kierunekSlonca : new THREE.Vector3(0.4, -0.3, 0.86).normalize());
  m.colorNode = Fn(() => {
    const nw = normalize(modelWorldMatrix.mul(vec4(vN, 0.0)).xyz);
    const lam = max(dot(nw, uSlonce), 0.0);
    const k = vK.toVar();
    const c0 = vec3(...BARWA_KLASY[0]), c1 = vec3(...BARWA_KLASY[1]), c2 = vec3(...BARWA_KLASY[2]), c3 = vec3(...BARWA_KLASY[3]), c4 = vec3(...BARWA_KLASY[4]);
    const base = select(k.lessThan(0.5), c0, select(k.lessThan(1.5), c1, select(k.lessThan(2.5), c2, select(k.lessThan(3.5), c3, c4))));
    // ciemne jak wręgi modelu (Lambert + otoczenie); GRA: Słońce × cień planet i ringu, reszta ze źródeł (walka, ring, planeta) — `swiatloKadluba.js`
    if (!nowyWyglad) return vec4(base.mul(lam.mul(1.5).add(0.35)), 1.0);
    const sw = swiatloBelek(nw, Core3D.fx?.grid ?? null);
    const kolor = base.mul(vec3(lam.mul(1.5)).mul(sw.slonce).add(sw.otoczenie));
    return vec4(slady ? slady.naBelce(kolor, punkt) : kolor, 1.0);
  })();
  m.side = THREE.FrontSide;
  if (tex) m._wezly = [la, lb];   // węzły tekstury (dawny materiał na okręt: podmiana wartości — ten sam graf)
  return widokWAtmosferze(m);
}

/** Partia belek jednego okrętu (dla jednego szkieletu `sz`). drg — wartości drgań okrętu (graf wspólny: kopia materiału). */
export class BelkiBryly {
  constructor(sz, material, drg = null) {
    this.sz = sz;
    const m = sz.a.length, n = sz.n;
    this.tex = teksturaWezlow(n);
    // graf wspólny (materiał bez własnej tekstury): lekka kopia z wartościami tej partii
    if (!material._wezly) {
      material = material.clone();
      material.uniforms = { tekWezlow: { value: this.tex }, drgQ: drg?.q, drgOs: drg?.os, drgR: drg?.r };
    }
    const box = new THREE.BoxGeometry(1, 1, 1);
    box.translate(0.5, 0, 0);
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(box.index);
    g.setAttribute('position', box.getAttribute('position'));
    g.setAttribute('normal', box.getAttribute('normal'));
    // pełne dane połówek (indeks połówki p = 2e + koniec) i lista zwarta do rysunku
    const B = this._B = new Float32Array(2 * m * 4), St = this._St = new Float32Array(2 * m * 2);
    this.zapasPrzekroju = 0;
    for (let e = 0; e < m; e++) {
      const a = sz.a[e], b = sz.b[e];
      const L = Math.hypot(sz.pos[b * 3] - sz.pos[a * 3], sz.pos[b * 3 + 1] - sz.pos[a * 3 + 1], sz.pos[b * 3 + 2] - sz.pos[a * 3 + 2]);
      const st = sz.klasa[e] === K.stezenie;
      const pol = 0.5 * Math.sqrt(sz.przekroj[e]) * (st ? STROJ_BELEK_3D.gruboscStezen : STROJ_BELEK_3D.grubosc);
      this.zapasPrzekroju = Math.max(this.zapasPrzekroju, pol * Math.SQRT2);
      B.set([a, b, L, pol], e * 8); B.set([b, a, L, pol], e * 8 + 4);
      St[e * 4 + 1] = sz.klasa[e]; St[e * 4 + 3] = sz.klasa[e];
    }
    this.atrBelka = new THREE.InstancedBufferAttribute(Float32Array.from(B), 4);
    this.atrStan = new THREE.InstancedBufferAttribute(Float32Array.from(St), 2);
    this.kol = new Int32Array(2 * m);              // połówka → miejsce w liście zwartej (−1 — nie rysowana)
    // niewidoczne stężenia obiektów (rzadki szkielet, `sz.niewid`) nigdy nie trafiają na listę
    this.niewid = sz.niewid || null;
    this.schowane = null;                           // `ustawSchowane`
    let nk = 0;
    for (let p = 0; p < 2 * m; p++) {
      if (this.niewid && this.niewid[p >> 1]) { this.kol[p] = -1; continue; }
      if (nk !== p) { for (let q = 0; q < 4; q++) this.atrBelka.array[nk * 4 + q] = B[p * 4 + q]; this.atrStan.array[nk * 2] = St[p * 2]; this.atrStan.array[nk * 2 + 1] = St[p * 2 + 1]; }
      this.kol[p] = nk++;
    }
    this.nKol = nk;                                 // do wyniku widoczności: wszystkie widoczne z natury (kolejność połówek)
    this.wid = null;                                // `WidocznoscBelek` po wyniku
    this.licz = { dopisane: 0, wysylkiListy: 0 };
    this.daneWid = null; this._odWolnego = 0;
    g.setAttribute('iBelka', this.atrBelka);
    g.setAttribute('iStan', this.atrStan);
    g.instanceCount = nk;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    this.geo = g;
    this.siatka = new THREE.Mesh(g, material);
    this.siatka.name = 'belki (bryły)';
    this.siatka.matrixAutoUpdate = false;
    this.material = material;
    this._zerw = new Uint8Array(m);
    this.trojkaty = nk * 12;
  }
  /** Pozycje węzłów (rama M, NaN — zniszczony) → tekstura; czesc[k] = 1 — węzeł odciętej części (w = 2). */
  ustawWezly(X, czesc = null) {
    const d = this.tex.image.data, n = this.sz.n;
    let r2 = 0;
    for (let k = 0; k < n; k++) {
      const x = X[k * 3];
      if (x === x) {
        const y = X[k * 3 + 1], z = X[k * 3 + 2];
        r2 = Math.max(r2, x * x + y * y + z * z);
        d[k * 4] = x; d[k * 4 + 1] = y; d[k * 4 + 2] = z; d[k * 4 + 3] = czesc && czesc[k] ? 2 : 1;
      }
      else d[k * 4 + 3] = 0;
    }
    this.promien = Math.sqrt(r2) + this.zapasPrzekroju;
    this.geo.boundingSphere.radius = this.promien;
    this.tex.needsUpdate = true;
  }
  /**
   * Wynik liczenia widoczności (`WidocznoscBelek`): lista zwarta = połówki widoczne (w kolejności połówek), dalej tylko
   * dopisywanie. Wołane raz, gdy worker odda wynik.
   */
  ustawWidocznosc(wid) { this.wid = wid; this._ulozListe(wid.wid); wid.nowe.length = 0; }
  /**
   * Połówki, których obraz nie rysuje, choć widać do nich wolną drogę: belki w miejscu dawnego silnika, zasłaniane dotąd przez jego
   * wnętrze (`gondola/silnikiGry.js`). `maska` — Uint8Array na połówki albo null. Lista układa się od nowa.
   */
  ustawSchowane(maska) {
    if (this.schowane === maska) return;
    this.schowane = maska;
    if (this.daneWid) this.resetWidocznosci(); else this._ulozListe(null);
  }
  _pomin(p) { return !!((this.niewid && this.niewid[p >> 1]) || (this.schowane && this.schowane[p])); }
  _ulozListe(widoczne) {
    const m2 = this.kol.length, B = this._B, St = this._St, cb = this.atrBelka.array, cs = this.atrStan.array;
    this.kol.fill(-1);
    let n = 0;
    for (let p = 0; p < m2; p++) {
      if ((widoczne && !widoczne[p]) || this._pomin(p)) continue;
      this.kol[p] = n;
      for (let q = 0; q < 4; q++) cb[n * 4 + q] = B[p * 4 + q];
      cs[n * 2] = St[p * 2]; cs[n * 2 + 1] = St[p * 2 + 1];
      n++;
    }
    this.nKol = n;
    this.geo.instanceCount = n;
    this.trojkaty = n * 12;
    for (const a of [this.atrBelka, this.atrStan]) { a.clearUpdateRanges(); a.needsUpdate = true; }
  }
  /** Wynik liczenia (worker) — zapamiętany; stan biegu od nowa (reset sceny: nic nie odsłonięte). */
  ustawDaneWidocznosci(dane) { this.daneWid = dane; this.resetWidocznosci(); }
  resetWidocznosci() { if (!this.daneWid) return; this._odWolnego = 0; this.ustawWidocznosc(new WidocznoscBelek(this.sz, this.daneWid)); }
  /** Połówki, które właśnie stały się widoczne (`wid.nowe`) → koniec listy zwartej; wysyłka dopisanego zakresu. */
  _dopisz() {
    const wid = this.wid;
    if (!wid || !wid.nowe.length) return;
    const B = this._B, St = this._St, cb = this.atrBelka.array, cs = this.atrStan.array, lo = this.nKol;
    for (const p of wid.nowe) {
      if (this.kol[p] >= 0 || this._pomin(p)) continue;
      const n = this.nKol++;
      this.kol[p] = n;
      for (let q = 0; q < 4; q++) cb[n * 4 + q] = B[p * 4 + q];
      cs[n * 2] = St[p * 2]; cs[n * 2 + 1] = St[p * 2 + 1];
    }
    wid.nowe.length = 0;
    if (this.nKol === lo) return;
    this.licz.dopisane += this.nKol - lo; this.licz.wysylkiListy++;
    this.geo.instanceCount = this.nKol; this.trojkaty = this.nKol * 12;
    this.atrBelka.addUpdateRange(lo * 4, (this.nKol - lo) * 4); this.atrBelka.needsUpdate = true;
    this._zakresStanu(lo, this.nKol);
  }
  // zakresy dopisywane do wysyłki (three wysyła je przy rysunku i czyści listę)
  _zakresStanu(lo, hi) { this.atrStan.addUpdateRange(lo * 2, (hi - lo) * 2); this.atrStan.needsUpdate = true; }
  /**
   * Stan belek (1 — zerwana) → atrybut instancji (wysyłka tylko przy zmianie). Z widocznością: najpierw przegląd
   * widoczności (zerwane, odsłonięte, odjechane węzły — `aktualizujWidocznosc`), potem stan zwartych połówek.
   */
  ustawStan(zerw, rzaz = null) {
    const St = this._St, cs = this.atrStan.array, Z = this._zerw, kol = this.kol;
    let lo = Infinity, hi = -1;
    for (let e = 0; e < Z.length; e++) {
      const z = zerw[e] ? (rzaz && rzaz[e] ? 2 : 1) : 0;
      if (z === Z[e]) continue;
      Z[e] = z; St[e * 4] = z; St[e * 4 + 2] = z;
      for (let h = 0; h < 2; h++) {
        const k = kol[e * 2 + h];
        if (k < 0) continue;
        cs[k * 2] = z;
        if (k < lo) lo = k; if (k + 1 > hi) hi = k + 1;
      }
    }
    if (hi >= 0) this._zakresStanu(lo, hi);
  }
  /** Przegląd widoczności po ruchu (strona, gdy `brylyBrudne`): dopisuje połówki, które właśnie odsłonił zgniot. */
  aktualizujWidocznosc(ok) {
    if (!this.wid) return;
    const st = ok.stan;
    this.wid.aktualizuj(ok.zerw, ok.X, ok.model.P0, st.wolne, this._odWolnego || 0);
    this._odWolnego = st.wolne.length;
    this._dopisz();
  }
  /** Ta partia rysuje się teraz: tekstura węzłów w materiale okrętu. */
  podepnijTeksture() { if (this.material._wezly) for (const t of this.material._wezly) t.value = this.tex; }
  /** Okręt usunięty: tekstura i geometria partii (materiał — kopia). */
  zwolnij() { this.siatka.removeFromParent(); this.tex.dispose(); this.geo.dispose(); if (!this.material._wezly) this.material.dispose(); }
}
