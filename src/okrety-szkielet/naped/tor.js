// JAZDA NA PLATFORMIE TORU SZYBKIEGO RUCHU (ring Terra Novy; moduł czysty rdzenia). Umowa: docs/nowa-gra/KONTRAKT-tor-w-grze.md.
// Trasę i ruch platformy liczy `src/game/tor21/trasa21.js`, tu okręt gracza siedzi na niej w scenie fizyki: `krokToru` zastępuje
// krok automatu napędu i oddaje prowadzenie kinematyczne tego samego kształtu co `NapedGracza.wyj`.
//
// Ciało dostaje PRĘDKOŚĆ i OBRÓT, nigdy samą pozycję: czytają je rozmycie ruchu, pociski i wieże. Liczą się z różnicy między
// dzisiejszą a następną pozą na torze, więc po kroku silnika okręt stoi dokładnie na osi i błąd się nie zbiera. Na osi leży
// początek modelu, nie środek masy, który wędruje z uszkodzeniami.
//
// Przebieg: 'czeka' (w wyrzutni miasta A uchwyty są otwarte i zamykają się po rozkazie jazdy) → 'jedzie' → 'puszcza' (uchwyty otwierają się przed Koroną, za nią okręt wraca do
// zwykłego lotu, a platforma zwalnia i schodzi pod dno kanału) → null. `trzyma` mówi, czy okrętem rządzi jeszcze tor.
import { PRZESLO_STARTU, RUCH_TORU, utworzTrase21 } from '../../game/tor21/trasa21.js';
import { resetLotu } from '../lotPlanetarny.js';
import { wyrownajKadlub } from '../obrotKadluba.js';
import { NAPED } from './automat.js';
import { macierzToru, punktNaTorze, ustawienieToru } from './torPrzechyl.js';

export const PLATFORMA_TORU = Object.freeze({
  hamowanie: 5000,       // [m/s²] po `przerwij`, przy małej prędkości…
  hamowanieV: .17,       // [1/s] …i rosnące z nią: z 30 km/s 4,2 s, z 90 km/s 8,2 s
  uchwyty: 1.2,          // [s] otwieranie uchwytów, kończy się przy Koronie
  zamykanie: 1.1,        // [s] uchwyty zaciskają się na okręcie, zanim platforma ruszy z wyrzutni
  poziom: 1.6,           // [s] po puszczeniu dysze prostują ostatnie 1,3° pochylenia (cięciwa rampy) łagodnie, nie pełnym ogniem
  zwalnianie: 125,       // [m/s²] pusta platforma po puszczeniu okrętu
  opadanie: 340,         // [m/s²] jej zejście, po `odjazd` jest pod dnem kanału (−2700 m)
  odjazd: 4,             // [s] potem platforma znika z migawki
  przestawienie: 25      // [m] okręt dalej od swojego miejsca ktoś przestawił (narzędzia, taran pokazowy): tor go puszcza
});

export const BLOKADA_TORU = 'Okręt trzyma platforma toru. Warp, hipercruise i TRAVEL TO wrócą po puszczeniu w kanale.';
const NAPEDY = Object.freeze(['lec', 'warp', 'hiper']);

/**
 * Dane rozkazu `tor('trasa', dane)` ze strony: `orbita` i `srodek` z `planOrbity21` (scena), `u` = początek fizyki { X, Y }
 * w scenie, `start` = przęsło platformy, `nad` = początek modelu okrętu nad osią toru [m]: mały okręt leży na niskiej platformie
 * pod nią. Same liczby, bo `orbita` niesie też rzeczy, których `postMessage` nie skopiuje.
 */
export function daneToru(orbita, srodek, u, start = PRZESLO_STARTU, nad = 0, rozjazdy = false) {
  return { r: orbita.r, kat: orbita.kat, krok: orbita.krok, obwod: orbita.obwod,
    x: srodek.x - u.X, y: srodek.y - u.Y, z: 0, start, nad, rozjazdy: rozjazdy ? 1 : 0 };
}

const odmowa = (powod) => ({ ok: false, powod });
const poza = (t, s) => { t.T.poza(s, 0, t.nad, t.cel); t.cel.x += t.x; t.cel.y += t.y; t.cel.z += t.z; return t.cel; };

/** Rozkaz strony: 'trasa' (dane albo null), 'start', 'jedz', 'przerwij' → { ok, powod?, … }. */
export function rozkazToru(sc, nazwa, dane) {
  const t = sc.tor;
  if (nazwa === 'trasa') {
    if (t?.trzyma && t.v > 0) return odmowa('Platforma jedzie');
    if (t) zdejmijTor(sc);
    if (!dane) { sc.tor = null; return { ok: true }; }
    const { r, kat, krok, obwod, x, y, z = 0, start = PRZESLO_STARTU, nad = 0, rozjazdy = 0 } = dane;
    if (![r, kat, krok, obwod, x, y, z, start, nad].every(Number.isFinite) || !(r > 0 && krok > 0 && obwod > 0)) return odmowa('Zła trasa toru');
    const T = utworzTrase21({ r, kat, krok, obwod }, { start, rozjazdy: !!rozjazdy });
    sc.tor = {
      T, x, y, z, nad,                                                  // środek ringu w układzie fizyki, okręt nad osią
      stan: null, s: T.sStart, v: 0, a: 0, czas: 0, zostalo: 0, uchwyt: 0, zjazd: 0,
      trzyma: false, hamuje: false, zaKorona: false, odjazd: 0, okret: null, priorytet: true,
      wybor: 'prosto', q: { x: 0, y: 0, z: 0, w: 1 }, p: [0, 0, 0],      // kierunek na zwrotnicy: 'zjazd' do miasta B albo dalej obwodem
      cel: { x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 },          // miejsce początku modelu po ostatnim kroku
      wyj: { kinematyka: true, duch: true, stery: null, tor: true, vx: 0, vy: 0, vz: 0, omega: 0, wx: 0, wy: 0, kat: 0 }
    };
    return { ok: true, sStart: T.sStart, sKorony: T.sKorony, czas: czasDoKorony(sc.tor, T.sStart, 0) };
  }
  if (!t) return odmowa('Tor nie ma trasy');
  if (nazwa === 'start') return naPlatforme(sc, t);
  if (nazwa === 'priorytet') { t.priorytet = dane !== false; if (t.trzyma) t.zostalo = czasDoKorony(t, t.s, t.v); return { ok: true }; }      // także przed wejściem na platformę
  if (!t.trzyma) return odmowa('Okręt nie stoi na platformie');
  if (nazwa === 'kierunek') { t.wybor = dane === 'zjazd' ? 'zjazd' : 'prosto'; t.zostalo = czasDoKorony(t, t.s, t.v); return { ok: true, wybor: t.wybor }; }
  if (nazwa === 'jedz') {
    if (t.stan === 'puszcza') return odmowa('Uchwyty już się otwierają');
    if (t.stan === 'jedzie' && !t.hamuje) return { ok: true };
    if (t.stan === 'czeka' && t.s === t.T.sStart) t.czas = 0;
    t.stan = 'jedzie'; t.hamuje = false; t.zostalo = czasDoKorony(t, t.s, t.v) + (1 - t.uchwyt) * PLATFORMA_TORU.zamykanie;
    return { ok: true, zostalo: t.zostalo };
  }
  if (nazwa === 'przerwij') {
    if (t.stan === 'puszcza') return odmowa('Uchwyty już się otwierają');
    if (t.stan === 'jedzie') { t.hamuje = true; return { ok: true }; }
    if (!wKanale(t.T, t.s)) return odmowa('Pod okrętem nie ma kanału, uchwyty trzymają');
    t.stan = 'puszcza';
    return { ok: true };
  }
  return odmowa('Nieznany rozkaz toru');
}

/** Tekst odmowy dla napędu podróżnego, gdy okręt trzyma platforma; w innym razie ''. */
export function blokadaToru(sc, nazwa) { return sc.tor?.trzyma && NAPEDY.includes(nazwa) ? BLOKADA_TORU : ''; }

/** Koniec jazdy bez puszczania w kanale: reset sceny, śmierć albo zmiana okrętu, przestawienie. Trasa zostaje. */
export function zdejmijTor(sc) {
  const t = sc.tor;
  if (!t) return;
  t.stan = null; t.trzyma = t.hamuje = t.zaKorona = false; t.okret = null;
  t.v = t.a = t.czas = t.zostalo = t.uchwyt = t.zjazd = t.odjazd = 0;
}

/** Migawka na krok (`migawka.js`): kopia, bo paczka bywa z kilku kroków. */
export function zbierzTor(t) {
  return { stan: t.stan, s: t.s, v: t.v, a: t.a, czas: t.czas, zostalo: t.zostalo, uchwyt: t.uchwyt, trzyma: t.trzyma, hamuje: t.hamuje, zjazd: t.zjazd, wybor: t.wybor };
}

const wKanale = (T, s) => s <= T.sA || s >= T.koniecJazdy(s);

/** Czas do końca jazdy z miejsca `s` i prędkości `v` przy kierunku i pierwszeństwie platformy `t`. */
function czasDoKorony(t, s, v) {
  const st = { s, v, wybor: t.wybor, priorytet: t.priorytet }, dt = 1 / 60;
  let c = 0;
  while (!t.T.krok(st, dt) && c < 600) c += dt;
  return c;
}

function naPlatforme(sc, t) {
  const g = sc.gracz;
  if (!g || g.zniszczony || g.model.bodies[0].dead) return odmowa('Okręt zniszczony');
  if (sc.naped) napedStoi(sc.naped, g);
  resetLotu(sc.planeta21);
  wyrownajKadlub(sc.lot);
  sc.lot.obrotZ = 0;
  sc.powrotPlaszczyzny = false;
  zdejmijTor(sc);
  t.stan = 'czeka'; t.s = t.T.sStart; t.uchwyt = t.s < t.T.sA ? 0 : 1; t.trzyma = true; t.okret = g;
  t.wybor = 'prosto';
  t.zostalo = czasDoKorony(t, t.s, 0) + (1 - t.uchwyt) * PLATFORMA_TORU.zamykanie;
  const c = poza(t, t.s), R = macierzToru(c);
  g.ustawPoze(c.x, c.y, c.z, c.kurs, 0, 0, 0, R);
  // uszkodzony kadłub ma ramę przesuniętą wobec ciała (`ModelSilnik.liczRame`), a `ustawPoze` o tym nie wie
  const h = g.model.ramaM.sh, b = g.model.bodies[0];
  if (h[0] || h[1] || h[2]) {
    b.pos.x -= R[0] * h[0] + R[1] * h[1] + R[2] * h[2];
    b.pos.y -= R[3] * h[0] + R[4] * h[1] + R[5] * h[2];
    b.pos.z -= R[6] * h[0] + R[7] * h[1] + R[8] * h[2];
    g.model.liczRame();
    g.walka?.zapiszRame();
  }
  return { ok: true, zostalo: t.zostalo };
}

function napedStoi(n, g) {
  n.resetuj();
  n._gracz = g;
  n.wyj.kinematyka = n.wyj.duch = false;
  n.wyj.stery = null;
}

// Automat napędu na platformie nie liczy kroku: biegnie tylko jego zegar (komunikaty gasną), a podróż, która mimo blokady
// w rozkazach się zaczęła, kończy się od razu. Inaczej ruszyłaby po puszczeniu.
function pilnujNapedu(n, g, dt) {
  n.czas += dt;
  if (n.komunikat && n.czas - n.komunikat.t > NAPED.komunikatS) n.komunikat = null;
  if (n._startPodrozy || n._zadanie || n.podroz || n.zajety()) { napedStoi(n, g); n._zglos(BLOKADA_TORU); }
}

function przestawiony(t, g) {
  const r = g.model.ramaM, R = r.R, c = g.d.com, q = t.cel;
  const x = r.o[0] - R[0] * c[0] - R[1] * c[1] - R[2] * c[2] - q.x;
  const y = r.o[1] - R[3] * c[0] - R[4] * c[1] - R[5] * c[2] - q.y;
  const z = r.o[2] - R[6] * c[0] - R[7] * c[1] - R[8] * c[2] - q.z;
  return !(x * x + y * y + z * z < PLATFORMA_TORU.przestawienie ** 2);    // także NaN
}

/**
 * Okręt schodzi z rampy z dziobem 1,3° w górze, który już opada (cięciwa). Kąt zadany prowadzi go dalej po paraboli o tym samym tempie
 * początkowym, z wyprzedzeniem o opóźnienie regulatora (tempo / `poziomuj`), więc dysze tylko dociągają. Strzałki pilota mają pierwszeństwo.
 */
function prostujDziob(sc, t) {
  const w = sc.wejscie, u = 1 - t.odjazd / PLATFORMA_TORU.poziom;
  if (!t.cel.kat) return;
  if (w.dziobGora || w.dziobDol || w.beczkaL || w.beczkaP) { t.cel.kat = 0; return; }
  sc.lot.zadanyKat = u > 0 ? t.cel.kat * (u * u - 2 * u / (PLATFORMA_TORU.poziom * 2.5)) : 0;
  if (u <= 0) t.cel.kat = 0;
}

/** Droga platformy w kroku. */
function jazda(t, dt) {
  const T = t.T, P = PLATFORMA_TORU, s0 = t.s, v0 = t.v;
  if (t.stan === 'czeka') return;
  t.czas += dt;
  if (t.hamuje) {
    // w tunelu i na rampie obowiązuje też hamowanie trasy
    t.v = Math.max(0, Math.min(v0 - (P.hamowanie + P.hamowanieV * v0) * dt, T.limit(s0 + v0 * dt)));
    t.s = T.naZwrotnicy(s0, s0 + (v0 + t.v) / 2 * dt, t.wybor);
    if (t.v > 0) return;
    t.hamuje = false; t.stan = t.s >= T.koniecJazdy(t.s) ? 'puszcza' : 'czeka';      // w wyrzutni okręt zostaje na platformie i może ruszyć jeszcze raz
    t.zostalo = czasDoKorony(t, t.s, 0);
    return;
  }
  if (t.stan === 'puszcza' && v0 === 0) { t.uchwyt = Math.max(0, t.uchwyt - dt / P.uchwyty); return; }     // puszczanie na postoju
  if (t.stan === 'jedzie' && t.uchwyt < 1 && v0 === 0) { t.uchwyt = Math.min(1, t.uchwyt + dt / P.zamykanie); t.zostalo = Math.max(0, t.zostalo - dt); return; }
  if (T.krok(t, dt)) t.s = s0 + (v0 + t.v) / 2 * dt;      // trasa przycina drogę do Korony, a przycięty krok to szarpnięcie
  t.zaKorona = s0 >= T.koniecJazdy(s0);
  t.zostalo = Math.max(0, t.zostalo - dt);
  if (t.stan === 'jedzie' && T.koniecJazdy(t.s) - t.s <= (t.v + RUCH_TORU.koniec) / 2 * P.uchwyty) t.stan = 'puszcza';
  if (t.stan === 'puszcza') t.uchwyt = Math.max(0, t.uchwyt - dt / P.uchwyty);
}

/**
 * Krok platformy przed lotem gracza (zamiast `krokNapedu`). Zwraca prowadzenie kinematyczne albo null, gdy okrętem rządzi
 * gracz. Pierwszy wolny krok następuje po pełnym kroku za Koroną: prędkość to wtedy dokładnie 500 m/s w poziomie (dziób
 * wyrównują jeszcze dysze).
 */
export function krokToru(sc, dt) {
  const t = sc.tor, P = PLATFORMA_TORU;
  if (!t.stan) return null;
  if (!t.trzyma) {
    t.odjazd += dt;
    const v = Math.max(0, t.v - P.zwalnianie * dt);
    t.s += (t.v + v) / 2 * dt; t.v = v;
    t.zjazd = P.opadanie * t.odjazd * t.odjazd / 2;
    prostujDziob(sc, t);
    // Mały okręt schodzi z niskiej platformy pod płaszczyzną gry: wraca na nią sam, jak po klawiszu Home (R / F przerywa).
    if (t.odjazd >= P.odjazd) { zdejmijTor(sc); if (t.nad < -PLATFORMA_TORU.przestawienie && !sc.powrotPlaszczyzny) sc.powrotDoPlaszczyzny(); }
    return null;
  }
  const g = sc.gracz, b = g?.model.bodies[0];
  if (!g || g !== t.okret || g.zniszczony || b.dead || przestawiony(t, g)) { zdejmijTor(sc); return null; }
  if (t.stan === 'puszcza' && t.uchwyt <= 0 && (t.zaKorona || t.v === 0)) {
    t.trzyma = false; t.okret = null;
    // środek masy leży za początkiem modelu i przy opadającym dziobie unosił się o 3 m/s: dysze gasiłyby to pełnym błyskiem
    sc.lot.vz = 0;
    wyrownajKadlub(sc.lot); prostujDziob(sc, t);
    return null;
  }
  if (sc.naped) pilnujNapedu(sc.naped, g, dt);
  const v0 = t.v;
  jazda(t, dt);
  t.a = (t.v - v0) / dt;      // przyspieszenie z kroku: czyta je efekt pędu na stronie

  const c = poza(t, t.s), o = t.wyj, D = g.model.D, com = g.d.com, sh = g.model.ramaM.sh;
  // środek ciała, przy którym początek modelu stoi na osi
  const p = punktNaTorze(c, com[0] - sh[0], com[1] - sh[1], com[2] - sh[2], t.p);
  // silnik tłumi prędkości przed całkowaniem (`integrate`), więc dostają zapas dokładnie na to tłumienie
  const kv = Math.exp(D.config.linearDamping * dt) / dt, kw = 2 * Math.exp(D.config.angularDamping * dt) / dt;
  o.vx = (c.x + p[0] - b.pos.x) * kv;
  o.vy = (c.y + p[1] - b.pos.y) * kv;
  o.vz = (c.z + p[2] - b.pos.z) * kv;
  // Obrót między kwaternionami: krok silnika q ← (1 + ½·dt·ω) q daje dokładnie ten kąt, gdy ½·dt·ω = część wektorowa / skalar.
  const q = b.quat, { x: ax, y: ay, z: az, w: aw } = ustawienieToru(c, t.q);
  const qw = aw * q.w + ax * q.x + ay * q.y + az * q.z;
  o.wx = (ax * q.w - aw * q.x - ay * q.z + az * q.y) / qw * kw;
  o.wy = (ay * q.w - aw * q.y - az * q.x + ax * q.z) / qw * kw;
  o.omega = (az * q.w - aw * q.z - ax * q.y + ay * q.x) / qw * kw;
  o.kat = c.kat;
  return o;
}

/** Obrót ciała z prowadzenia toru, zamiast regulatora dysz (`obrocKadlub`): pochylenie na rampie idzie za szyną. */
export function obrotToru(b, wyj) { b.angVel.x = wyj.wx; b.angVel.y = wyj.wy; b.angVel.z = wyj.omega; }
