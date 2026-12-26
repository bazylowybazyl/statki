// Przemysł Ziemi z tabeli położeń (`src/data/ziemiaPrzemysl.js`): sieć dróg i rurociągów, odkrywki, zagony na dnie, ruiny metropolii. Żadnych masek.
// `polaPrzemyslu` liczy raz przy ładowaniu trzy małe tablice: linie (droga i rurociąg najbliższe komórki), kto jest w pobliżu i dane obiektów.
import { KOPALNIE_RINGU, METROPOLIE, ODKRYWKI, POLA_DNA, RUROCIAGI } from '../../data/ziemiaPrzemysl.js';

const R = 6371000, D = Math.PI / 180, TAU = Math.PI * 2;
export const LINIE = { w: 2048, h: 1024, zasieg: 34000 }, KTO = { w: 1024, h: 512 }, OBIEKTY = { w: 256, h: 4 };
const kierunek = (lon, lat) => { const l = (lon + 180) * D, a = lat * D; return [-Math.cos(a) * Math.cos(l), Math.sin(a), Math.cos(a) * Math.sin(l)]; };
const los = i => { const x = Math.sin(i * 91.345 + 17.13) * 47453.5453; return x - Math.floor(x); };
const kat = (a, b) => Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

/** Promień metropolii [m] z jej wielkości, jak w `ziemia-lot.py`. */
const promienMiasta = b => (40 + 140 * b ** 0.6) * 1000;

export function polaPrzemyslu() {
  const miasta = METROPOLIE.filter(m => Math.abs(m[1]) < 72).map(([lon, lat, b]) => ({ c: kierunek(lon, lat), r: promienMiasta(b), b }));
  const kopalnie = [...KOPALNIE_RINGU.map(([lon, lat, rodzaj, km]) => ({ c: kierunek(lon, lat), r: km * 1000, rodzaj })),
    ...POLA_DNA.map(([lon, lat], i) => ({ c: kierunek(lon, lat), r: (55 + 75 * los(i)) * 1000, rodzaj: 0 })), ...ODKRYWKI.map(([lon, lat], i) => ({ c: kierunek(lon, lat), r: (11 + 17 * los(i + 400)) * 1000, rodzaj: 1 }))];

  // ── Obiekty: wiersze 0–1 metropolie, 2–3 kopalnie: (kierunek, promień), (wielkość albo rodzaj, obrót, dwa losy) ──
  const obiekty = new Float32Array(4 * OBIEKTY.w * OBIEKTY.h);
  const wpisz = (w, i, v) => obiekty.set(v, 4 * (w * OBIEKTY.w + i));
  miasta.forEach((m, i) => { wpisz(0, i, [...m.c, m.r]); wpisz(1, i, [m.b, los(i + 900) * TAU, los(i + 1300), los(i + 1700)]); });
  kopalnie.forEach((m, i) => { wpisz(2, i, [...m.c, m.r]); wpisz(3, i, [m.rodzaj, los(i + 2100) * TAU, los(i + 2500), los(i + 2900)]); });

  // ── Kto jest w pobliżu: dwa miasta i dwie kopalnie na komórkę (numer + 1). Piksel sam wybiera bliższe, więc granice komórek nie widać. ──
  const kto = new Uint8Array(4 * KTO.w * KTO.h), miary = new Float32Array(4 * KTO.w * KTO.h).fill(1e9);
  const rozloz = (lista, od, zapas) => lista.forEach((m, nr) => {
    const lat = Math.asin(m.c[1]), lon = Math.atan2(m.c[2], -m.c[0]), zas = (m.r * zapas + 60000) / R;
    const y0 = Math.floor(((lat - zas) / Math.PI + 0.5) * KTO.h), y1 = Math.ceil(((lat + zas) / Math.PI + 0.5) * KTO.h);
    for (let y = Math.max(0, y0); y < Math.min(KTO.h, y1); y++) {
      const a = ((y + 0.5) / KTO.h - 0.5) * Math.PI, dl = Math.min(Math.PI, zas / Math.max(0.05, Math.cos(a)) * 1.1), x0 = Math.floor((lon - dl) / TAU * KTO.w), x1 = Math.ceil((lon + dl) / TAU * KTO.w);
      for (let x = x0; x <= x1; x++) {
        const l = (x + 0.5) / KTO.w * TAU, d = kat(m.c, [-Math.cos(a) * Math.cos(l), Math.sin(a), Math.cos(a) * Math.sin(l)]) * R, i = 4 * (y * KTO.w + ((x % KTO.w) + KTO.w) % KTO.w) + od, u = d / m.r;
        if (d > zas * R || u >= miary[i + 1]) continue;
        if (u < miary[i]) { miary[i + 1] = miary[i]; kto[i + 1] = kto[i]; miary[i] = u; kto[i] = nr + 1; } else { miary[i + 1] = u; kto[i + 1] = nr + 1; }
      }
    }
  });
  rozloz(miasta, 0, 1.3); rozloz(kopalnie, 2, 2.2);

  // ── Drogi: drzewo rozpinające ośrodków i kopalń plus skróty do sąsiadów, lekko kręte. Rurociągi idą prosto. ──
  const wezly = [...miasta.map(m => m.c), ...kopalnie.filter((_, i) => i < KOPALNIE_RINGU.length || i % 2 === 0).map(m => m.c)], n = wezly.length, krawedzie = new Map(), dodaj = (a, b) => krawedzie.set(Math.min(a, b) * n + Math.max(a, b), [a, b]);
  const wDrzewie = new Uint8Array(n), blisko = new Float64Array(n).fill(9), od = new Int32Array(n);
  for (let i = 0, a = 0; i < n; i++) {
    wDrzewie[a] = 1; let nast = -1;
    for (let j = 0; j < n; j++) { if (wDrzewie[j]) continue; const d = kat(wezly[a], wezly[j]); if (d < blisko[j]) { blisko[j] = d; od[j] = a; } if (nast < 0 || blisko[j] < blisko[nast]) nast = j; }
    if (nast < 0) break;
    if (blisko[nast] * R < 1.6e6) dodaj(od[nast], nast);
    a = nast;
  }
  for (let a = 0; a < n; a++) [...wezly.keys()].filter(j => j !== a).sort((x, y) => kat(wezly[a], wezly[x]) - kat(wezly[a], wezly[y])).slice(0, 2).forEach(b => { if (kat(wezly[a], wezly[b]) * R < 1.1e6) dodaj(a, b); });

  const linie = new Float32Array(4 * LINIE.w * LINIE.h).fill(9);                      // (odległość do osi / zasięg, kąt normalnej) dwa razy
  const najblizej = new Float32Array(2 * LINIE.w * LINIE.h).fill(1e9);
  function poprowadz(A, B, kanal, krete, nr) {
    const om = kat(A, B), kroki = Math.max(2, Math.ceil(om * R / 9000)), bok = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]], bl = Math.hypot(...bok) || 1;
    const punkt = t => {
      const s = Math.sin(om) || 1, p = Math.sin((1 - t) * om) / s, q = Math.sin(t * om) / s, km = t * om * R / 1000;
      const w = krete * (Math.sin(km / 140 + nr) * 0.6 + Math.sin(km / 57 + 2 * nr) * 0.3 + Math.sin(km / 23 + 3 * nr) * 0.12) * 12000 / R * Math.sin(Math.PI * t) / bl, v = [0, 1, 2].map(i => A[i] * p + B[i] * q + bok[i] * w), l = Math.hypot(...v);
      return v.map(x => x / l);
    };
    let P = punkt(0);
    for (let k = 1; k <= kroki; k++) {
      const Q = punkt(k / kroki), lat = Math.asin((P[1] + Q[1]) / 2), y0 = Math.round((lat / Math.PI + 0.5) * LINIE.h - 0.5), lon = Math.atan2(P[2] + Q[2], -(P[0] + Q[0])), x0 = Math.round(lon / TAU * LINIE.w - 0.5), dx = Math.min(12, Math.ceil(2 / Math.max(0.17, Math.cos(lat))));
      for (let y = Math.max(0, y0 - 2); y <= Math.min(LINIE.h - 1, y0 + 2); y++) for (let x = x0 - dx; x <= x0 + dx; x++) {
        const a = ((y + 0.5) / LINIE.h - 0.5) * Math.PI, l = (x + 0.5) / LINIE.w * TAU, c = [-Math.cos(a) * Math.cos(l), Math.sin(a), Math.cos(a) * Math.sin(l)], E = [Math.sin(l), 0, Math.cos(l)], N = [Math.sin(a) * Math.cos(l), Math.cos(a), -Math.sin(a) * Math.sin(l)];
        const rzut = v => { const d = [v[0] - c[0], v[1] - c[1], v[2] - c[2]]; return [R * (d[0] * E[0] + d[2] * E[2]), R * (d[0] * N[0] + d[1] * N[1] + d[2] * N[2])]; };
        const p = rzut(P), q = rzut(Q), ex = q[0] - p[0], ey = q[1] - p[1], dl = Math.hypot(ex, ey) || 1, u = Math.min(1, Math.max(0, -(p[0] * ex + p[1] * ey) / (dl * dl))), d = Math.hypot(p[0] + ex * u, p[1] + ey * u);
        const i = y * LINIE.w + ((x % LINIE.w) + LINIE.w) % LINIE.w; if (d >= najblizej[2 * i + kanal] || d > LINIE.zasieg) continue;
        // Prosta przez odcinek: normalna (cos φ, sin φ) i odległość ze znakiem. Dokładna w całej komórce, bez uśredniania sąsiadów.
        const nx = ey / dl, ny = -ex / dl; najblizej[2 * i + kanal] = d; linie[4 * i + 2 * kanal] = (p[0] * nx + p[1] * ny) / LINIE.zasieg; linie[4 * i + 2 * kanal + 1] = Math.atan2(ny, nx);
      }
      P = Q;
    }
  }
  [...krawedzie.values()].forEach(([a, b], nr) => poprowadz(wezly[a], wezly[b], 0, 1, nr));
  RUROCIAGI.forEach(([a, b, c, d], nr) => poprowadz(kierunek(a, b), kierunek(c, d), 1, 0, nr));
  return { linie, kto, obiekty, ile: { miasta: miasta.length, kopalnie: kopalnie.length, drogi: krawedzie.size, rurociagi: RUROCIAGI.length } };
}

/** Łuna miast na chmurach: rozmyty blask metropolii, RGBA w × h (liczy się R), wiersz 0 = biegun południowy. */
export const LUNA = { w: 1024, h: 512 };
export function poleLuny({ obiekty, ile }) {
  const { w, h } = LUNA, dane = new Uint8Array(4 * w * h), jas = new Float32Array(w * h);
  for (let i = 0; i < ile.miasta; i++) {
    const c = obiekty.subarray(4 * i, 4 * i + 3), r = obiekty[4 * i + 3], b = obiekty[4 * (OBIEKTY.w + i)], lat = Math.asin(c[1]), lon = Math.atan2(c[2], -c[0]), zas = 2.2 * r / R;
    for (let y = Math.max(0, Math.floor(((lat - zas) / Math.PI + 0.5) * h)); y <= Math.min(h - 1, Math.ceil(((lat + zas) / Math.PI + 0.5) * h)); y++) {
      const a = ((y + 0.5) / h - 0.5) * Math.PI, dl = zas / Math.max(0.1, Math.cos(a)) * 1.1;
      for (let x = Math.floor((lon - dl) / TAU * w); x <= Math.ceil((lon + dl) / TAU * w); x++) {
        const l = (x + 0.5) / w * TAU, u = kat(c, [-Math.cos(a) * Math.cos(l), Math.sin(a), Math.cos(a) * Math.sin(l)]) * R / r;
        jas[y * w + ((x % w) + w) % w] += (0.35 + 0.65 * b) * (0.55 * Math.exp(-((u / 0.6) ** 2)) + 0.45 * Math.exp(-((u / 1.15) ** 2)));
      }
    }
  }
  for (let i = 0; i < jas.length; i++) { dane[4 * i] = Math.min(255, 255 * jas[i]); dane[4 * i + 3] = 255; }
  return dane;
}

/**
 * Część reguł na działaniach `T`. `D.linie(x, y)`, `D.kto(uv)`, `D.obiekt(wiersz, numer)` czytają tablice z `polaPrzemyslu`.
 */
export function przemysl(T, D, t) {
  const { If, abs, atan, clamp, cos, dot, exp, float, floor, fract, length, max, min, mix, sin, smoothstep, sqrt, step, vec2, vec3, vec4 } = T, { wchodzi, sasiedzi } = t, odw = x => x.oneMinus();
  const los2 = k => fract(sin(dot(k, vec2(127.1, 311.7))).mul(43758.5453)), los22 = k => vec2(los2(k), los2(k.add(vec2(17.3, 5.9))));

  /** Odległości [m] od osi drogi i rurociągu: najbliższa z prostych czterech komórek wokół punktu. */
  function linie(m) {
    const krokN = Math.PI * D.R / LINIE.h, q = m.uv.mul(vec2(LINIE.w, LINIE.h)).sub(0.5).toVar(), c = floor(q).toVar(), f = q.sub(c).toVar(), wynik = vec2(1e6).toVar();
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const v = D.linie(c.x.add(i), c.y.add(j)).toVar(), p = vec2(f.x.sub(i).mul(m.cosLat), f.y.sub(j)).mul(krokN).toVar();
      const odl = (a, kat) => a.greaterThan(5).select(1e6, abs(p.x.mul(cos(kat)).add(p.y.mul(sin(kat))).sub(a.mul(LINIE.zasieg))));
      wynik.assign(min(wynik, vec2(odl(v.x, v.y), odl(v.z, v.w))));
    }
    return wynik;
  }

  /** Bliższy z dwóch obiektów komórki: { lok: vec2 [m] w osiach obróconych obiektu, u: odległość / promień, r, cechy, jest }. */
  function obiekt(m, a, b, wiersz) {
    const lok = vec2(0).toVar(), u = float(9).toVar(), r = float(1).toVar(), cechy = vec4(0).toVar();
    for (const nr of [a, b]) If(nr.greaterThan(0.5), () => {
      const o = D.obiekt(wiersz, nr.sub(1)).toVar(), v = m.dir.sub(o.xyz).mul(D.R).toVar(), cl = max(length(o.xz), 0.01).toVar();
      const E = vec3(o.z, 0, o.x.negate()).div(cl), N = vec3(o.y.mul(o.x).negate(), o.x.mul(o.x).add(o.z.mul(o.z)), o.y.mul(o.z).negate()).div(cl), p = vec2(dot(v, E), dot(v, N)).toVar(), d = length(p).div(o.w).toVar();
      If(d.lessThan(u), () => { u.assign(d); r.assign(o.w); lok.assign(p); cechy.assign(D.obiekt(wiersz + 1, nr.sub(1))); });
    });
    const c = cos(cechy.y).toVar(), s = sin(cechy.y).toVar();
    return { lok: vec2(lok.x.mul(c).add(lok.y.mul(s)), lok.y.mul(c).sub(lok.x.mul(s))).toVar(), obrot: vec2(c, s), u, r, cechy };
  }
  const zObrotu = (o, g) => vec2(g.x.mul(o.obrot.x).sub(g.y.mul(o.obrot.y)), g.x.mul(o.obrot.y).add(g.y.mul(o.obrot.x)));

  /**
   * Kopalnia: zagony na dnie (równoległe rowy i zwały za frontem koparek) albo odkrywka (nieregularny dół w tarasach, zjazd, zwałowiska i staw osadowy).
   * Zwraca { maska, h, g, jasno −1…1, staw, swiatla }.
   */
  function kopalnia(m, kto, piksel, szum) {
    const maska = float(0).toVar(), h = float(0).toVar(), g = vec2(0).toVar(), jasno = float(0).toVar(), staw = float(0).toVar(), swiatla = float(0).toVar();
    If(max(kto.z, kto.w).greaterThan(0.5), () => {
      const o = obiekt(m, kto.z, kto.w, 2), p = o.lok, ostro = max(piksel.mul(0.8), 130).toVar();
      If(o.cechy.x.lessThan(0.5).and(o.u.lessThan(1.25)), () => {
        // ZAGONY: prostokąt 2 : 1 o wyszczerbionym brzegu, front koparek schodkami, rowy co 2,4–4 km o stromej ścianie od strony frontu.
        const pol = vec2(o.r, o.r.mul(0.5)).toVar(), okres = o.cechy.z.mul(1600).add(2400).toVar(), pasmo = floor(p.y.div(okres.mul(3.2))).toVar();
        const front = pol.x.mul(los2(vec2(pasmo, o.cechy.w)).mul(0.75).sub(0.15)).toVar(), brzeg = min(min(p.x.add(pol.x), front.sub(p.x)), pol.y.sub(abs(p.y)).add(los2(vec2(floor(p.x.div(9000)), o.cechy.z)).sub(0.5).mul(7000))).toVar();
        const w = smoothstep(0, ostro.mul(1.5), brzeg).toVar(), x = p.x.add(szum.y.mul(240)).div(okres).toVar(), f = fract(x).toVar(), widac = wchodzi(okres.mul(0.9), piksel).toVar();
        // Przekrój zagonu: łagodny zwał, ostry grzbiet, stroma ściana rowu.
        const miek = min(ostro.div(okres), 0.2).toVar(), zwal = smoothstep(0, 0.7, f).mul(odw(smoothstep(float(0.74).sub(miek), float(0.74).add(miek), f))).toVar();
        const poch = f.lessThan(0.7).select(1.4, 0).sub(exp(f.sub(0.74).div(miek).mul(f.sub(0.74).div(miek)).negate()).div(miek).mul(0.56)).toVar();
        const droga = min(abs(fract(p.y.div(okres.mul(3.2))).sub(0.5)).negate().add(0.5).mul(okres.mul(3.2)), abs(p.y)).toVar(), dr = odw(smoothstep(150, ostro.add(190), droga)).mul(wchodzi(900, piksel)).toVar();
        maska.assign(w); h.assign(zwal.mul(130).sub(70).mul(w).mul(widac)); g.assign(zObrotu(o, vec2(poch.mul(130).div(okres).mul(widac).mul(odw(dr)), 0)).mul(w));
        jasno.assign(mix(zwal.sub(0.45).mul(widac), 0.55, dr));
        swiatla.assign(w.mul(odw(smoothstep(0, 5200, front.sub(p.x)))).mul(step(0.72, los2(floor(p.div(1300))))));
      }).Else(() => { If(o.u.lessThan(2.2), () => {
        // ODKRYWKA: obrys z kilku garbów, 6 tarasów o różnej szerokości, zjazd ukośnie przez tarasy.
        const kat = atan(p.y, p.x).toVar(), garby = sin(kat.mul(3).add(o.cechy.z.mul(6))).mul(0.1).add(sin(kat.mul(5).add(o.cechy.w.mul(6))).mul(0.06)).add(szum.x.mul(0.1)).add(szum.y.mul(0.03)).add(0.86).toVar();
        const u = o.u.div(garby).toVar(), wDole = smoothstep(ostro.div(o.r).negate(), ostro.div(o.r), odw(u)).toVar(), gleb = odw(u).mul(4.4).add(sin(kat.mul(2).add(o.cechy.w.mul(9))).mul(0.35)).add(szum.x.mul(0.4)).toVar();
        const st = fract(gleb).toVar(), nr = floor(gleb).toVar(), miek = min(ostro.mul(4.4).div(o.r), 0.3).toVar(), sciana = odw(smoothstep(0.34, max(miek.mul(1.6), 0.5), st)).mul(smoothstep(0, max(miek, 0.06), st)).toVar(), widac = wchodzi(o.r.mul(0.22), piksel).toVar();
        const naZewn = p.div(max(length(p), 1)).toVar(), zjazd = odw(smoothstep(0.012, 0.03, abs(fract(kat.div(6.283).add(u.mul(0.42)).add(o.cechy.z)).sub(0.5)))).mul(smoothstep(0.1, 0.2, u)).toVar();
        const wys = o.r.mul(0.022).toVar(), dol = max(nr.add(smoothstep(0, miek, st)), 0).toVar();
        // Zwałowiska: płaskie wierzchy, strome boki, sektorami wokół dołu.
        const sektor = floor(kat.add(3.1416).div(6.2832).mul(9)).toVar(), jest = step(0.42, los2(vec2(sektor, o.cechy.z.mul(37)))).toVar(), wSekt = abs(fract(kat.add(3.1416).div(6.2832).mul(9)).sub(0.5)).toVar();
        const zasieg = los2(vec2(sektor, o.cechy.w.mul(53))).mul(0.55).add(1.28).toVar(), odBrzegu = min(min(u.sub(1.1), zasieg.sub(u)), float(0.44).sub(wSekt).mul(u.mul(0.7))).add(szum.y.mul(0.035)).toVar();
        const halda = smoothstep(0, ostro.div(o.r).mul(2.4).add(0.02), odBrzegu).mul(jest).toVar(), stokH = halda.mul(odw(halda)).mul(4).toVar(), znak = step(zasieg.add(1.1).mul(0.5), u).mul(2).sub(1).toVar();
        // Staw osadowy: jeden płaski sektor o równym brzegu.
        const wStawie = odw(smoothstep(0.2, 0.21, length(p.div(o.r).sub(vec2(cos(o.cechy.w.mul(6.28)), sin(o.cechy.w.mul(6.28))).mul(1.45)).mul(vec2(1, 1.5))).add(szum.x.mul(0.16)).add(szum.y.mul(0.05)))).toVar();
        staw.assign(wStawie); maska.assign(max(max(wDole, halda), wStawie));
        h.assign(dol.mul(wys.negate()).mul(wDole).add(halda.mul(140)));
        g.assign(zObrotu(o, naZewn.mul(sciana.mul(0.36).mul(odw(zjazd)).mul(widac).add(mix(0.05, 0.02, widac)).mul(wDole).sub(stokH.mul(znak).mul(0.3).mul(odw(wStawie))))));
        jasno.assign(mix(halda.mul(0.35).sub(stokH.mul(0.2)), mix(0.1, mix(sciana.mul(-0.12).add(0.2), 0.7, zjazd), widac).sub(odw(u).mul(0.75)), wDole));
        swiatla.assign(max(wDole.mul(zjazd).mul(0.5), wDole.mul(step(0.9, los2(floor(p.div(900)))))));
      }); });
    });
    return { maska, h, g, jasno, staw, swiatla };
  }

  /**
   * Ruiny metropolii: śródmieście, dzielnice z własnym kierunkiem ulic, arterie i obwodnice, przerwy i wypalone kwartały. Co siódmą dzielnicę
   * rozebrali Żniwiarze: goła ziemia w równych pasach. Zwraca { maska, blok, ulice, jasno, gestosc, pokos, pasy }.
   */
  function metropolia(m, kto, piksel, szum, zjezdne) {
    const maska = float(0).toVar(), blok = float(0.45).toVar(), ulice = float(0).toVar(), jasno = float(0).toVar(), gestosc = float(0).toVar(), pokos = float(0).toVar(), pasy = float(0).toVar();
    If(max(kto.x, kto.y).greaterThan(0.5), () => {
      const o = obiekt(m, kto.x, kto.y, 0);
      If(o.u.lessThan(1.25), () => {
        const p = o.lok.add(szum.xy.mul(3200)).toVar(), kat = atan(o.lok.y, o.lok.x).toVar(), d = length(o.lok).toVar();
        // Zasięg w różne strony różny: miasto rośnie wzdłuż arterii i ucieka od gór.
        const ramiona = abs(sin(kat.mul(o.cechy.z.mul(2).add(2.5)).add(o.cechy.w.mul(6)))).oneMinus().toVar(), zasieg = ramiona.mul(0.34).add(szum.x.mul(0.42)).add(szum.z.mul(0.5)).add(0.62).toVar();
        const u = o.u.div(max(zasieg, 0.12)).toVar(), srodek = exp(d.div(o.r).mul(-7)).toVar();
        // Dzielnice: komórki ok. 11 km, każda z własnym kierunkiem, gęstością i losem (żyje, ciemna, wypalona).
        const bok = 11000, q = p.div(bok).toVar(), c = floor(q).toVar(), f = q.sub(c).toVar(), b1 = float(9).toVar(), b2 = float(9).toVar(), id = vec2(0).toVar();
        sasiedzi((i, j) => {
          const k = c.add(vec2(i, j)).toVar(), v = vec2(i, j).add(los22(k.add(o.cechy.z.mul(91))).mul(0.8).add(0.1)).sub(f).toVar(), dd = dot(v, v).toVar();
          If(dd.lessThan(b1), () => { b2.assign(b1); b1.assign(dd); id.assign(k); }).Else(() => { b2.assign(min(b2, dd)); });
        });
        const los = los22(id.add(o.cechy.w.mul(57))).toVar(), los3 = los2(id.add(vec2(3.7, 41.1))).toVar(), widacD = wchodzi(bok * 0.8, piksel).toVar();
        const linia = (odl, szer) => { const w = max(piksel.mul(0.75), szer).toVar(); return odw(smoothstep(w.mul(0.5), w.mul(1.4), odl)).mul(min(float(szer).div(w).mul(1.5), 1)); };
        const granica = linia(sqrt(b2).sub(sqrt(b1)).mul(bok * 0.5), 330).toVar();
        // Kwartały w osi dzielnicy: bok od 0,7 do 1,9 km.
        const a = los.x.mul(3.14).toVar(), ca = cos(a).toVar(), sa = sin(a).toVar(), kw = vec2(p.x.mul(ca).sub(p.y.mul(sa)), p.x.mul(sa).add(p.y.mul(ca))).toVar(), rozm = vec2(los.y.mul(1100).add(750), los3.mul(700).add(620)).toVar(), uk = kw.div(rozm).toVar(), fk = fract(uk).toVar();
        const siatka = linia(min(min(fk.x, odw(fk.x)).mul(rozm.x), min(fk.y, odw(fk.y)).mul(rozm.y)), 110).toVar(), widacU = wchodzi(900, piksel).toVar(), uliczki = siatka.mul(widacU).toVar(), losK = mix(0.5, los2(floor(uk).add(id.mul(7.1))), wchodzi(1100, piksel)).toVar();
        // Arterie: promieniste i dwie obwodnice; te same wjazdy co drogi między miastami.
        const ile = floor(o.cechy.z.mul(4)).add(5).toVar(), prom = abs(fract(kat.div(6.2832).mul(ile).add(szum.x.mul(0.16)).add(szum.y.mul(0.05))).sub(0.5)).mul(6.2832).div(ile).mul(d).toVar();
        const obw = min(abs(d.sub(o.r.mul(0.17)).add(szum.x.mul(5000))), abs(d.sub(o.r.mul(0.4)).add(szum.x.mul(9000)))).toVar(), arterie = max(max(linia(prom, 420).mul(smoothstep(0.75, 1.15, u).oneMinus()), linia(obw, 380)), linia(zjezdne, 450)).toVar();
        const gestD = mix(0.55, mix(0.1, 1, los.y), widacD).mul(step(0.2, mix(1, los3, widacD))).toVar();
        const zyje = smoothstep(0.72, 1.02, u).oneMinus().toVar(), postrzep = smoothstep(0.32, 0.6, losK.add(zyje.mul(0.75)).add(szum.y.mul(0.35)).sub(0.12)).toVar();
        // Pokos: pas ma 260 m, z orbity widać dopiero złożone po kilka. Ostatnie rzędy przy brzegu dzielnicy jeszcze stoją.
        const rozebrane = step(0.2, los3).mul(step(los3, 0.32)).mul(smoothstep(0.05, 0.09, sqrt(b2).sub(sqrt(b1)))).mul(widacD).toVar(), tasma = kw.x.div(1040).toVar();
        pokos.assign(rozebrane.mul(zyje)); pasy.assign(abs(fract(tasma).sub(0.5)).mul(4).sub(1).mul(0.6).add(los2(vec2(floor(tasma), los.x)).sub(0.5).mul(0.8)).mul(wchodzi(1040, piksel)));
        maska.assign(zyje.mul(postrzep).mul(odw(rozebrane.mul(0.9)))); gestosc.assign(clamp(gestD.mul(zyje).add(srodek.mul(0.9)), 0, 1)); blok.assign(mix(losK, los3, 0.35));
        const zUliczek = q => max(arterie.mul(smoothstep(0.9, 1.2, u).oneMinus()), max(granica.mul(0.22), q.mul(gestosc.mul(0.55).add(0.12))).mul(zyje)).mul(odw(rozebrane.mul(0.7))).toVar();
        ulice.assign(zUliczek(uliczki));
        // Światło: śródmieście, arterie i co któryś kwartał, reszta miasta jest ciemna. Gdy kwartały giną w pikselu, zostaje ich prawdziwa średnia:
        // próg policzony ze średniego losu gasiłby całe dzielnice i z orbity świeciłby sam środek miasta.
        // Gęstość świateł maleje ku przedmieściom, a dzielnice widać dopóki mają ze dwa piksele, inaczej miasto z daleka to równa plama.
        const widacS = wchodzi(bok * 2.2, piksel), swiecS = clamp(mix(0.55, mix(0.05, 1.05, los.y).mul(step(0.2, los3)).mul(1.12), widacS).mul(zyje).mul(clamp(float(1.62).sub(u.mul(1.3)), 0.1, 1.5)).add(srodek.mul(0.9)), 0, 1).toVar();
        const widacK = wchodzi(2000, piksel).toVar(), losS = los2(floor(uk).add(id.mul(7.1))), prog = odw(swiecS.mul(0.72)).toVar(), kwartal = mix(max(swiecS.mul(0.72).sub(0.12), swiecS.mul(swiecS).mul(0.2)), smoothstep(prog, prog.add(0.3), losS), widacK).mul(mix(0.5, los2(floor(uk).add(vec2(5.1, 2.7))), widacK).mul(0.62).add(0.06)).add(0.012).toVar();
        jasno.assign(maska.mul(kwartal).mul(swiecS.mul(0.9).add(0.1)).add(zUliczek(mix(0.4, siatka, widacU)).mul(swiecS.mul(0.46).add(0.08)).mul(zyje.mul(0.8).add(0.2))).add(srodek.mul(srodek).mul(maska).mul(0.3)));
      });
    });
    return { maska, blok, ulice, jasno, gestosc, pokos, pasy };
  }
  return { linie, kopalnia, metropolia };
}
