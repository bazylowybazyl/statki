// Lot Bellatorem nad miastem — SKÓRA BUDYNKÓW NA WOKSELACH (etap 2: strzelanie i zniszczenia, własny renderer dema).
//
// Pięć widoków każdego modelu (z góry i z czterech boków, rzut prostokątny w układzie MODELU: X, Y rzutu, Z w górę)
// wypieczonych RAZ pod kurtyną do DWÓCH atlasów RGBA8 o tym samym układzie prostokątów: A — rgb albedo × mix(1, AO,
// AO_WAGA) z tekstur modelu (bez światła), a — szorstkość z mapy ORM (odbicie nieba na gładkich szybach jak w materiale
// budowli); B — rgb emisja × emisjaSkala / EMISJA_MAX (barwa świateł: okna, neony). Woksel budynku bierze barwę ściany
// z widoku wzdłuż jej normalnej w spoczynku, po pozycji w spoczynku (rzut pudełkowy, `wokseleObraz.js`), więc z kamery
// lotu (40°) widać fasady, okna i dach jak na bryle GLB, a przełomy (ściany, które w spoczynku miały sąsiada) są betonem.
//
// Układ widoku k (kamera ortho patrzy wzdłuż −normalnej, w górę +Z, dla dachu +Y): współrzędne kamery (xc, yc) z pozycji
// modelu P: dach (P.x, P.y), +X (P.y, P.z), −X (−P.y, P.z), +Y (−P.x, P.z), −Y (P.x, P.z). Atlas: u = Au · xc + Bu,
// v = Av · yc + Bv (v od GÓRNEGO wiersza celu — pułapka 4), cztery liczby na widok w `dane` (6 vec4 na model: 5 widoków
// i [emisjaSkala / EMISJA_MAX, 0, 0, 0]). Kamera widoku obejmuje CAŁY cel atlasu, a model trafia w swój prostokąt przez
// granice rzutu, więc ani viewport, ani scissor nie są potrzebne (konwencje osi y celu w WebGPU — bez zgadywania).
// Oba atlasy rysuje ten sam materiał wypieku (uniform `uTryb`: 0 — A, 1 — B), cele tego samego formatu: jeden pipeline
// na model.
import * as THREE from 'three/webgpu';
import { float, mix, texture, uv, vec3, vec4, min, uniform } from 'three/tsl';
import { AO_WAGA } from '../budynki-miasta/ccg.js';

/** Bok atlasu [teksele] i najmniejsza gęstość [m na teksel]. */
export const ATLAS_SKORY = Object.freeze({ bok: 4096, tekselMin: 0.6, margines: 2 });
/** Emisja w atlasie B: rgb = emisja × emisjaSkala / EMISJA_MAX (8 bitów, ucięte do 1). */
export const EMISJA_MAX = 24;
/** Widoki: dach, +X, −X, +Y, −Y. */
export const WIDOKI = Object.freeze(['dach', '+x', '-x', '+y', '-y']);
/** vec4 na model w `dane`: 5 widoków i jeden z liczbami modelu. */
export const VEC4_NA_MODEL = 6;

/** Wymiary widoku k (szerokość wzdłuż xc, wysokość wzdłuż yc) [m] z pudła modelu. */
function wymiaryWidoku(k, p) {
  const W = p.max[0] - p.min[0], D = p.max[1] - p.min[1], H = p.max[2] - p.min[2];
  if (k === 0) return [W, D];
  if (k === 1 || k === 2) return [D, H];
  return [W, H];
}
/** Zakres współrzędnych kamery widoku k: [xc0, xc1, yc0, yc1]. */
function zakresWidoku(k, p) {
  const [x0, y0, z0] = p.min, [x1, y1, z1] = p.max;
  if (k === 0) return [x0, x1, y0, y1];
  if (k === 1) return [y0, y1, z0, z1];
  if (k === 2) return [-y1, -y0, z0, z1];
  if (k === 3) return [-x1, -x0, z0, z1];
  return [x0, x1, z0, z1];
}

/**
 * Pakowanie półkowe prostokątów widoków w kwadrat `bok` przy gęstości t [m / teksel]: { rect: [[u0, v0, du, dv] × 5] na
 * model, wysokosc } albo null, gdy się nie mieści. Czysta funkcja (test w Node).
 */
export function spakujWidoki(pudla, t, bok = ATLAS_SKORY.bok, margines = ATLAS_SKORY.margines) {
  const lista = [];
  pudla.forEach((p, m) => {
    for (let k = 0; k < 5; k++) {
      const [a, b] = wymiaryWidoku(k, p);
      lista.push({ m, k, w: Math.max(2, Math.ceil(a / t)), h: Math.max(2, Math.ceil(b / t)) });
    }
  });
  lista.sort((p, q) => q.h - p.h || q.w - p.w);
  const rect = pudla.map(() => new Array(5));
  let x = 0, y = 0, hPolki = 0;
  for (const e of lista) {
    if (e.w + 2 * margines > bok) return null;
    if (x + e.w + 2 * margines > bok) { y += hPolki; x = 0; hPolki = 0; }
    if (y + e.h + 2 * margines > bok) return null;
    rect[e.m][e.k] = [(x + margines) / bok, (y + margines) / bok, e.w / bok, e.h / bok];
    x += e.w + 2 * margines;
    hPolki = Math.max(hPolki, e.h + 2 * margines);
  }
  return { rect, wysokosc: y + hPolki };
}

/** Najmniejsza gęstość (krok 0,1 m / teksel od `tekselMin`), przy której wszystkie widoki mieszczą się w atlasie. */
export function dobierzGestosc(pudla, bok = ATLAS_SKORY.bok) {
  for (let t = ATLAS_SKORY.tekselMin; t < 20; t = +(t + 0.1).toFixed(2)) {
    const r = spakujWidoki(pudla, t, bok);
    if (r) return { t, ...r };
  }
  throw new Error('skóra budynków: widoki nie mieszczą się w atlasie');
}

/** Liczby widoku do shadera: u = Au · xc + Bu, v = Av · yc + Bv (v od górnego wiersza). */
export function afinWidoku(k, p, rect) {
  const [a0, a1, b0, b1] = zakresWidoku(k, p);
  const [u0, v0, du, dv] = rect;
  const Au = du / (a1 - a0), Av = -dv / (b1 - b0);
  return [Au, u0 - Au * a0, Av, v0 - Av * b1];
}

/** Ustawia kamerę ortho widoku k modelu o pudle p tak, by model trafił w prostokąt `rect` atlasu (kamera na cały cel). */
function kameraWidoku(kam, k, p, rect) {
  const [a0, a1, b0, b1] = zakresWidoku(k, p);
  const [u0, v0, du, dv] = rect;
  // granice kamery na CAŁY cel: model [a0, a1] × [b0, b1] ląduje w prostokącie (u0, v0, du, dv), v od góry
  const sx = (a1 - a0) / du, sy = (b1 - b0) / dv;
  kam.left = a0 - u0 * sx; kam.right = kam.left + sx;
  kam.top = b1 + v0 * sy; kam.bottom = kam.top - sy;
  const zasieg = Math.max(p.max[0] - p.min[0], p.max[1] - p.min[1], p.max[2] - p.min[2]) + 20;
  if (k === 0) { kam.position.set(0, 0, p.max[2] + 10); kam.up.set(0, 1, 0); kam.lookAt(0, 0, p.min[2]); }
  else if (k === 1) { kam.position.set(p.max[0] + 10, 0, 0); kam.up.set(0, 0, 1); kam.lookAt(p.min[0], 0, 0); }
  else if (k === 2) { kam.position.set(p.min[0] - 10, 0, 0); kam.up.set(0, 0, 1); kam.lookAt(p.max[0], 0, 0); }
  else if (k === 3) { kam.position.set(0, p.max[1] + 10, 0); kam.up.set(0, 0, 1); kam.lookAt(0, p.min[1], 0); }
  else { kam.position.set(0, p.min[1] - 10, 0); kam.up.set(0, 0, 1); kam.lookAt(0, p.max[1], 0); }
  kam.near = 1;
  kam.far = zasieg + 40;
  kam.updateProjectionMatrix();
  kam.updateMatrixWorld();
}

/**
 * Wypiek atlasu skóry pod kurtyną: materiały wypieku kompilują się razem (compileAsync na celu atlasu), potem po pięć
 * rysunków na model. modele: [{ nazwa, geo (BufferGeometry modelu: position, uv, index — układ modelu, Z w górę),
 * tekstury { albedo, emisja, orm }, raport }]. Wynik: { tekstura, rt, gestosc [m / teksel], dane:
 * Float32Array(VEC4_NA_MODEL · 4 · modele), slot: Map(nazwa → numer), pudla: [{ min, max }] }.
 * `kompiluj(renderer, scena, kamera)` — kompilacja na bieżącym celu (strona: `compileAsyncNaCelu`).
 */
export async function wypieczSkore(renderer, modele, kompiluj) {
  const pudla = modele.map((m) => {
    if (!m.geo.boundingBox) m.geo.computeBoundingBox();
    const b = m.geo.boundingBox;
    // pudło z zapasem pół metra: krawędź bryły nie wypada na brzeg prostokąta (filtrowanie)
    return { min: [b.min.x - 0.5, b.min.y - 0.5, Math.min(0, b.min.z)], max: [b.max.x + 0.5, b.max.y + 0.5, b.max.z + 0.5] };
  });
  const pak = dobierzGestosc(pudla);
  const bok = ATLAS_SKORY.bok;
  const nowyCel = (nazwa) => {
    const rt = new THREE.RenderTarget(bok, bok, { depthBuffer: true, type: THREE.UnsignedByteType });
    rt.texture.name = nazwa;
    rt.texture.generateMipmaps = false;
    rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
    rt.texture.magFilter = THREE.LinearFilter;
    rt.texture.anisotropy = 4;
    return rt;
  };
  const rt = nowyCel('skóra budynków — albedo i szorstkość (atlas A)');
  const rtE = nowyCel('skóra budynków — emisja (atlas B)');
  const uTryb = uniform(0).setName('uSkoraWypiekTryb');
  const scena = new THREE.Scene();
  const kam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  const dane = new Float32Array(VEC4_NA_MODEL * 4 * modele.length);
  const slot = new Map();
  const siatki = modele.map((m, mi) => {
    slot.set(m.nazwa, mi);
    const T = m.tekstury;
    const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    mat.name = `skóra wokseli — wypiek ${m.nazwa}`;
    const t = uv();
    const alb = texture(T.albedo, t), em = texture(T.emisja, t), orm = texture(T.orm, t);
    const kol = alb.rgb.mul(mix(float(1), orm.r, AO_WAGA));
    const skala = Number.isFinite(m.raport?.emisjaSkala) ? m.raport.emisjaSkala : 20;
    const swiatla = min(em.rgb.mul(skala / EMISJA_MAX), vec3(1));
    // tryb 0 albo 1 (uniform): mieszanie zamiast gałęzi — obie próbki zawsze, jeden graf
    mat.outputNode = mix(vec4(kol, orm.g), vec4(swiatla, 1), uTryb);
    mat.blending = THREE.NoBlending;
    const s = new THREE.Mesh(m.geo, mat);
    s.frustumCulled = false;
    s.name = mat.name;
    scena.add(s);
    dane[(VEC4_NA_MODEL * mi + 5) * 4] = skala / EMISJA_MAX;
    return s;
  });
  const poprzedni = renderer.getRenderTarget();
  const clearC = renderer.getClearColor(new THREE.Color()), clearA = renderer.getClearAlpha();
  const ac = renderer.autoClear;
  try {
    renderer.setRenderTarget(rt);
    kameraWidoku(kam, 0, pudla[0], pak.rect[0][0]);
    await kompiluj(renderer, scena, kam);
    renderer.setClearColor(new THREE.Color(0, 0, 0), 0);
    for (const [t, cel] of [[0, rt], [1, rtE]]) {
      uTryb.value = t;
      renderer.setRenderTarget(cel);
      renderer.autoClear = true;
      renderer.clear();
      renderer.autoClear = false;
      for (const s of siatki) s.visible = false;
      modele.forEach((m, mi) => {
        siatki[mi].visible = true;
        const p = pudla[mi];
        for (let k = 0; k < 5; k++) {
          const rect = pak.rect[mi][k];
          kameraWidoku(kam, k, p, rect);
          cel.texture.generateMipmaps = mi === modele.length - 1 && k === 4;   // mipmapy raz, po ostatnim widoku
          renderer.render(scena, kam);
          if (t === 0) dane.set(afinWidoku(k, p, rect), (VEC4_NA_MODEL * mi + k) * 4);
        }
        siatki[mi].visible = false;
      });
    }
  } finally {
    renderer.autoClear = ac;
    renderer.setClearColor(clearC, clearA);
    renderer.setRenderTarget(poprzedni);
    for (const s of siatki) s.material.dispose();
  }
  return { tekstura: rt.texture, teksturaEmisji: rtE.texture, rt, rtE, gestosc: pak.t, dane, slot, pudla, wysokoscAtlasu: pak.wysokosc };
}
