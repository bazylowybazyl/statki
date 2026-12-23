// Objętość szumu kłębów: 128³ RGBA8, okresowa, liczona raz na karcie przy ładowaniu (8 MB, wspólna dla wszystkich olbrzymów).
//   R duże kłęby (szum gradientowy wyrzeźbiony komórkami), G średnie bąble, B drobne bąble, A łagodne skupiska
import { Fn, Loop, clamp, dot, float, floor, fract, instanceIndex, int, ivec3, min, mix, sqrt, textureStore, uint, vec3, vec4 } from 'three/tsl';
import { UnsignedByteType, kratka, odw, pole3D, zm } from './pomoc.tsl.js';

export const BOK_SZUMU = 128;

const gladki = (q, okres, sol) => {
  const i = ivec3(floor(q)).toVar(), f = zm('vec3', fract(q));
  const u = zm('vec3', f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)));
  const w = (x, y, z) => kratka(i.add(ivec3(x, y, z)), int(okres), uint(sol));
  const d = mix(mix(w(0, 0, 0), w(1, 0, 0), u.x), mix(w(0, 1, 0), w(1, 1, 0), u.x), u.y);
  const g = mix(mix(w(0, 0, 1), w(1, 0, 1), u.x), mix(w(0, 1, 1), w(1, 1, 1), u.x), u.y);
  return zm('float', mix(d, g, u.z));
};
// Suma oktaw z rozciągniętym rozkładem (szum wartości skupia się wokół 0,5).
const oktawy = (q, okres, sol, ile, rozciag = 1.9) => {
  let s = float(0), amp = 0.5, n = 0;
  for (let o = 0; o < ile; o++, amp *= 0.5) { s = s.add(gladki(q.mul(okres << o), okres << o, sol + o * 101).mul(amp)); n += amp; }
  return zm('float', clamp(s.div(n).sub(0.5).mul(rozciag).add(0.5), 0, 1));
};
/** Odległość do najbliższego punktu komórki, odwrócona: 1 w środku bąbla. */
const babel = (q, okres, sol) => {
  const p = zm('vec3', q.mul(okres)), i = ivec3(floor(p)).toVar(), f = zm('vec3', fract(p)), d = float(4).toVar();
  Loop({ start: -1, end: 1, condition: '<=', name: 'kz' }, { start: -1, end: 1, condition: '<=', name: 'ky' }, { start: -1, end: 1, condition: '<=', name: 'kx' },
    ({ kx, ky, kz }) => {
      const c = ivec3(kx, ky, kz).toVar(), k = i.add(c).toVar();
      const o = vec3(kratka(k, int(okres), uint(sol)), kratka(k, int(okres), uint(sol + 31)), kratka(k, int(okres), uint(sol + 67)));
      const r = zm('vec3', vec3(c).add(o).sub(f));
      d.assign(min(d, dot(r, r)));
    });
  return zm('float', clamp(odw(sqrt(d)), 0, 1));
};
const bable = (q, okres, sol) => zm('float', babel(q, okres, sol).mul(0.625).add(babel(q, okres * 2, sol + 5).mul(0.25)).add(babel(q, okres * 4, sol + 9).mul(0.125)));

export function szumChmur() {
  const N = BOK_SZUMU, tex = pole3D('szum kłębów', N, N, N, { typ: UnsignedByteType, zawijaj: true });
  const jadro = Fn(() => {
    const x = instanceIndex.mod(N), y = instanceIndex.div(N).mod(N), z = instanceIndex.div(N * N);
    const q = zm('vec3', vec3(float(x), float(y), float(z)).div(N));
    const w1 = bable(q, 4, 3), w2 = bable(q, 8, 57), w3 = bable(q, 16, 111), p = oktawy(q, 4, 211, 4);
    // Gładki szum przycięty bąblami od dołu: kłąb z płaskim spodem i kalafiorem na wierzchu.
    const duze = zm('float', clamp(p.sub(odw(w1).mul(0.55)).div(odw(odw(w1).mul(0.55))).mul(0.75).add(w1.mul(0.3)), 0, 1));
    textureStore(tex, vec3(x, y, z), vec4(duze, w2.mul(1.25).clamp(0, 1), w3.mul(1.25).clamp(0, 1), oktawy(q, 3, 401, 3, 2.2)));
  })().compute(N * N * N).setName('olbrzymSzum');
  let gotowy = false;
  return { tex, policz(renderer) { if (!gotowy) { gotowy = true; renderer.compute(jadro); } }, jadro };
}
