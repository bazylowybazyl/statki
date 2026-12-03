// HUTA — KOMPLEKS: WYSOKOŚCI POD KAMERĘ GRY (runda 3 — podgląd wariantów; runda 4 — konwencja gry jako stan domyślny).
//
// Kamera gry (Core3D, gałąź płaska `syncCamera`) patrzy PIONOWO z góry: perspektywa FOV 35° (pion), wysokość nad
// płaszczyzną gry Hc = (H / 2) / tg(17,5°) / zoom = 1,5858 · H / zoom (H — wysokość okna w px CSS), bliska płaszczyzna
// 100 j. (wszystko wyżej niż Hc − 100 pod osią kamery jest ucinane), zoom 0,035 (Atlas; najdalszy) … 3,2 (najbliższy).
// DECYZJA UŻYTKOWNIKA (2026-11-21, „Jak w grze”): cały zakład rysuje się w konwencji budowli gry (`k7HeightToZ`: K-7,
// budowle portowe, baza piratów, stocznia) — nad płaszczyzną gry wysokość × 0,42, pod nią 1:1. Kocioł wystaje 319 j.,
// wylot komina 398 j.; przy oknach ≥ 1 080 px nic nie wchodzi w kamerę ani w bliską płaszczyznę w całym zakresie zoomu
// (test `kompleks/wysokości`). WARIANTY (`?wysokosc=`): bez parametru albo `gra` — konwencja gry; `1` — porównanie
// „wszystko 1:1” (kocioł 760 j.; przy zoomie > 2,66 / 1 440 px kamera wchodzi w kocioł — tylko do oglądania różnicy).
// JAK (symulacje bez zmian — liczą 1:1 w swoich jednostkach; zmienia się wyłącznie obraz nad płaszczyzną gry):
//   • bryły zestawu portowego (stanowisko rudy, pirs, odkurzacz, szew z estakadą i okapem, komin, magazyn) — wprost
//     w konwencji gry (rejestrator zestawu; `trueHeights` tylko w porównaniu), lampy budowli na tych samych wysokościach;
//   • taśma i ziarna rudy — konwencja gry elementu (`beltTrueHeight: false`);
//   • moduły elementów 1:1 (komora z kulą i gazem, hala, linia, dzielenie, ruchome części magazynu — grupa `chamberHost`)
//     — HAK wierzchołków: w każdym materiale węzłowym budowanym po instalacji (jak hak rulonu Core3D,
//     `setupHardwareClipping`) wierzchołek przesuwa się wzdłuż osi świata +z o (s − 1) · max(z, 0), s — mnożnik obiektu
//     (`userData.hutaZ` obiektu albo przodka; brak = 1 — gałąź jednolita, wierzchołek bez zmian). Pozycja świata z
//     przestrzeni widoku (macierz projekcji odwrotna, `cameraWorldMatrix`), więc bez wielkich liczb świata we float32.
//     Cieniowanie liczy się na pozycjach sprzed haka (1:1) — światła i lampy elementów zgadzają się z bryłą; gaz komory
//     dostaje kamerę w układzie 1:1 (`unmapZ`; odwzorowanie nad płaszczyzną jest afiniczne, więc promień marszu zgadza
//     się z bryłą). Siatki pod hakiem nie są odcinane (kula widzenia z geometrii 1:1 nie obejmuje obrazu);
//   • pokład wytopu (zestaw portowy, × 0,42 względem kołnierza) — bez haka, na kołnierzu narysowanym (`deckDrop`);
//   • kłęby smugi — mnożnik wysokości w shaderze (`SmugaObraz` above / dustAbove; kłąb zostaje okrągły).
// Elementy (ZASADA G): bez zmian.
import * as THREE from 'three/webgpu';
import { Fn, If, abs, cameraProjectionMatrix, cameraProjectionMatrixInverse, cameraViewMatrix, cameraWorldMatrix, max, uniform, vec4 } from 'three/tsl';
import { K7_ABOVE_SCALE } from '../../../../src/3d/haloRing/haloPortK7Layout.js';
import { KOMORA } from '../wytop/geometria.js';
import { MAGAZYN, PRZESYP, KOMPLEKS } from './uklad.js';
import { KOMIN } from './komin.js';

/** Kamera gry z góry (Core3D: FLAT_PERSP_FOV / NEAR; index.html: camera.maxZoom 3,2; shipRanges: Atlas 0,035). */
export const GAME_CAM = Object.freeze({ fov: 35, near: 100, zoomMax: 3.2, zoomDefault: 1, zoomMid: Math.sqrt(3.2 * 0.035), zoomMinAtlas: 0.035 });
/** Wysokość kamery gry nad płaszczyzną [j.] przy oknie `viewH` px CSS i zoomie. */
export const gameCamHeight = (viewH, zoom) => (viewH * 0.5) / Math.tan(GAME_CAM.fov * 0.5 * Math.PI / 180) / zoom;
/** Zoom, przy którym kamera schodzi do wysokości `h` (np. wierzch bryły + bliska płaszczyzna). */
export const zoomForCamHeight = (viewH, h) => (viewH * 0.5) / Math.tan(GAME_CAM.fov * 0.5 * Math.PI / 180) / h;

/** Warianty: `gra` (domyślny — konwencja gry × 0,42 nad płaszczyzną), `1` (porównanie — wszystko 1:1). */
export const HEIGHT_VARIANTS = Object.freeze(['gra', '1']);
export function parseHeightVariant(q) {
  const v = q == null ? 'gra' : String(q).toLowerCase();
  if (v === 'a' || v === '1' || v === '1:1') return '1';
  return 'gra';
}
/**
 * Mnożnik rysunku nad płaszczyzną dla grupy zbudowanej w konwencji `built` (`true` — moduły elementów 1:1, `k7` — bryły
 * zestawu i obraz rudy × 0,42), żeby wyszła wysokość wariantu: `gra` — × 0,42, `1` — 1:1.
 */
export function heightFactor(variant, built) {
  if (variant === '1') return built === 'k7' ? 1 / K7_ABOVE_SCALE : 1;
  return built === 'k7' ? 1 : K7_ABOVE_SCALE;
}
/** Odwzorowanie wysokości sceny z (nad płaszczyzną gry) przy mnożniku s: nad płaszczyzną × s, pod nią bez zmian. */
export const mapZ = (z, s) => (z > 0 ? z * s : z);
/** Odwrotność `mapZ` (np. kamera w układzie bryły rysowanej z mnożnikiem s). */
export const unmapZ = (z, s) => (z > 0 ? z / s : z);

/**
 * SPIS WYSOKOŚCI kompleksu nad płaszczyzną gry [j.]: najwyższe punkty brył w wysokości prawdziwej (1:1, `trueZ` — projekt
 * i symulacja) i rysowanej w wariancie (`drawn`), zasięg w planie (środek x, z, promień poziomy) — z liczb układu.
 */
export function heightSpis(variant = 'gra') {
  const LIFT = KOMPLEKS.LIFT;
  const chamberZ = (yk) => yk - KOMORA.deckY + LIFT;
  const tz = (y) => y - 116;
  const items = [
    { id: 'kociol', name: 'kocioł — kołnierz i walec komory', z: chamberZ(KOMORA.deckY), x: KOMPLEKS.XC, zc: KOMPLEKS.ZC, r: 650 },
    { id: 'komin', name: 'komin — wylot', z: tz(KOMIN.stack.top + 4), x: KOMIN.stack.x, zc: KOMIN.stack.z, r: KOMIN.stack.rBase },
    { id: 'okap', name: 'okap przesypu — dach', z: tz(PRZESYP.hood.roof + 9), x: (PRZESYP.hood.x0 + PRZESYP.hood.x1) / 2, zc: (PRZESYP.hood.z0 + PRZESYP.hood.z1) / 2, r: 150 },
    { id: 'tasma', name: 'taśma rudy — koniec (wlot zatoki)', z: tz(KOMPLEKS.tail.y), x: KOMPLEKS.tail.x, zc: KOMPLEKS.tail.z, r: 60 },
    { id: 'suwnice', name: 'suwnice magazynu — wierzch wózka', z: tz(MAGAZYN.floorY + MAGAZYN.suwnica.trolleyTop), x: (MAGAZYN.K.x0 + MAGAZYN.K.x1) / 2, zc: (MAGAZYN.K.rails[0] + MAGAZYN.K.rails[1]) / 2, r: 1900 },
    { id: 'ssawa', name: 'stanowisko rudy — wysięgnik suwnicy ssawy', z: tz(446), x: 480, zc: 12200, r: 400 },
    { id: 'dmuchawa', name: 'stanowisko rudy — komin dmuchawy', z: tz(416), x: 584, zc: 10900, r: 20 },
    { id: 'poklad', name: 'pokład hali (pod płaszczyzną)', z: -940, x: KOMPLEKS.XC, zc: KOMPLEKS.ZC, r: 3000 }
  ];
  const s = variant === '1' ? 1 : K7_ABOVE_SCALE;
  return items.map((it) => ({ ...it, trueZ: it.z, drawn: mapZ(it.z, s) }));
}

/**
 * PRZEŚWIT KAMERY GRY nad najwyższą bryłą spisu przy oknie `viewH` px i zoomie: wysokość kamery `Hc`, bliska płaszczyzna
 * `nearZ` = Hc − 100, najwyższa bryła (`top`, `topZ` — rysunek) i `gap` = nearZ − topZ (> 0 — nic nie wchodzi w bliską
 * płaszczyznę nawet z kamerą dokładnie nad bryłą); `cut` — id brył ponad bliską płaszczyzną.
 */
export function camClearance(viewH, zoom, variant = 'gra') {
  const Hc = gameCamHeight(viewH, zoom);
  const nearZ = Hc - GAME_CAM.near;
  let top = null;
  const cut = [];
  for (const it of heightSpis(variant)) {
    if (!top || it.drawn > top.drawn) top = it;
    if (it.drawn > nearZ) cut.push(it.id);
  }
  return { Hc, nearZ, top: top.id, topZ: top.drawn, gap: nearZ - top.drawn, cut };
}
/** Największy zoom, przy którym bryła o wysokości rysunku `z` nie wchodzi jeszcze w bliską płaszczyznę. */
export const zoomLimitFor = (viewH, z) => zoomForCamHeight(viewH, z + GAME_CAM.near);

/**
 * Rzut punktu (dx, dz od osi kamery w planie [j.], wysokość z) kamerą gry: przesunięcie na ekranie [px] i powiększenie
 * m = Hc / (Hc − z); `behind` — punkt nad kamerą (poza kadrem), `clipped` — nad bliską płaszczyzną (ucięty).
 */
export function projectGame(viewH, zoom, d, z) {
  const Hc = gameCamHeight(viewH, zoom);
  const depth = Hc - z;
  const m = depth > 1e-6 ? Hc / depth : Infinity;
  return { Hc, m, px: d * m * zoom, behind: depth <= 0, clipped: depth < GAME_CAM.near };
}

// ---------------------------------------------------------------------------
// HAK WYSOKOŚCI (wierzchołki modułów elementów; montaż kompleksu instaluje go przed budową swoich materiałów)
let _installed = false;
/** Mnożnik obiektu: `userData.hutaZ` obiektu albo najbliższego przodka (brak — 1). */
export function hutaZOf(object) {
  for (let o = object; o; o = o.parent) {
    const v = o.userData?.hutaZ;
    if (v !== undefined) return v;
  }
  return 1;
}
const uHutaZ = uniform(1).setName('uHutaZ').onObjectUpdate(({ object }) => hutaZOf(object));

/** Pozycja obcinania → przesunięcie wzdłuż osi świata +z o (s − 1) · max(z, 0); s = 1 — bez zmian (gałąź jednolita). */
function squeezeClip(clipNode) {
  return Fn(() => {
    const c = vec4(clipNode).toVar('hutaClip');
    // (wierzchołek, który w 1:1 leży ZA płaszczyzną kamery — w ≤ 0 — też trzeba ścisnąć: przy zoomie 3,2 i oknie 1 440 px
    // kamera stoi 714 j. nad płaszczyzną gry, a wierzch kotła w 1:1 ma 760 j.; odwzorowanie odwrotne jest dokładne dla
    // każdego w ≠ 0. Z warunkiem w > 0 korona kotła znikała z kadru przy największym zbliżeniu)
    If(uHutaZ.notEqual(1.0).and(abs(c.w).greaterThan(1e-6)), () => {
      const v = vec4(cameraProjectionMatrixInverse.mul(c)).toVar('hutaView');
      const p = v.xyz.div(v.w).toVar('hutaViewP');
      const wz = cameraWorldMatrix.mul(vec4(p, 1.0)).z.toVar('hutaWz');
      const dz = max(wz, 0.0).mul(uHutaZ.sub(1.0)).toVar('hutaDz');
      const ez = cameraViewMatrix.mul(vec4(0.0, 0.0, 1.0, 0.0)).xyz.toVar('hutaEz');
      c.assign(cameraProjectionMatrix.mul(vec4(p.add(ez.mul(dz)), 1.0)));
    });
    return c;
  })();
}

/** Czy hak jest zainstalowany (montaż sprawdza przed budową materiałów). */
export const heightHookInstalled = () => _installed;

/**
 * Instaluje hak (raz, przed budową materiałów modułów elementów — strona huty przed `initHexShips3D`, wtyczka dzielnicy
 * przy montażu). Materiały zbudowane wcześniej (np. budowle innych dzielnic) zostają bez niego — kompleks na nich nie
 * polega (bryły zestawu rysuje wprost w konwencji gry). Pomija materiały passa cienia (mapa cienia w świecie) — jak hak rulonu.
 */
export function installHeightHook() {
  if (_installed) return;
  _installed = true;
  const proto = THREE.NodeMaterial.prototype;
  const orig = proto.setupHardwareClipping;
  proto.setupHardwareClipping = function (builder) {
    if (this.isShadowPassMaterial !== true && builder?.stack?.outputNode) builder.stack.outputNode = squeezeClip(builder.stack.outputNode);
    return orig.call(this, builder);
  };
}

/**
 * TRYB „KAMERA GRY”: zoomy gry (największe zbliżenie, domyślny, środek zakresu w logarytmie, najdalszy Atlasa) i cele
 * w układzie kompleksu [x, z]: nad osią kotła, statek tuż przy kotle (od strony drogi, 1 100 j. od osi), statek rudy przy
 * pirsie (środek ładowni), komin.
 */
export const GAME_CAM_TARGETS = Object.freeze({
  kociol: Object.freeze([KOMPLEKS.XC, KOMPLEKS.ZC]),
  przyKotle: Object.freeze([KOMPLEKS.XC, KOMPLEKS.ZC - 1100]),
  statek: Object.freeze([0, 12660]),
  komin: Object.freeze([KOMIN.stack.x, KOMIN.stack.z])
});
export const GAME_CAM_ZOOMS = Object.freeze([GAME_CAM.zoomMax, GAME_CAM.zoomDefault, GAME_CAM.zoomMinAtlas]);
export const GAME_CAM_PRESETS = Object.freeze([
  ['kociol', 3.2], ['kociol', 1], ['przyKotle', 3.2], ['przyKotle', 1], ['statek', 3.2], ['statek', 1], ['kociol', 0.035], ['komin', 3.2]
].map(([t, z]) => Object.freeze({ target: t, zoom: z, x: GAME_CAM_TARGETS[t][0], z: GAME_CAM_TARGETS[t][1] })));
