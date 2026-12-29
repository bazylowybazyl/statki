// City builder — LOTY DO PRACY: stacje aut latających skracają dojazd nad korkami. Czysty JS, bez three, DOM i Math.random.
//
// Lata ten, kto ma stację blisko domu i DRUGĄ blisko pracy (`LOTY.pieszo` metrów pieszo po obu stronach): spacer, lot, spacer, bez auta na
// stację. Jedna stacja nic nie daje. Człowiek przesiada się, gdy lot jest wyraźnie krótszy niż ulica, więc stacje zapełniają się tam, gdzie są
// korki. Każda stacja obsłuży `LOTY.miejsc` ludzi, którzy z niej wylatują albo na niej lądują. Kto lata, ma flagę `LATA`; stacje wynikają z
// jego domu i pracy (`b.stacja`). Liczby ustalone z ruchem ulicznym (agenci), minuty w skali `czasPrzejazdu`.
// Tym samym mechanizmem może kiedyś jeździć kolej miejska.
import { GOSPODARKA } from './gospodarkaLiczby.js';
import { PRACUJE, WYJEZDZA, LATA } from './gospodarkaLudzie.js';
import { czasPrzejazdu } from './gospodarkaDojazdy.js';
import { dziala } from './gospodarkaZadowolenie.js';

const z = Object.freeze;
export const LOTY = z({
  /** Najdalej na piechotę [m] (na ulicy to ok. 4 minuty gry; dwa dłuższe spacery zjadałyby pół dnia) i ile razy chodnik jest dłuższy niż prosta. */
  pieszo: 400, krecenie: 1.25,
  /** Minuty: spacer na kilometr, wsiadanie ze startem i lądowaniem, lot na kilometr. */
  spacer: 2.5, start: 2, naKm: 1.8,
  /** Ludzi na stację; o ile minut lot musi być krótszy, żeby ktoś się przesiadł (i o ile dłuższy, żeby wrócił na ulicę). */
  miejsc: 250, zysk: 0.5,
  /** Bliżej siebie [m] stacje nie mają sensu: spacer i wsiadanie trwają dłużej niż jazda ulicą, nawet w korku. */
  razem: 1000
});
/** Zasięg stacji w linii prostej [m]. */
export const ZASIEG_STACJI = LOTY.pieszo / LOTY.krecenie;

export const utworzLoty = (d = null) => ({ wsk: d?.wsk || 0, podpis: '', stacje: [], leci: 0 });
export const zapiszLoty = (U) => ({ wsk: U.wsk });

const jestStacja = (b) => b.typ === 'usluga' && GOSPODARKA.budowle[b.kl].loty === true;
/** Stacje, które działają (prąd, woda, załoga), i najbliższa z nich dla każdego budynku — od nowa po zmianie stacji albo zabudowy. */
function przypiszStacje(G) {
  const { B, loty: U } = G;
  let podpis = `${G.wersjaZabudowy}`;
  U.stacje.length = 0;
  for (let i = 1; i < B.length; i++) { const b = B[i]; if (b && jestStacja(b) && dziala(b) && b.pracuje > 0 && G.kot[i]) { U.stacje.push(i); podpis += `,${i}`; } }
  if (podpis === U.podpis) return;
  U.podpis = podpis;
  for (const b of B) {
    if (!b) continue;
    b.stacja = -1; b.spacer = 0;
    let naj = ZASIEG_STACJI;
    for (const i of U.stacje) { const s = B[i], d = Math.sqrt((s.x - b.x) ** 2 + (s.y - b.y) ** 2); if (d <= naj) { naj = d; b.stacja = i; } }
    if (b.stacja >= 0) b.spacer = (naj * LOTY.krecenie * LOTY.spacer) / 1000;
  }
}
/** Minuty drogi powietrzem z domu `d` do pracy `p` (numery budynków); Infinity — nie ma dwóch różnych stacji pod ręką. */
function minutLotu(B, d, p) {
  const a = B[d].stacja, b = B[p].stacja;
  if (a < 0 || b < 0 || a === b) return Infinity;
  return B[d].spacer + B[p].spacer + LOTY.start + (LOTY.naKm * Math.sqrt((B[a].x - B[b].x) ** 2 + (B[a].y - B[b].y) ** 2)) / 1000;
}
const pracujacy = (L, i) => (L.flagi[i] & (PRACUJE | WYJEZDZA)) === PRACUJE && L.praca[i] >= 0;
/** Nowy czas dojazdu człowieka razem z sumą jego domu. */
function ustawMin(B, L, i, t) { B[L.dom[i]].sumaMin += Math.fround(t) - L.min[i]; L.min[i] = t; }
const licz = (B, L, i, o) => { B[B[L.dom[i]].stacja].leci += o; B[B[L.praca[i]].stacja].leci += o; };

/** Kto lata, a nie powinien (stacja stanęła, zmienił dom albo pracę, brak miejsc), wraca na ulicę; reszta ma czas lotu. Wołać też po wczytaniu. */
export function sprawdzLoty(G) {
  const { B, L, loty: U } = G;
  przypiszStacje(G);
  if (!U.stacje.length && !U.leci && !L.latali) return;
  for (const b of B) if (b) b.leci = 0;
  U.leci = 0; L.latali = false;
  for (let i = 0; i < L.n; i++) {
    if (!(L.flagi[i] & LATA)) continue;
    const t = pracujacy(L, i) ? minutLotu(B, L.dom[i], L.praca[i]) : Infinity;
    if (t < Infinity && B[B[L.dom[i]].stacja].leci < LOTY.miejsc && B[B[L.praca[i]].stacja].leci < LOTY.miejsc) {
      if (L.min[i] !== Math.fround(t)) ustawMin(B, L, i, t);
      licz(B, L, i, 1); U.leci++;
      continue;
    }
    L.flagi[i] &= ~LATA;
    if (pracujacy(L, i)) ustawMin(B, L, i, czasPrzejazdu(G.siec, G.kot[L.dom[i]], G.kot[L.praca[i]]));
  }
}
/** Krok lotów: porządek, potem porcja ludzi po kolei porównuje lot z ulicą (najwyżej `ile` osób i `tras` nowych szukań drogi). */
export function krokLotow(G, ile, tras) {
  const { B, L, kot, siec: S, loty: U } = G;
  sprawdzLoty(G);
  if (U.stacje.length < 2 || !L.n) return;
  const od = S.liczone;
  for (let k = 0; k < Math.min(ile, L.n) && S.liczone - od < tras; k++) {
    const i = U.wsk = (U.wsk + 1) % L.n;
    if (!pracujacy(L, i)) continue;
    const t = minutLotu(B, L.dom[i], L.praca[i]);
    if (t === Infinity) continue;
    const ulica = czasPrzejazdu(S, kot[L.dom[i]], kot[L.praca[i]]);
    if (L.flagi[i] & LATA) {
      if (t <= ulica + LOTY.zysk) continue;
      licz(B, L, i, -1); U.leci--; L.flagi[i] &= ~LATA; ustawMin(B, L, i, ulica);
    } else if (t < ulica - LOTY.zysk && B[B[L.dom[i]].stacja].leci < LOTY.miejsc && B[B[L.praca[i]].stacja].leci < LOTY.miejsc) {
      L.flagi[i] |= LATA; licz(B, L, i, 1); U.leci++; ustawMin(B, L, i, t);
    }
  }
}
/** Jak człowiek `i` dostaje się do pracy: null — ulicą albo pieszo, { a, b } — lotem ze stacji `a` (przy domu) na `b` (przy pracy), numery w `G.B`. */
export function lotDoPracy(G, i) {
  const { B, L } = G;
  if (!(L.flagi[i] & LATA) || !pracujacy(L, i)) return null;
  const a = B[L.dom[i]].stacja, b = B[L.praca[i]].stacja;
  return a >= 0 && b >= 0 && a !== b ? { a, b } : null;
}
/** Kogo obejmie stacja w (x, y): { mieszka, pracuje, inna — metry do najdalszej innej stacji, 0 — nie ma żadnej }. */
export function zasiegStacji(G, x, y) {
  const out = { mieszka: 0, pracuje: 0, inna: 0 };
  for (const b of G.B) {
    if (!b || b.plac) continue;
    const d = Math.sqrt((b.x - x) ** 2 + (b.y - y) ** 2);
    if (d <= ZASIEG_STACJI) { out.mieszka += b.mieszka; out.pracuje += b.pracuje; }
    if (jestStacja(b)) out.inna = Math.max(out.inna, d);
  }
  return out;
}
