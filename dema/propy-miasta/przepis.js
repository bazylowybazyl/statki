// Propy miasta — PRZEPIS rozstawienia podwórka osiedla (czysta funkcja, bez three i DOM).
//
//   przepis(ziarno, manifestPropow, manifestPodworka) →
//     { egzemplarze: [{ prop, rodzina, x, y, z, kat, skala, ziarno, moc }], strefy: [...], miejsca: {...}, uwagi: [...] }
//
// Układ: Blendera / manifestów (1 j. = 1 m, +Z góra), początek = środek podwórka, x wschód, y północ. `kat` — obrót
// propa wokół pionu (rad): +X propa (przód) patrzy w (cos kat, sin kat). Przęsło ściany ma `kat` = kierunek do wnętrza,
// więc prop ścienny stawia się z `kat` przęsła / słupa.
//
// Nazwy węzłów i warianty bierze z manifestu: rodzina → lista wariantów (`prop__<rodzina>[-<nr>]`). Na sztywno jest tylko
// przypisanie RODZIN do stref; rodziny, której nie ma w manifeście, przepis po cichu nie stawia (uwaga w wyniku).
//
// Strefy (`strefy`): niskie bryły na posadzce rysowane partią — { typ, ksztalt: 'prost' | 'kolo', x, y, sx, sy, kat, h }.
// Typy: sciezka, plac (kamień w pierścieniach wokół fontanny / środka), plac_zabaw (miękka nawierzchnia), trawnik
// (z krawężnikiem), tech (nawierzchnia techniczna z pasem ostrzegawczym). Wysokości różne o ≥ 1 cm — strefy nachodzące
// na siebie (skrzyżowanie ścieżek, plac na ścieżce) nie walczą o głębię.
//
// Bez nachodzenia: każdy prop ma prostokąt rzutu (`rzut.min/max` z manifestu, obrócony, × skala, + margines); nowy prop
// sprawdza się z przeszkodami (twierdzenie o osi rozdzielającej) i z REZERWAMI (przejścia przed drzwiami, korytarz
// bramy, ścieżki). Prop, który z założenia stoi NA innym (dron na lądowisku, stół w altanie, listwy przy ścieżce), ma
// `test: false`.
import { mulberry32, narzedziaLosu, ziarnoPochodne } from './los.js';

/** Pas obwodowy przy ścianach [m] — wnętrze podwórka zaczyna się dalej. */
export const PAS = 6;
/** Odstęp latarni wzdłuż pasa [m]. */
const ODSTEP_LATARNI = 14;
/** Szansa, że lampa egzemplarza jest „zepsuta” (moc 0 albo 0,3). */
const SZANSA_ZEPSUTEJ = 1 / 15;
/** Rzut zastępczy [x0, y0, x1, y1] dla rodzin, których rzut z manifestu obejmuje część w górze (ramię, korona). */
const RZUT_PRZY_GRUNCIE = Object.freeze({
  latarnia: [-0.35, -0.35, 0.35, 0.35],
  latarnia_halo: [-0.3, -0.35, 0.3, 0.35],
  drzewo: [-1.5, -1.5, 1.5, 1.5],
  maszt: [-0.45, -0.45, 0.45, 0.45]
});
/** Rodziny o okrągłym rzucie — kolizja kołem `rzut.r` wokół kotwicy, nie prostokątem (narożniki kwadratu sięgają dalej). */
const RZUT_KOLISTY = new Set(['fontanna', 'kopula', 'wywietrznik', 'rzezba']);
/** Strefy wnętrza (ćwiartki) — permutuje je ziarno. */
const STREFY_CWIARTEK = Object.freeze(['fontanna', 'zabawa', 'ogrod', 'transport']);
/** Wysokości stref [m] (różne — bez walki o głębię tam, gdzie nachodzą). */
const H_STREFY = Object.freeze({ sciezka: 0.06, sciezka2: 0.07, tech: 0.065, plac: 0.085, plac_zabaw: 0.1, trawnik: 0.12 });

// ------------------------------------------------------------------------------------------------ geometria 2D

function wielokatProstokata(x0, y0, x1, y1, x, y, kat, s) {
  const c = Math.cos(kat), si = Math.sin(kat);
  const pkt = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return pkt.map(([a, b]) => [x + (a * c - b * si) * s, y + (a * si + b * c) * s]);
}
function wielokatKola(x, y, r, n = 10) {
  const w = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; w.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  return w;
}
function rzutNaOs(w, ax, ay) {
  let mn = Infinity, mx = -Infinity;
  for (const p of w) { const d = p[0] * ax + p[1] * ay; if (d < mn) mn = d; if (d > mx) mx = d; }
  return [mn, mx];
}
/** Dwa wielokąty wypukłe nachodzą (oś rozdzielająca). */
function nachodza(a, b) {
  for (const w of [a, b]) {
    for (let i = 0; i < w.length; i++) {
      const p = w[i], q = w[(i + 1) % w.length];
      const ax = -(q[1] - p[1]), ay = q[0] - p[0];
      const [a0, a1] = rzutNaOs(a, ax, ay), [b0, b1] = rzutNaOs(b, ax, ay);
      if (a1 <= b0 || b1 <= a0) return false;
    }
  }
  return true;
}
function pudlo(w) {
  const o = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of w) { o[0] = Math.min(o[0], p[0]); o[1] = Math.min(o[1], p[1]); o[2] = Math.max(o[2], p[0]); o[3] = Math.max(o[3], p[1]); }
  return o;
}

// ------------------------------------------------------------------------------------------------ przepis

/**
 * @param {number} ziarno
 * @param {{ propy: Array<object> }} mp manifest zestawu propów
 * @param {{ wymiary: object, przesla: Array<object>, slupy: Array<object>, brama?: object }} mpod manifest podwórka
 */
export function przepis(ziarno, mp, mpod) {
  const L = narzedziaLosu(mulberry32(ziarnoPochodne(ziarno, 'uklad')));
  const Lmoc = narzedziaLosu(mulberry32(ziarnoPochodne(ziarno, 'zepsute')));
  const Lz = narzedziaLosu(mulberry32(ziarnoPochodne(ziarno, 'ziarna')));
  const uwagi = [];
  const brakujace = new Set();

  // rodzina → warianty (wg numeru)
  const rodziny = new Map();
  for (const p of mp.propy || []) {
    if (!p || typeof p.nazwa !== 'string' || typeof p.rodzina !== 'string' || !p.rzut) continue;
    if (!rodziny.has(p.rodzina)) rodziny.set(p.rodzina, []);
    rodziny.get(p.rodzina).push(p);
  }
  for (const t of rodziny.values()) t.sort((a, b) => (a.wariant || 0) - (b.wariant || 0));
  const jest = (r) => rodziny.has(r);
  function wezel(rodzina, wariant) {
    const t = rodziny.get(rodzina);
    if (!t) { brakujace.add(rodzina); return null; }
    if (Number.isFinite(wariant)) return t.find((p) => p.wariant === wariant) || t[(wariant - 1 + t.length * 8) % t.length];
    return L.wybierz(t);
  }

  const hx = mpod.wymiary.hx, hy = mpod.wymiary.hy;
  const egzemplarze = [];
  const przeszkody = [];       // { w: wielokąt, pudlo }
  const rezerwy = [];          // obszary wolne (przejścia) — { w, pudlo, nazwa }
  const strefy = [];
  const miejsca = {};
  const kandydaciLudzi = [];   // { x, y, kat, waga }

  const dodajPrzeszkode = (w, lista = przeszkody, nazwa = '') => lista.push({ w, pudlo: pudlo(w), nazwa });
  function kolizja(w) {
    const b = pudlo(w);
    for (const lista of [przeszkody, rezerwy]) {
      for (const o of lista) {
        if (b[2] <= o.pudlo[0] || o.pudlo[2] <= b[0] || b[3] <= o.pudlo[1] || o.pudlo[3] <= b[1]) continue;
        if (nachodza(w, o.w)) return true;
      }
    }
    return false;
  }
  const wPodworku = (w, zapas = 0.02) => w.every((p) => Math.abs(p[0]) <= hx + zapas && Math.abs(p[1]) <= hy + zapas);

  /**
   * Stawia egzemplarz rodziny. Opcje: z, skala, wariant, test (sprawdza kolizje, domyślnie true), przeszkoda (zostaje
   * przeszkodą, domyślnie = test), wnetrze (cały rzut w podwórku, domyślnie true), margines [m], rzut [x0, y0, x1, y1].
   * Zwraca egzemplarz albo null (brak rodziny, kolizja, poza podwórkiem).
   */
  function postaw(rodzina, x, y, kat, o = {}) {
    const p = wezel(rodzina, o.wariant);
    if (!p) return null;
    const s = o.skala || 1;
    const test = o.test !== false;
    const m = o.margines ?? 0.2;
    const r = o.rzut || RZUT_PRZY_GRUNCIE[rodzina] || [p.rzut.min[0], p.rzut.min[1], p.rzut.max[0], p.rzut.max[1]];
    const kolo = !o.rzut && RZUT_KOLISTY.has(rodzina) && Number.isFinite(p.rzut.r);
    const w = kolo ? wielokatKola(x, y, p.rzut.r * s + m) : wielokatProstokata(r[0] - m / s, r[1] - m / s, r[2] + m / s, r[3] + m / s, x, y, kat, s);
    const wGol = kolo ? wielokatKola(x, y, p.rzut.r * s) : wielokatProstokata(r[0], r[1], r[2], r[3], x, y, kat, s);
    if (o.wnetrze !== false && !wPodworku(wGol)) return null;
    if (test && kolizja(w)) return null;
    if (o.przeszkoda ?? test) dodajPrzeszkode(wGol);
    let moc = 1;
    const swieci = (p.lampy && p.lampy.length) || p.kategoria === 'swiatlo' || rodzina === 'szyld';
    if (swieci && Lmoc.szansa(SZANSA_ZEPSUTEJ)) moc = Lmoc.szansa(0.5) ? 0 : 0.3;
    const e = { prop: p.nazwa, rodzina, wariant: p.wariant, x, y, z: o.z || 0, kat, skala: s, ziarno: Lz.los(), moc };
    if (o.sciana) e.sciana = o.sciana;          // prop przypięty do ściany — znika razem z nią
    egzemplarze.push(e);
    return e;
  }
  /** Próby postawienia w okolicy punktu (losowe przesunięcia do `rozrzut`). */
  function postawWPoblizu(rodzina, x, y, kat, rozrzut, proby, o = {}) {
    for (let i = 0; i < proby; i++) {
      const dx = i ? L.zakres(-rozrzut, rozrzut) : 0, dy = i ? L.zakres(-rozrzut, rozrzut) : 0;
      const e = postaw(rodzina, x + dx, y + dy, typeof kat === 'function' ? kat() : kat, o);
      if (e) return e;
    }
    return null;
  }
  /** Losowo w prostokącie [x0, x1] × [y0, y1]. */
  function postawWProstokacie(rodzina, x0, x1, y0, y1, proby, o = {}, kat = null) {
    for (let i = 0; i < proby; i++) {
      const e = postaw(rodzina, L.zakres(x0, x1), L.zakres(y0, y1), kat === null ? L.zakres(0, Math.PI * 2) : (typeof kat === 'function' ? kat() : kat), o);
      if (e) return e;
    }
    return null;
  }
  const rezerwuj = (w, nazwa) => dodajPrzeszkode(w, rezerwy, nazwa);
  function strefa(typ, ksztalt, x, y, sx, sy, kat = 0, h = H_STREFY[typ] ?? 0.06) {
    strefy.push({ typ, ksztalt, x, y, sx, sy, kat, h });
  }

  // ---------------------------------------------------------------------------------------------- pas obwodowy
  const ramy = (e) => ({ n: [Math.cos(e.kat), Math.sin(e.kat)], t: [-Math.sin(e.kat), Math.cos(e.kat)] });
  const dlugoscSciany = (sc) => (sc === 'n' || sc === 's' ? 2 * hx : 2 * hy);
  /** Współrzędna wzdłuż ściany (od środka ściany) — do pomijania narożników. */
  const wzdluz = (sc, p) => (sc === 'n' || sc === 's' ? p[0] : p[1]);
  const przesla = Array.isArray(mpod.przesla) ? mpod.przesla : [];
  const slupy = Array.isArray(mpod.slupy) ? mpod.slupy : [];
  const typyPrzesel = (typ) => przesla.filter((q) => q.typ === typ);

  // szyld 3 nad każdym wejściem (pas nad parterem, spód z ≈ 3,95)
  for (const q of typyPrzesel('wejscie')) postaw('szyld', q.p[0], q.p[1], q.kat, { wariant: 3, z: 3.95, test: false, wnetrze: false, sciana: q.sciana });
  // tunel dostaw w przęśle dostaw
  for (const q of typyPrzesel('dostawy')) {
    const e = postaw('tunel_dostaw', q.p[0], q.p[1], q.kat, { test: false, przeszkoda: true, wnetrze: false, sciana: q.sciana });
    if (e) { rezerwuj(wielokatProstokata(3.6, -2.6, 7.5, 2.6, q.p[0], q.p[1], q.kat, 1), 'dojazd tunelu'); miejsca.tunel = { x: q.p[0], y: q.p[1], kat: q.kat }; }
  }
  // przęsła służbowe: paczkomat / skrzynka / automat plecami do ściany (jeden albo dwa obok siebie)
  {
    const zestaw = L.przetasuj(['paczkomat', 'skrzynka', 'automat'].filter(jest));
    let k = 0;
    for (const q of typyPrzesel('sluzbowe')) {
      if (!zestaw.length) break;
      const { n, t } = ramy(q);
      const ile = L.szansa(0.45) ? 2 : 1;
      let przes = ile === 2 ? -1.3 : L.zakres(-0.6, 0.6);
      for (let i = 0; i < ile; i++) {
        const rodzina = zestaw[k++ % zestaw.length];
        const p = wezel(rodzina, 1);
        if (!p) continue;
        const d = -p.rzut.min[0] + 0.04;
        const szer = p.rzut.max[1] - p.rzut.min[1];
        const sAlong = i === 0 ? przes : przes + 1.3 + szer / 2;
        postaw(rodzina, q.p[0] + n[0] * d + t[0] * sAlong, q.p[1] + n[1] * d + t[1] * sAlong, q.kat, { wariant: 1, margines: 0.05 });
        przes = sAlong + szer / 2;
      }
    }
  }
  // kosz przy każdym wejściu
  for (const q of typyPrzesel('wejscie')) {
    const { n, t } = ramy(q);
    const strona = L.szansa(0.5) ? 1 : -1;
    postaw('kosz', q.p[0] + n[0] * 0.6 + t[0] * 2.35 * strona, q.p[1] + n[1] * 0.6 + t[1] * 2.35 * strona, L.zakres(0, 6.28), { margines: 0.05 });
  }
  // szyldy-semafory 1 / 2 na części słupów przy witrynach (spód z ≈ 5,2), kinkiet na co drugim z pozostałych (z ≈ 3,6),
  // hydranty przy 2–3 słupach od wewnątrz
  {
    const przyWitrynie = (s) => przesla.some((q) => q.sciana === s.sciana && q.typ === 'witryna' &&
      Math.hypot(q.p[0] - s.p[0], q.p[1] - s.p[1]) < (q.szer || 5.8) * 0.5 + 1.2);
    const naroznik = (s) => Math.abs(wzdluz(s.sciana, s.p)) > dlugoscSciany(s.sciana) / 2 - 0.5;
    const zSzyldem = new Set();
    for (const s of slupy) {
      if (naroznik(s) || !przyWitrynie(s) || !L.szansa(0.33)) continue;
      if (postaw('szyld', s.p[0], s.p[1], s.kat, { wariant: L.szansa(0.5) ? 1 : 2, z: 5.2, test: false, wnetrze: false, sciana: s.sciana })) zSzyldem.add(s);
    }
    let co = 0;
    for (const s of slupy) {
      if (naroznik(s) || zSzyldem.has(s)) continue;
      if ((co++ & 1) === 0) postaw('kinkiet', s.p[0], s.p[1], s.kat, { z: 3.6, test: false, wnetrze: false, sciana: s.sciana });
    }
    const ileH = L.calk(2, 3);
    let h = 0;
    for (const s of L.przetasuj(slupy)) {
      if (h >= ileH) break;
      if (naroznik(s)) continue;
      const { n, t } = ramy(s);
      const bok = L.szansa(0.5) ? 0.55 : -0.55;
      if (postaw('hydrant', s.p[0] + n[0] * 0.45 + t[0] * bok, s.p[1] + n[1] * 0.45 + t[1] * bok, s.kat, { margines: 0.15 })) h++;
    }
  }
  // ławki przy części witryn (plecami do ściany)
  for (const q of typyPrzesel('witryna')) {
    if (!L.szansa(0.4)) continue;
    const { n, t } = ramy(q);
    const sAlong = L.zakres(-1.2, 1.2);
    const e = postaw('lawka', q.p[0] + n[0] * 1.25 + t[0] * sAlong, q.p[1] + n[1] * 1.25 + t[1] * sAlong, q.kat, { margines: 0.25 });
    if (e) kandydaciLudzi.push({ x: e.x + n[0] * 0.75, y: e.y + n[1] * 0.75, kat: q.kat + Math.PI + L.zakres(-0.5, 0.5), waga: 1 });
  }
  // rezerwy: przejścia przed drzwiami i korytarz bramy (nic na nie nie wejdzie)
  for (const q of przesla) {
    const g = { wejscie: [3.2, 2.6], sluzbowe: [2.2, 1.4], dostawy: [0, 0], brama: [7.2, PAS + 1], witryna: [0, 0] }[q.typ] || [0, 0];
    if (!g[0]) continue;
    rezerwuj(wielokatProstokata(0, -g[0] / 2, g[1], g[0] / 2, q.p[0], q.p[1], q.kat, 1), `przejście ${q.sciana}${q.nr}`);
  }
  // latarnie co ~14 m wzdłuż pasa (ramieniem do środka; wariant jeden na ścianę)
  {
    const sciany = Array.isArray(mpod.sciany) ? mpod.sciany : [];
    for (const sc of sciany) {
      const dl = dlugoscSciany(sc.nazwa);
      const od = -dl / 2 + 9, do_ = dl / 2 - 9;
      const ile = Math.max(1, Math.round((do_ - od) / ODSTEP_LATARNI) + 1);
      const n = sc.normalna, kat = Math.atan2(n[1], n[0]);
      const t = [-n[1], n[0]];
      const wariant = L.szansa(0.5) ? 1 : 2;
      const lico = [sc.srodek[0], sc.srodek[1]];
      for (let i = 0; i < ile; i++) {
        const s = ile === 1 ? 0 : od + ((do_ - od) * i) / (ile - 1);
        let ok = false;
        for (const ds of [0, 1.2, -1.2, 2.4, -2.4]) {
          const x = lico[0] + n[0] * 4.3 + t[0] * (s + ds), y = lico[1] + n[1] * 4.3 + t[1] * (s + ds);
          if (postaw('latarnia', x, y, kat, { wariant, margines: 0.3 })) { ok = true; break; }
        }
        if (!ok && Math.abs(s) > 4) uwagi.push(`latarnia przy ścianie ${sc.nazwa} (s = ${s.toFixed(1)}) — brak miejsca`);
      }
    }
  }
  // brama: rząd słupków w poprzek (od wewnątrz) i tablica obok
  if (mpod.brama) {
    const b = mpod.brama;
    const { n, t } = ramy(b);
    const pol = (b.szer || 5.8) / 2 - 0.5;
    const ile = Math.max(2, Math.round((2 * pol) / 1.2) + 1);
    for (let i = 0; i < ile; i++) {
      const s = -pol + (2 * pol * i) / (ile - 1);
      postaw('slupek', b.p[0] + n[0] * 1.1 + t[0] * s, b.p[1] + n[1] * 1.1 + t[1] * s, b.kat, { test: false, przeszkoda: false });
    }
    const strona = L.szansa(0.5) ? 1 : -1;
    postawWPoblizu('tablica', b.p[0] + n[0] * 2.6 + t[0] * 4.4 * strona, b.p[1] + n[1] * 2.6 + t[1] * 4.4 * strona, b.kat, 0.6, 6, { margines: 0.2 });
    miejsca.brama = { x: b.p[0] + n[0] * 3, y: b.p[1] + n[1] * 3, kat: b.kat };
  }
  // wejście do zbliżenia: pierwsze wejście z szyldem
  {
    const q = typyPrzesel('wejscie')[0];
    if (q) miejsca.wejscie = { x: q.p[0], y: q.p[1], kat: q.kat };
  }

  // ---------------------------------------------------------------------------------------------- wnętrze
  const wx = hx - PAS, wy = hy - PAS;        // pół-wymiary wnętrza
  const POL_SCIEZKI = 1.6;
  // ścieżki: oś bramy (od bramy do pasa północnego) i oś wschód–zachód
  const bramaX = mpod.brama ? mpod.brama.p[0] : 0;
  strefa('sciezka', 'prost', bramaX, (-hy + wy) / 2, 2 * POL_SCIEZKI, hy + wy, 0, H_STREFY.sciezka);
  strefa('sciezka', 'prost', 0, 0, 2 * wx, 2 * POL_SCIEZKI, 0, H_STREFY.sciezka2);
  rezerwuj(wielokatProstokata(-POL_SCIEZKI, -hy, POL_SCIEZKI, wy, bramaX, 0, 0, 1), 'ścieżka N–S');
  rezerwuj(wielokatProstokata(-wx, -POL_SCIEZKI, wx, POL_SCIEZKI, 0, 0, 0, 1), 'ścieżka W–E');
  for (let i = 0; i < 4; i++) {
    const sy = i < 2 ? -1 : 1;
    kandydaciLudzi.push({ x: bramaX + L.zakres(-0.9, 0.9), y: sy * L.zakres(5, wy - 1), kat: sy > 0 ? Math.PI / 2 : -Math.PI / 2, waga: 1, naSciezce: true });
    kandydaciLudzi.push({ x: (i & 1 ? 1 : -1) * L.zakres(6, wx - 2), y: L.zakres(-0.9, 0.9), kat: i & 1 ? 0 : Math.PI, waga: 1, naSciezce: true });
  }

  // ławki łukowe: wariant wybierany z rzutu w manifeście — przy donicy ten, którego łuk mieści się tuż za donicą
  // (najmniejszy promień wewnętrzny ≥ 1,6 m), przy fontannie ten, którego łuk omija misę (promień wewnętrzny ≥ r misy + 0,4)
  const wariantyLuku = (rodziny.get('lawka_luk') || []).slice().sort((a, b) => a.rzut.min[0] - b.rzut.min[0]);
  const lukDonicy = (wariantyLuku.find((p) => p.rzut.min[0] >= 1.6) || wariantyLuku[0] || {}).wariant;
  const lukFontanny = (r) => wariantyLuku.find((p) => p.rzut.min[0] >= r + 0.4) || null;

  // środek: plac w pierścieniach; rzeźba świetlna na osi bramy albo donica z ławkami łukowymi
  const rzezbaNaOsi = jest('rzezba') && L.szansa(0.5);
  {
    const r = 4.4;
    strefa('plac', 'kolo', 0, 0, 2 * r, 2 * r);
    if (rzezbaNaOsi) {
      postaw('rzezba', 0, 0, L.zakres(0, 6.28), { test: false, przeszkoda: true });
    } else {
      const d = postaw('donica', 0, 0, L.zakres(0, 6.28), { wariant: 2, test: false, przeszkoda: true });
      if (d) {
        const a0 = L.zakres(0, 6.28);
        for (let i = 0; i < 2; i++) postaw('lawka_luk', 0, 0, a0 + i * Math.PI + L.zakres(-0.3, 0.3), { wariant: lukDonicy, test: false, przeszkoda: true, margines: 0 });
      }
    }
    rezerwuj(wielokatKola(0, 0, r + 0.3), 'plac środka');
    miejsca.srodek = { x: 0, y: 0 };
  }

  // ćwiartki
  const cwiartki = [];
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const xa = sx * (POL_SCIEZKI + 0.6), xb = sx * wx;
    const ya = sy * (POL_SCIEZKI + 0.6), yb = sy * wy;
    cwiartki.push({ sx, sy, x0: Math.min(xa, xb), x1: Math.max(xa, xb), y0: Math.min(ya, yb), y1: Math.max(ya, yb) });
  }
  for (const q of cwiartki) { q.cx = (q.x0 + q.x1) / 2; q.cy = (q.y0 + q.y1) / 2; q.w = q.x1 - q.x0; q.h = q.y1 - q.y0; }
  const przydzial = L.przetasuj(STREFY_CWIARTEK);
  const BUDUJ = { fontanna: strefaFontanny, zabawa: strefaZabawy, ogrod: strefaOgrodu, transport: strefaTransportu };
  cwiartki.forEach((q, i) => { q.strefa = przydzial[i]; BUDUJ[przydzial[i]](q); });

  // — plac z fontanną: fontanna, 3 ławki łukowe, 4 latarnie halo, donica, kiosk, stół
  function strefaFontanny(q) {
    const R = Math.min(8.4, q.h / 2 - 0.4);
    const fx = q.cx + q.sx * L.zakres(-1, 1.5), fy = q.cy;
    strefa('plac', 'kolo', fx, fy, 2 * R, 2 * R);
    miejsca.fontanna = { x: fx, y: fy };
    // widok z poziomu ulicy: z alejki W–E, po skosie na fontannę i ścianę za nią; ludzie 4–10 m przed kamerą
    {
      const kx = fx - q.sx * 6.5, ky = 0.3 * q.sy;
      const dx = fx - kx, dy = fy - ky, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
      miejsca.ulica = { x: kx, y: ky, z: 1.7, tx: fx + ux * 5, ty: fy + uy * 5, tz: 2.2, fov: 57 };
      for (const [dist, bok] of [[4.5, 1.6], [6.5, -1.8], [8.5, 2.6], [5.5, -2.8], [9.5, -1.2], [7.5, 0.6]]) {
        kandydaciLudzi.push({ x: kx + ux * dist - uy * bok, y: ky + uy * dist + ux * bok, kat: L.zakres(0, 6.28), waga: 5, grupa: 'ulica' });
      }
    }
    postaw('fontanna', fx, fy, L.zakres(0, 6.28), { margines: 0.1 });
    // ławki łukowe (wariant pod fontannę) z kotwicą W ŚRODKU fontanny: 3–4 wokół, z przerwami na dojścia; w przerwach
    // latarnie halo (obręczą do fontanny) i miejsca dla ludzi
    const pF = wezel('fontanna', 1);
    const pLuk = lukFontanny(pF ? pF.rzut.r : 3.5);
    const a0 = L.zakres(0, 6.28);
    const ile = pLuk ? (L.szansa(0.5) ? 3 : 4) : 4;
    if (pLuk) {
      for (let i = 0; i < ile; i++) {
        const a = a0 + (i * Math.PI * 2) / ile;
        postaw('lawka_luk', fx, fy, a, { wariant: pLuk.wariant, margines: 0.05 });
      }
    } else uwagi.push('lawka_luk: brak wariantu omijającego misę fontanny — ławek przy fontannie nie ma');
    const rLuk = pLuk ? pLuk.rzut.max[0] : 5.3;
    const rHalo = Math.min(R - 0.9, rLuk + 1.4);
    for (let i = 0; i < 4; i++) {
      // przerwy między ławkami (dla 3 ławek czwarta latarnia za ławką, poza jej łukiem)
      const a = a0 + (ile === 4 || i < 3 ? ((i + 0.5) * Math.PI * 2) / ile : 0);
      postawWPoblizu('latarnia_halo', fx + Math.cos(a) * rHalo, fy + Math.sin(a) * rHalo, a + Math.PI, 0.4, 8, { margines: 0.2 });
      if (i < ile) {
        const ap = a + L.zakres(-0.12, 0.12), rp = L.zakres(4.3, rLuk - 0.2);
        kandydaciLudzi.push({ x: fx + Math.cos(ap) * rp, y: fy + Math.sin(ap) * rp, kat: ap + Math.PI / 2 + L.zakres(-0.8, 0.8), waga: 2 });
      }
    }
    // kiosk przy placu (okienkiem ku fontannie), stół i donica obok
    const ak = Math.atan2(q.cy + q.sy * 20 - fy, q.cx + q.sx * 30 - fx) + L.zakres(-0.6, 0.6);
    for (let i = 0; i < 10; i++) {
      const a = ak + L.zakres(-0.9, 0.9), d = R + 2.2 + L.zakres(0, 1);
      const x = fx + Math.cos(a) * d, y = fy + Math.sin(a) * d;
      const k = postaw('kiosk', x, y, a + Math.PI, { margines: 0.3 });
      if (k) {
        const kx = Math.cos(a + Math.PI), ky = Math.sin(a + Math.PI);
        kandydaciLudzi.push({ x: x + kx * 3.0, y: y + ky * 3.0, kat: a + L.zakres(-0.3, 0.3), waga: 3 });
        postawWPoblizu('stol', x + kx * 3.4 + -ky * 3.2, y + ky * 3.4 + kx * 3.2, L.zakres(0, 6.28), 1.0, 8, { margines: 0.3 });
        postawWPoblizu('kosz', x - ky * 2.4, y + kx * 2.4, 0, 0.5, 6, { margines: 0.1 });
        break;
      }
    }
    for (let i = 0; i < 12; i++) {
      const a = L.zakres(0, 6.28), d = R + L.zakres(1.4, 3.5);
      if (postaw('donica', fx + Math.cos(a) * d, fy + Math.sin(a) * d, L.zakres(0, 6.28), { margines: 0.3 })) break;
    }
  }

  // — plac zabaw na miękkiej nawierzchni: kopuła, zjeżdżalnia, huśtawka, piaskownica, bujaki, barierka z wejściem,
  //   ławki dookoła, kosz
  function strefaZabawy(q) {
    const w = Math.min(21, q.w - 3.5), h = Math.min(13.5, q.h - 3.6);
    const cx = q.cx + q.sx * L.zakres(-0.5, 0.8), cy = q.cy;
    strefa('plac_zabaw', 'prost', cx, cy, w, h);
    miejsca.plac_zabaw = { x: cx, y: cy };
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
    // barierka wzdłuż obrysu (0,3 m do środka), przerwa na wejście od strony środka podwórka (od ścieżki N–S)
    const bar = wezel('barierka', 1);
    if (bar) {
      const dl = bar.rzut.max[1] - bar.rzut.min[1];
      const krawedzie = [
        { a: [x0, y0], b: [x1, y0], wej: q.sy > 0 }, { a: [x1, y0], b: [x1, y1], wej: false },
        { a: [x1, y1], b: [x0, y1], wej: q.sy < 0 }, { a: [x0, y1], b: [x0, y0], wej: false }
      ];
      // krawędź od strony ścieżki N–S też z wejściem
      krawedzie[q.sx > 0 ? 3 : 1].wej = true;
      for (const k of krawedzie) {
        const dx = k.b[0] - k.a[0], dy = k.b[1] - k.a[1], dk = Math.hypot(dx, dy);
        const ux = dx / dk, uy = dy / dk, nx = -uy, ny = ux;           // nx, ny — do środka (obieg przeciwny do zegara)
        const ile = Math.floor((dk - 0.6) / dl);
        const start = (dk - ile * dl) / 2;
        const przerwa = k.wej ? Math.floor(ile / 2) : -9;
        for (let i = 0; i < ile; i++) {
          if (i === przerwa || i === przerwa - 1) continue;
          const s = start + dl * (i + 0.5);
          postaw('barierka', k.a[0] + ux * s + nx * 0.3, k.a[1] + uy * s + ny * 0.3, Math.atan2(uy, ux) - Math.PI / 2, { test: false, przeszkoda: true });
        }
        if (k.wej) {
          const s = start + dl * (przerwa - 0.0);
          rezerwuj(wielokatProstokata(-1.4, -1.5, 1.4, 1.2, k.a[0] + ux * s, k.a[1] + uy * s, Math.atan2(uy, ux), 1), 'wejście placu zabaw');
          postawWPoblizu('kosz', k.a[0] + ux * (s + 2.2) - nx * 0.7, k.a[1] + uy * (s + 2.2) - ny * 0.7, 0, 0.4, 6, { margines: 0.1 });
        }
      }
    }
    const xi0 = x0 + 1.0, xi1 = x1 - 1.0, yi0 = y0 + 1.0, yi1 = y1 - 1.0;
    // cztery duże urządzenia — każde w swojej komórce siatki 2 × 2 (kolejność z ziarna), dłuższym bokiem wzdłuż X
    const komorki = [];
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const ka = xi0 + ((xi1 - xi0) * i) / 2, kb = xi0 + ((xi1 - xi0) * (i + 1)) / 2;
      const kc = yi0 + ((yi1 - yi0) * j) / 2, kd = yi0 + ((yi1 - yi0) * (j + 1)) / 2;
      komorki.push({ x: (ka + kb) / 2, y: (kc + kd) / 2, w: kb - ka, h: kd - kc });
    }
    const urzadzenia = L.przetasuj([
      ['zjezdzalnia', () => (L.szansa(0.5) ? 0 : Math.PI), -1.3],
      ['kopula', () => L.zakres(0, 6.28), 0],
      ['hustawka', () => (L.szansa(0.5) ? 1 : -1) * Math.PI / 2, 0],
      ['piaskownica', () => (L.szansa(0.5) ? 0 : Math.PI / 2), 0]
    ]);
    const komPrzet = L.przetasuj(komorki);
    urzadzenia.forEach(([rodzina, kat, dx], i) => {
      const k = komPrzet[i];
      for (let p = 0; p < 30; p++) {
        const a = kat();
        const jx = p ? L.zakres(-k.w * 0.18, k.w * 0.18) : 0, jy = p ? L.zakres(-k.h * 0.12, k.h * 0.12) : 0;
        if (postaw(rodzina, k.x + jx + dx * Math.cos(a), k.y + jy, a, { margines: 0.35 })) break;
      }
    });
    const ileB = L.calk(2, 3);
    for (let i = 0; i < ileB; i++) postawWProstokacie('bujak', xi0 + 0.6, xi1 - 0.6, yi0 + 0.6, yi1 - 0.6, 30, { margines: 0.6 });
    for (let i = 0; i < 4; i++) kandydaciLudzi.push({ x: L.zakres(xi0, xi1), y: L.zakres(yi0, yi1), kat: L.zakres(0, 6.28), waga: 2, wnetrzeZabawy: true });
    // ławki dookoła (na zewnątrz barierki, przodem do placu)
    const ileL = L.calk(2, 4);
    let lawki = 0;
    for (let i = 0; i < 30 && lawki < ileL; i++) {
      const bok = L.calk(0, 3);
      let x, y, kat;
      if (bok === 0) { x = L.zakres(x0 + 1.5, x1 - 1.5); y = y0 - 1.0; kat = Math.PI / 2; }
      else if (bok === 1) { x = x1 + 1.0; y = L.zakres(y0 + 1.5, y1 - 1.5); kat = Math.PI; }
      else if (bok === 2) { x = L.zakres(x0 + 1.5, x1 - 1.5); y = y1 + 1.0; kat = -Math.PI / 2; }
      else { x = x0 - 1.0; y = L.zakres(y0 + 1.5, y1 - 1.5); kat = 0; }
      const e = postaw('lawka', x, y, kat, { margines: 0.2 });
      if (e) { lawki++; kandydaciLudzi.push({ x: x - Math.cos(kat) * 0.0 + Math.cos(kat + Math.PI / 2) * 1.4, y: y + Math.sin(kat + Math.PI / 2) * 1.4, kat: kat + L.zakres(-0.4, 0.4), waga: 2 }); }
    }
  }

  // — ogród: trawniki z drzewami, żywopłot, ścieżka z listwami i niskimi lampami, altana ze stołem, ogrody pionowe
  function strefaOgrodu(q) {
    // ścieżka ogrodu wzdłuż dłuższego boku ćwiartki (poziomo), trawniki nad i pod nią
    const sp = 1.0;                                      // pół-szerokość ścieżki ogrodu
    const ys = q.cy + L.zakres(-1.2, 1.2);
    const xA = q.x0 + 0.4, xB = q.x1 - 0.4;
    strefa('sciezka', 'prost', (xA + xB) / 2, ys, xB - xA, 2 * sp, 0, H_STREFY.sciezka);
    rezerwuj(wielokatProstokata(xA, ys - sp, xB, ys + sp, 0, 0, 0, 1), 'ścieżka ogrodu');
    const trawniki = [
      { x0: q.x0 + 0.5, x1: q.x1 - 0.5, y0: q.y0 + 0.5, y1: ys - sp - 0.5 },
      { x0: q.x0 + 0.5, x1: q.x1 - 0.5, y0: ys + sp + 0.5, y1: q.y1 - 0.5 }
    ].filter((t) => t.y1 - t.y0 > 3);
    for (const t of trawniki) strefa('trawnik', 'prost', (t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2, t.x1 - t.x0, t.y1 - t.y0);
    miejsca.ogrod = { x: q.cx, y: ys };
    // listwy świetlne wzdłuż obu brzegów ścieżki i niskie lampy co ~5 m na przemian
    const lis = wezel('listwa', 1);
    if (lis) {
      const dl = lis.rzut.max[0] - lis.rzut.min[0];
      const wariant = L.szansa(0.5) ? 1 : 2;
      for (const s of [-1, 1]) {
        const ile = Math.floor((xB - xA - 0.4) / (dl + 0.25));
        for (let i = 0; i < ile; i++) postaw('listwa', xA + 0.2 + (dl + 0.25) * (i + 0.5), ys + s * (sp - 0.12), 0, { wariant, test: false, przeszkoda: false, z: H_STREFY.sciezka });
      }
    }
    for (let x = xA + 2.5, i = 0; x < xB - 1; x += 5, i++) {
      const s = i & 1 ? 1 : -1;
      postaw('lampa_niska', x, ys + s * (sp + 0.25), 0, { test: false, przeszkoda: true, z: H_STREFY.trawnik });
    }
    for (let i = 0; i < 3; i++) kandydaciLudzi.push({ x: L.zakres(xA + 2, xB - 2), y: ys + L.zakres(-0.4, 0.4), kat: L.szansa(0.5) ? 0 : Math.PI, waga: 2, naSciezce: true });
    // altana ze stołem na większym trawniku, przy niej ogrody pionowe
    const duzy = trawniki.slice().sort((a, b) => (b.y1 - b.y0) - (a.y1 - a.y0))[0];
    if (duzy) {
      const strona = (duzy.y0 + duzy.y1) / 2 > ys ? 1 : -1;     // altana przodem (+X) do ścieżki — obrót do ścieżki
      const katA = strona > 0 ? -Math.PI / 2 : Math.PI / 2;
      const alt = postawWProstokacie('altana', duzy.x0 + 3.6, duzy.x1 - 3.6, (duzy.y0 + duzy.y1) / 2 - 0.3, (duzy.y0 + duzy.y1) / 2 + 0.3, 20, { margines: 0.6, z: H_STREFY.trawnik }, katA);
      if (alt) {
        postaw('stol', alt.x, alt.y, katA + Math.PI / 2, { test: false, przeszkoda: false, z: H_STREFY.trawnik });
        kandydaciLudzi.push({ x: alt.x + Math.cos(katA) * 0.4 + 1.6, y: alt.y + Math.sin(katA) * 0.4, kat: Math.PI, waga: 2, z: H_STREFY.trawnik });
        const ileO = L.calk(2, 3);
        let o = 0;
        for (let i = 0; i < 30 && o < ileO; i++) {
          const a = L.zakres(0, 6.28), d = L.zakres(4.2, 5.6);
          if (postaw('ogrod_pionowy', alt.x + Math.cos(a) * d, alt.y + Math.sin(a) * d, L.zakres(0, 6.28), { margines: 0.4, z: H_STREFY.trawnik })) o++;
        }
      }
    }
    // rzeźba świetlna (gdy nie stoi na osi bramy) — akcent na trawniku przy ścieżce
    if (!rzezbaNaOsi && duzy) postawWProstokacie('rzezba', duzy.x0 + 2, duzy.x1 - 2, duzy.y0 + 2, duzy.y1 - 2, 30, { margines: 0.8, z: H_STREFY.trawnik });
    // żywopłot wzdłuż zewnętrznych krawędzi trawników (od strony pasa obwodowego)
    for (const t of trawniki) {
      const yZew = Math.abs(t.y0) > Math.abs(t.y1) ? t.y0 + 0.6 : t.y1 - 0.6;
      if (Math.abs(yZew - ys) < 3) continue;
      for (let x = t.x0 + 2.4; x < t.x1 - 2.2; x += 4.4) {
        if (L.szansa(0.15)) continue;
        postaw('zywoplot', x, yZew, Math.PI / 2, { margines: 0.05, z: H_STREFY.trawnik });
      }
    }
    // drzewa: luźny rozkład z odrzucaniem (odstęp z rzutu pnia z marginesem), różne warianty, obrót i skala 0,85–1,2
    for (const t of trawniki) {
      const cel = Math.max(1, Math.round(((t.x1 - t.x0) * (t.y1 - t.y0)) / 38));
      let n = 0;
      for (let i = 0; i < cel * 25 && n < cel; i++) {
        const e = postaw('drzewo', L.zakres(t.x0 + 1.6, t.x1 - 1.6), L.zakres(t.y0 + 1.6, t.y1 - 1.6), L.zakres(0, 6.28),
          { skala: L.zakres(0.85, 1.2), margines: 0.9, z: H_STREFY.trawnik });
        if (e) n++;
      }
    }
  }

  // — narożnik transportu i techniki: lądowisko z dronem, stacja ładowania, maszt, wywietrzniki, sortownia, roboty
  function strefaTransportu(q) {
    const w = q.w - 1.6, h = q.h - 1.6;
    strefa('tech', 'prost', q.cx, q.cy, w, h);
    miejsca.transport = { x: q.cx, y: q.cy };
    // lądowisko w zewnętrznym narożniku ćwiartki
    const pl = wezel('ladowisko', 1);
    const rl = pl ? pl.rzut.max[0] : 4.5;
    const lx = q.cx + q.sx * (w / 2 - rl - 0.8), ly = q.cy + q.sy * (h / 2 - rl - 0.8);
    const lad = postaw('ladowisko', lx, ly, Math.round(L.zakres(0, 3)) * (Math.PI / 2), { margines: 0.3, z: H_STREFY.tech });
    if (lad) {
      postaw('dron', lx + L.zakres(-0.6, 0.6), ly + L.zakres(-0.6, 0.6), L.zakres(0, 6.28), { test: false, przeszkoda: false, z: H_STREFY.tech + 0.22 });
      miejsca.ladowisko = { x: lx, y: ly };
      // stacja ładowania obok lądowiska (w stronę środka ćwiartki)
      postawWPoblizu('stacja_ladowania', lx - q.sx * (rl + 2.4), ly, q.sx > 0 ? 0 : Math.PI, 0.8, 10, { margines: 0.4, z: H_STREFY.tech });
    }
    const kraw = (o) => ({ ...o, z: H_STREFY.tech });
    postawWProstokacie('maszt', q.x0 + 1, q.x1 - 1, q.y0 + 1, q.y1 - 1, 40, kraw({ margines: 0.5 }));
    for (let i = 0; i < 2; i++) postawWProstokacie('wywietrznik', q.x0 + 1.5, q.x1 - 1.5, q.y0 + 1.5, q.y1 - 1.5, 40, kraw({ margines: 0.6 }), () => Math.round(L.zakres(0, 3)) * (Math.PI / 2));
    const sor = postawWProstokacie('sortownia', q.x0 + 1.5, q.x1 - 1.5, q.y0 + 2.8, q.y1 - 2.8, 40, kraw({ margines: 0.6 }), () => (L.szansa(0.5) ? 0 : Math.PI));
    if (sor) postawWPoblizu('kosz', sor.x + Math.cos(sor.kat) * 1.4, sor.y + Math.sin(sor.kat) * 1.4 + 2.9, 0, 0.5, 8, kraw({ margines: 0.1 }));
    const ileR = 2;
    for (let i = 0; i < ileR; i++) postawWProstokacie('robot', q.x0 + 1, q.x1 - 1, q.y0 + 1, q.y1 - 1, 40, kraw({ margines: 0.4 }));
    kandydaciLudzi.push({ x: q.cx + L.zakres(-3, 3), y: q.cy + L.zakres(-2, 2), kat: L.zakres(0, 6.28), waga: 1, z: H_STREFY.tech });
  }

  // ---------------------------------------------------------------------------------------------- ludzie (skala)
  {
    const ile = L.calk(10, 14);
    const wGrupie = new Map();
    /** Wysokość najwyższej strefy pod punktem (człowiek stoi na ścieżce / placu, nie w nim). */
    const zStrefy = (x, y) => {
      let z = 0;
      for (const s of strefy) {
        const lx = x - s.x, ly = y - s.y;
        const w = s.ksztalt === 'kolo' ? Math.hypot(lx, ly) <= s.sx / 2 : Math.abs(lx) <= s.sx / 2 && Math.abs(ly) <= s.sy / 2;
        if (w) z = Math.max(z, s.h);
      }
      return z;
    };
    const kand = L.przetasuj(kandydaciLudzi).sort((a, b) => b.waga - a.waga + (L.los() - 0.5) * 1.5);
    let n = 0;
    for (const k of kand) {
      if (n >= ile) break;
      if (k.grupa && (wGrupie.get(k.grupa) || 0) >= 3) continue;
      const z = k.z ?? zStrefy(k.x, k.y);
      // ludzie mogą stać na ścieżkach i w rezerwach przejść — sprawdzane tylko z przeszkodami
      const p = wezel('czlowiek');
      if (!p) break;
      const w = wielokatProstokata(p.rzut.min[0] - 0.15, p.rzut.min[1] - 0.15, p.rzut.max[0] + 0.15, p.rzut.max[1] + 0.15, k.x, k.y, k.kat, 1);
      if (!wPodworku(w, -0.3)) continue;
      let zle = false;
      const b = pudlo(w);
      for (const o of przeszkody) {
        if (b[2] <= o.pudlo[0] || o.pudlo[2] <= b[0] || b[3] <= o.pudlo[1] || o.pudlo[3] <= b[1]) continue;
        if (nachodza(w, o.w)) { zle = true; break; }
      }
      if (zle) continue;
      dodajPrzeszkode(wielokatProstokata(p.rzut.min[0], p.rzut.min[1], p.rzut.max[0], p.rzut.max[1], k.x, k.y, k.kat, 1));
      if (k.grupa) wGrupie.set(k.grupa, (wGrupie.get(k.grupa) || 0) + 1);
      egzemplarze.push({ prop: p.nazwa, rodzina: 'czlowiek', wariant: p.wariant, x: k.x, y: k.y, z: z || 0, kat: k.kat, skala: 1, ziarno: Lz.los(), moc: 1 });
      n++;
    }
    if (n < 10 && jest('czlowiek')) uwagi.push(`ludzi tylko ${n} (za mało miejsc)`);
  }

  for (const r of brakujace) uwagi.push(`rodzina „${r}” — brak w manifeście (pominięta)`);
  const znane = new Set(['kosz', 'sortownia', 'latarnia', 'latarnia_halo', 'lampa_niska', 'listwa', 'kinkiet', 'lawka', 'lawka_luk', 'stol', 'donica', 'zywoplot', 'drzewo', 'ogrod_pionowy', 'kopula', 'zjezdzalnia', 'hustawka', 'altana', 'stacja_ladowania', 'ladowisko', 'dron', 'robot', 'fontanna', 'automat', 'kiosk', 'paczkomat', 'tablica', 'szyld', 'wywietrznik', 'skrzynka', 'maszt', 'tunel_dostaw', 'slupek', 'barierka', 'czlowiek', 'piaskownica', 'bujak', 'hydrant', 'rzezba']);
  for (const r of rodziny.keys()) if (!znane.has(r)) uwagi.push(`rodzina „${r}” z manifestu nie ma miejsca w przepisie (nie stoi)`);
  return { egzemplarze, strefy, miejsca, uwagi, przydzial: cwiartki.map((q) => ({ sx: q.sx, sy: q.sy, strefa: q.strefa })) };
}
