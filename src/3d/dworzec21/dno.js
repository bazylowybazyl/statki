// DNO KANAŁU W DWORCU: płyty dna z żeber ringu, bez samych żeber. Geometria i materiał są te same co w sąsiednim przęśle, więc droga biegnie
// przez dworzec bez zmiany barwy, rysunku i odległości, przy której pasy znikają. Miejsca i reguła otworów: `src/game/dworzec21/dno21.js`.
import * as THREE from 'three/webgpu';

/** Trójkąty modelu żebra leżące w dnie [m]: ring w otworach zostawia resztę (`przesla21.js`, „-Rampa”). */
const POD = -2600;
/** Dotąd ring rysuje swoje przęsła [m]. */
export const ZASIEG_DNA = 334000;

/**
 * `zebra` — siatki ringu [Pylon, Pylon-M, Pylon-LOD]; `miejsca` — [{ sektor, t, obrot }] wszystkich dworców.
 * → { siatki, ustaw(x, y, sektor), stan }: x, y — oko względem środka ringu, sektor — przęsło, od którego ring liczy postacie.
 */
export function dnoDworca({ zebra, miejsca, orbita: o, srodek, poczatek }) {
  const r = o.r, KULA = new THREE.Sphere(new THREE.Vector3(), 1e7), postacie = zebra.map((wzor) => {
    const g0 = wzor.geometry, z = g0.attributes.position, ix = g0.index, w = [];
    for (let i = 0; i < ix.count; i += 3) { const v = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (v.every((j) => z.getZ(j) <= POD)) w.push(...v); }
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(w); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, g0.attributes[k]);
    const bufor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, miejsca.length) * 4), 4); g.setAttribute('osadzenie', bufor); g.boundingSphere = KULA; g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, wzor.material); mesh.name = 'dworzec:dno ' + wzor.name.split(':').pop(); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; return { mesh, bufor, ile: 0, trojkaty: w.length / 3 };
  });
  const M = miejsca.map((m) => { const a = o.kat - m.t / r; return { ...m, x: r * Math.cos(a), y: r * Math.sin(a), kat: a - Math.PI / 2 + m.obrot }; }), stan = { instancje: 0, trojkaty: 0 }; let ostatni = NaN, ox = NaN, oy = NaN;
  function ustaw(x, y, sektor) {
    if (sektor === ostatni && Math.abs(x - ox) + Math.abs(y - oy) < 4000) return; ostatni = sektor; ox = x; oy = y; for (const p of postacie) p.ile = 0;
    for (const m of M) {
      if ((m.x - x) ** 2 + (m.y - y) ** 2 > ZASIEG_DNA * ZASIEG_DNA) continue; const j = m.sektor - sektor, od = Math.abs(j - o.liczba * Math.round(j / o.liczba)), p = postacie[od <= 1 ? 0 : od <= 3 ? 1 : 2];
      p.bufor.setXYZW(p.ile++, m.x - x, m.y - y, 0, m.kat);
    }
    stan.instancje = stan.trojkaty = 0;
    for (const p of postacie) { p.mesh.position.set(x + srodek.x - poczatek.x, y + srodek.y - poczatek.y, 0); p.mesh.updateMatrix(); if (p.mesh.parent) p.mesh.updateMatrixWorld(); p.mesh.geometry.instanceCount = p.ile; if (p.ile) p.bufor.needsUpdate = true; stan.instancje += p.ile; stan.trojkaty += p.ile * p.trojkaty; }
  }
  return { siatki: postacie.map((p) => p.mesh), postacie, stan, ustaw, pokaz(tak) { for (const p of postacie) p.mesh.visible = tak && p.ile > 0; }, dispose() { for (const p of postacie) p.mesh.geometry.dispose(); } };
}
