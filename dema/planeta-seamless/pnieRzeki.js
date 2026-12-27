import { Float32BufferAttribute, InstancedBufferGeometry, Vector3 } from 'three/webgpu';

// Pień leży wzdłuż X, góra to +Z. Każda odnoga ma własne przekroje i zagłębia
// się w nasadzie. Całą grupę można zwinąć w jeden punkt bez rozciągania kory.
export function geometriaPnia() {
  const pozycje = [], normalne = [], uv = [], kolory = [], grupy = [], indeksy = [];
  const wektor = (x, y, z) => new Vector3(x, y, z);
  function punkt(p, n, u, v, r, g, b, grupa) {
    pozycje.push(p.x, p.y, p.z);
    normalne.push(n.x, n.y, n.z);
    uv.push(u, v);
    kolory.push(r, g, b);
    grupy.push(grupa);
    return grupy.length - 1;
  }

  // Każdy przekrój to [x, y, z, promień] w metrach. Przenoszenie osi poprzedniego
  // przekroju wzdłuż gałęzi zachowuje ciągłość podłużnych pasm kory na zakrętach.
  function konar(grupa, boki, przekroje, pien = false) {
    const os = przekroje.map(p => wektor(...p)), koniec = os.length - 1;
    const faza = 3.2 * os[0].x + 5.7 * os[0].y;
    let u, poprzedni, droga = 0;
    for (let i = 0; i <= koniec; i++) {
      const a = Math.max(0, i - 1), b = Math.min(koniec, i + 1);
      const kier = os[b].clone().sub(os[a]);
      const stok = (przekroje[a][3] - przekroje[b][3]) / kier.length();
      kier.normalize();
      if (i === 0) u = Math.abs(kier.z) < 0.9 ? wektor(0, 0, 1) : wektor(0, 1, 0);
      else droga += os[i].distanceTo(os[i - 1]);
      u.addScaledVector(kier, -u.dot(kier)).normalize();
      const v = wektor().crossVectors(kier, u), r = przekroje[i][3];
      const pierwszy = grupy.length, obwod = [];
      for (let j = 0; j <= boki; j++) {
        const k = j % boki, pas = faza + 4.1 * k;
        const kat = 2 * Math.PI * k / boki + 0.12 * Math.sin(i * 1.77 + faza);
        const promien = u.clone().multiplyScalar(Math.cos(kat)).addScaledVector(v, Math.sin(kat));
        const nierownosc = 1 + 0.071 * Math.sin(pas) + 0.045 * Math.sin(2.4 * i + pas);
        const p = os[i].clone().addScaledVector(promien, r * nierownosc);
        // Wystające drzazgi na przełomie oraz zgrubienia przy wyrwanych korzeniach.
        if (i === koniec) p.addScaledVector(kier, r * (pien ? 0.96 : 0.49) * Math.sin(3.63 * k + faza));
        if (pien && !i) p.addScaledVector(kier, 0.15 * Math.cos(pas));
        const n = promien.addScaledVector(kier, stok).normalize();
        const jas = (1 + 0.24 * Math.sin(pas) + 0.15 * Math.sin(1.7 * i - pas)) * (i || pien ? 1 : 0.62);
        const mech = pien && i < 5 ? Math.max(0, n.z) * Math.max(0, Math.sin(pas + i)) : 0;
        punkt(p, n, j / boki, droga, 0.121 * jas, 0.073 * jas + 0.047 * mech, 0.044 * jas, grupa);
        obwod.push(p);
        if (i && j) {
          const d = pierwszy + j, c = poprzedni + j;
          indeksy.push(c - 1, c, d - 1, c, d, d - 1);
        }
      }
      poprzedni = pierwszy;

      // Przełom ma własne normalne, ciepłą twardziel i jasny pierścień bielu.
      if (i !== koniec && !(pien && !i)) continue;
      const n = kier.clone().multiplyScalar(i ? 1 : -1), jas = i ? 1 : 0.52;
      const srodek = punkt(os[i], n, 0.5, 0.5, 0.235 * jas, 0.112 * jas, 0.046 * jas, grupa);
      const biel = pien && i === koniec;
      for (let j = 0; j < boki; j++) {
        const q = obwod[j].clone().sub(os[i]);
        const x = 0.42 * q.dot(u) / r, y = 0.42 * q.dot(v) / r, ton = jas * (1 + 0.16 * Math.sin(j * 3.6));
        punkt(obwod[j], n, 0.5 + x, 0.5 + y, 0.48 * ton, 0.292 * ton, 0.135 * ton, grupa);
        if (biel) punkt(q.multiplyScalar(0.65).add(os[i]), n, 0.5 + x * 0.65, 0.5 + y * 0.65,
          0.318 * ton, 0.167 * ton, 0.075 * ton, grupa);
        const lewy = srodek + 1 + j * (biel ? 2 : 1), prawy = j + 1 === boki ? srodek + 1 : lewy + (biel ? 2 : 1);
        if (biel) indeksy.push(srodek, lewy + 1, prawy + 1, lewy + 1, lewy, prawy, lewy + 1, prawy, prawy + 1);
        else if (i) indeksy.push(srodek, lewy, prawy);
        else indeksy.push(srodek, prawy, lewy);
      }
    }
  }

  // Rdzeń z trzema ułamanymi sękami.
  konar(0, 8, [
    [-4.84, 0.045, -0.035, 0.51], [-4.34, 0.07, 0, 0.43], [-3.23, 0.132, 0.075, 0.406],
    [-1.95, 0.11, 0.14, 0.414], [-0.04, 0.025, 0.048, 0.367], [1.50, -0.13, -0.055, 0.33],
    [2.67, -0.16, -0.032, 0.33], [4.08, 0.04, 0.055, 0.29], [4.9, 0.13, 0.105, 0.244]
  ], true);
  konar(0, 4, [[-2.32, 0.1, 0.138, 0.184], [-2.10, 0.058, 0.737, 0.109]]);
  konar(0, 4, [[0.91, -0.036, -0.02, 0.16], [1.18, 0.494, -0.128, 0.104]]);
  konar(0, 4, [[3.93, 0.035, 0.053, 0.143], [4.12, -0.438, 0.209, 0.081]]);

  // Wykrot. Dwa grube korzenie są wygięte w górę, trzeci leży na gruncie.
  konar(1, 5, [[-4.28, 0.03, 0.055, 0.297], [-4.85, 0.24, 0.335, 0.207], [-5.21, 0.38, 0.84, 0.127], [-5.75, 0.34, 1.04, 0.052]]);
  konar(1, 4, [[-5.21, 0.38, 0.84, 0.096], [-5.28, 0.28, 1.425, 0.04]]);
  konar(1, 4, [[-4.46, 0.065, 0.06, 0.26], [-4.90, -0.466, 0.133, 0.184], [-5.35, -0.73, 0.378, 0.122], [-5.46, -1.207, 0.486, 0.044]]);
  konar(1, 3, [[-5.35, -0.73, 0.378, 0.087], [-5.66, -0.754, 0.18, 0.031]]);
  konar(1, 4, [[-4.37, 0.07, -0.101, 0.275], [-4.773, 0.724, -0.095, 0.128], [-5.05, 1.055, -0.244, 0.076]]);
  konar(1, 3, [[-4.773, 0.724, -0.095, 0.091], [-4.793, 1.041, 0.374, 0.043]]);

  // Rozwidlenie przy złamanym szczycie i boczny konar wygięty ku ziemi.
  konar(2, 5, [[2.4, -0.14, -0.024, 0.198], [2.95, 0.412, 0.561, 0.139], [3.24, 1.195, 0.858, 0.101],
    [3.88, 1.664, 1.12, 0.069], [4.31, 1.984, 1.657, 0.043]]);
  konar(2, 3, [[3.24, 1.195, 0.858, 0.079], [3.315, 1.625, 0.671, 0.045], [3.272, 1.859, 0.724, 0.025]]);
  konar(2, 3, [[3.88, 1.664, 1.12, 0.05], [4.45, 1.75, 1, 0.032]]);
  konar(3, 5, [[-0.445, 0.1, 0.047, 0.224], [0.011, -0.644, 0.321, 0.155], [0.627, -1.013, 0.245, 0.097],
    [1.176, -1.437, 0.303, 0.065], [1.448, -1.722, 0.157, 0.041]]);
  konar(3, 3, [[0.627, -1.013, 0.245, 0.072], [0.763, -1.206, 0.606, 0.059], [1.092, -1.363, 0.915, 0.032]]);
  konar(3, 3, [[0.011, -0.644, 0.321, 0.096], [0.501, -0.651, 0.755, 0.048]]);

  const g = new InstancedBufferGeometry();
  g.setIndex(indeksy);
  g.setAttribute('position', new Float32BufferAttribute(pozycje, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normalne, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setAttribute('kolor', new Float32BufferAttribute(kolory, 3));
  g.setAttribute('losGalezi', new Float32BufferAttribute(grupy, 1));
  g.instanceCount = 0;
  return g;
}
