// NOWA GRA — OBRONA PUNKTOWA W RDZENIU (moduł czysty: bez three, DOM i okna; liczony w workerze fizyki).
//
// Słowa użytkownika (2026-12-15): „bronie pd = ciws strzelające do myśliwców i rakiet”. Wieże grupy OBRONA (`GRUPY.OBRONA`,
// karta `mountType: 'aux'` — CIWS, laser PD, flak) NIE biorą rozkazów ognia ani celu okrętu: każda sama wybiera MAŁY CEL
// wroga z rejestru (`maleCele.js` — rakiety dziś, myśliwce i bomby przez ten sam kontrakt) i strzela, gdy lufa w niego
// patrzy. Działa dla KAŻDEGO okrętu (gracz, NPC) — AI nie steruje obroną punktową.
//
// KROK OKRĘTU (`krokObronyOkretu`, raz na okręt z żywą wieżą PD, przed jego wieżami): lista ZAGROŻEŃ — wrogie małe cele
// w zasięgu obrony (największy zasięg PD po mnożniku + promień okrętu), każdy z oceną „czas do okrętu” (odległość / prędkość
// zbliżania; rakieta lecąca w TEN okręt — bez kary, inne — + `karaObcy` s), najwyżej `maksZagrozen` najgroźniejszych.
// Liczba luf na każdym zagrożeniu (`pdPrz`) z bieżących celów wież.
// WIEŻA PD (`wiezaPd`): cel ważny = żyje i to samo wcielenie slotu (`gen`) — martwy cel zwalnia wieżę OD RAZU (dawny błąd
// gry 2D: sześć luf w tę samą martwą rakietę); wybór od nowa co `odswiezS` (rozłożone w czasie) albo gdy cel zginie / wyjdzie
// z zasięgu: najlepsza ocena × (1 + `karaLufy` × lufy już na nim) wśród zagrożeń, które ta wieża sięga (zasięg z wylotu, flak
// rakiety tylko do `zasiegFlakRakiety` × zasięgu, pochylenie w zakresie modelu), z wolną linią ognia (mapa wysokości modelu
// — najwyżej `probyLinii` kandydatów; bieżący cel z oceną × `trzymaj` — seria kończy rakietę, zamiast skakać). Celowanie z wyprzedzeniem z prędkości WZGLĘDNEJ (pocisk dziedziczy prędkość
// okrętu), obrót wieży jak każda inna (szybkość z rozmiaru, pochylenie w zakresie modelu). Strzał, gdy błąd lufy
// < `progCelowania`: kierunek lufy + rozrzut
// `rozrzut[id]` (snop, nie karta 2D — 0,10 rad rozsiewał serię CIWS na ±50 j. przy 1 km), cel żyje jeszcze raz przed
// strzałem, linia ognia przez własny kadłub — nie, limit pocisków PD naraz `maksPociskow` (bez strzelania w próżnię: bez
// celu wieża milczy). Linia ognia: mapa wysokości (tani odrzut), potem tor po rozrzucie przez siatkę trafień własnego okrętu
// (`torPrzezWlasnyOkret`, jak działa — każdy pocisk CIWS omija własne płyty, belki i wieże).
// Wiązka (laser PD) — promień w małe cele (`Walka._wiazka`). Blokada: gracz w skoku / ładowaniu skoku /
// hipercruise'ie i zniszczony, NPC, który nie działa (wrak), przełącznik obrony punktowej (`Walka.pdTryb`) — wieża celuje
// dalej za celem, nie strzela.
// POCISK PD (`Walka._lotPociskow`): odcinek kroku w małe cele wrogiej strony strzelca (ruch względny, zapalnik CIWS przeciw
// myśliwcom `zapalnikDla`), a dopiero do miejsca trafienia — w okręty (tarcza i kadłub obcego okrętu jak każdy pocisk; WŁASNY
// okręt pocisk PD pomija — strzelał przez wolną linię ognia, a test promienia własnego kadłuba w pierwszych krokach lotu
// kosztował najwięcej). Obrażenia małego celu: obrażenia broni × `mnoznik[kategoria]`.
//
// Model punktów życia rakiet z gry 2D (decyzja użytkownika 2026-10-12, wariant jak w Starsectorze, bez rzutu kością): rakieta
// ma punkty życia PD (`hpRakiety`); przy zerze gaśnie w locie (mały wybuch, bez obrażeń dla celu — `Walka.rakietaZestrzelona`).
//
// UWAGA (import w kółko): moduł bierze `wylotLufyT` z `walka.js`, a `walka.js` — stałe i funkcje stąd; żadna strona nie woła
// drugiej przy wczytaniu modułu (tylko w kroku), więc kolejność wczytania nie ma znaczenia.

import { MASTER_WEAPONS } from '../../data/weapons.js';
import { RODZINY_WIEZ, RODZAJ, GRUPY } from './bronie.js';
const GRUPA_OBRONY = GRUPY.OBRONA;
import { RODZAJ_MALEGO, zapalnikDla } from './maleCele.js';
import { wyprzedzenieT, liniaOgniaZajeta, LINIA_OGNIA } from './celowanie.js';
import { wylotLufyT, ramaWiezy, torPrzezWlasnyOkret } from './walka.js';
import { indeksStrony } from '../ai/strony.js';
import { DT } from '../stale.js';

export const PD = Object.freeze({
  // punkty życia PD rakiet (gra 2D: `ROCKET_PD_TUNE.hpById` → pole karty `pdHp` → `hpDomyslne`)
  hpRakiet: Object.freeze({ fast_missile_rack: 40, missile_rack: 60, hydra_mirv: 60, supernova_missile: 80 }),
  hpDomyslne: 20,
  // kula trafienia rakiety [j.] (gra 2D: `pdRadius` = 2 + 4 × skala korpusu — mikro ~3,5, manewrująca 6, Supernowa ~10)
  promienRakiet: Object.freeze({ fast_missile_rack: 5, missile_rack: 6, hydra_mirv: 6, mars_hydra: 6, supernova_missile: 10 }),
  promienDomyslny: 3.5,
  // obrażenia broni PD w małe cele × mnożnik kategorii (gra 2D: `dmgMul`)
  mnoznik: Object.freeze({ ciws: 1, beam: 0.5, flak: 0.025 }),
  zasiegFlakRakiety: 0.6,       // flak bierze rakietę tylko do 0,6 zasięgu działka (pasmo obrony punktowej)
  // rozrzut pocisku PD [rad] (pełny kąt jak `rozrzut` karty) — snop serii; karta 2D (0,10) w 3D trafiała 1–2% w rakietę
  rozrzut: Object.freeze({ ciws_mk1: 0.008, ciws_mk2: 0.007 }),
  rozrzutDomyslny: 0.01,
  progCelowania: 0.01,          // [rad] pocisk w osi lufy, tolerancja rzędu rozrzutu CIWS
  odswiezS: 0.15,               // [s] wybór celu od nowa (rozłożony między wieże)
  karaLufy: 0.6,                // ocena × (1 + kara × lufy już na celu) — lufy rozkładają się po celach
  karaObcy: 3,                  // [s] do oceny celu, który nie leci w ten okręt
  trzymaj: 0.5,                 // ocena bieżącego celu wieży × tyle — zmiana tylko na wyraźnie groźniejszy (seria kończy cel)
  maksZagrozen: 48,
  probyLinii: 4,                // kandydaci sprawdzani linią ognia przy jednym wyborze
  maksPociskow: 1600,           // pociski PD w locie naraz (wszystkie okręty)
  zapasLotu: 300                // [j.] pocisk PD żyje do punktu wyprzedzenia celu + tyle (pudło nie leci przez cały zasięg)
});

/**
 * Tryby przełącznika obrony punktowej (`Walka.pdTryb`, rozkaz `obronaPunktowa`). `wrogowie` (nazwa zapisu zostaje) znaczy
 * „wszyscy poza Atlasem” — także neutralni (bronią się przed rakietami w siebie); etykieta w panelu: „bez Atlasa”.
 */
export const TRYB_PD = Object.freeze({ WSZYSCY: 'wszyscy', GRACZ: 'gracz', WROGOWIE: 'wrogowie', WYL: 'wyl' });

/** Punkty życia PD rakiety broni `id`. */
export function hpRakiety(id) {
  const h = PD.hpRakiet[id];
  if (h > 0) return h;
  const k = Number(MASTER_WEAPONS[id]?.pdHp);
  return k > 0 ? k : PD.hpDomyslne;
}
/** Kula trafienia rakiety broni `id` dla pocisków PD [j.]. */
export function promienRakiety(id) {
  const r = PD.promienRakiet[id];
  return r > 0 ? r : PD.promienDomyslny;
}

// tablice po indeksie broni (kolejność kart = `ID_BRONI` walki): broń PD, mnożnik obrażeń w małe cele, zapalnik w myśliwce
const ID = Object.keys(MASTER_WEAPONS);
/** 1 — broń obrony punktowej (karta `mountType: 'aux'`). */
export const PD_BRONI = new Uint8Array(ID.length);
/** Obrażenia broni PD w mały cel (obrażenia karty × mnożnik kategorii). */
export const PD_OBRAZENIA = new Float32Array(ID.length);
/** Zapas kuli trafienia, CIWS w myśliwca i flak we wszystkie małe cele. */
export const PD_ZAPALNIK = new Float32Array(ID.length);
export const PD_FLAK = new Uint8Array(ID.length);
/** Rozrzut pocisku PD broni [rad]. */
export const PD_ROZRZUT = new Float32Array(ID.length);
for (let i = 0; i < ID.length; i++) {
  const w = MASTER_WEAPONS[ID[i]];
  if (w.mountType !== 'aux') continue;
  PD_BRONI[i] = 1;
  const kat = String(w.category || '');
  if (kat === 'flak') PD_FLAK[i] = 1;
  PD_OBRAZENIA[i] = (Number(w.baseDamage) || 10) * (w.pdDamageMul ?? PD.mnoznik[kat] ?? 1);
  PD_ZAPALNIK[i] = w.flakFuseRadius ?? zapalnikDla(RODZAJ_MALEGO.MYSLIWIEC, kat);
  PD_ROZRZUT[i] = kat === 'beam' ? 0 : (PD.rozrzut[ID[i]] ?? (kat === 'flak' ? Number(w.spread) || PD.rozrzutDomyslny : PD.rozrzutDomyslny));
}

/** Stan PD okrętu (w `WiezeOkretu`, gdy model ma wieże grupy OBRONA): cel wieży (slot, wcielenie), zegar, zagrożenia. */
export function stanObrony(n) {
  const t = new Float32Array(n);
  for (let i = 0; i < n; i++) t[i] = (i % 6) * (PD.odswiezS / 6);    // wybory celu rozłożone w czasie
  return {
    cel: new Int32Array(n).fill(-1), gen: new Uint32Array(n), t,
    zK: new Int32Array(PD.maksZagrozen), zS: new Float32Array(PD.maksZagrozen), zP: new Int16Array(PD.maksZagrozen), nZ: 0,
    aktywna: false, strzaly: 0
  };
}

/**
 * Czy obrona punktowa okrętu działa (przełącznik, napęd gracza, wrak). `blokada` — broń okrętu zablokowana.
 * BIERNA KUKŁA (okręt NPC z wyłączonym AI) — obrona WYŁĄCZONA (rozstrzygnięcie sesji prowadzącej 2026-12-15: CIWS biernej
 * kukły Bellatora 1,7 km od Atlasa zabijał większość maszyn gracza w eskorcie); narzędzia włączają ją jawnie
 * (`Walka.obronaOkretu(id, true)` → `ok.pdJawna`). Gracz i okręty z AI — bez zmian.
 */
export function obronaAktywna(walka, ok, blokada) {
  const t = walka.pdTryb;
  if (blokada || t === TRYB_PD.WYL) return false;
  if (ok !== walka.sc.gracz && !(ok.ai && ok.ai.wl) && !ok.pdJawna) return false;
  if (t === TRYB_PD.GRACZ) return ok === walka.sc.gracz;
  if (t === TRYB_PD.WROGOWIE) return ok !== walka.sc.gracz;
  return true;
}

/**
 * Zagrożenia okrętu (raz na krok, przed jego wieżami): czy obrona działa (`obronaAktywna` → wynik i `W.pd.aktywna`), wrogie
 * małe cele w zasięgu obrony (największy zasięg żywej wieży PD po mnożniku + promień okrętu), ocena, lufy na każdym.
 */
export function krokObronyOkretu(walka, ok, W, blokada) {
  const S = W.pd, M = walka.male, idx = walka._pdIdx;
  S.nZ = 0;
  const akt = S.aktywna = obronaAktywna(walka, ok, blokada);
  if (!akt || !M.ile) return akt;
  // największy zasięg żywej wieży PD po mnożniku
  let zasMaks = 0;
  for (let i = 0; i < W.n; i++) if (W.zyje[i] && W.def[i].grupa === GRUPA_OBRONY) { const z = walka.lot(W.bron[i]).zasieg; if (z > zasMaks) zasMaks = z; }
  if (!(zasMaks > 0)) return akt;
  const st = indeksStrony(ok.strona || 'neutralny');
  const b0 = ok.model.bodies[0], p = b0.pos, v = b0.vel;
  const R = zasMaks + (ok.d.promien || 500), R2 = R * R;
  const zK = S.zK, zS = S.zS;
  for (let s = 0; s < M.hi; s++) {
    if (!M.zyje[s] || !(M.wrogi(s, st) || (M.cel[s] === ok.id && M.strona[s] !== st))) continue;   // wróg albo leci w TEN okręt
    const dx = M.x[s] - p.x, dy = M.y[s] - p.y, dz = M.z[s] - p.z, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > R2) continue;
    const d = Math.sqrt(d2) || 1;
    const zbl = -((M.vx[s] - v.x) * dx + (M.vy[s] - v.y) * dy + (M.vz[s] - v.z) * dz) / d;   // prędkość zbliżania
    const ocena = d / (zbl > 50 ? zbl : 50) + (M.cel[s] === ok.id ? 0 : PD.karaObcy);
    // wstawianie posortowane (najgroźniejsze pierwsze), najwyżej maksZagrozen
    let j;
    if (S.nZ < zK.length) j = S.nZ++;
    else { j = S.nZ - 1; if (ocena >= zS[j]) continue; }
    while (j > 0 && zS[j - 1] > ocena) { zK[j] = zK[j - 1]; zS[j] = zS[j - 1]; j--; }
    zK[j] = s; zS[j] = ocena;
  }
  // lufy na zagrożeniach (cele wież z poprzedniego kroku, jeszcze ważne)
  for (let k = 0; k < S.nZ; k++) { S.zP[k] = 0; idx[zK[k]] = k; }
  for (let i = 0; i < W.n; i++) {
    const s = S.cel[i];
    if (s >= 0 && M.zyje[s] && M.gen[s] === S.gen[i]) { const k = idx[s]; if (k >= 0 && k < S.nZ && zK[k] === s) S.zP[k]++; }
  }
  for (let k = 0; k < S.nZ; k++) idx[zK[k]] = -1;
  return akt;
}

const _l = new Float64Array(3), _o = new Float64Array(3), _t = new Float64Array(3), _q0 = new Float64Array(3), _q1 = new Float64Array(3);
const _E = new Float64Array(7), _a = new Float64Array(4), _yp = new Float64Array(2), _wy = new Float64Array(3), _kd = new Float64Array(3), _v = new Float64Array(3);
const _best = new Int32Array(8), _bestS = new Float64Array(8);
const TWO_PI = Math.PI * 2;
/**
 * Losowość PD (rozrzut, przeładowanie): własny strumień xorshift32 na `Uint32Array` sceny (`walka._pdLos`, ziarno stałe —
 * deterministyczny w workerze), mała funkcja wklejana przez kompilator — `walka.los()` (domknięcie `prng` przez pole) w pętli
 * wież PD oddawał liczbę w pudełku (16 B na losowanie, 3 na strzał).
 */
export function losPd(st) {
  let x = st[0];
  x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
  st[0] = x;
  return (x >>> 0) / 4294967296;
}

/** Kąt pochylenia celu w układzie wieży (czop P, osie M) mieści się w zakresie modelu. */
function pochylenieWZakresie(w, P, M, tx, ty, tz) {
  const R = w.rodzina ? RODZINY_WIEZ[w.rodzina] : null;
  if (!R) return true;
  const ex = tx - P[0], ey = ty - P[1], ez = tz - P[2];
  const lx = M[0] * ex + M[3] * ey + M[6] * ez, ly = M[1] * ex + M[4] * ey + M[7] * ez, lz = M[2] * ex + M[5] * ey + M[8] * ez;
  const h = Math.max(1, Math.sqrt(lx * lx + ly * ly) - R.t[0] * w.skala);
  const p = Math.atan2(lz - R.t[1] * w.skala, h);
  return p >= R.katMin && p <= R.katMax;
}

/** Linia ognia z wylotu (czop + wysokość lufy w osi „góra” wieży) do punktu świata T przez własny kadłub — zajęta? */
function liniaZajeta(ok, w, P, M, T) {
  if (!ok.d.mapa) return false;
  const R = w.rodzina ? RODZINY_WIEZ[w.rodzina] : null;
  const hz = R ? R.t[1] * w.skala + 4 : 4;
  _o[0] = P[0] + M[2] * hz; _o[1] = P[1] + M[5] * hz; _o[2] = P[2] + M[8] * hz;
  ok.model.doRamyT(_o, 0, _q0); ok.model.doRamyT(T, 0, _q1);
  return liniaOgniaZajeta(ok.d.mapa, _q0, _q1, LINIA_OGNIA.krok, LINIA_OGNIA.zapas, LINIA_OGNIA.odLufy);
}

/**
 * Wybór celu wieży PD i (czop P, osie M) wśród zagrożeń okrętu → slot albo −1 (zapis w `W.pd`).
 */
function wybierzCelPd(walka, ok, W, i, w, B, bi, P, M) {
  const S = W.pd, Mc = walka.male, zas = walka.lot(B).zasieg, zas2 = zas * zas;
  const flak = PD_FLAK[bi] === 1, zf2 = zas2 * PD.zasiegFlakRakiety * PD.zasiegFlakRakiety;
  const nb = Math.min(PD.probyLinii, _best.length);
  let n = 0;
  for (let k = 0; k < S.nZ; k++) {
    const s = S.zK[k];
    if (!Mc.zyje[s]) continue;
    const dx = Mc.x[s] - P[0], dy = Mc.y[s] - P[1], dz = Mc.z[s] - P[2], d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > (flak && Mc.rodzaj[s] === RODZAJ_MALEGO.RAKIETA ? zf2 : zas2)) continue;
    if (!pochylenieWZakresie(w, P, M, Mc.x[s], Mc.y[s], Mc.z[s])) continue;
    // lufy już na celu (ta wieża się nie liczy)
    const naNim = S.zP[k] - (S.cel[i] === s ? 1 : 0);
    const ocena = S.zS[k] * (1 + PD.karaLufy * (naNim > 0 ? naNim : 0)) * (S.cel[i] === s ? PD.trzymaj : 1);
    let j;
    if (n < nb) j = n++;
    else { j = n - 1; if (ocena >= _bestS[j]) continue; }
    while (j > 0 && _bestS[j - 1] > ocena) { _best[j] = _best[j - 1]; _bestS[j] = _bestS[j - 1]; j--; }
    _best[j] = k; _bestS[j] = ocena;
  }
  for (let j = 0; j < n; j++) {
    const k = _best[j], s = S.zK[k];
    _t[0] = Mc.x[s]; _t[1] = Mc.y[s]; _t[2] = Mc.z[s];
    if (liniaZajeta(ok, w, P, M, _t)) { walka.licz.pdLinia++; continue; }
    // przenosiny lufy: zwolnij poprzedni cel na liście, dolicz nowy (ten sam cel — bez zmian w licznikach)
    if (zmienCel(S, i, s, Mc)) S.zP[k]++;
    return s;
  }
  zmienCel(S, i, -1, Mc);
  return -1;
}
/**
 * Cel wieży i → slot s (−1 — bez celu). Lufa na liście zagrożeń (`zP`) liczy się tylko przy celu ŻYWYM w tym samym
 * wcieleniu slotu (`gen`): zwolnienie martwego celu, którego slot dostała już nowa rakieta, nie odejmuje lufy nowej.
 * → true, gdy cel się zmienił (ten sam żywy cel — false, liczniki bez zmian).
 */
function zmienCel(S, i, s, Mc) {
  const s0 = S.cel[i];
  const liczony = s0 >= 0 && Mc.zyje[s0] === 1 && Mc.gen[s0] === S.gen[i];
  if (liczony && s0 === s) return false;
  if (liczony) for (let k = 0; k < S.nZ; k++) if (S.zK[k] === s0) { if (S.zP[k] > 0) S.zP[k]--; break; }
  S.cel[i] = s; S.gen[i] = s >= 0 ? Mc.gen[s] : 0;
  return true;
}
/**
 * Wieża PD bez pracy w tym kroku (obrona wyłączona albo nic w zasięgu okrętu): cel zwolniony, zegar wyboru biegnie,
 * bez ramy wieży i obrotu — koszt kroku bez zagrożeń jak przed obroną punktową.
 */
export function wiezaPdBezCelu(walka, W, i) {
  const S = W.pd;
  if (S.cel[i] >= 0) zmienCel(S, i, -1, walka.male);
  if (S.t[i] > -1) S.t[i] -= DT;
  W.blad[i] = 9; W.celA[i] = -1;
}

const _PW = new Float64Array(3), _MW = new Float64Array(9);
/**
 * Wieża PD i okrętu ok w kroku (`Walka._wieze` — jedno wywołanie DUŻEJ funkcji: kompilator jej nie wkleja, więc pętla wież
 * zostaje w budżecie wklejania i małe funkcje w niej — `zawin`, wyprzedzenie — dalej się wklejają; mała funkcja-przejściówka
 * zjadała ten budżet i pętla wież pakowała liczby): obrona wyłączona albo nic w zasięgu okrętu — wieża wolna
 * (`wiezaPdBezCelu`, bez ramy wieży i obrotu); inaczej rama wieży (`ramaWiezy`), cel, obrót, strzał. vb / wb — prędkość
 * i obrót kadłuba, `aktywna` — obrona okrętu działa (`obronaAktywna`). Bez alokacji.
 */
export function wiezaPd(walka, ok, W, i, w, B, vb, wb, aktywna) {
  if (!aktywna || W.pd.nZ === 0) { wiezaPdBezCelu(walka, W, i); return; }
  const P = _PW, M = _MW, bi = W.bi[i];
  ramaWiezy(ok, w, P, M);
  const S = W.pd, Mc = walka.male;
  let s = S.cel[i];
  // martwy cel (albo slot z nowym wcieleniem) — wieża wolna i wybiera od razu
  if (s >= 0 && !(Mc.zyje[s] && Mc.gen[s] === S.gen[i])) { s = -1; zmienCel(S, i, -1, Mc); S.t[i] = 0; }
  S.t[i] -= DT;
  // (obrona działa i są zagrożenia — inaczej `wiezaPdBezCelu` na początku)
  if (s >= 0) {
    const zas = walka.lot(B).zasieg, dx = Mc.x[s] - P[0], dy = Mc.y[s] - P[1], dz = Mc.z[s] - P[2];
    if (dx * dx + dy * dy + dz * dz > zas * zas) { s = -1; zmienCel(S, i, -1, Mc); S.t[i] = 0; }
  }
  // wybór (z celem — co odswiezS, bez celu — co odswiezS / 3: wybór kosztuje linię ognia na kandydata)
  if (S.t[i] <= 0) { s = wybierzCelPd(walka, ok, W, i, w, B, bi, P, M); S.t[i] = s < 0 ? PD.odswiezS / 3 : PD.odswiezS; }
  if (s < 0) { W.blad[i] = 9; W.celA[i] = -1; return; }
  W.celA[i] = -1;
  // punkt z wyprzedzeniem (prędkość względna — pocisk dziedziczy prędkość okrętu); wiązka — bez wyprzedzenia
  const lot = walka.lot(B);
  const R = w.rodzina ? RODZINY_WIEZ[w.rodzina] : null;
  let tx = Mc.x[s], ty = Mc.y[s], tz = Mc.z[s];
  if (B.rodzaj === RODZAJ.POCISK && lot.predkosc > 0) {
    _E[0] = tx - P[0]; _E[1] = ty - P[1]; _E[2] = tz - P[2];
    _E[3] = Mc.vx[s] - vb.x; _E[4] = Mc.vy[s] - vb.y; _E[5] = Mc.vz[s] - vb.z; _E[6] = lot.predkosc;
    wyprzedzenieT(_E, _a, 3);
    // Przy bliskiej salwie Cruise wciąż przyspiesza i skręca po wyrzucie. Szacujemy
    // odchylenie od prostej najwyżej do kolejnego odświeżenia celu.
    if (Mc.rodzaj[s] === RODZAJ_MALEGO.RAKIETA && Mc.krokRuchu[s] === Mc.krokNr) {
      const t = Math.min(_a[3], PD.odswiezS), k = 0.5 * t * t;
      const dx = Mc.ax[s] * k, dy = Mc.ay[s] * k, dz = Mc.az[s] * k;
      tx += dx; ty += dy; tz += dz;
      _E[0] += dx; _E[1] += dy; _E[2] += dz;
    }
    // Radar liczy od czopa. Dla bliskiej rakiety lecącej w poprzek kilka metrów
    // lufy zmienia wyprzedzenie o promień celu. Drugi krok od przewidywanego wylotu.
    if (R) {
      const u = (R.t[0] + R.wylot) * w.skala / (Math.sqrt(_a[0] ** 2 + _a[1] ** 2 + _a[2] ** 2) || 1);
      _E[0] -= u * _a[0]; _E[1] -= u * _a[1]; _E[2] -= u * _a[2];
      wyprzedzenieT(_E, _a, 3);
    }
    tx += _E[3] * _a[3]; ty += _E[4] * _a[3]; tz += _E[5] * _a[3];
  }
  // obrót wieży (jak `Walka._wieze`): kurs i pochylenie w układzie wieży, szybkość z karty
  const ex = tx - P[0], ey = ty - P[1], ez = tz - P[2];
  const lx = M[0] * ex + M[3] * ey + M[6] * ez, ly = M[1] * ex + M[4] * ey + M[7] * ez, lz = M[2] * ex + M[5] * ey + M[8] * ez;
  let bl = 0;
  if (R) {
    const yawD = Math.atan2(ly, lx);
    const hz = Math.max(1, Math.sqrt(lx * lx + ly * ly) - R.t[0] * w.skala);
    const pitchD = Math.atan2(lz - R.t[1] * w.skala, hz);
    const pc = Math.min(R.katMax, Math.max(R.katMin, pitchD));
    // kąty zawinięte w [−π, π] w miejscu (funkcja `zawin` nie wkleja się w tej dużej funkcji — liczby szły w pudełka)
    let dy = (yawD - W.yaw[i]) % TWO_PI; if (dy > Math.PI) dy -= TWO_PI; else if (dy < -Math.PI) dy += TWO_PI;
    const my = B.obrot * DT;
    // AGENT: bez rzadkiej gałęzi na szwie ±π. Pierwsze przekroczenie w długiej
    // salwie wyrzucało całą funkcję z kodu zoptymalizowanego V8.
    const ny = (W.yaw[i] + (dy > my ? my : dy < -my ? -my : dy)) % TWO_PI;
    W.yaw[i] = ny - TWO_PI * (Number(ny > Math.PI) - Number(ny < -Math.PI));
    const dp = pc - W.pitch[i], mp = B.obrotPion * DT;
    W.pitch[i] += dp > mp ? mp : dp < -mp ? -mp : dp;
    let ry = (yawD - W.yaw[i]) % TWO_PI; if (ry > Math.PI) ry -= TWO_PI; else if (ry < -Math.PI) ry += TWO_PI;
    bl = pc === pitchD ? (ry < 0 ? -ry : ry) + Math.abs(pitchD - W.pitch[i]) : 9;
  }
  W.blad[i] = bl;
  if (W.przel[i] > 0 || bl > PD.progCelowania) return;
  if (walka.nPd >= PD.maksPociskow) { walka.licz.pdLimit++; return; }
  // wylot czynnej lufy (obrót lufy po tym kroku) — `wylotLufyT` w miejscu: wołana z PD ~raz na krok nie wchodziła w kod
  // optymalizowany i pakowała liczby (~2 KB na wywołanie); linia ognia z wylotu w punkt wyprzedzenia
  if (R) {
    const yw = W.yaw[i], pt = W.pitch[i], cy = Math.cos(yw), sy = Math.sin(yw), cp = Math.cos(pt), sp = Math.sin(pt), s = w.skala;
    const fx = cp * cy, fy = cp * sy, fz = sp, ux = -sp * cy, uy = -sp * sy, uz = cp;
    _kd[0] = M[0] * fx + M[1] * fy + M[2] * fz;
    _kd[1] = M[3] * fx + M[4] * fy + M[5] * fz;
    _kd[2] = M[6] * fx + M[7] * fy + M[8] * fz;
    const k = W.lufa[i], L0 = R.lufy[k], dl = R.wylot + (R.przes ? R.przes[k] : 0);
    const lx = (R.t[0] * cy + fx * dl - sy * L0[0] + ux * L0[1]) * s, ly = (R.t[0] * sy + fy * dl + cy * L0[0] + uy * L0[1]) * s, lz = (R.t[1] + fz * dl + uz * L0[1]) * s;
    _wy[0] = P[0] + M[0] * lx + M[1] * ly + M[2] * lz; _wy[1] = P[1] + M[3] * lx + M[4] * ly + M[5] * lz; _wy[2] = P[2] + M[6] * lx + M[7] * ly + M[8] * lz;
  } else { _yp[0] = W.yaw[i]; _yp[1] = W.pitch[i]; wylotLufyT(w, _yp, 0, P, M, _wy, _kd); }
  // Wiązka i pocisk podążają za lufą także w czasie obrotu i na ograniczniku.
  const l = Math.sqrt((tx - _wy[0]) ** 2 + (ty - _wy[1]) ** 2 + (tz - _wy[2]) ** 2);
  let dx = _kd[0], dy = _kd[1], dz = _kd[2];
  const rz = PD_ROZRZUT[bi];
  if (rz > 0) {
    const ux = Math.abs(dz) < 0.9 ? 0 : 1, uz = Math.abs(dz) < 0.9 ? 1 : 0;
    let ax = dy * uz, ay = dz * ux - dx * uz, az = -dy * ux;
    const al = Math.sqrt(ax * ax + ay * ay + az * az) || 1; ax /= al; ay /= al; az /= al;
    const bx = dy * az - dz * ay, by = dz * ax - dx * az, bz = dx * ay - dy * ax;
    const L = walka._pdLos, r1 = (losPd(L) * 2 - 1) * rz * 0.5, r2 = (losPd(L) * 2 - 1) * rz * 0.5;
    dx += ax * r1 + bx * r2; dy += ay * r1 + by * r2; dz += az * r1 + bz * r2;
    const q = Math.sqrt(dx * dx + dy * dy + dz * dz); dx /= q; dy /= q; dz /= q;
  }
  // Sprawdzamy kierunek po rozrzucie, nie odcinek do środka celu.
  // Przy samym wylocie wystarczy zarys pancerza bez zapasu większego od prześwitu CIWS.
  if (ok.d.mapa) {
    _t[0] = _wy[0] + dx * l; _t[1] = _wy[1] + dy * l; _t[2] = _wy[2] + dz * l;
    ok.model.doRamyT(_wy, 0, _q0); ok.model.doRamyT(_t, 0, _q1);
    if (liniaOgniaZajeta(ok.d.mapa, _q0, _q1, LINIA_OGNIA.krok, 0, LINIA_OGNIA.odLufy)) {
      walka.licz.pdLinia++; W.przel[i] = B.przeladowanie;
      if (S.t[i] > PD.odswiezS / 3) S.t[i] = PD.odswiezS / 3;
      return;
    }
  }
  const pos = ok.model.bodies[0].pos;
  const rx = _wy[0] - pos.x, ry = _wy[1] - pos.y, rzz = _wy[2] - pos.z;
  _v[0] = vb.x + wb.y * rzz - wb.z * ry; _v[1] = vb.y + wb.z * rx - wb.x * rzz; _v[2] = vb.z + wb.x * ry - wb.y * rx;
  _kd[0] = dx; _kd[1] = dy; _kd[2] = dz;      // kierunek w tablicy — liczby w argumentach wywołania niewklejonego idą w pudełka
  // TOR PRZEZ WŁASNY OKRĘT po rozrzucie (siatka trafień — płyty, belki, inne wieże; ta sama droga co działa, `_torWlasny`):
  // mapa wysokości wyżej nie widzi belek ani wież obok. Zajęty — bez strzału, ale z przeładowaniem (bez promienia w każdym
  // kroku) i z rychłym wyborem celu. Pełna pula blokuje też tymczasowy slot wiązki.
  if (walka.n < walka.px.length && torPrzezWlasnyOkret(walka, ok, w, _wy, _kd)) {
    walka.licz.pdWlasnyTor++;
    W.przel[i] = B.przeladowanie;
    if (S.t[i] > PD.odswiezS / 3) S.t[i] = PD.odswiezS / 3;
    return;
  }
  // życie pocisku: do punktu wyprzedzenia + zapas, przy prędkości względnej pocisku (broń × k; prędkość okrętu bez znaczenia)
  // Flak ma też zapalnik czasowy ustawiony na punkt wyprzedzenia.
  if (B.energia > 0 && walka.nastawy.zasoby && !W.zasoby.bierzWprost(B.energia)) return;      // laser PD bez energii czeka
  walka._pdZycie[0] = lot.predkosc > 0 ? (l + (PD_FLAK[bi] ? 0 : PD.zapasLotu)) / lot.predkosc : 0;
  walka._pdDlugosc[0] = l + PD.zapasLotu;      // wiązka (laser PD): do celu z zapasem
  walka.strzalPd(ok, w, i, B, bi, _wy, _kd, _v);
  if (B.naprzemienne) W.lufa[i] = (W.lufa[i] + 1) % R.lufy.length;
  W.przel[i] = B.przeladowanie * (1 + (losPd(walka._pdLos) * 2 - 1) * 0.06);
  S.strzaly++;
}

/**
 * Pocisk PD (odcinek kroku w SEG = [ax, ay, az, bx, by, bz], świat) broni `bi` w małe cele wrogie stronie `stronaI` albo
 * lecące w okręt `strzelec` (id, −1 — brak; okręt neutralny broni się przed rakietą wycelowaną w niego):
 * najbliższe trafienie → slot w `wynik[0]`, u w `wynik[1]`; true / false. Zapalnik CIWS w myśliwce — `PD_ZAPALNIK[bi]`.
 * Odcinek w tablicy — gorąca pętla pocisków (liczby w argumentach wywołania niewklejonego idą w pudełka).
 */
export function trafienieMalych(M, stronaI, bi, SEG, wynik, strzelec) {
  const ax = SEG[0], ay = SEG[1], az = SEG[2];
  const L = Math.abs(SEG[3] - ax) + Math.abs(SEG[4] - ay) + Math.abs(SEG[5] - az);
  const zap = PD_ZAPALNIK[bi];
  let best = -1, bestU = 2;
  for (let s = 0; s < M.hi; s++) {
    if (!M.zyje[s] || !(M.wrogi(s, stronaI) || (M.cel[s] === strzelec && strzelec >= 0 && M.strona[s] !== stronaI))) continue;
    // szybkie odrzucenie: pudło odcinka ± (ruch celu + kula + zapas)
    const z = PD_FLAK[bi] || M.rodzaj[s] === RODZAJ_MALEGO.MYSLIWIEC ? zap : 0;
    const R = L + (Math.abs(M.vx[s]) + Math.abs(M.vy[s]) + Math.abs(M.vz[s])) * DT * 2 + M.promien[s] + z + 1;
    if (Math.abs(M.x[s] - ax) > R || Math.abs(M.y[s] - ay) > R || Math.abs(M.z[s] - az) > R) continue;
    const u = M.trafienieOdcinkaT(s, SEG, z);
    if (u >= 0 && u < bestU) { bestU = u; best = s; }
  }
  if (best < 0) return false;
  wynik[0] = best; wynik[1] = bestU;
  return true;
}

/** Odłamki flaku w chwili u kroku. Pozycja każdej rakiety i maszyny jak w MaleCele.trafienieOdcinkaT. */
export function odlamkiFlaku(M, strona, bi, strzelec, x, y, z, u) {
  const d = MASTER_WEAPONS[ID[bi]], R = d.flakBurstRadius;
  let ile = 0;
  for (let s = 0; s < M.hi; s++) {
    if (!M.zyje[s] || !(M.wrogi(s, strona) || (M.cel[s] === strzelec && strzelec >= 0 && M.strona[s] !== strona))) continue;
    const ruszyl = M.krokRuchu[s] === M.krokNr;
    const dx = M.x[s] - x + (ruszyl ? (M.px[s] - M.x[s]) * (1 - u) : M.vx[s] * DT * u);
    const dy = M.y[s] - y + (ruszyl ? (M.py[s] - M.y[s]) * (1 - u) : M.vy[s] * DT * u);
    const dz = M.z[s] - z + (ruszyl ? (M.pz[s] - M.z[s]) * (1 - u) : M.vz[s] * DT * u);
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > R * R) continue;
    M.zadaj(s, PD_OBRAZENIA[bi] * (1 - (1 - d.flakFalloff) * Math.sqrt(d2) / R), strzelec);
    ile++;
  }
  return ile;
}

/** Promień wiązki PD (SEG jak wyżej; natychmiast: cele w swoim miejscu teraz) w małe cele wrogie → slot i u w `wynik`. */
export function promienWMale(M, stronaI, SEG, wynik, strzelec) {
  const ax = SEG[0], ay = SEG[1], az = SEG[2], sx = SEG[3] - ax, sy = SEG[4] - ay, sz = SEG[5] - az, L2 = sx * sx + sy * sy + sz * sz;
  if (L2 < 1e-9) return false;
  let best = -1, bestU = 2;
  for (let s = 0; s < M.hi; s++) {
    if (!M.zyje[s] || !(M.wrogi(s, stronaI) || (M.cel[s] === strzelec && strzelec >= 0 && M.strona[s] !== stronaI))) continue;
    const ox = M.x[s] - ax, oy = M.y[s] - ay, oz = M.z[s] - az;
    const u = (ox * sx + oy * sy + oz * sz) / L2;
    if (u < 0 || u > 1) continue;
    const qx = ox - sx * u, qy = oy - sy * u, qz = oz - sz * u, r = M.promien[s];
    if (qx * qx + qy * qy + qz * qz > r * r) continue;
    if (u < bestU) { bestU = u; best = s; }
  }
  if (best < 0) return false;
  wynik[0] = best; wynik[1] = bestU;
  return true;
}
