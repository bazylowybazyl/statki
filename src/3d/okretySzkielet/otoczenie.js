// NOWA GRA (krok 1, 2026-12-13): MAPA OTOCZENIA PŁYT OKRĘTÓW — PMREM z nieba dema szkieletu
// (`dema/statki-3d/obraz/scena.js`, `zbudujOtoczenie`, nastawy `NASTAWY_SCENY`): jasna czasza z góry, ciemny spód,
// ciepła łuna od strony słońca w azymucie 0 (obrót za słońcem — `envMapRotation` materiału, uniform).
// Scena Core3D nie ma `scene.environment` (planety, ring i reszta gry świecą po swojemu), a płyty z GLB mają metaliczność
// — bez otoczenia metal w PBR wychodzi czarny (zrzut 2026-12-13: Atlas prawie czarny wobec dema). Mapa idzie TYLKO do
// materiału płyt (`material.envMap`), budowana RAZ przy starcie (przed rozgrzewką — tekstura wchodzi do klucza materiału).
import * as THREE from 'three/webgpu';
import { Fn, dot, max, mix, normalize, positionLocal, smoothstep, vec3, vec4 } from 'three/tsl';

const DEG = Math.PI / 180;
/** Nastawy nieba otoczenia (z `NASTAWY_SCENY` dema; radiancje bezwzględne). */
export const OTOCZENIE_OKRETOW = Object.freeze({
  nieboZenit: [0.55, 0.52, 0.475], nieboSpod: [0.022, 0.021, 0.02], nieboHoryzont: [0.55, 0.95],
  lunaBarwa: [1.0, 0.9, 0.74], luna: [0.05, 0.25, 0.8], elOtoczenia: 34,
  moc: 1.0                       // envMapIntensity płyt
});

/**
 * NOWY WYGLĄD (2026-12-14, „kadłub blady, bez refleksji”): OTOCZENIE = KOSMOS — prawie czarne niebo z lekką chłodną
 * barwą i smugą Drogi Mlecznej, łuna Słońca jako zwarty jasny płat po stronie Słońca (elewacja jak światło słońca planet:
 * 3000 j. w górę na 2600 j. w bok — 49°) i szerszy ciepły blask wokół. Sam odblask tarczy Słońca daje światło kierunkowe
 * (GGX) — płat w mapie jest słabszy i szerszy (blask, nie druga tarcza). Obrót za Słońcem jak dawna — `envMapRotation`.
 */
export const OTOCZENIE_KOSMOS = Object.freeze({
  tlo: [0.00007, 0.000084, 0.000124], spod: [0.000044, 0.000048, 0.000064], smuga: [0.0002, 0.00018, 0.00017], smugaOs: [0.35, 0.82, 0.45],
  lunaBarwa: [1.0, 0.9, 0.76], luna: [0.03, 0.22, 1.6], elOtoczenia: Math.atan2(3000, 2600) * 180 / Math.PI
});

let _tekstura = null;
let _kosmos = null;
/** Tekstura PMREM (raz na stronę); null, gdy PMREM niedostępny. */
export function teksturaOtoczenia(renderer) {
  if (_tekstura || !renderer) return _tekstura;
  const N = OTOCZENIE_OKRETOW;
  const niebo = new THREE.Scene();
  const geo = new THREE.SphereGeometry(100, 48, 24);
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
  const e0 = N.elOtoczenia * DEG;
  const doSlonca = vec3(Math.cos(e0), 0, Math.sin(e0));
  mat.colorNode = Fn(() => {
    const d = normalize(positionLocal).toVar();
    const gora = d.z.mul(0.5).add(0.5).toVar();
    const baza = mix(vec3(...N.nieboSpod), vec3(...N.nieboZenit), smoothstep(N.nieboHoryzont[0], N.nieboHoryzont[1], gora));
    const sd = max(dot(d, doSlonca), 0.0).toVar();
    const sd2 = sd.mul(sd).toVar();
    const sd8 = sd2.mul(sd2).mul(sd2).mul(sd2).toVar();
    const sd32 = sd8.mul(sd8).mul(sd8).mul(sd8);
    const lun = vec3(...N.lunaBarwa).mul(sd2.mul(N.luna[0]).add(sd8.mul(N.luna[1])).add(sd32.mul(N.luna[2])));
    const spod = vec3(0.016, 0.016, 0.017).mul(smoothstep(0.1, 0.9, gora.oneMinus())).mul(max(dot(d, vec3(-0.6, 0.0, -0.8)), 0.0));
    return vec4(baza.add(lun).add(spod), 1.0);
  })();
  niebo.add(new THREE.Mesh(geo, mat));
  try {
    const pm = new THREE.PMREMGenerator(renderer);
    _tekstura = pm.fromScene(niebo, 0.02, 0.1, 1000).texture;
    pm.dispose();
  } catch (e) {
    console.warn(`[okręty szkieletu] PMREM niedostępny: ${e?.message || e}`);
    _tekstura = null;
  } finally {
    geo.dispose();
    mat.dispose();
  }
  return _tekstura;
}

/** Tekstura PMREM nowego otoczenia „kosmos” (raz na stronę); null, gdy PMREM niedostępny. */
export function teksturaOtoczeniaKosmos(renderer) {
  if (_kosmos || !renderer) return _kosmos;
  const N = OTOCZENIE_KOSMOS;
  const niebo = new THREE.Scene();
  const geo = new THREE.SphereGeometry(100, 64, 32);
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
  const e0 = N.elOtoczenia * DEG;
  const doSlonca = vec3(Math.cos(e0), 0, Math.sin(e0));
  const os = new THREE.Vector3(...N.smugaOs).normalize();
  mat.colorNode = Fn(() => {
    const d = normalize(positionLocal).toVar();
    const gora = d.z.mul(0.5).add(0.5).toVar();
    const baza = mix(vec3(...N.spod), vec3(...N.tlo), smoothstep(0.2, 0.8, gora));
    // smuga galaktyki: pas wokół wielkiego koła o osi `smugaOs`
    const pas = dot(d, vec3(os.x, os.y, os.z)).toVar();
    const smuga = vec3(...N.smuga).mul(smoothstep(0.32, 0.0, pas.mul(pas).sqrt()));
    const sd = max(dot(d, doSlonca), 0.0).toVar();
    const sd2 = sd.mul(sd).toVar();
    const sd8 = sd2.mul(sd2).mul(sd2).mul(sd2).toVar();
    const sd32 = sd8.mul(sd8).mul(sd8).mul(sd8).toVar();
    const sd128 = sd32.mul(sd32).mul(sd32).mul(sd32);
    const lun = vec3(...N.lunaBarwa).mul(sd8.mul(N.luna[0]).add(sd32.mul(N.luna[1])).add(sd128.mul(N.luna[2])));
    return vec4(baza.add(smuga).add(lun), 1.0);
  })();
  niebo.add(new THREE.Mesh(geo, mat));
  try {
    const pm = new THREE.PMREMGenerator(renderer);
    _kosmos = pm.fromScene(niebo, 0.0, 0.1, 1000).texture;
    pm.dispose();
  } catch (e) {
    console.warn(`[okręty szkieletu] PMREM (kosmos) niedostępny: ${e?.message || e}`);
    _kosmos = null;
  } finally {
    geo.dispose();
    mat.dispose();
  }
  return _kosmos;
}
