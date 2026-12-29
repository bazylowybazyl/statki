// MIEJSCA W RINGU TERRA NOVY NA LIŚCIE CELÓW PODRÓŻY (moduł czysty strony: bez three, DOM i okna). Obok „Ring Terra Novy” stoją dok okrętu, stacja kolei
// i Palma Nova, każde tylko wtedy, gdy naprawdę jest w świecie. Miejsca biorą się z tych samych punktów co lista miejsc startu i próba doku, więc po
// przylocie od razu działa U, a przy doku I. Drogę do nich liczy rdzeń (`src/okrety-szkielet/naped/drogaRingu.js`).
import { stanowiskaR01 } from '../../okrety-szkielet/dok/stanowiska.js';
import { naRing } from '../../okrety-szkielet/naped/drogaRingu.js';
import { startProby } from '../dok/stanDoku.js';
import { PODEJSCIE_STACJI } from '../tor/stanToru.js';

export const CEL_STACJI = 'ring:stacja', CEL_DOKU = 'ring:dok', CEL_PALMY = 'ring:palma';
/** Bliżej ringu niż tyle [m] gra zaczyna z wybraną stacją kolei zamiast Marsa. */
const PRZY_RINGU = 40000;

/** Ring z układu stoczni → same liczby dla rdzenia (rozkaz `naped('ring', dane)`); null, gdy to nie jest ring Terra Novy. `planeta` — id kuli, wokół której stoi. */
export function daneRingu(uklad, u, planeta) {
  const o = uklad?.droga?.orbita, S = uklad?.srodekRingu;
  if (!o || !S) return null;
  return { x: S.x - u.X, y: S.y - u.Y, r: o.r, kat: o.kat, krok: o.krok, obwod: o.obwod, liczba: o.liczba, przerwa: o.przerwa ? [o.przerwa.od, o.przerwa.do] : null, planeta };
}

/**
 * Cele w ringu, w kolejności listy. `jest` { kolej, dok, miasto } — co stoi w tym świecie. Nazwy do 14 znaków: tyle miejsca ma kolumna panelu.
 * Punkt w układzie fizyki; `ring` mówi rdzeniowi, że to miejsce między budowlami.
 */
export function celeRingu(uklad, u, jest) {
  const P = uklad?.punkty, port = P?.porty?.find((p) => p.id === 'R01'), out = [];
  if (!uklad?.droga?.orbita) return out;
  const dodaj = (id, nazwa, p) => { if (p) out.push({ id, nazwa, rodzaj: 'punkt', wRingu: true, punkt: { x: p.x - u.X, y: p.y - u.Y, z: p.z, kurs: p.kurs, ring: true } }); };
  if (jest.dok && port) dodaj(CEL_DOKU, 'Dok okrętu R01', startProby(stanowiskaR01(port)[0]));
  if (jest.kolej) dodaj(CEL_STACJI, 'Stacja kolei', P.podejscia?.[PODEJSCIE_STACJI]);
  if (jest.miasto) dodaj(CEL_PALMY, 'Palma Nova', P.podejscia?.PALMA);
  return out;
}

/** Lista z celami w ringu: zaraz po samym ringu, a gdy ring stoi przy Planecie 21, po niej. */
export function zCelamiRingu(cele, nowe, zaCelem) {
  if (!nowe.length) return cele;
  const i = cele.findIndex((c) => c.id === zaCelem), k = i < 0 ? cele.length : i + 1;
  return [...cele.slice(0, k), ...nowe, ...cele.slice(k)];
}

/** Cel wybrany na starcie: przy ringu z koleją stacja, wszędzie indziej to, co było. `p` — okręt w układzie fizyki. */
export function wyborNaStarcie(cele, wybor, dane, p) {
  const i = cele.findIndex((c) => c.id === CEL_STACJI);
  if (i < 0) return wybor;
  const m = naRing(dane, p.x, p.y, p.z || 0, {});
  return Math.abs(m.b) < PRZY_RINGU && Math.abs(m.z) < PRZY_RINGU ? i : wybor;
}

const BLISKO = 2500, KAT = Math.cos(7 * Math.PI / 180), DALEKO = 3e6;
/**
 * Które cele w ringu dostają znacznik w świecie. Z daleka wszystkie leżą w jednym miejscu ekranu, a wzdłuż ringu jeden za drugim: zostaje wybrany i najbliższy
 * z tych, które się zasłaniają, z kosmosu sam ring. Cel, przy którym okręt już stoi, znacznika nie ma. `C` — lista z `celeSwiata` (x, y, z, odleglosc),
 * `cele` — lista panelu w tej samej kolejności, `p` — okręt. Zapisuje do `out` i zwraca je, bez alokacji poza wzrostem listy.
 */
export function widoczneCele(cele, C, p, wybrany, zRingiem, out) {
  out.length = 0;
  _grupa.length = 0;
  for (let i = 0; i < C.length; i++) {
    const o = C[i];
    if (!cele[i].wRingu && o.id !== zRingiem) out.push(o);
    else if (!cele[i].wRingu || !(o.odleglosc < BLISKO)) _grupa.push(o);
  }
  const waga = (o) => (o.id === wybrany ? -2 : o.id === zRingiem && o.odleglosc > DALEKO ? -1 : o.odleglosc);
  _grupa.sort((a, b) => waga(a) - waga(b));
  const od = out.length;
  for (const o of _grupa) {
    let zaslania = false;
    const x = o.x - p.x, y = o.y - p.y, z = o.z - p.z, l = Math.sqrt(x * x + y * y + z * z) || 1;
    for (let i = od; i < out.length && !zaslania; i++) { const q = out[i], a = q.x - p.x, b = q.y - p.y, c = q.z - p.z, m = Math.sqrt(a * a + b * b + c * c) || 1; zaslania = (x * a + y * b + z * c) / (l * m) > KAT; }
    if (!zaslania) out.push(o);
  }
  return out;
}
const _grupa = [];
