// DANE POLA OŚRODKA NA KARCIE — jedna tekstura rgba16float: odkształcenie gruntu [m], świeżo odsłonięta ziemia, wychylenie wody [m],
// piana. Rdzeń przysyła zmienione prostokąty (kontrakt: `.tmp/grunt/KONTRAKT.md`), tutaj trafiają do tablic i raz na klatkę
// idzie na kartę sam prostokąt: pełna wysyłka to 2,7 MB, a wykop w czasie zderzenia zmienia zwykle kilka procent pola.
// Pomniejszenia (średnie 2 × 2) liczy CPU w tym samym prostokącie: z daleka siatka terenu jest rzadsza od próbek i bez nich
// krater pływałby razem z ruchem kamery, a marsz cienia ku Słońcu brałby co krok ostre próbki.
//
// PŁYNNOŚĆ: pakiety przychodzą 30–60 razy na sekundę, a ekran odświeża się nawet 240 razy. Druga, mała tekstura trzyma stan sprzed
// ostatniego pakietu (odkształcenie i wychylenie wody), a shader przechodzi między nimi, więc fale nie idą skokami.
import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RGFormat } from 'three/webgpu';

export const N = 512, POZIOMY = 5;
/** Kwant wysokości w pakiecie [m]. */
export const KWANT = 0.05;

let polowki = null;
/** Liczby połówkowe dla wartości pakietu: Int16 × 0,05 m i Uint8 / 255. */
function tablicePolowek() {
  if (polowki) return polowki;
  const metry = new Uint16Array(65536), udzial = new Uint16Array(256);
  for (let i = 0; i < 65536; i++) metry[i] = DataUtils.toHalfFloat((i - 32768) * KWANT);
  for (let i = 0; i < 256; i++) udzial[i] = DataUtils.toHalfFloat(i / 255);
  return polowki = { metry, udzial };
}
const pusty = () => ({ i0: N, j0: N, i1: 0, j1: 0 });
const zeruj = r => { r.i0 = r.j0 = N; r.i1 = r.j1 = 0; };
const jest = r => r.i1 > r.i0 && r.j1 > r.j0;
function dolacz(r, i0, j0, i1, j1) {
  if (i0 < r.i0) r.i0 = i0; if (j0 < r.j0) r.j0 = j0; if (i1 > r.i1) r.i1 = i1; if (j1 > r.j1) r.j1 = j1;
}

// Trzy pętle po prostokącie. Tablice idą argumentami, a dwie połówki jednym zapisem — przy falach 400 × 400 próbek to różnica
// między jedną a czterema milisekundami klatki.
function usrednij(g, gu, p, pu, n, i0, j0, i1, j1) {
  const m = 2 * n;
  for (let j = j0; j < j1; j++) for (let i = i0, o = j * n + i0, k = 2 * j * m + 2 * i0; i < i1; i++, o++, k += 2) {
    p[o] = (g[k] + g[k + 1] + g[k + m] + g[k + m + 1]) >> 2;
    pu[o] = (gu[k] + gu[k + 1] + gu[k + m] + gu[k + m + 1] + 2) >> 2;
  }
}
function pakuj4(P, metry, udzial, a, au, b, bu, n, i0, j0, i1, j1) {
  for (let j = j0, q = 0; j < j1; j++) for (let o = j * n + i0, k = j * n + i1; o < k; o++, q += 2) {
    P[q] = metry[a[o] + 32768] | udzial[au[o]] << 16; P[q + 1] = metry[b[o] + 32768] | udzial[bu[o]] << 16;
  }
}
function pakuj2(P, metry, a, b, i0, j0, i1, j1) {
  for (let j = j0, q = 0; j < j1; j++) for (let o = j * N + i0, k = j * N + i1; o < k; o++, q++) P[q] = metry[a[o] + 32768] | metry[b[o] + 32768] << 16;
}
/** Wiersz: `dawne` ← to, co na karcie, `karta` ← `teraz`; granice zmienionych próbek w `_w`. */
const _w = { l: -1, q: 0 };
function przesunWiersz(dawne, karta, teraz, od, doo, skok) {
  let l = -1, q = 0;
  for (let o = od; o < doo; o++) {
    const x = karta[o], y = teraz[o];
    if (x === y) { dawne[o] = x; continue; }
    dawne[o] = skok ? y : x; karta[o] = y;
    if (l < 0) l = o; q = o;
  }
  _w.l = l; _w.q = q;
}
/** Wiersz pakietu do tablic; w `_z` granice zmienionych i niezerowych próbek (względem początku wiersza). */
const _z = { zl: -1, zq: 0, l: -1, q: 0 };
function wpiszWiersz(A, B, a, b, k, o, w) {
  let l = -1, q = 0, zl = -1, zq = 0;
  for (let i = 0; i < w; i++, k++, o++) {
    const x = a[k], y = b[k];
    if (A[o] !== x || B[o] !== y) { A[o] = x; B[o] = y; if (zl < 0) zl = i; zq = i; }
    if ((x | y) !== 0) { if (l < 0) l = i; q = i; }
  }
  _z.l = l; _z.q = q; _z.zl = zl; _z.zq = zq;
}

export class DanePola {
  constructor(renderer = null) {
    this.renderer = renderer;
    this.poziomy = [];
    for (let l = 0, n = N; l < POZIOMY; l++, n >>= 1) this.poziomy.push({ n, dz: new Int16Array(n * n), slad: new Uint8Array(n * n), eta: new Int16Array(n * n), piana: new Uint8Array(n * n) });
    this._paczka = new Uint16Array(4 * N * N);           // prostokąt do wysyłki, bez odstępów
    this._paczka32 = new Uint32Array(this._paczka.buffer);
    /** Prostokąty [i0, i1) × [j0, j1): próbki z odkształconym gruntem, z ruszoną wodą i do wysłania. */
    this.ziemia = pusty(); this.woda = pusty(); this._brudne = pusty(); this._niezero = pusty();
    const t = this.tekstura = new DataTexture(this._paczka, N, N, RGBAFormat, HalfFloatType);
    t.name = 'Ośrodek — pole';
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = false;
    // Zera na start. Potem tekstury dotyka już tylko `wyslij`, wersja three się nie zmienia.
    t.mipmaps = this.poziomy.map(({ n }) => ({ width: n, height: n, data: this._paczka.subarray(0, 4 * n * n) }));
    t.needsUpdate = true;
    // Stan sprzed ostatniej zmiany: [grunt, woda], osobno, bo pakiety wody chodzą swoim rytmem.
    this.dawne = [new Int16Array(N * N), new Int16Array(N * N)]; this._naKarcie = [new Int16Array(N * N), new Int16Array(N * N)];
    this._skok = false;                                  // po wyczyszczeniu nie ma od czego przechodzić
    this._byly = [pusty(), pusty()]; this._sa = [pusty(), pusty()];
    const s = this.dawna = new DataTexture(new Uint16Array(2 * N * N), N, N, RGFormat, HalfFloatType);
    s.name = 'Ośrodek — pole sprzed pakietu';
    s.wrapS = s.wrapT = ClampToEdgeWrapping;
    s.magFilter = s.minFilter = LinearFilter; s.generateMipmaps = false;
    s.needsUpdate = true;
    /** Chwila ostatniej zmiany i odstęp zmian [s] — grunt, woda. */
    this.kiedy = [-1, -1]; this.odstep = [1 / 60, 1 / 30];
    this.stat = { wysylki: 0, teksele: 0, ms: 0 };
    this._zmierzone = -1; this._rozpietosc = 0;
    renderer?.initTexture?.(t); renderer?.initTexture?.(s);
  }

  /** Która część drogi między stanem sprzed pakietu a bieżącym minęła w chwili `czas` (0…1). */
  droga(co, czas) { const t = this.kiedy[co]; return t < 0 ? 1 : Math.min(1, Math.max(0, (czas - t) / this.odstep[co])); }

  /** Różnica wysokości najwyższego wału i dna [m], z pomniejszenia pola: jak daleko sięga cień. */
  rozpietosc() {
    if (this._zmierzone !== this.stat.wysylki) {
      this._zmierzone = this.stat.wysylki;
      const { dz } = this.poziomy[2];
      let a = 0, b = 0;
      for (let k = 0; k < dz.length; k++) { const x = dz[k]; if (x < a) a = x; if (x > b) b = x; }
      this._rozpietosc = 1.25 * (b - a) * KWANT;
    }
    return this._rozpietosc;
  }

  /** Zerowe pole (nowe zakotwiczenie, reset). */
  czysc() {
    const p = this.poziomy[0], u = pusty();
    for (const r of [this.ziemia, this.woda]) if (jest(r)) dolacz(u, r.i0, r.j0, r.i1, r.j1);
    if (jest(u)) {
      for (let j = u.j0; j < u.j1; j++) { const a = j * N + u.i0, b = j * N + u.i1; p.dz.fill(0, a, b); p.slad.fill(0, a, b); p.eta.fill(0, a, b); p.piana.fill(0, a, b); }
      dolacz(this._brudne, u.i0, u.j0, u.i1, u.j1);
      for (const r of this._sa) dolacz(r, u.i0, u.j0, u.i1, u.j1);
    }
    zeruj(this.ziemia); zeruj(this.woda);
    this.kiedy[0] = this.kiedy[1] = -1; this._skok = true;
  }

  /** Prostokąt pakietu (`grunt` albo `woda`) do tablic. */
  wpisz(r, zWody) {
    const p = this.poziomy[0], A = zWody ? p.eta : p.dz, B = zWody ? p.piana : p.slad, a = zWody ? r.eta : r.dz, b = zWody ? r.piana : r.slad;
    const { i0, j0, w, h } = r, z = this._niezero;
    if (!(w > 0 && h > 0) || i0 < 0 || j0 < 0 || i0 + w > N || j0 + h > N) return;
    zeruj(z);
    for (let j = 0; j < h; j++) {
      // Rdzeń podaje prostokąt z zapasem; na kartę idzie tylko to, co się naprawdę zmieniło.
      wpiszWiersz(A, B, a, b, j * w, (j0 + j) * N + i0, w);
      const { l, q, zl, zq } = _z;
      if (l >= 0) dolacz(z, i0 + l, j0 + j, i0 + q + 1, j0 + j + 1);
      if (zl >= 0) { dolacz(this._brudne, i0 + zl, j0 + j, i0 + zq + 1, j0 + j + 1); dolacz(this._sa[zWody ? 1 : 0], i0 + zl, j0 + j, i0 + zq + 1, j0 + j + 1); }
    }
    const cel = zWody ? this.woda : this.ziemia;
    // Prostokąt, który obejmuje całą dotychczasową okolicę, może ją zmniejszyć (woda się uspokaja).
    if (i0 <= cel.i0 && j0 <= cel.j0 && i0 + w >= cel.i1 && j0 + h >= cel.j1) zeruj(cel);
    if (jest(z)) dolacz(cel, z.i0, z.j0, z.i1, z.j1);
  }

  /** Stan sprzed tej zmiany do drugiej tekstury. Po niej `dawne` = to, co było na karcie. */
  _wyslijDawne(gpu, queue, czas) {
    const { metry } = tablicePolowek(), P = this._paczka, u = this._niezero, [a, b] = this.dawne, skok = this._skok;
    this._skok = false;
    zeruj(u);
    for (let c = 0; c < 2; c++) {
      const sa = this._sa[c], byly = this._byly[c];
      if (!jest(sa)) continue;
      if (jest(byly)) dolacz(sa, byly.i0, byly.j0, byly.i1, byly.j1);
      const dawne = this.dawne[c], z = this._naKarcie[c], teraz = c ? this.poziomy[0].eta : this.poziomy[0].dz;
      zeruj(byly);
      for (let j = sa.j0; j < sa.j1; j++) {
        przesunWiersz(dawne, z, teraz, j * N + sa.i0, j * N + sa.i1, skok);
        if (_w.l >= 0) dolacz(byly, _w.l - j * N, j, _w.q - j * N + 1, j + 1);
      }
      dolacz(u, sa.i0, sa.j0, sa.i1, sa.j1);
      zeruj(sa);
      const dt = czas - this.kiedy[c];
      if (this.kiedy[c] >= 0 && dt > 0.004 && dt < 0.15) this.odstep[c] += (dt - this.odstep[c]) * 0.25;
      this.kiedy[c] = skok ? -1 : czas;
    }
    if (!jest(u)) return;
    const w = u.i1 - u.i0, h = u.j1 - u.j0;
    pakuj2(this._paczka32, metry, a, b, u.i0, u.j0, u.i1, u.j1);
    queue.writeTexture({ texture: gpu, mipLevel: 0, origin: { x: u.i0, y: u.j0, z: 0 } }, P, { offset: 0, bytesPerRow: 4 * w, rowsPerImage: h }, { width: w, height: h, depthOrArrayLayers: 1 });
  }

  /** Zmieniony prostokąt i jego pomniejszenia na kartę; raz na klatkę. `czas` — zegar obrazu [s]. */
  wyslij(czas = 0) {
    const b = this._brudne;
    if (!jest(b)) return false;
    const renderer = this.renderer, backend = renderer?.backend, queue = backend?.device?.queue, gpu = queue && backend.get(this.tekstura)?.texture, dawna = gpu && backend.get(this.dawna)?.texture;
    if (!gpu || !dawna) return false;                               // tekstury jeszcze nie ma na karcie: prostokąt czeka
    const t0 = performance.now(), { metry, udzial } = tablicePolowek(), P = this._paczka;
    const zmiana0 = jest(this._sa[0]), zmiana1 = jest(this._sa[1]);
    this._wyslijDawne(dawna, queue, czas);
    let { i0, j0, i1, j1 } = b;
    this.stat.teksele = 0;
    for (let l = 0; l < POZIOMY; l++) {
      const p = this.poziomy[l], n = p.n;
      if (l) {
        i0 >>= 1; j0 >>= 1; i1 = (i1 + 1) >> 1; j1 = (j1 + 1) >> 1;
        const g = this.poziomy[l - 1];
        if (zmiana0) usrednij(g.dz, g.slad, p.dz, p.slad, n, i0, j0, i1, j1);
        if (zmiana1) usrednij(g.eta, g.piana, p.eta, p.piana, n, i0, j0, i1, j1);
      }
      const w = i1 - i0, h = j1 - j0;
      pakuj4(this._paczka32, metry, udzial, p.dz, p.slad, p.eta, p.piana, n, i0, j0, i1, j1);
      queue.writeTexture({ texture: gpu, mipLevel: l, origin: { x: i0, y: j0, z: 0 } }, P, { offset: 0, bytesPerRow: 8 * w, rowsPerImage: h }, { width: w, height: h, depthOrArrayLayers: 1 });
      this.stat.teksele += w * h;
    }
    zeruj(b);
    this.stat.wysylki++; this.stat.ms = performance.now() - t0;
    return true;
  }
}
