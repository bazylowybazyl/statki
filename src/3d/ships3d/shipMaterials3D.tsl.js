// src/3d/ships3d/shipMaterials3D.tsl.js
//
// MATERIAŁY TSL modeli 3D okrętów i broni (demo dema/atlas3d-webgpu.html). WebGPU, bez GLSL.
//
// JEDEN graf na rodzaj (kadłub z pokładem / broń bez pokładu), barwy i połysk z palety
// indeksowanej atrybutem `aMat` (SHIP3D_MAT, meshBuilder3D.js) — kadłub i wszystkie wieże
// to po jednym materiale, bez grafu na obiekt (docs/webgpu/PLAN.md §3).
//
// POKŁAD (aMat = 0): tekstura sprite'a gry z rzutu z góry (uv z budowniczego) i mapa
// normalnych z luminancji sprite'a (jasne płyty wyżej, ciemne rowki niżej) — z góry model
// wygląda jak sprite, a skośne światło wydobywa rysunek płyt.
// RESZTA: barwa palety + proceduralne szwy paneli (uv = rzut pudełkowy w px sprite'a),
// odcień płyt z hasha komórki; świecące paski (E_*) w emisji (bloom gry), wnętrza dysz
// z mnożnikiem ciągu `uniforms.engine`.
// TON I AO (o.shade — modele okrętów, shipModels3DGame.js): atrybut `aShade` (x — ton panelu −1..1, y — AO 0..1;
// modele z Blendera z COLOR_0 pliku, reszta (0, 1)): barwa × (1 + ton · tone), panele o tonie < −0,25 brudniejsze
// (jak materiał pancerza w Cycles), AO mnoży światło pośrednie (aoNode: mapa otoczenia, półkula) — jak wieże z GLB.

import * as THREE from 'three/webgpu';
import { createCanvas2D, imageSize } from '../canvas2d.js';
import {
  Fn, attribute, uv, texture, uniform, uniformArray, vec2, vec3, float, int,
  mix, step, smoothstep, fract, floor, min, max, clamp, dot, fwidth, normalize, pow, abs,
  normalLocal, normalView, positionViewDirection, transformNormalToView, positionGeometry
} from 'three/tsl';
import { SHIP3D_MAT as M, SHIP3D_MAT_COUNT } from './meshBuilder3D.js';

// Paleta: barwa (sRGB), szorstkość, metaliczność, emisja (barwa sRGB + moc), szwy paneli (0..1).
const PAL = [];
const def = (id, color, rough, metal, o = {}) => { PAL[id] = { color, rough, metal, emissive: o.emissive || '#000000', power: o.power || 0, seams: o.seams ?? 1 }; };
def(M.DECK, '#808080', 0.58, 0.35);
def(M.PAINT, '#4b535f', 0.6, 0.38);
def(M.PANEL, '#363c46', 0.66, 0.34);
def(M.DARK, '#1c2026', 0.55, 0.45, { seams: 0.6 });
def(M.STEEL, '#6b7482', 0.58, 0.35, { seams: 0.7 });
def(M.METAL, '#5b626c', 0.3, 0.85, { seams: 0.25 });
def(M.BRIGHT, '#959eaa', 0.42, 0.5, { seams: 0.3 });
def(M.GLASS, '#0a1018', 0.08, 0.3, { seams: 0 });
def(M.TRIM, '#2c8ca4', 0.48, 0.25, { seams: 0.4 });
def(M.E_CYAN, '#10232b', 0.4, 0.2, { emissive: '#4fdcff', power: 4.4, seams: 0 });
def(M.E_AMBER, '#2b2210', 0.4, 0.2, { emissive: '#ffaa3c', power: 4.5, seams: 0 });
def(M.E_RED, '#2b1010', 0.4, 0.2, { emissive: '#ff3232', power: 4.2, seams: 0 });
def(M.E_MINT, '#102b20', 0.4, 0.2, { emissive: '#6dffc0', power: 4.5, seams: 0 });
def(M.E_MAGENTA, '#2b1026', 0.4, 0.2, { emissive: '#ff4fd8', power: 4.4, seams: 0 });
def(M.E_TURQ, '#102b28', 0.4, 0.2, { emissive: '#2fffe0', power: 4.4, seams: 0 });
def(M.E_WHITE, '#2a2a2a', 0.4, 0.2, { emissive: '#ffffff', power: 4.0, seams: 0 });
def(M.E_ENGINE, '#101a2b', 0.4, 0.2, { emissive: '#4c9dff', power: 3.2, seams: 0 });
def(M.E_ICE, '#10262b', 0.4, 0.2, { emissive: '#a8f4ff', power: 2.6, seams: 0 });
def(M.E_WINDOW, '#2b2518', 0.3, 0.1, { emissive: '#ffdcaa', power: 2.6, seams: 0 });
def(M.HANGAR, '#07090c', 0.8, 0.1, { emissive: '#ffb060', power: 0.35, seams: 0 });

/**
 * ZASILANIE OKRĘTU NA MODELU (o.power — modele okrętów, shipModels3DGame.js; stan i kanały: src/game/shipPower.js,
 * reguła zasilanie-okretu). Okręt rysowany modelem z Blendera ma mostek, rdzeń reaktora i lampy W GEOMETRII (światła
 * palety E_*), a dawny model mostka (bridge3D) i obudowa reaktora są przy nim schowane — bez tego wyłączony okręt
 * świecił oknami, rdzeniem i lampkami jak w pracy. Wpisy palety gasną kanałami stanu:
 *   okna (E_WINDOW)              — kanał mostka, każde okno przy swoim progu (ziarno z położenia w układzie spoczynkowym
 *                                  — gasną i zapalają się po kolei, jak okna bridge3D);
 *   rdzeń (E_CYAN, E_TURQ)       — kanał reaktora (zapala się pierwszy, gaśnie ostatni);
 *   lampy (E_WHITE, HANGAR)      — kanał reflektorów i lamp pokładowych;
 *   czerwone i zielone (E_RED, E_MINT) — kanał lamp nawigacyjnych;
 *   reszta (żar dysz E_AMBER, pole siłowe E_ICE, …) — poziom fali; wnętrza dysz E_ENGINE bez zmian (ciąg).
 * Wyłączony: ~co ósme okno świeci słabo na czerwono (lampa awaryjna — `emergency`), światło bojowe floty / alarm —
 * okna na czerwono, migotanie (faza świetlówek rozruchu, trafienie dużego kalibru) — krótkie zaniki okien i lamp.
 * Wejście: `a` = ciemność kanałów (1 − reaktor, 1 − mostek, 1 − reflektory, 1 − nawigacyjne), `b` = (1 − poziom,
 * migotanie, tryb bojowy, lampa awaryjna) — ZERA = praca (pułapka 46: wektor zerowany w biegu startuje od zer, więc
 * w kompilacji i u okrętu bez stanu oba wektory to zera), `time` — zegar klatki [s].
 */
export const SHIP_POWER_LOOK = Object.freeze({
  windowCell: 0.3,        // 1 / bok komórki ziarna okna [j. modelu] (~3 j. — okno, nie pas okien)
  emergencyShare: 0.12,   // część okien z lampą awaryjną
  emergencyGain: 1.6,     // jasność lampy awaryjnej × moc okna × `emergency` (kanał stanu, 0,22)
  red: Object.freeze([1.0, 0.1, 0.05]), // czerwień awaryjna i bojowa (liniowo)
  flickRate: 17,          // zaniki migotania [1/s]
  flickShare: 0.55,       // część okien i lamp w zaniku przy pełnym migotaniu
  flickFloor: 0.08        // jasność w zaniku
});
function shipPowerEmission(pw, aMat, isEngine, emisColor, power) {
  const L = SHIP_POWER_LOOK;
  const dA = pw.a, dB = pw.b;
  const isSlot = (k) => step(float(k - 0.5), aMat).mul(step(aMat, float(k + 0.5)));
  const win = isSlot(M.E_WINDOW);
  const core = isSlot(M.E_CYAN).add(isSlot(M.E_TURQ));
  const lamp = isSlot(M.E_WHITE).add(isSlot(M.HANGAR));
  const nav = isSlot(M.E_RED).add(isSlot(M.E_MINT));
  const rest = float(1).sub(win).sub(core).sub(lamp).sub(nav).sub(isEngine);
  const seed = hash13(floor(positionGeometry.mul(L.windowCell)).add(vec3(17.0, 3.0, 11.0)));
  // okno świeci, gdy kanał mostka przekroczył jego próg (jak bridge3D: 0,08 + 0,84 · ziarno)
  const winOn = step(seed.mul(0.84).add(0.08), float(1).sub(dA.y));
  const drop = step(hash13(vec3(seed.mul(97.0), floor(pw.time.mul(L.flickRate)), 5.0)), dB.y.mul(L.flickShare));
  const flick = float(1).sub(drop.mul(1 - L.flickFloor));
  const gain = win.mul(winOn).mul(flick)
    .add(core.mul(float(1).sub(dA.x)))
    .add(lamp.mul(float(1).sub(dA.z)).mul(flick))
    .add(nav.mul(float(1).sub(dA.w)))
    .add(rest.mul(float(1).sub(dB.x)))
    .add(isEngine);
  const red = vec3(L.red[0], L.red[1], L.red[2]);
  const color = mix(emisColor, red, win.mul(dB.z));
  const emerg = win.mul(step(seed, L.emergencyShare)).mul(float(1).sub(winOn)).mul(dB.w).mul(L.emergencyGain);
  return color.mul(power).mul(gain).add(red.mul(power).mul(emerg));
}

/**
 * Ton paneli i AO modeli (o.shade): domyślne siły (uniformy `tone`, `dirt`, `ao` materiału — strojenie
 * setShipModels3DLook) i barwa brudu (liniowa, jak w materiałach Cycles eksportów TN).
 */
export const SHIP3D_SHADE = Object.freeze({
  tone: 0.2, dirt: 0.3, ao: 1, dirtColor: Object.freeze([0.30, 0.25, 0.18]),
  // ZUŻYCIE jak w demie dema/statki-3d (materialPancerza: brud w zagłębieniach z AO, plamy tonu 30–60 j., drobna
  // nierówność farby ~10 j.): `grime` — siła brudu zagłębień (0 — fabrycznie czysty), barwa brudu dema (PALETA_TN.grime)
  grime: 1, grimeColor: Object.freeze([0.144, 0.109, 0.072]),
  // AO z narzędzia (część nieba widziana z wierzchołka, ważona cosinusem) na otwartym pokładzie między nadbudówkami
  // i barbetami wynosi ~0,8, nie 1 — bez wzmocnienia cały pokład był o ~20% ciemniejszy niż w demie (pomiar 2026-12-03,
  // docs/AUDYT-glebia-modeli-2026-12-03.md § 8). AO użyte = min(1, AO × aoGain): pokład ≈ 1, zakamarki zostają ciemne.
  aoGain: 1.25
});

/** Paleta w postaci danych (eksport GLB, testy). */
export const SHIP3D_PALETTE = Object.freeze(PAL.map((p) => Object.freeze({ ...p })));

/** Paleta z nadpisaniami okrętu (jak w createShipMaterial) — eksport GLB. */
export function shipPalette(overrides = null) {
  return PAL.map((p, i) => ({ ...p, ...(overrides?.[i] || {}) }));
}

// Hash 2D bez sinusa (Hoskins) — płyty paneli.
const hash12 = Fn(([p]) => {
  const q = fract(p.mul(vec2(0.1031, 0.1030))).toVar();
  const r = q.add(dot(q, q.yx.add(33.33)));
  return fract(r.x.add(r.y).mul(r.x));
});

// Szum wartości 3D (−1…1, wygładzony) z haszem bez sinusa — wklejany w graf (bez setLayout: pułapka 35).
function hash13(p) {
  const p3 = fract(p.mul(0.1031));
  const q = p3.add(dot(p3, p3.zyx.add(31.32)));
  return fract(q.x.add(q.y).mul(q.z));
}
export function szum3(p) {
  const i = floor(p);
  const f = fract(p);
  const w = f.mul(f).mul(f.mul(-2.0).add(3.0));
  const h = (x, y, z) => hash13(i.add(vec3(x, y, z)));
  const d0 = mix(mix(h(0, 0, 0), h(1, 0, 0), w.x), mix(h(0, 1, 0), h(1, 1, 0), w.x), w.y);
  const d1 = mix(mix(h(0, 0, 1), h(1, 0, 1), w.x), mix(h(0, 1, 1), h(1, 1, 1), w.x), w.y);
  return mix(d0, d1, w.z).mul(2.0).sub(1.0);
}

/**
 * Materiał okrętu. deckMap — tekstura sprite'a (pokład), deckNormalMap — normalne z
 * luminancji (createDeckNormalTexture); bez deckMap materiał broni (bez gałęzi pokładu).
 * materialClass — podklasa MeshStandardNodeMaterial (partie wież: turretBatch3D.js).
 * Partie z farbą per instancja (dysze SIDE: thrusterBatch3D.js): palettes — lista nadpisań palety (jak `palette`),
 * paletteIndex — węzeł TSL z numerem palety (płaski varying z rekordu instancji); engineNode — węzeł mnożnika
 * wnętrz dysz (zamiast uniformu `engine`), emissiveAdd — węzeł vec3 dodany do emisji, emissiveScaleNode — węzeł float
 * mnożący światła palety (partie wież: akcenty wyłączonego okrętu), power — { a, b, time } kanały zasilania okrętu
 * per obiekt (modele okrętów — SHIP_POWER_LOOK wyżej). Bez nich graf jak dawniej.
 * @returns {THREE.MeshStandardNodeMaterial} z `userData.uniforms` (engine, seams, bump, emissive)
 */
export function createShipMaterial(o = {}) {
  const mat = new (o.materialClass || THREE.MeshStandardNodeMaterial)();
  // Pokład: tekstura (o.deckMap) albo gotowy węzeł próbki (o.deckMapNode — tekstura per obiekt w grafie wspólnym,
  // shipModels3DGame.js: jeden graf na wariant zamiast grafu na model). Tak samo mapa normalnych (o.deckNormalNode).
  const hasDeck = !!(o.deckMap || o.deckMapNode);
  mat.name = o.name || (hasDeck ? 'okręt 3D (pokład)' : 'broń 3D');

  const u = {
    engine: uniform(o.engine ?? 1),        // moc wnętrz dysz (0..~2, ciąg)
    seams: uniform(o.seams ?? 1),          // siła szwów paneli
    bump: uniform(o.bump ?? 0.55),         // siła mapy normalnych pokładu
    emissive: uniform(o.emissiveGain ?? 1), // mnożnik wszystkich świateł
    deck: uniform(1),                      // 1 — pokład z tekstury sprite'a, 0 — gładka farba (porównanie brył)
    rim: uniform(o.rim ?? 1),              // chłodne podświetlenie krawędzi (sylwetka na tle kosmosu)
    panel: uniform(new THREE.Vector2(o.panelW ?? 88, o.panelH ?? 30)), // rozmiar płyty (px sprite'a)
    tone: uniform(o.tone ?? SHIP3D_SHADE.tone),  // siła tonu panelu (aShade.x): barwa × (1 + ton · tone)
    dirt: uniform(o.dirt ?? SHIP3D_SHADE.dirt),  // brud paneli o ciemnym tonie (mieszanie do barwy brudu)
    ao: uniform(o.ao ?? SHIP3D_SHADE.ao),        // siła AO (aShade.y) w świetle pośrednim: 0 — bez AO
    grime: uniform(o.grime ?? SHIP3D_SHADE.grime), // zużycie: brud w zagłębieniach (AO) i plamy tonu; 0 — czysta farba
    aoGain: uniform(o.aoGain ?? SHIP3D_SHADE.aoGain) // wzmocnienie AO z pliku: min(1, AO × aoGain)
  };

  // Paleta okrętu: domyślna + nadpisania (o.palette: { [SHIP3D_MAT]: { color, rough, metal, … } }) —
  // farba Terra Nova / piratów; te same węzły, inne wartości w tablicach uniformów. Kilka palet (o.palettes):
  // paleta k pod indeksami k · SHIP3D_MAT_COUNT + materiał, wybór węzłem o.paletteIndex.
  const palSets = o.palettes && o.paletteIndex ? o.palettes : [o.palette || null];
  const pal = [];
  // Wieże wyjęte z kadłuba GLB zachowują jego farby w dalszych slotach wspólnego materiału.
  const slots = SHIP3D_MAT_COUNT + (o.extraPalette?.length || 0);
  for (const ov of palSets) {
    for (let i = 0; i < PAL.length; i++) pal.push({ ...PAL[i], ...(ov?.[i] || {}) });
    if (o.extraPalette) pal.push(...o.extraPalette);
  }
  // Stałe nazwy buforów (pułapka 25): bez nich nazwa bufora to id węzła — każdy model miał inny WGSL i własny
  // pipeline, więc model, którego nie było na ekranie ładowania (piraci bazy, wezwania), kompilował się w klatce.
  const colors = uniformArray(pal.map((p) => new THREE.Color(p.color)), 'color').setName('ship3dPalColor');
  const pbr = uniformArray(pal.map((p) => new THREE.Vector4(p.rough, p.metal, p.power, p.seams)), 'vec4').setName('ship3dPalPbr');
  const emis = uniformArray(pal.map((p) => new THREE.Color(p.emissive)), 'color').setName('ship3dPalEmis');

  const aMat = attribute('aMat', 'float');
  const id = clamp(aMat.add(0.5), 0, slots - 1).toInt();
  const palBase = palSets.length > 1
    ? clamp(o.paletteIndex.add(0.5), 0, palSets.length - 1).toInt().mul(int(slots))
    : null;
  const pid = palBase ? id.add(palBase) : id; // wpis palety: materiał w palecie instancji
  const P = pbr.element(pid);

  // --- szwy paneli (uv w px; cegiełkowo, co drugi rząd przesunięty o pół płyty) ---
  // Same wyrażenia (bez przypisań) — graf poza Fn(); pochodne bez gałęzi.
  const p = uv();
  const cell = u.panel;
  const row = floor(p.y.div(cell.y));
  const wRow = mix(float(0.6), float(1.9), hash12(vec2(row, 17.0))).mul(cell.x); // szerokość płyt w rzędzie
  const g = vec2(p.x.div(wRow).add(hash12(vec2(row, 5.0))), p.y.div(cell.y));
  const cellId = floor(g);
  const f = fract(g);
  const dEdge = min(min(f.x, f.x.oneMinus()).mul(wRow), min(f.y, f.y.oneMinus()).mul(cell.y));
  const aa = fwidth(p.x).add(fwidth(p.y)).mul(0.6).add(1e-4); // px na piksel ekranu
  const seam = smoothstep(float(0.35), aa.mul(1.4).add(0.9), dEdge).oneMinus();
  const far = smoothstep(1.4, 4.0, aa).oneMinus(); // daleko szwy gasną (bez mory)
  const tint = hash12(cellId.add(vec2(float(id).mul(7.0), 311.0))).sub(0.5).mul(0.16).add(1.0);
  const seamK = seam.mul(far).mul(P.w).mul(u.seams);
  const palColor0 = colors.element(pid).mul(tint).mul(seamK.mul(0.42).oneMinus());
  // Ton panelu (Cycles: baza × (1 + ton · 0,17), panele o tonie < −0,25 mieszane do brudu do 30%; smoothstep z
  // rosnącymi krawędziami na −ton — pułapka 6) i AO światła pośredniego.
  const shade0 = o.shade ? attribute('aShade', 'vec2') : null;
  const shade = shade0 ? vec2(shade0.x, min(shade0.y.mul(u.aoGain), 1.0)) : null;
  const palTone = shade
    ? mix(palColor0.mul(shade.x.mul(u.tone).add(1.0)), vec3(SHIP3D_SHADE.dirtColor[0], SHIP3D_SHADE.dirtColor[1], SHIP3D_SHADE.dirtColor[2]),
      smoothstep(0.25, 1.0, shade.x.negate()).mul(u.dirt))
    : palColor0;
  // ZUŻYCIE (wzór: dema/statki-3d/obraz/materialy.js, materialPancerza): plamy tonu i brud w zagłębieniach z AO, w układzie
  // SPOCZYNKOWYM modelu (positionGeometry — wzór jedzie z płytą, nie pływa po wgnieceniach skóry). Tylko wpisy palety bez
  // emisji (lampy i okna zostają czyste); wszystko × `grime` (0 — obraz bez zużycia).
  let palColor = palTone;
  if (shade) {
    const pr = positionGeometry;
    const plama = szum3(pr.mul(0.019));                                      // −1…1, plamy 30–60 j.
    const mora = szum3(pr.mul(0.09).add(vec3(3.1, 8.7, 5.3)));               // drobna nierówność farby ~10 j.
    const zagl = float(1.0).sub(smoothstep(0.42, 0.97, shade.y));            // naroża wewnętrzne, stopy ścian, rowy
    const brud = clamp(zagl.mul(plama.mul(0.25).add(0.65)).mul(0.8), 0.0, 0.85);
    const farba = float(1.0).sub(step(1e-3, P.z)).mul(u.grime);              // 1 — wpis bez emisji
    const jasnosc = plama.mul(0.055).add(mora.mul(0.025)).mul(farba).add(1.0);
    palColor = mix(palTone.mul(jasnosc), vec3(SHIP3D_SHADE.grimeColor[0], SHIP3D_SHADE.grimeColor[1], SHIP3D_SHADE.grimeColor[2]), brud.mul(0.75).mul(farba));
  }
  if (shade) mat.aoNode = mix(float(1), shade.y, u.ao);

  // --- emisja ---
  const isEngine = step(float(M.E_ENGINE - 0.5), aMat).mul(step(aMat, float(M.E_ENGINE + 0.5)));
  // o.emissiveScaleNode — mnożnik świateł palety per instancja (partie wież: wyłączony okręt gasi akcenty); krawędź bez zmian.
  const power0 = P.z.mul(mix(float(1), o.engineNode ?? u.engine, isEngine)).mul(u.emissive);
  const power = o.emissiveScaleNode ? power0.mul(o.emissiveScaleNode) : power0;
  // Krawędź sylwetki: (1 − |n·v|)⁴ w chłodnym odcieniu — okręt nie znika w cieniu na czarnym tle.
  const rim = pow(float(1).sub(abs(dot(normalView, positionViewDirection))).max(0.0), 4.0);
  const rimGlow = vec3(0.030, 0.042, 0.062).mul(rim).mul(u.rim);
  let emission = emis.element(pid).mul(power).add(rimGlow);
  if (o.power) emission = shipPowerEmission(o.power, aMat, isEngine, emis.element(pid), power).add(rimGlow);
  mat.emissiveNode = o.emissiveAdd ? emission.add(o.emissiveAdd) : emission;
  // składnik krawędzi osobno: gra gasi go w cieniu planety (udawane światło nieba — shipLight3D.tsl.js applyShipLighting)
  mat.shipRimNode = rimGlow;

  if (hasDeck) {
    const deckMask = step(aMat, float(0.5));
    const tex = o.deckMapNode || texture(o.deckMap, uv());
    const lum = dot(tex.rgb, vec3(0.2126, 0.7152, 0.0722));
    const deckColor = mix(colors.element(palBase ? palBase.add(int(M.PAINT)) : int(M.PAINT)).mul(1.15), tex.rgb, u.deck);
    mat.colorNode = mix(palColor, deckColor, deckMask);
    // Jaśniejsze płyty gładsze (lakier), ciemne szczeliny matowe.
    mat.roughnessNode = mix(P.x, float(0.72).sub(lum.mul(0.35)), deckMask);
    mat.metalnessNode = P.y;
    if (o.deckNormalMap || o.deckNormalNode) {
      const nm = (o.deckNormalNode || texture(o.deckNormalMap, uv())).xy.mul(2).sub(1);
      const up = step(0.5, normalLocal.z).mul(deckMask).mul(u.bump);
      const n = normalize(normalLocal.add(vec3(nm.x, nm.y, 0).mul(up)));
      mat.normalNode = transformNormalToView(n);
    }
  } else {
    mat.colorNode = palColor;
    mat.roughnessNode = P.x;
    mat.metalnessNode = P.y;
  }

  mat.userData.uniforms = u;
  return mat;
}

/**
 * Mapa normalnych pokładu z luminancji sprite'a (jak kadlub.js dema tarczy): wysokość =
 * jasność × alfa, Sobel, połowa rozdzielczości. Tylko przeglądarka (kanwa 2D).
 */
export function createDeckNormalTexture(image, strength = 2.4) {
  const size = imageSize(image);
  const W = Math.ceil(size.w / 2);
  const H = Math.ceil(size.h / 2);
  const cv = createCanvas2D(W, H);
  const c2 = cv.getContext('2d', { willReadFrequently: true });
  c2.drawImage(image, 0, 0, W, H);
  const img = c2.getImageData(0, 0, W, H);
  const d = img.data;
  const h = new Float32Array(W * H);
  for (let i = 0, n = W * H; i < n; i++) {
    const a = d[i * 4 + 3] / 255;
    h[i] = ((0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255) * a + a * 0.35;
  }
  const at = (x, y) => h[(y < 0 ? 0 : (y >= H ? H - 1 : y)) * W + (x < 0 ? 0 : (x >= W ? W - 1 : x))];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const gx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const gy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      // Oś y obrazka w dół, w modelu +Y w górę obrazka: ny = +gy.
      let nx = -gx * strength; let ny = gy * strength; let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const o = (y * W + x) * 4;
      d[o] = (nx * 0.5 + 0.5) * 255;
      d[o + 1] = (ny * 0.5 + 0.5) * 255;
      d[o + 2] = (nz * 0.5 + 0.5) * 255;
      d[o + 3] = 255;
    }
  }
  c2.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Tekstura sprite'a pokładu (sRGB, mipmapy, anizotropia). */
export function createDeckTexture(image, anisotropy = 8) {
  const tex = new THREE.Texture(image);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}
