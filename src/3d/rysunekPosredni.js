// ============================================================
// PIERWSZY RYSUNEK POŚREDNI NA STRONIE. Przeglądarka sprawdza rekordy `drawIndexedIndirect` własnym kernelem i buduje go dopiero przy
// pierwszym takim rysunku: ok. 31 ms na wątku karty (`CompileShaderDXC` w śladzie Chrome). Rozgrzewka materiałów tego nie widzi, bo
// nic nie rysuje, a licznik gry nie widzi, bo to nie jest pipeline gry. Klatka z pierwszym widokiem miasta rozrywki (koniec tunelu toru,
// dolot od strony portu) trwała przez to 55–65 ms.
//
// Dlatego pod kurtyną idzie jeden rysunek z rekordu: jeden trójkąt zerowej wielkości do celu 1 × 1. Wołać raz, gdy urządzenie jest gotowe.
// ============================================================
import * as THREE from 'three/webgpu';
import { vec4 } from 'three/tsl';

/** → true, gdy rysunek poszedł na kartę. */
export function rozgrzejRysunekPosredni(renderer) {
  if (!renderer?.backend?.device) return false;
  const g = new THREE.BufferGeometry(), m = new THREE.NodeMaterial(), cel = new THREE.RenderTarget(1, 1, { depthBuffer: false }), scena = new THREE.Scene(), kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0]), 1));      // cztery liczby: bufor ma rozmiar podzielny przez 4
  g.setIndirect(new THREE.IndirectStorageBufferAttribute(new Uint32Array([3, 1, 0, 0, 0]), 1));
  m.name = 'rysunek pośredni (rozgrzewka)'; m.fragmentNode = vec4(0, 0, 0, 1); m.depthTest = m.depthWrite = false;
  const siatka = new THREE.Mesh(g, m); siatka.frustumCulled = false; scena.add(siatka);
  const przed = renderer.getRenderTarget();
  try { renderer.setRenderTarget(cel); renderer.render(scena, kamera); } finally { renderer.setRenderTarget(przed); g.dispose(); m.dispose(); cel.dispose(); }
  return true;
}
