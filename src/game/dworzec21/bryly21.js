// Z CZEGO STOI DWORZEC: lista modułów z Blendera i pasów posadzki, po których chodzą ludzie (czysty moduł).
//
// Moduł leży w osiach pola: x wzdłuż kanału, y = g od osi kanału na zewnątrz, z w górę. Na brzegu kosmosu x biegnie w kierunku lotu, na brzegu
// miasta gra obraca go o 180°, więc x biegnie pod prąd. Części końcowe mają dlatego dwie wersje: zwykłą (rośnie ku +x) i lustrzaną `-l`.
import { DLUGOSC_SKLADU, WYMIARY_DWORCA as W } from './miejsca21.js';
import { PAS_LUDZI, POLE_X, SCHODY } from './tlum21.js';
import MIEJSKI from './miejski.json' with { type: 'json' };

const GALERIA = 58.5, G_SCHODOW = 1500, G_PLACU = 1954;

/** Moduły stałe: [{ czesc, s, brzeg }]. Dworzec miejski to jeden budynek, tor ekspresu przez halę i dwie połowy linii kolejki. */
export function bryly21(d) {
  const w = [], P = d.styl === 'perla' ? 'perla-' : '', dodaj = (czesc, s, brzeg) => w.push({ czesc, s, brzeg });
  if (d.rodzaj === 'miejski') return ['miejski-' + d.styl, 'miejski-tor', `miejski-linia-${d.styl}-a`, `miejski-linia-${d.styl}-b`].map((czesc) => ({ czesc, s: d.s, brzeg: -1 }));
  for (const p of d.pola) for (const b of d.brzegi) {
    dodaj(P + 'sciana-' + p.sciana, p.s, b); dodaj(P + 'meble', p.s, b);
    if (b > 0) { dodaj(p.kladka ? 'hala-kladka' : 'hala', p.s, b); dodaj('hala-meble', p.s, b); dodaj('molo', p.s, b); dodaj('plyta', p.s, b); } else dodaj(P + 'taras-' + p.taras, p.s, b);
  }
  for (const s of d.wieze) for (const b of d.brzegi) dodaj(P + 'wieza', s, b);
  for (const [s, lot] of [[d.od, -1], [d.do, 1]]) for (const b of d.brzegi) {
    const l = lot * b > 0 ? '' : '-l'; dodaj(P + 'koniec' + l, s, b); dodaj((b > 0 ? 'hala' : P + 'taras') + '-koniec' + l, s, b);
  }
  return w;
}

/** Perony przesiadkowe w nawie szybkiego toru pod Palma Novą: [{ czesc, s, brzeg, z }]. Tylko w ringu z przerwą na tor, nawa ma wtedy przęsła 973–996. */
export const PRZESLA_WEZLA = Object.freeze([992, 993, 994, 995]);
const Z_NAWY = -3650;
export function wezel21(d, o) { return d.wezel === 'tor' && d.styl === 'perla' && o.przerwa ? PRZESLA_WEZLA.map((n) => ({ czesc: 'perla-wezel', s: (n + .5) * o.krok, brzeg: -1, z: Z_NAWY })) : []; }
export const pasyWezla21 = (d, o) => wezel21(d, o).map((q) => ({ s: q.s, brzeg: -1, z: Z_NAWY - 536, rodzaj: PAS_LUDZI.plac, yA: 682, yB: 856, xS: 0, xP: 330, gestosc: .9, tor: -1, lampa: .8, slonce: 0 }));

/**
 * Pasy posadzki z ludźmi: { s, brzeg, z, rodzaj, yA, yB, xS, xP, gestosc, tor, lampa, slonce }. Osie pasa jak osie pola.
 * `tor` — numer toru, na który czekają podróżni, gdy skład staje przy tym polu, inaczej −1. `lampa` i `slonce` — ile światła dochodzi pod dach.
 */
export function pasy21(d) {
  const w = [], K = W.kondygnacje, per = W.skrajnia.wysokoscPeronu; if (d.rodzaj === 'miejski') return pasyMiejskie(d);
  const dodaj = (p, brzeg, z, rodzaj, yA, yB, o = {}) => {
    const q = { s: p.s, brzeg, z, rodzaj, yA, yB, xS: 0, xP: POLE_X / 2, gestosc: 1, tor: -1, lampa: .8, slonce: 0, ...o };
    if (rodzaj === PAS_LUDZI.peron) {      // część peronu, przy której naprawdę stoi skład
      const T = d.tory[q.tor], a = Math.max(p.s - POLE_X / 2, T.stoi - DLUGOSC_SKLADU / 2), c = Math.min(p.s + POLE_X / 2, T.stoi + DLUGOSC_SKLADU / 2);
      if (c - a > 60) { q.xS = brzeg * ((a + c) / 2 - p.s); q.xP = (c - a) / 2; } else q.tor = -1;
    }
    w.push(q);
  };
  for (const p of d.pola) for (const b of d.brzegi) {
    for (let i = 0; i < 3; i++) {
      const tor = d.tory.findIndex((t) => t.brzeg === b && t.poziom === i);      // pierwszy z kondygnacji: tor zewnętrzny
      dodaj(p, b, K[i].z + per, PAS_LUDZI.peron, K[i].lico + 36, K[i].lico + 78, { tor, lampa: .85 });
      dodaj(p, b, K[i].z + GALERIA, PAS_LUDZI.plac, K[i].slupy - 8, K[i].slupy + 5, { gestosc: .10, lampa: .7 });
    }
    if (b > 0) {
      const od = d.tory.findIndex((t) => t.poziom === 3);
      for (let j = 0; j < 7; j++) { const g = (W.hala.tory[j] + W.hala.tory[j + 1]) / 2; for (const [k, s] of [[0, -1], [1, 1]]) dodaj(p, b, W.hala.z + per, PAS_LUDZI.peron, g + s * 34, g + s * 3, { tor: od + j + k, gestosc: .8, lampa: .55, slonce: .9 }); }
      for (const [g, s] of [[W.hala.gorneTory[0], 1], [W.hala.gorneTory[1], -1]]) dodaj(p, b, W.hala.gorneZ + per, PAS_LUDZI.plac, g + s * 12, g + s * 16.5, { gestosc: .16, lampa: .8, slonce: .9 });      // galeria przy górnym torze
      dodaj(p, b, W.hala.z, PAS_LUDZI.plac, 1414, 1488, { gestosc: .30, lampa: .12, slonce: 1 });
    } else {
      const schody = (xS, xP) => dodaj(p, b, W.taras.z0, PAS_LUDZI.schody, G_SCHODOW, G_SCHODOW + SCHODY.biegow * SCHODY.bieg + (SCHODY.biegow - 1) * SCHODY.spocznik, { xS, xP, gestosc: .34, lampa: .10, slonce: 1 });
      if (p.taras === 'rotunda') { schody(-210, 58); schody(210, 58); } else schody(0, 86);
      dodaj(p, b, W.taras.z1, PAS_LUDZI.plac, G_PLACU + 6, W.taras.g1 - 8, { gestosc: .72, lampa: .10, slonce: 1 });
      dodaj(p, b, W.taras.z0, PAS_LUDZI.plac, 1414, 1494, { gestosc: .42, lampa: .12, slonce: 1 });
    }
  }
  return w;
}

/** Perony i plac dworca miejskiego. Osie modelu są odbite względem planu miasta, dlatego x zmienia znak. */
function pasyMiejskie(d) {
  const w = [], dodaj = (x0, x1, yA, yB, z, gestosc, o) => w.push({ s: d.s, brzeg: -1, z: d.z + z, rodzaj: PAS_LUDZI.plac, yA, yB, xS: -(x0 + x1) / 2, xP: (x1 - x0) / 2, gestosc, tor: -1, lampa: .45, slonce: .8, ...o });
  for (const p of MIEJSKI.perony) dodaj(p.x0, p.x1, p.g0, p.g1, p.z, p.tor ? .42 : .85); const { x, g0, g1, grunt } = MIEJSKI.dzialka;
  dodaj(-x, x, 64, g1 - 4, grunt + .5, .75, { lampa: .10, slonce: 1 }); dodaj(-x, x, g0 - 6, g0 + 2, grunt + .3, .5, { lampa: .16, slonce: 1 }); for (const s of [-1, 1]) dodaj(s < 0 ? -x : 172, s < 0 ? -172 : x, g0 + 10, 60, grunt + .4, .6, { lampa: .10, slonce: 1 }); return w;
}

// ── Statki przy molu ──
/** Obieg stanowiska [s]: jak długo statek stoi i ile zajmuje mu podejście i odejście. */
const OBIEG = { liniowiec: { okres: 1080, postoj: 780, lot: 105 }, jacht: { okres: 760, postoj: 470, lot: 85 }, kurier: { okres: 300, postoj: 170, lot: 48 } };
const los = (a) => { const v = Math.sin(a * 91.345 + 17.7) * 43758.5453; return v - Math.floor(v); };
const gladko = (t) => t * t * (3 - 2 * t);
/** Lądowiska promów na płycie za molem [x, g] w osiach pola i wysokość ich nawierzchni. */
const LADOWISKA = [4060, 5050, 6040, 7030].flatMap((g) => [[-236.5, g], [236.5, g]]), Z_PLYTY = -832, Z_MOLA = -442;

/** Skąd statek nadlatuje wzdłuż brzegu i jak wysoko zawisa nad stanowiskiem [m]. Kurier wznosi się ponad kil, zanim odleci od płyty. */
const DROGA_STATKU = Object.freeze({ kurier: { dal: 3200, nad: 330 }, jacht: { dal: 7000, nad: 340 }, liniowiec: { dal: 7000, nad: 340 } });

/**
 * Miejsca, na których statki naprawdę cumują: [{ rodzaj, s, bok, z, kurs, nr, wjazd, odlot }]. `z` — wysokość stępki; kurs dziobu względem osi pola.
 * `wjazd`, `odlot` (±1) — w którą stronę wzdłuż ringu statek leci. Na przęsłach obok dworca stoją zakłady i magazyny, więc przy jego końcach obie drogi idą nad dworcem.
 */
export function cumy21(d) {
  const w = []; if (d.rodzaj !== 'sciana' || !d.brzegi.includes(1)) return w;
  for (const p of d.pola) {
    if (p.nr % 3 !== 2) w.push({ rodzaj: 'liniowiec', s: p.s, bok: 2917, z: Z_MOLA, kurs: Math.PI / 2 });
    if (p.nr % 2) w.push({ rodzaj: 'jacht', s: p.s - d.pole / 2, bok: 2839, z: Z_MOLA, kurs: Math.PI / 2 });
    LADOWISKA.forEach(([x, g], i) => { if (los(p.nr * 8 + i) < .55) w.push({ rodzaj: 'kurier', s: p.s + x, bok: g, z: Z_PLYTY, kurs: Math.PI / 2 + (los(p.nr * 8 + i + 400) < .5 ? 0 : Math.PI) }); });
  }
  return w.map((q, nr) => {
    const { dal } = DROGA_STATKU[q.rodzaj], los1 = los(nr + 71) < .5 ? -1 : 1, nadDworcem = (s) => s > d.od + 200 && s < d.do - 200;
    return { nr, ...q, wjazd: nadDworcem(q.s - los1 * dal) ? los1 : -los1, odlot: nadDworcem(q.s + los1 * dal * .18 + los1 * 330) ? los1 : -los1 };
  });
}
/**
 * Statek na stanowisku w chwili `czas` → w: { jest, s, bok, z, kurs, stoi, obieg (numer wizyty) }. Nadlatuje wzdłuż brzegu, zawisa nad stanowiskiem, obraca się
 * i opada pionowo. Odchodzi w górę i dziobem w przestrzeń, więc nigdy nie mija się z budowlą.
 */
export function statek21(q, czas, w) {
  const O = OBIEG[q.rodzaj], t = czas + los(q.nr + 3) * O.okres, f = t - Math.floor(t / O.okres) * O.okres, { dal, nad } = DROGA_STATKU[q.rodzaj];
  w.obieg = Math.floor(t / O.okres); w.jest = true; w.stoi = f < O.postoj; w.s = q.s; w.bok = q.bok; w.z = q.z; w.kurs = q.kurs; if (w.stoi) return w;
  if (f < O.postoj + O.lot) {                                   // odejście: 30% czasu w górę, potem rozbieg od brzegu
    const u = (f - O.postoj) / O.lot, a = gladko(Math.min(1, u / .34)), b = Math.max(0, (u - .22) / .78); w.z += nad * a + dal * .22 * b * b; w.bok += dal * b * b * b * 1.15; w.s += q.odlot * dal * .18 * b * b * b; return w;
  }
  if (f > O.okres - O.lot) {                                    // podejście wzdłuż brzegu dziobem naprzód: zwalnia nad stanowiskiem, obraca się i siada
    const u = (O.okres - f) / O.lot, a = gladko(Math.min(1, u / .30)), b = Math.max(0, (u - .20) / .80); w.z += nad * a + dal * .16 * b * b; w.bok += dal * .28 * b * b; w.s -= q.wjazd * dal * b * b; w.kurs = Math.PI / 2 - q.wjazd * Math.PI / 2 * gladko(Math.min(1, b * 1.5)); return w;
  }
  w.jest = false; return w;
}
