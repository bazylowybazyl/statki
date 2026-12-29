// MIASTO WOJSKOWE TWARDE DLA OKRĘTÓW, POCISKÓW I AI (czyste, bez alokacji w pytaniu): kawałek pola ścian ringu, ta sama umowa co `dworce21.js`. Tarasy kwartałów, wieże i bramy liczą się
// z tych samych obrysów, z których powstaje obraz (`miastoKwartal.js`, `miastoBryly.js`). Do tego kopuła dworca, pylony przy alejach i grodź pod dokami. Domy na dachach są miękkie: okręt oprze się dopiero o taras.
// Miejsce w pytaniu: [luk od R01, bok od osi kanału, z]. W mieście x = luk − środek, h = −6000 − bok.
import { PEWNE_MIASTA, RODZAJ_MIASTA21 as R } from '../ringStocznia/bryly21/miasto21.js';
import { BASENY_X, GROBLA, NABRZEZE as NAB, S_WOJSKA, tabelaDokow, W_DOKU } from './doki.js';
import { jestMapaLadu } from './mapa.js';
import { BRYLY_MIASTA, ODCINEK, POL_PIRSU, PYLON_H, SPOD_PIRSU, wiezaMiasta } from './miastoBryly.js';
import { stopnieKwartalu } from './miastoKwartal.js';
import { miastoNaLadzie, szczytKwartalu } from './miastoStale.js';
import { OSIE, TOR_Z } from './miastoWojsko.js';
import { GRODZ_Y, miejscaStale } from './miastoDomy.js';
import { utworzLad } from './teren.js';
import { LICO } from './wymiary.js';
import { jestProba } from '../dzielnicaProbna/miejsce.js';

const { sqrt, max, min, floor, abs, ceil } = Math, KRATKA = 1500, POL = 70000, SZER = 150000, NAJWYZEJ = 5600;
/** Kadłuby w dokach jako pudła [pół długości, pół szerokości, spód, wierzch]. */
const PYLON = [48, 10, -20, PYLON_H], KADLUBY = { aquila: [837, 300, -150, 210], pancernik: [355, 150, -76, 135], niszczyciel: [162, 66, -30, 40], m03: [456, 54, -69, 128], 'statek-220': [110, 54, 0, 62] };

/** Kratka 100 m na domach próbnej dzielnicy (`dzielnicaProbna/miejsce.js`): dom leży we wszystkich oczkach, których dotyka jego koło. */
function kratkaDomow(D, poziom) {
  const bok = 100, pudla = []; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, wierzch = 0; for (let i = 0; i < D.length; i += 7) { const r = sqrt(D[i + 2] ** 2 + D[i + 3] ** 2), b = { x: D[i], y: D[i + 1], a: D[i + 2], b: D[i + 3], c: D[i + 4], s: D[i + 5], z0: poziom - 20, z1: poziom + D[i + 6], r }; pudla.push(b); x0 = min(x0, b.x - r); y0 = min(y0, b.y - r); x1 = max(x1, b.x + r); y1 = max(y1, b.y + r); wierzch = max(wierzch, b.z1); }
  const nx = ceil((x1 - x0) / bok) + 1, ny = ceil((y1 - y0) / bok) + 1, kosze = Array.from({ length: nx * ny }, () => []); pudla.forEach((b, n) => { for (let j = floor((b.y - b.r - y0) / bok); j <= floor((b.y + b.r - y0) / bok); j++) for (let i = floor((b.x - b.r - x0) / bok); i <= floor((b.x + b.r - x0) / bok); i++) kosze[j * nx + i].push(n); });
  const od = new Int32Array(nx * ny + 1); kosze.forEach((k, i) => { od[i + 1] = od[i] + k.length; }); return { x0, y0, nx, ny, bok, od, spis: Int32Array.from(kosze.flat()), pudla, wierzch };
}

/** Kawałek pola: `pas`, `zbierz(Q)`, `wPoblizu`. Zbiera się po `zMapaLadu()`, wcześniej milczy. */
export function utworzMiastoWojskowe({ orbita: o }) {
  let G = null; const obwod = o.obwod ?? 2 * Math.PI * o.r, W = new Float64Array(6);      // W: [x, y, h, naj², nx, ny] rachunku na wielokącie
  function zMapaLadu() { if (!G && jestMapaLadu()) G = zbuduj(utworzLad(o)); return !!G; }

  /** Odległość punktu W[0], W[1] od wielokąta P[od…od + n) (na przemian x, y): wynik ze znakiem w W[3], normalna na zewnątrz w W[4], W[5]. */
  function doWielokata(P, od, n) {
    const x = W[0], y = W[1]; let naj = Infinity, wew = false, nx = 0, ny = 0, ax = P[od + 2 * n - 2], ay = P[od + 2 * n - 1];
    for (let i = 0; i < n; i++) {
      const bx = P[od + 2 * i], by = P[od + 2 * i + 1], ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey; if (l2 > 1e-9) { const t = max(0, min(1, ((x - ax) * ex + (y - ay) * ey) / l2)), qx = x - ax - ex * t, qy = y - ay - ey * t, d2 = qx * qx + qy * qy; if (d2 < naj) { naj = d2; nx = qx; ny = qy; if (d2 < 1e-6) { nx = ey; ny = -ex; } } if ((ay > y) !== (by > y) && x < ex * (y - ay) / ey + ax) wew = !wew; } ax = bx; ay = by;
    }
    const d = sqrt(naj), l = sqrt(nx * nx + ny * ny) || 1, zn = wew ? -1 : 1; W[3] = d * zn; W[4] = nx / l * (naj < 1e-6 ? 1 : zn); W[5] = ny / l * (naj < 1e-6 ? 1 : zn);
  }
  /** Graniastosłup o wyniku poziomym w W[3…5] i pionowym `dz` nad dachem (albo pod spodem, `kz` = −1). Pisze do Q, gdy bliżej. */
  function wynik(Q, dz, kz, rodzaj) {
    const a = W[3]; let d, nx, ny, nz; if (a <= 0) { if (dz > a) { d = dz; nx = ny = 0; nz = kz; } else { d = a; nx = W[4]; ny = W[5]; nz = 0; } } else if (dz <= 0) { d = a; nx = W[4]; ny = W[5]; nz = 0; } else { d = sqrt(a * a + dz * dz); nx = W[4] * a / d; ny = W[5] * a / d; nz = kz * dz / d; }
    if (d < Q[3]) { Q[3] = d; Q[4] = nx; Q[5] = -nz; Q[6] = ny; Q[7] = rodzaj; }      // bok rośnie w dół miasta
  }
  function zbuduj(lad) {
    const M = miastoNaLadzie(lad, S_WOJSKA), pkt = [], kw = [], bryly = [], pudla = [], S = new Map();
    for (const k of M.kwartaly) { const st = k.proba ? [{ p: k.p, h1: M.poziomDzielnicy - k.baza }] : k.stopnie ?? (k.stopnie = stopnieKwartalu(k)), od = pkt.length / 2; let R2 = 0; for (const p of k.p) R2 = max(R2, (p[0] - k.c[0]) ** 2 + (p[1] - k.c[1]) ** 2); kw.push({ x: k.c[0], y: k.c[1], R: sqrt(R2), z: k.baza + szczytKwartalu(st), st: st.map((s) => { const q = { od: pkt.length, n: s.p.length, h: k.baza + s.h1 }; for (const v of s.p) pkt.push(v[0], v[1]); return q; }), od }); }
    M.wieze.forEach((w, i) => { const h0 = w.kwartal < 0 ? w.g : w.g + szczytKwartalu(M.kwartaly[w.kwartal].stopnie) - 3, c = Math.cos(w.kat), s = Math.sin(w.kat); let Rm = 0; const cz = wiezaMiasta(w.rodzaj, w.h, w.r, 1, i + 1).bryly.map(({ H, O }) => { const n = O[0].length, P = new Float64Array(2 * n * H.length); O.forEach((q, j) => q.forEach((v, m) => { const x = v[0] * c - v[1] * s, y = v[0] * s + v[1] * c; Rm = max(Rm, sqrt(x * x + y * y)); P[2 * (j * n + m)] = x; P[2 * (j * n + m) + 1] = y; })); return { H: Float64Array.from(H, (v) => v + h0), n, P }; }); bryly.push({ x: w.x, y: w.z, R: Rm, z: h0 + w.h * 1.02, cz }); });
    // Kopuła dworca na placu i osiem zejść pod daszkami.
    bryly.push({ x: 0, y: TOR_Z, R: 330, z: M.hPlacu + 175, cz: BRYLY_MIASTA.dworzec(1).bryly.map(({ H, O }) => ({ H: Float64Array.from(H, (v) => v + M.hPlacu), n: O[0].length, P: Float64Array.from(O.flat(2)) })) }); for (let i = 0; i < 16; i += 2) { const a = i * Math.PI / 8 + Math.PI / 16; pudla.push({ x: Math.cos(a) * 1170, y: TOR_Z + Math.sin(a) * 1170, a: 82, b: 58, c: Math.cos(a), s: Math.sin(a), z0: M.hPlacu - 40, z1: M.hPlacu + 46 }); }
    for (const p of M.pirsy) { const h = p.gora ? NAB.gora : NAB.dol, dl = floor(p.dl / ODCINEK) * ODCINEK; pudla.push({ x: p.x, y: p.z + p.ku * 95, a: POL_PIRSU[p.rodzaj] + 14, b: dl / 2 + 95, c: 1, s: 0, z0: h + SPOD_PIRSU - 8, z1: h }); }
    // Statki przy pirsach: te same miejsca co w obrazie, wyłowione po nazwie modelu.
    const nr = { get: (n) => { if (!S.has(n)) S.set(n, S.size % 256); return S.get(n); } }, st = miejscaStale(M, nr), z = [...S.keys()]; for (const L of [st.duze, st.stale]) for (let i = 0; i < L.length; i += 4) { if (L[i + 2] < -1e5) continue; const co = z[L[i + 3] >> 10 & 255], K = co === 'pylon' ? PYLON : KADLUBY[co]; if (!K) continue; const a = (L[i + 3] & 1023) / 1024 * 2 * Math.PI; pudla.push({ x: L[i], y: L[i + 1], a: K[0], b: K[1], c: Math.cos(a), s: Math.sin(a), z0: L[i + 2] + K[2], z1: L[i + 2] + K[3] }); }
    // Próbna dzielnica: domy city buildera jako pudła z ich rzutów.
    const D = jestProba()?.domy, domy = D ? kratkaDomow(D, M.poziomDzielnicy) : null;
    // Kratka: w każdej komórce to, do czego z niej jest bliżej niż zasięg pewnych odpowiedzi.
    const nx = ceil(2 * POL / KRATKA), ny = ceil((SZER + 4000) / KRATKA), kosze = Array.from({ length: nx * ny }, () => []), wpisz = (x, y, r, kod) => { const q = r + PEWNE_MIASTA + 20; for (let i = max(0, floor((x - q + POL) / KRATKA)); i <= min(nx - 1, floor((x + q + POL) / KRATKA)); i++) for (let j = max(0, floor((y - q + SZER + 2000) / KRATKA)); j <= min(ny - 1, floor((y + q + SZER + 2000) / KRATKA)); j++) kosze[j * nx + i].push(kod); };
    kw.forEach((k, i) => wpisz(k.x, k.y, k.R, i)); bryly.forEach((b, i) => wpisz(b.x, b.y, b.R, 1e5 + i)); pudla.forEach((b, i) => wpisz(b.x, b.y, sqrt(b.a * b.a + b.b * b.b), 2e5 + i)); const od = new Int32Array(nx * ny + 1); kosze.forEach((k, i) => { od[i + 1] = od[i] + k.length; });
    let nm = 2; for (const b of bryly) for (const c of b.cz) nm = max(nm, c.n); return { domy, M, kw, bryly, pudla, pkt: Float64Array.from(pkt), od, spis: Int32Array.from(kosze.flat()), nx, ny, DOK: tabelaDokow(lad.jednostka), JED: lad.jednostka, tmp: new Float64Array(2 * nm) };
  }

  const przelicz = (luk) => { const x = luk - S_WOJSKA; return x - Math.round(x / obwod) * obwod; };
  const miasto = {
    pas: Object.freeze({ bokOd: LICO - NAJWYZEJ, bokDo: LICO + 4400, zOd: -SZER - 1900, zDo: -4330 }), zMapaLadu, /** Pole od nowa, gdy domy próbnej dzielnicy są gotowe. */ zProba() { if (G) G = zbuduj(utworzLad(o)); return !!G; }, get stan() { return G; },
    zbierz(Q) {
      const h = LICO - Q[1], y = Q[2]; if (G !== null && y < GRODZ_Y + 900) grodz(Q, y, h); if (G === null || h > NAJWYZEJ + PEWNE_MIASTA || h < -260 - PEWNE_MIASTA || y > -4330 + PEWNE_MIASTA || y < -SZER - 1900 - PEWNE_MIASTA) return; const x = przelicz(Q[0]); if (x > POL || x < -POL) return;
      const i = floor((x + POL) / KRATKA), j = floor((y + SZER + 2000) / KRATKA); nabrzeza(Q, x, y, h); if (G.domy !== null) dzielnica(Q, G.domy, x, y, h); if (i < 0 || j < 0 || i >= G.nx || j >= G.ny) return;
      for (let n = G.od[j * G.nx + i], e = G.od[j * G.nx + i + 1]; n < e; n++) { const k = G.spis[n]; if (k < 1e5) kwartal(Q, G.kw[k], x, y, h); else if (k < 2e5) wieza(Q, G.bryly[k - 1e5], x, y, h); else pudlo(Q, G.pudla[k - 2e5], x, y, h); }
    },
    wPoblizu(luk, bok, z) { const h = LICO - bok; if (G === null || h > NAJWYZEJ + PEWNE_MIASTA || h < -260 - PEWNE_MIASTA || z > -4330 + PEWNE_MIASTA || z < -SZER - 1900 - PEWNE_MIASTA) return G !== null && z < GRODZ_Y + 900 && z > GRODZ_Y - 900 && h > -4900 && h < 600 && abs(przelicz(luk) + 1600) < 74000; const x = przelicz(luk); return x < POL && x > -POL; }
  };
  /** Grodź pod dolnymi dokami: pas od lądu po krawędź półek i maszynowni, między żebrami pełny. */
  function grodz(Q, y, h) { const x = przelicz(Q[0]) + 1600, dz = max(-4386 - h, h - 114), dx = abs(x) - 73800, dy = max(GRODZ_Y - 260 - y, y - GRODZ_Y - 300); if (dz >= Q[3] || dx >= Q[3] || dy >= Q[3]) return; if (dx > dy) { W[3] = dx; W[4] = x > 0 ? 1 : -1; W[5] = 0; } else { W[3] = dy; W[4] = 0; W[5] = y < GRODZ_Y ? -1 : 1; } wynik(Q, dz, h > -2000 ? 1 : -1, R.czolo); }
  function kwartal(Q, k, x, y, h) {
    const dx = x - k.x, dy = y - k.y, naj = Q[3], w = k.R + max(0, naj); if (h - k.z >= naj || dx * dx + dy * dy > w * w) return;
    for (let s = k.st.length - 1; s >= 0; s--) { const q = k.st[s], dz = h - q.h; if (dz >= Q[3]) continue; W[0] = x; W[1] = y; doWielokata(G.pkt, q.od, q.n); if (W[3] < Q[3]) wynik(Q, dz, 1, R.dom); if (dz > 0 && W[3] <= 0) return; }
  }
  function wieza(Q, b, x, y, h) {
    const dx = x - b.x, dy = y - b.y, w = b.R + max(0, Q[3]); if (h - b.z >= Q[3] || dx * dx + dy * dy > w * w) return; W[0] = dx; W[1] = dy;
    for (let c = 0; c < b.cz.length; c++) {
      const { H, n, P } = b.cz[c], nh = H.length, dol = H[0] - h, gora = h - H[nh - 1], dz = max(dol, gora); if (dz >= Q[3]) continue; let i = 0; while (i < nh - 2 && h > H[i + 1]) i++; const t = max(0, min(1, (h - H[i]) / (H[i + 1] - H[i]))), a = 2 * n * i, T = G.tmp; for (let m = 0; m < 2 * n; m++) T[m] = P[a + m] + (P[a + 2 * n + m] - P[a + m]) * t;
      doWielokata(T, 0, n); if (W[3] < Q[3]) wynik(Q, dz, dol > gora ? -1 : 1, R.wieza);
    }
  }
  function pudlo(Q, b, x, y, h) {
    const dz = max(b.z0 - h, h - b.z1); if (dz >= Q[3]) return; const dx = x - b.x, dy = y - b.y, u = dx * b.c + dy * b.s, v = dy * b.c - dx * b.s, p = abs(u) - b.a, q = abs(v) - b.b, P = p > 0 ? p : 0, V = q > 0 ? q : 0; let nu, nv, d; if (P > 0 || V > 0) { d = sqrt(P * P + V * V); nu = P / d; nv = V / d; } else if (p > q) { d = p; nu = 1; nv = 0; } else { d = q; nu = 0; nv = 1; } if (d >= Q[3]) return; if (u < 0) nu = -nu; if (v < 0) nv = -nv;
    W[3] = d; W[4] = nu * b.c - nv * b.s; W[5] = nu * b.s + nv * b.c; wynik(Q, dz, b.z0 - h > h - b.z1 ? -1 : 1, R.czolo);
  }
  /** Domy próbnej dzielnicy: pierścienie kratki od punktu na zewnątrz, aż następny leży dalej niż najbliższa znana ściana. */
  function dzielnica(Q, D, x, y, h) {
    if (h - D.wierzch >= Q[3] || x < D.x0 - Q[3] || y < D.y0 - Q[3] || x > D.x0 + D.nx * D.bok + Q[3] || y > D.y0 + D.ny * D.bok + Q[3]) return; const i = floor((x - D.x0) / D.bok), j = floor((y - D.y0) / D.bok);
    for (let r = 0; r < 12 && (r - 1) * D.bok < Q[3]; r++) for (let b = max(0, j - r), be = min(D.ny - 1, j + r); b <= be; b++) { const brzeg = b === j - r || b === j + r, krok = brzeg || r === 0 ? 1 : 2 * r; for (let a = i - r; a <= i + r; a += krok) if (a >= 0 && a < D.nx) for (let n = D.od[b * D.nx + a], e = D.od[b * D.nx + a + 1]; n < e; n++) pudlo(Q, D.pudla[D.spis[n]], x, y, h); }
  }
  /** Mur nabrzeża od strony basenu i boki grobli pod aleją. */
  function nabrzeza(Q, x, y, h) {
    const gora = y > -75000, n = gora ? NAB.gora : NAB.dol, dz = h - n; if (dz >= Q[3] || abs(x) > BASENY_X + PEWNE_MIASTA) return; const D = G.DOK, u = ((S_WOJSKA + x) / G.JED - D.i0) / D.krok, i = max(0, min(D.n - 2, floor(u))), t = u - i, k = W_DOKU * i + (gora ? 1 : 0), L = D.t[k] + (D.t[k + W_DOKU] - D.t[k]) * t, od = gora ? L - (y + SZER) : y + SZER - L;      // dodatnie za murem, na lądzie
    if (od > PEWNE_MIASTA || od < -20000) return; const zn = gora ? 1 : -1; W[3] = -od; W[4] = 0; W[5] = zn; const g = abs(x - OSIE.aleja(gora ? -10000 : -140000)) - GROBLA; if (g < -od) { W[3] = g; W[4] = x > OSIE.aleja(gora ? -10000 : -140000) ? 1 : -1; W[5] = 0; } if (abs(x) > BASENY_X) { W[3] = -abs(x) + BASENY_X; W[4] = x > 0 ? -1 : 1; W[5] = 0; if (W[3] > 0) return; }
    if (W[3] < Q[3]) wynik(Q, dz, 1, R.czolo);
  }
  zMapaLadu(); return miasto;
}
