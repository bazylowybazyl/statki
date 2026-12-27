// DWORCE RINGU TERRA NOVY: gdzie stoją, z czego się składają i jakie mają nazwane punkty (czysty moduł, bez three i strony).
// Miejsce podaje się przęsłami ringu, więc tabela działa na obu planetach. Wymiary brył: `wymiary.json`, wspólne z Blenderem.
//
//   const D = dworce21(orbita);           // [{ id, nazwa, od, do, pola: [{ nr, s, … }], tory, … }], drogi w metrach po łuku
//   punktDworca21(D[0], 'stanowisko:2')   // { s, bok, z, kurs, … } — punkt na przyszłe misje przewozu pasażerów
//
// Układ: s [m] po łuku od R01 w kierunku lotu, `bok` [m] od osi kanału (+ kosmos, − miasto), z [m] jak w grze.
import W from './wymiary.json' with { type: 'json' };
import { PLAN_TN, rozwiniecie21, zgieciePlanu21 } from '../ringStocznia/dzielnice21.js';
import { wPrzerwie21 } from '../tor21/przerwa21.js';

export const WYMIARY_DWORCA = W;
/** Pełny skład: człon czołowy, wagony, człon czołowy [m]. */
export const DLUGOSC_SKLADU = W.pociag.wagonow * W.pociag.wagon + 2 * W.pociag.czlo;

/** Przystanek ekspresu, który dworzec zastępuje: miejsce w planie Terra Novy [m], wysokość główki szyny, odcinki estakady przez halę. */
export const PRZYSTANEK_MIASTA = Object.freeze({ s: 17721, t: 15292.7, h: 33.2, torOd: -200, torDo: 197, dzialka: [-302, 302, -70.5, 105.5], pasKolejki: 7.6 });

/**
 * `przesla` [od, do) — całkowite przęsła ringu, dwa pola na przęsło. `brzegi`: −1 miasto, +1 kosmos. `styl`: 'tn' albo 'perla' (rozrywka).
 * `wezel`: 'tor' — przesiadka na tor szybkiego ruchu. `rodzaj`: 'sciana' (w ścianie wyrwy) albo 'miejski' (w tkance miasta, przy ekspresie).
 * Dworzec miejski: `przy` — w okolicy którego dworca, `cele` — kierunki kolejki alejowej (z lotem, pod prąd).
 */
export const DWORCE_21 = Object.freeze([
  { id: 'TN-C', nazwa: 'TERRA NOVA CENTRALNA', skrot: 'CENTRALNA', rodzaj: 'sciana', styl: 'tn', przesla: [144, 152], brzegi: [-1, 1], wezel: 'tor',
    opis: 'Główny dworzec miasta mieszkalnego, kilkanaście kilometrów przed Bramą i wyrzutnią toru szybkiego ruchu, pod Koroną drugiego zespołu.' },
  { id: 'TN-P', nazwa: 'TERRA NOVA PORT', skrot: 'PORT R01', rodzaj: 'sciana', styl: 'tn', przesla: [-13, -6], brzegi: [-1], wezel: null,
    opis: 'Naprzeciw bramy G0001: pierwsze, co widać po wlocie z kosmosu. Załogi stoczni R01 i huty H02.' },
  { id: 'PN', nazwa: 'PALMA NOVA', skrot: 'PALMA NOVA', rodzaj: 'sciana', styl: 'perla', przesla: [991, 998], brzegi: [-1], wezel: 'tor',
    opis: 'Dworzec miasta rozrywki nad nawą tunelu, w której hamują platformy toru szybkiego ruchu. Dalej w kierunku lotu zaczyna się laguna.' },
  { id: 'TN-M1', nazwa: 'TERRA NOVA MIASTO', skrot: 'MIASTO', rodzaj: 'miejski', styl: 'tn', przy: 'TN-C', cele: [['BRAMA', 'KORONA', 'BULWAR KORONY'], ['CENTRALNA', 'ARKADIA', 'PORT R01']], wezel: null,
    opis: 'W środku miasta mieszkalnego, na linii ekspresu, w miejscu zwykłego przystanku.' },
  { id: 'PN-M1', nazwa: 'PALMA NOVA WZGÓRZA', skrot: 'WZGÓRZA', rodzaj: 'miejski', styl: 'perla', przy: 'PN', cele: [['LAGUNA', 'TERMINAL MANTA', 'PLAŻA'], ['PALMA NOVA', 'KLIF', 'OGRODY PERŁOWE']], wezel: null,
    opis: 'Górny dworzec miasta rozrywki, nad zielonymi wzgórzami.' }
]);

/** Miejsca pośrednie: na razie same punkty rozkładu (nazwy kierunków na tablicach), bez brył. `przeslo` — środek. */
export const PRZYSTANKI_21 = Object.freeze([
  { id: 'H2', nazwa: 'HUTA H02', przeslo: -17, opis: 'zmiany hutników' },
  { id: 'M3', nazwa: 'MAGAZYN M03', przeslo: 14, opis: 'załogi przeładunku' },
  { id: 'P4', nazwa: 'TERMINAL P04', przeslo: 39, opis: 'dalekie rejsy pasażerskie' },
  { id: 'KO', nazwa: 'KORONA', przeslo: 77, opis: 'tarasy nad miastem' },
  { id: 'AR', nazwa: 'ARKADIA', przeslo: 110, opis: 'pałace i ogrody' },
  { id: 'BR', nazwa: 'BRAMA', przeslo: 158, opis: 'wyrzutnia toru szybkiego ruchu' },
  { id: 'OG', nazwa: 'OGRODY GRZBIETU', przeslo: 199, opis: 'przedmieście z ogrodami pod szkłem' },
  { id: 'FA', nazwa: 'PAS FABRYCZNY', przeslo: 453, opis: 'zakłady przy torze, zmiany załóg' },
  { id: 'AK', nazwa: 'AKWEDUKT', przeslo: 802, opis: 'galerie przed miastem rozrywki' },
  { id: 'KL', nazwa: 'KLIF', przeslo: 860, opis: 'czoło miasta rozrywki' },
  { id: 'MA', nazwa: 'TERMINAL MANTA', przeslo: 1006, opis: 'promy i liniowce nad laguną' }
]);

/** Tory jednego brzegu ściany: przesunięcie w głąb od lica kondygnacji. Kierunek na przemian, zewnętrzne tory jadą z lotem po stronie kosmosu. */
function torySciany(brzeg) {
  const t = [], K = W.kondygnacje, S = W.tory;
  K.forEach((k, i) => [S.zewnetrzny, S.wewnetrzny, ...(i < 2 ? [S.gleboki] : [])].forEach((d, j) => t.push({ peron: 0, poziom: i, brzeg, bok: brzeg * (k.lico + d), z: k.z, kier: ((i + j) % 2 ? -1 : 1) * brzeg })));
  return t;
}
/** Osiem torów na posadzce hali i dwa na estakadach pod sklepieniem (poziom 4). */
const toryHali = () => [...W.hala.tory.map((g, i) => ({ peron: 0, poziom: 3, brzeg: 1, bok: g, z: W.hala.z, kier: i % 2 ? -1 : 1 })), ...W.hala.gorneTory.map((g, i) => ({ peron: 0, poziom: 4, brzeg: 1, bok: g, z: W.hala.gorneZ, kier: i ? -1 : 1 }))];

/** Miejsce postoju: numer pola od początku dworca. Sąsiednie tory stają gdzie indziej, żeby na każdym odcinku coś się działo. */
const POSTOJE = [.30, .62, .46, .74, .22, .54, .82, .38, .66, .28, .50, .78, .34, .58, .44, .70];

function sciana(o, d) {
  const [a, b] = d.przesla, pole = o.krok / 2, n = 2 * (b - a), od = a * o.krok, doS = b * o.krok, dl = doS - od, tory = [];
  for (const br of d.brzegi) tory.push(...torySciany(br), ...(br > 0 ? toryHali() : []));
  const wolne = dl - DLUGOSC_SKLADU - 600;
  tory.forEach((t, i) => { t.nr = i; t.peron = i + 1; const f = (POSTOJE[i % POSTOJE.length] - .5) * 1.25; t.stoi = od + dl / 2 + Math.max(-.5, Math.min(.5, f)) * wolne; });
  const pola = Array.from({ length: n }, (_, i) => ({ nr: i, s: od + (i + .5) * pole, ...odmianyPola(i, n) }));
  // wieże na co drugim styku pól i na obu końcach: ich przejazdy są wlotami tuneli
  const wieze = []; for (let i = 0; i <= n; i += 2) wieze.push(od + i * pole);
  return { ...d, od, do: doS, dl, pole, pola, wieze, tory };
}

/** Które odmiany modułów stoją na polu: rytm celowo nierówny, symetryczny względem środka dworca. */
export function odmianyPola(i, n) {
  const j = Math.min(i, n - 1 - i);
  return { sciana: ['ekran', 'loggia', 'ekran', 'ekran', 'loggia', 'ekran', 'loggia', 'ekran'][j % 8], taras: j % 3 === 1 ? 'rotunda' : 'ogrody', kladka: j % 3 === 2 };
}

/**
 * Dworzec miejski stoi w powtórzeniu planu najbliższym dworca `przy`, w którym taras miasta jest w tym miejscu płaski. `s` — środek po łuku,
 * `bok` — od osi kanału, `z` — główka szyny. Tory kolejki mają numery i perony jak tory ściany, więc tablice i rozkład są wspólne.
 */
function miejski(o, d, gdzie) {
  const u = rozwiniecie21(o), M = PRZYSTANEK_MIASTA, w = M.s * u.skala, k0 = Math.round(((gdzie.od + gdzie.do) / 2 - w) / u.okres); let k = k0;
  for (let i = 0; i < 12; i++) { const q = k0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2), s = q * u.okres + w; if (zgieciePlanu21(u, s - 400) < 1e-3 && zgieciePlanu21(u, s + 400) < 1e-3 && !wPrzerwie21(o, s, 1500)) { k = q; break; } }
  const s = k * u.okres + w, tory = [1, -1].map((kier, nr) => ({ nr, peron: nr + 1, poziom: 0, brzeg: -1, kier, stoi: s, bok: 0, z: 0 }));
  return { ...d, przesla: [s / o.krok - .16, s / o.krok + .16], okres: k, s, bok: PLAN_TN.brzeg - M.t, z: PLAN_TN.poziom + M.h, od: s - 302, do: s + 302, dl: 604, pola: [], wieze: [], tory };
}

/** Wszystkie dworce orbity. */
export function dworce21(o) {
  const lista = [];
  for (const d of DWORCE_21) lista.push(d.rodzaj === 'sciana' ? sciana(o, d) : miejski(o, d, lista.find((q) => q.id === d.przy)));
  return lista;
}

/** Przęsła i pola montażu (`montazOrbity21`), które dworzec zastępuje własnymi bryłami. [{ sektor, pole }] */
export function zastepowane21(d, pola) {
  if (d.rodzaj !== 'sciana') return [];
  const [a, b] = d.przesla, w = [], miasto = d.brzegi.includes(-1), kosmos = d.brzegi.includes(1), Z = pola.zebra, dodaj = (sektor, pole) => w.push({ sektor, pole });
  for (let i = a; i < b; i++) {
    if (kosmos) { dodaj(i, Z); dodaj(i, Z + 2); dodaj(i, pola.zaklad); }
    if (miasto) { dodaj(i, Z + 1); dodaj(i, Z + 3); dodaj(i, pola.pasaz); for (let k = 0; k < 4; k++) dodaj(i, pola.ogrod + k); }
  }
  // sąsiednie żebro z każdej strony ustępuje zawiniętemu końcowi ściany
  if (kosmos) { dodaj(a - 1, Z + 2); dodaj(b, Z); }
  if (miasto) { dodaj(a - 1, Z + 3); dodaj(b, Z + 1); }
  return w;
}

// ── Punkty na przyszłe misje ──
/** Stanowiska statków: liniowiec na środku pola, prom albo jacht na styku pól (dworzec z molem), a bez mola zatoki przy koronie ściany. */
export function stanowiska21(d) {
  if (d.rodzaj !== 'sciana') return [];
  const w = [];
  if (d.brzegi.includes(1)) {
    for (const p of d.pola) if (p.nr % 3 !== 2) w.push({ rodzaj: 'liniowiec', najdluzszy: 640, s: p.s, bok: W.molo.g0 + 540, z: -442, kurs: 'kosmos' });
    for (const p of d.pola.slice(1)) if (p.nr % 2) w.push({ rodzaj: 'jacht', najdluzszy: 440, s: p.s - d.pole / 2, bok: W.molo.g0 + 440, z: -442, kurs: 'kosmos' });
  } else for (const p of d.pola) if (p.nr % 2) w.push({ rodzaj: 'prom', najdluzszy: 90, s: p.s, bok: -(W.taras.g0 + 40), z: W.taras.z0 + 20, kurs: 'lot' });
  return w.map((q, i) => ({ nr: i + 1, ...q }));
}

/**
 * Nazwane punkty: 'stanowisko:<nr>', 'wejscie:<nr>' (od strony miasta albo mola), 'peron:<nr toru>' (środek krawędzi przy postoju),
 * 'hala', 'zegar'. → { s, bok, z, … } albo null.
 */
export function punktDworca21(d, nazwa) {
  const [co, nr] = String(nazwa).split(':'), i = (+nr || 1) - 1;
  if (d.rodzaj === 'miejski') return { wejscie: { s: d.s, bok: d.bok + 80, z: d.z - 32.8 }, peron: i < 2 ? { s: d.s, bok: d.bok + (i ? 40 : 53), z: d.z + 1, tor: i, poziom: 1 } : { s: d.s, bok: d.bok + 9, z: d.z + 2.1, ekspres: true, poziom: 1 }, hala: { s: d.s, bok: d.bok - 27, z: d.z + 2.1 }, zegar: { s: d.s + 188.4, bok: d.bok + 48.6, z: d.z + 128 } }[co] ?? null;      // g rośnie w głąb miasta, bok ku kanałowi
  if (co === 'stanowisko') return stanowiska21(d)[i] ?? null;
  if (co === 'peron') { const t = d.tory[i]; return t ? { s: t.stoi, bok: t.bok + t.brzeg * 14, z: t.z + W.skrajnia.wysokoscPeronu, tor: t.nr, poziom: t.poziom + 1 } : null; }
  if (co === 'wejscie') { const p = d.pola.filter((q) => q.taras === 'rotunda')[i]; return p ? { s: p.s, bok: d.brzegi.includes(-1) ? -W.taras.g1 : W.molo.g0, z: d.brzegi.includes(-1) ? W.taras.z1 : W.molo.z } : null; }
  if (co === 'hala') return d.brzegi.includes(1) ? { s: (d.od + d.do) / 2, bok: (W.hala.g0 + W.hala.g1) / 2, z: W.hala.z + W.skrajnia.wysokoscPeronu } : null;
  if (co === 'zegar') return d.wieze[i] === undefined ? null : { s: d.wieze[i], bok: d.brzegi[0] * W.wieza.lico, z: W.wieza.zegarZ };
  return null;
}

/** Droga najkrótsza po obwodzie od `s` do dworca: 0 wewnątrz. */
export function odlegloscDworca21(o, d, s) {
  const x = s - o.obwod * Math.round((s - (d.od + d.do) / 2) / o.obwod);
  return x < d.od ? d.od - x : x > d.do ? x - d.do : 0;
}
