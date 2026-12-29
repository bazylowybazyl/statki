// src/3d/three/zgodnosc.js — zachowania three, na których stoi gra, a które r184–r188 zmieniły po cichu.
//
// Importuje go `core3d.js` i każda strona z własnym `WebGPURenderer` (dema, narzędzia), zaraz po `three/webgpu`. Strażnik:
// `tests/zgodnoscThree.test.mjs`. Dopisuj tu tylko to, co psuje się BEZ BŁĘDU; resztę poprawiaj w miejscu użycia.
//
// 1. ROZMIAR ROZKAZU COMPUTE. `kernel.count` to liczba wątków ALBO tablica grup [x, y, z], zmieniana w biegu, a `renderer.compute(kernel, ile)`
//    przyjmuje rozmiar także dla kernela z własną liczbą. r188 rozdziela to na `count` i `dispatchSize`, a do shadera dopisuje
//    `if (instanceIndex >= count) return;`. Tablica w `count` daje wtedy uniform 0: kernel nie liczy nic i nie zgłasza błędu.
//    Tu wraca jedno pole `count` bez dopisanego warunku (WGSL jak z r183).
// 2. POMIAR CZASU KARTY. Opcja renderera `znacznikiCzasu: true` włącza po `init()` pulę z `znacznikiGpu.js`
//    (dawne `trackTimestamp`, którego three już nie ma).
// 3. ŚWIATŁO POŚREDNIE. `AmbientLight` i `HemisphereLight` dają samo światło rozproszone, bez odbić: od r188 odbijają się też w metalu,
//    a w grze światło ma mieć źródło (reguła `swiatlo-zrodel`). Rozproszone światło mapy otoczenia jest w `builder.context.irradianceNieba`:
//    r188 dodaje je do wspólnego `irradiance`, a haki kadłubów ważą niebo i otoczenie osobno (`irradiance` − `irradianceNieba` = światła sceny).
// 4. TABLICE UNIFORMÓW WYPEŁNIANE PRZEZ GRĘ. `uniformArray(…).onObjectUpdate(f)`, gdzie `f` pisze wprost do `node.value` (hala K-7, budowle
//    portowe, mgła pasa): r188 po `f` przepisuje bufor od nowa z `node.array` i kasuje to, co `f` zapisała.
// 5. KWAD Z WŁASNYM WIERZCHOŁKIEM. `QuadMesh.render()` podstawia od r187 swój `vertexNode` i gubi własny (głębia w oknie smugi i snopów).
// 6. USUWANIE NIECZYTANEGO KODU. r188 wycina przypisania, których nikt nie czyta, a „nikt” liczy się zbyt wcześnie i gubi też te potrzebne:
//    `normalLocal.assign(n)` w `positionNode` (normalna 0 zamiast `n`), właściwość zapisana w jednej funkcji i czytana w drugiej, numer miejsca użyty
//    tylko w celu zapisu (`bufor.element(i).assign(x)` pisze zawsze pod adres 0). Bez błędu; w r189-dev tak samo. Tu nic nie jest martwe, jak w r183
//    (zbędny kod i tak wyrzuca kompilator karty).
// 7. WYJŚCIE SHADERA W CELU R / RG. r188 przycina je do kanałów celu, a mieszanie czyta alfę z wyjścia: karta odrzuca pipeline materiału
//    przezroczystego (błąd tylko w konsoli, siatka znika). Tu wyjście ma zawsze cztery składowe; nadmiar karta pomija.

import * as THREE from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { wlaczZnaczniki } from './znacznikiGpu.js';

export { wlaczZnaczniki };

const Kernel = THREE.ComputeNode.prototype;
const Renderer = THREE.Renderer.prototype;
const pusto = () => {};

if (!Kernel.setCount) {
  Kernel.setCount = function (ile) { this.count = ile; return this; };

  // `dispatchSize` three to u nas ten sam `count`. Three pyta o niego osobno tylko przy buforze pośrednim (musi go wysłać na kartę).
  Object.defineProperty(Kernel, 'dispatchSize', {
    configurable: true,
    get() { return this.count?.isIndirectStorageBufferAttribute === true ? this.count : null; },
    set(ile) { if (ile !== null) this.count = ile; }
  });

  // Bez dopisanego warunku na liczbę wątków: three pomija go przy barierach i podgrupach tym samym polem buildera.
  const { setup, generate } = Kernel;
  Kernel.setup = function (builder) {
    const { count } = this;
    this.count = null;                 // inaczej powstaje nieużywany uniform z liczbą
    try { return setup.call(this, builder); } finally { this.count = count; }
  };
  Kernel.generate = function (builder, output) {
    builder.allowEarlyReturns = false;
    return generate.call(this, builder, output);
  };

  const { compute, init } = Renderer;
  const liczby = [];
  Renderer.compute = function (kernele, ile = null) {
    if (ile === null) return compute.call(this, kernele);
    // Rozmiar podany wprost: three odrzuca go, gdy kernel ma własną liczbę.
    const lista = Array.isArray(kernele) ? kernele : [kernele], od = liczby.length;
    for (const k of lista) { liczby.push(k.count); k.count = null; }
    try { return compute.call(this, kernele, ile); } finally {
      for (let i = 0; i < lista.length; i++) lista[i].count = liczby[od + i];
      liczby.length = od;
    }
  };

  const Kwad = THREE.QuadMesh.prototype, { render: rysujKwad } = Kwad;
  Kwad.render = function (renderer) {
    if (this.material.vertexNode) renderer.render(this, this.camera);
    else rysujKwad.call(this, renderer);
  };

  THREE.UniformArrayNode.prototype.onUpdate = THREE.UniformNode.prototype.onUpdate;

  const Budowa = THREE.NodeBuilder.prototype, { getOutputType } = Budowa;
  Budowa.getOutputType = function (nr) { return getOutputType.call(this, nr).replace(/^(float|vec[23])$/, 'vec4'); };

  // Węzły, od których zależy, czy przypisanie jest martwe (reszta pyta te dwa).
  THREE.VarNode.prototype.isDeadCode = THREE.PropertyNode.prototype.isDeadCode = () => false;

  for (const { prototype } of [THREE.AmbientLightNode, THREE.HemisphereLightNode]) {
    const { setup: swiatlo } = prototype;
    prototype.setup = function (builder) {
      const model = builder.context.lightingModel;
      model.indirectRadiance = pusto;
      try { return swiatlo.call(this, builder); } finally { delete model.indirectRadiance; }
    };
  }
  const Otoczenie = THREE.EnvironmentNode.prototype, { setup: niebo } = Otoczenie;
  Otoczenie.setup = function (builder) {
    const { context } = builder, suma = context.irradiance;
    const ibl = context.irradianceNieba = context.irradiance = vec3(0).toVar('irradianceNieba');
    try { return niebo.call(this, builder); } finally { context.irradiance = suma; suma.addAssign(ibl); }
  };

  Renderer.init = async function () {
    const pierwszy = this._initPromise === null, wynik = await init.call(this);
    if (pierwszy && this.backend.parameters?.znacznikiCzasu === true) wlaczZnaczniki(this);
    return wynik;
  };
}
