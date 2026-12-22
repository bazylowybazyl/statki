// src/3d/warp/kilwater/lejekSlad.js — ŚLAD TORU LEJKA KILWATERA (moduł czysty: bez three, DOM i okna).
//
// Decyzja użytkownika 2026-12-14 („Lejek ze śladem”, docs/WARP-KILWATER-wdrozenie.md § 11): kilwater skoku gracza staje się
// BRYŁĄ — przezroczystym lejkiem refrakcji wokół toru lotu — a osią lejka jest PRAWDZIWA historia toru statku (punkty
// w świecie), nie prosta za rufą. Tu: historia toru i próbkowanie jej po długości łuku dla pierścieni lejka.
//
//  • `SladToru` — pierścień punktów (Float64Array: x, y, z sceny Core3D i droga od początku zapisu). Pozycje świata to
//    miliony jednostek — trzymamy je w double na CPU; do shadera idą względem początku przy statku (`probkuj`: wynik
//    względem głowy śladu — małe liczby, float32 wystarczy).
//  • `probkuj(odl, n, pos, tan)` — punkty śladu w odległościach `odl[i]` ZA środkiem kadłuba wzdłuż toru (ujemne — przed
//    dziobem: prosta wzdłuż kursu `kurs`); za najstarszym punktem — prosta wstecz jego kierunkiem (lejek wzoru sięga
//    dalej, niż statek przeleciał w skoku — narastanie wzoru, ksztalt.js). Styczne — różnice sąsiednich próbek.
//  • `promienLejka(sW, szerK, scisk)` — promień przekroju lejka [j. wzoru] w miejscu sW wzoru klina (lustro shadera
//    `lejekTSL.js`): ramię klina wzoru Gemini (kilwaterTSL.js: kelvinProfile — armPos, armSigma) + 2,2 σ jego zboczy,
//    przez szerokość (uWideK) i ścieśnienie (uWakeSqueeze). Obrys lejka w rzucie z góry = klin tafli.
// Układ: scena Core3D (X wschód, Y północ, Z w górę); kurs — wektor jednostkowy w tej scenie.

/** Okręt wzoru: środek kadłuba przed środkiem okrętu wzoru [j. wzoru] — kilwaterGracza.js: HULL_AHEAD (2,98 − 5,035 / 2). */
export const LEJEK_KADLUB_PRZED = 2.98 - (2.98 + 2.055) * 0.5;

/** Strojenie lejka (nie wygląd — wygląd to wzór tafli): pierścienie, zasięg, zapis śladu. */
export const LEJEK = Object.freeze({
  pierscienie: 128,        // pierścieni wzdłuż toru (wierzchołki z bufora śladu)
  wokol: 48,               // odcinków wokół osi
  przod: 3.9,              // lejek zaczyna się tyle przed środkiem okrętu wzoru [j. wzoru] (dziób 2,98, czoło łuku dziobowego 3,75)
  zasieg: 1100,            // najdalej za statkiem [j. wzoru]: ogon wzoru exp(−0,0042 · s) = 0,01
  gestosc: 1.6,            // pierścienie gęściej przy statku: odległość ∝ t^gestosc
  krokZapisu: 0.02,        // nowy punkt śladu po drodze ≥ tyle × długość kadłuba (albo zmianie kursu)
  pojemnosc: 8192,         // punktów w pierścieniu historii
  zbocza: 2.2,             // promień = ramię klina + zbocza × σ ramienia (obrys zewnętrznych zboczy fali)
  lukCzolo: 3.75,          // łuk dziobowy wzoru: czoło paraboli (2,95 + grubość grzbietu) [j. wzoru] …
  lukGrzbiet: 0.6,         // … zapas na grubość grzbietu w poprzek [uw] …
  lukOd: -3.0, lukDo: -8.5, // … i jego zanik za rufą (gs) — dalej sam klin
  wnetrzeOd: 0.85,         // kamera w przekroju bliżej osi niż …
  wnetrzeDo: 1.25          // … tyle × promień: mapowanie wzoru „z wnętrza” (kąt wokół osi), dalej „z zewnątrz”
});

/**
 * Promień przekroju lejka [j. wzoru] w miejscu sW wzoru klina (lustro `lejekTSL.js`): większy z (1) ramienia klina
 * + zboczy i (2) łuku dziobowego wzoru (kelvinProfile: bowCurve = 2,95 − 0,34 · uw² — parabola otwarta do tyłu, szersza
 * od ramion przy kadłubie; + grubość grzbietu), który gaśnie za rufą (gs(−8,5, −3)) — z góry lejek obejmuje łuk dziobowy
 * wokół kadłuba jak tafla, dalej jest stożkiem klina.
 */
export function promienLejka(sW, szerK = 2, scisk = 1) {
  const sBehind = Math.max(0, 2.4 - sW);
  const arm = 0.38 + sBehind * 0.202;
  const sig = 0.42 + sBehind * 0.022;
  const klin = arm + LEJEK.zbocza * sig;
  const luk = (Math.sqrt(Math.max(0, LEJEK.lukCzolo - sW) / 0.34) + LEJEK.lukGrzbiet) * gladkoGs(LEJEK.lukDo, LEJEK.lukOd, sW);
  return Math.max(klin, luk) / Math.max(1e-6, szerK * scisk);
}
/** smoothstep GLSL (kilwaterTSL.js: gs) — także krawędzie e0 > e1. */
export function gladkoGs(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * SKALA UKŁADU (podgląd orbit rozsuniętych × n — `gra.html?orbity=`, prędkości warpa i hipercruise'u × n; docelowa skala
 * nierozstrzygnięta): w lejku od drogi w jednostkach świata zależy tylko koniec śladu „w miejscu kopu” (i próg teleportu
 * historii). Wzór, przekrój, odstęp pierścieni i zasięg są w jednostkach wzoru (skala kadłuba), a tempo żyłek z automatu
 * (prędkość znormalizowana). Długość klina od kopu [j. wzoru] = droga od kopu / (k · skala) — przy × n obraz przy statku
 * ten sam.
 */
export function dlugoscOdKopu(droga, drogaKopu, k, skala = 1) {
  return Math.max(0, (droga - drogaKopu) / (Math.max(1e-6, k) * Math.max(1e-6, skala)));
}

/** Odległości pierścieni ZA środkiem kadłuba [j. świata]: od `przodKad` (ujemne — przed) do `koniec`, gęściej przy statku. */
export function odleglosciPierscieni(przodKad, koniec, n, out = new Float64Array(n), gestosc = LEJEK.gestosc) {
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0;
    out[i] = przodKad + (koniec - przodKad) * Math.pow(t, gestosc);
  }
  return out;
}

export class SladToru {
  constructor(pojemnosc = LEJEK.pojemnosc) {
    this.cap = pojemnosc;
    this.p = new Float64Array(pojemnosc * 4);   // x, y, z, droga
    this.n = 0;                                  // ile punktów
    this.head = -1;                              // indeks najnowszego
    this.droga = 0;                              // droga do najnowszego zapisanego punktu
    this.gx = 0; this.gy = 0; this.gz = 0;       // głowa (bieżące miejsce statku — nie zawsze zapisane)
    this.drogaGlowy = 0;
    this.kx = 1; this.ky = 0; this.kz = 0;       // kurs (jednostkowy, scena)
    this.minKrok = 20;
    this.progTeleportu = 4e6;      // [j.] skok głowy dalej niż to w jednej klatce — historia od nowa (× skala układu)
  }

  wyczysc() { this.n = 0; this.head = -1; this.droga = 0; this.drogaGlowy = 0; }

  /** Kop skoku: historia zaczyna się w miejscu kopu. Ślad za nim idzie prosto wstecz kursu, nie po manewrach sprzed skoku. */
  odTeraz() { this.wyczysc(); this._dodaj(this.gx, this.gy, this.gz, 0); }

  /** Bieżące miejsce środka kadłuba (scena) i kurs; nowy punkt historii po drodze ≥ minKrok albo zmianie kursu. */
  zapisz(x, y, z, kx, ky, kz = 0) {
    const kl = Math.sqrt(kx * kx + ky * ky + kz * kz) || 1;
    this.kx = kx / kl; this.ky = ky / kl; this.kz = kz / kl;
    this.gx = x; this.gy = y; this.gz = z;
    if (this.n === 0) { this._dodaj(x, y, z, 0); this.drogaGlowy = 0; return; }
    const o = this.head * 4, p = this.p;
    const dx = x - p[o], dy = y - p[o + 1], dz = z - p[o + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    // skok poza ciągłość (teleport, nowa scena) — historia od nowa
    if (d > this.progTeleportu) { this.wyczysc(); this._dodaj(x, y, z, 0); this.drogaGlowy = 0; return; }
    this.drogaGlowy = this.droga + d;
    if (d >= this.minKrok) this._dodaj(x, y, z, this.drogaGlowy);
  }

  _dodaj(x, y, z, droga) {
    this.head = (this.head + 1) % this.cap;
    const o = this.head * 4, p = this.p;
    p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = droga;
    this.droga = droga;
    if (this.n < this.cap) this.n++;
  }

  /** Droga od początku zapisu do głowy [j.] (narastanie „w świecie”: droga od kopu = drogaGlowy − droga w chwili kopu). */
  get drogaTeraz() { return this.drogaGlowy; }

  /**
   * Punkty śladu w odległościach `odl[0..n)` ZA głową (rosnąco; ujemne — przed dziobem, prosta kursem). Wynik względem
   * GŁOWY (pos: x, y, z na pierścień — float32 wystarczy), styczne `tan` (jednostkowe, kierunek ruchu). `prosto` — cała
   * oś wzdłuż kursu, bez historii (ładowanie skoku stoi na osi kadłuba, a nie na torze, którym okręt przyleciał).
   */
  probkuj(odl, n, pos, tan, prosto = false) {
    if (prosto) {
      for (let i = 0; i < n; i++) {
        const o3 = i * 3, d = -odl[i];
        pos[o3] = this.kx * d; pos[o3 + 1] = this.ky * d; pos[o3 + 2] = this.kz * d;
        tan[o3] = this.kx; tan[o3 + 1] = this.ky; tan[o3 + 2] = this.kz;
      }
      return n;
    }
    const p = this.p, cap = this.cap;
    const gx = this.gx, gy = this.gy, gz = this.gz;
    // odcinek: od głowy (droga drogaGlowy) wstecz po punktach historii
    let idx = this.head, left = this.n;      // bieżący punkt „B” (starszy koniec odcinka)
    let ax = gx, ay = gy, az = gz, aDroga = this.drogaGlowy;   // młodszy koniec odcinka
    let bx = gx, by = gy, bz = gz, bDroga = this.drogaGlowy;
    if (left > 0) {
      const o = idx * 4;
      bx = p[o]; by = p[o + 1]; bz = p[o + 2]; bDroga = p[o + 3];
      left--;
    }
    // kierunek „wstecz” za najstarszym punktem (ostatni niezerowy odcinek)
    let wx = -this.kx, wy = -this.ky, wz = -this.kz;
    for (let i = 0; i < n; i++) {
      const d = odl[i];
      const o3 = i * 3;
      if (d <= 0) {
        pos[o3] = this.kx * -d; pos[o3 + 1] = this.ky * -d; pos[o3 + 2] = this.kz * -d;
        continue;
      }
      const cel = this.drogaGlowy - d;          // droga punktu
      // przesuń odcinek wstecz, aż B będzie przed celem (bDroga ≤ cel)
      while (bDroga > cel && left > 0) {
        ax = bx; ay = by; az = bz; aDroga = bDroga;
        idx = (idx - 1 + cap) % cap;
        const o = idx * 4;
        bx = p[o]; by = p[o + 1]; bz = p[o + 2]; bDroga = p[o + 3];
        left--;
        const sx = ax - bx, sy = ay - by, sz = az - bz, sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
        if (sl > 1e-6) { wx = -sx / sl; wy = -sy / sl; wz = -sz / sl; }
      }
      let x, y, z;
      if (bDroga <= cel && aDroga > bDroga) {
        const f = (cel - bDroga) / (aDroga - bDroga);
        x = bx + (ax - bx) * f; y = by + (ay - by) * f; z = bz + (az - bz) * f;
      } else {
        // za najstarszym punktem: prosta wstecz kierunkiem ostatniego odcinka (albo kursu)
        const sx = ax - bx, sy = ay - by, sz = az - bz, sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
        if (sl > 1e-6) { wx = -sx / sl; wy = -sy / sl; wz = -sz / sl; }
        const e = Math.max(0, bDroga - cel);
        x = bx + wx * e; y = by + wy * e; z = bz + wz * e;
      }
      pos[o3] = x - gx; pos[o3 + 1] = y - gy; pos[o3 + 2] = z - gz;
    }
    // styczne (kierunek ruchu = ku głowie): różnice sąsiadów; przed dziobem — kurs
    for (let i = 0; i < n; i++) {
      const o3 = i * 3;
      let tx, ty, tz;
      if (odl[i] <= 0 || n < 2) { tx = this.kx; ty = this.ky; tz = this.kz; }
      else {
        const a = i > 0 ? i - 1 : i, b = i < n - 1 ? i + 1 : i;
        tx = pos[a * 3] - pos[b * 3]; ty = pos[a * 3 + 1] - pos[b * 3 + 1]; tz = pos[a * 3 + 2] - pos[b * 3 + 2];
        const l = Math.sqrt(tx * tx + ty * ty + tz * tz);
        if (l > 1e-9) { tx /= l; ty /= l; tz /= l; } else { tx = this.kx; ty = this.ky; tz = this.kz; }
      }
      tan[o3] = tx; tan[o3 + 1] = ty; tan[o3 + 2] = tz;
    }
    return n;
  }
}

/**
 * Obrys WYPUKŁY w miejscu: promienie `r[i]` pierścieni w miejscach `s[i]` (malejąco) → górna otoczka wklęsła. Bryła obrotowa
 * o takim obrysie jest wypukła, więc na promień kamery przypada jedna warstwa ścian tylnych (dwie nadpisywałyby się nawzajem).
 * `stos` — bufor roboczy indeksów (Int32Array ≥ n).
 */
export function obrysWypukly(s, r, n, stos) {
  let m = 0;
  for (let i = 0; i < n; i++) {
    while (m >= 2) {
      const a = stos[m - 2], b = stos[m - 1];
      // punkt b na odcinku a–i albo pod nim — odpada
      if ((r[b] - r[a]) * (s[a] - s[i]) <= (r[i] - r[a]) * (s[a] - s[b])) m--; else break;
    }
    stos[m++] = i;
  }
  for (let k = 0; k < m - 1; k++) {
    const a = stos[k], b = stos[k + 1], ds = s[a] - s[b];
    for (let i = a + 1; i < b; i++) r[i] = ds > 1e-9 ? r[a] + (r[b] - r[a]) * (s[a] - s[i]) / ds : Math.max(r[a], r[b]);
  }
  return r;
}

/**
 * Kamera względem lejka: odległość punktu (względem głowy) od OSI (łamana pierścieni `pos`) i promień przekroju tam
 * (liniowo między pierścieniami, `rr` [j. świata]); `q` = najmniejsze d / r wzdłuż osi (< 1 — kamera w lejku). Zwraca
 * { d, r, i, q } — sterownik włącza ściany tylne przy q < LEJEK.wnetrzeDo (+ zapas).
 */
export function kameraWLejku(cx, cy, cz, pos, rr, n, out = { d: Infinity, r: 0, i: -1, q: Infinity }) {
  out.d = Infinity; out.r = 0; out.i = -1; out.q = Infinity;
  for (let i = 0; i < n - 1; i++) {
    const a = i * 3, b = a + 3;
    const sx = pos[b] - pos[a], sy = pos[b + 1] - pos[a + 1], sz = pos[b + 2] - pos[a + 2];
    const L2 = sx * sx + sy * sy + sz * sz;
    let t = L2 > 1e-12 ? ((cx - pos[a]) * sx + (cy - pos[a + 1]) * sy + (cz - pos[a + 2]) * sz) / L2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = cx - pos[a] - sx * t, dy = cy - pos[a + 1] - sy * t, dz = cz - pos[a + 2] - sz * t;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz), r = rr[i] + (rr[i + 1] - rr[i]) * t;
    const q = d / Math.max(1e-6, r);
    if (q < out.q) { out.q = q; out.d = d; out.r = r; out.i = i; }
  }
  return out;
}
