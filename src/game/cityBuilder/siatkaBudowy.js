// City builder — SIATKA BUDOWY: przyciąganie końców dróg, środka ronda i punktów narzędzi do węzłów siatki świata
// (`stan.siatka` = { typ, x, y, kat, oczko } — kwadratowa, zakotwiczona w środku cytadeli) z blokadą kierunku drogi
// prostej na osiach siatki i przekątnych 45°. Pierwszeństwo: istniejący węzeł, droga, dopiero siatka. Czysty JS
// (przeglądarka i Node), bez three, DOM i Math.random.
import { SIATKA, PRZYCIAGANIE, odstepStandardowy } from './katalogBudowy.js';
import { najblizszyWezel, najblizszaKrawedz, naroznikPod } from './grafBudowy.js';
import { przeciecie } from '../cityPlan/geometria.js';

const r2 = (v) => Math.round(v * 100) / 100;

/** Siatka nowego miasta: kwadratowa, początek (x, y), osie wzdłuż boków cytadeli. */
export function nowaSiatka(x = 0, y = 0, oczko = SIATKA.oczko, kat = 0) {
  return { typ: 'kwadratowa', x, y, kat, oczko };
}

/** Punkt świata → współrzędne siatki (u, v) w oczkach. */
export function doSiatki(s, x, y) {
  const c = Math.cos(s.kat || 0), n = Math.sin(s.kat || 0), dx = x - s.x, dy = y - s.y;
  return [(dx * c + dy * n) / s.oczko, (-dx * n + dy * c) / s.oczko];
}

/** Współrzędne siatki (u, v) [oczka] → punkt świata. */
export function zSiatki(s, u, v) {
  const c = Math.cos(s.kat || 0), n = Math.sin(s.kat || 0);
  return [r2(s.x + (u * c - v * n) * s.oczko), r2(s.y + (u * n + v * c) * s.oczko)];
}

/** Najbliższy węzeł siatki punktu (x, y). */
export function wezelSiatki(s, x, y) {
  const [u, v] = doSiatki(s, x, y);
  return zSiatki(s, Math.round(u), Math.round(v));
}

/**
 * Blokada kierunku od `start` do `kursor`: kierunek bliżej niż `SIATKA.blokada`° osi siatki albo przekątnej 45° →
 * { d: [dx, dy] (jednostkowy, świat), krok [m] (oczko albo oczko·√2), skos: bool } albo null.
 */
export function blokadaKierunku(s, start, kursor, prog = SIATKA.blokada) {
  const [u0, v0] = doSiatki(s, start[0], start[1]), [u1, v1] = doSiatki(s, kursor[0], kursor[1]);
  const du = u1 - u0, dv = v1 - v0;
  if (Math.hypot(du, dv) < 0.3) return null;
  const kat = Math.atan2(dv, du), k = Math.round(kat / (Math.PI / 4));
  if (Math.abs(kat - (k * Math.PI) / 4) > (prog * Math.PI) / 180) return null;
  const a = (k * Math.PI) / 4 + (s.kat || 0);
  const skos = ((k % 2) + 2) % 2 === 1;
  return { d: [Math.cos(a), Math.sin(a)], krok: s.oczko * (skos ? Math.SQRT2 : 1), skos };
}

/**
 * PROWADNICE ODSTĘPU STANDARDOWEGO (`odstepStandardowy`): proste równoległe do prostych dróg przy punkcie (x, y)
 * w odstępie standardowym od ich osi, po stronie punktu — droga klasy `klasa` położona na prowadnicy zamyka kwartał
 * pełnymi rzędami komórek obu stron. Zwraca [{ odl (punkt → prowadnica), G (punkt prowadnicy naprzeciw początku drogi
 * wzorcowej), Q (rzut punktu), d (kierunek), A, B (odcinek prowadnicy ± `dl` m wokół rzutu), odstep [m], oczka,
 * krawedz }] po odległości, bez powtórzeń tej samej prostej.
 */
export function prowadniceOdstepu(stan, x, y, klasa, { zasieg = 60, dl = 300, oczko = stan.siatka?.oczko || SIATKA.oczko } = {}) {
  const out = [], byly = new Set();
  stan.krawedzie.forEach((k, id) => {
    if (k.zakret || k.pierscien || k.brama) return;
    const A = stan.wezly[k.a], B = stan.wezly[k.b];
    const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy);
    if (L < 40) return;
    const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    const S = odstepStandardowy(klasa, k.klasa, oczko);
    const t = (x - A.x) * ux + (y - A.y) * uy;
    if (t < -S || t > L + S) return;
    const sd = (x - A.x) * nx + (y - A.y) * ny, strona = sd >= 0 ? 1 : -1;
    const odl = Math.abs(sd - strona * S);
    if (odl > zasieg) return;
    const G = [A.x + strona * S * nx, A.y + strona * S * ny];
    const kat = ((Math.atan2(uy, ux) % Math.PI) + Math.PI) % Math.PI;
    const kl = `${Math.round(kat * 1000)}|${Math.round((-G[0] * Math.sin(kat) + G[1] * Math.cos(kat)) * 10)}`;
    if (byly.has(kl)) return;
    byly.add(kl);
    const Q = [G[0] + ux * (t), G[1] + uy * (t)];
    out.push({ odl, G, Q, d: [ux, uy], A: [Q[0] - ux * dl, Q[1] - uy * dl], B: [Q[0] + ux * dl, Q[1] + uy * dl], odstep: S, oczka: S / oczko, krawedz: id });
  });
  return out.sort((a, b) => a.odl - b.odl || a.krawedz - b.krawedz);
}

/**
 * CEL PUNKTU NARZĘDZIA (koniec drogi, środek ronda): istniejący węzeł w promieniu `wezel` (bez węzłów bram), droga
 * w promieniu `krawedz` albo w jej pasie (z blokadą — przecięcie zablokowanego promienia z tą drogą), PROWADNICA
 * odstępu standardowego (`prowadnice` — klasa kładzionej drogi; tylko pierwszy punkt, w `progProwadnicy` m: rzut na
 * prostą, z siatką — co oczko od początku drogi wzorcowej), a z siatką: przy blokadzie kierunku od `start` — całkowita
 * liczba kroków wzdłuż osi albo przekątnej, bez blokady — najbliższy węzeł siatki.
 * Zwraca { x, y, wezel?, krawedz?, siatka?, blokada? ('os' | 'skos'), oczka? (długość od startu w oczkach),
 * prowadnica? { odstep, oczka } }.
 */
export function celPunktu(stan, kursor, { start = null, siatka = null, wezel = PRZYCIAGANIE.wezel, krawedz = PRZYCIAGANIE.krawedz, prowadnice = null, progProwadnicy = 12 } = {}) {
  const [x, y] = kursor;
  const w = najblizszyWezel(stan, x, y, wezel, (n) => !n.brama);
  const dlug = (px, py) => (start && siatka ? Math.hypot(px - start[0], py - start[1]) / siatka.oczko : undefined);
  if (w) {
    const n = stan.wezly[w.id];
    // węzeł wewnątrz łuku zakrętu — koniec drogi dołączy się do narożnika
    const nr = naroznikPod(stan, n.x, n.y);
    const wLuku = nr && stan.krawedzie.every((k) => (k.a !== w.id && k.b !== w.id) || (k.zakret && k.zakret.join(',') === nr.klucz));
    if (wLuku) return { x: nr.x, y: nr.y, naroznik: true, oczka: dlug(nr.x, nr.y) };
    return { x: n.x, y: n.y, wezel: w.id, oczka: dlug(n.x, n.y) };
  }
  // narożnik zakrętu (łuk, jego pas i ziemia między łukiem a narożnikiem): koniec dołączy się do narożnika
  const nr = naroznikPod(stan, x, y);
  if (nr) return { x: nr.x, y: nr.y, naroznik: true, oczka: dlug(nr.x, nr.y) };
  const bl = start && siatka ? blokadaKierunku(siatka, start, kursor) : null;
  const k = najblizszaKrawedz(stan, x, y, krawedz, (kr) => !kr.brama, { wPasie: true });
  if (k) {
    if (bl) {
      // przecięcie zablokowanego promienia z drogą pod kursorem (kierunek zostaje dokładny)
      const kr = stan.krawedzie[k.id], A = stan.wezly[kr.a], B = stan.wezly[kr.b];
      const daleko = [start[0] + bl.d[0] * 1e5, start[1] + bl.d[1] * 1e5];
      const X = przeciecie(start[0], start[1], daleko[0], daleko[1], A.x, A.y, B.x, B.y, 1e-9);
      if (X && Math.hypot(X.x - x, X.y - y) <= krawedz * 1.5) return { x: r2(X.x), y: r2(X.y), krawedz: k.id, blokada: bl.skos ? 'skos' : 'os', oczka: dlug(X.x, X.y) };
    }
    return { x: r2(k.x), y: r2(k.y), krawedz: k.id, oczka: dlug(k.x, k.y) };
  }
  if (prowadnice && !start) {
    const pr = prowadniceOdstepu(stan, x, y, prowadnice, { zasieg: progProwadnicy })[0];
    if (pr) {
      let qx = pr.Q[0], qy = pr.Q[1];
      if (siatka) {
        const n = Math.round(((qx - pr.G[0]) * pr.d[0] + (qy - pr.G[1]) * pr.d[1]) / siatka.oczko);
        qx = pr.G[0] + pr.d[0] * n * siatka.oczko; qy = pr.G[1] + pr.d[1] * n * siatka.oczko;
      }
      return { x: r2(qx), y: r2(qy), siatka: !!siatka, prowadnica: { odstep: pr.odstep, oczka: pr.oczka } };
    }
  }
  if (!siatka) return { x: r2(x), y: r2(y) };
  if (bl) {
    const L = (x - start[0]) * bl.d[0] + (y - start[1]) * bl.d[1];
    const n = Math.max(1, Math.round(L / bl.krok));
    const px = start[0] + bl.d[0] * bl.krok * n, py = start[1] + bl.d[1] * bl.krok * n;
    // start w węźle siatki → koniec też (oś: n oczek, przekątna: n oczek w każdej osi)
    const P = wezelSiatki(siatka, px, py);
    const naSiatce = Math.hypot(P[0] - px, P[1] - py) < 0.05;
    return { x: naSiatce ? P[0] : r2(px), y: naSiatce ? P[1] : r2(py), siatka: true, blokada: bl.skos ? 'skos' : 'os', oczka: dlug(px, py) };
  }
  const P = wezelSiatki(siatka, x, y);
  return { x: P[0], y: P[1], siatka: true, oczka: dlug(P[0], P[1]) };
}
