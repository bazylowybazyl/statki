// Rzeźba planety liczona w punkcie kuli, wspólna dla reguł barwy każdej planety: wysokość z pomiaru, oktawy szumu i wymyte żleby.
// Każda skala wchodzi od wielkości piksela na gruncie, więc ten sam wzór daje małą tarczę, widok z ringu i grunt pod okrętem.
//
// `T` to działania TSL (`three/tsl` na karcie, `scripts/planety/reguly/tslCpu.mjs` w Node), `D` to dane planety:
//   R                    promień [m]
//   wezel(x, y)          współczynnik drobnej rzeźby minus BIAS w węźle siatki (8192 × 4096), x zawinięte, y przycięte
//   poziom(uv, lod)      ta sama tekstura z filtrem i poziomem mipmapy
//   losowe(ivec3)        vec4 0…1 z kostki szumu N³ (`szum3D` w `pole.js`)
import { N, OSIE, SKALE, WZMOCNIENIE } from '../../game/planeta21/pole.js';
import { BIAS, RAZY } from '../../game/planeta21/rzezbaPomiaru.js';

const TAU = Math.PI * 2, W = 2048 * RAZY, H = 1024 * RAZY;

export function teren(T, D) {
  const { If, abs, atan, clamp, cos, dot, float, floor, fract, length, log2, max, min, mix, sin, smoothstep, sqrt, step, vec2, vec3, vec4 } = T, R = D.R;
  // Tabela osobno przy każdym użyciu: wspólna staje się w WGSL zmienną, którą karta przepisuje w każdym obrocie pętli.
  const osie = () => T.array(OSIE.slice(0, 8).map(o => vec3(...o)));
  const odbij = (a, i) => { const os = typeof i === 'number' ? vec3(...OSIE[i]) : osie().element(i).toVar(); return a.sub(os.mul(dot(a, os).mul(2))); };
  /** Udział skali `l` [m] przy pikselu gruntu `piksel` [m]: gaśnie, zanim zejdzie do dwóch pikseli. */
  const wchodzi = (l, piksel) => (typeof l === 'number' ? smoothstep(l * 0.16, l * 0.5, piksel) : smoothstep(l.mul(0.16), l.mul(0.5), piksel)).oneMinus();

  /** Osie wschód i północ, miejsce na siatkach (kolumna 0 = 180° W, wiersz 0 = biegun południowy). */
  function miejsce(dir) {
    const cosLat = max(length(dir.xz), 0.004).toVar(), E = vec3(dir.z, 0, dir.x.negate()).div(cosLat).toVar();
    const N = vec3(dir.y.mul(dir.x).negate(), dir.x.mul(dir.x).add(dir.z.mul(dir.z)), dir.y.mul(dir.z).negate()).div(cosLat).toVar();
    return { dir, P: dir.mul(R).toVar(), cosLat, E, N, uv: vec2(fract(atan(dir.z, dir.x.negate().add(1e-12)).div(TAU)), atan(dir.y, length(dir.xz)).div(Math.PI).add(0.5)).toVar() };
  }

  /** Pomiar: vec3(wysokość [m], przyrost na wschód, na północ [m/m]). Z bliska krzywa sklejana, z daleka mipmapy. */
  function pomiar(m, piksel) {
    const wynik = vec3(0).toVar(), naE = m.cosLat.mul(TAU * R / W), naN = Math.PI * R / H, daleko = smoothstep(naN * 0.7, naN * 1.5, piksel).toVar();
    If(daleko.lessThan(1), () => {
      const q = m.uv.mul(vec2(W, H)).sub(0.5).toVar(), c = floor(q).toVar(), f = q.sub(c).toVar(), s = f.oneMinus().toVar();
      const w0 = s.mul(s).mul(s).div(6).toVar(), w3 = f.mul(f).mul(f).div(6).toVar(), w1 = f.mul(f).mul(f.sub(2)).mul(0.5).add(2 / 3).toVar(), w2 = w0.oneMinus().sub(w1).sub(w3).toVar();
      const d0 = s.mul(s).mul(-0.5).toVar(), d3 = f.mul(f).mul(0.5).toVar(), d1 = f.mul(f.mul(1.5).sub(2)).toVar(), d2 = d0.add(d1).add(d3).negate().toVar();
      const wagi = [w0, w1, w2, w3], poch = [d0, d1, d2, d3], suma = vec3(0).toVar();
      for (let j = 0; j < 4; j++) {
        const rz = vec2(0).toVar();
        for (let i = 0; i < 4; i++) { const z = D.wezel(c.x.add(i - 1), c.y.add(j - 1)); rz.addAssign(vec2(wagi[i].x.mul(z), poch[i].x.mul(z))); }
        suma.addAssign(vec3(rz.x.mul(wagi[j].y), rz.y.mul(wagi[j].y), rz.x.mul(poch[j].y)));
      }
      wynik.assign(vec3(suma.x.add(BIAS), suma.y.div(naE), suma.z.div(naN)));
    });
    If(daleko.greaterThan(0), () => {
      const lod = max(log2(piksel.div(naN)), 0).toVar(), krok = max(piksel, naN).toVar(), du = krok.div(m.cosLat.mul(TAU * R)), dv = krok.div(Math.PI * R);
      const z = (x, y) => D.poziom(vec2(fract(m.uv.x.add(du.mul(x))), clamp(m.uv.y.add(dv.mul(y)), 0, 1)), lod);
      const z0 = z(0, 0);
      wynik.assign(mix(wynik, vec3(z0.add(BIAS), z(1, 0).sub(z0).div(krok), z(0, 1).sub(z0).div(krok)), daleko));
    });
    return wynik;
  }

  /**
   * Te same działania dla kilku skal: `f(…wartości wiersza, numer)`. Na karcie jedna pętla po tabeli, bo każda skala to osobna kopia szumu w shaderze.
   * Wiersz ma do czterech liczb, a numer osi (`i`) stoi zawsze na drugim miejscu.
   */
  function seria(wiersze, f) {
    if (D.bezSerii) { wiersze.forEach((w, nr) => f(...[...w, 0, 0].slice(0, 4), float(nr))); return; }
    const tab = T.array(wiersze.map(w => vec4(...[...w, 0, 0].slice(0, 4))));
    T.Loop(wiersze.length, ({ i }) => { const w = tab.element(i).toVar(); f(w.x, T.int(w.y).toVar(), w.z, w.w, float(i).toVar()); });
  }
  /** Jedynka na pozycji `nr` w vec4. */
  const naPozycji = nr => max(abs(vec4(0, 1, 2, 3).sub(nr)).oneMinus(), 0);

  /** `f(i, j)` dla dziewięciu komórek wokół punktu. Pętla na karcie, nie dziewięć kopii kodu: shader kompiluje się wtedy krócej. */
  function sasiedzi(f) {
    if (D.bezPetli) { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) f(float(i), float(j)); return; }
    T.Loop(9, ({ i }) => { const nr = float(i).toVar(), j = floor(nr.div(3).add(0.01)).toVar(); f(nr.sub(j.mul(3)).sub(1).toVar(), j.sub(1).toVar()); });
  }

  // Cztery naroża czworościanu wokół punktu `q`: te same co w `stok` / `rzezbaStoku`. `f(r, los)` — wektor od naroża (w połówkach `q`) i losowe 0…1.
  function naroza(q, f) {
    const s = q.mul(0.5).add(dot(q, vec3(1 / 6))).toVar(), c = floor(s).toVar(), u = s.sub(c).toVar(), r = u.sub(dot(u, vec3(1 / 6))).toVar();
    // `step` zamiast `select`: three robi z `select` gałąź if, a takich miejsc jest w shaderze gruntu ponad sto.
    const g = vec3(step(u.yz, u.xy), step(u.z, u.x).oneMinus()).toVar();
    const h = vec3(1).sub(g.zxy).toVar(), i = min(g, h).toVar(), j = max(g, h).toVar();
    f(r, D.losowe(c)); f(r.sub(i).add(1 / 6).toVar(), D.losowe(c.add(i))); f(r.sub(j).add(1 / 3).toVar(), D.losowe(c.add(j))); f(r.sub(0.5).toVar(), D.losowe(c.add(1)));
  }
  /** Szum gradientowy silnika: vec4(gradient po `q`, wartość ok. ±0,6). */
  function stok(q) {
    const suma = vec4(0).toVar();
    naroza(q, (r, los) => {
      const kier = los.xyz.mul(2).sub(1).toVar(), d = dot(kier, r).toVar(), t = max(float(0.5).sub(dot(r, r)), 0).toVar();
      suma.addAssign(vec4(kier.mul(t).sub(r.mul(d.mul(8))).mul(0.5), d.mul(t)).mul(t.mul(t).mul(t)));
    });
    return suma.mul(WZMOCNIENIE).toVar();
  }
  /** Szum o skali `l` [m] w punkcie `P` [m] w osiach numer `i`: vec4(gradient [1/m], wartość). */
  const szum = (P, l, i = 0) => { const n = stok(odbij(P, i).div(l)); return vec4(odbij(n.xyz, i).div(l), n.w).toVar(); };

  /**
   * Żleby: prążki biegnące w dół stoku. Każde naroże siatki `l` [m] ma własną fazę, więc prążki łączą się i rozwidlają jak spływ, a kierunek
   * biorą z nachylenia `g` (wschód, północ). Zwraca vec3(profil −1…1, jego przyrost na metr w poprzek stoku na wschód i na północ).
   */
  function zleby(m, l, i, g) {
    const stromo = max(length(g), 1e-6).toVar(), bok = vec2(g.y.negate(), g.x).div(stromo).toVar(), bok3 = odbij(m.E.mul(bok.x).add(m.N.mul(bok.y)), i).toVar();
    const suma = vec3(0).toVar(), k = TAU * 1.15;
    naroza(odbij(m.P, i).div(l), (r, los) => {
      const t = max(float(0.5).sub(dot(r, r)), 0).toVar(), w = t.mul(t).mul(t).toVar(), faza = dot(r, bok3).mul(2 * k).add(los.x.mul(TAU)).toVar();
      suma.addAssign(vec3(cos(faza).mul(w), sin(faza).mul(w), w));
    });
    const c = suma.x.div(max(suma.z, 1e-7)).toVar(), s = suma.y.div(max(suma.z, 1e-7)).negate().mul(float(k).div(l)).toVar();
    return vec3(c, s.mul(bok.x), s.mul(bok.y)).toVar();
  }

  /** Granie: szum zawinięty w miejscu zera daje sieć ostrych grzbietów. vec4(gradient [1/m], wartość −1…1), średnia ok. 0. */
  function granie(P, l, i) {
    const n = szum(P, l, i), v = n.w.mul(3.1).toVar(), znak = T.step(0, v).mul(2).sub(1), g = max(abs(v).oneMinus(), 0).toVar();
    return vec4(n.xyz.mul(znak.mul(-6.2)).mul(T.step(0.0001, g)).mul(g.mul(0.6).add(0.4)), g.mul(g.mul(0.6).add(0.4)).mul(2).sub(0.75)).toVar();
  }

  return { miejsce, pomiar, stok, szum, granie, zleby, naroza, seria, naPozycji, sasiedzi, wchodzi, odbij, SKALE };
}
