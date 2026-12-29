// City builder — AGENCI, PLAC: mechy pracują na placach fabryk, magazynu i portu oraz w bramach cytadeli i nie wychodzą do miasta. Czysty JS, bez three, DOM i Math.random.
//
// ŁADOWACZ I PRZEMYSŁOWY (`utworzPrace`): każdy ma pusty prostokąt placu (`agenciPlaceLiczby.js`) i przenosi ładunki z jednego końca na drugi, po przerwie z powrotem. Cały cykl to
// lista kroków z czasem trwania, więc miejsce, kurs i to, co niesie, są wzorem od czasu. Ładunek jest osobnym agentem: stoi na ziemi, znika w połowie podnoszenia, gdy ma go już
// model mecha, i wraca w połowie odstawiania, w tym samym miejscu. Dlatego nic nie pojawia się znikąd.
//
// DŹWIGOWY (`utworzWahadlo`) przestawia kontenery.
// Mech staje okrakiem nad kontenerem, a przód i tył ma takie same, więc chodzi po swojej trasie tam i z powrotem bez zawracania: w jedną stronę z kontenerem,
// w drugą pusty. Jego miejsce to wzór od czasu, jak u pieszych. Trasy (`AGENCI.plac.trasy`) są w metrach od środka budowli i omijają wszystko, co stoi na placu
// modelu (pilnuje test). Każdy ma własną, dlatego nikt na nikogo nie czeka.
//
// Miasto jeszcze go nie pokazuje: dostaje nowy kadłub, a `utworzAgentow({ mechy: true })` włącza go w próbach (plan, rozdział 2).
import { AGENCI, ROBOTY, NR_ROBOTA, los01 } from './agenciLiczby.js';
import { zlozTor, pozaNaTorze } from './agenciOsiedla.js';
import { PLACE_MECHOW } from './agenciPlaceLiczby.js';
import { GLEBOKIE_PRZEMYSLU_TN, KAT_BRAMY } from './katalogBudowy.js';
import { CZYNNOSC } from './agenciBufor.js';

/** `BIODRA` — położenie przednich i tylnych nóg od środka mecha: po nich prowadzi go trasa, tak jak auto po osiach. */
const C = AGENCI.plac, MECH = ROBOTY[NR_ROBOTA.dzwigowy], BIODRA = [MECH.dl * 0.23, -MECH.dl * 0.23];

/** Trasy na placu budynku `b` o numerze `nr`: [{ kl — stały klucz, P — [[x, y], …] w metrach od środka }]; pusta lista — nikt tu nie nosi kontenerów. */
export function trasyPlacu(b, nr, stan) {
  if (nr === 0) {
    // bramy cytadeli: po obu stronach drogi, dopóki jest wąska; szeroka aleja zajmuje całą wnękę
    const out = [];
    for (const k of stan.krawedzie) if (k?.brama && C.waskie.includes(k.klasa)) {
      const a = KAT_BRAMY[k.brama], c = Math.cos(a), s = Math.sin(a);
      for (const str of [1, -1]) out.push({ kl: `${k.brama}${str}`, P: C.trasy.cytadela[0].map(([u, v]) => [u * c - v * str * s, u * s + v * str * c]) });
    }
    return out;
  }
  // w magazynie tyle, ile robotów postawiła w nim gospodarka
  const l = b.typ === 'usluga' && b.prad && b.pracuje + b.roboty > 0 ? C.trasy[b.kl] : null;
  return l ? l.slice(0, b.kl === 'magazyn' ? b.roboty : l.length).map((P, i) => ({ kl: String(i), P })) : [];
}
/** Przejście `L` metrów z prędkością najwyżej `v`: { vm — naprawdę osiągnięta, tr — sekund razem z ruszaniem i hamowaniem }. */
export const przejscie = (L, v, a = C.a) => { const vm = Math.min(v, Math.sqrt(a * L)); return { vm, tr: L / vm + vm / a }; };
/** Ile metrów z `L` ma za sobą po `x` sekundach przejścia. */
export const droga = ({ vm, tr }, L, x, a = C.a) => (x < vm / a ? (a * x * x) / 2 : x < L / vm ? vm * x - (vm * vm) / (2 * a) : L - (a * (tr - x) ** 2) / 2);

/** Wahadło na trasie `P` ([[x, y], …] w metrach miasta, wysokość `z` albo NaN na gruncie); `ziarno` ustala postoje, porę i stronę, w którą nosi. */
export function utworzWahadlo(P, z, ziarno) {
  const T = zlozTor([{ P, w: 0 }], C.zakret), { postoj } = C, u = (k) => los01(ziarno, k, 171), pA = postoj[0] + (postoj[1] - postoj[0]) * u(1), pB = postoj[0] + (postoj[1] - postoj[0]) * u(2), wOdwrotna = u(4) < 0.5;
  const tam = przejscie(T.L, MECH.v[wOdwrotna ? 0 : 1]), nazad = przejscie(T.L, MECH.v[wOdwrotna ? 1 : 0]), okres = pA + pB + tam.tr + nazad.tr;
  return { T, z, tam, nazad, pA, pB, okres, faza: u(3) * okres, wOdwrotna };
}
/** Stan wahadła w chwili `t` → o = { s — metry od początku trasy, v — m/s, stoi, wiezie, zostalo — sekund do końca przejścia albo postoju }. */
export function stanWahadla(W, t, o) {
  const { T, tam, nazad, pA, pB, okres } = W;
  let q = (t + W.faza) % okres, wTamta;
  // postój na początku, przejście, postój na końcu, powrót; kontener podnosi i stawia w połowie postoju
  if (q < pA) { o.s = 0; o.v = 0; o.zostalo = pA - q; wTamta = q > pA / 2; } else if ((q -= pA) < tam.tr) { o.s = droga(tam, T.L, q); o.v = tam.vm; o.zostalo = tam.tr - q; wTamta = true; } else if ((q -= tam.tr) < pB) { o.s = T.L; o.v = 0; o.zostalo = pB - q; wTamta = q < pB / 2; } else { q -= pB; o.s = T.L - droga(nazad, T.L, q); o.v = nazad.vm; o.zostalo = nazad.tr - q; wTamta = false; }
  o.stoi = o.v === 0; o.wiezie = wTamta !== W.wOdwrotna;
  return o;
}
/** Poza mecha → o = [x, y, 0, kurs, …]. Kurs jest ten sam w obie strony, z powrotem idzie tyłem. */
export const pozaWahadla = (W, s, o) => pozaNaTorze(W.T, s + MECH.dl / 2, MECH.dl, BIODRA, o);

// ------------------------------------------------------------------------------------------------ Ładowacz i Przemysłowy

/** `ZAKLADKA` — tyle sekund ładunek na ziemi i ładunek w rękach widać naraz, żeby przy zamianie nic nie mrugnęło. */
const Pr = AGENCI.pracaMecha, ZAKLADKA = 0.15;
/** Miejsca pracy na placu budynku `w` ze stanu miasta (strefa: `klocek` i `wariant`, budowla: `rodzaj`); pusta lista — nie ma tu placu. */
export function miejscaPracy(w) { return PLACE_MECHOW[w.rodzaj ? `tn-bo-${w.rodzaj}` : GLEBOKIE_PRZEMYSLU_TN[w.klocek]?.modele[w.wariant]] || []; }

/**
 * Praca mecha w prostokącie `p` (`agenciPlaceLiczby.js`) na placu budynku `w` = { x, y, obrot }; `ziarno` ustala porę i długość przerw. Mech chodzi środkiem prostokąta wzdłuż dłuższego
 * boku: `u` to metry od końca 0, kurs 0 patrzy na koniec 1. Ładunki stoją gęsiego jeden za drugim. Bierze je od przodu i stawia od końca, więc każdy ma dojście, a po powrocie stoją jak na początku.
 */
export function utworzPrace(p, w, ziarno) {
  const R = ROBOTY[NR_ROBOTA[p.rodzaj]], Q = Pr[p.rodzaj], wzdluzX = p.x1 - p.x0 >= p.y1 - p.y0, L = wzdluzX ? p.x1 - p.x0 : p.y1 - p.y0, los = (k) => los01(ziarno, k, 173);
  const naLadunki = L - 2 * (Q.brzeg + Q.przod) - Q.cofa - Q.niesie, n = Math.max(1, Math.min(Q.naraz, 1 + Math.floor(naLadunki / Q.co)));
  // ładunek `i` na końcu `k`: na końcu 0 numer `n − 1` stoi z przodu, a na końcu 1 numer 0
  const lad = (i, k) => (k ? L - Q.brzeg - (n - 1 - i) * Q.co : Q.brzeg + i * Q.co), przy = (i, k) => lad(i, k) + (k ? -Q.przod : Q.przod), przed = (i, k) => przy(i, k) + (k ? -Q.cofa : Q.cofa);
  const kroki = [], w0 = Array.from({ length: n }, () => [[0, 0], [0, 0]]); let u = przed(n - 1, 0), f = Math.PI, d = 0, t = 0;
  const krok = (co, czas, ladunek, k) => { kroki.push({ t, u, f, d, du: 0, df: 0, L: 0, P: null, zn: 1, ...k, co, czas, ladunek }); t += czas; };
  const idz = (u1, predkosc, co, i, zn = 1) => { const l = Math.abs(u1 - u); if (l < 1e-6) return; const P = przejscie(l, predkosc, Pr.a); krok(co, P.tr, i, { L: l, P, zn, du: u1 - u }); u = u1; d += zn * l; };
  // obrót w miejscu, raz w lewo, raz w prawo; przy każdym mech przestępuje z nogi na nogę
  const obroc = (co, i, zn) => { const P = przejscie(Math.PI, Pr.obrot, Pr.aObrot); krok(co, P.tr, i, { L: Math.PI, P, df: zn * Math.PI }); f += zn * Math.PI; d += Math.PI * Pr.krokObrotu; };
  const { idzie, niesie, stawia, bierze, stoi, widly } = CZYNNOSC;
  // widły wchodzą pod ładunek i wychodzą spod niego przy ziemi, dlatego ostatni kawałek jest osobnym, wolnym ruchem
  const podejdz = (i, k) => { if (Q.widly) { idz(przed(i, k), R.v[0], idzie, -1); idz(przy(i, k), Q.widly, widly, -1); } else idz(przy(i, k), R.v[0], idzie, -1); };
  const odejdz = (i, k) => idz(przed(i, k), Q.widly || R.v[0] * Pr.tylem, Q.widly ? widly : idzie, -1, -1);
  for (const k of [0, 1]) {
    for (let q = 0; q < n; q++) {
      const i = k ? q : n - 1 - q, zn = q % 2 ? 1 : -1;
      if (q) obroc(idzie, -1, zn);
      podejdz(i, k);
      w0[i][k][0] = t + Pr.ruch / 2; krok(bierze, Pr.ruch, i);
      idz(przed(i, k), R.v[1] * Pr.tylem, niesie, i, -1); obroc(niesie, i, zn);
      idz(przy(i, 1 - k), R.v[1], niesie, i);
      w0[i][k][1] = t + Pr.ruch / 2; krok(stawia, Pr.ruch, i);
      odejdz(i, 1 - k);
    }
    krok(stoi, Q.pauza[0] + (Q.pauza[1] - Q.pauza[0]) * los(1 + k), -1);
  }
  const a = w.obrot || 0, c = Math.cos(a), s = Math.sin(a), [mx, my] = wzdluzX ? [p.x0, (p.y0 + p.y1) / 2] : [(p.x0 + p.x1) / 2, p.y0], kurs = a + (wzdluzX ? 0 : Math.PI / 2);
  return { rodzaj: p.rodzaj, kroki, T0: Float64Array.from(kroki, (q) => q.t), okres: t, naOkres: d, faza: los(3) * t, obieg0: 0, przerwa: false, n, L, ladunki: w0.map((l, i) => ({ u: [lad(i, 0), lad(i, 1)], l })), x: w.x + mx * c - my * s, y: w.y + mx * s + my * c, kurs, c: Math.cos(kurs), s: Math.sin(kurs) };
}
/** Stan pracy `W` w chwili `t` → o = { x, y, kurs, droga, co — czynność, niesie — numer ładunku w rękach albo −1, od, doo — początek i koniec czynności [s gry], v — m/s, tylem — cofa się, q — chwila cyklu }. */
export function stanPracy(W, t, o) {
  const obiegow = Math.floor((t + W.faza) / W.okres), q = t + W.faza - obiegow * W.okres, T = W.T0; let a = 0, b = T.length - 1;
  while (a < b) { const m = (a + b + 1) >> 1; if (T[m] <= q) a = m; else b = m - 1; }
  const k = W.kroki[a], x = q - k.t, obraca = k.df !== 0, przysp = obraca ? Pr.aObrot : Pr.a, m = k.L ? droga(k.P, k.L, Math.min(x, k.czas), przysp) : 0, g = k.L ? m / k.L : 0, u = k.u + k.du * g;
  o.x = W.x + u * W.c; o.y = W.y + u * W.s; o.kurs = W.kurs + k.f + k.df * g; o.droga = (obiegow - W.obieg0) * W.naOkres + k.d + (obraca ? m * Pr.krokObrotu : k.zn * m);
  o.co = k.co; o.od = t - x; o.doo = o.od + k.czas; o.v = k.L && !obraca ? k.P.vm : 0; o.tylem = k.zn < 0; o.q = q;
  o.niesie = k.co === CZYNNOSC.bierze ? (x >= k.czas / 2 ? k.ladunek : -1) : k.co === CZYNNOSC.stawia ? (x < k.czas / 2 ? k.ladunek : -1) : k.ladunek;
  return o;
}
/**
 * To samo co krok `dt`, gdy zakład stoi (`stoi`: bez prądu, załogi albo robotów): mech kończy zaczętą turę na akumulatorze i czeka w miejscu przerwy, bo czas cyklu się wtedy nie rusza.
 */
export function krokPracy(W, t, dt, stoi, o) { if (stoi && W.przerwa) W.faza -= dt; stanPracy(W, t, o); W.przerwa = o.co === CZYNNOSC.stoi; return o; }
/** Gdzie w chwili cyklu `q` stoi na ziemi ładunek `i` → o[0…3] = x, y, —, kurs i prawda; fałsz, gdy trzyma go mech. */
export function ladunekNaZiemi(W, i, q, o) {
  const { u, l: [[a0, b0], [a1, b1]] } = W.ladunki[i], e = ZAKLADKA;
  if ((q > a0 + e && q < b0 - e) || (q > a1 + e && q < b1 - e)) return false;
  // mech odstawia go przodem do końca, przy którym stoi, i z tej samej strony go potem bierze
  const k = q >= b0 - e && q <= a1 + e ? 1 : 0;
  o[0] = W.x + u[k] * W.c; o[1] = W.y + u[k] * W.s; o[3] = W.kurs + (k ? 0 : Math.PI);
  return true;
}
/** Co mech robi teraz: zdanie do karty. */
export function coRobiMech(W, o) {
  const co = W.rodzaj === 'przemyslowy' ? ['kadź', 'kadzi'] : ['paletę', 'palety'];
  return o.co === CZYNNOSC.bierze ? `Podnosi ${co[0]}` : o.co === CZYNNOSC.stawia ? `Odstawia ${co[0]}` : o.niesie >= 0 ? `Niesie ${co[0]}` : o.co === CZYNNOSC.stoi ? 'Czeka na następną turę' : o.tylem ? `Odchodzi od ${co[1]}` : `Podchodzi do ${co[1]}`;
}
