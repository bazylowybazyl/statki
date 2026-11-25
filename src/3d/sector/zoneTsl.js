// src/3d/sector/zoneTsl.js — wspólne pomocniki TSL obrazu strefy międzygwiezdnej (port 1:1 z dema
// `dema/mapa-gwiezdna-obraz.js`): hasz u32 lowbias32 (jak `mix32` w src/game/sector/sectorRandom.js — mnożenie u32
// zawija mod 2^32 jak Math.imul), hasz komórki, szum wartości i fbm. Funkcje WKLEJANE (bez setLayout — pułapka 1 i 35
// reguły webgpu-tsl): ziarna to stałe JS albo węzły u32 podane wprost.
import { float, floor, int, uint, vec2 } from 'three/tsl';

/** lowbias32 na węźle u32. */
export const mix32 = (x) => {
  const h = x.toVar();
  h.assign(h.bitXor(h.shiftRight(uint(16))));
  h.assign(h.mul(uint(0x7feb352d)));
  h.assign(h.bitXor(h.shiftRight(uint(15))));
  h.assign(h.mul(uint(0x846ca68b)));
  h.assign(h.bitXor(h.shiftRight(uint(16))));
  return h;
};

/** Hasz komórki (cx, cy — int) z ziarnem u32 → [0, 1). */
export const cellHash = (cx, cy, seed) => float(mix32(uint(cx).mul(uint(0x8da6b343)).bitXor(uint(cy).mul(uint(0xd8163841))).bitXor(seed))).mul(1.0 / 4294967296.0);

/** Szum wartości (wygładzenie Hermite'a) — jak `valueNoise2` sektora. */
export const valueNoise = (x0, y0, seed) => {
  // wejście na zmiennych o typie ze stałej (pułapka 40: wspólne węzły typowane rekurencyjnie — budowa wykładnicza)
  const x = float(0).toVar();
  x.assign(x0);
  const y = float(0).toVar();
  y.assign(y0);
  const ix = int(floor(x)).toVar();
  const iy = int(floor(y)).toVar();
  const fx = x.sub(floor(x));
  const fy = y.sub(floor(y));
  const ux = fx.mul(fx).mul(float(3.0).sub(fx.mul(2.0)));
  const uy = fy.mul(fy).mul(float(3.0).sub(fy.mul(2.0)));
  const a = cellHash(ix, iy, seed);
  const b = cellHash(ix.add(1), iy, seed);
  const c = cellHash(ix, iy.add(1), seed);
  const d = cellHash(ix.add(1), iy.add(1), seed);
  return a.add(b.sub(a).mul(ux)).add(c.sub(a).mul(uy)).add(a.sub(b).sub(c).add(d).mul(ux).mul(uy));
};

/** fbm OBRAZU (nie rozgrywki): `oct` oktaw, ziarno JS (liczba). */
export const fbmImg = (p0, seed, oct) => {
  const p = vec2(0).toVar();
  p.assign(p0);
  const sum = float(0.0).toVar();
  let amp = 0.5;
  let norm = 0;
  let f = 1;
  for (let o = 0; o < oct; o++) {
    sum.addAssign(valueNoise(p.x.mul(f), p.y.mul(f), uint((seed + Math.imul(o, 0x9e3779b9)) >>> 0)).mul(amp));
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum.div(norm);
};

/**
 * fbm ROZGRYWKI w shaderze — port 1:1 `fbm2` z src/game/sector/sectorRandom.js, jak go woła `nebulaDensityAt`
 * (sectorZone.js): (px, py) już przeskalowane, ziarno — węzeł u32, oktawa o dostaje ziarno + o · 0x9e3779b9.
 */
export const fbmGame = (px, py, seed, oct) => {
  const sum = float(0.0).toVar();
  let amp = 0.5;
  let norm = 0;
  let f = 1;
  for (let o = 0; o < oct; o++) {
    sum.addAssign(valueNoise(px.mul(f), py.mul(f), seed.add(uint((Math.imul(o, 0x9e3779b9)) >>> 0))).mul(amp));
    norm += amp;
    amp *= 0.5;
    f *= 2.03;
  }
  return sum.div(norm);
};
