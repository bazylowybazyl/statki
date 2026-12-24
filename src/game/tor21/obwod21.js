// OBWÓD toru szybkiego ruchu (czyste: bez three, DOM i okna): droga poza osią ringu. Lustro: scripts/blender/tor21/koncepcje/trasa/
// obwod.py, ten sam rachunek i te same liczby (test `tor21Obwod`), więc szyny z Blendera leżą pod okrętem.
//
// Na Akwedukcie pas główny się rozwidla. Prosto jest miasto B, a szyna obwodu wznosi się, przechodzi NAD pasami od planety i skręca w
// prawo o ok. 230°. Kładzie się przy tym na prawą burtę: siła odśrodkowa dociska okręt do platformy, a planeta stoi nad głową. Potem
// łagodny łuk w lewo wynosi ją na wielki pas powrotny (`Y_POWROTU`), którym okręt wraca przez całą trasę pod miasto A i zjeżdża w górę,
// na wysokość kanału, przed Bramę.
//
// ZWROTNICA. Dwie platformy nie zmieszczą się jedna nad drugą, dopóki szyny nie rozejdą się w bok o 1000 m, a rozchodzą się na 37 km.
// Początek obwodu to więc giętka iglica: podniesiona (1) prowadzi na obwód, opuszczona (0) chowa się cała w szynie głównej i droga
// prosto do miasta jest wolna.
//
// Płaszczyzna ringu: środek ringu w zerze, droga po ringu to kąt `al` od osi Y w prawo. Punkt osi ringu = R · (sin al, cos al), kierunek
// lotu = (cos psi, −sin psi), na ringu psi = al. Skręt w prawo zwiększa psi. `h` — wysokość nad osią pasów (Z = −3600), `u` — droga [m].

export const Y_POWROTU = -3550;
/** Nowe małe pasy: z naprzeciwka obok dzisiejszego (Y) i dolny, podwieszony pod czubkami wręg, z lotem (Y, wysokość nad osią pasów). */
export const Y_MALY = -2200, Y_DOLNY = -5150, Z_DOLNY = -1450;
export const PRZESLO_ROZJAZDU = 800;
/** Łuki [m]: promienie, narastanie krzywizny na wjeździe, przejście z prawego w lewy, wyjście na pas powrotny. Długości wylicza `rozwiaz`. */
export const LUKI = Object.freeze({ prawo: 90000, lewo: 260000, wejscie: 62000, przejscie: 120000, wyjscie: 70000 });
/** [°] dodatni = na prawą burtę. */
export const PRZECHYL = 90, PRZECHYL_LEWO = -32;
/** [m nad osią pasów] przejście nad pasami od planety; w łuku tor schodzi niżej, żeby z drogi powrotnej widać było ring od spodu. */
export const NAD_PASAMI = 2150, W_LUKU = -6000;
/** Iglica zwrotnicy [m od rozjazdu]: dotąd się podnosi i opuszcza, dalej szyna obwodu stoi na stałe. */
export const IGLICA = 37000;
/** Zjazd do miasta A [m od krawędzi miasta]: koniec drogi, bok na końcu, początek odejścia w bok, początek wspinania, dokąd dochodzi. */
/**
 * Szyna za końcem obwodu: okręt już odleciał, a pusta platforma hamuje i staje na niej. Dwa przęsła: łuk w dół i łuk do poziomu, razem 500 m niżej, żeby
 * siodło zeszło spod kadłuba. W jednym przęśle krzywizna [1/m] jest stała, więc wygięte części schodzą się dokładnie. Trzecie weszłoby w portal pasów przy
 * Bramie (`powrot-portal-brama`, przęsło 161, usta 3,9 km przed krawędzią miasta, wierzch na −1670 m).
 */
export const ZA_KONCEM = Object.freeze({ przesel: 2, krzywizna: 1.4e-4 });
export const ZJAZD_A = Object.freeze({ koniec: 9000, bok: -1750, wBok: 96000, naBoku: 68000, wGore: 66000, naGorze: 10000, odsun: -1150, powrot: 42000 });

const przytnij = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const gladko = (t) => { t = przytnij(t); return t * t * (3 - 2 * t); };
/** Przejście z zerową prędkością i przyspieszeniem na końcach, jego pochodna i druga pochodna po `t`. */
export const lagodnie = (t) => { t = przytnij(t); return t * t * t * (t * (6 * t - 15) + 10); };
export const lagodnie1 = (t) => (t <= 0 || t >= 1 ? 0 : 30 * t * t * (1 - t) * (1 - t));
const lagodnie2 = (t) => (t <= 0 || t >= 1 ? 0 : 60 * t * (1 - t) * (1 - 2 * t));
/** Suma przejść: [[wartość, początek, długość], …] → wartość (rzad 0) albo pochodna. */
const F = [lagodnie, lagodnie1, lagodnie2];
const suma = (p, u, rzad = 0) => { let s = 0; for (const [w, od, dl] of p) s += w * F[rzad]((u - od) / dl) / dl ** rzad; return s; };

const wysokosciLuku = (dl) => [[NAD_PASAMI, 1500, 33000], [W_LUKU - NAD_PASAMI, 62000, 250000], [-W_LUKU, dl - 330000, 252000]];
const przechylyLuku = (L1, dl) => [[PRZECHYL, 4000, 104000], [PRZECHYL_LEWO - PRZECHYL, LUKI.wejscie + L1 - 20000, 150000], [-PRZECHYL_LEWO, dl - 96000, 90000]];
const KROK = 250, POL = ['x', 'y', 'h', 'psi', 'kat', 'roll', 'dpsi', 'dkat', 'droll'];

/** Łuk obwodu dla ringu o promieniu `R` od drogi `s0`: tablica co ok. 250 m. */
function luk(R, s0) {
  const k1 = 1 / LUKI.prawo, k2 = 1 / LUKI.lewo, k0 = 1 / R, k9 = -1 / (R + Y_POWROTU), al = s0 / R;
  const krzywizna = (u, L1, L2) => { const b = LUKI.wejscie + L1, d = b + LUKI.przejscie + L2; return k0 + (k1 - k0) * gladko(u / LUKI.wejscie) + (-k2 - k1) * gladko((u - b) / LUKI.przejscie) + (k9 + k2) * gladko((u - d) / LUKI.wyjscie); };
  const dlugosc = (L1, L2) => LUKI.wejscie + L1 + LUKI.przejscie + L2 + LUKI.wyjscie;
  /** Całka po drodze: kąt Simpsonem co pół kroku, położenie Simpsonem z kątów w węzłach i połowach. `T` — tablica do wypełnienia albo null. */
  function bieg(L1, L2, T) {
    const dl = dlugosc(L1, L2), n = Math.ceil(dl / KROK), du = dl / n, H = wysokosciLuku(dl), P = przechylyLuku(L1, dl); let x = R * Math.sin(al), y = R * Math.cos(al), psi = al, ck = 1;
    for (let i = 0; i <= n; i++) {
      const u = i * du, k = krzywizna(u, L1, L2);
      if (T) { const sk = suma(H, u, 1); T.x[i] = x; T.y[i] = y; T.h[i] = suma(H, u); T.psi[i] = psi; T.kat[i] = Math.asin(sk); T.roll[i] = suma(P, u) * Math.PI / 180; T.dpsi[i] = k; T.dkat[i] = suma(H, u, 2) / Math.sqrt(1 - sk * sk); T.droll[i] = suma(P, u, 1) * Math.PI / 180; }
      if (i === n) break;
      const q = (t) => krzywizna(u + t * du, L1, L2), pm = psi + (k + 4 * q(.25) + q(.5)) * du / 12, pk = pm + (q(.5) + 4 * q(.75) + q(1)) * du / 12, c = (t) => Math.sqrt(1 - suma(H, u + t * du, 1) ** 2), cm = c(.5), ce = c(1);
      x += (Math.cos(psi) * ck + 4 * Math.cos(pm) * cm + Math.cos(pk) * ce) * du / 6; y -= (Math.sin(psi) * ck + 4 * Math.sin(pm) * cm + Math.sin(pk) * ce) * du / 6; psi = pk; ck = ce;
    }
    const a = Math.atan2(x, y), d = psi - a - Math.PI, od = Math.sqrt(x * x + y * y) - R - Y_POWROTU;
    return { od, skos: (d - 2 * Math.PI * Math.round(d / (2 * Math.PI))) * 1e5, dl, n, du };
  }
  // Newton: łuk kończy się na pasie powrotnym i wzdłuż niego
  let L1 = 3.4 * LUKI.prawo, L2 = .75 * LUKI.lewo;
  for (let i = 0; ; i++) {
    const e = bieg(L1, L2); if (Math.max(Math.abs(e.od), Math.abs(e.skos)) < 1e-4) break;
    if (i > 40) throw new Error('obwód: łuki się nie domykają');
    const a = bieg(L1 + 10, L2), b = bieg(L1 - 10, L2), c = bieg(L1, L2 + 10), d = bieg(L1, L2 - 10), m = [(a.od - b.od) / 20, (c.od - d.od) / 20, (a.skos - b.skos) / 20, (c.skos - d.skos) / 20], w = m[0] * m[3] - m[1] * m[2];
    const q1 = (-e.od * m[3] + e.skos * m[1]) / w, q2 = (-e.skos * m[0] + e.od * m[2]) / w, sk = Math.min(1, 6e4 / Math.max(Math.abs(q1), Math.abs(q2))); L1 += q1 * sk; L2 += q2 * sk;
  }
  const n = Math.ceil(dlugosc(L1, L2) / KROK), T = Object.fromEntries(POL.map((k) => [k, new Float64Array(n + 1)])), w = bieg(L1, L2, T);
  return Object.assign(T, { n, du: w.du, dl: w.dl, L1, L2, s1: Math.atan2(T.x[n], T.y[n]) * R });
}

/**
 * Droga wzdłuż ringu pod prąd: od `s1` do `sK` (mniejszego) po pasie powrotnym. `B`, `H` — odejścia w bok i w górę jako przejścia
 * [wartość, od, do] liczone w drodze do końca `d` = s − sK, z od > do.
 */
function naRingu(R, s1, sK, B, H) {
  const f = (p, d, rzad = 0) => { let w = 0; for (const [v, od, dok] of p) w += v * F[rzad]((od - d) / (od - dok)) / (od - dok) ** rzad; return w; };
  const wzdluz = (d) => 1 + (Y_POWROTU + f(B, d)) / R, tempo = (d) => 1 / Math.sqrt(wzdluz(d) ** 2 + f(B, d, 1) ** 2 + f(H, d, 1) ** 2);      // ds na metr drogi
  let dl = 0; const m = Math.ceil((s1 - sK) / KROK), ds = (s1 - sK) / m; for (let i = 0; i < m; i++) { const d = i * ds; dl += (1 / tempo(d) + 4 / tempo(d + ds / 2) + 1 / tempo(d + ds)) * ds / 6; }
  const n = Math.ceil(dl / KROK), du = dl / n, T = Object.fromEntries(POL.map((k) => [k, new Float64Array(n + 1)]));
  for (let i = 0, d = s1 - sK; i <= n; i++) {
    const al = (sK + d) / R, r = R + Y_POWROTU + f(B, d), b1 = f(B, d, 1), g = r / R;
    T.x[i] = r * Math.sin(al); T.y[i] = r * Math.cos(al); T.h[i] = f(H, d); T.psi[i] = al + Math.PI + Math.atan2(b1, g); T.kat[i] = Math.atan2(f(H, d, 1), Math.sqrt(g * g + b1 * b1));
    const a = tempo(d), b = tempo(d - du * a / 2), c = tempo(d - du * b / 2), e = tempo(d - du * c); d -= du * (a + 2 * b + 2 * c + e) / 6;
  }
  for (let i = 0; i <= n; i++) { const a = Math.max(0, i - 1), b = Math.min(n, i + 1); T.dpsi[i] = (T.psi[b] - T.psi[a]) / ((b - a) * du); T.dkat[i] = (T.kat[b] - T.kat[a]) / ((b - a) * du); }
  return Object.assign(T, { n, du, dl });
}

/**
 * Obwód na ringu `o` (plan z `planOrbity21`), gdy krawędź miasta A jest w `sA`. Droga `u` biegnie od rozjazdu: łuk do `uPowrotu`, pas
 * powrotny, od `uZjazdu` zjazd do miasta A, koniec w `koniec`.
 */
export function utworzObwod(o, sA) {
  const R = o.r, s0 = PRZESLO_ROZJAZDU * o.krok, Z = ZJAZD_A, A = luk(R, s0), sK = sA + Z.koniec, ck = Math.cos(o.kat), sk = Math.sin(o.kat);
  const B = naRingu(R, A.s1, sK, [[Z.odsun, Z.wBok, Z.naBoku], [Z.bok - Y_POWROTU - Z.odsun, Z.powrot, 0]], [[-Z_PASOW, Z.wGore, Z.naGorze]]);
  // kąty drugiej części w tej samej gałęzi co koniec łuku
  const zawin = 2 * Math.PI * Math.round((A.psi[A.n] - B.psi[0]) / (2 * Math.PI)); for (let i = 0; i <= B.n; i++) B.psi[i] += zawin;
  const uPowrotu = A.dl, koniec = A.dl + B.dl;

  /** Trzy funkcje wielomianu Hermite'a: wartość z dwóch węzłów i pochodnych. */
  const H = (a, da, b, db, t, du) => { const q = t * t, c = q * t; return a * (2 * c - 3 * q + 1) + da * du * (c - 2 * q + t) + b * (3 * q - 2 * c) + db * du * (c - q); };
  /**
   * Poza na drodze `u`: `bok` w lewo od osi, `nad` nad nią, w ramie położonej razem z torem. wy: x, y, z (względem środka ringu, scena; z od
   * płaszczyzny gry), kurs, kat, przechyl [rad, dodatni = prawa burta]. `a` — podniesienie iglicy: przy 0 jej odcinek leży w szynie głównej.
   */
  function poza(u, bok, nad, wy, a = 1) {
    if (u > koniec) { poza(koniec, bok, nad, wy); const c = (u - koniec) * Math.cos(wy.kat); wy.x += c * Math.cos(wy.kurs); wy.y += c * Math.sin(wy.kurs); wy.z += (u - koniec) * Math.sin(wy.kat); return wy; }      // pusta platforma dojeżdża prosto
    const w = u < uPowrotu ? A : B, v = u < uPowrotu ? u : u - uPowrotu, i = Math.max(0, Math.min(w.n - 1, Math.floor(v / w.du))), t = v / w.du - i, j = i + 1;
    const p0 = w.psi[i], p1 = w.psi[j], c0 = Math.cos(w.kat[i]), c1 = Math.cos(w.kat[j]);
    let x = H(w.x[i], Math.cos(p0) * c0, w.x[j], Math.cos(p1) * c1, t, w.du), y = H(w.y[i], -Math.sin(p0) * c0, w.y[j], -Math.sin(p1) * c1, t, w.du), h = H(w.h[i], Math.sin(w.kat[i]), w.h[j], Math.sin(w.kat[j]), t, w.du);
    let psi = H(p0, w.dpsi[i], p1, w.dpsi[j], t, w.du), kat = H(w.kat[i], w.dkat[i], w.kat[j], w.dkat[j], t, w.du), roll = H(w.roll[i], w.droll[i], w.roll[j], w.droll[j], t, w.du);
    if (a < 1 && u < IGLICA + 6000) { const al = (s0 + u) / R, q = a; x = R * Math.sin(al) * (1 - q) + x * q; y = R * Math.cos(al) * (1 - q) + y * q; h *= q; psi = al + (psi - al) * q; kat *= q; roll *= q; }
    // z płaszczyzny ringu (al od osi Y) na scenę: kąt maleje z drogą, a al = 0 leży w kierunku `o.kat`
    const X = ck * y + sk * x, Y = sk * y - ck * x, kurs = o.kat - psi - Math.PI / 2, c = Math.cos(kurs), s = Math.sin(kurs), cp = Math.cos(kat), sp = Math.sin(kat), cr = Math.cos(roll), sr = Math.sin(roll);
    // lewo = (−s, c, 0), góra = (−c·sp, −s·sp, cp); przechył w prawo: góra → w prawo, lewo → w górę
    const l = bok * cr - nad * sr, g = bok * sr + nad * cr;
    wy.x = X - s * l - c * sp * g; wy.y = Y + c * l - s * sp * g; wy.z = Z_PASOW + h + cp * g; wy.kurs = kurs; wy.kat = kat; wy.przechyl = roll;
    return wy;
  }
  /** Szyna razem z odcinkiem za końcem drogi (`ZA_KONCEM`): do końca to samo co `poza`, dalej opada. */
  function pozaPustej(u, nad, wy) {
    if (u <= koniec) return poza(u, 0, nad, wy);
    const k = ZA_KONCEM.krzywizna, K = o.krok, w = u - koniec, th = k * K, a = Math.min(w, K) * k, e = th - k * Math.min(K, Math.max(0, w - K)), kat = w <= K ? -a : -e;
    const z = (Math.cos(a) - 1 + Math.cos(th) - Math.cos(e)) / k;
    poza(koniec, 0, 0, wy); const c = Math.cos(wy.kurs), s = Math.sin(wy.kurs), d = (Math.sin(a) + Math.sin(th) - Math.sin(e)) / k + Math.max(0, w - 2 * K) - nad * Math.sin(kat);
    wy.x += d * c; wy.y += d * s; wy.z += z + nad * Math.cos(kat); wy.kat = kat; return wy;
  }
  /** Miejsce na ringu [m drogi] pod punktem obwodu: napisy, wybór odcinka, odległość od przęseł. */
  function naRing(u) { const w = u < uPowrotu ? A : B, v = u < uPowrotu ? u : u - uPowrotu, i = Math.max(0, Math.min(w.n - 1, Math.floor(v / w.du))), t = v / w.du - i, q = (k) => Math.atan2(w.x[k], w.y[k]) * R; return q(i) * (1 - t) + q(i + 1) * t; }
  return Object.freeze({ s0, uPowrotu, koniec, uZjazdu: koniec - ZJAZD_A.wBok, uProstuje: LUKI.wejscie + A.L1, L1: A.L1, L2: A.L2, sPowrotu: A.s1, sKonca: sK, poza, pozaPustej, naRing });
}
const Z_PASOW = -3600;
