import { BufferGeometry, BufferAttribute, Mesh, Sphere, Vector3 } from 'three/webgpu';
import { zbierzZakres, zbierzZakresy, scalZakresy } from '../zakresyWysylki.js';
import { materialLadu } from './material.js';

// Jedna partia powierzchni z burtami, druga dla brył miasteczek. Obie mają ten
// sam układ wierzchołków i graf. Główna część buforów nie zmienia się w locie.
function partia(zrodlo, pola, m, nazwa, C) {
  const g = new BufferGeometry(), atrybuty = [];
  let bajty = zrodlo.indeks.byteLength;
  for (const [pole, n] of Object.entries(pola)) {
    const a = new BufferAttribute(zrodlo.dane[pole], n);
    g.setAttribute(pole, a);
    atrybuty.push(a);
    bajty += a.array.byteLength;
  }
  g.setIndex(new BufferAttribute(zrodlo.indeks, 1));
  g.setDrawRange(0, 0);
  g.boundingSphere = new Sphere(new Vector3(), 1);
  const model = new Mesh(g, m);
  model.name = nazwa;
  // Za nieprzezroczystą zabudową. Przy R01 wiele pikseli gruntu zasłania sam port.
  model.renderOrder = 3;
  model.frustumCulled = false;
  model.matrixAutoUpdate = false;
  C.scene.add(model);
  return { g, model, atrybuty, bajty };
}

export function obrazLadu(C, lad, srodek, kierunekSlonca, { siatkaLadu, SIEC, POLA }, zbocze, osady = null) {
  const { m, poczatek, oko, resztaOka } = materialLadu(lad, SIEC, kierunekSlonca, zbocze);
  const teren = siatkaLadu(lad);
  const grunt = partia(teren, POLA, m, 'Terra Nova: ląd', C);
  const bryly = osady && partia(osady, POLA, m, 'Terra Nova: miasteczka', C);
  const modele = bryly ? [grunt.model, bryly.model] : [grunt.model];
  C.warmup.add({ name: 'Szeroki ring Terra Novy', objects: () => modele, phase: 'loading', ortho: false });
  let pierwszy = true;
  function ustaw(e) {
    const k = teren.ustaw(e.x - srodek.x, e.y - srodek.y, e.z);
    oko.value.set(k.u, k.v, k.dal * SIEC.dal);
    resztaOka.value.set(e.x - srodek.x - k.x, e.y - srodek.y - k.y, e.z - k.z);
    if (pierwszy || poczatek.value.x !== k.x || poczatek.value.y !== k.y || poczatek.value.z !== k.z) {
      poczatek.value.set(k.x, k.y, k.z);
      for (let i = 0; i < modele.length; i++) {
        const model = modele[i];
        model.position.set(srodek.x + k.x, srodek.y + k.y, k.z);
        model.updateMatrix();
      }
    }
    if (k.zmiana) {
      grunt.g.setDrawRange(0, k.liczba);
      if (!pierwszy) {
        zbierzZakres(grunt.g.index, 0, k.liczba);
        for (let i = 0; i < grunt.atrybuty.length; i++) {
          const a = grunt.atrybuty[i], n = SIEC.kafel * a.itemSize;
          for (let l = 0; l < k.ile; l++) zbierzZakresy(a, k.od[l] * n, (k.do[l] - k.od[l]) * n);
          scalZakresy(a, 4096);
        }
      }
    }
    if (bryly) {
      const n = osady.ustaw(k.u, k.vOka, k.dal);
      if (n >= 0) {
        bryly.g.setDrawRange(0, n);
        if (!pierwszy && n) {
          for (let i = 0; i < bryly.atrybuty.length; i++) {
            const a = bryly.atrybuty[i];
            zbierzZakres(a, 0, n / 36 * 8 * a.itemSize);
          }
        }
      }
    }
    pierwszy = false;
  }

  return { ustaw, stan: () => ({
    poziomy: teren.stan.ile, trojkaty: teren.stan.liczba / 3, bryly: (bryly?.g.drawRange.count ?? 0) / 36,
    bajtyBuforow: grunt.bajty + (bryly?.bajty ?? 0)
  }) };
}
