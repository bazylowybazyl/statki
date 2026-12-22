// Światło dużych form na planecie 21. Siatka i próbnik lądowania zachowują
// wysokości w metrach. Wzmocnienie dotyczy tylko wyglądu powierzchni.
import { DataTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from 'three/webgpu';
import { If, atan, clamp, cross, dot, float, length, log2, max, min, mix, smoothstep, sqrt, texture, vec2, vec3 } from 'three/tsl';
import { TAU } from './pole.js';
import { BIAS, RAZY } from '../../src/game/planeta21/rzezbaPomiaru.js';

// Wysokość lądu [m] z tekstury pasm. Poziom liczony w komórkach pola także wtedy, gdy tekstura jest gęstsza.
export const wysokoscPasm = (p, tex, uv, poziom) => p.rzezba
  ? max(0, texture(tex.pasma, uv, poziom.add(Math.log2(RAZY))).r.add(BIAS)) : texture(tex.pasma, uv, poziom).r;

// Mipy wysokości nad lustrem wody. Głębia oceanu nie może ściągać
// średniej w dół ani zamieniać każdego wybrzeża w nasłoneczniony klif.
export function mapaPasm({ w, h }, dane) {
  const t = new DataTexture(dane, w, h, RedFormat, HalfFloatType);
  t.name = 'Planeta 21 — wysokość pasm';
  t.wrapS = RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  if (dane) t.needsUpdate = true;
  return t;
}

// Stok w układzie wschód / północ. Po zmianie szerokości geograficznej
// przesunięcie wzdłuż równoleżnika nadal odpowiada tej samej odległości.
export function swiatloPasm(p, tex, u, dir, piksel, slonce, waga, normalna, h) {
  const swiatlo = float(0).toVar(), otoczenie = float(1).toVar(), snieg = float(1).toVar();
  // Margines na piksel przecinający brzeg morza.
  If(waga.greaterThan(0).and(h.greaterThan(-100)).and(slonce.greaterThan(-0.15)), () => {
    const r = length(dir.xz).toVar();
    const cosLat = max(0.055, r).toVar();
    const e = vec3(dir.z, 0, dir.x.negate()).div(max(0.00001, r)).toVar();
    const n = cross(dir, e).toVar();
    const sun = u.E.mul(u.sun.x).add(u.N.mul(u.sun.y)).add(u.Z.mul(u.sun.z)).toVar();
    const xy = vec2(dot(sun, e), dot(sun, n)).toVar();
    const uv = vec2(atan(dir.z, dir.x.negate().add(1e-12)).div(TAU), atan(dir.y, r).div(Math.PI).add(0.5)).toVar();
    const krok = Math.PI * p.R / p.h;
    const komorka = vec2(float(1 / p.w).div(cosLat), 1 / p.h).toVar();
    // Gęstszy pomiar ma dwa poziomy więcej. Prawdziwy stok jest na nich stromszy, więc wzmocnienie maleje.
    const lod = (p.rzezba ? clamp(log2(max(0.25, piksel.div(krok))), -2, 3)
      : clamp(log2(max(1, piksel.div(krok))), 0, 3)).toVar();
    const czytaj = (q, l) => wysokoscPasm(p, tex, q, l).toVar();
    const tu = czytaj(uv, lod);
    const srednia = czytaj(uv, max(lod, 3.2));
    const stok = (d, l) => {
      const x = vec2(komorka.x.mul(d), 0), y = vec2(0, komorka.y.mul(d));
      const przyrost = vec2(czytaj(uv.add(x), l).sub(czytaj(uv.sub(x), l)),
        czytaj(uv.add(y), l).sub(czytaj(uv.sub(y), l)));
      return typeof d === 'number' ? przyrost.div(2 * d * krok) : przyrost.div(d.mul(2 * krok));
    };
    // Największy zysk na łagodnych zboczach. Nasycenie na ścianach
    // ogranicza skręcenie normalnej także przy wysokim słońcu.
    const szeroki = stok(3.4, max(lod, 1.5));
    const oczko = p.rzezba && min(lod, 0).exp2().toVar();
    const spadek = (oczko ? stok(oczko.mul(0.86), lod).mul(oczko).mul(14) : stok(0.86, lod).mul(14))
      .add(szeroki.mul(18)).toVar();
    const sila = length(spadek).toVar();
    const grad = spadek.div(sila.mul(0.91).add(0.58)).toVar();
    const duze = slonce.sub(dot(grad, xy)).div(sqrt(dot(grad, grad).add(1)));
    const detal = dot(normalna, u.sun).sub(slonce).toVar();
    // Chłodne dna dolin i odsłonięte skalne zbocza tuż pod śniegiem.
    const garb = tu.sub(srednia).toVar();
    // Nawet w cieniu nierówne oświetlenie od nieba odsłania żebra stoku.
    const dostep = smoothstep(-0.45, 0.38, detal).mul(0.58).add(0.69);
    otoczenie.assign(smoothstep(-970, 1300, garb).mul(0.74).add(0.70).mul(dostep));
    const grzbiet = smoothstep(-540, 1680, garb);
    snieg.assign(mix(1, grzbiet.mul(0.67).add(0.12), smoothstep(0.08, 1.25, sila)));
    // Kąt najwyższego grzbietu na drodze do słońca. Na dystansie
    // kilkuset kilometrów liczy się już opadanie powierzchni kuli.
    const cien = float(1).toVar();
    If(slonce.lessThan(0.89), () => {
      const poziom = max(0.05, length(xy)).toVar();
      const krokUV = komorka.mul(xy.div(poziom)).toVar();
      const horyzont = float(-1).toVar();
      for (const d of [1, 2, 3.5, 6, 10, 16]) {
        const obok = czytaj(uv.add(krokUV.mul(d)), max(lod, Math.log2(Math.max(1, d * 0.26))));
        const kat = obok.sub(tu).mul(10 / (d * krok)).sub(d * krok / (2 * p.R));
        horyzont.assign(max(horyzont, kat));
      }
      const przeswit = slonce.div(poziom).sub(horyzont);
      const dolina = smoothstep(-0.20, 0.14, przeswit);
      const szczyt = sqrt(max(0, garb).mul(20 / p.R));
      const swit = smoothstep(-0.024, 0.064, slonce.add(szczyt));
      cien.assign(mix(dolina.mul(swit), 1, smoothstep(0.75, 0.89, slonce)));
    });
    swiatlo.assign(clamp(duze.add(detal.mul(0.86)), 0, 1).mul(cien));
  });
  return { swiatlo, otoczenie, snieg };
}
