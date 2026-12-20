import { Vector3, Vector4, DataTexture, RGBAFormat, HalfFloatType, LinearFilter, DataUtils } from 'three/webgpu';
import { uniform, float, vec2, vec3, vec4, If, clamp, dot, max, mix, sqrt, smoothstep, texture, texture3D } from 'three/tsl';
import { WIATR_MS } from '../planeta-seamless/poleChmur.js';
import { DZ, POZIOMY, utworzSladChmur } from './sladChmur.js';
import { wagaTunelu } from './tunel.js';
import { DX } from './brylaGazu.js';

export function przeplywChmur(dysze, R, tunel) {
  const slad = utworzSladChmur(dysze);
  const dane = new Uint16Array(POZIOMY * 4);
  const mapa = new DataTexture(dane, POZIOMY, 1, RGBAFormat, HalfFloatType);
  mapa.minFilter = mapa.magFilter = LinearFilter;
  mapa.needsUpdate = true;
  const osLadowiska = new Vector3(), wiatr = new Vector3(...WIATR_MS);
  const pion = uniform(osLadowiska), wschod = uniform(new Vector3()), polnoc = uniform(new Vector3());
  const grunt = uniform(new Vector3()), obszar = uniform(new Vector3()), zasieg = uniform(0);
  const lawica = uniform(0);
  const poza = uniform(new Vector4(0, -100, 0, 1));
  let vx, vy, ostatni;

  function przygotuj(lot, m) {
    ostatni = undefined;
    zasieg.value = 0;
    if (!lot) return;
    slad.przygotuj(lot, m.wysokosc);
    osLadowiska.set(-Math.cos(m.lon) * Math.cos(m.lat), Math.sin(m.lat), Math.sin(m.lon) * Math.cos(m.lat));
    wschod.value.set(Math.sin(m.lon), 0, Math.cos(m.lon));
    polnoc.value.crossVectors(osLadowiska, wschod.value);
    grunt.value.copy(osLadowiska).multiplyScalar(R * 0.001);
    vx = wiatr.dot(wschod.value);
    vy = wiatr.dot(polnoc.value);
  }

  function ustaw(t, czasFizyki) {
    if (ostatni === t) return;
    ostatni = t;
    if (!slad.aktualizuj(t, czasFizyki, vx, vy)) { zasieg.value = 0; return; }
    let dol = POZIOMY, gora = 0, bok = 0;
    for (let i = 0; i < POZIOMY; i++) {
      const j = i * 4, x = slad.pole[j], y = slad.pole[j + 1], r = slad.pole[j + 2];
      dane[j] = DataUtils.toHalfFloat(x * 0.001);
      dane[j + 1] = DataUtils.toHalfFloat(y * 0.001);
      dane[j + 2] = DataUtils.toHalfFloat(r * 0.001);
      dane[j + 3] = DataUtils.toHalfFloat(slad.pole[j + 3]);
      if (r <= 0) continue;
      dol = Math.min(dol, i);
      gora = i;
      bok = Math.max(bok, Math.sqrt(x * x + y * y) + 2.6 * r);
    }
    mapa.needsUpdate = true;
    const z = (gora + dol) * DZ * 0.0005, dz = (gora - dol + 2) * DZ * 0.0005;
    obszar.value.copy(osLadowiska).multiplyScalar(R * 0.001 + z);
    zasieg.value = dz * dz + (bok * 0.001 + 0.1) ** 2;
  }

  function kadlub(s) {
    if (!tunel || s.h > 14000 || s.tryb === 'wybor' || s.h < 0.1) {
      poza.value.y = -100;
      return;
    }
    // Oś lotu po łuku oraz pochylenie w układzie stycznym do lądowiska.
    const luk = s.d / R, r = R + s.cel.wysokosc + s.h, kat = luk + s.pochylenie;
    poza.value.set(-Math.sin(luk) * r / 1000, (Math.cos(luk) * r - R) / 1000,
      Math.sin(kat), Math.cos(kat));
  }

  // Odwrotna mapa transportu. S oznacza pole koła w jednostkach πR².
  // W rdzeniu nie ma kropel. Między S=1 i S=3.2 pole źródłowe wraca
  // płynnie do S, więc usunięta masa trafia do wału na obrzeżu.
  // Pochodna tej samej funkcji daje lokalny mnożnik gęstości.
  function przeplyw(km, szum) {
    const wynik = vec4(km, 1).toVar();
    const d = km.sub(obszar.xyz);
    If(dot(d, d).lessThan(zasieg), () => {
      const lok = km.sub(grunt).toVar();
      const wz = vec3(dot(lok, wschod), dot(lok, polnoc), dot(lok, pion)).toVar();
      if (tunel) {
        const q = wz.sub(vec3(poza.x, 0, poza.y)).toVar();
        If(dot(q, q).lessThan(0.82), () => {
          const c = poza.w, s = poza.z;
          const p = vec3(q.x.mul(c).add(q.z.mul(s)), q.y, q.z.mul(c).sub(q.x.mul(s))).mul(1000).toVar();
          const ruch = tunel.gaz(p).xyz.mul(wagaTunelu(p).mul(DX / 1000)).toVar();
          const d = vec3(ruch.x.mul(c).sub(ruch.z.mul(s)), ruch.y, ruch.z.mul(c).add(ruch.x.mul(s))).toVar();
          wz.subAssign(d);
          wynik.assign(vec4(km.sub(wschod.mul(d.x)).sub(polnoc.mul(d.y)).sub(pion.mul(d.z)), 1));
        });
      }
      const z = wz.z;
      const uv = vec2(z.mul(1000 / DZ).add(0.5).div(POZIOMY), 0.5);
      const warstwa = texture(mapa, uv).level(0).toVar();
      const xy = wz.xy.sub(warstwa.xy).toVar();
      const r2 = dot(xy, xy).toVar();
      If(warstwa.z.greaterThan(0.001).and(r2.lessThan(warstwa.z.pow2().mul(6.76))), () => {
        const n = xy.div(sqrt(max(r2, 1e-8))).toVar();
        const klapy = n.x.mul(n.y).pow2().mul(-8).add(1).mul(warstwa.w);
        // Zaburzenia na obwodzie niesie wiatr razem ze śladem.
        // Ten sam promień w każdym punkcie półprostej zachowuje pole.
        const k = vec3(n.mul(0.21), z.mul(0.022));
        const wir = texture3D(szum, k, float(0)).rg.sub(0.5).toVar();
        const drobny = texture3D(szum, k.mul(3.21), float(0)).r.sub(0.5);
        const fala = klapy.mul(0.12).add(wir.x.mul(0.94)).add(wir.y.mul(0.46)).add(drobny.mul(0.74));
        const r = warstwa.z.mul(clamp(fala.add(1), 0.72, 1.36));
        const s = r2.div(r.pow2()).toVar();
        const u = clamp(s.sub(1).div(2.2), 0, 1).toVar();
        const brzeg = clamp(s.sub(0.78).div(0.44), 0, 1).toVar();
        const pole = max(0, s.sub(1.22)).add(brzeg.pow2().mul(0.22)).add(smoothstep(1, 3.2, s));
        const skala = sqrt(pole.div(max(1e-8, s))).sub(1).toVar();
        const zrodlo = wynik.xyz.add(wschod.mul(xy.x.mul(skala))).add(polnoc.mul(xy.y.mul(skala)));
        const zageszczenie = brzeg.add(u.mul(u.oneMinus()).mul(6 / 2.2));
        wynik.assign(vec4(zrodlo, zageszczenie));
      });
    });
    return wynik;
  }
  function przecina(a, b) {
    const d = b.sub(a);
    const t = clamp(dot(obszar.xyz.sub(a), d).div(max(1e-8, dot(d, d))), 0, 1);
    const v = a.add(d.mul(t)).sub(obszar.xyz);
    return dot(v, v).lessThan(zasieg);
  }
  // Opcjonalny front nad rejonem celu, ustalony jeszcze na mapie.
  // Wierzch, podstawa i drobne kłęby nadal wynikają z pola planety.
  function pokrycie(dir) {
    const d = dir.sub(pion).mul(R * 0.001);
    return smoothstep(18 ** 2, 46 ** 2, dot(d, d)).oneMinus().mul(lawica);
  }
  function krople(dir, klab, tylkoLawica) {
    const woda = klab.r.sub(0.51).mul(0.85).add(klab.g.sub(0.48).mul(0.52)).add(0.23);
    if (tylkoLawica) return clamp(woda, 0.06, 0.58);
    return mix(1, clamp(woda, 0.06, 0.58), pokrycie(dir));
  }
  function pogoda(dir, front, p) {
    const miejscowa = () => {
      const q = dir.mul(p.R + 4).sub(p.wiatr).mul(0.089);
      const klab = texture3D(p.n, q, float(0)).rgb.sub(0.5).toVar();
      const masa = klab.r.mul(0.54).add(klab.g.mul(0.23));
      const podstawa = clamp(klab.g.mul(0.84).add(klab.b.mul(0.21)).add(0.54), 0.18, 0.85);
      return vec4(masa.add(0.68), podstawa, 0.055, masa.add(0.40)).toVar();
    };
    if (p.tylkoLawica) return miejscowa();
    const w = pokrycie(dir).toVar();
    // Wewnątrz ławicy lokalne pole zastępuje front w całości. Próbkę
    // mapy i obliczenia typu pogody zostawiamy dla obrzeża i reszty globu.
    const pole = vec4(0).toVar();
    If(w.lessThan(1), () => { pole.assign(front()); });
    If(w.greaterThan(0), () => {
      pole.assign(mix(pole, miejscowa(), w));
    });
    return pole;
  }
  return { osLadowiska, przygotuj, ustaw, kadlub, przeplyw, poziomy: !tunel,
    pionowyZasieg: tunel ? 0.19 : 0, przecina, pogoda, lawica, pokrycie, krople,
    gestosc: (km, baza, odczyt, ruch) => baza.mul(ruch.w) };
}
