import { mix, smoothstep, vec3 } from 'three/tsl';

// Barwy liniowe wspólne dla okrętów i Iglicy. Moc opisuje grzanie, jony
// udział poświaty zjonizowanego gazu (0–1) z modelu opływu danego kadłuba.
export function barwyPlazmy(moc, jony) {
  const sila = smoothstep(0.12, 0.75, moc).toVar();
  const bRdzen = vec3(0).toVar(), bPlaszcz = vec3(0).toVar(), bHalo = vec3(0).toVar();
  bRdzen.assign(mix(vec3(2.2, 0.46, 0.40), mix(vec3(3.9, 1.9, 0.82), vec3(3.9, 1.95, 1.75), jony), sila));
  bPlaszcz.assign(mix(vec3(1.35, 0.17, 0.15), mix(vec3(2.1, 0.46, 0.15), vec3(1.70, 0.33, 0.34), jony), sila));
  bHalo.assign(mix(vec3(0.9, 0.13, 0.12), mix(vec3(0.85, 0.13, 0.04), vec3(0.46, 0.080, 0.150), jony), sila));
  return { bRdzen, bPlaszcz, bHalo };
}
