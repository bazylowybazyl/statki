// Mapy planet w skompresowanych formatach karty (BC7, BC1): jakość, czas i pamięć na prawdziwych plikach. Gra tego nie używa.
//   node scripts/webgpu/mapy-bc7.mjs [--mapy earth/earth_lot_color,earth/earth_lot_normal,…] [--out .tmp/mapy-bc7]
// Koduje sama karta (compute, bez zależności i bez nowych plików): BC7 tryb 6 (dwa końce barwy 7 bitów + bit wspólny, 16 stopni)
// i BC1 (565, 4 stopnie). Wynik: PSNR [dB], największy błąd kanału, czas kodowania, a w `--out` wycinki oryginał | BC7 | BC1 w skali 4:1.
process.env.HULLFALL_CHROME_MAX ??= '1';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, parseArgs, attachLogs } from './wspolne.mjs';

const args = parseArgs(), out = args.out || '.tmp/mapy-bc7';
const mapy = String(args.mapy || 'earth/earth_lot_color,earth/earth_lot_normal,earth/earth_lot_night,earth/earth_lot_clouds,mars/mars_hf_color,mercury/mercury_hf_color,saturn/saturn_hf_color').split(',');
mkdirSync(out, { recursive: true });

const KODER = (bc7) => `
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> b: array<vec4u>;
@group(0) @binding(2) var<uniform> u: vec4u;      // x: bloków w wierszu, y: pierwszy wiersz bloków
const W = array<i32, 16>(0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64);
var<private> p: array<vec3f, 16>;
var<private> nr: array<u32, 16>;
var<private> r: vec4u;
fn bity(v: u32, od: u32, ile: u32) { let i = od >> 5u; let s = od & 31u; r[i] |= v << s; if (s + ile > 32u) { r[i + 1u] |= v >> (32u - s); } }
fn blad(e0: vec3f, e1: vec3f) -> f32 {
  let d = e1 - e0; let dd = max(dot(d, d), 1e-6); var s = 0.0;
  for (var i = 0; i < 16; i++) {
    let k = clamp(dot(p[i] - e0, d) / dd, 0.0, 1.0);
    ${bc7 ? `let n = i32(round(k * 15.0)); var naj = 1e9;
    for (var j = max(n - 1, 0); j <= min(n + 1, 15); j++) { let c = floor((e0 * f32(64 - W[j]) + e1 * f32(W[j]) + 32.0) / 64.0); let q = p[i] - c; let g = dot(q, q); if (g < naj) { naj = g; nr[i] = u32(j); } }
    s += naj;` : `let n = round(k * 3.0); nr[i] = u32(n); let q = p[i] - mix(e0, e1, n / 3.0); s += dot(q, q);`}
  } return s; }
fn waga(i: u32) -> f32 { return ${bc7 ? 'f32(W[i]) / 64.0' : 'f32(i) / 3.0'}; }
${bc7 ? 'fn kwant(c: vec3f, b0: f32) -> vec3f { return clamp(round((c - b0) * 0.5), vec3f(0.0), vec3f(127.0)) * 2.0 + b0; }'
    : 'fn kwant(c: vec3f, b0: f32) -> vec3f { let m = vec3f(31.0, 63.0, 31.0); let k = vec3u(round(clamp(c, vec3f(0.0), vec3f(255.0)) / 255.0 * m)); return vec3f(vec3u((k.x << 3u) | (k.x >> 2u), (k.y << 2u) | (k.y >> 4u), (k.z << 3u) | (k.z >> 2u))); }'}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let blok = vec2u(g.x, g.y + u.y); var m = vec3f(0.0);
  for (var i = 0u; i < 16u; i++) { p[i] = round(textureLoad(t, blok * 4u + vec2u(i & 3u, i >> 2u), 0).rgb * 255.0); m += p[i]; }
  m /= 16.0;
  var A = mat3x3f(); for (var i = 0; i < 16; i++) { let q = p[i] - m; A += mat3x3f(q * q.x, q * q.y, q * q.z); }
  var os = vec3f(0.6, 0.62, 0.5); for (var i = 0; i < 6; i++) { let v = A * os; os = v / max(length(v), 1e-6); }
  var lo = 1e9; var hi = -1e9; for (var i = 0; i < 16; i++) { let k = dot(p[i] - m, os); lo = min(lo, k); hi = max(hi, k); }
  var a = m + os * lo; var c = m + os * hi; var naj = 1e12; var ea = vec3f(0.0); var ec = vec3f(0.0);
  for (var krok = 0; krok < 4; krok++) {
    for (var w = 0; w < ${bc7 ? 4 : 1}; w++) { let qa = kwant(a, f32(w & 1)); let qc = kwant(c, f32(w >> 1)); let e = blad(qa, qc); if (e < naj) { naj = e; ea = qa; ec = qc; } }
    // najmniejsze kwadraty: końce najlepsze dla obecnych stopni
    _ = blad(ea, ec); var aa = 0.0; var ab = 0.0; var bb = 0.0; var xa = vec3f(0.0); var xb = vec3f(0.0);
    for (var i = 0; i < 16; i++) { let k = waga(nr[i]); let l = 1.0 - k; aa += l * l; ab += l * k; bb += k * k; xa += p[i] * l; xb += p[i] * k; }
    let det = aa * bb - ab * ab; if (abs(det) < 1e-4) { break; }
    a = clamp((xa * bb - xb * ab) / det, vec3f(0.0), vec3f(255.0)); c = clamp((xb * aa - xa * ab) / det, vec3f(0.0), vec3f(255.0));
  }
  _ = blad(ea, ec);
  ${bc7 ? `if (nr[0] > 7u) { let z = ea; ea = ec; ec = z; for (var i = 0; i < 16; i++) { nr[i] = 15u - nr[i]; } }
  let x = vec3u(ea); let y = vec3u(ec); r = vec4u(0u); bity(64u, 0u, 7u);
  for (var k = 0u; k < 3u; k++) { bity(x[k] >> 1u, 7u + k * 14u, 7u); bity(y[k] >> 1u, 14u + k * 14u, 7u); }
  bity(127u, 49u, 7u); bity(127u, 56u, 7u); bity(x.x & 1u, 63u, 1u); bity(y.x & 1u, 64u, 1u);
  bity(nr[0], 65u, 3u); for (var i = 1u; i < 16u; i++) { bity(nr[i], 64u + i * 4u, 4u); }
  b[g.y * u.x + g.x] = r;` : `var x = vec3u(ea); var y = vec3u(ec); var k0 = ((x.x >> 3u) << 11u) | ((x.y >> 2u) << 5u) | (x.z >> 3u); var k1 = ((y.x >> 3u) << 11u) | ((y.y >> 2u) << 5u) | (y.z >> 3u);
  if (k0 < k1) { let z = k0; k0 = k1; k1 = z; for (var i = 0; i < 16; i++) { nr[i] = 3u - nr[i]; } }
  var s = 0u; if (k0 != k1) { let kod = array<u32, 4>(0u, 2u, 3u, 1u); for (var i = 0u; i < 16u; i++) { s |= kod[nr[i]] << (i * 2u); } }
  let nrB = g.y * u.x + g.x; let v = vec2u(k0 | (k1 << 16u), s); if ((nrB & 1u) == 0u) { b[nrB >> 1u].x = v.x; b[nrB >> 1u].y = v.y; } else { b[nrB >> 1u].z = v.x; b[nrB >> 1u].w = v.y; }`}
}`;
const MIARA = `
@group(0) @binding(0) var t: texture_2d<f32>; @group(0) @binding(1) var s: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> suma: array<atomic<u32>>; @group(0) @binding(3) var<storage, read_write> naj: atomic<u32>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let d = abs(round(textureLoad(t, g.xy, 0).rgb * 255.0) - round(textureLoad(s, g.xy, 0).rgb * 255.0));
  atomicAdd(&suma[g.y], u32(dot(d, d))); atomicMax(&naj, u32(max(d.x, max(d.y, d.z)))); }`;

const STRONA = `(async () => {
  const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  const d = await a.requestDevice({ requiredFeatures: ['texture-compression-bc'], requiredLimits: { maxBufferSize: a.limits.maxBufferSize, maxStorageBufferBindingSize: a.limits.maxStorageBufferBindingSize } });
  const bledy = []; d.addEventListener('uncapturederror', e => bledy.push(e.error.message.slice(0, 400)));
  const potok = code => d.createComputePipelineAsync({ layout: 'auto', compute: { module: d.createShaderModule({ code }) } });
  const K = { bc7: await potok(${JSON.stringify(KODER(true))}), bc1: await potok(${JSON.stringify(KODER(false))}) }, M = await potok(${JSON.stringify(MIARA)});
  const wynik = [], U = GPUTextureUsage;
  for (const url of ${JSON.stringify(mapy)}) {
    const bmp = await createImageBitmap(await (await fetch('/assets/planety/solar/' + url + '.jpg')).blob(), { premultiplyAlpha: 'none' }), w = bmp.width, h = bmp.height;
    const t = d.createTexture({ size: [w, h], format: 'rgba8unorm', usage: U.TEXTURE_BINDING | U.COPY_DST | U.RENDER_ATTACHMENT });
    for (let y = 0; y < h; y += 256) d.queue.copyExternalImageToTexture({ source: bmp, origin: [0, y] }, { texture: t, origin: [0, y] }, [w, 256]);
    await d.queue.onSubmittedWorkDone();
    const r = { url, w, h };
    const plotno = new OffscreenCanvas(3 * 320, 320), k2 = plotno.getContext('2d'); k2.imageSmoothingEnabled = false;
    const wx = Math.floor(w * 0.545), wy = Math.floor(h * 0.4); k2.drawImage(bmp, wx, wy, 80, 80, 0, 0, 320, 320);
    for (const [n, bajty] of [['bc7', 16], ['bc1', 8]]) {
      const s = d.createTexture({ size: [w, h], format: n + '-rgba-unorm', usage: U.TEXTURE_BINDING | U.COPY_DST }), bw = w / 4, WIERSZY = 64;
      const b = d.createBuffer({ size: bw * WIERSZY * bajty, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), u = d.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      const g = d.createBindGroup({ layout: K[n].getBindGroupLayout(0), entries: [t.createView(), { buffer: b }, { buffer: u }].map((resource, binding) => ({ binding, resource })) });
      const t0 = performance.now(); let pasow = 0;
      for (let y = 0; y < h / 4; y += WIERSZY, pasow++) {
        d.queue.writeBuffer(u, 0, new Uint32Array([bw, y, 0, 0]));
        const e = d.createCommandEncoder(), c = e.beginComputePass(); c.setPipeline(K[n]); c.setBindGroup(0, g); c.dispatchWorkgroups(bw / 8, WIERSZY / 8); c.end();
        e.copyBufferToTexture({ buffer: b, bytesPerRow: bw * bajty }, { texture: s, origin: [0, y * 4] }, [w, WIERSZY * 4]); d.queue.submit([e.finish()]);
      }
      await d.queue.onSubmittedWorkDone(); const ms = performance.now() - t0;
      const S = d.createBuffer({ size: h * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), N = d.createBuffer({ size: 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), O = d.createBuffer({ size: h * 4 + 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
      // wycinek do obejrzenia: rozpakowany blok czyta karta, więc widać to, co zobaczyłaby gra
      const wyc = d.createBuffer({ size: 80 * 80 * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), WO = d.createBuffer({ size: 80 * 80 * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
      const Z = await potok('@group(0) @binding(0) var s: texture_2d<f32>; @group(0) @binding(1) var<storage, read_write> o: array<vec4f>; @compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) { o[g.y * 80u + g.x] = textureLoad(s, g.xy + vec2u(' + wx + 'u, ' + wy + 'u), 0) * 255.0; }');
      const e = d.createCommandEncoder(), c = e.beginComputePass();
      c.setPipeline(M); c.setBindGroup(0, d.createBindGroup({ layout: M.getBindGroupLayout(0), entries: [t.createView(), s.createView(), { buffer: S }, { buffer: N }].map((resource, binding) => ({ binding, resource })) })); c.dispatchWorkgroups(w / 8, h / 8);
      c.setPipeline(Z); c.setBindGroup(0, d.createBindGroup({ layout: Z.getBindGroupLayout(0), entries: [s.createView(), { buffer: wyc }].map((resource, binding) => ({ binding, resource })) })); c.dispatchWorkgroups(10, 10); c.end();
      e.copyBufferToBuffer(S, 0, O, 0, h * 4); e.copyBufferToBuffer(N, 0, O, h * 4, 4); e.copyBufferToBuffer(wyc, 0, WO, 0, 80 * 80 * 16); d.queue.submit([e.finish()]);
      await O.mapAsync(1); await WO.mapAsync(1); const v = new Uint32Array(O.getMappedRange()); let suma = 0; for (let i = 0; i < h; i++) suma += v[i];
      const px = new ImageData(new Uint8ClampedArray(new Float32Array(WO.getMappedRange())), 80, 80); k2.drawImage(await createImageBitmap(px), 0, 0, 80, 80, n === 'bc7' ? 320 : 640, 0, 320, 320);
      r[n] = { psnr: +(10 * Math.log10(65025 / Math.max(suma / (w * h * 3), 1e-9))).toFixed(1), najwiekszy: v[h], ms: +ms.toFixed(1), pasow, MB: Math.round(w * h * bajty / 16 * 4 / 3 / 1048576) };
      for (const x of [s, b, u, S, N, O, wyc, WO]) x.destroy();
    }
    r.rgba8MB = Math.round(w * h * 4 * 4 / 3 / 1048576);
    r.png = [...new Uint8Array(await (await plotno.convertToBlob()).arrayBuffer())].reduce((x, y) => x + String.fromCharCode(y), ''); r.png = btoa(r.png);
    t.destroy(); bmp.close(); wynik.push(r);
  }
  return JSON.stringify({ wynik, bledy });
})()`;

const { server, base } = await startVite(Number(args.port || 5702)), chrome = await startChrome({ width: 800, height: 600 }), logs = await attachLogs(chrome);
let zle = 0;
try {
  await chrome.cdp.send('Page.navigate', { url: `${base}/index.html` });
  await new Promise((ok) => setTimeout(ok, 1500));
  const { wynik, bledy } = JSON.parse(await evaluate(chrome.cdp, STRONA, 120000));
  for (const r of wynik) { writeFileSync(join(out, r.url.replace(/\W/g, '_') + '.png'), Buffer.from(r.png, 'base64')); delete r.png; console.log(JSON.stringify(r)); }
  writeFileSync(join(out, 'raport.json'), JSON.stringify(wynik, null, 1));
  if (bledy.length) { zle++; console.error(bledy.slice(0, 4)); }
} catch (e) { zle++; console.error(e.stack, logs.errors().slice(0, 5)); } finally { await chrome.close(); await server.close(); }
process.exit(zle ? 1 : 0);
