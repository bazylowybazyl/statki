// Paliwo z rozbitych zbiorników bazy piratów, które NIE zapłonęły (prośba użytkownika 2026-11-12: „rozwalone zbiorniki paliwa, w które nikt nie strzelił
// i nie zapłonęły — muszą dać w bezwładność paliwo”). Czysty model: stałe, wzory i wzorzec CPU, bez three i DOM. Kernele GPU (paliwo.js) liczą te same wzory.
//
// Zbiornik to REZERWUAR z wyrwą, nie płyn w środku: wnętrza nikt nie widzi, więc porcji w środku nie ma. Płyn ma własny pęd (prędkość i obrót zbiornika
// sprzed chwili, `tauPlynu`), poziom w kierunku pozornego ciążenia (g − przyspieszenie zbiornika) i budżet porcji z objętości wnętrza.
// Węzeł ściany zbiornika z zerwanymi wiązaniami (brzeg wyrwy) wylewa porcje, jeśli leży pod poziomem płynu; węzeł, który zginął, oddaje od razu swój udział.
// Wylot: ciśnienie par (wrzenie w próżni) plus słup płynu nad wyrwą (Torricelli z pozornego ciążenia). Porcja leci dalej sama w polu sceny (solver.gPole),
// rozpada się na krople, część wrze (para, mgiełka), reszta zamarza, a o skałę i grunt rozbryzguje się koroną.

export const ZB_MAX = 4;
export const PROBKI = 128;
export const KROPLE_NA_PORCJE = 6;

export const PALIWO = Object.freeze({
  wypelnienie: 0.85, // ułamek objętości wnętrza z płynem
  objPorcji: 32000, // [j³] objętość jednej porcji (kula r ≈ 19,7 j.)
  vPary: 160, // [j./s] wylot w nieważkości: samo ciśnienie par płynu wrzącego w próżni
  vWylotMax: 1600, // [j./s]
  rozrzutWylotu: 0.3, // ± ułamek prędkości wylotu (struga rozciąga się i rwie na bryły)
  stozekWylotu: 0.18, // rozrzut kierunku wylotu (struga zwarta, rozpad robi wrzenie dalej)
  tauPlynu: 0.25, // [s] ściany ciągną płyn za zbiornikiem z tą stałą: na uderzeniu płyn leci dalej z prędkością sprzed niego
  tauPrzysp: 0.1, // [s] wygładzenie przyspieszenia zbiornika (drgania węzłów)
  minUtrata: 2, // węzeł brzegu wyrwy: tyle zerwanych wiązań (jedno pęka czasem od samego ciężaru)
  niewazkosc: 0.25, // |g pozorne| / g poniżej: płyn nie ma dna, moczy ścianę z prawdopodobieństwem równym wypełnieniu
  maxUdzial: 4, // porcji z jednego węzła, który zginął
  paraWyrwy: 0.04, // prawdopodobieństwo kłębu pary z węzła brzegu wyrwy na krok (para ucieka także nad poziomem płynu)
  // Porcja w locie
  zycie: 40, // [s] bezpiecznik: porcja, która nic nie trafiła
  odparowanie: 0.35, // ułamek masy, który wrze w pierwszych chwilach (reszta stygnie i zamarza)
  tauWrzenia: 0.8, // [s]
  tauZamarzania: 2.5, // [s] od tej chwili kropla jest szronem, nie płynem
  vRozlotu: 70, // [j./s] krople rozbitej porcji rozchodzą się z tą prędkością i hamują (para ucieka)
  tauRozlotu: 0.9, // [s]
  tauBryly: 0.6, // [s] przez tyle porcja wygląda jak jedna bryła płynu, potem pęka na krople
  brylaWzrost: 1.5, // krople bryły większe o tyle (nachodzą na siebie: struga ciągła przy wyrwie)
  duzeBryly: 0.12, // ułamek porcji ~2 razy większych (bryły w strudze)
  paraCo: 12, // kroków między kłębami pary jednej porcji w czasie wrzenia (z prawdopodobieństwem paraSzansa)
  paraSzansa: 0.4,
  // Rozbryzg o skałę i grunt
  zycieRozbryzgu: 2.5, // [s]
  odbicie: 0.06, // ułamek prędkości ku powierzchni, który wraca
  poslizg: 0.55, // ułamek prędkości stycznej, który zostaje
  vKorony: 0.18, // korona: krople rozchodzą się po powierzchni z tym ułamkiem prędkości uderzenia
  koronaMax: 420, // [j.] najdalej tyle od miejsca uderzenia
  kroplaKorony: 0.5, // kropla korony mniejsza o tyle (rozlana warstwa i bryzgi)
  paraUderzenia: [800, 3000], // [j./s] od tej prędkości uderzenia coraz więcej płynu paruje w błysku
  paraRozbryzgu: 0.35, // ułamek porcji, które przy rozbryzgu puszczają kłąb pary (losowej wielkości, z rozrzutem)
});

const popcnt = (x) => { x >>>= 0; let c = 0; while (x) { x &= x - 1; c++; } return c; };

/** Grubość ściany i płyt zbiornika jak budujPaliwo w scenaBazy.js. */
export function scianyZbiornika(dx) { return { sc: Math.max(60, 2 * dx), pl: 2 * dx }; }

/** Objętość wnętrza walca zbiornika { r, z0, z1 } [j³]. */
export function objetoscWnetrza(zb, dx) {
  const { sc, pl } = scianyZbiornika(dx);
  const r = Math.max(0, zb.r - sc), h = Math.max(0, zb.z1 - zb.z0 - 2 * pl);
  return Math.PI * r * r * h;
}

/** Budżet porcji zbiornika: wypełnienie × wnętrze / objętość porcji. */
export function budzetPorcji(zb, dx, op = PALIWO) { return Math.round((op.wypelnienie * objetoscWnetrza(zb, dx)) / op.objPorcji); }

/**
 * Ruch sztywny z próbek węzłów (najmniejsze kwadraty, ten sam rachunek co kZbiornik): środek, prędkość środka, prędkość kątowa.
 * pos, vel: tablice [x, y, z] (Float64Array albo zwykłe), zywe: indeksy żywych próbek. Bez próbek: null.
 */
export function ruchSztywny(pos, vel, zywe) {
  const n = zywe.length;
  if (!n) return null;
  let cx = 0, cy = 0, cz = 0, vx = 0, vy = 0, vz = 0;
  for (const i of zywe) { cx += pos[3 * i]; cy += pos[3 * i + 1]; cz += pos[3 * i + 2]; vx += vel[3 * i]; vy += vel[3 * i + 1]; vz += vel[3 * i + 2]; }
  cx /= n; cy /= n; cz /= n; vx /= n; vy /= n; vz /= n;
  let a11 = 0, a12 = 0, a13 = 0, a22 = 0, a23 = 0, a33 = 0, lx = 0, ly = 0, lz = 0;
  for (const i of zywe) {
    const rx = pos[3 * i] - cx, ry = pos[3 * i + 1] - cy, rz = pos[3 * i + 2] - cz;
    const ux = vel[3 * i] - vx, uy = vel[3 * i + 1] - vy, uz = vel[3 * i + 2] - vz;
    const r2 = rx * rx + ry * ry + rz * rz;
    a11 += r2 - rx * rx; a22 += r2 - ry * ry; a33 += r2 - rz * rz;
    a12 -= rx * ry; a13 -= rx * rz; a23 -= ry * rz;
    lx += ry * uz - rz * uy; ly += rz * ux - rx * uz; lz += rx * uy - ry * ux;
  }
  const om = rozwiaz3(a11, a12, a13, a22, a23, a33, lx, ly, lz);
  return { c: [cx, cy, cz], v: [vx, vy, vz], om };
}

/** Układ 3 × 3 symetryczny z regularyzacją ε · ślad (próbki w linii). Wzór z dopełnień, jak w kernelu. */
export function rozwiaz3(a11, a12, a13, a22, a23, a33, bx, by, bz) {
  const e = 1e-4 * (a11 + a22 + a33) + 1e-9;
  a11 += e; a22 += e; a33 += e;
  const c11 = a22 * a33 - a23 * a23, c12 = a13 * a23 - a12 * a33, c13 = a12 * a23 - a13 * a22;
  const c22 = a11 * a33 - a13 * a13, c23 = a12 * a13 - a11 * a23, c33 = a11 * a22 - a12 * a12;
  const det = a11 * c11 + a12 * c12 + a13 * c13;
  const id = 1 / det;
  return [(c11 * bx + c12 * by + c13 * bz) * id, (c12 * bx + c22 * by + c23 * bz) * id, (c13 * bx + c23 * by + c33 * bz) * id];
}

/** Stan płynu zbiornika na start (zbiornik stoi). */
export function nowyStanZbiornika() {
  return { zainic: false, c: [0, 0, 0], v: [0, 0, 0], vPop: [0, 0, 0], a: [0, 0, 0], vf: [0, 0, 0], omf: [0, 0, 0], gApp: [0, 0, -1], gAppL: 0, pMin: 0, pMax: 0, poziom: 0, wyp: 0 };
}

/**
 * Krok płynu zbiornika (wzorzec kZbiornik): ruch sztywny z próbek, wygładzone przyspieszenie, pęd płynu (ściany ciągną go z `tauPlynu`, pole działa na płyn
 * tak samo jak na zbiornik), pozorne ciążenie, zasięg próbek wzdłuż niego i poziom płynu z wypełnienia.
 * ruch: wynik ruchSztywny, g: pole w środku [x, y, z], pozostalo: porcji w rezerwuarze, budzet: budżet startowy.
 */
export function krokZbiornika(s, ruch, g, dt, pozostalo, budzet, pos, zywe, op = PALIWO) {
  const kA = 1 - Math.exp(-dt / op.tauPrzysp), kF = 1 - Math.exp(-dt / op.tauPlynu);
  if (!s.zainic) {
    s.zainic = true;
    for (let a = 0; a < 3; a++) { s.vPop[a] = ruch.v[a]; s.vf[a] = ruch.v[a]; s.a[a] = 0; s.omf[a] = ruch.om[a]; }
  }
  for (let a = 0; a < 3; a++) {
    const aChw = (ruch.v[a] - s.vPop[a]) / dt;
    s.a[a] += (aChw - s.a[a]) * kA;
    s.vf[a] += g[a] * dt + (ruch.v[a] - s.vf[a]) * kF;
    s.omf[a] += (ruch.om[a] - s.omf[a]) * kF;
    s.vPop[a] = ruch.v[a];
    s.c[a] = ruch.c[a];
    s.v[a] = ruch.v[a];
    s.gApp[a] = g[a] - s.a[a];
  }
  const gl = Math.hypot(...s.gApp);
  s.gAppL = gl;
  const d = gl > 1e-6 ? s.gApp.map((x) => x / gl) : [0, 0, -1];
  let pMin = Infinity, pMax = -Infinity;
  for (const i of zywe) {
    const p = (pos[3 * i] - s.c[0]) * d[0] + (pos[3 * i + 1] - s.c[1]) * d[1] + (pos[3 * i + 2] - s.c[2]) * d[2];
    if (p < pMin) pMin = p;
    if (p > pMax) pMax = p;
  }
  s.pMin = pMin; s.pMax = pMax;
  s.wyp = budzet > 0 ? (op.wypelnienie * Math.max(0, pozostalo)) / budzet : 0;
  s.poziom = pMax - s.wyp * (pMax - pMin);
  s.kier = d;
  return s;
}

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Wylot w punkcie ściany x (wzorzec kKrawedz): mokrość 0…1 (płyn sięga tego miejsca), prędkość wylotu [j./s] i kierunek na zewnątrz.
 * Pod poziomem wylot z ciśnienia par i słupa płynu (v² = vPary² + 2 |g pozorne| · głębokość), w nieważkości płyn moczy ścianę z prawdopodobieństwem wypełnienia.
 */
export function wylot(s, x, g0, dx, op = PALIWO) {
  const r = [x[0] - s.c[0], x[1] - s.c[1], x[2] - s.c[2]];
  const d = s.kier ?? [0, 0, -1];
  const p = r[0] * d[0] + r[1] * d[1] + r[2] * d[2];
  const wetKier = smoothstep(s.poziom - dx, s.poziom + dx, p);
  const m = Math.min(1, s.gAppL / (op.niewazkosc * g0));
  const mokro = s.wyp > 0 ? s.wyp + (wetKier - s.wyp) * m : 0;
  const gleb = Math.max(0, p - s.poziom);
  const v = Math.min(op.vWylotMax, Math.sqrt(op.vPary * op.vPary + 2 * s.gAppL * gleb));
  const rl = Math.hypot(...r) || 1;
  return { mokro, v, n: [r[0] / rl, r[1] / rl, r[2] / rl] };
}

/** Prędkość porcji z punktu x ściany: pęd płynu + obrót płynu × ramię + wylot na zewnątrz. */
export function predkoscPorcji(s, x, w) {
  const r = [x[0] - s.c[0], x[1] - s.c[1], x[2] - s.c[2]];
  const o = s.omf;
  return [
    s.vf[0] + o[1] * r[2] - o[2] * r[1] + w.n[0] * w.v,
    s.vf[1] + o[2] * r[0] - o[0] * r[2] + w.n[1] * w.v,
    s.vf[2] + o[0] * r[1] - o[1] * r[0] + w.n[2] * w.v,
  ];
}

/** Prawdopodobieństwo porcji z węzła brzegu wyrwy na krok: strumień przez pole dx² z prędkością wylotu. */
export function szansaWylotu(v, mokro, dx, dt, op = PALIWO) { return Math.min(1, (v * dx * dx * dt * mokro) / op.objPorcji); }

/** Utrata wiązań węzła: ile wiązań z maski spoczynku już nie ma. */
export function utrataWiazan(maska0, maska) { return popcnt(maska0) - popcnt(maska0 & maska); }

/** Ułamek masy porcji, który został po wrzeniu (wiek w s). */
export function masaPorcji(wiek, op = PALIWO) { return 1 - op.odparowanie * (1 - Math.exp(-wiek / op.tauWrzenia)); }

/** Rozlot kropli rozbitej porcji [j.] po czasie wiek: hamujący, najwyżej vRozlotu · tauRozlotu. */
export function rozlot(wiek, op = PALIWO) { return op.vRozlotu * op.tauRozlotu * (1 - Math.exp(-Math.max(0, wiek - op.tauBryly) / op.tauRozlotu)); }

/**
 * Rozbryzg (wzorzec kKrople): porcja dotknęła powierzchni o normalnej n w punkcie x. Zwraca nową prędkość i prędkość uderzenia.
 * Uderzenie prawie nieelastyczne, poślizg po powierzchni zostaje w części.
 */
export function rozbryzg(v, n, op = PALIWO) {
  const vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
  const vt = [v[0] - n[0] * vn, v[1] - n[1] * vn, v[2] - n[2] * vn];
  const vS = Math.max(0, -vn);
  return { v: [vt[0] * op.poslizg + n[0] * vS * op.odbicie, vt[1] * op.poslizg + n[1] * vS * op.odbicie, vt[2] * op.poslizg + n[2] * vS * op.odbicie], vS };
}

/** Ułamek płynu, który paruje w błysku uderzenia (wysokie prędkości: sama para). */
export function paraUderzenia(vS, op = PALIWO) { return smoothstep(op.paraUderzenia[0], op.paraUderzenia[1], vS); }

/**
 * Wzorzec CPU wycieku ze stojącego zbiornika (walec r, wysokość h, oś z, pole −z o wartości g): wyrwa o polu A na wysokości zW nad dnem.
 * Porcje wylatują z prawdopodobieństwem szansaWylotu (wartość oczekiwana, bez losowania), poziom z wypełnienia. Zwraca czas, porcje i poziom końcowy.
 */
export function symulujWyciek({ r = 220, h = 772, zW = 100, ileWezlow = 12, dx = 40, g = 400, dt = 1 / 60, tMax = 120, op = PALIWO } = {}) {
  const budzet = Math.round((op.wypelnienie * Math.PI * r * r * h) / op.objPorcji);
  let pozostalo = budzet, t = 0;
  // Próbki: dno i wierzch osi zbiornika (zasięg wzdłuż −z = h), środek na h / 2.
  const pos = [0, 0, -h / 2, 0, 0, h / 2], vel = [0, 0, 0, 0, 0, 0], zywe = [0, 1];
  const s = nowyStanZbiornika();
  const ruch = { c: [0, 0, 0], v: [0, 0, 0], om: [0, 0, 0] };
  let vPierwszy = 0;
  while (t < tMax && pozostalo > 0) {
    krokZbiornika(s, ruch, [0, 0, -g], dt, pozostalo, budzet, pos, zywe, op);
    const w = wylot(s, [r, 0, zW - h / 2], g, dx, op);
    if (!vPierwszy) vPierwszy = w.v;
    const n = ileWezlow * szansaWylotu(w.v, w.mokro, dx, dt, op);
    if (n < 1e-6) break;
    pozostalo -= n;
    t += dt;
  }
  return { t, budzet, pozostalo, poziomNadDnem: s.wyp * h, wyp: s.wyp, vPierwszy };
}
