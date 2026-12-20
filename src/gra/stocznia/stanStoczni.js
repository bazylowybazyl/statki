// ============================================================
// NOWA GRA — STOCZNIA RINGU Z KLOCKÓW: przełącznik w grze i wejście układu (moduł czysty: bez three, DOM i okna).
//
// Przełącznik „Stocznia ringu — klocki (próba układu)” (panel F2, rejestr `src/gra/przelaczniki.js`): domyślnie WYŁĄCZONY,
// tryb `przeladuj` — makieta dokłada materiały, więc włączenie w biegu kompilowałoby pipeline'y w klatce (zasada żelazna 5);
// przy wyłączonym obraz i GPU są takie jak bez modułu (moduł obrazu nawet się nie wczytuje).
// `wejscieStoczni` — liczby ringu Ziemi dla czystego układu `src/game/ringStocznia/ukladStoczni.js`: środek ringu w scenie,
// obrót grupy, promień krawędzi ścian i łuki zajęte przez porty K-7 (hala + dwie zatoki) i tranzyty — z tych samych modułów,
// z których ring buduje obraz i kolizje (`haloPortSites`, `haloRingLayoutFor`); niczego w nich nie zmienia.
// ============================================================
import { haloRingLayoutFor, createHaloRingPlacement } from '../../game/haloRingPlanets.js';
import { haloPortSites } from '../../3d/haloRing/haloRingConfig.js';
import { promienPlanety } from '../cialaNiebieskie.js';

export const PRZELACZNIK_STOCZNI = Object.freeze({
  id: 'stoczniaKlocki',
  nazwa: 'Stocznia ringu — klocki (próba układu)',
  krotko: 'stocznia z klocków',
  opis: 'A i A2 mają hale przy ringu Ziemi, B ma bastiony na zewnątrz. C — leć przez C03 od strony kosmosu. W środku jest 6 doków. Kanał w pokładzie ringu prowadzi obok stoczni R01, huty H02, magazynu M03 i terminalu P04. Alt zmienia kamerę, F9 przywraca okręty i wybrane podejście. Makiety bez kolizji.',
  // 'wlaczona' = układ A (wartość z pierwszej wersji przełącznika — zapamiętany wybór dalej działa)
  opcje: [
    { wartosc: 'wylaczona', etykieta: 'wyłączona' },
    { wartosc: 'wlaczona', etykieta: 'A — hale przy ringu (pierwsza wersja)', krotko: 'A' },
    { wartosc: 'A2', etykieta: 'A2 — hale przy ringu, przemysł obniżony', krotko: 'A2' },
    { wartosc: 'B', etykieta: 'B — bastiony z polami na zewnątrz', krotko: 'B' },
    { wartosc: 'C', etykieta: 'C — megastacja (wlot z kosmosu)', krotko: 'C' }
  ],
  domyslna: 'wylaczona',
  tryb: 'przeladuj'
});

/** Wartość przełącznika → wariant układu (`ukladStoczni({ wariant })`) albo null (wyłączona). */
export function wariantStoczni(wartosc) {
  if (wartosc === 'wlaczona') return 'A';
  if (wartosc === 'A2' || wartosc === 'B' || wartosc === 'C') return wartosc;
  return null;
}

export const PODEJSCIE_C = Object.freeze({
  id: 'podejscieC',
  nazwa: 'Wariant C — podejście Atlasa',
  krotko: 'podejście',
  opis: 'Dzień → cień Ziemi · przytrzymaj W, żeby przelecieć nad kanałem. Włącz cień planet. F9 powtarza wybrany start. Za C03 w lewo jest C02, w prawo C01.',
  tryb: 'naZywo',
  domyslna: 'C03',
  opcje: [
    ['CIEN', 'Dzień → cień Ziemi · W'],
    ['C03', 'C03 · z kosmosu'], ['C01', 'C01 · od stoczni'], ['C02', 'C02 · od tunelu'],
    ['AURELIA', 'Aurelia · przy blokach'], ['MIASTO', 'Miasto · nad kanałem przy C01'],
    ['R01', 'R01 · stocznia Terra Nova'], ['D01', 'R01 · pod suwnicą'], ['KANAL', 'R01 · kanał cywilny'],
    ['H02', 'H02 · huta'], ['M03', 'M03 · magazyn'], ['P04', 'P04 · pasażerowie']
  ].map(([wartosc, etykieta]) => ({ wartosc, etykieta, krotko: wartosc }))
});

/** Margines od portów, tranzytów i okrętów na starcie [j.]. */
export const MARGINES_STOCZNI = 400;

/**
 * Wejście układu stoczni dla Ziemi z mapy układu (`zbudujUklad` — planety w układzie GRY, y w dół).
 * omin — [{ x, y, r }] punkty SCENY z promieniem (okręty na starcie); pierwszy = gracz (od niego szukamy łuku).
 * wariant — 'A' | 'A2' | 'B' | 'C' (`wariantStoczni`). Zwraca argument `ukladStoczni` albo null (brak Ziemi / ringu).
 */
export function wejscieStoczni(mapa, omin = [], wariant = 'A') {
  const e = mapa?.planets?.find((p) => p.id === 'earth');
  if (!e) return null;
  const L = haloRingLayoutFor(e), pl = createHaloRingPlacement(e);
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
  const slonce = mapa.SUN && { x: mapa.SUN.x, y: -mapa.SUN.y };
  return { srodek, obrot: pl.rot, rim: L.radii.rim, zajete, porty, tranzyty, katAurelii, omin, thetaStart, kierunek: 1, margines: MARGINES_STOCZNI, wariant,
    slonce, promienCiala: promienPlanety(e) };
}
