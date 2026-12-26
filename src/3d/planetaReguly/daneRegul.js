// Dane planety z reguł na karcie: drobne wysokości, hasz szumu i kilka małych pól liczbowych. Materiał buduje się z pustych tekstur, a liczby
// wchodzą przez `wczytaj`, więc planeta nic nie dokłada do kompilacji shaderów. Odczyty odpowiadają `scripts/planety/reguly/dane.mjs`.
import { ClampToEdgeWrapping, DataTexture, Vector3, LinearFilter, LinearMipmapLinearFilter, NearestFilter, RGBAFormat, RepeatWrapping, UnsignedByteType } from 'three/webgpu';
import { clamp, float, floor, fract, int, mix, ivec2, ivec3, texture, textureLoad, uint, uniform, uvec3, vec2, vec3, vec4 } from 'three/tsl';
import { mapaRzezby } from '../../../dema/planeta-seamless/rzezbaTSL.js';
import { RAZY } from '../../game/planeta21/rzezbaPomiaru.js';

/** Tablica bajtów RGBA jako tekstura: długość zawinięta, wiersz 0 = biegun południowy. */
export function polePlanety(nazwa, w, h, { filtr = true, typ = UnsignedByteType } = {}) {
  const t = new DataTexture(null, w, h, RGBAFormat, typ);
  t.name = nazwa;
  t.wrapS = RepeatWrapping; t.wrapT = ClampToEdgeWrapping;
  t.magFilter = filtr ? LinearFilter : NearestFilter;
  t.minFilter = filtr ? LinearMipmapLinearFilter : NearestFilter;
  t.generateMipmaps = filtr;
  return t;
}
/** Dokładny teksel (x, y): długość zawinięta, szerokość przycięta. Bez próbnika, a karta ma ich 16 na etap. */
export const teksel = (t, w, h) => (x, y) => textureLoad(t, ivec2(int(x).add(w).mod(w), clamp(int(y), 0, h - 1)));
/** Odczyt dwuliniowy bez próbnika (tekstura z `filtr: false`): w gruncie pod okrętem liczy się każdy z szesnastu. */
export function dwuliniowo(t, w, h) {
  const wez = teksel(t, w, h);
  return uv => { const q = vec2(uv).mul(vec2(w, h)).sub(0.5).toVar(), a = floor(q).toVar(), f = q.sub(a).toVar(); return mix(mix(wez(a.x, a.y), wez(a.x.add(1), a.y), f.x), mix(wez(a.x, a.y.add(1)), wez(a.x.add(1), a.y.add(1)), f.x), f.y); };
}

/**
 * Cztery liczby 0…1 z węzła całkowitego: hasz pcg3d liczony na karcie. Kostka szumu silnika powtarza się co 64 komórki, więc drobne skale
 * układały się z orbity w powtarzalny wzór. To samo na procesorze: `scripts/planety/reguly/dane.mjs`.
 */
export function losowe(p) {
  const v = uvec3(ivec3(p)).toVar(), wymieszaj = () => { v.x.addAssign(v.y.mul(v.z)); v.y.addAssign(v.z.mul(v.x)); v.z.addAssign(v.x.mul(v.y)); };
  v.assign(v.mul(uint(1664525)).add(uint(1013904223))); wymieszaj();
  v.assign(v.bitXor(v.shiftRight(uvec3(16)))); wymieszaj();
  return vec4(vec3(v.bitAnd(uvec3(65535))).div(65535), float(v.x.shiftRight(uint(16))).div(65535));
}

/** Część `D` wspólna dla planet: wysokości i szum. `wczytaj({ rzezba })` — half float `Uint16Array` (`rzezbaKarty`). */
export function daneRegul(R) {
  const w = 2048 * RAZY, h = 1024 * RAZY, rzezba = mapaRzezby({ w, h }, null);
  // Oko w promieniach planety (osie generatora) i wysokość gruntu pod nim w tej samej miarze: pisze je `gruntZOrbity.klatka`.
  return { R, tekstury: [rzezba], oko: uniform(new Vector3(0, 0, 3)), gruntPodOkiem: uniform(0),
    // Słońce w osiach generatora i siła cieni rzucanych: przy gruncie rzuca je już teren silnika.
    slonce: uniform(new Vector3(0, 1, 0)), ileCienia: uniform(1),
    wezel: (x, y) => textureLoad(rzezba, ivec2(int(x).bitAnd(int(w - 1)), clamp(int(y), 0, h - 1))).r,
    poziom: (uv, lod) => texture(rzezba, vec2(fract(uv.x), uv.y), float(lod)).r,
    losowe,
    wczytaj(dane) { rzezba.image.data = dane; rzezba.needsUpdate = true; } };
}
