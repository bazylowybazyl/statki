// Pamięć, którą przeglądarka trzyma za plecami gry (src/3d/pamiecKarty.js): wysyłka w porcjach musi dać na karcie te same bajty co jedna duża,
// a moduł shadera ma żyć tylko tyle, ile budowa pipeline'u. „Karta” to atrapa, która zapisuje, co i skąd dostała.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { PORCJA, lekkieModulyShaderow, stanPamieciKarty, wysylkaPorcjami } from '../src/3d/pamiecKarty.js';

const BLOK = { rgba8unorm: [4, 1], r8unorm: [1, 1], 'bc7-rgba-unorm': [16, 4] };
class ImageBitmap { constructor(w, h) { this.width = w; this.height = h; } }

/** Karta: bufory i tekstury to tablice bajtów, obraz daje bajt policzony z miejsca piksela. */
function realm() {
  const wyslane = [];
  class GPUBuffer {
    constructor(o) { Object.assign(this, { size: o.size, usage: o.usage, dane: new Uint8Array(o.size), mapa: o.mappedAtCreation ? new ArrayBuffer(o.size) : null }); }
    getMappedRange() { return this.mapa; }
    unmap() { this.dane.set(new Uint8Array(this.mapa)); wyslane.push(this.size); this.mapa = null; }
  }
  class GPUDevice { constructor() { this.queue = new GPUQueue(); } createBuffer(o) { return new GPUBuffer(o); } }
  class GPUQueue {
    writeBuffer(b, od, dane, start, ile) { assert.ok(b.usage & 8, 'bufor przyjmuje kopie'); b.dane.set(new Uint8Array(dane, start, ile), od); wyslane.push(ile); }
    writeTexture(c, dane, u, r) {
      const [bajty, blok] = BLOK[c.texture.format], w = r.width / blok * bajty, rzedy = Math.ceil(r.height / blok), z0 = c.origin?.z ?? 0, d = r.depthOrArrayLayers ?? 1;
      const zrodlo = new Uint8Array(dane.buffer ?? dane, dane.byteOffset ?? 0, dane.byteLength);
      for (let z = 0; z < d; z++) for (let y = 0; y < rzedy; y++) {
        const s = (u.offset ?? 0) + z * u.bytesPerRow * (u.rowsPerImage ?? rzedy) + y * u.bytesPerRow, t = c.texture;
        t.dane.set(zrodlo.subarray(s, s + w), (((z0 + z) * t.height / blok + (c.origin?.y ?? 0) / blok + y) * t.width + (c.origin?.x ?? 0)) / blok * bajty);
      }
      wyslane.push(w * rzedy * d);
    }
    copyExternalImageToTexture(s, c, r) {
      const w = r.width ?? r[0], h = r.height ?? r[1], t = c.texture;
      for (let y = 0; y < h; y++) t.dane.fill(1 + ((s.origin?.y ?? 0) + (s.flipY ? h - 1 - y : y)) % 251, ((c.origin?.y ?? 0) + y) * t.width * 4 + (c.origin?.x ?? 0) * 4, ((c.origin?.y ?? 0) + y) * t.width * 4 + ((c.origin?.x ?? 0) + w) * 4);
      wyslane.push(w * h * 4); this.ostatnie = [s, c];
    }
  }
  return { GPUQueue, GPUDevice, GPUBuffer, ImageBitmap, wyslane, dev: new GPUDevice() };
}
const tekstura = (width, height, warstwy, format) => { const [b, k] = BLOK[format]; return { width, height, format, dane: new Uint8Array(width / k * height / k * b * warstwy) }; };
const szum = (n) => { const a = new Uint8Array(n); for (let i = 0, x = 7; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; a[i] = x >>> 24; } return a; };
/** Ta sama wysyłka na zwykłej karcie i na karcie z porcjami. */
function porownaj(co, porcja = PORCJA) {
  const a = realm(), b = realm(); wysylkaPorcjami(b);
  const x = co(a), y = co(b);
  assert.ok(Buffer.compare(x, y) === 0, 'te same bajty na karcie');
  assert.ok(Math.max(...b.wyslane) <= porcja, `porcja ${Math.max(...b.wyslane)}`);
  assert.equal(b.wyslane.reduce((s, n) => s + n, 0), a.wyslane.reduce((s, n) => s + n, 0), 'nic dwa razy');
  return b;
}

test('bufor zakładany z danymi: te same bajty, porcje, tablica oddana', () => {
  const dane = new Float32Array(szum(PORCJA * 2 + 4096).buffer);
  let ab = null;
  const b = porownaj((g) => {
    const d = g.dev.createBuffer({ size: dane.byteLength, usage: 32, mappedAtCreation: true });
    ab = d.getMappedRange(); new Float32Array(ab).set(dane); d.unmap();
    return d.dane;
  });
  assert.equal(b.wyslane.length, 3);
  assert.equal(ab.byteLength, 0, 'po unmap tablica nie trzyma pamięci');
});

test('nowy bufor: porcje z samych zer nie jadą na kartę, a bajty są te same', () => {
  const dane = new Uint8Array(PORCJA * 4 + 8); dane.set(szum(64), PORCJA * 2 - 32); dane[dane.length - 1] = 9;      // dane na styku porcji 2 i 3 oraz w ostatnim bajcie
  const wyslij = (g) => { const d = g.dev.createBuffer({ size: dane.length, usage: 128, mappedAtCreation: true }); new Uint8Array(d.getMappedRange()).set(dane); d.unmap(); return d.dane; };
  const a = realm(), b = realm(); wysylkaPorcjami(b);
  assert.ok(Buffer.compare(wyslij(a), wyslij(b)) === 0);
  assert.deepEqual(b.wyslane, [PORCJA, PORCJA, 8]);
});

test('mały bufor i bufor bez danych idą jak dawniej', () => {
  const g = realm(); wysylkaPorcjami(g);
  const maly = g.dev.createBuffer({ size: 1024, usage: 32, mappedAtCreation: true });
  assert.ok(maly.mapa && !Object.hasOwn(maly, 'unmap'));
  assert.equal(g.dev.createBuffer({ size: PORCJA * 4, usage: 128 }).usage, 128);
});

test('tekstury z danych: warstwy, przesunięcia, formaty blokowe', () => {
  const duza = szum(4096 * 4 * 700 + 64), bloki = szum(4096 * 4 * 512), cienkie = szum(2048 * 1024 * 5);
  porownaj((g) => { const t = tekstura(4096, 700, 1, 'rgba8unorm'); g.dev.queue.writeTexture({ texture: t }, duza, { offset: 64, bytesPerRow: 16384 }, { width: 4096, height: 700 }); return t.dane; });
  porownaj((g) => { const t = tekstura(4096, 2048, 1, 'bc7-rgba-unorm'); g.dev.queue.writeTexture({ texture: t, origin: { x: 0, y: 0, z: 0 } }, bloki, { bytesPerRow: 16384, rowsPerImage: 512 }, { width: 4096, height: 2048, depthOrArrayLayers: 1 }); return t.dane; });
  porownaj((g) => { const t = tekstura(2048, 1024, 6, 'r8unorm'); g.dev.queue.writeTexture({ texture: t, origin: { x: 0, y: 0, z: 1 } }, cienkie, { bytesPerRow: 2048, rowsPerImage: 1024 }, { width: 2048, height: 1024, depthOrArrayLayers: 5 }); return t.dane; });
});

test('obraz: pasy, także odwrócony; kanwa w całości', () => {
  for (const flipY of [false, true]) {
    porownaj((g) => { const t = tekstura(3000, 1700, 1, 'rgba8unorm'); g.dev.queue.copyExternalImageToTexture({ source: new ImageBitmap(3000, 1700), flipY }, { texture: t, origin: { x: 0, y: 0, z: 0 } }, { width: 3000, height: 1700, depthOrArrayLayers: 1 }); return t.dane; }, PORCJA);
  }
  const g = realm(); wysylkaPorcjami(g);
  g.dev.queue.copyExternalImageToTexture({ source: { width: 3000, height: 1700 } }, { texture: tekstura(3000, 1700, 1, 'rgba8unorm') }, [3000, 1700]);
  assert.equal(g.wyslane.length, 1);
});

test('łaty nie nakładają się drugi raz', () => {
  const g = realm(); wysylkaPorcjami(g);
  const f = g.GPUQueue.prototype.writeTexture; wysylkaPorcjami(g);
  assert.equal(g.GPUQueue.prototype.writeTexture, f);
});

test('moduł shadera powstaje do budowy pipeline\'u i potem odchodzi', async () => {
  setFlagsFromString('--expose_gc'); const gc = runInNewContext('gc');
  const zywe = new Set(), rejestr = new FinalizationRegistry((n) => zywe.delete(n)); let nr = 0;
  const mapa = new WeakMap(), backend = {
    device: { createShaderModule: ({ code, label }) => { const m = { code, label, duzo: new Array(100).fill(0) }; zywe.add(++nr); rejestr.register(m, nr); return m; } },
    get(o) { let d = mapa.get(o); if (!d) mapa.set(o, d = {}); return d; },
    createProgram() { throw new Error('dawne'); }
  };
  lekkieModulyShaderow(backend);
  const program = { stage: 'fragment', name: 'Grunt', code: 'kod' }, ponownie = stanPamieciKarty.modulyPonownie;
  backend.createProgram(program);
  assert.equal(nr, 0, 'bez pipeline\'u nie ma modułu');
  // three: opis etapu przez Object.assign (rysunek) albo wprost (compute)
  (() => { const opis = Object.assign({}, backend.get(program).module, { targets: [] }); assert.deepEqual([opis.module.label, opis.module.code, opis.entryPoint], ['fragment_Grunt', 'kod', 'main']); assert.equal(backend.get(program).module.module, opis.module); })();
  assert.equal(nr, 1);
  for (let i = 0; i < 20 && zywe.size; i++) { gc(); await new Promise((ok) => setImmediate(ok)); }
  assert.equal(zywe.size, 0, 'nikt nie trzyma modułu');
  assert.equal(backend.get(program).module.module.code, 'kod', 'kolejny pipeline dostaje nowy');
  assert.equal(stanPamieciKarty.modulyPonownie, ponownie + 1);
});

test('cele ekranowe nowej gry: 1 × 1 do pierwszego rysunku, potem rozmiar okna; strony dem bez zmian', async () => {
  const THREE = await import('three/webgpu'), { Core3D } = await import('../src/3d/core3d.js');
  const nowy = (jedenSwiat) => { const c = Object.assign(Object.create(Core3D), { isInitialized: true, renderer: null, gpuReady: false, jedenSwiat, pixelRatio: 1, _pixelRatioFor: () => 1, bloomPass: null });
    for (const k of ['composerTarget', 'sunShadowTarget', 'distortionTarget', 'overlayTarget', 'kilwaterBackdrop', 'planetHaloTarget']) c[k] = new THREE.RenderTarget(640, 360); return c; };
  const boki = (c) => ['composerTarget', 'sunShadowTarget', 'overlayTarget', 'planetHaloTarget', 'distortionTarget'].map((k) => c[k].width);
  const gra = nowy(true), demo = nowy(false);
  gra.resize(1920, 1080); demo.resize(1920, 1080);
  assert.deepEqual(boki(gra), [1920, 1, 1, 1, 1920]);
  assert.deepEqual(boki(demo), [1920, 1920, 1920, 1920, 1920]);
  gra._pelnyCel(gra.overlayTarget);
  assert.deepEqual(boki(gra), [1920, 1, 1920, 1, 1920]);
  gra.resize(2560, 1440);
  assert.deepEqual(boki(gra), [2560, 1, 2560, 1, 2560], 'raz użyty idzie za oknem');
});

test('three r183 czyta moduł tylko przy budowie pipeline\'u', () => {
  const src = (p) => readFileSync(new URL(`../node_modules/three/src/renderers/webgpu/${p}`, import.meta.url), 'utf8');
  const uzycia = (s) => s.match(/\.module\b/g)?.length ?? 0;
  assert.equal(uzycia(src('WebGPUBackend.js')), 1, 'createProgram');
  assert.equal(uzycia(src('utils/WebGPUPipelineUtils.js')), 3, 'wierzchołki, piksele, compute');
  assert.match(src('utils/WebGPUPipelineUtils.js'), /Object\.assign\( \{\}, vertexModule/);
  assert.match(src('utils/WebGPUAttributeUtils.js'), /getMappedRange\(\) \)\.set\( array \)/);
});

test('próg pamięci: wynik ponad progiem liczy się dopiero z odczytu po sprzątaniu strony', async () => {
  const { pamiecUstalona, PROG_RAM_MB } = await import('../scripts/webgpu/pamiec-procesow.mjs');
  const proba = async (...ram) => { let i = 0; const czekania = []; const p = await pamiecUstalona({ czytaj: () => ({ ram: ram[i++] }), czekaj: async (ms) => { czekania.push(ms); } }); return [p.ram, p.zaraz, czekania.length, i]; };
  assert.equal(PROG_RAM_MB, 7168);
  assert.deepEqual(await proba(5080), [5080, 5080, 0, 1]);           // mieści się: bez czekania
  assert.deepEqual(await proba(7858, 5080), [5080, 7858, 1, 2]);     // śmieci z ładowania
  assert.deepEqual(await proba(8103, 8050), [8050, 8103, 1, 2]);     // prawdziwe przekroczenie zostaje przekroczeniem
});
