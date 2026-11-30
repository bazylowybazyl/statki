// src/3d/sector/zoneGas.js — CHMURY STREFY JAKO GAZ (wygląd `?chmury=a | b | c`; ocena użytkownika 2026-11-29: chmury
// cieniowane jak relief „wyglądają jak pianka”, z daleka „jak zbita masa”).
//
// Obraz liczony z GĘSTOŚCI, nie z powierzchni: świecenie + pochłanianie składane nad tłem (rzadkie partie przejrzyste —
// gwiazdy tła prześwitują, gęste je gaszą), bez normalnych i światła z boku. Kształt = wzór rozgrywki (`cloudDensityAt`:
// pole płatów + szum na u32, jak w `zoneClouds.js`), a budowę gazu daje kafel faktury C (`zoneCloudNoise.js`: włókna,
// welony, żyły pyłu) próbkowany w pięciu skalach — od całego skupiska (budowa widoczna na mapie sektora: jaśniejsze
// jądra, rzadsze obrzeża, prześwity, pasma, ciemne żyły) po drobne włókna najbliższego przybliżenia. Dziedzina faktury
// jest obracana i przesuwana na skupisko (ziarno) — dwa skupiska nie mają tego samego wzoru. Dwie warstwy głębi z
// paralaksą przy ruchu kamery, wolny przepływ. Światło „od środka”: jądra (pole płatów ponad progiem) i burze w HDR.
// Zakres działania pokazuje sama gęstość gazu (rośnie z gęstością rozgrywki) i cienka linia progu, wyraźniejsza z daleka.
// Warianty to nastawy jednego grafu (`GAS_VARIANTS`); graf budowany RAZ dla wariantu z adresu strony.
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, attribute, clamp, cos, exp, float, int, length, max, min, mix, positionGeometry, sin, smoothstep, uint,
  uniformArray, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { fbmGame } from './zoneTsl.js';
import { acesGryInv } from '../skybake/skyGameColor.js';
import { cloudFieldTsl, STORMS_PER_CLOUD } from './zoneClouds.js';

/**
 * Skale kafla faktury [uv na ly] przy skali skupiska 1 (dzielone przez `CLOUD_SCALE`): budowa masy (zatoki i zagęszczenia ~1–2 ly) → kłęby
 * → pasma gazu → włókna → drobne włókna najbliższego przybliżenia.
 */
export const GAS_SCALES = Object.freeze([1 / 4.2, 1 / 1.5, 1 / 0.5, 1 / 0.17, 1 / 0.06]);
/** Przepływ (wolne falowanie dziedziny): częstość względem ly i amplituda [ly], barwa odmiany [uv na ly] — przy skali 1. */
export const GAS_FLOW = Object.freeze({ freq: 3, amp: 0.3, hue: 1 / 12 });
/** Warstwy głębi (od tylnej): skala dziedziny, paralaksa (część ruchu kamery; > 0 — za płaszczyzną mapy), przesunięcie, siła. */
export const GAS_LAYERS = Object.freeze([
  Object.freeze({ scale: 0.81, par: 0.1, off: [0.31, 0.67], gain: 0.6 }),
  Object.freeze({ scale: 1.0, par: -0.045, off: [0.0, 0.0], gain: 1.0 })
]);

/**
 * Warianty wyglądu. Barwy w wartościach EKRANU (shader odwraca ACES gry): obrzeże, masa, jasne partie, barwa odmiany
 * (mieszana szumem skali skupiska i ziarnem), jądro (HDR), linia progu. `soft` — próg miękki masy (pole rozgrywki),
 * `halo` — próg welonu wokół, `puff` — o ile faktura przesuwa próg (strzępienie brzegu), `arms` — to samo dużą skalą
 * (zatoki i ramiona obrysu), `altMix` — udział barwy odmiany, `patch` — kontrast budowy w
 * skali skupiska (0 — jednolicie, 1 — prześwity do zera), `gas` / `fil` / `haze` — udział masy, włókien i mgiełki w
 * gęstości, `filPow` — ostrość włókien, `filAt` — próg włókien w fakturze, `emis` — świecenie, `abs` — pochłanianie tła, `vein*` — żyły pyłu (próg,
 * przyciemnienie świecenia, pochłanianie), `core*` — jądra (próg pola, świecenie HDR), `line` — linia progu działania, `tex` / `texFil` — faktura jasności z drobnych
 * welonów i nitek, `nearDim` / `nearThin` — jasność i krycie z bliska względem mapy.
 */
export const GAS_VARIANTS = Object.freeze({
  // a — WELONY I WŁÓKNA: przejrzysta sieć jasnych nitek na rzadkiej mgiełce, najwięcej gwiazd tła
  a: Object.freeze({
    name: 'welony i wlokna',
    outer: [0.005, 0.022, 0.1], mid: [0.02, 0.1, 0.36], bright: [0.16, 0.5, 0.82], alt: [0.02, 0.18, 0.3], core: [0.72, 0.68, 1.0], lineCol: [0.2, 0.55, 0.8],
    soft: [0.2, 1.6], halo: [0.02, 0.6], puff: 1.15, arms: 1.0, altMix: 0.5, patch: 0.85, filAt: [0.2, 0.68],
    gas: 0.5, fil: 2.1, filPow: 1.6, haze: 0.07, emis: 1.05, abs: 0.85,
    vein: [0.42, 0.7], veinDark: 0.55, veinAbs: 0.5,
    coreAt: [0.8, 1.6], coreGlow: 0.9, line: 0.55, tex: 1.7, texFil: 0.9, nearDim: 0.7, nearThin: 0.8
  }),
  // b — GĘSTY GAZ Z ŻYŁAMI PYŁU: masywne obłoki zasłaniające tło, pocięte ciemnymi pasmami, ciepłe jądra
  b: Object.freeze({
    name: 'gesty gaz z zylami pylu',
    outer: [0.01, 0.024, 0.1], mid: [0.045, 0.13, 0.44], bright: [0.26, 0.44, 0.9], alt: [0.17, 0.08, 0.4], core: [1.0, 0.7, 0.55], lineCol: [0.3, 0.45, 0.85],
    soft: [0.2, 1.6], halo: [0.05, 0.55], puff: 1.0, arms: 1.1, altMix: 0.45, patch: 0.65, filAt: [0.12, 0.62],
    gas: 1.7, fil: 0.55, filPow: 1.3, haze: 0.1, emis: 1.0, abs: 2.4,
    vein: [0.34, 0.6], veinDark: 0.92, veinAbs: 2.6,
    coreAt: [0.8, 1.6], coreGlow: 0.8, line: 0.3, tex: 1.5, texFil: 0.45, nearDim: 0.6, nearThin: 0.85
  }),
  // c — ŚWIECĄCA MGŁA Z JĄDRAMI: miękka poświata rozchodząca się w nic, mało faktury, mocne jądra w HDR
  c: Object.freeze({
    name: 'swiecaca mgla z jadrami',
    outer: [0.006, 0.04, 0.1], mid: [0.035, 0.25, 0.42], bright: [0.36, 0.82, 0.88], alt: [0.1, 0.1, 0.46], core: [0.85, 0.95, 1.0], lineCol: [0.25, 0.7, 0.75],
    soft: [0.1, 1.7], halo: [0.0, 0.8], puff: 0.8, arms: 0.9, altMix: 0.55, patch: 0.45, filAt: [0.12, 0.62],
    gas: 0.85, fil: 0.32, filPow: 1.2, haze: 0.24, emis: 1.3, abs: 0.7,
    vein: [0.5, 0.78], veinDark: 0.35, veinAbs: 0.3,
    coreAt: [0.9, 1.75], coreGlow: 0.85, line: 0.45, tex: 1.2, texFil: 0.6, nearDim: 0.6, nearThin: 0.75
  })
});

/**
 * Siatka chmur-gazu. `U` — uniformy obrazu (pxPerLy, time, cloudLod, cloudGain, cam), `texB` / `texC` — węzły bazowe
 * kafli szumu, `ZONE` / `CLOUD_FIELD` / `CLOUD_SCALE` — stałe wzoru i skali rozgrywki (podaje `zoneImage.js`), `key` — wariant.
 */
export function buildZoneGas(sector, U, texB, texC, { ZONE, CLOUD_FIELD, CLOUD_SCALE = 1 }, key, opts = {}) {
  const V = GAS_VARIANTS[key] || GAS_VARIANTS.b;
  // `opts.clouds` — chmury tego stylu (style mieszane na jednej mapie: siatka na styl), `opts.storms` — wspólna
  // tablica położeń burz (pisana co klatkę raz dla wszystkich siatek)
  const N = opts.clouds || sector.clouds;
  const M = CLOUD_FIELD.lobesMax;
  const lobeVecs = [];
  for (const n of N) {
    for (let i = 0; i < M; i++) {
      const o = i * 4;
      if (o < n.lobes.length) lobeVecs.push(new THREE.Vector4(n.lobes[o], n.lobes[o + 1], n.lobes[o + 2], n.lobes[o + 3]));
      else lobeVecs.push(new THREE.Vector4(n.x, n.y, 1, 0));
    }
  }
  if (!lobeVecs.length) lobeVecs.push(new THREE.Vector4(0, 0, 1, 0));
  const lobes = uniformArray(lobeVecs, 'vec4').setName(`strefaChmuryPlaty_${key}`);
  let stormVecs = opts.storms;
  if (!stormVecs) {
    stormVecs = [];
    for (let i = 0; i < Math.max(1, sector.storms.length); i++) stormVecs.push(new THREE.Vector4(0, 0, 1, 0));
  }
  const storms = uniformArray(stormVecs, 'vec4').setName(`strefaChmuryBurze_${key}`);
  const stormBase = new Map();
  sector.storms.forEach((st, i) => { if (!stormBase.has(st.cloud)) stormBase.set(st.cloud, i); });

  const count = N.length;
  const A = new Float32Array(Math.max(1, count) * 4);
  const B = new Float32Array(Math.max(1, count) * 4);
  const C = new Float32Array(Math.max(1, count) * 4);
  const D = new Float32Array(Math.max(1, count) * 4);
  // odmiana skupiska z ziarna (obraz, nie rozgrywka): obrót i przesunięcie dziedziny faktury, barwa, siła
  const frac = (seed, k) => (((seed >>> 0) * (k * 2 + 1) * 2654435761) >>> 0) / 4294967296;
  N.forEach((n, i) => {
    A.set([n.x, n.y, n.r, n.density], i * 4);
    B.set([n.seed >>> 16, n.seed & 0xffff, i * M, stormBase.get(n.id) || 0], i * 4);
    C.set([Math.min(STORMS_PER_CLOUD, n.storms.length), frac(n.seed, 1) * Math.PI * 2, frac(n.seed, 2) * 40, frac(n.seed, 3) * 40], i * 4);
    // barwa wspólna dla regionu mapy (ziarno regionu) z małą odmianą chmury
    const hs = n.regionSeed === undefined ? n.seed : n.regionSeed;
    D.set([Math.min(1, Math.max(0, frac(hs, 4) + 0.16 * (frac(n.seed, 5) - 0.5))), frac(hs, 5), 0.85 + 0.3 * frac(n.seed, 6), 0], i * 4);
  });
  const base = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(base.index);
  geo.setAttribute('position', base.getAttribute('position'));
  geo.setAttribute('cA', new THREE.InstancedBufferAttribute(A, 4));
  geo.setAttribute('cB', new THREE.InstancedBufferAttribute(B, 4));
  geo.setAttribute('cC', new THREE.InstancedBufferAttribute(C, 4));
  geo.setAttribute('cD', new THREE.InstancedBufferAttribute(D, 4));
  geo.instanceCount = count;

  const vW = varyingProperty('vec2', 'vGzW');
  const vA = varyingProperty('vec4', 'vGzA');
  const vB = varyingProperty('vec4', 'vGzB');
  const vC = varyingProperty('vec4', 'vGzC');
  const vD = varyingProperty('vec4', 'vGzD');

  const mat = new THREE.NodeMaterial();
  mat.name = `Strefa:chmury:gaz-${key}`;
  mat.transparent = true;
  mat.depthWrite = false;
  mat.depthTest = false;
  mat.forceSinglePass = true;
  // wyjście premultiplied: rgb = świecenie (HDR), alfa = pochłanianie tła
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
    vD.assign(attribute('cD', 'vec4'));
    const gx = a.x.add(q.x.mul(a.z));
    // y gry w dół: +Y kwadu idzie w −y gry (kwad przodem do kamery po odbiciu y sceny = −y gry)
    const gy = a.y.sub(q.y.mul(a.z));
    vW.assign(vec2(gx, gy));
    return vec3(gx, gy.negate(), 0.0);
  })();

  const F = CLOUD_FIELD;
  const kN = ZONE.cloudNoiseScale;
  // zmienne o typie ze stałej (pułapka 40: `.toVar()` wyrażenia czytanego wiele razy buduje graf wykładniczo)
  const f1 = (e) => { const v = float(0.0).toVar(); v.assign(e); return v; };
  const v2 = (e) => { const v = vec2(0.0).toVar(); v.assign(e); return v; };
  const v3 = (e) => { const v = vec3(0.0).toVar(); v.assign(e); return v; };
  const lodOf = (s) => max(U.cloudLod.add(Math.log2(s)), 0.0);

  mat.fragmentNode = Fn(() => {
    const out = vec4(0.0).toVar();
    const w = v2(vW);
    const q = float(0.0).toVar();
    const gq = vec2(0.0).toVar();
    cloudFieldTsl(CLOUD_FIELD, lobes, int(vB.z.add(0.5)), w, q, gq);
    If(q.greaterThan(0.0), () => {
      // ── wzór rozgrywki (jak cloudDensityAt) ──
      const seed = uint(vB.x.add(0.5)).mul(uint(65536)).add(uint(vB.y.add(0.5))).toVar();
      const px = f1(w.x.mul(kN).add(17.3));
      const py = f1(w.y.mul(kN).sub(5.1));
      const nz = f1(fbmGame(px, py, seed, 3));
      const ramp = f1(min(q.mul(F.noiseRamp), 1.0));
      const s = f1(q.add(nz.sub(0.5).mul(F.noise).mul(ramp)));

      // ── dziedzina faktury skupiska: obrót i przesunięcie z ziarna, wolny przepływ ──
      const t = U.time;
      const cs = f1(cos(vC.y));
      const sn = f1(sin(vC.y));
      const rel = v2(w.sub(vA.xy));
      const p = v2(vec2(rel.x.mul(cs).sub(rel.y.mul(sn)), rel.x.mul(sn).add(rel.y.mul(cs))).add(vC.zw));
      const camR = v2(vec2(U.cam.x.mul(cs).sub(U.cam.y.mul(sn)), U.cam.x.mul(sn).add(U.cam.y.mul(cs))));
      const ph = f1(vB.y.mul(0.0007).add(t.mul(0.004)));
      const pf = v2(p.mul(GAS_FLOW.freq / CLOUD_SCALE));
      const flow = v2(vec2(
        sin(pf.y.mul(0.23).add(sin(pf.x.mul(0.11).add(ph)).mul(1.7)).add(ph.mul(1.3))).add(sin(pf.y.mul(0.61).sub(pf.x.mul(0.37)).add(ph)).mul(0.45)),
        sin(pf.x.mul(0.21).add(sin(pf.y.mul(0.13).sub(ph)).mul(1.9)).add(ph.mul(0.7))).add(sin(pf.x.mul(0.57).add(pf.y.mul(0.41)).add(ph.mul(2.1))).mul(0.45))
      ));
      const pw = v2(p.add(flow.mul(GAS_FLOW.amp * CLOUD_SCALE)));
      // odmiana barwy: szum skali skupiska + ziarno
      const hue = f1(texB.sample(pw.mul(GAS_FLOW.hue / CLOUD_SCALE).add(vec2(0.17, 0.53))).level(lodOf(GAS_FLOW.hue / CLOUD_SCALE)).g);
      const altK = f1(smoothstep(0.3, 0.7, hue.mul(0.45).add(vD.x.mul(0.8))));

      // ── burze skupiska ──
      const stormK = float(0.0).toVar();
      const sBase = int(vB.w.add(0.5));
      const sCount = int(vC.x.add(0.5));
      Loop(STORMS_PER_CLOUD, ({ i }) => {
        const st = storms.element(sBase.add(min(i, max(sCount.sub(1), int(0)))));
        const dd = length(w.sub(st.xy)).div(st.z);
        const sk = float(1.0).sub(smoothstep(0.1, 1.0, dd));
        stormK.assign(max(stormK, sk.mul(sk).mul(float(i.lessThan(sCount)))));
      });

      const rgb = vec3(0.0).toVar();
      const alpha = float(0.0).toVar();
      const coreF = f1(smoothstep(V.coreAt[0], V.coreAt[1], s));
      const cOuter = vec3(V.outer[0], V.outer[1], V.outer[2]);
      const cMid = vec3(V.mid[0], V.mid[1], V.mid[2]);
      const cBright = vec3(V.bright[0], V.bright[1], V.bright[2]);
      const cAlt = vec3(V.alt[0], V.alt[1], V.alt[2]);
      const SC = GAS_SCALES.map((v) => v / CLOUD_SCALE);
      // wygładzenie progu pola o ślad piksela (mapa: kłąb ma kilka px — bez tego brzegi migoczą przy przesuwie)
      const aa = f1(length(gq).div(U.pxPerLy).mul(0.9));
      // przybliżenie: 0 — mapa, 1 — lot i bliżej (px logiczne na ly); z bliska gaz rzadszy i ciemniejszy (gwiazdy tła zostają)
      const kz = f1(smoothstep(50.0, 380.0, U.pxPerLy));
      const nearDim = f1(mix(float(1.0), float(V.nearDim), kz));
      const nearThin = f1(mix(float(1.0), float(V.nearThin), kz));
      GAS_LAYERS.forEach((L, li) => {
        const pl = v2(pw.sub(camR.mul(L.par)).mul(L.scale).add(vec2(L.off[0] * 40, L.off[1] * 40)));
        const smp = (k, dx, dy) => v3(texC.sample(pl.mul(SC[k]).add(vec2(t.mul(dx), t.mul(dy)))).level(lodOf(SC[k] * L.scale)).rgb);
        const c0 = smp(0, 0.0005, 0.0003);
        const c1 = smp(1, -0.0016, 0.0011);
        const c2 = smp(2, 0.004, 0.003);
        const c3 = smp(3, -0.009, 0.006);
        // najdrobniejsza skala tylko w przedniej warstwie (z dala mipmapa i tak ją uśrednia)
        const c4 = li === GAS_LAYERS.length - 1 ? smp(4, 0.02, -0.014) : null;
        // welon (miękka gęstość), włókna, żyły pyłu — złożenie skal
        // (wagi skal przechodzą z przybliżeniem od dużych do drobnych — z bliska gaz ma fakturę, nie jednolitą barwę)
        const cf = c4 || c3;
        const veil = f1(mix(
          c0.g.mul(0.42).add(c1.g.mul(0.3)).add(c2.g.mul(0.18)).add(c3.g.mul(0.1)),
          c0.g.mul(0.24).add(c1.g.mul(0.22)).add(c2.g.mul(0.22)).add(c3.g.mul(0.2)).add(cf.g.mul(0.12)), kz));
        const fil = f1(mix(
          c0.r.mul(0.36).add(c1.r.mul(0.3)).add(c2.r.mul(0.2)).add(c3.r.mul(0.14)),
          c0.r.mul(0.2).add(c1.r.mul(0.2)).add(c2.r.mul(0.24)).add(c3.r.mul(0.22)).add(cf.r.mul(0.14)), kz));
        // faktura jasności niezależna od nasycenia gęstości: drobne welony (±) i jasne nitki
        const dm = f1(c2.g.mul(0.4).add(c3.g.mul(0.35)).add(cf.g.mul(0.25)).sub(0.5));
        const fd = f1(smoothstep(0.3, 0.8, c2.r.mul(0.4).add(c3.r.mul(0.35)).add(cf.r.mul(0.25))));
        const texK = f1(clamp(dm.mul(V.tex).add(fd.mul(V.texFil)).mul(kz.mul(0.65).add(0.35)).add(1.0), 0.25, 1.7));
        const dust = f1(c0.b.mul(0.5).add(c1.b.mul(0.32)).add(c2.b.mul(0.18)));
        // masa: próg pola rozgrywki strzępiony fakturą; welon wokół — szerszy i słabszy
        // (duża skala c0 wycina zatoki i wypuszcza ramiona — obrys przestaje być zwartą plamą)
        const body = f1(smoothstep(float(V.soft[0]).sub(aa), float(V.soft[1]).add(aa), s.add(veil.sub(0.5).mul(V.puff).add(c0.g.sub(0.5).mul(V.arms)).mul(ramp))));
        const halo = f1(smoothstep(float(V.halo[0]).sub(aa), float(V.halo[1]).add(aa), s.add(c0.g.sub(0.5).mul(V.puff * 0.8).mul(ramp))));
        // budowa w skali skupiska: prześwity i zagęszczenia (c0, c1), nie jednolita plama
        const big = f1(smoothstep(0.28, 0.72, c0.g.mul(0.62).add(c1.g.mul(0.38))));
        // prześwity głębsze na obrzeżach niż w jądrach
        const outsk = float(1.0).sub(smoothstep(0.55, 1.35, s));
        const patch = f1(mix(float(1.0), big.mul(1.8), clamp(outsk.mul(1.0 - V.patch).mul(0.7).add(V.patch), 0.0, 1.0)));
        const filK = f1(smoothstep(V.filAt[0], V.filAt[1], fil));
        const filS = f1(V.filPow > 1.4 ? filK.mul(filK) : filK);
        const dens = f1(body.mul(patch).mul(veil.mul(1.1).add(0.45)).mul(V.gas)
          .add(halo.mul(filS).mul(patch.mul(0.85).add(0.15)).mul(body.mul(0.75).add(0.25)).mul(V.fil))
          .add(halo.mul(V.haze)));
        const veins = f1(smoothstep(V.vein[0], V.vein[1], dust).mul(body));
        // barwa w wartościach EKRANU: jasność nasyca się z gęstością (bez przepaleń), ton idzie od obrzeża do jasnych partii
        const tone = f1(clamp(dens.mul(0.42).add(coreF.mul(0.3)), 0.0, 1.0));
        const base3 = v3(mix(cOuter, cMid, smoothstep(0.0, 0.5, tone)));
        base3.assign(mix(base3, cBright, smoothstep(0.5, 1.0, tone)));
        base3.assign(mix(base3, cAlt.mul(tone.mul(1.4).add(0.6)), altK.mul(V.altMix)));
        // burza: gaz przechodzi w fiolet, włókna pulsują
        const pulse = sin(t.mul(1.9).add(c1.g.mul(9.0))).mul(0.5).add(0.5);
        const stormT = f1(stormK.mul(veil.mul(0.9).add(0.25)));
        base3.assign(mix(base3, vec3(0.3, 0.08, 0.58).mul(tone.mul(1.2).add(0.5)), clamp(stormT.mul(1.1), 0.0, 0.85)));
        const lit = f1(float(1.0).sub(exp(dens.mul(V.emis).negate())).mul(float(1.0).sub(veins.mul(V.veinDark))).mul(texK).mul(nearDim));
        const em = v3(acesGryInv(base3.mul(lit)));
        // jądra: światło od środka (HDR ponad biel ekranu), mocniejsze na włóknach; burza dokłada puls
        const glow = f1(coreF.mul(coreF).mul(filK.mul(0.75).add(0.25)).mul(big.mul(0.7).add(0.3)).mul(V.coreGlow));
        em.addAssign(vec3(V.core[0], V.core[1], V.core[2]).mul(glow.mul(0.6)));
        em.addAssign(vec3(0.7, 0.3, 1.0).mul(stormT.mul(filK).mul(pulse).mul(body).mul(0.8)));
        const aL = f1(float(1.0).sub(exp(dens.mul(V.abs).add(veins.mul(V.veinAbs)).negate())).mul(L.gain).mul(nearThin));
        // złożenie warstw od tylnej: nowa nad dotychczasowymi
        rgb.assign(em.mul(L.gain).add(rgb.mul(float(1.0).sub(aL))));
        alpha.assign(aL.add(alpha.mul(float(1.0).sub(aL))));
      });

      // ── linia progu działania (gęstość rozgrywki ~0,1): tylko na mapie sektora (kłąb ma tam kilka px i obrys pomaga
      // odczytać ławicę); od ~60 jednostek / ly gaśnie — z bliska zakres pokazuje sama gęstość gazu, obrys robił naklejkę ──
      const sLine = F.edge0 + (F.edge1 - F.edge0) * 0.3;
      const dpx = s.sub(sLine).abs().div(max(length(gq), 0.05)).mul(U.pxPerLy);
      const line = float(1.0).sub(smoothstep(0.3, 1.2, dpx)).mul(mix(float(1.0), float(0.0), smoothstep(14.0, 60.0, U.pxPerLy))).mul(V.line);
      rgb.addAssign(vec3(V.lineCol[0], V.lineCol[1], V.lineCol[2]).mul(line.mul(0.1)));

      out.assign(vec4(rgb.mul(vD.z), alpha).mul(U.cloudGain));
    });
    return out;
  })();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = `strefa:chmury:gaz-${key}`;
  return { mesh, lobes, storms: stormVecs };
}
