// Pamięć, którą przeglądarka trzyma za plecami gry (src/3d/pamiecKarty.js): obraz wysłany pasami musi dać na karcie te same bajty co w całości,
// a moduł shadera ma żyć tylko tyle, ile budowa pipeline'u. „Karta” to atrapa, która zapisuje, co i skąd dostała.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { PORCJA, lekkieModulyShaderow, stanPamieciKarty, obrazyPasami } from '../src/3d/pamiecKarty.js';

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
/** Ta sama wysyłka na zwykłej karcie i na karcie z pasami. */
function porownaj(co, porcja = PORCJA) {
  const a = realm(), b = realm(); obrazyPasami(b);
  const x = co(a), y = co(b);
  assert.ok(Buffer.compare(x, y) === 0, 'te same bajty na karcie');
  assert.ok(Math.max(...b.wyslane) <= porcja, `porcja ${Math.max(...b.wyslane)}`);
  assert.equal(b.wyslane.reduce((s, n) => s + n, 0), a.wyslane.reduce((s, n) => s + n, 0), 'nic dwa razy');
  return b;
}

test('bufory i tekstury z danych idą drogą three: dzielone zatrzymywały stronę na ładowaniu', () => {
  const g = realm(), D = g.GPUDevice.prototype, Q = g.GPUQueue.prototype, bylo = [D.createBuffer, Q.writeBuffer, Q.writeTexture]; obrazyPasami(g);
  assert.deepEqual([D.createBuffer, Q.writeBuffer, Q.writeTexture], bylo);
});

test('obraz: pasy, także odwrócony; kanwa w całości', () => {
  for (const flipY of [false, true]) {
    porownaj((g) => { const t = tekstura(3000, 1700, 1, 'rgba8unorm'); g.dev.queue.copyExternalImageToTexture({ source: new ImageBitmap(3000, 1700), flipY }, { texture: t, origin: { x: 0, y: 0, z: 0 } }, { width: 3000, height: 1700, depthOrArrayLayers: 1 }); return t.dane; }, PORCJA);
  }
  const g = realm(); obrazyPasami(g);
  g.dev.queue.copyExternalImageToTexture({ source: { width: 3000, height: 1700 } }, { texture: tekstura(3000, 1700, 1, 'rgba8unorm') }, [3000, 1700]);
  assert.equal(g.wyslane.length, 1);
});

test('łaty nie nakładają się drugi raz', () => {
  const g = realm(); obrazyPasami(g);
  const f = g.GPUQueue.prototype.copyExternalImageToTexture; obrazyPasami(g);
  assert.equal(g.GPUQueue.prototype.copyExternalImageToTexture, f);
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

test('three czyta moduł tylko przy budowie pipeline\'u', () => {
  const src = (p) => readFileSync(new URL(`../node_modules/three/src/renderers/webgpu/${p}`, import.meta.url), 'utf8');
  const uzycia = (s) => s.match(/\.module\b/g)?.length ?? 0;
  assert.equal(uzycia(src('WebGPUBackend.js')), 1, 'createProgram');
  assert.equal(uzycia(src('utils/WebGPUPipelineUtils.js')), 7, 'wierzchołki i piksele, compute; reszta to opis błędu shadera');
  assert.match(src('utils/WebGPUPipelineUtils.js'), /Object\.assign\( \{\}, vertexModule/);
  assert.match(src('utils/WebGPUAttributeUtils.js'), /writeBufferAligned\( device, buffer, array, 0, array\.length \);/, 'nowy bufor idzie na kartę jednym zapisem, nie w porcjach');
});

test('próg pamięci: wynik ponad progiem liczy się dopiero z odczytu po sprzątaniu strony', async () => {
  const { pamiecUstalona, PROG_RAM_MB } = await import('../scripts/webgpu/pamiec-procesow.mjs');
  const proba = async (...ram) => { let i = 0; const czekania = []; const p = await pamiecUstalona({ czytaj: () => ({ ram: ram[i++] }), czekaj: async (ms) => { czekania.push(ms); } }); return [p.ram, p.zaraz, czekania.length, i]; };
  assert.equal(PROG_RAM_MB, 7168);
  assert.deepEqual(await proba(5080), [5080, 5080, 0, 1]);           // mieści się: bez czekania
  assert.deepEqual(await proba(7858, 5080), [5080, 7858, 1, 2]);     // śmieci z ładowania
  assert.deepEqual(await proba(8103, 8050), [8050, 8103, 1, 2]);     // prawdziwe przekroczenie zostaje przekroczeniem
});
