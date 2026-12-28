// City builder — TRASA POŁĄCZEŃ W TERENIE: z punktów gracza robi słupy z przewodami albo rurę na podporach. Czysty JS, bez three, DOM i Math.random.
//
// Co jest połączeniem, co je łączy i ile kosztuje, mówi `polaczeniaBudowy.js` (`stan.polaczenia`: { id, rodzaj: 'linia' | 'rury', p }). Tu jest sam
// kształt: pochodna stanu i terenu, zapis go nie zna, a przebudowa miasta układa trasę od nowa.
//  - LINIA: słupy co 60–120 m, w załamaniach i na końcach, nigdy w wodzie ani na ulicy; rzekę i ulicę przeskakuje jedno przęsło. Pod strefą i
//    budowlą idzie kabel w ziemi.
//  - RURY: na podporach nad gruntem i wodą, a pod ulicą, strefą i budowlą w ziemi.
import { polSzerokosci } from './katalogBudowy.js';
import { rodzajKrawedzi } from './poziomyDrog.js';
import { budowlaPod } from './budowleBudowy.js';
import { ramkaKsztaltu, wKsztalcie } from '../cityPlan/ksztalty.js';

const z = Object.freeze, sq = Math.sqrt;
export const TRASA_3D = z({
  /** Połowa pasa bez drzew [m]. */
  pas: z({ linia: 9, rury: 5 }),
  /** Słupy: odstęp zwykły (od, najchętniej, do), najdłuższe przęsło nad wodą albo ulicą, wysokość (zwykła, najwyższa), najmniejszy prześwit [m]. */
  slup: z({ od: 60, chetnie: 90, do: 120, nad: 760, wys: 24, wysMaks: 72, przeswit: 7, nadDroga: 9, nadWoda: 15, odWody: 5, odDrogi: 5 }),
  /** Zwis przewodu [m]: `k` × długość², najwyżej `naMetr` × długość i `maks`: nad szeroką rzeką (największe mają ok. 500 m) lina jest napięta mocniej. */
  zwis: z({ k: 0.0003, naMetr: 0.055, maks: 36 }),
  /** Rura: oś nad ziemią i nad lustrem wody, odstęp podpór, głębokość pod ulicą, długość zejścia, promień [m], najstromiej. */
  rura: z({ nad: 1.35, nadWoda: 3.6, podpora: 12, pod: 1.6, zejscie: 7, r: 0.6, stok: 0.45 }),
  /** Dwa podziemne kawałki bliżej niż tyle [m] to jeden. */
  scalPod: 34
});

// ------------------------------------------------------------------------------------------------ łamana

/** Połączenie `g` (z `geometriaTrasy`, trasa `p`) jako jedna nitka [[x, y, z]] do widoku sieci: po przewodach albo rurze, a nad kawałkiem w ziemi po gruncie. */
export function nitkaTrasy(g, p, wys) {
  const c = dlugosciTrasy(p), out = [];
  if (g.rodzaj === 'linia') for (const { a, b } of g.przesla) { const A = g.slupy[a], B = g.slupy[b]; for (let i = 0; i <= 8; i++) { const t = i / 8; out.push([A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t, przewodW(A.z + A.h - 2, B.z + B.h - 2, B.s - A.s, t), A.s + (B.s - A.s) * t]); } }
  else for (const r of g.rury) for (const q of r) out.push([q[0], q[1], q[2] + 1, q[3]]);
  for (const o of g.odcinki) if (o.pod) for (let s = o.od; ; s += 12) { const e = Math.min(s, o.do), [x, y] = punktTrasy(p, c, e); out.push([x, y, wys(x, y) + 1.2, e]); if (s >= o.do) break; }
  return out.sort((a, b) => a[3] - b[3]);
}

/** Długości łamanej od początku. */
export function dlugosciTrasy(p) { const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + sq((p[i][0] - p[i - 1][0]) ** 2 + (p[i][1] - p[i - 1][1]) ** 2)); return c; }
/** Punkt łamanej w `s` metrach: [x, y, kierunek x, kierunek y]. */
export function punktTrasy(p, c, s) {
  let i = 1; while (i < p.length - 1 && c[i] < s) i++;
  const d = c[i] - c[i - 1] || 1, t = Math.max(0, Math.min(1, (s - c[i - 1]) / d)), ux = (p[i][0] - p[i - 1][0]) / d, uy = (p[i][1] - p[i - 1][1]) / d;
  return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t, ux, uy];
}
function rzutNaDroge(stan, k, x, y) {
  const A = stan.wezly[k.a], B = stan.wezly[k.b], dx = B.x - A.x, dy = B.y - A.y, l2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((x - A.x) * dx + (y - A.y) * dy) / l2));
  const qx = A.x + dx * t, qy = A.y + dy * t;
  return { t, qx, qy, d: sq((x - qx) ** 2 + (y - qy) ** 2) };
}

// ------------------------------------------------------------------------------------------------ trasa w terenie

/** Co stoi na trasie: funkcja (x, y) → '' | 'droga' | 'strefa' | 'budowla' | 'cytadela'. `strefy` — strefy z kształtem. */
export function zajetoscTrasy(stan, strefy = []) {
  const S = strefy.filter((s) => s.ksztalt).map((s) => ({ k: s.ksztalt, r: ramkaKsztaltu(s.ksztalt) }));
  const D = stan.krawedzie.filter((k) => rodzajKrawedzi(stan.wezly, k) === 0), c = stan.cytadela, h = c ? (c.bok || 280) / 2 : 0;
  return (x, y) => {
    if (c && Math.abs(x - c.x) < h && Math.abs(y - c.y) < h) return 'cytadela';
    if (budowlaPod(stan, x, y, -0.5)) return 'budowla';
    for (const k of D) if (rzutNaDroge(stan, k, x, y).d < polSzerokosci(k.klasa) + 0.5) return 'droga';
    for (const s of S) if (x > s.r.x0 && x < s.r.x1 && y > s.r.y0 && y < s.r.y1 && wKsztalcie(s.k, x, y)) return 'strefa';
    return '';
  };
}
const zwisPrzesla = (l) => Math.min(TRASA_3D.zwis.k * l * l, TRASA_3D.zwis.naMetr * l, TRASA_3D.zwis.maks);
/** Wysokość przewodu w `t` 0…1 przęsła od `za` do `zb` o długości `l` (parabola: bliska linii łańcuchowej, a karta liczy ją jednym wzorem). */
export const przewodW = (za, zb, l, t) => za + (zb - za) * t - 4 * zwisPrzesla(l) * t * (1 - t);

/** Kawałki trasy { od, do, pod }: rura schodzi pod ulicę, strefę i budowlę, przewód tylko pod strefę i budowlę (nad ulicą wisi). */
function odcinkiTrasy(l, c, zajete) {
  const L = c.at(-1), n = Math.max(1, Math.ceil(L / 2)), O = [], podW = (s) => { const q = punktTrasy(l.p, c, s), co = zajete(q[0], q[1]); return co !== '' && (l.rodzaj === 'rury' || co !== 'droga'); };
  let s0 = 0;
  for (let i = 0; i <= n; i++) {
    const s = (L * i) / n, pod = podW(s);
    if (O.length && O.at(-1).pod === pod) O.at(-1).do = s;
    else if (!O.length) O.push({ od: 0, do: s, pod });
    else {
      // granica co do centymetrów, po stronie wolnej: słup i zejście rury stoją przed przeszkodą, nie w niej
      let a = s0, b = s; for (let k = 0; k < 8; k++) { const m = (a + b) / 2; if (podW(m) === pod) b = m; else a = m; }
      const g = pod ? a : b; O.at(-1).do = g; O.push({ od: g, do: s, pod });
    }
    s0 = s;
  }
  // krótki wyskok na powierzchnię między dwoma zejściami nie ma sensu
  for (let i = 1; i < O.length - 1; i++) if (!O[i].pod && O[i].do - O[i].od < TRASA_3D.scalPod) { O[i - 1].do = O[i + 1].do; O.splice(i, 2); i--; }
  return O.filter((o) => o.do - o.od > 1e-6);
}
/**
 * Słupy odcinka [od, do]: końce i załamania trasy są stałe, między nimi programowanie dynamiczne po miejscach co 5 m: odstępy blisko `chetnie`,
 * nic w wodzie ani na ulicy, a przeszkodę przeskakuje jedno długie przęsło. Zwraca listę `s` albo null (za szeroka przeszkoda).
 */
function miejscaSlupow(stale, wolno) {
  const P = TRASA_3D.slup, out = [stale[0]];
  for (let i = 1; i < stale.length; i++) {
    const a = stale[i - 1], b = stale[i], n = Math.max(1, Math.round((b - a) / 5)), krok = (b - a) / n, K = new Float64Array(n + 1).fill(Infinity), skad = new Int32Array(n + 1), dobre = new Uint8Array(n + 1);
    for (let k = 0; k <= n; k++) dobre[k] = k === 0 || k === n || wolno(a + krok * k) ? 1 : 0;
    K[0] = 0;
    for (let k = 1; k <= n; k++) {
      if (!dobre[k]) continue;
      let zle = false;
      for (let j = k - 1; j >= 0; j--) {
        const l = (k - j) * krok; if (l > P.nad) break;
        if (!dobre[j]) { zle = true; continue; }
        if (l > P.do + 1 && !zle) break;                                                                        // długie przęsło tylko nad przeszkodą
        const o = (l - P.chetnie) / 30, w = K[j] + o * o + (l < P.od ? ((P.od - l) / 12) ** 2 * 0.4 : 0) + (l > P.do ? 1 + (l - P.do) / 60 : 0);
        if (w < K[k]) { K[k] = w; skad[k] = j; }
      }
    }
    if (K[n] === Infinity) return null;
    const t = []; for (let k = n; k > 0; k = skad[k]) t.push(a + krok * k);
    out.push(...t.reverse());
  }
  return out;
}
/**
 * GEOMETRIA LINII w terenie. `wys(x, y)` — grunt miasta (na wodzie lustro), `woda(x, y)` — metry do brzegu (ujemne w wodzie, bez wody Infinity),
 * `zajete` — `zajetoscTrasy`. Zwraca { L, odcinki, slupy: [{ x, y, z, h, kat, s, nr }], przesla: [{ a, b }] (numery słupów), rury: [[[x, y, z, s], …]],
 * podpory: [{ x, y, z0, z1, kat, s, woda }], blad }. `l.styk` — [początek, koniec]: czy tam jest inna rura; bez niej koniec rury schodzi w ziemię.
 */
export function geometriaTrasy(l, { wys, woda = () => Infinity, zajete = () => '' }) {
  const c = dlugosciTrasy(l.p), L = c.at(-1), odcinki = odcinkiTrasy(l, c, zajete), G = { id: l.id, rodzaj: l.rodzaj, L, odcinki, slupy: [], przesla: [], rury: [], podpory: [], blad: null };
  if (odcinki.some((o) => o.pod && [0.25, 0.5, 0.75].some((t) => { const q = punktTrasy(l.p, c, o.od + (o.do - o.od) * t); return zajete(q[0], q[1]) === 'cytadela'; }))) { G.blad = 'pod cytadelą nie przejdzie, poprowadź trasę dookoła'; return G; }
  if (l.rodzaj === 'linia') slupyLinii(l, c, G, wys, woda, zajete); else ruraLinii(l, c, G, wys, woda);
  return G;
}
function slupyLinii(l, c, G, wys, woda, zajete) {
  const P = TRASA_3D.slup;
  for (const o of G.odcinki) {
    if (o.pod) continue;
    const zal = c.filter((s, i) => i > 0 && i < c.length - 1 && s > o.od + 8 && s < o.do - 8), stale = [o.od, ...zal, o.do];
    for (const s of stale) { const q = punktTrasy(l.p, c, s); if (woda(q[0], q[1]) < 0) { G.blad = 'słup nie stanie w wodzie, przesuń ten punkt na brzeg'; return; } }
    const wolno = (s) => { const q = punktTrasy(l.p, c, s); if (woda(q[0], q[1]) < P.odWody) return false; for (const b of [-P.odDrogi, 0, P.odDrogi]) if (zajete(q[0] - q[3] * b, q[1] + q[2] * b) === 'droga') return false; return true; };
    const m = o.do - o.od < 2 ? [o.od] : miejscaSlupow(stale, wolno);
    if (!m) { G.blad = `za szeroko: przewód sięga najwyżej ${P.nad} m, poszukaj węższego miejsca`; return; }
    const n0 = G.slupy.length;
    for (const s of m) {
      const q = punktTrasy(l.p, c, s), a = punktTrasy(l.p, c, Math.max(0, s - 1)), b = punktTrasy(l.p, c, Math.min(G.L, s + 1));
      G.slupy.push({ x: q[0], y: q[1], z: wys(q[0], q[1]), h: P.wys, kat: Math.atan2(a[3] + b[3], a[2] + b[2]), s, nr: G.slupy.length });
    }
    const przesla = []; for (let i = n0 + 1; i < G.slupy.length; i++) przesla.push({ a: i - 1, b: i });
    // za niski przewód podnosi oba słupy przęsła; dwa przejścia, bo wyższy słup pomaga też sąsiadowi
    for (let k = 0; k < 2; k++) for (const w of przesla) {
      const A = G.slupy[w.a], B = G.slupy[w.b], d = B.s - A.s, ile = Math.ceil(d / 6); let brak = 0;
      for (let i = 1; i < ile; i++) { const t = i / ile, x = A.x + (B.x - A.x) * t, y = A.y + (B.y - A.y) * t; brak = Math.max(brak, wys(x, y) + (woda(x, y) < 0 ? P.nadWoda : zajete(x, y) === 'droga' ? P.nadDroga : P.przeswit) - przewodW(A.z + A.h - 2, B.z + B.h - 2, d, t)); }
      if (brak > 0) { A.h = Math.min(P.wysMaks, A.h + Math.ceil(brak)); B.h = Math.min(P.wysMaks, B.h + Math.ceil(brak)); }
    }
    G.przesla.push(...przesla);
  }
}
function ruraLinii(l, c, G, wys, woda) {
  const R = TRASA_3D.rura, styk = l.styk || [false, false];
  G.odcinki.forEach((o, nr) => {
    if (o.pod) return;
    const n = Math.max(2, Math.ceil((o.do - o.od) / 4)), krok = (o.do - o.od) / n, P = [], zPrzed = nr > 0 || !styk[0], zPo = nr < G.odcinki.length - 1 || !styk[1];      // przy ulicy i źródle też wchodzi w ziemię
    for (let i = 0; i <= n; i++) { const s = o.od + krok * i, q = punktTrasy(l.p, c, s), w = woda(q[0], q[1]) < 3, g = wys(q[0], q[1]); P.push({ x: q[0], y: q[1], s, g, w, z: g + (w ? R.nadWoda : R.nad), kat: Math.atan2(q[3], q[2]) }); }
    // górna obwiednia o ograniczonym stoku: rura nie wchodzi w ziemię, a dołki przechodzi na wyższych podporach
    for (let i = 1; i <= n; i++) P[i].z = Math.max(P[i].z, P[i - 1].z - R.stok * krok);
    for (let i = n - 1; i >= 0; i--) P[i].z = Math.max(P[i].z, P[i + 1].z - R.stok * krok);
    const zz = P.map((p) => p.z); for (let i = 1; i < n; i++) P[i].z = Math.max(P[i].g + R.nad * 0.75, (zz[i - 1] + 2 * zz[i] + zz[i + 1]) / 4);
    // zejście pod ziemię tuż przed ulicą albo strefą
    const zejdz = (p, d) => { if (d < R.zejscie) { const t = 1 - d / R.zejscie, w = t * t * (3 - 2 * t); p.z += (p.g - R.pod - p.z) * w; } };
    const rura = [];
    for (let i = 0; i <= n; i++) rura.push(P[i]);
    if (zPrzed) { const dod = []; for (let d = 0; d <= R.zejscie; d += 1) { const s = o.od + d; if (s < o.do) dod.push(punktRury(P, krok, o.od, s)); } rura.splice(0, rura.findIndex((p) => p.s > o.od + R.zejscie) >>> 0 || rura.length, ...dod); for (const p of rura) zejdz(p, p.s - o.od); }
    if (zPo) { const dod = []; for (let d = R.zejscie; d >= 0; d -= 1) { const s = o.do - d; if (s > o.od) dod.push(punktRury(P, krok, o.od, s)); } let i = rura.findIndex((p) => p.s >= o.do - R.zejscie); if (i < 0) i = rura.length; rura.splice(i, rura.length, ...dod); for (const p of rura) zejdz(p, o.do - p.s); }
    G.rury.push(rura.map((p) => [p.x, p.y, p.z, p.s]));
    const od = o.od + (zPrzed ? R.zejscie : 1.5), po = o.do - (zPo ? R.zejscie : 1.5), ile = Math.max(1, Math.round((po - od) / R.podpora));
    if (po > od) for (let i = 0; i <= ile; i++) { const p = punktRury(P, krok, o.od, od + ((po - od) * i) / ile); G.podpory.push({ x: p.x, y: p.y, z0: p.g - (p.w ? 6 : 0.4), z1: p.z, kat: p.kat, s: p.s, woda: !!p.w }); }
  });
}
function punktRury(P, krok, od, s) {
  const u = Math.max(0, Math.min(P.length - 1, (s - od) / krok)), i = Math.min(P.length - 2, Math.floor(u)), t = u - i, a = P[i], b = P[i + 1], m = (k) => a[k] + (b[k] - a[k]) * t;
  return { x: m('x'), y: m('y'), z: m('z'), g: m('g'), w: a.w || b.w, s, kat: a.kat };
}

/** Pas bez drzew wzdłuż linii: bryły dla pola zabudowy (`brylyZabudowy`), które usuwają tylko rośliny (`most`), a ziemi nie ruszają. */
export function brylyPolaczen(stan) {
  const out = [];
  for (const l of stan.polaczenia || []) for (let i = 1; i < l.p.length; i++) {
    const [ax, ay] = l.p[i - 1], [bx, by] = l.p[i], r = TRASA_3D.pas[l.rodzaj] || 5, dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9;
    out.push({ klucz: `pl${l.rodzaj}${ax},${ay},${bx},${by}`, most: true, x0: Math.min(ax, bx) - r, y0: Math.min(ay, by) - r, x1: Math.max(ax, bx) + r, y1: Math.max(ay, by) + r, wys: null,
      odl(x, y) { const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)), qx = ax + dx * t - x, qy = ay + dy * t - y; return sq(qx * qx + qy * qy) - r; } });
  }
  // przy końcach szerzej: obok ostatniego słupa stoi mała stacja (`modeleSieci.js`)
  for (const l of stan.polaczenia || []) for (const [x0, y0] of [l.p[0], l.p[l.p.length - 1]]) out.push({ klucz: `pk${l.rodzaj}${x0},${y0}`, most: true, x0: x0 - 13, y0: y0 - 13, x1: x0 + 13, y1: y0 + 13, wys: null, odl: (x, y) => sq((x - x0) ** 2 + (y - y0) ** 2) - 13 });
  return out;
}
