// WGSL w Node bez karty: `renderer.backend.createNodeBuilder(siatka albo kernel, renderer)` na rendererze bez `init()`.
// Od r188 three buduje kernel z pola `builder.compute` (nie z obiektu), a wspólne grupy wiązań bierze z `renderer._bindings`,
// których bez `init()` nie ma. Import obok `three/webgpu` w każdym teście, który sam buduje WGSL; ładuje też zachowania three gry
// (`src/3d/three/zgodnosc.js`), więc kod kerneli jest ten sam co w grze. Zmienne wracają z modułu do `main` (`wgslZmienne.mjs`).
import * as THREE from 'three/webgpu';
import '../../src/3d/three/zgodnosc.js';
import { zmienneWMain } from './wgslZmienne.mjs';

const kanwa = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {}, getContext: () => null };
const backend = Object.getPrototypeOf(new THREE.WebGPURenderer({ canvas: kanwa }).backend);
if (!backend.createNodeBuilder.bezKarty) {
  const { createNodeBuilder } = backend;
  backend.createNodeBuilder = function (obiekt, renderer) {
    if (renderer._initialized !== true) {
      if (renderer._bindings === null) renderer._bindings = undefined;
      if (!Object.hasOwn(renderer, 'hasCompatibility')) renderer.hasCompatibility = (nazwa) => this.hasCompatibility(nazwa);
    }
    const kernel = obiekt?.isComputeNode === true, b = createNodeBuilder.call(this, kernel ? null : obiekt, renderer);
    if (renderer._initialized === true) return b;
    if (kernel) b.compute = obiekt;
    const { build } = b;
    b.build = function () {
      build.call(this);
      for (const etap of ['vertexShader', 'fragmentShader', 'computeShader']) this[etap] = zmienneWMain(this[etap]);
      return this;
    };
    return b;
  };
  backend.createNodeBuilder.bezKarty = true;
}
