// src/3d/zoneFx/zoneFxGame.js
//
// EFEKTY PRZEJŚĆ STREFY W GRZE — wpięcie nakładki (`ZoneFxOverlay`) w Core3D, oba tryby renderu (strona w trybie off
// i worker renderu: ten sam moduł na tym Core3D, który rysuje). Stan przejścia przychodzi stykiem, który już jest:
// `RenderWorld.zoneTransition` (off — `ZONE_PAGE.transition`, worker — lustro bloku `zone`); pola płaskie, zakrycie
// `cover` liczy gra. Moduł niczego nie przełącza — rysuje według rekordu.
//
//   • NAD SCENĄ UKŁADU (także pole bitwy): siatka pełnoekranowa w scenie Core3D na warstwie passa FG (ostatni pass
//     sceny — pod bloomem gry), refrakcja — siatka na warstwie DIST (`FX_DISTORT_LAYER`, zgłaszana co klatkę z kroku
//     `Core3D.fx`). Widok: statek z pozy renderu (`RenderWorld.playerPose`), kurs = kąt statku, kadr z obrotem kamery.
//   • NAD SCENĄ STREFY: te same materiały na siatkach w scenie strefy (`ZoneImage.scene`) — `zoneFrame(view, …)` przed
//     `Core3D.renderZone`; refrakcję rysuje zaczep `Core3D.zoneDistortActive` (siatka sceny strefy na warstwie DIST).
//     Widok: statek i kamera z widoku klatki strefy; KOTWICA = najbliższy statkowi układ (gwiazda wylotu, celu, mapy)
//     albo — w przechwyceniu — środek odcinka Atlas – najbliższa flota w pościgu.
//
// Jeden egzemplarz nakładki (jeden graf), jeden zestaw uniformów: w klatce rysuje się albo układ, albo strefa. Siatki
// są ukryte poza przejściem (zero rysunków) i rozgrzane w rejestrze `Core3D.warmup` (0 pipeline'ów synchronicznych).
// Bez alokacji w klatce, bez `window`, DOM i `Math.random`; czas efektu = `t` rekordu przejścia.
import * as THREE from 'three/webgpu';
import { RenderWorld } from '../../render/renderWorld.js';
import { cameraRoll } from '../viewRoll.js';
import { FX_DISTORT_LAYER } from '../fx/fxFrame.js';
import { ZoneFxOverlay } from './zoneFxOverlay.js';
import { zoneFxLook, newZoneFxLook, ZONE_FX_TINT, ZONE_FX_STAR_TINT } from './zoneFxLook.js';

/** Warstwa passa FG Core3D (ostatni pass sceny). */
const FG_LAYER = 2;
/** Promień blasku gwiazdy układu [ly] × rozmiar klasy gwiazdy na mapie. */
export const ZONE_FX_GLARE_LY = 0.085;

/** Barwa zastępcza gwiazdy układu (liniowa), gdy gra jej nie podała, a strefa jeszcze nie rysowała. */
const WARM_STAR = Object.freeze({ r: ZONE_FX_STAR_TINT[0], g: ZONE_FX_STAR_TINT[1], b: ZONE_FX_STAR_TINT[2] });

/** Rekord przejścia z barwą LINIOWĄ (gra podaje barwę sRGB 0…1 z '#rrggbb'; biel = „bez barwy”). */
function linearRecord(dst, src, star) {
  dst.kind = src.kind;
  dst.phase = src.phase;
  dst.u = src.u;
  dst.t = src.t;
  dst.seed = src.seed;
  dst.cover = src.cover;
  const white = src.tintR > 0.995 && src.tintG > 0.995 && src.tintB > 0.995;
  const none = !(src.tintR > 0 || src.tintG > 0 || src.tintB > 0);
  if (white || none) {
    // bez barwy z gry: barwa gwiazdy-kotwicy (strefa) albo biel-błękit skoku
    dst.tintR = star ? star.r : ZONE_FX_TINT[0];
    dst.tintG = star ? star.g : ZONE_FX_TINT[1];
    dst.tintB = star ? star.b : ZONE_FX_TINT[2];
  } else {
    dst.tintR = Math.pow(src.tintR, 2.2);
    dst.tintG = Math.pow(src.tintG, 2.2);
    dst.tintB = Math.pow(src.tintB, 2.2);
  }
  return dst;
}

/**
 * Wpięcie efektów przejść w Core3D. `core` — Core3D z gotowym urządzeniem (scena, rejestr rozgrzewki, klatka efektów).
 */
export function createZoneFxGame(core) {
  const fx = new ZoneFxOverlay();
  const look = newZoneFxLook();
  const rec = { kind: 'none', phase: 'none', u: 0, t: 0, seed: 0, cover: 0, tintR: 1, tintG: 1, tintB: 1 };
  const view = { width: 1, height: 1, pxScale: 1, shipX: 0, shipY: 0, anchorX: 0, anchorY: 0, dirX: 0, dirY: -1, starX: 0, starY: 0, starRadius: 0, seed: 0 };
  const star = { r: 1, g: 1, b: 1, x: 0, y: 0, size: 1, index: -1 };
  /** Barwa gwiazdy układu strony (liniowa) — z ostatniej klatki strefy; bez niej ciepła biel. */
  const pageStar = { on: false, r: 1, g: 1, b: 1 };

  const quad = () => new THREE.PlaneGeometry(2, 2);
  const distMesh = (name) => {
    const m = new THREE.Mesh(quad(), fx.createDistortMaterial());
    m.name = name;
    m.frustumCulled = false;
    m.renderOrder = 100000;
    m.layers.set(FX_DISTORT_LAYER);
    m.visible = false;
    return m;
  };

  const G = {
    fx, look,
    /** A/B narzędzi: false — nakładka nie rysuje (zakrycie liczy gra dalej). */
    enabled: true,
    sysMesh: fx.createMesh(),
    sysDist: distMesh('ZoneFx:refrakcja-uklad'),
    zoneMesh: null,
    zoneDist: null,
    stars: null,
    stats: { systemFrames: 0, zoneFrames: 0, distort: 0 },

    /** Scena strefy: siatki nakładki i refrakcji w scenie obrazu strefy + tabela gwiazd układów (kotwice). */
    attachZone(img) {
      if (G.zoneMesh || !img || !img.scene) return;
      G.zoneMesh = fx.createMesh();
      G.zoneDist = distMesh('ZoneFx:refrakcja-strefa');
      img.scene.add(G.zoneMesh);
      img.scene.add(G.zoneDist);
      // rozgrzewka sceny strefy bierze listę siatek obrazu (wpis „strefa: obraz” i `compileNow` przy wczesnym włączeniu)
      if (Array.isArray(img.meshes)) img.meshes.push(G.zoneMesh);
      if (core.warmup) {
        core.warmup.add({
          name: 'strefa: refrakcja przejść', objects: [G.zoneDist], camera: img.camera, scene: img.scene,
          layer: FX_DISTORT_LAYER, ortho: true, phase: 'loading'
        });
      }
      // gwiazdy układów z atrybutów obrazu: (x, y, rozmiar klasy, indeks układu) i barwa liniowa — bez towarzyszy
      const geo = img.stars && img.stars.geometry;
      const A = geo && geo.getAttribute('sA');
      const C = geo && geo.getAttribute('sC');
      if (A && C && img.starSys) {
        const n = img.starSys.length;
        const t = new Float32Array(n * 6);
        let k = 0;
        let last = -1;
        for (let i = 0; i < n; i++) {
          if (img.starSys[i] === last) continue;
          last = img.starSys[i];
          t[k * 6] = A.array[i * 4];
          t[k * 6 + 1] = A.array[i * 4 + 1];
          t[k * 6 + 2] = A.array[i * 4 + 2];
          t[k * 6 + 3] = C.array[i * 4];
          t[k * 6 + 4] = C.array[i * 4 + 1];
          t[k * 6 + 5] = C.array[i * 4 + 2];
          k++;
        }
        G.stars = { n: k, t };
      }
    },

    /** Wczesne włączenie strefy (przed końcem kolejki rozgrzewki): budowa refrakcji strefy teraz, pipeline w tle. */
    warmNow(img) {
      if (!G.zoneDist || !core.warmup || typeof core.warmup.compileNow !== 'function') return;
      core.warmup.compileNow([G.zoneDist], { camera: img.camera, scene: img.scene, layer: FX_DISTORT_LAYER, ortho: true });
    },

    /** Najbliższy punktowi (x, y) układ → `star` (false — brak tabeli). */
    _nearestStar(x, y) {
      const S = G.stars;
      if (!S) { star.index = -1; return false; }
      let best = -1;
      let bd = Infinity;
      const t = S.t;
      for (let i = 0; i < S.n; i++) {
        const dx = t[i * 6] - x;
        const dy = t[i * 6 + 1] - y;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = i; }
      }
      if (best < 0) { star.index = -1; return false; }
      star.index = best;
      star.x = t[best * 6];
      star.y = t[best * 6 + 1];
      star.size = t[best * 6 + 2];
      star.r = t[best * 6 + 3];
      star.g = t[best * 6 + 4];
      star.b = t[best * 6 + 5];
      return true;
    },

    _hide() {
      if (G.sysMesh.visible) G.sysMesh.visible = false;
      if (G.zoneMesh && G.zoneMesh.visible) G.zoneMesh.visible = false;
      if (G.sysDist.visible) G.sysDist.visible = false;
      if (G.zoneDist && G.zoneDist.visible) G.zoneDist.visible = false;
    },

    /**
     * Klatka nad sceną STREFY (przed `Core3D.renderZone`): `v` — widok klatki strefy, `w` / `h` — kadr [px CSS],
     * `pxScale` — px bufora na px CSS. Zwraca, czy refrakcja ma zawartość (zaczep `Core3D.zoneDistortActive`).
     */
    zoneFrame(v, w, h, pxScale) {
      const tr = RenderWorld.zoneTransition;
      if (!G.enabled || !G.zoneMesh || !tr || tr.kind === 'none' || !v) { G._hide(); return false; }
      const W = v.viewW > 0 ? v.viewW : w;
      const H = v.viewH > 0 ? v.viewH : h;
      const z = v.zoom > 0 ? v.zoom : 190;
      const sh = v.ship;
      const hasStar = G._nearestStar(sh.x, sh.y);
      // barwa gwiazdy układu zapamiętana dla sceny układu (wylot zaczyna się nad nią, zanim strefa narysuje klatkę)
      if (hasStar) { pageStar.on = true; pageStar.r = star.r; pageStar.g = star.g; pageStar.b = star.b; }
      zoneFxLook(linearRecord(rec, tr, hasStar && tr.kind !== 'intercept' ? star : null), look);
      view.width = W;
      view.height = H;
      view.pxScale = pxScale;
      view.seed = tr.seed >>> 0;
      view.shipX = (sh.x - v.camX) * z + W * 0.5;
      view.shipY = (sh.y - v.camY) * z + H * 0.5;
      view.dirX = Math.cos(sh.heading);
      view.dirY = Math.sin(sh.heading);
      let ax = sh.x;
      let ay = sh.y;
      let glare = 0;
      if (tr.kind === 'intercept') {
        // punkt kontaktu: środek odcinka Atlas – najbliższa widoczna flota w pościgu
        let bd = Infinity;
        for (let i = 0; i < v.fleetCount; i++) {
          if (!(v.fleetChase[i] > 0) || !(v.fleetVisible[i] > 0)) continue;
          const dx = v.fleetX[i] - sh.x;
          const dy = v.fleetY[i] - sh.y;
          const d = dx * dx + dy * dy;
          if (d < bd) { bd = d; ax = (v.fleetX[i] + sh.x) * 0.5; ay = (v.fleetY[i] + sh.y) * 0.5; }
        }
      } else if (hasStar) {
        ax = star.x;
        ay = star.y;
        glare = ZONE_FX_GLARE_LY * star.size * z;
      }
      view.anchorX = (ax - v.camX) * z + W * 0.5;
      view.anchorY = (ay - v.camY) * z + H * 0.5;
      view.starX = view.anchorX;
      view.starY = view.anchorY;
      view.starRadius = glare;
      const on = fx.apply(look, view);
      G.sysMesh.visible = false;
      G.sysDist.visible = false;
      const dist = on && fx.distortActive(look);
      G.zoneDist.visible = dist;
      G.stats.zoneFrames++;
      if (dist) G.stats.distort++;
      return dist;
    },

    /** Klatka nad sceną UKŁADU (krok `Core3D.fx` — przed passami sceny). */
    systemFrame() {
      const tr = RenderWorld.zoneTransition;
      if (!G.enabled || !tr || tr.kind === 'none' || core.isFreePerspectiveCamera() || RenderWorld.splitScreenMode === true) { G._hide(); return; }
      // wylot i przylot: blask w barwie gwiazdy układu (z rekordu gry, a bez niej — zapamiętana z obrazu strefy albo ciepła biel)
      const boundary = tr.kind === 'depart' || tr.kind === 'arrive';
      zoneFxLook(linearRecord(rec, tr, boundary ? (pageStar.on ? pageStar : WARM_STAR) : null), look);
      const cam = core.activeCam1;
      const W = core._viewCssW();
      const H = core._viewCssH();
      const zoom = Math.max(1e-6, Number(cam && cam.zoom) || 1);
      const roll = cameraRoll(cam);
      const c = Math.cos(roll);
      const s = Math.sin(roll);
      const pose = RenderWorld.playerPose || RenderWorld.ship;
      const px = pose ? pose.x - cam.x : 0;
      const py = pose ? pose.y - cam.y : 0;
      const a = pose && Number.isFinite(pose.angle) ? pose.angle : -Math.PI / 2;
      const hx = Math.cos(a);
      const hy = Math.sin(a);
      view.width = W;
      view.height = H;
      view.pxScale = core.composerTarget ? core.composerTarget.width / Math.max(1, W) : 1;
      view.seed = tr.seed >>> 0;
      // ekran = R(−roll) · (świat − kamera) · zoom (osie gry, y w dół)
      view.shipX = W * 0.5 + (c * px + s * py) * zoom;
      view.shipY = H * 0.5 + (-s * px + c * py) * zoom;
      view.dirX = c * hx + s * hy;
      view.dirY = -s * hx + c * hy;
      view.anchorX = view.shipX;
      view.anchorY = view.shipY;
      // wylot i przylot: kotwica blasku = gwiazda układu na ekranie (zwykle daleko poza kadrem — blask nadchodzi i
      // schodzi od jej strony)
      const sun = boundary ? RenderWorld.sun : null;
      if (sun && Number.isFinite(sun.x) && Number.isFinite(sun.y)) {
        const sx = sun.x - cam.x;
        const sy = sun.y - cam.y;
        view.anchorX = W * 0.5 + (c * sx + s * sy) * zoom;
        view.anchorY = H * 0.5 + (-s * sx + c * sy) * zoom;
      }
      view.starX = view.anchorX;
      view.starY = view.anchorY;
      view.starRadius = 0;
      const on = fx.apply(look, view);
      if (G.zoneMesh) G.zoneMesh.visible = false;
      if (G.zoneDist) G.zoneDist.visible = false;
      const dist = on && fx.distortActive(look);
      G.sysDist.visible = dist;
      if (dist) core.setDistortLayerActive(true);
      G.stats.systemFrames++;
    }
  };

  // scena układu: nakładka w passie FG (pod bloomem), refrakcja na warstwie DIST
  G.sysMesh.layers.set(FG_LAYER);
  core.scene.add(G.sysMesh);
  core.scene.add(G.sysDist);
  if (core.warmup) {
    core.warmup.add({ name: 'strefa: efekty przejść', objects: [G.sysMesh], layer: FG_LAYER, phase: 'loading' });
    core.warmup.add({ name: 'strefa: refrakcja przejść (układ)', objects: [G.sysDist], layer: FX_DISTORT_LAYER, phase: 'loading' });
  }
  core.addFxStep({ name: 'strefa: efekty przejść', update: () => G.systemFrame() });
  return G;
}
