// PALMA NOVA, MORZE: dane gruntu, wody i podłóg (czyste: bez three, DOM i okna). Wytwarza je `scripts/blender/tor21/miasto-b/morze/wypiek.py`.
// Raster ma oczko 12 m. Tutaj: rozpakowanie bajtów, granica z dawnym miastem i drzewo kafli do rysowania gruntu.

/** `morze.json` + rozpakowane bajty obu plików → warstwy rastra i siatki. */
export function odczytajMorze(opis, mapy, siatki) {
  const { nx, ny, krok, x0, g0, warstwy } = opis.mapy, n = nx * ny, W = { nx, ny, krok, x0, g0 };
  const d = new DataView(mapy.buffer, mapy.byteOffset, mapy.byteLength);
  for (const w of warstwy) {
    const dwa = w.typ === 'i2', t = dwa ? new Int16Array(n) : new Uint8Array(n);
    if (w.od + n * (dwa ? 2 : 1) > mapy.byteLength) throw new RangeError('morze-mapy.bin: za krótki plik, warstwa ' + w.nazwa);
    // wiersz zapisany różnicami w x; tablica typowana sama zawija sumę
    for (let j = 0, k = 0, o = w.od; j < ny; j++) for (let i = 0, a = 0; i < nx; i++, k++) { if (dwa) { a = (a + d.getInt16(o, true)) << 16 >> 16; o += 2; } else a = (a + mapy[o++]) & 255; t[k] = a; }
    W[w.nazwa] = t;
  }
  const b = siatki.byteOffset % 4 ? siatki.slice() : siatki, f32 = ([od, ile]) => new Float32Array(b.buffer, b.byteOffset + od, ile), u32 = ([od, ile]) => new Uint32Array(b.buffer, b.byteOffset + od, ile);
  return { opis, mapy: W, lustra: f32(opis.lustra.poz), podlogi: opis.podlogi.map((q) => ({ ...q, V: f32(q.wierzcholki), T: u32(q.trojkaty) })) };
}

const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Pas, na którym grunt schodzi skarpą pod dawną płytę [m], i wysokość, na której się pod nią chowa. */
export const SKARPA = 34, POD_PLYTA = -7;
/** Gdzie laguna sięga granicy, zostaje przed nią bulwar tej szerokości [m] razem ze skarpą: inaczej dawna płyta i pałac wisiałyby nad wodą. */
export const BULWAR_GRANICY = 92, H_BULWARU_GRANICY = 17;
/**
 * Grunt kończy się na granicy z dawnym miastem: `odleglosc(x, t)` — metry od niej, ujemne w środku. Skarpa schodzi pod płytę, więc styk nie ma
 * pionowej ściany ani szpary; `skarpa(x, g, metry od wody)` podaje jej szerokość, gdy ma być łagodniejsza niż `SKARPA`. Za zagięciem tarasu grunt wchodzi pod łuk pokładu sam, tam liczy się granica z końca płaskiej części.
 */
export function przytnijGrunt(W, odleglosc, zalom = 8800, skarpa = null) {
  const { nx, ny, krok, x0, g0, grunt, brzeg, piasek, plac } = W, B = 8;
  for (let j = 0; j < ny; j++) {
    const g = g0 + j * krok; if (g < 0) continue;
    const t = Math.min(g, zalom - 40);
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * krok, d = odleglosc(x, t);
      if (d < -900) { i += B; continue; }                    // głęboko w mieście: granica jest dalej niż następne oczka
      const k = j * nx + i, dalej = Math.max(0, (-d - 250) / 650), lad = (d + BULWAR_GRANICY - 2600 * dalej * dalej) * 10;      // 900 m od granicy brzeg jest już głębiej niż toń: bez tego na lagunie był prosty uskok barwy
      // bulwar: brzeg cofa się od granicy, a grunt wychodzi z wody łagodną plażą
      if (brzeg && brzeg[k] < lad && d < 400) { const byla = brzeg[k] < 0; brzeg[k] = Math.min(30000, lad); if (byla && lad > -200) { grunt[k] = Math.max(grunt[k], Math.round(Math.min(H_BULWARU_GRANICY, 14 + lad * .012) * 10)); if (piasek) piasek[k] = Math.min(piasek[k] || 255, 14); if (plac && lad > 160) plac[k] = 0; } }
      const sz = skarpa && d > -260 && brzeg ? skarpa(x, g, brzeg[k] * .1) : SKARPA;
      if (d < -sz) continue; grunt[k] = Math.round((POD_PLYTA + (grunt[k] * .1 - POD_PLYTA) * gladko(0, sz, -d)) * 10);
    }
  }
  return W;
}

/** Dwuliniowo z warstwy → wartość w jednostkach warstwy. */
export function czytajWarstwe(W, T, x, g) {
  const u = Math.min(W.nx - 1.001, Math.max(0, (x - W.x0) / W.krok)), v = Math.min(W.ny - 1.001, Math.max(0, (g - W.g0) / W.krok)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * W.nx + i;
  return (T[k] * (1 - a) + T[k + 1] * a) * (1 - b) + (T[k + W.nx] * (1 - a) + T[k + W.nx + 1] * a) * b;
}

// ── Kafle gruntu ──
/** Kafel ma BOK × BOK oczek; poziom p ma oczko 12 · 2^p m. Najgrubszy poziom to jeden rząd czterech kafli na całe miasto. */
export const BOK = 32, POZIOMOW = 6;
/**
 * Drzewo kafli: dla każdego węzła największy błąd wysokości [m], gdy rysuje go jego poziom, oraz zakres wysokości. Woda i place mają błąd zero,
 * więc idą najgrubszym poziomem, a wzgórza dostają tyle trójkątów, ile widać.
 */
export function drzewoKafli(W) {
  const { nx, ny, grunt: H } = W, poziomy = [];
  for (let p = 0; p < POZIOMOW; p++) {
    const s = 1 << p, m = BOK * s, kx = Math.ceil((nx - 1) / m), ky = Math.max(1, Math.floor((ny - 1) / m)), blad = new Float32Array(kx * ky), lo = new Float32Array(kx * ky).fill(1e9), hi = new Float32Array(kx * ky).fill(-1e9), q = 1 / s;
    for (let kj = 0; kj < ky; kj++) for (let ki = 0; ki < kx; ki++) {
      const w = kj * kx + ki, i0 = ki * m, j0 = kj * m;
      if (p) {      // zakres i błąd dzieci
        const c = poziomy[p - 1]; for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const x = 2 * ki + a, y = 2 * kj + b; if (x < c.kx && y < c.ky) { const v = y * c.kx + x; blad[w] = Math.max(blad[w], c.blad[v]); lo[w] = Math.min(lo[w], c.lo[v]); hi[w] = Math.max(hi[w], c.hi[v]); } }
        if (hi[w] - lo[w] < .05) continue;      // płasko: niczego nie trzeba liczyć
      }
      for (let b = 0; b < BOK; b++) for (let a = 0; a < BOK; a++) {
        const i = i0 + a * s, j = j0 + b * s, i1 = Math.min(nx - 1, i + s), j1 = Math.min(ny - 1, j + s); if (i >= nx - 1) break;
        const h00 = H[j * nx + i], h10 = H[j * nx + i1], h01 = H[j1 * nx + i], h11 = H[j1 * nx + i1];
        if (!p) { lo[w] = Math.min(lo[w], h00 * .1, h10 * .1, h01 * .1, h11 * .1); hi[w] = Math.max(hi[w], h00 * .1, h10 * .1, h01 * .1, h11 * .1); continue; }
        // te same dwa trójkąty co w siatce kafla (przekątna z rogu 00 do 11)
        for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
          const u = x * q, v = y * q, jj = j + y, ii = i + x; if (jj >= ny || ii >= nx) continue;
          const z = u >= v ? h00 + (h10 - h00) * u + (h11 - h10) * v : h00 + (h11 - h01) * u + (h01 - h00) * v, e = Math.abs(H[jj * nx + ii] - z) * .1; if (e > blad[w]) blad[w] = e;
        }
      }
    }
    poziomy.push({ kx, ky, m, blad, lo, hi });
  }
  return poziomy;
}

/** Najwięcej kafli w kadrze: budżet morza i gruntu z kontraktu (0,5 mln trójkątów razem z luftami, murem i wodospadami). */
export const NAJWIECEJ_KAFLI = 150;
/**
 * Wybór kafli dla oka. Kolejka podziału: dopóki błąd kafla na ekranie przekracza próg, zastępują go cztery mniejsze. Bez alokacji.
 * `wybierz(oko { px, g, h }, przod [3] w ramie, F, aspect, W)` wypełnia `dane` (4 liczby na kafel: i, j, krok w oczkach, fartuch [m]) i oddaje liczbę kafli.
 */
export function wyborKafli(W, poziomy, { X0, r, prog = 1.35, najwiecej = NAJWIECEJ_KAFLI } = {}) {
  const N = najwiecej + 8, dane = new Float32Array(N * 4), stos = new Int32Array(4096), waga = new Float32Array(4096), stan = { ile: 0, prog, uciete: 0 };
  const { krok, x0, g0 } = W;
  // Ułamek zwracany z funkcji ląduje na stercie, a kafli do oceny jest kilkaset na klatkę: wynik idzie przez tablicę.
  const OK_ = new Float64Array(8), WY = new Float64Array(1);      // oko x, y, z, przód x, y, z, tangens stożka, ogniskowa
  /** Błąd kafla w pikselach → `WY[0]`; −1 — poza kadrem albo schowany pod płytą. */
  function blad(p, ki, kj) {
    WY[0] = -1;
    const P = poziomy[p], w = kj * P.kx + ki; if (P.hi[w] < POD_PLYTA + 1.5) return;
    const ox = OK_[0], oy = OK_[1], oz = OK_[2], fx = OK_[3], fy = OK_[4], fz = OK_[5], tg = OK_[6];
    const m = P.m * krok, xa = x0 + ki * m - X0, ya = -2160 - (g0 + (kj + 1) * m), cx = xa + m / 2, cy = ya + m / 2, zg = cx * cx / (2 * r), za = P.lo[w] - 419, zb = P.hi[w] - 419, cz = (za + zb) / 2;
    const dx = Math.max(Math.abs(ox - cx) - m / 2, 0), dy = Math.max(Math.abs(oy - (cy - zg)) - m / 2, 0), dz = Math.max(Math.abs(oz - cz) - (zb - za) / 2, 0), d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    // kula kafla wobec stożka widoku
    const R = Math.sqrt(m * m / 2 + (zb - za) * (zb - za) / 4) + 60, vx = cx - ox, vy = cy - zg - oy, vz = cz - oz, a = vx * fx + vy * fy + vz * fz, b = Math.sqrt(Math.max(0, vx * vx + vy * vy + vz * vz - a * a));
    if (b - R * Math.sqrt(1 + tg * tg) > a * tg) return;
    WY[0] = P.blad[w] * OK_[7] / Math.max(d, 30);
  }
  // kopiec: największy błąd na górze
  let n = 0;
  function dodaj(p, i, j) { blad(p, i, j); const b = WY[0]; if (b < 0) return; let k = n++; while (k > 0) { const o = (k - 1) >> 1; if (waga[o] >= b) break; waga[k] = waga[o]; stos[k] = stos[o]; k = o; } waga[k] = b; stos[k] = p << 24 | j << 12 | i; }
  function zdejmij() {
    n--; if (!(n > 0)) return; const b = waga[n], q = stos[n]; let k = 0;
    for (;;) { let c = 2 * k + 1; if (c >= n) break; if (c + 1 < n && waga[c + 1] > waga[c]) c++; if (waga[c] <= b) break; waga[k] = waga[c]; stos[k] = stos[c]; k = c; }
    waga[k] = b; stos[k] = q;
  }
  function wybierz(oko, przod, ogniskowa, aspect, wiersze) {
    OK_[0] = oko.x; OK_[1] = oko.y; OK_[2] = oko.z; OK_[3] = przod[0]; OK_[4] = przod[1]; OK_[5] = przod[2]; OK_[6] = wiersze / 2 / ogniskowa * Math.sqrt(1 + aspect * aspect) * 1.04; OK_[7] = ogniskowa; n = 0;
    const T = POZIOMOW - 1, G = poziomy[T];
    for (let j = 0; j < G.ky; j++) for (let i = 0; i < G.kx; i++) dodaj(T, i, j);
    while (n > 0 && waga[0] > prog && n + 3 <= najwiecej) {
      const s = stos[0], p = s >> 24, j = s >> 12 & 4095, i = s & 4095; if (!p) break; zdejmij(); const c = poziomy[p - 1];
      for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) if (2 * i + a < c.kx && 2 * j + b < c.ky) dodaj(p - 1, 2 * i + a, 2 * j + b);
    }
    stan.uciete = n > 0 && waga[0] > prog && stos[0] >> 24 ? waga[0] : 0; stan.ile = n;
    for (let k = 0; k < n; k++) { const s = stos[k], p = s >> 24, m = BOK << p; dane[k * 4] = (s & 4095) * m; dane[k * 4 + 1] = (s >> 12 & 4095) * m; dane[k * 4 + 2] = 1 << p; dane[k * 4 + 3] = 3 + 5 * (1 << p); }
    return n;
  }
  return { wybierz, dane, stan };
}
