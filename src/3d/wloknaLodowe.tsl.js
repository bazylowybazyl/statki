// src/3d/wloknaLodowe.tsl.js
//
// Detal drobniejszy niż mapa dla lodowych olbrzymów z wysokimi chmurami (Neptun): kłęby głównego piętra i włókna, na które rwą się
// białe chmury. Czyta go graf kuli (`lodowyOlbrzym.tsl.js`) i okno sceny chmur (`olbrzymy/okno.js`), więc po wlocie każde włókno jest
// tam, gdzie było je widać z orbity. Szum jedzie ze swoim pasem, a z resztą wiatru płynie w dwóch przenikających się fazach.
//
//   PASY, C, F      tablica pasów modelu, zegar i przepływ (`uLodClock`, `uLodFlow`)
//   ilePasow        długość tablicy pasów, `polV` pół przejścia między pasami w v
//   wiatr(v)        węzeł z wiatrem strefowym [m/s]
//   probka(uv, os)  próbka szumu `cloud2D`; `os(du, dv)` przelicza krok po mapie na krok po szumie (gradient albo poziom mipmapy)
import { If, Loop, abs, cos, float, floor, fract, int, max, mix, mod, smoothstep, sqrt, texture, texture3D, vec2, vec3 } from 'three/tsl';
import { fxNoise } from './fx/noise.js';

const zm1 = (w) => { const v = float(0).toVar(); v.assign(w); return v; };
const zm2 = (w) => { const v = vec2(0).toVar(); v.assign(w); return v; };

export function wloknaLodowe({ uv, PASY, C, F, ilePasow, polV, wiatr, probka }) {
  const nz = texture(fxNoise.tile2D(), vec2(uv.x.mul(3.0), uv.y.mul(1.5))).level(0).w;
  const s = zm1(C.x.add(nz.mul(F.y))), f0 = zm1(fract(s)), w0 = zm1(float(1.0).sub(abs(f0.mul(2.0).sub(1.0))));
  const tau0 = zm1(f0.sub(0.5).mul(C.y).mul(C.w)), tau1 = zm1(fract(s.add(0.5)).sub(0.5).mul(C.y).mul(C.w));
  const z0 = zm1(fract(mod(floor(s), 64.0).mul(0.618034))), z1 = zm1(fract(mod(floor(s.add(0.5)), 64.0).mul(0.754878)));
  const kontrast = zm1(float(1.0).div(sqrt(w0.mul(w0).add(float(1.0).sub(w0).mul(float(1.0).sub(w0))))));

  /** Najbliższa granica pasów dla szerokości v: indeks dolnego segmentu. */
  const granica = (v) => {
    const naj = float(8.0).toVar(), j = int(0).toVar();
    Loop(ilePasow - 1, ({ i }) => {
      const d = abs(v.sub(PASY.element(i).x));
      If(d.lessThan(naj), () => { naj.assign(d); j.assign(i); });
    });
    return j;
  };
  // Odchylenie szumu od średniej w układzie pasa. `skU`, `skos`: powtórzenia na obwodzie (całkowite, więc bez szwu); skos obraca
  // siatkę szumu, żeby jej osie nie rysowały pionowych pasów.
  const plynie = (q, seg, wU, skU, skos, skV, kanal) => {
    const reszta = wU.sub(seg.z.mul(C.z)), u0 = q.x.sub(seg.y.mul(C.w)), przek = -skos * 0.45;
    const os = (u, v) => vec2(u.mul(skU).add(v.mul(przek)), u.mul(skos).add(v.mul(skV)));
    const a = probka(os(u0.sub(reszta.mul(tau0)), q.y).add(vec2(z0, z0.mul(7.0))), os)[kanal];
    const b = probka(os(u0.sub(reszta.mul(tau1)), q.y).add(vec2(z1, z1.mul(7.0))), os)[kanal];
    return a.mul(w0).add(b.mul(float(1.0).sub(w0))).sub(0.5).mul(kontrast);
  };
  /** Wartość z pasa pod punktem, a przy granicy (±0,6°) z obu pasów. */
  const zPasow = (v, j, f) => {
    const lo = PASY.element(j), hi = PASY.element(j.add(1)), waga = zm1(smoothstep(lo.x.sub(polV), lo.x.add(polV), v));
    const a = float(0).toVar(), b = float(0).toVar();
    If(waga.lessThan(0.999), () => { a.assign(f(lo)); });
    If(waga.greaterThan(0.001), () => { b.assign(f(hi)); });
    return mix(a, b, waga);
  };
  const wiatrU = (v) => wiatr(v).mul(F.x).div(max(cos(v.sub(0.5).mul(Math.PI)), 0.06));
  // Pole wirowe zgina szum, żeby jego kafle się nie powtarzały.
  const wir = fxNoise.curl3D();
  const zgiecie = zm2(texture3D(wir, vec3(uv.x.mul(24.0), uv.y.mul(14.0), 0.37)).level(0).xy.mul(vec2(0.00040, 0.00045))
    .add(texture3D(wir, vec3(uv.x.mul(230.0), uv.y.mul(120.0), 0.71)).level(0).xy.mul(vec2(0.000032, 0.00004))));

  return {
    granica, zPasow,
    /** Kłęby głównego piętra, −0,7…0,7. Drobne włókna tylko w płatach: jednakowy drobny szum wszędzie wygląda jak fale na wodzie. */
    pietro(q0, j) {
      const q = zm2(q0.add(zgiecie)), wU = zm1(wiatrU(q0.y));
      return zPasow(q0.y, j, (seg) => {
        const duze = zm1(plynie(q, seg, wU, 40, 13, 58, 'x')), srednie = zm1(plynie(q, seg, wU, 170, -61, 270, 'y'));
        const platy = smoothstep(-0.02, 0.24, duze.mul(0.7).add(srednie));
        return duze.mul(1.5).add(srednie.mul(1.1)).add(plynie(q, seg, wU, 690, 260, 1250, 'z').mul(platy.mul(0.75).add(0.12)))
          .add(plynie(q, seg, wU, 2700, -980, 5200, 'w').mul(platy.mul(0.40)));
      }).clamp(-0.7, 0.7);
    },
    /** Włókna wysokich chmur w punkcie mapy. */
    nici(q0, j) {
      const q = zm2(q0.add(zgiecie.mul(0.8))), wU = zm1(wiatrU(q0.y));
      return zm1(zPasow(q0.y, j, (seg) => plynie(q, seg, wU, 34, 6, 120, 'y').add(plynie(q, seg, wU, 140, -31, 480, 'z').mul(0.9))
        .add(plynie(q, seg, wU, 590, 122, 1900, 'x').mul(0.8)).add(plynie(q, seg, wU, 2300, -460, 6600, 'w').mul(0.6))));
    }
  };
}

/** Krycie z mapy porwane na włókna: cienka chmura prześwituje między nimi, przy kryciu 0 wynik gaśnie do zera (inaczej zostają wyspy). */
export const porwane = (krycie, nici) => {
  const dolny = zm1(float(0.10).sub(nici.mul(0.55)));
  return smoothstep(dolny, dolny.add(0.92), krycie).mul(smoothstep(0.004, 0.10, krycie));
};
