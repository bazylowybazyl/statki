// City builder — OSIEDLA, GRUNT: co z sieci dróg osiedla (`drogiOsiedli.js`) trafia do gruntu strefy. Czysty JS, bez three, DOM i Math.random.
//
// WYPEŁNIENIA (`wypelnienia.js`) omijają drogi, place manewrowe i dojścia do drzwi, bo dostają je jako przeszkody (`przeszkodyDrog`).
// Przeszkoda jest węższa od drogi z chodnikiem o fartuch budynku, dlatego ścieżki i kąciki dochodzą do samego chodnika osiedla tak samo
// jak do chodnika przy ścianie. Wycinanie dróg z kształtu strefy daje ten sam obraz, ale kosztuje do pół sekundy na dużą strefę.
import { WYPELNIENIA } from '../cityPlan/wypelnienia.js';
import { DOJSCIA } from './drogiOsiedli.js';
import { szkieletOsiedla } from './osiedleUklad.js';
import { oczyszczona, prostokat4, rozdzielone } from './osiedleGeometria.js';

/** Odcinek a–b w kawałkach co najwyżej `krok` m, bez punktu a. */
const drobno = (a, b, krok) => { const n = Math.max(1, Math.ceil(Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) / krok)); return Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * (i + 1)) / n, a[1] + ((b[1] - a[1]) * (i + 1)) / n]); };

/** Chodnik wokół placu manewrowego [m]. */
export const CHODNIK_PLACU = 1.5;
/**
 * Nawierzchnie między domami osiedla [m]. Każdy model ma własny chodnik, który wychodzi 0,20 m nad grunt (`NAD_GRUNTEM` w `podlogaBudynku.js`), a chodnik osiedla
 * leży na 0,18, więc reszta musi zostać niżej. `trawnik` — mieszkania, z opaską przy domu na trzech poziomach (0,148–0,168). `plac` — handel i biura: kamienny plac
 * centymetr pod chodnikiem, bez opasek.
 */
export const WYS_WYPELNIEN = Object.freeze({
  trawnik: Object.freeze({ trawnik: 0.135, rabata: 0.14, plac: 0.145, droga: 0.155, fartuch: 0.148, boisko: 0.18, zabawa: 0.19 }),
  plac: Object.freeze({ ...WYPELNIENIA.z, fartuch: 0.155 })
});
/**
 * Nastawy wypełnień w osiedlu z drogami: opaska przy ścianie kończy się tam, gdzie zaczyna się chodnik drogi (0,4 m od domu), a drzewa wchodzą też w pasy
 * szerokie na 9 m, bo za granicą działki jest zwykle podwórko, a nie ściana.
 */
export const WYPELNIENIA_OSIEDLA = Object.freeze({
  ...WYPELNIENIA, z: WYS_WYPELNIEN.trawnik, fartuch: 0.42, meble: Object.freeze({ ...WYPELNIENIA.meble, odSciany: 0.6 }),
  drzewa: Object.freeze({ ...WYPELNIENIA.drzewa, odBudynku: 2.1, odBrzegu: 2.2, odstep: 6.5, naPole: 55, siatka: 2.5, dokladnie: true })
});

/** Drogi, place i dojścia jako pozycje układu wypełnień (stopki bez budynku). `przejazdy` — drogi stref z tyłu przez tę strefę. */
export function przeszkodyDrog(siec, klucz, przejazdy = null) {
  const F = WYPELNIENIA_OSIEDLA.fartuch, out = [], dodaj = (x, y, obrot, dl, gl) => out.push({ x, y, obrot, rzut: [dl, gl], luk: null, strefa: klucz, rola: 'droga' });
  for (const o of siec.odcinki) {
    if (o.rodzaj !== 'droga' || o.klasa === 'podjazd') continue;
    for (let i = 1; i < o.pkt.length; i++) { const [ax, ay] = o.pkt[i - 1], [bx, by] = o.pkt[i], dx = bx - ax, dy = by - ay; dodaj((ax + bx) / 2, (ay + by) / 2, Math.atan2(dy, dx), Math.sqrt(dx * dx + dy * dy) + 0.2, o.szer + 2 * Math.max(0, o.chodnik - F)); }
  }
  for (const q of przejazdy || []) dodaj(q.x, q.y, q.obrot, q.dl, q.gl - 2 * F);
  // plac: cztery prostokąty wpisane w koło, które sięga do opaski pod jego chodnikiem
  for (const p of siec.place) for (let k = 0; k < 4; k++) { const d = 2 * (p.r + CHODNIK_PLACU - F); dodaj(p.x, p.y, (k * Math.PI) / 4, d * Math.cos(Math.PI / 8), d * Math.sin(Math.PI / 8)); }
  for (const d of dojsciaBudynkow(siec)) { if (d.ulica) continue; const dx = d.B[0] - d.A[0], dy = d.B[1] - d.A[1], l = Math.sqrt(dx * dx + dy * dy); if (l > 2) dodaj((d.A[0] + d.B[0]) / 2, (d.A[1] + d.B[1]) / 2, Math.atan2(dy, dx), l, d.szer); }
  return out;
}

/** Półka pod drogą osiedla na zboczu [m]: równo w poprzek tyle od brzegu chodnika, potem przejście w gładki stok. Węższa niż przy ulicy, bo domy stoją bliżej. */
export const POLKA = Object.freeze({ plasko: 4, przejscie: 14 });
/**
 * Bryły wyrównujące grunt pod drogami osiedla, w kształcie `brylyZabudowy` (`terenBudowy.js`), z własną szerokością półki (`plasko`,
 * `przejscie`). Bez nich jezdnia przechyla się tak jak stok. Liczą się ze szkieletu, więc ziemia nie rusza się, gdy osiedle rośnie.
 * `baza(x, y)` — gładka wysokość miasta. `wStrefie`: bryła leży cała w strefie, więc zmienia samą wysokość, a odległości od zabudowy nie.
 */
export function brylyOsiedla(strefa, baza) {
  const out = [];
  const D = strefa.dzialki || [], wDzialce = (a, b) => D.some((q) => !rozdzielone(prostokat4((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.atan2(b[1] - a[1], b[0] - a[0]), Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2), 4), q, 2));
  for (const d of szkieletOsiedla(strefa).drogi) for (let P = oczyszczona(d.L.P, 0.3, 4).flatMap((p, i, T) => (!i ? [p] : wDzialce(T[i - 1], p) ? drobno(T[i - 1], p, 8) : [p])), i = 1; i < P.length; i++) {
    if (D.length && wDzialce(P[i - 1], P[i])) continue;
    const [ax, ay] = P[i - 1], [bx, by] = P[i], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, L = Math.sqrt(L2), r = d.pol;
    if (L < 0.5) continue;
    const rzut = (x, y) => Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), ux = dx / L, uy = dy / L;
    out.push({ klucz: `o${strefa.klucz}/${d.id}/${i}`, x0: Math.min(ax, bx) - r, y0: Math.min(ay, by) - r, x1: Math.max(ax, bx) + r, y1: Math.max(ay, by) + r, wStrefie: true, ...POLKA,
      odl(x, y) { const t = rzut(x, y), qx = ax + dx * t - x, qy = ay + dy * t - y; return Math.sqrt(qx * qx + qy * qy) - r; },
      wys(x, y) { const t = rzut(x, y); return baza(ax + dx * t, ay + dy * t); },
      // największa na osi, a za końcem odcinka prawie żadna: bez tego jezdnia ma garb na każdym załamaniu
      waga(x, y) { const s = (x - ax) * ux + (y - ay) * uy, w = (y - ay) * ux - (x - ax) * uy, poza = Math.max(0, -s, s - L); return 1 / ((1 + (w * w) / 25) * (1 + (poza * poza) / 9)); } });
  }
  return out;
}

/** Podjazdy i dojścia budynków: [{ co: 'auto' | 'drzwi', A, B, szer, szerU }] — od ściany (A) do brzegu jezdni albo chodnika (B); `szerU` — szerokość przy krawężniku. */
export function dojsciaBudynkow(siec) {
  const out = [];
  for (const id of Object.keys(siec.budynki)) for (const co of ['auto', 'drzwi']) {
    const q = siec.budynki[id][co];
    if (!q) continue;
    const o = siec.odcinki[q.odc];
    if (o.klasa === 'podjazd' || o.klasa === 'prog') { out.push({ id, co, A: o.pkt[1], B: o.pkt[0], szer: o.szer, szerU: q.szerU || o.szer, ulica: true }); continue; }
    const c = naOdcinku(o, q.s), dx = c[0] - q.x, dy = c[1] - q.y, d = Math.sqrt(dx * dx + dy * dy) || 1, brzeg = o.szer / 2 + (co === 'auto' ? 0 : o.chodnik * 0.5), f = Math.max(0, d - brzeg) / d;
    out.push({ id, co, A: [q.x, q.y], B: [q.x + dx * f, q.y + dy * f], szer: q.szer || (co === 'auto' ? DOJSCIA.podjazd : DOJSCIA.dojscie), szerU: q.szerU || q.szer || (co === 'auto' ? DOJSCIA.podjazd : DOJSCIA.dojscie), ulica: false });
  }
  return out;
}
/** Punkt odcinka sieci w drodze `s` od jego początku. */
export function naOdcinku(o, s) {
  const P = o.pkt;
  for (let i = 1; i < P.length; i++) {
    const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], l = Math.sqrt(dx * dx + dy * dy);
    if (s <= l || i === P.length - 1) { const t = l > 0 ? Math.min(1, s / l) : 0; return [P[i - 1][0] + dx * t, P[i - 1][1] + dy * t]; }
    s -= l;
  }
  return P[0];
}
