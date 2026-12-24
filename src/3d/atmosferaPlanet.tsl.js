// src/3d/atmosferaPlanet.tsl.js
//
// ATMOSFERA PLANET W TRYBIE JEDNEGO ŚWIATA (nowa gra `gra.html`, `Core3D.jedenSwiat`; decyzja użytkownika 2026-12-13:
// „tło atmosfery planety jest znacznie lepsze w dema/planeta-seamless.html oraz dema/planeta-zblizenie.html”).
// Model z dema `planeta-zblizenie` (`src/3d/planetGen/planetGenShell.tsl.js`): powłoka-kula nad planetą, rozpraszanie
// pojedyncze liczone po promieniu widzenia (gęstość e^(−h / Hs), 10 próbek, droga słońca z funkcji Chapmana z gałęzią za
// terminatorem, cień planety) — `atmosphereScatter` importowany stamtąd bez zmian. Tu tylko PROMIEŃ kamery gry — JEDNEJ
// kamery perspektywy (decyzja użytkownika 2026-12-13; kamery ortho w grze nie ma):
//   • z zewnątrz — promień z pozycji kamery, start w punkcie powłoki (przy kamerze 80 R pozycja kamery we float32 gubiła
//     cięciwę przy limbie);
//   • kamera WEWNĄTRZ powłoki albo bliżej niż bliska płaszczyzna (near = 10% odległości oka od celu przecięłaby przód
//     powłoki) — siatka od środka (BackSide), start w kamerze (całka od wejścia do powłoki, gdy kamera tuż na zewnątrz).
// `uShCam.w`: 0 — z zewnątrz, 1 — od środka.
// Siatka = kula jednostkowa (promień powłoki daje graf), dziecko grupy planety (skala R, bez obrotu). Graf RAZ (zasada
// żelazna 4); wartości planety w `material.uniforms` (`ATMOSPHERE_UNIFORM_KEYS`). Obraz (zasada żelazna 1).
import * as THREE from 'three/webgpu';
import { Fn, max, mix, step, sqrt, dot, length, positionGeometry, varying } from 'three/tsl';
import {
  ATMOSPHERE_UNIFORM_KEYS, shellPerObject, shellUniforms, shellMaterial, atmosphereScatter
} from './planetGen/planetGenShell.tsl.js';
import { przezChmury } from './olbrzymy/zaslona.js';

export { ATMOSPHERE_UNIFORM_KEYS };
/** Tryby promienia (`uShCam.w`). */
export const ATM_PROMIEN = Object.freeze({ zewnatrz: 0, wnetrze: 1 });

let graf = null;
function zbuduj() {
  const U = shellPerObject(ATMOSPHERE_UNIFORM_KEYS);
  const vDir = varying(positionGeometry, 'vAgDir');
  const positionNode = Fn(() => positionGeometry.mul(U.uAtShape.x))();
  const fragmentNode = Fn(() => {
    const Ra = U.uAtShape.x;
    const Hs = max(U.uAtShape.y, 1e-5);
    const wnetrze = step(0.5, U.uShCam.w);
    // punkt powłoki pod pikselem (przód — wejście; od środka — tył powłoki)
    const xf = vDir.mul(Ra).toVar();
    const rdRaw = xf.sub(U.uShCam.xyz);
    const rd = rdRaw.div(max(length(rdRaw), 1e-6)).toVar();
    // start: z zewnątrz punkt wejścia (małe liczby), od środka — kamera (|kamera| < Ra)
    const o = mix(xf, U.uShCam.xyz, wnetrze).toVar();
    const b = dot(o, rd).toVar();
    const oo = dot(o, o).toVar();
    const sq = sqrt(max(b.mul(b).sub(oo.sub(Ra.mul(Ra))), 0.0)).toVar();
    const t0 = max(b.negate().sub(sq), 0.0).toVar();
    const dIn = b.mul(b).sub(oo.sub(1.0)).toVar();
    const tIn = b.negate().sub(sqrt(max(dIn, 0.0))).toVar();
    const hit = step(0.0, dIn).mul(step(0.0, tIn)).toVar();
    const t1 = mix(b.negate().add(sq), tIn, hit).toVar();
    // Daleka planeta za chmurami olbrzyma, nad którym leci okręt: kulę zakrywają chmury, więc powłokę też muszą.
    return atmosphereScatter(U, { o, rd, t0, t1 }, Hs).mul(przezChmury());
  })();
  return { positionNode, fragmentNode };
}

/** Graf (raz na moduł) — dla testów. */
export function grafAtmosferyPlanety() {
  if (!graf) graf = zbuduj();
  return graf;
}

/**
 * Materiał powłoki: `strona` 'przod' (kamera na zewnątrz — FrontSide) albo 'wnetrze' (BackSide). Addytywny, bez zapisu
 * głębi, z testem głębi (okręt przed planetą zasłania powłokę za sobą). Dwa materiały planety dzielą obiekt `uniforms`.
 */
export function createAtmosferaPlanetyMaterial(uniforms, strona = 'przod') {
  const m = shellMaterial(strona === 'wnetrze' ? 'AtmosferaPlanetyWnetrze' : 'AtmosferaPlanety', grafAtmosferyPlanety(), uniforms, 'add');
  m.side = strona === 'wnetrze' ? THREE.BackSide : THREE.FrontSide;
  // Z tysięcy kilometrów powłoka i grunt mają w buforze tę samą głębię, więc mgiełka gubiła się w poszarpanych trójkątach.
  // Kilka kroków głębi ku oku rozstrzyga to z każdej odległości (tak samo chmury w `planet3d.assets.tsl.js`).
  if (strona !== 'wnetrze') { m.polygonOffset = true; m.polygonOffsetUnits = -4; }
  return m;
}

/** Uniformy atmosfery z wpisu `ATMOSFERY_PLANET` (`src/data/atmosferyPlanet.js`). */
export function atmosferaPlanetyUniformy(dane, sunInt = 1.1) {
  const u = shellUniforms();
  // pułapka 46 (reguła webgpu-tsl): wektory zerowane w biegu — od zer
  u.uShCam.value.set(0, 0, 0, 0);
  u.uShSun.value.set(1, 0, 0, sunInt);
  return {
    ...u,
    uAtShape: { value: new THREE.Vector4(1 + dane.grubosc, dane.hs, dane.gestosc, dane.sila) },
    uAtBeta: { value: new THREE.Vector3(...dane.beta) },
    uAtMie: { value: new THREE.Vector4(...dane.mie) }
  };
}
