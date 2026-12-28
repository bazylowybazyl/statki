// KRAWĘDZIE MIAST PRZY PRZERWIE W RINGU TERRA NOVY (czyste): gdzie kadłub się urywa, jaki ma tam przekrój i które otwory zostają
// na tor szybkiego ruchu (kontrakt: docs/nowa-gra/KONTRAKT-tor-ringu-planety21.md). Siatkę z tych liczb buduje
// `src/3d/ringStocznia/kadlubPrzerwy21.js`. Przed ścianami stoją czoła miast z Blendera (Brama i Klif, reguła `tor-ringu`): ich portale
// i ściana tunelu zakrywają brzegi otworów.
import { PLAN_TN as P, krawedzTarasu21, pasmo21, przekrojMiasta21, rozwiniecie21, glebiaPlyty21 } from './dzielnice21.js';
import { KLAPA_KOLEJKI, ODCINKI_TORU, PASY_TORU, PRZESLO_RAMPY, SKRAJNIA_TORU, utworzTrase21 } from '../tor21/trasa21.js';
import { otworyPortu21 } from '../tor21/tunelA21.js';

/** Dno kanału: kadłub (−2700) i płyty dna w modelach żeber (połowa szerokości, spód i wierzch) z `r01-orbita.py`. */
export const DNO_KANALU_21 = Object.freeze({ pol: 1185, spod: -2705, wierzch: -2631 });
/**
 * Otwory pod czoła miast [m]: w mieście A dwa portale pasów bocznych (łuk Bramy ma promień 303 i posadzkę na −4286), w mieście B cały
 * przekrój szybkiego tunelu, bo jego muszlę z trzema otworami domyka od środka sam Klif.
 */
const PORTAL = Object.freeze({ polBoczny: 304, dol: -4290, gora: -2990, polTunelu: 2790, goraTunelu: -2795 });
/** Ściana miasta B stoi tyle metrów za krawędzią: sale Klifu sięgają do 645 m w głąb miasta i bliżej ucinałaby ich wnętrza. */
const GLEBOKOSC_SAL = 700;
/** Szyby pasów bocznych w kadłubie miasta A [przęsła]: tor zaczyna się dopiero w przerwie, więc otwór ma dno. */
const GLEBOKOSC_SZYBU = 3;
/**
 * TUNEL POD MIASTEM A (`orbita.tunelA`, ustawia go klej, gdy obraz toru ma swoje przęsła pod miastem): tor główny wchodzi środkowym portalem Bramy, więc ściana kadłuba
 * dostaje ten sam otwór co w mieście B, kadłub zamyka się od środka od `od` do Bramy, a z dwóch ślepych szybów zostaje zewnętrzny, w obudowie, bo stoi w nawie tunelu.
 * `nawa` — do tego przęsła rampa i zjazd pustych przechodzą przez dno kanału, więc nie ma tam jego ścian od spodu.
 */
export const WNETRZE_A = Object.freeze({ od: -9, nawa: 23, obudowa: 40 });

/**
 * Otwór w dnie kanału, przez który skrajnia pasa głównego wychodzi rampą: { od, do } na łuku [m]. Ten sam wzór i zapas co
 * `otwor_rampy` w `scripts/blender/tor21/wspolne/baza.py`, bo rama otworu przychodzi z modelem rampy.
 */
export function otworRampy21(o) {
  const T = utworzTrase21(o), w = {}, { dol, gora } = SKRAJNIA_TORU, ZAPAS = 60;
  let od = Infinity, koniec = -Infinity;
  for (let s = T.sRampy - 2000; s < T.sKorony + 1000; s += 5) {
    T.os(s, w);
    const c = Math.cos(w.kat), k = Math.sin(w.kat);
    if (w.z + gora * c > -2800) od = Math.min(od, s - gora * k);
    if (w.z + dol * c < -2350) koniec = Math.max(koniec, s - dol * k);
  }
  return { od: od - ZAPAS, do: koniec + ZAPAS };
}
/**
 * Otwory toru w dnie kanału: rampa, którą tor wychodzi do miasta B, jej odbicie względem Korony, którym zjeżdżają puste platformy (`trasa.osPustej`),
 * klapa w mieście A, którą wynurzają się platformy kolejki (zawsze trzecia), a z tunelem pod miastem A także rampa powrotu do portu i zjazd jej pustych platform.
 */
export function otworyDna21(o) {
  const w = otworRampy21(o), sKorony = utworzTrase21(o).sKorony, K = 2 * sKorony, q = KLAPA_KOLEJKI.przeslo * o.krok;
  return [w, { od: K - w.do, do: K - w.od }, { od: q + KLAPA_KOLEJKI.od, do: q + KLAPA_KOLEJKI.do }, ...(o.tunelA ? otworyPortu21(w, sKorony) : [])];
}
/** Szyb pod klapą [m]: ile wystaje za otwór z tyłu i z przodu, połowa szerokości, dno. */
const SZYB_KLAPY = Object.freeze({ tyl: 2300, przod: 420, pol: 1180, dno: -4300 });

/** Wnętrze kadłuba pod miastem B widać przez portale, więc jest zamknięte do końca toru. Od przęsła 973 (nawa) ma studnie do kanału. */
const koniecToru = () => ODCINKI_TORU[ODCINKI_TORU.length - 1][1];
const poczatekNawy = () => ODCINKI_TORU.find((w) => w[3] === 't_akwedukt')[0];
/** Przęsła nawy ze studnią, która przebija dno kanału: co trzecie przed rampą, jak `studnia(n)` w `t_akwedukt.py`. */
export const studniaNawy = (n) => n >= poczatekNawy() && n < PRZESLO_RAMPY && n % 3 === 0;

/**
 * Wiersze kadłuba bez przerwy, od krawędzi miasta B przez R01 do krawędzi miasta A (łuk 0…obwód, potem od zera). `luk` — wiersze
 * pełnego pierścienia: poza sąsiedztwem krawędzi i rampy zostają te same, więc kadłub ma ten sam kształt. `brzeg` — wiersze skosów lewej strony, rosnąco (`brzeg21.js`):
 * na skosie stoją tylko one, bo z nich liczy się też pole ścian.
 */
export function wierszePrzerwy21(o, luk, brzeg = []) {
  const a = o.przerwa.od * o.krok, b = o.przerwa.do * o.krok, otwory = otworyDna21(o), pol = o.krok / 2;
  const stale = [a, b, ...otwory.flatMap((q) => [q.od, q.do]), koniecToru() * o.krok, ...(o.tunelA ? [WNETRZE_A.od * o.krok + o.obwod] : [])], geste = [];
  for (let j = 1; j <= 32; j++) geste.push(a - j * pol, b + j * pol);
  for (const rampa of otwory) for (let s = Math.floor(rampa.od / pol - 4) * pol; s < rampa.do + 4 * pol; s += pol) geste.push(s);
  const skosy = brzeg.map((s) => s - o.obwod * Math.floor(s / o.obwod)), naSkosie = (s) => { for (let i = 1; i < skosy.length; i++) { const d = skosy[i] - skosy[i - 1]; if (d > 0 && d < .3 * o.krok && s > skosy[i - 1] && s < skosy[i]) return true; } return false; };
  const wynik = [...stale, ...skosy];
  for (const [lista, odstep] of [[geste, 120], [luk, 300]])
    for (const s of lista) if ((s < a || s > b) && !naSkosie(s) && !wynik.some((q) => Math.abs(q - s) < odstep)) wynik.push(s);
  const klucz = (s) => (s >= b ? s - b : s - b + o.obwod);
  return wynik.sort((p, q) => klucz(p) - klucz(q));
}

/**
 * Przekrój bryły miasta nad pokładem kadłuba w miejscu `s`: grunt tarasu, strop, dach i pancerz. Wielokąty [y, z] względem osi
 * kanału: pierwszy to taras, dwa następne to pasaże techniczne. Punkty jak w `profil` z `nawierzchnia21.js` (pilnuje ich test).
 */
export function przekrojTarasu21(u, s, orbita) {
  const k = krawedzTarasu21(u, s, {}), q = {}, taras = [], poklad = -842;
  if (u.plaski) {
    const y = P.brzeg - glebiaPlyty21(orbita ?? { obwod: u.zespoly * u.zespol }, s);
    return [[ [P.brzeg, poklad], [P.brzeg, P.poziom], [y, P.poziom], [y, poklad] ]];
  }
  const grunt = (t) => { przekrojMiasta21(q, k.f, t); taras.push([q.y, q.z]); };
  const nad = (od, kraw, pion) => taras.push([k.y + od + kraw * k.okap, k.z + pion * k.h]);
  taras.push([P.brzeg, poklad]);
  for (const t of [0, P.zaplecze, P.zalom]) grunt(t);
  for (let i = 1; i <= 64; i++) grunt(P.zalom + P.dlugoscLuku * i / 64);
  for (let i = 1; i <= 10; i++) grunt(P.zalom + P.dlugoscLuku + (P.W - P.zalom - P.dlugoscLuku) * i / 10);
  for (const [od, kraw, pion] of [[0, 0, 188], [0, .15, 372], [0, .93, 372], [0, .935, 390], [4, 1, 440], [4, 1, 486], [4, 1, 512], [4, 1, 727], [4, 1, 741],
    [4, 1, 803], [-52, .986, 841], [-190, .95, 844]]) nad(od, kraw, pion);
  // pancerz schodzi do ściętego naroża kadłuba, więc między ścianą tarasu a ścianą kadłuba nie ma szpary ani zakładki
  taras.push([P.pancerz + 192, k.z + 844 * k.h], [P.pancerz, k.z + 700 * k.h], [P.pancerz, -972], [-21800, poklad]);
  const skala = Math.max(0, Math.min(1, (k.f - .095) * 3.2)), wynik = [taras];
  if (skala > 0) for (let nr = 0; nr < 2; nr++) {
    const b = pasmo21(u, s, nr, {}), w = [];
    for (const [dt, wys, dz] of [[-226, 0, -12], [-160, .42, 0], [-146, .68, 0], [-138, 1, -29], [-123, 1, -12], [-101, 1, 16], [-69, 1, 21], [45, 1, 21], [58, 1, 26],
      [80, 1, 26], [101, 1, 6], [155, .24, 0], [167, .235, 0], [239, 0, -12]]) {
      przekrojMiasta21(q, k.f, b.t + dt * b.w, Math.max(0, (wys * b.h + dz + 11) * skala - 11));
      w.push([q.y, q.z]);
    }
    wynik.push(w);
  }
  return wynik;
}

/**
 * Wszystko, czego siatka kadłuba potrzebuje przy przerwie. `krawedzie`: { s, zwrot (+1 — ściana patrzy z rosnącym łukiem), otwory
 * [y0, y1, z0, z1], nadPokladem (wielokąty) }; `rampy` [{ od, do, plyty: [[od, do, strona otworu]] }] — otwory w dnie i dosztukowane płyty dna, `klapa` { od, do, pol, dno, otwor } — szyb pod ostatnim z nich;
 * `studnie` — [od, do] przęseł, w których żebra oddają swoją płytę dna jednostronnej: z nawy widać przez latarnię kanał i niebo;
 * `szyby` — ślepe tunele pasów bocznych { s, zwrot, dl, y0, y1, z0, z1 }; `wnetrze` — do którego łuku widać kadłub od środka, `nawa` — skąd tor
 * ma studnie wychodzące przez dno kanału.
 */
export function opisPrzerwy21(o) {
  const u = rozwiniecie21(o), a = o.przerwa.od * o.krok, b = o.przerwa.do * o.krok, { polBoczny: p, dol, gora, polTunelu: t, goraTunelu } = PORTAL;
  const boczne = [PASY_TORU.wewnetrzny.y, PASY_TORU.zewnetrzny.y].map((y) => [y - p, y + p, dol, gora]);
  const rampy = otworyDna21(o), pol = o.krok / 2, klapa = rampy[2];
  for (const q of rampy) q.plyty = [[Math.floor(q.od / pol) * pol, q.od, 1], [q.do, Math.ceil(q.do / pol) * pol, -1]];
  return {
    krawedzie: [
      // miasto A: pas główny schodzi na tor otwartym kanałem, w ścianie są tylko pasy boczne; z tunelem pod miastem cały jego przekrój
      { s: a, zwrot: 1, otwory: o.tunelA ? [[-t, t, dol, goraTunelu]] : boczne, nadPokladem: przekrojTarasu21(u, a, o) },
      { s: b + GLEBOKOSC_SAL, zwrot: -1, otwory: [[-t, t, dol, goraTunelu]], nadPokladem: przekrojTarasu21(u, b + GLEBOKOSC_SAL, o) }
    ],
    rampy,
    // klapa kolejki wypada nad torem głównym: z tunelem jej szyb sięga tylko do jego stropu, dalej jest obramiony otwór
    klapa: { od: klapa.od - SZYB_KLAPY.tyl, do: klapa.do + SZYB_KLAPY.przod, pol: SZYB_KLAPY.pol, dno: SZYB_KLAPY.dno, otwor: klapa, otwarta: !!o.tunelA },
    studnie: Array.from({ length: PRZESLO_RAMPY - poczatekNawy() }, (_, i) => poczatekNawy() + i).filter(studniaNawy).map((n) => [n * o.krok, (n + 1) * o.krok]),
    // pas −1550 biegnie z tunelem dalej na zachód, więc jego szyb znika; zewnętrzny zostaje rurą z wrotami, widoczną z nawy z boku
    szyby: boczne.map(([y0, y1, z0, z1]) => ({ s: a, zwrot: 1, dl: GLEBOKOSC_SZYBU * o.krok, y0, y1, z0, z1, obudowa: o.tunelA ? WNETRZE_A.obudowa : 0 })).filter((q) => !o.tunelA || q.y0 > 0),
    stropTunelu: goraTunelu + 5,
    wnetrzeA: o.tunelA ? { od: WNETRZE_A.od * o.krok + o.obwod, nawa: WNETRZE_A.nawa * o.krok } : null,
    wnetrze: koniecToru() * o.krok,
    nawa: poczatekNawy() * o.krok
  };
}
