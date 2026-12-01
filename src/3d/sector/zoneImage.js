// src/3d/sector/zoneImage.js — OBRAZ STREFY MIĘDZYGWIEZDNEJ w Core3D (port warstw dema `dema/mapa-gwiezdna-obraz.js`;
// SPEC wdrożenia: docs/PLAN-mapa-gwiezdna.md § „SPEC wdrożenia w grze”, reguła `strefa-w-grze`).
//
// Własna scena strefy (bez świateł — klucze materiałów gry bez zmian) rysowana przez `Core3D.renderZone` (jeden
// renderer, post i bloom gry). Graf węzłów RAZ na warstwę; wartości per klatka w uniformach, per obiekt w atrybutach
// instancji. Warstwy (kolejność rysunku):
//   1. TŁO (−1000): wypiek galaktyki (zoneBakes.js) + gwiazdy nieba w rozdzielczości ekranu (skyStarField), trzy
//      warstwy gwiazd paralaksy (model perspektywy s = z / (1 + k·z)) i ośrodek międzygwiezdny (tylko obraz, chłodny);
//   2. MGŁAWICE: ciemne (−900, mieszanie zwykłe), mgiełka rozgrywki (−850, port 1:1 `nebulaDensityAt`), świecące
//      (−800, addytywnie) — duszki z sześciu wypieków w elipsach danych;
//   3. BURZE: wiry (−760), błyski (−750) i pioruny (−740; w demie rysowała je nakładka 2D — tu kwady odcinków, bo
//      w trybie worker strona nie zna losowania obrazu);
//   4. SZLAKI (−700), GWIAZDY UKŁADÓW (−600; nic ponad poziom eksploracji: ukryty = 0), FLOTY i statek gracza
//      (zoneFleets.js, −400…−380);
//   5. PYŁ PRZED KAMERĄ (100): warstwa ×1,35, smugi z prędkości kamery.
// Jednostki sceny = lata świetlne; osie sceny X = x, Y = −y (y strefy w dół jak gra). Losowość obrazu — fxRandom.
// Moduł renderu: bez window, DOM i stanu gry — dane sektora (z ziarna) i widok klatki (`view`) od ZoneView.
import * as THREE from 'three/webgpu';
import {
  Fn, abs, atan, attribute, clamp, cos, dot, exp, float, floor, int, length, max, mix, positionGeometry, screenUV, sin,
  smoothstep, texture, uint, uniform, varyingProperty, vec2, vec3, vec4
} from 'three/tsl';
import { acesGryInv } from '../skybake/skyGameColor.js';
import { acesGry } from '../tsl/kolorGry.js';
import { skyStarField } from '../skyStars.tsl.js';
import { fxRandom } from '../fx/fxRandom.js';
import { starColorRgb, STAR_CLASSES, stormPosition, EXPLORE, ZONE, CLOUD_FIELD, CLOUD_SCALE } from '../../game/sector/index.js';
import { cellHash, fbmImg, fbmGame } from './zoneTsl.js';
import { ZoneFleets } from './zoneFleets.js';
import { NEBULA_VARIANTS } from './zoneBakeStamp.js';
import { buildZoneClouds, cloudNoisePlaceholder, sampleCloudTile } from './zoneClouds.js';
import { buildZoneGas, GAS_VARIANTS } from './zoneGas.js';
import { CLOUD_NOISE } from './zoneCloudNoise.js';
import { ZONE_STAR_SIZE } from '../../render/zoneScreen.js';
import { BACKDROP_C, buildZoneBackdropFragment, zoneBackdropOf } from './zoneBackdrop.js';

/** Rodzaj mgławicy (dane sektora) → warianty wypieku (indeksy NEBULA_VARIANTS). */
const KIND_VARIANTS = Object.freeze({
  emisyjna: [0, 1, 2],
  fioletowa: [4, 1],
  pylowa: [3, 5],
  ciemna: [5]
});
/**
 * Wyglądy obrazu strefy (adres `?chmury=`): chmury jako gaz — 'a' (welony i włókna), 'b' (gęsty gaz z żyłami pyłu),
 * 'c' (świecąca mgła z jądrami); 'pianka' — dawne chmury z cieniowanym reliefem; 'stare' — obraz sprzed chmur.
 */
export const ZONE_LOOKS = Object.freeze(['mieszane', 'a', 'b', 'c', 'pianka', 'stare']);
/** Wygląd domyślny (bez parametru w adresie): style a / b / c na jednej mapie, wg części mapy (`cloud.look`). */
export const ZONE_LOOK_DEFAULT = 'mieszane';
/** Style gazu w kolejności indeksu `cloud.look` (`CLOUD_LOOKS` sektora). */
export const ZONE_GAS_KEYS = Object.freeze(['a', 'b', 'c']);
/** Wygląd z nazwy ('chmury' — dawna nazwa domyślnego; nieznana → domyślny). */
export function zoneLookOf(name) {
  return ZONE_LOOKS.includes(name) ? name : ZONE_LOOK_DEFAULT;
}
/** Wygląd z adresu strony (`location.search`). */
export function zoneLookFromSearch(search) {
  const m = /[?&]chmury=([a-z]+)(?:&|$)/.exec(String(search || ''));
  return zoneLookOf(m ? m[1] : '');
}
/** Wygląd „chmury”: tło galaktyki przygaszone (pasma tylko ledwie widoczne), ośrodek prawie zgaszony. */
export const ZONE_LOOK = Object.freeze({ bgGain: 0.16, ism: 0.12 });
/**
 * Faktura mgławic z bliska: zakres przybliżenia [px logiczne na ly], w którym wchodzi, siła i skale kafla szumu
 * [uv na ly, waga, przesunięcie uv].
 */
const NEB_FINE = Object.freeze({ zoom0: 60, zoom1: 260, gain: 3.0, floor: 0.42, scales: Object.freeze([[1 / 2.6, 0.5, 0.11, 0.73], [1 / 0.7, 0.32, 0.57, 0.29], [1 / 0.19, 0.18, 0.83, 0.41]]) });
/** Duszek sięga 1,3 × półosi elipsy (miękki brzeg poza elipsą rozgrywki). */
const SPRITE_EXTENT = 1.3;
const FLASH_CAP = 24;
/** Pioruny: najwięcej naraz, odcinków na piorun, życie [s], półszerokość rdzenia i poświaty [px CSS]. */
const BOLT = Object.freeze({ cap: 16, seg: 8, life: 0.3, coreHalfPx: 0.7, glowPx: 7 });
/** Wypiek tła: głębokość k, uv tekstury na ly (pod środkiem ekranu), dolna granica skali [px/ly]. */
const BG_PARALLAX = Object.freeze({ k: 0.05, uvPerLy: 0.0036, sMin: 10 });
/** Warstwy gwiazd paralaksy: głębokość k, komórka [jedn. warstwy], zajętość, jasność, promień [px CSS]. */
export const PARALLAX_LAYERS = Object.freeze([
  Object.freeze({ k: 0.02, cell: 1.6, occ: 0.42, gain: 0.32, r: 0.75, salt: 11 }),
  Object.freeze({ k: 0.008, cell: 1.25, occ: 0.34, gain: 0.48, r: 0.85, salt: 23 }),
  Object.freeze({ k: 0.003, cell: 1.05, occ: 0.24, gain: 0.7, r: 0.95, salt: 37 })
]);
/** Pył przed kamerą: krotność ruchu mapy, komórka [jedn.], zajętość, ekspozycja smugi [s]. */
export const MOTES = Object.freeze({ m: 1.35, cell: 0.42, occ: 0.34, exposure: 0.15, gain: 0.22 });
/** Rozmiar gwiazdy układu [px logiczne] = `zoneStarSize(px na ly)` × rozmiar klasy — `ZONE_STAR_SIZE` (src/render/zoneScreen.js; nakładka 2D liczy to samo). */
export const STAR_SIZE = ZONE_STAR_SIZE;
/** Kamera: wygładzenie prędkości (smugi pyłu) [1/s], sufit prędkości [ly/s]. */
const CAM_VEL = Object.freeze({ rate: 8, max: 1 });

/** Geometria instancjonowana z kwadu ±1 (atrybuty: [nazwa, tablica, rozmiar]). */
function quadInstanced(count, attrs) {
  const base = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(base.index);
  geo.setAttribute('position', base.getAttribute('position'));
  for (const [name, arr, size] of attrs) geo.setAttribute(name, new THREE.InstancedBufferAttribute(arr, size));
  geo.instanceCount = count;
  return geo;
}

function emitterMaterial(name, blending = THREE.AdditiveBlending) {
  const mat = new THREE.NodeMaterial();
  mat.name = name;
  mat.transparent = true;
  mat.depthWrite = false;
  mat.depthTest = false;
  mat.forceSinglePass = true;
  mat.blending = blending;
  return mat;
}

export class ZoneImage {
  /**
   * @param {THREE.WebGPURenderer} renderer — renderer Core3D (wypieki)
   * @param {object} sector — z generateSector
   * @param {object} fleets — stan z createFleets (skład flot; położenia przychodzą w `view`)
   * @param {object} [opts] — `look`: wygląd z `ZONE_LOOKS` (domyślnie `ZONE_LOOK_DEFAULT`; 'stare' — obraz sprzed chmur:
   *   same mgławice z mgiełką, pełne tło galaktyki i ośrodek); `backdrop`: wariant TŁA z `ZONE_BACKDROPS`
   *   (`zoneBackdrop.js`, adres `?tlo=`; wygląd 'stare' ma zawsze tło 'stare')
   */
  constructor(renderer, sector, fleets, opts = {}) {
    this.renderer = renderer;
    this.sector = sector;
    this.look = zoneLookOf(opts.look);
    const clouds = this.look !== 'stare';
    /** Wariant tła (`?tlo=a | b | c | stare`); obraz sprzed chmur (`?chmury=stare`) zostaje w całości dawny. */
    this.backdrop = clouds ? zoneBackdropOf(opts.backdrop) : 'stare';
    this.scene = new THREE.Scene();
    this.scene.name = 'strefa';
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    this.camera.position.set(0, 0, 10);
    this.U = {
      pxPerLy: uniform(190),
      dpr: uniform(1),
      time: uniform(0),
      cam: uniform(new THREE.Vector2(0, 0)),
      camVel: uniform(new THREE.Vector2(0, 0)),
      screenW: uniform(1920),
      screenH: uniform(1080),
      ismGain: uniform(1.0),
      layersGain: uniform(1.0),
      dust: uniform(1.0),
      bgGain: uniform(clouds ? ZONE_LOOK.bgGain : 0.42),
      nebGain: uniform(1.0),
      hazeGain: uniform(0.04),
      // chmury: poziom mipmapy kafla szumu przy skali 1 uv/ly (log2 texeli na piksel bufora), krycie warstwy
      cloudLod: uniform(0),
      cloudGain: uniform(1.0),
      // wir burzy (ramiona krążka): przy chmurach-gazie tylko ślad obrotu — burzę niesie barwa i puls samego gazu
      stormSwirl: uniform(this.look === 'pianka' || this.look === 'stare' ? 1.0 : 0.3),
      selected: uniform(-1),
      lanesGain: uniform(0.6)
    };
    /** Mnożniki warstw (A/B w narzędziach: ośrodek, gwiazdy paralaksy, pył). */
    this.mul = { ism: clouds ? ZONE_LOOK.ism : 1, layers: 1, dust: 1 };
    // obrazy tła (tło galaktyki, 6 wariantów mgławic): węzły tekstur na ZASTĘPCZYCH teksturach 1 × 1 (osobny obiekt na
    // wiązanie, filtr liniowy — ścieżka próbkowania z tekstury przy budowie); `setTextures` podmienia wartości węzłów
    // bazowych (pliki albo cele wypieku) bez przebudowy grafu — klony `.sample(uv)` czytają wartość bazy
    this._bgBase = texture(placeholderTexture(true), vec2(0));
    this._nebBases = [];
    // kafle szumu chmur (pliki `chmury-*.png` albo zapas liczony w grze) — węzły bazowe na kaflach zastępczych
    this._noiseA = texture(cloudNoisePlaceholder(), vec2(0));
    this._noiseB = texture(cloudNoisePlaceholder(), vec2(0));
    this._noiseC = texture(cloudNoisePlaceholder(), vec2(0));
    this._cam = { x: 0, y: 0, vx: 0, vy: 0, t: NaN, init: false };
    this._sp = { x: 0, y: 0 };
    this._halfW = 1;
    this._halfH = 1;
    this.meshes = [];
    this._buildBackground();
    this._buildNebulae();
    if (clouds) {
      // wygląd chmur: gaz (`zoneGas.js`) — domyślnie style MIESZANE (każda chmura w stylu swojej części mapy,
      // `n.look`; siatka i materiał na styl), `?chmury=a | b | c` wymusza jeden styl na całej mapie; 'pianka' — dawny
      // relief cieniowany (`zoneClouds.js`)
      const consts = { ZONE, CLOUD_FIELD, CLOUD_SCALE };
      this.cloudMeshes = [];
      if (this.look === 'pianka') {
        const c = buildZoneClouds(sector, this.U, this._noiseA, this._noiseB, { ZONE, CLOUD_FIELD });
        this.cloudMeshes.push(this._add(c.mesh, -850));
        this._cloudStorms = c.storms;
      } else {
        const storms = [];
        for (let i = 0; i < Math.max(1, sector.storms.length); i++) storms.push(new THREE.Vector4(0, 0, 1, 0));
        this._cloudStorms = storms;
        const keys = GAS_VARIANTS[this.look] ? [this.look] : ZONE_GAS_KEYS;
        keys.forEach((key, k) => {
          const list = keys.length === 1 ? sector.clouds : sector.clouds.filter((n) => (n.look | 0) % keys.length === k);
          if (!list.length) return;
          const c = buildZoneGas(sector, this.U, this._noiseB, this._noiseC, consts, key, { clouds: list, storms });
          this.cloudMeshes.push(this._add(c.mesh, -850));
        });
      }
      this.clouds = this.cloudMeshes[0] || null;
    } else this._buildHaze();
    this._buildStorms();
    this._buildLanes();
    this._buildStars();
    this._buildFlashes();
    this._buildBolts();
    // `opts.szyk`: 'stary' — dawny sztywny szyk flot (`?szyk=stary`), inaczej ruch okrętów (src/render/zoneFleetMotion.js)
    this.fleets = new ZoneFleets(this.scene, sector, fleets, this.U, { szyk: opts.szyk });
    for (const m of this.fleets.meshes) this.meshes.push(m);
    this._buildMotes();
  }

  _add(mesh, order) {
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    this.scene.add(mesh);
    this.meshes.push(mesh);
    return mesh;
  }

  // ── 1. tło ──────────────────────────────────────────────────────────────────────────────────────
  _buildBackground() {
    const U = this.U;
    const bgBase = this._bgBase;
    const mat = new THREE.NodeMaterial();
    mat.name = 'Strefa:tlo';
    mat.depthTest = false;
    mat.depthWrite = false;
    mat.vertexNode = vec4(positionGeometry.xy, 0.0, 1.0);
    const seed = this.sector.seed >>> 0;
    // WARIANTY TŁA (`zoneBackdrop.js`): a / b — własny graf (poświata ramienia / głęboka pustka), c — graf dawny z
    // przerzedzonymi gwiazdami, stare — graf dawny bez zmian
    if (this.backdrop === 'a' || this.backdrop === 'b') {
      mat.fragmentNode = buildZoneBackdropFragment(this.backdrop, U, seed, this._noiseB, this._noiseC);
      this.bgMesh = this._add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), -1000);
      return;
    }
    const thin = this.backdrop === 'c';
    const layers = thin ? BACKDROP_C.layers : PARALLAX_LAYERS;
    mat.fragmentNode = Fn(() => {
      // Piksel [px CSS] od środka ekranu, y w dół (jak gra); punkt mapy pod pikselem [ly].
      const pix = screenUV.sub(0.5).mul(vec2(U.screenW, U.screenH)).toVar();
      const w = U.cam.add(pix.div(U.pxPerLy)).toVar();
      // Wypiek: warstwa głęboka (perspektywa), tekstura 1,6 : 1, y od góry jak cel wypieku.
      const sBg = max(U.pxPerLy.div(U.pxPerLy.mul(BG_PARALLAX.k).add(1.0)), BG_PARALLAX.sMin).toVar();
      const asp = vec2(1.0 / 1.6, 1.0);
      const uvB = vec2(0.5).add(U.cam.add(pix.div(sBg)).mul(BG_PARALLAX.uvPerLy).mul(asp)).toVar();
      const smooth = acesGry(bgBase.sample(uvB).rgb).mul(U.bgGain).toVar();
      // Gwiazdy w pikselach ekranu: komórki w tekselach tła 5120 × 3200 (jak tekstura tła gry).
      const p = uvB.mul(vec2(5120.0, 3200.0));
      const pxT = float(BG_PARALLAX.uvPerLy * 3200.0).div(sBg.mul(U.dpr));
      const stars = thin ? skyStarField(p, pxT, smooth, uint(7), BACKDROP_C.stars) : skyStarField(p, pxT, smooth, uint(7));
      // Warstwy gwiazd paralaksy (jedna gwiazda na komórkę, w środkowych 70% komórki).
      const lay = vec3(0.0).toVar();
      for (const L of layers) {
        const s = U.pxPerLy.div(U.pxPerLy.mul(L.k).add(1.0)).toVar();
        const g = U.cam.add(pix.div(s)).div(L.cell).toVar();
        const ci = floor(g).toVar();
        const f = g.sub(ci);
        const sx = int(ci.x);
        const sy = int(ci.y);
        const h0 = cellHash(sx, sy, uint((seed * 31 + L.salt) >>> 0));
        const h1 = cellHash(sx, sy, uint((seed * 31 + L.salt + 1) >>> 0));
        const h2 = cellHash(sx, sy, uint((seed * 31 + L.salt + 2) >>> 0));
        const h3 = cellHash(sx, sy, uint((seed * 31 + L.salt + 3) >>> 0));
        const d = length(f.sub(vec2(h1, h2).mul(0.7).add(0.15))).mul(s.mul(L.cell)).div(L.r);
        const cellPx = s.mul(L.cell);
        const on = float(1.0).sub(smoothstep(L.occ * 0.9, L.occ, h0)).mul(smoothstep(16.0, 34.0, cellPx));
        const tw = sin(U.time.mul(h3.mul(2.5).add(1.2)).add(h3.mul(40.0))).mul(0.12).add(0.88);
        const b = exp(d.mul(d).negate()).mul(h3.mul(h3).mul(h3).mul(0.8).add(0.2)).mul(on).mul(tw).mul(L.gain);
        lay.addAssign(mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.84, 0.66), h2).mul(b));
      }
      // Ośrodek międzygwiezdny, przypięty do mapy (1:1) i wolno płynący: włókna ~3 ly (grzbiety fbm z
      // przesunięciem dziedziny) + drobne ~0,7 ly (niosą wrażenie ruchu w locie) w masce skali sektora.
      const t = U.time;
      const pm = w.mul(0.32).toVar();
      const warp = vec2(
        fbmImg(pm.mul(0.7).add(vec2(t.mul(0.02), 0.0)), (seed ^ 0x51a3) >>> 0, 2),
        fbmImg(pm.mul(0.7).add(vec2(5.2, 1.3)).sub(vec2(0.0, t.mul(0.016))), (seed ^ 0x2b91) >>> 0, 2)
      ).toVar();
      const n = fbmImg(pm.add(warp.mul(1.4)).add(vec2(t.mul(0.012), t.mul(-0.006))), (seed ^ 0x7c15) >>> 0, 3);
      const ridge = float(1.0).sub(abs(n.mul(2.0).sub(1.0)));
      const r2 = ridge.mul(ridge);
      const r4 = r2.mul(r2).toVar();
      const fn = fbmImg(w.mul(1.5).add(warp.mul(0.6)).add(vec2(t.mul(-0.04), t.mul(0.025))), (seed ^ 0x3c77) >>> 0, 2);
      const fr = float(1.0).sub(abs(fn.mul(2.0).sub(1.0)));
      const fine = fr.mul(fr).mul(fr);
      const big = fbmImg(w.mul(0.035), (seed ^ 0x1d07) >>> 0, 2);
      const hue = fbmImg(w.mul(0.05).add(vec2(9.1, 3.3)), (seed ^ 0x6e41) >>> 0, 1);
      // Barwa chłodna (turkus → indygo) — mgławice rozgrywki są czerwono-fioletowe, ośrodek ma się z nimi nie mylić.
      const ismCol = mix(vec3(0.03, 0.08, 0.115), vec3(0.06, 0.055, 0.12), smoothstep(0.35, 0.65, hue));
      const fineK = smoothstep(25.0, 70.0, U.pxPerLy).mul(fine);
      const dens = r4.mul(fineK.mul(0.6).add(0.4)).add(fineK.mul(0.16)).add(n.mul(0.06));
      const ism = ismCol.mul(dens).mul(smoothstep(0.25, 0.7, big).mul(0.8).add(0.2)).mul(U.ismGain);
      return vec4(acesGryInv(smooth.add(stars).add(lay.mul(U.layersGain)).add(ism)), 1.0);
    })();
    this.bgMesh = this._add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), -1000);
  }

  // ── 2. mgławice ─────────────────────────────────────────────────────────────────────────────────
  _buildNebulae() {
    const U = this.U;
    const S = this.sector;
    // Przydział wariantu każdej mgławicy (z ziarna mgławicy) → grupy instancji na wariant (i osobno ciemne).
    // Mgławice = OZDOBA mapy (te same miejsca i rozmiary co przed chmurami) — w obu wyglądach rysowane tak samo.
    const groups = new Map();
    for (const n of S.nebulae) {
      const list = KIND_VARIANTS[n.kind] || KIND_VARIANTS.emisyjna;
      const v = list[n.seed % list.length];
      const dark = n.kind === 'ciemna';
      const key = `${v}:${dark ? 1 : 0}`;
      if (!groups.has(key)) groups.set(key, { v, dark, list: [] });
      groups.get(key).list.push(n);
    }
    this.nebMeshes = [];
    for (const g of groups.values()) {
      const count = g.list.length;
      const A = new Float32Array(count * 4);
      const B = new Float32Array(count * 4);
      g.list.forEach((n, i) => {
        A.set([n.x, n.y, n.rx * SPRITE_EXTENT, n.ry * SPRITE_EXTENT], i * 4);
        // kąt, siła, odbicia (różne mgławice z jednego wypieku nie wyglądają tak samo)
        B.set([n.angle, 0.65 + 0.5 * n.density, (n.seed & 1) ? -1 : 1, (n.seed & 2) ? -1 : 1], i * 4);
      });
      const geo = quadInstanced(count, [['nA', A, 4], ['nB', B, 4]]);
      const vQ = varyingProperty('vec2', 'vNebQ');
      const vUv = varyingProperty('vec2', 'vNebUv');
      const vG = varyingProperty('float', 'vNebG');
      const vNW = varyingProperty('vec2', 'vNebW');
      const mat = emitterMaterial(`Strefa:mglawica:${NEBULA_VARIANTS[g.v].name}${g.dark ? ':ciemna' : ''}`,
        g.dark ? THREE.NormalBlending : THREE.AdditiveBlending);
      mat.positionNode = Fn(() => {
        const a = attribute('nA', 'vec4');
        const b = attribute('nB', 'vec4');
        const q = positionGeometry.xy;
        vQ.assign(q);
        vUv.assign(q.mul(b.zw).mul(0.5).add(0.5));
        vG.assign(b.y);
        const lu = q.x.mul(a.z);
        // y sceny = −y gry: v duszka (w dół w grze) idzie w −Y sceny.
        const lv = q.y.negate().mul(a.w);
        const c = cos(b.x);
        const s = sin(b.x);
        const gx = a.x.add(lu.mul(c)).sub(lv.mul(s));
        const gy = a.y.add(lu.mul(s)).add(lv.mul(c));
        vNW.assign(vec2(gx, gy));
        return vec3(gx, gy.negate(), 0.0);
      })();
      const base = texture(placeholderTexture(false), vec2(0));
      this._nebBases.push({ base, v: g.v });
      const fine = this.look !== 'stare';
      mat.fragmentNode = Fn(() => {
        const r = length(vQ);
        const mask = float(1.0).sub(smoothstep(0.62, 1.0, r));
        const c = vec3(0.0).toVar();
        c.assign(base.sample(vUv).rgb);
        if (fine) {
          // FAKTURA Z BLISKA: duszek 1280 × 800 na kilkanaście–kilkadziesiąt ly jest przy locie i dalszym przybliżeniu
          // powiększany wielokrotnie (rozmyty) — kłęby z kafla szumu w dwóch skalach modulują jasność (ciemne żyłki w
          // zagłębieniach, jaśniejsze grzbiety); wchodzą z przybliżeniem (z dala wyłączone — obraz jak z wypieku)
          const kz = smoothstep(NEB_FINE.zoom0, NEB_FINE.zoom1, U.pxPerLy);
          const d = float(0.0).toVar();
          for (const [s, wgt, ox, oy] of NEB_FINE.scales) {
            const uv = vec2(0.0).toVar();
            uv.assign(vNW.mul(s).add(vec2(ox, oy)));
            const o = vec4(0.0).toVar();
            sampleCloudTile(this._noiseA, uv, U.cloudLod.add(Math.log2(s)), o);
            d.addAssign(o.r.sub(CLOUD_NOISE.meanH).mul(wgt));
          }
          // podłoga: żyłki przyciemniają, ale nie wycinają czarnych dziur w gazie
          c.mulAssign(max(d.mul(kz).mul(NEB_FINE.gain).add(1.0), NEB_FINE.floor));
        }
        // AdditiveBlending three = (SrcAlpha, One): alfa 1, inaczej nic nie dochodzi (pułapka 43).
        if (!g.dark) return vec4(c.mul(mask).mul(vG).mul(U.nebGain), 1.0);
        // Ciemna mgławica: pył zasłania tło (alfa z gęstości wypieku), brzeg lekko podświetlony.
        const lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
        const alpha = smoothstep(0.004, 0.05, lum).mul(mask).mul(0.88);
        return vec4(vec3(0.010, 0.007, 0.006).add(c.mul(0.08)), alpha);
      })();
      this.nebMeshes.push(this._add(new THREE.Mesh(geo, mat), g.dark ? -900 : -800));
    }
  }

  // ── mgiełka rozgrywki (gęstość jak `nebulaDensityAt` w src/game/sector/sectorZone.js) ─────────────────
  _buildHaze() {
    const U = this.U;
    const N = this.sector.nebulae;
    const A = new Float32Array(N.length * 4);
    const Bv = new Float32Array(N.length * 4);
    const C = new Float32Array(N.length * 4);
    const TINT = { emisyjna: [0.5, 0.35, 0.95], fioletowa: [0.62, 0.32, 1.0], pylowa: [0.85, 0.62, 0.36], ciemna: [0.25, 0.2, 0.3] };
    N.forEach((n, i) => {
      A.set([n.x, n.y, n.rx * SPRITE_EXTENT, n.ry * SPRITE_EXTENT], i * 4);
      // Ziarno u32 w dwóch połówkach 16-bitowych (float32 nie trzyma 32 bitów).
      Bv.set([n.angle, n.density, n.seed >>> 16, n.seed & 0xffff], i * 4);
      C.set([...(TINT[n.kind] || TINT.emisyjna), n.kind === 'ciemna' ? 0.4 : 1], i * 4);
    });
    const geo = quadInstanced(N.length, [['hA', A, 4], ['hB', Bv, 4], ['hC', C, 4]]);
    const vQ = varyingProperty('vec2', 'vMgQ');
    const vW = varyingProperty('vec2', 'vMgW');
    const vB = varyingProperty('vec4', 'vMgB');
    const vC = varyingProperty('vec4', 'vMgC');
    const mat = emitterMaterial('Strefa:mgielka');
    mat.positionNode = Fn(() => {
      const a = attribute('hA', 'vec4');
      const b = attribute('hB', 'vec4');
      const q = positionGeometry.xy;
      vQ.assign(q);
      vB.assign(b);
      vC.assign(attribute('hC', 'vec4'));
      const lu = q.x.mul(a.z);
      const lv = q.y.negate().mul(a.w);
      const c = cos(b.x);
      const sn = sin(b.x);
      const gx = a.x.add(lu.mul(c)).sub(lv.mul(sn));
      const gy = a.y.add(lu.mul(sn)).add(lv.mul(c));
      vW.assign(vec2(gx, gy));
      return vec3(gx, gy.negate(), 0.0);
    })();
    const k = ZONE.nebulaNoiseScale;
    mat.fragmentNode = Fn(() => {
      const seed = uint(vB.z).mul(uint(65536)).add(uint(vB.w)).toVar();
      // r elipsy (kwad = 1,3 × półosie), szum fbm2(x·k + 17,3, y·k − 5,1, ziarno, 3 oktawy) — jak rozgrywka.
      const r = length(vQ).mul(SPRITE_EXTENT);
      const px = vW.x.mul(k).add(17.3).toVar();
      const py = vW.y.mul(k).sub(5.1).toVar();
      const nz = fbmGame(px, py, seed, 3).toVar();
      const edge = float(1.0).sub(smoothstep(0.5, 1.15, r.add(nz.sub(0.5).mul(0.55))));
      const d = clamp(vB.y.mul(edge).mul(nz.mul(0.6).add(0.7)), 0.0, 1.0);
      return vec4(vC.rgb.mul(d).mul(vC.w).mul(U.hazeGain), 1.0);
    })();
    this.haze = this._add(new THREE.Mesh(geo, mat), -850);
  }

  // ── burze: wiry ─────────────────────────────────────────────────────────────────────────────────
  _buildStorms() {
    const U = this.U;
    const n = Math.max(1, this.sector.storms.length);
    this.stormA = new Float32Array(n * 4);
    const geo = quadInstanced(this.sector.storms.length, [['wA', this.stormA, 4]]);
    this.stormAttr = geo.getAttribute('wA');
    const vQ = varyingProperty('vec2', 'vWirQ');
    const vS = varyingProperty('float', 'vWirS');
    const mat = emitterMaterial('Strefa:burze');
    mat.positionNode = Fn(() => {
      const a = attribute('wA', 'vec4');
      const q = positionGeometry.xy;
      vQ.assign(q);
      vS.assign(a.w);
      return vec3(a.x.add(q.x.mul(a.z)), a.y.negate().add(q.y.mul(a.z)), 0.0);
    })();
    mat.fragmentNode = Fn(() => {
      const r = length(vQ);
      // y sceny w górę — kąt w osiach gry (y w dół) dla zgodności z kierunkiem wiatru (spin).
      const th = atan(vQ.y.negate(), vQ.x);
      const arms = sin(th.mul(3.0).add(r.mul(9.0).mul(vS)).sub(U.time.mul(0.9).mul(vS))).mul(0.5).add(0.5);
      const disc = float(1.0).sub(smoothstep(0.35, 1.0, r)).mul(smoothstep(0.0, 0.2, r));
      const kk = disc.mul(arms.mul(arms).mul(0.75).add(0.25)).mul(0.12).mul(U.stormSwirl);
      return vec4(vec3(0.45, 0.32, 1.0).mul(kk), 1.0);
    })();
    this.storms = this._add(new THREE.Mesh(geo, mat), -760);
  }

  // ── 3. szlaki ────────────────────────────────────────────────────────────────────────────────────
  _buildLanes() {
    const U = this.U;
    const S = this.sector.systems;
    const pos = new Float32Array(this.sector.lanes.length * 6);
    this.sector.lanes.forEach(([a, b], i) => pos.set([S[a].x, -S[a].y, 0, S[b].x, -S[b].y, 0], i * 6));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // Materiał węzłowy z jasnością w uniformie (demo: LineBasicNodeMaterial z `opacity` w biegu — tu bez zmiany stanu
    // materiału co klatkę). Barwa (0,16; 0,42; 0,38) × krycie, mieszanie addytywne (SrcAlpha, One).
    const mat = emitterMaterial('Strefa:szlaki');
    mat.fragmentNode = vec4(vec3(0.16, 0.42, 0.38), U.lanesGain);
    this.lanes = this._add(new THREE.LineSegments(geo, mat), -700);
  }

  // ── 4. gwiazdy układów ──────────────────────────────────────────────────────────────────────────
  _buildStars() {
    const U = this.U;
    const S = this.sector.systems;
    // Instancje: gwiazda główna + towarzysz (układy podwójne) — towarzysz przesunięty o 0,12 ly.
    const items = [];
    S.forEach((s, i) => {
      items.push({ i, x: s.x, y: s.y, cls: s.star, comp: 0 });
      if (s.companion) items.push({ i, x: s.x + 0.12, y: s.y + 0.05, cls: s.companion, comp: 1 });
    });
    const n = items.length;
    const A = new Float32Array(n * 4);
    const C = new Float32Array(n * 4);
    this.starVis = new Float32Array(n);
    this.starSys = new Int32Array(n);
    items.forEach((it, k) => {
      const cls = STAR_CLASSES[it.cls];
      A.set([it.x, it.y, cls.mapSize * (it.comp ? 0.7 : 1), it.i], k * 4);
      const [r, g, b] = starColorRgb(it.cls);
      // sRGB → liniowo (przybliżenie potęgą 2,2), jasność klasy w HDR.
      C.set([r ** 2.2, g ** 2.2, b ** 2.2, it.cls === 'N' ? 1 : 0], k * 4);
      this.starSys[k] = it.i;
    });
    const geo = quadInstanced(n, [['sA', A, 4], ['sC', C, 4], ['sV', this.starVis, 1]]);
    this.starVisAttr = geo.getAttribute('sV');
    const vQ = varyingProperty('vec2', 'vStQ');
    const vC = varyingProperty('vec4', 'vStC');
    const vV = varyingProperty('float', 'vStV');
    const mat = emitterMaterial('Strefa:gwiazdy');
    mat.positionNode = Fn(() => {
      const a = attribute('sA', 'vec4');
      const q = positionGeometry.xy;
      vQ.assign(q);
      vC.assign(attribute('sC', 'vec4'));
      vV.assign(attribute('sV', 'float'));
      // Rozmiar w px logicznych (STAR_SIZE = `zoneStarSize`, nakładka 2D liczy tak samo): do lotu liniowo z podłogą, wyżej
      // potęgą — rośnie do końca przybliżenia, bez sufitu.
      const sizePx = U.pxPerLy.mul(STAR_SIZE.k)
        .min(U.pxPerLy.div(STAR_SIZE.flight).pow(STAR_SIZE.upExp).mul(STAR_SIZE.flight * STAR_SIZE.k))
        .max(STAR_SIZE.min).mul(a.z);
      // Kwad = 3,5 × rozmiar (poświata), w latach świetlnych.
      const half = sizePx.mul(3.5).div(U.pxPerLy);
      const sel = a.w.equal(U.selected).select(float(1.25), float(1.0));
      return vec3(a.x.add(q.x.mul(half).mul(sel)), a.y.negate().add(q.y.mul(half).mul(sel)), 0.0);
    })();
    mat.fragmentNode = Fn(() => {
      const r = length(vQ).mul(3.5);
      const core = exp(r.mul(r).mul(-3.0)).mul(2.2);
      const halo = exp(r.mul(-2.2)).mul(0.16);
      const edge = float(1.0).sub(smoothstep(2.6, 3.5, r));
      // Pulsar (N): migotanie.
      const pulse = mix(float(1.0), sin(U.time.mul(9.0)).mul(0.5).add(0.6), vC.w);
      const rgb = vC.rgb.mul(core.add(halo)).add(vec3(core.mul(0.35)));
      return vec4(rgb.mul(edge).mul(vV).mul(pulse), 1.0);
    })();
    this.stars = this._add(new THREE.Mesh(geo, mat), -600);
  }

  /** Widoczność gwiazd z mgły eksploracji (`level` — poziom na układ): ukryty = 0, reszta = 1. */
  setExploration(level) {
    if (!level) return;
    let changed = false;
    const vis = this.starVis;
    for (let k = 0; k < vis.length; k++) {
      const v = level[this.starSys[k]] === EXPLORE.HIDDEN ? 0 : 1;
      if (vis[k] !== v) { vis[k] = v; changed = true; }
    }
    if (changed) this.starVisAttr.needsUpdate = true;
  }

  // ── 5. błyski i pioruny burz ────────────────────────────────────────────────────────────────────
  _buildFlashes() {
    this.flashA = new Float32Array(FLASH_CAP * 4);
    this.flashLife = new Float32Array(FLASH_CAP);
    const geo = quadInstanced(FLASH_CAP, [['fA', this.flashA, 4]]);
    this.flashAttr = geo.getAttribute('fA');
    const vQ = varyingProperty('vec2', 'vFlQ');
    const vI = varyingProperty('float', 'vFlI');
    const mat = emitterMaterial('Strefa:blyski');
    mat.positionNode = Fn(() => {
      const a = attribute('fA', 'vec4');
      const q = positionGeometry.xy;
      vQ.assign(q);
      vI.assign(a.w);
      return vec3(a.x.add(q.x.mul(a.z)), a.y.negate().add(q.y.mul(a.z)), 0.0);
    })();
    mat.fragmentNode = Fn(() => {
      const r2 = dot(vQ, vQ);
      const kk = exp(r2.mul(-6.0)).mul(float(1.0).sub(clamp(r2, 0.0, 1.0)));
      return vec4(vec3(0.62, 0.52, 1.0).mul(kk).mul(vI).mul(1.6), 1.0);
    })();
    this.flashes = this._add(new THREE.Mesh(geo, mat), -750);
  }

  _buildBolts() {
    const U = this.U;
    const n = BOLT.cap * BOLT.seg;
    // odcinek: (x0, y0, x1, y1) [ly, osie strefy], (krycie, —, —, —)
    this.boltA = new Float32Array(n * 4);
    this.boltB = new Float32Array(n * 4);
    this.boltLife = new Float32Array(BOLT.cap);
    const geo = quadInstanced(n, [['bA', this.boltA, 4], ['bB', this.boltB, 4]]);
    this.boltAttrA = geo.getAttribute('bA');
    this.boltAttrB = geo.getAttribute('bB');
    const vD = varyingProperty('vec2', 'vPiD');
    const vI = varyingProperty('float', 'vPiI');
    const vL = varyingProperty('float', 'vPiL');
    const mat = emitterMaterial('Strefa:pioruny');
    const R = BOLT.glowPx;
    mat.positionNode = Fn(() => {
      const a = attribute('bA', 'vec4');
      const b = attribute('bB', 'vec4');
      const q = positionGeometry.xy;
      // Kwad wokół odcinka w px CSS: wzdłuż (q.x = ±1 → koniec 0 / 1, + R px zapasu), w poprzek ±R px.
      const p0 = a.xy.toVar();
      const p1 = a.zw.toVar();
      const dl = p1.sub(p0).mul(U.pxPerLy).toVar();
      const len = max(length(dl), 1e-4).toVar();
      const dir = dl.div(len).toVar();
      const nrm = vec2(dir.y.negate(), dir.x);
      const along = q.x.mul(0.5).add(0.5).mul(len).add(q.x.mul(R)).toVar();
      const across = q.y.mul(R);
      // (along, across) w px względem p0; vD — px wzdłuż (od 0 do len) i w poprzek
      vD.assign(vec2(along, across));
      vL.assign(len);
      vI.assign(b.x.mul(step01(len)));
      const off = dir.mul(along).add(nrm.mul(across)).div(U.pxPerLy);
      const w = p0.add(off);
      return vec3(w.x, w.y.negate(), 0.0);
    })();
    // Odległość od odcinka [px]: wzdłuż poza [0, len] liczy się od końca.
    mat.fragmentNode = Fn(() => {
      const ax = vD.x;
      const ay = vD.y;
      const da = max(ax.negate(), ax.sub(vL)).max(0.0);
      const d = length(vec2(da, ay));
      const core = float(1.0).sub(smoothstep(BOLT.coreHalfPx, BOLT.coreHalfPx + 0.9, d));
      const glow = exp(d.mul(d).mul(-1.0 / (R * R * 0.22)));
      const rgb = vec3(0.68, 0.58, 1.0).mul(core.mul(1.6)).add(vec3(0.42, 0.3, 1.0).mul(glow.mul(0.55)));
      return vec4(rgb.mul(vI), 1.0);
    })();
    this.bolts = this._add(new THREE.Mesh(geo, mat), -740);
  }

  /** Burze (położenia), błyski i pioruny: w każdej burzy w kadrze losowo (fxRandom), życie błysku 0,35 s. */
  _updateStorms(dt, t, cx, cy) {
    const A = this.flashA;
    for (let i = 0; i < FLASH_CAP; i++) {
      if (this.flashLife[i] > 0) {
        this.flashLife[i] = Math.max(0, this.flashLife[i] - dt);
        A[i * 4 + 3] = (this.flashLife[i] / 0.35) ** 2 * (0.6 + 0.4 * fxRandom.next());
      } else A[i * 4 + 3] = 0;
    }
    const BA = this.boltA;
    const BB = this.boltB;
    for (let b = 0; b < BOLT.cap; b++) {
      if (this.boltLife[b] <= 0) continue;
      this.boltLife[b] = Math.max(0, this.boltLife[b] - dt);
      const alpha = Math.min(1, this.boltLife[b] / BOLT.life) * 0.9;
      for (let s = 0; s < BOLT.seg; s++) {
        const o = (b * BOLT.seg + s) * 4;
        BB[o] = BA[o + 2] === BA[o] && BA[o + 3] === BA[o + 1] ? 0 : alpha;
      }
    }
    const storms = this.sector.storms;
    for (let k = 0; k < storms.length; k++) {
      const st = storms[k];
      stormPosition(this.sector, st, t, this._sp);
      this.stormA[k * 4] = this._sp.x;
      this.stormA[k * 4 + 1] = this._sp.y;
      this.stormA[k * 4 + 2] = st.r;
      this.stormA[k * 4 + 3] = st.spin;
      // chmury: położenie burzy tej klatki (barwa chmury burzowej)
      if (this._cloudStorms) this._cloudStorms[k].set(this._sp.x, this._sp.y, st.r, st.spin);
    }
    this.stormAttr.needsUpdate = true;
    for (let k = 0; k < storms.length; k++) {
      const st = storms[k];
      const sx = this.stormA[k * 4];
      const sy = this.stormA[k * 4 + 1];
      if (Math.abs(sx - cx) > this._halfW + st.r || Math.abs(sy - cy) > this._halfH + st.r) continue;
      if (fxRandom.next() > dt * 2.2) continue;
      let slot = -1;
      for (let i = 0; i < FLASH_CAP; i++) if (this.flashLife[i] <= 0) { slot = i; break; }
      if (slot < 0) break;
      const a = fxRandom.next() * Math.PI * 2;
      const rr = Math.sqrt(fxRandom.next()) * st.r * 0.85;
      const x = sx + Math.cos(a) * rr;
      const y = sy + Math.sin(a) * rr;
      const size = st.r * (0.07 + 0.08 * fxRandom.next());
      A[slot * 4] = x; A[slot * 4 + 1] = y; A[slot * 4 + 2] = size; A[slot * 4 + 3] = 1;
      this.flashLife[slot] = 0.35;
      this._spawnBolt(x, y, st.r * (0.35 + 0.35 * fxRandom.next()));
    }
    this.flashAttr.needsUpdate = true;
    this.boltAttrA.needsUpdate = true;
    this.boltAttrB.needsUpdate = true;
  }

  /** Piorun: łamana od środka błysku, 5–8 odcinków (fxRandom — obraz), jak `makeBolt` dema. */
  _spawnBolt(x0, y0, len) {
    let b = -1;
    for (let i = 0; i < BOLT.cap; i++) if (this.boltLife[i] <= 0) { b = i; break; }
    if (b < 0) return;
    let a = fxRandom.next() * Math.PI * 2;
    let x = x0;
    let y = y0;
    const n = 5 + Math.floor(fxRandom.next() * 4);
    const stepL = len / n;
    const BA = this.boltA;
    const BB = this.boltB;
    for (let s = 0; s < BOLT.seg; s++) {
      const o = (b * BOLT.seg + s) * 4;
      if (s < n) {
        a += (fxRandom.next() - 0.5) * 1.4;
        const nx = x + Math.cos(a) * stepL;
        const ny = y + Math.sin(a) * stepL;
        BA[o] = x; BA[o + 1] = y; BA[o + 2] = nx; BA[o + 3] = ny;
        BB[o] = 0.9;
        x = nx; y = ny;
      } else {
        BA[o] = x; BA[o + 1] = y; BA[o + 2] = x; BA[o + 3] = y;
        BB[o] = 0;
      }
    }
    this.boltLife[b] = BOLT.life;
  }

  // ── 6. pył przed kamerą ─────────────────────────────────────────────────────────────────────────
  _buildMotes() {
    const U = this.U;
    const M = MOTES;
    const seed = this.sector.seed >>> 0;
    const mat = emitterMaterial('Strefa:pyl');
    mat.vertexNode = vec4(positionGeometry.xy, 0.0, 1.0);
    mat.fragmentNode = Fn(() => {
      const pix = screenUV.sub(0.5).mul(vec2(U.screenW, U.screenH)).toVar();
      const s = U.pxPerLy.mul(M.m).toVar();
      const g = U.cam.add(pix.div(s)).div(M.cell).toVar();
      const ci = floor(g).toVar();
      const sx = int(ci.x);
      const sy = int(ci.y);
      const h0 = cellHash(sx, sy, uint((seed * 17 + 101) >>> 0));
      const h1 = cellHash(sx, sy, uint((seed * 17 + 102) >>> 0));
      const h2 = cellHash(sx, sy, uint((seed * 17 + 103) >>> 0));
      const h3 = cellHash(sx, sy, uint((seed * 17 + 104) >>> 0));
      const cellPx = s.mul(M.cell);
      // Piksel względem drobiny [px]; smuga za drobiną wzdłuż ruchu kamery (drobina jedzie w −v na ekranie).
      const d = g.sub(ci).sub(vec2(h1, h2).mul(0.6).add(0.2)).mul(cellPx).toVar();
      const seg = U.camVel.mul(s).mul(M.exposure).mul(h2.mul(0.7).add(0.65)).toVar();
      const ss = max(dot(seg, seg), 1e-4);
      const kk = clamp(dot(d, seg).div(ss), 0.0, 1.0);
      const dist = length(d.sub(seg.mul(kk)));
      const r = h3.mul(0.9).add(0.7);
      const segLen = length(seg);
      const on = float(1.0).sub(smoothstep(M.occ * 0.9, M.occ, h0)).mul(smoothstep(30.0, 70.0, cellPx));
      const q = dist.div(r);
      const b = exp(q.mul(q).negate()).mul(r.div(r.add(segLen.mul(0.12)))).mul(on).mul(h3.mul(0.6).add(0.4));
      return vec4(vec3(0.62, 0.72, 0.9).mul(b).mul(M.gain).mul(U.dust), 1.0);
    })();
    this.motes = this._add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), 100);
  }

  // ── klatka ──────────────────────────────────────────────────────────────────────────────────────
  /**
   * Kadr z widoku klatki (ZoneView.createViewState): kamera [ly, osie strefy], zoom [px CSS / ly], czas strefy [s],
   * statek, floty, eksploracja, warunki przy statku. `w`, `h` — kanwa [px CSS], `dpr` — px bufora na px CSS.
   */
  update(view, w, h, dpr) {
    const U = this.U;
    const C = this._cam;
    const t = Number(view.time) || 0;
    // dt z zegara strefy (cofnięcie albo pierwsza klatka = 0; przycięte jak w demie do 0,05 s)
    let dt = Number.isFinite(C.t) ? t - C.t : 0;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;
    C.t = t;
    // JEDNOSTKA EKRANU STREFY (`view.unit` — wysokość okna / 720, src/render/zoneScreen.js): obraz liczy w px LOGICZNYCH
    // (zoom i kadr ÷ jednostka, px bufora na px logiczny × jednostka) — rozmiary w px (gwiazdy, okręty, szyk, linie) rosną z oknem
    const unit = Number(view.unit) > 0 ? Number(view.unit) : 1;
    const z = Math.max(1e-3, Number(view.zoom) || 190) / unit;
    const cx = Number(view.camX) || 0;
    const cy = Number(view.camY) || 0;
    if (!C.init) { C.x = cx; C.y = cy; C.vx = 0; C.vy = 0; C.init = true; }
    if (dt > 0) {
      const kv = 1 - Math.exp(-dt * CAM_VEL.rate);
      const vx = Math.max(-CAM_VEL.max, Math.min(CAM_VEL.max, (cx - C.x) / dt));
      const vy = Math.max(-CAM_VEL.max, Math.min(CAM_VEL.max, (cy - C.y) / dt));
      C.vx += (vx - C.vx) * kv;
      C.vy += (vy - C.vy) * kv;
    }
    C.x = cx;
    C.y = cy;
    // kadr z widoku (viewW / viewH, px CSS) — inaczej rozmiar kanwy Core3D
    if (view.viewW > 0 && view.viewH > 0) { w = view.viewW; h = view.viewH; }
    w /= unit;
    h /= unit;
    const cam = this.camera;
    const hw = w / 2 / z;
    const hh = h / 2 / z;
    this._halfW = hw;
    this._halfH = hh;
    cam.left = -hw;
    cam.right = hw;
    cam.top = hh;
    cam.bottom = -hh;
    cam.position.set(cx, -cy, 10);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    U.pxPerLy.value = z;
    U.dpr.value = dpr * unit;
    U.time.value = t;
    U.screenW.value = w;
    U.screenH.value = h;
    U.cam.value.set(cx, cy);
    U.camVel.value.set(C.vx, C.vy);
    const nebula = Number(view.nebula) || 0;
    const storm = Number(view.storm) || 0;
    U.dust.value = (1 + 2.2 * nebula + 3 * storm) * this.mul.dust;
    U.layersGain.value = this.mul.layers;
    // Ośrodek: pełny w locie, przygaszony na mapie sektora (czytelność).
    U.ismGain.value = (0.25 + 0.75 * Math.min(1, Math.max(0, (z - 15) / 80))) * this.mul.ism;
    // Szlaki: wyraźne na mapie sektora, przygaszone z bliska (lot) — krycie × 0,55 jak materiał dema.
    U.lanesGain.value = (0.6 - 0.42 * Math.min(1, Math.max(0, (z - 20) / 120))) * 0.55;
    // px BUFORA na ly = zoom logiczny × (px bufora na px logiczny) — niezależne od jednostki ekranu
    U.cloudLod.value = Math.log2(CLOUD_NOISE.size / (z * Math.max(0.25, U.dpr.value)));
    U.selected.value = Number.isFinite(view.selected) ? view.selected : -1;
    this.setExploration(view.explore);
    this._updateStorms(dt, t, cx, cy);
    this.fleets.update(dt, t, view, z, cx, cy, hw, hh);
    return dt;
  }

  /** Obrazy tła: tło galaktyki i warianty mgławic (indeksy NEBULA_VARIANTS) — pliki albo cele wypieku. */
  setTextures(bg, nebulae) {
    this._bgBase.value = bg;
    for (const n of this._nebBases) n.base.value = nebulae[n.v];
  }

  /** Kafle szumu chmur (tekstury skonfigurowane `configureCloudNoiseTexture`). */
  setCloudNoise(a, b, c) {
    this._noiseA.value = a;
    this._noiseB.value = b;
    if (c) this._noiseC.value = c;
  }

  dispose() {
    for (const m of this.meshes) {
      m.geometry?.dispose();
      m.material?.dispose();
    }
    this.fleets.dispose();
  }
}

/** Tekstura zastępcza 1 × 1 (czerń sRGB, filtr liniowy; tło — lustrzane zawijanie jak plik tła). */
function placeholderTexture(mirror) {
  const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  if (mirror) { t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.MirroredRepeatWrapping; }
  t.needsUpdate = true;
  return t;
}

// Krok 0 / 1 z długości odcinka [px] (zdegenerowany odcinek — bez rysunku).
const step01 = (len) => smoothstep(0.01, 0.02, len);
