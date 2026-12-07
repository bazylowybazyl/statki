// Lot Bellatorem nad miastem — DALEKIE MIASTO: budowle generatora (lz, ccg) POZA oknem zabudowy jako pudła z atlasu skóry.
//
// Okno zabudowy (`dema/budynki-miasta/miasto.js`) rysuje pełne modele GLB do `okno.R` (najwyżej 7 km wokół gruntu
// w środku kadru); dalej przy oddaleniu miasto znikało (uwaga użytkownika 2026-12-06: „na oddaleniu dużo miasta się
// chowa”). Tu każda taka budowla to PUDŁO swojego modelu: ściana pudła bierze z atlasu skóry (`skoraBudynkow.js`: pięć
// widoków modelu — dach i cztery boki, rzut prostokątny; A — albedo i szorstkość, B — światła, alfa B = pokrycie) widok
// wzdłuż swojej normalnej, a piksel bez pokrycia odpada (alfa B < 0,5). Z daleka: sylwetka z każdej strony, okna, dach —
// atlas ma ~1 teksel na metr, więc przy zoomie ≤ ~1 px/m pudło jest tak ostre jak model. Światło jak skóra wokseli
// (`wokseleObraz.js`: odbicie nieba na gładkich szybach, światło nieba na ścianach, okna nocą). Jedna siatka instancji,
// jeden rysunek, bez cienia (mapa cienia i tak obejmuje tylko okno zabudowy).
//
// Wypełnienie przy każdym przeliczeniu okna (`miasto.poOknie`): pozycje z modelem w atlasie, poza oknem, bez schowanych
// (obudzone budynki rysują kawałki, zgaszone — nic).
import * as THREE from 'three/webgpu';
import {
  Fn, If, attribute, storage, uint, float, vec2, vec3, vec4, positionGeometry, normalGeometry, varyingProperty, texture,
  cameraViewMatrix, cameraWorldMatrix, positionViewDirection, normalize, reflect, dot, clamp, smoothstep, max, min, mix,
} from 'three/tsl';
import { NIEBO } from '../budynki-miasta/material.js';
import { SZKLO_CCG, GLADKOSC } from '../budynki-miasta/ccg.js';
import { EMISJA_MAX, VEC4_NA_MODEL } from './skoraBudynkow.js';

/** vec4 na model w danych pudeł: 5 afin widoków, [emisjaSkala / EMISJA_MAX, …], min pudła, max pudła. */
export const VEC4_DALEKIE = 8;
// rekord instancji: (x, y, cos, sin), (slot modelu, 0, 0, 0), (min pudła w układzie modelu, 0), (max pudła, 0)
const REK = 16;
/** Najwięcej pudeł na budynek (podest + wieże szablonu; nadmiarowe wieże — pudło całego modelu zamiast części). */
export const PUDLA_NA_BUDYNEK = 6;

/**
 * Pudła brył budynku z CZĘŚCI szablonu wokseli (`szablon.js`: podest i wieże — prostokąt kolumn i0…i1 × j0…j1, warstwy
 * kb…kt, komórka dx, róg siatki gx0, gy0 w układzie modelu): [minx, miny, minz, maxx, maxy, maxz] × pudło, najwyżej
 * PUDLA_NA_BUDYNEK; więcej części albo brak — null (pudło całego modelu). Wieża nad podestem ma własną wysokość, więc
 * z daleka budynek ma swoją bryłę, a nie płaski dach na wysokości najwyższej wieży. Czysta funkcja (test w Node).
 */
export function pudlaCzesci(sz) {
  const cz = sz?.czesci;
  if (!cz?.length || cz.length > PUDLA_NA_BUDYNEK) return null;
  const out = new Float32Array(6 * cz.length);
  cz.forEach((c, k) => {
    out.set([sz.gx0 + c.i0 * sz.dx, sz.gy0 + c.j0 * sz.dx, c.kb * sz.dx, sz.gx0 + (c.i1 + 1) * sz.dx, sz.gy0 + (c.j1 + 1) * sz.dx, (c.kt + 1) * sz.dx], 6 * k);
  });
  return out;
}

/**
 * Dane modeli do shadera: z atlasu skóry (`dane` — VEC4_NA_MODEL vec4 na model, `pudla` — { min, max }) VEC4_DALEKIE vec4
 * na model. Czysta funkcja (test w Node).
 */
export function daneModeliDalekich(atlas) {
  const M = atlas.pudla.length;
  const out = new Float32Array(VEC4_DALEKIE * 4 * M);
  for (let m = 0; m < M; m++) {
    out.set(atlas.dane.subarray(VEC4_NA_MODEL * 4 * m, VEC4_NA_MODEL * 4 * (m + 1)), VEC4_DALEKIE * 4 * m);
    const p = atlas.pudla[m];
    out.set([p.min[0], p.min[1], p.min[2], 0, p.max[0], p.max[1], p.max[2], 0], VEC4_DALEKIE * 4 * m + 4 * VEC4_NA_MODEL);
  }
  return out;
}

/**
 * Rekordy instancji pudeł: kandydaci `kand` (pary [indeks pozycji, slot modelu]), pozycje układu `P` ({ x, y, obrot }),
 * schowane `ukryta(i)`, okno (cx, cy, R) — tylko pozycje POZA oknem (d > R); pudła slotu `pudla[slot]` (6 liczb na pudło
 * w układzie modelu: min, max). Zapis do `dane` (REK floatów na instancję), wynik: liczba instancji. Czysta funkcja.
 */
export function wypelnijDalekie(dane, kand, P, ukryta, cx, cy, R, pudla) {
  const R2 = R * R;
  let n = 0;
  for (let q = 0; q < kand.length; q += 2) {
    const i = kand[q];
    if (ukryta(i)) continue;
    const p = P[i];
    const dx = p.x - cx, dy = p.y - cy;
    if (dx * dx + dy * dy <= R2) continue;
    const s = kand[q + 1], b = pudla[s], c = Math.cos(p.obrot), sn = Math.sin(p.obrot);
    for (let k = 0; k < b.length; k += 6) {
      const o = REK * n++;
      dane[o] = p.x; dane[o + 1] = p.y; dane[o + 2] = c; dane[o + 3] = sn;
      dane[o + 4] = s; dane[o + 5] = 0; dane[o + 6] = 0; dane[o + 7] = 0;
      dane[o + 8] = b[k]; dane[o + 9] = b[k + 1]; dane[o + 10] = b[k + 2]; dane[o + 11] = 0;
      dane[o + 12] = b[k + 3]; dane[o + 13] = b[k + 4]; dane[o + 14] = b[k + 5]; dane[o + 15] = 0;
    }
  }
  return n;
}

/**
 * o: { miasto (`zbudujMiasto` — uklad.pozycje, plikPozycji, czyUkryta, okno, poOknie), atlas (`wypieczSkore`), U
 * (uniformy materiałów miasta: uNoc, uZasilanie) }. Wynik: { siatka (do sceny), wypelnij(cx, cy, R), rozgrzewka() →
 * przywrócenie, stats() }.
 */
export function utworzDalekieMiasto({ miasto, atlas, U }) {
  const P = miasto.uklad.pozycje;
  const kandL = [];
  for (let i = 0; i < P.length; i++) {
    const plik = miasto.plikPozycji(i);
    const s = plik != null ? atlas.slot.get(plik) : undefined;
    if (s !== undefined) kandL.push(i, s);
  }
  const kand = Int32Array.from(kandL);
  const N = kand.length / 2;

  const aModele = new THREE.StorageInstancedBufferAttribute(daneModeliDalekich(atlas), 4);
  const wModele = storage(aModele, 'vec4', VEC4_DALEKIE * atlas.pudla.length).setName('dalekieMiastoModele').toReadOnly();
  // pudła slotów: do szablonu — pudło całego modelu, potem części (`ustawCzesci`)
  const pudla = atlas.pudla.map((p) => Float32Array.from([...p.min, ...p.max]));
  const dane = new Float32Array(REK * Math.max(2, N * PUDLA_NA_BUDYNEK));
  const bufor = new THREE.InstancedInterleavedBuffer(dane, REK, 1);
  const pudlo = new THREE.BoxGeometry(1, 1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = pudlo.index;
  geo.setAttribute('position', pudlo.attributes.position);
  geo.setAttribute('normal', pudlo.attributes.normal);
  geo.setAttribute('iPoz', new THREE.InterleavedBufferAttribute(bufor, 4, 0));
  geo.setAttribute('iMod', new THREE.InterleavedBufferAttribute(bufor, 4, 4));
  geo.setAttribute('iMin', new THREE.InterleavedBufferAttribute(bufor, 4, 8));
  geo.setAttribute('iMax', new THREE.InterleavedBufferAttribute(bufor, 4, 12));
  geo.instanceCount = 0;
  // AGENT: sfera i pudło z góry — renderer three przy `sortObjects` liczy `computeBoundingSphere` każdej geometrii przy
  // pierwszym rysunku; pozycje i tak przestawia wierzchołek
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(-1e7, -1e7, -1e7), new THREE.Vector3(1e7, 1e7, 1e7));

  const vP = varyingProperty('vec3', 'vDalP');          // pozycja w układzie modelu (atlas)
  const vNl = varyingProperty('vec3', 'vDalNl');        // normalna ściany w układzie modelu (wybór widoku)
  const vNw = varyingProperty('vec3', 'vDalNw');        // normalna w świecie (niebo)
  const vN = varyingProperty('vec3', 'vDalN');          // normalna w widoku (światło)
  const vSlot = varyingProperty('float', 'vDalSlot');
  const pozycja = Fn(() => {
    const ip = attribute('iPoz', 'vec4');
    const im = attribute('iMod', 'vec4');
    const mn = vec3(attribute('iMin', 'vec4').xyz).toVar('dalMin');
    const mx = vec3(attribute('iMax', 'vec4').xyz).toVar('dalMax');
    const Pm = vec3(mn.add(positionGeometry.add(0.5).mul(mx.sub(mn)))).toVar('dalPm');
    const c = ip.z, s = ip.w;
    const n = normalGeometry;
    const Nw = vec3(c.mul(n.x).sub(s.mul(n.y)), s.mul(n.x).add(c.mul(n.y)), n.z).toVar('dalNw');
    vP.assign(Pm);
    vNl.assign(n);
    vNw.assign(Nw);
    vN.assign(cameraViewMatrix.mul(vec4(Nw, 0)).xyz);
    vSlot.assign(im.x);
    return vec3(ip.x.add(c.mul(Pm.x)).sub(s.mul(Pm.y)), ip.y.add(s.mul(Pm.x)).add(c.mul(Pm.y)), Pm.z);
  })();
  // uv atlasu: widok wzdłuż normalnej ściany, współrzędne kamery widoku z pozycji w układzie modelu (`skoraBudynkow.js`:
  // dach (x, y), +X (y, z), −X (−y, z), +Y (−x, z), −Y (x, z)); zmienna przed próbkami (pochodne poza gałęziami)
  const uvAtlasu = Fn(() => {
    const n = vec3(vNl).toVar('dalN');
    const xc = float(vP.x).toVar('dalXc');
    const yc = float(vP.z).toVar('dalYc');
    const widok = uint(4).toVar('dalWidok');
    If(n.z.greaterThan(0.5), () => { yc.assign(vP.y); widok.assign(uint(0)); })
      .ElseIf(n.x.greaterThan(0.5), () => { xc.assign(vP.y); widok.assign(uint(1)); })
      .ElseIf(n.x.lessThan(-0.5), () => { xc.assign(vP.y.negate()); widok.assign(uint(2)); })
      .ElseIf(n.y.greaterThan(0.5), () => { xc.assign(vP.x.negate()); widok.assign(uint(3)); });
    const af = vec4(wModele.element(uint(vSlot.add(0.5)).mul(uint(VEC4_DALEKIE)).add(widok))).toVar('dalAf');
    return vec2(af.x.mul(xc).add(af.y), af.z.mul(yc).add(af.w));
  })().toVar('dalUv');
  const skora = vec4(texture(atlas.tekstura, uvAtlasu)).toVar('dalSkora');
  // światła ostrzej (przesunięcie mipmapy): cienkie neony z daleka nie uśredniają się w szarość jak w zwykłej próbce —
  // modele GLB rysują je jako cienką geometrię, która z daleka migocze kolorowymi pikselami
  const swiatla = vec4(texture(atlas.teksturaEmisji, uvAtlasu).bias(-1.5)).toVar('dalSwiatla');

  const mat = new THREE.MeshStandardNodeMaterial();
  mat.name = 'Dalekie miasto — pudła z atlasu skóry';
  mat.map = null;
  mat.positionNode = pozycja;
  mat.normalNode = normalize(vN);
  mat.colorNode = vec4(skora.rgb, 1);
  mat.opacityNode = swiatla.a;                          // pokrycie widoku: piksel bez modelu odpada
  mat.alphaTest = 0.5;
  mat.roughnessNode = clamp(skora.a, 0.04, 1.0);
  mat.metalnessNode = float(0);
  const uDzien = float(1).sub(U.uNoc);
  mat.emissiveNode = Fn(() => {
    // jak skóra wokseli (`wokseleObraz.js`): odbicie nieba na gładkich szybach i światło nieba za dnia, okna nocą
    const nw = vec3(normalize(vNw)).toVar('dalNwN');
    const v = vec3(normalize(cameraWorldMatrix.mul(vec4(positionViewDirection, 0)).xyz)).toVar('dalV');
    const r = vec3(reflect(v.negate(), nw)).toVar('dalR');
    const wDol = smoothstep(0.0, 0.9, r.z.negate());
    const doZenitu = smoothstep(-0.02, 1.0, r.z);
    const niebo = mix(mix(vec3(...NIEBO.horyzont), vec3(...NIEBO.dol), wDol), vec3(...NIEBO.zenit), doZenitu);
    const x = float(float(1).sub(clamp(dot(nw, v), 0, 1))).toVar('dalX');
    const x2 = float(x.mul(x)).toVar('dalX2');
    const fresnel = SZKLO_CCG.f0.add(float(1).sub(SZKLO_CCG.f0).mul(x2.mul(x2).mul(x)));
    const gladkie = float(float(1).sub(smoothstep(GLADKOSC.od, GLADKOSC.do, skora.a))).toVar('dalGladkie');
    const odbicie = min(niebo.mul(fresnel), vec3(SZKLO_CCG.maks)).mul(gladkie);
    const irr = mix(mix(vec3(...NIEBO.otoczenieSciana), vec3(...NIEBO.otoczenieGora), max(nw.z, 0)), vec3(...NIEBO.otoczenieDol), max(nw.z.negate(), 0));
    const e = vec3(odbicie.add(skora.rgb.mul(irr).mul(float(1).sub(gladkie.mul(0.6)))).mul(uDzien)).toVar('dalE');
    const moc = float(mix(SZKLO_CCG.emisjaDzien, float(1), U.uNoc).mul(U.uZasilanie)).toVar('dalMoc');
    e.addAssign(swiatla.rgb.mul(EMISJA_MAX).mul(moc));
    return e;
  })();

  const siatka = new THREE.Mesh(geo, mat);
  siatka.name = 'Dalekie miasto';
  siatka.frustumCulled = false;
  siatka.castShadow = false;
  siatka.receiveShadow = false;
  siatka.visible = false;

  let n = 0;
  function wypelnij(cx, cy, R) {
    n = wypelnijDalekie(dane, kand, P, miasto.czyUkryta, cx, cy, R, pudla);
    bufor.needsUpdate = true;
    geo.instanceCount = n;
    siatka.visible = n > 0;
  }
  miasto.poOknie.push(wypelnij);
  const odswiez = () => { if (Number.isFinite(miasto.okno.x)) wypelnij(miasto.okno.x, miasto.okno.y, miasto.okno.R); };
  odswiez();

  return {
    siatka,
    wypelnij,
    /** Szablon modelu gotowy (`zniszczenia.js`): pudła jego części zamiast pudła całego modelu. */
    ustawCzesci(plik, sz) {
      const s = atlas.slot.get(plik);
      const b = s !== undefined ? pudlaCzesci(sz) : null;
      if (!b) return false;
      pudla[s] = b;
      odswiez();
      return true;
    },
    /** Rozgrzewka pod kurtyną: co najmniej dwie instancje (pipeline z instancjami). Zwraca przywrócenie. */
    rozgrzewka() {
      const c = geo.instanceCount, v = siatka.visible;
      if (n < 2) {
        for (let k = 0; k < 2; k++) { const o = REK * k; dane.fill(0, o, o + REK); dane[o + 2] = 1; dane[o + 12] = 1; dane[o + 13] = 1; dane[o + 14] = 1; }
        bufor.needsUpdate = true;
      }
      geo.instanceCount = Math.max(2, c);
      siatka.visible = true;
      return () => {
        geo.instanceCount = c; siatka.visible = v;
        if (Number.isFinite(miasto.okno.x)) wypelnij(miasto.okno.x, miasto.okno.y, miasto.okno.R);
      };
    },
    stats: () => ({ kandydaci: N, pudla: n }),
  };
}
