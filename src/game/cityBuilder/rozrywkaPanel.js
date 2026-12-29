// City builder — ROZRYWKA W BUDŻECIE I W PANELU: wpływy do bilansu, pieniądze z imprez, komplet danych panelu. Czysty JS, bez three,
// DOM i Math.random.
//
// WPIĘCIE. Budżet (`podatkiBudzetu.js`): `wplywyRozrywki(G)` do bilansu „na dziś”, `wplywyMiesiaca(G)` do rozliczenia, potem
// `nowyMiesiacRozrywki(G)`; co krok `b.konto += odbierzKase(G)` (bilety po imprezie). Koszt imprezy schodzi z konta przy zamówieniu.
// Strona: panel dostaje `danePanelu`, `prognozaImprezy`, `zamowImpreze`, `odwolajImpreze`, `ustawCene`, `ustawLimit`.
import { ROZRYWKA, MIEJSCA, IMPREZY, NAZWY_KLAS } from './rozrywkaLiczby.js';
import { mnoznikRozrywki, powodKasyna } from './rozrywkaMiasta.js';
import { godzinaO, kiedyO, zegarek } from './rozrywkaDoba.js';
import { NAZWY_GOSCI, lozkaHotelu } from './rozrywkaGoscie.js';
import { prognozaImprezy, zamowImpreze, odwolajImpreze, przeszkoda, kosztImprezy, godziny, terminy, widzowTeraz, OCENY } from './rozrywkaImprezy.js';
export { prognozaImprezy, zamowImpreze, odwolajImpreze, przeszkoda };

const C = ROZRYWKA, NAZWY = [['miasteczko', 'Bilety do wesołego miasteczka'], ['kasyna', 'Kasyna'], ['hotele', 'Hotele']];
const wiersze = (z) => NAZWY.filter(([k]) => Math.round(z[k]) > 0).map(([k, n]) => [n, Math.round(z[k])]);
/** Wiersze przychodu, gdyby miesiąc trwał jak ta chwila: [[nazwa, kr], …]. */
export const wplywyRozrywki = (G) => wiersze(G.rozrywka.tempo);
/** Wiersze przychodu zebranego w tym miesiącu. */
export const wplywyMiesiaca = (G) => wiersze(G.rozrywka.miesiacTeraz);
/** Imprezy w tym miesiącu: bilety minus organizacja [kr]; te pieniądze już są na koncie. */
export const imprezyMiesiaca = (G) => Math.round(G.rozrywka.miesiacTeraz.imprezy);
export function nowyMiesiacRozrywki(G) { const M = G.rozrywka.miesiacTeraz; for (const k in M) M[k] = 0; }
/** Pieniądze z biletów czekające na konto; zeruje licznik. */
export function odbierzKase(G) { const v = Math.round(G.rozrywka.kasa); G.rozrywka.kasa -= v; return v; }

/** Cena biletu do wesołego miasteczka [kr]. */
export function ustawCene(G, v) { const Z = MIEJSCA['wesole-miasteczko'].cena; G.rozrywka.cena = Number.isFinite(+v) ? Math.max(0, Math.min(Z.max, Math.round(+v * 2) / 2)) : Z.zwykla; }
/** Limit stawek w kasynach. */
export function ustawLimit(G, tak) { G.rozrywka.limit = !!tak; }

const ETAPY = C.imprezy, minSek = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Zdanie dla gracza o zdarzeniu { typ: 'impreza', stan, … } z kroku gospodarki. */
export function opisZdarzenia(q) {
  const n = IMPREZY[q.klucz].nazwa, czego = q.brak === 'prad' ? 'prądu' : 'wody';
  if (q.stan === 'zjazd') return `${n}: widzowie jadą na stadion, start za ${minSek(q.za)}.`;
  if (q.stan === 'start') return `Zaczyna się: ${n}. Widzów: ${q.widzow}.`;
  if (q.stan === 'zagrozona') return `${n}: stadion nie ma ${czego}, impreza przepadnie za ${Math.ceil(q.za)} s.`;
  if (q.stan === 'wznowiona') return `${n}: impreza trwa dalej.`;
  return `${n}: ${OCENY[q.ocena] ?? 'koniec'}.`;
}
/** Co się teraz dzieje z zamówioną imprezą, jednym zdaniem. */
function coTeraz(G, e) {
  if (e.stan === 'plan') return `${kiedyO(G, e.start)}, start za ${minSek(Math.max(0, e.start - G.czas))}`;
  if (e.stan === 'zjazd') return `widzowie jadą, na trybunach ${widzowTeraz(G, e)} z ${e.widzow}, start o ${zegarek(godzinaO(G, e.start))}, za ${minSek(Math.max(0, e.start - G.czas))}`;
  if (e.stan === 'trwa') return `trwa, widzów ${e.widzow}, koniec za ${minSek(Math.max(0, e.koniec - G.czas))}`;
  return 'widzowie wracają do domów';
}

/** Komplet danych panelu rozrywki. */
export function danePanelu(G, b) {
  const R = G.rozrywka, W = R.wg, s = R.srednie, suma = (l, f) => l.reduce((a, m) => a + f(m), 0), zysk = (l) => Math.round(suma(l, (m) => (m.dziala ? m.wplyw : 0) - m.d.utrzymanie));
  const goscie = {};
  for (const p of R.goscie) goscie[p.rodzaj] = (goscie[p.rodzaj] || 0) + p.osob;
  const zyje = s.potrzeba < 0.02 ? 1 : Math.min(1, s.ma / s.potrzeba);
  return {
    konto: b ? b.konto : null, godzina: zegarek(godzinaO(G, G.czas)),
    terminy: (stadion, klucz) => terminy(G, stadion, klucz), etapy: { zjazd: ETAPY.zjazd, trwa: ETAPY.trwa, rozjazd: ETAPY.rozjazd },
    stadiony: W.stadiony.map((m) => ({ id: m.b.id, nazwa: m.d.nazwa, miejsc: m.d.miejsc, klasa: m.d.klasa, dziala: m.dziala })),
    imprezy: Object.entries(IMPREZY).map(([klucz, d]) => ({ klucz, nazwa: d.nazwa, klasa: d.klasa, potrzebny: NAZWY_KLAS[d.klasa], koszt: d.koszt, tygodni: d.tygodni, godziny: godziny(klucz).map(zegarek).join(' lub '), bilet: d.bilet, renoma: d.renoma, radosc: d.radosc, goscie: d.goscie, prad: d.prad, jest: W.stadiony.some((m) => m.d.klasa >= d.klasa) })),
    reklama: C.imprezy.reklama.map((r) => r.nazwa), kosztReklamy: (klucz, i) => kosztImprezy(klucz, i) - IMPREZY[klucz].koszt,
    plan: R.imprezy.map((e) => ({ nr: e.nr, klucz: e.klucz, nazwa: IMPREZY[e.klucz].nazwa, stadion: e.stadion, start: e.start, kiedy: coTeraz(G, e), etap: e.stan, trwa: e.stan !== 'plan', stoi: e.stoi, przerwaZa: Math.max(0, Math.ceil(C.imprezy.przerwa - e.przerwa)), widzow: e.widzow, zwrot: Math.round(e.koszt * C.imprezy.anulowanie) })),
    historia: R.historia.map((w) => ({ ...w, nazwa: IMPREZY[w.klucz].nazwa, nazwaOceny: OCENY[w.ocena] })),
    wypoczynek: { procent: Math.round(100 * zyje), potrzebny: s.potrzeba >= 0.02, chetni: Math.round(100 * mnoznikRozrywki(R)), bezParku: Math.round(100 * s.bezParku), dostepne: R.dostepne },
    miejsca: {
      parki: { ile: W.parki.length, mieszkancow: Math.round(suma(W.parki, (m) => m.chetnych) / C.wizyty.park), miejsc: suma(W.parki, (m) => m.d.mieszkancow) },
      miasteczko: { ile: W.miasteczka.length, cena: R.cena, zakres: MIEJSCA['wesole-miasteczko'].cena, gosci: Math.round(suma(W.miasteczka, (m) => m.chetnych * m.przyjmuje)), kr: zysk(W.miasteczka) },
      kasyna: { ile: W.kasyna.length, limit: R.limit, kr: zysk(W.kasyna), lista: W.kasyna.map((m) => ({ id: m.b.id, nazwa: m.d.nazwa, zysk: Math.round(m.zysk), powod: powodKasyna(G, m) })), dlugi: Math.round(100 * R.dlug), przestepczosc: Math.round(100 * s.przestepczosc) },
      hotele: { ile: W.hotele.length, lozek: suma(W.hotele, lozkaHotelu), goscie: R.lozka.goscie, osadnicy: R.lozka.osadnicy, kr: zysk(W.hotele) }
    },
    goscie: Object.entries(goscie).map(([k, n]) => [NAZWY_GOSCI[k] || k, n])
  };
}
