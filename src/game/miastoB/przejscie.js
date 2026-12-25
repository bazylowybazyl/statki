// PALMA NOVA, PRZEJŚCIE DO DAWNEGO MIASTA (czyste: bez three, DOM i okna). Pas między laguną a dawnymi domami to dzielnica ogrodów: szerokie ulice
// dawnego miasta wchodzą w nią jako aleje i dochodzą do promenady, w poprzek biegną ulice willowe, przy starych domach stoją kamienice i pensjonaty,
// niżej wille, a między nimi zostają parki. Wszystko powstaje przy wczytaniu z rastra i granicy, bo ta zależy od planety (`granica.js`).
//   · Place maluje kanał `plac` rastra (0,5 to krawędź), wzdłuż alej robi on tylko pas bez drzew: jezdnie rysują wstęgi (`src/3d/miastoB/uliceB.js`).
//   · Budynki to modele zestawu (`miejsca`), dopisuje je `zestaw.js`; drzewa alej to `drzewa`, meble i ludzi stawia `zycie.js`.
import { SKARPA } from './morzeDane.js';

export const PROMENADA = 24;
const [X_L, X_P] = [3200, 34600], DO_T = 8640, KROK = 12, DO_ULICY = 104;
const los = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/** Łamana po `ile` przebiegach średniej z sąsiadów, końce zostają. */
const gladka = (T, ile) => { for (let k = 0; k < ile; k++) T = T.map((v, i) => (i && i < T.length - 1 ? [(T[i - 1][0] + 2 * v[0] + T[i + 1][0]) / 4, (T[i - 1][1] + 2 * v[1] + T[i + 1][1]) / 4] : v)); return T; };

/** Przejście nic nie wie o obrazie: `W` — warstwy rastra po `przytnijGrunt`, `uklad` — z granicą, `ulice` — lista `ulice-granicy.json` dla tej planety. */
export function malujPrzejscie(W, uklad, ulice = []) {
  const G = uklad.granica, { nx, ny, krok, x0, g0, brzeg, piasek, plac, gory, grunt } = W, wyn = { aleje: [], ulice: [], miejsca: new Map(), drzewa: [], place: [] };
  const ind = (x, g) => { const i = Math.round((x - x0) / krok), j = Math.round((g - g0) / krok); return i < 1 || j < 1 || i >= nx - 1 || j >= ny - 1 ? -1 : j * nx + i; };
  const L = (x, g) => { const k = ind(x, g); return k < 0 ? -999 : brzeg[k] * .1; }, P = (x, g) => { const k = ind(x, g); return k < 0 ? 0 : piasek[k]; }, las = (x, g) => { const k = ind(x, g); return k < 0 ? 255 : gory[k]; }, H = (x, g) => { const k = ind(x, g); return k < 0 ? 0 : grunt[k] * .1; };
  /** Metry od końca plaży: 0–24 to promenada. */
  const zaPlaza = (x, g) => L(x, g) - P(x, g), spadek = (x, g) => { const e = 48, a = L(x + e, g) - L(x - e, g), b = L(x, g + e) - L(x, g - e), l = Math.hypot(a, b) || 1; return [-a / l, -b / l]; };

  // ── Osie ulic ──
  // Ulice willowe: równoległe do granicy, co ok. 230 m, dopóki jest miejsce między plażą a dżunglą
  for (const bok of [-1, 1]) for (let nr = 0; nr < 6; nr++) {
    let T = []; const koniec = () => { if (T.length > 14) wyn.ulice.push({ p: gladka(T, 14), pol: 3.7, bok, nr }); T = []; }, u0 = 172 + nr * 226;
    for (let t = 1240; t < DO_T - 60; t += KROK) {
      let x = bok < 0 ? -2600 : 39200; const zn = -bok;      // miejsce granicy gruntu projektu w tym wierszu
      while (G.odlegloscRdzenia(x, t) > 0 && x > -2700 && x < 39300) x += zn * Math.max(6, G.odlegloscRdzenia(x, t) * .8);
      x += zn * (u0 + 44 * Math.sin(t / 530 + nr * 1.7 + bok) + 16 * Math.sin(t / 171 + nr)); if (zaPlaza(x, t) < 74 || las(x, t) > 24 || G.odleglosc(x, t) > -SKARPA - 8) { koniec(); continue; } T.push([x, t]);
    }
    koniec();
  }
  const blisko = (lista, x, g, r) => lista.some((a) => a.p.some((q) => Math.abs(q[0] - x) < r && Math.hypot(q[0] - x, q[1] - g) < r));
  // Aleje: przedłużenia szerokich ulic
  for (const u of ulice) {
    // od dawnych domów ku lagunie: pierwszy punkt leży na dawnej płycie, tam gdzie ring kończy swoją jezdnię (`DO_ULICY`)
    const O = u.p.slice().reverse(), [a0, a1] = O, dl0 = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) || 1; while (G.odleglosc(O[0][0], O[0][1]) < DO_ULICY && O.length < 90) O.unshift([O[0][0] - (a1[0] - a0[0]) / dl0 * KROK, O[0][1] - (a1[1] - a0[1]) / dl0 * KROK]);
    const T = [], pol = u.szer > 35 ? 7.2 : 5.4; let start = false, p = null, e = null;
    for (let i = 0; i + 1 < O.length; i++) { const [a, b] = [O[i], O[i + 1]], dl = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(dl / KROK)); for (let k = 0; k < n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, t = a[1] + (b[1] - a[1]) * k / n; if (!start && G.odleglosc(x, t) < DO_ULICY) start = true; if (start) T.push([x, t]); e = [(b[0] - a[0]) / dl, (b[1] - a[1]) / dl]; } }
    if (!e) continue; p = T.length ? T[T.length - 1] : O[O.length - 1]; if (!T.length) T.push(p);
    let dl = 0, doszla = false; const e0 = e, kr = 9.4 + los(p[1], 3) * 3;
    while (dl < 2600) {      // ku promenadzie: ulica skręca łagodnie tam, gdzie opada brzeg, i lekko się wije
      const s = spadek(p[0], p[1]), w = Math.min(.09, dl / 9000 + .012), f = Math.sin(dl / 190 + kr) * .030; let ex = e[0] + s[0] * w - e[1] * f, eg = e[1] + s[1] * w + e[0] * f; const l = Math.hypot(ex, eg); ex /= l; eg /= l; const q = [p[0] + ex * KROK, p[1] + eg * KROK];
      if (las(q[0], q[1]) > 70 || G.odleglosc(q[0], q[1]) > -4 && dl > 220) break;
      e = [ex, eg]; p = q; T.push(p); dl += KROK;
      // aleja, która musiałaby biec wzdłuż wzgórz, kończy się na ulicy willowej, a gdy spotka inną aleję, wpada w nią
      if (dl > 150 && (blisko(wyn.aleje, p[0], p[1], 24) || e[0] * e0[0] + e[1] * e0[1] < .80 && blisko(wyn.ulice, p[0], p[1], 9))) break;
      if (zaPlaza(p[0], p[1]) < PROMENADA - 6) { doszla = true; break; }
    }
    if (T.length > 8) wyn.aleje.push({ p: T, pol, doszla });
  }
  // ── Rysunek w rastrze ──
  const maluj = (x, g, pol, maks = 255, zapas = 26) => { const i0 = Math.floor((x - pol - zapas - x0) / krok), i1 = Math.ceil((x + pol + zapas - x0) / krok), j0 = Math.floor((g - pol - zapas - g0) / krok), j1 = Math.ceil((g + pol + zapas - g0) / krok); for (let j = Math.max(0, j0); j <= Math.min(ny - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(nx - 1, i1); i++) { const d = Math.hypot(x0 + i * krok - x, g0 + j * krok - g), v = Math.min(maks, 255 * Math.min(1, Math.max(0, .5 + (pol - d) / 26))), k = j * nx + i; if (v > plac[k]) plac[k] = v; } };
  const zageszcz = (T) => { const w = []; for (let i = 0; i + 1 < T.length; i++) for (let k = 0; k < 3; k++) w.push([T[i][0] + (T[i + 1][0] - T[i][0]) * k / 3, T[i][1] + (T[i + 1][1] - T[i][1]) * k / 3]); return w; };
  for (const a of [...wyn.aleje, ...wyn.ulice]) for (const [x, g] of zageszcz(a.p)) maluj(x, g, a.pol + 7, 88);
  // place: przy promenadzie i na skrzyżowaniach alej z ulicami willowymi
  const placyk = (x, g, r, rodzaj) => { if (wyn.place.some((q) => Math.hypot(q.x - x, q.g - g) < q.r + r + 46)) return; maluj(x, g, r); wyn.place.push({ x, g, r, h: H(x, g), rodzaj }); };
  const siatka = (T, bok) => { const m = new Map(); for (const q of T) { const k = `${Math.floor(q[0] / bok)},${Math.floor(q[1] / bok)}`; (m.get(k) ?? m.set(k, []).get(k)).push(q); } return (x, g, czy) => { const a = Math.floor(x / bok), b = Math.floor(g / bok); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const T2 = m.get(`${a + i},${b + j}`); if (T2) for (const q of T2) if (czy(q)) return true; } return false; }; };
  const przyUlicach = wyn.ulice.map((u) => siatka(u.p, 9));
  for (const a of wyn.aleje) { if (a.doszla) { const [x, g] = a.p[Math.max(0, a.p.length - 4)]; placyk(x, g, 27, 'promenada'); } for (const przy of przyUlicach) for (const [x, g] of a.p) if (przy(x, g, (q) => Math.hypot(q[0] - x, q[1] - g) < 9)) { placyk(x, g, 21, 'rondo'); break; } }
  for (const u of wyn.ulice) for (const [x, g] of [u.p[0], u.p[u.p.length - 1]]) placyk(x, g, 13, 'zawrotka');

  // ── Zabudowa ──
  const stoi = [], dodaj = (id, x, g, kat, sk, r, my = 1, mz = 1) => { stoi.push([x, g, r]); (wyn.miejsca.get(id) ?? wyn.miejsca.set(id, []).get(id)).push([x, g, H(x, g) - .3, kat, sk, 0, my, mz]); };
  const osie = [...wyn.aleje, ...wyn.ulice].flatMap((a) => a.p.map((q) => [q[0], q[1], a.pol]));
  const kubel = new Map(), kl = (x, g) => `${Math.floor(x / 80)},${Math.floor(g / 80)}`; for (const o of osie) (kubel.get(kl(o[0], o[1])) ?? kubel.set(kl(o[0], o[1]), []).get(kl(o[0], o[1]))).push(o);
  /** Metry od krawędzi najbliższej jezdni (do 160 m). */
  const odUlicy = (x, g) => { let m = 160; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) for (const o of kubel.get(`${Math.floor(x / 80) + a},${Math.floor(g / 80) + b}`) ?? []) { const d = Math.hypot(o[0] - x, o[1] - g) - o[2]; if (d < m) m = d; } return m; };
  const wolne = (x, g, r, plaza) => { if (zaPlaza(x, g) < plaza || las(x, g) > 60 || G.odleglosc(x, g) > -r - 20 || H(x, g) < 21 || odUlicy(x, g) < r + 3) return false; for (const q of stoi) if (Math.hypot(q[0] - x, q[1] - g) < q[2] + r + 9) return false; for (const q of wyn.place) if (Math.hypot(q.x - x, q.g - g) < q.r + r + 6) return false; return true; };
  /** Kąt egzemplarza [°], przy którym lico (−Y modelu, ku kanałowi przy 0) patrzy w stronę (ex, eg). */
  const licem = (ex, eg) => Math.atan2(ex, -eg) * 180 / Math.PI;
  const wzdluz = (a, co) => { let dl = 0; for (let i = 1; i < a.p.length; i++) { const [p, q] = [a.p[i - 1], a.p[i]], d = Math.hypot(q[0] - p[0], q[1] - p[1]); dl += d; co(q[0], q[1], (q[0] - p[0]) / d, (q[1] - p[1]) / d, dl, i); } };
  // przy dawnych domach: kamienice i pensjonaty wzdłuż pierwszych stu kilkudziesięciu metrów alej i pierwszej ulicy willowej, coraz niższe ku wodzie
  for (const a of [...wyn.aleje, ...wyn.ulice.filter((u) => u.nr === 0)]) wzdluz(a, (x, g, ex, eg, dl, i) => {
    if (i % 3) return; for (const b of [-1, 1]) {
      const n = los(x, g + b), dom = a.nr === 0 ? n < .34 : dl < 420 && n < .75; if (!dom) continue; const wys = Math.min(1, Math.max(.45, 1.05 - dl / 620)), [id, r, od, sk] = n < .30 ? [`pierzeja_sierp_${n < .15 ? 0 : 1}`, 44, 28, .56 * (a.nr === 0 ? .72 : wys)] : [`wydma_${Math.floor(n * 97) % 3}`, 52, 34, .40 * wys + .08], cx = x - eg * b * (a.pol + od), cg = g + ex * b * (a.pol + od);
      if (wolne(cx, cg, r * sk / .56 * .62, 110)) dodaj(id, cx, cg, licem(eg * b, -ex * b), sk, r * sk / .56 * .74);
    }
  });
  // wille po obu stronach ulic, licem ku lagunie; co kilka działek park
  for (const a of [...wyn.ulice, ...wyn.aleje]) wzdluz(a, (x, g, ex, eg, dl, i) => {
    if (i % 2) return; for (const b of [-1, 1]) {
      const n = los(g * .7, x + b * 7); if (n > .74) continue; const od = 27 + n * 26, cx = x - eg * b * (a.pol + od), cg = g + ex * b * (a.pol + od); if (los(Math.floor(cx / 310), Math.floor(cg / 310)) < .20 || !wolne(cx, cg, 25, 46)) continue; const s = spadek(cx, cg); dodaj(`lisc_${3 + Math.floor(n * 57) % 3}`, cx, cg, licem(s[0], s[1]) + (los(cx, cg) - .5) * 26, .78 + .22 * los(cg, cx), 27);
    }
  });
  // posiadłości i pojedyncze wieże tam, gdzie zostało najwięcej miejsca
  for (const [x1, x2] of [[-2400, X_L], [X_P, 39000]]) for (let g = 900; g < DO_T; g += 118) for (let x = x1; x < x2; x += 118) {
    const px = x + (los(x, g) - .5) * 80, pg = g + (los(g, x) - .5) * 80, n = los(px, pg), d = -G.odlegloscRdzenia(px, pg); if (d < -330 || d > 1500) continue; const s = spadek(px, pg);
    if (n < .085 && d < 420 && wolne(px, pg, 66, 170)) dodaj(`fala_${n < .05 ? 0 : 1}`, px, pg, n * 4000, .50, 62); else if (n < .24 && wolne(px, pg, 84, 90)) dodaj(`posesja_${Math.floor(n * 300) % 3}`, px, pg, licem(s[0], s[1]), .58, 90); else if (n > .86 && wolne(px, pg, 30, 60)) dodaj('zp_staw_0', px, pg, n * 5000, .8, 34);
  }
  // ── Drzewa alej: po obu stronach jezdni co 13–15 m, przy domach platany i lipy, bliżej wody palmy ──
  const przyDomu = siatka(stoi, 100);
  for (const a of [...wyn.aleje, ...wyn.ulice]) { let nast = 4; wzdluz(a, (x, g, ex, eg, dl) => {
    if (dl < nast) return; nast = dl + 12.5 + los(x, g) * 3; for (const b of [-1, 1]) { const od = a.pol + 4.4 + los(g, x + b) * .8, cx = x - eg * b * od, cg = g + ex * b * od, z = zaPlaza(cx, cg); if (z < 27 || G.odleglosc(cx, cg) > -9 || H(cx, cg) < 5 || odUlicy(cx, cg) < 1.6 || wyn.place.some((q) => Math.hypot(q.x - cx, q.g - cg) < q.r + 2)) continue; if (przyDomu(cx, cg, (q) => Math.hypot(q[0] - cx, q[1] - cg) < q[2] * .5)) continue; wyn.drzewa.push({ x: cx, g: cg, rodzaj: z < 240 || los(cx, 5) < .25 ? 'palma' : a.nr === undefined ? 'platan' : los(Math.floor(cx / 90), 7) < .4 ? 'kwitnace' : 'platan' }); }
  }); }
  wyn.odUlicy = odUlicy; wyn.stoi = stoi; return wyn;
}

/** Szerokość skarpy [m] w miejscu o danej odległości od wody: tam, gdzie jest miejsce, ogród schodzi do dawnych ulic łagodnym stokiem. */
export const szerokoscSkarpy = (x, g, odWody) => SKARPA + Math.min(1, Math.max(0, (odWody - 210) / 260)) * (78 + 46 * Math.sin(g / 233 + x / 900)) * Math.min(1, Math.max(0, (g - 300) / 500));
