// DRZEWA LEWEJ STRONY: te same obrazki gatunków i ten sam materiał co na dworcach (`src/3d/dworzec21/drzewa.js`), miejsca z `drzewa.bin` zestawu. Rosną
// w oranżeriach między łożami i przy pawilonie. Jeden rysunek: egzemplarz to moduł, wierzchołki czytają miejsca z bufora. Z daleka korony są bryłami modelu.
import * as THREE from 'three/webgpu';
import { materialDrzewDworca, wczytajDrzewaDworca } from '../dworzec21/drzewa.js';
import { WARSTW, uniformyDworca } from '../dworzec21/material.js';
import { renderGroup, uniform } from 'three/tsl';
import { zbierzZakres } from '../zakresyWysylki.js';

/** `najwiecej` — drzew w największym module. Lista żyje między przebudowami: `wyzeruj`, `dodaj`…, `wyslij`. */
export async function wczytajDrzewaLewej({ miejsca, slonce, max, najwiecej }) {
  const D = await wczytajDrzewaDworca(miejsca); if (!D) return null;
  const U = { ...uniformyDworca(), oko: uniform(new THREE.Vector3()).setName('lewaDrzewaOko').setGroup(renderGroup) }, pusty = new THREE.DataArrayTexture(new Float32Array(WARSTW), 1, 1, WARSTW); Object.assign(pusty, { format: THREE.RedFormat, type: THREE.FloatType, needsUpdate: true });
  const d = new Float32Array(max * 12), b = new THREE.InstancedInterleavedBuffer(d, 12, 1), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18 * najwiecej), 3)); for (let i = 0; i < 3; i++) g.setAttribute('dw' + i, new THREE.InterleavedBufferAttribute(b, 4, 4 * i)); g.setDrawRange(0, 6 * najwiecej); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
  const mat = materialDrzewDworca({ U, D, slonce, mapaCienia: pusty }); mat.name = 'Lewa strona / drzewa'; const mesh = new THREE.Mesh(g, mat); mesh.name = 'RingStocznia:21:lewa:drzewa'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = .35;
  const L = { mesh, ile: 0, sztuk: 0, brak: 0, tekstury: [D.barwa, D.ksztalt],
    wyzeruj() { L.ile = L.sztuk = L.brak = 0; },
    /** Moduł w (x, y) od początku siatek, `zakres` — [pierwsze drzewo, ile], `zasieg` [m]. */
    dodaj(x, y, kat, zakres, zasieg) { if (L.ile >= max) { L.brak++; return; } d.set([x, y, 0, kat, zakres[0], zakres[1], WARSTW, zasieg, 0, 0, 0, 0], 12 * L.ile++); L.sztuk += zakres[1]; },
    wyslij() { g.instanceCount = L.ile; zbierzZakres(b, 0, 12 * L.ile); },
    przesun(x, y) { mesh.position.set(x, y, 0); mesh.updateMatrix(); if (mesh.parent) mesh.updateMatrixWorld(); }, oko(x, y, z) { U.oko.value.set(x, y, z); },
    dispose() { g.dispose(); mat.dispose(); pusty.dispose(); } };      // obrazki gatunków są wspólne dla toru, dworców i lewej strony
  return L;
}
