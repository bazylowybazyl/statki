// PROSTY PRZEKRÓJ RINGU DO MIARY KADRU: ile metrów ma punkt do najbliższej ściany i czy między dwoma punktami nic nie stoi.
//
// Skąd liczby. Kadłub i kanał: `korpusOrbity21` (ten sam profil, z którego powstaje siatka ringu). Taras i zawinięte miasto: `przekrojMiasta21`.
// Nad dużą Ziemią miasto to płaskie wyspy, a kadłub między nimi jest węższy: głębokość płyty i szerokość kadłuba podaje `wyspy21.js`.
// Bramy G: `WLOT_21` i łuk portalu. Hala C: bryły z planu stoczni. Palma Nova: `bryly.bin`, raster gruntu i mury Zapadliska. Reszta (stocznia R01, tunel pod dzielnicą
// R01, pochylnie i elektrownie, dworce) to pudła z przekrojów modeli GLB, zaokrąglone na niekorzyść oka. Zabudowę miasta zastępuje
// warstwa stałej wysokości: najwyższe wieże dla oka, zwykłe domy dla linii wzroku.
// To przyrząd do pomiaru, nie kod gry: ma być niezależny od `przeswitOka`, żeby mógł go sprawdzić.
import { PLAN_TN, glebiaPlyty21, glebiaWyspy21, przekrojMiasta21, zgiecie21 } from '../../src/game/ringStocznia/dzielnice21.js';
import { szerokoscTarasu } from '../../src/game/ringStocznia/wyspy21.js';
import { WLOT_21, poleBramy21 } from '../../src/game/ringStocznia/bramy21.js';
import { CO_LEWA, MODULY_LEWA, lewaOrbity21 } from '../../src/game/ringStocznia/lewa21.js';
import { brzegOrbity21 } from '../../src/game/ringStocznia/brzeg21.js';
import { BRZEG_PROFILU } from '../../src/game/ringStocznia/orbita21.js';
import { KLIN_KULI, RODZAJE_WIEZ, wiezeOrbity21 } from '../../src/game/ringStocznia/wieze21.js';
import { WYMIARY_DWORCA as W } from '../../src/game/dworzec21/miejsca21.js';
import { DOK_R01 } from '../../src/okrety-szkielet/dok/stanowiska.js';

/** Dalej niż tyle metrów odstęp się nie liczy: wynik jest przycięty. */
export const DALEKO = 2500;
const KOMORKA = 2000;
/** Wysokość warstwy zabudowy nad tarasem [m]: `oko` — z najwyższymi wieżami (569–782 m), `wzrok` — zwykłe domy. */
const ZABUDOWA = Object.freeze({ oko: 680, wzrok: 130 });
/** Dok od strony kosmosu [bok od, bok do, wierzch] (`Pochylnia` w orbita-21.glb). Resztę lewej strony podaje układ (`lewa21.js`) obrysami modułów. */
const DOK = Object.freeze([[1500, 2450, 799], [2450, 4450, -468], [4450, 5000, 773], [5000, 6000, 283], [6000, 8230, 500]]);
/** Przelot bramy G: strop łuku [m] w środku i przy ścianach (`Portal`, `Przelot`); plan (`WLOT_21.gora`) obiecuje pilotowi mniej. */
const LUK_BRAMY = Object.freeze({ srodek: 1583, przySciane: 1164, polSrodka: 1400, koniec: 13092 });

/** Odległość ze znakiem od wielokąta [[x, y], …]: ujemna w środku. */
export function odWielokata(P, x, y) {
  let d = Infinity, w = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j], ex = b[0] - a[0], ey = b[1] - a[1], wx = x - a[0], wy = y - a[1], t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1))), qx = wx - ex * t, qy = wy - ey * t;
    d = Math.min(d, qx * qx + qy * qy);
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) w = !w;
  }
  return (w ? -1 : 1) * Math.sqrt(d);
}
/** Odległość ze znakiem od pudła o środku w zerze i połowach a, b, c. */
export function odPudla(x, y, z, a, b, c) {
  const p = Math.abs(x) - a, q = Math.abs(y) - b, r = Math.abs(z) - c, u = Math.max(p, 0), v = Math.max(q, 0), w = Math.max(r, 0);
  return Math.sqrt(u * u + v * v + w * w) + Math.min(0, Math.max(p, q, r));
}

export function utworzMury(R) {
  const { o, B, uklad, u21 } = R, K = o.krok, Z = B.dane.zapadlisko, P = Z.pietra, h = uklad.punkty.srodek, C = Math.cos(h.kurs), Sn = Math.sin(h.kurs);
  const profil = uklad.droga.korpus.profil.map(([b, z]) => [b, z]);
  // W ujściu Zapadliska nie ma ściany kanału od strony miasta: zostaje dno i połowa od kosmosu.
  const srodek = profil.findIndex(([b, z]) => b > 0 && z === uklad.droga.przekroj.dno), spod = profil.findIndex(([b, z]) => b > 0 && z === uklad.droga.przekroj.spod);
  const ujscie = [[-14000, uklad.droga.przekroj.dno], ...profil.slice(srodek, spod + 1), [-14000, uklad.droga.przekroj.spod]];
  // Gdzie brzeg od kosmosu jest węższy: przekrój z tego miejsca, a na skosie odległość w przekroju razy cosinus skosu. Wieże to słupy od kuli do kuli.
  const brzeg = o.przerwa ? brzegOrbity21(o) : null, wieze = brzeg ? wiezeOrbity21(o).wieze : [], _p = new Float64Array(20), kraj = profil.map((p) => p.slice());
  function kadlubTu(s, bok, z) {
    if (u21.plaski && bok < -4000) return Math.max(odWielokata(profil, bok, z), -szerokoscTarasu(o, s) - bok);
    if (!brzeg || bok < 4000 || brzeg.szer(s) >= 10600) return odWielokata(profil, bok, z);
    brzeg.profil(s, _p); for (let i = 0; i < 10; i++) { kraj[BRZEG_PROFILU + i][0] = _p[2 * i]; kraj[BRZEG_PROFILU + i][1] = _p[2 * i + 1]; } const d = odWielokata(kraj, bok, z); return d > 0 ? d / Math.sqrt(1 + brzeg.nachylenie(s) ** 2) : d;
  }
  function doWiezy(s, bok, z) {
    let d = DALEKO; for (const w of wieze) { const x = blisko(s, w.s) - w.s; if (Math.abs(x) > DALEKO + 800) continue; const T = RODZAJE_WIEZ[w.rodzaj], gora = T.podloga + T.kula.nad + KLIN_KULI * T.kula.R, dol = 2 * T.zs - gora, r = Math.sqrt(x * x + (bok - w.bok) ** 2) - T.rk, v = Math.max(z - gora, dol - z); d = Math.min(d, r > 0 || v > 0 ? Math.sqrt(Math.max(0, r) ** 2 + Math.max(0, v) ** 2) : Math.max(r, v)); }
    return d;
  }
  const hala = uklad.bryly.filter((b) => b.kolizja).map((b) => ({ x: b.x, y: b.y, z: b.z, c: Math.cos(b.yaw), s: Math.sin(b.yaw), a: b.sx, b: b.sy, w: b.sz, r: Math.hypot(b.sx, b.sy) }));
  const miasta = new Map(), T = { y: 0, z: 0, c: 1, s: 0 };
  /** Bryła miasta w przekroju przy zgięciu tarasu `f`: od krawędzi przy kanale po dach. */
  function miasto(f) {
    const klucz = Math.round(f * 50); let w = miasta.get(klucz); if (w) return w;
    const q = klucz / 50; w = [[PLAN_TN.brzeg, -1050], [PLAN_TN.brzeg, PLAN_TN.poziom], [PLAN_TN.brzeg - PLAN_TN.zalom, PLAN_TN.poziom]];
    for (let i = 1; i <= 8; i++) { przekrojMiasta21(T, q, PLAN_TN.zalom + PLAN_TN.dlugoscLuku * i / 8); w.push([T.y, T.z]); }
    przekrojMiasta21(T, q, PLAN_TN.W); w.push([T.y, T.z]);
    // nadwieszony dach: skraj wystaje nad miasto o okap
    const wysZ = .14 + .86 * q, okap = 3030 * Math.max(0, (q - .43) / .57) ** 2, przod = T.y - 190 + .95 * okap, dach = T.z + 844 * wysZ;
    if (q > .05) w.push([Math.max(przod, T.y), T.z + 60], [Math.max(przod, T.y), dach]);
    w.push([PLAN_TN.pancerz, Math.max(dach, PLAN_TN.poziom)], [PLAN_TN.pancerz, -1050]);
    miasta.set(klucz, w); return w;
  }

  /** Płyta wyspy głębokości `g` albo pusto między wyspami. */
  const plyta = (g, bok, z) => (g > 0 ? odWielokata([[PLAN_TN.brzeg, -1050], [PLAN_TN.brzeg, PLAN_TN.poziom], [PLAN_TN.brzeg - g, PLAN_TN.poziom], [PLAN_TN.brzeg - g, -1050]], bok, z) : DALEKO);

  // ── pudła [s0, s1, b0, b1, z0, z1, nazwa] ──
  const wPrzerwie = (k) => { const p = o.przerwa, i = k - o.liczba * Math.floor(k / o.liczba); return !!p && i >= p.od && i < p.do; };
  const blisko = (s, c) => s - o.obwod * Math.round((s - c) / o.obwod);      // ten sam punkt najbliżej `c`
  const lewa = lewaOrbity21(o), wL = {}, pudla = new Map(), dworce = R.dworce.filter((d) => d.rodzaj === 'sciana');
  const naHali = (s) => Math.abs(blisko(s, o.hala) - o.hala) < 7600, stale = [];
  // stocznia R01: osie portu to x = s, y = bok − 2060
  const port = (x0, x1, y0, y1, z0, z1, n) => stale.push([x0, x1, y0 + 2060, y1 + 2060, z0, z1, n]), D = DOK_R01, n = 'stocznia R01';
  for (const e of [-1, 1]) {
    const w = (a, b, ...r) => (e > 0 ? port(a, b, ...r) : port(-b, -a, ...r));
    w(1100, 1950, 600, 10200, -640, 880, n); w(4270, 7700, 600, 8400, -640, 880, n); w(4700, 7700, 8400, 10600, -640, 2480, n); w(4270, 4700, 8400, 10200, -640, 830, n);
    w(1100, 5100, 4150, 4650, 1547, 2158, n + ' (suwnica)');
    w(D.os - 860, D.os + 860, 9600, 10100, 1665, 2160, n + ' (rygiel bramy)'); w(D.os - 1166, D.os - 860, 9600, 10100, 1203, 2131, n + ' (rygiel bramy)'); w(D.os + 860, D.os + 1166, 9600, 10100, 1203, 2131, n + ' (rygiel bramy)');
    w(D.os - 1300, D.os + 1300, 10250, 10620, 1735, 2277, n + ' (daszek)');
  }
  port(-7700, 7700, -100, 10620, -3400, -634, n); port(-1100, 1100, 600, 10200, -640, 1165, n); port(-950, 950, 8900, 9900, 1165, 3416, n);
  // tunel pod dzielnicą mieszkalną R01 (`R01-Tunel` rozwinięty na łuk)
  stale.push([9700, 14250, -1540, -800, 1398, 2016, 'strop tunelu R01'], [9700, 14250, 800, 1540, 1398, 2016, 'strop tunelu R01'], [9700, 14250, -800, 800, 1506, 2313, 'strop tunelu R01'],
    [9700, 14250, 1540, 2200, -864, 2000, 'tunel R01'], [9700, 14250, -2200, -1540, -864, 2000, 'tunel R01'], [9700, 14250, 2200, 4000, -864, 780, 'tunel R01'], [9700, 14250, -4000, -2200, -864, 1223, 'tunel R01']);
  if (o.przerwa) {      // Brama miasta A: łuk nad kanałem z prześwitem 1600 m (`brama-*.glb`)
    const s = R.trasa.sA, x0 = s - 900, x1 = s + 2388; stale.push([x0, x1, -1700, 1700, 1600, 2714, 'łuk Bramy'], [x0, x1, 1700, 12355, -2530, 2700, 'Brama'], [x0, x1, -5400, -1700, -2530, 2700, 'Brama'], [x0, x1, -5400, 5400, 2714, 6600, 'Brama']);
  }
  function przesloPudla(k, w) {
    const s0 = k * K, s1 = s0 + K, m = s0 + K / 2; if (wPrzerwie(k)) return;
    const wr01 = Math.abs(blisko(m, 0)) < 9000, stacja = dworce.find((d) => blisko(m, d.od) > d.od && blisko(m, d.od) < d.do), brama = poleBramy21(o, k);
    if (stacja) {
      for (const b of stacja.brzegi) {
        const pas = (a, c, z0, z1) => w.push([s0, s1, b > 0 ? a : -c, b > 0 ? c : -a, z0, z1, 'dworzec']);
        pas(1160, 1560, -2700, -1416); pas(1350, 1560, -1416, -700);
        if (b > 0) { pas(1430, 2440, -900, -260); pas(2440, 5400, -900, -640); }
      }
    }
    if (brama) {      // środek portalu to przęsło dodatnie, dwa skrajne ujemne
      if (brama < 0) return;
      const s = m, a = WLOT_21.polSzerokosci, g = 1.5 * K;
      const L = LUK_BRAMY, n = 'strop bramy G';
      w.push([s - g, s - a, WLOT_21.kanal, L.koniec, -2400, 2376, 'brama G'], [s + a, s + g, WLOT_21.kanal, L.koniec, -2400, 2376, 'brama G'],
        [s - L.polSrodka, s + L.polSrodka, WLOT_21.kanal, L.koniec, L.srodek, 2376, n], [s - a, s - L.polSrodka, WLOT_21.kanal, L.koniec, L.przySciane, 2376, n], [s + L.polSrodka, s + a, WLOT_21.kanal, L.koniec, L.przySciane, 2376, n], [s - g, s + g, WLOT_21.kanal, WLOT_21.koniec, -2400, WLOT_21.dol, 'brama G']);
      return;
    }
    if (lewa.przeslo(k, wL).co === CO_LEWA.dok) for (const [b0, b1, gora] of DOK) w.push([s0, s1, b0, b1, -2400, gora, 'dok']);
    lewa.moduly(k, (id, s, odmiana, zwrot, bok, dl) => { const q = MODULY_LEWA[id]; if (q.z && id !== 'Pochylnia' && q.z[1] > -842) w.push([s - dl / 2, s + dl / 2, q.bok[0], q.bok[1], -2400, q.z[1], 'lewa strona: ' + id]); });
  }
  function wKomorce(i) {
    let w = pudla.get(i); if (w) return w;
    w = []; const a = i * KOMORKA - DALEKO, b = (i + 1) * KOMORKA + DALEKO, surowe = [];
    for (let k = Math.floor(a / K) - 2; k <= Math.ceil(b / K) + 2; k++) przesloPudla(k, surowe);
    for (const d of dworce) for (const s of d.wieze) for (const e of d.brzegi) surowe.push([s - W.wieza.polowa, s + W.wieza.polowa, e > 0 ? W.wieza.lico : -1560, e > 0 ? 1560 : -W.wieza.lico, -2700, W.wieza.szczyt, 'wieża dworca']);
    for (const q of [...surowe, ...stale]) if (q[1] > a && q[0] < b) w.push({ s: (q[0] + q[1]) / 2, b: (q[2] + q[3]) / 2, z: (q[4] + q[5]) / 2, a: (q[1] - q[0]) / 2, c: (q[3] - q[2]) / 2, h: (q[5] - q[4]) / 2, n: q[6] });
    pudla.set(i, w); return w;
  }

  const q = { s: 0, bok: 0 }, M = { co: '', DALEKO };
  /** Metry od punktu na ringu do najbliższej ściany (ujemne w środku bryły), najwyżej `DALEKO`. `wzrok` — z niską zabudową, do linii wzroku. Co to jest, mówi `M.co`. */
  M.naRingu = (s, bok, z, wzrok = false) => {
    let d = DALEKO, co = ''; const daj = (v, n) => { if (v < d) { d = v; co = n; } };
    const x = blisko(s, B.s0 + 18400) - B.s0, wB = x > -900 && x < 37700, g = PLAN_TN.brzeg - bok, hh = z - PLAN_TN.poziom, przerwa = wPrzerwie(Math.floor(s / K));
    if (!przerwa) {
      const wUjsciu = wB && Math.abs(x - Z.x) < Z.a && bok < 0;
      if (z < 2600) daj(wUjsciu ? odWielokata(ujscie, bok, z) : kadlubTu(s, bok, z), bok > -1700 && z < -700 ? 'ściana kanału' : 'kadłub ringu');
      if (wieze.length && bok > 2500) daj(doWiezy(s, bok, z), 'wieża obrony');
      // miasto: poza Palma Novą, a przy stoczni i hali C dopiero za ich zapleczem
      const wPorcie = (blisko(s, 0) > -5 * K && blisko(s, 0) < 10 * K) || (blisko(s, 0) > 21 * K && blisko(s, 0) < 31 * K);
      if (!(wB && B.granica.odleglosc(x, Math.max(g, 1)) < 0) && !wUjsciu) {
        const v = u21.plaski ? plyta(glebiaPlyty21(o, s), bok, z) : odWielokata(miasto(zgiecie21(u21, s)), bok, z);
        daj(v, 'taras miasta'); if (!wPorcie && !wB && z < 7000 && (!u21.plaski || glebiaWyspy21(o, s) > 0)) daj(v - (wzrok ? ZABUDOWA.wzrok : ZABUDOWA.oko), 'zabudowa miasta');
      }
    }
    for (const p of wKomorce(Math.floor(s / KOMORKA))) daj(odPudla(s - p.s, bok - p.b, z - p.z, p.a, p.c, p.h), p.n);
    if (wB) {
      daj(R.doBryly(x, g, hh) - 32, 'budowla Palma Nova');
      const pz = B.promienZapadu(x, g), glebiej = pz < 1 && g > -620;
      if (g > 0 && !glebiej) daj((hh - Math.max(B.grunt(x, g), B.woda.poziom(x, g) ?? -1e9)) * .8, 'grunt Palma Nova');
      if (g > -620 && hh < B.dane.bulwar && pz < 1.3) {
        let mur = 1; for (let k = P.length - 1; k > 0; k--) if (P[k - 1][1] > hh) { mur = P[k][0]; break; }
        const dx = (x - Z.x) / (Z.a * Z.a), dg = Math.max(g - Z.g, 0) / (Z.b * Z.b), grad = Math.sqrt(dx * dx + dg * dg);
        if (grad > 1e-9) daj((mur - pz) * pz / grad, 'mur Zapadliska');
        if (glebiej) daj(hh - B.grunt(x, g), 'dno Zapadliska');
      }
    }
    M.co = co; return d;
  };
  /** To samo dla punktu sceny; hala C jest prosta, więc liczy się w scenie. */
  M.odstep = (X, Y, Zz, wzrok = false) => {
    R.naLuk(X, Y, q); let d = M.naRingu(q.s, q.bok, Zz, wzrok); const dx = X - h.x, dy = Y - h.y;
    if (Math.abs(dx * C + dy * Sn) < 11000 && dx * dx + dy * dy < 4e8) for (const b of hala) {
      const ex = X - b.x, ey = Y - b.y; if (Math.abs(ex) > b.r + d || Math.abs(ey) > b.r + d) continue;
      const v = odPudla(ex * b.c + ey * b.s, ey * b.c - ex * b.s, Zz - b.z, b.a, b.b, b.w); if (v < d) { d = v; M.co = 'hala C'; }
    }
    return d;
  };
  /** Pudła między łukami `s0` i `s1`, do rysunku: [s0, s1, b0, b1, z0, z1, nazwa]. */
  M.pudla = (s0, s1) => { const w = new Set(), wy = []; for (let i = Math.floor(s0 / KOMORKA); i <= Math.floor(s1 / KOMORKA); i++) for (const p of wKomorce(i)) { const k = [p.s, p.b, p.z, p.a, p.c, p.h].join(); if (w.has(k) || p.s + p.a < s0 || p.s - p.a > s1) continue; w.add(k); wy.push([p.s - p.a, p.s + p.a, p.b - p.c, p.b + p.c, p.z - p.h, p.z + p.h, p.n]); }
    for (const b of hala) { R.naLuk(b.x, b.y, q); if (q.s > s0 && q.s < s1) { const a = b.a * Math.abs(b.c * C + b.s * Sn) + b.b * Math.abs(b.s * C - b.c * Sn), c = b.b * Math.abs(b.c * C + b.s * Sn) + b.a * Math.abs(b.s * C - b.c * Sn); wy.push([q.s - a, q.s + a, q.bok - c, q.bok + c, b.z - b.w, b.z + b.w, 'hala C']); } } return wy; };
  /** Czy z A widać B. Ściana bliżej niż `luz` metrów od B się nie liczy: cele same są bryłami. */
  M.widac = (ax, ay, az, bx, by, bz, luz = 260) => {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    for (let t = 0, i = 0; t < l - luz && i < 160; i++) { const d = M.odstep(ax + dx * t / l, ay + dy * t / l, az + dz * t / l, true); if (d < 4) return false; t += Math.max(45, d * .95); }
    return true;
  };
  return M;
}
