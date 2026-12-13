// ============================================================
// RANA OD BRONI JAKO KULA (2026-12-08; zgłoszenie użytkownika: „strzał z broni — uderzenie w bok — prostokąt na statku.
// a powinno być koło i to w różnych miejscach”). Sam OBRAZ — rozgrywka bez zmian (kadłub ma jedną warstwę komórek, trafienie
// zabija komórki w kole widzianym z góry; zasada żelazna 1).
//
// Rejestr ran po stronie renderu, per ród kadłuba (`dmgKey` — wraki dziedziczą): środek trafienia w komórkach kratownicy,
// promień kuli i WZGLĘDNA wysokość środka (ułamek wysokości kadłuba w tym miejscu — z haszu trafienia, więc rany wypadają
// na różnych wysokościach burty; model zna wysokości dopiero przy zapisie pola). Zapis pola skóry (hullSkin3D.js
// `writeHullSkinField(hull, wound)`) daje martwej komórce w kuli zakres wysokości [środek − h, środek + h], h = √(R² − d²):
// model znika tylko w nim, pancerz nad i pod kraterem zostaje; kolejne trafienia w to samo miejsce sumują zakresy (aż do
// całej wysokości — wtedy komórka jak dawniej znika w całości). Zgniot przy taranie, cięcie wiązką i rozpad (rozdarcia —
// `HullDamageMap.onHullNodeLost`) wymuszają całą wysokość komórki (`forceFull`). Tryb `column` — dawny słup.
// Źródło wpisów: `HullDamageMap.onHullImpact` (krater trafienia, nie rzaz) — ta sama droga w trybie off i w workerze
// (rekordy DMG_HOOK). Bez three, testy w Node: tests/wnetrzeRan.test.mjs.
// ============================================================

// POPRAWKA 2026-12-09 (test użytkownika w grze: „nadal prostokąty”): kadłub jest w miejscu trafienia NISKI (Bellator:
// mediana wysokości pokład − dno 62 j., 10% komórek < 33 j.), a kula o promieniu dziury w 2D (armata 36 j., najmniejsza
// rana 18 j.) obejmowała całą wysokość — rejestr oddawał „cała wysokość” i rana była słupem. Teraz promień w PIONIE to
// najwyżej `vFrac` wysokości kadłuba w tym miejscu (kula spłaszczona do elipsoidy), środek w `tMin..tMax`, więc jedno
// trafienie nigdy nie sięga pokładu ani dna; wysokość środka z GŁADKIEGO szumu po położeniu na kadłubie (`tCells`) + mały
// rozrzut — ogień w to samo miejsce trzyma jedną wysokość (dawny hasz per trafienie rozciągał ranę w pionową szczelinę),
// a każde kolejne trafienie w zasięgu wcześniejszej rany powiększa jej pion o `grow` — po kilku trafieniach pełna wysokość.
export const WOUND_HEIGHT = Object.freeze({
  cap: 48,            // ran na ród (pierścień — najstarsze wypadają)
  tMin: 0.34,         // środek rany: ułamek wysokości kadłuba (od dna)
  tMax: 0.66,
  tCells: 7,          // okres gładkiego szumu wysokości środka [komórki] (ok. 100 j. przy komórce 15 j.)
  tJitter: 0.04,      // rozrzut wysokości pojedynczego trafienia
  vFrac: 0.28,        // promień w pionie ≤ vFrac × wysokość kadłuba w miejscu rany (jedno trafienie: 56% wysokości)
  grow: 0.15,         // każde wcześniejsze trafienie w zasięgu nowej rany: pion × (1 + grow · n) — ok. 10 trafień w to samo miejsce = pełna wysokość
  radiusMul: 1.15,    // promień kuli = promień dziury w 2D × radiusMul + ½ komórki (każda zabita komórka ma swój zakres)
  minCells: 0.6,      // najmniejszy promień dziury [komórki] (trafienie bez krateru na miarę rany)
  // rozdarcie (węzeł stracony poza bronią) w zasięgu rany tuż po trafieniu to skutek TEGO trafienia (węzeł bez oparcia po
  // zerwanych belkach krateru) — nie wymusza całej wysokości; później (taran w ranę) — wymusza
  tearGraceMs: 500,
  // KRATER OD POKŁADU (2026-12-09, zgłoszenie użytkownika z gry: „uderzenia od broni niby robią krater, ale nie robią”):
  // kula w połowie wysokości burty jest widoczna tylko z boku, a z kamery gry (z góry / pochylonej) pokład nad nią zostaje
  // cały — rana wygląda jak osmalenie. Komórka W GŁĘBI kadłuba (cały sąsiedni pas modelu w obrysie) dostaje krater
  // otwarty od pokładu: [pokład − głębokość, pokład], głębokość ≤ `bowl` × wysokość kadłuba (misa — płytsza ku brzegowi
  // rany); kula w połowie wysokości zostaje tylko na komórkach BRZEGU (burta).
  bowl: 0.55
});
let _now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Siła płatków brzegu (0..1) z rodzaju zdarzenia — krok D (shader: hullSkin3D.js, `w` martwej komórki = −siła). */
export const PETAL = Object.freeze({ weapon: 1.0, tear: 0.6, cut: 0.15, unknown: 0.4 });
const FL = 6;   // latX, latY, R [komórki], t (ułamek wysokości), mnożnik pionu (powtórne trafienia), czas wpisu [ms]
let _mode = 'sphere';
let _modeVer = 0;
let _bowl = true;   // krater od pokładu w głębi kadłuba (false — dawna kula w połowie wysokości wszędzie; A/B harnessu)
const _byKey = new Map();

function entry(key) {
  let e = _byKey.get(key);
  if (!e) {
    e = { n: 0, head: 0, data: new Float64Array(WOUND_HEIGHT.cap * FL), ver: 0, full: null };
    _byKey.set(key, e);
  }
  return e;
}

/** Gładki szum wartości 2D (−1…1) w komórkach kratownicy — wysokość środka rany po położeniu na kadłubie. */
export function woundHeightNoise(x, y, key = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const h = (a, b) => woundHash(a, b, key) * 2 - 1;
  const a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Hasz punktu trafienia → [0, 1) (bez Math.random — obraz powtarzalny). */
export function woundHash(a, b, c) {
  let h = Math.imul((a * 73856093) | 0, 0x9e3779b1) ^ Math.imul((b * 19349663) | 0, 0x85ebca6b) ^ Math.imul((c * 83492791) | 0, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export const HullWoundHeights = {
  /** 'sphere' (rana-kula, domyślnie) | 'column' (dawny słup przez całą wysokość). */
  setMode(mode) {
    const m = mode === 'column' ? 'column' : 'sphere';
    if (m !== _mode) { _mode = m; _modeVer++; }
    return _mode;
  },
  mode() { return _mode; },

  /**
   * Rana od broni: środek (latX, latY) w komórkach kratownicy (aLat skóry), promień dziury w 2D `radius` [j.], komórka
   * `cs` [j.]; `seed` — liczba do haszu wysokości (np. x, y trafienia). Albo `t` wprost (0..1, testy).
   */
  note(key, latX, latY, radius, cs, seed = 0, t = null) {
    if (!(key > 0) || !Number.isFinite(latX) || !Number.isFinite(latY) || !(cs > 0)) return;
    const e = entry(key);
    const W = WOUND_HEIGHT;
    const rCells = Math.max(W.minCells, (Number(radius) || 0) / cs) * W.radiusMul + 0.5;
    let tt;
    if (Number.isFinite(t)) tt = Math.max(0, Math.min(1, t));
    else {
      const n = woundHeightNoise(latX / W.tCells, latY / W.tCells, key & 0xffff);
      const j = (woundHash(Math.round(latX * 7), Math.round(latY * 7), Math.round(seed) | 0) * 2 - 1) * W.tJitter;
      tt = Math.max(W.tMin, Math.min(W.tMax, (W.tMin + W.tMax) * 0.5 + n * (W.tMax - W.tMin) * 0.5 + j));
    }
    // powtórne trafienia: wcześniejsze rany, w których zasięgu leży środek nowej — pion rośnie
    let prior = 0;
    for (let w = 0; w < e.n; w++) {
      const q = w * FL, dx = latX - e.data[q], dy = latY - e.data[q + 1], R = e.data[q + 2];
      if (dx * dx + dy * dy < R * R) prior++;
    }
    const o = e.head * FL;
    e.data[o] = latX; e.data[o + 1] = latY; e.data[o + 2] = rCells; e.data[o + 3] = tt; e.data[o + 4] = 1 + W.grow * prior;
    e.data[o + 5] = _now();
    e.head = (e.head + 1) % W.cap;
    if (e.n < W.cap) e.n++;
    e.ver++;
  },

  /** Komórka (ix, iy) zniszczona poza bronią (zgniot, rozpad, cięcie) — cała wysokość. */
  forceFull(key, ix, iy) {
    if (!(key > 0)) return;
    // zapamiętane także w rodzie bez ran-kul: rozdarcie (zgniot, rozpad) daje płatki brzegu średniej siły (petalAt)
    const e = entry(key);
    const now = _now(), D = e.data;
    for (let w = 0; w < e.n; w++) {
      const o = w * FL;
      if (now - D[o + 5] > WOUND_HEIGHT.tearGraceMs) continue;
      const dx = ix - D[o], dy = iy - D[o + 1], R = D[o + 2] + 1;
      if (dx * dx + dy * dy < R * R) return;   // skutek świeżego trafienia
    }
    if (!e.full) e.full = new Set();
    const k = ix * 65536 + iy;
    if (e.full.has(k)) return;
    e.full.add(k);
    e.ver++;
  },

  /**
   * GŁĘBIA ZGNIOTU I RAN (krok D, 2026-12-09): siła odgięcia płatków brzegu przy martwej komórce (ix, iy) z rodzaju
   * zdarzenia — rana od broni (wybuch, trafienie) `PETAL.weapon`, rozdarcie (zgniot przy taranie, rozpad, cięcie wraku)
   * `PETAL.tear`, reszta (rzaz wiązki, nieznane) `PETAL.cut`.
   */
  petalAt(key, ix, iy) {
    const e = _byKey.get(key);
    if (!e) return PETAL.cut;
    if (e.full && e.full.has(ix * 65536 + iy)) return PETAL.tear;
    const D = e.data;
    for (let w = 0; w < e.n; w++) {
      const o = w * FL;
      const dx = ix - D[o], dy = iy - D[o + 1], R = D[o + 2];
      if (dx * dx + dy * dy < R * R) return PETAL.weapon;
    }
    return PETAL.cut;
  },

  /** A/B harnessu (`wnetrze-ran-gra.mjs --krater stary`): false — kula w połowie wysokości także w głębi kadłuba. */
  setBowl(on) { on = !!on; if (on !== _bowl) { _bowl = on; _modeVer++; } },

  /** Zmiana spoza rejestru, która wymaga ponownego zapisu martwych komórek wszystkich rodów (opcja głębi zgniotu). */
  touch() { _modeVer++; },

  /** Naprawa / zwolnienie rodu — rany zapomniane. */
  clear(key) {
    if (_byKey.delete(key)) _modeVer++;
  },

  /** Wersja rejestru dla rodu (zmiana = ponowny zapis martwych komórek). */
  version(key) {
    const e = _byKey.get(key);
    return (e ? e.ver : 0) * 64 + (_mode === 'column' ? 1 : 0) + _modeVer * 2;
  },

  /** Czy ród ma rany-kule (tryb `sphere` i co najmniej jeden wpis). */
  has(key) {
    if (_mode !== 'sphere') return false;
    const e = _byKey.get(key);
    return !!(e && e.n);
  },

  /**
   * Zakres wysokości rany w komórce (ix, iy): kadłub od `zb` do `zt` [j. ciała] → out[0] dół, out[1] góra; false — komórka
   * znika w całości (brak rany-kuli, tryb `column`, wymuszona cała wysokość, zakres obejmuje cały kadłub).
   * `edge` — komórka na brzegu obrysu modelu (burta): kula w połowie wysokości; w głębi (false) — krater od pokładu.
   */
  rangeAt(key, ix, iy, zb, zt, cs, out, edge = true) {
    if (_mode !== 'sphere') return false;
    const e = _byKey.get(key);
    if (!e || !e.n || !(zt > zb)) return false;
    if (e.full && e.full.has(ix * 65536 + iy)) return false;
    let lo = Infinity, hi = -Infinity;
    const D = e.data;
    const H = zt - zb;
    for (let w = 0; w < e.n; w++) {
      const o = w * FL;
      const dx = ix - D[o], dy = iy - D[o + 1], R = D[o + 2];
      const d2 = dx * dx + dy * dy;
      if (d2 >= R * R) continue;
      // elipsoida: promień w pionie ≤ vFrac · wysokość kadłuba (× wzrost od powtórnych trafień)
      const s = Math.sqrt(1 - d2 / (R * R));
      if (!edge && _bowl) {
        // misa od pokładu (środek kuli na pokładzie, pion ≤ bowl · wysokość)
        const depth = s * Math.min(R * cs, WOUND_HEIGHT.bowl * H) * (D[o + 4] || 1);
        if (zt - depth < lo) lo = zt - depth;
        if (zt + 1 > hi) hi = zt + 1;
        continue;
      }
      const rv = Math.min(R * cs, WOUND_HEIGHT.vFrac * H) * (D[o + 4] || 1);
      const h = s * rv;
      const zc = zb + D[o + 3] * (zt - zb);
      if (zc - h < lo) lo = zc - h;
      if (zc + h > hi) hi = zc + h;
    }
    if (!(hi > lo)) return false;
    if (lo <= zb && hi >= zt) return false;
    out[0] = Math.max(lo, zb - 1);
    out[1] = Math.min(hi, zt + 1);
    return true;
  },

  /** Testy: stan na zero; `now` — zegar wpisów [ms] (domyślnie performance.now). */
  reset(now = null) { _byKey.clear(); _mode = 'sphere'; _bowl = true; _modeVer++; if (typeof now === 'function') _now = now; },
  stats() { let n = 0; for (const e of _byKey.values()) n += e.n; return { keys: _byKey.size, wounds: n, mode: _mode }; }
};
