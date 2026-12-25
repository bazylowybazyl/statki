// src/3d/mapyBc7.js — mapa planety w formacie skompresowanym karty (BC7), kodowana przez samą kartę po wysłaniu.
//
// Mapa 8192 × 4096 z mipmapami zajmuje w RGBA8 171 MB, w BC7 43 MB, a próbkuje się tak samo. Koduje kernel compute, porcjami po kilka
// ms, więc nie ma nowych plików ani zależności. Jakość na mapach gry i czasy: docs/nowa-gra/PAMIEC-map-planet-2026-12-23.md,
// narzędzie scripts/webgpu/mapy-bc7.mjs. Mapy normalnych zostają w RGBA8: ich błąd (40 dB) widać w świetle, a BC5 ma tylko dwa kanały.
//
// Surowy WGSL zamiast TSL: kernel czyta poziomy mipmap przez widok bez sRGB i pisze do bufora kopiowanego do tekstury blokowej, a three r183
// nie umie ani jednego, ani drugiego. Tryb 6: dwa końce barwy (7 bitów i bit wspólny), 16 stopni, alfa zawsze 1.

const WGSL = `
@group(0) @binding(0) var mapa: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> bloki: array<vec4u>;
@group(0) @binding(2) var<uniform> u: vec4u;      // bloków w wierszu bufora, pierwszy wiersz bloków, szerokość i wysokość w blokach
const W = array<i32, 16>(0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64);
var<private> p: array<vec3f, 16>;
var<private> nr: array<u32, 16>;
var<private> r: vec4u;
fn bity(v: u32, od: u32, ile: u32) { let i = od >> 5u; let s = od & 31u; r[i] |= v << s; if (s + ile > 32u) { r[i + 1u] |= v >> (32u - s); } }
/** Najlepszy stopień każdego piksela przy końcach e0, e1; suma kwadratów błędu. */
fn blad(e0: vec3f, e1: vec3f) -> f32 {
  let d = e1 - e0; let dd = max(dot(d, d), 1e-6); var s = 0.0;
  for (var i = 0; i < 16; i++) {
    let n = i32(round(clamp(dot(p[i] - e0, d) / dd, 0.0, 1.0) * 15.0)); var naj = 1e9;
    for (var j = max(n - 1, 0); j <= min(n + 1, 15); j++) {
      let q = p[i] - floor((e0 * f32(64 - W[j]) + e1 * f32(W[j]) + 32.0) / 64.0); let g = dot(q, q);
      if (g < naj) { naj = g; nr[i] = u32(j); }
    }
    s += naj;
  }
  return s;
}
fn kwant(c: vec3f, bit: f32) -> vec3f { return clamp(round((c - bit) * 0.5), vec3f(0.0), vec3f(127.0)) * 2.0 + bit; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= u.z || g.y + u.y >= u.w) { return; }
  let rog = vec2u(g.x, g.y + u.y) * 4u; let kres = textureDimensions(mapa) - 1u; var m = vec3f(0.0);
  for (var i = 0u; i < 16u; i++) { p[i] = round(textureLoad(mapa, min(rog + vec2u(i & 3u, i >> 2u), kres), 0).rgb * 255.0); m += p[i]; }
  m /= 16.0;
  var A = mat3x3f(); for (var i = 0; i < 16; i++) { let q = p[i] - m; A += mat3x3f(q * q.x, q * q.y, q * q.z); }
  var os = vec3f(0.6, 0.62, 0.5); for (var i = 0; i < 6; i++) { let v = A * os; os = v / max(length(v), 1e-6); }
  var lo = 1e9; var hi = -1e9; for (var i = 0; i < 16; i++) { let k = dot(p[i] - m, os); lo = min(lo, k); hi = max(hi, k); }
  var a = m + os * lo; var c = m + os * hi; var naj = 1e12; var ea = vec3f(0.0); var ec = vec3f(0.0);
  for (var krok = 0; krok < 4; krok++) {
    for (var w = 0; w < 4; w++) { let qa = kwant(a, f32(w & 1)); let qc = kwant(c, f32(w >> 1)); let e = blad(qa, qc); if (e < naj) { naj = e; ea = qa; ec = qc; } }
    // najmniejsze kwadraty: końce najlepsze dla obecnych stopni
    _ = blad(ea, ec); var aa = 0.0; var ab = 0.0; var bb = 0.0; var xa = vec3f(0.0); var xb = vec3f(0.0);
    for (var i = 0; i < 16; i++) { let k = f32(W[nr[i]]) / 64.0; let l = 1.0 - k; aa += l * l; ab += l * k; bb += k * k; xa += p[i] * l; xb += p[i] * k; }
    let det = aa * bb - ab * ab; if (abs(det) < 1e-4) { break; }
    a = clamp((xa * bb - xb * ab) / det, vec3f(0.0), vec3f(255.0)); c = clamp((xb * aa - xa * ab) / det, vec3f(0.0), vec3f(255.0));
  }
  _ = blad(ea, ec);
  if (nr[0] > 7u) { let z = ea; ea = ec; ec = z; for (var i = 0; i < 16; i++) { nr[i] = 15u - nr[i]; } }
  let x = vec3u(ea); let y = vec3u(ec); r = vec4u(0u); bity(64u, 0u, 7u);
  for (var k = 0u; k < 3u; k++) { bity(x[k] >> 1u, 7u + k * 14u, 7u); bity(y[k] >> 1u, 14u + k * 14u, 7u); }
  bity(127u, 49u, 7u); bity(127u, 56u, 7u); bity(x.x & 1u, 63u, 1u); bity(y.x & 1u, 64u, 1u);
  bity(nr[0], 65u, 3u); for (var i = 1u; i < 16u; i++) { bity(nr[i], 64u + i * 4u, 4u); }
  bloki[g.y * u.x + g.x] = r;
}`;

/** Wierszy bloków na jeden krok: przy mapie szerokiej na 8192 to ok. 1–1,5 ms karty. */
const WIERSZY = 64;

/** Prostokąty jednego kodowania po kolei: { l: poziom, bw, bh: bloki poziomu, y, n: wiersze bloków }. Małe poziomy mają po jednym. */
export function planKodowania(w, h, poziomow) {
  const plan = [];
  for (let l = 0; l < poziomow; l++) {
    const bw = Math.ceil(Math.max(1, w >> l) / 4), bh = Math.ceil(Math.max(1, h >> l) / 4);
    for (let y = 0; y < bh; y += WIERSZY) plan.push({ l, bw, bh, y, n: Math.min(WIERSZY, bh - y) });
  }
  return plan;
}

/** Karta umie BC7, a wymiary są wielokrotnością bloku. */
export const moznaBc7 = (device, w, h) => device.features.has('texture-compression-bc') && w % 4 === 0 && h % 4 === 0;

export class KoderBc7 {
  constructor(device) {
    this.device = device;
    this.potok = null;
    this.zepsuty = false;      // kernel się nie zbudował: mapy zostają w RGBA8
    this.gotowy = device.createComputePipelineAsync({ label: 'mapa planety BC7', layout: 'auto', compute: { module: device.createShaderModule({ code: WGSL, label: 'mapa planety BC7' }), entryPoint: 'main' } })
      .then((p) => { this.potok = p; }, (e) => { this.zepsuty = true; console.warn('[mapy planet] BC7:', e?.message ?? e); });
  }

  /** Zaczyna kodować teksturę RGBA8 z kompletem mipmap (`viewFormats` z rgba8unorm). Wynik ma te same wymiary i ten sam zapis sRGB. */
  zacznij(zrodlo) {
    const { device } = this, srgb = zrodlo.format.endsWith('-srgb');
    return { zrodlo, plan: planKodowania(zrodlo.width, zrodlo.height, zrodlo.mipLevelCount), i: 0, bufor: null, stale: null,
      wynik: device.createTexture({ label: `mapa planety BC7 ${zrodlo.width}`, size: { width: zrodlo.width, height: zrodlo.height }, mipLevelCount: zrodlo.mipLevelCount,
        format: srgb ? 'bc7-rgba-unorm-srgb' : 'bc7-rgba-unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC }) };
  }

  /** Jedna porcja: pasek poziomu 0 albo wszystko, co zostało z małych poziomów, w granicach jednego paska. → true, gdy mapa jest gotowa. */
  krok(z) {
    const { device, potok } = this, naj = z.plan[0], stride0 = Math.max(16, naj.bw);
    if (!z.bufor) {
      z.bufor = device.createBuffer({ label: 'mapa planety BC7', size: stride0 * WIERSZY * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
      z.stale = device.createBuffer({ label: 'mapa planety BC7 stałe', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    }
    let bloki = 0;
    do {
      const q = z.plan[z.i++], stride = Math.max(16, Math.ceil(q.bw / 16) * 16);      // wiersz kopii: wielokrotność 256 bajtów
      device.queue.writeBuffer(z.stale, 0, new Uint32Array([stride, q.y, q.bw, q.bh]));
      const e = device.createCommandEncoder({ label: 'mapa planety BC7' }), c = e.beginComputePass({ label: 'mapa planety BC7' });
      c.setPipeline(potok);
      c.setBindGroup(0, device.createBindGroup({ label: 'mapa planety BC7', layout: potok.getBindGroupLayout(0), entries: [
        { binding: 0, resource: z.zrodlo.createView({ format: 'rgba8unorm', baseMipLevel: q.l, mipLevelCount: 1 }) },
        { binding: 1, resource: { buffer: z.bufor } }, { binding: 2, resource: { buffer: z.stale } }] }));
      c.dispatchWorkgroups(Math.ceil(q.bw / 8), Math.ceil(q.n / 8)); c.end();
      e.copyBufferToTexture({ buffer: z.bufor, bytesPerRow: stride * 16 }, { texture: z.wynik, mipLevel: q.l, origin: { x: 0, y: q.y * 4, z: 0 } }, { width: q.bw * 4, height: q.n * 4, depthOrArrayLayers: 1 });
      device.queue.submit([e.finish()]);
      bloki += q.bw * q.n;
    } while (z.i < z.plan.length && bloki + z.plan[z.i].bw * z.plan[z.i].n <= naj.bw * WIERSZY);
    if (z.i < z.plan.length) return false;
    z.bufor.destroy(); z.stale.destroy();
    return true;
  }

  porzuc(z) { z.bufor?.destroy(); z.stale?.destroy(); z.wynik.destroy(); }
}
