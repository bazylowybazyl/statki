// NOWA GRA — SZCZĄTKI ROZBITEGO STATKU RUCHU: kawałki kadłuba z puli odłamków broni (`WeaponFx.gpu.debris`, ta sama, z której biorą wybuchy), więc
// bez nowego materiału, siatki i pipeline'u. Statek znika w chwili rozbicia, a po wybuchu zostaje kilkanaście kawałków, które rozchodzą się powoli
// z połową jego prędkości i dogasają. Sam obraz: nic się o nie nie zderza.
import { WeaponFx } from '../../3d/weapons/weaponFx.js';
import { FX_LAYER_Z, K } from '../../3d/weapons/gpuFx.js';
import { ActiveCarrier } from '../../game/carrierVelocity.js';
import { SimClock } from '../../game/simClock.js';
import { fizykaNaScene, predkoscNaGre } from '../uklad.js';

/** Kęsy kadłuba i płaty poszycia: [ułamek długości od środka, kęsów, płatów]; wymiary w ułamku długości statku, prędkości [m/s], życie [s]. */
export const SZCZATKI = Object.freeze({
  maly: Object.freeze([Object.freeze([0, 3, 3])]),
  duzy: Object.freeze([Object.freeze([-.36, 3, 3]), Object.freeze([-.12, 3, 4]), Object.freeze([.12, 3, 4]), Object.freeze([.36, 3, 3])]),
  kes: Object.freeze([.018, .05]), plat: Object.freeze([.012, .03]), najmniej: 2.5,
  v: Object.freeze([14, 75]), zycie: Object.freeze([6, 11]), zar: Object.freeze([1.4, .66, .28]), stygnie: 1.6, stal: Object.freeze([.34, .345, .36])
});
const _s = [0, 0, 0], _v = [0, 0], _nos = { vx: 0, vy: 0, t0: 0, clock: 0, z: 0 };

/** `z` — zdarzenie `rozbicie` (`ruchRingu/stan.js`). → ile kawałków poleciało */
export function rozrzucSzczatki(u, z, maly, pula = WeaponFx.available ? WeaponFx.gpu?.debris : null) {
  if (!pula) return 0;
  const S = SZCZATKI, c = Math.cos(z.kurs), s = Math.sin(z.kurs), v = predkoscNaGre(.5 * z.vx, .5 * z.vy, _v), m = (q, i) => Math.max(S.najmniej * (1 + i), q[i] * z.dl); let ile = 0;
  _nos.vx = v[0]; _nos.vy = v[1]; _nos.t0 = SimClock.sim; _nos.z = z.cz - FX_LAYER_Z; ActiveCarrier.set(_nos);
  try {
    for (const [f, kesow, platow] of maly ? S.maly : S.duzy) {
      const p = fizykaNaScene(u, z.cx + c * f * z.dl, z.cy + s * f * z.dl, z.cz, _s);
      for (const [rodzaj, n, q] of [[K.CHUNK, kesow, S.kes], [K.PETAL, platow, S.plat]]) {
        const a = m(q, 0), b = m(q, 1);
        pula.begin(rodzaj, n).at(p[0], p[1]).dir(c * (f || 1), s * (f || 1)).cone(Math.PI, .5).speed(S.v[0], S.v[1]).life(S.zycie[0], S.zycie[1]).drag(.04, .1)
          .s0(a, b).s1(a, b).colors(S.zar, S.stal).alpha(1, 1).jitter(.07 * z.dl, .05 * z.dl).spin(1.6).x01(S.stygnie, 0).emit();
        ile += n;
      }
    }
  } finally { ActiveCarrier.clear(); }
  return ile;
}
