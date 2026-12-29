// KLAPY OKRĘTÓW (decyzja użytkownika 2026-12-24: „kilka paneli niech się podnosi, ale flapy osobno — specjalne do hamowania”;
// wzór: lądowanie Anakina na Coruscant w „Zemście Sithów”). Dwa rodzaje:
//  - PANELE: kilka par dużych, PRAWDZIWYCH płyt pancerza na zawiasie przy przedniej krawędzi (obraca je shader płyt),
//  - HAMULCE: dorobione klapy ze szczelinami, na siłownikach, w rzędach na grzbiecie, spodzie i burtach. Zamknięte siedzą pod
//    poszyciem, więc w kosmosie okręt wygląda jak dotąd.
//
// Czysty moduł, bez three i DOM: stałe wspólne dla fizyki i obrazu oraz układ, policzony raz na model z jego trójkątów,
// więc nowy okręt dostaje klapy bez żadnych danych. Układ płyt P0: dziób +X, lewa burta +Y, góra +Z, metry.
import { wiezeModelu } from './walka/gniazda.js';
import { dyszeModelu } from './momentDysz.js';

export const KLAPY = Object.freeze({
  czas: 1.4,           // od zamkniętych do otwartych [s]
  kolejnosc: 0.45,     // część tego czasu, o którą rufa rusza po dziobie: fala idzie wzdłuż kadłuba
  opor: 0.55,          // dodatek do współczynnika oporu przy pełnym otwarciu
  nosnosc: 0.05,       // o tyle [rad] rośnie kąt natarcia: spodnie płyty stoją w strumieniu
  naporOd: 85000, naporDo: 225000,     // [Pa] w tym przedziale siłowniki domykają klapy, żeby napór ich nie urwał
  spodOd: 55, spodDo: 240              // [m] prześwitu: przy ziemi spodnie płyty się domykają
});

/** Wychylenie klapy 0…1 z ogólnego otwarcia `k` i kolejności od dziobu `faza` (0…1). Ten sam wzór w shaderze płyt. */
export function otwarcieKlapy(k, faza) {
  const t = Math.min(1, Math.max(0, (k - KLAPY.kolejnosc * faza) / (1 - KLAPY.kolejnosc)));
  return t * t * (3 - 2 * t);
}
/** Ile spodnich klap wolno otworzyć przy tym prześwicie (0…1). */
export const spodPrzyGruncie = zapas => Math.min(1, Math.max(0, (zapas - KLAPY.spodOd) / (KLAPY.spodDo - KLAPY.spodOd)));

// Wymiary w długościach kadłuba, kąty w radianach.
const U = Object.freeze({
  // panele
  par: [4, 2],         // pary paneli: grzbiet i boki, spód
  odstepPar: 0.09,     // tyle wzdłuż kadłuba między parami
  bok: 0.016, bokMaks: 0.1, plaska: 0.62, czolo: 0.6, gruba: 0.3,   // rozmiar płyty, płaskość, skos ku dziobowi, grubość
  kat: 0.62, katMin: 0.32, uniesienie: 0.036,  // pełne wychylenie; tylny brzeg unosi się najwyżej o tyle
  woksel: 0.0034, nad: 9, zawias: 0.45,        // siatka zajętości; wolne woksele nad płytą; zawias od tej części szerokości
  // hamulce
  rozmiary: [[0.043, 0.031], [0.033, 0.024], [0.024, 0.018]],       // [długość, szerokość]
  hamulcow: [20, 16, 12],                      // najwięcej par: góra, spód, burty
  katHamulca: 1.06, szczelina: 0.003, rzad: 1.75,                   // wychylenie, przerwa w rzędzie, odstęp rzędów w długościach
  nierownosc: 0.0021, skosX: 0.5, skosW: 0.62, // odchyłka poszycia od płaszczyzny klapy i nachylenie miejsca
  wystaje: 0.1,                                // detal poszycia pod klapą: najwyżej tyle jej długości
  wieza: 0.024, dysza: 0.013                   // wolne miejsce wokół wieży i dyszy manewrowej
});
// Obiekty sceny z Blendera, które nie są panelem do podnoszenia: konstrukcja, mostek, napisy, cienkie lotki.
const STOI = /zebr|pletw|napis|opask|przypor|podpor|przewi[aą]z|grod[zź]|mostek|gondol|skrzydl|ko[lł]nierz|zaluz|ostrz|pior|ogon|listw/i;
// Na tym nie stoi hamulec: szyby, dzwony silników (tam domykają się osłony), wizjery, napisy, broń.
const BEZ_HAMULCA = /szyb|szkl|okno|okien|wizjer|napis|silnik-|dysz|bron|gniazdo|silos|kopula/i;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const jedn = a => { const l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Siatka wokseli z numerami obiektów (do dwóch na komórkę). `zajete(x, y, z, pomija)` — stoi tam coś, czego `pomija(o)` nie pomija. */
function siatka(T, v, czy = null) {
  const P = T.pos, a0 = [Infinity, Infinity, Infinity], a1 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i += 3) for (let q = 0; q < 3; q++) { if (P[i + q] < a0[q]) a0[q] = P[i + q]; if (P[i + q] > a1[q]) a1[q] = P[i + q]; }
  const W = Math.floor((a1[0] - a0[0]) / v) + 1, H = Math.floor((a1[1] - a0[1]) / v) + 1, D = Math.floor((a1[2] - a0[2]) / v) + 1;
  const A = new Uint16Array(W * H * D), B = new Uint16Array(W * H * D), iv = 1 / v, x0 = a0[0], y0 = a0[1], z0 = a0[2];
  for (let o = 0; o + 1 < T.triStart.length; o++) {
    if (czy && !czy(o)) continue;
    const nr = o + 1;
    for (let i = T.triStart[o]; i < T.triStart[o + 1]; i += 3) {
      const a = T.tri[i] * 3, b = T.tri[i + 1] * 3, c = T.tri[i + 2] * 3, ax = P[a], ay = P[a + 1], az = P[a + 2];
      const bx = P[b] - ax, by = P[b + 1] - ay, bz = P[b + 2] - az, cx = P[c] - ax, cy = P[c + 1] - ay, cz = P[c + 2] - az;
      const l2 = Math.max(bx * bx + by * by + bz * bz, cx * cx + cy * cy + cz * cz, (bx - cx) ** 2 + (by - cy) ** 2 + (bz - cz) ** 2), m = Math.max(1, Math.ceil(Math.sqrt(l2) * iv * 1.3)), s = 1 / m;
      for (let p = 0; p <= m; p++) for (let q = 0; q <= m - p; q++) {
        const f = p * s, g = q * s, k = (((az + bz * f + cz * g - z0) * iv | 0) * H + ((ay + by * f + cy * g - y0) * iv | 0)) * W + ((ax + bx * f + cx * g - x0) * iv | 0);
        if (A[k] === 0) A[k] = nr; else if (A[k] !== nr && B[k] === 0) B[k] = nr;
      }
    }
  }
  return (x, y, z, pomija) => {
    const i = Math.floor((x - x0) * iv), j = Math.floor((y - y0) * iv), l = Math.floor((z - z0) * iv);
    if (i < 0 || j < 0 || l < 0 || i >= W || j >= H || l >= D) return false;
    const k = (l * H + j) * W + i;
    return (A[k] !== 0 && !pomija(A[k] - 1)) || (B[k] !== 0 && !pomija(B[k] - 1));
  };
}

/** Płaska blacha: normalna, pole jednej strony i środek. Skorupa mocno wygięta albo klocek → null. */
function blacha(T, o) {
  const P = T.pos;
  let naj = null, max = 0;
  const N = [];
  for (let i = T.triStart[o]; i < T.triStart[o + 1]; i += 3) {
    const a = T.tri[i] * 3, b = T.tri[i + 1] * 3, c = T.tri[i + 2] * 3;
    const n = cross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]);
    N.push(n[0], n[1], n[2], (P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3);
    const l = dot(n, n);
    if (l > max) { max = l; naj = jedn(n); }
  }
  if (!naj) return null;
  let n = naj, razem = 0, pole = 0;
  const s = [0, 0, 0];
  for (let r = 0; r < 3; r++) {
    const g = [0, 0, 0];
    razem = 0;
    for (let i = 0; i < N.length; i += 6) {
      const z = N[i] * n[0] + N[i + 1] * n[1] + N[i + 2] * n[2] < 0 ? -1 : 1;
      g[0] += z * N[i]; g[1] += z * N[i + 1]; g[2] += z * N[i + 2];
      razem += Math.sqrt(N[i] ** 2 + N[i + 1] ** 2 + N[i + 2] ** 2);
    }
    pole = Math.sqrt(dot(g, g)); n = jedn(g);
  }
  if (pole < U.plaska * razem) return null;
  let w = 0;
  for (let i = 0; i < N.length; i += 6) { const q = Math.abs(N[i] * n[0] + N[i + 1] * n[1] + N[i + 2] * n[2]); w += q; for (let k = 0; k < 3; k++) s[k] += q * N[i + 3 + k]; }
  return { n, pole: pole / 4, s: s.map(v => v / w) };
}

/** Otoczka wypukła punktów [u, v, h] w płaszczyźnie (u, v), przeciwnie do zegara. */
function otoczka(pkt) {
  pkt.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const w = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), pol = lista => {
    const r = [];
    for (const p of lista) { while (r.length > 1 && w(r[r.length - 2], r[r.length - 1], p) <= 1e-6) r.pop(); r.push(p); }
    r.pop();
    return r;
  };
  return [...pol(pkt), ...pol(pkt.slice().reverse())];
}

/** Punkt (x, y) leży w obrysie wypukłym albo najwyżej `zapas` za jego krawędzią. */
function wObrysie(O, x, y, zapas) {
  for (let i = 0; i < O.length; i++) {
    const A = O[i], B = O[(i + 1) % O.length], du = B[0] - A[0], dv = B[1] - A[1];
    if ((du * (y - A[1]) - dv * (x - A[0])) / Math.hypot(du, dv) < -zapas) return false;
  }
  return true;
}

const UKLADY = new WeakMap();
/**
 * Klapy modelu `d` (`daneModelu`): { klapy, panele, hamulce, zawiasy }. `klapy` to panele i hamulce razem, od dziobu.
 * Klapa: { o — płyta pancerza (hamulec: ta, na której stoi), z — detale jadące z panelem, h — środek zawiasu, os — oś obrotu,
 *   m — ku dziobowi, n — na zewnątrz, dl — od zawiasu do wolnego brzegu, szer, pole, kat — pełne wychylenie, faza 0…1 od
 *   dziobu, spod, s — środek zamkniętej, glab — miejsce pod nią na siłownik }; hamulec ma też `wys` — wystające detale poszycia.
 * zawiasy — Float32Array 8 na obiekt modelu, tylko panele: punkt zawiasu, faza (+2: spód kadłuba), oś, kąt (0 — stoi).
 */
export function klapyModelu(d) {
  let w = UKLADY.get(d.glb);
  if (!w) UKLADY.set(d.glb, w = policz(d));
  return w;
}

function policz(d) {
  const zawiasy = new Float32Array(d.M.n * 8);
  if (!d.glb?.trafienia?.triStart) return { klapy: [], panele: [], hamulce: [], zawiasy };
  const przeszkody = [], L = d.obrys.x1 - d.obrys.x0, D = dyszeModelu(d);
  for (const w of wiezeModelu(d)) przeszkody.push([...w.p, Math.max(0.4 * d.M.rozmiar[w.o], U.wieza * L * 0.6), U.wieza * L]);
  for (const w of [...(D.pion || []), ...(D.bok || [])]) przeszkody.push([w.x - d.com[0], w.y - d.com[1], w.z - d.com[2], 1.2 * (w.r || 12), U.dysza * L]);
  const panele = wybierzPanele(d, przeszkody), hamulce = rozstawHamulce(d, przeszkody, panele);
  for (const k of panele) for (const i of [k.o, ...k.z]) zawiasy.set([k.h[0], k.h[1], k.h[2], k.faza + (k.spod ? 2 : 0), k.os[0], k.os[1], k.os[2], k.kat], i * 8);
  for (const k of panele) { delete k.obrys; delete k.w; delete k.wierzch; }
  return { klapy: [...panele, ...hamulce].sort((a, b) => a.faza - b.faza), panele, hamulce, zawiasy };
}

// ------------------------------------------------------------------------------------------------------------ PANELE

function wybierzPanele(d, przeszkody) {
  const T = d.glb.trafienia, M = d.M, nOb = M.n, ob = d.obrys, L = ob.x1 - ob.x0, P = T.pos, v = U.woksel * L, osprzet = M.osprzet || [], scena = d.pj?.obiekty, y0 = -d.com[1];
  const duze = [];
  for (let o = 0; o < nOb; o++) {
    if (!M.nazwa[o].startsWith('plyta__') || osprzet[o]?.length || M.rozmiar[o] < U.bok * L || STOI.test(scena?.[o]?.obiektSceny || '')) continue;
    const F = blacha(T, o);
    if (F && F.pole > (U.bok * L) ** 2 && Math.abs(F.n[0]) < U.czolo) duze.push([o, F]);
  }
  duze.sort((a, b) => b[1].pole - a[1].pole);
  const zajete = siatka(T, v), kand = [];
  for (const [o, F] of duze) {
    // strona zewnętrzna: ta, w którą z pięciu punktów płyty prawie nic nie zasłania
    const a = jedn(Math.abs(F.n[2]) < 0.9 ? cross(F.n, [0, 0, 1]) : cross(F.n, [0, 1, 0])), b = cross(F.n, a), r = 0.3 * Math.sqrt(F.pole), sam = q => q === o;
    const wolne = z => {
      let n = 0;
      for (let i = 0; i < 5; i++) {
        const e = i ? r * Math.cos(i * 1.5708 + 0.6) : 0, f = i ? r * Math.sin(i * 1.5708 + 0.6) : 0;
        let j = 2;
        for (; j < U.nad; j++) { const g = z * j * v; if (zajete(F.s[0] + a[0] * e + b[0] * f + F.n[0] * g, F.s[1] + a[1] * e + b[1] * f + F.n[1] * g, F.s[2] + a[2] * e + b[2] * f + F.n[2] * g, sam)) break; }
        if (j === U.nad) n++;
      }
      return n;
    };
    const g = wolne(1), h = wolne(-1);
    if (Math.max(g, h) < 4) continue;
    const n = (g === h ? (Math.abs(F.n[2]) > 0.35 ? F.n[2] * F.s[2] : F.n[1] * F.s[1]) > 0 : g > h) ? F.n : F.n.map(q => -q);
    // Zawias w poprzek lotu tam, gdzie płyta jest już szeroka. Czubek przed zawiasem chowa się w kadłub.
    const t = jedn([1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]]), s = cross(n, t), pkt = [];
    for (let k = T.triStart[o]; k < T.triStart[o + 1]; k++) { const q = T.tri[k] * 3, p = [P[q], P[q + 1], P[q + 2]]; pkt.push([dot(p, t), dot(p, s), dot(p, n)]); }
    let t0 = Infinity, t1 = -Infinity, wierzch = -Infinity, dol = Infinity, szer = 0;
    for (const p of pkt) { if (p[0] < t0) t0 = p[0]; if (p[0] > t1) t1 = p[0]; if (p[2] > wierzch) wierzch = p[2]; if (p[2] < dol) dol = p[2]; }
    const O = otoczka(pkt), przekroj = x => {
      let a = Infinity, b = -Infinity;
      for (let i = 0; i < O.length; i++) {
        const A = O[i], B = O[(i + 1) % O.length];
        if ((A[0] - x) * (B[0] - x) > 0) continue;
        const pion = Math.abs(B[0] - A[0]) < 1e-6, y = pion ? A[1] : A[1] + (B[1] - A[1]) * (x - A[0]) / (B[0] - A[0]), y2 = pion ? B[1] : y;
        a = Math.min(a, y, y2); b = Math.max(b, y, y2);
      }
      return [a, b];
    };
    for (let i = 1; i < 20; i++) { const [a, b] = przekroj(t0 + (t1 - t0) * i / 20); szer = Math.max(szer, b - a); }
    let x = t1 - 0.01 * (t1 - t0);
    while (x > t0) { const [a, b] = przekroj(x); if (b - a >= U.zawias * szer) break; x -= 0.02 * (t1 - t0); }
    const dl = x - t0, [y0, y1] = przekroj(x);
    if (dl < 0.7 * (t1 - t0) || Math.min(dl, szer) < U.bok * L || Math.max(dl, szer) > U.bokMaks * L || wierzch - dol > U.gruba * Math.min(dl, szer)) continue;
    let hz = 0, hn = 0;
    for (const p of pkt) if (Math.abs(p[0] - x) < 0.12 * dl) { hz += p[2]; hn++; }
    hz = hn ? hz / hn : dot(F.s, n);
    if (przeszkody.some(p => Math.abs(dot(p, n) - dot(F.s, n)) < 0.006 * L + 0.5 * p[3] && wObrysie(O, dot(p, t), dot(p, s), p[3]))) continue;
    const hh = [0, 1, 2].map(i => t[i] * x + s[i] * (y0 + y1) / 2 + n[i] * hz);
    kand.push({ o, z: [], h: hh, os: cross(n, t), m: t, n, dl, szer, pole: F.pole, s: F.s, wierzch, obrys: O, w: s, panel: true,
      kat: Math.min(U.kat, Math.asin(Math.min(0.9, U.uniesienie * L / dl))), faza: Math.min(1, Math.max(0, (ob.x1 - hh[0]) / L)), spod: n[2] < -0.45 });
  }
  // Detale na panelu jadą z nim, a rzecz większa albo ciężka trzyma go zamkniętym.
  const nr = new Set(kand.map(k => k.o)), naPanelu = k => {
    for (let i = 0; i < nOb; i++) {
      if (nr.has(i) || T.triStart[i] === T.triStart[i + 1]) continue;
      const c = [M.srodek[3 * i], M.srodek[3 * i + 1], M.srodek[3 * i + 2]], w = dot(c, k.n) - dot(k.s, k.n);
      if (w < -0.4 * v || w > 0.02 * L + M.rozmiar[i] / 2 || !wObrysie(k.obrys, dot(c, k.m), dot(c, k.w), 0)) continue;
      let dol = Infinity;
      for (let q = T.triStart[i]; q < T.triStart[i + 1]; q++) { const j = T.tri[q] * 3; dol = Math.min(dol, P[j] * k.n[0] + P[j + 1] * k.n[1] + P[j + 2] * k.n[2]); }
      if (dol > k.wierzch + v) continue;
      if (/bron|gniazdo|silnik|silos|kopula|wneka/.test(M.nazwa[i]) || /napis/i.test(scena?.[i]?.obiektSceny || '') || osprzet[i]?.length || M.rozmiar[i] > 0.8 * Math.sqrt(k.pole) + 0.8 * k.dl) return false;
      k.z.push(i);
    }
    return true;
  };
  /** Kąt, do którego panel dojdzie, zanim tylny brzeg trafi w coś innego na kadłubie. */
  const droga = k => {
    const swoje = o => o === k.o || k.z.includes(o);
    let kat = 0;
    for (let a = 0.15; a <= k.kat + 0.02; a += 0.1) {
      for (let e = 0.3; e <= 1; e += 0.175) for (let f = -0.4; f <= 0.41; f += 0.2) {
        const r = e * k.dl, u = -r * Math.cos(a), w = r * Math.sin(a) + 0.4 * v;
        if (w < 3 * v || !wObrysie(k.obrys, dot(k.h, k.m) - r, dot(k.h, k.w) + f * k.szer, 1)) continue;
        if (zajete(k.h[0] + k.m[0] * u + k.n[0] * w + k.os[0] * f * k.szer, k.h[1] + k.m[1] * u + k.n[1] * w + k.os[1] * f * k.szer, k.h[2] + k.m[2] * u + k.n[2] * w + k.os[2] * f * k.szer, swoje)) return kat;
      }
      kat = a;
    }
    return k.kat;
  };
  const wynik = [], ile = [0, 0], jada = new Set();
  for (const k of kand) {
    const st = k.spod ? 1 : 0;
    if (ile[st] >= U.par[st] || k.s[1] - y0 < 0.004 * L || wynik.some(q => q.spod === k.spod && Math.abs(q.s[0] - k.s[0]) < U.odstepPar * L)) continue;
    // druga burta musi mieć ten sam panel
    const q = kand.find(q => q !== k && Math.abs(q.s[1] + k.s[1] - 2 * y0) < 0.004 * L && Math.abs(q.s[0] - k.s[0]) < 0.004 * L && Math.abs(q.s[2] - k.s[2]) < 0.004 * L && Math.abs(q.pole - k.pole) < 0.12 * k.pole);
    if (!q) continue;
    k.z.length = q.z.length = 0;
    // detal wspólny z innym panelem rozerwałby się przy otwarciu
    if (!naPanelu(k) || !naPanelu(q) || k.z.some(i => jada.has(i) || q.z.includes(i)) || q.z.some(i => jada.has(i))) continue;
    k.kat = q.kat = Math.max(droga(k), droga(q));
    if (k.kat < U.katMin) continue;
    for (const p of [k, q]) {
      const swoje = o => o === p.o || p.z.includes(o);
      for (p.glab = v; p.glab < 0.36 * p.dl; p.glab += 0.4 * v) if (zajete(p.h[0] - p.m[0] * 0.22 * p.dl - p.n[0] * p.glab, p.h[1] - p.m[1] * 0.22 * p.dl - p.n[1] * p.glab, p.h[2] - p.m[2] * 0.22 * p.dl - p.n[2] * p.glab, swoje)) break;
      wynik.push(p);
      for (const i of p.z) jada.add(i);
    }
    ile[st]++;
  }
  return wynik;
}

// ----------------------------------------------------------------------------------------------------------- HAMULCE

const STRONY = [{ os: 2, znak: 1, w: 1 }, { os: 2, znak: -1, w: 1 }, { os: 1, znak: 1, w: 2 }, { os: 1, znak: -1, w: 2 }];

/** Mapa wysokości z jednej strony kadłuba: najdalszy punkt poszycia i numer obiektu na komórkę. */
function mapaStrony(T, S, ob, c) {
  const P = T.pos, o0 = [ob.x0, ob.y0, ob.z0], o1 = [ob.x1, ob.y1, ob.z1];
  const W = Math.ceil((o1[0] - o0[0]) / c) + 1, H = Math.ceil((o1[S.w] - o0[S.w]) / c) + 1, h = new Float32Array(W * H).fill(-1e9), n = new Int32Array(W * H).fill(-1);
  for (let o = 0; o + 1 < T.triStart.length; o++) for (let i = T.triStart[o]; i < T.triStart[o + 1]; i += 3) {
    const A = T.tri[i] * 3, B = T.tri[i + 1] * 3, C = T.tri[i + 2] * 3;
    const ax = (P[A] - o0[0]) / c, ay = (P[A + S.w] - o0[S.w]) / c, bx = (P[B] - o0[0]) / c, by = (P[B + S.w] - o0[S.w]) / c, cx = (P[C] - o0[0]) / c, cy = (P[C + S.w] - o0[S.w]) / c;
    const pole = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(pole) < 1e-9) continue;
    const ha = S.znak * P[A + S.os], hb = S.znak * P[B + S.os], hc = S.znak * P[C + S.os];
    const x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, cx))), y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, cy)));
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= y1; y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= x1; x++) {
      const u = ((bx - x) * (cy - y) - (cx - x) * (by - y)) / pole, w = ((cx - x) * (ay - y) - (ax - x) * (cy - y)) / pole, r = 1 - u - w;
      if (u < -1e-6 || w < -1e-6 || r < -1e-6) continue;
      const z = u * ha + w * hb + r * hc, k = y * W + x;
      if (z > h[k]) { h[k] = z; n[k] = o; }
    }
  }
  return { ...S, W, H, c, x0: o0[0], w0: o0[S.w], h, n };
}

/** Płaszczyzna h = a + bx·x + bw·w pod prostokątem o środku (x, w) albo null: miejsce dziurawe, krzywe, strome lub zakazane. */
function plaszczyzna(M, x, w, dl, szer, tol, zakaz) {
  const i0 = Math.round((x - dl / 2 - M.x0) / M.c), i1 = Math.round((x + dl / 2 - M.x0) / M.c), j0 = Math.round((w - szer / 2 - M.w0) / M.c), j1 = Math.round((w + szer / 2 - M.w0) / M.c);
  if (i0 < 0 || j0 < 0 || i1 >= M.W || j1 >= M.H) return null;
  let n = 0, s = 0, sx = 0, sw = 0, xx = 0, ww = 0;
  const ic = (i0 + i1) / 2, jc = (j0 + j1) / 2;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const h = M.h[j * M.W + i];
    if (h < -1e8 || zakaz[M.n[j * M.W + i]]) return null;
    const a = i - ic, b = j - jc;
    n++; s += h; sx += h * a; sw += h * b; xx += a * a; ww += b * b;
  }
  const h0 = s / n, bx = sx / xx, bw = sw / ww;
  if (Math.abs(bx / M.c) > U.skosX || Math.abs(bw / M.c) > U.skosW) return null;
  let zle = 0, wys = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const r = M.h[j * M.W + i] - h0 - bx * (i - ic) - bw * (j - jc);
    if (r > Math.min(2.2 * tol, U.wystaje * dl) || r < -4 * tol) return null;
    if (Math.abs(r) > tol && ++zle > 0.13 * n) return null;
    if (r > wys) wys = r;
  }
  return { h: h0, bx: bx / M.c, bw: bw / M.c, wys, o: M.n[Math.round(jc) * M.W + Math.round(ic)] };
}

function rozstawHamulce(d, przeszkody, panele) {
  const T = d.glb.trafienia, ob = d.obrys, L = ob.x1 - ob.x0, c = L / 440, tol = U.nierownosc * L, mapy = STRONY.map(S => mapaStrony(T, S, ob, c)), hamulce = [];
  // układ płyt zaczyna się w środku masy, a oś symetrii kadłuba leży obok, o `com.y`
  const y0 = -d.com[1];
  const zakaz = Uint8Array.from({ length: d.M.n }, (_, o) => (BEZ_HAMULCA.test(d.M.nazwa[o]) || BEZ_HAMULCA.test(d.pj?.obiekty?.[o]?.obiektSceny || '') ? 1 : 0));
  /** Klapa strony `M` o środku (x, w), jeśli ma tam płaskie miejsce i drogę do otwarcia. */
  function klapa(M, x, w, dl, szer) {
    const Q = plaszczyzna(M, x, w, dl, szer, tol, zakaz);
    if (!Q) return null;
    const pkt = (px, pw, h) => { const p = [px, 0, 0]; p[M.w] = pw; p[M.os] = M.znak * h; return p; };
    const n = jedn(pkt(-Q.bx, -Q.bw, 1)), t = jedn([1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]]), os = cross(n, t), sr = pkt(x, w, Q.h);
    for (const p of przeszkody) {
      const q = [p[0] - sr[0], p[1] - sr[1], p[2] - sr[2]], a = Math.max(0, Math.abs(dot(q, t)) - dl / 2), b = Math.max(0, Math.abs(dot(q, os)) - szer / 2);
      if (Math.abs(dot(q, n)) < 0.05 * L && a * a + b * b < p[4] * p[4]) return null;
    }
    for (const k of panele) if (Math.abs(dot(sr, k.n) - dot(k.s, k.n)) < 0.03 * L && dot(k.n, n) > 0.3 && wObrysie(k.obrys, dot(sr, k.m), dot(sr, k.w), 0.62 * Math.max(dl, szer))) return null;
    const h = [0, 1, 2].map(i => sr[i] + t[i] * dl / 2);
    // droga wolnego brzegu: nic nie może stać nad kadłubem w łuku klapy
    for (let a = 0.3; a < U.katHamulca + 0.05; a += 0.15) for (let u = 0.4; u <= 1; u += 0.2) for (let f = -0.45; f <= 0.46; f += 0.3) {
      const r = u * dl, tt = -r * Math.cos(a), hh = r * Math.sin(a);
      if (hh < 3 * tol) continue;
      const q = [0, 1, 2].map(i => h[i] + t[i] * tt + n[i] * hh + os[i] * f * szer), i = Math.round((q[0] - M.x0) / M.c), j = Math.round((q[M.w] - M.w0) / M.c);
      if (i >= 0 && j >= 0 && i < M.W && j < M.H && M.h[j * M.W + i] > M.znak * q[M.os] - tol) return null;
    }
    return { o: Q.o, z: [], h, os, m: t, n, dl, szer, pole: dl * szer, kat: U.katHamulca, faza: Math.min(1, Math.max(0, (ob.x1 - h[0]) / L)), spod: n[2] < -0.45, s: sr, wys: Q.wys, glab: 0.2 * dl };
  }
  // grzbiet i spód: pary ±Y, burty: lewa z prawą na tej samej wysokości
  for (const [A, B, ile] of [[mapy[0], mapy[0], U.hamulcow[0]], [mapy[1], mapy[1], U.hamulcow[1]], [mapy[2], mapy[3], U.hamulcow[2]]]) {
    const para = A === B, zajete = [];
    let par = 0;
    for (const [fl, fs] of U.rozmiary) {
      const dl = fl * L, szer = fs * L, g = U.szczelina * L, rzedy = [], od = para ? (szer + g) / 2 : A.w0 + szer / 2, doo = para ? Math.max(ob.y1 - y0, y0 - ob.y0) : ob.z1;
      const krzyz = (x, w) => zajete.some(q => Math.abs(q.x - x) < U.rzad * (q.dl + dl) / 2 && Math.abs(q.w - w) < (q.szer + szer) / 2 + 0.9 * g);
      if (par >= ile) break;
      for (let x = ob.x0 + dl / 2 + 2 * c; x < ob.x1 - dl / 2; x += 2 * c) {
        const rz = [];
        for (let w = od; w < doo - szer / 2;) {
          const a = !krzyz(x, w) && klapa(A, x, para ? y0 + w : w, dl, szer), b = a && klapa(B, x, para ? y0 - w : w, dl, szer);
          // para leży po dwóch stronach osi, nie na wspólnym grzebieniu pośrodku
          if (b && Math.abs(a.s[1] + b.s[1] - 2 * y0) < 0.012 * L && Math.abs(a.s[1] - y0) > 0.008 * L) { rz.push([a, b, w]); w += szer + g; } else w += c;
        }
        if (rz.length) rzedy.push({ x, rz });
      }
      // najdłuższe rzędy najpierw, potem to, co zmieści się między nimi
      rzedy.sort((p, q) => q.rz.length - p.rz.length || q.x - p.x);
      for (const { x, rz } of rzedy) for (const [a, b, w] of rz) {
        if (par >= ile || krzyz(x, w)) continue;
        zajete.push({ x, w, dl, szer });
        hamulce.push(a, b); par++;
      }
    }
  }
  return hamulce;
}
