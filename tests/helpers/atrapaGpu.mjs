// Atrapa urządzenia WebGPU do testów w Node: prawdziwy `WebGPURenderer` three rysuje na niej bez karty. Nie sprawdza
// WGSL ani układów (tego pilnuje karta) — wyłapuje wyjątki po stronie JS i użycie zniszczonej tekstury: w grupie wiązań,
// w załączniku passa i w chwili zgłoszenia do kolejki.
//   const A = atrapaGpu();
//   const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init();
//   … rysunki … → A.zle (lista usterek), A.licz (passy, rysunki, żywe tekstury bez kanwy, zgłoszenia)

import '../../src/3d/three/zgodnosc.js';      // zachowania three gry, jak na stronie

/** Stałe i globale, które daje przeglądarka (wartości ze specyfikacji WebGPU). */
function globale() {
  const G = globalThis;
  G.self ??= G; G.requestAnimationFrame ??= () => 1; G.cancelAnimationFrame ??= () => {};
  G.GPUTextureUsage ??= { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 };
  G.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, INDEX: 16, VERTEX: 32, UNIFORM: 64, STORAGE: 128, INDIRECT: 256, QUERY_RESOLVE: 512 };
  G.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
  G.GPUMapMode ??= { READ: 1, WRITE: 2 };
  G.GPURenderBundleEncoder ??= class GPURenderBundleEncoder {};
  G.GPUColorWrite ??= { RED: 1, GREEN: 2, BLUE: 4, ALPHA: 8, ALL: 15 };
  if (!G.navigator) G.navigator = {};
  if (!G.navigator.gpu) Object.defineProperty(G.navigator, 'gpu', { configurable: true, value: { getPreferredCanvasFormat: () => 'bgra8unorm' } });
}

/** Gotowa mapa otoczenia bez wypieku: ten sam rodzaj tekstury, jaki oddaje `PMREMGenerator` three (sześcian z mipmapami szorstkości). */
export function atrapaMapyOtoczenia(THREE, name) {
  const t = new THREE.CubeRenderTarget(16, { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter }).texture;
  t.mipmaps = [16, 8, 4, 2, 1].map((b) => ({ width: b, height: b }));
  return Object.assign(t, { name, isPMREMTexture: true, pmremVersion: 1, generateMipmaps: false });
}

export function atrapaGpu({ szer = 1600, wys = 900 } = {}) {
  globale();
  const nic = () => {}, zle = [], licz = { passy: 0, rysunki: 0, tekstury: 0, zgloszenia: 0 };
  const tekstura = (d, kanwowa = false) => {
    const [w, h = 1, l = 1] = Array.isArray(d.size) ? d.size : [d.size.width, d.size.height, d.size.depthOrArrayLayers];
    const t = { label: d.label || '', width: w, height: h, depthOrArrayLayers: l, mipLevelCount: d.mipLevelCount || 1, sampleCount: d.sampleCount || 1, format: d.format, zniszczona: false,
      destroy() { if (!t.zniszczona && !kanwowa) licz.tekstury--; t.zniszczona = true; }, createView: () => ({ tekstura: t }) };
    if (!kanwowa) licz.tekstury++;
    return t;
  };
  const uzyj = (nagrane, r, skad) => { if (r?.tekstura) nagrane.push([r.tekstura, skad]); };
  const pass = (nagrane) => ({
    setPipeline(p) { if (!p) zle.push('setPipeline bez pipeline’u'); },
    setBindGroup(i, g) { if (!g) zle.push(`setBindGroup(${i}) bez grupy`); else for (const r of g.zasoby) uzyj(nagrane, r, `grupa ${g.label}`); },
    draw() { licz.rysunki++; }, drawIndexed() { licz.rysunki++; }, drawIndirect: nic, drawIndexedIndirect: nic, executeBundles: nic,
    setVertexBuffer: nic, setIndexBuffer: nic, setViewport: nic, setScissorRect: nic, setStencilReference: nic, setBlendConstant: nic, beginOcclusionQuery: nic, endOcclusionQuery: nic,
    dispatchWorkgroups: nic, dispatchWorkgroupsIndirect: nic, pushDebugGroup: nic, popDebugGroup: nic, end: nic, finish: () => ({ nagrane: [] })
  });
  const potok = (d) => ({ label: d.label || '', getBindGroupLayout: () => ({}) });
  const device = {
    label: 'atrapa', features: new Set(), lost: new Promise(nic),
    limits: { maxTextureDimension2D: 8192, maxUniformBufferBindingSize: 65536, maxStorageBufferBindingSize: 134217728, minUniformBufferOffsetAlignment: 256, minStorageBufferOffsetAlignment: 256, maxColorAttachments: 8, maxSampledTexturesPerShaderStage: 16 },
    queue: {
      writeBuffer: nic, writeTexture: nic, copyExternalImageToTexture: nic, onSubmittedWorkDone: async () => {},
      submit(L) { licz.zgloszenia++; for (const c of L) for (const [t, skad] of c.nagrane) if (t.zniszczona) zle.push(`zgłoszenie używa zniszczonej tekstury ${t.label} ${t.width}×${t.height} (${skad})`); }
    },
    createBuffer: (d) => ({ size: d.size, usage: d.usage, label: d.label, getMappedRange: () => new ArrayBuffer(d.size), unmap: nic, mapAsync: async () => {}, destroy: nic }),
    createTexture: (d) => tekstura(d), createSampler: () => ({}), createBindGroupLayout: () => ({}), createPipelineLayout: () => ({}),
    createBindGroup(d) {
      const zasoby = [];
      for (const e of d.entries) {
        if (!e.resource) { zle.push(`grupa ${d.label}: brak zasobu ${e.binding}`); continue; }
        if (e.resource.tekstura?.zniszczona) zle.push(`grupa ${d.label}: zniszczona tekstura`);
        zasoby.push(e.resource);
      }
      return { label: d.label || '', zasoby };
    },
    createShaderModule: () => ({ getCompilationInfo: async () => ({ messages: [] }) }),
    createRenderPipeline: potok, createComputePipeline: potok, createRenderPipelineAsync: async (d) => potok(d), createComputePipelineAsync: async (d) => potok(d),
    createCommandEncoder() {
      const nagrane = [];
      return {
        beginRenderPass(d) {
          licz.passy++;
          for (const a of d.colorAttachments) if (a) { uzyj(nagrane, a.view, 'załącznik'); uzyj(nagrane, a.resolveTarget, 'rozwiązanie MSAA'); }
          uzyj(nagrane, d.depthStencilAttachment?.view, 'głębia');
          return pass(nagrane);
        },
        beginComputePass: () => pass(nagrane), copyBufferToBuffer: nic, copyTextureToTexture: nic, copyTextureToBuffer: nic, copyBufferToTexture: nic, clearBuffer: nic,
        resolveQuerySet: nic, writeTimestamp: nic, pushDebugGroup: nic, popDebugGroup: nic, finish: () => ({ nagrane })
      };
    },
    createRenderBundleEncoder: () => pass([]), createQuerySet: () => ({ destroy: nic }), pushErrorScope: nic, popErrorScope: async () => null, addEventListener: nic, removeEventListener: nic, destroy: nic
  };
  let kadr = null;
  const kanwa = { width: szer, height: wys, style: {}, addEventListener: nic, removeEventListener: nic, setAttribute: nic, getContext: () => kontekst };
  const kontekst = {
    canvas: kanwa, configure: nic, unconfigure: nic,
    getCurrentTexture() { if (!kadr || kadr.width !== kanwa.width || kadr.height !== kanwa.height) kadr = tekstura({ size: [kanwa.width, kanwa.height, 1], format: 'bgra8unorm', label: 'kanwa' }, true); return kadr; }
  };
  return { device, kanwa, kontekst, zle, licz };
}
