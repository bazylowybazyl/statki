// Cień miasta: dwie mapy odległości wzdłuż promieni Słońca (bliska i daleka), rysowane w kroku efektów tylko wtedy, gdy zmieni się
// miejsce, zestaw brył albo Słońce. Trzecia mapa ma same maszyny: jest lekka, więc rysuje się co klatkę i ramiona rzucają płynny cień.
// Czytają je grunt, ruiny i maszyny, więc cień wieżowca przechodzi przez ulicę na sąsiednią ścianę.
import { Color, FloatType, NearestFilter, OrthographicCamera, RedFormat, RenderTarget, Scene, Vector4 } from 'three/webgpu';
import { Fn, If, abs, clamp, dot, float, floor, fract, int, ivec2, max, step, textureLoad, uniform, vec2, vec4 } from 'three/tsl';
import { compileAsyncNaCelu } from '../../rozgrzewka.js';
import { renderCzyszczac } from '../../czyszczenieWPassie.js';
import { resizeRenderTarget } from '../../renderTargetResize.js';

export const BOK_CIENIA = 2048, KASKADY = 2, MAPA_MASZYN = 2;
const ZERO = 6000, ZAKRES = 2600;      // wartość 0 w mapie = nic nie zasłania

export function utworzCienMiasta(core) {
  const kaskady = Array.from({ length: KASKADY + 1 }, (_, nr) => {
    // 1 × 1 do pierwszego rysunku (`rysuj`): mapy z głębią to 96 MB karty, a przydają się dopiero nisko nad Ziemią. Bok w shaderze jest stały.
    const cel = new RenderTarget(1, 1, { type: FloatType, format: RedFormat, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false });
    cel.texture.name = 'Ziemia — cień miasta ' + nr;
    // Wiersze: punkt lokalny (E, N, Z pod kamerą) → układ Słońca [m]; pol — połowa boku mapy, 0 = nieczynna.
    return { cel, scena: new Scene(), srodek: [0, 0, 0], os: new Float64Array(9), polowa: 0, brudna: false,
      x: uniform(new Vector4()), y: uniform(new Vector4()), z: uniform(new Vector4()), pol: uniform(0) };
  });
  const kamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1), kolor = new Color();

  /** Położenie wierzchołka w mapie `nr` i wartość do zapisania. */
  const rzut = (nr, lok) => {
    const k = kaskady[nr], p = vec4(lok, 1).toVar(), z = dot(p, k.z).toVar();
    return { clip: vec4(dot(p, k.x).div(k.pol), dot(p, k.y).div(k.pol), clamp(float(0.5).sub(z.div(2 * ZAKRES)), 0.0005, 0.9995), 1), wartosc: z.add(ZERO) };
  };
  const odczyt = (k, xy, z) => {
    const t = xy.div(k.pol).mul(vec2(0.5, -0.5)).add(0.5).mul(BOK_CIENIA).sub(0.5).toVar(), i = floor(t).toVar(), f = fract(t).toVar(), suma = float(0).toVar();
    const wx = [float(1).sub(f.x), float(1), f.x], wy = [float(1).sub(f.y), float(1), f.y];
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      const q = clamp(i.add(vec2(x, y)).add(0.5), vec2(0), vec2(BOK_CIENIA - 1));
      suma.addAssign(step(z, textureLoad(k.cel.texture, ivec2(int(q.x), int(q.y)), int(0)).r).mul(wx[x + 1]).mul(wy[y + 1]));
    }
    return suma.mul(0.25);
  };
  /** Oświetlenie punktu 0…1 (1 = pełne Słońce). `n` — normalna do odsunięcia próbki od własnej ściany. */
  const probkuj = Fn(([lok, n]) => {
    const wynik = float(1).toVar(), juz = float(0).toVar();
    kaskady.forEach((k, nr) => {
      If(k.pol.greaterThan(0).and(nr === MAPA_MASZYN ? wynik.greaterThan(0.01) : juz.lessThan(0.5)), () => {
        const tex = k.pol.mul(2 / BOK_CIENIA), p = vec4(lok.add(n.mul(tex.mul(1.4).add(0.12))), 1).toVar();
        const xy = vec2(dot(p, k.x), dot(p, k.y)).toVar(), z = dot(p, k.z).toVar(), brzeg = max(abs(xy.x), abs(xy.y)).toVar();
        If(brzeg.lessThan(k.pol.mul(0.97)).and(abs(z).lessThan(ZAKRES)), () => {
          const jasno = float(1).sub(odczyt(k, xy, z.add(ZERO).add(tex.mul(nr === 1 ? 1.1 : 0.7).add(0.15))));
          if (nr === MAPA_MASZYN) wynik.mulAssign(jasno); else wynik.assign(jasno);
          juz.assign(1);
        });
      });
    });
    return wynik;
  });

  /** Nowe ustawienie mapy: `srodek` w osiach planety [m, double], `sun` — kierunek do Słońca w tych osiach. Kratka mapy nie pływa. */
  function kadruj(nr, srodek, sun, polowa) {
    const k = kaskady[nr], o = k.os, l = Math.sqrt(sun.x * sun.x + sun.z * sun.z) || 1;
    o[6] = sun.x; o[7] = sun.y; o[8] = sun.z;
    o[0] = sun.z / l; o[1] = 0; o[2] = -sun.x / l;
    o[3] = o[7] * o[2] - o[8] * o[1]; o[4] = o[8] * o[0] - o[6] * o[2]; o[5] = o[6] * o[1] - o[7] * o[0];
    const teksel = 2 * polowa / BOK_CIENIA, rzuc = i => srodek[0] * o[i] + srodek[1] * o[i + 1] + srodek[2] * o[i + 2];
    const a = Math.round(rzuc(0) / teksel) * teksel, b = Math.round(rzuc(3) / teksel) * teksel, c = Math.round(rzuc(6) / 50) * 50;
    for (let i = 0; i < 3; i++) k.srodek[i] = a * o[i] + b * o[3 + i] + c * o[6 + i];
    k.polowa = polowa; k.brudna = true;
  }
  /** Co klatkę: osie E, N, Z i początek układu lokalnego (osie planety) względem zapisanej mapy. */
  function klatka(E, N, Z, px, py, pz) {
    for (const k of kaskady) {
      const o = k.os, x = px - k.srodek[0], y = py - k.srodek[1], z = pz - k.srodek[2];
      [k.x, k.y, k.z].forEach((u, i) => {
        const a = o[i * 3], b = o[i * 3 + 1], c = o[i * 3 + 2];
        u.value.set(E.x * a + E.y * b + E.z * c, N.x * a + N.y * b + N.z * c, Z.x * a + Z.y * b + Z.z * c, x * a + y * b + z * c);
      });
      k.pol.value = k.polowa;
    }
  }
  function rysuj(renderer, k, kompilacja) {
    const poprzedni = renderer.getRenderTarget(), alfa = renderer.getClearAlpha();
    renderer.getClearColor(kolor);
    try {
      renderer.setRenderTarget(k.cel);
      if (kompilacja) return compileAsyncNaCelu(renderer, k.scena, kamera);
      if (k.cel.width !== BOK_CIENIA) resizeRenderTarget(k.cel, BOK_CIENIA, BOK_CIENIA, renderer);
      renderer.setClearColor(0, 0);
      renderCzyszczac(renderer, k.scena, kamera, true, true, false);
    } finally {
      renderer.setRenderTarget(poprzedni);
      renderer.setClearColor(kolor, alfa);
    }
  }
  const krok = {
    name: 'Ziemia — cień miasta',
    warm: () => Promise.all(kaskady.map(k => { core.renderer.initRenderTarget(k.cel); return core.warmup.track(rysuj(core.renderer, k, true)); })),
    // Mapa maszyn i najwyżej jedna mapa miasta na klatkę.
    update({ renderer }) {
      const m = kaskady[MAPA_MASZYN];
      if (m.brudna && m.polowa > 0) { m.brudna = false; rysuj(renderer, m, false); }
      for (const k of kaskady) if (k.brudna && k.polowa > 0) { k.brudna = false; rysuj(renderer, k, false); return true; }
    }
  };
  // Krok rozgrzewa się w chwili dodania, więc `start` dopiero wtedy, gdy obie sceny mają już wszystkie siatki.
  return { kaskady, rzut, probkuj, kadruj, klatka, start: () => core.addFxStep(krok), wylacz() { for (const k of kaskady) { k.polowa = 0; k.pol.value = 0; k.brudna = false; } } };
}
