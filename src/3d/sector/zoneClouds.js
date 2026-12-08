// src/3d/sector/zoneClouds.js — CHMURY STREFY (teren mapy gwiezdnej: w chmurach wolniej i trudniej wykryć; decyzja
// użytkownika 2026-11-27 — „skupiska chmur jak w nadprzestrzeni Starsectora, z o wiele lepszą grafiką”). Chmury to
// OSOBNA warstwa mapy (`sector.clouds`); mgławice (`sector.nebulae`) zostają ozdobą rysowaną jak dotąd.
//
// Jedna siatka: kwad na skupisko (okrąg opisany na płatach), jeden materiał. Kształt = WZÓR ROZGRYWKI liczony w
// shaderze 1:1 jak `cloudDensityAt` (src/game/sector/sectorZone.js): pole płatów z tablicy uniformów + fbm rozgrywki
// (hasz u32) — brzeg widoczny pokrywa się z brzegiem działania przy każdym przybliżeniu. Wygląd kłębów (relief, erozja
// brzegów, drobny detal) z dwóch kafli szumu z plików (`zoneCloudNoise.js`; poziom mipmapy liczony wprost z przybliżenia
// — próbki bez pochodnych, więc ciężka część siedzi w gałęzi „pole > 0”):
//   wysokość kłębów H (trzy skale, wolny dryf) → WELON (szeroka ciemna otoczka od progu działania) i MASA (próg pola
//   przesunięty kłębami — brzeg faluje wokół wartości rozgrywki) → relief ze światłem z gradientu z kafla (bez
//   dodatkowych próbek) + gradient pola płatów (zaokrąglenie brzegu), jaśniejszy środek, chmura burzowa w promieniu
//   burzy, iskry w gęstych częściach; chmura zasłania gwiazdy tła (mieszanie z
//   alfą premultiplied — One, OneMinusSrcAlpha).
// Moduł renderu: bez window, DOM i stanu gry; graf RAZ; dane per skupisko w atrybutach instancji i tablicach uniformów.
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, attribute, clamp, dot, exp, float, floor, int, length, max, min, mix, normalize, positionGeometry,
  sin, smoothstep, uint, uniformArray, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { cellHash, fbmGame } from './zoneTsl.js';
import { acesGryInv } from '../skybake/skyGameColor.js';
import { CLOUD_NOISE } from './zoneCloudNoise.js';

/**
 * Skale kafla szumu [uv na ly]: kłęby duże, średnie, drobne i dwie skale detalu (gracz przybliża do 760 jednostek
 * ekranu na ly — do ~1500 px bufora na ly; bez nich chmura z bliska to rozmyty kafel); erozja; `warpLy` — przesunięcie
 * dziedziny [ly].
 */
export const CLOUD_SCALES = Object.freeze({ a0: 1 / 2.9, a1: 1 / 0.9, a2: 1 / 0.29, a3: 1 / 0.08, a4: 1 / 0.03, warpLy: 0.09, erode: 1 / 0.17 });
/** Udział skal w wysokości kłębów H (suma 1): duże → najdrobniejsze (dwie ostatnie niosą detal najbliższego przybliżenia). */
export const CLOUD_HEIGHT_WEIGHTS = Object.freeze([0.46, 0.3, 0.14, 0.07, 0.03]);
/**
 * Wygląd chmur. Barwy w wartościach EKRANU (liniowo; shader odwraca ACES gry): cień, masa, grzbiet w świetle,
 * poświata własna w głębi, srebrny brzeg, iskry. `puff` / `fray` — o ile kłęby i strzępy przesuwają próg pola
 * (falowanie brzegu), `cover` — próg miękki pokrycia, `deep` — pole pełnej grubości, `alpha` — krycie brzeg / głębia,
 * `relief` — siła reliefu pięciu skal kłębów (duża → najdrobniejsza), `edgeRound` — zaokrąglenie brzegu skupiska.
 */
export const CLOUD_LOOK = Object.freeze({
  shadow: [0.006, 0.011, 0.055],
  body: [0.045, 0.085, 0.33],
  crest: [0.3, 0.46, 0.95],
  crestGain: 0.65,
  glow: [0.01, 0.02, 0.08],
  rim: [0.04, 0.07, 0.24],
  spark: [0.75, 0.88, 1.0],
  sparkGain: 1.5,
  /** Chmura burzowa: cień, masa, grzbiet, pulsująca poświata w zagłębieniach. */
  stormShadow: [0.012, 0.004, 0.035],
  stormBody: [0.15, 0.045, 0.3],
  stormCrest: [0.8, 0.42, 1.0],
  stormGlow: [0.3, 0.08, 0.55],
  /** Welon (ciemna, miękka otoczka): próg pola, wpływ dużych kłębów, barwa, krycie. */
  veil: [0.02, 0.6],
  veilPuff: 0.9,
  veilCol: [0.014, 0.027, 0.105],
  veilAlpha: 0.7,
  puff: 1.25,
  fray: 0.07,
  cover: [0.4, 0.6],
  deep: 1.3,
  alpha: [0.6, 0.96],
  relief: [2.6, 1.3, 0.42, 0.4, 0.3],
  edgeRound: 0.45
});

/**
 * Próbka kafla szumu z jawnym poziomem mipmapy `lod` (= log2 texeli na piksel bufora; ujemny = POWIĘKSZENIE). Kafel
 * pomniejszany — zwykła próbka trójliniowa. Kafel powiększany — B-spline z czterech próbek dwuliniowych (gładka
 * pierwsza i druga pochodna: bez kratki texeli i załamań światła na ich brzegach przy dużym przybliżeniu), wchodzi
 * płynnie w przedziale lod 0 … −1 (bez skoku ostrości przy zoomie). Zapis do zmiennej `out` (vec4) wołającego;
 * `uv` — zmienna vec2. Gałąź po wartości z uniformu — bez pochodnych w środku.
 */
export function sampleCloudTile(tex, uv, lod, out) {
  If(lod.lessThan(0.0), () => {
    const N = CLOUD_NOISE.size;
    const st = uv.mul(N).sub(0.5).toVar();
    const i = floor(st).toVar();
    const f = st.sub(i).toVar();
    const f2 = f.mul(f).toVar();
    const f3 = f2.mul(f).toVar();
    // wagi B-spline: w0 = (1 − f)³ / 6, w1 = (3f³ − 6f² + 4) / 6, w2 = (−3f³ + 3f² + 3f + 1) / 6, w3 = f³ / 6
    const w0 = float(1.0).sub(f).mul(float(1.0).sub(f)).mul(float(1.0).sub(f)).div(6.0).toVar();
    const w1 = f3.mul(3.0).sub(f2.mul(6.0)).add(4.0).div(6.0).toVar();
    const w3 = f3.div(6.0).toVar();
    const g0 = w0.add(w1).toVar();
    const g1 = float(1.0).sub(g0).toVar();
    const p0 = i.add(w1.div(g0)).sub(0.5).div(N).toVar();
    const p1 = i.add(w3.div(g1)).add(1.5).div(N).toVar();
    const bs = vec4(0.0).toVar();
    bs.assign(tex.sample(vec2(p0.x, p0.y)).level(0.0).mul(g0.x).add(tex.sample(vec2(p1.x, p0.y)).level(0.0).mul(g1.x)).mul(g0.y)
      .add(tex.sample(vec2(p0.x, p1.y)).level(0.0).mul(g0.x).add(tex.sample(vec2(p1.x, p1.y)).level(0.0).mul(g1.x)).mul(g1.y)));
    out.assign(mix(tex.sample(uv).level(0.0), bs, min(lod.negate(), 1.0)));
  }).Else(() => {
    out.assign(tex.sample(uv).level(lod));
  });
}

/** Najwięcej burz jednego skupiska w obrazie (generator daje do 4). */
export const STORMS_PER_CLOUD = 4;

/** Kafel zastępczy 2 × 2 (szarość 0,5 — gradient zerowy), próbkowanie jak kafle z plików. */
export function cloudNoisePlaceholder() {
  const t = new THREE.DataTexture(new Uint8Array(16).fill(128), 2, 2);
  configureCloudNoiseTexture(t);
  return t;
}

/** Nastawy tekstury kafla szumu: dane liniowe, zawijanie, mipmapy (dalekie przybliżenie bez migotania). */
export function configureCloudNoiseTexture(t) {
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}

/**
 * Pole płatów skupiska w TSL — port 1:1 `cloudFieldAt`: q = Σ w · max(1 − d²/r², 0)², oraz jego gradient po (x, y).
 * `CLOUD_FIELD` — stałe wzoru rozgrywki (podaje wołający: moduł chmur nie importuje modułów gry — szew renderu),
 * `lobes` — tablica uniformów vec4 (x, y, r, w), `base` — indeks pierwszego płata skupiska (int), `w` — punkt [ly].
 * Zapis do zmiennych `q` (float) i `gq` (vec2) podanych przez wołającego.
 */
export function cloudFieldTsl(CLOUD_FIELD, lobes, base, w, q, gq) {
  Loop(CLOUD_FIELD.lobesMax, ({ i }) => {
    const L = lobes.element(base.add(i));
    const d = w.sub(L.xy).toVar();
    const inv = float(1.0).div(L.z.mul(L.z)).toVar();
    const k = max(float(1.0).sub(dot(d, d).mul(inv)), 0.0).toVar();
    q.addAssign(L.w.mul(k).mul(k));
    gq.addAssign(d.mul(L.w.mul(k).mul(inv).mul(-4.0)));
  });
}

/**
 * Siatka chmur strefy. `U` — uniformy obrazu (pxPerLy, time, cloudLod, cloudGain), `texA` / `texB` — węzły bazowe
 * kafli szumu (wartość podmieniana po wczytaniu plików), `ZONE` / `CLOUD_FIELD` — stałe wzoru rozgrywki
 * (`src/game/sector/sectorZone.js`; podaje `zoneImage.js`).
 */
export function buildZoneClouds(sector, U, texA, texB, { ZONE, CLOUD_FIELD }) {
  const N = sector.clouds;
  const M = CLOUD_FIELD.lobesMax;
  // płaty: stała liczba na skupisko, brakujące = płat zerowy (r 1, w 0)
  const lobeVecs = [];
  for (const n of N) {
    for (let i = 0; i < M; i++) {
      const o = i * 4;
      if (o < n.lobes.length) lobeVecs.push(new THREE.Vector4(n.lobes[o], n.lobes[o + 1], n.lobes[o + 2], n.lobes[o + 3]));
      else lobeVecs.push(new THREE.Vector4(n.x, n.y, 1, 0));
    }
  }
  if (!lobeVecs.length) lobeVecs.push(new THREE.Vector4(0, 0, 1, 0));
  const lobes = uniformArray(lobeVecs, 'vec4').setName('strefaChmuryPlaty');

  // burze: (x, y, r, —) w osiach strefy — wartości co klatkę z `setStorm` (burze krążą); burze skupiska leżą w
  // `sector.storms` jedna za drugą (generator), skupisko niesie indeks pierwszej i liczbę
  const stormVecs = [];
  for (let i = 0; i < Math.max(1, sector.storms.length); i++) stormVecs.push(new THREE.Vector4(0, 0, 1, 0));
  const storms = uniformArray(stormVecs, 'vec4').setName('strefaChmuryBurze');
  const stormBase = new Map();
  sector.storms.forEach((st, i) => { if (!stormBase.has(st.cloud)) stormBase.set(st.cloud, i); });

  const count = N.length;
  const A = new Float32Array(Math.max(1, count) * 4);
  const B = new Float32Array(Math.max(1, count) * 4);
  const C = new Float32Array(Math.max(1, count) * 4);
  N.forEach((n, i) => {
    A.set([n.x, n.y, n.r, n.density], i * 4);
    // ziarno u32 w dwóch połówkach 16-bitowych (float32 nie trzyma 32 bitów), indeks pierwszego płata
    B.set([n.seed >>> 16, n.seed & 0xffff, i * M, stormBase.get(n.id) || 0], i * 4);
    // liczba burz skupiska (reszta pól wolna — barwa skupiska w kolejnym kroku)
    C.set([Math.min(STORMS_PER_CLOUD, n.storms.length), 0, 0, 0], i * 4);
  });
  const base = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(base.index);
  geo.setAttribute('position', base.getAttribute('position'));
  geo.setAttribute('cA', new THREE.InstancedBufferAttribute(A, 4));
  geo.setAttribute('cB', new THREE.InstancedBufferAttribute(B, 4));
  geo.setAttribute('cC', new THREE.InstancedBufferAttribute(C, 4));
  geo.instanceCount = count;

  const vW = varyingProperty('vec2', 'vChW');
  const vA = varyingProperty('vec4', 'vChA');
  const vB = varyingProperty('vec4', 'vChB');
  const vC = varyingProperty('vec4', 'vChC');

  const mat = new THREE.NodeMaterial();
  mat.name = 'Strefa:chmury';
  mat.transparent = true;
  mat.depthWrite = false;
  mat.depthTest = false;
  mat.forceSinglePass = true;
  // wyjście premultiplied: rgb = barwa · krycie (+ świecenie), alfa = krycie tła
  mat.blending = THREE.CustomBlending;
  mat.blendEquation = THREE.AddEquation;
  mat.blendSrc = THREE.OneFactor;
  mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  mat.blendSrcAlpha = THREE.OneFactor;
  mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  mat.premultipliedAlpha = false;

  mat.positionNode = Fn(() => {
    const a = attribute('cA', 'vec4');
    const q = positionGeometry.xy;
    vA.assign(a);
    vB.assign(attribute('cB', 'vec4'));
    vC.assign(attribute('cC', 'vec4'));
    const gx = a.x.add(q.x.mul(a.z));
    // y gry w dół: +Y kwadu idzie w −y gry (kwad zostaje przodem do kamery po odbiciu y sceny = −y gry)
    const gy = a.y.sub(q.y.mul(a.z));
    vW.assign(vec2(gx, gy));
    // y sceny = −y gry
    return vec3(gx, gy.negate(), 0.0);
  })();

  const F = CLOUD_FIELD;
  const k = ZONE.cloudNoiseScale;
  const S = CLOUD_SCALES;
  const HM = CLOUD_NOISE.meanH;
  const L = CLOUD_LOOK;
  // poziom mipmapy skali s: log2(texele kafla na piksel bufora) = cloudLod + log2(s); ujemny = kafel powiększany
  const lodRaw = (s) => U.cloudLod.add(Math.log2(s));
  const HW = CLOUD_HEIGHT_WEIGHTS;
  // próbka kafla w skali s z przesunięciem (dryf) → zmienna vec4
  const tile = (tex, pos, s, off) => {
    const uv = vec2(0.0).toVar();
    uv.assign(pos.mul(s).add(off));
    const o = vec4(0.0).toVar();
    sampleCloudTile(tex, uv, lodRaw(s), o);
    return o;
  };

  mat.fragmentNode = Fn(() => {
    const out = vec4(0.0).toVar();
    const w = vec2(0.0).toVar();
    w.assign(vW);
    const q = float(0.0).toVar();
    const gq = vec2(0.0).toVar();
    cloudFieldTsl(CLOUD_FIELD, lobes, int(vB.z.add(0.5)), w, q, gq);
    If(q.greaterThan(0.0), () => {
      // ── wzór rozgrywki (jak cloudDensityAt) ──
      const seed = uint(vB.x.add(0.5)).mul(uint(65536)).add(uint(vB.y.add(0.5))).toVar();
      const px = w.x.mul(k).add(17.3).toVar();
      const py = w.y.mul(k).sub(5.1).toVar();
      const nz = float(0.0).toVar();
      nz.assign(fbmGame(px, py, seed, 3));
      const s = float(0.0).toVar();
      s.assign(q.add(nz.sub(0.5).mul(F.noise).mul(min(q.mul(F.noiseRamp), 1.0))));

      // ── kłęby z kafli (wolny dryf, przesunięcie dziedziny) ──
      const t = U.time;
      // przesunięcie dziedziny liczone wprost (sinusy; faza z ziarna skupiska) — z kafla 8-bitowego dawało schodki
      // przesunięcia widoczne jako warstwice na kłębach
      const ph = vB.y.mul(0.0007).add(t.mul(0.004)).toVar();
      const wp = vec2(
        sin(w.y.mul(0.23).add(sin(w.x.mul(0.11).add(ph)).mul(1.7)).add(ph.mul(1.3))).add(sin(w.y.mul(0.61).sub(w.x.mul(0.37)).add(ph)).mul(0.45)),
        sin(w.x.mul(0.21).add(sin(w.y.mul(0.13).sub(ph)).mul(1.9)).add(ph.mul(0.7))).add(sin(w.x.mul(0.57).add(w.y.mul(0.41)).add(ph.mul(2.1))).mul(0.45))
      ).toVar();
      const wd = vec2(0.0).toVar();
      wd.assign(w.add(wp.mul(S.warpLy)));
      const a0 = tile(texA, wd, S.a0, vec2(t.mul(0.0006), t.mul(0.0004)));
      const a1 = tile(texA, wd, S.a1, vec2(0.37, 0.61).add(vec2(t.mul(-0.0022), t.mul(0.0015))));
      const a2 = tile(texA, wd, S.a2, vec2(0.83, 0.19).add(vec2(t.mul(0.006), t.mul(0.0045))));
      // detal najbliższego przybliżenia (z dala mipmapa uśrednia go do stałej)
      const a3 = tile(texA, wd, S.a3, vec2(0.21, 0.47).add(vec2(t.mul(-0.011), t.mul(0.008))));
      const a4 = tile(texA, wd, S.a4, vec2(0.59, 0.13).add(vec2(t.mul(0.02), t.mul(-0.015))));
      const er = tile(texB, wd, S.erode, vec2(t.mul(-0.009), t.mul(0.006))).r.toVar();
      // wysokość kłębów: duże + średnie + drobne
      const H = float(0.0).toVar();
      H.assign(a0.r.mul(HW[0]).add(a1.r.mul(HW[1])).add(a2.r.mul(HW[2])).add(a3.r.mul(HW[3])).add(a4.r.mul(HW[4])));
      // gradient reliefu po (x, y): kłęby wysokie w proporcji do rozmiaru (duże niosą światło, drobne tylko fakturę)
      const gH = vec2(0.0).toVar();
      gH.assign(a0.gb.sub(0.5).mul(L.relief[0]).add(a1.gb.sub(0.5).mul(L.relief[1])).add(a2.gb.sub(0.5).mul(L.relief[2]))
        .add(a3.gb.sub(0.5).mul(L.relief[3])).add(a4.gb.sub(0.5).mul(L.relief[4])));

      // ── pokrycie: pole rozgrywki przesunięte kłębami (brzeg faluje wokół progu rozgrywki) ──
      const ramp = min(q.mul(F.noiseRamp), 1.0).toVar();
      // welon: szeroka, miękka, ciemna otoczka z samych dużych kłębów (od progu działania chmur)
      const veil = smoothstep(L.veil[0], L.veil[1], s.add(a0.r.sub(HM).mul(L.veilPuff).mul(ramp))).toVar();
      // masa: kłęby wszystkich skal + drobne strzępy
      const sv = float(0.0).toVar();
      sv.assign(s.add(H.sub(HM).mul(L.puff).mul(ramp)).add(er.sub(0.5).mul(L.fray).mul(ramp)));
      const cov = smoothstep(L.cover[0], L.cover[1], sv).toVar();
      // grubość: 0 na brzegu masy → 1 w głębi skupiska (także nakładające się płaty)
      const thick = smoothstep(L.cover[0], L.deep, sv).toVar();

      // ── relief: normalna z gradientu pola płatów (zaokrąglony brzeg) i kłębów, światło kluczowe z lewej-góry ──
      const gZ = vec2(0.0).toVar();
      gZ.assign(gq.mul(float(1.0).sub(thick).mul(L.edgeRound)).add(gH.mul(thick.mul(0.5).add(0.5))));
      const nrm = vec3(0.0).toVar();
      nrm.assign(normalize(vec3(gZ.negate(), 1.0)));
      const key = clamp(dot(nrm, vec3(-0.5, -0.58, 0.64)).sub(0.2).div(0.8), 0.0, 1.0).toVar();
      // zagłębienia między kłębami ciemniejsze (miękko)
      const ao = smoothstep(0.42, 0.86, H).toVar();

      // ── burze skupiska: 1 w oku → 0 na brzegu burzy (jak wzór rozgrywki: pełna do 0,35 r) ──
      const stormK = float(0.0).toVar();
      const sBase = int(vB.w.add(0.5));
      const sCount = int(vC.x.add(0.5));
      Loop(STORMS_PER_CLOUD, ({ i }) => {
        const st = storms.element(sBase.add(min(i, max(sCount.sub(1), int(0)))));
        const dd = length(w.sub(st.xy)).div(st.z);
        const kk = float(1.0).sub(smoothstep(0.35, 1.0, dd)).mul(float(i.lessThan(sCount)));
        stormK.assign(max(stormK, kk));
      });

      // ── barwa masy (wartości EKRANU; na wyjściu odwrócenie ACES gry) ──
      // duże kłęby niosą plamy światła i cienia (skupisko nie jest jednolite)
      const big = smoothstep(0.55, 0.95, a0.r).mul(0.55).add(0.45);
      const lum = clamp(key.mul(ao.mul(0.55).add(0.45)).mul(big).mul(thick.mul(0.3).add(0.8)), 0.0, 1.0).toVar();
      const col = vec3(0.0).toVar();
      col.assign(mix(vec3(...L.shadow), vec3(...L.body), lum));
      col.assign(mix(col, vec3(...L.crest), smoothstep(0.62, 1.0, key).mul(ao).mul(big).mul(L.crestGain)));
      // chmura burzowa: ciemny fiolet z jasnymi grzbietami i pulsującą poświatą od środka
      const sCol = mix(vec3(...L.stormShadow), vec3(...L.stormBody), lum).toVar();
      sCol.assign(mix(sCol, vec3(...L.stormCrest), smoothstep(0.55, 1.0, key).mul(ao).mul(0.7)));
      const pulse = sin(t.mul(1.9).add(a1.r.mul(9.0))).mul(0.5).add(0.5);
      sCol.addAssign(vec3(...L.stormGlow).mul(pulse.mul(thick).mul(float(1.0).sub(ao.mul(0.6)))));
      col.assign(mix(col, sCol, stormK.mul(0.9)));
      // poświata własna w głębi (jaśniejszy środek skupiska)
      col.addAssign(vec3(...L.glow).mul(thick.mul(thick).mul(ao.mul(0.5).add(0.5))));
      // cienki brzeg masy przepuszcza światło
      col.addAssign(vec3(...L.rim).mul(cov.mul(float(1.0).sub(thick)).mul(key.mul(0.7).add(0.3))));
      // welon: ciemny granat, lekko jaśniejszy tam, gdzie kłąb jest wyższy
      const veilCol = vec3(...L.veilCol).mul(a0.r.mul(0.8).add(0.6));

      // ── iskry w gęstych częściach (komórki 0,3 ly; gasną z dala) ──
      const cs = 0.3;
      const g = w.div(cs).toVar();
      const ci = floor(g).toVar();
      const sx = int(ci.x);
      const sy = int(ci.y);
      const h0 = cellHash(sx, sy, uint(0x51f15e));
      const h1 = cellHash(sx, sy, uint(0x2c1b3d));
      const h2 = cellHash(sx, sy, uint(0x77a41b));
      const cellPx = U.pxPerLy.mul(cs);
      const dpx = length(g.sub(ci).sub(vec2(h1, h2).mul(0.7).add(0.15))).mul(cellPx);
      const tw = sin(t.mul(h2.mul(2.0).add(0.8)).add(h1.mul(40.0))).mul(0.35).add(0.65);
      const on = float(1.0).sub(smoothstep(0.1, 0.13, h0)).mul(smoothstep(12.0, 30.0, cellPx)).mul(smoothstep(0.5, 0.9, thick.mul(H.add(0.4))));
      const spark = exp(dpx.mul(dpx).mul(-0.9)).mul(on).mul(tw);

      // złożenie premultiplied: masa nad welonem
      const aB = cov.mul(thick.mul(L.alpha[1] - L.alpha[0]).add(L.alpha[0])).toVar();
      const aV = veil.mul(L.veilAlpha).mul(float(1.0).sub(aB)).toVar();
      const rgb = acesGryInv(col).mul(aB).add(acesGryInv(veilCol).mul(aV));
      out.assign(vec4(rgb.add(vec3(...L.spark).mul(spark.mul(L.sparkGain))), aB.add(aV)).mul(U.cloudGain));
    });
    return out;
  })();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'strefa:chmury';
  return { mesh, lobes, storms: stormVecs };
}
