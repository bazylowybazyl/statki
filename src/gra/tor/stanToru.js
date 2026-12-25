// NOWA GRA — TOR SZYBKIEGO RUCHU: przełącznik w grze, start na platformie i napisy (moduł czysty: bez three, DOM i okna).
// Klej strony: `modul.js`; kamera: `kadrToru.js`; umowa: docs/nowa-gra/KONTRAKT-tor-w-grze.md, reguła `tor-ringu`.
import { ustawPrzerwe21 } from '../../game/tor21/przerwa21.js';
import { ODCINKI_TORU, PRZESLO_STARTU, naObwodzie, naPowrocie, utworzTrase21 } from '../../game/tor21/trasa21.js';
import { POWER_STARTUP } from '../../game/shipPower.js';
import { zegar } from './opisKolei.js';
import { nazwaObwodu, nazwaPowrotu } from './rozjazd.js';

/**
 * Rejestruje go `start.js` PRZED budową świata: przerwa w ringu musi być znana, zanim powstanie kadłub i miasto. Domyślnie WŁĄCZONY: kolej stoi
 * w ringu razem z miastami, dworcami i dokiem, a miejsce startu wybiera sama lista. Własne pole zapisu, bo dawne „wyłączony” znaczyło „nie zaczynaj
 * na platformie”, a nie „ring bez kolei”. TYMCZASOWY: czeka na ocenę dokowania, potem wpis znika, a tor zostaje.
 */
export const PRZELACZNIK_TORU = Object.freeze({
  id: 'torRingu', poleZapisu: 'torRingu.wRingu', nazwa: 'Tor szybkiego ruchu', krotko: 'tor', tryb: 'przeladuj', domyslna: 'wlaczony',
  opis: 'Kolej ringu Terra Novy, ze stacją w kanale przed Bramą. U zamawia platformę: odczekasz kolejkę, stacja posadzi okręt i go wyłączy, W rusza. Przez Bramę i odkryty tor do Palma Nova, ok. 50 s, do 90 km/s. E przed zwrotnicą zmienia kierunek: zamiast do Palma Nova wracasz do miasta, z którego jedziesz. Przed miastem okręt sam się włącza. S hamuje, F9 wraca na start. W Palma Nova przy wyjeździe z rampy czeka druga stacja: ta sama kolej odwozi pod Bramę. Miejsca startu „Stacja kolei ringu” i „Platforma toru” są na liście miejsc startu ringu. Działa przy ringu nad Ziemią i nad Planetą 21.',
  opcje: Object.freeze([{ wartosc: 'wylaczony', etykieta: 'wyłączony' }, { wartosc: 'wlaczony', etykieta: 'włączony' }])
});

/** Czy gracz włączył tor. Bez wpisu w rejestrze (dema, testy ze skróconym rejestrem) — nie. */
export const torWlaczony = (R) => !!R?.ma?.(PRZELACZNIK_TORU.id) && R.wartosc(PRZELACZNIK_TORU.id) === 'wlaczony';

/** Przerwa w mieście na tor. Wołać z wejściem układu stoczni, PRZED `ukladStoczni`: kadłub i listy miasta czytają ją przy budowie. */
export function otworzPrzerwe(R, wejscie) {
  if (wejscie?.orbita && torWlaczony(R)) ustawPrzerwe21(wejscie.orbita);
}

/**
 * Reputacja do próby kolejki: nowa gra nie ma jeszcze własnej reputacji gracza. TYMCZASOWY: znika, gdy gra zacznie ją liczyć
 * (`src/data/factions.js`, zapis w `src/game/playerSave.js`).
 */
export const PRZELACZNIK_REPUTACJI = Object.freeze({
  id: 'reputacjaKolei', nazwa: 'Kolej ringu — reputacja u Terra Novy', krotko: 'reputacja', tryb: 'naZywo', domyslna: 'mala',
  opis: 'Od reputacji zależy miejsce w kolejce na platformę. Mała: pięć statków przed Tobą, także w okręcie wojskowym. Dobra: dwa, a wojskowy przejeżdża pierwszy. Sojusznik: jeden. Wroga: stacja odmawia.',
  opcje: Object.freeze([{ wartosc: 'mala', etykieta: 'mała' }, { wartosc: 'dobra', etykieta: 'dobra' }, { wartosc: 'sojusznik', etykieta: 'sojusznik' }, { wartosc: 'wroga', etykieta: 'wroga' }])
});
export const REPUTACJA_PROBY = Object.freeze({ mala: 0, dobra: 25, sojusznik: 60, wroga: -60 });
const CYWILNE = Object.freeze(['jacht', 'frachtowiec', 'próba']);
/** Kto zamawia platformę: { wojskowy: 0 | 1, reputacja }. `klasa` z rejestru `MODELE_SZKIELETU`. */
export const klientKolei = (klasa, reputacja) => ({ wojskowy: klasa && !CYWILNE.includes(klasa) ? 1 : 0, reputacja: REPUTACJA_PROBY[reputacja] ?? 0 });

/**
 * Miejsca startu przy torze na liście podejść ringu: przed stacją (z dokowaniem) i od razu na platformie. Domyślne miejsce i zapis listy zostają
 * takie jak bez toru: kolej jest częścią ringu, a nie osobnym początkiem gry. Punkt stacji trafia do `uklad.punkty.podejscia`, skąd biorą go start, F9 i wypiek cieni.
 */
export const PODEJSCIE_TORU = 'TOR', PODEJSCIE_STACJI = 'STACJA';
/** [m] przed miejscem postoju platformy: okręt widzi stąd całą wyrzutnię z kolejką. */
const PRZED_STACJA = 5200;
export function zPodejsciemToru(lista, uklad) {
  const o = uklad?.droga?.orbita;
  if (!o?.przerwa) return lista;
  const T = utworzTrase21(o), p = T.poza(T.sStart - PRZED_STACJA, 0, 0, {}), S = uklad.srodekRingu;
  if (uklad.punkty?.podejscia) uklad.punkty.podejscia[PODEJSCIE_STACJI] = { x: S.x + p.x, y: S.y + p.y, z: 0, kurs: p.kurs };
  return { ...lista,
    opcje: [{ wartosc: PODEJSCIE_STACJI, etykieta: 'Stacja kolei ringu · U zamawia platformę', krotko: 'stacja' }, { wartosc: PODEJSCIE_TORU, etykieta: 'Platforma toru szybkiego ruchu · W', krotko: 'platforma' }, ...lista.opcje] };
}

/**
 * Najbliższe kółko kamery przy dokowaniu: mały okręt może mieć oko bliżej niż w ringu, ale granica schodzi powoli, bo inaczej kadr skacze w chwili,
 * gdy platforma przejmuje okręt. `K` — kadr toru, `cel` — granica dla tego okrętu, `wRingu` — zwykła granica ringu [m]. Raz na krok fizyki.
 */
export function zblizenieDoku(K, cel, wRingu, dt) {
  if (K.trzyma) K.najblizej += (cel - K.najblizej) * (1 - Math.exp(-dt * .7));
  else if (!K.waga) K.najblizej = wRingu;
}

/** Miejsce startu platformy [przęsła]: jarzma wyrzutni w kanale miasta A, 2900 m przed Bramą. */
export { PRZESLO_STARTU };

/** Nazwy odcinków w kolejności `ODCINKI_TORU`. */
export const NAZWY_ODCINKOW = Object.freeze(['PRZEDMIEŚCIE', 'STRUNA', 'PAS FABRYCZNY', 'STRUNA', 'AKWEDUKT', 'TUNEL', 'NAWA POD MIASTEM', 'RAMPA DO KANAŁU']);
/** Od wyrzutni do końca łuku: nazwy miejsc, których `ODCINKI_TORU` nie rozdzielają [m od krawędzi miasta A]. */
export const NAZWY_WYJAZDU = Object.freeze([[-300, 'WYRZUTNIA'], [5000, 'BRAMA']]);
export function nazwaOdcinka(trasa, s) {
  if (naObwodzie(s)) return nazwaObwodu(trasa, s);
  if (naPowrocie(s)) return nazwaPowrotu(trasa, s);
  for (let i = 0; i < NAZWY_WYJAZDU.length; i++) if (s < trasa.sA + NAZWY_WYJAZDU[i][0]) return NAZWY_WYJAZDU[i][1];
  const n = trasa.przeslo(s);
  for (let i = 0; i < ODCINKI_TORU.length; i++) if (n < ODCINKI_TORU[i][1]) return NAZWY_ODCINKOW[i];
  return NAZWY_ODCINKOW[NAZWY_ODCINKOW.length - 1];
}

export const tekstPredkosci = (v) => (v >= 950 ? `${(v / 1000).toFixed(1).replace('.', ',')} km/s` : `${Math.round(v / 10) * 10} m/s`);

/** Napisy przejazdu z migawki toru (`fiz.torStan`): wy.stan i wy.klawisze, puste, gdy okręt nie stoi na platformie. `zasilanie` — stan okrętu (POWER_*), `kierunek` — czy E zmieni jeszcze kierunek. */
export function opisJazdy(st, trasa, wy, zasilanie = null, kierunek = false) {
  if (!st?.trzyma) { wy.stan = wy.klawisze = ''; return wy; }
  const gdzie = nazwaOdcinka(trasa, st.s), czeka = st.stan === 'czeka', e = kierunek ? '     E  zmień kierunek' : '';
  if (st.stan === 'jedzie' && st.uchwyt < 1) wy.stan = `${gdzie}  ·  UCHWYTY ZAMYKAJĄ SIĘ`;
  else if (czeka) wy.stan = `${gdzie}  ·  do miasta ${zegar(st.zostalo)}`;
  else if (st.stan === 'puszcza') wy.stan = `${gdzie}  ·  ${tekstPredkosci(st.v)}  ·  UCHWYTY OTWARTE`;
  else wy.stan = `${gdzie}  ·  ${tekstPredkosci(st.v)}  ·  ${st.hamuje ? 'HAMOWANIE' : `do miasta ${zegar(st.zostalo)}`}`;
  wy.klawisze = czeka ? `W  ruszaj${e}     Alt  kamera wolna     F9  na start`
    : st.stan === 'puszcza' ? 'stery wracają do Ciebie' : zasilanie === POWER_STARTUP ? 'okręt się włącza' : st.hamuje ? `W  jedź dalej${e}` : `S  hamuj${e}     Alt  kamera wolna     F9  na start`;
  return wy;
}
