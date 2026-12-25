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
//
// ŚWIATŁO TYLKO ZE ŹRÓDEŁ (F2, `ZRODLA.nowe`): okręt pod dachem bramy, w tunelu albo w hali też jest w cieniu (`cienRinguCpu`) i zapala
// lampy, a jasność lamp przechodzi płynnie, bo siatka świateł działa teraz także na kadłub w Słońcu i skok byłoby widać.
// SILNIKI: jedno światło za dyszami MAIN na okręt, w barwie strugi, z mocą ciągu. Rozświetla rufę, sąsiadów w szyku i ring.
// ============================================================
import { Core3D } from '../core3d.js';
import { MODEL_LIGHT_OWNER, OMNI } from '../fx/lightGrid.js';
import { POZA_FLOAT, LOT_FLOAT } from '../../okrety-szkielet/plyty/plyty.js';
import { STAN_CIENIA, luminancjaCpu, widocznoscSloncaCpu } from '../slonce/cienCial.js';
import { cienRinguCpu } from '../ringStocznia/cienPortu21.js';
import { ZRODLA } from '../swiatloZrodel.js';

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
  odcien: { lampa: [1.0, 0.78, 0.52], okno: [0.75, 0.88, 1.0] },
  pelne: 0.15,            // nowe światło: poniżej tej widoczności lampy świecą pełnie, do `prog` gasną płynnie
  // silniki MAIN (nowe światło): moc przy pełnym ciągu, zasięg w długościach kadłuba i jego granice [j.], miejsce za wylotem w promieniach dyszy
  silniki: { okretow: 12, moc: 7, prog: 0.02, zasieg: 0.3, minZasieg: 70, maxZasieg: 480, zaWylotem: 2.2 }
};
export const statSwiatelWlasnych = { okrety: 0, lampy: 0, pominiete: 0, silniki: 0 };

const _v = [1, 1, 1];
const _kol = [];     // kolejka okrętów: [odległość², obraz] (bez alokacji po rozgrzaniu)

/** Krok `Core3D.fx` dla świata okrętów (`SwiatOkretow3D`). Zwraca krok (do testu). */
export function zarejestrujSwiatlaWlasne(swiat) {
  if (!Core3D.fx || typeof Core3D.addFxStep !== 'function') return null;
  return Core3D.addFxStep({ name: 'światła własne okrętów', order: 12, lights: (ctx) => { krokSwiatel(swiat, ctx); krokSilnikow(swiat, ctx); } });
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
  // przy wyłączonym cieniu planet (F2) zostaje cień brył ringu: okręt pod dachem bramy zapala lampy tak samo
  const nowe = ZRODLA.nowe.value > 0.5, planety = STAN_CIENIA.aktywny && STAN_CIENIA.wlaczony;
  if (!T.wlaczone || !swiat || !(planety || nowe)) return;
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
    let vis = planety ? luminancjaCpu(widocznoscSloncaCpu(_s[0], _s[1], _s[2], STAN_CIENIA, _v)) : 1;
    if (nowe && vis > 0) vis *= cienRinguCpu(_s[0], _s[1], _s[2]);
    if (vis >= T.prog) continue;
    ob.jasnoscLamp = nowe ? 1 - gladko(T.pelne, T.prog, vis) : 1;
    const dx = _s[0] - ox, dy = _s[1] - oy;
    _kol.push(ob === gracz ? -1 : dx * dx + dy * dy, ob);
  }
  const n = ulozKolejke(), w = Math.min(n, T.okretow);
  for (let q = 0; q < w; q++) dodajOkret(_kol[q * 2 + 1], grid, T, st);
}

/** Kolejka `_kol` od najbliższych (gracz ma −1, więc jest zawsze pierwszy); wstawianie par. Zwraca liczbę okrętów. */
function ulozKolejke() {
  const n = _kol.length / 2;
  for (let i = 1; i < n; i++) {
    const k = _kol[i * 2], o = _kol[i * 2 + 1];
    let j = i - 1;
    while (j >= 0 && _kol[j * 2] > k) { _kol[(j + 1) * 2] = _kol[j * 2]; _kol[(j + 1) * 2 + 1] = _kol[j * 2 + 1]; j--; }
    _kol[(j + 1) * 2] = k; _kol[(j + 1) * 2 + 1] = o;
  }
  return n;
}
const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Światła silników MAIN: środek czynnych wylotów okrętu (`DyszeOkretu.glowne`), cofnięty za rufę. */
export function krokSilnikow(swiat, ctx) {
  const T = SWIATLA_WLASNE.silniki, st = statSwiatelWlasnych, grid = ctx.grid;
  st.silniki = 0;
  if (!SWIATLA_WLASNE.wlaczone || !swiat || !grid || !(ZRODLA.nowe.value > 0.5)) return;
  const ox = ctx.origin ? ctx.origin.x : grid.originX, oy = ctx.origin ? ctx.origin.y : grid.originY, gracz = swiat.obrazGracza();
  _kol.length = 0;
  for (let i = 0; i < swiat.obrazy.length; i++) {
    const ob = swiat.obrazy[i], Z = ob?.partie?.zasilanie;
    if (!Z || !ob.dysze?.glowne?.length || !ob.okret || ob.okret.zniszczony || ob.partie.grupa.visible === false) continue;
    if (!(mocSilnikow(ob.dysze, Z) > T.prog)) continue;
    srodekSceny(ob, _s);
    const dx = _s[0] - ox, dy = _s[1] - oy;
    _kol.push(ob === gracz ? -1 : dx * dx + dy * dy, ob);
  }
  const n = Math.min(ulozKolejke(), T.okretow);
  for (let q = 0; q < n; q++) if (dodajSilniki(_kol[q * 2 + 1], grid, T)) st.silniki++;
}
const mocSilnikow = (D, Z) => Math.max(Z.blysk, D.ciag * Z.struga);

function dodajSilniki(ob, grid, T) {
  const D = ob.dysze, P = ob.partie, poza = P.poza, stany = ob.okret.stan?.stan, m = P.grupa.matrixWorld.elements;
  let x = 0, y = 0, z = 0, dx = 0, dy = 0, dz = 0, r = 0, n = 0;
  for (let i = 0; i < D.glowne.length; i++) {
    const g = D.glowne[i], b = g.plyta * POZA_FLOAT;
    if (g.plyta < 0 || b + 11 >= poza.length || (stany && stany[g.plyta] !== 0)) continue;       // urwany silnik nie świeci
    for (let a = 0; a < 3; a++) {
      const w = b + 4 * a, p = poza[w] * g.p[0] + poza[w + 1] * g.p[1] + poza[w + 2] * g.p[2] + poza[w + 3], d = poza[w] * g.d[0] + poza[w + 1] * g.d[1] + poza[w + 2] * g.d[2];
      if (a === 0) { x += p; dx += d; } else if (a === 1) { y += p; dy += d; } else { z += p; dz += d; }
    }
    r = Math.max(r, g.r); n++;
  }
  if (!n) return false;
  const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, o = T.zaWylotem * r * Math.sqrt(n) / l;
  x = x / n + dx * o; y = y / n + dy * o; z = z / n + dz * o;
  if (!(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z))) return false;
  const dl = ob.d?.obrys ? ob.d.obrys.x1 - ob.d.obrys.x0 : 500, zas = Math.min(T.maxZasieg, Math.max(T.minZasieg, T.zasieg * dl));
  const c = D.paletaMain.light ?? D.paletaMain.body, k = T.moc * mocSilnikow(D, P.zasilanie) / Math.max(c[0], c[1], c[2], 1e-6);
  return grid.add(m[0] * x + m[4] * y + m[8] * z + m[12] - grid.originX, m[1] * x + m[5] * y + m[9] * z + m[13] - grid.originY, m[2] * x + m[6] * y + m[10] * z + m[14],
    zas, c[0] * k, c[1] * k, c[2] * k, SWIATLA_WLASNE.scatter) >= 0;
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
    const moc = (P.zasilanie ? P.zasilanie.mocLampy(l) : 1) * (ob.jasnoscLamp ?? 1);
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
    const idx = grid.add(wx + nx * od - grid.originX, wy + ny * od - grid.originY, wz + nz * od, zas, r * moc, g * moc, bl * moc, T.scatter,
      0, 0, -1, OMNI, 0, 0, 0, ZRODLA.nowe.value > 0.5 ? MODEL_LIGHT_OWNER : 0);      // po właścicielu kadłub i ring odróżniają lampę od błysku walki
    if (idx >= 0) { if (l.chlodne) chlodne++; else dodane++; st.lampy++; }
  }
}
