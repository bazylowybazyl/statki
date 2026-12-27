// ============================================================
// NOWA GRA — WIEŻE W RĘCE (moduł czysty): stan każdej wieży, którą strzela lewy przycisk, do pierścienia celownika (`celownik.js`).
// Liczony co klatkę z lustra okrętu (`ok.walka`), bez alokacji. Jedna grupa broni = jeden pierścień, jedna wieża = jeden odcinek;
// superkapitał ma w baterii kilkadziesiąt wież, więc powyżej `NAJWIECEJ` sąsiednie dzielą odcinek.
// ============================================================
import { bronOkretu } from '../../okrety-szkielet/walka/bronie.js';
import { WALKA } from '../../okrety-szkielet/walka/walka.js';

export const NAJWIECEJ = 16;
/** Broń, która ładuje się krócej [s], nie każe na siebie czekać: jej odcinki nie czerwienieją. */
export const SZYBKA_BRON = 1.5;
export const WIEZA = Object.freeze({ GOTOWA: 0, OBROT: 1, PRZELADOWANIE: 2, LADUNEK: 3, POZA_LUKIEM: 4, BRAK_MOCY: 5, PUSTA: 6, ZNISZCZONA: 7 });
const W = WIEZA, POZA_POLEM = 9;      // `blad` wieży, której mechanizm nie obróci w stronę kursora (`walka.js`)
/** Przy wciśniętym spuście rdzeń wpisuje tyle wieży, której tor zasłania własny kadłub: nie strzeli, choć jest naładowana. */
const ZASLONIETA = WALKA.progCelowania * 1.01, nieStrzeli = (b) => b >= POZA_POLEM || Math.abs(b - ZASLONIETA) < 1e-5;

const pierscien = () => ({ grupa: 0, n: 0, szybka: false, stan: new Uint8Array(NAJWIECEJ), postep: new Float32Array(NAJWIECEJ), _i: [] });
/** `pier` — pierścienie od środka, `ile` — ile z nich ma broń w ręce. */
export const utworzWiezeWRece = () => ({ ile: 0, pier: [pierscien(), pierscien()], _def: null, _klucz: -1 });

/** Prawa połowa pierścienia = prawa burta od dziobu do rufy, lewa = lewa burta od rufy do dziobu. */
function kolejnosc(def, grupa, out) {
  out.length = 0;
  for (let i = 0; i < def.length; i++) if (def[i].grupa === grupa) out.push(i);
  const prawa = (i) => def[i].p[1] < 0;
  return out.sort((a, b) => (prawa(a) !== prawa(b) ? (prawa(a) ? -1 : 1) : prawa(a) ? def[b].p[0] - def[a].p[0] : def[a].p[0] - def[b].p[0]) || a - b);
}

/**
 * `ok` — okręt gracza (lustro), `pas` — stan pasa (`stanPasa.js`: która broń jest w ręce), `Z` — energia i amunicja okrętu albo null.
 */
export function zbierzWieze(out, ok, pas, Z = null) {
  const T = ok?.walka, def = T?.def; out.ile = 0;
  if (!def || !T.zyje) return out;
  let klucz = T.wersjaBroni | 0;
  for (let k = 0; k < 2; k++) klucz = klucz * 2 + (pas._bronie[k].jest && pas._bronie[k].wRece ? 1 : 0);
  const nowe = klucz !== out._klucz || def !== out._def; out._klucz = klucz; out._def = def;
  for (let k = 0; k < 2; k++) {
    const b = pas._bronie[k]; if (!b.jest || !b.wRece) continue;
    const P = out.pier[out.ile++], L = P._i;
    if (nowe) {
      P.grupa = k + 1; kolejnosc(def, P.grupa, L); P.n = Math.min(NAJWIECEJ, L.length); P.szybka = true;
      for (let i = 0; i < L.length; i++) if (bronOkretu(def[L[i]].bron).przeladowanie >= SZYBKA_BRON) P.szybka = false;
    }
    for (let s = 0; s < P.n; s++) odcinek(P, s, T, def, Z, Math.floor(s * L.length / P.n), Math.floor((s + 1) * L.length / P.n));
  }
  return out;
}

/** Odcinek z jednej albo kilku wież: wieże zniszczone i poza polem ostrzału się nie liczą, dopóki zostaje choć jedna, która strzeli. */
function odcinek(P, s, T, def, Z, od, doo) {
  let zywe = 0, ile = 0, suma = 0, laduje = false, ladunek = false, moc = false, puste = 0, obrot = false;
  for (let q = od; q < doo; q++) {
    const i = P._i[q]; if (!T.zyje[i]) continue;
    zywe++; if (nieStrzeli(T.blad[i])) continue;
    ile++;
    if (Z && Z.amunicjaMaks[i] > 0 && Z.amunicja[i] <= 0) { puste++; continue; }
    if (T.ladowanie[i] > 0) { ladunek = true; suma += T.ladowanie[i]; continue; }
    if (T.przel[i] > 0) { laduje = true; suma += Math.max(0, 1 - T.przel[i] / bronOkretu(def[i].bron).przeladowanie); continue; }
    if (Z && Z.koszt[i] > Z.energia) { moc = true; suma += Z.energia / Z.koszt[i]; continue; }
    suma += 1; if (T.blad[i] > WALKA.progCelowania) obrot = true;
  }
  P.stan[s] = !zywe ? W.ZNISZCZONA : !ile ? W.POZA_LUKIEM : puste === ile ? W.PUSTA : ladunek ? W.LADUNEK : laduje ? W.PRZELADOWANIE : moc ? W.BRAK_MOCY : obrot ? W.OBROT : W.GOTOWA;
  P.postep[s] = ile ? suma / ile : 0;
}
