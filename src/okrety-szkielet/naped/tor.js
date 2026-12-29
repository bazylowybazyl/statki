// JAZDA NA PLATFORMIE TORU SZYBKIEGO RUCHU (ring Terra Novy; moduł czysty rdzenia). Umowa: docs/nowa-gra/KONTRAKT-tor-w-grze.md.
// Trasę i ruch platformy liczy `src/game/tor21/trasa21.js`, tu okręt gracza siedzi na niej w scenie fizyki: `krokToru` zastępuje
// krok automatu napędu i oddaje prowadzenie kinematyczne tego samego kształtu co `NapedGracza.wyj`.
//
// Ciało dostaje PRĘDKOŚĆ i OBRÓT, nigdy samą pozycję: czytają je rozmycie ruchu, pociski i wieże. Liczą się z różnicy między
// dzisiejszą a następną pozą na torze, więc po kroku silnika okręt stoi dokładnie na osi i błąd się nie zbiera. Na osi leży
// początek modelu, nie środek masy, który wędruje z uszkodzeniami.
//
// Przebieg: 'czeka' (w wyrzutni miasta A uchwyty są otwarte i zamykają się po rozkazie jazdy) → 'jedzie' → 'puszcza' (uchwyty otwierają się przed Koroną, za nią okręt wraca do
// zwykłego lotu, a pusta platforma zjeżdża szyną pod dno kanału, `t.pusta`) → null. Na obwodzie koniec jazdy jest przed Bramą miasta A (`T.koniecJazdy`). `trzyma` mówi, czy okrętem rządzi jeszcze tor.
//
// ZASILANIE: okręt jedzie wyłączony na mocy platformy. Gaśnie z zamykaniem uchwytów, platforma rusza po zgaszeniu, a rozruch zaczyna się
// `PLATFORMA_TORU.rozruch` sekund przed Koroną, więc stery wracają do okrętu, który już pracuje. Każde zejście z platformy zostawia go włączonym.
//
// Do platformy prowadzą zamówienie i kolejka (`dokowanieToru.js`, `kolejkaToru.js`) na stacji w wyrzutni miasta A albo, z rozjazdami, przy Koronie miasta B
// (`stacjeToru.js`; `t.st` — stacja, przy której jest okręt). Z B platforma wraca tą samą szyną pod Bramę miasta A.
//
// SIEĆ (`dane.siec`, `src/game/tor21/siec21.js`): dochodzą stacje na lewym pokładzie miasta A, tor główny pod nim i powrót do kanału przy porcie. Cel wybiera zamówienie (`t.dokad`: 'PN' —
// Palma Nova, 'dookola'), a na zwrotnicach rozkaz `kierunek`. Każda kolejka w zasięgu wzroku jeździ, nie tylko ta, przy której stoi gracz.
import { POKLAD_LEWY } from '../../game/ringStocznia/lewa21.js';
import { PRZESLO_STARTU, RUCH_TORU, naObwodzie, utworzTrase21 } from '../../game/tor21/trasa21.js';
import { CELE_Z_LADEM, celKolei, nastepnaZwrotnica, orbitaZLiczb, sprawdzWyjscie, utworzTraseSieci21 } from '../../game/tor21/siec21.js';
import { lagodnie } from '../../game/tor21/obwod21.js';
import { ENGINE_IGNITION, engineIgnitionDuration, engineStateOf } from '../../game/engineIgnition.js';
import { POWER_OFF, POWER_ON, SHIP_POWER_TUNE, powerAllowsEngines, powerStateOf, powerUpShip } from '../../game/shipPower.js';
import { resetLotu } from '../lotPlanetarny.js';
import { wyrownajKadlub } from '../obrotKadluba.js';
import { NAPED } from './automat.js';
import { DOKOWANIE, czasNadMiejsce, krokDokowania, miejsceOkretu, rezygnujZPlatformy, szukajMiejsca, unies, wStrefie, zamowPlatforme } from './dokowanieToru.js';
import { kadlubDokowania } from './dokowaniePokladu.js';
import { KOLEJKA_TORU, POL_STATKU, prawoPrzejazdu } from './kolejkaToru.js';
import { nowyRuch } from './ruchOsi.js';
import { czasPustej, najblizszaStacja, poRingu, utworzStacje, zajetaSzyna } from './stacjeToru.js';
import { rozkazZasilania, ustawZasilanie } from './zasilanie.js';
import { macierzToru, punktNaTorze, ustawienieToru } from './torPrzechyl.js';

export const PLATFORMA_TORU = Object.freeze({
  hamowanie: 5000,       // [m/s²] po `przerwij`, przy małej prędkości…
  hamowanieV: .17,       // [1/s] …i rosnące z nią: z 30 km/s 4,2 s, z 90 km/s 8,2 s
  uchwyty: 1.2,          // [s] otwieranie uchwytów, kończy się przy Koronie
  zamykanie: 1.1,        // [s] uchwyty zaciskają się na okręcie, zanim platforma ruszy z wyrzutni
  poziom: 1.6,           // [s] po puszczeniu dysze prostują ostatnie 1,3° pochylenia (cięciwa rampy) łagodnie, nie pełnym ogniem
  odjazd: 4,             // [s] po puszczeniu klej i kamera uznają przejazd za skończony
  zejscie: Object.freeze({ czas: 3.5, nad: 420 }), // po rozruchu, na postoju na lądzie, w pionie platformy
  // Pusta platforma za Koroną (`trasa.osPustej`): jedzie z okrętem, aż szyna opadnie mu spod kadłuba, hamuje, zjeżdża otworem w dnie i znika pod miastem.
  pusta: Object.freeze({ zwloka: 1.6, hamowanie: 160, wolno: 220, rozped: 45, szybko: 620, doZjazdu: 2600, zamyka: 4, uchwyty: 2.4, postoj: 6, znika: 6500, staje: 2800, lagodnie: 63, odjazdZKonca: 60 }),
  rozruch: Math.max(SHIP_POWER_TUNE.startupTime, SHIP_POWER_TUNE.startupTime * SHIP_POWER_TUNE.enginesAt + engineIgnitionDuration()) + .6,   // [s] przed Koroną okręt się włącza
  // Po obwodzie (`ustawNaOs`): zsuwanie ku osi kanału [m/s], ułamek ciągu bocznego, [m], [m]; `nad` — przelot nad statkami kolejki: ich wierzch nad szyną [m],
  // prześwit pod kadłubem [m], ile za końcem kolejki okręt wraca na płaszczyznę gry [m], jak dokładnie trzyma wysokość [m], dysze pionowe [m/s²]
  naOs: Object.freeze({ v: 120, zapas: .6, blisko: 40, najdalej: 2600, nad: Object.freeze({ wierzch: 10, luz: 90, za: 2500, celnie: 25, a: 240 }) }),
  przestawienie: 25      // [m] okręt dalej od swojego miejsca ktoś przestawił (narzędzia, taran pokazowy): tor go puszcza
});

export const BLOKADA_TORU = 'Okręt trzyma platforma toru. Warp, hipercruise i TRAVEL TO wrócą po puszczeniu w kanale.';
export const BLOKADA_CELU = 'TRAVEL TO nie wlatuje do ringu. Leć do ringu, dalej prowadzi znacznik stacji.';
export const BLOKADA_ZASILANIA = 'Okręt jedzie na mocy platformy. Zasilanie wróci przed miastem.';
const NAPEDY = Object.freeze(['lec', 'warp', 'hiper']);

/**
 * Dane rozkazu `tor('trasa', dane)` ze strony: `orbita` i `srodek` z `planOrbity21` (scena), `u` = początek fizyki { X, Y }
 * w scenie, `start` = przęsło platformy, `nad` = początek modelu okrętu nad osią toru [m]: mały okręt leży na niskiej platformie
 * pod nią. Same liczby, bo `orbita` niesie też rzeczy, których `postMessage` nie skopiuje. `okret` { pod, pol } — wysokość platformy
 * względem osi i połowa jej długości (dla kolejki). `siec` — kolej w mieście A (stacja PORT i dalsze); działa z rozjazdami i z przerwą w ringu.
 */
export function daneToru(orbita, srodek, u, start = PRZESLO_STARTU, nad = 0, rozjazdy = false, okret = {}, siec = false, lad = !!orbita.ladRingu) {
  return { ...(siec && rozjazdy && orbita.przerwa ? { siec: { liczba: orbita.liczba, przerwa: { od: orbita.przerwa.od, do: orbita.przerwa.do }, lad } } : null), r: orbita.r, kat: orbita.kat, krok: orbita.krok, obwod: orbita.obwod,
    x: srodek.x - u.X, y: srodek.y - u.Y, z: 0, start, nad, rozjazdy: rozjazdy ? 1 : 0, pod: okret.pod ?? 0, pol: okret.pol ?? 925 };
}

const odmowa = (powod) => ({ ok: false, powod });
/** Tyle przed zwrotnicą kierunek jest już zamknięty [s]: iglica musi zdążyć. */
const ZAMKNIETA = 2.9;
const poza = (t, s) => {
  const Z = PLATFORMA_TORU.zejscie;
  t.T.poza(s, 0, t.nad + Z.nad * lagodnie(t.unoszenie / Z.czas), t.cel);
  t.cel.x += t.x; t.cel.y += t.y; t.cel.z += t.z; return t.cel;
};
const naGlownym = (t) => t.T.odcinek(t.s) === t.T.siec?.lad?.glowny;

/**
 * Rozkaz strony: 'trasa' (dane albo null), 'start', 'jedz', 'przerwij', a przy stacji 'gracz' ({ wojskowy, reputacja }), 'zamow' i 'rezygnuj'
 * → { ok, powod?, … }.
 */
export function rozkazToru(sc, nazwa, dane) {
  const t = sc.tor;
  if (nazwa === 'trasa') {
    if (t?.trzyma && t.v > 0) return odmowa('Platforma jedzie');
    if (t) zdejmijTor(sc);
    if (!dane) { sc.tor = null; return { ok: true }; }
    const { r, kat, krok, obwod, x, y, z = 0, start = PRZESLO_STARTU, nad = 0, rozjazdy = 0, pod = 0, pol = 925, siec = null } = dane;
    if (![r, kat, krok, obwod, x, y, z, start, nad, pod, pol].every(Number.isFinite) || !(r > 0 && krok > 0 && obwod > 0)) return odmowa('Zła trasa toru');
    if (siec && !(siec.liczba > 0 && siec.przerwa?.do > siec.przerwa.od)) return odmowa('Zła trasa toru');
    const T = siec ? utworzTraseSieci21(orbitaZLiczb({ r, kat, krok, obwod, ...siec }), { start, lad: !!siec.lad }) : utworzTrase21({ r, kat, krok, obwod }, { start, rozjazdy: !!rozjazdy }), stacje = start === PRZESLO_STARTU ? utworzStacje(T, { pol, pod }) : [];      // bez startu w wyrzutni (narzędzia) stacji nie ma
    sc.tor = {
      T, x, y, z, nad, pol,                                             // środek ringu w układzie fizyki, okręt nad osią, połowa jego platformy
      stan: null, s: T.sStart, v: 0, a: 0, czas: 0, zostalo: 0, uchwyt: 0, unoszenie: 0,
      trzyma: false, hamuje: false, zaKorona: false, odjazd: 0, okret: null, pusta: null, priorytet: true,
      wybor: 'zjazd', q: { x: 0, y: 0, z: 0, w: 1 }, p: [0, 0, 0],      // kierunek na zwrotnicy: 'zjazd' do Palma Nova albo 'prosto', dalej obwodem
      wyjscie: 'port', dokad: T.siec ? t?.dokad === 'lad' && !T.siec.lad ? 'PN' : t?.dokad ?? CELE_Z_LADEM[0].id : null, klucze: t?.klucze ?? [],      // sieć: gdzie zejść z pasa powrotnego, cel podróży, co otwiera ukryte zjazdy
      zgaszony: false, obudzony: false, zapina: false, odpina: false,   // zasilanie i uchwyty: co tor zrobił z okrętem
      klient: t?.klient ?? { wojskowy: 1 }, prawo: null, zam: null, prowadzi: false, gdzie: { s: 0, y: 0, z: 0, psi: 0, kat: 0, fi: 0 }, od: Infinity, zaslania: false, pomoc: { z: 0, kat: 0 },
      stacje, st: stacje[0] ?? null, kadlub: null, czyj: null, naRingu: 0,
      wez: T.siec && stacje.length ? { wolno: false, slot: NaN, odcinek: '', powod: '', wKanale: false, najblizej: { s: 0, odleglosc: 0, nazwa: '' } } : null, probny: nowyRuch(), lot: 0, lotZa: 0,      // miejsce wezwania i zapowiedź drogi nad nie
      cel: { x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 },                // miejsce początku modelu po ostatnim kroku
      naOs: false, kuOsi: { kinematyka: false, duch: false, tor: false, stery: {}, kat: 0 },      // po obwodzie okręt zsuwa się na oś kanału (`ustawNaOs`)
      wyj: { kinematyka: true, duch: true, stery: null, tor: true, vx: 0, vy: 0, vz: 0, omega: 0, wx: 0, wy: 0, kat: 0 }
    };
    return { ok: true, sStart: T.sStart, sKorony: T.sKorony, czas: czasDoKorony(sc.tor, T.sStart, 0) };
  }
  if (!t) return odmowa('Tor nie ma trasy');
  if (nazwa === 'start') {
    if (typeof dane !== 'number') return naPlatforme(sc, t, t.T.sStart);
    const q = t.T.odcinek(dane);
    if (!q.lad || !(dane >= q.s0 && dane < q.s0 + q.dl)) return odmowa('Nie ma tu platformy');
    return naPlatforme(sc, t, dane);
  }
  if (nazwa === 'gracz') { t.klient = dane ?? {}; return { ok: true }; }
  if (nazwa === 'zamow') {
    if (T0(t) && dane?.cel !== undefined) { if (!celKolei(dane.cel) || dane.cel === 'lad' && !T0(t).lad) return odmowa('Nie ma takiego celu'); t.dokad = dane.cel; }
    return zamowPlatforme(sc, t, dane);
  }
  if (nazwa === 'rezygnuj') return rezygnuj(sc, t);
  if (nazwa === 'priorytet') { t.priorytet = dane !== false; if (t.trzyma) t.zostalo = czasDoKorony(t, t.s, t.v); return { ok: true }; }      // także przed wejściem na platformę
  if (!t.trzyma) return odmowa('Okręt nie stoi na platformie');
  if (nazwa === 'kierunek' && T0(t)) return kierunekSieci(t, dane);
  if (nazwa === 'kierunek') { t.wybor = dane === 'zjazd' ? 'zjazd' : 'prosto'; t.zostalo = czasDoKorony(t, t.s, t.v); return { ok: true, wybor: t.wybor }; }
  if (nazwa === 'jedz') {
    if (t.stan === 'puszcza' || t.odpina) return odmowa('Uchwyty już się otwierają');
    if (t.stan === 'jedzie' && !t.hamuje) return { ok: true };
    if (naStacji(t) && !t.st.kol.wolna()) return odmowa('Tor zajęty');
    if (t.stan === 'czeka' && t.s === (t.st?.slot ?? t.T.sStart)) t.czas = 0;
    if (!t.obudzony) zgas(sc, t);
    t.stan = 'jedzie'; t.hamuje = t.zapina = false; t.zostalo = czasDoKorony(t, t.s, t.v) + postoj(t);
    return { ok: true, zostalo: t.zostalo };
  }
  if (nazwa === 'przerwij') {
    if (t.stan === 'puszcza') return odmowa('Uchwyty już się otwierają');
    if (t.stan === 'jedzie') { t.hamuje = true; return { ok: true }; }
    if (naStacji(t)) return rezygnuj(sc, t);
    if (naGlownym(t) && t.T.odcinek(t.s).wTunelu(t.s - t.T.odcinek(t.s).s0)) return odmowa('W tunelu nie można zejść, dojedź na otwarty tor');
    if (!naGlownym(t) && !t.T.wKanale(t.s)) return odmowa(t.T.odcinek(t.s).lad ? 'Zejście po zatrzymaniu na torze głównym' : 'Pod okrętem nie ma kanału, uchwyty trzymają');
    t.stan = 'puszcza';
    return { ok: true };
  }
  return odmowa('Nieznany rozkaz toru');
}

const T0 = (t) => t.T.siec;
/** Kierunek na najbliższej zwrotnicy przed platformą. Na zwrotnicy przed miastem B zmienia też cel podróży, który zostaje na następny raz. */
function kierunekSieci(t, id) {
  const z = nastepnaZwrotnica(t.T, t.s); if (!z) return odmowa('Dalej nie ma zwrotnicy');
  // Cel „Dookoła” także jedzie do miast, wybór na następnym rozjeździe zostaje zapamiętany.
  const w = sprawdzWyjscie(z, z.id === 'lad' && id === 'prosto' ? 'zjazd' : id, t.klucze); if (!w.ok) return odmowa(w.powod);
  if (t[z.pole] !== id && t.T.odcinek(t.s).nr === z.nr && t.v > 0 && (z.s - t.s < t.v * ZAMKNIETA || t.v > 1.02 * t.T.limit(t.s, z.pole === 'wyjscie' ? id : t.wyjscie))) return odmowa('Za późno: zwrotnica jest już ustawiona');
  t[z.pole] = id;
  if (z.pole === 'wybor') {
    t.dokad = CELE_Z_LADEM.find((c) => c.wybor === id).id;
    t.wyjscie = id === 'lad' ? 'glowny' : 'port';
  }
  t.zostalo = czasDoKorony(t, t.s, t.v);
  return { ok: true, wybor: t.wybor, wyjscie: t.wyjscie };
}
/** Kierunki na początek jazdy. Z siecią według celu wybranego przy zamówieniu i do portu; bez niej z miasta A do Palma Nova, a droga z miasta B nie mija zwrotnicy i sama wraca pod Bramę. */
function kierunki(t) {
  t.wybor = t.st?.id === 'B' ? 'prosto' : T0(t) ? celKolei(t.dokad).wybor : 'zjazd';
  t.wyjscie = t.wybor === 'lad' ? 'glowny' : 'port';
}

/** Tekst odmowy dla napędu podróżnego, gdy okręt trzyma platforma, prowadzi stacja albo `cel` leży między budowlami ringu (`ring: true`); w innym razie ''. */
export function blokadaToru(sc, nazwa, cel = null) { return (sc.tor?.trzyma || sc.tor?.prowadzi) && NAPEDY.includes(nazwa) ? BLOKADA_TORU : nazwa === 'lec' && cel?.ring ? BLOKADA_CELU : ''; }

/** Tekst odmowy dla zasilania okrętu `id` (bez niego — gracza), gdy zgasiła go platforma; w innym razie ''. */
export function blokadaZasilania(sc, id = null) { const t = sc.tor; return t?.trzyma && (t.zgaszony || t.obudzony) && (id === null || id === sc.gracz?.id) ? BLOKADA_ZASILANIA : ''; }

/** Okręt czeka na platformie w miejscu startu, przy którym działa kolejka. */
const naStacji = (t) => !!t.st && t.stan === 'czeka' && t.s === t.st.slot;

/** Okręt gaśnie: jak klawisz −, ale włączy go tor. */
function zgas(sc, t) {
  if (t.zgaszony) return;
  rozkazZasilania(sc, 'okret', false);
  t.zgaszony = true;
}
/** Rozruch okrętu, którego zgasiła platforma (także tego, którego gracz wyłączył sam). */
function obudz(t) { if (t.okret && !t.okret.zniszczony) powerUpShip(t.okret); t.zgaszony = false; t.obudzony = true; }
/** Koniec rozruchu. Silnik zgaszony ręcznie klawiszem 0 zostaje zgaszony, czeka się tylko na zapłon w toku. */
const pracuje = (ok) => powerStateOf(ok) === POWER_ON && engineStateOf(ok) !== ENGINE_IGNITION;

/** Ile jeszcze platforma postoi przed ruszeniem [s]: uchwyty i gaśnięcie okrętu. */
function postoj(t) {
  const p = t.okret?.shipPower, gasnie = t.zgaszony && p && p.state !== POWER_OFF ? Math.max(1e-6, SHIP_POWER_TUNE.shutdownTime - p.t) : 0;
  return Math.max((1 - t.uchwyt) * PLATFORMA_TORU.zamykanie, gasnie);
}

/** Rezygnacja możliwa także z zamkniętymi uchwytami, dopóki platforma nie ruszyła. */
function rezygnuj(sc, t) {
  if (t.st && t.stan === 'jedzie' && t.v === 0 && t.s === t.st.slot) t.stan = 'czeka';
  return rezygnujZPlatformy(sc, t);
}

/** Koniec jazdy bez puszczania w kanale: reset sceny, śmierć albo zmiana okrętu, przestawienie. Trasa zostaje. */
export function zdejmijTor(sc) {
  const t = sc.tor;
  if (!t) return;
  if (t.trzyma && t.zgaszony && t.okret === sc.gracz) obudz(t);      // żywy okręt nie zostaje bez zasilania
  if (t.st?.kol.gracza()) t.st.kol.zwolnij();
  t.zam = t.prawo = null; t.prowadzi = t.zgaszony = t.obudzony = t.zapina = t.odpina = false;
  t.stan = null; t.trzyma = t.hamuje = t.zaKorona = t.naOs = false; t.okret = t.pusta = null;
  t.v = t.a = t.czas = t.zostalo = t.uchwyt = t.odjazd = t.unoszenie = 0;
}

/** Migawka na krok (`migawka.js`): kopia, bo paczka bywa z kilku kroków. */
export function zbierzTor(t) {
  return { ...(T0(t) ? { cel: t.trzyma && t.wybor === 'lad' ? 'lad' : t.dokad, wyjscie: t.wyjscie } : null), stan: t.stan, s: t.s, v: t.v, a: t.a, czas: t.czas, zostalo: t.zostalo, uchwyt: t.uchwyt, trzyma: t.trzyma, hamuje: t.hamuje, pusta: t.pusta && { s: t.pusta.s, v: t.pusta.v, uchwyt: t.pusta.uchwyt },
    wybor: t.wybor, priorytet: !!t.prawo && t.priorytet, kolejka: t.st && (t.od < t.st.zasieg || t.zam) ? zbierzKolejke(t) : null };
}

/** Faza stacji dla panelu: zamówienie, a na platformie 'stoi' (uchwyty otwarte), 'wpina', 'gotowy' albo 'odpina'. */
function fazaStacji(t) {
  if (t.zam) return t.zam.faza;
  if (!t.st || t.s !== t.st.slot || t.v !== 0 || t.stan !== 'czeka' && t.stan !== 'jedzie') return null;
  return t.odpina ? 'odpina' : t.zapina || t.stan === 'jedzie' ? 'wpina' : t.uchwyt === 1 ? 'gotowy' : 'stoi';
}

const _p = { z: 0, kat: 0 };
const wierszPlatformy = (K, e) => { K.poza(e, _p); return [e.s, e.y, _p.z, _p.kat, e.v]; };
/** Statki wszystkich kolejek, które jeżdżą w zasięgu wzroku, i puste platformy wracające do wind. */
function statkiKolejek(t) {
  const w = [];
  for (const q of t.stacje) if (q.kol.czynna) { for (const e of q.kol.lista) if (!e.gracza) w.push([e.rodzaj ?? 'pusta', ...wierszPlatformy(q.kol, e)]); const e = q.kol.pustaPlatforma?.(); if (e) w.push(['pusta', ...wierszPlatformy(q.kol, e)]); }
  return w;
}
/**
 * Stacja na pokładzie: to samo co niżej, a do tego `rodzaj`, `cel`, `wezwanie` { wolno, powod, najblizej: { s, odleglosc, nazwa } } — czy i gdzie stanęłaby platforma — i `winda` [s, bok, w]
 * (`klapyWindy`, `pomostWindy`). `czas` to chwila, w której można ruszyć: droga wolna i okręt na platformie.
 */
function zbierzPoklad(t) {
  const S = t.st, K = S.kol, W = t.wez, m = t.gdzie, faza = fazaStacji(t), P = t.prawo ?? prawoPrzejazdu(t.klient), g = K.gracza(), D = DOKOWANIE, zamowione = !!t.zam || faza !== null, przede = zamowione ? K.miejsce() : K.zapowiedz(P);
  const gdzie = zamowione ? S.slot : S.s0 + (W.wolno ? W.slot : W.najblizej.s), lot = t.zam ? (t.zam.faza === 'opada' ? D.opada - t.zam.czas : t.zam.faza === 'unosi' ? 0 : Math.max(t.lot, K.czasPlatformy(gdzie)) + D.opada) : zamowione ? 0 : W.wolno && W.wKanale ? Math.max(t.lot, K.czasPlatformy(gdzie)) + D.opada : 0;
  const N = W.najblizej, odleglosc = zamowione ? S.slot - m.s : N.odleglosc;
  return { stacja: S.id, rodzaj: 'poklad', cel: t.dokad, faza, przede, czas: Math.max(K.czasDoWolnej(przede), lot), droga: K.wolna(), wolno: P.wolno, nastawienie: P.nastawienie.id, priorytet: P.priorytet,
    wStrefie: wStrefie(t, m), zaslania: t.zaslania, odleglosc, blisko: !t.trzyma && W.wKanale && Math.abs(N.odleglosc) < D.widok,
    wezwanie: { wolno: W.wolno && W.wKanale, powod: W.wolno && !W.wKanale ? 'poza kanałem' : W.powod, najblizej: { s: N.s, odleglosc: N.odleglosc, nazwa: N.nazwa } },
    winda: [K.winda.s, K.winda.y, K.winda.w], plyta: g && !t.trzyma ? wierszPlatformy(K, g) : null, statki: statkiKolejek(t) };
}
/** Stan stacji: { stacja: 'A' | 'B', faza, przede, czas, droga, wStrefie, zaslania, odleglosc, blisko, plyta, statki }. Statek i platforma to liczby, opis w kontrakcie. */
function zbierzKolejke(t) {
  if (t.st.rodzaj === 'poklad') return zbierzPoklad(t);
  const K = t.st.kol, m = t.gdzie, faza = fazaStacji(t), P = t.prawo ?? prawoPrzejazdu(t.klient), g = K.gracza(), D = DOKOWANIE, slot = t.st.slot;
  const zamowione = !!t.zam || faza !== null, przede = zamowione ? K.miejsce() : K.zapowiedz(P);
  const zajeta = zajetaSzyna(t) ? czasPustej(t) : 0, dojazd = (g ? Math.max(0, slot - g.s) / 700 + (t.zam ? D.opada + 3 : 0) : zamowione && !zajeta ? 0 : 24) + zajeta;
  const wiersz = (e) => wierszPlatformy(K, e);
  return { ...(T0(t) ? { rodzaj: 'rampa', cel: t.dokad, winda: null, wezwanie: { wolno: wStrefie(t, m), powod: '', najblizej: { s: t.st.naRing(slot), odleglosc: t.st.zwrot * (slot - m.s), nazwa: t.st.id === 'A' ? 'Stacja przy Bramie' : 'Stacja przy Koronie' } } } : null), stacja: t.st.id, faza, przede, czas: Math.max(K.czasDoWolnej(przede) + zajeta, dojazd), droga: K.wolna() && !zajeta, wolno: P.wolno, nastawienie: P.nastawienie.id, priorytet: P.priorytet,
    wStrefie: wStrefie(t, m), zaslania: t.zaslania, odleglosc: slot - m.s, blisko: !t.trzyma && t.od < D.widok && m.s < slot + t.st.za,
    plyta: g && !t.trzyma ? wiersz(g) : null, statki: T0(t) ? statkiKolejek(t) : K.lista.filter((e) => !e.gracza).map((e) => [e.rodzaj ?? 'pusta', ...wiersz(e)]) };
}

/** Czas do końca jazdy z miejsca `s` i prędkości `v` przy kierunku i pierwszeństwie platformy `t`. */
function czasDoKorony(t, s, v) {
  const q = t.T.odcinek(s);
  if (q.lad || t.T.siec?.lad && t.wybor === 'lad' && (q.odKanalu || q.nr === 0 && s <= t.T.siec.lad.zwrotnica)) return Infinity;
  const st = { s, v, wybor: t.wybor, wyjscie: t.wyjscie, priorytet: t.priorytet }, dt = 1 / 60;
  let c = 0;
  while (!t.T.krok(st, dt) && c < 600) c += dt;
  return c;
}

function naPlatforme(sc, t, s) {
  const g = sc.gracz;
  if (!g || g.zniszczony || g.model.bodies[0].dead) return odmowa('Okręt zniszczony');
  if (sc.naped) napedStoi(sc.naped, g);
  resetLotu(sc.planeta21);
  wyrownajKadlub(sc.lot);
  sc.lot.obrotZ = 0;
  sc.powrotPlaszczyzny = false;
  zdejmijTor(sc);
  t.stan = 'czeka'; t.s = s; t.uchwyt = t.s < t.T.sA ? 0 : 1; t.trzyma = true; t.okret = g;
  // W wyrzutni okręt stoi włączony i gaśnie z uchwytami, w przerwie uchwyty są już zamknięte, a okręt zgaszony.
  t.zgaszony = t.uchwyt === 1; ustawZasilanie(sc, g, !t.zgaszony);
  t.prawo = prawoPrzejazdu(t.klient); t.priorytet = t.prawo.naTorze; t.st = t.stacje[0] ?? null; kierunki(t);
  if (t.T.odcinek(s).lad) { t.wybor = 'lad'; t.wyjscie = 'glowny'; }
  else t.st?.kol.naMiejscu();
  t.zostalo = czasDoKorony(t, t.s, 0) + (t.zgaszony ? 0 : SHIP_POWER_TUNE.shutdownTime);
  postawWPozie(g, poza(t, t.s));
  return { ok: true, zostalo: t.zostalo };
}

/** Okręt od razu w pozie `c` (początek modelu, kurs, pochylenie, przechył), bez prędkości. */
export function postawWPozie(g, c) {
  const R = macierzToru(c);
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
}

/** Napęd od zera: okręt przejmuje platforma albo dok. */
export function napedStoi(n, g) {
  n.resetuj();
  n._gracz = g;
  n.wyj.kinematyka = n.wyj.duch = false;
  n.wyj.stery = null;
}

// Automat napędu na platformie nie liczy kroku: biegnie tylko jego zegar (komunikaty gasną), a podróż, która mimo blokady
// w rozkazach się zaczęła, kończy się od razu. Inaczej ruszyłaby po puszczeniu.
export function pilnujNapedu(n, g, dt, powod = BLOKADA_TORU) {
  n.czas += dt;
  if (n.komunikat && n.czas - n.komunikat.t > NAPED.komunikatS) n.komunikat = null;
  if (n._startPodrozy || n._zadanie || n.podroz || n.zajety()) { napedStoi(n, g); n._zglos(powod); }
}

export function przestawiony(t, g) {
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

/** Pusta platforma po puszczeniu okrętu: `t.pusta` { s, v, czas, uchwyt } jedzie własnym tempem i nie zależy już od okrętu. */
function krokPustej(t, dt) {
  const q = t.pusta, T = t.T, P = PLATFORMA_TORU.pusta, v0 = q.v;
  q.czas += dt;
  if (q.czas > P.zamyka) q.uchwyt = Math.min(1, q.uchwyt + dt / P.uchwyty);
  if (T.doKonca(q.s) > 0) {      // okręt puszczony na postoju: platforma czeka, aż odleci, i dopiero wtedy jedzie dalej
    if (q.v > 0 || q.czas > P.postoj) T.krok(q, dt);
    if (T.odcinek(q.s).lad && q.czas > P.postoj + 10) t.pusta = null;
    return;
  }
  const O = T.odcinek(q.s);
  if (O.pusta.rodzaj === 'staje') {      // koniec obwodu, przed Bramą: platforma staje na ostatnim przęśle szyny i tam zostaje, dopóki gracz jest w pobliżu
    const zostalo = Math.max(0, T.doKonca(q.s) + P.staje);
    if (q.czas > P.zwloka) q.v = zostalo < .05 ? 0 : Math.min(v0, Math.sqrt(2 * P.lagodnie * zostalo), zostalo);
    q.s += (v0 + q.v) / 2 * dt;
    if (q.czas > P.odjazdZKonca && (T.siec ? Math.abs(poRingu(t.naRingu - T.sRingu(q.s), T.o.obwod)) : t.od) > KOLEJKA_TORU.zasieg) t.pusta = null;
    return;
  }
  if (q.s > O.koniec + P.doZjazdu) q.v = Math.min(P.szybko, v0 + P.rozped * dt); else if (q.czas > P.zwloka) q.v = Math.max(P.wolno, v0 - P.hamowanie * dt);
  q.s = T.przesun(q.s, (v0 + q.v) / 2 * dt);
  if (q.s > Math.min(O.pusta.znika, O.nr === 0 ? T.sPustych + P.znika : Infinity)) t.pusta = null;
}

/** Droga platformy w kroku. */
function jazda(t, dt) {
  const T = t.T, P = PLATFORMA_TORU, s0 = t.s, v0 = t.v;
  if (t.stan === 'czeka') return;
  t.czas += dt;
  if (t.hamuje) {
    // w tunelu i na rampie obowiązuje też hamowanie trasy
    t.v = Math.max(0, Math.min(v0 - (P.hamowanie + P.hamowanieV * v0) * dt, T.limit(s0 + v0 * dt, t.wyjscie)));
    t.s = T.naZwrotnicy(s0, T.przesun(s0, (v0 + t.v) / 2 * dt), t.wybor, t.wyjscie);
    const q = T.odcinek(s0);
    if (q.lad && q.zwrotnica && T.odcinek(t.s) !== q) t.wyjscie = 'glowny';
    if (t.v > 0) return;
    t.hamuje = false; t.stan = T.doKonca(t.s, t.wyjscie) <= 0 ? 'puszcza' : 'czeka';      // w wyrzutni okręt zostaje na platformie i może ruszyć jeszcze raz
    if (t.s === t.st?.slot && t.zgaszony) t.zapina = true;                      // S, zanim uchwyty się zamknęły: domykają się same
    t.zostalo = czasDoKorony(t, t.s, 0);
    return;
  }
  if (t.stan === 'puszcza' && v0 === 0) { if (pracuje(t.okret)) t.uchwyt = Math.max(0, t.uchwyt - dt / P.uchwyty); return; }     // puszczanie na postoju: najpierw rozruch
  if (t.stan === 'jedzie' && v0 === 0 && postoj(t) > 0) { t.uchwyt = Math.min(1, t.uchwyt + dt / P.zamykanie); t.zostalo = Math.max(0, t.zostalo - dt); return; }
  if (v0 === 0 && s0 === t.st?.slot) t.st.kol.ruszyla();
  if (T.krok(t, dt)) t.s = T.przesun(s0, (v0 + t.v) / 2 * dt);      // trasa przycina drogę do Korony, a przycięty krok to szarpnięcie
  t.zaKorona = T.doKonca(s0, t.wyjscie) <= 0;
  t.zostalo = Math.max(0, t.zostalo - dt);
  if (t.stan === 'jedzie' && T.doKonca(t.s, t.wyjscie) <= (t.v + RUCH_TORU.koniec) / 2 * P.uchwyty) t.stan = 'puszcza';
  if (t.stan === 'puszcza') t.uchwyt = Math.max(0, t.uchwyt - dt / P.uchwyty);
}

/** Okręt osiadł na platformie w wyrzutni: uchwyty zamykają się same, a on gaśnie. */
function osiada(t) {
  t.stan = 'czeka'; t.s = t.st.slot; kierunki(t); t.v = t.a = t.czas = t.uchwyt = 0; t.trzyma = t.zapina = true; t.okret = t.osiada; t.osiada = null;
  t.zostalo = czasDoKorony(t, t.s, 0);
}

/** Uchwyty na postoju w wyrzutni: zamykanie po dokowaniu, otwieranie po rezygnacji (dopiero gdy okręt znowu słucha sterów). */
function uchwytyStacji(sc, t, dt) {
  if (t.zapina) { zgas(sc, t); t.uchwyt = Math.min(1, t.uchwyt + dt / PLATFORMA_TORU.zamykanie); if (postoj(t) === 0) t.zapina = false; }
  if (!t.odpina) return false;
  t.zapina = false;
  if (t.zgaszony) obudz(t);
  if (powerStateOf(t.okret) === POWER_OFF) powerUpShip(t.okret);
  if (powerAllowsEngines(t.okret)) t.uchwyt = Math.max(0, t.uchwyt - dt / PLATFORMA_TORU.uchwyty);
  if (t.uchwyt > 0) return false;
  t.stan = null; t.trzyma = t.odpina = t.obudzony = false; t.okret = null; t.zostalo = 0;
  unies(sc, t);
  return true;
}

/** Najbliższe stacje sieci: do której należy wolny okręt, gdzie stanęłaby wezwana platforma i ruch wszystkich kolejek w zasięgu wzroku. Bez alokacji. */
function stacjeSieci(sc, t, dt) {
  const g = sc.gracz, o = t.T.o; let m = miejsceOkretu(t, g, t.gdzie);
  if (t.czyj !== g) { t.czyj = g; t.kadlub = null; }
  t.naRingu = t.st.rodzaj === 'poklad' ? m.s - t.st.s0 : t.st.naRing(m.s); const st = najblizszaStacja(t.stacje, t.naRingu, o.obwod);
  if (!t.stan && !t.zam) {
    if (st !== t.st) { t.st = st; m = miejsceOkretu(t, g, t.gdzie); }
    if (t.wez && st.rodzaj === 'poklad') {
      const W = szukajMiejsca(t, g);
      if (W.wolno && W.odcinek !== st.id) for (let i = 0; i < t.stacje.length; i++) if (t.stacje[i].id === W.odcinek) { t.st = t.stacje[i]; m = miejsceOkretu(t, g, t.gdzie); }
    }
  }
  const S = t.st, naPokladzie = S.rodzaj === 'poklad'; t.zaslania = false;
  // zapowiedź drogi nad miejsce liczy się co pół sekundy, a między pomiarami tylko ubywa
  t.lot = Math.max(0, t.lot - dt); t.lotZa -= dt;
  if (naPokladzie && t.lotZa <= 0 && !t.trzyma && (t.zam ? t.zam.faza === 'kolejka' || t.zam.faza === 'naprowadza' : t.wez.wolno && t.wez.wKanale)) { t.lotZa = .5; t.lot = czasNadMiejsce(t, g, t.zam ? null : S.s0 + t.wez.slot); }
  const nr = t.trzyma ? t.T.odcinek(t.s).nr : -1;
  for (let i = 0; i < t.stacje.length; i++) {
    const q = t.stacje[i], d = q.odleglosc, od = q.rodzaj === 'poklad' ? d : Math.sqrt(d * d + (m.y - q.bok) * (m.y - q.bok) + m.z * m.z); let tyl = Infinity;
    if (q === S) t.od = od;
    if (!q.kol.czynna && od >= q.zasieg) continue;      // daleka kolejka nie istnieje: nie ma czego liczyć
    // nikt nie rusza za graczem, dopóki ten może jeszcze zahamować na odcinku, który przejeżdżają statki tej kolejki
    if (q.rodzaj === 'poklad') { if (nr === q.nr && t.s > q.slot) tyl = t.s - t.pol; } else if (nr === (q.id === 'A' ? 0 : 2) && t.s > q.slot && t.s < q.brama + KOLEJKA_TORU.znika + 20000) tyl = t.s - t.pol;
    if (q === S) t.zaslania = naPokladzie ? zaslaniaPoklad(sc, t, m) : zaslaniaTor(sc, t, m);
    q.kol.krok(dt, od, tyl, zajetaSzyna(t, q), q === S && t.zaslania);
  }
}

/** Pilot rusza okrętem na boki, w pionie albo hamuje. */
const sterPilota = (w) => w.lewo || w.prawo || w.bokL || w.bokP || w.gora || w.dol || w.wstecz || w.dziobGora || w.dziobDol || w.beczkaL || w.beczkaP;

/**
 * Pas powrotny obwodu leży 1750 m od osi kanału, na wprost filara Bramy miasta A: okręt puszczony bez sterów dryfował prosto w niego. Ze ścianami ringu dysze
 * boczne zsuwają go na oś kanału. Na tej osi stoi za Bramą kolejka statków do wyrzutni, więc okręt przelatuje nad nimi i dopiero za ostatnim wraca na
 * płaszczyznę gry. Pierwszy ruch pilota (skręt, bok, pion, hamulec) albo rozkaz podróży oddaje stery od razu; ciąg naprzód działa cały czas.
 */
function ustawNaOs(sc, t) {
  const g = sc.gracz, w = sc.wejscie, m = t.gdzie, n = sc.naped, N = PLATFORMA_TORU.naOs, b = g?.model.bodies[0];
  if (!b || b.dead || g.zniszczony || !sc.ring || t.st !== t.stacje[0] || sterPilota(w)
    || Math.abs(m.y) > N.najdalej || !powerAllowsEngines(g) || n && (n._startPodrozy || n._zadanie || n.podroz || n.zajety())) { t.naOs = false; return null; }
  const R = g.model.ramaM.R, a = t.T.o.kat - m.s / t.T.o.r, c = Math.cos(a), s = Math.sin(a), vy = b.vel.x * c + b.vel.y * s, d = -m.y;
  // nad kolejką: od wylotu z obwodu aż za poczekalnię, w której czekają platformy
  const H = N.nad, kolejka = !!sc.ruchRingu && m.s > KOLEJKA_TORU.poczekalnia * t.T.o.krok - H.za - 2500 && m.s < t.T.sA + 60000, zNad = kolejka ? Math.max(0, H.wierzch + H.luz - g.d.obrys.z0 - g.d.com[2]) : 0;
  if (!kolejka && Math.abs(d) < N.blisko && Math.abs(vy) < 6) { t.naOs = false; if (Math.abs(m.z) > 60 && !sc.powrotPlaszczyzny) sc.powrotDoPlaszczyzny(true); return null; }
  const e = Math.sign(d) * Math.min(N.v, Math.sqrt(2 * N.zapas * (sc.lot.spec.strafeAccel || 40) * Math.abs(d))) - vy, wLewo = e * (s * R[0] - c * R[3]) > 0, S = t.kuOsi.stery;
  for (const k in w) S[k] = w[k];
  S.bokL = Math.abs(e) > 3 && wLewo; S.bokP = Math.abs(e) > 3 && !wLewo;
  if (kolejka) { const vz = b.vel.z, w = zNad - m.z - vz * Math.abs(vz) / (2 * H.a); S.gora = w > H.celnie; S.dol = w < -H.celnie; }
  return t.kuOsi;
}

/**
 * Okręt gracza lata sam i zagradza szynę: od rufy pierwszych statków kolejki do 12 km za jej czołem (przy Bramie na otwarty tor, przy Koronie w dół rampy) albo
 * wraca tamtędy z obwodu. Statek, który ruszy, uderzyłby w niego (`ruchRingu/stan.js`, platformy). Kto wisi za nimi albo ponad nimi, nikogo nie zatrzymuje,
 * inaczej gracz czekający nad miejscem postoju zatrzymałby kolejkę, w której sam stoi.
 */
function zaslaniaTor(sc, t, m) {
  if (t.trzyma || t.prowadzi || !sc.ruchRingu || !sc.gracz) return false;
  const S = t.st, d = sc.gracz.d, o = d.obrys, N = PLATFORMA_TORU.naOs.nad, dziob = Math.max(o.x1 + d.com[0], -o.x0 - d.com[0]), z = m.z - t.T.os(m.s, t.pomoc).z;
  return m.s + dziob > S.brama - KOLEJKA_TORU.czolo - 2 * POL_STATKU.liniowiec && m.s < S.brama + 12000 && Math.abs(m.y) < (S.id === 'A' && m.s > S.brama ? 2600 : 700)
    && z > -650 && z + o.z0 + d.com[2] < N.wierzch + N.luz / 2;
}
/** To samo na lewym pokładzie: kadłub gracza wisi nad szyną kolejki, od windy statków do końca wykopu, na wysokości platform. Wtedy cała kolejka stoi (`kolejkaPokladu.js`). */
function zaslaniaPoklad(sc, t, m) {
  if (t.trzyma || t.prowadzi || !sc.ruchRingu) return false;
  const q = t.st.dane, s = m.s - t.st.s0; if (Math.abs(m.y - POKLAD_LEWY.kolejka) > 2200) return false;
  const H = t.kadlub ??= kadlubDokowania(sc.gracz.d), c = Math.abs(Math.cos(m.psi)), n = Math.abs(Math.sin(m.psi)), N = PLATFORMA_TORU.naOs.nad;
  return Math.abs(m.y - POKLAD_LEWY.kolejka) < H.dlg * n + H.pol * c + 160 && s + H.dlg * c + H.pol * n > q.winda2 - 400 && s - H.dlg * c - H.pol * n < q.wykopKolejki[1]
    && m.z + H.z1 > POKLAD_LEWY.z && m.z + H.z0 < POKLAD_LEWY.zKolejki + N.wierzch + N.luz;
}
/**
 * Krok platformy przed lotem gracza (zamiast `krokNapedu`). Zwraca prowadzenie kinematyczne albo null, gdy okrętem rządzi
 * gracz. Pierwszy wolny krok następuje po pełnym kroku za Koroną: prędkość to wtedy dokładnie 500 m/s w poziomie (dziób
 * wyrównują jeszcze dysze).
 */
export function krokToru(sc, dt) {
  const t = sc.tor, P = PLATFORMA_TORU;
  if (t.pusta) krokPustej(t, dt);
  // na obwodzie wszystkie drogi prowadzą już pod Bramę miasta A: jej kolejka stoi, zanim gracz tam dojedzie, a okręt po puszczeniu liczy się w osiach tej stacji
  if (t.trzyma && t.st && t.st !== t.stacje[0] && naObwodzie(t.s)) t.st = t.stacje[0];
  if (t.st && T0(t)) stacjeSieci(sc, t, dt);
  else if (t.st) {
    let m = miejsceOkretu(t, sc.gracz, t.gdzie);
    if (!t.stan && !t.zam && t.stacje.length > 1) {      // wolny okręt należy do bliższej stacji
      const st = najblizszaStacja(t.stacje, t.st.naRing(m.s), t.T.o.obwod);
      if (st !== t.st) { t.st = st; m = miejsceOkretu(t, sc.gracz, t.gdzie); }
    }
    for (const q of t.stacje) if (q !== t.st && q.kol.czynna) q.kol.krok(dt, Infinity);      // kolejka jest tylko przy graczu
    const S = t.st, d = m.s - S.slot;
    t.od = Math.sqrt(d * d + m.y * m.y + m.z * m.z);
    // nikt nie rusza za graczem, dopóki ten może jeszcze zahamować na odcinku, który przejeżdżają statki kolejki
    S.kol.krok(dt, t.od, t.trzyma && t.s > S.slot && t.s < S.brama + KOLEJKA_TORU.znika + 20000 ? t.s - t.pol : Infinity, zajetaSzyna(t), t.zaslania = zaslaniaTor(sc, t, m));
  }
  if (!t.stan) {
    if (!t.zam) return t.naOs ? ustawNaOs(sc, t) : null;
    if (t.zam.wPowietrzu && przestawiony(t, sc.gracz)) { zdejmijTor(sc); return null; }
    t.osiada = sc.gracz;
    if (!krokDokowania(sc, t, dt, osiada)) return null;
    if (sc.naped) pilnujNapedu(sc.naped, sc.gracz, dt);
    if (!t.stan) { t.zam.wPowietrzu = true; prowadz(sc, t, dt).lot = powerAllowsEngines(sc.gracz); return t.wyj; }
  }
  if (!t.trzyma) {
    t.odjazd += dt;
    if (t.pusta) { t.s = t.pusta.s; t.v = t.pusta.v; }
    prostujDziob(sc, t);
    // Mały okręt schodzi z niskiej platformy pod płaszczyzną gry: wraca na nią sam, jak po klawiszu Home (R / F przerywa).
    if (t.odjazd >= P.odjazd) { const { pusta, naOs } = t; t.prawo = null; zdejmijTor(sc); t.pusta = pusta; t.naOs = naOs; if (!naGlownym(t) && t.nad < -PLATFORMA_TORU.przestawienie && !sc.powrotPlaszczyzny) sc.powrotDoPlaszczyzny(true); }
    if (t.naOs && sterPilota(sc.wejscie)) t.naOs = false;
    return t.naOs && t.odjazd > P.poziom ? ustawNaOs(sc, t) : null;
  }
  const g = sc.gracz, b = g?.model.bodies[0];
  if (!g || g !== t.okret || g.zniszczony || b.dead || przestawiony(t, g)) { zdejmijTor(sc); return null; }
  if (t.stan === 'puszcza' && t.uchwyt <= 0 && (t.zaKorona || t.v === 0)) {
    // Po rozruchu i otwarciu uchwytów wynieś okręt wzdłuż miejscowego pionu. Dopiero w spoczynku oddaj stery.
    if (naGlownym(t) && t.unoszenie < P.zejscie.czas) {
      t.unoszenie = Math.min(t.unoszenie + dt, P.zejscie.czas);
      poza(t, t.s);
      return prowadz(sc, t, dt);
    }
    if (!pracuje(g)) ustawZasilanie(sc, g, true);      // jazda krótsza od rozruchu: okręt i tak oddaje stery włączony
    t.trzyma = t.zgaszony = t.obudzony = false; t.okret = null; t.pusta = { s: t.s, v: t.v, czas: 0, uchwyt: 0, wybor: 'zjazd' };
    t.naOs = !!sc.ring && naObwodzie(t.s);
    // środek masy leży za początkiem modelu i przy opadającym dziobie unosił się o 3 m/s: dysze gasiłyby to pełnym błyskiem
    sc.lot.vz = 0;
    wyrownajKadlub(sc.lot); prostujDziob(sc, t);
    return null;
  }
  if (sc.naped) pilnujNapedu(sc.naped, g, dt);
  if (t.st && uchwytyStacji(sc, t, dt)) { krokDokowania(sc, t, dt, osiada); t.zam.wPowietrzu = true; prowadz(sc, t, dt).lot = true; return t.wyj; }
  const v0 = t.v;
  jazda(t, dt);
  t.a = (t.v - v0) / dt;      // przyspieszenie z kroku: czyta je efekt pędu na stronie
  if (t.zgaszony && (t.stan === 'puszcza' || t.stan === 'jedzie' && !t.hamuje && t.v > 0 && t.zostalo <= P.rozruch)) obudz(t);

  poza(t, t.s); t.wyj.lot = false;
  return prowadz(sc, t, dt);
}

/** Prędkość i obrót ciała, po których początek modelu stanie w `t.cel` na koniec kroku: na szynie i przy dokowaniu tak samo. */
export function prowadz(sc, t, dt) {
  const g = sc.gracz, b = g.model.bodies[0], c = t.cel, o = t.wyj, D = g.model.D, com = g.d.com, sh = g.model.ramaM.sh;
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

/**
 * Obrót ciała z prowadzenia toru, zamiast regulatora dysz (`obrocKadlub`): pochylenie na rampie idzie za szyną. `ster` — ster dysz obrazu:
 * na platformie dysze milczą, a gdy stacja prowadzi włączony okręt, pracują jak przy zwykłym manewrze.
 */
export function obrotToru(b, wyj, ster = null) {
  b.angVel.x = wyj.wx; b.angVel.y = wyj.wy; b.angVel.z = wyj.omega;
  if (ster && wyj.lot) { ster.pion = wyj.dysze.pion; ster.bok = wyj.dysze.bok; ster.obrot = wyj.dysze.obrot; }
}
