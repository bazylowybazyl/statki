// src/game/cityPlan/grunt/gruntMiasta.js
//
// GRUNT I DROGI MIASTA jako siatki — z planu miasta (`planMiasta`) liczy geometrię gruntu: jezdnie, chodniki
// z krawężnikami, pasy zieleni, skrzyżowania z zaokrąglonymi narożami i przejściami, oznakowanie i linie świetlne,
// plac centralny, nabrzeże, kanał z mostami, płyty bloków i działek (neutralny grunt pod osiedla), autostradę obwodową
// i wylotową NA ESTAKADZIE z filarami i barierami, węzeł wielopoziomowy (łącznice i pętle), estakadę kolei
// magnetycznej z peronami stacji — oraz dane dla późniejszych modułów: osie pasów ruchu z kierunkiem i łączniki
// na skrzyżowaniach (ruch pojazdów), pasy chodników z linią krawężnika (rozstawianie propów), przejścia i linie stopu.
//
// Czysty JS (przeglądarka i Node): bez three, DOM i Math.random — wynik jest funkcją planu i opcji. Układ: metry,
// x = wschód, y = północ, z = w górę (jak plan i strona `dema/drogi-miasta.html`). Siatki w kawałkach `KAWALEK` m
// (bufor.js): warstwa 'grunt' (przyjmuje cień) i 'estakady' (rzuca cień).
//
// Zasady (rozstrzygnięcia tej sesji, nie decyzje użytkownika):
//  - przekrój z klasy drogi (przekroje.js); ruch prawostronny; jezdnia 2 cm nad terenem, chodnik i płyty 15 cm;
//  - węzeł grafu o 2 ramionach tego samego przekroju i skręcie < 40° — połączenie na skos (łuki, załamania); inne —
//    łata skrzyżowania: naroża zaokrąglone promieniem przekroju (`R`), ramię cofnięte do końca łuku, na ramionach
//    przejście dla pieszych (i linia stopu na skrzyżowaniu ze światłami), pasy ruchu połączone łącznikami;
//  - autostrada na estakadzie 12 m; wylotowa w węźle zaczyna się w poziomie gruntu (przedłużenie arterii, nad nią
//    obwodnica) i wznosi się przed pierwszym przejazdem nad drogą; w końcu wylotu w terenie schodzi do gruntu;
//  - arteria w kole węzła ma przekrój autostrady (bez chodników) — do niej dochodzą łącznice;
//  - węzeł o 4 ramionach (koniczyna, turbina): w każdej ćwiartce łącznica (skręt w prawo) i pętla 270° (skręt
//    w lewo); półkoniczyna (3 ramiona) — same łącznice (skręty w lewo czekają na kształt węzła T);
//  - kolej: belka 24 m nad osią drogi, łuki na załamaniach, filar w pasie środkowym albo brama nad jezdnią.
import { WYS, PRZEKROJE, LACZNICA, PRZESWIT_MIN, krawedzJezdni, krawedzPasa, osPasa, R, LINIE_SWIETLNE, SWIATLA, swiatloDrogi } from './przekroje.js';
import { Bufor } from './bufor.js';
import { strefaW, osiePlanu, oczkoW } from '../zapytaniaPlanu.js';
import { naTrojkaty, naWielokaty, wKsztalcie } from '../ksztalty.js';
import { UZYCIA } from '../planMiasta.js';
import { odl, odlOdOdcinka } from '../geometria.js';
import { promienObrysuZ } from '../siatkaMiasta.js';

export const WERSJA_GRUNTU = 1;
/** Bok kawałka siatki [m]. */
export const KAWALEK = 1000;
const MAKS_GRUNT = 100, MAKS_EKSPRES = 30, MAKS_ESTAKADA = 25;
const KAT_SKOSU = 40 * Math.PI / 180;
const ROZSTAW_FILAROW = 40, ROZSTAW_FILAROW_KOLEI = 42;
/** Styk łącznicy z jezdnią główną: długość klina pasa zjazdu / włączenia [m] (pętla, łącznica) i szerokość
 * malowanego klina między jezdniami, za którą zaczynają się bariery [m]. */
const KLIN_PASA = Object.freeze({ petla: 36, lacznica: 55 });
const KLIN = 6;
const H_EST = WYS.estakada;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const gladko = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const norm = (x, y) => { const l = Math.sqrt(x * x + y * y) || 1; return [x / l, y / l]; };
const obr = (d) => [-d[1], d[0]];
const katWektora = (d) => Math.atan2(d[1], d[0]);
const mod2pi = (a) => { a %= 2 * Math.PI; return a < 0 ? a + 2 * Math.PI : a; };

/** Długość łuku łamanej do rzutu punktu (x, y). */
function sNaLamanej(pts, cum, x, y) {
  let best = 0, bd = Infinity;
  for (let k = 1; k < pts.length; k++) {
    const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    const t = L2 > 0 ? clamp(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1) : 0;
    const d = odl(x, y, ax + dx * t, ay + dy * t);
    if (d < bd) { bd = d; best = cum[k - 1] + Math.sqrt(L2) * t; }
  }
  return best;
}
const kumulacja = (pts) => { const c = [0]; for (let k = 1; k < pts.length; k++) c.push(c[k - 1] + odl(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1])); return c; };

/** Krzywa Béziera 3. stopnia (punkty [x, y]) próbkowana `n` odcinkami. */
function bezier(P0, P1, P2, P3, n) {
  const out = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, d = t ** 3;
    out.push([a * P0[0] + b * P1[0] + c * P2[0] + d * P3[0], a * P0[1] + b * P1[1] + c * P2[1] + d * P3[1]]);
  }
  return out;
}

/** Kratka przestrzenna odcinków (zapytania w promieniu). */
class Kratka {
  constructor(bok = 60) { this.bok = bok; this.m = new Map(); }
  dodaj(ax, ay, bx, by, r, obj) {
    const b = this.bok;
    const x0 = Math.floor((Math.min(ax, bx) - r) / b), x1 = Math.floor((Math.max(ax, bx) + r) / b);
    const y0 = Math.floor((Math.min(ay, by) - r) / b), y1 = Math.floor((Math.max(ay, by) + r) / b);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const k = `${x},${y}`;
      let l = this.m.get(k);
      if (!l) { l = []; this.m.set(k, l); }
      l.push(obj);
    }
  }
  wPunkcie(x, y) { return this.m.get(`${Math.floor(x / this.bok)},${Math.floor(y / this.bok)}`) || []; }
}

/**
 * Grunt miasta z planu. Opcje: `okno` { x0, y0, x1, y1 } [m] — siatki tylko w oknie (dane pasów i chodników zawsze dla
 * całego miasta); `bezTerenu` — bez warstwy terenu i wody. Wynik — opis pól w nagłówku `wynikGruntu` niżej.
 */
export function gruntMiasta(plan, opcje = {}) {
  const B = new Bufor(KAWALEK, opcje.okno || null);
  const W = plan.drogi.wezly, E = plan.drogi.krawedzie;
  const klasyV = plan.drogi.klasy;
  const morze = plan.brzeg.morze, [sx, sy] = plan.brzeg.s, dB = plan.brzeg.d;
  const rzeka = plan.rzeka;
  const kapitol = plan.cele.find((c) => c.kind === 'kapitol') || null;
  const C = [plan.plac.x, plan.plac.y];

  // ── MASKA LĄDU (brzeg morza i kanał): f > 0 — ląd ──
  const fBrzegu = (x, y) => (morze ? dB - (x * sx + y * sy) : Infinity);
  const fRzeki = (x, y) => {
    if (!rzeka) return Infinity;
    let d = Infinity;
    const p = rzeka.punkty;
    for (let k = 1; k < p.length; k++) d = Math.min(d, odlOdOdcinka(x, y, p[k - 1][0], p[k - 1][1], p[k][0], p[k][1]));
    return d - rzeka.szer / 2;
  };
  const lad = (x, y) => Math.min(fBrzegu(x, y), fRzeki(x, y));

  // ── WYSOKOŚĆ AUTOSTRAD ──
  const wezlyWiel = new Map(plan.wezly.map((w) => [w.wezel, w]));
  const wyloty = new Map();
  for (const a of plan.arterie) {
    if (!a.wylot || a.wylot.length < 2) continue;
    const pts = a.wylot, cum = kumulacja(pts), L = cum[cum.length - 1];
    const wz = plan.wezly.find((w) => odl(w.x, w.y, pts[0][0], pts[0][1]) < 5);
    const rW = wz ? wz.r : 250;
    let sX = Infinity;
    for (const m of plan.mosty) {
      if (m.typ !== 'wiadukt') continue;
      const e = E[m.krawedz];
      if (!e || e.klasa !== 'autostrada' || e.linia !== a.id) continue;
      sX = Math.min(sX, sNaLamanej(pts, cum, m.x, m.y));
    }
    let s0 = 0.9 * rW, s1 = s0 + 320;
    if (s1 > sX - 45) { s1 = Math.max(s0 + 160, sX - 45); if (s1 > sX - 45) { s1 = sX - 45; s0 = Math.max(0, s1 - 160); } }
    const sD1 = L, sD0 = Math.max(s1 + 50, L - 380);
    wyloty.set(a.id, { pts, cum, L, s0, s1, sD0, sD1 });
  }
  const zAutostrady = (e, x, y) => {
    if (e.klasa !== 'autostrada') return 0;
    const w = e.linia >= 0 ? wyloty.get(e.linia) : null;
    if (!w) return H_EST;
    const s = sNaLamanej(w.pts, w.cum, x, y);
    return H_EST * gladko(w.s0, w.s1, s) * (1 - gladko(w.sD0, w.sD1, s));
  };

  // ── ODCINKI (biegi o stałym przekroju) I KAWAŁKI ──
  const biegi = [];       // { id, e, klasa, prof, nazwaProf, s0, s1, kawalki, jA, jB, ux, uy, nx, ny, swiatlo, lin }
  const kawalkiWszystkie = [];
  const kratkaGrunt = new Kratka(60);     // kawałki dróg w poziomie gruntu (filary, kolej)
  for (const e of E) {
    const A = W[e.a], Bn = W[e.b];
    const L = odl(A.x, A.y, Bn.x, Bn.y);
    if (L < 0.5) continue;
    const ux = (Bn.x - A.x) / L, uy = (Bn.y - A.y) / L;
    const zakresy = [];
    if (e.klasa === 'arteria' && (wezlyWiel.has(e.a) || wezlyWiel.has(e.b))) {
      // strefa ekspresowa w kole węzła (łącznice dochodzą do jezdni bez chodników)
      const strefa = (n) => { const w = wezlyWiel.get(n); return w ? Math.min(L * (wezlyWiel.has(e.a) && wezlyWiel.has(e.b) ? 0.5 : 1) - 30, 1.3 * w.r + 110) : 0; };
      const za = strefa(e.a), zb = strefa(e.b);
      let s = 0;
      if (za > 60) { zakresy.push([0, za, 'ekspres']); s = za; }
      const kon = zb > 60 ? L - zb : L;
      if (kon - s > 1) zakresy.push([s, kon, 'arteria']);
      if (zb > 60) zakresy.push([kon, L, 'ekspres']);
    } else zakresy.push([0, L, e.klasa]);
    const estakada = e.klasa === 'autostrada';
    let poprzedni = null;
    for (const [s0, s1, nazwa] of zakresy) {
      let prof = nazwa === 'ekspres' ? { ...PRZEKROJE.autostrada, n: PRZEKROJE.arteria.n } : PRZEKROJE[nazwa];
      // droga na linii siatki szerszej niż jej przekrój (siatka gęsta planu: ulica na linii alei) — chodnik dopełniony
      // do pasa linii, płyty bloków zaczynają się na jego zewnętrznej krawędzi (bez pasa trawy)
      if (prof.brzeg === 'kraweznik' && e.szer > 2 * krawedzPasa(prof) + 0.5) prof = { ...prof, chodnik: prof.chodnik + e.szer / 2 - krawedzPasa(prof) };
      const mx = A.x + ux * (s0 + s1) / 2, my = A.y + uy * (s0 + s1) / 2;
      const strefa = strefaW(plan, mx, my);
      const sw = swiatloDrogi(e.klasa, strefa);
      const bieg = {
        id: biegi.length, e: e.id, klasa: e.klasa, prof, nazwaProf: nazwa, s0, s1, L: s1 - s0, kawalki: [],
        jA: null, jB: null, ux, uy, nx: -uy, ny: ux, ax: A.x, ay: A.y, strefa,
        swiatlo: [sw[0] * sw[3], sw[1] * sw[3], sw[2] * sw[3], prof.latarnie], estakada,
        we: krawedzJezdni(prof), wz: krawedzPasa(prof), poprzedni: poprzedni ? poprzedni.id : -1
      };
      biegi.push(bieg);
      // podział: długość kawałka i przedziały nad wodą (most)
      const maks = estakada ? MAKS_ESTAKADA : nazwa === 'ekspres' ? MAKS_EKSPRES : MAKS_GRUNT;
      const ciecia = [s0, s1];
      if (!estakada && (rzeka || morze)) {
        let mokro = false, sPop = s0;
        for (let s = s0; s <= s1 + 1e-6; s += 4) {
          const m = lad(A.x + ux * s, A.y + uy * s) < 4;
          if (m !== mokro) { ciecia.push(clamp(m ? s - 10 : sPop + 10, s0, s1)); mokro = m; }
          sPop = s;
        }
      }
      ciecia.sort((p, q) => p - q);
      const podzial = [];
      for (let k = 1; k < ciecia.length; k++) {
        const a = ciecia[k - 1], b = ciecia[k];
        if (b - a < 0.5) continue;
        const n = Math.max(1, Math.ceil((b - a) / maks));
        for (let q = 0; q < n; q++) podzial.push([a + (b - a) * q / n, a + (b - a) * (q + 1) / n]);
      }
      for (const [a, b] of podzial) {
        const P0 = [A.x + ux * a, A.y + uy * a], P1 = [A.x + ux * b, A.y + uy * b];
        let most = false;
        if (!estakada && (rzeka || morze)) for (let s = a; s <= b; s += 3) if (lad(A.x + ux * s, A.y + uy * s) < 0) { most = true; break; }
        const kw = {
          id: kawalkiWszystkie.length, bieg: bieg.id, s0: a, s1: b, P0, P1,
          z0: estakada ? zAutostrady(e, P0[0], P0[1]) : 0, z1: estakada ? zAutostrady(e, P1[0], P1[1]) : 0,
          most, ciecie: [{ s: 0, c: [-uy, ux] }, { s: 0, c: [-uy, ux] }], zebra: [false, false], stop: [false, false],
          bezBariery: [false, false]
        };
        bieg.kawalki.push(kw);
        kawalkiWszystkie.push(kw);
        if (!estakada || Math.max(kw.z0, kw.z1) < 3) kratkaGrunt.dodaj(P0[0], P0[1], P1[0], P1[1], bieg.wz + 4, kw);
      }
      poprzedni = bieg;
    }
  }

  // ── POŁĄCZENIA (węzły planu w poziomach gruntu i estakady, przejścia przekroju) ──
  const polaczenia = new Map();
  const listaPolaczen = [];
  const polaczenie = (klucz, x, y, wezel, poziom) => {
    let j = polaczenia.get(klucz);
    if (!j) {
      j = { id: listaPolaczen.length, x, y, wezel, poziom, ramiona: [], typ: wezel >= 0 ? W[wezel].typ : 'przekroj', cofniecie: 0, wyspa: null };
      polaczenia.set(klucz, j);
      listaPolaczen.push(j);
    }
    return j;
  };
  for (const b of biegi) {
    const e = E[b.e];
    const k0 = b.kawalki[0], k1 = b.kawalki[b.kawalki.length - 1];
    if (!k0) continue;
    const pocz = b.s0 < 0.5, kon = Math.abs(b.s1 - (E[b.e].dl || b.s1)) < 0.6 || b.s1 >= odl(W[e.a].x, W[e.a].y, W[e.b].x, W[e.b].y) - 0.5;
    const jA = pocz ? polaczenie(`${e.a}|${k0.z0 > 3 ? 1 : 0}`, W[e.a].x, W[e.a].y, e.a, k0.z0 > 3 ? 1 : 0)
      : polaczenie(`p${b.poprzedni}`, k0.P0[0], k0.P0[1], -1, 0);
    const jB = kon ? polaczenie(`${e.b}|${k1.z1 > 3 ? 1 : 0}`, W[e.b].x, W[e.b].y, e.b, k1.z1 > 3 ? 1 : 0)
      : polaczenie(`p${b.id}`, k1.P1[0], k1.P1[1], -1, 0);
    b.jA = jA.id; b.jB = jB.id;
    jA.ramiona.push({ bieg: b.id, kon: 0, d: [b.ux, b.uy] });
    jB.ramiona.push({ bieg: b.id, kon: 1, d: [-b.ux, -b.uy] });
  }

  const kawalekKonca = (r) => { const b = biegi[r.bieg]; return r.kon ? b.kawalki[b.kawalki.length - 1] : b.kawalki[0]; };
  const laty = [];
  for (const J of listaPolaczen) {
    const R_ = J.ramiona;
    R_.sort((p, q) => katWektora(p.d) - katWektora(q.d));
    if (R_.length === 1) { J.typ = J.wezel >= 0 && W[J.wezel].typ === 'brama' ? 'brama' : J.wezel >= 0 && W[J.wezel].typ === 'wylot' ? 'wylot' : 'koniec'; continue; }
    if (R_.length === 2) {
      const [a, b] = R_;
      const pa = biegi[a.bieg], pb = biegi[b.bieg];
      const skret = Math.acos(clamp(-(a.d[0] * b.d[0] + a.d[1] * b.d[1]), -1, 1));
      const takiSam = pa.we === pb.we && pa.wz === pb.wz && pa.prof.n === pb.prof.n && pa.prof.brzeg === pb.prof.brzeg && pa.prof.m === pb.prof.m;
      if (J.poziom === 1 || (takiSam && skret < KAT_SKOSU) || (pa.estakada && pb.estakada)) {
        const na = obr(a.d), nb = obr(b.d);
        let c = [na[0] - nb[0], na[1] - nb[1]];
        const l = Math.hypot(c[0], c[1]);
        c = l < 1e-3 ? na : [c[0] / l, c[1] / l];
        kawalekKonca(a).ciecie[a.kon] = { s: 0, c };
        kawalekKonca(b).ciecie[b.kon] = { s: 0, c };
        if (J.typ !== 'wezel') J.typ = J.wezel >= 0 ? 'skos' : 'skos';
        J.skos = true;
        continue;
      }
    }
    laty.push(J);
  }

  // łata skrzyżowania: cofnięcia ramion, naroża
  for (const J of laty) {
    const N = [J.x, J.y];
    const ram = J.ramiona.map((r) => {
      const b = biegi[r.bieg];
      return { r, b, d: r.d, n: obr(r.d), we: b.we, wz: b.wz, R: b.prof.R || 4, s: 2, maksS: Math.min(b.L * 0.45, kawalekKonca(r).s1 - kawalekKonca(r).s0 - 0.5) };
    });
    const k = ram.length;
    const naroza = [];
    for (let i = 0; i < k; i++) {
      const A = ram[i], Bq = ram[(i + 1) % k];
      const alfa = mod2pi(katWektora(Bq.d) - katWektora(A.d)) || (k === 1 ? 2 * Math.PI : 0);
      if (alfa < Math.PI - 0.15) {
        const r = Math.min(A.R, Bq.R);
        const rozw = (wa, wb) => {
          // d_A·u − d_B·v = −n_B·wb − n_A·wa
          const rx = -Bq.n[0] * wb - A.n[0] * wa, ry = -Bq.n[1] * wb - A.n[1] * wa;
          const det = A.d[0] * -Bq.d[1] - (-Bq.d[0]) * A.d[1];
          if (Math.abs(det) < 1e-9) return null;
          const u = (rx * -Bq.d[1] - (-Bq.d[0]) * ry) / det;
          const v = (A.d[0] * ry - A.d[1] * rx) / det;
          return [u, v];
        };
        const uv = rozw(A.we + r, Bq.we + r);
        const uvo = rozw(A.wz, Bq.wz);
        // ramiona prawie w jednej linii: punkty styku łuku uciekają daleko (setki metrów, kilometry) — naroże proste
        const limit = Math.min(A.maksS, Bq.maksS, 4 * Math.max(A.wz, Bq.wz));
        if (!uv || !(uv[0] >= 0 && uv[1] >= 0 && uv[0] <= limit && uv[1] <= limit)) { naroza.push({ typ: 'prosty', i, j: (i + 1) % k }); continue; }
        const Cx = N[0] + A.n[0] * (A.we + r) + A.d[0] * uv[0], Cy = N[1] + A.n[1] * (A.we + r) + A.d[1] * uv[0];
        const T1 = [Cx - A.n[0] * r, Cy - A.n[1] * r], T2 = [Cx + Bq.n[0] * r, Cy + Bq.n[1] * r];
        A.s = Math.max(A.s, uv[0] + 0.5); Bq.s = Math.max(Bq.s, uv[1] + 0.5);
        let P = uvo ? [N[0] + A.n[0] * A.wz + A.d[0] * uvo[0], N[1] + A.n[1] * A.wz + A.d[1] * uvo[0]] : null;
        if (P && odl(P[0], P[1], N[0], N[1]) > 4 * Math.max(A.wz, Bq.wz)) P = null;
        naroza.push({ typ: 'luk', i, j: (i + 1) % k, C: [Cx, Cy], r, T1, T2, P });
      } else if (alfa <= Math.PI + 0.15) naroza.push({ typ: 'prosty', i, j: (i + 1) % k });
      else naroza.push({ typ: 'wypukly', i, j: (i + 1) % k });
    }
    for (const a of ram) {
      a.s = clamp(a.s, 0.5, Math.max(0.5, a.maksS));
      const kw = kawalekKonca(a.r);
      kw.ciecie[a.r.kon] = { s: a.s, c: a.n.map((v) => v * (a.r.kon ? -1 : 1)) };
      const kraw = a.b.prof.brzeg === 'kraweznik';
      if (k >= 3 && kraw && J.wezel >= 0) {
        kw.zebra[a.r.kon] = true;
        kw.stop[a.r.kon] = J.typ === 'swiatla';
      }
    }
    J.lata = { ram, naroza };
    J.cofniecie = Math.max(...ram.map((a) => a.s));
  }

  // ── PASY RUCHU (dane dla ruchu pojazdów) ──
  const pasy = [];
  const laczniki = [];
  const pasyBiegu = new Map();    // bieg → { przod: [id], tyl: [id] }
  const punktCiecia = (kw, kon, t) => {
    const b = biegi[kw.bieg];
    const c = kw.ciecie[kon];
    const P = kon ? kw.P1 : kw.P0;
    const sg = kon ? -1 : 1;
    const bx = P[0] + b.ux * c.s * sg, by = P[1] + b.uy * c.s * sg;
    const cn = c.c[0] * b.nx + c.c[1] * b.ny;
    const f = Math.abs(cn) > 0.2 ? t / cn : t;
    return [bx + c.c[0] * f, by + c.c[1] * f];
  };
  const zKawalka = (kw, x, y) => {
    if (kw.z0 === kw.z1) return kw.z0;
    const b = biegi[kw.bieg];
    const s = (x - kw.P0[0]) * b.ux + (y - kw.P0[1]) * b.uy, L = kw.s1 - kw.s0;
    return kw.z0 + (kw.z1 - kw.z0) * clamp(s / L, 0, 1);
  };
  for (const b of biegi) {
    if (!b.kawalki.length) continue;
    const p = b.prof;
    const v = klasyV[b.klasa] ? klasyV[b.klasa].v : 50;
    const zestaw = { przod: [], tyl: [] };
    for (const kier of [1, -1]) {
      for (let k = 0; k < p.n; k++) {
        const t = -kier * osPasa(p, k);
        const pts = [];
        const kws = b.kawalki;
        const P = punktCiecia(kws[0], 0, t);
        pts.push(P[0], P[1], zKawalka(kws[0], P[0], P[1]) + WYS.jezdnia);
        for (const kw of kws) { const Q = punktCiecia(kw, 1, t); pts.push(Q[0], Q[1], zKawalka(kw, Q[0], Q[1]) + WYS.jezdnia); }
        if (kier < 0) {
          // tył: punkty od końca biegu
          const r = [];
          for (let q = pts.length - 3; q >= 0; q -= 3) r.push(pts[q], pts[q + 1], pts[q + 2]);
          pts.length = 0; pts.push(...r);
        }
        const id = pasy.length;
        pasy.push({ id, typ: 'droga', krawedz: b.e, bieg: b.id, kier, k, szer: p.w, klasa: b.klasa, v, punkty: Float32Array.from(pts), od: kier > 0 ? b.jA : b.jB, do: kier > 0 ? b.jB : b.jA, nastepne: [] });
        (kier > 0 ? zestaw.przod : zestaw.tyl).push(id);
      }
    }
    pasyBiegu.set(b.id, zestaw);
  }
  // pasy wjeżdżające / wyjeżdżające z ramienia połączenia (k = 0 przy pasie środkowym)
  const wjazdowe = (r) => { const z = pasyBiegu.get(r.bieg); return z ? (r.kon ? z.przod : z.tyl) : []; };
  const wyjazdowe = (r) => { const z = pasyBiegu.get(r.bieg); return z ? (r.kon ? z.tyl : z.przod) : []; };
  const koniecPasa = (id) => { const p = pasy[id].punkty, n = p.length; return [p[n - 3], p[n - 2], p[n - 1]]; };
  const poczatekPasa = (id) => { const p = pasy[id].punkty; return [p[0], p[1], p[2]]; };
  const dodajLacznik = (J, z, doId, skret, rodzaj = 'skrzyzowanie') => {
    const a = koniecPasa(z), b = poczatekPasa(doId);
    const pa = pasy[z].punkty, pb = pasy[doId].punkty;
    const ta = norm(pa[pa.length - 3] - pa[pa.length - 6], pa[pa.length - 2] - pa[pa.length - 5]);
    const tb = norm(pb[3] - pb[0], pb[4] - pb[1]);
    const L = Math.max(2, odl(a[0], a[1], b[0], b[1]));
    const h = skret === 'zawroc' ? Math.max(6, L) : 0.38 * L;
    const pts2 = skret === 'prosto' && L < 0.5 ? [[a[0], a[1]], [b[0], b[1]]]
      : bezier([a[0], a[1]], [a[0] + ta[0] * h, a[1] + ta[1] * h], [b[0] - tb[0] * h, b[1] - tb[1] * h], [b[0], b[1]], 8);
    const pts = [];
    pts2.forEach((q, i) => pts.push(q[0], q[1], a[2] + (b[2] - a[2]) * i / (pts2.length - 1)));
    const id = laczniki.length;
    laczniki.push({ id, polaczenie: J.id, wezel: J.wezel, z, do: doId, skret, rodzaj, punkty: Float32Array.from(pts) });
    pasy[z].nastepne.push({ lacznik: id, pas: doId });
  };
  for (const J of listaPolaczen) {
    const R_ = J.ramiona;
    if (J.skos && R_.length === 2) {
      for (const [ra, rb] of [[R_[0], R_[1]], [R_[1], R_[0]]]) {
        const win = wjazdowe(ra), wy = wyjazdowe(rb);
        for (let k = 0; k < win.length; k++) if (wy.length) pasy[win[k]].nastepne.push({ lacznik: -1, pas: wy[Math.min(k, wy.length - 1)] });
      }
      continue;
    }
    if (R_.length === 1) {
      // ślepy koniec (i wylot w teren): każdy pas zawraca w pas lustrzany
      const win = wjazdowe(R_[0]), wy = wyjazdowe(R_[0]);
      for (let q = 0; q < win.length && wy.length; q++) dodajLacznik(J, win[q], wy[Math.min(q, wy.length - 1)], 'zawroc');
      continue;
    }
    // każdy pas wjazdowy ma dokąd jechać: na wprost — wszystkie pasy (k → min(k, n_wyj − 1)), w prawo — skrajny,
    // w lewo — wewnętrzny; jedyna droga dalej (załamanie) — wszystkie pasy; pas bez ruchu na wprost (środkowy w T)
    // skręca w stronę bliższą swojemu położeniu
    for (const ra of R_) {
      const win = wjazdowe(ra);
      if (!win.length) continue;
      const wjazd = [-ra.d[0], -ra.d[1]];
      const opcje = [];
      for (const rb of R_) {
        if (rb === ra) continue;
        const wy = wyjazdowe(rb);
        if (!wy.length) continue;
        const fi = Math.atan2(wjazd[0] * rb.d[1] - wjazd[1] * rb.d[0], wjazd[0] * rb.d[0] + wjazd[1] * rb.d[1]);
        if (Math.abs(fi) > 150 * Math.PI / 180) continue;
        opcje.push({ wy, skret: Math.abs(fi) < 35 * Math.PI / 180 ? 'prosto' : fi < 0 ? 'prawo' : 'lewo' });
      }
      if (!opcje.length) continue;
      const nI = win.length;
      if (opcje.length === 1) {
        const o = opcje[0];
        for (let q = 0; q < nI; q++) dodajLacznik(J, win[q], o.wy[Math.min(q, o.wy.length - 1)], o.skret);
        continue;
      }
      const prosto = opcje.filter((o) => o.skret === 'prosto'), prawo = opcje.filter((o) => o.skret === 'prawo'), lewo = opcje.filter((o) => o.skret === 'lewo');
      for (let q = 0; q < nI; q++) {
        let ile = 0;
        for (const o of prosto) { dodajLacznik(J, win[q], o.wy[Math.min(q, o.wy.length - 1)], 'prosto'); ile++; }
        if (q === nI - 1) for (const o of prawo) { dodajLacznik(J, win[q], o.wy[o.wy.length - 1], 'prawo'); ile++; }
        if (q === 0) for (const o of lewo) { dodajLacznik(J, win[q], o.wy[0], 'lewo'); ile++; }
        if (!ile) {
          const o = (q < nI / 2 ? lewo[0] : prawo[0]) || lewo[0] || prawo[0];
          if (o) dodajLacznik(J, win[q], o.skret === 'lewo' ? o.wy[Math.min(q, o.wy.length - 1)] : o.wy[Math.max(0, o.wy.length - nI + q)], o.skret);
        }
      }
    }
  }

  // ── WĘZŁY WIELOPOZIOMOWE: łącznice i pętle ──
  const lacznice = [];
  const sciezkaRamienia = (J, r, Lmax = 900) => {
    // oś ramienia od węzła na zewnątrz przez połączenia na skos: punkty [x, y, z], bieg na odcinkach
    const pts = [[J.x, J.y, null]], biegiOdc = [];
    let ram = r, Jc = J, L = 0;
    for (let guard = 0; guard < 200 && L < Lmax; guard++) {
      const b = biegi[ram.bieg];
      const kws = ram.kon ? b.kawalki.slice().reverse() : b.kawalki;
      for (const kw of kws) {
        const [ax, ay, az] = ram.kon ? [kw.P1[0], kw.P1[1], kw.z1] : [kw.P0[0], kw.P0[1], kw.z0];
        const [bx, by, bz] = ram.kon ? [kw.P0[0], kw.P0[1], kw.z0] : [kw.P1[0], kw.P1[1], kw.z1];
        if (pts[pts.length - 1][2] === null) pts[pts.length - 1][2] = az;
        void ax; void ay;
        pts.push([bx, by, bz]);
        biegiOdc.push(b.id);
        L += kw.s1 - kw.s0;
      }
      const Jn = listaPolaczen[ram.kon ? b.jA : b.jB];
      if (!Jn.skos || Jn === Jc) break;
      const dalej = Jn.ramiona.find((q) => q.bieg !== ram.bieg);
      if (!dalej) break;
      ram = dalej; Jc = Jn;
    }
    if (pts[0][2] === null) pts[0][2] = 0;
    return { pts, cum: kumulacja(pts), biegi: biegiOdc, we: biegi[r.bieg].we };
  };
  const naSciezce = (S, s) => {
    const { pts, cum } = S;
    s = clamp(s, 0, cum[cum.length - 1]);
    let k = 1;
    while (k < pts.length - 1 && cum[k] < s) k++;
    const L = cum[k] - cum[k - 1] || 1, t = clamp((s - cum[k - 1]) / L, 0, 1);
    const a = pts[k - 1], b = pts[k];
    const [tx, ty] = norm(b[0] - a[0], b[1] - a[1]);
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t, tx, ty, bieg: S.biegi[Math.min(k - 1, S.biegi.length - 1)] };
  };
  for (const Wz of plan.wezly) {
    const Jg = polaczenia.get(`${Wz.wezel}|0`), Je = polaczenia.get(`${Wz.wezel}|1`);
    if (!Jg || !Je) continue;
    const ramiona = [
      ...Jg.ramiona.map((r) => ({ r, J: Jg, poziom: 0 })),
      ...Je.ramiona.map((r) => ({ r, J: Je, poziom: 1 }))
    ].sort((p, q) => katWektora(p.r.d) - katWektora(q.r.d));
    const k = ramiona.length;
    for (const a of ramiona) a.S = sciezkaRamienia(a.J, a.r);
    const N = [Wz.x, Wz.y];
    const RL = Math.max(55, 0.25 * Wz.r);
    for (let i = 0; i < k; i++) {
      const A = ramiona[i], Bq = ramiona[(i + 1) % k];
      if (A.poziom === Bq.poziom) continue;
      const alfa = mod2pi(katWektora(Bq.r.d) - katWektora(A.r.d));
      if (alfa > 2.6) continue;
      const oA = A.S.we + 0.5 + LACZNICA.polowa, oB = Bq.S.we + 0.5 + LACZNICA.polowa;
      // pętla B-wyjazd → A-wjazd (skręt w lewo), gdy węzeł ma ruch na wprost w obu osiach
      let petla = null;
      if (k === 4) {
        const dA = A.r.d, dB = Bq.r.d, nA = obr(dA), nB = obr(dB);
        // C = N − nB(oB + RL) + dB·s = N + nA(oA + RL) + dA·s'
        const rx = nA[0] * (oA + RL) + nB[0] * (oB + RL), ry = nA[1] * (oA + RL) + nB[1] * (oB + RL);
        const det = dB[0] * -dA[1] - (-dA[0]) * dB[1];
        if (Math.abs(det) > 1e-6) {
          const s = (rx * -dA[1] - (-dA[0]) * ry) / det;
          const Cx = N[0] - nB[0] * (oB + RL) + dB[0] * s, Cy = N[1] - nB[1] * (oB + RL) + dB[1] * s;
          const TB = [Cx + nB[0] * RL, Cy + nB[1] * RL], TA = [Cx - nA[0] * RL, Cy - nA[1] * RL];
          const a0 = Math.atan2(TB[1] - Cy, TB[0] - Cx), a1 = Math.atan2(TA[1] - Cy, TA[0] - Cx);
          const zakres = mod2pi(a0 - a1);
          const sTB = (TB[0] - N[0]) * dB[0] + (TB[1] - N[1]) * dB[1], sTA = (TA[0] - N[0]) * dA[0] + (TA[1] - N[1]) * dA[1];
          const pts = [];
          // wjazd w pętlę wzdłuż B (40 m przed punktem styku), łuk zgodnie z zegarem, wyjazd wzdłuż A
          for (let s2 = sTB - 45; s2 < sTB; s2 += 9) { const q = naSciezce(Bq.S, s2); pts.push([q.x - obr([q.tx, q.ty])[0] * oB, q.y - obr([q.tx, q.ty])[1] * oB, q.z]); }
          const nL = Math.max(24, Math.ceil(zakres / (4 * Math.PI / 180)));
          const zB = naSciezce(Bq.S, sTB).z, zA = naSciezce(A.S, sTA).z;
          for (let q = 0; q <= nL; q++) {
            const a = a0 - zakres * q / nL;
            pts.push([Cx + Math.cos(a) * RL, Cy + Math.sin(a) * RL, zB + (zA - zB) * gladko(0, 1, q / nL)]);
          }
          for (let s2 = sTA - 9; s2 >= sTA - 45; s2 -= 9) { const q = naSciezce(A.S, s2); pts.push([q.x + obr([q.tx, q.ty])[0] * oA, q.y + obr([q.tx, q.ty])[1] * oA, q.z]); }
          petla = { typ: 'petla', pts, C: [Cx, Cy], RL, wezel: Wz.wezel, z: Bq, do: A, sZ: sTB - 45, sDo: sTA - 45 };
        }
      }
      // łącznica A-wjazd → B-wyjazd (skręt w prawo), na zewnątrz pętli
      let D = 1.2 * Wz.r, lacz = null;
      for (let proba = 0; proba < 6; proba++) {
        const DA = Math.min(D, A.S.cum[A.S.cum.length - 1] - 90), DB = Math.min(D, Bq.S.cum[Bq.S.cum.length - 1] - 90);
        const pa = naSciezce(A.S, DA), pb = naSciezce(Bq.S, DB);
        const nA = obr([pa.tx, pa.ty]), nB = obr([pb.tx, pb.ty]);
        const P0 = [pa.x + nA[0] * oA, pa.y + nA[1] * oA], P3 = [pb.x - nB[0] * oB, pb.y - nB[1] * oB];
        const h = 0.22 * D;
        const srod = bezier(P0, [P0[0] - pa.tx * h, P0[1] - pa.ty * h], [P3[0] - pb.tx * h, P3[1] - pb.ty * h], P3, Math.max(16, Math.ceil(D / 12)));
        const pts = [];
        for (let s2 = DA + 70; s2 > DA; s2 -= 10) { const q = naSciezce(A.S, s2); const n2 = obr([q.tx, q.ty]); pts.push([q.x + n2[0] * oA, q.y + n2[1] * oA, q.z]); }
        srod.forEach((q, ii) => pts.push([q[0], q[1], pa.z + (pb.z - pa.z) * gladko(0, 1, ii / (srod.length - 1))]));
        for (let s2 = DB + 10; s2 <= DB + 70; s2 += 10) { const q = naSciezce(Bq.S, s2); const n2 = obr([q.tx, q.ty]); pts.push([q.x - n2[0] * oB, q.y - n2[1] * oB, q.z]); }
        lacz = { typ: 'lacznica', pts, wezel: Wz.wezel, z: A, do: Bq, sZ: DA + 70, sDo: DB + 70 };
        if (!petla) break;
        let dmin = Infinity;
        for (const q of srod) dmin = Math.min(dmin, odl(q[0], q[1], petla.C[0], petla.C[1]));
        if (dmin > petla.RL + 2 * LACZNICA.polowa + 6) break;
        D *= 1.12;
      }
      // łącznica nie wchodzi na pole celu (węzeł ściśnięty przez cel — bez tej łącznicy)
      const naPolu = (L) => L && L.pts.some((q) => plan.cele.some((c) => odl(q[0], q[1], c.x, c.y) < c.r + LACZNICA.polowa + 6));
      if (lacz && !naPolu(lacz)) lacznice.push(lacz);
      if (petla && !naPolu(petla)) lacznice.push(petla);
    }
  }
  // łącznice: przerwy w barierach głównej jezdni tam, gdzie łącznica biegnie tuż obok — pas zjazdu / włączenia
  // i malowany klin między rozchodzącymi się jezdniami (szczelina < KLIN m); bariera zaczyna się na końcu klina
  const kratkaEst = new Kratka(60);
  for (const kw of kawalkiWszystkie) { const b = biegi[kw.bieg]; if (b.prof.brzeg === 'bariera') kratkaEst.dodaj(kw.P0[0], kw.P0[1], kw.P1[0], kw.P1[1], 40, kw); }
  for (const L of lacznice) {
    L.przyGlownej = L.pts.map(() => 0);
    L.szczelina = L.pts.map(() => Infinity);
    L.pts.forEach((q, i) => {
      for (const kw of kratkaEst.wPunkcie(q[0], q[1])) {
        const b = biegi[kw.bieg];
        const s = (q[0] - kw.P0[0]) * b.ux + (q[1] - kw.P0[1]) * b.uy;
        if (s < -1 || s > kw.s1 - kw.s0 + 1) continue;
        const t = (q[0] - kw.P0[0]) * b.nx + (q[1] - kw.P0[1]) * b.ny;
        const zk = zKawalka(kw, q[0], q[1]);
        if (Math.abs(q[2] - zk) > 1.5) continue;
        const szcz = Math.abs(t) - b.we - 0.5 - LACZNICA.polowa;
        if (szcz < KLIN && szcz < L.szczelina[i]) {
          L.szczelina[i] = Math.max(0, szcz);
          kw.bezBariery[t > 0 ? 0 : 1] = true;
          L.przyGlownej[i] = t > 0 ? 1 : -1;     // główna po stronie… (znak względem łącznicy liczy się przy rysunku)
          L.glowna = L.glowna || [];
          L.glowna[i] = [kw.P0[0] + b.ux * s, kw.P0[1] + b.uy * s];
        }
      }
    });
  }
  // pasy łącznic (dane ruchu) i łączniki z pasem skrajnym głównej jezdni
  for (const L of lacznice) {
    const pts = [];
    for (const q of L.pts) pts.push(q[0], q[1], q[2] + WYS.jezdnia);
    const id = pasy.length;
    pasy.push({ id, typ: L.typ, krawedz: -1, bieg: -1, kier: 1, k: 0, szer: LACZNICA.pas, klasa: 'autostrada', v: L.typ === 'petla' ? 40 : 70, punkty: Float32Array.from(pts), od: -1, do: -1, nastepne: [] });
    L.pas = id;
    // pas skrajny ramienia w punkcie styku: ruch ku węzłowi (ku N) albo od węzła; łącznica (skręt w prawo) zjeżdża
    // z ruchu ku węzłowi na ramieniu z i wjeżdża w ruch od węzła na ramieniu do — pętla odwrotnie
    const skrajny = (ram, s, kuWezlowi) => {
      const q = naSciezce(ram.S, s);
      const zest = pasyBiegu.get(q.bieg);
      if (!zest) return -1;
      const b = biegi[q.bieg];
      const zgodny = b.ux * -q.tx + b.uy * -q.ty > 0;      // bieg skierowany ku węzłowi
      const l = kuWezlowi === zgodny ? zest.przod : zest.tyl;
      return l.length ? l[l.length - 1] : -1;
    };
    const petla = L.typ === 'petla';
    const zP = skrajny(L.z, L.sZ, !petla), doP = skrajny(L.do, L.sDo, petla);
    if (zP >= 0) { laczniki.push({ id: laczniki.length, polaczenie: -1, wezel: L.wezel, z: zP, do: id, skret: 'prawo', rodzaj: 'zjazd', punkty: Float32Array.from(pts.slice(0, 6)) }); pasy[zP].nastepne.push({ lacznik: laczniki.length - 1, pas: id }); }
    if (doP >= 0) { laczniki.push({ id: laczniki.length, polaczenie: -1, wezel: L.wezel, z: id, do: doP, skret: 'prosto', rodzaj: 'wjazd', punkty: Float32Array.from(pts.slice(-6)) }); pasy[id].nastepne.push({ lacznik: laczniki.length - 1, pas: doP }); }
  }

  // ── RYSUNEK: DROGI ──
  const chodniki = [];
  const przejscia = [];
  const liniaStopu = [];
  // pas (wstęga) między przesunięciami t0..t1 kawałka, w poziomie zDod nad jezdnią; sa / sb — odsunięcie od cięć
  const wstega = (kw, t0, t1, zDod, sa = 0, sb = 0, uWsp = null) => {
    const b = biegi[kw.bieg];
    const p00 = punktCiecia(kw, 0, t0), p01 = punktCiecia(kw, 0, t1), p10 = punktCiecia(kw, 1, t0), p11 = punktCiecia(kw, 1, t1);
    const sh = (p, s) => [p[0] + b.ux * s, p[1] + b.uy * s];
    const a0 = sh(p00, sa), a1 = sh(p01, sa), c0 = sh(p10, -sb), c1 = sh(p11, -sb);
    const z = (p) => zKawalka(kw, p[0], p[1]) + zDod;
    const sOf = (p) => (p[0] - b.ax) * b.ux + (p[1] - b.ay) * b.uy;
    B.zacznij(kw.z0 > 0.6 || kw.z1 > 0.6 ? 'estakady' : 'grunt', (kw.P0[0] + kw.P1[0]) / 2, (kw.P0[1] + kw.P1[1]) / 2);
    const i0 = B.v(a0[0], a0[1], z(a0), 0, 0, 1, uWsp ? uWsp[0] : sOf(a0), t0);
    const i1 = B.v(a1[0], a1[1], z(a1), 0, 0, 1, uWsp ? uWsp[0] : sOf(a1), t1);
    const i2 = B.v(c1[0], c1[1], z(c1), 0, 0, 1, uWsp ? uWsp[1] : sOf(c1), t1);
    const i3 = B.v(c0[0], c0[1], z(c0), 0, 0, 1, uWsp ? uWsp[1] : sOf(c0), t0);
    B.q(i0, i1, i2, i3);
    return [a0, a1, c1, c0];
  };
  // ściana wzdłuż kawałka na przesunięciu t: od zDolu do zGory (nad poziomem kawałka), normalna ku stronie `zn`
  const scianaWzdluz = (kw, t, zDol, zGora, zn, sa = 0, sb = 0, bezwzgl = false) => {
    const b = biegi[kw.bieg];
    const a = punktCiecia(kw, 0, t), c = punktCiecia(kw, 1, t);
    const A = [a[0] + b.ux * sa, a[1] + b.uy * sa], Cc = [c[0] - b.ux * sb, c[1] - b.uy * sb];
    const za = bezwzgl ? 0 : zKawalka(kw, A[0], A[1]), zc = bezwzgl ? 0 : zKawalka(kw, Cc[0], Cc[1]);
    B.zacznij(kw.z0 > 0.6 || kw.z1 > 0.6 ? 'estakady' : 'grunt', (kw.P0[0] + kw.P1[0]) / 2, (kw.P0[1] + kw.P1[1]) / 2);
    B.sciana(A[0], A[1], Cc[0], Cc[1], za + zDol, za + zGora, zc + zDol, zc + zGora, zn);
  };
  // pudło bariery wzdłuż kawałka między t0 a t1 (t0 < t1), wysokość h nad jezdnią; świecąca listwa na wierzchu
  const bariera = (kw, t0, t1, h, swiatlo) => {
    B.pedzel(R.bariera);
    scianaWzdluz(kw, t0, WYS.jezdnia, WYS.jezdnia + h, -1);
    scianaWzdluz(kw, t1, WYS.jezdnia, WYS.jezdnia + h, 1);
    B.pedzel(R.bariera);
    wstega(kw, t0, t1, WYS.jezdnia + h);
    if (swiatlo) { B.pedzel(R.swiatlo, swiatlo); const m = (t0 + t1) / 2; wstega(kw, m - 0.17, m + 0.17, WYS.jezdnia + h + 0.01); }
  };
  const linieSw = (klasa) => { const L = LINIE_SWIETLNE[klasa]; return L ? [L[0] * L[3], L[1] * L[3], L[2] * L[3], 0] : null; };

  for (const b of biegi) {
    const p = b.prof;
    const we = b.we, wz = b.wz, m = p.m;
    const nocDrogi = b.swiatlo;
    const lamp = p.brzeg === 'kraweznik' ? we + 1.0 : 0.0;
    const kraw = p.brzeg === 'kraweznik';
    const ls = linieSw(b.klasa);
    const ostatni = b.kawalki.length - 1;
    // chodniki (dane): linia krawężnika i linia zewnętrzna wzdłuż biegu, po obu stronach
    if (kraw) {
      for (const zn of [1, -1]) {
        const kr = [], zw = [];
        for (let q = 0; q <= ostatni; q++) {
          const kw = b.kawalki[q];
          if (q === 0) { kr.push(punktCiecia(kw, 0, zn * we)); zw.push(punktCiecia(kw, 0, zn * wz)); }
          kr.push(punktCiecia(kw, 1, zn * we)); zw.push(punktCiecia(kw, 1, zn * wz));
        }
        chodniki.push({ krawedz: b.e, bieg: b.id, strona: zn, kraweznik: kr.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]), zewn: zw.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]), szer: +(wz - we).toFixed(2), z: WYS.chodnik, klasa: b.klasa, strefa: b.strefa });
      }
    }
    b.kawalki.forEach((kw, q) => {
      const nadZiemia = Math.max(kw.z0, kw.z1);
      // — nawierzchnia
      B.pedzel(R.jezdnia, nocDrogi, lamp);
      if (kraw && m > 0) { wstega(kw, m, we, WYS.jezdnia); wstega(kw, -we, -m, WYS.jezdnia); } else wstega(kw, -we, we, WYS.jezdnia);
      if (kraw) {
        // pas środkowy zieleni z krawężnikami
        if (m > 0) {
          B.pedzel(R.zielen, nocDrogi, lamp);
          wstega(kw, -m, m, WYS.chodnik);
          B.pedzel(R.kraweznik);
          scianaWzdluz(kw, m, WYS.jezdnia, WYS.chodnik, 1); scianaWzdluz(kw, -m, WYS.jezdnia, WYS.chodnik, -1);
          if (q === 0 && kw.ciecie[0].s > 0.6) { B.zacznij('grunt', kw.P0[0], kw.P0[1]); const a = punktCiecia(kw, 0, -m), c = punktCiecia(kw, 0, m); B.sciana(a[0], a[1], c[0], c[1], WYS.jezdnia, WYS.chodnik, WYS.jezdnia, WYS.chodnik, -1); }
          if (q === ostatni && kw.ciecie[1].s > 0.6) { B.zacznij('grunt', kw.P1[0], kw.P1[1]); const a = punktCiecia(kw, 1, -m), c = punktCiecia(kw, 1, m); B.sciana(a[0], a[1], c[0], c[1], WYS.jezdnia, WYS.chodnik, WYS.jezdnia, WYS.chodnik, 1); }
        }
        // krawężniki, chodniki, lico zewnętrzne
        B.pedzel(R.kraweznik);
        scianaWzdluz(kw, we, WYS.jezdnia, WYS.chodnik, -1); scianaWzdluz(kw, -we, WYS.jezdnia, WYS.chodnik, 1);
        wstega(kw, we, we + 0.3, WYS.chodnik); wstega(kw, -we - 0.3, -we, WYS.chodnik);
        B.pedzel(R.chodnik, nocDrogi, lamp);
        wstega(kw, we + 0.3, wz, WYS.chodnik); wstega(kw, -wz, -we - 0.3, WYS.chodnik);
        B.pedzel(R.kraweznik);
        scianaWzdluz(kw, wz, 0, WYS.chodnik, 1, 0, 0, true); scianaWzdluz(kw, -wz, 0, WYS.chodnik, -1, 0, 0, true);
        // linie świetlne przy pasie środkowym (arterie, aleje)
        if (ls && m > 0 && (b.klasa === 'arteria' || b.klasa === 'aleja')) {
          B.pedzel(R.swiatlo, ls);
          wstega(kw, m + 0.25, m + 0.45, WYS.swiatlo); wstega(kw, -m - 0.45, -m - 0.25, WYS.swiatlo);
        }
      } else {
        // przekrój z barierami (autostrada, arteria w kole węzła)
        const swB = b.klasa === 'autostrada' ? linieSw('autostrada') : null;
        bariera(kw, -0.35, 0.35, 1.0, swB);
        if (!kw.bezBariery[0]) bariera(kw, we, we + 0.5, WYS.bariera, swB); else { B.pedzel(R.jezdnia, nocDrogi, lamp); wstega(kw, we, we + 0.5, WYS.jezdnia); }
        if (!kw.bezBariery[1]) bariera(kw, -we - 0.5, -we, WYS.bariera, swB); else { B.pedzel(R.jezdnia, nocDrogi, lamp); wstega(kw, -we - 0.5, -we, WYS.jezdnia); }
        // pomost: lico i spód
        if (nadZiemia > 0.4) {
          B.pedzel(R.beton);
          for (const zn of [1, -1]) {
            const t = zn * (we + 0.5);
            const a = punktCiecia(kw, 0, t), c = punktCiecia(kw, 1, t);
            const za = zKawalka(kw, a[0], a[1]), zc = zKawalka(kw, c[0], c[1]);
            B.zacznij('estakady', (kw.P0[0] + kw.P1[0]) / 2, (kw.P0[1] + kw.P1[1]) / 2);
            const da = za > 5 ? za - WYS.plytaEstakady : 0, dc = zc > 5 ? zc - WYS.plytaEstakady : 0;
            B.sciana(a[0], a[1], c[0], c[1], da, za + WYS.jezdnia, dc, zc + WYS.jezdnia, zn);
          }
          if (nadZiemia > 5) {
            const a = punktCiecia(kw, 0, -we - 0.5), a2 = punktCiecia(kw, 0, we + 0.5), c = punktCiecia(kw, 1, -we - 0.5), c2 = punktCiecia(kw, 1, we + 0.5);
            const zd = (pp) => zKawalka(kw, pp[0], pp[1]) - WYS.plytaEstakady;
            B.zacznij('estakady', (kw.P0[0] + kw.P1[0]) / 2, (kw.P0[1] + kw.P1[1]) / 2);
            const i = [a, a2, c2, c].map((pp) => B.v(pp[0], pp[1], zd(pp), 0, 0, -1));
            B.q(i[0], i[1], i[2], i[3]);
          }
        }
      }
      // — oznakowanie (bez skrzyżowań: przejście 1–5 m od cięcia, linie od 7,5 m)
      const L = kw.s1 - kw.s0 - kw.ciecie[0].s - kw.ciecie[1].s;
      const sa = kw.zebra[0] ? 7.5 : 0, sb = kw.zebra[1] ? 7.5 : 0;
      if (L > sa + sb + 1) {
        B.pedzel(R.kreska);
        for (let k = 1; k < p.n; k++) {
          const t = m + p.mi + p.w * k;
          wstega(kw, t - 0.075, t + 0.075, WYS.farba, sa, sb); wstega(kw, -t - 0.075, -t + 0.075, WYS.farba, sa, sb);
        }
        B.pedzel(R.farba);
        if (p.srodek === 'podwojna') { wstega(kw, 0.06, 0.18, WYS.farba, sa, sb); wstega(kw, -0.18, -0.06, WYS.farba, sa, sb); }
        if (p.srodek === 'przerywana') { B.pedzel(R.kreska); wstega(kw, -0.06, 0.06, WYS.farba, sa, sb); }
        if (!kraw) {
          B.pedzel(R.farba);
          const ti = m + p.mi - 0.25, to = m + p.mi + p.n * p.w + 0.15;
          wstega(kw, ti - 0.1, ti + 0.1, WYS.farba, sa, sb); wstega(kw, -ti - 0.1, -ti + 0.1, WYS.farba, sa, sb);
          // krawędź zewnętrzna: przy pasie zjazdu / włączenia przerywana
          B.pedzel(kw.bezBariery[0] ? R.kreska : R.farba); wstega(kw, to - 0.1, to + 0.1, WYS.farba, sa, sb);
          B.pedzel(kw.bezBariery[1] ? R.kreska : R.farba); wstega(kw, -to - 0.1, -to + 0.1, WYS.farba, sa, sb);
        }
      }
      // — przejścia dla pieszych i linie stopu
      for (const kon of [0, 1]) {
        if (!kw.zebra[kon]) continue;
        const sA = kon ? 0 : 1.0, sB = kon ? 1.0 : 0;
        const dl = kw.s1 - kw.s0 - kw.ciecie[0].s - kw.ciecie[1].s;
        if (dl < 6) continue;
        const zakresZebry = kon ? [dl - 5.0, 1.0] : [1.0, dl - 5.0];
        void sA; void sB;
        B.pedzel(R.zebra);
        const s1z = zakresZebry[0], s2z = zakresZebry[1];
        if (m > 0) { wstega(kw, m + 0.2, we - 0.3, WYS.farba, s1z, s2z, [0, 4]); wstega(kw, -we + 0.3, -m - 0.2, WYS.farba, s1z, s2z, [0, 4]); }
        else wstega(kw, -we + 0.3, we - 0.3, WYS.farba, s1z, s2z, [0, 4]);
        const J = listaPolaczen[kon ? b.jB : b.jA];
        const a = punktCiecia(kw, kon, -wz), c = punktCiecia(kw, kon, wz);
        const off = kon ? -3 : 3;
        przejscia.push({ polaczenie: J.id, wezel: J.wezel, krawedz: b.e, a: [+(a[0] + b.ux * off).toFixed(2), +(a[1] + b.uy * off).toFixed(2)], b: [+(c[0] + b.ux * off).toFixed(2), +(c[1] + b.uy * off).toFixed(2)] });
        if (kw.stop[kon]) {
          // linia stopu po stronie wjazdu (kon = 1 — ruch w przód, prawa strona: t < 0)
          B.pedzel(R.farba);
          const t0 = kon ? -we + 0.3 : m + 0.2, t1 = kon ? -m - 0.2 : we - 0.3;
          const s1l = kon ? dl - 6.4 : 5.9, s2l = kon ? 5.9 : dl - 6.4;
          wstega(kw, Math.min(t0, t1), Math.max(t0, t1), WYS.farba, s1l, s2l);
          const sr = punktCiecia(kw, kon, (t0 + t1) / 2);
          liniaStopu.push({ polaczenie: J.id, wezel: J.wezel, krawedz: b.e, x: +(sr[0] + b.ux * (kon ? -6.2 : 6.2)).toFixed(2), y: +(sr[1] + b.uy * (kon ? -6.2 : 6.2)).toFixed(2), kierunek: kon ? [b.ux, b.uy] : [-b.ux, -b.uy] });
        }
      }
      // — most nad wodą: lico, spód, balustrady, filar w nurcie
      if (kw.most && !b.estakada) {
        B.pedzel(R.beton);
        scianaWzdluz(kw, wz, -WYS.most, WYS.chodnik, 1); scianaWzdluz(kw, -wz, -WYS.most, WYS.chodnik, -1);
        const a = punktCiecia(kw, 0, -wz), a2 = punktCiecia(kw, 0, wz), c = punktCiecia(kw, 1, -wz), c2 = punktCiecia(kw, 1, wz);
        B.zacznij('grunt', (kw.P0[0] + kw.P1[0]) / 2, (kw.P0[1] + kw.P1[1]) / 2);
        const i = [a, a2, c2, c].map((pp) => B.v(pp[0], pp[1], -WYS.most, 0, 0, -1));
        B.q(i[0], i[1], i[2], i[3]);
        B.pedzel(R.beton);
        for (const zn of [1, -1]) {
          const t0 = zn > 0 ? wz - 0.35 : -wz, t1 = zn > 0 ? wz : -wz + 0.35;
          scianaWzdluz(kw, t0, WYS.chodnik, WYS.chodnik + 1.1, -1); scianaWzdluz(kw, t1, WYS.chodnik, WYS.chodnik + 1.1, 1);
          wstega(kw, t0, t1, WYS.chodnik + 1.1);
        }
        const mx = (kw.P0[0] + kw.P1[0]) / 2, my = (kw.P0[1] + kw.P1[1]) / 2;
        if (lad(mx, my) < -25 && kw.s1 - kw.s0 > 20) {
          B.zacznij('grunt', mx, my).pedzel(R.beton);
          B.pudlo(mx, my, WYS.dno, -WYS.most, b.ux, b.uy, 1.4, wz * 0.8);
        }
      }
    });
  }

  // łaty skrzyżowań: jezdnia, naroża chodników z krawężnikami, końce pasów środkowych
  for (const J of laty) {
    const { ram, naroza } = J.lata;
    const N = [J.x, J.y];
    const k = ram.length;
    let sw = null, swMoc = -1, weMaks = 0;
    for (const a of ram) { if (a.b.swiatlo[3] && a.b.swiatlo[0] + a.b.swiatlo[1] > swMoc) { swMoc = a.b.swiatlo[0] + a.b.swiatlo[1]; sw = a.b.swiatlo; } weMaks = Math.max(weMaks, a.we); }
    const nocLaty = sw ? [sw[0], sw[1], sw[2], -(weMaks + 10)] : null;
    const pkt = (a, s, t) => [N[0] + a.d[0] * s + a.n[0] * t, N[1] + a.d[1] * s + a.n[1] * t];
    const luk = (Cc, r, P, Q, wypukly = false) => {
      const a0 = Math.atan2(P[1] - Cc[1], P[0] - Cc[0]);
      let a1 = Math.atan2(Q[1] - Cc[1], Q[0] - Cc[0]);
      let d = a1 - a0;
      if (!wypukly) { while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; } else { d = mod2pi(d); }
      const n = Math.max(2, Math.ceil(Math.abs(d) / (10 * Math.PI / 180)));
      const out = [];
      for (let q = 1; q < n; q++) out.push([Cc[0] + Math.cos(a0 + d * q / n) * r, Cc[1] + Math.sin(a0 + d * q / n) * r]);
      return out;
    };
    const obwod = [];
    for (let i = 0; i < k; i++) {
      const a = ram[i];
      obwod.push(pkt(a, a.s, -a.we), pkt(a, a.s, a.we));
      const nr = naroza[i];
      if (nr.typ === 'luk') {
        obwod.push(nr.T1, ...luk(nr.C, nr.r, nr.T1, nr.T2), nr.T2);
      } else if (nr.typ === 'wypukly') {
        const bq = ram[nr.j];
        const P = pkt(a, 0, a.we), Q = pkt(bq, 0, -bq.we);
        obwod.push(P, ...luk(N, (a.we + bq.we) / 2, P, Q, true), Q);
      }
    }
    B.zacznij('grunt', N[0], N[1]).pedzel(R.jezdnia, nocLaty, 0);
    B.wachlarz(N[0], N[1], WYS.jezdnia, obwod, true, [0, 0]);
    // naroża chodników
    for (const nr of naroza) {
      const a = ram[nr.i], bq = ram[nr.j];
      const ka = a.b.prof.brzeg === 'kraweznik', kb = bq.b.prof.brzeg === 'kraweznik';
      if (!ka && !kb) continue;
      const Li = pkt(a, a.s, a.we), Loi = pkt(a, a.s, ka ? a.wz : a.we), Rj = pkt(bq, bq.s, -bq.we), Roj = pkt(bq, bq.s, kb ? -bq.wz : -bq.we);
      const nocCh = a.b.swiatlo;
      B.zacznij('grunt', N[0], N[1]);
      if (nr.typ === 'luk') {
        const lukP = luk(nr.C, nr.r, nr.T2, nr.T1);
        const brzegKr = [Rj, nr.T2, ...lukP, nr.T1, Li];
        const wiersz = nr.P ? [Loi, nr.P, Roj] : [Loi, Roj];
        const poly = [...wiersz, ...brzegKr];
        const sx0 = poly.reduce((s, q) => s + q[0], 0) / poly.length, sy0 = poly.reduce((s, q) => s + q[1], 0) / poly.length;
        const srodek = nr.P ? nr.P : [sx0, sy0];
        B.pedzel(R.chodnik, [nocCh[0], nocCh[1], nocCh[2], -(weMaks + 10)], 0);
        const obw = nr.P ? [Roj, ...brzegKr, Loi] : [...wiersz, ...brzegKr];
        B.wachlarz(srodek[0], srodek[1], WYS.chodnik, obw, !nr.P, [srodek[0] - N[0], srodek[1] - N[1]], obw.map((q) => [q[0] - N[0], q[1] - N[1]]));
        // krawężnik (lico ku jezdni)
        B.pedzel(R.kraweznik);
        for (let q = 1; q < brzegKr.length; q++) {
          const P = brzegKr[q - 1], Q = brzegKr[q];
          // normalna ku N (jezdnia): strona wyznaczona przez położenie N względem odcinka
          const zn = ((Q[0] - P[0]) * (N[1] - P[1]) - (Q[1] - P[1]) * (N[0] - P[0])) > 0 ? 1 : -1;
          B.sciana(P[0], P[1], Q[0], Q[1], WYS.jezdnia, WYS.chodnik, WYS.jezdnia, WYS.chodnik, zn);
        }
      } else if (nr.typ === 'prosty') {
        B.pedzel(R.chodnik, nocCh, 0);
        B.wachlarz((Li[0] + Roj[0]) / 2, (Li[1] + Roj[1]) / 2, WYS.chodnik, [Li, Loi, Roj, Rj], true);
        B.pedzel(R.kraweznik);
        const zn = ((Rj[0] - Li[0]) * (N[1] - Li[1]) - (Rj[1] - Li[1]) * (N[0] - Li[0])) > 0 ? 1 : -1;
        B.sciana(Li[0], Li[1], Rj[0], Rj[1], WYS.jezdnia, WYS.chodnik, WYS.jezdnia, WYS.chodnik, zn);
      } else {
        // wypukły (zewnętrze załamania): pierścień między łukiem krawężnika a łukiem zewnętrznym
        const P = pkt(a, 0, a.we), Q = pkt(bq, 0, -bq.we), Po = pkt(a, 0, a.wz), Qo = pkt(bq, 0, -bq.wz);
        const wew = [Li, P, ...luk(N, (a.we + bq.we) / 2, P, Q, true), Q, Rj];
        const zew = [Loi, Po, ...luk(N, (a.wz + bq.wz) / 2, Po, Qo, true), Qo, Roj];
        B.pedzel(R.chodnik, nocCh, 0);
        for (let q = 1; q < Math.min(wew.length, zew.length); q++) {
          const i0 = B.v(wew[q - 1][0], wew[q - 1][1], WYS.chodnik, 0, 0, 1), i1 = B.v(zew[q - 1][0], zew[q - 1][1], WYS.chodnik, 0, 0, 1);
          const i2 = B.v(zew[q][0], zew[q][1], WYS.chodnik, 0, 0, 1), i3 = B.v(wew[q][0], wew[q][1], WYS.chodnik, 0, 0, 1);
          B.q(i0, i1, i2, i3);
        }
        B.pedzel(R.kraweznik);
        for (let q = 1; q < wew.length; q++) {
          const P1 = wew[q - 1], Q1 = wew[q];
          const zn = ((Q1[0] - P1[0]) * (N[1] - P1[1]) - (Q1[1] - P1[1]) * (N[0] - P1[0])) > 0 ? 1 : -1;
          B.sciana(P1[0], P1[1], Q1[0], Q1[1], WYS.jezdnia, WYS.chodnik, WYS.jezdnia, WYS.chodnik, zn);
        }
      }
    }
  }

  // ── ŁĄCZNICE: pomost, bariery, lico, filary ──
  for (const L of lacznice) {
    const pts = L.pts;
    const n = pts.length;
    const sw = SWIATLA.autostrada, nocL = [sw[0] * sw[3], sw[1] * sw[3], sw[2] * sw[3], 40];
    const lsA = linieSw('autostrada');
    const H = LACZNICA.polowa;
    // styczne i normalne w punktach
    const tg = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; return norm(b[0] - a[0], b[1] - a[1]); });
    // strona głównej jezdni przy punkcie (bez bariery od tej strony)
    const bezB = pts.map((q, i) => {
      if (!L.glowna || !L.glowna[i]) return 0;
      const g = L.glowna[i], nn = obr(tg[i]);
      return (g[0] - q[0]) * nn[0] + (g[1] - q[1]) * nn[1] > 0 ? 1 : -1;
    });
    let s = 0;
    const sArr = [0];
    for (let i = 1; i < n; i++) { s += odl(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]); sArr.push(s); }
    const sTot = sArr[n - 1];
    // klin pasa: przy jezdni głównej pas zjazdu wyrasta z jej krawędzi (szerokość 0 → pełna na długości klina),
    // pas włączenia zwęża się do 0; krawędź od strony głównej stoi na krawędzi jezdni głównej
    const TK = KLIN_PASA[L.typ] || 50;
    const fk = sArr.map((sv, i) => (bezB[i] ? clamp(Math.min(sv, sTot - sv) / TK, 0, 1) : 1));
    const szcz = pts.map((q, i) => (bezB[i] && Number.isFinite(L.szczelina[i]) ? L.szczelina[i] : 0));
    // krawędzie jezdni łącznicy w punkcie: [dolna, górna] w osi t (+ — w lewo od kierunku jazdy)
    const kraw = pts.map((q, i) => {
      const zn = bezB[i];
      if (!zn) return [-H, H];
      const wew = zn * H, zew = zn * H - zn * 2 * H * fk[i];
      return zn > 0 ? [zew, wew] : [wew, zew];
    });
    const brzeg = (i, t) => { const nn = obr(tg[i]); return [pts[i][0] + nn[0] * t, pts[i][1] + nn[1] * t]; };
    for (let i = 1; i < n; i++) {
      const a = pts[i - 1], b = pts[i];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const warstwa = Math.max(a[2], b[2]) > 0.6 ? 'estakady' : 'grunt';
      // wstęga między przesunięciami (ta0, ta1) w punkcie i − 1 i (tb0, tb1) w punkcie i
      const quad2 = (ta0, ta1, tb0, tb1, zd, rodz, noc = null, pp = 0) => {
        B.zacznij(warstwa, mx, my).pedzel(rodz, noc, pp);
        const p0 = brzeg(i - 1, ta0), p1 = brzeg(i - 1, ta1), q1 = brzeg(i, tb1), q0 = brzeg(i, tb0);
        const v = [B.v(p0[0], p0[1], a[2] + zd, 0, 0, 1, sArr[i - 1], ta0), B.v(p1[0], p1[1], a[2] + zd, 0, 0, 1, sArr[i - 1], ta1), B.v(q1[0], q1[1], b[2] + zd, 0, 0, 1, sArr[i], tb1), B.v(q0[0], q0[1], b[2] + zd, 0, 0, 1, sArr[i], tb0)];
        B.q(v[0], v[1], v[2], v[3]);
      };
      const sciana2 = (ta, tb, z0a, z1a, z0b, z1b, zn, rodz) => {
        B.zacznij(warstwa, mx, my).pedzel(rodz);
        const p = brzeg(i - 1, ta), q = brzeg(i, tb);
        B.sciana(p[0], p[1], q[0], q[1], z0a, z1a, z0b, z1b, zn);
      };
      const [lA, hA] = kraw[i - 1], [lB, hB] = kraw[i];
      quad2(lA, hA, lB, hB, WYS.jezdnia, R.jezdnia, nocL, H + 0.5);
      const pelnaA = fk[i - 1] >= 1, pelnaB = fk[i] >= 1;
      for (const zn of [1, -1]) {
        const przyG = bezB[i] === zn && bezB[i - 1] === zn;
        // krawędź po tej stronie: zn > 0 — górna, zn < 0 — dolna
        const eA = zn > 0 ? hA : lA, eB = zn > 0 ? hB : lB;
        if (przyG) {
          // od strony głównej: malowany klin do krawędzi jezdni głównej (szczelina), na granicy klina linia ciągła
          if (szcz[i - 1] > 0.05 || szcz[i] > 0.05) {
            const kA0 = zn > 0 ? eA : eA - szcz[i - 1], kA1 = zn > 0 ? eA + szcz[i - 1] : eA;
            const kB0 = zn > 0 ? eB : eB - szcz[i], kB1 = zn > 0 ? eB + szcz[i] : eB;
            quad2(kA0, kA1, kB0, kB1, WYS.jezdnia, R.jezdnia, nocL, H + 0.5);
            quad2(kA0, kA1, kB0, kB1, WYS.farba, R.kreska);
          }
          if (pelnaA && pelnaB) quad2(Math.min(eA, eA - zn * 0.15), Math.max(eA, eA - zn * 0.15), Math.min(eB, eB - zn * 0.15), Math.max(eB, eB - zn * 0.15), WYS.farba, R.farba);
          continue;
        }
        // krawędź poza stykiem: linia, bariera i lico przy krawędzi jezdni łącznicy
        if (pelnaA && pelnaB) quad2(Math.min(eA - zn * 1.45, eA - zn * 1.3), Math.max(eA - zn * 1.45, eA - zn * 1.3), Math.min(eB - zn * 1.45, eB - zn * 1.3), Math.max(eB - zn * 1.45, eB - zn * 1.3), WYS.farba, R.farba);
        const tA0 = zn > 0 ? eA : eA - 0.5, tA1 = zn > 0 ? eA + 0.5 : eA, tB0 = zn > 0 ? eB : eB - 0.5, tB1 = zn > 0 ? eB + 0.5 : eB;
        sciana2(tA0, tB0, a[2] + WYS.jezdnia, a[2] + WYS.bariera, b[2] + WYS.jezdnia, b[2] + WYS.bariera, -1, R.bariera);
        sciana2(tA1, tB1, a[2] + WYS.jezdnia, a[2] + WYS.bariera, b[2] + WYS.jezdnia, b[2] + WYS.bariera, 1, R.bariera);
        quad2(tA0, tA1, tB0, tB1, WYS.bariera, R.bariera);
        if (lsA) quad2((tA0 + tA1) / 2 - 0.17, (tA0 + tA1) / 2 + 0.17, (tB0 + tB1) / 2 - 0.17, (tB0 + tB1) / 2 + 0.17, WYS.bariera + 0.01, R.swiatlo, lsA);
        if (Math.max(a[2], b[2]) > 0.3) {
          const da = a[2] > 5 ? a[2] - WYS.plytaEstakady : 0, db = b[2] > 5 ? b[2] - WYS.plytaEstakady : 0;
          sciana2(zn > 0 ? tA1 : tA0, zn > 0 ? tB1 : tB0, da, a[2] + WYS.jezdnia, db, b[2] + WYS.jezdnia, zn, R.beton);
        }
      }
      if (Math.min(a[2], b[2]) > 5) {
        B.zacznij('estakady', mx, my).pedzel(R.beton);
        const p0 = brzeg(i - 1, -H - 0.5), p1 = brzeg(i - 1, H + 0.5), q1 = brzeg(i, H + 0.5), q0 = brzeg(i, -H - 0.5);
        const v = [B.v(p0[0], p0[1], a[2] - WYS.plytaEstakady, 0, 0, -1), B.v(p1[0], p1[1], a[2] - WYS.plytaEstakady, 0, 0, -1), B.v(q1[0], q1[1], b[2] - WYS.plytaEstakady, 0, 0, -1), B.v(q0[0], q0[1], b[2] - WYS.plytaEstakady, 0, 0, -1)];
        B.q(v[0], v[1], v[2], v[3]);
      }
    }
    L.filary = [];
    for (let i = 0, nast = 15; i < n; i++) {
      if (sArr[i] < nast) continue;
      nast = sArr[i] + 32;
      const z = pts[i][2];
      if (z - WYS.plytaEstakady < 3.2 || bezB[i]) continue;
      B.zacznij('estakady', pts[i][0], pts[i][1]).pedzel(R.beton);
      B.pudlo(pts[i][0], pts[i][1], 0, z - WYS.plytaEstakady, tg[i][0], tg[i][1], 0.9, 0.9);
      L.filary.push([pts[i][0], pts[i][1]]);
    }
  }

  // ── FILARY ESTAKAD AUTOSTRAD ──
  const filary = [];
  const zajeteLacznica = (x, y, r) => lacznice.some((L) => L.pts.some((q) => Math.abs(q[0] - x) < 60 && Math.abs(q[1] - y) < 60 && odl(q[0], q[1], x, y) < LACZNICA.polowa + r));
  const kolizjaZJezdnia = (x, y, r) => {
    for (const kw of kratkaGrunt.wPunkcie(x, y)) {
      const b = biegi[kw.bieg];
      if (b.estakada && Math.max(kw.z0, kw.z1) > 3) continue;
      const d = odlOdOdcinka(x, y, kw.P0[0], kw.P0[1], kw.P1[0], kw.P1[1]);
      if (d < b.we + r) return true;
    }
    return false;
  };
  const rzadFilarow = new Map();
  for (const b of biegi) {
    if (!b.estakada) continue;
    // ciągła numeracja wzdłuż krawędzi: filar co ROZSTAW_FILAROW od węzła a krawędzi
    for (const kw of b.kawalki) {
      const sStart = Math.ceil(kw.s0 / ROZSTAW_FILAROW) * ROZSTAW_FILAROW;
      for (let s = sStart; s < kw.s1; s += ROZSTAW_FILAROW) {
        let ok = false, x = 0, y = 0, z = 0;
        for (const dS of [0, 9, -9, 16, -16]) {
          const ss = s + dS;
          if (ss < kw.s0 + 1 || ss > kw.s1 - 1) continue;
          x = b.ax + b.ux * ss; y = b.ay + b.uy * ss; z = zKawalka(kw, x, y);
          if (z - WYS.plytaEstakady < 4) break;
          if (kolizjaZJezdnia(x, y, 3) || zajeteLacznica(x, y, 4)) continue;
          ok = true; break;
        }
        if (!ok) continue;
        const klucz = `${Math.round(x)},${Math.round(y)}`;
        if (rzadFilarow.has(klucz)) continue;
        rzadFilarow.set(klucz, 1);
        const zg = z - WYS.plytaEstakady;
        B.zacznij('estakady', x, y).pedzel(R.beton);
        const off = Math.min(9, b.we * 0.45);
        for (const zn of [1, -1]) B.pudlo(x + b.nx * off * zn, y + b.ny * off * zn, 0, zg - 1.2, b.ux, b.uy, 1.1, 1.1);
        B.pudlo(x, y, zg - 1.2, zg, b.ux, b.uy, 1.2, b.we * 0.85, false);
        filary.push({ x: +x.toFixed(2), y: +y.toFixed(2), z: +zg.toFixed(2), rodzaj: 'autostrada' });
      }
    }
  }

  // ── KOLEJ MAGNETYCZNA: belka na estakadzie, filary, perony stacji ──
  // Przebieg: łuki na załamaniach (promień ≤ 80 m, najwyżej pół sąsiednich odcinków), próbki co ≤ 20 m. Wysokość toru
  // 24 m (plan: `kolej.h`); linia, która przecina linię o niższym numerze, mija ją garbem +8 m (dwa poziomy).
  const torKolei = [];
  const lsK = linieSw('kolej'), lsP = linieSw('peron');
  const zatoki = laty.map((J) => ({ x: J.x, y: J.y, r: J.cofniecie + 6 }));
  const przebiegKolei = (linia) => {
    let src = linia.punkty.map((q) => [q[0], q[1]]);
    if (linia.zamknieta && src.length > 2) src = src.concat([src[0]]);
    const pts = [src[0]];
    for (let i = 1; i < src.length - 1; i++) {
      const a = src[i - 1], b = src[i], c = src[i + 1];
      const d1 = norm(b[0] - a[0], b[1] - a[1]), d2 = norm(c[0] - b[0], c[1] - b[1]);
      const kat = Math.acos(clamp(d1[0] * d2[0] + d1[1] * d2[1], -1, 1));
      if (kat < 0.08) { pts.push(b); continue; }
      const l1 = odl(a[0], a[1], b[0], b[1]), l2 = odl(b[0], b[1], c[0], c[1]);
      const r = Math.min(80, Math.min(l1, l2) * 0.45 / Math.tan(kat / 2));
      const tdl = r * Math.tan(kat / 2);
      const P = [b[0] - d1[0] * tdl, b[1] - d1[1] * tdl], Q = [b[0] + d2[0] * tdl, b[1] + d2[1] * tdl];
      const nq = Math.max(2, Math.ceil(kat / (6 * Math.PI / 180)));
      for (let q = 0; q <= nq; q++) {
        const t = q / nq;
        pts.push([(1 - t) * (1 - t) * P[0] + 2 * (1 - t) * t * b[0] + t * t * Q[0], (1 - t) * (1 - t) * P[1] + 2 * (1 - t) * t * b[1] + t * t * Q[1]]);
      }
    }
    pts.push(src[src.length - 1]);
    const gest = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], L = odl(a[0], a[1], b[0], b[1]);
      if (L < 0.05) continue;
      const n = Math.max(1, Math.ceil(L / 20));
      for (let q = 1; q <= n; q++) gest.push([a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n]);
    }
    return { gest, cum: kumulacja(gest) };
  };
  const przebiegi = plan.kolej.linie.map((linia) => ({ linia, ...przebiegKolei(linia), garby: [] }));
  for (let a = 0; a < przebiegi.length; a++) {
    const A = przebiegi[a];
    for (let b = 0; b < a; b++) {
      const Bk = przebiegi[b];
      for (let i = 1; i < A.gest.length; i++) for (let j = 1; j < Bk.gest.length; j++) {
        const p = A.gest[i - 1], q = A.gest[i], r = Bk.gest[j - 1], t = Bk.gest[j];
        if (Math.max(p[0], q[0]) < Math.min(r[0], t[0]) || Math.min(p[0], q[0]) > Math.max(r[0], t[0]) || Math.max(p[1], q[1]) < Math.min(r[1], t[1]) || Math.min(p[1], q[1]) > Math.max(r[1], t[1])) continue;
        const den = (q[0] - p[0]) * (t[1] - r[1]) - (q[1] - p[1]) * (t[0] - r[0]);
        if (Math.abs(den) < 1e-9) continue;
        const u = ((r[0] - p[0]) * (t[1] - r[1]) - (r[1] - p[1]) * (t[0] - r[0])) / den;
        const v = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / den;
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        const c = Math.abs(((q[0] - p[0]) * (t[0] - r[0]) + (q[1] - p[1]) * (t[1] - r[1])) / ((odl(p[0], p[1], q[0], q[1]) * odl(r[0], r[1], t[0], t[1])) || 1));
        if (c > 0.94) continue;      // wspólny tor (równolegle) to nie skrzyżowanie
        A.garby.push(A.cum[i - 1] + (A.cum[i] - A.cum[i - 1]) * u);
      }
    }
  }
  const GARB = 8;
  for (const { linia, gest, cum, garby } of przebiegi) {
    const n = gest.length;
    if (n < 2) continue;
    const zS = cum.map((s) => { let g = 0; for (const sg of garby) g = Math.max(g, 1 - gladko(90, 340, Math.abs(s - sg))); return WYS.kolej + GARB * g; });
    const zW = (s) => { let k = 1; while (k < n - 1 && cum[k] < s) k++; const t = clamp((s - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1), 0, 1); return zS[k - 1] + (zS[k] - zS[k - 1]) * t; };
    const tg = gest.map((q, i) => { const a = gest[Math.max(0, i - 1)], b = gest[Math.min(n - 1, i + 1)]; return norm(b[0] - a[0], b[1] - a[1]); });
    const HB = 4.6, BK = WYS.belkaKolei;
    const brzeg = (i, t) => { const nn = obr(tg[i]); return [gest[i][0] + nn[0] * t, gest[i][1] + nn[1] * t]; };
    for (let i = 1; i < n; i++) {
      const mx = (gest[i - 1][0] + gest[i][0]) / 2, my = (gest[i - 1][1] + gest[i][1]) / 2;
      const p0 = brzeg(i - 1, -HB), p1 = brzeg(i - 1, HB), q1 = brzeg(i, HB), q0 = brzeg(i, -HB);
      const za = zS[i - 1], zb = zS[i];
      B.zacznij('estakady', mx, my).pedzel(R.tor);
      const v = [B.v(p0[0], p0[1], za, 0, 0, 1, cum[i - 1], -HB), B.v(p1[0], p1[1], za, 0, 0, 1, cum[i - 1], HB), B.v(q1[0], q1[1], zb, 0, 0, 1, cum[i], HB), B.v(q0[0], q0[1], zb, 0, 0, 1, cum[i], -HB)];
      B.q(v[0], v[1], v[2], v[3]);
      B.pedzel(R.beton);
      B.sciana(p1[0], p1[1], q1[0], q1[1], za - BK, za, zb - BK, zb, 1, cum[i - 1], cum[i]);
      B.sciana(p0[0], p0[1], q0[0], q0[1], za - BK, za, zb - BK, zb, -1, cum[i - 1], cum[i]);
      const u = [B.v(p0[0], p0[1], za - BK, 0, 0, -1), B.v(p1[0], p1[1], za - BK, 0, 0, -1), B.v(q1[0], q1[1], zb - BK, 0, 0, -1), B.v(q0[0], q0[1], zb - BK, 0, 0, -1)];
      B.q(u[0], u[1], u[2], u[3]);
      if (lsK) {
        B.pedzel(R.swiatlo, lsK);
        B.sciana(p1[0], p1[1], q1[0], q1[1], za - BK + 0.35, za - BK + 0.5, zb - BK + 0.35, zb - BK + 0.5, 1);
        B.sciana(p0[0], p0[1], q0[0], q0[1], za - BK + 0.35, za - BK + 0.5, zb - BK + 0.35, zb - BK + 0.5, -1);
      }
    }
    // filary: słup w pasie środkowym drogi pod belką (zieleń albo bariera), brama nad jezdnią bez pasa środkowego,
    // sam słup poza drogą; nie w łatach skrzyżowań ani na łącznicach
    const filaryLinii = [];
    for (let s = ROZSTAW_FILAROW_KOLEI / 2; s < cum[n - 1]; s += ROZSTAW_FILAROW_KOLEI) {
      let postaw = null;
      for (const dS of [0, 8, -8, 15, -15]) {
        const ss = clamp(s + dS, 0, cum[n - 1]);
        let k = 1; while (k < n - 1 && cum[k] < ss) k++;
        const t = (ss - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1);
        const x = gest[k - 1][0] + (gest[k][0] - gest[k - 1][0]) * t, y = gest[k - 1][1] + (gest[k][1] - gest[k - 1][1]) * t;
        if (zatoki.some((zq) => odl(x, y, zq.x, zq.y) < zq.r)) continue;
        if (zajeteLacznica(x, y, 3)) continue;
        let pod = null, pd = Infinity;
        for (const kw of kratkaGrunt.wPunkcie(x, y)) {
          const b = biegi[kw.bieg];
          if (b.estakada && Math.max(kw.z0, kw.z1) > 3) continue;
          const d = odlOdOdcinka(x, y, kw.P0[0], kw.P0[1], kw.P1[0], kw.P1[1]);
          if (d < b.wz && d < pd) { pd = d; pod = { kw, b, d }; }
        }
        postaw = { x, y, tg: tg[k], pod, z: zW(ss) - BK };
        const wPasieSrodkowym = pod && (pod.b.prof.brzeg === 'bariera' ? pod.d < 0.6 : pod.b.prof.m >= 2.5 && pod.d < pod.b.prof.m - 1.2);
        if (pod && pod.d < pod.b.we && !wPasieSrodkowym) {
          const b = pod.b;
          const sAx = (x - b.ax) * b.ux + (y - b.ay) * b.uy;
          postaw.brama = { ox: b.ax + b.ux * sAx, oy: b.ay + b.uy * sAx, ux: b.ux, uy: b.uy, nx: b.nx, ny: b.ny, w: b.we + 1.6 };
        }
        break;
      }
      if (!postaw) continue;
      const zD = postaw.z;
      B.zacznij('estakady', postaw.x, postaw.y).pedzel(R.beton);
      if (postaw.brama) {
        const g = postaw.brama;
        for (const zn of [1, -1]) B.pudlo(g.ox + g.nx * g.w * zn, g.oy + g.ny * g.w * zn, 0, zD, g.ux, g.uy, 0.8, 0.8);
        B.pudlo(g.ox, g.oy, zD - 1.6, zD, g.ux, g.uy, 1.0, g.w + 0.8, false);
        filaryLinii.push({ x: +g.ox.toFixed(2), y: +g.oy.toFixed(2), z: +zD.toFixed(2), rodzaj: 'brama' });
      } else {
        B.pudlo(postaw.x, postaw.y, 0, zD, postaw.tg[0], postaw.tg[1], 1.1, 1.1);
        B.pudlo(postaw.x, postaw.y, zD - 1.2, zD, postaw.tg[0], postaw.tg[1], 1.4, 3.6, false);
        filaryLinii.push({ x: +postaw.x.toFixed(2), y: +postaw.y.toFixed(2), z: +zD.toFixed(2), rodzaj: 'kolej' });
      }
    }
    filary.push(...filaryLinii);
    torKolei.push({ linia: linia.id, nazwa: linia.nazwa, punkty: gest.map(([x, y], i) => [+x.toFixed(2), +y.toFixed(2), +zS[i].toFixed(2)]) });
    // perony stacji tej linii
    for (const st of plan.kolej.stacje) {
      if (!st.linie.includes(linia.id)) continue;
      let bi = 0, bd = Infinity;
      for (let i = 0; i < n; i++) { const d = odl(gest[i][0], gest[i][1], st.x, st.y); if (d < bd) { bd = d; bi = i; } }
      if (bd > 60) continue;
      const [tx, ty] = tg[bi], [nx, ny] = obr(tg[bi]);
      const cx = gest[bi][0], cy = gest[bi][1], zT = zS[bi], zD = zT - BK;
      B.zacznij('estakady', cx, cy);
      for (const zn of [1, -1]) {
        const ox = cx + nx * zn * 8.6, oy = cy + ny * zn * 8.6;
        B.pedzel(R.peron, lsP ? [lsP[0] * 0.25, lsP[1] * 0.25, lsP[2] * 0.25, 14] : null, 4);
        B.pudlo(ox, oy, zD + 0.6, zT + 1.0, tx, ty, 100, 4.0, false);
        if (lsP) { B.pedzel(R.swiatlo, lsP); const ex = cx + nx * zn * 4.75, ey = cy + ny * zn * 4.75; B.pudlo(ex, ey, zT + 1.0, zT + 1.04, tx, ty, 100, 0.12); }
        B.pedzel(R.beton);
        for (let q = -80; q <= 80; q += 32) B.pudlo(ox + tx * q + nx * zn * 3.2, oy + ty * q + ny * zn * 3.2, zT + 1.0, zT + 7.4, tx, ty, 0.3, 0.3);
      }
      B.pedzel(R.dach);
      B.pudlo(cx, cy, zT + 7.4, zT + 7.9, tx, ty, 92, 13.5, false);
      if (lsP) { B.pedzel(R.swiatlo, lsP); for (const zn of [1, -1]) B.pudlo(cx + nx * zn * 13.6, cy + ny * zn * 13.6, zT + 7.45, zT + 7.75, tx, ty, 92, 0.1); }
    }
  }

  // ── POD ESTAKADAMI AUTOSTRAD w mieście: utwardzony pas (pomost 41,5 m na linii siatki do 70 m) zamiast trawy —
  //    pod drogami w poziomie gruntu (rysują się nad nim) i płytami bloków (wyżej)
  {
    const POL_PASA = 35, Z_PASA = 0.006;
    for (const b of biegi) {
      if (!b.estakada) continue;
      for (const kw of b.kawalki) {
        if (Math.min(kw.z0, kw.z1) < 5) continue;
        const mx = (kw.P0[0] + kw.P1[0]) / 2, my = (kw.P0[1] + kw.P1[1]) / 2;
        if (Math.hypot(mx, my) > promienObrysuZ(plan.obrys, mx, my)) continue;
        const nx = b.nx * POL_PASA, ny = b.ny * POL_PASA;
        const P = [[kw.P0[0] - nx, kw.P0[1] - ny], [kw.P1[0] - nx, kw.P1[1] - ny], [kw.P1[0] + nx, kw.P1[1] + ny], [kw.P0[0] + nx, kw.P0[1] + ny]];
        B.zacznij('grunt', mx, my).pedzel(R.chodnik);
        B.quadPoziomy(P, Z_PASA, [kw.s0, kw.s1, kw.s1, kw.s0], [-POL_PASA, -POL_PASA, POL_PASA, POL_PASA]);
      }
    }
  }

  // ── PŁYTY BLOKÓW I DZIAŁEK (neutralny grunt pod osiedla) ──
  const { N: NR, W: WR, uzycie, dzialka } = plan.oczka;
  const [ux, uy] = plan.siatka.u, [vx, vy] = plan.siatka.v;
  const [OU, OV] = plan.siatka.oczko;
  const osie = osiePlanu(plan);          // siatka gęsta: oczka w położeniach z szerokościami linii między blokami
  const U = Object.fromEntries(UZYCIA.map((n, k) => [n, k]));
  const rDrogi = plan.plac.rDrogi;
  const plytaW = (i, j) => {
    if (i < -NR || i > NR || j < -NR || j > NR) return 0;
    const k = (i + NR) * WR + (j + NR);
    const u = uzycie[k];
    if (u !== U.zabudowa && u !== U.dzialka && u !== U.cel) return 0;
    // oczko celu z planem stref: poza kręgiem pola jest resztą strefy nieregularnej (płyta po obrysie niżej)
    if (u === U.cel && plan.strefyZabudowy) return 0;
    const d = dzialka[k];
    if (d >= 0 && plan.dzialki[d].rodzaj === 'wezel') return 0;
    // nazwany park — zieleń; kosmodrom — utwardzona płyta lądowisk (jak plac)
    if (d >= 0 && plan.dzialki[d].rodzaj === 'park') return 4;
    if (d >= 0 && plan.dzialki[d].rodzaj === 'kosmodrom') return 5;
    const cx = osie.u.m(i) * ux + osie.v.m(j) * vx, cy = osie.u.m(i) * uy + osie.v.m(j) * vy;
    if (odl(cx, cy, C[0], C[1]) < rDrogi + 20) return 0;
    return u === U.cel ? 3 : u === U.dzialka ? 2 : 1;
  };
  const blok = (i) => Math.round(i / 3);
  const ULICA_POL = 13;
  for (let i = -NR; i <= NR; i++) for (let j = -NR; j <= NR; j++) {
    const rodzPl = plytaW(i, j);
    if (!rodzPl) continue;
    const margines = (di, dj) => (di ? blok(i + di) !== blok(i) : blok(j + dj) !== blok(j)) ? ULICA_POL : 0;
    const mL = margines(-1, 0), mR = margines(1, 0), mD = margines(0, -1), mG = margines(0, 1);
    const cu = osie.u.m(i), cv = osie.v.m(j);
    const u0 = cu - OU / 2 + mL, u1 = cu + OU / 2 - mR, v0 = cv - OV / 2 + mD, v1 = cv + OV / 2 - mG;
    const xy = (u, v) => [u * ux + v * vx, u * uy + v * vy];
    const P = [xy(u0, v0), xy(u1, v0), xy(u1, v1), xy(u0, v1)];
    const cx = (P[0][0] + P[2][0]) / 2, cy = (P[0][1] + P[2][1]) / 2;
    B.zacznij('grunt', cx, cy).pedzel(rodzPl === 3 ? R.pole : rodzPl === 2 ? R.dzialka : rodzPl === 4 ? R.park : rodzPl === 5 ? R.plac : R.plyta);
    B.quadPoziomy(P, WYS.plyta, P.map((q) => q[0]), P.map((q) => q[1]));
    // lica płyty tam, gdzie obok nie ma płyty (albo jest ulica)
    B.pedzel(R.kraweznik);
    const boki = [[0, 1, 0, -1, mD], [1, 2, 1, 0, mR], [2, 3, 0, 1, mG], [3, 0, -1, 0, mL]];
    for (const [a, b, di, dj, mm] of boki) {
      if (!mm && plytaW(i + di, j + dj)) continue;
      B.sciana(P[a][0], P[a][1], P[b][0], P[b][1], 0, WYS.plyta, 0, WYS.plyta, -1);
    }
  }
  // płyty STREF NIEREGULARNYCH (`plan.strefyZabudowy[].reszta` — część strefy w komórkach oczek bez kwartału:
  // kliny przy łuku ronda, przekątnej, polu celu, rzece, placu) po prawdziwym obrysie (łuk, nie schodki); krawężnik
  // tam, gdzie za krawędzią nie ma płyty oczka zabudowy (droga, pole, woda)
  for (const z of plan.strefyZabudowy || []) {
    if (!z.reszta) continue;
    const { pozycje: pz, indeksy: iz } = naTrojkaty(z.reszta, { tol: 0.05 });
    if (!iz.length) continue;
    B.zacznij('grunt', pz[0], pz[1]).pedzel(R.plyta);
    const baza = [];
    for (let q = 0; q < pz.length; q += 2) baza.push(B.v(pz[q], pz[q + 1], WYS.plyta, 0, 0, 1, pz[q], pz[q + 1]));
    for (let q = 0; q < iz.length; q += 3) B.t(baza[iz[q]], baza[iz[q + 1]], baza[iz[q + 2]]);
    B.pedzel(R.kraweznik);
    for (const pr of naWielokaty(z.reszta, { tol: 0.05 })) {
      const p = pr.p;
      for (let q = 0; q < p.length; q++) {
        const A = p[q], Bq = p[(q + 1) % p.length];
        const L = Math.hypot(Bq[0] - A[0], Bq[1] - A[1]);
        if (L < 0.05) continue;
        // na zewnątrz krawędzi (wnętrze po lewej): płyta oczka zabudowy / działki — bez lica
        const mx = (A[0] + Bq[0]) / 2 + ((Bq[1] - A[1]) / L) * 1.5, my = (A[1] + Bq[1]) / 2 - ((Bq[0] - A[0]) / L) * 1.5;
        if (wKsztalcie(z.ksztalt, mx, my)) {
          const o = oczkoW(plan, mx, my);
          if (plytaW(o.i, o.j)) continue;
        }
        B.sciana(A[0], A[1], Bq[0], Bq[1], 0, WYS.plyta, 0, WYS.plyta, -1);
      }
    }
  }
  // wyspy rond: elipsa wewnątrz pierścienia (oś pierścienia − pół pasa), zieleń na wysokości chodnika z krawężnikiem
  for (const r of plan.ronda || []) {
    const n = 48, a = r.a - r.pas / 2 - 0.5, b = r.b - r.pas / 2 - 0.5, c = Math.cos(r.obrot), sn = Math.sin(r.obrot);
    if (a < 8 || b < 8) continue;
    const obw = [];
    for (let q = 0; q < n; q++) { const t = (q / n) * Math.PI * 2, lx = Math.cos(t) * a, ly = Math.sin(t) * b; obw.push([r.x + lx * c - ly * sn, r.y + lx * sn + ly * c]); }
    B.zacznij('grunt', r.x, r.y).pedzel(R.park);
    B.wachlarz(r.x, r.y, WYS.chodnik, obw, true, [0, 0]);
    B.pedzel(R.kraweznik);
    for (let q = 0; q < n; q++) { const p0 = obw[q], p1 = obw[(q + 1) % n]; B.sciana(p0[0], p0[1], p1[0], p1[1], 0, WYS.chodnik, 0, WYS.chodnik, -1); }
  }
  // pola celów (krąg celu na płycie)
  for (const c of plan.cele) {
    const n = Math.max(24, Math.ceil(c.r / 12));
    const obw = [];
    for (let q = 0; q < n; q++) { const a = (q / n) * Math.PI * 2; obw.push([c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r]); }
    B.zacznij('grunt', c.x, c.y).pedzel(R.pole_rdzen);
    B.wachlarz(c.x, c.y, WYS.pole, obw, true, [0, 0]);
    B.pedzel(R.kraweznik);
    for (let q = 0; q < n; q++) { const a = obw[q], b = obw[(q + 1) % n]; B.sciana(a[0], a[1], b[0], b[1], 0, WYS.pole, 0, WYS.pole, -1); }
  }

  // ── PLAC CENTRALNY ──
  {
    const rIn = kapitol ? kapitol.r : 0;
    const rOut = rDrogi - 30;
    const swP = linieSw('plac');
    const nocPlac = [SWIATLA.centrum[0] * 0.4, SWIATLA.centrum[1] * 0.4, SWIATLA.centrum[2] * 0.4, 1000 + 64];   // latarnie placu w kratce 64 m
    const inneCele = plan.cele.filter((c) => c !== kapitol);
    // zewnętrzny brzeg placu: chodnik drogi placu (promień z przecięcia z jej osią — objazdy celów) albo pole celu obok
    const osPlacu = E.filter((e) => e.linia === -2).map((e) => [W[e.a].x, W[e.a].y, W[e.b].x, W[e.b].y]);
    const rZew = (kat) => {
      const dx = Math.cos(kat), dy = Math.sin(kat);
      let r = rOut;
      for (const [ax, ay, bx, by] of osPlacu) {
        const ex = bx - ax, ey = by - ay, den = dx * ey - dy * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = ((ax - C[0]) * ey - (ay - C[1]) * ex) / den, u = ((ax - C[0]) * dy - (ay - C[1]) * dx) / den;
        if (t > 0 && u >= 0 && u <= 1) r = Math.min(r, t - 31);
      }
      for (const c of inneCele) {
        // promień do pierwszego przecięcia z kołem celu (+ 8 m)
        const fx = C[0] - c.x, fy = C[1] - c.y, rr = c.r + 8;
        const bq = fx * dx + fy * dy, cq = fx * fx + fy * fy - rr * rr, d = bq * bq - cq;
        if (d > 0) { const t = -bq - Math.sqrt(d); if (t > 0) r = Math.min(r, t); }
      }
      return Math.max(rIn + 2, r);
    };
    const NK = 144;
    const kraw = Array.from({ length: NK }, (_, q) => rZew((q / NK) * Math.PI * 2));
    const pier = (f) => Array.from({ length: NK }, (_, q) => { const a = (q / NK) * Math.PI * 2, r = rIn + (kraw[q] - rIn) * f; return [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r]; });
    const kol = [0, 0.25, 0.5, 0.75, 1];
    for (let w = 1; w < kol.length; w++) {
      const A = pier(kol[w - 1]), Bp = pier(kol[w]);
      for (let q = 0; q < NK; q++) {
        const q2 = (q + 1) % NK;
        B.zacznij('grunt', (A[q][0] + Bp[q2][0]) / 2, (A[q][1] + Bp[q2][1]) / 2).pedzel(R.plac, nocPlac, 0);
        const v = [A[q], Bp[q], Bp[q2], A[q2]].map((pp) => B.v(pp[0], pp[1], WYS.chodnik, 0, 0, 1, pp[0] - C[0], pp[1] - C[1]));
        B.q(v[0], v[1], v[2], v[3]);
      }
    }
    const n = NK;
    // krawężnik zewnętrzny placu i świecący pierścień wokół kapitolu
    const zew = pier(1);
    for (let q = 0; q < n; q++) {
      const a = zew[q], b = zew[(q + 1) % n];
      B.zacznij('grunt', a[0], a[1]).pedzel(R.kraweznik);
      B.sciana(a[0], a[1], b[0], b[1], 0, WYS.chodnik, 0, WYS.chodnik, -1);
    }
    if (swP) {
      const rS = rIn + 22, w = 0.7;
      const okrag = (r) => Array.from({ length: n }, (_, q) => { const a = (q / n) * Math.PI * 2; return [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r]; });
      const A = okrag(rS - w), Bp = okrag(rS + w);
      for (let q = 0; q < n; q++) {
        const q2 = (q + 1) % n;
        B.zacznij('grunt', A[q][0], A[q][1]).pedzel(R.swiatlo, swP);
        const v = [A[q], Bp[q], Bp[q2], A[q2]].map((pp) => B.v(pp[0], pp[1], WYS.chodnik + 0.02, 0, 0, 1));
        B.q(v[0], v[1], v[2], v[3]);
      }
    }
  }

  // ── NABRZEŻE (płyta między drogą nabrzeżną a wodą) ──
  if (morze) {
    const tx = -sy, ty = sx;
    const wIn = dB - 123, wOut = dB;
    const Rr = plan.R * 1.25;
    for (let a = -Rr; a < Rr; a += 40) {
      const P = [[sx * wIn + tx * a, sy * wIn + ty * a], [sx * wOut + tx * a, sy * wOut + ty * a], [sx * wOut + tx * (a + 40), sy * wOut + ty * (a + 40)], [sx * wIn + tx * (a + 40), sy * wIn + ty * (a + 40)]];
      const mx = (P[0][0] + P[2][0]) / 2, my = (P[0][1] + P[2][1]) / 2;
      const rho = Math.hypot(mx, my) / promienObrysu(plan, mx, my);
      if (rho > 1.0 || fRzeki(mx, my) < 0) continue;
      B.zacznij('grunt', mx, my).pedzel(R.nabrzeze);
      B.quadPoziomy(P, WYS.nabrzeze, P.map((q) => q[0]), P.map((q) => q[1]));
      B.pedzel(R.sciana);
      B.sciana(P[1][0], P[1][1], P[2][0], P[2][1], WYS.woda - 0.4, WYS.nabrzeze, WYS.woda - 0.4, WYS.nabrzeze, -1);
    }
  }

  // ── TEREN I WODA (maska lądu; brzegi kanału i morza ze ścianą) ──
  if (!opcje.bezTerenu) {
    const ok = opcje.okno || { x0: -plan.R - 1600, y0: -plan.R - 1600, x1: plan.R + 1600, y1: plan.R + 1600 };
    const K = KAWALEK;
    for (let ix = Math.floor(ok.x0 / K); ix <= Math.floor(ok.x1 / K); ix++) for (let iy = Math.floor(ok.y0 / K); iy <= Math.floor(ok.y1 / K); iy++) {
      const x0 = ix * K, y0 = iy * K, x1 = x0 + K, y1 = y0 + K;
      const cx = x0 + K / 2, cy = y0 + K / 2;
      const fB = [fBrzegu(x0, y0), fBrzegu(x1, y0), fBrzegu(x1, y1), fBrzegu(x0, y1)];
      const fRs = fRzeki(cx, cy);
      const caloLad = Math.min(...fB) > 0 && fRs > K * 0.72;
      const caloWoda = Math.max(...fB) < 0;
      const rhoW = (x, y) => Math.hypot(x, y) / promienObrysu(plan, x, y);
      if (!caloLad) {
        // woda pod całym kawałkiem
        B.zacznij('grunt', cx, cy).pedzel(R.woda);
        B.quadPoziomy([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], WYS.woda, [x0, x1, x1, x0], [y0, y0, y1, y1]);
      }
      if (caloWoda) continue;
      const krok = caloLad ? 100 : 20;
      const n = K / krok;
      const f = [];
      for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) f.push(caloLad ? 1 : lad(x0 + a * krok, y0 + b * krok));
      const F = (a, b) => f[a * (n + 1) + b];
      // ziemia w obrysie miasta: BRUK (to, czego nie zajmuje zabudowa, droga, plac ani park — kliny przy drogach
      // ukośnych, polach celów, rzece); za obrysem teren (trawa, pola)
      const rodzajZiemi = (x, y) => (rhoW(x, y) < 1 ? R.bruk : R.teren);
      B.zacznij('grunt', cx, cy).pedzel(R.teren);
      const vT = (x, y) => B.v(x, y, WYS.teren, 0, 0, 1, x, y);
      B.p = 0;
      for (let a = 0; a < n; a++) {
        // przebiegi pełnych komórek lądu w wierszu → jeden czworokąt (komórki jednego rodzaju ziemi)
        let b = 0;
        while (b < n) {
          const pelna = (bb) => F(a, bb) > 0 && F(a + 1, bb) > 0 && F(a, bb + 1) > 0 && F(a + 1, bb + 1) > 0;
          const rodzajKom = (bb) => rodzajZiemi(x0 + (a + 0.5) * krok, y0 + (bb + 0.5) * krok);
          if (pelna(b)) {
            let b2 = b;
            const rz = rodzajKom(b);
            while (b2 + 1 < n && pelna(b2 + 1) && rodzajKom(b2 + 1) === rz && (caloLad || b2 - b < 24)) b2++;
            const xa = x0 + a * krok, xb = xa + krok, ya = y0 + b * krok, yb = y0 + (b2 + 1) * krok;
            B.pedzel(rz);
            B.p = rhoW((xa + xb) / 2, (ya + yb) / 2);
            const i0 = vT(xa, ya), i1 = vT(xb, ya), i2 = vT(xb, yb), i3 = vT(xa, yb);
            B.q(i0, i1, i2, i3);
            b = b2 + 1;
            continue;
          }
          // komórka brzegowa: kwadraty maszerujące (wielokąt lądu f > 0) + ściana brzegu
          const xa = x0 + a * krok, ya = y0 + b * krok;
          const cor = [[xa, ya, F(a, b)], [xa + krok, ya, F(a + 1, b)], [xa + krok, ya + krok, F(a + 1, b + 1)], [xa, ya + krok, F(a, b + 1)]];
          const poly = [];
          const brzegPkt = [];
          for (let q = 0; q < 4; q++) {
            const P = cor[q], Q = cor[(q + 1) % 4];
            if (P[2] > 0) poly.push([P[0], P[1]]);
            if ((P[2] > 0) !== (Q[2] > 0)) {
              const t = P[2] / (P[2] - Q[2]);
              const X = [P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t];
              poly.push(X); brzegPkt.push(X);
            }
          }
          if (poly.length >= 3) {
            B.pedzel(rodzajZiemi(xa + krok / 2, ya + krok / 2));
            B.p = rhoW(xa, ya);
            const ids = poly.map(([x, y]) => vT(x, y));
            for (let q = 1; q < ids.length - 1; q++) B.t(ids[0], ids[q], ids[q + 1]);
            if (brzegPkt.length === 2) {
              // ściana ku wodzie: normalna w stronę malejącego f
              const [P, Q] = brzegPkt;
              const mx = (P[0] + Q[0]) / 2, my = (P[1] + Q[1]) / 2;
              const gx = lad(mx + 1, my) - lad(mx - 1, my), gy = lad(mx, my + 1) - lad(mx, my - 1);
              const zn = ((Q[0] - P[0]) * -gy - (Q[1] - P[1]) * -gx) > 0 ? 1 : -1;
              B.pedzel(R.sciana);
              B.sciana(P[0], P[1], Q[0], Q[1], WYS.woda - 0.4, WYS.teren, WYS.woda - 0.4, WYS.teren, zn);
            }
          }
          b++;
        }
      }
    }
  }

  // ── WIADUKTY: prześwit nad drogą w poziomie gruntu (dane do testu i do brył) ──
  const wiadukty = [];
  for (const m of plan.mosty) {
    if (m.typ !== 'wiadukt') continue;
    const e = E[m.krawedz];
    if (!e) continue;
    const zG = zAutostrady(e, m.x, m.y);
    const eD = E[m.pod];
    const zD = eD && eD.klasa === 'autostrada' ? zAutostrady(eD, m.x, m.y) : 0;
    wiadukty.push({ x: m.x, y: m.y, krawedz: m.krawedz, pod: m.pod, klasa: m.klasa, klasaPod: m.klasaPod, zGory: +zG.toFixed(2), zDolu: +zD.toFixed(2), przeswit: +(zG - WYS.plytaEstakady - zD).toFixed(2) });
  }

  const kawalki = B.wynik();
  return {
    wersja: WERSJA_GRUNTU,
    kawalek: KAWALEK,
    kawalki,
    pasy, laczniki, chodniki, przejscia, liniaStopu, filary, torKolei, wiadukty,
    lacznice: lacznice.map((L) => ({ typ: L.typ, wezel: L.wezel, pas: L.pas, punkty: L.pts.map((q) => q.map((v) => +v.toFixed(2))) })),
    polaczenia: listaPolaczen.map((J) => ({ id: J.id, x: +J.x.toFixed(2), y: +J.y.toFixed(2), wezel: J.wezel, poziom: J.poziom, typ: J.typ, ramion: J.ramiona.length, cofniecie: +J.cofniecie.toFixed(2) })),
    liczby: {
      trojkaty: B.trojkaty, odrzucone: B.odrzucone, kawalki: kawalki.length,
      wierzcholki: kawalki.reduce((s, k) => s + k.pozycje.length / 3, 0),
      biegi: biegi.length, kawalkiDrog: kawalkiWszystkie.length, laty: laty.length,
      pasy: pasy.length, laczniki: laczniki.length, lacznice: lacznice.length, filary: filary.length, przejscia: przejscia.length
    }
  };
}

/** Promień obrysu planu [m] w kierunku (x, y) (64 promienie). */
function promienObrysu(plan, x, y) {
  let t = Math.atan2(y, x) / (Math.PI * 2);
  t = (t - Math.floor(t)) * 64;
  const k0 = Math.floor(t) % 64, k1 = (k0 + 1) % 64, f = t - Math.floor(t);
  return plan.obrys[k0] * (1 - f) + plan.obrys[k1] * f;
}

export { PRZESWIT_MIN, WYS };
