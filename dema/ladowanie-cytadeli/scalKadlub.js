import { Matrix4, Mesh } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Eksport GLB rozdziela nawet sztywną płytę na kilka siatek według
// materiału. Model Iglicy ma już jeden materiał i rolę na wierzchołku.
// Zachowujemy węzły, na których ustawPoze zmienia pozycję lub obrót.
export function scalKadlub({ grupa, M, material }) {
  const ruchome = new Set();
  for (const czesc of [...M.klapy, ...M.stopy, ...M.wrota, ...M.naped]) {
    ruchome.add(czesc.nazwa);
    if (czesc.pokrywa) ruchome.add(czesc.pokrywa);
  }
  const dzialo = M.dzialo_glowne;
  if (dzialo) for (const o of [dzialo.winda, dzialo.obrot, dzialo.lufy]) ruchome.add(o.nazwa);

  grupa.updateWorldMatrix(true, true);
  for (const poziom of grupa.children) {
    const czesci = new Map();
    poziom.traverse(o => {
      if (!o.isMesh || o.material !== material || o.children.length || ruchome.has(o.name)) return;
      let os = o.parent;
      while (os !== poziom && !ruchome.has(os.name)) os = os.parent;
      if (!czesci.has(os)) czesci.set(os, []);
      czesci.get(os).push(o);
    });
    for (const [os, siatki] of czesci) {
      if (siatki.length < 2) continue;
      const odw = os.matrixWorld.clone().invert();
      const m = new Matrix4();
      // Jedna geometria źródłowa może wystąpić przy kilku zawiasach.
      const lokalne = siatki.map(o => o.geometry.clone().applyMatrix4(m.multiplyMatrices(odw, o.matrixWorld)));
      const geo = mergeGeometries(lokalne);
      if (!geo) continue;
      const partia = new Mesh(geo, material);
      partia.name = os.name + ' — poszycie';
      partia.castShadow = partia.receiveShadow = true;
      for (const o of siatki) o.removeFromParent();
      os.add(partia);
    }
  }
  grupa.updateWorldMatrix(true, true);
}
