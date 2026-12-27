// Przemieszczenie i oświetlenie na podstawie src/render/oceanMaterial.ts
// z webgpu-ocean, Mike Smahin (MIT, public/licencje/webgpu-ocean.txt). Osie i atmosfera są z gry.
import { If, clamp, cos, dot, float, fract, max, mix, normalize, saturate, sin, smoothstep, texture, vec2, vec3, vec4 } from 'three/tsl';
import { CASCADE_SIZES, CASCADES, FFT_SIZE } from './params.js';
import { OSIE } from './ocean.js';

// Lekkie odkształcenie długiej fali prądami rozbija powtórki na otwartym morzu.
// Okres dzieli 2048 m, tak jak punkt w ustawFale. W obu etapach próbkujemy
// w punkcie sprzed przesunięcia siatki.
function prad(u, delta) {
  const p = u.fale.punkt.add(delta).mul(2 * Math.PI / 2048).toVar();
  return vec2(sin(dot(p, vec3(3, -5, 2))), cos(dot(p, vec3(7, 4, -3)))).mul(vec2(13, 7));
}

export function morzeIJezioro(v, h, nurt, ocean) {
  // Jeziora leżą powyżej poziomu morza. Nurt i przybój mają osobne przemieszczenie.
  const jezioro = smoothstep(0, 0.006, nurt.negate()).mul(smoothstep(1, 25, h))
    .mul(float(1).sub(smoothstep(0, 0.0008, v.nurt.w)));
  return max(ocean, jezioro.mul(0.42));
}

// Wektor w osiach planety, wysokość i piana. W wierzchołku wektor
// przesuwa siatkę w poziomie, w pikselu jest pochodną wysokości.
export function probkaOceanu(u, delta, krok, gradient, wynik, piana) {
  const o = u.ladowisko.ocean, w = o.wagi, wagi = [w.x, w.y, w.z];
  const p = prad(u, delta);
  for (let i = 0; i < CASCADES; i++) {
    const L = CASCADE_SIZES[i], a = vec3(...OSIE[i][0]), b = vec3(...OSIE[i][1]);
    const kres = [32, 3.2, 0.63][i];
    If(wagi[i].greaterThan(0).and(krok.lessThan(kres)), () => {
      const xy = vec2(dot(delta, a), dot(delta, b));
      const uv = (i ? xy : xy.add(p)).div(L).add(o.fazy[i]).add(0.5 / FFT_SIZE).toVar();
      const s = vec4(0).toVar(), rozmiar = krok.mul(FFT_SIZE / L);
      const t = smoothstep(1.3, 5.5, rozmiar).toVar();
      If(t.lessThan(1), () => {
        s.assign(texture(o.mapa, uv).depth(gradient ? i + CASCADES : i).level(0));
      });
      If(t.greaterThan(0), () => {
        const pole = fract(uv.sub(0.5 / 32)).mul(32).add(vec2(i * 33 + 0.5, gradient ? 33.5 : 0.5));
        s.assign(mix(s, texture(o.mapa, pole.div(FFT_SIZE)).depth(2 * CASCADES).level(0), t));
      });
      const sila = wagi[i].mul(float(1).sub(smoothstep(0.35 * kres, kres, krok)));
      wynik.addAssign(vec4(a.mul(s.x).add(b.mul(s.y)), s.z).mul(sila));
      if (gradient) piana.addAssign(s.w.mul(sila).mul([1, 0.35, 0.1][i]));
    });
  }
}

// Refleks GGX oraz światło przenikające przez grzbiety pod słońce.
export function swiatloOceanu(u, n, ray, mu, piksel, wysokosc, promien, swiatlo, slonce, wynik) {
  const l = u.sun, v = ray.negate(), h = normalize(l.add(v).add(vec3(0, 0, 1e-6))).toVar();
  const nl = saturate(dot(n, l)), nh = saturate(dot(n, h)), hv = saturate(dot(h, v));
  const a = mix(0.07, 0.3, smoothstep(0.06, 3.6, piksel)), a2 = a.mul(a);
  const mian = nh.mul(nh).mul(a2.sub(1)).add(1);
  const D = a2.div(mian.mul(mian).mul(Math.PI));
  const F = float(1).sub(hv).pow(5).mul(0.98).add(0.02);
  const blask = D.mul(F).mul(nl).div(max(mu, 0.15).mul(4)).mul(7.5);
  const podSlonce = saturate(dot(l, ray)).pow(4).mul(saturate(dot(l, n).mul(-0.5).add(0.5)).pow(3));
  const przez = clamp(wysokosc, 0, 1.8).mul(podSlonce.add(0.09)).mul(1.6).add(nl.mul(0.065));
  const barwa = vec3(0.02, 0.17, 0.14).mul(przez);
  wynik.assign(barwa.add(blask).mul(promien).mul(swiatlo).mul(smoothstep(-0.03, 0.12, slonce)));
}
