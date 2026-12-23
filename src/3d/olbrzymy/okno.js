// OKNO POKRYWY: barwa, wysokość i cień najwyższych chmur w dwóch kwadratach pod kamerą (bliski ±BLISKO km, daleki po horyzont).
// Barwa pochodzi z tego samego przepływu, który maluje kulę planety, z tymi samymi uniformami zegara, więc plamy i pasy są
// w tym samym miejscu i płyną tak samo. Wypiek zależy od przepływu planety, dlatego jest osobny na planetę (mały); marsz
// chmur, który z okna czyta, jest jeden.
//
//   `barwa` rgb barwa z mapy, a wysokość wierzchu [km]
//   `cechy` r pokrycie, g wzburzenie, b krycie wysokich chmur, a udział wiru
//   `cien`  r wysokość, poniżej której Słońce jest zasłonięte [km], gb pochylenie wierzchu (na wschód i północ okna), a dostęp nieba
//
// Okno leży na płaszczyźnie stycznej (rzut środkowy) w osiach generatora map. Zmienia się dopiero, gdy kamera odjedzie albo
// minie chwila: treść jest funkcją miejsca na planecie, więc przesunięcie siatki nie rusza obrazu.
import { Vector3, Vector4 } from 'three/webgpu';
import {
  Fn, If, Loop, abs, asin, atan, clamp, cos, cross, dot, exp, float, floor, fract, int, length, log2, max, min, mix, normalize, smoothstep, sqrt, texture, texture3D,
  textureStore, uint, uniform, uvec2, vec2, vec3, vec4
} from 'three/tsl';
import { fxNoise } from '../fx/noise.js';
import { GAS_VORTEX_VEC4 } from '../gasGiantAtmosphere.js';
import { porwane, wloknaLodowe } from '../wloknaLodowe.tsl.js';
import { hakCieniaPierscieni } from '../pierscienie/dysk.tsl.js';
import { UnsignedByteType, kafel8, kafli8, odw, pole2D, zm } from './pomoc.tsl.js';

export const BOK_OKNA = 1024;
/** Pół boku bliskiego okna [km]. */
export const BLISKO = 300;
const KROKI_CIENIA = 26;

/** `P` węzły profilu, `szum` tekstura 3D kłębów, `R` węzeł z promieniem planety [km]. */
export function oknoPokrywy(P, szum, R) {
  const barwa = pole2D('barwa i wysokość', 2 * BOK_OKNA, BOK_OKNA), cien = pole2D('cień pokrywy', 2 * BOK_OKNA, BOK_OKNA);
  const cechy = pole2D('cechy pokrywy', 2 * BOK_OKNA, BOK_OKNA, UnsignedByteType);
  // Osie okna (wschód, północ, pion) i tangens połowy kąta w `w` pionu. Numer okna 0 bliskie, 1 dalekie.
  const osie = [0, 1].map(() => ({ E: uniform(new Vector3(1, 0, 0)), N: uniform(new Vector3(0, 1, 0)), Z: uniform(new Vector4(0, 0, 1, 1)) }));
  const nr = uniform(0), slonce = uniform(new Vector3(1, 0, 0)), warp = uniform(1);
  const rob = { E: uniform(new Vector3()), N: uniform(new Vector3()), Z: uniform(new Vector4()) };

  /** Położenie w oknie `i`: −1…1 na bokach. `Q` [km] od środka planety w osiach generatora. */
  const wOknie = (Q, i) => zm('vec2', vec2(dot(Q, osie[i].E), dot(Q, osie[i].N)).div(max(dot(Q, osie[i].Z.xyz), 0.001).mul(osie[i].Z.w)));
  const adres = (g, i) => vec2(clamp(g.x.mul(0.5).add(0.5), 0.5 / BOK_OKNA, 1 - 0.5 / BOK_OKNA).add(i).mul(0.5), clamp(g.y.mul(0.5).add(0.5), 0.5 / BOK_OKNA, 1 - 0.5 / BOK_OKNA));
  /** Waga bliskiego okna w punkcie, 0 na jego brzegu. */
  const wagaBlisko = g => zm('float', odw(smoothstep(0.78, 0.96, max(abs(g.x), abs(g.y)))));
  /** Odczyt wybranych tekstur w punkcie Q: funkcja (t) → vec4 zmieszana z obu okien. */
  function odczyt(Q) {
    const g0 = wOknie(Q, 0), g1 = wOknie(Q, 1), w = wagaBlisko(g0), a0 = zm('vec2', adres(g0, 0)), a1 = zm('vec2', adres(g1, 1));
    return t => {
      const c = vec4(0).toVar();
      If(w.greaterThan(0), () => { c.assign(texture(t, a0).level(0)); });
      If(w.lessThan(1), () => { c.assign(mix(texture(t, a1).level(0), c, w)); });
      return c;
    };
  }

  const kierunek = id => {
    const g = zm('vec2', vec2(id).add(0.5).div(BOK_OKNA).mul(2).sub(1).mul(rob.Z.w));
    return zm('vec3', normalize(rob.E.mul(g.x).add(rob.N.mul(g.y)).add(rob.Z.xyz)));
  };
  const zapis = id => uvec2(id.x.add(uint(nr).mul(uint(BOK_OKNA))), id.y);

  /** Wypiek barwy i wysokości dla jednej planety. `mapa` — tekstura dnia kuli, `uniformy` — uniformy jej materiału. */
  function wypiekPlanety({ przeplyw, mapa, uniformy, nazwa }) {
    const dzien = texture(mapa, vec2(0)), model = przeplyw?.model;
    const [W, H] = model?.texSize ?? [mapa.image?.width || 2048, mapa.image?.height || 1024], teksel = vec2(1 / W, 1 / H);
    // Mapa ma ok. 20 km na teksel, a okno 0,6 km. Splot sześcienny (cztery odczyty dwuliniowe) usuwa romby między tekselami.
    const szescienny = uv => {
      const p = zm('vec2', uv.div(teksel).sub(0.5)), i = zm('vec2', floor(p)), f = zm('vec2', fract(p)), o = zm('vec2', odw(f));
      const w0 = zm('vec2', o.mul(o).mul(o).div(6)), w3 = zm('vec2', f.mul(f).mul(f).div(6));
      const w1 = zm('vec2', float(2 / 3).sub(f.mul(f).mul(0.5).mul(float(2).sub(f)))), w2 = zm('vec2', odw(w0).sub(w1).sub(w3));
      const s0 = zm('vec2', w0.add(w1)), s1 = zm('vec2', w2.add(w3));
      const a = zm('vec2', i.sub(0.5).add(w1.div(s0)).mul(teksel)), b = zm('vec2', i.add(1.5).add(w3.div(s1)).mul(teksel));
      const c = (x, y) => dzien.sample(vec2(x, y)).level(0);
      return c(a.x, a.y).mul(s0.x.mul(s0.y)).add(c(b.x, a.y).mul(s1.x.mul(s0.y))).add(c(a.x, b.y).mul(s0.x.mul(s1.y))).add(c(b.x, b.y).mul(s1.x.mul(s1.y)));
    };
    const zMapy = { sample: uv => ({ grad: () => szescienny(uv), level: l => dzien.sample(uv).level(l) }) };
    const U = {};
    for (const klucz of Object.keys(model?.uniformKeys ?? {})) U[klucz] = uniform(uniformy[klucz].value);
    const wir = fxNoise.curl3D();
    const naUv = d => zm('vec2', vec2(fract(atan(d.z, d.x.negate()).div(2 * Math.PI)), asin(clamp(d.y, -1, 1)).div(Math.PI).add(0.5)));
    // Krycie wysokich chmur w punkcie mapy. Jadą ze swoim pasem jak na kuli (`lodowyOlbrzym.tsl.js`), na granicy pasów mieszają się oba.
    const mapaChmur = przeplyw?.chmury ? texture(uniformy.specularTexture.value, vec2(0)) : null;
    const wysokie = uv => {
      const PASY = model.bandArray(), pol = model.bands.blendDeg / 180, naj = float(8).toVar(), j = int(0).toVar();
      Loop(model.bandCap - 1, ({ i }) => { const d = zm('float', abs(uv.y.sub(PASY.element(i).x))); If(d.lessThan(naj), () => { naj.assign(d); j.assign(i); }); });
      const lo = zm('vec4', PASY.element(j)), hi = zm('vec4', PASY.element(j.add(1)));
      const k = seg => mapaChmur.sample(vec2(fract(uv.x.sub(seg.y.mul(U[model.keys.clock].w))), clamp(uv.y, 0.0005, 0.9995))).level(0).r;
      return zm('float', mix(k(lo), k(hi), smoothstep(lo.x.sub(pol), lo.x.add(pol), uv.y)));
    };
    const cienDysku = uniformy.uPierscien && uniformy.pierscienTexture?.value ? hakCieniaPierscieni(texture(uniformy.pierscienTexture.value, vec2(0.5))) : null;

    return Fn(() => {
      const id = kafel8(BOK_OKNA), dir = kierunek(id), lat = zm('float', asin(clamp(dir.y, -1, 1))), cosLat = zm('float', max(cos(lat), 0.06));
      const v0 = zm('float', lat.div(Math.PI).add(0.5));
      const u0 = zm('float', fract(atan(dir.z, dir.x.negate()).div(2 * Math.PI)));
      const km = zm('vec3', dir.mul(R));
      // Wzburzenie ze ścinania wiatru: brzegi pasów się kłębią, środki płyną gładko.
      const wiatr = model ? zm('vec3', texture(model.windTexture(), vec2(v0, 0.5)).level(0).xyz) : vec3(0, 0.4, 1);
      // Udział wiru i jego wypukłość.
      const wypuklosc = float(0).toVar(), wWirze = float(0).toVar(), wOtwartym = float(0).toVar();
      if (model) {
        const WIRY = model.vortexArray(), PASY = model.bandArray(), C = U[model.keys.clock];
        Loop(model.vortexCap, ({ i }) => {
          const A = zm('vec4', WIRY.element(i.mul(GAS_VORTEX_VEC4)));
          If(A.z.greaterThan(0), () => {
            const jazda = PASY.element(int(WIRY.element(i.mul(GAS_VORTEX_VEC4).add(1)).w)).y.mul(C.w);
            const x = fract(u0.sub(jazda).sub(A.x).add(0.5)).sub(0.5).div(max(A.z, 1e-6)), y = v0.sub(A.y).div(max(A.w, 1e-6));
            const ro = zm('float', sqrt(x.mul(x).add(y.mul(y))));
            If(ro.lessThan(1.9), () => {
              // Większy wir jest wyższy: pełna wysokość od ok. 5° szerokości.
              const duzy = smoothstep(0.004, 0.026, A.w), q = zm('float', ro.sub(1.12).div(0.24));
              const kopula = P.kopula.mul(odw(smoothstep(0.25, 1.05, ro))), rowek = P.kolnierz.mul(exp(q.mul(q).negate()));
              wypuklosc.addAssign(kopula.add(rowek).mul(mix(0.45, 1, duzy)));
              wWirze.assign(max(wWirze, odw(smoothstep(1, 1.5, ro))));
              wOtwartym.assign(max(wOtwartym, odw(smoothstep(0.95, 1.3, ro)).mul(duzy)));
            });
          });
        });
      }
      const burzliwe = zm('float', clamp(wiatr.y.mul(1.25).add(0.12), 0, 1).mul(mix(1, 0.6, wWirze)));
      // Mapa ma tylko grube plamy. Pole wirowe w kilku skalach rozciąga ich brzegi we włókna, drobniejsze niesione przez większe.
      const q1 = zm('vec2', texture3D(wir, km.div(1650)).level(0).xy), sila = zm('float', warp.mul(mix(0.35, 1, burzliwe)).mul(mix(1, 0.45, wWirze)));
      const p1 = zm('vec3', km.add(vec3(q1.x, q1.y, q1.x.sub(q1.y)).mul(P.warp.x)));
      const q2 = zm('vec2', texture3D(wir, p1.div(520).add(0.37)).level(0).xy);
      const p2 = zm('vec3', p1.add(vec3(q2.y, q2.x, q2.y.negate()).mul(P.warp.y)));
      const q3 = zm('vec2', texture3D(wir, p2.div(170).add(0.71)).level(0).xy);
      const przesuniecie = zm('vec2', q1.mul(P.warp.x).add(q2.mul(P.warp.y)).add(q3.mul(P.warp.y.mul(0.42))).mul(sila));
      const uv = zm('vec2', vec2(fract(u0.add(przesuniecie.x.div(cosLat.mul(R).mul(2 * Math.PI)))), clamp(v0.add(przesuniecie.y.div(R.mul(Math.PI))), 0.0005, 0.9995)));
      const c = zm('vec3', przeplyw ? przeplyw.barwa({ dayTex: zMapy, uv, st0: vec2(teksel.x.mul(0.5), 0), st1: vec2(0, teksel.y.mul(0.5)), U }) : szescienny(uv).rgb);
      const jasnosc = zm('float', dot(c, vec3(0.2126, 0.7152, 0.0722)));
      const poziom = zm('float', smoothstep(P.jasnosc.x, P.jasnosc.y, jasnosc));
      const gladki = mix(P.wierzch.x, P.wierzch.y, poziom).add(wypuklosc).add(q3.x.mul(burzliwe).mul(0.7));
      const wierzch = przeplyw?.rzezba ? gladki.add(przeplyw.rzezba({ lat, u: u0 })) : gladki;
      const lagodny = texture3D(szum, km.div(900)).level(0).a, drobny = texture3D(szum, p2.div(260)).level(0).a;
      const prog = zm('float', jasnosc.add(lagodny.mul(0.65).add(drobny.mul(0.35)).sub(0.5).mul(P.krycie.z).mul(2)));
      // Te same włókna co na kuli, z mipmapą o poziom ostrzejszą, niż wynika z teksela okna.
      let wl = null, pas = null;
      const uvW = vec2(u0, v0), klebyPietra = float(0).toVar();
      if (przeplyw?.wlokna) {
        const kat = zm('float', rob.Z.w.mul(2 / BOK_OKNA)), du = zm('float', kat.div(cosLat).div(2 * Math.PI)), dv = zm('float', kat.div(Math.PI)), kleby = fxNoise.cloud2D();
        wl = wloknaLodowe({ uv: uvW, PASY: model.bandArray(), C: U[model.keys.clock], F: U[model.keys.flow], ilePasow: model.bandCap, polV: model.bands.blendDeg / 180,
          wiatr: v => texture(model.windTexture(), vec2(v, 0.5)).level(0).x,
          probka: (q, os) => texture(kleby, q).level(log2(max(max(length(os(du, float(0))), length(os(float(0), dv))).mul(kleby.image.width / 2), 1))) });
        pas = wl.granica(v0);
        klebyPietra.assign(wl.pietro(uvW, pas));
      }
      // Otwarty wir (ciemna plama): pokrywa rozstępuje się tam, gdzie mapa jest w nim ciemna, więc brzeg dziury jest nieregularny jak na mapie.
      const ciemno = odw(smoothstep(P.progWiru.mul(0.72), P.progWiru.mul(1.22), jasnosc.mul(klebyPietra.mul(0.5).add(1)).add(drobny.sub(0.5).mul(P.progWiru).mul(0.35))));
      const pokrycie = max(smoothstep(P.krycie.x, P.krycie.y, prog), wWirze).mul(odw(wOtwartym.mul(ciemno).mul(P.otwarcieWiru)));
      // Cienie z daleka: pierścieni i wysokich chmur. Wchodzą w barwę po policzeniu wysokości, bo ta wynika z jasności mapy.
      c.mulAssign(klebyPietra.mul(przeplyw?.wlokna ?? 0).add(1));
      const krycieWys = float(0).toVar(), wys = zm('float', dot(dir, slonce));
      if (cienDysku) c.mulAssign(mix(0.06, 1, cienDysku({ U: { uPierscien: uniform(uniformy.uPierscien.value) }, local: dir, sunLocal: slonce, dayTex: vec4(0) }).sunVis));
      if (mapaChmur) {
        krycieWys.assign(wysokie(vec2(u0, v0)));
        if (wl) krycieWys.assign(porwane(krycieWys, wl.nici(uvW, pas)));
        const cS = wysokie(naUv(normalize(dir.add(slonce.mul(P.wierzch4.div(R).div(max(wys, 0.22)))))));
        c.mulAssign(mix(vec3(1), vec3(0.34, 0.42, 0.58), smoothstep(0, 0.62, cS).mul(P.krycie4).mul(0.85).mul(smoothstep(0, 0.12, wys))));
      }
      textureStore(barwa, zapis(id), vec4(c, wierzch));
      textureStore(cechy, zapis(id), vec4(pokrycie, burzliwe, krycieWys, wWirze));
    })().compute(kafli8(BOK_OKNA, BOK_OKNA), [64]).setName('olbrzymBarwa_' + nazwa);
  }

  // Wspólny dla planet: czyta samą wysokość.
  const swiatlo = Fn(() => {
    const id = kafel8(BOK_OKNA), dir = kierunek(id), km = zm('vec3', dir.mul(R));
    const wierzch = Q => odczyt(Q)(barwa).a;
    const T0 = wierzch(km), dal = zm('float', rob.Z.w.mul(R).mul(2 / BOK_OKNA));   // km na teksel
    const wschod = zm('vec3', normalize(rob.E.sub(dir.mul(dot(rob.E, dir))))), polnoc = zm('vec3', cross(dir, wschod));
    const d = zm('float', max(dal, 1.2));
    const nx = wierzch(km.add(wschod.mul(d))).sub(wierzch(km.sub(wschod.mul(d)))).div(d.mul(2)).toVar();
    const ny = wierzch(km.add(polnoc.mul(d))).sub(wierzch(km.sub(polnoc.mul(d)))).div(d.mul(2)).toVar();
    // Wysokość cienia: promień ku Słońcu nad kulistą planetą kontra wierzch chmur, które mija.
    const wys = zm('float', dot(dir, slonce)), granica = float(-400).toVar(), s = zm('float', dal.mul(1.5).add(1));
    Loop(KROKI_CIENIA, () => {
      const Q = zm('vec3', km.add(slonce.mul(s)));
      const wznios = s.mul(wys).mul(R).mul(2).add(s.mul(s)).div(sqrt(max(dot(Q, Q), 1)).add(R));
      If(wznios.lessThan(70), () => { granica.assign(max(granica, wierzch(Q).sub(wznios))); });
      s.mulAssign(1.27);
    });
    // Dostęp nieba: o ile okolica wystaje nad punkt.
    const okolica = float(0).toVar();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + 0.3, r = i % 2 ? 46 : 19;
      okolica.addAssign(max(0, wierzch(km.add(wschod.mul(Math.cos(a) * r)).add(polnoc.mul(Math.sin(a) * r))).sub(T0)).div(r));
    }
    textureStore(cien, zapis(id), vec4(granica, nx, ny, exp(okolica.mul(-0.42))));
  })().compute(kafli8(BOK_OKNA, BOK_OKNA), [64]).setName('olbrzymCien');

  return { barwa, cechy, cien, osie, nr, rob, slonce, warp, odczyt, wypiekPlanety, swiatlo, tekstury: [barwa, cechy, cien] };
}

/**
 * Kiedy i gdzie wypiekać: okna idą na przemian, po jednym na klatkę. `lon`, `lat`, `h` [km] kamery, `teraz` [s].
 */
export function rytmOkien(R) {
  const stan = [0, 1].map(() => ({ Z: new Vector3(0, 0, 0), E: new Vector3(), N: new Vector3(), G: 0, czas: -Infinity }));
  const Z = new Vector3();
  /** Tangens połowy okna: horyzont wierzchu chmur z wysokości `h` z zapasem na szczyty za nim. */
  const zasieg = h => Math.min(1.6, 1.12 * Math.tan(Math.acos(R / (R + Math.max(1, h + 45))) + Math.acos(R / (R + 45))));
  return {
    stan, zasieg, wyczysc() { for (const s of stan) s.czas = -Infinity; },
    /** Numer okna do wypieku w tej klatce albo −1. */
    wybierz(lon, lat, h, teraz) {
      Z.set(-Math.cos(lon) * Math.cos(lat), Math.sin(lat), Math.sin(lon) * Math.cos(lat));
      const G = [BLISKO / R, zasieg(h)], pilne = [0, 1].map(i => {
        const s = stan[i], ruch = s.Z.distanceTo(Z) / G[i], skala = Math.abs(Math.log(G[i] / (s.G || 1e-9)));
        // Bliskie okno jest potrzebne tylko nisko, wyżej jeden piksel ma więcej niż teksel dalekiego.
        if (i === 0 && h > 900) { s.czas = -Infinity; return 0; }
        return Math.max(ruch / 0.03, skala / 0.05, (teraz - s.czas) / (i ? 0.5 : 0.14));
      });
      // Cień bliskiego okna czyta też dalekie, więc po wczytaniu dalekie idzie pierwsze.
      const i = pilne[0] > pilne[1] ? 0 : 1;
      if (!(pilne[i] >= 1)) return -1;
      const s = stan[i];
      s.Z.copy(Z); s.G = G[i]; s.czas = teraz;
      if (i) stan[0].czas = -Infinity;                   // cień bliskiego okna powstał z poprzedniego dalekiego
      s.E.set(Math.sin(lon), 0, Math.cos(lon));
      s.N.crossVectors(Z, s.E);
      return i;
    }
  };
}
