// WARIANT „PŁYNNE SZKŁO” — tarcza jako gęsta, przezroczysta ciecz trzymana wokół okrętu (kontrakt: ../KONTRAKT.md).
//
// Z czego się składa: `symulacja.js` — powierzchnia cieczy na siatce pola (compute, tylko kafle, na których coś się dzieje),
// `powloka.js` — jej obraz i kaustyki na pancerzu, `korona.js` — błony rozbryzgu z palcami, `krople.js` — krople wciągane
// z powrotem, `optyka.js` — wspólne szkło (załamanie kopii sceny, odblaski, pochłanianie, żar). Ten plik zamienia zdarzenia
// tarczy na zdarzenia cieczy i pilnuje, które kafle żyją: w spoczynku nic się nie liczy ani nie rysuje.
import * as THREE from 'three/webgpu';
import { RenderWorld } from '../../../src/render/renderWorld.js';
import { przesuniecieSwiatla } from '../../../src/data/kierunekSwiatlaSlonca.js';
import { STAN_TARCZY } from '../../../src/okrety-szkielet/tarcze/tarcza.js';
import { budujSiatke, maskaDziur } from './siatka.js';
import { MAKS_ZDARZEN, SymulacjaSzkla } from './symulacja.js';
import { SWIATLA, TloSzkla, utworzOptyke } from './optyka.js';
import { PowlokaSzkla } from './powloka.js';
import { KoronySzkla } from './korona.js';
import { KropleSzkla } from './krople.js';

/**
 * Klasy trafienia (0 lekka, 1 ciężka, 2 rakieta): r — promień leja, gl — głębokość, roz — drobny rozbryzg [j./s], zar — żar,
 * A — zasięg poruszenia, zyje — jak długo liczyć kafle [s], kor — korona [promień, wysokość, życie, palce],
 * kr — krople [ile, promień od, do, prędkość w górę od, do], sw — światło [moc, zasięg, życie], str — strumień ze środka [promień, wysokość, życie, opóźnienie],
 * obok — ile mniejszych koron wokół głównej.
 */
const KLASY = [
  { r: 17, gl: 13, roz: 620, zar: 0.95, A: 62, zyje: 1.3, kor: [14, 20, 0.26, 7], kr: [4, 0.9, 1.9, 90, 210], sw: [1.6, 150, 0.16] },
  { r: 46, gl: 38, roz: 1600, zar: 1.25, A: 170, zyje: 2.6, kor: [45, 78, 0.56, 13], kr: [22, 1.3, 4.4, 110, 330], sw: [5.5, 420, 0.34], str: [40, 58, 0.70, 0.26] },
  { r: 98, gl: 52, roz: 2000, zar: 1.35, A: 340, zyje: 3.6, kor: [96, 138, 0.92, 15], kr: [58, 2.0, 8.0, 150, 480], sw: [10, 900, 0.6], str: [84, 120, 1.05, 0.40], obok: 4 }
];
const NAROST = 0.05, G_KROPLI = 640, V_CZOLA = 4200;
const sm = (x) => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };

export function utworz(ctx) {
  const { K, Core3D, los } = ctx, G = budujSiatke(K), sym = new SymulacjaSzkla(G), tlo = TloSzkla.dla(Core3D), O = utworzOptyke(tlo, ctx.barwa);
  const pow = new PowlokaSzkla(sym, O, K), kor = new KoronySzkla(O), krople = new KropleSzkla(O);
  const nK = G.kafle.length, doCzasu = new Float64Array(nK).fill(-1), byla = new Uint8Array(nK), L = sym.lista.value.array, maska = sym.maska.value.array;
  const kx = Float32Array.from(G.kafle, (k) => k.x), ky = Float32Array.from(G.kafle, (k) => k.y), kz = Float32Array.from(G.kafle, (k) => k.z), kr = Float32Array.from(G.kafle, (k) => k.r);
  const kolejka = Array.from({ length: 128 }, () => ({ zyje: false, t: 0, x: 0, y: 0, z: 0, r: 1, gl: 0, roz: 0, zar: 0, A: 0, kx: 0, ky: 0, kz: 0, ziarno: 0 }));
  const swiatla = Array.from({ length: SWIATLA }, () => ({ t: 1, T: 1, x: 0, y: 0, z: 0, moc: 0, zas: 1, r: 1, g: 1, b: 1 }));
  const stare = new Uint32Array(Math.ceil(K.nBinow / 32));
  let czas = 0, slabe = 0, zalegle = 0, plusk = 0, nFal = 0, nRys = 0, nLicz = 0, policzone = true, widoczny = 0, wersja = -1, dziuraDo = -1, pekT = -1, nPuste = 0;
  const pek = [0, 0, 0], kafleDziur = [], stat = { kafle: 0, korony: 0, krople: 0, zdarzenia: 0 };
  const e1 = [0, 0, 0], e2 = [0, 0, 0];

  // ── kamera i Słońce w ramie M (z kamery passa, macierze w double) ───────────────────────────────────────────────────
  let rysowany = false;
  const _M = new THREE.Matrix3(), _v = new THREE.Vector3(), _sl = [0, 0, 0];
  const doRamy = (v, x, y, z) => v.set(x, y, z).applyMatrix3(_M);
  Core3D.addPassHook('shields', (kam) => {
    if (!rysowany) return;
    rysowany = false;   // wariant wyłączony w panelu nie woła `klatka`, więc sam przestaje kopiować
    const m = pow.siatka.parent.matrixWorld.elements, c = kam.matrixWorld.elements;
    _M.set(m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]);
    doRamy(O.U.kam.value, c[12] - m[12], c[13] - m[13], c[14] - m[14]);
    doRamy(O.U.prawo.value, c[0], c[1], c[2]); doRamy(O.U.gora.value, c[4], c[5], c[6]); doRamy(O.U.przod.value, -c[8], -c[9], -c[10]);
    const t = Core3D.composerTarget;
    O.U.rozm.value.set(t.width, t.height); O.U.pxK.value = Math.abs(kam.projectionMatrix.elements[5]) * t.height * 0.5;
    const s = RenderWorld.sun, cam = RenderWorld.camera;
    if (s && cam) { przesuniecieSwiatla(s.x - cam.x, -(s.y - cam.y), _sl); doRamy(_v, _sl[0], _sl[1], _sl[2]); O.U.slonce.value.copy(_v).normalize(); }
    tlo.kopiuj(kam);
  });

  // ── zdarzenia cieczy ───────────────────────────────────────────────────────────────────────────────────────────────
  function zdarzenie(x, y, z, r, gl, roz, zar, A, skos, t = 0) {
    const q = kolejka.find((k) => !k.zyje);
    if (!q) return;
    q.zyje = true; q.t = -t; q.x = x; q.y = y; q.z = z; q.r = r; q.gl = gl; q.roz = roz; q.zar = zar; q.A = A; q.kx = skos[0]; q.ky = skos[1]; q.kz = skos[2]; q.ziarno = los() * 7;
  }
  function obudz(x, y, z, zasieg, ile) {
    for (let i = 0; i < nK; i++) {
      const dx = kx[i] - x, dy = ky[i] - y, dz = kz[i] - z, R = zasieg + kr[i];
      if (dx * dx + dy * dy + dz * dz < R * R && doCzasu[i] < czas + ile) doCzasu[i] = czas + ile;
    }
  }
  function swiatlo(x, y, z, moc, zas, T, r, g, b) {
    let n = swiatla[0];
    for (const s of swiatla) if (s.t / s.T > n.t / n.T) n = s;
    n.t = 0; n.T = T; n.x = x; n.y = y; n.z = z; n.moc = moc; n.zas = zas; n.r = r; n.g = g; n.b = b;
  }
  function baza(nx, ny, nz) {
    const ax = Math.abs(nz) < 0.9 ? 0 : 1, az = ax ? 0 : 1;
    e1[0] = -az * ny; e1[1] = az * nx - ax * nz; e1[2] = ax * ny;
    const l = Math.sqrt(e1[0] * e1[0] + e1[1] * e1[1] + e1[2] * e1[2]) || 1; e1[0] /= l; e1[1] /= l; e1[2] /= l;
    e2[0] = ny * e1[2] - nz * e1[1]; e2[1] = nz * e1[0] - nx * e1[2]; e2[2] = nx * e1[1] - ny * e1[0];
  }
  const _skos = [0, 0, 0];

  const _p = [0, 0, 0], _n = [0, 0, 1];
  function trafienie(t) {
    const C = KLASY[t.klasa] || KLASY[1], w = 0.88 + los() * 0.24;
    G.rzut(t.x, t.y, t.z, _p, _n);   // punkt rdzenia → powłoka cieczy (gładsza o kilka j.)
    const [x, y, z] = _p, [nx, ny, nz] = _n;
    // kierunek poślizgu: składowa styczna lotu pocisku (skośne wejście = korona przechylona z biegiem)
    const kn = t.kx * nx + t.ky * ny + t.kz * nz;
    for (let q = 0; q < 3; q++) _skos[q] = (q === 0 ? t.kx - kn * nx : q === 1 ? t.ky - kn * ny : t.kz - kn * nz);
    zdarzenie(x, y, z, C.r * w, C.gl * w, C.roz, C.zar * w, C.A, _skos);
    obudz(x, y, z, C.A * 1.55, C.zyje);
    baza(nx, ny, nz);
    const [cr, cH, cT, np] = C.kor, k = kor.dodaj();
    k.x = x; k.y = y; k.z = z; k.nx = nx; k.ny = ny; k.nz = nz; k.kx = _skos[0]; k.ky = _skos[1]; k.kz = _skos[2];
    k.r = cr * w; k.H = cH * (0.82 + los() * 0.36); k.T = cT * (0.9 + los() * 0.2); k.ziarno = los() * 6.28; k.zar = C.zar * 0.85; k.palce = np + Math.floor(los() * 4) - 1;
    // rakieta: do tego mniejsze korony obok i z opóźnieniem — zlewają się w nieregularny rozbryzg, nie w jeden wieniec
    for (let i = 0; i < (C.obok || 0); i++) {
      const j = kor.dodaj(), th = i * 2.4 + los() * 1.2, ro = cr * (0.72 + 0.35 * los()), c = Math.cos(th) * ro, s = Math.sin(th) * ro, f = 0.34 + 0.3 * los();
      G.rzut(x + e1[0] * c + e2[0] * s, y + e1[1] * c + e2[1] * s, z + e1[2] * c + e2[2] * s, _p, _n);
      j.t = -0.03 - 0.10 * los(); j.x = _p[0]; j.y = _p[1]; j.z = _p[2]; j.nx = _n[0]; j.ny = _n[1]; j.nz = _n[2]; j.kx = _skos[0]; j.ky = _skos[1]; j.kz = _skos[2];
      j.r = cr * f; j.H = cH * (0.5 + 0.4 * los()); j.T = cT * (0.6 + 0.25 * los()); j.ziarno = los() * 6.28; j.zar = C.zar * 0.7; j.palce = 6 + Math.floor(los() * 4);
      zdarzenie(_p[0], _p[1], _p[2], cr * f * 0.9, 24 * f + 8, 900, C.zar * 0.5, C.A * 0.5, _skos, 0.03 + 0.05 * i);
    }
    if (C.str) {
      const [sr, sH, sT, sO] = C.str, j = kor.dodaj(), wy = sH * (0.8 + los() * 0.4), op = sO * (0.9 + los() * 0.25);
      j.typ = 1; j.t = -op; j.x = x; j.y = y; j.z = z; j.nx = nx; j.ny = ny; j.nz = nz; j.kx = _skos[0]; j.ky = _skos[1]; j.kz = _skos[2];
      j.r = sr * w; j.H = wy; j.T = sT; j.ziarno = los() * 6.28; j.zar = C.zar * 0.62; j.palce = 1;
      // kula odrywa się od czubka i leci dalej
      const g = op + sT * 0.46, vv = 95 + los() * 60, xk = x + nx * wy + _skos[0] * wy * 0.3, yk = y + ny * wy + _skos[1] * wy * 0.3, zk = z + nz * wy + _skos[2] * wy * 0.3, TT = (vv + Math.sqrt(vv * vv + 2 * G_KROPLI * 0.55 * wy)) / (G_KROPLI * 0.55);
      krople.dodaj(czas + g, xk, yk, zk, nx * vv + _skos[0] * 40, ny * vv + _skos[1] * 40, nz * vv + _skos[2] * 40, nx, ny, nz, G_KROPLI * 0.55, TT, sr * 0.14, C.zar * 0.7, los() * 6.28);
      zdarzenie(x + _skos[0] * (wy * 0.3 + 40 * TT), y + _skos[1] * (wy * 0.3 + 40 * TT), z + _skos[2] * (wy * 0.3 + 40 * TT), sr * 0.4, sr * 0.16, 420, 0.25, sr * 2.2, ZERO, g + TT);
      zdarzenie(x, y, z, sr * 0.5, sr * 0.12, 420, 0.3, sr * 2.4, ZERO, op + sT * 0.80);
    }
    // krople z wargi korony i szybki rozbryzg z leja
    const [ile, r0, r1, v0, v1] = C.kr;
    for (let i = 0; i < ile; i++) {
      const th = los() * 6.2832, c = Math.cos(th), s = Math.sin(th), ux = e1[0] * c + e2[0] * s, uy = e1[1] * c + e2[1] * s, uz = e1[2] * c + e2[2] * s;
      const zBiegiem = 1 + 0.75 * (ux * _skos[0] + uy * _skos[1] + uz * _skos[2]), szybka = los() < 0.35, f = los(), r = r0 + (r1 - r0) * f * f * f;
      const op = szybka ? los() * 0.05 : k.T * (0.12 + 0.33 * los()), ro = k.r * (szybka ? 0.35 + 0.5 * los() : 0.95 + 0.4 * los()), wys = szybka ? 0 : k.H * (0.45 + 0.7 * los()) * zBiegiem * 0.8;
      const vn = (szybka ? v1 * (0.6 + 0.5 * los()) : v0 + (v1 - v0) * los() * 0.5) * (0.7 + 0.3 * zBiegiem), vr = (szybka ? 0.45 : 0.32) * vn * (0.5 + los()) * zBiegiem;
      const T = (vn + Math.sqrt(vn * vn + 2 * G_KROPLI * wys)) / G_KROPLI, px = x + ux * ro + nx * wys, py = y + uy * ro + ny * wys, pz = z + uz * ro + nz * wys;
      krople.dodaj(czas + op, px, py, pz, ux * vr + nx * vn, uy * vr + ny * vn, uz * vr + nz * vn, nx, ny, nz, G_KROPLI, T, r, C.zar * (0.35 + 0.75 * los()), los() * 6.28);
      if (r > 1.7 && i % 2 === 0) {
        const dr = ro + vr * T;
        zdarzenie(x + ux * dr, y + uy * dr, z + uz * dr, r * 2.4 + 4, r * 1.9, 240, 0.05, 26 + r * 4, ZERO, op + T);
        obudz(x + ux * dr, y + uy * dr, z + uz * dr, 50, op + T + 0.9);
      }
    }
    const [moc, zas, zyc] = C.sw, h = C.r * 0.7;
    swiatlo(x + nx * h, y + ny * h, z + nz * h, moc, zas, zyc * 1.6, 1, 0.56, 0.24);
    ctx.blysk(x + nx * h * 0.4, y + ny * h * 0.4, z + nz * h * 0.4, 1, 0.58, 0.27, moc * 0.5, zas, zyc);
  }
  const ZERO = [0, 0, 0];

  function pekniecie(p) {
    G.rzut(p.x, p.y, p.z, pek); pekT = 0;
    swiatlo(p.x, p.y, p.z, 9, 1100, 0.7, 0.62, 0.74, 1);
    ctx.blysk(p.x, p.y, p.z, 0.65, 0.78, 1, 6, 900, 0.5);
  }
  /** Krople zerwane z błony przy przejściu czoła rozrywania (losowe punkty siatki w pasie czoła). */
  function kroplePekniecia(od, dox, dt) {
    const n = G.wP.length / 4;
    zalegle = Math.min(zalegle + dt * 1500, 60);   // stała liczba na sekundę, niezależnie od liczby klatek
    for (let i = 0; i < 900 && zalegle >= 1; i++) {
      const o = Math.floor(los() * n) * 4, x = G.wP[o], y = G.wP[o + 1], z = G.wP[o + 2], dx = x - pek[0], dy = y - pek[1], dz = z - pek[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < od || d > dox) continue;
      const nx = G.wN[o], ny = G.wN[o + 1], nz = G.wN[o + 2], v = (120 + los() * 260) / Math.max(d, 1), vn = 30 + los() * 120, f = los();
      krople.dodaj(czas + los() * 0.1, x, y, z, dx * v + nx * vn, dy * v + ny * vn, dz * v + nz * vn, nx, ny, nz, 420, 0.35 + los() * 0.55, 1.6 + f * f * f * 7.5, 0.12 + los() * los() * 0.65, los() * 6.28, 1);
      zalegle--;
    }
  }

  const rozr = (S) => S.stan === STAN_TARCZY.ROZRUCH || S.stan === STAN_TARCZY.WYL;

  // ── klatka ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  function klatka(dt, S) {
    czas += dt;
    O.U.czas.value = sym.U.czas.value = czas;
    if (pekT < 0) slabe = rozr(S) ? S.slabe : slabe + (S.slabe - slabe) * Math.min(1, dt * 5);   // pękająca błona trzyma barwę sprzed pęknięcia
    const rozruch = S.stan === STAN_TARCZY.ROZRUCH || S.stan === STAN_TARCZY.GASZENIE, zywe = rozruch || S.stan === STAN_TARCZY.AKTYWNA;
    const cel = zywe ? Math.max(S.pokaz, rozruch ? 1 : 0, Math.min(1, slabe * 2.2) * 0.55) : 0;
    widoczny = cel > widoczny ? Math.min(cel, widoczny + dt * (rozruch ? 1e3 : 3)) : Math.max(cel, widoczny - dt * 0.95);
    if (!zywe && pekT < 0) widoczny = 0;
    pow.U.vis.value = widoczny; sym.U.pokaz.value = widoczny * (1 - 0.35 * slabe); O.U.slabe.value = sym.U.slabe.value = slabe;
    sym.U.roz.value.set(S.postep, rozruch ? 1 : 0, 0, 0);
    // dziury rdzenia
    if (S.wersjaDziur !== wersja) {
      wersja = S.wersjaDziur; maskaDziur(K, S.dziury, maska);
      // otwór zalany: ciecz zderza się w środku i chlupie
      if (S.dziury) for (let q = 0; q < stare.length; q++) {
        const zamkniete = stare[q] & ~S.dziury[q]; stare[q] = S.dziury[q];
        if (zamkniete) for (let b = 0; b < 32; b++) if ((zamkniete >>> b) & 1) {
          const k = (q * 32 + b) * 3; G.rzut(K.srodki[k], K.srodki[k + 1], K.srodki[k + 2], _p, _n);
          zdarzenie(_p[0], _p[1], _p[2], 24 + los() * 14, -9, 620, 0.12, 130, ZERO, 0.32 + los() * 0.12); obudz(_p[0], _p[1], _p[2], 210, 2.2);
        }
      } sym.maska.value.needsUpdate = true;
      if (S.nDziur) for (let b = 0; b < K.nBinow; b++) if ((S.dziury[b >> 5] >>> (b & 31)) & 1) for (let i = 0; i < nK; i++) {
        const dx = kx[i] - K.srodki[b * 3], dy = ky[i] - K.srodki[b * 3 + 1], dz = kz[i] - K.srodki[b * 3 + 2], R = kr[i] + 110;
        if (dx * dx + dy * dy + dz * dz < R * R && !kafleDziur.includes(i)) kafleDziur.push(i);
      }
    }
    // ciecz wokół otworu jest wzburzona, dopóki się nie zaleje
    if (S.nDziur) {
      dziuraDo = czas + 2.4; plusk = Math.min(plusk + dt * 16, 3);
      for (let q = 0; q < 24 && plusk >= 1; q++) {
        let k = Math.floor(los() * K.nBinow);
        for (let i = 0; i < K.nBinow && !((S.dziury[k >> 5] >>> (k & 31)) & 1); i++) k = k + 1 < K.nBinow ? k + 1 : 0;
        plusk--;
        const R = 40 + los() * 45, th = los() * 6.2832; G.rzut(K.srodki[k * 3], K.srodki[k * 3 + 1], K.srodki[k * 3 + 2], _p, _n); baza(_n[0], _n[1], _n[2]);
        const c = Math.cos(th) * R, s = Math.sin(th) * R; G.rzut(_p[0] + e1[0] * c + e2[0] * s, _p[1] + e1[1] * c + e2[1] * s, _p[2] + e1[2] * c + e2[2] * s, _p, _n);
        zdarzenie(_p[0], _p[1], _p[2], 15 + los() * 12, 0, 520, 0, 120, ZERO); obudz(_p[0], _p[1], _p[2], 190, 1.6);
      }
    }
    const dziury = czas < dziuraDo;
    sym.U.dziury.value = dziury ? 1 : 0;
    if (dziury) for (const i of kafleDziur) doCzasu[i] = Math.max(doCzasu[i], czas + 0.4); else kafleDziur.length = 0;
    // pęknięcie: czoło rozrywania biegnie od punktu trafienia
    let droga = -1;
    if (pekT >= 0) {
      const p0 = Math.max(0, pekT - 0.02) * V_CZOLA; pekT += dt; droga = Math.max(0, pekT - 0.02) * V_CZOLA;
      if (dt > 0 && droga < 2200) kroplePekniecia(p0 - 60, droga + 40, dt);
      if (droga > 2900) { pekT = -1; droga = -1; }
    }
    sym.U.pek.value.set(pek[0], pek[1], pek[2], droga);
    // zdarzenia: lej narasta przez ~50 ms, promień razem z nim — efekt wychodzi z punktu trafienia
    let nZ = 0;
    if (dt > 0) for (const q of kolejka) {
      if (!q.zyje) continue;
      const a = q.t; q.t += dt;
      if (q.t <= 0) continue;
      const f0 = sm(a / NAROST), f1 = sm(q.t / NAROST), w = f1 - f0;
      if (nZ < MAKS_ZDARZEN) {
        sym.zdA[nZ].set(q.x, q.y, q.z, q.r * (0.5 + 0.5 * f1)); sym.zdB[nZ].set(q.gl * w, q.roz * w, q.zar * w, q.A * (0.35 + 0.65 * f1)); sym.zdC[nZ].set(q.kx, q.ky, q.kz, q.ziarno); nZ++;
      }
      if (q.t >= NAROST) q.zyje = false;
    }
    sym.U.nZd.value = nZ; stat.zdarzenia = nZ;
    // światła błysków
    let nS = 0;
    for (const s of swiatla) {
      if (s.t >= s.T) continue;
      s.t += dt; const f = Math.max(0, 1 - s.t / s.T), m = s.moc * f * f * Math.min(1, s.t / 0.012 + 0.25);
      O.swA[nS].set(s.x, s.y, s.z, s.zas); O.swB[nS].set(s.r * m, s.g * m, s.b * m, 0); nS++;
    }
    O.U.nSw.value = nS;
    // aktywne kafle: najpierw żywe (rysunek i symulacja), potem te do wyzerowania
    const calosc = widoczny > 0.002 || droga >= 0;
    if (dt > 0 || policzone) {
      let n = 0;
      for (let i = 0; i < nK; i++) if (doCzasu[i] > czas) wpis(n++, i, 0);
      nFal = n;
      if (calosc) for (let i = 0; i < nK; i++) if (doCzasu[i] <= czas) wpis(n++, i, 131072);
      nRys = n;
      for (let i = 0; i < nK; i++) if (byla[i] && !(calosc || doCzasu[i] > czas)) wpis(n++, i, 65536);
      nLicz = n;
      if (n) sym.lista.value.needsUpdate = true;
      policzone = false;
    }
    pow.geo.instanceCount = nRys; pow.siatka.visible = pow.siatkaK.visible = nRys > 0;
    kor.klatka(pekT >= 0 ? dt * 1.9 : dt, O.U.kam.value);   // gdy pole pęka, korona opada razem z błoną
    const sa = krople.klatka(czas);
    const rysuje = nRys > 0 || kor.n > 0 || sa;
    rysowany = rysuje; if (rysuje) tlo.wl = true;
    stat.kafle = nRys; stat.korony = kor.n; stat.krople = krople.wydane;
    return rysuje || nLicz > 0;
  }
  function wpis(n, i, flaga) {
    const k = G.kafle[i], s = k.s, o = n * 4;
    L[o] = s.off + k.j * s.nb + k.i; L[o + 1] = s.nb; L[o + 2] = s.f | (k.i << 3) | (k.j << 13); L[o + 3] = i | flaga;
  }
  function compute(renderer, dt) {
    if (nLicz === 0) { nPuste++; return; }
    sym.krok(renderer, dt, nLicz, nFal);
    for (let n = 0; n < nLicz; n++) { const w = L[n * 4 + 3]; byla[w & 65535] = w & 65536 ? 0 : 1; }
    nLicz = 0; policzone = true;
  }
  function warm(renderer) {
    // pusty przebieg: wszystkie kernele po jednym kaflu z flagą zerowania
    wpis(0, 0, 65536); sym.lista.value.needsUpdate = true; sym.U.nZd.value = 0;
    sym.krok(renderer, 1 / 100, 1);
  }
  function czysc() {
    doCzasu.fill(-1); stare.fill(0); kor.czysc(); krople.czysc(); kafleDziur.length = 0; dziuraDo = -1; wersja = -1; pekT = -1; widoczny = 0; slabe = 0; zalegle = 0; nRys = 0; policzone = true;
    for (const q of kolejka) q.zyje = false; for (const s of swiatla) s.t = s.T;
    pow.geo.instanceCount = 0; pow.siatka.visible = pow.siatkaK.visible = false; rysowany = false;
  }
  return { siatki: [pow.siatkaK, pow.siatka, kor.siatka, krople.siatka], siatkiDist: [], instancje: true, trafienie, pekniecie, klatka, compute, warm, czysc, stat: () => ({ ...stat, kopie: tlo.kopie }), wnetrze: { G, sym, O, pow, kor, krople } };
}
