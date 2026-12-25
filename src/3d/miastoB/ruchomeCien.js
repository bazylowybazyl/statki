// PALMA NOVA: CIEŃ WIELKICH STATKÓW W LOCIE. Mapa cienia miasta (`cienMiastaB.js`) jest liczona raz, więc rzeczy ruchome w niej nie leżą. Tutaj promień ku
// Słońcu z rysowanego punktu mija najbliższe statki, a każdy z nich to spłaszczona elipsoida: cień leży na wodzie, plaży, pomostach i dachach, ucieka spod
// kadłuba, gdy statek się wznosi, i mięknie z wysokością. `cienMiasta` mnoży przez to swój wynik, więc widzi go każdy materiał miasta.
import { Vector4 } from 'three/webgpu';
import { Fn, If, Loop, clamp, dot, float, int, max, min, mix, renderGroup, smoothstep, sqrt, uniform, uniformArray, vec3 } from 'three/tsl';

/** Najwięcej statków z cieniem naraz i ile wektorów opisuje jeden. */
export const CIENIE = 7;
const A = Array.from({ length: CIENIE * 2 }, () => new Vector4(0, 0, -1e9, 1)), dane = uniformArray(A, 'vec4').setName('mbCienStatkow').setGroup(renderGroup), ile = uniform(0, 'int').setName('mbCienStatkowIle').setGroup(renderGroup);

/** Ustawia statek `nr`: środek w ramie miasta, kierunek dziobu (cos, sin), półosie [m]. */
export function ustawCienStatku(nr, x, y, z, cx, sy, dl, szer, wys) { A[nr * 2].set(x, y, z, dl); A[nr * 2 + 1].set(cx, sy, szer, wys); }
export function ileCieni(n) { ile.value = n; }
export const cienieStatkow = () => ({ dane: A, ile: ile.value });

/** TSL: ile Słońca dochodzi do punktu `P` ramy miasta między statkami, 0…1. `W.slonce` — kierunek ku Słońcu. */
export const cienStatkow = (W) => Fn(([P]) => {
  const S = float(1).toVar();
  Loop({ start: int(0), end: ile, type: 'int' }, ({ i }) => {
    const a = dane.element(i.mul(2)).toVar(), b = dane.element(i.mul(2).add(1)).toVar(), r = P.sub(a.xyz).toVar(), L = W.slonce, pol = max(vec3(a.w, b.z, b.w), vec3(1)).toVar();
    // do osi statku, potem do kuli o promieniu 1
    const naOs = (v) => vec3(v.x.mul(b.x).add(v.y.mul(b.y)), v.y.mul(b.x).sub(v.x.mul(b.y)), v.z).div(pol), p = naOs(r).toVar(), d = naOs(L).toVar(), t = dot(p, d).negate().div(max(dot(d, d), 1e-9)).toVar();
    If(t.greaterThan(0), () => {
      // im dalej od kadłuba, tym szerszy półcień; tuż przy burcie cienia własnego nie ma, bo ciemną stronę daje normalna
      const q = p.add(d.mul(t)).toVar(), m = clamp(t.mul(.010).div(min(b.z, b.w)).add(.07), .07, .7).toVar(); S.mulAssign(mix(float(1), smoothstep(float(1).sub(m), float(1).add(m), sqrt(dot(q, q))), smoothstep(8, 40, t)));
    });
  });
  return S;
});

/** To samo na procesorze (testy i podgląd). */
export function cienStatkowCpu(x, y, z, L) {
  let S = 1; const g = (a, b, v) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
  for (let i = 0; i < ile.value; i++) {
    const a = A[i * 2], b = A[i * 2 + 1], os = (vx, vy, vz) => [(vx * b.x + vy * b.y) / a.w, (vy * b.x - vx * b.y) / b.z, vz / b.w], p = os(x - a.x, y - a.y, z - a.z), d = os(L.x, L.y, L.z), dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, t = -(p[0] * d[0] + p[1] * d[1] + p[2] * d[2]) / Math.max(dd, 1e-9); if (t <= 0) continue;
    const q = Math.hypot(p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t), m = Math.min(.7, Math.max(.07, t * .010 / Math.min(b.z, b.w) + .07)); S *= 1 + (g(1 - m, 1 + m, q) - 1) * g(8, 40, t);
  }
  return S;
}
