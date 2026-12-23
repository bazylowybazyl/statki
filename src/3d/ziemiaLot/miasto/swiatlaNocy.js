// Światło pieców i reflektorów maszyn na gruncie, ruinach i pancerzu. W dzień prawie znika w Słońcu, nocą to jedyne światło miasta.
import { Vector4 } from 'three/webgpu';
import { Break, Fn, If, Loop, dot, float, int, length, max, mix, smoothstep, uniform, uniformArray, vec3 } from 'three/tsl';

/** Najwyżej tyle lamp naraz, najbliższych kamerze: pętla idzie po nich w każdym pikselu miasta. */
const ILE = 10;
/** `u.sun` — kierunek do Słońca w osiach lokalnych. Lampa: położenie z zasięgiem i barwa, jednostki sceny [m]. */
export function utworzSwiatlaNocy(u) {
  const poz = Array.from({ length: ILE }, () => new Vector4()), barwy = Array.from({ length: ILE }, () => new Vector4()), odl = new Float64Array(ILE);
  const P = uniformArray(poz, 'vec4'), B = uniformArray(barwy, 'vec4'), ile = uniform(0);
  let n = 0;
  const probkuj = Fn(([lok, nor]) => {
    const suma = vec3(0).toVar(), noc = smoothstep(0.34, -0.03, u.sun.z).toVar();
    If(ile.greaterThan(0.5).and(noc.greaterThan(0.003)), () => {
      Loop({ start: int(0), end: int(ILE), type: 'int', condition: '<' }, ({ i }) => {
        If(float(i).greaterThanEqual(ile), () => { Break(); });
        const p = P.element(i).toVar(), d = p.xyz.sub(lok).toVar(), l = length(d).toVar();
        If(l.lessThan(p.w.mul(5)), () => {
          const q = l.div(p.w), t = float(1).div(q.mul(q).add(1)).toVar(), kres = smoothstep(5, 3, q);
          suma.addAssign(B.element(i).xyz.mul(t.mul(t)).mul(kres).mul(max(dot(nor, d.div(max(l, 1))).mul(0.75).add(0.25), 0)));
        });
      });
    });
    return suma.mul(noc);
  });
  return { probkuj, nowaKlatka() { n = 0; },
    /** `d` — odległość od kamery: przy nadmiarze odpada lampa najdalsza. */
    dodaj(d, x, y, z, zasieg, r, g, b) {
      let i = n;
      if (n < ILE) n++;
      else { i = 0; for (let k = 1; k < ILE; k++) if (odl[k] > odl[i]) i = k; if (odl[i] <= d) return; }
      odl[i] = d; poz[i].set(x, y, z, zasieg); barwy[i].set(r, g, b, 0);
    },
    koniecKlatki() { ile.value = n; } };
}
/** Barwa nocy, taka sama jak na gruncie silnika (`planeta.js`). */
export const barwaNocy = dzien => mix(vec3(0.034, 0.067, 0.129), vec3(1), dzien);
