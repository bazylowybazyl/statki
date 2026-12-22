// dema/tarcza-wyglad/pole.js — wspólne klocki wariantów: gęsta siatka POLA (ta sama powierzchnia, którą rdzeń testuje trafienia)
// i materiały o mieszaniu jak dzisiejsza tarcza. Wszystko w RAMIE M okrętu (X dziób, Y lewa burta, Z góra; jednostki gry).
import * as THREE from 'three/webgpu';
import { normalnaPola, punktPowierzchni } from '../../src/okrety-szkielet/tarcze/ksztalt.js';

export const WARSTWA_TARCZ = 7;

/**
 * Zamknięta siatka pola: 6 ścian × G × G czworokątów, normalne z gradientu pola.
 * Atrybuty: position, normal (rama M), kier (jednostkowy kierunek w przestrzeni ŚCIEŚNIONEJ q' = (q − c) / e — prawie kula,
 * dobra do szumu i współrzędnych bez rozciągania na długim kadłubie).
 */
export function siatkaPola(K, G = 96) {
  const n1 = G + 1, nv = 6 * n1 * n1, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), kier = new Float32Array(nv * 3);
  const idx = new Uint32Array(6 * G * G * 6), p = [0, 0, 0], n = [0, 0, 0], u = [0, 0, 0];
  let v = 0, q = 0;
  for (let f = 0; f < 6; f++) {
    const a = f >> 1, s = f & 1 ? -1 : 1, b = (a + 1) % 3, c = (a + 2) % 3, o = v;
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++, v++) {
      // równy kąt zamiast równego u — oczka podobnej wielkości na całej ścianie
      u[a] = s; u[b] = Math.tan((-1 + 2 * i / G) * Math.PI / 4); u[c] = Math.tan((-1 + 2 * j / G) * Math.PI / 4);
      const l = Math.sqrt(u[0] * u[0] + u[1] * u[1] + u[2] * u[2]);
      punktPowierzchni(K, u[0] / l * K.e[0], u[1] / l * K.e[1], u[2] / l * K.e[2], p);
      normalnaPola(K, p[0], p[1], p[2], n);
      for (let k = 0; k < 3; k++) { pos[v * 3 + k] = p[k]; nor[v * 3 + k] = n[k]; kier[v * 3 + k] = u[k] / l; }
    }
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const A = o + j * n1 + i, B = A + 1, C = A + n1, D = C + 1;
      if (s > 0) idx.set([A, B, D, A, D, C], q); else idx.set([A, D, B, A, C, D], q);
      q += 6;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('kier', new THREE.BufferAttribute(kier, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

/** Materiał światła pola: dodaje barwę do obrazu, alfy celu nie rusza (znaczniki Słońca), głębia okrętu zasłania. */
export function materialSwiatla(nazwa, strona = THREE.DoubleSide) {
  const m = new THREE.MeshBasicNodeMaterial();
  m.name = nazwa;
  m.transparent = true; m.depthWrite = false; m.depthTest = true;
  m.side = strona; m.forceSinglePass = true; m.lights = false; m.fog = false; m.premultipliedAlpha = false;
  m.blending = THREE.CustomBlending;
  m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor;
  m.blendEquationAlpha = THREE.AddEquation; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
  return m;
}

/** Materiał ZAŁAMANIA (warstwa DIST): fragment pisze vec4(dx, dy, 0, 0) — przesunięcie tła w px bufora (osie widoku, y w górę). */
export function materialZalamania(nazwa, strona = THREE.FrontSide) {
  const m = materialSwiatla(nazwa, strona);
  m.depthTest = false; m.blendSrcAlpha = THREE.OneFactor;
  return m;
}
