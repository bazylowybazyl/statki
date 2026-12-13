// Lot Bellatorem nad miastem — PRÓBA „OKRĘT NA WOKSELACH”: KAWAŁKI SIATKI KADŁUBA w ramach węzłów solvera (jak
// `kawalkiBudynkow.js`, prosty graf — bez gięcia i zamrożonego gruzu).
//
// Siatka kadłuba Bellatora (LOD0 pliku gry) pocięta płaszczyznami komórek szablonu (`szablonOkretu.js`), wierzchołek
// kawałka węzła i: x_i + v_i · τ + F_i · (p − r_i) — F_i rama węzła z kObraz (`obraz.js`), r_i pozycja węzła
// w spoczynku w układzie modelu (dane obrazu), p wierzchołek w układzie modelu. Materiał to materiał kadłubów gry
// (`createShipMaterial({ shade: true })`, paleta Terra Novy) z podmienioną pozycją: wzory paneli, okien i szwów idą
// z `positionGeometry` (spoczynek), więc obudzony okręt w spoczynku wygląda jak śpiący model (ten sam materiał bez
// podmiany). Ślady trafień: osmalenie z uszkodzenia węzła i żar świeżego trafienia (jak budynki).
// Instancje = obudzone cele (rekord: początek węzłów w puli). Bez alokacji w klatce.
import * as THREE from 'three/webgpu';
import {
  Fn, If, attribute, storage, uint, float, vec2, vec3, vec4, positionGeometry, normalLocal, normalize, varyingProperty, varying, select, exp, max, mix,
  smoothstep, mx_noise_float,
} from 'three/tsl';
import { createShipMaterial } from '../../src/3d/ships3d/shipMaterials3D.tsl.js';

const REKORD = 4;
const ZAR_TAU = 1.1;
const ZAR_BARWA = [4.0, 1.25, 0.32];
const SADZA_MIN = 0.15;

/** Geometria kadłuba z danych pliku (position, normal, uv, aMat, aShade) — jak `ShipGlbBuilder.toGeometry`, bez aCargo. */
export function geometriaKadluba(THREE_, d) {
  const g = new THREE_.BufferGeometry();
  g.setAttribute('position', new THREE_.BufferAttribute(Float32Array.from(d.position), 3));
  g.setAttribute('normal', new THREE_.BufferAttribute(Float32Array.from(d.normal), 3));
  g.setAttribute('uv', new THREE_.BufferAttribute(Float32Array.from(d.uv), 2));
  g.setAttribute('aMat', new THREE_.BufferAttribute(Float32Array.from(d.mat), 1));
  g.setAttribute('aShade', new THREE_.BufferAttribute(Float32Array.from(d.shade), 2));
  g.setIndex(new THREE_.BufferAttribute(d.index.slice(), 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * o: { solver, obraz, siatka (pocięta: pos, nor, uv, mat, shade, wezel), paleta, cap }. Wynik: { mesh, material
 * (śpiącego modelu — ten sam graf barw), dodaj(od), usun(od), rozgrzewka() → przywróć, stats() }.
 */
export function utworzKawalkiOkretu({ solver, obraz, siatka, paleta, cap = 16 }) {
  const MAX = solver.maxNodes;
  const wWezR = storage(solver.atrybuty.wez, 'vec4', 3 * MAX).setName('wokWez').toReadOnly();
  const wRamaR = storage(obraz.atrybuty.rama, 'vec4', 3 * MAX).setName('wokRama').toReadOnly();
  const wDaneR = storage(obraz.atrybuty.dane, 'vec4', obraz.atrybuty.dane.count).setName('wokDane').toReadOnly();
  const wZarR = storage(solver.atrybuty.zar, 'float', MAX).setName('wokZar').toReadOnly();
  const { uTau, uKlatka } = obraz.uniformy;
  const vUszk = varyingProperty('vec2', 'vOkrUszk');

  const pozycja = Fn(() => {
    const od = attribute('iOkr', 'vec4');
    const q = attribute('aWezel', 'float');
    const nl = attribute('normal', 'vec3');
    const i = uint(od.x.add(q).add(0.5)).toVar('okrI');
    const i3 = uint(uint(3).mul(i)).toVar('okrI3');
    const pw = vec4(wWezR.element(i3)).toVar('okrPw');
    const v = vec3(wWezR.element(i3.add(uint(1))).xyz).toVar('okrV');
    const f0 = vec4(wRamaR.element(i3)).toVar('okrF0');
    const f1 = vec4(wRamaR.element(i3.add(uint(1)))).toVar('okrF1');
    const f2 = vec4(wRamaR.element(i3.add(uint(2)))).toVar('okrF2');
    const r = vec4(wDaneR.element(uint(2).mul(i))).toVar('okrR');
    const zk = float(wZarR.element(i)).toVar('okrZk');
    const P = vec3(0).toVar('okrP');
    const N = vec3(nl).toVar('okrN');
    const Us = vec2(0).toVar('okrUs');
    // martwy węzeł (krater): kawałek zapada się w punkt (bez pikseli)
    If(pw.w.greaterThanEqual(0), () => {
      const rel = vec3(positionGeometry.sub(r.xyz)).toVar('okrRel');
      const x = vec3(pw.xyz.add(v.mul(uTau))).toVar('okrX');
      P.assign(x.add(f0.xyz.mul(rel.x)).add(f1.xyz.mul(rel.y)).add(f2.xyz.mul(rel.z)));
      N.assign(normalize(f0.xyz.mul(nl.x).add(f1.xyz.mul(nl.y)).add(f2.xyz.mul(nl.z))));
      const zar = float(select(zk.greaterThan(0), exp(max(uKlatka.sub(zk), 0).div(60 * ZAR_TAU).negate()), float(0))).toVar('okrZar');
      Us.assign(vec2(f0.w, zar));
    });
    vUszk.assign(Us);
    normalLocal.assign(N);
    return P;
  })();

  // materiał śpiącego modelu i kawałków: ten sam graf barw (paleta, ton, AO), kawałki — inna pozycja i ślady trafień
  const material = createShipMaterial({ shade: true, palette: paleta, name: 'Bellator-cel — kadłub (śpi)' });
  const mat = createShipMaterial({ shade: true, palette: paleta, name: 'Bellator-cel — kawałki' });
  mat.positionNode = pozycja;
  const vPm = varying(positionGeometry, 'vOkrPm');
  const sadzaN = mx_noise_float(vPm.mul(0.07)).mul(0.5).add(0.5);
  const pokrycie = smoothstep(sadzaN, sadzaN.add(0.18), vUszk.x.mul(1.8));
  const zarObraz = vec3(...ZAR_BARWA).mul(vUszk.y).mul(sadzaN.mul(0.6).add(0.4));
  mat.colorNode = vec4(mat.colorNode.rgb.mul(mix(float(1), float(SADZA_MIN), pokrycie)), 1);
  mat.roughnessNode = mix(mat.roughnessNode, float(0.95), pokrycie);
  mat.emissiveNode = mat.emissiveNode.mul(float(1).sub(pokrycie.mul(0.9))).add(zarObraz);

  const dane = new Float32Array(REKORD * cap);
  const bufor = new THREE.InstancedInterleavedBuffer(dane, REKORD, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(siatka.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(siatka.nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(siatka.uv, 2));
  g.setAttribute('aMat', new THREE.BufferAttribute(siatka.mat, 1));
  g.setAttribute('aShade', new THREE.BufferAttribute(siatka.shade, 2));
  g.setAttribute('aWezel', new THREE.BufferAttribute(siatka.wezel, 1));
  g.setAttribute('iOkr', new THREE.InterleavedBufferAttribute(bufor, 4, 0));
  g.instanceCount = 0;
  // granice z góry (pozycje przestawia wierzchołek) — bez computeBoundingSphere przy pierwszym rysunku (kawalkiBudynkow.js)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e7, -1e7, -1e7), new THREE.Vector3(1e7, 1e7, 1e7));
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'Bellator-cel — kawałki';
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.visible = false;

  const lista = [];
  const zapisz = () => {
    for (let k = 0; k < lista.length; k++) dane[REKORD * k] = lista[k];
    bufor.needsUpdate = true;
    g.instanceCount = lista.length;
    mesh.visible = lista.length > 0;
  };
  return {
    mesh, material, trojkaty: siatka.nTroj,
    dodaj(od) { if (lista.length >= cap || lista.includes(od)) return false; lista.push(od); zapisz(); return true; },
    usun(od) { const k = lista.indexOf(od); if (k >= 0) { lista.splice(k, 1); zapisz(); } },
    wyczysc() { lista.length = 0; zapisz(); },
    /** Rozgrzewka pod kurtyną: dwie instancje MARTWYCH węzłów (MAX − 2, MAX − 1 — pula ich nie przydziela). */
    rozgrzewka() {
      dane[0] = MAX - 2; dane[REKORD] = MAX - 1;
      bufor.needsUpdate = true;
      g.instanceCount = 2;
      mesh.visible = true;
      return () => zapisz();
    },
    stats: () => ({ instancje: lista.length, trojkatyNaOkret: siatka.nTroj }),
  };
}
