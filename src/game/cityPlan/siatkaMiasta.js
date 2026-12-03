// Plan miasta — SIATKA: podstawa wspólna z układem brył (`dema/budynki-miasta/uklad.js`, `ukladMiasta`). Czysty JS
// (przeglądarka i Node), bez three, DOM i Math.random — wynik jest funkcją rekordu miasta i jego celów.
//
// Ten plik odtwarza KROK W KROK część `ukladMiasta`, od której zależy położenie osiedli: obrys (64 promienie
// z harmonik ziarna), linia brzegu (cięciwa za najdalszym ku morzu celem), siatka oczek obrócona o `rot`
// (oczko 250 × 180 m, bloki 3 × 3 ze środkiem w oczku (3a, 3b)), pola celów, aleja monumentu, punkty i bloki
// dzielnic (Voronoi na blokach), typy dzielnic z ρ i aleje między dzielnicami (dalsza dzielnica oddaje skrajny rząd
// oczek bloku). Zgodność pilnuje `tests/cityPlan.test.mjs` (porównanie z `ukladMiasta`, gdy plik dema jest obecny).
// AGENT: zmiana tych reguł w `uklad.js` → ta sama zmiana tutaj (inaczej plan i bryły rozjadą się o oczka).
//
// Jedna różnica: rekord bez morza (`sea` null albo [0, 0]) — brak brzegu (`brzeg.d` = Infinity). `ukladMiasta` dziś
// zawsze stawia brzeg (domyślnie ku wschodowi); miasta generatora planet zawsze mają morze.

/** Kwartał (rzut modelu `kwartal-*`) [m], ulica między oczkami [m], oczko [m] (u — długi bok kwartału). */
export const KWARTAL = Object.freeze({ dl: 224, gl: 154 });
export const ULICA = 26;
export const OCZKO = Object.freeze([KWARTAL.dl + ULICA, KWARTAL.gl + ULICA]);
/** Nabrzeże (płyta głębokości `gl` ku morzu) — pas wolny przy brzegu jak w układzie brył. */
export const NABRZEZE = Object.freeze({ gl: 140, dl: 300, odstep: 14 });
/**
 * Siatka gęsta: odległość od brzegu, przed którą kończy się kwartał oczka [m] — pas nabrzeży 140 m, 4 m, droga
 * nabrzeżna (aleja, pas 60 m, oś 174 m od brzegu), 4 m. Plan stawia oś drogi nabrzeżnej w `ZAPAS_NABRZEZNEJ − 34`.
 */
export const ZAPAS_NABRZEZNEJ = NABRZEZE.gl + 4 + 60 + 4;
export const BLOK = 3;
/** Krata punktów dzielnic [m] i rozrzut (jak `DZIELNICA` w układzie). */
export const DZIELNICA = Object.freeze({ krokA: 3000, krokB: 2600, rozrzut: 0.34 });
/** Strefy dzielnic (ρ w promieniach obrysu) i aleja monumentu — wycinek `STYLE_UKLADU`. */
export const STYLE_SIATKI = Object.freeze({
  neon: { srodek: 0.45, pas: 0.75, aleja: 0 },
  ziemski: { srodek: 0.25, pas: 0.62, aleja: 0 },
  monument: { srodek: 0.24, pas: 0.62, aleja: 320 }
});

/** Hasz 32-bitowy z liczb całkowitych (ten sam co w układzie brył). */
export function h32(a, b = 0, c = 0, d = 0) {
  let h = Math.imul((a | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h ^ (b | 0), 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h ^ (c | 0), 0x27d4eb2f);
  h ^= h >>> 15; h = Math.imul(h ^ (d | 0), 0x165667b1);
  h ^= h >>> 16;
  return h >>> 0;
}
/** Hasz 0…1. */
export const h01 = (a, b, c, d) => h32(a, b, c, d) / 4294967296;

const SASIEDZI = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const WSZYSTKIE = [];
for (let du = -1; du <= 1; du++) for (let dv = -1; dv <= 1; dv++) WSZYSTKIE.push([du, dv]);

/**
 * OŚ SIATKI z liniami między blokami o zmiennej szerokości (plan „gęsty”): linia c leży między blokiem c i c + 1, jej
 * oś w t = 3c + 1,5 [jednostki oczka]; `szer` — pary [c, m] linii szerszych niż ulica (26 m). Oczka zostają
 * 224 × 154 m z ulicą 26 m w bloku; szeroka linia rozsuwa bloki o swój nadmiar (środek miasta stoi w miejscu), więc
 * szeroka droga zajmuje tylko swoją szerokość, a nie cały rząd oczek. Zwraca { m(t) → metry wzdłuż osi, t(m) →
 * jednostki oczka (odwrotność), linie } — funkcje kawałkami liniowe (węzły na brzegach pasów 26 m wokół osi linii).
 * Bez szerokich linii m(t) = t · O (siatka stała, jak w układzie brył).
 */
export function osSiatki(O, szer = []) {
  const h = ULICA / 2 / O;
  const linie = szer.filter(([, w]) => w > ULICA + 1e-9).map(([c, w]) => ({ c, tc: 3 * c + 1.5, w, e: w - ULICA })).sort((a, b) => a.tc - b.tc);
  const off = (t) => {
    let s = 0;
    for (const L of linie) s += L.e * (Math.min(1, Math.max(0, (t - L.tc + h) / (2 * h))) - (L.c < 0 ? 1 : 0));
    return s;
  };
  const T = [...new Set([0, ...linie.flatMap((L) => [L.tc - h, L.tc + h])])].sort((a, b) => a - b);
  const M = T.map((t) => t * O + off(t));
  const n = T.length;
  // szukanie przedziału (k: T[k] ≤ x < T[k + 1]) w tablicy rosnącej
  const przedzial = (A, x) => { let lo = 0, hi = n - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (A[mid] <= x) lo = mid; else hi = mid - 1; } return lo; };
  const m = (t) => {
    if (t <= T[0]) return M[0] + (t - T[0]) * O;
    if (t >= T[n - 1]) return M[n - 1] + (t - T[n - 1]) * O;
    const k = przedzial(T, t);
    return M[k] + (M[k + 1] - M[k]) * (t - T[k]) / (T[k + 1] - T[k]);
  };
  const t = (mm) => {
    if (mm <= M[0]) return T[0] + (mm - M[0]) / O;
    if (mm >= M[n - 1]) return T[n - 1] + (mm - M[n - 1]) / O;
    const k = przedzial(M, mm);
    return T[k] + (T[k + 1] - T[k]) * (mm - M[k]) / (M[k + 1] - M[k]);
  };
  /** Szerokość linii c [m]. */
  const szerLinii = (c) => { for (const L of linie) if (L.c === c) return L.w; return ULICA; };
  return { m, t, szerLinii, linie: linie.map((L) => [L.c, L.w]) };
}

/** Promień obrysu [m] w kierunku (x, y) z tablicy 64 promieni. */
export function promienObrysuZ(obrys, x, y) {
  let t = Math.atan2(y, x) / (Math.PI * 2);
  t = (t - Math.floor(t)) * 64;
  const k0 = Math.floor(t) % 64, k1 = (k0 + 1) % 64, f = t - Math.floor(t);
  return obrys[k0] * (1 - f) + obrys[k1] * f;
}

/**
 * Siatka miasta. Wynik (wewnętrzny dla planu): R, styl, ziarno, obrys, brzeg { s, d, morze }, siatka { u, v, oczko },
 * cele (m), aleja (monument), N (zasięg indeksów oczek), oczka Map("i,j" → { i, j, x, y, rho, ok, powod, aleja }),
 * bloki [{ a, b, x, y, oc, dz }], blokWg Map("a,b"), dzielnice [{ id, typ, x, y, px, py, rho, bloki, sasiedzi }],
 * funkcje: srodekOczka, odlOdOczka, lad, promienObrysu.
 * `powod` oczka nie do zabudowy: 'poza' (ρ > 1), 'brzeg' (pas brzegu i morze), 'cel', 'aleja' (monument / dzielnic).
 *
 * `opcje.linie` = { u: [[c, m], …], v: [[c, m], …] } — SIATKA GĘSTA (plan miasta): linie między blokami o podanej
 * szerokości (`osSiatki`), oczka w położeniach z tych osi. Dzielnice (Voronoi) liczą się z położeń siatki stałej (ten
 * sam podział na bloki bez względu na szerokość linii), aleje między dzielnicami leżą NA linii między blokami — żaden
 * rząd oczek nie jest oddawany (`odcinkiAlei` zostają). Bez `opcje.linie` wynik krok w krok jak `ukladMiasta`.
 */
export function siatkaMiasta(miasto, cele = [], opcje = {}) {
  const gesta = !!opcje.linie;
  const R = Math.max(500, (Number(miasto.radiusKm) || 9) * 1000);
  const styl = STYLE_SIATKI[miasto.style] ? miasto.style : 'neon';
  const P = STYLE_SIATKI[styl];
  const ziarno = Math.round((Number(miasto.seed) || 0) * 100) >>> 0;
  const seaX = miasto.sea ? Number(miasto.sea[0]) || 0 : 0, seaY = miasto.sea ? Number(miasto.sea[1]) || 0 : 0;
  const morze = miasto.sea === null ? false : miasto.sea === undefined ? true : Math.hypot(seaX, seaY) > 1e-6;
  // (rekord bez pola `sea` — jak w układzie: morze ku wschodowi)
  const sl = Math.hypot(miasto.sea?.[0] || 0, miasto.sea?.[1] || 0) || 1;
  const sx = morze ? (miasto.sea?.[0] ?? 1) / sl : 1, sy = morze ? (miasto.sea?.[1] ?? 0) / sl : 0;
  const rot = Number(miasto.rot) || 0;
  const ux = Math.cos(rot), uy = Math.sin(rot), vx = -uy, vy = ux;
  const [OU, OV] = OCZKO;

  const obrys = new Float32Array(64);
  const f1 = h01(ziarno, 11) * Math.PI * 2, f2 = h01(ziarno, 12) * Math.PI * 2, f3 = h01(ziarno, 13) * Math.PI * 2;
  for (let k = 0; k < 64; k++) {
    const t = (k / 64) * Math.PI * 2;
    obrys[k] = R * (0.93 + 0.05 * Math.sin(2 * t + f1) + 0.03 * Math.sin(3 * t + f2) + 0.02 * Math.sin(5 * t + f3));
  }
  const promienObrysu = (x, y) => promienObrysuZ(obrys, x, y);

  const celeM = cele.map((t, i) => ({
    id: Number.isFinite(t.id) ? t.id : i, kind: t.kind,
    x: t.local[0] * 1000, y: t.local[1] * 1000, obrot: Number(t.rot) || 0,
    r: (Number(t.radiusKm) || 0.3) * 1000, shield: (Number(t.shieldKm) || 0) * 1000
  }));

  let dBrzeg = 0.55 * R;
  for (const c of celeM) dBrzeg = Math.max(dBrzeg, c.x * sx + c.y * sy + c.r + NABRZEZE.gl + 60);
  dBrzeg = Math.min(dBrzeg, 0.92 * R);
  if (!morze) dBrzeg = Infinity;
  const lad = (x, y, zapas) => x * sx + y * sy < dBrzeg - zapas;

  let aleja = null;
  const kapitol = celeM.find((c) => c.kind === 'kapitol');
  if (P.aleja > 0 && kapitol) aleja = { x0: kapitol.x, y0: kapitol.y, dx: Math.cos(kapitol.obrot), dy: Math.sin(kapitol.obrot), szer: P.aleja };
  const naAlei = (x, y) => {
    if (!aleja) return false;
    const ax = x - aleja.x0, ay = y - aleja.y0;
    const nx = -aleja.dy, ny = aleja.dx;
    const wzdluz = ax * aleja.dx + ay * aleja.dy;
    const wpoprz = Math.abs(ax * nx + ay * ny);
    const rzut = (OU / 2 - ULICA / 2) * Math.abs(ux * nx + uy * ny) + (OV / 2 - ULICA / 2) * Math.abs(vx * nx + vy * ny);
    return wzdluz > 0 && wpoprz - rzut < aleja.szer / 2;
  };

  const osU = osSiatki(OU, gesta ? opcje.linie.u : []), osV = osSiatki(OV, gesta ? opcje.linie.v : []);
  const mU = osU.m, mV = osV.m;
  const srodekOczka = (i, j) => [mU(i) * ux + mV(j) * vx, mU(i) * uy + mV(j) * vy];
  /** Środek oczka w siatce stałej (podział na dzielnice). */
  const srodekStaly = (i, j) => [i * OU * ux + j * OV * vx, i * OU * uy + j * OV * vy];
  const polowaU = OU / 2, polowaV = OV / 2;
  const odlOdOczka = (i, j, px, py) => {
    const lu = px * ux + py * uy - mU(i), lv = px * vx + py * vy - mV(j);
    const du = Math.max(0, Math.abs(lu) - polowaU + ULICA / 2), dv = Math.max(0, Math.abs(lv) - polowaV + ULICA / 2);
    return Math.hypot(du, dv);
  };
  // pas brzegu wolny od oczek: siatka stała — oczko (z ulicą) dalej niż pas nabrzeży + 24 m; gęsta — kwartał oczka
  // kończy się 4 m przed drogą nabrzeżną (jej oś `ZAPAS_NABRZEZNEJ` − 34 m od brzegu, pas 60 m), zabudowa do drogi
  const zasiegBrzegu = gesta
    ? Math.abs(KWARTAL.dl / 2 * (ux * sx + uy * sy)) + Math.abs(KWARTAL.gl / 2 * (vx * sx + vy * sy)) + ZAPAS_NABRZEZNEJ - NABRZEZE.gl - 24
    : Math.abs(polowaU * (ux * sx + uy * sy)) + Math.abs(polowaV * (vx * sx + vy * sy));
  const N = Math.ceil(R / Math.min(OU, OV)) + 2;
  const oczka = new Map();
  const klucz = (i, j) => `${i},${j}`;
  for (let i = -N; i <= N; i++) {
    for (let j = -N; j <= N; j++) {
      const [x, y] = srodekOczka(i, j);
      const rb = promienObrysu(x, y);
      const d = Math.hypot(x, y);
      if (d > rb + 0.5 * OU) continue;
      const rho = d / rb;
      let ok = rho <= 1, powod = ok ? '' : 'poza';
      if (ok && !lad(x, y, zasiegBrzegu + NABRZEZE.gl + 24)) { ok = false; powod = 'brzeg'; }
      if (ok) for (const c of celeM) if (odlOdOczka(i, j, c.x, c.y) < c.r + 18) { ok = false; powod = 'cel'; break; }
      if (ok && naAlei(x, y)) { ok = false; powod = 'aleja'; }
      oczka.set(klucz(i, j), { i, j, x, y, rho, ok, powod, aleja: false });
    }
  }

  const A = Math.ceil(N / BLOK) + 1;
  const bloki = [];
  const blokWg = new Map();
  for (let a = -A; a <= A; a++) {
    for (let b = -A; b <= A; b++) {
      const oc = [];
      let wolnych = 0;
      for (const [du, dv] of WSZYSTKIE) {
        const i = a * BLOK + du, j = b * BLOK + dv;
        const s = oczka.get(klucz(i, j));
        if (s && s.ok) wolnych++;
        oc.push({ du, dv, i, j, s });
      }
      if (!wolnych) continue;
      const [x, y] = srodekOczka(a * BLOK, b * BLOK);
      const [xs, ys] = srodekStaly(a * BLOK, b * BLOK);
      const blok = { a, b, x, y, xs, ys, oc, d: -1 };
      bloki.push(blok);
      blokWg.set(klucz(a, b), blok);
    }
  }

  const lustro = !!aleja;
  const o0 = lustro ? [aleja.x0, aleja.y0] : [0, 0];
  const e1 = lustro ? [aleja.dx, aleja.dy] : [ux, uy];
  const e2 = [-e1[1], e1[0]];
  const { krokA, krokB, rozrzut } = DZIELNICA;
  const punkty = [];
  const zasiegP = R * 1.35 + Math.hypot(o0[0], o0[1]);
  const MA = Math.ceil(zasiegP / krokA) + 1, MB = Math.ceil(zasiegP / krokB) + 1;
  for (let m = -MA; m <= MA; m++) {
    for (let n = lustro ? 0 : -MB; n <= MB; n++) {
      const ja = (h01(ziarno, 41, m, n) - 0.5) * 2 * rozrzut, jb = (h01(ziarno, 42, m, n) - 0.5) * 2 * rozrzut;
      const pa = (m + 0.5 * (n & 1) + ja) * krokA;
      const pb = lustro ? (n + 0.5 + jb * 0.7) * krokB : (n + jb) * krokB;
      for (const zn of lustro ? [1, -1] : [1]) {
        const x = o0[0] + e1[0] * pa + e2[0] * pb * zn, y = o0[1] + e1[1] * pa + e2[1] * pb * zn;
        if (Math.hypot(x, y) > R * 1.3) continue;
        punkty.push({ x, y, m, n, zn });
      }
    }
  }
  for (const bl of bloki) {
    let best = Infinity;
    for (let k = 0; k < punkty.length; k++) {
      const dd = (punkty[k].x - bl.xs) ** 2 + (punkty[k].y - bl.ys) ** 2;
      if (dd < best) { best = dd; bl.d = k; }
    }
  }
  const dzielnice = [];
  const dzWg = new Map();
  for (const bl of bloki) {
    if (!dzWg.has(bl.d)) dzWg.set(bl.d, { bloki: [] });
    dzWg.get(bl.d).bloki.push(bl);
  }
  for (const pk of [...dzWg.keys()].sort((p, q) => p - q)) {
    const g = dzWg.get(pk), pt = punkty[pk];
    let cx = 0, cy = 0, w = 0;
    for (const bl of g.bloki) {
      const n = bl.oc.reduce((s, o) => s + (o.s && o.s.ok ? 1 : 0), 0);
      cx += bl.x * n; cy += bl.y * n; w += n;
    }
    cx /= w; cy /= w;
    const rho = Math.hypot(cx, cy) / promienObrysu(cx, cy);
    const typ = rho <= P.srodek ? 'srodmiescie' : rho <= P.pas ? 'mieszkaniowa' : 'obrzeza';
    const dz = { id: dzielnice.length, px: pt.x, py: pt.y, x: cx, y: cy, rho, typ, bloki: g.bloki, sasiedzi: new Set() };
    dzielnice.push(dz);
    g.dz = dz;
  }
  for (const bl of bloki) bl.dz = dzWg.get(bl.d).dz;
  for (const bl of bloki) {
    for (const [da, db] of SASIEDZI) {
      const n = blokWg.get(klucz(bl.a + da, bl.b + db));
      if (n && n.dz !== bl.dz) { bl.dz.sasiedzi.add(n.dz); n.dz.sasiedzi.add(bl.dz); }
    }
  }

  // aleje między dzielnicami: dalsza od środka oddaje skrajny rząd oczek bloku (jak w układzie); zapis odcinków alei
  // (blok, kierunek) — plan prowadzi nimi drogę klasy „aleja”
  const oddaje = (p, q) => (p.rho !== q.rho ? p.rho > q.rho : p.id > q.id);
  const odcinkiAlei = [];
  for (const bl of bloki) {
    for (const [da, db] of SASIEDZI) {
      const n = blokWg.get(klucz(bl.a + da, bl.b + db));
      if (!n || n.dz === bl.dz || !oddaje(bl.dz, n.dz)) continue;
      if (!gesta) {
        for (const o of bl.oc) {
          if ((da && o.du === da) || (db && o.dv === db)) {
            if (o.s) { if (o.s.ok) { o.s.ok = false; o.s.powod = 'aleja'; } o.s.aleja = true; }
          }
        }
      }
      odcinkiAlei.push({ a: bl.a, b: bl.b, da, db, dz: [bl.dz.id, n.dz.id] });
    }
  }

  return {
    R, styl, ziarno, obrys, promienObrysu, rot,
    brzeg: { s: [sx, sy], d: dBrzeg, morze },
    siatka: { u: [ux, uy], v: [vx, vy], oczko: [OU, OV], linie: { u: osU.linie, v: osV.linie } },
    cele: celeM, aleja, N, oczka, bloki, blokWg, dzielnice, odcinkiAlei,
    srodekOczka, odlOdOczka, lad, klucz, osU, osV, gesta
  };
}
