// Zgodność terenu: wysokość z shadera gruntu (GPU) kontra `probka` (kamera, fizyka). Kamera patrzy pionowo w dół,
// środkowy piksel małego celu oddaje `vWarunki.x`, czyli wysokość gruntu, i `vDelta` — gdzie dokładnie pada promień.
import { FloatType, MeshBasicNodeMaterial, NearestFilter, RenderTarget, Scene } from 'three/webgpu';
import { varyingProperty, vec4 } from 'three/tsl';
import { probka } from '../../src/game/planeta21/pole.js';

export async function zgodnosc(core, obraz, zrodlo, widok, frames, punkty, wys = 40) {
  const cel = new RenderTarget(9, 9, { type: FloatType, minFilter: NearestFilter, magFilter: NearestFilter });
  const mat = new MeshBasicNodeMaterial({ toneMapped: false });
  mat.positionNode = zrodlo.material.positionNode;
  mat.fragmentNode = vec4(varyingProperty('vec3', 'vDelta'), varyingProperty('vec4', 'vWarunki').x);
  const scena = new Scene(), wynik = [], R = obraz.pole.R;
  scena.matrixWorldAutoUpdate = false;
  for (const [lon, lat] of punkty) {
    widok({ lon, lat, wys, kurs: 0, odchylenie: 0 });
    await frames(3);
    const { renderer, cameraPersp: oko } = core, dom = zrodlo.parent, stary = zrodlo.material, warstwy = oko.layers.mask;
    zrodlo.material = mat; scena.children = [zrodlo]; oko.layers.enableAll();
    const poprzedni = renderer.getRenderTarget();
    renderer.setRenderTarget(cel);
    renderer.render(scena, oko);
    renderer.setRenderTarget(poprzedni);
    zrodlo.material = stary; scena.children = []; zrodlo.parent = dom; oko.layers.mask = warstwy;
    const d = await renderer.readRenderTargetPixelsAsync(cel, 4, 4, 1, 1), p = obraz.probka;
    // Ten sam punkt gruntu na CPU: położenie pod kamerą + różnica z shadera.
    const x = p.x + d[0], y = p.y + d[1], z = p.z + d[2], r = Math.sqrt(x * x + y * y + z * z);
    const cpu = probka(obraz.pole, Math.atan2(z, -x), Math.asin(y / r));
    // Pod wodą shader oddaje dno, a `probka` lustro.
    const gpu = cpu.h === 0 ? Math.max(0, d[3]) : d[3];
    // Kontrola: o ile różniłby się wynik z miejsca 20 m dalej. Gdy jest bliska zera, pomiar niczego nie dowodzi.
    const h = cpu.h, obok = probka(obraz.pole, Math.atan2(z, -x) + 20 / Math.max(1, Math.hypot(x, z)), Math.asin(y / r)).h;
    wynik.push({ lon, lat, gpu, cpu: h, roznica: gpu - h, kontrola: gpu - obok, bok: Math.sqrt(d[0] ** 2 + d[1] ** 2 + d[2] ** 2) });
  }
  cel.dispose(); mat.dispose();
  return wynik;
}
