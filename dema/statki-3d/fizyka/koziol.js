// Generator statków 3D — fizyka okrętu: KOZIOŁKOWANIE ŚREDNICH ODŁAMÓW W OBRAZIE (moduł czysty: bez three, bez DOM;
// działa w Node). Punkt 2 zadania „odłamki” (przełącznik strony „koziołkowanie”, opis przy ODLAMKI w `dema/statki-3d.js`).
//
// Żywy odłam silnika (wrak nr k ≥ 1 płaskiego okrętu) liczy się w fizyce jako słup: obrys komórek × cała wysokość okrętu,
// ruch tylko w płaszczyźnie gry. Tu odłam ŚREDNIEJ wielkości (`KOZIOL_MIN` … `min(KOZIOL_MAX, KOZIOL_UDZIAL × szablon)`
// komórek; połówki kadłuba i sam okręt — nie) dostaje w OBRAZIE powolny obrót wokół osi leżącej w płaszczyźnie gry (oś
// w układzie odłamu, z haszu) i dryf w pionie — macierz siatki-kopii wraku (`obraz/okret.js`, `_macierz`) mnoży się
// przez przekształcenie kozła w układzie modelu: v' = R(θ)(v − c) + c + (0, 0, dz), c — środek komórek odłamu na
// połowie wysokości modelu. Fizyka i kolizje zostają płaskie.
//  - START OD ZERA: koziołkowanie zaczyna się, gdy odłam żyje ≥ `SPOKOJ` s i tyle samo nie ma styku z żadnym innym ciałem
//    sceny (świeży styk = jego komórki jeszcze giną i spadają na złom w pozie płaskiej); kąt i dryf rosną od zera
//    z ciągłą prędkością: a(s) = s² / (2 τ) dla s < τ, potem s − τ / 2 (`ROZBIEG` = τ), θ = ω · a, dz = vz · a.
//  - STYK W TRAKCIE: kozioł STAJE (czas aktywny się nie liczy) do końca styku — obraz bez skoku; komórki zabite w tym
//    czasie startują z pozy płaskiej ciała (znane ograniczenie: rzadkie — odłamy po oderwaniu odpływają).
//  - ROZPAD koziołkującego odłamu: dziecko z historią pozy rodzica (`StanCiala.rodzicHistorii`) dziedziczy jego kozioł
//    (te same t0, oś, ω, środek) — obraz dziecka startuje dokładnie tam, gdzie był rodzic.
//  - ZEGAR: chwile zdarzeń (start, styk) w zegarze obrazu strony — wołający podaje `tZdarzenia` = obraz w chwili α = 0
//    nowego kroku (`czasPrzed − opóźnienie`), a `poza(nr, czas)` liczy kąt w zegarze obrazu klatki.
// API: const k = new KozlyOkretu({ szablon, zSrodek }); k.krok(st, tZdarzenia, maStyk(nr) → bool);
//   k.poza(nr, czas, out) → false (bez kozła) albo true i out = { r: Float64Array(9) wierszami, t: [3] } (v' = r·v + t);
//   k.aktywne() → liczba koziołkujących; k.reset().

/** Najmniejszy odłam, który koziołkuje [komórki]. */
export const KOZIOL_MIN = 4;
/** Największy [komórki] … */
export const KOZIOL_MAX = 100;
/** … i nie więcej niż taka część szablonu okrętu (połówki kadłuba — nie). */
export const KOZIOL_UDZIAL = 0.2;
/** [s] bez styku i od powstania, zanim odłam zacznie koziołkować. */
export const SPOKOJ = 0.35;
/** [s] rozbieg kąta i dryfu (prędkość od zera). */
export const ROZBIEG = 1.2;
/** rad/s — obrót odłamu o 32 komórkach (∝ √(32 / n), w granicach `OMEGA_MIN` … `OMEGA_MAX`). */
export const OMEGA = 0.45;
export const OMEGA_MIN = 0.18, OMEGA_MAX = 0.6;
/** j/s — dryf w pionie (± z haszu, × 0,5…1). */
export const DRYF = 26;

function hasz(k, s) {
  let h = (k * 374761393 + s * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Droga kąta po czasie aktywnym s (rozbieg τ: prędkość rośnie liniowo od zera). */
export function drogaKozla(s, tau = ROZBIEG) {
  if (!(s > 0)) return 0;
  return s < tau ? (s * s) / (2 * tau) : s - tau / 2;
}

export class KozlyOkretu {
  /**
   * @param {{ szablon?: ArrayLike<number>, zSrodek?: number, ziarno?: number }} o  szablon — komórki nietkniętego okrętu
   *   (górny limit wielkości), zSrodek — środek wysokości modelu (oś obrotu), ziarno — rozróżnia okręty sceny
   */
  constructor(o = {}) {
    let n = 0;
    if (o.szablon) for (let k = 0; k < o.szablon.length; k++) if (o.szablon[k]) n++;
    this.limit = n > 0 ? Math.min(KOZIOL_MAX, Math.floor(KOZIOL_UDZIAL * n)) : KOZIOL_MAX;
    this.zSrodek = Number.isFinite(o.zSrodek) ? o.zSrodek : 0;
    this.ziarno = o.ziarno | 0;
    this.c = [];             // [nr] → stan kozła albo undefined
    this._licz = new Int32Array(64);
    this._sx = new Float64Array(64); this._sy = new Float64Array(64);
  }
  reset() { this.c.length = 0; }
  aktywne() { let n = 0; for (const s of this.c) if (s && s.t0 !== null) n++; return n; }

  /**
   * Po kroku fizyki: liczności ciał, styki, start i pauza kozłów, dziedziczenie przy rozpadzie. `st` — StanCiala (siatka
   * okrętu), `tZ` — chwila zdarzeń w zegarze obrazu, `maStyk(nr)` — ciało nr ma styk (okno silnika). Alokuje tylko przy
   * nowym ciele.
   */
  krok(st, tZ, maStyk) {
    const L = st.liczbaCial;
    if (this._licz.length < L) { const n = L * 2; this._licz = new Int32Array(n); this._sx = new Float64Array(n); this._sy = new Float64Array(n); }
    const ile = this._licz, sx = this._sx, sy = this._sy;
    ile.fill(0, 0, L); sx.fill(0, 0, L); sy.fill(0, 0, L);
    const nx = st.nx;
    for (let k = 0; k < st.cialo.length; k++) {
      const b = st.cialo[k];
      if (b < 1 || b >= L) continue;
      const ix = k % nx, iy = (k - ix) / nx;
      ile[b]++; sx[b] += st.X0 + (ix + 0.5) * st.cs; sy[b] += st.Y0 + (iy + 0.5) * st.cs;
    }
    const rodz = st.rodzicHistorii || null;
    for (let nr = 1; nr < L; nr++) {
      let s = this.c[nr];
      const zywe = st.ciala[nr] && st.ciala[nr].zywe > 0 && ile[nr] > 0;
      if (!zywe) { if (s) s.martwy = true; continue; }
      if (!s) {
        s = this.c[nr] = { od: tZ, ostStyk: -1e9, t0: null, pauza: 0, tp: NaN, ax: 1, ay: 0, w: 0, vz: 0, cx: 0, cy: 0, cz: this.zSrodek, martwy: false };
        // dziecko koziołkującego rodzica: ten sam kozioł (obraz bez skoku)
        const r = rodz && nr < rodz.length ? rodz[nr] : -1;
        const sr = r >= 0 ? this.c[r] : null;
        if (sr && sr.t0 !== null) {
          s.t0 = sr.t0; s.pauza = sr.pauza; s.tp = sr.tp; s.ax = sr.ax; s.ay = sr.ay; s.w = sr.w; s.vz = sr.vz;
          s.cx = sr.cx; s.cy = sr.cy; s.cz = sr.cz; s.od = sr.od; s.ostStyk = sr.ostStyk;
        }
      }
      const styk = !!(maStyk && maStyk(nr));
      if (styk) s.ostStyk = tZ;
      if (s.t0 === null) {
        // start: średni odłam, bez styku i nie świeży
        const n = ile[nr];
        if (n < KOZIOL_MIN || n > this.limit || styk || tZ - s.ostStyk < SPOKOJ || tZ - s.od < SPOKOJ) continue;
        const h = nr * 7919 + this.ziarno * 104729;
        const a = hasz(h, 11) * Math.PI * 2;
        s.ax = Math.cos(a); s.ay = Math.sin(a);
        const w = OMEGA * Math.sqrt(32 / n) * (0.7 + 0.6 * hasz(h, 13));
        s.w = Math.min(OMEGA_MAX, Math.max(OMEGA_MIN, w)) * (hasz(h, 17) < 0.5 ? -1 : 1);
        s.vz = DRYF * (0.5 + 0.5 * hasz(h, 19)) * (hasz(h, 23) < 0.55 ? 1 : -1);
        s.cx = sx[nr] / n; s.cy = sy[nr] / n; s.cz = this.zSrodek;
        s.t0 = tZ; s.pauza = 0; s.tp = NaN;
        continue;
      }
      // styk w trakcie: pauza (kąt stoi), koniec styku — wznowienie
      if (styk && !Number.isFinite(s.tp)) s.tp = tZ;
      else if (!styk && Number.isFinite(s.tp)) { s.pauza += Math.max(0, tZ - s.tp); s.tp = NaN; }
    }
    for (let nr = L; nr < this.c.length; nr++) if (this.c[nr]) this.c[nr].martwy = true;
  }

  /** Czas aktywny kozła nr w chwili obrazu `czas` [s] (−1 — bez kozła). */
  czasAktywny(nr, czas) {
    const s = this.c[nr];
    if (!s || s.t0 === null || s.martwy) return -1;
    const kon = Number.isFinite(s.tp) ? Math.min(czas, s.tp) : czas;
    return Math.max(0, kon - s.t0 - s.pauza);
  }

  /** Przekształcenie kozła ciała nr w chwili obrazu `czas` → out { r (9, wierszami), t (3) }; false — bez kozła. */
  poza(nr, czas, out) {
    const a = this.czasAktywny(nr, czas);
    if (a < 0) return false;
    const s = this.c[nr], g = drogaKozla(a);
    const th = s.w * g, c = Math.cos(th), sn = Math.sin(th), C = 1 - c, x = s.ax, y = s.ay;
    // obrót wokół osi (x, y, 0) — wzór Rodriguesa
    const r = out.r;
    r[0] = c + x * x * C; r[1] = x * y * C; r[2] = y * sn;
    r[3] = x * y * C; r[4] = c + y * y * C; r[5] = -x * sn;
    r[6] = -y * sn; r[7] = x * sn; r[8] = c;
    const dz = s.vz * g;
    // t = (I − R) c + (0, 0, dz)
    out.t[0] = s.cx - (r[0] * s.cx + r[1] * s.cy + r[2] * s.cz);
    out.t[1] = s.cy - (r[3] * s.cx + r[4] * s.cy + r[5] * s.cz);
    out.t[2] = s.cz - (r[6] * s.cx + r[7] * s.cy + r[8] * s.cz) + dz;
    return true;
  }
}

/** Pusty wynik `poza` (bez alokacji w klatce). */
export function wynikKozla() { return { r: new Float64Array(9), t: new Float64Array(3) }; }
