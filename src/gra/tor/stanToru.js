// NOWA GRA — TOR SZYBKIEGO RUCHU: przełącznik w grze, start na platformie i napisy (moduł czysty: bez three, DOM i okna).
// Klej strony: `modul.js`; kamera: `kadrToru.js`; umowa: docs/nowa-gra/KONTRAKT-tor-w-grze.md, reguła `tor-ringu`.
import { ustawPrzerwe21 } from '../../game/tor21/przerwa21.js';
import { ODCINKI_TORU, PRZESLO_STARTU, naObwodzie } from '../../game/tor21/trasa21.js';
import { nazwaObwodu } from './rozjazd.js';

/**
 * Rejestruje go `start.js` PRZED budową świata: przerwa w ringu musi być znana, zanim powstanie kadłub i miasto. TYMCZASOWY:
 * czeka na ocenę przejazdu, potem tor zostaje w ringu na stałe, a start wybiera sama lista miejsc startu.
 */
export const PRZELACZNIK_TORU = Object.freeze({
  id: 'torRingu', nazwa: 'Tor szybkiego ruchu', krotko: 'tor', tryb: 'przeladuj', domyslna: 'wylaczony',
  opis: 'Okręt czeka na platformie magnetycznej w wyrzutni, w kanale ringu Terra Novy. W zamyka uchwyty i rusza: przez Bramę, w dół na odkryty tor i do centrum następnego miasta, ok. 50 s, do 90 km/s. S hamuje, Alt uwalnia kamerę, F9 wraca na start. Działa przy ringu nad Ziemią i nad Planetą 21, bez ringu Terra Novy nic nie zmienia.',
  opcje: Object.freeze([{ wartosc: 'wylaczony', etykieta: 'wyłączony' }, { wartosc: 'wlaczony', etykieta: 'włączony' }])
});

/** Czy gracz włączył tor. Bez wpisu w rejestrze (dema, testy ze skróconym rejestrem) — nie. */
export const torWlaczony = (R) => !!R?.ma?.(PRZELACZNIK_TORU.id) && R.wartosc(PRZELACZNIK_TORU.id) === 'wlaczony';

/** Przerwa w mieście na tor. Wołać z wejściem układu stoczni, PRZED `ukladStoczni`: kadłub i listy miasta czytają ją przy budowie. */
export function otworzPrzerwe(R, wejscie) {
  if (wejscie?.orbita && torWlaczony(R)) ustawPrzerwe21(wejscie.orbita);
}

/** Miejsce startu „platforma” na liście podejść ringu. Z torem lista ma osobny zapis, więc dawny wybór gracza zostaje. */
export const PODEJSCIE_TORU = 'TOR';
export function zPodejsciemToru(lista, uklad) {
  if (!uklad?.droga?.orbita?.przerwa) return lista;
  return { ...lista, poleZapisu: `${lista.poleZapisu}.tor`, domyslna: PODEJSCIE_TORU,
    opcje: [{ wartosc: PODEJSCIE_TORU, etykieta: 'Platforma toru szybkiego ruchu · W', krotko: 'platforma' }, ...lista.opcje] };
}

/** Miejsce startu platformy [przęsła]: jarzma wyrzutni w kanale miasta A, 2900 m przed Bramą. */
export { PRZESLO_STARTU };

/** Nazwy odcinków w kolejności `ODCINKI_TORU`. */
export const NAZWY_ODCINKOW = Object.freeze(['PRZEDMIEŚCIE', 'STRUNA', 'PAS FABRYCZNY', 'STRUNA', 'AKWEDUKT', 'TUNEL', 'NAWA POD MIASTEM', 'RAMPA DO KANAŁU']);
/** Od wyrzutni do końca łuku: nazwy miejsc, których `ODCINKI_TORU` nie rozdzielają [m od krawędzi miasta A]. */
export const NAZWY_WYJAZDU = Object.freeze([[-300, 'WYRZUTNIA'], [5000, 'BRAMA']]);
export function nazwaOdcinka(trasa, s) {
  if (naObwodzie(s)) return nazwaObwodu(trasa, s);
  for (let i = 0; i < NAZWY_WYJAZDU.length; i++) if (s < trasa.sA + NAZWY_WYJAZDU[i][0]) return NAZWY_WYJAZDU[i][1];
  const n = trasa.przeslo(s);
  for (let i = 0; i < ODCINKI_TORU.length; i++) if (n < ODCINKI_TORU[i][1]) return NAZWY_ODCINKOW[i];
  return NAZWY_ODCINKOW[NAZWY_ODCINKOW.length - 1];
}

const zegar = (t) => { const s = Math.ceil(Math.max(0, t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const tekstPredkosci = (v) => (v >= 950 ? `${(v / 1000).toFixed(1).replace('.', ',')} km/s` : `${Math.round(v / 10) * 10} m/s`);

/** Napisy przejazdu z migawki toru (`fiz.torStan`): wy.stan i wy.klawisze, puste, gdy okręt nie stoi na platformie. */
export function opisJazdy(st, trasa, wy) {
  if (!st?.trzyma) { wy.stan = wy.klawisze = ''; return wy; }
  const gdzie = nazwaOdcinka(trasa, st.s), czeka = st.stan === 'czeka';
  if (st.stan === 'jedzie' && st.uchwyt < 1) wy.stan = `${gdzie}  ·  UCHWYTY ZAMYKAJĄ SIĘ`;
  else if (czeka) wy.stan = `${gdzie}  ·  do miasta ${zegar(st.zostalo)}`;
  else if (st.stan === 'puszcza') wy.stan = `${gdzie}  ·  ${tekstPredkosci(st.v)}  ·  UCHWYTY OTWARTE`;
  else wy.stan = `${gdzie}  ·  ${tekstPredkosci(st.v)}  ·  ${st.hamuje ? 'HAMOWANIE' : `do miasta ${zegar(st.zostalo)}`}`;
  wy.klawisze = czeka ? 'W  ruszaj     Alt  kamera wolna     F9  na start'
    : st.stan === 'puszcza' ? 'stery wracają do Ciebie' : st.hamuje ? 'W  jedź dalej' : 'S  hamuj     Alt  kamera wolna     F9  na start';
  return wy;
}
