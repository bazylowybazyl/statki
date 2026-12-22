import * as THREE from 'three/webgpu';
import { If, dot, float, smoothstep, texture, vec3, vec4 } from 'three/tsl';
import { SKALE, clamp, mix as lerp, smooth } from './pole.js';

// Dwa kafle na wszystkie skale. R i G to spadek, B to jasność z okluzją
// szczelin, A rozróżnia lite płyty i osypisko. Wypiek tylko przy starcie.
const BOK = 512;
const bajt = x => Math.round(clamp(x, 0, 1) * 255);
const kafle = [];

function ziarno(x, y, n, sol) {
  let k = Math.imul(x & (n - 1), 1597334677) ^ Math.imul(y & (n - 1), 3812015801) ^ sol;
  k = Math.imul(k ^ (k >>> 16), 0x7feb352d);
  k = Math.imul(k ^ (k >>> 15), 0x846ca68b);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
}

function plama(u, v, n) {
  const x = Math.floor(u * n), y = Math.floor(v * n);
  const a = smooth(0, 1, u * n - x), b = smooth(0, 1, v * n - y);
  return lerp(lerp(ziarno(x, y, n, n), ziarno(x + 1, y, n, n), a),
    lerp(ziarno(x, y + 1, n, n), ziarno(x + 1, y + 1, n, n), a), b) - 0.5;
}

// Różnica odległości od dwóch najbliższych ziaren pozwala osobno
// kształtować szczelinę, wyszczerbienie krawędzi i płaszczyznę odłamu.
function bryla(u, v, n, wynik) {
  const x = Math.floor(u * n), y = Math.floor(v * n);
  let a = 9, b = 9, ton = 0, skos = 0;
  for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) {
    const dx = i + 0.08 + 0.84 * ziarno(i, j, n, 137) - u * n;
    const dy = j + 0.08 + 0.84 * ziarno(i, j, n, 749) - v * n;
    const d = dx * dx + dy * dy;
    if (d < a) {
      b = a;
      a = d;
      ton = ziarno(i, j, n, 2841);
      skos = dx * (ton - 0.5) + dy * (ziarno(i, j, n, 3901) - 0.5);
    } else if (d < b) b = d;
  }
  wynik.krawedz = Math.sqrt(b) - Math.sqrt(a);
  wynik.ton = ton - 0.5;
  wynik.skos = skos;
}

export function mapaPodloza(zbocze = false) {
  const indeks = Number(zbocze);
  if (kafle[indeks]) return kafle[indeks];
  const n = BOK, maska = n - 1, pole = new Float32Array(n * n), rgba = new Uint8Array(4 * n * n);
  const plyta = {}, okruch = {};
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = y * n + x;
    const a = plama(u, v, 4), b = plama(u - v, u + v, 8), c = plama(u, v, 32);
    const d = plama(u + v, v - u, 64), e = plama(u, v, 256), f = ziarno(x, y, n, 73) - 0.5;
    const px = u + a * 0.083 + c * 0.019 + d * 0.006 + f * 0.002;
    const py = v + b * 0.036 + plama(v, u, 32) * 0.016 + e * 0.004;
    if (zbocze) {
      // Rozcięcia zbocza. Zmiana kierunku i szerokości żlebów jest wspólna
      // dla drobnych odgałęzień. Kształty odłamów pojawiają się dopiero niżej.
      const m = px + b * 0.06 + d * 0.004, k = py + a * 0.068;
      const grzbiet = plama(3 * m + k, m - k, 4);
      const faldy = plama(5 * m + k + grzbiet * 0.14, m - 2 * k, 8);
      const rysy = plama(7 * m + 3 * k, 2 * m - k + 0.033 * faldy, 16);
      const dren = Math.abs(grzbiet + faldy * 0.32 + rysy * 0.13);
      const kamien = plama(m - k, m + 2 * k, 32) + 0.58 * d + 0.41 * e + 0.2 * f;
      const zyly = rysy * 0.84 + kamien * 0.58;
      pole[i] = a * 13 + b * 6 + dren * 10 + faldy * 2 + zyly;
      rgba[4 * i + 2] = bajt(0.5 + (dren - 0.18) * 0.44 + b * 0.19 + zyly * 0.25 + c * 0.12);
      rgba[4 * i + 3] = bajt(0.5 + (dren - 0.18) * 0.82 + a * 0.9 - c * 0.47);
      continue;
    }
    bryla(px, py, 8, plyta);
    bryla(v + d * 0.006, u + e * 0.003, 32, okruch);
    const skala = smooth(-0.31, 0.24, b + c * 0.58 - a * 0.69 + d * 0.27);
    const rant = smooth(0, 0.24, plyta.krawedz), styk = smooth(0, 0.1, plyta.krawedz);
    const zwir = smooth(0.01, 0.43, okruch.krawedz + okruch.ton * 0.16);
    const ziarna = d * 0.49 + e * 0.33 + f * 0.21;
    pole[i] = a * 11 + b * 5 + c * 2.2 + ziarna * 1.55
      + lerp(zwir * (1.7 + okruch.ton), rant * (3.4 + plyta.ton * 5 + plyta.skos * 8) + zwir * 0.36, skala);
    rgba[4 * i + 2] = bajt(0.5 + a * 0.26 + c * 0.22 + ziarna * 0.39
      + lerp(okruch.ton * 0.33 + (zwir - 0.44) * 0.24, plyta.ton * 0.27 + (styk - 0.82) * 0.34, skala));
    rgba[4 * i + 3] = bajt(skala);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    rgba[i * 4] = bajt(0.5 + (pole[y * n + ((x + 1) & maska)] - pole[y * n + ((x - 1) & maska)]) * 0.18);
    rgba[i * 4 + 1] = bajt(0.5 + (pole[((y + 1) & maska) * n + x] - pole[((y - 1) & maska) * n + x]) * 0.18);
  }
  const kafel = new THREE.DataTexture(rgba, n, n);
  kafle[indeks] = kafel;
  kafel.generateMipmaps = true;
  kafel.wrapS = kafel.wrapT = THREE.RepeatWrapping;
  kafel.minFilter = THREE.LinearMipmapLinearFilter;
  kafel.magFilter = THREE.LinearFilter;
  kafel.anisotropy = 2;
  kafel.needsUpdate = true;
  return kafel;
}

// [oktawa, okres, siła]. Całkowite dzielniki OKRES gwarantują tę samą fazę po zawinięciu.
const WARSTWY = [[4, 6, 0.72], [7, 8, 0.73], [9, 4, 0.62], [11, 3, 0.71], [14, 4, 0.92]];

// Rzuty ważone kierunkiem na kuli. Zmiana osi dominującej i przejście
// przez biegun są ciągłe. Używamy pochodnych pozycji sprzed rozgałęzień.
export function faktura(u, delta, dir, dx, dy, piksel, adresOktawy, odbij, warstwy = WARSTWY) {
  const spadek = vec3(0).toVar(), ton = float(0).toVar(), plyty = float(0).toVar();
  function warstwa(i, okres, sila) {
    const bok = SKALE[i] * okres;
    const mapa = mapaPodloza(bok > 50);
    If(piksel.lessThan(bok / 9), () => {
      const q = adresOktawy(u, delta, i).div(okres).toVar();
      const gx = odbij(dx, i).div(bok).toVar(), gy = odbij(dy, i).div(bok).toVar();
      const osie = odbij(dir, i).pow2().pow2().toVar();
      const w = osie.div(dot(osie, vec3(1))).toVar();
      const pobierz = para => texture(mapa, q[para]).grad(gx[para], gy[para]).sub(vec4(0.5)).toVar();
      const a = pobierz('yz').mul(w.x), b = pobierz('zx').mul(w.y), c = pobierz('xy').mul(w.z);
      const n = vec3(b.y.add(c.x), c.y.add(a.x), a.y.add(b.x));
      const k = float(1).sub(smoothstep(bok / 32, bok / 9, piksel)).mul(sila).toVar();
      spadek.addAssign(odbij(n, i).mul(k));
      ton.addAssign(a.z.add(b.z).add(c.z).mul(k));
      plyty.addAssign(a.w.add(b.w).add(c.w).mul(k));
    });
  }
  for (const w of warstwy) warstwa(...w);
  const nachylenie = vec3(dot(spadek, u.E), dot(spadek, u.N), dot(spadek, u.Z));
  return { nachylenie, ton, plyty };
}
