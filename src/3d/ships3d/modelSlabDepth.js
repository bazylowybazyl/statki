// ============================================================
// Głębia modeli 3D w passie ortho gry 2D (opcje „Statki 3D” / „Bronie 3D”, 2026-09-30).
//
// Kamera statków patrzy prosto w dół (ortho), więc wysokość bryły nie zmienia obrazu — zmienia tylko
// kolejność głębi. Model ma prawdziwą bryłę (światło, cienie, odblaski), ale GŁĘBIĘ zapisuje w cienkiej
// warstwie z: z_mapped = mix(lo, hi, (z − zb) / (zt − zb)) — kolejność wewnątrz bryły zostaje (odwzorowanie
// monotoniczne), a względem reszty sceny model leży tam, gdzie w 2D leżała skóra sprite'a:
//   • kadłub [−10,4; −5,3] — pod strugą i poświatą dysz MAIN (z = −5; w 2D wystają spod sprite'a przy
//     rufie), skórami sprite'ów (z = 0), poświatą na poszyciu (z = 2), pociskami i efektami (z = 14–15);
//     nad skałami pasa (szczyt skały PLAY ≤ −0,45 r, r ≥ 40 → z ≤ ~−11) i płatami mgły (z ≤ −200);
//   • wieże na modelu [−4,6; −0,4] — zawsze nad pokładem swojego kadłuba;
//   • wieże na sprite'ach [0,05; 1,8] — nad skórą sprite'a, pod efektami;
//   • dysze SIDE (thrusterBatch3D.js, 2026-10-07) na modelu [−4,9; −0,6], na sprite'ach [0,04; 1,4] — nad kadłubem,
//     nad płomieniem SIDE (z = −5: płomień wychodzi spod dzwonu), pod efektami.
// Warstwa per obiekt: userData.slab = Vector4(zb, zt, lo, hi) (z świata; uniform().onObjectUpdate); partie wież
// (turretBatch3D.js) — per instancja, węzeł vec4 z rekordu wieży.
// PRECYZJA (2026-12-03, kamera pochylona — okręty z Blendera): bufor głębi jest zmiennoprzecinkowy (depth24plus = float32
// w Dawn), więc krok głębi w świecie = odległość od płaszczyzny NEAR × 2⁻²⁴…2⁻²³, a nie zakres / 2²⁴. Przy kamerze passów
// na wysokości 150 000 j. z near = 1 płaszczyzna gry leży 150 000 j. od near: krok ~0,012 j., do tego z widoku liczone we
// float32 o tej wielkości ma krok 1 / 64 j. — kadłub w warstwie 5,1 j. dostawał ~210–330 stopni na CAŁĄ wysokość modelu
// (Bellator 201 j. → ~0,6–0,9 j. wysokości na stopień): szkielet i płyty pancerza bliżej niż to walczyły o piksel
// schodkami, które migotały z ruchem. Dlatego:
//   • Core3D w passach gry (ortho, tarcze) przysuwa near kamery ortho do płaszczyzny gry (`orthoGameNear` — kilkanaście
//     wysokości kadru, więc krok głębi maleje razem z pikselem) i podaje tu głębię płaszczyzny z = 0 i jej przyrost na
//     jednostkę z (`setModelSlabDepthPlane`), policzone na CPU w double;
//   • materiał liczy głębię WPROST: głębia = D0 + z_warstwy · Dz — bez z widoku o wielkości 150 000 we float32.
// Krok głębi kadłuba: ~(odległość near od płaszczyzny) × 1,2e-7 j. — przy zoomie 1,5 (kadr 960 j.) ~0,0014 j., tysiące
// stopni na warstwę. Poza passami gry Core3D (kamery 3D, cień, rozgrzewka, dema) — dawny wzór przez macierz rzutu.
// ============================================================
import * as THREE from 'three/webgpu';
import { Fn, uniform, positionWorld, positionView, cameraProjectionMatrix, vec4, float, clamp, mix, max, select, renderGroup } from 'three/tsl';

export const SLAB_HULL = Object.freeze({ lo: -10.4, hi: -5.3 });
// Holownik serwisowy ze statkiem na pokładzie (src/game/serviceTugGame.js): holownik w dolnej części pasma kadłubów,
// statek w górnej — bryły leżą na sobie zamiast przenikać się w tym samym paśmie.
export const SLAB_HULL_UNDER = Object.freeze({ lo: -10.4, hi: -8.1 });
export const SLAB_HULL_OVER = Object.freeze({ lo: -7.9, hi: -5.3 });
export const SLAB_TURRET_ON_MODEL = Object.freeze({ lo: -4.6, hi: -0.4 });
export const SLAB_TURRET_ON_SPRITE = Object.freeze({ lo: 0.05, hi: 1.8 });
export const SLAB_NOZZLE_ON_MODEL = Object.freeze({ lo: -4.9, hi: -0.6 });
export const SLAB_NOZZLE_ON_SPRITE = Object.freeze({ lo: 0.04, hi: 1.4 });

const _default = new THREE.Vector4(-1, 1, SLAB_HULL.lo, SLAB_HULL.hi);

// Kamery 3D (perspektywa, src/game/game3D.js): warstwa wyłączona — model pisze prawdziwą głębię.
const uSlabOn = uniform(1);
// Węzeł przełącznika dla efektów, które piszą głębię w warstwie kadłuba (struga MAIN — mainExhaust3D.js).
export const modelSlabDepthOnNode = uSlabOn;
export function setModelSlabDepthOn(on) {
  uSlabOn.value = on ? 1 : 0;
}

// GŁĘBIA WPROST w passach gry Core3D: (D0, Dz, wł.) — głębia punktu o z świata = D0 + z · Dz (kamera ortho patrzy
// wzdłuż −z świata, ścięcie pochylenia nie rusza wiersza z macierzy rzutu). Ustawia Core3D przed renderem passa
// (`setModelSlabDepthPlane`); wł. = 0 poza passami gry (kamery 3D, mapa cienia, rozgrzewka, dema) — dawny wzór.
// Grupa renderu: wartość zmienia się między passami jednej klatki (jeden zapis na render(), nie na obiekt).
const uPlane = uniform(new THREE.Vector3(0, 0, 0)).setGroup(renderGroup);
/** Węzeł (D0, Dz, wł.) dla efektów piszących głębię w warstwie kadłuba (struga MAIN — mainExhaust3D.js). */
export const modelSlabDepthPlaneNode = uPlane;
/**
 * Głębia płaszczyzny z = 0 (`d0`) i przyrost głębi na jednostkę z świata (`dz`) kamery tego passa — liczone na CPU
 * w double; `on` = false wyłącza głębię wprost (materiał wraca do macierzy rzutu).
 */
export function setModelSlabDepthPlane(d0, dz, on = true) {
  if (on && Number.isFinite(d0) && Number.isFinite(dz)) uPlane.value.set(d0, dz, 1);
  else uPlane.value.set(0, 0, 0);
}
/** Para (d0, dz) z kamery ortho three patrzącej w dół (WebGPU: głębia 0…1): głębia(z) = P[2][2] · (z − camZ) + P[2][3]. */
export function orthoDepthPlane(camera, out = { d0: 0, dz: 0 }) {
  const e = camera.projectionMatrix.elements;
  out.dz = e[10];
  out.d0 = e[14] - e[10] * camera.position.z;
  return out;
}
/** Głębia z świata `zm` w warstwie: wprost (passy gry) albo przez macierz rzutu z przesuniętym z widoku. */
export function slabDepthValue(zm, zw, on) {
  const zv = positionView.z.add(zm.sub(zw).mul(on));
  const clip = cameraProjectionMatrix.mul(vec4(positionView.x, positionView.y, zv, 1));
  const exact = uPlane.x.add(zm.mul(uPlane.y));
  return select(uPlane.z.mul(on).greaterThan(0.5), exact, clip.z.div(clip.w));
}

/**
 * Materiał zapisuje głębię w warstwie obiektu (userData.slab) albo z węzła `slab` (vec4: zb, zt, lo, hi).
 * `bias` (wnętrze ran, 2026-12-08 — hullSkin3D.js, tylne ściany poszycia): { slab, real } — powierzchnia odsunięta od
 * kamery o `slab` j. w warstwie (passy gry; cała wysokość modelu to ~5 j. warstwy) albo o `real` j. prawdziwej głębi
 * (kamery 3D) — tylna ściana na tej samej głębokości co przednia (kopia tyłem płyty otwartej) przegrywa z nią.
 */
export function applyModelSlabDepth(mat, slab = null, bias = null) {
  const uSlab = slab || uniform(new THREE.Vector4()).onObjectUpdate(({ object }) => object?.userData?.slab || _default);
  const bSlab = bias ? Number(bias.slab) || 0 : 0;
  const bReal = bias ? Number(bias.real) || 0 : 0;
  mat.depthNode = Fn(() => {
    const zw = positionWorld.z;
    const t = clamp(zw.sub(uSlab.x).div(max(uSlab.y.sub(uSlab.x), 1e-3)), 0, 1);
    const zm0 = mix(uSlab.z, uSlab.w, t);
    if (!bias) {
      // kamera ortho patrzy wzdłuż −z świata: przesunięcie z świata = przesunięcie z widoku
      return slabDepthValue(zm0, zw, uSlabOn);
    }
    // warstwa: z niżej = dalej od kamery patrzącej w dół; prawdziwa głębia (warstwa wył.): z widoku dalej o `real`
    const zm = zm0.sub(float(bSlab).mul(uSlabOn));
    const zv = positionView.z.add(zm.sub(zw).mul(uSlabOn)).sub(float(bReal).mul(float(1).sub(uSlabOn)));
    const clip = cameraProjectionMatrix.mul(vec4(positionView.x, positionView.y, zv, 1));
    const exact = uPlane.x.add(zm.mul(uPlane.y));
    return select(uPlane.z.mul(uSlabOn).greaterThan(0.5), exact, clip.z.div(clip.w));
  })();
  return mat;
}

/** Warstwa z dla obiektu: zb, zt — zakres z świata bryły; slab — SLAB_*. */
export function setSlab(v, zb, zt, slab) {
  v.set(zb, Math.max(zt, zb + 1e-3), slab.lo, slab.hi);
  return v;
}
