// RAKIETY: lot w 3D (czysty moduł: bez three i DOM). Przeniesione z dema miasta (`dema/miasto-lot/rakietyLot.js` —
// tam re-eksport; obraz i trafienia dema — `rakiety.js`) do rdzenia nowej gry (krok 3: rakiety okrętów, `walka/walka.js`
// — bez grawitacji i gruntu: `krokRakiety(r, dt, 0, -Infinity)`).
//
// Lot Bellatorem nad miastem — RAKIETY:
//
// Wyrzutnie Bellatora (gniazda `cruise-17…20`, `gniazda.js`): dwa Grady (`grad_launcher` — 24 mikrorakiety w salwie)
// i dwie wyrzutnie Cruise (`missile_rack` — 3 ciężkie pociski). Liczby lotu z karty broni gry (`MASTER_WEAPONS`), a fazy
// jak w grze (reguła `rakiety`, „Feel”): ZIMNY WYRZUT z komory wzdłuż pojemnika (prędkość wyrzutu gaśnie e^(−1,8 t / tZ),
// grawitacja świata g = 400 — rakieta przysiada), ZAPŁON (ciąg do prędkości przelotowej), WACHLARZ salwy (kurs rozłożony
// na `dispersal` stopni przez `dispersalTime` z lekkim wznoszeniem), NAPROWADZANIE (obrót ograniczony, narasta od 40 %
// przez 1 s; kluczenie `weave` / `weaveHz` gaśnie przed fazą końcową) i ZEJŚCIE z góry na cel: punkt celowania jest
// podniesiony o `luk` daleko od celu i opada do celu w strefie końcowej — rakiety idą łukiem i spadają na dach / grunt.
// W odróżnieniu od gry wysokość jest prawdziwa (3D): cel to punkt pod kursorem (dach, ściana, grunt), Grad rozsiewa
// salwę po kole `rozrzut` wokół niego (punkt na dachu albo gruncie — `wysokoscPod` strony). Zapalnik: odległość do celu
// < `zapalnik`, grunt (z ≤ 0) albo minięcie celu. Bez alokacji w locie (stan rakiety — obiekt z puli strony).

import { MASTER_WEAPONS } from '../../data/weapons.js';

const DEG = Math.PI / 180;
export const G_RAKIET = 400;

/**
 * Rakiety dema (karta broni gry + strojenie miasta). `przeladowanie` [s] — demo: krócej niż w grze (karta: Grad 9 s,
 * Cruise 7,5 s — salwa na klik bez długiego czekania); `rozrzut` [m] — koło wokół celu; `trafienie` — krater i pchnięcie
 * w solverze (`zniszczenia.trafienie`: r, J, glebokosc przebicia, obrazenia — pula wieży; Tempest = 1), `wybuch` — moc
 * efektu trafienia (`wybuchyTrafien.js`: Tempest 0,4, Yamato 1); obraz: `dlugosc` i `promien` kadłubka [m], `plomien`
 * (długość, szerokość [m], jasność HDR), `dym` (szerokość na starcie i po rozroście [m], życie [s], gęstość).
 */
export const RAKIETY = Object.freeze({
  grad_launcher: Object.freeze({
    rodzaj: 'grad',
    przeladowanie: 3.6,
    rozrzut: 70,
    trafienie: Object.freeze({ r: 8, J: 45, glebokosc: 10, obrazenia: 2.5, wybuch: 0.55, rodz: 'mala' }),
    dlugosc: 5.5, promien: 0.32,
    plomien: Object.freeze({ dl: 16, szer: 3.2, jasn: 14 }),
    dym: Object.freeze({ w0: 1.4, w1: 7, zycie: 3.0, gestosc: 0.32 }),
  }),
  missile_rack: Object.freeze({
    rodzaj: 'cruise',
    przeladowanie: 3.0,
    rozrzut: 10,
    trafienie: Object.freeze({ r: 15, J: 140, glebokosc: 26, obrazenia: 20, wybuch: 1.6, rodz: 'glowna' }),
    dlugosc: 12, promien: 0.75,
    plomien: Object.freeze({ dl: 30, szer: 6, jasn: 16 }),
    dym: Object.freeze({ w0: 2.6, w1: 14, zycie: 5.0, gestosc: 0.5 }),
  }),
  mars_hydra: Object.freeze({
    rodzaj: 'hydra', dlugosc: 14, promien: 0.9,
    plomien: Object.freeze({ dl: 33, szer: 7, jasn: 16 }),
    dym: Object.freeze({ w0: 2.6, w1: 14, zycie: 4, gestosc: 0.5 })
  }),
  mars_hydra_sub: Object.freeze({
    rodzaj: 'micro', dlugosc: 6, promien: 0.36,
    plomien: Object.freeze({ dl: 16, szer: 3.2, jasn: 14 }),
    dym: Object.freeze({ w0: 1.4, w1: 6, zycie: 1.6, gestosc: 0.25 })
  }),
  // Ciężka torpeda z rur dziobowych „Olimpa”.
  mars_kerber: Object.freeze({
    rodzaj: 'cruise', dlugosc: 30, promien: 2.1,
    plomien: Object.freeze({ dl: 58, szer: 13, jasn: 15 }),
    dym: Object.freeze({ w0: 5, w1: 24, zycie: 5, gestosc: 0.5 })
  }),
  // Groty plazmy Terra Novy: `dlugosc` i `promien` samego grotu, `plomien` to jego warkocz, `dym` to ślad zjonizowanego gazu.
  tn_fulmen_s: Object.freeze({
    rodzaj: 'plazma', dlugosc: 8, promien: 0.95,
    plomien: Object.freeze({ dl: 22, szer: 3.5, jasn: 10 }),
    dym: Object.freeze({ w0: 0.9, w1: 3.1, zycie: 1.5, gestosc: 0.29 })
  }),
  tn_fulmen: Object.freeze({
    rodzaj: 'plazma', dlugosc: 13, promien: 1.5,
    plomien: Object.freeze({ dl: 34, szer: 5.4, jasn: 11 }),
    dym: Object.freeze({ w0: 1.3, w1: 4.6, zycie: 1.5, gestosc: 0.34 })
  }),
  tn_fulmen_t: Object.freeze({
    rodzaj: 'plazma', dlugosc: 28, promien: 3.2,
    plomien: Object.freeze({ dl: 74, szer: 10.5, jasn: 12 }),
    dym: Object.freeze({ w0: 3, w1: 11, zycie: 1.5, gestosc: 0.42 })
  })
});

/**
 * Parametry lotu z karty broni gry (`MASTER_WEAPONS`) — wartości domyślne jak pocisk manewrujący. `czasLotu` [s] —
 * samozniszczenie (demo miasta: 9 s); nowa gra podaje go z zasięgu po mnożniku (`lotBroni`, `walka/bronie.js`).
 */
export function parametryRakiety(id, czasLotu = 9) {
  const def = MASTER_WEAPONS[id] || {};
  const R = RAKIETY[id] || RAKIETY.missile_rack;
  return Object.freeze({
    id, ...R,
    salwa: Math.max(1, def.burstCount | 0 || 1),
    odstep: Number(def.burstDelay) || 0.1,
    v: Number(def.baseSpeed) || 1800,
    zasieg: (Number(def.baseRange) || 4000) * 1.6,
    wyrzut: Number(def.ejectSpeed) || 450,
    zaplon: Number(def.ignitionDelay) || 0.2,
    ciag: Number(def.boostAccel) || 2400,
    skret: (Number(def.turnRate) || 600) * DEG,
    skretStart: (Number(def.launchTurnRate) || 300) * DEG,
    wachlarz: (Number(def.dispersal) || 30) * DEG,
    czasWachlarza: Number(def.dispersalTime) || 0.4,
    kluczenie: (Number(def.weave) || 0) * DEG,
    kluczenieHz: Number(def.weaveHz) || 1,
    luk: Number(def.cruiseAltitude) || 80,
    zapalnik: Math.max(18, Math.min(60, Number(def.proximityRadius) || 30)),
    strefaKoncowa: Number(def.terminalRadius) || 220,
    czasLotu: Number(czasLotu) > 0 ? Number(czasLotu) : 9,
  });
}

/** Generator z ziarnem (mulberry32) — rozrzut salw bez Math.random. */
export function los(z) {
  let a = z >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pusty stan rakiety (pula strony — alokacja raz). */
export function stanRakiety() {
  return {
    zyje: false, par: null, t: 0, faza: 0,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, v: 0,
    // wyrzut: prędkość względna komory (gaśnie) i prędkość okrętu
    ex: 0, ey: 0, ez: 0, ox: 0, oy: 0, oz: 0,
    cx: 0, cy: 0, cz: 0, d0: 1,
    wachlarz: 0, faza0: 0, budynek: null,
    wybuch: false, wx: 0, wy: 0, wz: 0,
  };
}

/**
 * Start rakiety z komory: pozycja wylotu (x, y, z), kierunek pojemnika (dx, dy, dz — jednostkowy), prędkość okrętu,
 * cel (cx, cy, cz), numer w salwie k z n (wachlarz), los — generator strony.
 */
export function wystrzel(r, par, x, y, z, dx, dy, dz, ovx, ovy, ovz, cx, cy, cz, k, n, losuj, budynek = null) {
  r.zyje = true; r.par = par; r.t = 0; r.faza = 0;
  r.x = x; r.y = y; r.z = z;
  r.ex = dx * par.wyrzut; r.ey = dy * par.wyrzut; r.ez = dz * par.wyrzut;
  r.ox = ovx; r.oy = ovy; r.oz = ovz;
  r.vx = ovx + r.ex; r.vy = ovy + r.ey; r.vz = ovz + r.ez;
  r.v = Math.sqrt(r.vx * r.vx + r.vy * r.vy + r.vz * r.vz);
  r.cx = cx; r.cy = cy; r.cz = cz;
  r.d0 = Math.max(1, Math.sqrt((cx - x) ** 2 + (cy - y) ** 2 + (cz - z) ** 2));
  // wachlarz: kurs rozłożony równo po salwie (z małym rozrzutem), kluczenie w innej fazie dla każdej
  const u = n > 1 ? k / (n - 1) - 0.5 : 0;
  r.wachlarz = (u + (losuj() - 0.5) * (n > 1 ? 0.5 / n : 0)) * par.wachlarz;
  r.faza0 = losuj() * Math.PI * 2;
  r.budynek = budynek;
  r.wybuch = false;
  return r;
}

/** Mikrorakiety wychodzą po obwodzie stożka skierowanego na cel. Z bliska zwężają rozstaw. */
export function wypuscMikrorakiete(r, par, nosiciel, k, n, losuj) {
  const p = nosiciel, dx = p.cx - p.x, dy = p.cy - p.y, dz = p.cz - p.z;
  const poziom = Math.sqrt(dx * dx + dy * dy), d = Math.sqrt(poziom * poziom + dz * dz);
  const a = Math.atan2(dy, dx), b = Math.atan2(dz, poziom);
  const faza = p.faza0 + 2 * Math.PI * k / n, kat = 0.5 * par.wachlarz * Math.min(1, d / 1200);
  const cy = Math.cos(a), sy = Math.sin(a), cp = Math.cos(b), sp = Math.sin(b);
  const f = Math.cos(kat), bok = Math.sin(kat) * Math.cos(faza), gora = Math.sin(kat) * Math.sin(faza);
  const x = (f * cp - gora * sp) * cy - bok * sy, y = (f * cp - gora * sp) * sy + bok * cy, z = f * sp + gora * cp;
  wystrzel(r, par, p.x, p.y, p.z, x, y, z, 0, 0, 0, p.cx, p.cy, p.cz, k, n, losuj);
  r.v = p.v;
  r.vx = x * p.v; r.vy = y * p.v; r.vz = z * p.v;
  r.t = par.zaplon; r.faza = 1;
}

const _d = [0, 0, 0];
/** Obrót wektora prędkości (vx, vy, vz) ku kierunkowi (ax, ay, az — jednostkowy) najwyżej o kąt `maks` [rad]. */
function obroc(r, ax, ay, az, maks) {
  const v = Math.max(1e-6, Math.sqrt(r.vx * r.vx + r.vy * r.vy + r.vz * r.vz));
  const ux = r.vx / v, uy = r.vy / v, uz = r.vz / v;
  const c = Math.max(-1, Math.min(1, ux * ax + uy * ay + uz * az));
  const kat = Math.acos(c);
  if (kat <= maks || kat < 1e-6) { r.vx = ax * v; r.vy = ay * v; r.vz = az * v; return; }
  // slerp: składowa prostopadła do u w płaszczyźnie (u, a)
  let px = ax - ux * c, py = ay - uy * c, pz = az - uz * c;
  const pl = Math.sqrt(px * px + py * py + pz * pz);
  if (pl < 1e-9) return;
  px /= pl; py /= pl; pz /= pl;
  const cs = Math.cos(maks), sn = Math.sin(maks);
  r.vx = (ux * cs + px * sn) * v; r.vy = (uy * cs + py * sn) * v; r.vz = (uz * cs + pz * sn) * v;
}

/** Kierunek (jednostkowy) do _d: kurs `kurs` [rad] w płaszczyźnie, wzniesienie `el` [rad]. */
function kierunek(kurs, el) {
  const ce = Math.cos(el);
  _d[0] = Math.cos(kurs) * ce; _d[1] = Math.sin(kurs) * ce; _d[2] = Math.sin(el);
  return _d;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Krok lotu (dt ≤ 1/120 s — strona dzieli dłuższe klatki); g — grawitacja świata (przestrzeń: 0), zGruntu — wysokość
 * gruntu zapalnika (przestrzeń: −Infinity). Zwraca true, gdy rakieta wybuchła w tym kroku (punkt
 * w wx, wy, wz; `zyje` = false). Bez alokacji.
 */
export function krokRakiety(r, dt, g = G_RAKIET, zGruntu = 0.5) {
  if (!r.zyje) return false;
  const P = r.par;
  r.t += dt;
  if (r.t < P.zaplon) {
    // ZIMNY WYRZUT: prędkość względna komory gaśnie, rakieta przysiada w grawitacji
    const k = Math.exp((-1.8 * dt) / P.zaplon);
    r.ex *= k; r.ey *= k; r.ez = r.ez * k - g * dt;
    r.vx = r.ox + r.ex; r.vy = r.oy + r.ey; r.vz = r.oz + r.ez;
  } else {
    if (r.faza === 0) r.faza = 1;
    // ZAPŁON: prędkość rośnie z ciągiem do przelotowej (kierunek zostaje)
    const v = Math.sqrt(r.vx * r.vx + r.vy * r.vy + r.vz * r.vz);
    const nv = Math.min(P.v, v + P.ciag * dt);
    if (v > 1e-3) { const s = nv / v; r.vx *= s; r.vy *= s; r.vz *= s; }
    else { r.vx = 0; r.vy = 0; r.vz = nv; }
    const tz = r.t - P.zaplon;
    const ex = r.cx - r.x, ey = r.cy - r.y, ez = r.cz - r.z;
    const dh = Math.sqrt(ex * ex + ey * ey);
    const d = Math.sqrt(dh * dh + ez * ez);
    const kursCelu = Math.atan2(ey, ex);
    if (tz < P.czasWachlarza) {
      // WACHLARZ: kurs rozłożony po salwie, wznoszenie
      if (P.rodzaj !== 'micro') {
        const a = kierunek(kursCelu + r.wachlarz, 22 * DEG);
        obroc(r, a[0], a[1], a[2], P.skretStart * dt);
      } // Mikrorakieta zachowuje kierunek z chwili rozdziału.
    } else {
      // NAPROWADZANIE: punkt celowania podniesiony o łuk daleko od celu, kluczenie gaśnie w strefie końcowej
      if (r.faza === 1) r.faza = 2;
      const koniec = P.strefaKoncowa;
      const lukZ = P.luk * smooth(koniec * 0.6, koniec + 500, dh);
      const ax = r.cx - r.x, ay = r.cy - r.y, az = r.cz + lukZ - r.z;
      const al = Math.max(1e-6, Math.sqrt(ax * ax + ay * ay + az * az));
      let kurs = Math.atan2(ay, ax);
      const el = Math.asin(Math.max(-1, Math.min(1, az / al)));
      const zanik = smooth(koniec, koniec + 400, d);
      kurs += Math.sin(r.faza0 + 2 * Math.PI * P.kluczenieHz * tz) * P.kluczenie * zanik;
      const a = kierunek(kurs, el);
      const narast = 0.4 + 0.6 * Math.min(1, tz / 1.0);
      const wKoncu = d < koniec ? 1.6 : 1;
      obroc(r, a[0], a[1], a[2], P.skret * narast * wKoncu * dt);
      if (d < koniec) r.faza = 3;
    }
  }
  // ruch i zapalnik (odcinek kroku: najbliższy punkt do celu)
  const px = r.x, py = r.y, pz = r.z;
  r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
  r.v = Math.sqrt(r.vx * r.vx + r.vy * r.vy + r.vz * r.vz);
  if (r.t >= P.zaplon) {
    const sx = r.x - px, sy = r.y - py, sz = r.z - pz;
    const s2 = sx * sx + sy * sy + sz * sz;
    const u = s2 > 1e-9 ? Math.min(1, Math.max(0, ((r.cx - px) * sx + (r.cy - py) * sy + (r.cz - pz) * sz) / s2)) : 1;
    const qx = px + sx * u - r.cx, qy = py + sy * u - r.cy, qz = pz + sz * u - r.cz;
    if (qx * qx + qy * qy + qz * qz < P.zapalnik * P.zapalnik) return detonuj(r, r.cx, r.cy, r.cz);
  }
  if (r.z <= zGruntu) return detonuj(r, r.x, r.y, zGruntu);
  if (r.t > P.czasLotu) return detonuj(r, r.x, r.y, r.z);
  return false;
}

function detonuj(r, x, y, z) {
  r.zyje = false;
  r.wybuch = true;
  r.wx = x; r.wy = y; r.wz = z;
  return true;
}
