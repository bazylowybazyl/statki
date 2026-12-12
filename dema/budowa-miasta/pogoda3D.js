// Wspólna warstwa chmur dla nieba, cienia kierunkowego, wody i rozpraszania w powietrzu.
// Współrzędne w metrach miasta (Z w górę). Wiatr przesuwa pole, kamera tylko zmienia promienie.
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, PCFSoftShadowFilter, cameraPosition, clamp, dot, float, fract, max, mix, positionWorld, screenCoordinate, smoothstep,
  texture, uniform, vec2, vec3
} from 'three/tsl';

const BOK = 8192, WYS = 1450;

// Okresowy szum wartości. Stałe ziarno, niezależne od sekwencji losowej miasta.
export function poleChmur(n = 512) {
  const suma = new Float32Array(n * n);
  let seed = 47219;
  const gladko = x => x * x * (3 - 2 * x);
  let waga = 0;
  for (let k = 6, w = 1; k <= n; k *= 2, w *= 0.57) {
    const punkty = new Float32Array(k * k);
    for (let i = 0; i < punkty.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      punkty[i] = seed / 4294967296;
    }
    for (let y = 0; y < n; y++) {
      const v = y * k / n, j = Math.floor(v), a = j * k, b = ((j + 1) % k) * k, fy = gladko(v - j);
      for (let x = 0; x < n; x++) {
        const u = x * k / n, i = Math.floor(u), h = (i + 1) % k, fx = gladko(u - i);
        const g = punkty[a + i] * (1 - fx) + punkty[a + h] * fx;
        const d = punkty[b + i] * (1 - fx) + punkty[b + h] * fx;
        suma[y * n + x] += w * (g * (1 - fy) + d * fy);
      }
    }
    waga += w;
  }
  return Uint8Array.from(suma, x => Math.round(255 * x / waga));
}

export function utworzPogode(U) {
  const t = new THREE.DataTexture(poleChmur(), 512, 512, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;

  const wiatr = uniform(new THREE.Vector2());
  const czas = uniform(0);
  const K = U.uKierSlonca;
  const poSloncu = K.xy.div(max(K.z, 0.05));
  const probka = (xy, lod) => texture(t, xy.sub(wiatr).div(BOK), float(lod)).r;
  const chmura = x => smoothstep(0.475, 0.655, x);
  // Przecięcie promienia odbitego od rzeki z tą samą warstwą, która rzuca cień.
  function odbicie(xy, r, piksel) {
    const p = xy.add(r.xy.mul(float(WYS).div(max(r.z, 0.012))));
    // Mała zmiana normalnej przy horyzoncie przesuwa odbicie o kilkaset metrów.
    // Wygładź przecięcie promienia z chmurami po odjeździe kamery.
    const lod = smoothstep(0.06, 0.26, r.z).mul(-1.7).add(4.5).add(smoothstep(0.25, 4, piksel).mul(1.6));
    return chmura(probka(p, lod)).mul(smoothstep(0.013, 0.105, r.z)).mul(U.uDzien);
  }
  function przeslona(p, lod = 2) {
    const xy = p.xy.add(poSloncu.mul(float(WYS).sub(p.z)));
    return chmura(probka(xy, lod)).mul(smoothstep(WYS, WYS + 160, p.z).oneMinus()).mul(U.uDzien);
  }
  // Zachowaj PCF sceny. Zmienna przepuszczalność obłoków tłumi tylko słońce, bez gaszenia
  // odbić nieba, latarni, hologramów i podglądu narzędzi. Mapa cienia budynków pozostaje statyczna.
  const filtr = dane => PCFSoftShadowFilter(dane).mul(przeslona(positionWorld).mul(0.62).oneMinus());

  const niebo = d => Fn(() => {
    const h = max(d.z, 0.0);
    const odSlonca = max(float(1).sub(dot(d, K)), 0.0);
    const blask = float(0.006).div(odSlonca.add(0.006));
    const jasnosc = blask.mul(0.49).add(float(0.00035).div(odSlonca.add(0.00032)));
    const tarcza = smoothstep(0.000072, 0.000096, odSlonca).oneMinus().mul(18);
    const gradient = mix(U.uHoryzont, U.uZenit, smoothstep(0.0, 0.37, h).sqrt());
    const swiatlo = U.uSlonce.mul(U.uDzien).mul(smoothstep(0, 0.05, h));
    const czyste = gradient.add(swiatlo.mul(jasnosc.add(tarcza)));
    // Grubość obłoku zależy od gęstości pola. Integracja od spodu, z próbką ku słońcu
    // dla samozacienienia. Po zmroku i pod horyzontem pomijamy cały marsz.
    const wynik = vec3(czyste).toVar();
    If(h.greaterThan(0.013).and(U.uDzien.greaterThan(0)).and(cameraPosition.z.lessThan(WYS)), () => {
      const xy = d.xy.div(h).toVar();
      const przez = float(1).toVar(), oblok = vec3(0).toVar();
      const mgielka = smoothstep(0.013, 0.105, h).mul(smoothstep(0, 180, float(WYS).sub(cameraPosition.z)));
      const cien = mix(U.uHoryzont, U.uZenit, 0.56).mul(0.68);
      const przesuniecie = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189));
      Loop(24, ({ i }) => {
        const pietro = float(i).add(przesuniecie).div(24);
        const p = cameraPosition.xy.add(xy.mul(pietro.mul(290).add(WYS - 70).sub(cameraPosition.z))).toVar();
        const prog = pietro.mul(pietro).mul(0.26).add(0.504);
        const n = probka(p, 0);
        const obok = probka(p.add(poSloncu.mul(72)), 1);
        const c = smoothstep(prog, prog.add(0.14), n).mul(0.34);
        const rim = clamp(n.sub(obok).mul(3.4).add(pietro.mul(0.7)).add(0.09), 0, 1);
        const barwa = cien.add(swiatlo.mul(rim.mul(0.88).add(0.08)).mul(blask.add(0.72)));
        oblok.addAssign(barwa.mul(c).mul(przez));
        przez.mulAssign(c.oneMinus());
      });
      wynik.assign(mix(czyste, oblok.add(czyste.mul(przez)), mgielka));
    });
    return wynik;
  })();
  function krok(dt) {
    czas.value = (czas.value + dt) % BOK;
    wiatr.value.set(13 * czas.value + 2314, 5 * czas.value + 890);
  }
  return { filtr, niebo, przeslona, odbicie, krok, czas, wiatr };
}
