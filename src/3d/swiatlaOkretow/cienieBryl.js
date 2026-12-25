// ============================================================
// ŚWIATŁA OKRĘTÓW — MAPY CIENIA. Okręt albo wrak w świetle lampy zasłania je naprawdę: na powierzchniach i w snopie.
//
// Jeden atlas (R16F, bez głębi) na wszystkie lampy: 4 kafle 512 i 16 kafli 256. Zapis `SKALA_MAPY` / odległość wzdłuż osi, mieszanie MAX
// daje najbliższą powierzchnię. Jeden `render()` na klatkę, jedna siatka na model okrętu, instancja = para (okręt, lampa).
//
// BRYŁA to uproszczony kadłub LOD 2 (2–13 tys. trójkątów) z pozami płyt z puli okrętów: urwana burta naprawdę przepuszcza światło.
// Nieruchome pudła (`wej.pudla`) idą tą samą drogą, bez puli póz. Płyty w locie, wieże i myśliwce cienia nie rzucają. Rysują się ściany ODWRÓCONE od lampy (nawinięcie LOD 2 jest zgodne z normalnymi
// na wszystkich modelach): sylwetka ta sama, a oświetlona burta nie dostaje plamek własnego cienia od niedokładności LOD.
//
// KAFLE: lampa bez żadnego okrętu w stożku nie zajmuje kafla. Pierwszeństwo: reflektor za myszą, reflektory gracza, potem okręt większy
// na ekranie. Kafel trzyma się numeru lampy (`ID`), a cały atlas rysuje się co klatkę, więc kafel nigdy nie jest czytany stary.
// ============================================================
import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, dot, float, instanceIndex, int, max, mix, positionGeometry, select, storage, uniform, varyingProperty, vec3, vec4 } from 'three/tsl';
import { LOT_FLOAT, POZA_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { OBJ_MAT } from '../okretySzkielet/partia.js';
import { resizeRenderTarget } from '../renderTargetResize.js';
import { renderCzyszczac } from '../czyszczenieWPassie.js';
import { ATLAS_H, ATLAS_W, SKALA_MAPY, zmienna } from './maski.js';
import { CIEN, KROK_REKORDU, MAX_REKORDOW, POLE, RODZAJ } from './styk.js';

export const DUZYCH = 4, MALYCH = 16, KAFLI = DUZYCH + MALYCH, MAX_PAR = 128;
const VEC4_PARY = 5;
/** Kafle: (x, y, bok) [teksele]. Lewa połowa atlasu: cztery duże, prawa: szesnaście małych. */
export const KAFLE = Int32Array.from([
  ...Array.from({ length: DUZYCH }, (_, i) => [(i & 1) * 512, (i >> 1) * 512, 512]),
  ...Array.from({ length: MALYCH }, (_, i) => [1024 + (i & 3) * 256, (i >> 2) * 256, 256])
].flat());
/** Powierzchnia w mapie leży głębiej o tyle: stały zapas i ułamek długości okrętu (LOD 2 różni się od kadłuba o parę metrów). */
const ODSUN = 2, ODSUN_NA_DL = 0.003;

export class CienieBryl {
  constructor(maski) {
    this.maski = maski;
    this.dane = new THREE.StorageBufferAttribute(new Float32Array(MAX_PAR * VEC4_PARY * 4), 4);
    this.dane.name = 'swiatlaOkretow: pary okręt i lampa';
    this.zakres = { start: 0, count: this.dane.array.length };
    this.dane.updateRanges.push(this.zakres);
    this.dane.clearUpdateRanges = () => {};
    this.wezel = storage(this.dane, 'vec4', MAX_PAR * VEC4_PARY).toReadOnly().setName('swiatlaOkretowRzucajacy');
    this.scena = new THREE.Scene();
    this.scena.name = 'światła okrętów: rzucający cień';
    this.kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);     // wierzchołek liczy rzut sam
    this.material = null;
    this.modele = [];                       // { klucz, G, siatka, n, od }
    this._poKluczu = new Map();
    /** Kafel rekordu (numer) albo −1, w tej klatce. */
    this.kafel = new Int16Array(MAX_REKORDOW).fill(-1);
    /** Odległość najbliższej bryły w stożku rekordu [j. wzdłuż osi]: od niej zaczyna się półcień. */
    this.zaslona = new Float64Array(MAX_REKORDOW);
    this._trzyma = new Float64Array(KAFLI).fill(-1);
    this._lampy = new Int16Array(MAX_REKORDOW);
    this._waga = new Float64Array(MAX_REKORDOW);
    this._pary = new Int32Array(MAX_PAR * 3);   // (model, okręt, rekord)
    this._bylo = false;
    this.nPar = 0; this.nKafli = 0;
  }

  /** `zasoby` — pule płyt okrętów (`ZasobyPlyt`). */
  przygotuj(zasoby) {
    if (this.material) return;
    const inst = this.wezel, poz = zasoby.wezelPoz, lot = zasoby.wezelLot;
    const od = uniform(0).onObjectUpdate(({ object }) => object?.userData?.od ?? 0);
    const vK = varyingProperty('vec3', 'vCienK'), vZ = varyingProperty('float', 'vCienZapas');
    const m = this.material = new THREE.NodeMaterial();
    m.name = 'światła okrętów: mapa cienia';
    m.vertexNode = Fn(() => {
      const i = zmienna(int, int(instanceIndex).add(int(od)).mul(VEC4_PARY)), d = zmienna(vec4, inst.element(i.add(3)));
      // pudło (baza −1) nie ma płyt: bierze współrzędne wprost
      const zPuli = zmienna(float, select(d.x.lessThan(-0.5), float(0), float(1)));
      const ob = zmienna(int, int(attribute('obj', 'float')).mod(OBJ_MAT).add(int(max(d.x, 0)))), o = zmienna(int, ob.mul(POZA_FLOAT / 4));
      const p = vec4(positionGeometry, 1).toVar();
      const q = zmienna(vec4, mix(p, vec4(dot(poz.element(o), p), dot(poz.element(o.add(1)), p), dot(poz.element(o.add(2)), p), 1), zPuli));
      const k = zmienna(vec3, vec3(dot(inst.element(i), q), dot(inst.element(i.add(1)), q), dot(inst.element(i.add(2)), q)));
      // płyta w locie albo rozbita: poza kadrem
      const jest = select(lot.element(ob.mul(LOT_FLOAT / 4).add(1)).w.mul(zPuli).greaterThan(0.5), float(0), float(1));
      vK.assign(k);
      vZ.assign(inst.element(i.add(4)).x);
      return vec4(k.x.mul(d.y).add(k.z.mul(d.z)), k.y.mul(d.y.mul(ATLAS_W / ATLAS_H)).add(k.z.mul(d.w)), k.z.mul(0.5), k.z).mul(jest).add(vec4(2, 2, 2, 1).mul(float(1).sub(jest)));
    })();
    m.fragmentNode = Fn(() => {
      const k = zmienna(vec3, vK);
      return vec4(select(max(abs(k.x), abs(k.y)).lessThan(k.z), float(SKALA_MAPY).div(max(k.z.add(vZ), 0.1)), float(0)), 0, 0, 1);
    })();
    m.blending = THREE.CustomBlending; m.blendEquation = THREE.MaxEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor;
    m.side = THREE.BackSide;
    m.depthTest = m.depthWrite = false; m.lights = false; m.fog = false;
    this.zasoby = zasoby;
    this._pudla = this._wpis('pudło', geometriaPudla());
  }

  /** Siatka modelu na geometrii jego LOD 2. null — model bez LOD 2 nie rzuca cienia. */
  _model(klucz) {
    let w = this._poKluczu.get(klucz);
    const g = this.zasoby.geometrie.get(klucz)?.lod?.[2] ?? null;
    if (w && w.G === g) return g ? w : null;
    if (!g) return null;
    return this._wpis(klucz, g, w);
  }
  _wpis(klucz, g, w = null) {
    const siatka = new THREE.Mesh(siatkaPar(g), this.material);
    siatka.name = `światła okrętów: cień ${klucz}`;
    siatka.frustumCulled = false; siatka.visible = false;
    siatka.userData.od = 0;
    this.scena.add(siatka);
    if (w) { this.scena.remove(w.siatka); w.siatka = siatka; w.G = g; } else { w = { klucz, G: g, siatka, n: 0, nr: this.modele.length }; this._poKluczu.set(klucz, w); this.modele.push(w); }
    return w;
  }

  /** Siatka do rozgrzewki: trójkąt o tym samym układzie atrybutów co LOD 2. */
  atrapa() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    g.setAttribute('obj', new THREE.BufferAttribute(new Float32Array(3), 1));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array([0, 1, 2]), 1));
    const s = new THREE.Mesh(siatkaPar(g), this.material);
    s.name = 'światła okrętów: cień (rozgrzewka)'; s.frustumCulled = false; s.userData.od = 0;
    s.geometry.instanceCount = 2;
    return s;
  }

  _zdejmij() {
    this.nPar = 0; this.nKafli = 0;
    for (let i = 0; i < this.modele.length; i++) { this.modele[i].n = 0; this.modele[i].siatka.visible = false; }
  }

  /** `pudla` — `wej.pudla` albo null. Kafle i pary (okręt, lampa) tej klatki. `poziom`: 0 — bez map, 1 — tylko gracz, 2 — wszyscy, 3 — duże kafle także dla najbliższych. */
  przydziel(rekordy, obrazy, gracz, poziom, pudla = null) {
    const D = rekordy.dane, n = rekordy.n, kafel = this.kafel;
    for (let i = 0; i < n; i++) kafel[i] = -1;
    this._zdejmij();
    if (!(poziom > 0) || !this.material) { this._trzyma.fill(-1); return; }
    // lampy, które chcą mapy, od najważniejszej; ta, która już ma kafel, ustępuje dopiero wyraźnie większej
    const L = this._lampy, W = this._waga;
    let ile = 0;
    for (let i = 0; i < n; i++) {
      const o = i * KROK_REKORDU;
      if (!(D[o + POLE.CIEN] > 0) || !(D[o + POLE.I] > 0 || D[o + POLE.J] > 0)) continue;
      const jego = gracz !== null && D[o + POLE.OKRET] >= 0 && obrazy[D[o + POLE.OKRET]] === gracz;
      if (poziom < 2 && !jego) continue;
      let w = D[o + POLE.PX] * (this._ma(D[o + POLE.ID]) >= 0 ? 1.12 : 1);
      if (D[o + POLE.RODZAJ] === RODZAJ.SZUKACZ) w += 2e9; else if (jego) w += 1e9;
      let at = ile++;
      while (at > 0 && W[at - 1] < w) { W[at] = W[at - 1]; L[at] = L[at - 1]; at--; }
      W[at] = w; L[at] = i;
    }
    // najpierw kto w czyim stożku, potem kafle: lampa z pustym stożkiem kafla nie potrzebuje
    let duzych = 0, malych = 0;
    for (let q = 0; q < ile; q++) {
      const r = L[q], o = r * KROK_REKORDU, przed = this.nPar;
      const duzy = D[o + POLE.CIEN] === CIEN.DUZY || poziom > 2;
      if (duzych >= DUZYCH && malych >= MALYCH) break;
      this._pary_lampy(D, o, r, obrazy, pudla);
      if (this.nPar === przed) continue;
      if (duzy && duzych < DUZYCH) { duzych++; kafel[r] = -2; } else if (malych < MALYCH) { malych++; kafel[r] = -3; } else this.nPar = przed;
    }
    this._rozdaj(D, ile);
    this._wpisz(D, obrazy, pudla);
  }

  _ma(id) { const T = this._trzyma; for (let k = 0; k < KAFLI; k++) if (T[k] === id) return k; return -1; }

  /** Kula okrętu przecina stożek i zasięg lampy → para. */
  _pary_lampy(D, o, r, obrazy, pudla) {
    const x = D[o + POLE.X], y = D[o + POLE.Y], z = D[o + POLE.Z], ax = D[o + POLE.AX], ay = D[o + POLE.AY], az = D[o + POLE.AZ], R = D[o + POLE.R];
    const t = Math.max(D[o + POLE.TB], D[o + POLE.TG]), c = 1 / Math.sqrt(1 + t * t), s = t * c, wlasny = D[o + POLE.OKRET], szukacz = D[o + POLE.RODZAJ] === RODZAJ.SZUKACZ;
    let naj = R;
    for (let i = 0; i < obrazy.length && this.nPar < MAX_PAR; i++) {
      const ob = obrazy[i];
      if (!ob || !ob.okret || (i === wlasny && !szukacz)) continue;
      const P = ob.partie;
      if (P.baza < 0 || P.grupa.visible === false) continue;
      const m = P.grupa.matrixWorld.elements, dx = m[12] - x, dy = m[13] - y, dz = m[14] - z, kula = P.promienKadluba || ob.d.promien || 0;
      const w = dx * ax + dy * ay + dz * az;
      if (w + kula < 0 || w - kula > R) continue;
      const bok = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - w * w));
      if (bok * c - w * s > kula) continue;
      const M = this._model(ob.d.klucz);
      if (!M) continue;
      const p = this.nPar++ * 3;
      this._pary[p] = M.nr; this._pary[p + 1] = i; this._pary[p + 2] = r;
      // własny kadłub zaczyna się tuż przed lampą
      naj = Math.min(naj, i === wlasny ? 0.3 * kula : Math.max(0.3 * w, w - 0.4 * kula));
    }
    for (let i = 0; pudla !== null && i < pudla.n && this.nPar < MAX_PAR; i++) {
      const B = pudla.dane, b = i * 12, dx = B[b] - x, dy = B[b + 1] - y, dz = B[b + 2] - z, w = dx * ax + dy * ay + dz * az;
      let k2 = 0; for (let k = 3; k < 12; k++) k2 += B[b + k] * B[b + k];
      const kula = Math.sqrt(k2);
      if (w + kula < 0 || w - kula > R || Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - w * w)) * c - w * s > kula) continue;
      const p = this.nPar++ * 3;
      this._pary[p] = this._pudla.nr; this._pary[p + 1] = -1 - i; this._pary[p + 2] = r;
      naj = Math.min(naj, Math.max(0.3 * w, w - 0.4 * kula));
    }
    this.zaslona[r] = Math.max(1, naj);
  }

  /** Lampa zostaje przy swoim kaflu; nowe biorą wolne. */
  _rozdaj(D, ile) {
    const L = this._lampy, K = this.kafel, T = this._trzyma, Z = this._zajete ??= new Uint8Array(KAFLI);
    Z.fill(0);
    this.nKafli = 0;
    for (let q = 0; q < ile; q++) {
      const r = L[q];
      if (K[r] > -2) continue;
      const k = this._ma(D[r * KROK_REKORDU + POLE.ID]);
      if (k >= 0 && !Z[k] && (k < DUZYCH) === (K[r] === -2)) { K[r] = k; Z[k] = 1; this.nKafli++; }
    }
    for (let q = 0; q < ile; q++) {
      const r = L[q];
      if (K[r] > -2) continue;
      const od = K[r] === -2 ? 0 : DUZYCH, po = K[r] === -2 ? DUZYCH : KAFLI;
      K[r] = -1;
      for (let k = od; k < po; k++) if (!Z[k]) { K[r] = k; Z[k] = 1; T[k] = D[r * KROK_REKORDU + POLE.ID]; this.nKafli++; break; }
    }
    for (let k = 0; k < KAFLI; k++) if (!Z[k]) T[k] = -1;
  }

  /** Pary do bufora, model po modelu: macierz lampy × macierz okrętu złożona w double, więc w shaderze są same małe liczby. */
  _wpisz(D, obrazy, pudla) {
    const Q = this._pary, A = this.dane.array, K = this.kafel, mp = this._mp ??= new Float64Array(16);
    let n = 0;
    for (let g = 0; g < this.modele.length; g++) {
      const M = this.modele[g], od = n;
      for (let q = 0; q < this.nPar; q++) {
        if (Q[q * 3] !== g) continue;
        const r = Q[q * 3 + 2], k = K[r];
        if (k < 0) continue;
        const o = r * KROK_REKORDU, i = Q[q * 3 + 1], ob = i < 0 ? null : obrazy[i], b = n++ * VEC4_PARY * 4;
        let m = mp, zapas = 0;
        if (ob) m = ob.partie.grupa.matrixWorld.elements;
        else { const B = pudla.dane, e = (-1 - i) * 12; zapas = Infinity; for (let w = 3; w < 12; w += 3) zapas = Math.min(zapas, Math.sqrt(B[e + w] * B[e + w] + B[e + w + 1] * B[e + w + 1] + B[e + w + 2] * B[e + w + 2])); for (let w = 0; w < 3; w++) { mp[w] = B[e + 3 + w]; mp[4 + w] = B[e + 6 + w]; mp[8 + w] = B[e + 9 + w]; mp[12 + w] = B[e + w]; } }
        const ax = D[o + POLE.AX], ay = D[o + POLE.AY], az = D[o + POLE.AZ], gx = D[o + POLE.GX], gy = D[o + POLE.GY], gz = D[o + POLE.GZ], tb = 1 / D[o + POLE.TB], tg = 1 / D[o + POLE.TG];
        const tx = m[12] - D[o + POLE.X], ty = m[13] - D[o + POLE.Y], tz = m[14] - D[o + POLE.Z];
        for (let w = 0; w < 3; w++) {
          const X = w === 0 ? (ay * gz - az * gy) * tb : w === 1 ? gx * tg : ax, Y = w === 0 ? (az * gx - ax * gz) * tb : w === 1 ? gy * tg : ay, Z = w === 0 ? (ax * gy - ay * gx) * tb : w === 1 ? gz * tg : az;
          A[b + w * 4] = X * m[0] + Y * m[1] + Z * m[2];
          A[b + w * 4 + 1] = X * m[4] + Y * m[5] + Z * m[6];
          A[b + w * 4 + 2] = X * m[8] + Y * m[9] + Z * m[10];
          A[b + w * 4 + 3] = X * tx + Y * ty + Z * tz;
        }
        const x = KAFLE[k * 3], y = KAFLE[k * 3 + 1], bok = KAFLE[k * 3 + 2];
        A[b + 12] = ob ? ob.partie.baza : -1; A[b + 13] = bok / ATLAS_W; A[b + 14] = (2 * x + bok) / ATLAS_W - 1; A[b + 15] = 1 - (2 * y + bok) / ATLAS_H;
        // pudło jest dokładne, więc cień zaczyna się tuż za nim: zapas porównania oddaje się z powrotem
        A[b + 16] = ob ? ODSUN + ODSUN_NA_DL * (ob.d.obrys.x1 - ob.d.obrys.x0) : -Math.min(6, 0.3 * zapas); A[b + 17] = A[b + 18] = A[b + 19] = 0;
      }
      M.n = n - od;
      M.siatka.userData.od = od;
      M.siatka.geometry.instanceCount = M.n;
      M.siatka.visible = M.n > 0;
    }
    this.nPar = n;
    if (n) { this.zakres.count = n * VEC4_PARY * 4; this.dane.needsUpdate = true; }
  }

  /** Jeden przebieg do atlasu; pełny rozmiar dostaje tuż przed pierwszym. */
  rysuj(renderer) {
    if (!this.nPar) return false;
    const cel = this.maski.atlas, przed = renderer.getRenderTarget(), alfa = renderer.getClearAlpha(), barwa = renderer.getClearColor(this._barwa ??= new THREE.Color());
    resizeRenderTarget(cel, ATLAS_W, ATLAS_H, renderer);
    try {
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(cel);
      renderCzyszczac(renderer, this.scena, this.kamera, true, false, false);
    } finally {
      renderer.setRenderTarget(przed);
      renderer.setClearColor(barwa, alfa);
    }
    return true;
  }

  zgas() { this._zdejmij(); this._trzyma.fill(-1); }
  pamiec() { return this.dane.array.byteLength; }
}

/** Sześcian −1…1 o układzie atrybutów LOD 2, ściany nawinięte na zewnątrz. */
function geometriaPudla() {
  const g = new THREE.BufferGeometry(), B = new THREE.BoxGeometry(2, 2, 2);
  g.setAttribute('position', B.getAttribute('position'));
  g.setAttribute('obj', new THREE.BufferAttribute(new Float32Array(B.getAttribute('position').count), 1));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(B.index.array), 1));
  return g;
}
/** Geometria par na atrybutach i indeksie LOD 2 (bez kopii). */
function siatkaPar(lod) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', lod.getAttribute('position'));
  g.setAttribute('obj', lod.getAttribute('obj'));
  g.setIndex(lod.index);
  g.instanceCount = 0;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  return g;
}
