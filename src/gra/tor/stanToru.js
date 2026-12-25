// NOWA GRA — TOR SZYBKIEGO RUCHU: przełącznik w grze, start na platformie i napisy (moduł czysty: bez three, DOM i okna).
// Klej strony: `modul.js`; kamera: `kadrToru.js`; umowa: docs/nowa-gra/KONTRAKT-tor-w-grze.md, reguła `tor-ringu`.
import { ustawPrzerwe21 } from '../../game/tor21/przerwa21.js';
import { ODCINKI_TORU, PRZESLO_STARTU, naObwodzie, naPowrocie, nrDrogi, utworzTrase21 } from '../../game/tor21/trasa21.js';
import { utworzTraseSieci21 } from '../../game/tor21/siec21.js';
import { POWER_STARTUP } from '../../game/shipPower.js';
import { dokadJedzie, zegar } from './opisKolei.js';
import { nazwaObwodu, nazwaPowrotu, rozjazdyWlaczone } from './rozjazd.js';

/**
 * Rejestruje go `start.js` PRZED budową świata: przerwa w ringu musi być znana, zanim powstanie kadłub i miasto. Domyślnie WŁĄCZONY: kolej stoi
 * w ringu razem z miastami, dworcami i dokiem, a miejsce startu wybiera sama lista. Własne pole zapisu, bo dawne „wyłączony” znaczyło „nie zaczynaj
 * na platformie”, a nie „ring bez kolei”. TYMCZASOWY: czeka na ocenę dokowania, potem wpis znika, a tor zostaje.
 */
export const PRZELACZNIK_TORU = Object.freeze({
  id: 'torRingu', poleZapisu: 'torRingu.wRingu', nazwa: 'Tor szybkiego ruchu', krotko: 'tor', tryb: 'przeladuj', domyslna: 'wlaczony',
  opis: 'Szybka kolej ringu Terra Novy. Szyny leżą na pokładzie od strony kosmosu: U wzywa platformę tam, gdzie akurat lecisz, stacja sadza na niej okręt i go wyłącza, W rusza. Zjazd pod pokład, tunel pod miastem, odkryty tor do 90 km/s i Palma Nova po ok. 70 s. E zmienia cel, S hamuje. Z Palma Nova ta sama kolej wraca do portu przy R01. Pierwsza stacja, PORT, stoi zaraz za bramą, przy której zaczyna się gra.',
  opcje: Object.freeze([{ wartosc: 'wylaczony', etykieta: 'wyłączony' }, { wartosc: 'wlaczony', etykieta: 'włączony' }])
});

/** Czy gracz włączył tor. Bez wpisu w rejestrze (dema, testy ze skróconym rejestrem) — nie. */
export const torWlaczony = (R) => !!R?.ma?.(PRZELACZNIK_TORU.id) && R.wartosc(PRZELACZNIK_TORU.id) === 'wlaczony';

/**
 * Przerwa w mieście na tor i, z rozjazdami, tunel pod miastem A (`orbita.tunelA`: otwory rampy portu, ściana kadłuba przy Bramie, szlaki kanału nad rampą). Wołać z wejściem układu
 * stoczni, PRZED `ukladStoczni`: kadłub i listy miasta czytają je przy budowie.
 */
export function otworzPrzerwe(R, wejscie) {
  const o = wejscie?.orbita; if (!o || !torWlaczony(R)) return;
  ustawPrzerwe21(o); o.tunelA = rozjazdyWlaczone(R);
}
/** Trasa toru na orbicie `o`: z rozjazdami razem z siecią kolei w mieście A, w tym samym układzie lewej strony, który rysuje pokład (`o.lewa21`). */
export const trasaToru = (o, start = PRZESLO_STARTU) => (o.tunelA ? utworzTraseSieci21(o, { start, ...(o.lewa21 ? { lewa: o.lewa21 } : null) }) : utworzTrase21(o, { start }));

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
 * Miejsca startu przy torze na liście podejść ringu: w kanale obok stacji PORT, przed stacją przy Bramie i od razu na platformie. Domyślne miejsce i zapis listy zostają
 * takie jak bez toru: kolej jest częścią ringu, a nie osobnym początkiem gry. Punkty stacji trafiają do `uklad.punkty.podejscia`, skąd biorą je start, F9 i wypiek cieni.
 */
export const PODEJSCIE_TORU = 'TOR', PODEJSCIE_STACJI = 'STACJA', PODEJSCIE_BRAMY = 'STACJA_BRAMY';
/** [m od R01] kanał w bramie G0001, tuż przed stacją PORT: miejsce wsiadania jest stąd w zasięgu wezwania. */
export const START_PRZY_PORCIE = -19300;
/** [m] przed miejscem postoju platformy: okręt widzi stąd całą wyrzutnię z kolejką. */
const PRZED_STACJA = 5200;
export function zPodejsciemToru(lista, uklad) {
  const o = uklad?.droga?.orbita;
  if (!o?.przerwa) return lista;
  const T = utworzTrase21(o), S = uklad.srodekRingu, bramy = T.sStart - PRZED_STACJA;
  const punkt = (id, s) => { const p = T.poza(s, 0, 0, {}); if (uklad.punkty?.podejscia) uklad.punkty.podejscia[id] = { x: S.x + p.x, y: S.y + p.y, z: 0, kurs: p.kurs }; };
  punkt(PODEJSCIE_STACJI, o.tunelA ? START_PRZY_PORCIE : bramy); if (o.tunelA) punkt(PODEJSCIE_BRAMY, bramy);
  return { ...lista,
    opcje: [{ wartosc: PODEJSCIE_STACJI, etykieta: o.tunelA ? 'Stacja kolei PORT · U wzywa platformę' : 'Stacja kolei ringu · U zamawia platformę', krotko: 'stacja' }, ...(o.tunelA ? [{ wartosc: PODEJSCIE_BRAMY, etykieta: 'Stacja przy Bramie · U zamawia platformę', krotko: 'stacja przy Bramie' }] : []),
      { wartosc: PODEJSCIE_TORU, etykieta: 'Platforma toru szybkiego ruchu · W', krotko: 'platforma' }, ...lista.opcje] };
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
  if (nrDrogi(s) > 2) { const q = trasa.odcinek(s); return q.nazwa(s - q.s0); }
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
  const gdzie = nazwaOdcinka(trasa, st.s), czeka = st.stan === 'czeka', dokad = dokadJedzie(st), e = kierunek ? '     E  zmień kierunek' : '';
  if (st.stan === 'jedzie' && st.uchwyt < 1) wy.stan = `${gdzie}  ·  UCHWYTY ZAMYKAJĄ SIĘ`;
  else if (czeka) wy.stan = `${gdzie}  ·  ${dokad} ${zegar(st.zostalo)}`;
  else if (st.stan === 'puszcza') wy.stan = `${gdzie}  ·  ${tekstPredkosci(st.v)}  ·  UCHWYTY OTWARTE`;
  else wy.stan = `${gdzie}  ·  ${tekstPredkosci(st.v)}  ·  ${st.hamuje ? 'HAMOWANIE' : `${dokad} ${zegar(st.zostalo)}`}`;
  wy.klawisze = czeka ? `W  ruszaj${e}     Alt  kamera wolna     F9  na start`
    : st.stan === 'puszcza' ? 'stery wracają do Ciebie' : zasilanie === POWER_STARTUP ? 'okręt się włącza' : st.hamuje ? `W  jedź dalej${e}` : `S  hamuj${e}     Alt  kamera wolna     F9  na start`;
  return wy;
}
