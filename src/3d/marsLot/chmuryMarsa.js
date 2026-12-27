// Chmury orbity i ekranu M. Układ pasm oraz fale za wulkanami jak w scripts/planety/mars.py.
// Przy zejściu w atmosferę chmury przestrzenne rysuje silnik Planety 21.
import { Vector4 } from 'three/webgpu';
import {
  If, Loop, abs, clamp, cos, dot, float, floor, fract, ivec3, max, mix, pow, sin, smoothstep, step,
  uint, uniformArray, uvec3, uvec4, vec3, vec4
} from 'three/tsl';
import { wypiekChmur } from '../planetaReguly/wypiekChmur.js';

const R = 3389.5, RAD = Math.PI / 180;
const WULKANY = [[-133.8, 18.65, 1], [-120.5, -8.3, 0.7], [-113, 1, 0.6], [-104.5, 11.8, 0.7], [147.2, 24.8, 0.5]];
let wypiek;

// Szum 3D z wspolne.py. Cztery rogi ściany komórki liczymy razem.
function szum(p, ziarno) {
  const i = uvec3(ivec3(floor(p))).toVar(), f = fract(p).toVar();
  const t = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar();
  const x = uvec4(i.x).add(uvec4(0, 1, 0, 1)).mul(uvec4(0x9e3779b1));
  const y = uvec4(i.y).add(uvec4(0, 0, 1, 1)).mul(uvec4(0x85ebca77));
  const xy = x.bitXor(y).bitXor(uvec4(ziarno.mul(uint(0x9e3779b1)))).toVar();
  function sciana(z) {
    const h = xy.bitXor(uvec4(z.mul(uint(0xc2b2ae3d)))).toVar();
    h.assign(h.bitXor(h.shiftRight(uvec4(15))).mul(uvec4(0x2c1b3c6d)));
    h.assign(h.bitXor(h.shiftRight(uvec4(12))).mul(uvec4(0x297a2d39)));
    const v = vec4(h.bitXor(h.shiftRight(uvec4(15)))).div(4294967295).toVar();
    return mix(mix(v.x, v.y, t.x), mix(v.z, v.w, t.x), t.y);
  }
  return mix(sciana(i.z), sciana(i.z.add(uint(1))), t.z).toVar();
}

function warstwy(dir, skala, ile, ziarno) {
  const s = float(skala).toVar(), waga = float(1).toVar(), suma = float(0).toVar();
  Loop(ile, ({ i }) => {
    const p = dir.mul(s).add(vec3(17.3, -9.1, 4.7).mul(float(i))).toVar();
    suma.addAssign(szum(p, uint(i).mul(uint(101)).add(uint(ziarno))).mul(waga));
    s.mulAssign(2.03);
    waga.mulAssign(0.5);
  });
  return suma.div(2 * (1 - 0.5 ** ile)).toVar();
}

// Parowanie działa w promieniu kilkuset kilometrów. Wystarczą położenia wielkich niecek
// i szerokość oceanu na północy. Zasięg chmur nie wyznacza linii brzegowej.
function nadMorzem(dir, lat) {
  const woda = smoothstep(44, 60, lat).toVar();
  function basen(lon, szer, promien) {
    const c = Math.cos(szer * RAD);
    const os = vec3(c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(szer * RAD));
    woda.assign(max(woda, smoothstep(Math.cos((promien + 7) * RAD), Math.cos((promien - 6) * RAD), dot(dir, os))));
  }
  basen(110, 44, 26);    // Utopia
  basen(-26, 44, 22);    // Acidalia
  basen(-165, 49, 18);   // Amazonis
  basen(87, 12, 9);      // Isidis
  basen(70.5, -42.4, 14); // Hellas
  basen(-43, -49, 7);    // Argyre
  return woda;
}

function fale(lon, lat, cosLat) {
  const wulkany = uniformArray(WULKANY.map(([x, y, s]) => new Vector4(x, y, s, 0)), 'vec4').setName('wulkanyMarsa');
  const wynik = float(0).toVar();
  Loop(WULKANY.length, ({ i }) => {
    const w = wulkany.element(i).toVar(), s = w.z;
    const x = lon.sub(w.x).mul(R * RAD).mul(cosLat).toVar(), y = lat.sub(w.y).mul(R * RAD).toVar();
    If(max(abs(x), abs(y)).lessThan(s.mul(1100)), () => {
      // Wiatr ze wschodu. Fala za szczytem rozprasza się na dystansie do 950 km.
      const u = x.negate().sub(s.mul(120)).toVar();
      const znos = (km, nr) => szum(vec3(x.div(km), y.div(km), float(i).add(nr).mul(13.37)), uint(i).add(uint(nr)));
      const faza = u.add(znos(45, 71).mul(70)).div(s.mul(55)).mul(2 * Math.PI);
      const pas = smoothstep(0.25, 0.85, cos(faza).mul(0.5).add(0.5));
      const obw = smoothstep(-60, 80, u.div(s)).mul(smoothstep(300, 950, u.div(s)).oneMinus())
        .mul(smoothstep(120, 420, abs(y.add(u.mul(0.15))).div(s)).oneMinus());
      wynik.assign(max(wynik, pas.mul(obw).mul(smoothstep(0.3, 0.7, znos(30, 70))).mul(0.3)));
    });
  });
  return wynik;
}

function pokrywa(uv) {
  const lon = uv.x.sub(0.5).mul(360).toVar(), lat = uv.y.sub(0.5).mul(180).toVar(), b = abs(lat).toVar();
  const c = cos(lat.mul(RAD)).toVar();
  const dir = vec3(c.mul(cos(lon.mul(RAD))), c.mul(sin(lon.mul(RAD))), sin(lat.mul(RAD))).toVar();
  const wiatr = warstwy(dir, 3, 2, 61);
  const masa = warstwy(vec3(dir.x.add(wiatr.mul(0.4)), dir.y, dir.z.mul(1.6)).toVar(), 3.4, 6, 60);
  const pas = smoothstep(15, 40, b).mul(smoothstep(50, 70, b).oneMinus()).mul(0.65).add(0.35);
  const chmury = smoothstep(0.55, 0.8, masa.add(nadMorzem(dir, lat).mul(0.12))).mul(pas).mul(0.85);
  const czapa = smoothstep(74, 82, b).mul(0.25);
  // Poprzedni generator określał biel w sRGB. Materiał globu czyta krycie w świetle liniowym.
  const k = clamp(chmury.add(fale(lon, lat, c)).add(czapa), 0, 1).toVar();
  return vec3(mix(k.div(12.92), pow(k.add(0.055).div(1.055), 2.4), step(0.04045, k)));
}

/** Jeden wypiek w rozgrzewce na cały lot. */
export function chmuryMarsa() {
  return wypiek ??= wypiekChmur('Mars — chmury globu', 'chmuryMarsa', pokrywa);
}
