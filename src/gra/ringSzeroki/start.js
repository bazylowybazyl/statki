import { S_WOJSKA } from '../../game/ringSzeroki/doki.js';
import { OSIE } from '../../game/ringSzeroki/miastoWojsko.js';
import { LICO } from '../../game/ringSzeroki/wymiary.js';
import { STOCZNIA_W, redaStoczni } from '../../game/ringSzeroki/stocznia.js';
import { miesciSie, GNIAZDO_W } from '../../okrety-szkielet/dok/stanowiska.js';

// Gałąź do jazdy dostaje osobny commit zmieniający tylko tę stałą.
export const START_NA_PLATFORMIE = false;
export const START_KOLEI = 'KOLEJ_LADU';

export function startTestowy(wl = START_NA_PLATFORMIE) {
  return wl ? { okretGracza: 'atlas', ukladPlanet: 'duzy', planeta21: 'wyl', probaSzkla: 'wylaczona', podejscieC: START_KOLEI } : null;
}

// Na gałęzi start próbny omija zapisane wcześniej miejsce i świat. Świeże „Zastosuj”
// w F2 obowiązuje na najbliższe przeładowanie tej karty, również przy zmianie kilku pól naraz.
const KLUCZ = 'hullfall.ringTN.zastosuj';
export function startPoF2(sesja, wl = START_NA_PLATFORMIE) {
  const start = startTestowy(wl);
  if (!start || !sesja) return start;
  try {
    const wybor = sesja.getItem(KLUCZ);
    if (wybor) {
      sesja.removeItem(KLUCZ);
      const wartosci = JSON.parse(wybor);
      for (const id of Object.keys(start)) if (Object.hasOwn(wartosci, id)) start[id] = wartosci[id];
    }
  } catch { /* Bez dostępu do magazynu nadal można od razu jechać. */ }
  return start;
}

export function pamietajF2(R, sesja, start) {
  if (!start || !sesja) return;
  const zmiany = {};
  R.sluchaj(({ id, wybor, przeladuj }) => {
    if (!przeladuj || !Object.hasOwn(start, id)) return;
    zmiany[id] = wybor;
    try { sesja.setItem(KLUCZ, JSON.stringify(zmiany)); } catch { /* prywatna karta */ }
  });
}

/** Lot nad odcinkiem, na którym stoją razem góry, rzeka, jezioro i morze z torem na filarach. */
export const TEREN_WZORCOWY = 'TEREN_WZORCOWY';
/** Miasto wojskowe: [x wzdłuż obwodu, z w poprzek ringu, wysokość nad lądem, dziób 0 — wzdłuż obwodu, 1 — w poprzek, ku portowi]. */
const MIASTO = { MIASTO_ALEJA: [OSIE.aleja(-103000), -103000, 1150, 1], MIASTO_PLAC: [0, -82200, 1150, 1], MIASTO_DOKI: [-19000, -134300, 1500, 0], MIASTO_WYSOKO: [0, -118000, 26000, 1] };
/** Miejsca nad lądem i na plecach: [droga od R01 albo kąt od Słońca, promień względem osi kanału, z, dziób w poprzek ringu 0…1]. */
const LOTY = { ...Object.fromEntries(Object.entries(MIASTO).map(([id, [x, z, h, ku]]) => [id, [S_WOJSKA + x, LICO - h, z, ku]])), NAD_LADEM: [null, -12500, -88000], [TEREN_WZORCOWY]: [4612000, -12800, -84000], PLECY: [0, 9700, -88000] };
/** Dok startowy stoczni wojskowej: mały okręt zaczyna w uchwytach gniazda N1 (`src/gra/dok/modul.js: naStart`), większy wisi na redzie za pirsem z basenem przed dziobem. */
export const START_DOKU = 'MIASTO_DOK';
const wGniezdzie = (ob) => !ob || miesciSie(ob, { w: GNIAZDO_W });
function miejsceDoku(ob) { const P = STOCZNIA_W.pirs, [x, b, z] = wGniezdzie(ob) ? [P.postoj, P.b, 0] : redaStoczni(ob.x1 - ob.x0); return [STOCZNIA_W.s + x, b, z, 0]; }
export const miejsceLotu = (id) => id === START_DOKU || Object.hasOwn(LOTY, id);

export function miejscaLadu(lista, uklad) {
  if (!uklad.droga.orbita?.ladRingu) return lista;
  return { ...lista, opcje: [
    { wartosc: START_KOLEI, etykieta: 'Nowa kolej · W' },
    { wartosc: 'RONDO', etykieta: 'Rondo · W' },
    { wartosc: 'NAD_LADEM', etykieta: 'Nad lądem' },
    { wartosc: TEREN_WZORCOWY, etykieta: 'Teren wzorcowy' },
    { wartosc: 'PLECY', etykieta: 'Plecy' },
    { wartosc: START_DOKU, etykieta: 'Miasto wojskowe: dok startowy' },
    { wartosc: 'MIASTO_ALEJA', etykieta: 'Miasto wojskowe: aleja' },
    { wartosc: 'MIASTO_PLAC', etykieta: 'Miasto wojskowe: plac' },
    { wartosc: 'MIASTO_DOKI', etykieta: 'Miasto wojskowe: doki' },
    { wartosc: 'MIASTO_WYSOKO', etykieta: 'Miasto wojskowe: z wysoka' },
    ...lista.opcje
  ] };
}

/**
 * Dok startowy oddaje okręt cały i zatankowany, także po rozbiciu: wrak i uszkodzony kadłub powstają od nowa (jak pod F9), a w tej samej kolejce rozkazów łapią go uchwyty,
 * więc żadna klatka nie widzi okrętu w układzie startowym sceny. `odNowa` — rozkaz resetu już poszedł.
 *
 * Drugie `naStart` jest dla kadru: w locie są jeszcze kroki policzone przed rozkazem, mówią „okręt nie stoi w doku”, a moduł doku oddaje wtedy kamerze dawne oddalenie i okręt ginie pod dachem gniazda.
 * Po pierwszym wyniku takich kroków już nie ma. Oddalenie sprzed startu wraca przed drugim wywołaniem, żeby moduł zapamiętał je na odlot.
 */
async function doGniazda(ctx, odNowa) {
  const g = ctx.fiz.gracz, k = ctx.kam, zoom = k?.zoomCel; if (!odNowa && (g.zniszczony || g.model?.bodies[0].dead)) { ctx.F.reset(); odNowa = true; }
  let w = await ctx.dok.naStart(); if (!odNowa && w?.ok && w.caly === false) { ctx.F.reset(); w = await ctx.dok.naStart(); }
  if (!w?.ok) return w; if (k) k.zoomCel = zoom; return ctx.dok.naStart();
}

export function startLotu(ctx, uklad, id, odNowa = false) {
  const ob = ctx.fiz?.gracz?.d?.obrys; if (id === START_DOKU && ctx.dok && wGniezdzie(ob)) return doGniazda(ctx, odNowa);
  const { r, kat } = uklad.droga.orbita.ladRingu, S = uklad.srodekRingu, [s, bok, z, ku = 0] = id === START_DOKU ? miejsceDoku(ob) : LOTY[id];
  // Dzienny ląd widać dopiero za terminatorem portu. Okręt ma kurs wzdłuż obręczy, w mieście może stać dziobem w poprzek ringu.
  // Nad lądem pionem jest promień ku Ziemi, więc ćwiartka obrotu kieruje dziób ku portowi.
  const a = s === null ? Math.atan2(-ctx.uklad.SUN.y - S.y, ctx.uklad.SUN.x - S.x) - 98 * Math.PI / 180 : kat - s / r;
  const rho = r + bok;
  return ctx.F.ustawGracza(S.x - ctx.u.X + rho * Math.cos(a), S.y - ctx.u.Y + rho * Math.sin(a), z, a - Math.PI / 2 + ku * Math.PI / 2);
}
