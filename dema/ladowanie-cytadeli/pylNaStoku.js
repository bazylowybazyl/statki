import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RedFormat } from 'three/webgpu';
import { attribute, float, length, smoothstep, texture, uv, vec2, vec3 } from 'three/tsl';
import { probka } from '../planeta-seamless/pole.js';
import { szum } from '../budowa-miasta/sladSilnikow.js';
import { WYSOKOSC } from '../../src/game/cityBuilder/wysokoscMiasta.js';

// Mapa wysokości pod falą, w metrach względem środka podstawy. Jedna próbka
// co 37,5 m. Pył i odblask poruszają się nad terenem także za wyrównanym placem.
const N = 65, R = 1200;
export function pylNaStoku(p) {
  const dane = new Uint16Array(N * N);
  const mapa = new DataTexture(dane, N, N, RedFormat, HalfFloatType);
  mapa.minFilter = mapa.magFilter = LinearFilter;
  mapa.needsUpdate = true;

  function przygotuj(m) {
    const s = {}, wschod = 1 / (p.R * Math.cos(m.lat));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = R * (2 * i / (N - 1) - 1), y = R * (2 * j / (N - 1) - 1);
      const h = probka(p, m.lon + x * wschod, m.lat + y / p.R, s).h;
      dane[j * N + i] = DataUtils.toHalfFloat(h - m.wysokosc);
    }
    mapa.needsUpdate = true;
  }

  function dopasujDoStoku({ pyl, sciana, blask, U, H }) {
    const poziom = xy => texture(mapa, xy.mul((N - 1) / (2 * R * N)).add(0.5)).level(0).r
      .mul(smoothstep(...WYSOKOSC.plyta, length(xy)));
    const a = attribute('position', 'vec3'), q = a.xy;
    const odblask = q.mul(U.uZiemia.min(1.5).mul(300).add(260));
    blask.positionNode = vec3(q, poziom(odblask).add(smoothstep(180, 310, length(odblask)).mul(4)));
    if (!pyl) return;

    // Nad koronami unoszą się kłęby. Przód fali ma nieregularny obrys
    // i rozprasza się na obu brzegach, także przy spojrzeniu z góry.
    const dryf = vec2(U.uCzas.mul(0.13), U.uCzas.mul(-0.09));
    const front = U.uPylR;
    const wysokosc = smoothstep(0.05, 0.21, length(q)).mul(U.uPyl.min(1));
    const kleby = szum(q.mul(13).add(dryf)).mul(33).add(24);
    pyl.positionNode = vec3(q, poziom(q.mul(H.pylR)).add(kleby.mul(wysokosc)));
    const xy = uv().mul(2).sub(1);
    const n = szum(xy.mul(9).add(dryf)).mul(0.48).add(szum(xy.mul(27).sub(dryf)).mul(0.33))
      .add(szum(xy.mul(74).add(dryf)).mul(0.19));
    const d = length(xy).sub(front).add(n.sub(0.5).mul(0.34));
    const oblok = smoothstep(-0.32, 0.02, d).mul(smoothstep(-0.02, 0.13, d).oneMinus());
    const mgla = smoothstep(-0.25, 0.08, d).oneMinus().mul(0.38);
    pyl.opacityNode = oblok.add(mgla).mul(n.mul(1.3).add(0.12)).mul(U.uPyl).min(0.9);

    const r = front.max(0.05).mul(H.pylR);
    const h = U.uPyl.min(1).mul(0.6).add(0.4).mul(H.scianaH);
    const brzeg = szum(q.mul(3.8).add(dryf));
    const bok = q.mul(brzeg.mul(0.24).add(0.82));
    sciana.positionNode = vec3(bok, poziom(bok.mul(r)).div(h).add(a.z.mul(brzeg.mul(0.7).add(0.55))));
    const z = uv().y;
    const zaslona = smoothstep(0, 0.26, z).mul(float(1).sub(smoothstep(0.24, 0.86, z)));
    sciana.opacityNode = sciana.opacityNode.mul(zaslona).mul(0.78);
  }
  return { przygotuj, dopasujDoStoku, mapa: { tekstura: mapa, zasieg: R, n: N } };
}
