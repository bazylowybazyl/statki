// Dane planety z reguł na karcie: drobne wysokości, kostka szumu i kilka małych pól liczbowych. Materiał buduje się z pustych tekstur, a liczby
// wchodzą przez `wczytaj`, więc planeta nic nie dokłada do kompilacji shaderów. Odczyty odpowiadają `scripts/planety/reguly/dane.mjs`.
import { ClampToEdgeWrapping, Data3DTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, NearestFilter, RGBAFormat, RepeatWrapping } from 'three/webgpu';
import { clamp, float, floor, fract, ivec2, ivec3, mix, texture, texture3D, textureLoad, vec2 } from 'three/tsl';
import { mapaRzezby } from '../../../dema/planeta-seamless/rzezbaTSL.js';
import { N, szum3D } from '../../game/planeta21/pole.js';
import { RAZY } from '../../game/planeta21/rzezbaPomiaru.js';
import { oddajDanePoWyslaniu } from '../tsl/kopiaCpu.js';

/** Tablica bajtów RGBA jako tekstura: długość zawinięta, wiersz 0 = biegun południowy. */
export function polePlanety(nazwa, w, h, { filtr = true } = {}) {
  const t = new DataTexture(null, w, h, RGBAFormat);
  t.name = nazwa;
  t.wrapS = RepeatWrapping; t.wrapT = ClampToEdgeWrapping;
  t.magFilter = filtr ? LinearFilter : NearestFilter;
  t.minFilter = filtr ? LinearMipmapLinearFilter : NearestFilter;
  t.generateMipmaps = filtr;
  return t;
}
/** Odczyt dwuliniowy bez próbnika (karta ma ich 16 na etap): dla tekstur z filtrem „najbliższy”. */
export function bezProbnika(t, uv) {
  const { width, height } = t.image, q = uv.mul(vec2(width, height)).sub(0.5).toVar(), a = floor(q).toVar(), f = q.sub(a).toVar();
  const wez = (x, y) => { const p = a.add(vec2(x, y)); return textureLoad(t, ivec2(p.x.sub(floor(p.x.div(width)).mul(width)), clamp(p.y, 0, height - 1))); };
  return mix(mix(wez(0, 0), wez(1, 0), f.x), mix(wez(0, 1), wez(1, 1), f.x), f.y);
}

/** Część `D` wspólna dla planet: wysokości i szum. `wczytaj({ rzezba })` — half float `Uint16Array` (`rzezbaKarty`). */
export function daneRegul(R) {
  const w = 2048 * RAZY, h = 1024 * RAZY, rzezba = mapaRzezby({ w, h }, null);
  const szum = new Data3DTexture(szum3D(21), N, N, N);
  szum.format = RGBAFormat; szum.needsUpdate = true;
  return { R, tekstury: [rzezba, szum],
    wezel: (x, y) => textureLoad(rzezba, ivec2(ivec2(x, 0).x.bitAnd(w - 1), clamp(y, 0, h - 1))).r,
    poziom: (uv, lod) => texture(rzezba, vec2(fract(uv.x), uv.y), float(lod)).r,
    losowe: p => texture3D(szum, ivec3(p).mul(ivec3(13, 19, 23)).bitAnd(ivec3(N - 1))).setSampler(false),
    wczytaj(dane) { rzezba.image.data = dane; rzezba.needsUpdate = true; } };
}
export { oddajDanePoWyslaniu };
