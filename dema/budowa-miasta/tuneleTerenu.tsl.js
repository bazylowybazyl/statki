// TUNELE W GRUNCIE PLANETY — otwór w gruncie nad wykopem i portalem, rośliny usunięte z otworu oraz wnętrze tunelu.
// Kształty liczy `src/game/cityBuilder/tunelePlanety.js`; mury i portale idą zwykłym materiałem gruntu miasta.
//
// OTWÓR jest odrzuceniem pikseli gruntu (`Discard`), nie łatą: rzadka kratka `KratkaOtworow` daje odległość od wykopu co 2 m,
// więc krawędź jest prosta. Grunt zajmuje wszystkie 16 próbników, dlatego obie tekstury czyta `textureLoad`.
// WNĘTRZE ma własne światło. Pod ziemię nie sięga ani Słońce, ani niebo, a mapa cienia miasta nie zna gór planety.
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, attribute, cameraWorldMatrix, clamp, exp, float, floor, fract, fwidth, int, ivec2, max, min, mix, mod, positionView, smoothstep, step, textureLoad, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { KratkaOtworow, TUNEL, WNETRZE, obrazTunelu, otworyTunelu, podpisGruntu, przekrojTunelu } from '../../src/game/cityBuilder/tunelePlanety.js';

const odw = x => float(1).sub(x);
/** Rośliny kończą się tyle przed murem [m], żeby korony nie zakrywały wjazdu. */
const ROSLINY = 6.5;

/** `doMiasta` — uniform Matrix4 ze sceny do metrów miasta. */
export function utworzTuneleTerenu(doMiasta) {
  const kratka = new KratkaOtworow(), { n, bok, krok, rzad, kafel, x0, szer, daleko } = kratka;
  const zasob = (dane, w, format, typ, nazwa) => {
    const t = new THREE.DataTexture(dane, w, w, format, typ);
    t.name = nazwa; t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
    return t;
  };
  // R — odległość od otworu, G — od tunelu pod ziemią.
  const polowki = new Uint16Array(2 * szer * szer).fill(THREE.DataUtils.toHalfFloat(daleko));
  const indeks = zasob(kratka.indeks, n, THREE.RedFormat, THREE.UnsignedByteType, 'Tunele — oczka otworów');
  const atlas = zasob(polowki, szer, THREE.RGFormat, THREE.HalfFloatType, 'Tunele — odległość od otworu');
  const U = { sa: uniform(0), noc: uniform(0) };

  /** Odległości [m] od otworu i od tunelu w punkcie miasta, ujemne w środku. Lustro `KratkaOtworow.w`. */
  const odleglosc = xy => {
    const d = vec2(daleko).toVar(), u = xy.sub(x0).div(bok).toVar(), o = floor(u).toVar();
    If(U.sa.greaterThan(0).and(min(u.x, u.y).greaterThanEqual(0)).and(max(u.x, u.y).lessThan(n)), () => {
      const nr = int(textureLoad(indeks, ivec2(o)).setSampler(false).x.mul(255).add(0.5)).toVar();
      If(nr.greaterThan(0), () => {
        const k = float(nr.sub(1)).toVar(), rog = vec2(mod(k, rzad), floor(k.div(rzad))).mul(kafel).toVar();
        const a = u.sub(o).mul(bok / krok).add(0.5).toVar(), p = floor(a).toVar(), f = a.sub(p).toVar();
        const w = (c, e) => textureLoad(atlas, ivec2(rog.add(p).add(vec2(c, e)).add(0.5))).setSampler(false).xy;
        d.assign(mix(mix(w(0, 0), w(1, 0), f.x), mix(w(0, 1), w(1, 1), f.x), f.y));
      });
    });
    return d;
  };
  const wMiescie = lok => doMiasta.mul(vec4(lok, 1)).xy;

  /** Dokłada otwory do haków lądowania, po hakach miasta (`terenMiasta.tsl.js`). */
  function haki(ladowisko) {
    const { gleba, rosliny, kamienie } = ladowisko;
    // Lądowanie chowa drzewa spalonego kręgu płytko pod ziemię. Nad tunelem wychodziłyby z jego stropu, więc idą głębiej.
    const schowaj = (lok, zapas, dawneZ) => If(U.sa.greaterThan(0), () => {
      const d = odleglosc(wMiescie(lok)).toVar();
      lok.z.subAssign(max(step(d.x, float(zapas)), step(d.y, float(zapas)).mul(step(1.5, dawneZ.sub(lok.z)))).mul(150));
    });
    return Object.assign(ladowisko, {
      gleba: o => { Discard(odleglosc(wMiescie(o.lok)).x.lessThan(0)); return gleba(o); },
      rosliny: (lok, zapas = 0) => { const z = lok.z.toVar(); rosliny(lok, zapas); schowaj(lok, zapas + ROSLINY, z); },
      kamienie: lok => { const z = lok.z.toVar(); kamienie(lok); schowaj(lok, 1.5, z); }
    });
  }

  const grupa = new THREE.Group();
  grupa.name = 'tunele — wnętrza';
  /** Materiał wnętrza. `mgla(kolor)` — powietrze planety na drodze do oka. */
  function materialWnetrza(mgla = k => k) {
    const m = new THREE.MeshBasicNodeMaterial({ toneMapped: false });
    m.name = 'wnętrze tunelu';
    m.fog = false;
    m.outputNode = mgla(Fn(() => {
      const q = attribute('tun', 'vec4').toVar(), wym = attribute('szer', 'vec4').toVar(), pol = wym.x, we = wym.y;
      const s = q.x, t = q.y, dt = max(fwidth(t), 0.001).toVar(), jest = r => step(abs(q.z.sub(r)), 0.5);
      const linia = (gdzie, polowa) => odw(smoothstep(float(polowa).sub(dt.mul(0.5)), float(polowa).add(dt.mul(0.5)), abs(t.sub(gdzie)))).mul(min(1, float(polowa * 2).div(dt)));
      // Lampy co 9 m, z daleka równe światło bez migotania.
      const wzdluz = abs(fract(s.div(9)).sub(0.5)).mul(9).toVar(), daleko9 = smoothstep(1.2, 5, fwidth(s));
      const plama = mix(exp(wzdluz.mul(wzdluz).mul(-0.11)), 0.46, daleko9).toVar();
      const lampy = vec3(1, 0.86, 0.66).mul(plama.mul(0.5).add(0.5));
      const dzien = vec3(0.62, 0.72, 0.86).mul(exp(q.w.mul(-0.16))).mul(odw(U.noc)).mul(0.85);
      const swiatlo = lampy.add(dzien).toVar(), kolor = vec3(0).toVar(), emisja = vec3(0).toVar();

      const chodnik = smoothstep(we, we.add(0.1), abs(t));
      const os = linia(0.12, 0.06).add(linia(-0.12, 0.06)).mul(step(wym.z, 1)), srodek = step(1, wym.z).mul(odw(smoothstep(wym.z.sub(0.55), wym.z.sub(0.45), abs(t))));
      // Kreski między pasami jak na drodze przed wlotem: 4 m linii, 5 m przerwy.
      const nrPasa = floor(abs(t).sub(wym.z).div(wym.w).add(0.5)).toVar(), kreski = linia(nrPasa.mul(wym.w).add(wym.z).mul(step(0, t).mul(2).sub(1)), 0.06)
        .mul(step(0.5, nrPasa)).mul(step(nrPasa.mul(wym.w).add(wym.z), we.sub(1))).mul(mix(step(fract(s.div(9)), 0.45), 0.45, daleko9));
      const jezdnia = mix(mix(vec3(0.052), vec3(0.62), clamp(os.add(kreski), 0, 1)), mix(vec3(0.34, 0.34, 0.33), vec3(0.2, 0.2, 0.205), smoothstep(we.add(0.25), we.add(0.35), abs(t))), chodnik);
      kolor.addAssign(mix(jezdnia, vec3(0.24, 0.24, 0.235), srodek).mul(jest(WNETRZE.jezdnia)));

      // Ściana: ciemny pas przy chodniku, jasne okładziny z fugą co 3 m i listwa prowadząca.
      const fuga = odw(smoothstep(0.02, 0.05, abs(fract(s.div(3)).sub(0.5)).mul(3))).mul(odw(smoothstep(0.05, 0.4, fwidth(s))));
      const okladzina = mix(vec3(0.1, 0.105, 0.115), vec3(0.42, 0.43, 0.43), smoothstep(1.05, 1.1, t)).mul(fuga.mul(-0.4).add(1));
      kolor.addAssign(okladzina.mul(mix(0.55, 1, smoothstep(0, TUNEL.skrajnia, t))).mul(jest(WNETRZE.sciana)));
      emisja.addAssign(vec3(0.3, 0.72, 1).mul(1.1).mul(linia(1.16, 0.045)).mul(jest(WNETRZE.sciana)));

      const strop = jest(WNETRZE.strop), oprawa = linia(pol.mul(0.42), 0.16).add(linia(pol.mul(-0.42), 0.16));
      const swieci = mix(odw(smoothstep(2.1, 2.2, wzdluz)), 0.48, daleko9);
      kolor.addAssign(vec3(0.11, 0.112, 0.118).mul(strop));
      emisja.addAssign(vec3(1, 0.87, 0.68).mul(2.6).mul(oprawa).mul(swieci).mul(strop));
      return vec4(kolor.mul(swiatlo).mul(0.62).add(emisja), 1);
    })());
    return m;
  }

  let material = null;
  const siatki = new Map();
  /**
   * Tunele miasta: `lista` — [{ klucz, p: [[x, y, z]], pol, we }], `teren` — grunt po robotach. Zwraca { dodane: Map(klucz →
   * kawałki murów), usuniete: [klucz] } dla `grunt.ustawStrefe`. Klucz musi zmieniać się z kształtem drogi, zmianę gruntu pilnuje `podpisGruntu`.
   */
  function ustaw(lista, teren) {
    const dodane = new Map(), usuniete = [];
    // Ten sam tunel na zmienionym gruncie (dobudowana droga, budowla obok) powstaje od nowa.
    const podpisy = new Map(lista.map(t => [t.klucz, podpisGruntu(t, teren)]));
    for (const [k, w] of siatki) if (podpisy.get(k) !== w.podpis) { if (w.siatka) { grupa.remove(w.siatka); w.siatka.geometry.dispose(); } siatki.delete(k); usuniete.push(k); }
    for (const t of lista) {
      if (siatki.has(t.klucz)) continue;
      const przekroj = przekrojTunelu(t, teren), { mury, wnetrze: w } = obrazTunelu(przekroj, teren);
      let siatka = null;
      if (w) {
        const g = new THREE.BufferGeometry();
        for (const [nazwa, dane, ile] of [['position', w.pozycje, 3], ['normal', w.normalne, 3], ['tun', w.tun, 4], ['szer', w.szer, 4]]) g.setAttribute(nazwa, new THREE.BufferAttribute(dane, ile));
        g.setIndex(new THREE.BufferAttribute(w.indeksy, 1));
        g.computeBoundingSphere();
        siatka = new THREE.Mesh(g, material);
        siatka.name = 'wnętrze tunelu';
        siatka.matrixAutoUpdate = false;
        grupa.add(siatka);
      }
      siatki.set(t.klucz, { podpis: podpisy.get(t.klucz), siatka, otwory: otworyTunelu(przekroj), pod: otworyTunelu(przekroj, 'tunel') });
      dodane.set(t.klucz, mury);
    }
    if (dodane.size || usuniete.length) {
      const w = [...siatki.values()];
      kratka.ustaw(w.flatMap(q => q.otwory), w.flatMap(q => q.pod));
      for (let i = 0; i < kratka.atlas.length; i++) { polowki[2 * i] = THREE.DataUtils.toHalfFloat(kratka.atlas[i]); polowki[2 * i + 1] = THREE.DataUtils.toHalfFloat(kratka.pod[i]); }
      indeks.needsUpdate = atlas.needsUpdate = true;
      U.sa.value = kratka.ile ? 1 : 0;
    }
    return { dodane, usuniete };
  }
  /** Maska gruntu: prawda poza otworem. To samo co `Discard` w `gleba`, dla materiałów, które nie liczą gleby. */
  const pozaOtworem = Fn(() => odleglosc(wMiescie(cameraWorldMatrix.mul(vec4(positionView, 1)).xyz)).x.greaterThanEqual(0))();
  return { U, grupa, kratka, odleglosc, pozaOtworem, haki, ustaw, przygotuj(mgla) { material ??= materialWnetrza(mgla); return grupa; } };
}
