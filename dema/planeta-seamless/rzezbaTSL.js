// Drobny pomiar wysokości na GPU. Wzór i układ siatki wspólne z `src/game/planeta21/rzezbaPomiaru.js`:
// wierzchołek gruntu i próbka fizyki muszą dać tę samą wysokość.
import { DataTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from 'three/webgpu';
import { If, clamp, cross, dot, float, floor, int, ivec2, length, max, smoothstep, texture, textureLoad, vec2, vec3 } from 'three/tsl';
import { BIAS, RAZY } from '../../src/game/planeta21/rzezbaPomiaru.js';

// Jedna tekstura r16float z mipmapami służy kształtowi siatki (dokładny odczyt), światłu dużych form i cieniom.
export function mapaRzezby({ w, h }, dane) {
  const t = new DataTexture(dane, w, h, RedFormat, HalfFloatType);
  t.name = 'Planeta — drobna rzeźba';
  t.wrapS = RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  // 67 MB zostaje tylko na karcie. Fizyka czyta własną tablicę `p.rzezba.wys`.
  t.onUpdate = () => { t.image.data = null; };
  if (dane) t.needsUpdate = true;
  return t;
}

// `q` w oczkach drobnej siatki względem węzła `wezel` (vec2 całkowity, w float32 dokładny).
// Zwraca vec3(wysokość − BIAS, przyrost na oczko na wschód, przyrost na oczko na północ).
export function rzezbaPomiaru(tex, q, wezel, w, h) {
  const c = floor(q).toVar(), f = q.sub(c).toVar(), s = float(1).sub(f).toVar();
  const w0 = s.mul(s).mul(s).div(6).toVar(), w3 = f.mul(f).mul(f).div(6).toVar();
  const w1 = f.mul(f).mul(f.sub(2)).mul(0.5).add(2 / 3).toVar();
  const w2 = float(1).sub(w0).sub(w1).sub(w3).toVar();
  const d0 = s.mul(s).mul(-0.5).toVar(), d3 = f.mul(f).mul(0.5).toVar(), d1 = f.mul(f.mul(1.5).sub(2)).toVar();
  const d2 = d0.add(d1).add(d3).negate().toVar();
  const W = [w0, w1, w2, w3], D = [d0, d1, d2, d3];
  const start = ivec2(c.add(wezel)).toVar();
  const wynik = vec3(0).toVar();
  for (let j = 0; j < 4; j++) {
    const wiersz = clamp(start.y.add(int(j - 1)), int(0), int(h - 1)).toVar();
    const suma = vec2(0).toVar();
    for (let i = 0; i < 4; i++) {
      const z = textureLoad(tex, ivec2(start.x.add(int(i - 1)).bitAnd(int(w - 1)), wiersz)).r;
      suma.addAssign(vec2(W[i].x, D[i].x).mul(z));
    }
    wynik.addAssign(vec3(suma.x.mul(W[j].y), suma.y.mul(W[j].y), suma.x.mul(D[j].y)));
  }
  return wynik;
}

// Cień dużych form z pomiaru: horyzont w stronę Słońca od 1,3 do 22 km. `xy` w komórkach pola planety,
// `z` to wysokość punktu, `krok` rozmiar komórki w metrach.
export function cienRzezby(p, u, tex, dir, xy0, xy, z, krok, odleglosc) {
  const cien = float(0).toVar();
  const sun = u.E.mul(u.sun.x).add(u.N.mul(u.sun.y)).add(u.Z.mul(u.sun.z)).toVar();
  const mu = dot(sun, dir).toVar();
  If(mu.greaterThan(-0.05).and(mu.lessThan(0.86)).and(odleglosc.lessThan(420000)), () => {
    const cosLat = max(0.055, length(dir.xz)).toVar();
    const e = vec3(dir.z, 0, dir.x.negate()).div(cosLat).toVar();
    const kier = vec2(dot(sun, e), dot(sun, cross(dir, e))).toVar();
    const poziom = max(0.02, length(kier)).toVar();
    const uv = floor(xy0).add(xy).add(0.5).div(vec2(p.w, p.h)).toVar();
    const naMetr = kier.div(poziom).div(vec2(cosLat, 1)).div(vec2(p.w, p.h).mul(krok)).toVar();
    const horyzont = float(-1).toVar();
    for (let d = 1300; d < 23000; d *= 1.5) {
      const lod = Math.log2(Math.max(1, d * 0.2 * RAZY / krok));
      const obok = texture(tex, uv.add(naMetr.mul(d)), float(lod)).r.add(BIAS);
      horyzont.assign(max(horyzont, obok.sub(z).div(d).sub(d / (2 * p.R))));
    }
    // Półcień szerszy niż od samej tarczy, bo wierzchołki leżą co kilkaset metrów.
    cien.assign(smoothstep(-0.03, 0.045, horyzont.sub(mu.div(poziom)))
      .mul(float(1).sub(smoothstep(0.7, 0.86, mu))).mul(float(1).sub(smoothstep(240000, 420000, odleglosc))));
  });
  return cien;
}
