// DOK OKRĘTU — PRZEŁĄCZNIKI, ZAPIS WYPOSAŻENIA I KAMERA (moduł czysty: bez DOM i three).
import { DOK_R01 } from '../../okrety-szkielet/dok/stanowiska.js';

/** TYMCZASOWY: czeka na ocenę użytkownika, potem dok zostaje w porcie na stałe. */
export const PRZELACZNIK_DOKU = Object.freeze({ id: 'dokOkretu', nazwa: 'Dok okrętu w porcie R01', krotko: 'dok okrętu', tryb: 'przeladuj', domyslna: 'wlaczony',
  opis: 'Dokowanie w D01 i D02, naprawa, wymiana broni i tankowanie. Klawisz I przed bramą doku.',
  opcje: [{ wartosc: 'wlaczony', etykieta: 'włączony' }, { wartosc: 'wylaczony', etykieta: 'wyłączony' }] });
/** TYMCZASOWY: skrót do oceny, żeby nie trzeba było najpierw przegrać bitwy. */
export const PRZELACZNIK_PROBY_DOKU = Object.freeze({ id: 'probaDoku', nazwa: 'Dok okrętu: szybka próba', krotko: 'próba doku', tryb: 'przeladuj', domyslna: 'wylaczona',
  opis: 'Gra zaczyna się przed bramą doku D01 z uszkodzonym okrętem i pustawym zbiornikiem.',
  opcje: [{ wartosc: 'wylaczona', etykieta: 'wyłączona' }, { wartosc: 'uszkodzony', etykieta: 'uszkodzony okręt przed dokiem' }] });
/** Czeka na decyzję użytkownika: co ma ograniczać paliwo. */
export const PRZELACZNIK_PALIWA = Object.freeze({ id: 'zuzyciePaliwa', nazwa: 'Paliwo', krotko: 'paliwo', tryb: 'naZywo', domyslna: 'brak',
  opis: 'Podróż: paliwo zużywają tylko warp i hipercruise, zwykły lot nic nie kosztuje.',
  opcje: [{ wartosc: 'brak', etykieta: 'bez zużycia' }, { wartosc: 'podroz', etykieta: 'zużywa podróż' }] });

// ------------------------------------------------------------------------------------------- zapis
const KLUCZ = 'hullfall.gra.wyposazenie';
/** Wyposażenie okrętu `klucz` z magazynu przeglądarki: { bron: { gniazdo: broń }, paliwo: 0…1 | null }. Uszkodzony zapis znaczy: brak zapisu. */
export function czytajWyposazenie(magazyn, klucz) {
  let w = null; try { w = JSON.parse(magazyn?.getItem(KLUCZ) ?? 'null')?.okrety?.[klucz]; } catch { w = null; }
  const bron = {}; if (w?.bron && typeof w.bron === 'object') for (const [g, b] of Object.entries(w.bron)) if (typeof b === 'string') bron[g] = b;
  return { bron, paliwo: Number.isFinite(w?.paliwo) ? Math.max(0, Math.min(1, w.paliwo)) : null };
}
export function zapiszWyposazenie(magazyn, klucz, { bron, paliwo }) {
  if (!magazyn) return false;
  let w = null; try { w = JSON.parse(magazyn.getItem(KLUCZ) ?? 'null'); } catch { w = null; }
  w = w?.v === 1 && w.okrety && typeof w.okrety === 'object' && !Array.isArray(w.okrety) ? w : { v: 1, okrety: {} }; w.okrety[klucz] = { bron, paliwo: Math.round(paliwo * 1e4) / 1e4 };
  try { magazyn.setItem(KLUCZ, JSON.stringify(w)); return true; } catch { return false; }
}

// ------------------------------------------------------------------------------------------- kamera
export const KAMERA_DOKU = Object.freeze({ praca: 1.15, bok: 34, kat: 57, kadr: 1.02, najmniej: 460, wejscie: 1.6, najblizej: .42, wPrawo: .16 });
/** Gniazdo stoczni wojskowej: oko zaraz za rufą, nad posadzką, a przed dziobem wylot i basen. */
export const KAMERA_GNIAZDA = Object.freeze({ ...KAMERA_DOKU, bok: 7, kat: 72, kadr: 1.4, najmniej: 235, wPrawo: .10 });
const DEG = Math.PI / 180, zestaw = (w) => (w?.tylem ? KAMERA_GNIAZDA : KAMERA_DOKU);
/**
 * Kadr doku na wspólnym rigu ringu: przy wlocie oko idzie za rufą, a gdy okręt siada w uchwytach, odchodzi w bok i w górę, skąd widać burtę, pokład
 * i ramiona. Od strony kosmosu, bo tam nie ma suwnicy. Kółko i Alt działają jak zawsze.
 */
export function utworzKadrDoku() {
  return { waga: 0, faza: null, kurs: 0, bok: 0, pochyl: 0, wPrawo: 0, dl: 1700, najblizej: 1950, byl: false, praca: null, kuPracy: [0, 0], przybliz: 1 };
}
/**
 * Krok na klatkę: `st` — migawka doku, `kat` — kierunek doku w kosmos (scena), `dl` — długość okrętu. `K.praca` { x, y, r } — miejsce wymiany broni w ramie
 * okrętu i wysokość kadru, w której się mieści: kadr podchodzi do niej, bo z całego okrętu w kadrze nie widać, co robi suwnica. `w` — wymiary stanowiska (`stanowiska.js`).
 */
export function krokKadruDoku(K, st, kat, dl, dt, w = null) {
  const T = zestaw(w); K.faza = st?.faza ?? null; K.dl = dl; K.T = T;
  const jest = !!K.faza, stoi = K.faza === 'osiada' || K.faza === 'stoi', e = 1 - Math.exp(-dt * KAMERA_DOKU.wejscie);
  K.waga = jest ? 1 : 0;
  if (jest) K.kurs = kat + (w?.tylem ? 0 : Math.PI);                    // w gnieździe patrzymy zza rufy ku wylotowi, w R01 ku planecie, okiem od strony kosmosu; oś rigu liczy się od północy, stąd ćwierć obrotu w `prowadzDok`
  const P = K.faza === 'stoi' || K.faza === 'odpina' ? K.praca : null, kurs = kat + (st?.strona === -1 ? 0 : Math.PI), c = Math.cos(kurs), s = Math.sin(kurs), e2 = 1 - Math.exp(-dt * KAMERA_DOKU.praca);
  K.kuPracy[0] += ((P ? c * P.x - s * P.y : 0) - K.kuPracy[0]) * e2; K.kuPracy[1] += ((P ? s * P.x + c * P.y : 0) - K.kuPracy[1]) * e2; K.przybliz += ((P ? Math.max(.36, Math.min(1, P.r / kadrDoku(dl, w))) : 1) - K.przybliz) * e2;
  K.bok += ((stoi ? T.bok * DEG : 0) - K.bok) * e; K.pochyl += ((stoi ? T.kat - 68 : 0) - K.pochyl) * e;
  K.wPrawo += ((K.faza === 'stoi' ? T.wPrawo : 0) - K.wPrawo) * e;      // dopiero z panelem
}
/** Wołane na początku `rozpoznajRing`; true — kadrem rządzi dok. */
export function prowadzDok(r) {
  const K = r.obsluga; if (!K) return false;
  r.wPrawo = K.wPrawo > .001 ? K.wPrawo : 0; r.kuPracy = K.kuPracy; r.przybliz = K.przybliz;
  if (!K.waga) { if (K.byl) { K.byl = false; r.najblizej = undefined; } if (Math.abs(K.pochyl) > .01) r.pochyl = K.pochyl; else if (K.pochyl) { K.pochyl = 0; r.pochyl = 0; } return false; }
  K.byl = true; r.sila = 1; r.ciasno = r.skret = r.sciana = 0; r.kierunek = K.kurs - Math.PI / 2 + K.bok; r.pochyl = K.pochyl; r.najblizej = Math.max(140, K.dl * KAMERA_DOKU.najblizej);
  return true;
}
/** Wysokość kadru [m], w której mieści się okręt z ramionami. */
export const kadrDoku = (dl, w = null) => Math.max(zestaw(w).najmniej, dl * zestaw(w).kadr);
/** Gra zaczyna się w doku: kadr stoi od razu tam, gdzie po dokowaniu, bez dojazdu na oczach gracza. */
export function kadrOdRazu(K, st, kat, dl, w = null) { krokKadruDoku(K, st, kat, dl, 1e3, w); }
/** Miejsce startu próby: przed bramą D01, dziobem do doku. */
export const startProby = (m) => { const d = DOK_R01.wlot + 1900, c = Math.cos(m.kat), s = Math.sin(m.kat); return { x: m.x + c * d, y: m.y + s * d, z: 0, kurs: m.kat + Math.PI }; };
