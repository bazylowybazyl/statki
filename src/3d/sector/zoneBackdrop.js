// src/3d/sector/zoneBackdrop.js — TŁO STREFY MIĘDZYGWIEZDNEJ: warianty do wyboru (adres `?tlo=a | b | c | stare`).
//
// Słowa użytkownika (2026-11-30): „obecne ma za dużo gwiazd […] W galaktyce trzeba zrobić inne tło — w końcu widzimy
// układy słoneczne, trzeba to przerobić.” Na mapie gwiezdnej gwiazdy to UKŁADY, do których się lata — tło nie może
// być dywanem punktów. Warianty (wybór użytkownika czeka; po wyborze zostaje jeden):
//   a — RAMIĘ GALAKTYKI: poświata nierozdzielonych gwiazd (pasy ramienia w głębi, ledwie widoczne ziarno zamiast
//       punktów) pocięta ciemnymi pasmami pyłu na trzech głębokościach (paralaksa pasm niesie głębię i ruch);
//   b — GŁĘBOKA PUSTKA: prawie czerń z wielkimi plamami barwy, rzadkie dalekie galaktyki (wydłużone smużki, nie
//       punkty) i blade włókna pyłu na dwóch głębokościach;
//   c — ZACHOWAWCZY: dzisiejsze tło z gwiazdami przerzedzonymi o ~2/3, słabszymi i mniejszymi (`BACKDROP_C` — nastawy
//       dla `_buildBackground` w zoneImage.js);
//   stare — tło sprzed zmiany, graf bez zmian (porównanie).
// Wspólne dla a i b: PYŁ PRĘDKOŚCI — drobiny pod mapą widoczne tylko w ruchu kamery (smużki wzdłuż lotu; w bezruchu
// gasną, więc stojąca mapa jest czysta) i dither wartości ekranu (gładkie ciemne gradienty bez pasmowania w 8 bitach).
// Wszystko liczone w shaderze z kafli szumu chmur (B: gładkie szumy, C: welony i żyły — pliki już wgrywane) i haszy
// komórek: bez nowych plików i wypieków. Moduł renderu: bez window, DOM i stanu gry; rozmiary w px LOGICZNYCH
// (`U.pxPerLy` — jednostki ekranu na ly, `U.dpr` — px bufora na jednostkę; reguła `strefa-w-grze`, „Skala ekranu strefy”).
import {
  Fn, atan, clamp, cos, dot, exp, float, floor, int, length, max, mix, screenCoordinate, screenUV, sin, smoothstep,
  sqrt, uint, vec2, vec3, vec4
} from 'three/tsl';
import { acesGryInv } from '../skybake/skyGameColor.js';
import { SKY_STARS_TUNE, skyStarField } from '../skyStars.tsl.js';
import { cellHash } from './zoneTsl.js';

/** Warianty tła strefy (adres `?tlo=`). */
export const ZONE_BACKDROPS = Object.freeze(['a', 'b', 'c', 'stare']);
/** Wariant domyślny (bez parametru w adresie). */
export const ZONE_BACKDROP_DEFAULT = 'a';
/** Wariant z nazwy (nieznana → domyślny). */
export function zoneBackdropOf(name) {
  return ZONE_BACKDROPS.includes(name) ? name : ZONE_BACKDROP_DEFAULT;
}
/** Wariant z adresu strony (`location.search`). */
export function zoneBackdropFromSearch(search) {
  const m = /[?&]tlo=([a-z]+)(?:&|$)/.exec(String(search || ''));
  return zoneBackdropOf(m ? m[1] : '');
}

/**
 * Pył prędkości: warstwy drobin POD mapą. `k` — głębokość (skala warstwy s = z / (1 + k·z): 0,004 → ~0,57 ruchu mapy
 * w locie), komórka [jedn. warstwy], zajętość, promień [px logiczne], ekspozycja smugi [s], bramka prędkości
 * [px logiczne / s na ekranie: od `v0` do `v1` drobiny wchodzą], jasność.
 */
const DUST_LAYERS = Object.freeze([
  Object.freeze({ k: 0.0075, cell: 0.9, occ: 0.5, r0: 0.6, r1: 0.85, exposure: 0.22, v0: 1.5, v1: 9, gain: 0.085, salt: 301 }),
  Object.freeze({ k: 0.0022, cell: 0.62, occ: 0.42, r0: 0.65, r1: 0.95, exposure: 0.22, v0: 2.5, v1: 14, gain: 0.11, salt: 311 })
]);

/** Wariant a — ramię galaktyki. Barwy w wartościach EKRANU (shader odwraca ACES gry). */
export const BACKDROP_A = Object.freeze({
  // głębia poświaty: jak dawny wypiek (k 0,05 — ~0,1 ruchu mapy w locie; dolna granica skali [px / jedn.])
  deepK: 0.05, deepMin: 10,
  // pasy ramienia: okres w poprzek [jedn.], kąt osi [rad], środek (pas przez środek sektora), falowanie osi [jedn.]
  armPeriod: 150, armAngle: 0.42, armCenter: [80, 50], warpScale: 190, warpAmp: 46, warp2Scale: 67, warp2Amp: 15,
  // obłoki gwiazd: łagodna zmienność gęstości w dwóch skalach [jedn. na kafel], udział poza ramieniem
  veilScale: 64, veil2Scale: 17, field: 0.14,
  // poświata: podłoga nieba, jasność, barwa chłodna (rzadko) → prawie biała (gęsto) — nie brąz: ciemny pomarańcz
  // czyta się jak dym
  floor: [0.0032, 0.004, 0.0062], glow: 0.036, cool: [0.48, 0.64, 1.0], warm: [1.0, 0.92, 0.8],
  // cała mapa: poświata słabsza (czytelność), bliższe warstwy pyłu wchodzą dopiero z przybliżeniem (z dala — rysy)
  mapDim: 0.7, laneZoom: [14, 70],
  // ziarno nierozdzielonych gwiazd: „teksele” siatki na jedn. głębi i px bufora na jednostkę (komórka 1,6 teksela =
  // 2 px bufora na całej mapie, ~3,6 w locie — w każdym oknie), nastawy `skyStarField` (same drobne, bez halo)
  grainTex: 8,
  grain: Object.freeze({
    ...SKY_STARS_TUNE,
    grids: Object.freeze([
      Object.freeze({ cell: 1.6, prob: 0.85, fmin: 0.018, fmax: 0.1, gamma: 2.4, sigma: 0.5, halo: 0, haloPx: 1, near: 2, salt: 101 }),
      Object.freeze({ cell: 5.5, prob: 0.4, fmin: 0.05, fmax: 0.26, gamma: 2.6, sigma: 0.55, halo: 0, haloPx: 1, near: 2, salt: 211 })
    ]),
    densBg: 0.02, lumSky: 0.004, lumCore: 0.034, densMax: 1.0, tintMix: 0.6, gain: 1.0
  }),
  // pasma pyłu: wielkie w głębi + dwie warstwy bliższe (głębokość, jedn. na kafel w poprzek ramienia, odchylenie od osi
  // ramienia [rad], przesunięcie, grubość optyczna); `laneStretch` — wydłużenie wzdłuż ramienia (pasma, nie plamy)
  laneStretch: 2.6, laneFine: [3.7, 0.3],
  deepLane: Object.freeze({ scale: 52, ang: 0.1, off: [0.37, 0.11], tau: 2.2 }),
  lanes: Object.freeze([
    Object.freeze({ k: 0.013, scale: 19, ang: -0.16, off: [0.21, 0.63], tau: 1.7 }),
    Object.freeze({ k: 0.0045, scale: 8.5, ang: 0.22, off: [0.77, 0.29], tau: 1.1 })
  ]),
  vein: [0.3, 0.75], body: [0.52, 0.8], dustTint: [0.13, 0.1, 0.09]
});

/** Wariant b — głęboka pustka. */
export const BACKDROP_B = Object.freeze({
  deepK: 0.07, deepMin: 8,
  // plamy barwy: jedn. na kafel trzech pól, barwy (indygo, umbra, stal), podłoga i jasność plam
  washScale: [310, 150, 84], colA: [0.2, 0.26, 0.62], colB: [0.5, 0.3, 0.2], colC: [0.24, 0.42, 0.56],
  floor: [0.0022, 0.0026, 0.0042], wash: 0.032,
  // włókna pyłu (blade, szaroniebieskie): głębokość, jedn. na kafel, kąt, przesunięcie, jasność
  cirrus: Object.freeze([
    Object.freeze({ k: 0.016, scale: 31, ang: 0.37, off: [0.11, 0.57], gain: 0.02 }),
    Object.freeze({ k: 0.005, scale: 13, ang: -0.71, off: [0.69, 0.23], gain: 0.013 })
  ]),
  // cała mapa: włókna prawie zgaszone (z dala drobne plamy czytają się jak zabrudzenia) — wchodzą z przybliżeniem
  cirrusCol: [0.62, 0.72, 1.0], cirrusMap: 0.15, cirrusZoom: [14, 70],
  // dalekie galaktyki: komórka [jedn. głębi], zajętość, półoś wielka [px logiczne], jasność; przygaszenie na całej mapie
  gal: Object.freeze({ cell: 27, occ: 0.5, size0: 5, size1: 17, gain: 0.2, mapDim: 0.55 })
});

/**
 * Wariant c — zachowawczy: nastawy dawnego grafu tła (`_buildBackground` w zoneImage.js). Warstwy gwiazd paralaksy
 * przerzedzone o ~2/3 (zajętość), słabsze i mniejsze; gwiazdy nieba: dwie drobne siatki rzadsze i słabsze, jasne bez
 * halo i rzadkie, najjaśniejszych (siatka 4 — z poświatą jak układy) nie ma.
 */
export const BACKDROP_C = Object.freeze({
  layers: Object.freeze([
    Object.freeze({ k: 0.02, cell: 1.6, occ: 0.15, gain: 0.2, r: 0.6, salt: 11 }),
    Object.freeze({ k: 0.008, cell: 1.25, occ: 0.12, gain: 0.3, r: 0.66, salt: 23 }),
    Object.freeze({ k: 0.003, cell: 1.05, occ: 0.08, gain: 0.42, r: 0.72, salt: 37 })
  ]),
  stars: Object.freeze({
    ...SKY_STARS_TUNE,
    grids: Object.freeze([
      Object.freeze({ cell: 1.6, prob: 0.28, fmin: 0.05, fmax: 0.3, gamma: 2.6, sigma: 0.5, halo: 0, haloPx: 1, near: 2, salt: 101 }),
      Object.freeze({ cell: 4.5, prob: 0.2, fmin: 0.2, fmax: 1.0, gamma: 2.4, sigma: 0.55, halo: 0, haloPx: 1, near: 2, salt: 211 }),
      Object.freeze({ cell: 16, prob: 0.07, fmin: 0.6, fmax: 2.2, gamma: 2.2, sigma: 0.6, halo: 0, haloPx: 1, near: 3, salt: 307 })
    ]),
    gain: 0.8
  })
});

// zmienne o typie ze stałej (pułapka 40 reguły webgpu-tsl: `.toVar()` wyrażenia czytanego wiele razy)
const fv = (e) => { const v = float(0).toVar(); v.assign(e); return v; };
const v2 = (e) => { const v = vec2(0).toVar(); v.assign(e); return v; };
const v3 = (e) => { const v = vec3(0).toVar(); v.assign(e); return v; };
/** Obrót punktu o stały kąt (JS). */
const rot = (p, ang) => {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return vec2(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c)));
};
/** Skala warstwy głębi [px logiczne na jedn.]: model perspektywy s = z / (1 + k·z), z dolną granicą. */
const layerScale = (U, k, sMin = 0) => fv(sMin > 0 ? max(U.pxPerLy.div(U.pxPerLy.mul(k).add(1.0)), sMin) : U.pxPerLy.div(U.pxPerLy.mul(k).add(1.0)));

/**
 * Pył prędkości jednej warstwy → jasność (float). Drobina na komórkę (hasz), smuga ZA drobiną wzdłuż ruchu kamery,
 * bramka prędkości ekranowej warstwy — w bezruchu zero.
 */
function speedDust(U, pix, seed, L) {
  const s = layerScale(U, L.k);
  const g = v2(U.cam.add(pix.div(s)).div(L.cell));
  const ci = v2(floor(g));
  const sx = int(ci.x);
  const sy = int(ci.y);
  const salt = (Math.imul(seed, 29) + L.salt) >>> 0;
  const h0 = cellHash(sx, sy, uint(salt));
  const h1 = cellHash(sx, sy, uint((salt + 1) >>> 0));
  const h2 = cellHash(sx, sy, uint((salt + 2) >>> 0));
  const h3 = fv(cellHash(sx, sy, uint((salt + 3) >>> 0)));
  const cellPx = fv(s.mul(L.cell));
  const d = v2(g.sub(ci).sub(vec2(h1, h2).mul(0.6).add(0.2)).mul(cellPx));
  const seg = v2(U.camVel.mul(s).mul(L.exposure).mul(h3.mul(0.6).add(0.7)));
  const ss = fv(max(dot(seg, seg), 1e-4));
  const kk = clamp(dot(d, seg).div(ss), 0.0, 1.0);
  const dist = length(d.sub(seg.mul(kk)));
  const r = fv(h3.mul(L.r1 - L.r0).add(L.r0));
  const gate = smoothstep(L.v0, L.v1, length(U.camVel).mul(s));
  const on = float(1.0).sub(smoothstep(L.occ * 0.9, L.occ, h0)).mul(smoothstep(22.0, 48.0, cellPx));
  const q = dist.div(r);
  // smuga niesie tyle światła co punkt (dłuższa = słabsza na piksel)
  return exp(q.mul(q).negate()).mul(r.div(r.add(sqrt(ss).mul(0.5)))).mul(on).mul(gate).mul(h2.mul(0.6).add(0.4)).mul(L.gain);
}

/** Dither wartości ekranu: ±0,5 stopnia 8 bitów sRGB przeliczone na światło (nachylenie krzywej sRGB), hasz piksela bufora. */
function ditherDisplay(c, seed) {
  const sc = screenCoordinate.xy;
  const n = fv(cellHash(int(sc.x), int(sc.y), uint((Math.imul(seed, 13) + 977) >>> 0)));
  const n3 = vec3(n, n.mul(97.13).fract(), n.mul(389.7).fract()).sub(0.5);
  const slope = max(sqrt(max(c, vec3(0.0))).mul(2.2), vec3(1.0 / 12.92));
  return max(c.add(slope.mul(n3).mul(1.0 / 255.0)), vec3(0.0));
}

/** Dalekie galaktyki (wariant b) → światło (vec3, wartości ekranu). Jedna na komórkę głębi, rozmiar w px logicznych. */
function farGalaxies(U, pix, seed, sD, gD, G) {
  const g = v2(gD.div(G.cell));
  const ci = v2(floor(g));
  const sx = int(ci.x);
  const sy = int(ci.y);
  const salt = (Math.imul(seed, 41) + 5003) >>> 0;
  const h = [];
  for (let i = 0; i < 6; i++) h.push(fv(cellHash(sx, sy, uint((salt + i) >>> 0))));
  const d = v2(g.sub(ci).sub(vec2(h[1], h[2]).mul(0.56).add(0.22)).mul(sD.mul(G.cell)));
  const ang = h[3].mul(Math.PI);
  const ca = fv(cos(ang));
  const sa = fv(sin(ang));
  const size = fv(mix(float(G.size0), float(G.size1), h[4].mul(h[4])));
  const ratio = fv(mix(float(0.22), float(0.72), h[5]));
  const u = fv(d.x.mul(ca).add(d.y.mul(sa)).div(size));
  const v = fv(d.y.mul(ca).sub(d.x.mul(sa)).div(size.mul(ratio)));
  const rr = fv(sqrt(u.mul(u).add(v.mul(v))));
  const core = exp(rr.mul(rr).mul(-11.0));
  const disk = exp(rr.mul(-2.7));
  // ramiona spiralne tylko u galaktyk widzianych z góry (mało spłaszczonych); atan z zapasem (środek: rr = 0)
  const face = smoothstep(0.45, 0.68, ratio);
  const arms = cos(atan(v, u.add(1e-5)).mul(2.0).sub(sqrt(rr).mul(7.0)).add(h[0].mul(40.0))).mul(0.5).add(0.5);
  const edge = float(1.0).sub(smoothstep(1.5, 2.1, rr));
  const b = core.mul(0.2).add(disk.mul(float(0.5).add(arms.mul(face).mul(0.45)))).mul(edge);
  const on = float(1.0).sub(smoothstep(G.occ * 0.96, G.occ, h[0]));
  const tint = mix(vec3(1.0, 0.86, 0.7), vec3(0.76, 0.86, 1.0), h[2]);
  // cała mapa: słabsze (czytelność układów), lot i bliżej: pełne
  const zoomK = mix(float(G.mapDim), float(1.0), smoothstep(14.0, 70.0, U.pxPerLy));
  return tint.mul(b).mul(on).mul(h[4].mul(0.5).add(0.5)).mul(zoomK).mul(G.gain);
}

/**
 * Fragment tła wariantu `a` albo `b`. `U` — uniformy obrazu strefy, `seed` — ziarno sektora, `texB` / `texC` — węzły
 * bazowe kafli szumu chmur (próbki z pochodnych — wszystkie PRZED gałęziami ziarna gwiazd).
 */
export function buildZoneBackdropFragment(variant, U, seed, texB, texC) {
  return variant === 'b' ? backdropB(U, seed >>> 0, texB, texC) : backdropA(U, seed >>> 0, texB, texC);
}

function backdropA(U, seed, texB, texC) {
  const P = BACKDROP_A;
  return Fn(() => {
    // piksel [px logiczne] od środka ekranu, y w dół (jak gra)
    const pix = v2(screenUV.sub(0.5).mul(vec2(U.screenW, U.screenH)));
    const sD = layerScale(U, P.deepK, P.deepMin);
    const gD = v2(U.cam.add(pix.div(sD)));
    // RAMIĘ: pasy w poprzek osi, oś pofalowana dwoma gładkimi szumami
    const w1 = texB.sample(gD.div(P.warpScale).add(vec2(0.13, 0.71))).g;
    const w2 = texB.sample(rot(gD, 1.1).div(P.warp2Scale).add(vec2(0.57, 0.19))).b;
    const nx = -Math.sin(P.armAngle);
    const ny = Math.cos(P.armAngle);
    const across = gD.x.sub(P.armCenter[0]).mul(nx).add(gD.y.sub(P.armCenter[1]).mul(ny))
      .add(w1.sub(0.5).mul(P.warpAmp)).add(w2.sub(0.5).mul(P.warp2Amp));
    const arm = fv(cos(across.mul(2 * Math.PI / P.armPeriod)).mul(0.5).add(0.5));
    // GĘSTOŚĆ GWIAZD: gładka — ramię × łagodna zmienność w dwóch skalach (bez progów: kłęby czytały się jak dym)
    const veil = texB.sample(gD.div(P.veilScale).add(vec2(0.31, 0.07))).g;
    const veil2 = texC.sample(rot(gD, -0.47).div(P.veil2Scale).add(vec2(0.83, 0.41))).g;
    const dens = fv(clamp(arm.mul(arm).mul(veil.mul(0.55).add(0.45)).mul(veil2.mul(0.3).add(0.85)).add(veil.mul(P.field)), 0.0, 1.0));
    // PASMA PYŁU: szerokie masy (welon ponad progiem) z nitkami w środku, WYDŁUŻONE wzdłuż ramienia; wielkie w głębi,
    // dwie warstwy bliżej kamery
    const tau = float(0.0).toVar();
    const lane = (g, L, fine) => {
      const q = rot(g, -P.armAngle);
      const uv = v2(rot(vec2(q.x.div(L.scale * P.laneStretch), q.y.div(L.scale)), L.ang).add(vec2(L.off[0], L.off[1])));
      const t = texC.sample(uv);
      // warstwy bliższe: brzeg masy strzępiony drobniejszym welonem (ostry detal w locie i najbliżej, bez nowych kafli)
      const edge = fine ? t.g.add(texC.sample(uv.mul(P.laneFine[0]).add(vec2(0.19, 0.47))).g.sub(0.5).mul(P.laneFine[1])) : t.g;
      const body = smoothstep(P.body[0], P.body[1], edge);
      const fil = smoothstep(P.vein[0], P.vein[1], t.b);
      tau.addAssign(body.mul(fil.mul(0.5).add(0.75)).add(fil.mul(0.1)).mul(L.tau));
    };
    lane(gD, P.deepLane, false);
    const tauDeep = fv(tau);
    for (const L of P.lanes) {
      const s = layerScale(U, L.k);
      lane(v2(U.cam.add(pix.div(s))), L, true);
    }
    const zoomK = fv(smoothstep(P.laneZoom[0], P.laneZoom[1], U.pxPerLy));
    tau.assign(mix(tauDeep, tau, zoomK));
    // pył trzyma się ramion (między ramionami rzadszy)
    const T = fv(exp(tau.mul(arm.mul(0.75).add(0.25)).negate()));
    const glow = v3(mix(vec3(...P.cool), vec3(...P.warm), smoothstep(0.1, 0.75, dens)).mul(dens.mul(dens.mul(0.65).add(0.35))).mul(mix(float(P.mapDim), float(1.0), zoomK)).mul(P.glow));
    // ZIARNO nierozdzielonych gwiazd: siatki w „tekselach” głębi, gęstość z poświaty (w pustce prawie nic)
    const p = gD.mul(U.dpr.mul(P.grainTex));
    const pxT = float(P.grainTex).div(sD);
    const grain = skyStarField(p, pxT, glow, uint(11), P.grain);
    // pył zasłania poświatę (resztka ciepła — pasmo brunatne, nie czarna dziura) i gwiazdy za nim
    const lit = glow.mul(mix(vec3(...P.dustTint), vec3(1.0), T)).add(grain.mul(T.mul(T)));
    const dust = float(0.0).toVar();
    for (const L of DUST_LAYERS) dust.addAssign(speedDust(U, pix, seed, L));
    const c = vec3(...P.floor).add(lit).add(vec3(0.6, 0.66, 0.78).mul(dust).mul(U.layersGain));
    return vec4(acesGryInv(ditherDisplay(c, seed)), 1.0);
  })();
}

function backdropB(U, seed, texB, texC) {
  const P = BACKDROP_B;
  return Fn(() => {
    const pix = v2(screenUV.sub(0.5).mul(vec2(U.screenW, U.screenH)));
    const sD = layerScale(U, P.deepK, P.deepMin);
    const gD = v2(U.cam.add(pix.div(sD)));
    // PLAMY BARWY (prawie nieruchome): dwa pola barwy + pole jasności
    const a = texB.sample(gD.div(P.washScale[0]).add(vec2(0.21, 0.63))).g;
    const b = texB.sample(rot(gD, 0.9).div(P.washScale[1]).add(vec2(0.67, 0.09))).b;
    const w = texC.sample(rot(gD, -0.33).div(P.washScale[2]).add(vec2(0.45, 0.81))).g;
    const col = mix(mix(vec3(...P.colA), vec3(...P.colB), smoothstep(0.34, 0.7, a)), vec3(...P.colC), smoothstep(0.42, 0.78, b).mul(0.7));
    const lum = fv(smoothstep(0.22, 0.9, b.mul(0.45).add(w.mul(0.55))));
    const c = vec3(...P.floor).add(col.mul(lum.mul(lum)).mul(P.wash)).toVar();
    // WŁÓKNA PYŁU na dwóch głębokościach (paralaksa): welon ponad progiem, rozjaśniony nitkami
    const cirK = fv(mix(float(P.cirrusMap), float(1.0), smoothstep(P.cirrusZoom[0], P.cirrusZoom[1], U.pxPerLy)));
    for (const L of P.cirrus) {
      const s = layerScale(U, L.k);
      const g = v2(U.cam.add(pix.div(s)));
      const t = texC.sample(rot(g, L.ang).div(L.scale).add(vec2(L.off[0], L.off[1])));
      const m = texB.sample(rot(g, L.ang + 0.8).div(L.scale * 5.3).add(vec2(L.off[1], L.off[0]))).g;
      const k = smoothstep(0.5, 0.95, t.g).mul(t.r.mul(0.9).add(0.35)).mul(smoothstep(0.4, 0.72, m));
      c.addAssign(vec3(...P.cirrusCol).mul(k).mul(cirK).mul(L.gain));
    }
    c.addAssign(farGalaxies(U, pix, seed, sD, gD, P.gal));
    const dust = float(0.0).toVar();
    for (const L of DUST_LAYERS) dust.addAssign(speedDust(U, pix, seed, L));
    c.addAssign(vec3(0.6, 0.66, 0.78).mul(dust).mul(1.25).mul(U.layersGain));
    return vec4(acesGryInv(ditherDisplay(c, seed)), 1.0);
  })();
}
