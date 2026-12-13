// Rzeka i morze na płaskiej mapie budowy. Nachylenie fal porusza jednocześnie
// odbicie, refleks słońca i obraz dna. Odległość od brzegu w metrach, Z w górę.
import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, cameraPosition, cameraWorldMatrix, clamp, dFdx, dFdy, dot, exp, float, length, max, min, mix,
  normalize, output, positionWorld, reflect, sin, smoothstep, texture, vec2, vec3, vec4
} from 'three/tsl';
import { JEDNOSTKI_BRZEGU } from './miejscePlanety.js';

// Okresowe widmo kierunkowe. RG to pochodne jednej powierzchni, B to wysokość,
// A otoczaki i ziarno piasku. Całkowite częstotliwości domykają kafel także na mipmapach.
export function widmoWody() {
  const n = 256;
  let seed = 19377;
  const los = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const dane = new Uint8ClampedArray(n * n * 4);
  const suma = new Float32Array(n * n * 3);
  const sinusoida = Float32Array.from({ length: n }, (_, i) => Math.sin(2 * Math.PI * i / n));
  const maska = n - 1;
  for (let k = 0; k < 64; k++) {
    const kat = (los() + los() - 1) * 1.52;
    const f = 5 * Math.pow(6, los());
    const a = Math.round(f * Math.cos(kat)), b = Math.round(f * Math.sin(kat));
    const faza = Math.floor(los() * n), w = 34 / f;
    for (let y = 0; y < n; y++) {
      let j = y * n * 3, p = y * b + faza;
      for (let x = 0; x < n; x++, j += 3, p += a) {
        const s = sinusoida[p & maska] * w;
        suma[j] += s * a * 0.38;
        suma[j + 1] += s * b * 0.38;
        suma[j + 2] += sinusoida[(p + n / 4) & maska] * w * 2.45;
      }
    }
  }
  for (let i = 0; i < n * n; i++) {
    dane[i * 4] = suma[i * 3] + 128;
    dane[i * 4 + 1] = suma[i * 3 + 1] + 128;
    dane[i * 4 + 2] = suma[i * 3 + 2] + 128;
    dane[i * 4 + 3] = 60 + los() * 128;
  }
  // Nieregularne skupiska żwiru, z jasnym grzbietem i ciemną krawędzią przy dnie.
  for (let i = 0; i < 1300; i++) {
    const cx = los() * n, cy = los() * n, r = 1.5 + los() ** 3 * 5, kolor = 74 + los() * 120;
    const scisk = 1 + los() * 0.68, skos = los() - 0.5;
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r * 1.5); x <= cx + r * 1.5; x++) {
      const u = (x - cx + (y - cy) * skos) / r, v = (y - cy) * scisk / r;
      const q = 1 - u * u - v * v;
      if (q <= 0) continue;
      dane[((y & maska) * n + (x & maska)) * 4 + 3] = 18 + Math.sqrt(q) * (kolor + 53 * (v - u));
    }
  }
  return new Uint8Array(dane.buffer);
}

export function utworzWode({ niebo, albedo, teksel, szum }) {
  const t = new THREE.DataTexture(widmoWody(), 256, 256, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;

  const xy = positionWorld.xy, czas = niebo?.pogoda?.czas ?? float(0);
  // Obie kamery kompilują ten sam materiał. Kierunek zależy od bieżącego widoku.
  const oko = mix(cameraWorldMatrix[2].xyz, normalize(cameraPosition.sub(positionWorld)), niebo?.U.uTryb ?? float(0));
  // Pochodne przed gałęziami, również dla pikseli po suchej stronie linii wody.
  const dx = dFdx(xy), dy = dFdy(xy);
  const px = max(length(dx), length(dy));
  const probka = (p, bok) => texture(t, p.div(bok)).grad(dx.div(bok), dy.div(bok));
  const odBrzegu = albedo.a.mul(255 / JEDNOSTKI_BRZEGU).sub(0.5).mul(teksel);
  const odleglosc = Fn(() => {
    const zakola = szum(xy.mul(0.051)).sub(0.5).mul(3.2);
    const skraj = szum(xy.mul(0.36)).sub(0.5).mul(0.87).add(szum(xy.mul(1.7)).sub(0.5).mul(0.22));
    return odBrzegu.add(zakola).add(skraj.mul(smoothstep(0.25, 2, px).oneMinus()));
  })();
  // Różne kierunki i prędkości fazowe. Podmuchy w szerokich smugach rozbijają
  // odbicie także przy odjeździe kamery, gdy drobna zmarszczka już znika w mipie.
  const tafla = Fn(() => {
    const d = odleglosc.toVar();
    const x = vec2(0).toVar(), y = vec2(0).toVar();
    x.assign(dx); y.assign(dy);
    const v = vec4(0).toVar();
    If(d.greaterThan(-4), () => {
      const pas = szum(xy.mul(vec2(0.008, 0.022)).sub(czas.mul(vec2(0.027, 0.017)))).toVar();
      const fala = (bok, a, b, predkosc) => {
        const rot = p => vec2(p.x.mul(a).add(p.y.mul(b)), p.y.mul(a).sub(p.x.mul(b))).div(bok);
        const uv = rot(xy).sub(vec2(czas.mul(predkosc / bok), 0));
        const f = texture(t, uv).grad(rot(x), rot(y)).rgb.sub(128 / 255).toVar();
        return vec3(f.x.mul(a).sub(f.y.mul(b)), f.y.mul(a).add(f.x.mul(b)), f.z);
      };
      const duze = fala(396, 0.95, 0.31, 4.8).mul(0.088).add(fala(107, 0.8, 0.6, 3.2).mul(0.119));
      const male = fala(29, 0.97, -0.24, 1.74).mul(0.15).add(fala(8.7, 0.61, 0.79, 0.96).mul(0.138))
        .add(fala(2.4, 0.9, 0.435, 0.53).mul(0.089));
      const w = duze.add(male.mul(pas.mul(0.77).add(0.33))).mul(smoothstep(-1, 16, d).mul(0.39).add(0.39)).toVar();
      const przyplyw = sin(d.mul(2.6).add(czas.mul(1.93)).add(pas.mul(13))).mul(0.21).add(w.z.mul(3.7));
      const front = d.add(przyplyw).toVar();
      const aa = clamp(px.mul(0.54), 0.08, 3.8);
      const mokre = smoothstep(aa.negate(), aa, front);
      const szumek = probka(xy.add(w.xy.mul(0.9)), 6).a;
      const piana = smoothstep(0.02, 0.98, abs(front.sub(0.16))).oneMinus()
        .mul(smoothstep(0.32, 0.85, szumek.add(w.z.mul(4)))).mul(smoothstep(0.4, 2, px).oneMinus());
      v.assign(vec4(w.xy, mokre, piana));
    });
    return v;
  })();

  function dno(kolor) {
    const d = odleglosc.toVar(), w = tafla.toVar();
    const barwa = vec3(kolor).toVar();
    If(d.greaterThan(-4), () => {
      // Głębokość optyczna rośnie od piasku do nurtu. Ukośne spojrzenie wydłuża
      // drogę w wodzie, załamanie ogranicza ją przy samym horyzoncie.
      const wir = szum(xy.mul(0.021)).toVar();
      const h = max(0, d).mul(wir.mul(0.069).add(0.089)).toVar();
      const droga = h.div(oko.z.mul(oko.z).mul(0.56).add(0.44).sqrt()).toVar();
      const grunt = xy.add(oko.xy.mul(-0.74).add(w.xy.mul(2.8)).mul(min(droga, 5))).toVar();
      const zwir = probka(grunt, 12).toVar();
      const drobiny = probka(grunt.yx, 3.7).a;
      const piasek = mix(vec3(0.03, 0.026, 0.019), vec3(0.42, 0.337, 0.222),
        clamp(zwir.a.mul(0.65).add(drobiny.mul(0.28)).add(szum(grunt.mul(0.64)).mul(0.41)).sub(0.17), 0, 1));
      // Kaustyka na płyciźnie. Złożenie dwóch załamanych pól tworzy jasne, rwące się cienkie łuki.
      const p = grunt.add(w.xy.mul(1.27));
      const a = probka(p.add(czas.mul(vec2(0.36, 0.17))), 13).b;
      const b = probka(p.yx.sub(czas.mul(vec2(0.14, 0.26))), 9).b;
      const iskry = smoothstep(0.01, 0.165, abs(a.add(b).sub(1))).oneMinus()
        .mul(smoothstep(0.05, 0.6, px).oneMinus()).mul(smoothstep(0, 1.2, d));
      const dno = piasek.mul(iskry.mul(0.84).add(0.74));
      const przez = exp(vec3(-1.68, -0.65, -0.82).mul(droga));
      const nurt = mix(vec3(0.009, 0.204, 0.144), vec3(0.002, 0.048, 0.061), smoothstep(0.3, 5.9, h));
      const rzeka = mix(nurt, dno, przez).mul(wir.mul(0.43).add(0.77));
      const ladowy = mix(kolor, piasek.mul(0.64), smoothstep(-3.9, -0.45, d));
      barwa.assign(mix(mix(ladowy, rzeka, w.z), vec3(0.62, 0.74, 0.71), w.w.mul(0.74)));
    });
    return barwa;
  }

  function oswietl(material, udzial, matowoscDarn) {
    if (!niebo?.pogoda) return;
    const { U, pogoda } = niebo;
    const k = udzial.mul(tafla.z);
    const bazowy = material.setupLightingModel;
    material.setupLightingModel = function (builder) {
      const model = bazowy.call(this, builder);
      const { direct, finish } = model;
      const slonce = vec3(0).toVar();
      model.direct = function (dane, b) {
        direct.call(this, dane, b);
        // Po filtrze mapy cienia i chmur. Światło wypełniające nie ma tarczy.
        if (dane.lightNode?.light?.castShadow) slonce.assign(dane.lightColor);
      };
      model.finish = function (b) {
        finish.call(this, b);
        const { outgoingLight, reflectedLight } = b.context;
        // Między źdźbłami światło trafia na zacienioną ściółkę. Przed odbiciem rzeki
        // wygaszamy połysk płaszczyzny gruntu, szczególnie widoczny pod słońce.
        const polysk = reflectedLight.directSpecular.add(reflectedLight.indirectSpecular);
        outgoingLight.subAssign(polysk.mul(matowoscDarn));
        If(k.greaterThan(0), () => {
          const w = tafla.toVar();
          const N = normalize(vec3(w.xy, 1)).toVar();
          const r = reflect(oko.negate(), N).toVar();
          const f = clamp(dot(oko, N), 0, 1).oneMinus();
          const fresnel = f.mul(f).mul(f).mul(f).mul(f).mul(0.91).add(0.024).mul(w.w.oneMinus()).toVar();
          const niebosklon = mix(U.uHoryzont, U.uZenit, smoothstep(0, 0.37, max(r.z, 0)).sqrt());
          const chmura = pogoda.odbicie(xy, r, px);
          const barwa = niebosklon.add(U.uSlonce.mul(chmura).mul(0.19));
          // Zintegrowany refleks tarczy i szerszy rozbłysk od nierozdzielonych fal.
          const kat = max(0, dot(r, U.uKierSlonca).oneMinus()).toVar();
          const rdzen = exp(kat.mul(-2130)).mul(1.13);
          const blask = exp(kat.mul(-132)).mul(0.105);
          const refleks = slonce.mul(rdzen.add(blask)).mul(fresnel.mul(0.83).add(0.31));
          const spod = reflectedLight.directDiffuse.add(reflectedLight.indirectDiffuse);
          const woda = mix(spod, barwa, fresnel).add(refleks);
          outgoingLight.assign(mix(outgoingLight, woda, k));
        });
      };
      return model;
    };
    // Wolna alfa celu HDR. 1 = brak odbicia, 2 ± 0,45 = nachylenie tafli ku oku.
    const sklon = clamp(dot(tafla.xy, oko.xy).mul(2.4), -0.45, 0.45);
    material.outputNode = vec4(output.rgb, k.mul(sklon.add(1)).add(1));
  }
  return { dno, tafla, oswietl };
}
