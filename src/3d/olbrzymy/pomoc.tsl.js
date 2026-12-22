// Drobne narzędzia grafów sceny olbrzymów.
import { LinearFilter, RepeatWrapping, StorageTexture, Storage3DTexture, HalfFloatType, UnsignedByteType, Vector4 } from 'three/webgpu';
import { Fn, If, Return, float, instanceIndex, ivec3, uint, uniformArray, uvec2, uvec3, vec2, vec3, vec4 } from 'three/tsl';
import { POLA, WEKTORY_PROFILU, naUniformy } from '../../game/olbrzymy/profil.js';

const ZERO = { float: () => float(0), vec2: () => vec2(0), vec3: () => vec3(0), vec4: () => vec4(0) };
/** Zmienna o stałym typie przypisana w miejscu. Bez niej budowa grafu z wieloma współdzielonymi węzłami rośnie wykładniczo (`webgpu-tsl`, 40). */
export const zm = (typ, wyrazenie) => { const v = ZERO[typ]().toVar(); v.assign(wyrazenie); return v; };
export const odw = x => float(1).sub(x);

/** Adres piksela dla `compute(n, [64])` w kafelkach 8 × 8. `rozmiar` — węzeł vec2 albo liczba boku. */
export function kafel8(szer, wys = szer) {
  const w = uint(szer).add(7).div(8), blok = instanceIndex.div(64);
  const id = uvec2(blok.mod(w).mul(8).add(instanceIndex.mod(8)), blok.div(w).mul(8).add(instanceIndex.div(8).mod(8))).toVar();
  If(id.x.greaterThanEqual(uint(szer)).or(id.y.greaterThanEqual(uint(wys))), () => { Return(); });
  return id;
}
export const kafli8 = (w, h) => Math.ceil(w / 8) * Math.ceil(h / 8) * 64;

export function pole2D(nazwa, w, h, typ = HalfFloatType) {
  const t = new StorageTexture(w, h);
  t.name = 'Olbrzym — ' + nazwa;
  t.type = typ;
  t.generateMipmaps = false;
  t.minFilter = t.magFilter = LinearFilter;
  return t;
}
export function pole3D(nazwa, w, h, d, { typ = HalfFloatType, zawijaj = false } = {}) {
  const t = new Storage3DTexture(w, h, d);
  t.name = 'Olbrzym — ' + nazwa;
  t.type = typ;
  t.generateMipmaps = false;
  t.minFilter = t.magFilter = LinearFilter;
  if (zawijaj) t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  return t;
}
export { UnsignedByteType, HalfFloatType };

/** Profil planety jako tablica uniformów: `P.nazwa` to węzeł pola z `POLA`, `ustaw(profil)` podmienia liczby bez zmiany grafu. */
export function uniformyProfilu() {
  const wektory = Array.from({ length: WEKTORY_PROFILU }, () => new Vector4(0, 0, 0, 0));
  const tablica = uniformArray(wektory, 'vec4').setName('profilOlbrzyma'), P = {}, dane = new Float32Array(WEKTORY_PROFILU * 4);
  for (const [nazwa, [wektor, od, ile]] of Object.entries(POLA)) {
    Object.defineProperty(P, nazwa, { enumerable: true, get() { const v = tablica.element(wektor), s = 'xyzw'.slice(od, od + ile); return v[s]; } });
  }
  return { P, ustaw(profil) { naUniformy(profil, dane); wektory.forEach((v, i) => v.fromArray(dane, i * 4)); } };
}

/** Liczba 0…1 z kratki (funkcja czysta, okresowa). */
export const kratka = /*@__PURE__*/ Fn(([c, okres, sol]) => {
  const w = c.mod(okres).add(okres).mod(okres);
  const q = uvec3(w).add(uvec3(sol, sol.mul(uint(7)), sol.mul(uint(13)))).mul(uvec3(1597334673, 3812015801, 2798796415)).toVar();
  const h = q.x.bitXor(q.y).bitXor(q.z).mul(uint(1597334673)).toVar();
  h.assign(h.bitXor(h.shiftRight(uint(16))));
  h.assign(h.mul(uint(2246822519)));
  h.assign(h.bitXor(h.shiftRight(uint(13))));
  return float(h.bitAnd(uint(0xFFFFFF))).div(16777215);
}).setLayout({ name: 'olbrzymKratka', type: 'float', inputs: [{ name: 'c', type: 'ivec3' }, { name: 'okres', type: 'int' }, { name: 'sol', type: 'uint' }] });
export { ivec3 };
