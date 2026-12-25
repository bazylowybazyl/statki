// ============================================================
// NOWA GRA — ŚWIATŁA WŁASNE OKRĘTÓW W CIENIU (runda 2, 2026-12-14; słowa użytkownika: w cieniu planety statki „są czarne
// i rozświetla je własne światło”).
//
// Lampy z obiektów emisyjnych modelu (`lampyModelu`, `partia.js`; nazwy materiałów wszystkich flot: `LAMPY_MATERIALY` —
// środek, normalna i rozmiar w pozycji spoczynkowej, raz na model) → krok `Core3D.fx` „światła własne okrętów” dokłada je
// do siatki świateł (`ctx.grid`) z pozą płyty tej klatki (wiersze R | t z puli póz) i macierzą świata grupy okrętu
// (`matrixWorld` — Core3D liczy macierze przed krokami efektów). Lampa na płycie w locie / rozbitej (flaga rekordu lotu) gaśnie.
// Płyty i wieże czytają siatkę tylko przy widoczności Słońca poniżej progu (bramka `gridLightsGate` w haku światła kadłuba
// — `swiatloKadluba.js`), więc w słońcu obraz i koszt bez zmian; okręt dostaje lampy tylko, gdy lustro CPU cienia ciał daje
// w jego środku widoczność poniżej `SWIATLA_WLASNE.prog` (stan ostatniej klatki — jedna klatka spóźnienia bez znaczenia).
// Budżet: gracz pierwszy, potem okręty najbliżej celu kamery (`ctx.origin`), najwyżej `okretow`; na okręt `lampNaOkret`
// najmocniejszych, a obok nich `chlodnychNaOkret` chłodnych okien Terra Novy (osobna pula: nie wypychają lamp). Okno świeci
// z własnego miejsca i najwyżej tak mocno, jak pozwala jego powierzchnia, a za małe (`progOkna`) wcale: dwa okienka nie robią
// z płetwy reflektora.
// Zasięg plamy = `mnoznikZasiegu` × rozmiar lampy, od `minZasieg`, najwyżej `maxCzescKadluba` × długość kadłuba
// (jak w starej grze 0,08). Barwa = emisja (znormalizowana) × odcień rodzaju × `moc`.
// Bez `window` i stanu gry: obrazy okrętów i ich lustro podaje `SwiatOkretow3D`.
// ============================================================
import { Core3D } from '../core3d.js';
import { POZA_FLOAT, LOT_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { STAN_CIENIA, luminancjaCpu, widocznoscSloncaCpu } from '../slonce/cienCial.js';

export const SWIATLA_WLASNE = {
  wlaczone: true,
  prog: 0.5,              // widoczność Słońca w środku okrętu (lustro CPU), poniżej której okręt dostaje lampy
  okretow: 8,
  lampNaOkret: 32,
  chlodnychNaOkret: 8,
  progOkna: 0.28,
  mnoznikZasiegu: 6.5,
  minZasieg: 23,
  maxCzescKadluba: 0.08,
  odsuniecie: 0.25,       // światło przed powierzchnią lampy (× zasięg, wzdłuż normalnej obiektu) — płyta pod lampą nie jest styczna
  moc: 14.0,            // 2026-12-15: 6 → 14 (ze średniej odległości kadłub w umbrze ledwo się czytał — „rozświetla je własne światło”)
  scatter: 0.4,
  odcien: { lampa: [1.0, 0.78, 0.52], okno: [0.75, 0.88, 1.0] }
};
export const statSwiatelWlasnych = { okrety: 0, lampy: 0, pominiete: 0 };

const _v = [1, 1, 1];
const _kol = [];     // kolejka okrętów: [odległość², obraz] (bez alokacji po rozgrzaniu)

/** Krok `Core3D.fx` dla świata okrętów (`SwiatOkretow3D`). Zwraca krok (do testu). */
export function zarejestrujSwiatlaWlasne(swiat) {
  if (!Core3D.fx || typeof Core3D.addFxStep !== 'function') return null;
  return Core3D.addFxStep({ name: 'światła własne okrętów', order: 12, lights: (ctx) => krokSwiatel(swiat, ctx) });
}

// środek okrętu w scenie: rama obrazu (układ fizyki) + przesunięcie grupy okrętów (początek fizyki)
function srodekSceny(ob, out) {
  const p = ob.rama.pos, g = ob.partie.grupa.parent ? ob.partie.grupa.parent.matrixWorld.elements : null;
  out[0] = (g ? g[12] : 0) + p[0]; out[1] = (g ? g[13] : 0) + p[1]; out[2] = (g ? g[14] : 0) + p[2];
  return out;
}
const _s = [0, 0, 0];

export function krokSwiatel(swiat, ctx) {
  const T = SWIATLA_WLASNE, st = statSwiatelWlasnych;
  st.okrety = 0; st.lampy = 0; st.pominiete = 0;
  if (!T.wlaczone || !swiat || !STAN_CIENIA.aktywny || !STAN_CIENIA.wlaczony) return;
  const grid = ctx.grid;
  if (!grid) return;
  const ox = ctx.origin ? ctx.origin.x : grid.originX, oy = ctx.origin ? ctx.origin.y : grid.originY;
  const gracz = swiat.obrazGracza();
  _kol.length = 0;
  for (let i = 0; i < swiat.obrazy.length; i++) {
    const ob = swiat.obrazy[i];
    if (!ob || !ob.okret || ob.okret.zniszczony || !ob.partie.lampy || !ob.partie.lampy.length || ob.partie.grupa.visible === false) continue;
    if (ob.partie.zasilanie?.faza.x === -1) continue;
    srodekSceny(ob, _s);
    const vis = luminancjaCpu(widocznoscSloncaCpu(_s[0], _s[1], _s[2], STAN_CIENIA, _v));
    if (vis >= T.prog) continue;
    const dx = _s[0] - ox, dy = _s[1] - oy;
    _kol.push(ob === gracz ? -1 : dx * dx + dy * dy, ob);
  }
  // wybór najbliższych (gracz ma −1 — zawsze pierwszy); wstawianie par
  const n = _kol.length / 2;
  for (let i = 1; i < n; i++) {
    const k = _kol[i * 2], o = _kol[i * 2 + 1];
    let j = i - 1;
    while (j >= 0 && _kol[j * 2] > k) { _kol[(j + 1) * 2] = _kol[j * 2]; _kol[(j + 1) * 2 + 1] = _kol[j * 2 + 1]; j--; }
    _kol[(j + 1) * 2] = k; _kol[(j + 1) * 2 + 1] = o;
  }
  const w = Math.min(n, T.okretow);
  for (let q = 0; q < w; q++) dodajOkret(_kol[q * 2 + 1], grid, T, st);
}

function dodajOkret(ob, grid, T, st) {
  const P = ob.partie, L = P.lampy, poza = P.poza, lot = P.lot, m = P.grupa.matrixWorld.elements;
  const d = ob.d, dl = d && d.obrys ? (d.obrys.x1 - d.obrys.x0) : 500;
  const maxZ = Math.max(T.minZasieg, T.maxCzescKadluba * dl);
  st.okrety++;
  let dodane = 0, chlodne = 0;
  for (let i = 0; i < L.length; i++) {
    const l = L[i], o = l.obj;
    if (l.chlodne ? chlodne >= T.chlodnychNaOkret : dodane >= T.lampNaOkret) continue;
    // płyta w locie (1) albo rozbita (2) — lampa gaśnie
    if (lot && lot[o * LOT_FLOAT + 7] > 0.5) { st.pominiete++; continue; }
    const moc = P.zasilanie ? P.zasilanie.mocLampy(l) : 1;
    if (moc <= 0) continue;
    const b = o * POZA_FLOAT;
    if (b + 11 >= poza.length) continue;
    // poza płyty (wiersze R | t) → rama M, potem macierz świata grupy (scena, double)
    const px = poza[b] * l.x + poza[b + 1] * l.y + poza[b + 2] * l.z + poza[b + 3];
    const py = poza[b + 4] * l.x + poza[b + 5] * l.y + poza[b + 6] * l.z + poza[b + 7];
    const pz = poza[b + 8] * l.x + poza[b + 9] * l.y + poza[b + 10] * l.z + poza[b + 11];
    const nx0 = poza[b] * l.nx + poza[b + 1] * l.ny + poza[b + 2] * l.nz;
    const ny0 = poza[b + 4] * l.nx + poza[b + 5] * l.ny + poza[b + 6] * l.nz;
    const nz0 = poza[b + 8] * l.nx + poza[b + 9] * l.ny + poza[b + 10] * l.nz;
    if (!(Number.isFinite(px) && Number.isFinite(py) && Number.isFinite(pz))) { st.pominiete++; continue; }
    const wx = m[0] * px + m[4] * py + m[8] * pz + m[12];
    const wy = m[1] * px + m[5] * py + m[9] * pz + m[13];
    const wz = m[2] * px + m[6] * py + m[10] * pz + m[14];
    const nx = m[0] * nx0 + m[4] * ny0 + m[8] * nz0, ny = m[1] * nx0 + m[5] * ny0 + m[9] * nz0, nz = m[2] * nx0 + m[6] * ny0 + m[10] * nz0;
    const zas = Math.min(maxZ, Math.max(T.minZasieg, T.mnoznikZasiegu * l.rozm));
    const od = T.odsuniecie * zas;
    const pk = Math.max(l.kol[0], l.kol[1], l.kol[2], 1e-6), t = T.odcien[l.rodzaj] || T.odcien.lampa;
    let sila = T.moc;
    if (l.chlodne) {
      const s = pk * l.pole / (2 * od * od);
      if (s < T.progOkna) continue;
      sila *= Math.min(1, s);
    }
    const r = l.kol[0] / pk * t[0] * sila, g = l.kol[1] / pk * t[1] * sila, bl = l.kol[2] / pk * t[2] * sila;
    const idx = grid.add(wx + nx * od - grid.originX, wy + ny * od - grid.originY, wz + nz * od, zas, r * moc, g * moc, bl * moc, T.scatter);
    if (idx >= 0) { if (l.chlodne) chlodne++; else dodane++; st.lampy++; }
  }
}
