// DZIELNICE RINGU — zestaw wspólny, DYM ZAKŁADÓW (czysta matematyka, bez three i DOM).
//
// Prośba użytkownika (2026-11-20, po obejrzeniu złożonego ringu): „nie ma w nim pyłu, dymu … dodaj kominy do fabrycznych
// części ringu, które zgodnie z fizyką powinny dym produkować — potrzebuję warstwy dymu na gameplayu (przykład: Jowisz)
// … uliczki to fajny temat do pokazania dymu … fabryki zabrudzą okolice swoje dymem”.
//
// Trzy części, jeden katalog kominów:
//   • KOMINY (`KOMINY`): tylko tam, gdzie proces spala, grzeje albo chłodzi wodą — piece grzewcze walcowni, hartownie,
//     lakiernie, kuźnia luf, hala stoczni, komin huty. Zakłady czyste (elektronika — czyste hale, reaktory i awionika,
//     składy, dworzec) kominów nie dostają. Komin stoi na bryle zakładu (dach albo pokład rzędu) — nie potrzebuje
//     własnej bryły kolizji; komin huty ma już bryłę i obraz w kompleksie (`own`).
//   • WARSTWA DYMU W PŁASZCZYŹNIE GRY: pole gazu przestrzeni z gry (`src/3d/spaceGas`, scena `smoke` — ten sam silnik co
//     pył i gaz ringu Jowisza) z polem tego modułu (`createRingSmokeField` — API pola ringu Jowisza
//     `src/game/ringGasField.js`): kotwica = środek ringu, wiatr wzdłuż ringu (ku +s) i lekko w przestrzeń, OBWIEDNIA =
//     zadymienie wokół zakładów wydłużone z wiatrem (to „brudzi okolicę”), STRUGI = kominy, PRZESZKODY = bryły dzielnic
//     i ring (raster przekroju jak olbrzymy pasa) — dym w płaszczyźnie gry płynie ulicami: drogą między rzędami, dokami
//     i przestrzenią za zakładami.
//   • KŁĘBY NAD KOMINEM (`createChimneyPlumes`): model kłębów Lagrange'a jak smuga huty (wypływ, wciąganie powietrza,
//     unoszenie, stygnięcie, rzednięcie, turbulencja), z wiatrem PER KOMIN (ring zakrzywia się o ~170° na długości
//     dzielnic — jeden stały ciąg huty tu nie wystarcza), wysokość w konwencji gry; rysuje je `KlebyDymu`
//     (`kit/dymKlebyTSL.js` — własny obraz: bryła kłębu w świetle słońca, postrzępiony brzeg, barwy warstwy dymu).
// JEDEN DYM (uwaga użytkownika 2026-11-22 do pierwszej wersji: „czemu są dwa różne?”): kłęby wychodzą z komina, płyną
// z wiatrem i gasną nad PUNKTEM OPADANIA, z którego ten sam dym (te same barwy) płynie dalej w płaszczyźnie gry wolną,
// szeroką strugą — w bryle zakładu pole gazu ma komórki stałe, więc punkt opadania leży na wolnym miejscu (ulica, duży
// dok, przestrzeń za zakładem) jak najbliżej końca toru kłębów.
import { k7HeightToZ } from '../../../src/3d/haloRing/haloPortK7Layout.js';
import { RING_V, YARD_R0, pointInConvex, yardPoint, yardToArc } from './uklad.js';

const R0 = YARD_R0;

/** Typ „skały” strugi komina (zbiór `iceTypes` wejścia gazu sceny dymu). */
export const DYM_VENT_TYPE = -72;
export const DYM_VENT_TYPES = new Set([DYM_VENT_TYPE]);

/**
 * KOMINY dzielnic (układ łuku dzielnicy: s wzdłuż ringu, v od krawędzi ścian ringu; wysokości K-7 — płaszczyzna gry 116,
 * nad nią × 0,42 jak każda bryła zestawu). `base` — wierzch bryły pod kominem, `top` — wylot, `r` — promień trzonu u góry,
 * skład dymu: `soot` (sadza), `fume` (opary), reszta — para wodna; `gain` — wydatek względem pieca walcowni;
 * `T` — temperatura spalin przy wylocie [K] (unoszenie kłębów). Komin `own` ma już bryłę w dzielnicy (komin huty — miejsce
 * z bryły kolizji `solid`, wylot 1:1 nad płaszczyzną jak w kompleksie: `topZ`).
 */
export const KOMINY = Object.freeze({
  fabryki: Object.freeze([
    // walcownia i prasownia: piece grzewcze wsadu przed klatkami (spaliny), hartownia płyt (para z chłodzenia wodą)
    Object.freeze({ id: 'F-A1', name: 'PIEC GRZEWCZY 1', s: -6640, v: 5150, base: 360, top: 900, r: 66, soot: 0.5, fume: 0.25, gain: 1.0, T: 640 }),
    Object.freeze({ id: 'F-A2', name: 'PIEC GRZEWCZY 2', s: -6640, v: 6250, base: 360, top: 860, r: 60, soot: 0.5, fume: 0.25, gain: 0.85, T: 620 }),
    Object.freeze({ id: 'F-A3', name: 'HARTOWNIA PŁYT', s: -3560, v: 6300, base: 410, top: 780, r: 50, soot: 0.1, fume: 0.2, gain: 0.7, T: 400 }),
    // napędy: piece hartownicze części (spaliny z oparami) i lakiernia (opary rozpuszczalników)
    Object.freeze({ id: 'F-B1', name: 'HARTOWNIA NAPĘDÓW', s: -2700, v: 6650, base: 360, top: 800, r: 54, soot: 0.3, fume: 0.45, gain: 0.65, T: 560 }),
    Object.freeze({ id: 'F-B2', name: 'LAKIERNIA', s: 1500, v: 6650, base: 400, top: 740, r: 44, soot: 0.05, fume: 0.7, gain: 0.45, T: 380 })
  ]),
  zbrojownia: Object.freeze([
    // hale luf przy ringu: kuźnia (spaliny pieców kuziennych) i hartownia luf (para z hartowania)
    Object.freeze({ id: 'Z-1', name: 'KUŹNIA LUF', s: -4900, v: 560, base: 250, top: 860, r: 60, soot: 0.55, fume: 0.3, gain: 0.9, T: 660 }),
    Object.freeze({ id: 'Z-2', name: 'HARTOWNIA LUF', s: -3700, v: 560, base: 250, top: 780, r: 50, soot: 0.15, fume: 0.25, gain: 0.6, T: 420 })
  ]),
  port: Object.freeze([
    // hala stoczni: spawalnia sekcji (dym spawalniczy) i śrutownia z lakiernią kadłubów
    Object.freeze({ id: 'S-1', name: 'SPAWALNIA SEKCJI', s: -21500, v: 5300, base: 250, top: 800, r: 54, soot: 0.25, fume: 0.55, gain: 0.6, T: 460 }),
    Object.freeze({ id: 'S-2', name: 'LAKIERNIA KADŁUBÓW', s: -13200, v: 5300, base: 250, top: 760, r: 48, soot: 0.05, fume: 0.7, gain: 0.5, T: 380 })
  ]),
  huta: Object.freeze([
    // komin kompleksu: dym spod kuli po separatorze (opar idzie do zbiorników) — największy wydatek ringu
    Object.freeze({ id: 'H-1', name: 'KOMIN HUTY', own: true, solid: 'HUTA komin', topZ: 398, r: 50, soot: 0.6, fume: 0.3, gain: 1.6, T: 700 })
  ])
});

/**
 * Kominy huty w wariancie BATERII TRZECH PIECÓW (`huta/dzielnica.js` `buildHutaDistrictLayout({ bateria: true })` podaje je
 * w układzie jako `layout.kominy` — wybór wariantu dzielnicy wybiera też kominy). Po jednym kominie na kocioł (PIEC 1 GLIN,
 * PIEC 2 STAL, PIEC 3 MIEDŹ — jednostki `KOMINY_B` z `kompleks/ukladBaterii.js`, bryły „HUTA komin K-N / K-S / K-P”), wylot
 * na wysokości rysunku komina jak H-1 (K-7 1 064 → 398 j. sceny). Wydatek: ta sama produkcja co jeden kocioł (jedna linia
 * przerabia metal jednego pieca naraz, kotły leją i gazują po kolei), więc suma wydatków = wydatek H-1, po równo.
 */
export const KOMINY_HUTA_BATERIA = Object.freeze([
  ['H-1', 'KOMIN · PIEC 1 GLIN', 'K-N'],
  ['H-2', 'KOMIN · PIEC 2 STAL', 'K-S'],
  ['H-3', 'KOMIN · PIEC 3 MIEDŹ', 'K-P']
].map(([id, name, k]) => Object.freeze({
  id, name, own: true, solid: `HUTA komin ${k}`, topZ: KOMINY.huta[0].topZ, r: KOMINY.huta[0].r, soot: KOMINY.huta[0].soot,
  fume: KOMINY.huta[0].fume, gain: KOMINY.huta[0].gain / 3, T: KOMINY.huta[0].T
})));

/** Strojenie dymu ringu (konsola: `__dzielnica.dym.tune`). */
export const DYM_TUNE = {
  wind: 40,            // dryf wzdłuż ringu ku +s [j./s] (od huty i fabryk ku portowi, od zbrojowni ku składom)
  windOut: 10,         // dryf w przestrzeń (od ściany ringu) [j./s]
  plumeWind: 55,       // ciąg nad dachami (kłęby) [j./s]
  // zadymienie okolicy (obwiednia pola): elipsa z wiatrem wokół punktu opadania każdego komina
  hazeDown: 7000,      // σ z wiatrem [j.]
  hazeUp: 2200,        // σ pod wiatr [j.]
  hazeAcross: 2400,    // σ w poprzek (promieniowo) [j.]
  hazeK: 0.55,         // obwiednia przy kominie o wydatku 1 (1 − e^(−Σ) — kilka zakładów nie przepala skali)
  hazeMax: 0.9,
  ringFade: [-1200, 0],   // obwiednia gaśnie nad ringiem (v) — dym nie leży na habitacie
  // punkt opadania: szukanie wolnej przestrzeni wokół komina
  landStep: 40,
  landMax: 6000,
  // odstęp od brył [j.]: koło tej wielkości musi być wolne — droga (2 600 j.), przestrzeń, duże doki; mały dok (stanowisko
  // S / M, ~300–600 j.) zamykał strugę w kieszeni otoczonej komórkami stałymi — biały, kanciasty kłąb (kadry 2026-11-20)
  landClear: 380,
  landBias: 0.6,       // przewaga kierunku z wiatrem (koszt = droga · (1 + bias · (1 − cos)))
  ventR: 300,          // „promień skały” strugi: szerokość wylotu strugi w polu ≈ 0,45 · r + 25
  rasterInset: 64,     // przeszkody rastra zwężone o tyle od brzegu brył [j.] (pół teksla rastra przy oknie 256 × 64)
  // kłęby nad kominem (jeden dym z warstwą w płaszczyźnie gry: tor kłębów kończy się nad punktem opadania)
  puffRate: 3,         // kłębów na sekundę na komin
  puffTau: 2.6,        // grubość optyczna środka kłębu przy wylocie (× √wydatek komina)
  puffExit: 140,       // prędkość wylotu [j./s]
  puffLife: 12,        // [s] — przy ciągu 55 j./s kłąb przepływa ok. 600 j. (do punktu opadania)
  puffFadeIn: 0.6,     // [s] miękkie wejście u wylotu (bez wyskakujących krążków)
  puffFadeOut: 0.5,    // ułamek życia, od którego kłąb gaśnie — przejmuje go warstwa w płaszczyźnie gry
  riseScale: 0.42,     // wznoszenie rysowane w konwencji budowli gry nad płaszczyzną (× 0,42)
  riseMax: 90,         // sufit kłębów nad wylotem [j. sceny]
  // sufit bezwzględny [j. sceny]: kamera gry przy zoomie 3,2 i oknie 1 080 px stoi 535 j. nad płaszczyzną, bliska
  // płaszczyzna 100 j. — kłęby nad wylotem komina huty (398 j.) wchodziłyby w nią (reguła `huta`: zapas 37 j.)
  puffCeil: 420,
  landDrift: 450,      // punkt opadania szukany od miejsca, nad którym gasną kłęby: wylot + wiatr · landDrift [j.]
  puffCap: 768
};

const _arc = {};
const _p = [0, 0];

/** Kierunek wiatru (x, z; jednostkowy) w punkcie układu wspólnego: wzdłuż ringu ku +s + `out` · promieniowo. */
export function smokeWindDir(x, z, along, out, res = [0, 0]) {
  yardToArc(x, z, _arc);
  const p = _arc.s / R0;
  // styczna ku +s: (cos(−p), sin(−p)); promień ku +v: (sin p, cos p)
  const tx = Math.cos(p), tz = -Math.sin(p);
  const rx = Math.sin(p), rz = Math.cos(p);
  const wx = tx * along + rx * out, wz = tz * along + rz * out;
  const l = Math.sqrt(wx * wx + wz * wz) || 1;
  res[0] = wx / l; res[1] = wz / l;
  return res;
}

/**
 * Indeks brył (siatka kubełków) w układzie wspólnym: `inside(x, z)` — punkt w którejś bryle; `clear(x, z, r)` — koło
 * o promieniu r wolne (środek i 8 punktów obwodu); `ring` — wszystko pod krawędzią ścian ringu (v < 0) też jest bryłą.
 */
export function createSolidIndex(solids, cell = 1000) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  const boxes = solids.map((s) => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, z] of s.points) { if (x < a) a = x; if (x > c) c = x; if (z < b) b = z; if (z > d) d = z; }
    if (a < x0) x0 = a; if (c > x1) x1 = c; if (b < z0) z0 = b; if (d > z1) z1 = d;
    return [a, b, c, d];
  });
  const nx = Math.max(1, Math.ceil((x1 - x0) / cell) + 1);
  const nz = Math.max(1, Math.ceil((z1 - z0) / cell) + 1);
  const buckets = Array.from({ length: nx * nz }, () => []);
  boxes.forEach(([a, b, c, d], i) => {
    for (let j = Math.floor((b - z0) / cell); j <= Math.floor((d - z0) / cell); j++) {
      for (let k = Math.floor((a - x0) / cell); k <= Math.floor((c - x0) / cell); k++) buckets[j * nx + k].push(i);
    }
  });
  function inSolid(x, z) {
    const k = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell);
    if (k < 0 || j < 0 || k >= nx || j >= nz) return false;
    const list = buckets[j * nx + k];
    for (let i = 0; i < list.length; i++) {
      const bx = boxes[list[i]];
      if (x < bx[0] || x > bx[2] || z < bx[1] || z > bx[3]) continue;
      if (pointInConvex(solids[list[i]].points, x, z)) return true;
    }
    return false;
  }
  const inside = (x, z) => {
    yardToArc(x, z, _arc);
    return _arc.v < 0 || inSolid(x, z);
  };
  const clear = (x, z, r) => {
    if (inside(x, z)) return false;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      if (inside(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false;
    }
    return true;
  };
  return { inside, inSolid, clear, box: [x0, z0, x1, z1] };
}

/**
 * PUNKT OPADANIA dymu komina (x, z — układ wspólny): zaczyna się tam, gdzie gasną kłęby (wylot + wiatr · `landDrift`), i
 * schodzi do najtańszego wolnego punktu (koło `landClear`) na promieniach co 15° od tego miejsca, koszt = droga ·
 * (1 + bias · (1 − cos kąta do wiatru)) — z wiatrem chętniej, ale nie przez cały zakład. `dist` — od komina.
 * → { x, z, dist, dir: [dx, dz] } albo null (brak wolnego miejsca w zasięgu).
 */
export function chimneyLanding(index, x, z, wind, T = DYM_TUNE) {
  const tx = x + wind[0] * T.landDrift, tz = z + wind[1] * T.landDrift;
  let best = null;
  for (let k = 0; k < 24; k++) {
    const a = (k * Math.PI) / 12;
    const dx = Math.cos(a), dz = Math.sin(a);
    const cos = dx * wind[0] + dz * wind[1];
    const w = 1 + T.landBias * (1 - cos);
    for (let d = 0; d <= T.landMax; d += T.landStep) {
      if (best && d * w >= best.cost) break;
      const px = tx + dx * d, pz = tz + dz * d;
      if (index.clear(px, pz, T.landClear)) {
        best = { x: px, z: pz, dist: Math.hypot(px - x, pz - z), cost: d * w, dir: [dx, dz] };
        break;
      }
    }
  }
  return best;
}

/**
 * Kominy złożenia w układzie wspólnym (części z `composeRing` + `toWorld`; `solids` — bryły złożenia po wycięciach
 * przejść). Katalog części: `layout.kominy` (wariant dzielnicy), inaczej `KOMINY[id]`. Komin `own` bierze miejsce ze
 * środka swojej bryły. → lista { id, part, name, x, z, s, v, base, topZ, r, soot,
 * fume, steam, gain, T, own, wind: [x, z], land: { x, z, dist, dir } | null, local: [x, z] }.
 */
export function composeChimneys(parts, solids, T = DYM_TUNE) {
  const index = createSolidIndex(solids);
  const out = [];
  for (const p of parts) {
    // układ dzielnicy może podać własny katalog (wariant: huta z baterią pieców — `KOMINY_HUTA_BATERIA`)
    const list = p.layout.kominy || KOMINY[p.id];
    if (!list) continue;
    for (const c of list) {
      let lx, lz;
      if (c.own) {
        const sol = p.layout.solids.find((q) => String(q.id).includes(c.solid));
        if (!sol) continue;
        lx = 0; lz = 0;
        for (const [a, b] of sol.points) { lx += a; lz += b; }
        lx /= sol.points.length; lz /= sol.points.length;
      } else {
        [lx, lz] = yardPoint(c.s, c.v, [0, 0]);
      }
      const [x, z] = p.toWorld(lx, lz, [0, 0]);
      yardToArc(x, z, _arc);
      const wind = smokeWindDir(x, z, T.wind, T.windOut);
      const topZ = c.own ? c.topZ : k7HeightToZ(c.top);
      out.push({
        id: c.id, part: p.id, name: c.name, x, z, s: _arc.s, v: _arc.v, base: c.base ?? 250, top: c.top ?? 116 + topZ, topZ,
        r: c.r, soot: c.soot, fume: c.fume, steam: Math.max(0, 1 - c.soot - c.fume), gain: c.gain, T: c.T, own: !!c.own,
        wind, land: chimneyLanding(index, x, z, wind, T), local: [lx, lz]
      });
    }
  }
  return { chimneys: out, index };
}

/**
 * POLE DYMU RINGU dla wejścia gazu (`packSpaceGasFrame`, scena `smoke`) — API pola ringu Jowisza: kotwica (środek ringu,
 * świat gry), wiatr, obwiednia (`sampleMacro`), strugi (`forEachRockInRect` — punkty opadania kominów), przeszkody
 * (`giants` — raster przekroju: bryły dzielnic i ring). `P0` — świat gry początku układu wspólnego.
 */
export function createRingSmokeField({ chimneys, index, parts, solids, P0, T = DYM_TUNE }) {
  const ax = P0.x, ay = P0.y - R0;
  const vents = [];
  let seed = 3;
  for (const c of chimneys) {
    if (!c.land) continue;
    // kierunek strugi: z wiatrem (struga sceny dymu jest wolna i szeroka — dym osiada i płynie dalej, nie tryska)
    const dx = c.wind[0], dz = c.wind[1];
    vents.push({
      id: c.id, x: P0.x + c.land.x, y: P0.y + c.land.z, r: T.ventR, type: DYM_VENT_TYPE, seed: seed * 5.17, dx, dy: dz,
      gain: c.gain, soot: c.soot, fume: c.fume
    });
    seed++;
  }
  // zadymienie: elipsy w układzie łuku (s z wiatrem, v w poprzek) wokół punktów opadania
  const src = chimneys.filter((c) => c.land).map((c) => {
    yardToArc(c.land.x, c.land.z, _arc);
    return { s: _arc.s, v: _arc.v, g: c.gain, steam: c.steam };
  });
  // przeszkody: jedna „olbrzymia skała” na dzielnicę (pudło brył + ściana ringu za nią), próbka z indeksu brył.
  // TEKSEL CAŁY W BRYŁACH (środek i 4 narożniki ± `rasterInset` = pół teksla rastra): teksel rastra (okno / 128 = 128 j.)
  // na brzegu bryły dawał komórki stałe POZA ścianą — schodki pustki wzdłuż każdej budowli (na skośnych ścianach także
  // przy sprawdzaniu punktów na osiach); teraz schodki leżą pod bryłą, a ją rysuje obraz (górna połowa warstwy dymu jest
  // pod dachami). Cienkie ściany (< 2 · inset) gaz przepuszcza.
  const e = T.rasterInset;
  const sample = (wx, wy) => {
    const x = wx - P0.x, z = wy - P0.y;
    return index.inside(x, z) && index.inside(x + e, z + e) && index.inside(x - e, z + e) && index.inside(x + e, z - e) &&
      index.inside(x - e, z - e) ? -1 : 1;
  };
  const entries = [];
  for (const p of parts) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    const grow = (x, z) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; };
    for (const q of solids) if (q.part === p.id) for (const [x, z] of q.points) grow(x, z);
    for (const s of [p.sMin, (p.sMin + p.sMax) / 2, p.sMax]) for (const v of [-2000, 0]) { yardPoint(s, v, _p); grow(_p[0], _p[1]); }
    if (!(x1 > x0)) continue;
    entries.push({
      id: p.id, x: P0.x + (x0 + x1) / 2, y: P0.y + (z0 + z1) / 2, halfX: (x1 - x0) / 2, halfY: (z1 - z0) / 2,
      giant: { ready: true, band: 0, sampleWorld: sample }
    });
  }
  // zasięg obwiedni (pudło świata gry): punkty opadania ± 3 σ
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const c of chimneys) {
    if (!c.land) continue;
    const reach = 3 * Math.max(T.hazeDown, T.hazeAcross);
    bx0 = Math.min(bx0, P0.x + c.land.x - reach); bx1 = Math.max(bx1, P0.x + c.land.x + reach);
    by0 = Math.min(by0, P0.y + c.land.z - reach); by1 = Math.max(by1, P0.y + c.land.z + reach);
  }
  const m = { weight: 0, cluster: 1, hole: 1, gas: 0, ice: 0 };
  return {
    key: 'dym-ringu',
    anchorX: ax,
    anchorY: ay,
    wind: T.wind,
    windOut: T.windOut,
    ventGain: 1,
    jetSearch: 1,          // kominy w całym oknie pola (skały pasa: środek okna)
    holeVersion: 0,
    vents,
    giants: { entries },
    rectTouchesBelt(x0, y0, x1, y1) { return x1 > bx0 && x0 < bx1 && y1 > by0 && y0 < by1; },
    /** Obwiednia (zadymienie okolicy) i udział pary (`ice`) w punkcie świata gry. */
    sampleMacro(wx, wy) {
      yardToArc(wx - P0.x, wy - P0.y, _arc);
      const s = _arc.s, v = _arc.v;
      const rf = T.ringFade;
      const ring = v <= rf[0] ? 0 : v >= rf[1] ? 1 : (v - rf[0]) / (rf[1] - rf[0]);
      if (ring <= 0) { m.weight = 0; m.ice = 0; return m; }
      let sum = 0, steam = 0;
      for (let i = 0; i < src.length; i++) {
        const q = src[i];
        const a = s - q.s, b = v - q.v;
        const sa = a > 0 ? T.hazeDown : T.hazeUp;
        const e = (a * a) / (sa * sa) + (b * b) / (T.hazeAcross * T.hazeAcross);
        if (e > 12) continue;
        const w = q.g * Math.exp(-e);
        sum += w;
        steam += w * q.steam;
      }
      m.weight = sum > 0 ? T.hazeMax * (1 - Math.exp(-T.hazeK * sum)) * ring * ring * (3 - 2 * ring) : 0;
      m.ice = sum > 0 ? steam / sum : 0;
      return m;
    },
    /** Strugi kominów w prostokącie (API skał pola pasa + udziały sadzy / oparów i wydatek). */
    forEachRockInRect(kind, x0, y0, x1, y1, minSize, cb) {
      for (let i = 0; i < vents.length; i++) {
        const v = vents[i];
        if (v.x < x0 || v.x > x1 || v.y < y0 || v.y > y1) continue;
        cb(v);
      }
    }
  };
}

/**
 * Rekord kłębu (Float64, `DYM_PUFF_N` słów). Wysokość `h` — w JEDNOSTKACH SCENY nad płaszczyzną gry (jak bryły zestawu:
 * wylot komina = `topZ`); fizyka liczy wznoszenie 1:1, a wysokość rośnie × `DYM_TUNE.riseScale` (0,42 — konwencja
 * budowli gry nad płaszczyzną), z sufitem `riseMax` nad wylotem: przy pełnym zbliżeniu kamery gry (≈ 535 j. nad płaszczyzną
 * przy oknie 1 080 px) kłęby nie wchodzą w kamerę ani w bliską płaszczyznę.
 */
export const DYM_PUFF = Object.freeze({
  x: 0, h: 1, z: 2, vx: 3, vy: 4, vz: 5, r: 6, m: 7, th: 8, ux: 9, uy: 10, uz: 11, age: 12, alive: 13, em: 14, seed: 15,
  rot: 16, rotW: 17, tau: 18, soot: 19, fume: 20
});
export const DYM_PUFF_N = 21;

/**
 * KŁĘBY NAD KOMINAMI — model kłębów Lagrange'a jak smuga huty (wypływ z wylotu, wciąganie powietrza, unoszenie gorącego
 * gazu, stygnięcie, rzednięcie, turbulencja Ornsteina-Uhlenbecka) z wiatrem PER KOMIN. Kłąb niesie skład komina (sadza,
 * opary, para — te same barwy co warstwa dymu w płaszczyźnie gry), wchodzi miękko (`fadeIn`) i gaśnie przed końcem życia,
 * a tor kłębów kończy się nad PUNKTEM OPADANIA, z którego dym płynie dalej w płaszczyźnie gry (jeden dym, nie dwa).
 * `chimneys` z `composeChimneys`; `skip(c)` — komin bez kłębów (huta na żywo ma własną smugę). Losowość: własny strumień
 * mulberry32 z ziarna `seed` (bez Math.random), krok bez alokacji.
 */
export function createChimneyPlumes({ chimneys, seed = 0x5eed, skip = null, T = DYM_TUNE }) {
  // wciąganie (α · |v_wzgl| + β), unoszenie g · θ / T_otoczenia, stygnięcie przez promieniowanie, turbulencja kłębu
  const S = { alpha: 0.14, beta: 12, g: 30, Tamb: 290, tauRad: 30, turbS: 16, turbTau: 3, tauMin: 0.006 };
  const PF = DYM_PUFF, PN = DYM_PUFF_N;
  const em = chimneys.filter((c) => !(skip && skip(c)));
  const NE = em.length;
  const cap = T.puffCap;
  const P = new Float64Array(cap * PN);
  const E = new Float64Array(NE * 12);   // 0 zegar, 1 x, 2 h, 3 z, 4 r, 5 wx, 6 wz, 7 τ wylotu, 8 T, 9 sadza, 10 opary, 11 sufit h
  em.forEach((c, e) => {
    const o = e * 12;
    E[o] = (e * 0.37) % (1 / T.puffRate);
    E[o + 1] = c.x; E[o + 2] = c.topZ + 3; E[o + 3] = c.z; E[o + 4] = c.r * 0.9;
    const w = smokeWindDir(c.x, c.z, T.wind, T.windOut);
    E[o + 5] = w[0] * T.plumeWind; E[o + 6] = w[1] * T.plumeWind;
    E[o + 7] = T.puffTau * Math.sqrt(c.gain);
    E[o + 8] = c.T;
    E[o + 9] = c.soot; E[o + 10] = c.fume;
    E[o + 11] = Math.max(c.topZ + 3, Math.min(c.topZ + T.riseMax, T.puffCeil));
  });
  const st = { alive: 0, spawned: 0, head: 0 };
  const RS = new Int32Array(1);
  RS[0] = seed | 0;
  const G = new Float64Array(8);
  function uni(n) {
    for (let j = 0; j < n; j++) {
      const s = (RS[0] = (RS[0] + 0x6D2B79F5) | 0);
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      G[j] = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
  }
  function gauss3() {
    for (let j = 0; j < 3; j++) {
      let acc = 0;
      for (let k = 0; k < 3; k++) {
        const s = (RS[0] = (RS[0] + 0x6D2B79F5) | 0);
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        acc += ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      }
      G[j] = (acc - 1.5) * 2;
    }
  }
  function spawn(e, h) {
    const o = e * 12;
    let i = -1;
    for (let k = 0; k < cap; k++) {
      const j = (st.head + k) % cap;
      if (P[j * PN + PF.alive] === 0) { i = j; break; }
    }
    if (i < 0) i = st.head;
    st.head = (i + 1) % cap;
    const q = i * PN;
    uni(6);
    const a = G[0] * 6.2831853;
    const r0 = E[o + 4] * (0.85 + 0.3 * G[1]);
    const rr = Math.sqrt(G[1]) * E[o + 4] * 0.25;
    const v = T.puffExit * (0.85 + 0.3 * G[2]);
    P[q + PF.x] = E[o + 1] + Math.cos(a) * rr; P[q + PF.h] = E[o + 2] + G[2] * v * h * T.riseScale; P[q + PF.z] = E[o + 3] + Math.sin(a) * rr;
    P[q + PF.vx] = E[o + 5] * 0.25; P[q + PF.vy] = v; P[q + PF.vz] = E[o + 6] * 0.25;
    P[q + PF.r] = r0;
    // masa optyczna: τ w środku kłębu przy wylocie = τ wylotu (wydatek komina); τ = m / r² maleje, gdy kłąb rośnie
    P[q + PF.m] = E[o + 7] * r0 * r0;
    P[q + PF.th] = Math.max(0, E[o + 8] - S.Tamb);
    P[q + PF.ux] = 0; P[q + PF.uy] = 0; P[q + PF.uz] = 0;
    P[q + PF.age] = 0; P[q + PF.alive] = 1; P[q + PF.em] = e;
    P[q + PF.seed] = G[3]; P[q + PF.rot] = G[4] * 6.2831853; P[q + PF.rotW] = (G[5] - 0.5) * 0.4;
    P[q + PF.tau] = E[o + 7];
    P[q + PF.soot] = E[o + 9]; P[q + PF.fume] = E[o + 10];
    st.spawned++;
  }
  /** Krok [s] (≤ 1/30 — dzielony przez wołającego). */
  function step(h) {
    const period = 1 / T.puffRate;
    for (let e = 0; e < NE; e++) {
      const o = e * 12;
      E[o] += h;
      if (E[o] >= period) { E[o] -= period; spawn(e, h); }
    }
    let alive = 0;
    const eRad = Math.exp(-h / S.tauRad);
    const kT = h / S.turbTau;
    const sT = S.turbS * Math.sqrt(2 * kT);
    const rs = T.riseScale;
    for (let i = 0; i < cap; i++) {
      const q = i * PN;
      if (P[q + PF.alive] === 0) continue;
      const o = (P[q + PF.em] | 0) * 12;
      const wx = E[o + 5], wz = E[o + 6];
      let rx = P[q + PF.vx] - wx;
      let ry = P[q + PF.vy];
      let rz = P[q + PF.vz] - wz;
      const s = Math.sqrt(rx * rx + ry * ry + rz * rz);
      const r0 = P[q + PF.r];
      const r1 = r0 + (S.alpha * s + S.beta) * h;
      const k = r0 / r1;
      const inv = k * k * k;
      rx *= inv; ry *= inv; rz *= inv;
      const th = P[q + PF.th] * inv * eRad;
      P[q + PF.th] = th;
      ry += (S.g * th / S.Tamb) * h;
      P[q + PF.vx] = wx + rx; P[q + PF.vy] = ry; P[q + PF.vz] = wz + rz;
      P[q + PF.r] = r1;
      gauss3();
      P[q + PF.ux] += -P[q + PF.ux] * kT + sT * G[0];
      P[q + PF.uy] += -P[q + PF.uy] * kT + sT * 0.5 * G[1];
      P[q + PF.uz] += -P[q + PF.uz] * kT + sT * G[2];
      P[q + PF.x] += (P[q + PF.vx] + P[q + PF.ux]) * h;
      // wysokość w konwencji gry (× riseScale) z sufitem nad wylotem: kłąb dochodzi do sufitu i dalej płynie z wiatrem
      const hc = E[o + 11];
      // dno: wylot komina (turbulencja nie ściąga kłębu w trzon)
      const hn = Math.max(E[o + 2] - 3, P[q + PF.h] + (P[q + PF.vy] + P[q + PF.uy]) * h * rs);
      P[q + PF.h] = hn < hc ? hn : hc;
      if (hn >= hc && P[q + PF.vy] > 0) P[q + PF.vy] *= Math.exp(-4 * h);
      P[q + PF.z] += (P[q + PF.vz] + P[q + PF.uz]) * h;
      P[q + PF.age] += h;
      P[q + PF.rot] += P[q + PF.rotW] * h;
      const tau = P[q + PF.m] / (r1 * r1);
      P[q + PF.tau] = tau;
      if (tau < S.tauMin || P[q + PF.age] > T.puffLife) { P[q + PF.alive] = 0; continue; }
      alive++;
    }
    st.alive = alive;
  }
  /** Widoczność kłębu z wieku: miękkie wejście u wylotu i wygaszanie na końcu życia (nad punktem opadania). */
  function fadeOf(age) {
    const a = Math.min(1, age / T.puffFadeIn);
    const t = (age - T.puffLife * T.puffFadeOut) / (T.puffLife * (1 - T.puffFadeOut));
    const b = t <= 0 ? 1 : t >= 1 ? 0 : 1 - t * t * (3 - 2 * t);
    return a * a * (3 - 2 * a) * b;
  }
  function clear() { for (let i = 0; i < cap; i++) P[i * PN + PF.alive] = 0; st.alive = 0; }
  return { P, cap, emitters: em, st, step, clear, fadeOf };
}

/** Przekrój ringu (dla testów i opisu): kominy stoją w rzędach (v 0…1 000 i 3 600…) albo za nimi. */
export const DYM_RING_V = RING_V;
