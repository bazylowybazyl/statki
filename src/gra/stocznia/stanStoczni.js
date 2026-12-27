// ============================================================
// NOWA GRA — STOCZNIA RINGU Z KLOCKÓW: przełącznik w grze i wejście układu (moduł czysty: bez three, DOM i okna).
//
// Przełącznik „Stocznia ringu — klocki (próba układu)” (panel F2, rejestr `src/gra/przelaczniki.js`): domyślnie C przy R01,
// tryb `przeladuj` — makieta dokłada materiały, więc włączenie w biegu kompilowałoby pipeline'y w klatce (zasada żelazna 5);
// przy wyłączonym obraz i GPU są takie jak bez modułu (moduł obrazu nawet się nie wczytuje).
// `wejscieStoczni` — liczby ringu Ziemi dla czystego układu `src/game/ringStocznia/ukladStoczni.js`: środek ringu w scenie,
// obrót grupy, promień krawędzi ścian i łuki zajęte przez porty K-7 (hala + dwie zatoki) i tranzyty — z tych samych modułów,
// z których ring buduje obraz i kolizje (`haloPortSites`, `haloRingLayoutFor`); niczego w nich nie zmienia.
// ============================================================
import { haloRingLayoutFor, createHaloRingPlacement } from '../../game/haloRingPlanets.js';
import { haloPortSites } from '../../3d/haloRing/haloRingConfig.js';
import { promienPlanety } from '../cialaNiebieskie.js';
import { planOrbity21 } from '../../game/ringStocznia/orbita21.js';
import { podejsciaProby } from '../ringSzeroki/wybor.js';
import { wymiaryStoczni } from '../../game/ringStocznia/ukladStoczni.js';
import { kierunekRingu } from '../../game/ringSzeroki/wymiary.js';

export const PRZELACZNIK_STOCZNI = Object.freeze({
  id: 'stoczniaKlocki',
  // Nowy start testowy ma własne pola. Zachowujemy stare ustawienia makiet w magazynie.
  poleZapisu: 'stoczniaKlocki.R01',
  nazwa: 'Stocznia ringu — klocki (próba układu)',
  krotko: 'stocznia z klocków',
  opis: 'Domyślnie C. Atlas zaczyna przy R01 przed tunelem. Przytrzymaj W, żeby przelecieć pod dworcem. A i A2 mają hale przy ringu Ziemi, B ma bastiony na zewnątrz. Alt zmienia kamerę, F9 przywraca okręty i wybrane podejście. Makiety bez kolizji.',
  // 'wlaczona' = układ A (wartość z pierwszej wersji przełącznika — zapamiętany wybór dalej działa)
  opcje: [
    { wartosc: 'wylaczona', etykieta: 'wyłączona' },
    { wartosc: 'wlaczona', etykieta: 'A — hale przy ringu (pierwsza wersja)', krotko: 'A' },
    { wartosc: 'A2', etykieta: 'A2 — hale przy ringu, przemysł obniżony', krotko: 'A2' },
    { wartosc: 'B', etykieta: 'B — bastiony z polami na zewnątrz', krotko: 'B' },
    { wartosc: 'C', etykieta: 'C — Terra Nova i megastacja', krotko: 'C' }
  ],
  domyslna: 'C',
  tryb: 'przeladuj'
});

/** Kolejność rysowania doku R01 (`src/3d/ringStocznia/glebiaStoczni.js`). Czeka na ocenę użytkownika: po niej „nowe” zostaje stałą. */
export const PRZELACZNIK_GLEBI_STOCZNI = Object.freeze({
  id: 'glebiaStoczni',
  nazwa: 'Stocznia R01 — szybsze rysowanie',
  krotko: 'rysowanie stoczni',
  opis: 'Nowe — karta najpierw sprawdza, które ściany doku są z przodu, i liczy światło tylko na nich. Dawne — liczy też ściany zasłonięte. Obraz ma być taki sam, różnicę widać w czasie karty (klawisz P), najlepiej w podejściu D01.',
  opcje: [{ wartosc: 'nowe', etykieta: 'nowe' }, { wartosc: 'dawne', etykieta: 'dawne' }],
  domyslna: 'nowe',
  tryb: 'naZywo'
});

/** Wartość przełącznika → wariant układu (`ukladStoczni({ wariant })`) albo null (wyłączona). */
export function wariantStoczni(wartosc) {
  if (wartosc === 'wlaczona') return 'A';
  if (wartosc === 'A2' || wartosc === 'B' || wartosc === 'C') return wartosc;
  return null;
}

/** Ring Terra Novy przy Ziemi w układzie dużych planet (`duzyUklad.js`) albo undefined. */
const ringDuzejZiemi = (mapa) => mapa?.planets?.find((p) => p.ringTN)?.ringTN;

/** Czy gra zaczyna się przy ringu. W dużym układzie start nad gruntem wybrany w „Lot planetarny” zostaje tam, gdzie był. */
export const startPrzyRingu = (mapa) => !ringDuzejZiemi(mapa) || (mapa.ladowanie.tryb === 'sol' && !mapa.startPrzestrzen);

// Jedno miejsce wyboru przed budową świata i przy starcie modułu. Osobny lot
// planetarny zachowuje swój start nad doliną, nawet po zapisaniu podejścia R01.
export function wyborStoczni(R, mapa) {
  const ring = ringDuzejZiemi(mapa);
  if (ring) return kierunekRingu(ring.proba) ? null : 'C';
  if (mapa.ladowanie) return null;
  const tryb = mapa.planeta21?.tryb;
  if (tryb === 'ring') return 'C';
  if (tryb === 'orbita' || tryb === 'lawica') return null;
  const id = PRZELACZNIK_STOCZNI.id;
  return wariantStoczni(R.ma?.(id) ? R.wartosc(id) : R.dodaj(PRZELACZNIK_STOCZNI));
}

export const PODEJSCIE_C = Object.freeze({
  id: 'podejscieC',
  poleZapisu: 'podejscieC.R01',
  nazwa: 'Wariant C — podejście Atlasa',
  krotko: 'podejście',
  opis: 'Domyślny lot prowadzi przez tunel R01. Przytrzymaj W. F9 powtarza wybrany start. Wybierz C03, żeby nadlecieć z kosmosu.',
  tryb: 'naZywo',
  domyslna: 'TUNEL',
  opcje: [
    ['CIEN', 'Dzień → cień Ziemi · W'],
    ['C03', 'C03 · z kosmosu'], ['C01', 'C01 · od stoczni'], ['C02', 'C02 · od tunelu'],
    ['AURELIA', 'Aurelia · przy blokach'], ['MIASTO', 'Miasto · nad kanałem przy C01'],
    ['R01', 'R01 · stocznia Terra Nova'], ['D01', 'R01 · pod suwnicą'], ['KANAL', 'R01 · kanał cywilny'],
    ['NABRZEZE', 'R01 · nabrzeże z burty Atlasa · W'],
    ['TUNEL', 'R01 · pod dzielnicą mieszkalną · W'],
    ['H02', 'H02 · huta'], ['M03', 'M03 · magazyn'], ['P04', 'P04 · pasażerowie']
  ].map(([wartosc, etykieta]) => ({ wartosc, etykieta, krotko: wartosc }))
});

export const PODEJSCIE_21 = Object.freeze({
  ...PODEJSCIE_C,
  poleZapisu: 'podejscieC.planeta21',
  nazwa: 'Planeta 21 — lot wzdłuż ringu',
  opis: 'W prowadzi środkiem bramy. Gdy poprzeczne lampy zmienią kolor z żółtego na czerwony, trzymaj W i S do zatrzymania. Na turkusowym skręć klawiszem A lub D. Alt zmienia kamerę. F9 powtarza start.',
  opcje: [
    { wartosc: 'TUNEL', etykieta: 'R01 · pod dworcem · W' },
    { wartosc: 'BRAMA', etykieta: 'G0001 · z kosmosu do kanału · W' },
    { wartosc: 'WLOTNOC', etykieta: 'Brama w cieniu · wlot · W' },
    { wartosc: 'REDA', etykieta: 'Zewnętrzne nabrzeże · widok na bramę' },
    { wartosc: 'SLUZA', etykieta: 'G0001 · między terminalami · W' },
    { wartosc: 'TRANSFER', etykieta: 'G0001 · połączenie z kanałem' },
    { wartosc: 'MAGISTRALA', etykieta: 'R01 → M03 → hala C · W' },
    { wartosc: 'DZIELNICA', etykieta: 'R01 · miasto pod tarasem' },
    { wartosc: 'OGRODY', etykieta: 'Oranżerie i ekspres nad kanałem' },
    { wartosc: 'WIECZOR', etykieta: 'Oranżerie w cieniu planety' },
    { wartosc: 'DEPTAK', etykieta: 'Promenada · pod szkłem' },
    { wartosc: 'ULICE', etykieta: 'Miasto z bliska · ruch uliczny' },
    { wartosc: 'KORONA', etykieta: 'Korona · tarasy nad miastem' },
    { wartosc: 'BULWAR', etykieta: 'Bulwar na krawędzi Korony' },
    { wartosc: 'LOGGIA', etykieta: 'Ogrody na skraju dachu' },
    { wartosc: 'CENTRUM', etykieta: 'Centrum · noc nad magistralą' },
    { wartosc: 'DWORZEC', etykieta: 'Dworzec · wewnętrzna linia kolejowa' },
    { wartosc: 'ALEJA', etykieta: 'Aleja pod dworcem · przy przejściu' },
    { wartosc: 'AUTOSTRADA', etykieta: 'Estakada · z poziomu ulicy' },
    { wartosc: 'PANORAMA', etykieta: 'Otwarta dzielnica nad planetą' },
    { wartosc: 'PRZELADUNEK', etykieta: 'M03 · przeładunek z bliska' },
    { wartosc: 'ORBITA', etykieta: 'Tarasy i planeta z kosmosu' },
    { wartosc: 'AURELIA', etykieta: 'Nadbrzeże · nad tarasami' },
    { wartosc: 'CIEN', etykieta: 'Wlot w cień Planety 21 · W' },
    { wartosc: 'STANOWISKO', etykieta: 'Pochylnia · frachtowiec TN-L' },
    { wartosc: 'NOC', etykieta: 'Noc · zmiana wachty · W' },
    ...PODEJSCIE_C.opcje.filter(o => !['TUNEL', 'CIEN', 'AURELIA'].includes(o.wartosc))
  ]
});

export const PODEJSCIE_ZIEMI = Object.freeze({
  ...PODEJSCIE_21,
  poleZapisu: 'podejscieC.duzaZiemia',
  nazwa: 'Ring Ziemi — miejsce startu',
  domyslna: 'BRAMA',
  opcje: PODEJSCIE_21.opcje.map(o => o.wartosc === 'CIEN' ? { ...o, etykieta: 'Wlot w cień Ziemi · W' } : o)
});

/** Podejścia do ringu z planu `planOrbity21`: przy dużej Ziemi albo nad Planetą 21. */
export const podejsciaOrbity = (mapa) => ringDuzejZiemi(mapa) ? podejsciaProby(ringDuzejZiemi(mapa), PODEJSCIE_ZIEMI) : PODEJSCIE_21;

/** Margines od portów, tranzytów i okrętów na starcie [j.]. */
export const MARGINES_STOCZNI = 400;

/**
 * Wejście układu stoczni dla Ziemi z mapy układu (`zbudujUklad` — planety w układzie GRY, y w dół).
 * omin — [{ x, y, r }] punkty SCENY z promieniem (okręty na starcie); pierwszy = gracz (od niego szukamy łuku).
 * wariant — 'A' | 'A2' | 'B' | 'C' (`wariantStoczni`). Zwraca argument `ukladStoczni` albo null (brak Ziemi / ringu).
 */
export function wejscieStoczni(mapa, omin = [], wariant = 'A') {
  const ring = ringDuzejZiemi(mapa);
  if (ring) return ring.plan;
  if (mapa?.planeta21?.tryb === 'ring' && wariant === 'C') {
    return planOrbity21(mapa.planeta21, { x: mapa.SUN.x, y: -mapa.SUN.y, R: mapa.SUN.r }, wymiaryStoczni(undefined, 'C'));
  }
  const e = mapa?.planets?.find((p) => p.id === 'earth');
  if (!e) return null;
  const L = haloRingLayoutFor(e, wariant !== 'C'), pl = createHaloRingPlacement(e);
  if (!L || !pl) return null;
  const srodek = { x: e.x, y: -e.y };                          // scena: Y = −y gry
  const fm = L.radii.floorMid;
  // łuki portu i tranzytów wg płyt na podłodze (połowa łuku z `halfS` na promieniu podłogi — na większych promieniach,
  // gdzie stoją hale K-7 i zatoki, ten sam kąt obejmuje je z zapasem: ich rzut kątowy maleje z promieniem)
  const miejsca = haloPortSites(fm);
  const zajete = miejsca.filter(s => wariant !== 'C' || s.kind === 'transit').map((s) => ({ theta: s.theta, pol: s.halfS / fm, nazwa: `${s.kind}${s.complex >= 0 ? `-${s.complex}` : ''}-${s.index}` }));
  // Nowe obiekty na czterech osiach kompleksów. Współrzędne w układzie ringu, z kierunkiem +Y od Ziemi.
  const porty = [];
  if (wariant === 'C') {
    const modele = ['H02', 'M03', 'P04', 'R01'];
    for (const m of miejsca) {
      if (m.kind !== 'k7') continue;
      const id = modele[m.complex], kat = m.theta + pl.rot;
      porty.push({ id, kurs: kat - Math.PI / 2 });
      zajete.push({ theta: m.theta, pol: Math.atan2(8600, L.radii.rim), nazwa: id });
    }
  }
  const tranzyty = miejsca.filter(m => m.kind === 'transit').map(m => m.theta + pl.rot);
  const dzielnica = L.sectors.find(s => s.name === 'AURELIA');
  const katAurelii = dzielnica && pl.rot + dzielnica.centerAngle + dzielnica.span / 6;
  const g = omin[0];
  const thetaStart = g ? Math.atan2(g.y - srodek.y, g.x - srodek.x) - pl.rot : Math.PI;
  const slonce = mapa.SUN && { x: mapa.SUN.x, y: -mapa.SUN.y, R: mapa.SUN.r };
  return { srodek, obrot: pl.rot, rim: L.radii.rim, zajete, porty, tranzyty, katAurelii, omin, thetaStart, kierunek: 1, margines: MARGINES_STOCZNI, wariant,
    slonce, promienCiala: promienPlanety(e) };
}
