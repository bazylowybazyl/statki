// Góry z pomiaru co 2 km w wierzchołku gruntu: ten sam wzór co `wysokoscGor` (`src/game/planeta21/goryPomiaru.js`), z którego korzysta fizyka.
import { If, float, floor, int, ivec2, textureLoad, vec2, vec3 } from 'three/tsl';
import { GORY } from '../../src/game/planeta21/goryPomiaru.js';
import { RAZY } from '../../src/game/planeta21/rzezbaPomiaru.js';

const NA_OCZKO = GORY.w / (2048 * RAZY);
/** Węzeł gór pod węzłem drobnego pomiaru `X`, `Y`: część całkowita osobno, bo we float32 siatka 20480 gubi metry. */
export function wezelGor(u, X, Y) {
  const x = X * NA_OCZKO + (NA_OCZKO - 1) / 2, y = Y * NA_OCZKO + (NA_OCZKO - 1) / 2;
  u.gory.value.set(Math.floor(x), Math.floor(y), x - Math.floor(x), y - Math.floor(y));
}

/** `karta` = { indeks, atlas, wRzedzie }, `q` — położenie w oczkach drobnego pomiaru względem `u.oczko`. vec3(wysokość [m], przyrost na komórkę gór w x, w y). */
export function goryPomiaru({ indeks, atlas, wRzedzie }, q, u) {
  const { w, h, kafel, bok, tw, th } = GORY, g = q.mul(NA_OCZKO).add(u.gory.zw).toVar(), c = floor(g).toVar(), f = g.sub(c).toVar(), wynik = vec3(0).toVar();
  const X = int(c.x).add(int(u.gory.x)).add(w).mod(w).toVar(), Y = int(c.y).add(int(u.gory.y)).clamp(0, h - 1).toVar(), k = ivec2(X.div(kafel), Y.div(kafel).min(th - 1)).toVar();
  const dane = floor(textureLoad(indeks, ivec2(k.x.mod(tw), k.y)).mul(255).add(0.5)).toVar(), nr = int(dane.x).add(int(dane.y).mul(256)).sub(1).toVar();
  If(nr.greaterThanEqual(0), () => {
    const start = ivec2(nr.mod(wRzedzie), nr.div(wRzedzie)).mul(bok).add(ivec2(X, Y).sub(k.mul(kafel))).toVar(), s = float(1).sub(f).toVar();
    const w0 = s.mul(s).mul(s).div(6).toVar(), w3 = f.mul(f).mul(f).div(6).toVar(), w1 = f.mul(f).mul(f.sub(2)).mul(0.5).add(2 / 3).toVar(), w2 = float(1).sub(w0).sub(w1).sub(w3).toVar();
    const d0 = s.mul(s).mul(-0.5).toVar(), d3 = f.mul(f).mul(0.5).toVar(), d1 = f.mul(f.mul(1.5).sub(2)).toVar(), d2 = d0.add(d1).add(d3).negate().toVar();
    [w0, w1, w2, w3].forEach((wy, j) => {
      const suma = vec2(0).toVar();
      [w0, w1, w2, w3].forEach((wx, i) => suma.addAssign(vec2(wx.x, [d0, d1, d2, d3][i].x).mul(textureLoad(atlas, start.add(ivec2(i, j))).r.mul(255).sub(128))));
      wynik.addAssign(vec3(suma.x.mul(wy.y), suma.y.mul(wy.y), suma.x.mul([d0, d1, d2, d3][j].y)));
    });
    wynik.mulAssign(dane.z.mul(0.5));
  });
  return wynik;
}
