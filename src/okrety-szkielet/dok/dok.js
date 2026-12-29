// DOK OKRĘTU GRACZA (moduł czysty rdzenia: bez three, DOM i okna; liczy go worker). Prośba o stanowisko, naprowadzenie, uchwyty i zgaszenie okrętu,
// praca przy nim (naprawa `naprawa.js`, uzbrojenie `uzbrojenie.js`, paliwo `paliwo.js`) i odlot.
//
// Prowadzenie jest to samo co na torze ringu: `prowadz` z `naped/tor.js` daje ciału prędkość i obrót, po których początek modelu stoi w `cel`, a każda oś
// jedzie do swojego celu z własnym sufitem przyspieszenia (`dojedz`), o ile kadłub nie wszedłby przy tym w mury portu (`ring/straz.js`). Tu są osie i fazy.
//
// Fazy (`t.faza`): null → 'naprowadza' (okręt staje na osi doku i wlatuje) → 'osiada' (uchwyty zamykają się, okręt gaśnie) → 'stoi' → 'odpina' (praca
// się kończy, okręt się włącza, uchwyty puszczają) → null. Rezygnacja w powietrzu oddaje stery od razu. Broń, która już wisi, trafia najpierw na
// gniazdo, a dopiero potem puszczają uchwyty. Każde zejście z doku zostawia włączony okręt, który zgasił dok (`zdejmijDok`).
import { POWER_OFF, powerAllowsEngines, powerStateOf, powerUpShip } from '../../game/shipPower.js';
import { resetLotu } from '../lotPlanetarny.js';
import { wyrownajKadlub } from '../obrotKadluba.js';
import { StrazScian } from '../ring/straz.js';
import { napedStoi, pilnujNapedu, postawWPozie, prowadz, przestawiony, zdejmijTor } from '../naped/tor.js';
import { rozkazZasilania, ustawZasilanie } from '../naped/zasilanie.js';
import { NaprawaOkretu, planNaprawy, ZAKRESY_NAPRAWY } from './naprawa.js';
import { krokPaliwa, stanPaliwa, zapowiedzPaliwa } from './paliwo.js';
import { doDoku, miesciSie, wneka, wymiary, zDoku } from './stanowiska.js';
import { WymianaBroni } from './uzbrojenie.js';

export const DOK = Object.freeze({
  // Wymiary, strefy i prędkości prowadzenia należą do stanowiska (`stanowiska.js`), tu jest to, co wspólne.
  kurs: .07,               // [rad] tyle kurs może się różnić od osi przy wlocie
  uchwyty: 5.5, puszcza: 3.6,   // [s] zamykanie i otwieranie uchwytów
  zasieg: 21000            // [m] dalej od stanowiska migawka doku milczy
});
export const BRAK_DROGI_DOKU = 'Automat doku nie ma stąd drogi. Podleć przed bramę.';
export const BLOKADA_DOKU = 'Okręt trzyma dok. Napęd wróci po odlocie.';
export const ZA_DUZY_DO_DOKU = 'Okręt nie mieści się w doku';
const NAPEDY = Object.freeze(['lec', 'warp', 'hiper']);
const DEG = Math.PI / 180, D = DOK, W = wymiary;
const odmowa = (powod) => ({ ok: false, powod });
const zawin = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function utworzDok(miejsca) {
  return { miejsca, m: null, osie: null, faza: null, uchwyt: 0, trzyma: false, okret: null, zgaszony: false, strona: 1, blisko: null, gdzie: { d: 0, b: 0, z: 0 }, odlot: false,
    // `os` — miejsce i prędkości w osiach doku; `p`, `q` i `cel` należą do `prowadz` (wspólne z torem)
    os: null, bylo: null, straz: new StrazScian(), p: [0, 0, 0], q: { x: 0, y: 0, z: 0, w: 1 }, cel: { x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 },
    wyj: { kinematyka: true, duch: true, stery: null, tor: true, lot: false, vx: 0, vy: 0, vz: 0, omega: 0, wx: 0, wy: 0, kat: 0, dysze: { pion: 0, bok: 0, obrot: 0 } },
    naprawa: null, naprawaKoniec: false, plan: null, podpis: NaN, bron: null, bronKoniec: null, oddane: null, paliwo: null };
}

/** Początek modelu okrętu w świecie. */
function poczatek(g, wy) {
  const r = g.model.ramaM, R = r.R, c = g.d.com;
  wy.x = r.o[0] - R[0] * c[0] - R[1] * c[1] - R[2] * c[2]; wy.y = r.o[1] - R[3] * c[0] - R[4] * c[1] - R[5] * c[2]; wy.z = r.o[2] - R[6] * c[0] - R[7] * c[1] - R[8] * c[2];
  return wy;
}
const _o = { x: 0, y: 0, z: 0 }, _d = { d: 0, b: 0 };
const dlugosc = (g) => g.d.obrys.x1 - g.d.obrys.x0;
const wDoku = (w, q) => Math.abs(q.b) < w.polowa && q.d > 0 && q.d < w.wlot && Math.abs(q.z) < w.pion;
/** `q` — miejsce okrętu w osiach stanowiska `m`: czy stąd można poprosić o dok. */
export const wStrefieDoku = (q, m = null) => { const w = W(m), s = w.strefa; return q.d > (w.tylem ? 0 : w.kanal - s[1]) && q.d < w.brama + s[0] && Math.abs(q.b) < s[2] && Math.abs(q.z) < s[3]; };

/** Najbliższy dok i miejsce okrętu w jego osiach. */
function rozpoznaj(t, g) {
  poczatek(g, _o);
  let naj = null, od = Infinity;
  for (const m of t.miejsca) {
    if (t.m && m !== t.m) continue;
    doDoku(m, _o.x, _o.y, _d);
    const q = Math.hypot(_d.d - W(m).postoj, _d.b, _o.z);
    if (q < od) { od = q; naj = m; t.gdzie.d = _d.d; t.gdzie.b = _d.b; t.gdzie.z = _o.z; }
  }
  t.blisko = naj; t.od = od;
}

/**
 * Rozkaz strony: 'miejsca' (lista z `daneDoku` albo null), 'dok' (prośba, rezygnacja albo odlot, zależnie od chwili), 'napraw' (zakres), 'stopNaprawy', 'tankuj',
 * 'stopPaliwa', 'bron' ({ gniazda, bron }), 'stopBroni', 'paliwo' ({ ile 0…1, zuzycie }), 'start' (id stanowiska: gra zaczyna się w jego uchwytach) → { ok, powod? }.
 */
export function rozkazDoku(sc, nazwa, dane) {
  const t = sc.dok, g = sc.gracz;
  if (nazwa === 'miejsca') { if (t) zdejmijDok(sc); sc.dok = dane?.length ? utworzDok(dane) : null; return { ok: true }; }
  if (nazwa === 'paliwo') return stanPaliwa(sc, dane);
  if (!t) return odmowa('Brak doku');
  if (nazwa === 'uszkodz') return uszkodzOkret(sc);
  if (nazwa === 'dok') return t.faza ? odlec(sc, t) : poprosODok(sc, t);
  if (nazwa === 'start') return naStart(sc, t, dane?.id ?? dane);
  if (t.faza !== 'stoi') return odmowa('Okręt nie stoi w doku');
  if (nazwa === 'napraw') {
    if (t.naprawa) return odmowa('Naprawa już trwa');
    t.podpis = NaN; zapowiedz(sc, t, g);      // liczby z tej chwili: coś mogło trafić okręt od ostatniej zapowiedzi
    if (!ZAKRESY_NAPRAWY.includes(dane) || t.plan[dane].czas <= 0) return odmowa('Nie ma czego naprawiać');
    if (t.bron) return odmowa('Najpierw wymiana broni');
    t.naprawa = new NaprawaOkretu(sc, g, dane, (b, wy, o) => podajnik(t, g, b, wy, o));
    return { ok: true, czas: t.naprawa.razem, koszt: t.naprawa.koszt };
  }
  if (nazwa === 'stopNaprawy') { t.naprawa?.przerwij(); return { ok: true }; }
  if (nazwa === 'tankuj') { if (g.paliwo.ile >= g.paliwo.maks) return odmowa('Zbiorniki są pełne'); t.paliwo = { podpiete: t.paliwo?.podpiete ?? 0, leje: true }; return { ok: true }; }
  if (nazwa === 'stopPaliwa') { if (t.paliwo) t.paliwo.leje = false; return { ok: true }; }
  if (nazwa === 'bron') {
    if (!W(t.m).bron) return odmowa('To stanowisko nie ma suwnicy do wymiany broni');
    if (t.naprawa) return odmowa('Najpierw naprawa');
    if (t.bron) return odmowa('Suwnica już pracuje');
    const w = WymianaBroni.przygotuj(sc, g, dane);
    if (!w.ok) return w;
    t.bron = w.praca;
    return { ok: true, czas: w.praca.razem };
  }
  if (nazwa === 'stopBroni') { t.bron?.przerwij(); return { ok: true }; }
  return odmowa('Nieznany rozkaz doku');
}

/** Okręt po bitwie, do próby doku i do narzędzi: wybuch w burcie, seria po pokładzie i wieżach, dziury w rufie. Za każdym razem te same. */
function uszkodzOkret(sc) {
  const g = sc.gracz, W = sc.wnetrznosci, ob = g?.d.obrys; if (!g || g.zniszczony || sc.dok?.faza) return odmowa('Nie teraz');
  const L = ob.x1 - ob.x0, M = g.d.mapa, maly = L < 700, k = maly ? .12 : 1, w = W.stan(g);
  /** Punkt na poszyciu: ułamek długości, ułamek połowy szerokości, w głąb o `gl` m. */
  const punkt = (u, v, gl) => { const i = Math.round(u * (M.W - 1)); let j = Math.round((v * .5 + .5) * (M.H - 1)); while (M.top[j * M.W + i] <= M.bot[j * M.W + i] && j !== M.H >> 1) j += j < M.H >> 1 ? 1 : -1; return [M.x0 + (i + .5) * M.cell, M.y0 + (j + .5) * M.cell, M.top[j * M.W + i] - gl]; };
  if (W.wl) for (const [u, v, r] of [[.27, .72, .036], [.44, -.8, .042], [.61, .55, .034], [.70, -.45, .030], [.86, .3, .026]].slice(0, maly ? 2 : 5)) { const p = punkt(u, v, 14); W._impuls(g, w, p[0], p[1], p[2], r * L, 26000 * k, .95 * r * L, 40, 130, 46); }
  // trafione wieże: co piąta z listy, najwyżej cztery
  const F = g.walka?.def ?? []; let ile = 0;
  for (let i = 1; i < F.length && ile < 4; i += Math.max(3, Math.floor(F.length / 5))) { const q = F[i].p; for (let n = 0; n < (maly ? 2 : 5); n++) sc.strzelM('ciezka', q[0] + 3 * (n - 2), q[1], F[i].gora * (Math.abs(q[2]) + 200), 0, 0, -F[i].gora, g); ile++; }
  for (let i = 0; i < (maly ? 8 : 26); i++) { const p = punkt(.1 + .031 * i, Math.sin(i * 2.4) * .7, 0); sc.strzelM('lekka', p[0], p[1], ob.z1 + 220, 0, 0, -1, g); }
  return { ok: true };
}

function poprosODok(sc, t) {
  const g = sc.gracz;
  if (!g || g.zniszczony || g.model.bodies[0].dead) return odmowa('Okręt zniszczony');
  if (sc.naped?.zajety()) return odmowa('Najpierw zakończ skok albo hipercruise');
  if (sc.tor?.stan || sc.tor?.zam) return odmowa('Okręt trzyma kolej ringu');
  rozpoznaj(t, g);
  if (!miesciSie(g.d.obrys, t.blisko)) return odmowa(ZA_DUZY_DO_DOKU);
  if (!wStrefieDoku(t.gdzie, t.blisko)) return odmowa('Podleć do bramy doku');
  t.m = t.blisko; t.faza = 'naprowadza'; t.okret = g; t.uchwyt = 0; t.odlot = false; t.poza = false;
  przejmij(t, g);
  sc.powrotPlaszczyzny = false;
  return { ok: true, id: t.m.id };
}

/** Początek gry na stanowisku: okręt od razu w zamkniętych uchwytach, zgaszony, z pełnym zapasem i pełnymi zbiornikami. Odlatuje jak po każdym dokowaniu (`odlec`). `caly` w wyniku: nie ma czego naprawiać. */
function naStart(sc, t, id) {
  const g = sc.gracz, m = t.miejsca.find((q) => q.id === id), w = W(m);
  if (!m) return odmowa('Nie ma takiego stanowiska');
  if (!g || g.zniszczony || g.model.bodies[0].dead) return odmowa('Okręt zniszczony');
  if (!miesciSie(g.d.obrys, m)) return odmowa(ZA_DUZY_DO_DOKU);
  zdejmijDok(sc); zdejmijTor(sc);
  if (sc.naped) napedStoi(sc.naped, g);
  resetLotu(sc.planeta21); wyrownajKadlub(sc.lot); sc.lot.obrotZ = 0; sc.lot.vz = 0; sc.powrotPlaszczyzny = false;
  t.m = t.blisko = m; t.od = 0; t.okret = g; t.faza = 'stoi'; t.uchwyt = 1; t.trzyma = t.zgaszony = true; t.odlot = t.poza = false; t.osie = osieLotu(w);
  t.strona = w.tylem ? -1 : 1; t.kursStoi = zawin(m.kat + (t.strona > 0 ? Math.PI : 0)); t.bylo = null; t.straz.od();
  t.os = { d: w.postoj, vd: 0, b: 0, vb: 0, z: 0, vz: 0, psi: 0, vpsi: 0, kat: 0, vkat: 0, fi: 0, vfi: 0 }; t.gdzie.d = w.postoj; t.gdzie.b = t.gdzie.z = 0;
  _cel.t = t; naCel(t.os, t.cel); postawWPozie(g, t.cel); ustawZasilanie(sc, g, false); g.walka?.zasoby.uzupelnij(); if (g.paliwo) g.paliwo.ile = g.paliwo.maks; t.podpis = NaN; zapowiedz(sc, t, g);
  return { ok: true, id: m.id, caly: !(t.plan.wszystko.czas > 0) };
}

/** Stacja bierze stery z prawdziwego położenia i prędkości okrętu, więc nic nie szarpie. */
function przejmij(t, g) {
  const b = g.model.bodies[0], R = g.model.ramaM.R, m = t.m, w = W(m), q = t.gdzie, c = Math.cos(m.kat), s = Math.sin(m.kat);
  // z kosmosu okręt wlatuje dziobem ku planecie, od kanału dziobem w kosmos; w samym doku zostaje tak, jak leci. Do gniazda z jednym wylotem zawsze się cofa.
  t.strona = w.tylem ? -1 : wDoku(w, q) ? (R[0] * c + R[3] * s < 0 ? 1 : -1) : q.d > w.postoj ? 1 : -1; t.osie = osieLotu(w);
  const kurs = Math.atan2(R[3], R[0]), kat = Math.asin(Math.max(-1, Math.min(1, R[6]))), fi = Math.atan2(R[7], R[8]);
  t.kursStoi = zawin(m.kat + (t.strona > 0 ? Math.PI : 0));
  const o = b.angVel, ck = Math.cos(kurs), sk = Math.sin(kurs), vfi = (o.x * ck + o.y * sk) / Math.max(.2, Math.cos(kat));
  t.os = { d: q.d, vd: b.vel.x * c + b.vel.y * s, b: q.b, vb: b.vel.x * s - b.vel.y * c, z: q.z, vz: b.vel.z,
    psi: zawin(kurs - t.kursStoi), vpsi: o.z - vfi * Math.sin(kat), kat, vkat: o.x * sk - o.y * ck, fi, vfi };
  t.bylo = null; t.straz.od();
}

/** Odlot, rezygnacja w powietrzu albo cofnięcie zamykania uchwytów. */
function odlec(sc, t) {
  if (t.faza === 'naprowadza') { zwolnij(sc, t); if (sc.ring) sc.naped?.zatrzymaj?.(); return { ok: true }; }
  t.odlot = true; t.faza = 'odpina';
  t.naprawa?.przerwij(); if (t.paliwo) t.paliwo.leje = false; t.bron?.przerwij();
  return { ok: true };
}

/** Stery wracają do gracza, okręt włączony. */
function zwolnij(sc, t) {
  const g = t.okret;
  if (t.zgaszony && g && !g.zniszczony && powerStateOf(g) === POWER_OFF) powerUpShip(g);
  t.m = null; t.faza = null; t.okret = null; t.os = null; t.trzyma = t.zgaszony = t.odlot = false; t.uchwyt = 0; t.paliwo = null; t.bron = t.bronKoniec = null; t.plan = null; t.podpis = NaN;
}
/** Koniec doku bez odlotu: reset sceny, śmierć albo zmiana okrętu, przestawienie go przez narzędzia. Miejsca zostają. */
export function zdejmijDok(sc) {
  const t = sc.dok;
  if (!t?.faza) return;
  if (t.naprawa && !t.naprawa.gotowa) t.naprawa.porzuc();
  t.naprawa = null; t.naprawaKoniec = false;
  if (t.bron && t.okret === sc.gracz && !sc.gracz.zniszczony) { const z = t.bron.porzuc(); if (z.length) t.oddane = z; }
  zwolnij(sc, t);
}

export const blokadaDoku = (sc, nazwa) => (sc.dok?.faza && NAPEDY.includes(nazwa) ? BLOKADA_DOKU : '');
export const blokadaZasilaniaDoku = (sc, id = null) => (sc.dok?.trzyma && (id === null || id === sc.gracz?.id) ? BLOKADA_DOKU : '');

/** Osie prowadzenia stanowiska: [miejsce, prędkość, cel, sufit prędkości, przyspieszenie, tyle znaczy „na miejscu”, czy to kąt]. */
function osieLotu({ lot: L }) {
  return [['d', 'vd', 0, L.vD, L.aD, .02], ['b', 'vb', 0, L.vB, L.aB, .02], ['z', 'vz', 0, L.vZ, L.aZ, .02],
    ['psi', 'vpsi', 0, L.obrot * DEG, L.aObrot * DEG, 1e-5, true], ['kat', 'vkat', 0, L.obrot * DEG, L.aObrot * DEG, 1e-5, true], ['fi', 'vfi', 0, 4 * L.obrot * DEG, 6 * L.aObrot * DEG, 1e-5, true]];
}
const _cel = { t: null }, _Q = [0, 0, 0];
/** Miejsce w osiach doku → poza początku modelu. */
function naCel(p, wy) { const t = _cel.t; zDoku(t.m, p.d, p.b, wy); wy.z = p.z; wy.kurs = t.kursStoi + p.psi; wy.kat = p.kat; wy.przechyl = p.fi; }

/** Cel naprowadzania: dopóki okręt nie stoi równo na osi, czeka przed bramą albo w kanale. */
function lot(sc, t, g, dt) {
  const p = t.os, w = W(t.m), pol = dlugosc(g) / 2, naOsi = Math.abs(p.b) < w.naOsi && Math.abs(p.z) < w.wysokosc && Math.abs(p.psi) < D.kurs && Math.abs(p.kat) + Math.abs(p.fi) < .12;
  const przed = t.strona > 0 || w.tylem ? w.wlot + pol + w.zapas : w.kanal;
  const wSrodku = Math.abs(p.b) < w.polowa * .8 && Math.abs(p.z) < w.pion && (w.tylem ? p.d < w.wlot : t.strona > 0 ? p.d < przed - 60 : p.d > przed + 700);
  t.osie[0][2] = naOsi || wSrodku ? w.postoj : przed; _cel.t = t; _Q[0] = przed;      // nad murami portu straż prowadzi objazdem: w górę, przed bramę i dopiero tam w dół
  t.droga = t.straz.krok(sc, p, t.osie, naCel, dt, _Q); p.fi = zawin(p.fi);
  // `dojedz` stawia oś dokładnie w celu z zerową prędkością, więc uchwyty nie dociągają okrętu szarpnięciem
  return p.d === w.postoj && p.b === 0 && p.z === 0 && p.psi === 0 && p.kat === 0 && p.fi === 0;
}
/** Dysze manewrowe w obrazie: udziały z przyspieszenia prowadzenia, w osiach kadłuba. */
function dysze(t, dt) {
  const p = t.os, y = t.wyj.dysze, q = t.bylo, L = W(t.m).lot, u = (x) => Math.max(-1, Math.min(1, x));
  if (q) {
    const ad = (p.vd - q[0]) / dt, ab = (p.vb - q[1]) / dt, k = t.strona;      // dziobem ku planecie lewa burta patrzy w +b
    y.pion = u((p.vz - q[2]) / dt / L.aZ); y.bok = u((ab * k * Math.cos(p.psi) + ad * k * Math.sin(p.psi)) / L.aB); y.obrot = u((p.vpsi - q[3]) / dt / (L.aObrot * DEG));
    q[0] = p.vd; q[1] = p.vb; q[2] = p.vz; q[3] = p.vpsi;
  } else { y.pion = y.bok = y.obrot = 0; t.bylo = [p.vd, p.vb, p.vz, p.vpsi]; }
}

/** Skąd brygada bierze części: podajnik w najbliższej wnęce ściany doku (`WNEKI`), w ramie okrętu. */
export function podajnik(t, g, brygada, wy, o = 0) {
  const ob = g.d.obrys, S = W(t.m), N = S.wneki, wz = (t.naprawa?.Z.brygady.length ?? 2 * Math.max(1, Math.round(dlugosc(g) / 600))) / 2, i = brygada % wz, f = (o * .7548776) % 1;
  // w doku stoi początek modelu, a rama okrętu liczy od środka masy
  const c = g.d.com, d = S.postoj - t.strona * (ob.x0 + (ob.x1 - ob.x0) * (i + .5) / wz + c[0]);
  wy[0] = t.strona * (S.postoj - wneka(d, N)) - c[0] + (f - .5) * N.krok / 13; wy[1] = (brygada < wz ? 1 : -1) * N.u - c[1]; wy[2] = N.z + N.krok / 58.5 * ((o * .5698403) % 1) - c[2];
  return wy;
}

const PODPIS = (g) => g.zerwLicz + g.stan.licz.oderwane * 4096 + g.stan.wersjaStanu * 1.7 + (g.wn ? g.wn.kadlub * 7 + g.wn.hp * 1e-3 : 0);
/** Zapowiedź naprawy liczy się od nowa tylko wtedy, gdy zmienił się stan okrętu. */
function zapowiedz(sc, t, g) {
  const p = PODPIS(g);
  if (p === t.podpis || t.naprawa) return;
  t.podpis = p;
  t.plan = { wszystko: planNaprawy(g, sc, 'wszystko'), uklady: planNaprawy(g, sc, 'uklady') };
}

/**
 * Krok przed lotem gracza (zamiast napędu). Zwraca prowadzenie kinematyczne tego samego kształtu co tor albo null, gdy okrętem rządzi gracz.
 */
export function krokDoku(sc, dt) {
  const t = sc.dok, g = sc.gracz;
  t.oddane = null;
  if (!t.faza) { rozpoznaj(t, g); return null; }
  if (g !== t.okret || g.zniszczony || g.model.bodies[0].dead || (t.poza && przestawiony(t, g))) { zdejmijDok(sc); return null; }
  if (!t.poza) { resetLotu(sc.planeta21); wyrownajKadlub(sc.lot); sc.lot.obrotZ = 0; }
  if (sc.naped) pilnujNapedu(sc.naped, g, dt, BLOKADA_DOKU);
  const p = t.os;
  t.wyj.lot = false;
  if (t.faza === 'naprowadza') {
    if (lot(sc, t, g, dt)) { t.faza = 'osiada'; t.trzyma = true; }
    else if (!t.droga) { zwolnij(sc, t); sc.naped?.zatrzymaj?.(BRAK_DROGI_DOKU); return null; }
    dysze(t, dt); t.wyj.lot = powerAllowsEngines(g);
  } else if (t.faza === 'osiada') {
    t.uchwyt = Math.min(1, t.uchwyt + dt / D.uchwyty);
    if (t.uchwyt > .7 && !t.zgaszony) { rozkazZasilania(sc, 'okret', false); t.zgaszony = true; }
    // pełne wyrzutnie i akumulator od razu po zacumowaniu (`walka/zasoby.js`), bez osobnego zlecenia
    if (t.uchwyt === 1 && powerStateOf(g) === POWER_OFF) { t.faza = 'stoi'; g.walka?.zasoby.uzupelnij(); zapowiedz(sc, t, g); }
  } else if (t.faza === 'odpina') {
    const praca = t.naprawa || t.bron || (t.paliwo && t.paliwo.podpiete > 0);
    if (!praca) {
      if (powerStateOf(g) === POWER_OFF) powerUpShip(g);
      if (powerAllowsEngines(g)) t.uchwyt = Math.max(0, t.uchwyt - dt / D.puszcza);
      if (t.uchwyt === 0) { zwolnij(sc, t); sc.lot.vz = 0; return null; }
    }
  } else zapowiedz(sc, t, g);
  _cel.t = t; naCel(p, t.cel);
  t.poza = true; t.gdzie.d = p.d; t.gdzie.b = p.b; t.gdzie.z = p.z;
  return prowadz(sc, t, dt);
}

/** Praca przy okręcie: po kroku silnika, przed pozycjami płyt, żeby zmiany kroku weszły do tej samej migawki. */
export function pracujWDoku(sc, dt) {
  const t = sc.dok, g = t.okret;
  if (!t.faza || !g) return;
  // ostatni krok pracy musi jeszcze pójść migawką: osadzona płyta ma iskry i dźwięk, a zmiana broni trafia do lustra
  if (t.naprawaKoniec) { t.naprawa = null; t.naprawaKoniec = false; t.podpis = NaN; }
  if (t.naprawa?.krok(dt)) t.naprawaKoniec = true;
  if (t.bronKoniec) t.bron = t.bronKoniec = null;
  if (t.bron?.krok(dt)) t.bronKoniec = true;
  if (t.paliwo && krokPaliwa(t.paliwo, g.paliwo, dt)) t.paliwo = null;
}

const _z = [0, 0, 0];
/** Migawka na krok. Bez doku w zasięgu niesie samo „nic”, więc zwykły lot nic nie kosztuje. */
export function zbierzDok(sc) {
  const t = sc.dok, g = sc.gracz, m = t.m ?? t.blisko, q = t.gdzie;
  if (!g || !m || !t.faza && !(t.od < D.zasieg)) return null;
  const S = W(m), V = S.widok, brama = q.d > S.postoj ? S.wlot : S.kanal, wS = wStrefieDoku(q, m), N = t.naprawa, P = t.plan;
  const w = { id: m.id, nazwa: m.nazwa, faza: t.faza, wolne: true, wStrefie: wS, blisko: !!t.faza || wS || (q.d > 0 && q.d < S.brama + V[0] && Math.abs(q.b) < V[1] && Math.abs(q.z) < V[2]),
    odleglosc: t.faza ? Math.abs(q.d - S.postoj) : Math.hypot(q.d - brama, q.b, q.z), uchwyt: t.uchwyt, trzyma: t.trzyma, strona: t.strona, bezBroni: !S.bron, praca: null };
  if (t.faza !== 'stoi' && t.faza !== 'odpina') return w;
  const plan = (p) => (p ? { czas: p.czas, koszt: p.koszt } : { czas: 0, koszt: 0 }), R = P?.wszystko.R;
  w.naprawa = { trwa: !!N && !t.naprawaKoniec, postep: N ? N.postep : 0, czas: N ? N.zostalo : 0, zakres: N?.zakres ?? null, kadlub: g.wn ? g.wn.kadlub : 1, wszystko: plan(P?.wszystko), uklady: plan(P?.uklady),
    zostalo: N ? { ...N.zostaje } : R ? { plyty: R.plyty, belki: R.belekWidocznych, krzywe: R.krzywe.length + R.martwe.length + R.belki.length, wieze: R.wieze, silniki: R.silniki, dysze: R.dysze, rdzen: R.rdzen } : { plyty: 0, belki: 0, wieze: 0, silniki: 0, dysze: 0, rdzen: 0 } };
  w.paliwo = zapowiedzPaliwa(t.paliwo, g.paliwo);
  if (t.bron) w.wymiana = t.bron.stan();
  if (N) w.praca = { zd: N.zd.length ? Float64Array.from(N.zd) : null, brygady: N.praca.map((b) => [b.x, b.y, b.z, b.nx, b.ny, b.nz, N.H.t - b.t, b.rodzaj]), loty: [...N.loty.values()].map((L) => [L.o, L.brygada, L.t / N.H.lot, L.S[0], L.S[1], L.S[2]]) };
  return w;
}
