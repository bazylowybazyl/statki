// src/3d/tsl/pamiecTypow.js
//
// Pamięć typów węzłów TSL w czasie budowy programu (pułapka 40, 2026-12-22).
//
// three r183 nie pamięta wyniku `getNodeType`: działanie pyta o typ swoich argumentów, te swoich, i tak do liści. Przy
// podgrafie użytym w wielu miejscach liczba pytań rośnie wykładniczo z głębokością. Shadery planety budowały się ok. 18 s
// na wątku strony, z czego ponad połowę zajmowały te pytania. Graf jest w fazie generowania kodu już ustalony, więc
// odpowiedź dla węzła w danym etapie shadera się nie zmienia. Kod WGSL zostaje co do znaku ten sam (test `pamiecTypow`).
//
// Tylko faza `generate`: w `setup` węzły dopiero dostają wyjścia i typ może się jeszcze zmienić.
import * as THREE from 'three/webgpu';

const pamiec = new WeakMap();

// Raz na stronę, przy pierwszym imporcie (Core3D, zaraz po łacie uuid).
if (!THREE.Node.prototype.getNodeType.zPamiecia) {
  for (const klasa of new Set(Object.values(THREE))) {
    const p = typeof klasa === 'function' && klasa.prototype;
    if (!p || !(p instanceof THREE.Node || klasa === THREE.Node) || !Object.hasOwn(p, 'getNodeType')) continue;
    const licz = p.getNodeType;
    p.getNodeType = function getNodeType(builder, output) {
      // `output` zmienia odpowiedź (typ żądany przez odbiorcę), więc takie pytanie idzie zawsze do three
      if (builder?.buildStage !== 'generate' || output) return licz.call(this, builder, output);
      let m = pamiec.get(builder);
      if (!m || m.etap !== builder.shaderStage) pamiec.set(builder, m = { etap: builder.shaderStage, typy: new Map() });
      let typ = m.typy.get(this);
      if (typ === undefined) { typ = licz.call(this, builder, output); m.typy.set(this, typ); }
      return typ;
    };
    p.getNodeType.zPamiecia = true;
  }
}
