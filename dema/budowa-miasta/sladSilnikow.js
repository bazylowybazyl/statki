// Wspólny materiał śladu dysz w demie miasta i na powierzchni planety.
// Pozycja w metrach, na planecie względem środka lądowiska.
import { dot, float, floor, fract, length, mix, smoothstep, vec2, vec3 } from 'three/tsl';

// (bez `toVar` / `assign` — używane też poza `Fn`, w węzłach współrzędnych mapy)
const hasz21 = (p) => {
  const q0 = fract(vec3(p.x, p.y, p.x).mul(0.1031));
  const q = q0.add(dot(q0, q0.yzx.add(33.33)));
  return fract(q.x.add(q.y).mul(q.z));
};
export const szum = (p) => {
  const i = floor(p), f = fract(p);
  const u = f.mul(f).mul(f.mul(-2.0).add(3.0));
  const h = (x, y) => hasz21(i.add(vec2(x, y)));
  return mix(mix(h(0, 0), h(1, 0), u.x), mix(h(0, 1), h(1, 1), u.x), u.y);
};

export function promienSladu(xy, srodek, promien) {
  const d = length(xy.sub(srodek)).div(promien.max(1.0));
  const n = szum(xy.mul(0.018)).mul(0.6).add(szum(xy.mul(0.11)).mul(0.4)).sub(0.5);
  return d.add(n.mul(0.22));
}

export function wypalenieSladu(r, sila) {
  return smoothstep(0.98, 1.16, r).oneMinus().mul(sila);
}

export function kolorSladu(xy, r) {
  const zweglony = float(1).sub(smoothstep(0.45, 0.8, r));
  const brzeg = smoothstep(0.72, 0.92, r).mul(float(1).sub(smoothstep(0.95, 1.12, r)));
  const popiol = mix(mix(vec3(0.055, 0.042, 0.03), vec3(0.018, 0.016, 0.015), zweglony), vec3(0.15, 0.135, 0.11), brzeg.mul(0.75));
  return popiol.mul(szum(xy.mul(0.6)).mul(0.3).add(0.85));
}
