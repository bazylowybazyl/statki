// WYGLĄD KOLEI NA EKRANIE (moduł czysty): barwy, pismo i skala panelu, napisu przejazdu, tablicy rozjazdu i znacznika. Interfejs gry jest jeden, a frakcje różni tylko kolor: arkusze są pisane
// barwami Marsa, okręt Terra Novy zamienia je na swoje (`przebarw`). Bez ramek i bez rozmytego tła, czytelność na jasnym ringu daje ciemna obwódka liter (`OBWODKA`).
//
// AGENT: to zastępstwo za nowy interfejs gry, dopóki nie ma go w gicie. Nazwy i znaczenie funkcji są takie same jak tam, więc gdy `src/gra/interfejs/arkusz.js`, `barwy.js` i `kroj.js` wejdą do
// repozytorium: `U` i `ciecie` brać z `arkusz.js`, `przebarw`, `biezaceBarwy` i `barwyOkretu` z `barwy.js`, `napis` z `kroj.js`, a `ustawBarwy` w `modul.js` skreślić (barwy ustala wtedy interfejs, po
// starcie kolei, dlatego `arkuszBarw` sprawdza je przy każdym pokazaniu). Zostają tu `SKALA`, `OBWODKA`, `KLAWISZ` i `arkuszBarw`. Test `tor21Panel` porównuje barwy z `barwy.js`, gdy ten plik już jest.
import { STYLE_KROJU, odcinkiZnaku, ulozNapis } from '../../3d/propaganda/kroj.js';

/** Barwa wzorca (Mars) → Terra Nova: granat zamiast karmazynu, złoto zamiast żaru. */
export const NA_TERRA_NOVE = Object.freeze({ '#ff9a3c': '#ebbc56', '#ff952f': '#ffdb85', '#ee5c0c': '#e9a63a', '#fff4ec': '#fbf6ea', '#d9b3a7': '#afc3d5', '#4a0b18': '#162e48', '#160408': '#070e17', '#0a0305': '#05080c' });
let barwy = 'mars';
/** Barwy okrętu z rejestru modeli: Mars ma swoje, reszta lata w barwach Terra Novy. */
export const barwyOkretu = (model) => (model?.mars ? 'mars' : 'tn');
export const ustawBarwy = (id) => (barwy = id === 'mars' ? 'mars' : 'tn');
export const biezaceBarwy = () => barwy;
export const przebarw = (css) => (barwy === 'mars' ? css : css.replace(/#[0-9a-f]{6}(?![0-9a-f])/g, (c) => NA_TERRA_NOVE[c] ?? c));

/** Wymiar w jednostkach interfejsu: ekran ma ich 1080 na wysokość i co najmniej 1900 na szerokość. `SKALA` stoi w regule każdego elementu kolei. */
export const U = (v) => `calc(${v}*var(--u))`;
export const SKALA = '--u:max(.75px,min(100vh/1080,100vw/1900))';
/** Równoległobok wysokości `h`: góra przesunięta w prawo, jak wszystko w interfejsie. */
export const ciecie = (h) => `clip-path:polygon(${U(h * .3)} 0,100% 0,calc(100% - ${U(h * .3)}) 100%,0 100%)`;
export const PISMO = 'Bahnschrift,"Arial Narrow",sans-serif';
/** Cień złożony z kilku warstw: przy samej literze pełny jak obrys, dalej miękki. Jedna warstwa ginęła na drobnym mieście i na kremowych ścianach. */
export const OBWODKA = `text-shadow:${[1.5, 1.5, 1.5, 3, 3, 3, 5, 10].map((r) => `0 0 ${U(r)} #0a0305`).join()}`;
/** Klawisz: ścięta płytka z ciemną literą, wysokość `h`. */
export const KLAWISZ = (h) => `display:inline-block;box-sizing:border-box;min-width:${U(h)};height:${U(h)};line-height:${U(h + 1)};padding:0 ${U(h * .34)};margin-right:${U(h * .32)};text-align:center;background:#ff9a3c;color:#160408;font:inherit;line-height:${U(h + 1)};text-shadow:none;${ciecie(h)}`;

/** Arkusz elementu w barwach okrętu: zwraca funkcję, którą woła się przy pokazaniu. Przepisuje styl tylko po zmianie barw. */
export function arkuszBarw(styl, css) { let bylo = ''; return () => { if (bylo !== biezaceBarwy()) { bylo = biezaceBarwy(); styl.textContent = przebarw(css); } }; }

const z = (v) => +v.toFixed(4); let nr = 0;
/** Nagłówek literami ekranów ringu jako <svg>: barwa z `currentColor`, wysokość wersalika 1em. */
export function napis(tekst) {
  const S = STYLE_KROJU.ostry, u = ulozNapis(tekst.toLocaleUpperCase('pl'), S, 0), t = S.gr / 2, D = ['', ''];
  for (const { z: c, x } of u.znaki) for (const [ax, ay, bx, by, ea, eb, f] of odcinkiZnaku(c, S)) {
    const l = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2) || 1, ux = l > 1e-5 ? (bx - ax) / l : 1, uy = l > 1e-5 ? (by - ay) / l : 0, x0 = x + ax - ux * ea, y0 = ay - uy * ea, x1 = x + bx + ux * eb, y1 = by + uy * eb, nx = -uy * t, ny = ux * t;
    D[f & 1 ? 0 : 1] += `M${z(x0 + nx)} ${z(1 - y0 - ny)}L${z(x1 + nx)} ${z(1 - y1 - ny)}L${z(x1 - nx)} ${z(1 - y1 + ny)}L${z(x0 - nx)} ${z(1 - y0 + ny)}Z`;
  }
  const id = `kolej-kr${++nr}`, W = z(u.szer + .06);
  return `<svg class="kroj" role="img" aria-label="${tekst}" viewBox="-.03 -.4 ${W} 1.66" style="height:1.66em;width:${W}em;margin:-.4em 0 -.26em;overflow:visible;display:inline-block;vertical-align:baseline" fill="currentColor"><clipPath id="${id}"><path d="M-9 0H999V1H-9Z"/></clipPath><path clip-path="url(#${id})" d="${D[0]}"/>${D[1] ? `<path d="${D[1]}"/>` : ''}</svg>`;
}
