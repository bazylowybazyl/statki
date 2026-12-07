// Lot Bellatorem nad miastem — RAKIETY z wyrzutni Bellatora (zlecenie 2026-12-06: „są też missiles”).
//
// Cztery wyrzutnie w gniazdach `cruise-17…20` (`gniazda.js`): dwa Grady (salwa 24 mikrorakiet) i dwie wyrzutnie Cruise
// (salwa 3 ciężkich pocisków). Ogień (broń w ręku „rakiety”, LPM): każda gotowa wyrzutnia odpala salwę w punkt pod
// kursorem — rakieta po rakiecie co `burstDelay` karty broni, kolejno z komór pojemnika (`Turret.fire` dema Atlasa:
// wylot komory w świecie i szarpnięcie pojemnika), Grad rozsiewa salwę po kole wokół celu (punkt na dachu albo gruncie
// z kolumn szablonu budynku), Cruise idzie w cel. Lot — `rakietyLot.js` (zimny wyrzut, zapłon, wachlarz, naprowadzanie,
// zejście z góry), w podkrokach ≤ 1/120 s. Obraz (`efektyDymu.js`): kadłubek, płomień dyszy i łuna, smuga dymu
// (rozrasta się, dryfuje, gorący początek), para zimnego wyrzutu przy komorze. Trafienie: krater i pula obrażeń wieży
// w solverze (`zniszczenia.trafienie` — budynek pod punktem się budzi), wybuch trafienia (`wybuchyTrafien.js`, moc
// z broni), przy Cruise dodatkowo kłąb dymu i pyłu. Bez alokacji w locie (pula rakiet), los z ziarna.
import * as THREE from 'three/webgpu';
import { RAKIETY, parametryRakiety, stanRakiety, wystrzel, krokRakiety, los } from './rakietyLot.js';
import { wysokoscPod } from './promien.js';

const MAX_RAKIET = 192;
const KOM = 300;

/**
 * o: { okret (`zbudujBellatora`: wieze), zn (zniszczenia — opcjonalnie), efekty (`efektyDymu.js`), wybuchy
 * (`wybuchyTrafien.js` — opcjonalnie), kratery (`krateryGruntu.js` — opcjonalnie: krater Cruise / ślad Grada w gruncie) }. Wynik: { wyrzutnie, ogien(cel, budynek, lot), klatka(dt, lot), gotowe(),
 * stats() }.
 */
export function utworzRakiety({ okret, zn = null, efekty, wybuchy = null, kratery = null }) {
  const losuj = los(20261206 ^ 0x5bd1);
  const wyrzutnie = okret.wieze.filter((t) => RAKIETY[t.weaponId]).map((t, k) => ({
    t, par: parametryRakiety(t.weaponId), k, gotowa: 0, zostalo: 0, nast: 0, nr: 0, cel: [0, 0, 0], budynek: null,
  }));
  const rakiety = Array.from({ length: MAX_RAKIET }, () => Object.assign(stanRakiety(), { slad: -1, i: 0 }));
  const stat = { salwy: 0, wystrzelone: 0, trafienia: 0, wPowietrzu: 0, pominiete: 0 };
  let zegar = 0;

  // siatka katalogu (wysokość dachu w punkcie rozrzutu): komórka 300 m
  const siatka = new Map();
  const klucz = (a, b) => a * 100003 + b;
  if (zn) {
    for (const b of zn.katalog) {
      for (let a = Math.floor((b.x - b.r) / KOM); a <= Math.floor((b.x + b.r) / KOM); a++) {
        for (let c = Math.floor((b.y - b.r) / KOM); c <= Math.floor((b.y + b.r) / KOM); c++) {
          const kk = klucz(a, c);
          if (!siatka.has(kk)) siatka.set(kk, []);
          siatka.get(kk).push(b);
        }
      }
    }
  }
  /** Wysokość dachu w punkcie (x, y): kolumny szablonu śpiącego / obudzonego budynku (przewrócony — grunt), inaczej 0. */
  function dachPod(x, y) {
    if (!zn) return 0;
    const l = siatka.get(klucz(Math.floor(x / KOM), Math.floor(y / KOM)));
    if (!l) return 0;
    let H = 0;
    for (const b of l) {
      if (b.stan !== 'spi' && b.stan !== 'zyje') continue;
      if (b.stan === 'zyje' && b.przewrocony) continue;
      const sz = zn.szablony.get(b.plik);
      if (!sz) continue;
      H = Math.max(H, wysokoscPod(sz, b, x, y));
    }
    return H;
  }

  /**
   * Ogień: każda gotowa wyrzutnia zaczyna salwę w `cel` (THREE.Vector3 — punkt pod kursorem), `budynek` — śpiący
   * budynek pod kursorem (pobudka przy trafieniu). Zwraca liczbę wyrzutni, które zaczęły salwę.
   */
  function ogien(cel, budynek = null) {
    if (!cel) return 0;
    let n = 0;
    for (const w of wyrzutnie) {
      if (zegar < w.gotowa || w.zostalo > 0) continue;
      w.zostalo = w.par.salwa; w.nr = 0; w.nast = zegar + w.k * 0.05;
      w.cel[0] = cel.x; w.cel[1] = cel.y; w.cel[2] = cel.z; w.budynek = budynek;
      w.gotowa = zegar + w.par.przeladowanie + w.par.salwa * w.par.odstep;
      stat.salwy++;
      n++;
    }
    return n;
  }

  const _p = new THREE.Vector3(), _d = new THREE.Vector3();
  let biezaca = null, lotTeraz = null;
  /** Wylot komory (wołane z Turret.fire): rakieta z puli w cel salwy (Grad — rozrzut po kole wokół celu). */
  const wylot = (pos, dir) => {
    const w = biezaca;
    const r = rakiety.find((q) => !q.zyje && q.slad < 0);
    if (!r) { stat.pominiete++; return; }
    const P = w.par;
    let cx = w.cel[0], cy = w.cel[1], cz = w.cel[2];
    if (P.rozrzut > 0 && w.nr > 0) {
      // pierwsza rakieta salwy w cel, reszta po kole (gęściej przy środku)
      const a = losuj() * Math.PI * 2, rr = P.rozrzut * Math.sqrt(losuj());
      cx += Math.cos(a) * rr; cy += Math.sin(a) * rr;
      cz = dachPod(cx, cy);
    }
    const L = lotTeraz;
    wystrzel(r, P, pos.x, pos.y, pos.z, dir.x, dir.y, dir.z, L ? L.vx : 0, L ? L.vy : 0, L ? L.vz : 0, cx, cy, cz, w.nr, P.salwa, losuj, w.nr === 0 ? w.budynek : null);
    r.i = w.k;
    stat.wystrzelone++;
    // para zimnego wyrzutu przy komorze (zostaje w miejscu — okręt odlatuje)
    efekty.kleb(pos.x, pos.y, pos.z, dir.x * 25, dir.y * 25, dir.z * 25, P.dlugosc * 0.5, P.dlugosc * 2.2, 1.3 + 0.6 * losuj(), 0.45,
      0.82, 0.82, 0.84, 0, 1, 0.45, 0.12, 2.2, 6, 0, 1, 0.4);
  };

  /** Wybuch rakiety r w punkcie (wx, wy, wz): krater i obrażenia w solverze, efekt trafienia, kłęby (Cruise). */
  function trafienie(r) {
    const P = r.par, T = P.trafienie;
    const v = Math.max(1e-6, Math.sqrt(r.vx * r.vx + r.vy * r.vy + r.vz * r.vz));
    const dx = r.vx / v, dy = r.vy / v, dz = r.vz / v;
    stat.trafienia++;
    if (zn) zn.trafienie({ x: r.wx, y: r.wy, z: r.wz, dir: [dx, dy, dz], r: T.r, J: T.J, glebokosc: T.glebokosc, obrazenia: T.obrazenia, rodz: T.rodz, b: r.budynek, maxWyrwa: 0.45 });
    if (wybuchy) wybuchy.trafienie(r.wx, r.wy, r.wz, dx, dy, dz, T.wybuch);
    // w grunt: Cruise — mały krater z wałem, Grad — ślad spalenizny (`krateryGruntu.js`)
    if (kratery && r.wz < 3) {
      if (P.rodzaj === 'cruise') kratery.dodaj({ x: r.wx, y: r.wy, r: 9 + 3 * losuj(), zar: 0.5 });
      else kratery.slad({ x: r.wx, y: r.wy, r: 4.5 + 2 * losuj(), zar: 0.3 });
    }
    if (P.rodzaj === 'cruise') {
      // ciężki pocisk: kłąb dymu nad punktem i pył przy ziemi
      for (let i = 0; i < 5; i++) {
        const a = losuj() * Math.PI * 2, s = losuj();
        efekty.kleb(r.wx + Math.cos(a) * 10 * s, r.wy + Math.sin(a) * 10 * s, Math.max(4, r.wz + 6), Math.cos(a) * 30 * s, Math.sin(a) * 30 * s, 20 + 25 * losuj(),
          10 + 5 * losuj(), 30 + 18 * losuj(), 4 + 2 * losuj(), 0.5, 0.15, 0.14, 0.13, i < 1 ? 1.6 : 0.3, 1, 0.42, 0.1, 0.9, 10, losuj() * 0.1, 1, 0.6);
      }
    }
  }

  /**
   * Klatka: kolejne rakiety salw (komory po kolei), lot w podkrokach, obraz (kadłubek, płomień, smuga), wybuchy.
   * `lot` — stan lotu okrętu (vx, vy, vz — prędkość dziedziczona przy wyrzucie).
   */
  function klatka(dt, lot = null) {
    zegar += dt;
    lotTeraz = lot;
    // salwy: następna komora co `odstep`
    for (const w of wyrzutnie) {
      while (w.zostalo > 0 && zegar >= w.nast) {
        biezaca = w;
        w.t.cool = 0;
        w.t.fire(wylot, _p, _d);
        w.t.cool = 0;
        w.zostalo--; w.nr++;
        w.nast += w.par.odstep;
      }
    }
    // lot
    const kroki = Math.max(1, Math.ceil(dt * 120));
    const h = dt / kroki;
    let wPowietrzu = 0;
    for (const r of rakiety) {
      if (!r.zyje) continue;
      const P = r.par;
      for (let k = 0; k < kroki && r.zyje; k++) {
        if (krokRakiety(r, h)) {
          if (r.slad >= 0) { efekty.punktSladu(r.slad, r.wx, r.wy, r.wz, true); efekty.koniecSladu(r.slad); }
          r.slad = -1;
          trafienie(r);
        }
      }
      if (!r.zyje) continue;
      wPowietrzu++;
      const v = Math.max(1e-6, r.v);
      const ex = r.vx / v, ey = r.vy / v, ez = r.vz / v;
      efekty.kadlubek(r.x, r.y, r.z, ex, ey, ez, P.dlugosc, P.promien, 0.5, 0.52, 0.55, 0);
      if (r.t >= P.zaplon) {
        // smuga od zapłonu, płomień i łuna dyszy (migocze)
        const D = P.dlugosc * 0.5;
        const nx = r.x - ex * D, ny = r.y - ey * D, nz = r.z - ez * D;
        if (r.slad < 0) r.slad = efekty.slad(P.dym.w0, P.dym.w1, P.dym.zycie, P.dym.gestosc, 0.78, 0.77, 0.76, 0.7, P.rodzaj === 'grad' ? 9 : 14);
        // odstęp punktów z prędkości: pierścień śladu (96 punktów) obejmuje cały tor (~2–3 km), przy wyrzucie gęsto
        efekty.punktSladu(r.slad, nx, ny, nz, false, Math.min(60, Math.max(P.rodzaj === 'grad' ? 9 : 14, r.v * 0.022)));
        efekty.glowaSladu(r.slad, nx, ny, nz);
        const narast = Math.min(1, (r.t - P.zaplon) / 0.08);
        const mig = 0.85 + 0.3 * losuj();
        const L = P.plomien.dl * narast * mig;
        efekty.swiatlo(nx, ny, nz, nx - ex * L, ny - ey * L, nz - ez * L, P.plomien.szer * 0.5, 1.0, 0.5, 0.16, P.plomien.jasn * narast, 0);
        efekty.swiatlo(nx, ny, nz, nx, ny, nz, P.plomien.szer * 1.4, 1.0, 0.55, 0.2, 2.2 * narast, 2);
      }
    }
    stat.wPowietrzu = wPowietrzu;
  }

  return {
    wyrzutnie, ogien, klatka,
    /** Wyrzutnie gotowe do salwy (bez trwającej salwy i przeładowania). */
    gotowe: () => wyrzutnie.filter((w) => zegar >= w.gotowa && w.zostalo === 0).length,
    /** Odbudowa / czyszczenie: rakiety w locie znikają (ślady dogasa `efekty.wyczysc`). */
    wyczysc() { for (const r of rakiety) { r.zyje = false; r.slad = -1; } for (const w of wyrzutnie) w.zostalo = 0; },
    stats: () => ({ ...stat, wyrzutnie: wyrzutnie.length, gotowe: wyrzutnie.filter((w) => zegar >= w.gotowa && w.zostalo === 0).length }),
  };
}
