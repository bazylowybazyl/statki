// PRAWDZIWY RING W PRAWDZIWEJ SCENIE FIZYKI (testy i próby w Node): te same pliki, opis i budowa co w grze (`src/okrety-szkielet/ring/budowa.js`),
// więc okręt zderza się tu z tym samym, z czym w workerze. Pola z plików wczytują się raz na proces.
import { ukladRingu } from '../../scripts/ring21-bryly/uklady.mjs';
import { punktOrbity21 } from '../../src/game/ringStocznia/orbita21.js';
import { CO_LEWA, lewaOrbity21 } from '../../src/game/ringStocznia/lewa21.js';
import { daneRuchuRingu, ustawRuchRingu } from '../../src/okrety-szkielet/ruchRingu/stan.js';
import { BudowaRingu } from '../../src/okrety-szkielet/ring/budowa.js';
import { PLIKI_RINGU, daneRingu, plikiRingu } from '../../src/okrety-szkielet/ring/dane.js';
import { oddajPartie } from '../../src/okrety-szkielet/obraz/glb.js';
import { daneLotu, odczytajBryly, ustawMiastoSceny } from '../../src/game/miastoB/lot.js';
import { bajtyBryl, daneMiasta } from './miastoB.mjs';
import { plikPola21 } from './przeloty21.mjs';
import { scenaAi } from './aiScena.mjs';

const _uklady = new Map(), _budowy = new Map();
/** Ring jak w grze: domyślnie Ziemia z miastem rozrywki i dworcami, bez przerwy na tor. */
export function ring(planeta = 'Ziemia', { przerwa = false, miastoB = true, dworce = true } = {}) {
  const k = [planeta, przerwa, miastoB, dworce].join(); if (_uklady.has(k)) return _uklady.get(k);
  const uklad = ukladRingu(planeta, { przerwa, miastoB, dworce }), o = uklad.droga.orbita, P = punktOrbity21(uklad.srodekRingu, o, 0), u = { X: Math.round(P.x), Y: Math.round(P.y) };
  if (o.miastoB) o.miastoB.uklad.osiedla = daneMiasta().osiedla;
  const w = { uklad, o, u, dworce, S: { x: uklad.srodekRingu.x - u.X, y: uklad.srodekRingu.y - u.Y } }; _uklady.set(k, w); return w;
}
/** Pole tego ringu zbudowane tak jak w workerze (opis przechodzi przez `structuredClone`, jak przez `postMessage`). */
export function budowa(w) {
  let B = _budowy.get(w); if (B) return B;
  B = new BudowaRingu(); for (const n of plikiRingu(w.o, w.dworce)) B.plik(n, plikPola21(PLIKI_RINGU[n]));
  B.zbuduj({ okrety: [], lustro: false }, structuredClone(daneRingu(w.o, w.uklad.srodekRingu, w.u, { dworce: w.dworce }))); _budowy.set(w, B); return B;
}
/** Scena gry przy ringu. `opcje`: { ring, ruch, miasto } — co z tego włączyć; reszta to opcje `scenaAi`. */
export async function scenaPrzyRingu(klucz, w = ring(), { kolizje = true, ruch = false, miasto = true, kukly = [], ...o } = {}) {
  const sc = await scenaAi(klucz, kukly, { zderzenia: 'kruche', ...o }); sc.wnetrznosci.ustaw(true); sc.ustawSprezystosc(true); sc.zderzeniaOdlamkow = true;
  for (const k in sc.modele) oddajPartie(sc.modele[k]);      // jak worker fizyki: kto w biegu sięgnie po dane obrazu modelu, dostaje błąd
  if (kolizje) { budowa(w).ustaw(sc, true); }
  if (ruch) ustawRuchRingu(sc, structuredClone(daneRuchuRingu(w.uklad.droga, w.uklad.srodekRingu, w.u, w.dworce)));
  if (miasto && w.o.miastoB) ustawMiastoSceny(sc, structuredClone(daneLotu(w.o.miastoB.uklad, w.uklad.srodekRingu, w.u, odczytajBryly(bajtyBryl()))));
  return sc;
}
/** Osie ringu → układ fizyki { x, y, z, kurs }. */
export const naRingu = (w, luk, bok = 0, z = 0) => punktOrbity21(w.S, w.o, luk, bok, z);
/** Środek [m] pierwszego doku na lewej stronie nie wcześniej niż `od`: między dokami jest wolny pokład, więc kto chce bryły od strony kosmosu, pyta układ. */
export function lukDoku(w, od) { const L = lewaOrbity21(w.o), q = {}; let k = Math.ceil(od / w.o.krok - .5); while (L.przeslo(k, q).co !== CO_LEWA.dok) k++; return (k + .5) * w.o.krok; }
/** Układ fizyki → osie ringu. */
export function wRingu(w, p) { const dx = p.x - w.S.x, dy = p.y - w.S.y; let a = w.o.kat - Math.atan2(dy, dx); a -= 2 * Math.PI * Math.floor(a / (2 * Math.PI) + .5); return { luk: a * w.o.r, bok: Math.sqrt(dx * dx + dy * dy) - w.o.r, z: p.z }; }
/** Okręt w osiach ringu, `kurs` [°] od kierunku lotu ku kosmosowi, prędkość wzdłuż dziobu. */
export function postaw(w, ok, { luk = 0, bok = 0, z = 0, kurs = 0, v = 0 }) {
  const p = naRingu(w, luk, bok, z), k = p.kurs + kurs * Math.PI / 180; ok.ustawPoze(p.x, p.y, z, k, Math.cos(k) * v, Math.sin(k) * v, 0);
}
export const kroki = (sc, n, ster = {}, co = null) => { for (const k in sc.wejscie) sc.wejscie[k] = !!ster[k]; for (let i = 0; i < n; i++) { sc.krok(); co?.(i); } };
/** Uszkodzenia okrętu w skrócie. */
export const stan = (ok) => ({ belki: ok.zerwLicz, plyty: ok.stan.licz.oderwane, kadlub: +(ok.wn?.kadlub ?? 1).toFixed(3), zginal: ok.zniszczony });
