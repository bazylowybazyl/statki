// City builder — GOŚCIE I HOTELE: ktoś, kto jest w mieście, ale w nim nie mieszka. Czysty JS, bez three, DOM i Math.random.
//
// PARTIA GOŚCI (jedno pojęcie na wszystkich, zlecenie 2026-12-27: „żeby później turyści weszli bez przebudowy”):
//   { nr, rodzaj: 'zaloga' | 'ekipa' | …, skad: skąd przybyli (tekst), osob, od, do [s czasu gry], kr — ile wyda jedna osoba, gdzie —
//     numer budynku hotelu w `G.B` albo 0 (śpią na swoim statku przy cytadeli), wydaje — mnożnik wydatków (hotel), impreza — numer imprezy albo null }
// Wchodzą tylko przez `przyjmijGosci`. Grupa, która nie mieści się w jednym hotelu, dzieli się na kilka partii.
// AGENT: turystyka kosmiczna ma wołać `przyjmijGosci(G, { rodzaj: 'turysta', skad: 'Mars', osob, naS, kr })` i nic więcej. Hotele, kasyna
// i `podroze` (wyjazdy dla agentów) obsłużą ją bez zmian.
//
// Dziś są dwa źródła: załoga każdego statku z osadnikami (do następnego lotu) i ekipa imprezy (od tygodnia przed nią). Osadnicy bez
// domu nie są gośćmi: zostają mieszkańcami w cytadeli, a hotel daje im tylko łóżko (`lozkaDlaOsadnikow`).
import { ROZRYWKA } from './rozrywkaLiczby.js';
import { GOSPODARKA, miejscaStatku } from './gospodarkaLiczby.js';

const Q = ROZRYWKA.goscie;
export const NAZWY_GOSCI = Object.freeze({ zaloga: 'załogi statków', ekipa: 'ekipy imprez', turysta: 'turyści' });

/** Łóżka hotelu z obsługą (bez prądu, wody albo drogi — zero). */
export const lozkaHotelu = (m) => (m.dziala ? Math.floor(m.d.lozek * m.obsluga) : 0);

/** Przyjmuje grupę na `naS` sekund. Zwraca, ile osób dostało łóżko w hotelu. */
export function przyjmijGosci(G, { rodzaj, skad = '', osob, naS, kr = 0, impreza = null }) {
  const R = G.rozrywka;
  // ekipa ma rezerwację: załogi statków oddają jej łóżka i wracają na pokład
  if (rodzaj === 'ekipa') for (const p of R.goscie) if (p.rodzaj === 'zaloga' && p.gdzie) { const m = R.wg.hotele.find((h) => h.nr === p.gdzie); if (m) m.zajete -= p.osob; p.gdzie = 0; p.wydaje = Q.bezNoclegu; }
  let zostalo = Math.round(osob), wHotelu = 0;
  const wpisz = (ile, m) => { if (ile > 0) R.goscie.push({ nr: R.nrGosci++, rodzaj, skad, osob: ile, od: G.czas, do: G.czas + naS, kr, gdzie: m ? m.nr : 0, wydaje: m ? m.d.wydaje : Q.bezNoclegu, impreza }); };
  // załogi szukają najtańszych łóżek, reszta gości najlepszych
  const hotele = [...R.wg.hotele].sort((a, b) => (rodzaj === 'zaloga' ? 1 : -1) * (a.d.nocleg - b.d.nocleg) || a.nr - b.nr);
  for (const m of hotele) {
    if (zostalo <= 0) break;
    const n = Math.min(zostalo, Math.max(0, lozkaHotelu(m) - m.zajete));
    if (n > 0) { wpisz(n, m); m.zajete += n; zostalo -= n; wHotelu += n; }
  }
  wpisz(zostalo, null);
  return wHotelu;
}

/** Krok gości: odjazdy, zamknięte hotele, załoga nowego statku. */
export function krokGosci(G) {
  const R = G.rozrywka;
  R.goscie = R.goscie.filter((p) => p.do > G.czas);
  for (const m of R.wg.hotele) m.zajete = 0;
  for (const p of R.goscie) {
    if (!p.gdzie) continue;
    const m = R.wg.hotele.find((h) => h.nr === p.gdzie);
    if (m && m.zajete + p.osob <= lozkaHotelu(m)) m.zajete += p.osob; else { p.gdzie = 0; p.wydaje = Q.bezNoclegu; }               // hotel stanął: wracają na statek
  }
  if (G.statek.nr !== R.statekNr) {
    R.statekNr = G.statek.nr;
    const Z = Q.zaloga, jest = (l) => l.some((m) => m.dziala);
    const czesc = Z.czesc + (jest(R.wg.kasyna) ? Z.kasyno : 0) + (jest(R.wg.miasteczka) ? Z.miasteczko : 0) + Z.luksus * Math.max(0, ...R.wg.kasyna.map((m) => (m.dziala && m.d.luksus && m.hotel ? m.luksus : 0)));
    przyjmijGosci(G, { rodzaj: 'zaloga', skad: 'statek z osadnikami', osob: miejscaStatku(G.sumy.ludnosc) * czesc * Math.min(1.3, G.renoma / 60), naS: GOSPODARKA.statek.co, kr: Z.wydatek });
  }
  const L = R.lozka;
  L.razem = L.goscie = 0;
  for (const m of R.wg.hotele) { L.razem += lozkaHotelu(m); L.goscie += m.zajete; }
  L.osadnicy = Math.min(L.razem - L.goscie, G.sumy.wCytadeli);
  // osadnicy zajmują łóżka po kolei, żeby każdy hotel wiedział, ilu ich ma
  let o = L.osadnicy;
  for (const m of [...R.wg.hotele].sort((a, b) => a.d.nocleg - b.d.nocleg || a.nr - b.nr)) { m.osadnicy = Math.min(o, lozkaHotelu(m) - m.zajete); o -= m.osadnicy; }
}
/** Łóżka, w których osadnicy mogą czekać na dom (poza noclegiem cytadeli). */
export const lozkaDlaOsadnikow = (R) => R.lozka.razem - R.lozka.goscie;
/** Łóżka dla ekipy imprezy: wolne i te, które oddadzą jej załogi statków. */
export function lozkaDlaEkipy(R) { let n = R.lozka.razem - R.lozka.goscie; for (const p of R.goscie) if (p.rodzaj === 'zaloga' && p.gdzie) n += p.osob; return Math.max(0, n); }
