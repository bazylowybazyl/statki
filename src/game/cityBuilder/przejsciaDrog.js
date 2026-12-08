// City builder — PRZEJŚCIA KLAS DRÓG (dane z grafu stanu, bez zapisu w stanie): węzeł o dwóch ramionach różnych klas
// w jednej linii (skręt < `ZAKRETY.minKat` — zakręty mają łuk z klasą węższego ramienia, więc przejście zostaje
// w linii za łukiem) dostaje ZWĘŻENIE na szerszym ramieniu: na długości `dlugoscPrzejscia` jezdnia, pas środkowy i pasy
// ruchu przechodzą płynnie z przekroju szerszego w węższy, a chodnik wypełnia pas szerszej drogi do jego krawędzi
// (strefy widzą korytarz szerszej klasy — `pas` z zaokrąglonym końcem w węźle; część tego koła za węzłem poza wąską
// drogą to chodnik — `wypelnienie`). Grunt: `gruntMiasta` rysuje wąskie ramię do węzła i szerokie od punktu cięcia
// (plan ręczny wycina krawędzie przejścia — `planGruntu`), zwężenie i wypełnienie rysuje `dodatkiDrog.js`.
// Czysty JS (przeglądarka i Node), bez three, DOM i Math.random.
import { ZAKRETY, polSzerokosci } from './katalogBudowy.js';
import { dlugoscPrzejscia, wymaganiaSkrzyzowania } from './grafBudowy.js';

const ST = Math.PI / 180;

/** Sąsiedztwo stanu: węzeł → [id krawędzi]. */
function sasiedztwo(stan) {
  const adj = stan.wezly.map(() => []);
  stan.krawedzie.forEach((k, i) => { adj[k.a].push(i); adj[k.b].push(i); });
  return adj;
}

/**
 * Bieg ramienia od węzła `n` krawędzią `e`: przez węzły o dwóch ramionach tej samej klasy (bez pierścieni), do
 * `maks` m. Zwraca { punkty (od n), odcinki: [{ e, od, doW, L, s0 }], D (długość), stopienKonca, dalej (czy bieg
 * trwa za `maks`) }.
 */
function bieg(stan, adj, n, e, maks) {
  const k0 = stan.krawedzie[e];
  const punkty = [[stan.wezly[n].x, stan.wezly[n].y]], odcinki = [];
  let biez = n, kr = e, D = 0;
  for (let i = 0; i < 4000; i++) {
    const k = stan.krawedzie[kr], o = k.a === biez ? k.b : k.a;
    const A = stan.wezly[biez], B = stan.wezly[o];
    const L = Math.hypot(B.x - A.x, B.y - A.y);
    odcinki.push({ e: kr, od: biez, doW: o, L, s0: D });
    D += L;
    punkty.push([B.x, B.y]);
    biez = o;
    if (D >= maks) return { punkty, odcinki, D, stopienKonca: adj[o].length, dalej: true };
    if (adj[o].length !== 2) break;
    const nast = adj[o][0] === kr ? adj[o][1] : adj[o][0];
    const kn = stan.krawedzie[nast];
    if (kn.klasa !== k0.klasa || !!kn.pierscien !== !!k0.pierscien || !!kn.brama !== !!k0.brama) break;
    kr = nast;
  }
  return { punkty, odcinki, D, stopienKonca: adj[biez].length, dalej: false };
}

/** Kierunek krawędzi `e` od węzła `n` (jednostkowy). */
function kier(stan, n, e) {
  const k = stan.krawedzie[e], A = stan.wezly[n], B = stan.wezly[k.a === n ? k.b : k.a];
  const L = Math.hypot(B.x - A.x, B.y - A.y) || 1;
  return [(B.x - A.x) / L, (B.y - A.y) / L];
}

/**
 * PRZEJŚCIA KLAS stanu. Zwraca [{ wezel, klasaW (szeroka), klasaN (wąska), L, sciezka: [[x, y], …] (oś zwężenia od
 * węzła do punktu cięcia), dN (kierunek wąskiego ramienia od węzła), dC (kierunek szerokiej krawędzi w punkcie cięcia),
 * usuniete: [id krawędzi całych w zwężeniu], ciecie: { e, u0, u1 } (zachowany kawałek krawędzi cięcia w jej parametrze;
 * u0 / u1 — od strony punktu cięcia), wezelCiecia: [x, y], waska: [[x, y], …] (oś wąskiego ramienia od węzła, do
 * promienia szerokiej drogi + 15 m) albo null — gdy wąskie ramię kończy się bliżej (bez wypełnienia) }].
 */
export function przejsciaStanu(stan) {
  const adj = sasiedztwo(stan);
  const out = [];
  for (let n = 0; n < stan.wezly.length; n++) {
    if (adj[n].length !== 2) continue;
    const [e1, e2] = adj[n];
    const k1 = stan.krawedzie[e1], k2 = stan.krawedzie[e2];
    if (k1.klasa === k2.klasa || k1.pierscien || k2.pierscien) continue;
    const d1 = kier(stan, n, e1), d2 = kier(stan, n, e2);
    const skret = Math.PI - Math.acos(Math.max(-1, Math.min(1, d1[0] * d2[0] + d1[1] * d2[1])));
    if (skret >= ZAKRETY.minKat * ST) continue;
    const szer1 = polSzerokosci(k1.klasa) > polSzerokosci(k2.klasa);
    const eW = szer1 ? e1 : e2, eN = szer1 ? e2 : e1;
    const klasaW = stan.krawedzie[eW].klasa, klasaN = stan.krawedzie[eN].klasa;
    const Lz = dlugoscPrzejscia(klasaN, klasaW);
    const b = bieg(stan, adj, n, eW, Lz + 40);
    // miejsce: przed skrzyżowaniem (łata cofa ramię) zostaje ≥ 12 m, przy ślepym końcu ≤ 0,7 biegu, przed kolejnym
    // przejściem (zmiana klasy w węźle o dwóch ramionach) — połowa biegu
    let L = Lz;
    if (!b.dalej) {
      // skrzyżowanie na końcu biegu: zostaje prosta, której potrzebują jego naroża (łata cofa ramię)
      let zapas = 12;
      if (b.stopienKonca >= 3) {
        const o = b.odcinki[b.odcinki.length - 1], J = o.doW;
        if (!adj[J].some((e) => stan.krawedzie[e].pierscien)) zapas = Math.max(zapas, (wymaganiaSkrzyzowania(stan.wezly, stan.krawedzie, J, adj[J]).potrzeba.get(o.e) || 0) + 1);
      }
      L = Math.min(L, b.stopienKonca === 1 ? 0.7 * b.D : b.stopienKonca === 2 ? (b.D - 4) / 2 : b.D - zapas);
    }
    if (!(L >= 12)) continue;
    // punkt cięcia na biegu
    const sciezka = [b.punkty[0]];
    const usuniete = [];
    let ciecie = null, wezelCiecia = null, dC = null;
    for (const o of b.odcinki) {
      const A = stan.wezly[o.od], B = stan.wezly[o.doW];
      if (o.s0 + o.L < L - 1e-6) { usuniete.push(o.e); sciezka.push([B.x, B.y]); continue; }
      const u = (L - o.s0) / (o.L || 1);
      const x = A.x + (B.x - A.x) * u, y = A.y + (B.y - A.y) * u;
      wezelCiecia = [x, y];
      sciezka.push([x, y]);
      dC = [(B.x - A.x) / (o.L || 1), (B.y - A.y) / (o.L || 1)];
      const k = stan.krawedzie[o.e];
      // zachowany kawałek: od punktu cięcia do węzła `doW`; w parametrze krawędzi (a → b)
      ciecie = k.a === o.od ? { e: o.e, u0: u, u1: 1, odCiecia: 'a' } : { e: o.e, u0: 1 - u, u1: 0, odCiecia: 'b' };
      if (u >= 1 - 1e-6) { usuniete.push(o.e); ciecie = null; }
      break;
    }
    if (!wezelCiecia) continue;
    const wN = polSzerokosci(klasaW);
    const bn = bieg(stan, adj, n, eN, wN + 15);
    const waska = bn.dalej || (bn.D >= wN + 15) ? bn.punkty : null;
    out.push({
      wezel: n, klasaW, klasaN, L, sciezka, dN: kier(stan, n, eN), dC, usuniete, ciecie, wezelCiecia, waska,
      ramka: ramkaPunktow([...sciezka, ...(waska || [])], wN + 2)
    });
  }
  return out;
}

/** Ramka punktów powiększona o `z` [m]. */
function ramkaPunktow(p, z = 0) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { x0: x0 - z, y0: y0 - z, x1: x1 + z, y1: y1 + z };
}
