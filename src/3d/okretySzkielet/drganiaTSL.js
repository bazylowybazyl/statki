// NOWA GRA (krok 1, 2026-12-13): obraz okrętów na szkielecie w Core3D — kopia `dema/statki-szkielet/obraz/drganiaTSL.js` (demo zostaje
// bez zmian, ocenia w nim użytkownik). Zmiany względem dema opisane w `src/3d/okretySzkielet/obrazOkretow.js` i regule `gra-3d`.
// Demo „okręt na szkielecie z płytami” — UGIĘCIE KADŁUBA z postaci drgań (`fizyka/drgania.js`) w shaderze (TSL).
// Uniformy na okręt: q = (zginanie pionowe, zginanie poziome, skręcanie), os = (środek x, półdługość, środek y, środek z)
// w ramie M. Przesunięcie punktu p (rama M): ξ = (x − xc) / L, φ = ξ² − 1/3; d = (0, qy φ − qt ξ (z − zc), qz φ + qt ξ (y − yc)).
// Sprężystość wyłączona — q = 0, przesunięcie zero (ten sam graf, bez nowych pipeline'ów).
// AGENT: ramię skręcania (y − yc, z − zc) przycięte do ±R przekroju (12-10): odcięte części daleko od osi kadłuba (tysiące j.)
// kołysały się o setki j. przy każdym trafieniu kadłuba — część nie skręca się z kadłubem, od którego odpadła.
import * as THREE from 'three/webgpu';
import { clamp, uniform, vec3 } from 'three/tsl';

export function uniformyDrgan() {
  return { q: uniform(new THREE.Vector3()), os: uniform(new THREE.Vector4(0, 1, 0, 0)), r: uniform(1) };
}

/** Wartości drgań jednego okrętu (`{ value }` — `ustawDrgania` pisze tu; materiał okrętu: `uniforms.drgQ / drgOs / drgR`). */
export function wartosciDrgan() {
  return { q: { value: new THREE.Vector3() }, os: { value: new THREE.Vector4(0, 1, 0, 0) }, r: { value: 1 } };
}

/** Węzły drgań grafu WSPÓLNEGO okrętów (gra, krok 3): wartości z `material.uniforms` rysowanego obiektu. */
export function uniformyDrganObiektu() {
  // z `object.material` (pass cienia podmienia materiał ramki na wspólny materiał cienia — wzór `partia.js`)
  const z = (k, init) => uniform(init).onObjectUpdate(({ object, material }) => (object?.material?.uniforms ?? material?.uniforms)?.[k]?.value ?? init);
  return { q: z('drgQ', new THREE.Vector3()), os: z('drgOs', new THREE.Vector4(0, 1, 0, 0)), r: z('drgR', 1) };
}

/** Punkt p (vec3, rama M) + ugięcie z postaci drgań; waga (float, opcjonalnie) — 0: bez ugięcia (odcięta część). */
export function zUgieciem(p, drg, waga = null) {
  const xi = clamp(p.x.sub(drg.os.x).div(drg.os.y), -1.0, 1.0);
  const fi = xi.mul(xi).sub(1 / 3);
  const q = drg.q;
  const rz = clamp(p.z.sub(drg.os.w), drg.r.negate(), drg.r), ry = clamp(p.y.sub(drg.os.z), drg.r.negate(), drg.r);
  const d = vec3(0.0, q.y.mul(fi).sub(q.z.mul(xi).mul(rz)), q.x.mul(fi).add(q.z.mul(xi).mul(ry)));
  return p.add(waga ? d.mul(waga) : d);
}

/** Wartości uniformów z postaci (interpolacja między krokami: alpha). */
export function ustawDrgania(drg, D, alpha) {
  const a = D.qPoprz, b = D.q;
  drg.q.value.set(a[0] + (b[0] - a[0]) * alpha, a[1] + (b[1] - a[1]) * alpha, a[2] + (b[2] - a[2]) * alpha);
  drg.os.value.set(D.xc, D.L, D.yc, D.zc);
  drg.r.value = D.R;
}
