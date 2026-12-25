// STATKI USTĘPUJĄ WIELKIEMU OKRĘTOWI (czyste: bez three, DOM i okna). Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md, część „Ruch”.
//
// Ruch w ringu to wzór z czasu (`ruchRingu21.js`). Tutaj powstają małe poprawki na tym wzorze: o ile statek się spóźnia (DS), o ile zszedł
// w bok (DB), o ile w górę albo w dół (DZ) i z jaką prędkością się to zmienia. Liczy je tylko rdzeń, krok po kroku; obraz dostaje je migawką.
//
// CO ROBI STATEK, gdy okręt jedzie na kurs kolizyjny (przewidywanie na `horyzont` sekund naprzód):
//   1. schodzi ze szlaku tyle, ile trzeba, w granicach swojego korytarza (`ruchRingu21.js: granice`), i mija okręt: w bok, a gdy z boku
//      nie ma miejsca albo bliżej jest nad czy pod okręt, w pionie. Frachtowce nigdy w obu kierunkach naraz (`KORYTARZ`, kolumny);
//   2. jeśli nie zdąży albo nie ma miejsca, hamuje przed okrętem i czeka; statki za nim też stają, w odstępie;
//   3. jeśli i to nie pomoże, zostaje uderzony: rdzeń go rozbija (`wybij`) i jego miejsca nie zajmuje nikt, dopóki gracz je widzi.
// Potem statek wraca na szlak i nadrabia spóźnienie. Statek, którego poprawka zeszła do zera, znów jest samym wzorem.
//
//   const U = utworzUstepowanie21(R);
//   U.przeszkoda(k, …) dla każdego dużego okrętu, od najbliższego szlakom; U.stan.ile — tylu ruch ustępuje, U.stan.wszystkie — tyle ich jest; R.WE = czas po kroku i miejsce gracza;  n = U.krok(dt);
import { LINIA_RUCHU, LINII, PROSTE, STATKI_RUCHU, ZAPIS, ZASIEG_RUCHU, liniaKlucza } from './ruchRingu21.js';
import { STANOWISKA_G, SZLAKI_BRAM_21, odbiorBramy21, odcinekBram21, pozycjaNaWlocie21 } from './bramy21.js';

export const USTEPOWANIE_21 = Object.freeze({
  horyzont: 14,           // [s] tak daleko naprzód statek ocenia tor okrętu
  zasieg: 12000,          // [m] z tak daleka zaczyna ustępować (285 m/s wobec okrętu 500 m/s to 9 km w 12 s)
  zapasZ: 45, zapasX: 45, // [m] w pionie i wzdłuż między kadłubami
  luz: 40,                // [m] między statkami w kolejce
  dogania: .25,           // o tyle szybciej niż zwykle statek nadrabia spóźnienie
  spokoj: 1.2,            // [s] po minięciu, zanim wróci na szlak
  zator: 10,              // tylu stojących na szlaku: dalsze statki tędy nie jadą
  brzeg: 1.02,            // krotność zasięgu rysowania, za którą wolno wycofać statek z ruchu
  pamiec: 30              // [s] najkrócej tyle miejsce po uderzonym statku jest puste
});
/** Osiągi statku [m/s², m/s]: hamowanie, rozbieg, najszybciej w bok (w pionie `pion` tej liczby), rozbieg w bok, zapas w bok [m]. */
const OSIAGI = Object.freeze([
  { b: 110, a: 45, vb: 75, ab: 45, bok: 30 }, { b: 70, a: 30, vb: 48, ab: 26, bok: 40 }, { b: 60, a: 25, vb: 42, ab: 22, bok: 45 },
  { b: 1, a: 1, vb: 0, ab: 1, bok: 0 }, { b: 50, a: 20, vb: 30, ab: 15, bok: 50 }, { b: 70, a: 30, vb: 45, ab: 25, bok: 40 }, { b: 110, a: 45, vb: 75, ab: 45, bok: 30 }
].map((q) => Object.freeze(q)));
const PION = .85;
/** Czym statek mija okręt. */
const TRYB = Object.freeze({ BRAK: 0, LEWO: 1, PRAWO: 2, GORA: 3, DOL: 4 });

/** Najwięcej okrętów, które ruch zna (zderza się z każdym), ilu z nich ustępuje (pierwszym na liście) i liczb na okręt: s, bok, z, cos, sin kursu, połowy pudła (3), prędkość (3). */
export const MAKS_PRZESZKOD = 48, USTEPUJE = 12, POLA_PRZESZKODY = 11;

export function utworzUstepowanie21(R) {
  const U = USTEPOWANIE_21, Z = R.zapisy, { DS, DV, DB, DVB, DZ, DVZ, RT, STAN, KL } = Z, o = R.orbita, N = DS.length;
  const P = new Float64Array(MAKS_PRZESZKOD * POLA_PRZESZKODY), IDX = new Int32Array(R.S.length), VN = new Float64Array(R.S.length), MIJA = new Uint8Array(N), CZEKA = new Float64Array(N), STOI = new Int32Array(LINII);
  const stan = { ile: 0, wszystkie: 0, ustepuja: 0, stoja: 0, wybite: 0 }, cel = { d2: 0 }, odcinek = {};
  // wynik oceny: chwila zetknięcia [s], co okręt zajmie w przekroju szlaku (w lewo od–do, w górę od–do), najszybciej wzdłuż, czy uciekać do przodu
  // i jak szybko okręt przesuwa się w poprzek szlaku i w pionie
  const T = Float64Array.of(Infinity, 0, 0, 0, 0, Infinity, 0, 0, 0);

  /** Okręt `k`: miejsce i kurs w osiach ringu, połowy pudła wzdłuż, w poprzek i w górę, prędkość [s, bok, z]. */
  function przeszkoda(k, s, bok, z, kurs, hx, hy, hz, vs, vb, vz) {
    const q = k * POLA_PRZESZKODY; P[q] = s; P[q + 1] = bok; P[q + 2] = z; P[q + 3] = Math.cos(kurs); P[q + 4] = Math.sin(kurs); P[q + 5] = hx; P[q + 6] = hy; P[q + 7] = hz; P[q + 8] = vs; P[q + 9] = vb; P[q + 10] = vz;
  }

  /** Czy któryś okręt będzie w ciągu horyzontu na wysokości `z0` … `z1` i w pasie `b0` … `b1` od osi kanału. */
  function grozi(z0, z1, b0, b1) {
    for (let k = 0, n = Math.max(stan.ile, stan.wszystkie); k < n; k++) {
      const q = k * POLA_PRZESZKODY, z = P[q + 2], b = P[q + 1], dz = P[q + 10] * U.horyzont, db = P[q + 9] * U.horyzont, h = P[q + 7] + U.zapasZ, w = P[q + 5] + 200;
      if (Math.max(z, z + dz) + h > z0 && Math.min(z, z + dz) - h < z1 && Math.max(b, b + db) + w > b0 && Math.min(b, b + db) - w < b1) return true;
    }
    return false;
  }
  const calaLinia = (l) => (l < 2 ? ZASIEG_RUCHU.kanal[2] : l < PROSTE ? ZASIEG_RUCHU.promy : SZLAKI_BRAM_21[l - LINIA_RUCHU.FRACHT_BRAM].zasieg);
  /** Linie, które trzeba liczyć: zagrożone, z zapisami i te, których wysokość zmienia objazd wyrzutni albo rampy. */
  function wybierzLinie() {
    const C = R.CZYNNE, przerwa = o.przerwa ? R.WE[1] - o.obwod * Math.round((R.WE[1] - 153 * o.krok) / o.obwod) : 0, rampa = o.przerwa ? R.WE[1] - o.obwod * Math.round((R.WE[1] - 1004 * o.krok) / o.obwod) : 0, objazd = !!o.przerwa && (przerwa > 138 * o.krok && przerwa < 168 * o.krok || rampa > 990 * o.krok && rampa < 1018 * o.krok);
    for (let l = 0; l < PROSTE; l++) { const L = R.linie[l]; C[l] = objazd || grozi(L.z - 45, L.z + 50, -2200, 2200) ? 1 : 0; }
    for (let i = 0; i < 2; i++) { const z = SZLAKI_BRAM_21[i].z; C[LINIA_RUCHU.FRACHT_BRAM + i] = grozi(z - 40, z + 50, -2500, 40000) ? 1 : 0; }
    C[LINIA_RUCHU.ODPRAWA] = grozi(-500, -415, 2500, 12000) ? 1 : 0; C[LINIA_RUCHU.DWORZEC] = 1; C[LINIA_RUCHU.POCHYLNIE] = grozi(-480, -170, 1500, 4300) ? 1 : 0;
    C[LINIA_RUCHU.PARKING] = grozi(-845, 760, 5200, 16500) ? 1 : 0;      // łoża i korytarz przylotów z kosmosu
    if (Z.licz.zapisow) for (let r = 0; r < N; r++) if (STAN[r]) C[liniaKlucza(Z.RK[r])] = 1;
    for (let l = 0; l < LINII; l++) R.ZASIEG[l] = l < PROSTE || l === LINIA_RUCHU.FRACHT_BRAM || l === LINIA_RUCHU.PROMY_BRAM ? STOI[l] >= U.zator ? 1.15 * calaLinia(l) : U.zasieg : 5000;
  }

  /**
   * Ocena statku `i` na prostej przy prędkości `v` i zejściu ze szlaku (db, dz): wynik w T. Okręt to prostokąt w przekroju szlaku,
   * zebrany z chwil, w których mija statek wzdłuż. Grozi, gdy zajmie sam szlak albo miejsce, w którym statek jest teraz.
   */
  function ocena(i, v, db, dz) {
    const t = STATKI_RUCHU[R.TYP[i]], os = OSIAGI[R.TYP[i]], c = Math.cos(R.KAT[i]), sn = Math.sin(R.KAT[i]), zs = R.Z[i] - dz + (t.z0 + t.z1) / 2, hs = (t.z1 - t.z0) / 2;
    T[0] = Infinity; T[1] = T[2] = T[3] = T[4] = 0; T[5] = Infinity; T[6] = 0;
    for (let k = 0; k < stan.ile; k++) {
      const q = k * POLA_PRZESZKODY, dx = P[q] - R.S[i], dy = P[q + 1] - R.BOK[i], X = dx * c + dy * sn, Y = db + dy * c - dx * sn, wx = P[q + 8] * c + P[q + 9] * sn, wy = P[q + 9] * c - P[q + 8] * sn;
      const cd = Math.abs(P[q + 3] * c + P[q + 4] * sn), sd = Math.abs(P[q + 4] * c - P[q + 3] * sn), AX = P[q + 5] * cd + P[q + 6] * sd + t.pol + U.zapasX, AY = P[q + 5] * sd + P[q + 6] * cd + t.szer + os.bok, AZ = P[q + 7] + hs + U.zapasZ;
      const rv = wx - v, Zw = P[q + 2] - zs, vz = P[q + 10]; let a = 0, b = U.horyzont;
      if (Math.abs(rv) < 1) { if (Math.abs(X) >= AX) continue; } else { const t1 = (-AX - X) / rv, t2 = (AX - X) / rv; a = Math.max(a, Math.min(t1, t2)); b = Math.min(b, Math.max(t1, t2)); }
      if (a >= b) continue;
      // okręt, który dopiero schodzi na wysokość statku: liczy się chwila, w której się tam pojawi
      const lz = Math.min(0, dz), hz = Math.max(0, dz);
      if (Math.abs(vz) < 1) { if (Zw + AZ <= lz || Zw - AZ >= hz) continue; } else { const t1 = (lz - AZ - Zw) / vz, t2 = (hz + AZ - Zw) / vz; a = Math.max(a, Math.min(t1, t2)); b = Math.min(b, Math.max(t1, t2)); if (a >= b) continue; }
      const e = Math.min(b, a + 5), y0 = Y + wy * a, y1 = Y + wy * e, lo = Math.min(y0, y1) - AY, hi = Math.max(y0, y1) + AY, z0 = Zw + vz * a, z1 = Zw + vz * e, dol = Math.min(z0, z1) - AZ, gora = Math.max(z0, z1) + AZ;
      if (lo >= Math.max(0, db) || hi <= Math.min(0, db)) continue;
      if (db > lo && db < hi && dz > dol && dz < gora) {
        // statek, który jest już obok, nad albo pod okrętem, nie wycofa się: hamowanie tylko by go tam zostawiło, więc ucieka do przodu
        if (X > AX - U.zapasX) { const gap = X - AX + Math.min(0, wx) * v / os.b; T[5] = Math.min(T[5], Math.max(0, wx) + Math.sqrt(1.6 * os.b * Math.max(0, gap))); } else T[6] = 1;
      }
      if (a < T[0]) { T[0] = a; T[1] = lo - 6; T[2] = hi + 6; T[3] = dol - 6; T[4] = gora + 6; T[7] = wy; T[8] = vz; }
    }
  }
  /** Ile sekund trwa przesunięcie o `e` metrów z najwyższą prędkością `v` i rozbiegiem `a`. */
  const trwa = (e, v, a) => Math.min(e / v + v / a, 2 * Math.sqrt(e / a));
  const doplata = (w) => (w > 0 ? Math.min(12, .3 * w) : Math.min(6, -.15 * w));
  /** Dokąd ma zejść statek, który mija okręt sposobem `m`: przy krawędzi zajętego prostokąta albo z powrotem na szlak, gdy ten jest wolny. */
  function cel1(lo, hi, m, dodatni) { return m === dodatni ? (lo >= 0 ? 0 : Math.max(0, hi)) : hi <= 0 ? 0 : Math.min(0, lo); }

  /** Czy okręt `k` za `t` sekund dotyka statku o kursie `kat` w miejscu (s, bok, z). */
  function dotyka(k, t, s, bok, z, kat, typ) {
    const q = k * POLA_PRZESZKODY, m = STATKI_RUCHU[typ], dz = P[q + 2] + P[q + 10] * t - z - (m.z0 + m.z1) / 2; if (Math.abs(dz) > P[q + 7] + (m.z1 - m.z0) / 2 + U.zapasZ) return false;
    const c = Math.cos(kat), sn = Math.sin(kat), dx = P[q] + P[q + 8] * t - s, dy = P[q + 1] + P[q + 9] * t - bok, cd = Math.abs(P[q + 3] * c + P[q + 4] * sn), sd = Math.abs(P[q + 4] * c - P[q + 3] * sn);
    return Math.abs(dx * c + dy * sn) < P[q + 5] * cd + P[q + 6] * sd + m.pol + U.zapasX && Math.abs(dy * c - dx * sn) < P[q + 5] * sd + P[q + 6] * cd + m.szer + 30;
  }
  /** Zakręt przy bramie: tor statku jest łukiem, więc sprawdzamy go chwila po chwili. Wynik — jak daleko [m] do zetknięcia. */
  function naLuku(i, v) {
    const l = R.LINIA[i], q = odcinekBram21(odcinek, o, R.BRAMA[i], SZLAKI_BRAM_21[l - LINIA_RUCHU.FRACHT_BRAM]), vt = Math.max(v, .5 * R.VW[i]);
    for (let t = 0; t <= 9; t += .5) { const w = pozycjaNaWlocie21(cel, q, R.DROGA[i] + vt * t); for (let k = 0; k < stan.ile; k++) if (dotyka(k, t, w.s, w.bok, w.z, w.kat, R.TYP[i])) return vt * t; }
    return Infinity;
  }

  /** Ruch jednej osi z ograniczonym rozbiegiem: W = [miejsce, prędkość, cel, najszybciej, rozbieg, granice]. Za granicą wraca pełnym tempem. */
  const W = new Float64Array(7);
  function sun(dt) {
    const e = W[2] - W[0], chce = (e > 0 ? 1 : -1) * Math.min(W[3], Math.sqrt(1.4 * W[4] * Math.abs(e)), 2.5 * Math.abs(e)); let v = W[1] + Math.max(-W[4] * dt, Math.min(W[4] * dt, chce - W[1])), x = W[0] + v * dt;
    if (x > W[6]) { x = Math.max(W[6], W[0] - W[3] * dt); v = Math.min(0, v); } else if (x < W[5]) { x = Math.min(W[5], W[0] + W[3] * dt); v = Math.max(0, v); }
    W[0] = x; W[1] = v;
  }

  /** Statki jednego szlaku od czoła: decyzja i całkowanie poprawek. */
  function szlak(od, ile, dt) {
    for (let j = od + 1; j < od + ile; j++) { const v = IDX[j], d = R.DROGA[v]; let k = j - 1; while (k >= od && R.DROGA[IDX[k]] < d) { IDX[k + 1] = IDX[k]; k--; } IDX[k + 1] = v; }
    let przed = -1;
    for (let j = od; j < od + ile; j++) {
      const i = IDX[j], l = R.LINIA[i], typ = R.TYP[i], os = OSIAGI[typ], v0 = R.VW[i]; let r = R.REK[i];
      const v = r >= 0 ? v0 + DV[r] : v0, db = r >= 0 ? DB[r] : 0, dz = r >= 0 ? DZ[r] : 0, vz = PION * os.vb, az = PION * os.ab; let vT = v0, bok = 0, pion = 0, m = r >= 0 ? MIJA[r] : 0, luk = false;
      if (r >= 0) vT += Math.max(-.1 * v0, Math.min(U.dogania * v0, -.25 * DS[r]));
      if (l >= PROSTE) { const q = odcinekBram21(odcinek, o, R.BRAMA[i], SZLAKI_BRAM_21[l - LINIA_RUCHU.FRACHT_BRAM]), d = R.DROGA[i]; luk = d < q.zakret + 200 || d > q.l - q.zakret - 9 * v0; }
      T[0] = Infinity; R.granice(i); const g0 = R.GR[0], g1 = R.GR[1], g2 = R.GR[2], g3 = R.GR[3];
      if (luk) { const D = naLuku(i, v); if (D < Infinity) vT = Math.min(vT, Math.sqrt(1.6 * os.b * Math.max(0, D - 30))); m = TRYB.BRAK; }
      else {
        ocena(i, v, db, dz);
        if (T[0] < Infinity) {
          const lo = T[1], hi = T[2], dol = T[3], gora = T[4], wL = hi <= g1, wP = lo >= g0, wG = gora <= g3, wD = dol >= g2;
          const mozna = m === TRYB.LEWO ? wL : m === TRYB.PRAWO ? wP : m === TRYB.GORA ? wG : m === TRYB.DOL ? wD : false;
          if (!mozna) {
            // Najszybsze zejście z tych, na które jest miejsce. Okręt, który sam się przesuwa, zaraz zajmie sąsiednie miejsce, stąd dopłata [s],
            // największa za ucieczkę w stronę, w którą on leci.
            // Frachtowiec, który zszedł w bok, nie nurkuje, a nurkujący nie schodzi w bok: poza kolumną spotkałby promy.
            const ciezki = l < 2 || l === LINIA_RUCHU.FRACHT_BRAM; let naj = Infinity; m = TRYB.BRAK;
            if (!(ciezki && Math.abs(dz) > 12)) { if (wL) { const x = trwa(Math.abs(hi - db), os.vb, os.ab) + doplata(T[7]); if (x < naj) { naj = x; m = TRYB.LEWO; } } if (wP) { const x = trwa(Math.abs(lo - db), os.vb, os.ab) + doplata(-T[7]); if (x < naj) { naj = x; m = TRYB.PRAWO; } } }
            if (!(ciezki && Math.abs(db) > 25)) { if (wG) { const x = trwa(Math.abs(gora - dz), vz, az) + doplata(T[8]); if (x < naj) { naj = x; m = TRYB.GORA; } } if (wD) { const x = trwa(Math.abs(dol - dz), vz, az) + doplata(-T[8]); if (x < naj) { naj = x; m = TRYB.DOL; } } }
          }
          if (m === TRYB.LEWO || m === TRYB.PRAWO) { bok = cel1(lo, hi, m, TRYB.LEWO); pion = db > lo && db < hi ? dz : 0; }
          else if (m === TRYB.GORA || m === TRYB.DOL) { pion = cel1(dol, gora, m, TRYB.GORA); bok = dz > dol && dz < gora ? db : 0; }
          else { pion = dz; bok = g1 - hi > lo - g0 ? g1 : g0; if (Math.abs(dz) > 12) bok = db; }      // nie ma dokąd: jak najdalej od środka okrętu
          const potrzeba = Math.max(trwa(Math.abs(bok - db), os.vb, os.ab), trwa(Math.abs(pion - dz), vz, az));
          if (m === TRYB.BRAK || potrzeba > T[0] - .3) vT = T[5] < Infinity ? Math.min(vT, T[5]) : T[6] ? 1.25 * v0 : vT;
        } else m = TRYB.BRAK;
      }
      if (przed >= 0) { const gap = R.DROGA[przed] - R.DROGA[i] - STATKI_RUCHU[R.TYP[przed]].pol - STATKI_RUCHU[typ].pol, vp = VN[przed]; vT = Math.min(vT, gap < U.luz * .5 ? .8 * vp : Math.sqrt(vp * vp + 1.6 * os.b * Math.max(0, gap - U.luz))); }
      przed = i; VN[i] = v;
      if (r < 0) {
        if (vT >= v0 - .5 && Math.abs(bok) < .5 && Math.abs(pion) < .5) continue;
        KL[0] = R.KLUCZ[i]; r = Z.zapis(); if (r < 0) continue;
        R.REK[i] = r; CZEKA[r] = 0;
      }
      // chwila spokoju po minięciu, zanim statek wróci na szlak
      if (T[0] < Infinity) { CZEKA[r] = U.spokoj; MIJA[r] = m; } else if (CZEKA[r] > 0) { CZEKA[r] -= dt; bok = db; pion = dz; } else MIJA[r] = TRYB.BRAK;
      let nv = v + Math.max(-os.b * dt, Math.min(os.a * dt, vT - v)); if (nv < 0) nv = 0;
      DV[r] = nv - v0; DS[r] += DV[r] * dt; VN[i] = nv;
      W[0] = db; W[1] = DVB[r]; W[2] = bok; W[3] = os.vb; W[4] = os.ab; W[5] = g0; W[6] = g1; sun(dt); const nb = W[0], vb = W[1]; DB[r] = nb; DVB[r] = vb;
      W[0] = dz; W[1] = DVZ[r]; W[2] = pion; W[3] = vz; W[4] = az; W[5] = g2; W[6] = g3; sun(dt); const nz = W[0], wz = W[1]; DZ[r] = nz; DVZ[r] = wz;
      if (nv < .25 * v0) { STOI[l]++; stan.stoja++; }
      stan.ustepuja++;
      if (Math.abs(DS[r]) < .05 && Math.abs(DV[r]) < .2 && Math.abs(nb) < .05 && Math.abs(vb) < .1 && Math.abs(nz) < .05 && Math.abs(wz) < .1 && T[0] === Infinity) { R.REK[i] = -1; Z.zwolnij(r); }
    }
  }

  /** Stanowiska w bramach: statek przejeżdża między dwoma postojami, więc przed okrętem po prostu staje. DS i DV są tu w sekundach. */
  function odprawa(i, dt) {
    let r = R.REK[i]; const tempo = r >= 0 ? 1 + DV[r] : 1, t0 = R.DROGA[i], j = R.NR[i], q = odcinekBram21(odcinek, o, R.BRAMA[i], SZLAKI_BRAM_21[0]), vt = Math.max(.6, tempo); let stoj = false;
    for (let t = 0; t <= 6 && !stoj; t += .5) { const w = odbiorBramy21(cel, q.id, j, t0 + vt * t); for (let k = 0; k < stan.ile && !stoj; k++) stoj = dotyka(k, t, q.a + w.x, STANOWISKA_G[j], w.z, w.kat, R.TYP[i]); }
    if (r < 0) { if (!stoj) return; KL[0] = R.KLUCZ[i]; r = Z.zapis(); if (r < 0) return; R.REK[i] = r; }
    const chce = stoj ? 0 : DS[r] < 0 ? 1 + Math.min(.15, -.25 * DS[r]) : 1, n = Math.max(0, tempo + Math.max(-1.2 * dt, Math.min(.6 * dt, chce - tempo)));
    DV[r] = n - 1; DS[r] += DV[r] * dt; stan.ustepuja++; if (n < .25) stan.stoja++;
    if (!stoj && DS[r] > -.01 && Math.abs(DV[r]) < .01) { R.REK[i] = -1; Z.zwolnij(r); }
  }

  const pelny = (l, typ) => (l < 2 ? ZASIEG_RUCHU.kanal[typ] : l <= LINIA_RUCHU.PROMY_BRAM ? calaLinia(l) : l === LINIA_RUCHU.ODPRAWA ? ZASIEG_RUCHU.odprawa : l === LINIA_RUCHU.PARKING ? ZASIEG_RUCHU.parkingi : ZASIEG_RUCHU.dworzec);
  /** Dalej niż tyle nikt nie widzi żadnego statku linii `l`: dopiero tam zapis może zniknąć, a statek wrócić na miejsce ze wzoru. */
  const zaKadrem = (l) => 1.1 * (l <= LINIA_RUCHU.PROMY_BRAM ? calaLinia(l) : pelny(l, 0));

  /** Zator: statek, który dopiero dojeżdża z daleka, wypada z ruchu, zanim ktoś go zobaczy. Inaczej kolejka rosłaby bez końca. */
  function wycofaj(n) {
    for (let i = 0; i < n; i++) {
      const l = R.LINIA[i]; if (R.REK[i] >= 0 || STOI[l] < U.zator || l === LINIA_RUCHU.ODPRAWA || l >= LINIA_RUCHU.DWORZEC) continue;
      const z = U.brzeg * pelny(l, R.TYP[i]); if (R.D2[i] < z * z) continue;
      // tylko nadjeżdżające: te po drugiej stronie okrętu odjeżdżają i nikomu nie zawadzają
      const c = Math.cos(R.KAT[i]), sn = Math.sin(R.KAT[i]); if ((R.WE[1] - R.S[i]) * c + (R.WE[2] - R.BOK[i]) * sn < 0) continue;
      KL[0] = R.KLUCZ[i]; const r = Z.zapis(); if (r < 0) return; STAN[r] = ZAPIS.POMINIETY; RT[r] = R.WE[0]; R.REK[i] = r;
    }
  }
  /** Zapisy, których nikt już nie zobaczy: statek i jego miejsce ze wzoru są poza zasięgiem rysowania. */
  function sprzataj(n) {
    for (let i = 0; i < n; i++) {
      const r = R.REK[i]; if (r < 0 || STAN[r] !== ZAPIS.ZYWY) continue;
      const z = zaKadrem(R.LINIA[i]); if (R.D2[i] > z * z && Z.dalekoWzoru(r) > z * z) { R.REK[i] = -1; Z.zwolnij(r); }
    }
    let wybite = 0;
    for (let r = 0; r < N; r++) {
      if (STAN[r] === ZAPIS.PUSTY) continue;
      if (STAN[r] === ZAPIS.ZYWY) { if (Z.WIDAC[r] !== Z.licz.znak && R.WE[0] - RT[r] > 1) Z.zwolnij(r); else if (Z.WIDAC[r] === Z.licz.znak) RT[r] = R.WE[0]; continue; }      // szlak się skończył (objazd wyrzutni)
      const l = liniaKlucza(Z.RK[r]), wiek = R.WE[0] - RT[r], z = zaKadrem(l);
      if (STAN[r] === ZAPIS.WYBITY) wybite++;
      if (wiek < 0 || wiek > (STAN[r] === ZAPIS.WYBITY ? U.pamiec : 2) && Z.dalekoWzoru(r) > z * z) Z.zwolnij(r);
    }
    stan.wybite = wybite;
  }

  /**
   * Krok rdzenia: `R.WE` ma już czas PO kroku i miejsce gracza (droga bez skoku o okrążenie), okręty są w `przeszkoda`. Decyzje idą
   * z miejsc z końca poprzedniego kroku. Zwraca liczbę statków w `R` po kroku.
   */
  const jedzie = (i) => R.REK[i] < 0 || STAN[R.REK[i]] === ZAPIS.ZYWY;      // rozbity po ostatnim kroku jeszcze stoi na liście
  function krok(dt) {
    const n0 = R.stan.n; stan.ustepuja = stan.stoja = 0; STOI.fill(0);
    for (let i = 0; i < n0; i++) if (R.LINIA[i] === LINIA_RUCHU.ODPRAWA && jedzie(i)) odprawa(i, dt);
    // szlaki: każda linia, a w bramach każdy odcinek osobno
    for (let l = 0; l <= LINIA_RUCHU.PROMY_BRAM; l++) {
      if (!R.CZYNNE[l]) continue;
      let m = 0; for (let i = 0; i < n0; i++) if (R.LINIA[i] === l && jedzie(i)) IDX[m++] = i;
      if (!m) continue;
      if (l < PROSTE) { szlak(0, m, dt); continue; }
      // odcinki bram: najwyżej kilka, więc wystarczy zebrać je po kolei na początek listy
      for (let od = 0; od < m; ) { const g = R.BRAMA[IDX[od]]; let k = od + 1; for (let j = od + 1; j < m; j++) if (R.BRAMA[IDX[j]] === g) { const t = IDX[j]; IDX[j] = IDX[k]; IDX[k++] = t; } szlak(od, k - od, dt); od = k; }
    }
    const zawsze = R.stan.zawszeZapisy; R.stan.zawszeZapisy = true; wybierzLinie(); const n = R.zbierz(); R.stan.zawszeZapisy = zawsze;
    wycofaj(n); if (Z.licz.zapisow) sprzataj(n); else stan.wybite = 0;
    return n;
  }

  /** Statek `i` rozbity: znika z ruchu, jego miejsce zostaje puste, dopóki gracz je widzi. */
  function wybij(i) { KL[0] = R.KLUCZ[i]; const r = Z.zapis(); if (r < 0) return false; STAN[r] = ZAPIS.WYBITY; RT[r] = R.WE[0]; R.REK[i] = r; return true; }
  /** Pchnięcie statku `i` [m/s]: wzdłuż jego szlaku, w lewo od niego i w górę. */
  function pchnij(i, wzdluz, bok, pion = 0) {
    let r = R.REK[i]; if (r < 0) { KL[0] = R.KLUCZ[i]; r = Z.zapis(); if (r < 0) return; R.REK[i] = r; MIJA[r] = 0; CZEKA[r] = 0; }
    DV[r] = Math.max(-R.VW[i], Math.min(.6 * R.VW[i], DV[r] + wzdluz)); DVB[r] = Math.max(-120, Math.min(120, DVB[r] + bok)); DVZ[r] = Math.max(-80, Math.min(80, DVZ[r] + pion));
  }
  function wyczysc() { R.wyczysc(); STOI.fill(0); stan.ustepuja = stan.stoja = stan.wybite = 0; }

  return { stan, P, przeszkoda, krok, wybij, pchnij, wyczysc, STOI, OSIAGI };
}
