// DZIURY W MODELU BUDYNKU. Gra rysuje jedną stronę ściany, więc ściana trafiona od tyłu jest niewidoczna i widać przez nią na wylot.
// Skrypt strzela promieniami z kamery nad miastem (elewacja 15–75°, wszystkie kursy) w losowe punkty bryły; szyby (rola 31) i liście od tyłu
// przepuszczają. Do ok. 1% to drobiazgi (żebra, krawędzie lądowisk), więcej znaczy, że brakuje ściany.
//   node scripts/blender/biura-miasta/dziury.mjs <plik.glb…> [--promieni 2500] [--szczegoly]
import fs from 'node:fs';
const PALETA = ['okladzina','wneka','grafit','zloto','okno','okno-klatka','dach','nawierzchnia','urzadzenia','meble','panel-pv','swiatlo','szklo','drzwi','swietlik','zielen','ekran','szyld','neon-cyjan','neon-magenta','neon-koral','neon-zloto','witryna','okno-biuro','zar','para','lampa-ostrz','tasma','szklo-hali','plama','pasy','szyba'];
/** Budowla tn-1 z GLB bez three: pozycje (Z w górę), role, par, indeks. */
function wczytaj(plik) {
  const b = fs.readFileSync(plik), jl = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = b.subarray(20 + jl + 8), out = {};
  const acc = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], off = (v.byteOffset || 0) + (a.byteOffset || 0), T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array, 5121: Uint8Array }[a.componentType];
    const kop = new Uint8Array(a.count * n * T.BYTES_PER_ELEMENT); kop.set(bin.subarray(off, off + kop.length)); return new T(kop.buffer); };
  for (const m of j.nodes) {
    const p = j.meshes[m.mesh].primitives[0], P0 = acc(p.attributes.POSITION), N0 = acc(p.attributes.NORMAL), n = P0.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) { pos[3*k] = P0[3*k]; pos[3*k+1] = -P0[3*k+2]; pos[3*k+2] = P0[3*k+1]; nor[3*k] = N0[3*k]; nor[3*k+1] = -N0[3*k+2]; nor[3*k+2] = N0[3*k+1]; }
    out[m.name] = { n, pos, nor, rola: acc(p.attributes._ROLA), par: acc(p.attributes._PAR), uv1: acc(p.attributes.TEXCOORD_1), uv: acc(p.attributes.TEXCOORD_0), idx: acc(p.indices) };
  }
  return out;
}
const A = process.argv.slice(2), n = A.indexOf('--promieni') >= 0 ? +A[A.indexOf('--promieni') + 1] : 2500, pliki = A.filter((a) => a.endsWith('.glb'));
for (const f of pliki) for (const lod of ['lod0', 'lod1']) {
  const { pos, rola, par, idx } = wczytaj(f)[lod], T = idx.length / 3, D = new Float32Array(T * 12), R = new Uint8Array(T); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 0, z1 = -1e9;
  for (let t = 0; t < T; t++) {
    const i = idx[3 * t] * 3, j = idx[3 * t + 1] * 3, k = idx[3 * t + 2] * 3, d = t * 12; R[t] = Math.round(rola[2 * idx[3 * t]]) % 32; if (R[t] === 11 && par[3 * idx[3 * t] + 2] > 2.6) R[t] = 111;          // liść: z tyłu niewidoczny z założenia
    for (let q = 0; q < 3; q++) { D[d + q] = pos[i + q]; D[d + 3 + q] = pos[j + q] - pos[i + q]; D[d + 6 + q] = pos[k + q] - pos[i + q]; }
    D[d + 9] = D[d + 4] * D[d + 8] - D[d + 5] * D[d + 7]; D[d + 10] = D[d + 5] * D[d + 6] - D[d + 3] * D[d + 8]; D[d + 11] = D[d + 3] * D[d + 7] - D[d + 4] * D[d + 6];
    for (const s of [i, j, k]) { x0 = Math.min(x0, pos[s]); x1 = Math.max(x1, pos[s]); y0 = Math.min(y0, pos[s + 1]); y1 = Math.max(y1, pos[s + 1]); z1 = Math.max(z1, pos[s + 2]); }
  }
  let s = 7; const los = () => (s = (s * 16807) % 2147483647) / 2147483647, tyl = {}, miejsca = []; let traf = 0, zle = 0;
  for (let q = 0; q < n; q++) {
    const c = [x0 + (x1 - x0) * los(), y0 + (y1 - y0) * los(), z0 + (z1 - z0) * los()], el = (15 + 60 * los()) * Math.PI / 180, az = los() * 6.2832, d = [-Math.cos(el) * Math.cos(az), -Math.cos(el) * Math.sin(az), -Math.sin(el)], o = c.map((v, i) => v - d[i] * 900); let b = 1e9, bt = -1, przod = 1e9;
    for (let t = 0; t < T; t++) {
      if (R[t] === 31) continue; const e = t * 12, px = d[1] * D[e + 8] - d[2] * D[e + 7], py = d[2] * D[e + 6] - d[0] * D[e + 8], pz = d[0] * D[e + 7] - d[1] * D[e + 6], det = D[e + 3] * px + D[e + 4] * py + D[e + 5] * pz; if (det > -1e-9 && det < 1e-9) continue;
      const iv = 1 / det, tx = o[0] - D[e], ty = o[1] - D[e + 1], tz = o[2] - D[e + 2], u = (tx * px + ty * py + tz * pz) * iv; if (u < 0 || u > 1) continue;
      const qx = ty * D[e + 5] - tz * D[e + 4], qy = tz * D[e + 3] - tx * D[e + 5], qz = tx * D[e + 4] - ty * D[e + 3], v = (d[0] * qx + d[1] * qy + d[2] * qz) * iv; if (v < 0 || u + v > 1) continue;
      const w = (D[e + 6] * qx + D[e + 7] * qy + D[e + 8] * qz) * iv; if (w > 0 && !(R[t] === 111 && d[0] * D[e + 9] + d[1] * D[e + 10] + d[2] * D[e + 11] > 0)) { if (w < b) { b = w; bt = t; } if (w < przod && d[0] * D[e + 9] + d[1] * D[e + 10] + d[2] * D[e + 11] < 0) przod = w; }
    }
    if (bt < 0) continue; traf++; const e = bt * 12; if (przod - b > 0.12) { zle++; const k = PALETA?.[R[bt]] || R[bt]; tyl[k] = (tyl[k] || 0) + 1; if (A.includes('--szczegoly') && zle < 26) { const l = Math.hypot(D[e + 9], D[e + 10], D[e + 11]), m = [0, 1, 2].map((i) => +(D[e + i] + (D[e + 3 + i] + D[e + 6 + i]) / 3).toFixed(1)); console.log('   ', lod, k, 'trafienie', o.map((v, i) => +(v + d[i] * b).toFixed(1)).join(','), 'normalna', [9, 10, 11].map((i) => +(D[e + i] / l).toFixed(2)).join(','), 'pole', +(l / 2).toFixed(2), 'środek', m.join(','), 'promień', d.map((v) => +v.toFixed(2)).join(','), 'do przodu', +(przod - b).toFixed(1)); }
      if (miejsca.length < 5) miejsca.push(o.map((v, i) => +(v + d[i] * b).toFixed(1)).join(',')); }
  }
  console.log(f.split(/[\\/]/).pop().replace('.glb', ''), lod, `${(100 * zle / traf).toFixed(2)}% tyłem (${zle}/${traf})`, JSON.stringify(tyl), miejsca.join(' '));
}
