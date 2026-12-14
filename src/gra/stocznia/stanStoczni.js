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

export const PRZELACZNIK_STOCZNI = Object.freeze({
  id: 'stoczniaKlocki',
  nazwa: 'Stocznia ringu — klocki (próba układu)',
  krotko: 'stocznia z klocków',
  opis: 'Makieta stoczni orbitalnej przy ringu Ziemi z prostych brył: hale z polem siłowym, taras z dokami, wąwóz ruchu w dole. Leży tuż na południe od startu, wzdłuż ringu. Bez kolizji — okręt przelatuje przez klocki.',
  opcje: [{ wartosc: 'wylaczona', etykieta: 'wyłączona' }, { wartosc: 'wlaczona', etykieta: 'włączona' }],
  domyslna: 'wylaczona',
  tryb: 'przeladuj'
});

/** Margines od portów, tranzytów i okrętów na starcie [j.]. */
export const MARGINES_STOCZNI = 400;

/**
 * Wejście układu stoczni dla Ziemi z mapy układu (`zbudujUklad` — planety w układzie GRY, y w dół).
 * omin — [{ x, y, r }] punkty SCENY z promieniem (okręty na starcie); pierwszy = gracz (od niego szukamy łuku).
 * Zwraca argument `ukladStoczni` albo null (brak Ziemi / ringu).
 */
export function wejscieStoczni(mapa, omin = []) {
  const e = mapa?.planets?.find((p) => p.id === 'earth');
  if (!e) return null;
  const L = haloRingLayoutFor(e), pl = createHaloRingPlacement(e);
  if (!L || !pl) return null;
  const srodek = { x: e.x, y: -e.y };                          // scena: Y = −y gry
  const fm = L.radii.floorMid;
  // łuki portu i tranzytów wg płyt na podłodze (połowa łuku z `halfS` na promieniu podłogi — na większych promieniach,
  // gdzie stoją hale K-7 i zatoki, ten sam kąt obejmuje je z zapasem: ich rzut kątowy maleje z promieniem)
  const zajete = haloPortSites(fm).map((s) => ({ theta: s.theta, pol: s.halfS / fm, nazwa: `${s.kind}${s.complex >= 0 ? `-${s.complex}` : ''}-${s.index}` }));
  const g = omin[0];
  const thetaStart = g ? Math.atan2(g.y - srodek.y, g.x - srodek.x) - pl.rot : Math.PI;
  return { srodek, obrot: pl.rot, rim: L.radii.rim, zajete, omin, thetaStart, kierunek: 1, margines: MARGINES_STOCZNI };
}
