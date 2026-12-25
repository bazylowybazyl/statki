// Grunt Ziemi w barwach i świetle globu z orbity. Teren liczy to samo co kula (`buildSurfaceGraph` w `planet3d.assets.tsl.js`
// i powłoka `atmosferaPlanet.tsl.js`): barwę z mapy dnia w pikselu, Słońce, mgiełkę i powietrze. Silnik Planety 21 dokłada
// tylko odchylenia o średniej 1, więc przy zejściu przybywa szczegółów, a plamy, barwa i jasność zostają.
//
// Hak `u.zOrbity` sceny planety (`dema/planeta-seamless/planeta.js`): `wierzcholek`, `slonce`, `barwa`, `kolorWody`, `calosc`. Glob dostaje z tego
// samego modułu `szczegolKuli`, żeby drobny rysunek był ten sam po obu stronach przejścia.
// Bez niego kod shadera silnika się nie zmienia.
import { ClampToEdgeWrapping, DataTexture, NearestFilter, RepeatWrapping, RGBAFormat, UnsignedByteType, Vector3 } from 'three/webgpu';
import { If, Loop, abs, atan, clamp, dFdx, dFdy, dot, exp, float, floor, fract, int, ivec2, length, log, log2, max, min, mix, normalize, pow, sin, smoothstep, sqrt, step,
  texture, textureLoad, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { SUNSET, sunTransmittance, sunsetGlow } from '../planet3d.assets.tsl.js';
import { planetLit } from '../planetGen/planetGenShell.tsl.js';
import { zCieniem } from '../planetaReguly/zDaleka.js';
import { szumPlam } from './ksztaltTSL.js';
import { oddajDanePoWyslaniu } from '../tsl/kopiaCpu.js';

const TAU = Math.PI * 2, odw = x => float(1).sub(x);
/** Światło silnika na płaskim gruncie: niebo i Słońce bez `dal` (`krajobraz`). Słońce to samo co na ruinach i roślinach. Niebo mniej
 * błękitne niż na Planecie 21, bo barwę dnia daje mapa: przy niebie Planety 21 cienie były granatowe. */
const NIEBO = [0.15, 0.164, 0.187], SLONCE = [1.17 * 1.38, 0.99 * 1.38, 0.77 * 1.38];
/** Grubość powietrza między kamerą a gruntem [m]: 95% mgiełki globu już z 18 km. */
const POWIETRZE = 6000;
/** Przy tylu metrach na piksel [od, do] reguły w pikselu przechodzą w odczyt z kafli. */
const KAFLE_DO = [14, 20];
/** Wysokości kamery [m]: niżej rzeźba terenu, wyżej rzeźba z mapy normalnych globu. */
export const RZEZBA_Z_MAPY = [12000, 130000];

const MASKI = { plik: 'assets/planety/solar/earth/earth_lot_maski.bin', w: 4096, h: 2048, zasieg: 14000 };
/** Drogi i odkrywki dokładniej niż teksel mapy (`scripts/planety/ziemia-maski.py`). 33,5 MB na karcie. */
export async function wczytajMaski() {
  const plik = await fetch(MASKI.plik);
  if (!plik.ok) throw new Error('Maski gruntu Ziemi · ' + plik.status);
  const dane = new Uint8Array(await new Response(plik.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  return teksturaMasek(dane);
}
/** Czeka, aż obraz mapy będzie w pamięci: wypiek pogody czyta ją raz. */
export async function gotowaMapa(t) {
  for (let i = 0; t && i < 600 && !t.image?.width; i++) await new Promise(ok => setTimeout(ok, 50));
}
export function teksturaMasek(dane, w = MASKI.w, h = MASKI.h) {
  const t = new DataTexture(dane, w, h, RGBAFormat, UnsignedByteType);
  t.name = 'Ziemia — drogi i odkrywki';
  t.wrapS = RepeatWrapping; t.wrapT = ClampToEdgeWrapping;
  t.minFilter = t.magFilter = NearestFilter;               // bez filtra three nie wiąże samplera, miesza shader (`bezSamplera`)
  t.needsUpdate = true;
  return oddajDanePoWyslaniu(t);
}

/** `cialo` — glob gry (`DirectPlanet`), `spieczony(u)` — mnożnik barwy przy krawędzi gryzu. `zestaw` — reguły planety (`zestawPlanety`): barwa,
 * woda, rzeźba i światła nocy idą z nich zamiast z map, reszta wzoru (światło, mgiełka, powietrze) jest ta sama. */
export function utworzGruntZOrbity(cialo, R, spieczony, maski = null, zestaw = null) {
  const c = cialo.uniforms, powloka = cialo._atmGry, mgielka = powloka.mgielka;
  const barwaMgielki = mgielka ? mgielka.baza.clone().multiplyScalar(mgielka.mnoznik) : c.uHazeColor.value;
  const U = { uHazeStrength: float(c.uHazeStrength.value), uHazeBeta: vec3(...c.uHazeBeta.value), uHazeColor: vec3(...barwaMgielki) };
  const jasnosc = c.uBrightness.value * c.uSunIntensity.value;
  const A = powloka.uniforms, ksztalt = uniform(A.uAtShape.value), beta = vec3(...A.uAtBeta.value), mie = A.uAtMie.value, sila = 1.1;
  const dzien = c.dayTexture.value, noc = c.nightTexture.value, normalne = c.normalTexture.value, chmury = cialo.cloudUniforms?.cloudTexture.value;
  const swiatloPowloki = varyingProperty('vec3', 'vPowietrzeOrbity');
  const wymiar = [8192, 4096];
  // SAMPLERY: w grze grunt dzieli 16 sztuk z miastem, wykopami i falami, a three wiąże sampler z każdą teksturą, która ma filtr. Maski mają
  // filtr „najbliższy” i mieszanie tutaj, a noc i pył idą z wierzchołków, których blisko jest po kilka na teksel mapy.
  const bezSamplera = (tekstura, uv) => {
    const { width, height } = tekstura.image, n = vec2(width, height), q = uv.mul(n).sub(0.5).toVar(), a = floor(q).toVar(), f = q.sub(a).toVar();
    const wez = (x, y) => { const p = a.add(vec2(x, y)); return textureLoad(tekstura, ivec2(p.x.sub(floor(p.x.div(width)).mul(width)), clamp(p.y, 0, height - 1))); };
    return mix(mix(wez(0, 0), wez(1, 0), f.x), mix(wez(0, 1), wez(1, 1), f.x), f.y);
  };
  const nocIPyl = varyingProperty('vec4', 'vNocOrbity');
  // Powłoka globu bierze Słońce ze środka planety, a grunt z miejsca pod kamerą. Blisko Słońca to kilkanaście stopni różnicy.
  const slonceKuli = uniform(new Vector3(0, 0, 1)), slonceGruntu = uniform(new Vector3(0, 0, 1));
  // Oko i wysokość gruntu pod nim w promieniach planety, osie generatora.
  const okoKuli = zestaw?.dane.oko ?? uniform(new Vector3(0, 0, 3)), gruntPodOkiem = zestaw?.dane.gruntPodOkiem ?? uniform(0);
  /** Co klatkę, po `ustawSlonce` powłoki. `transformacja` — scena → osie generatora, `sun` — Słońce widziane z kamery, `oko` [m] —
   * kamera względem środka, oba w tych osiach, `h` — wysokość gruntu pod nią [m]. */
  const klatka = (transformacja, sun, oko, h) => {
    const s = A.uShSun.value;
    slonceKuli.value.set(s.x, s.y, s.z).transformDirection(transformacja);
    if (zestaw) { zestaw.dane.slonce.value.copy(sun); zestaw.dane.ileCienia.value = Math.min(1, Math.max(0, (oko.length() - R - RZEZBA_Z_MAPY[0]) / (RZEZBA_Z_MAPY[1] - RZEZBA_Z_MAPY[0]))); }
    slonceGruntu.value.copy(sun); okoKuli.value.copy(oko).divideScalar(R); gruntPodOkiem.value = h / R;
  };

  /** Rozpraszanie w powłoce od oka do gruntu. Lustro `atmosphereScatter`, w wierzchołku, bo zmienia się powoli. */
  function wierzcholek({ u, lokalne, dir, odstep }) {
    if (!zestaw) {
    const uv = naKuli(dir).uv, m = vec2(fract(uv.x), uv.y).toVar(), wiatr = u.profil?.chmuryGlobu?.wiatr ?? 0, poziom = clamp(log2(max(odstep.div(4900), 1)), 0, 8).toVar();
    const odplynely = vec2(fract(uv.x.sub(u.czasChmur.mul(wiatr / (TAU * R)))), uv.y);
    const q = chmury ? texture(chmury, odplynely, poziom).rgb.toVar() : vec3(0), pyl = dot(q, vec3(0.299, 0.587, 0.114)).mul(smoothstep(0.85, 0.5, q.b.div(max(q.r, 0.001))));
    nocIPyl.assign(vec4(texture(noc, m, poziom).rgb, pyl));
    }
    // Grunt i oko względem poziomu zera globu: glob też nie wie, że dawne lądy leżą na 5 km.
    const oko = vec3(0, 0, float(1).add(u.wys.div(R))).toVar(), P = lokalne.div(R).add(vec3(0, 0, 1)).toVar();
    const droga = P.sub(oko).toVar(), t1 = length(droga).toVar(), rd = droga.div(max(t1, 1e-7)).toVar();
    const Ra = ksztalt.x, Hs = max(ksztalt.y, 1e-5), b = dot(oko, rd).toVar();
    const t0 = max(b.negate().sub(sqrt(max(b.mul(b).sub(dot(oko, oko).sub(Ra.mul(Ra))), 0))), 0).toVar();
    const dt = max(t1.sub(t0), 0).div(12).toVar(), k = beta.mul(ksztalt.z.div(Hs)).toVar();
    const sun = vec3(dot(slonceKuli, u.E), dot(slonceKuli, u.N), dot(slonceKuli, u.Z)).toVar();
    const tauV = float(0).toVar(), L = vec3(0).toVar(), cosT = dot(rd, sun).toVar(), ch90 = sqrt(float(Math.PI / 2).div(Hs)).toVar();
    Loop({ start: int(0), end: int(12), type: 'int', condition: '<' }, ({ i }) => {
      const x = oko.add(rd.mul(t0.add(dt.mul(float(i).add(0.5))))).toVar(), r = length(x).toVar();
      const rho = exp(r.sub(1).max(0).div(Hs).negate()).toVar(), mu = dot(x.div(r), sun).toVar(), am = abs(mu);
      const own = rho.div(am.add(exp(am.mul(-6)).div(ch90))).toVar(), rT = r.mul(sqrt(max(odw(mu.mul(mu)), 0)));
      const tauS = Hs.mul(mix(own, exp(rT.sub(1).max(0).div(Hs).negate()).mul(ch90).mul(2).sub(own), step(mu, 0)));
      L.addAssign(exp(k.mul(tauV.add(tauS.mul(1.7))).negate()).mul(rho.mul(dt)).mul(planetLit(x, sun)));
      tauV.addAssign(rho.mul(dt));
    });
    const phaseR = cosT.mul(cosT).add(1).mul(0.1875), phaseM = pow(float(1).div(float(1.32).sub(cosT.mul(1.3))), 1.5).mul(0.03);
    swiatloPowloki.assign(max(L.mul(k).mul(phaseR).add(L.mul(vec3(mie.x, mie.y, mie.z)).mul(phaseM.mul(mie.w).mul(ksztalt.z.div(Hs)))).mul(ksztalt.w.mul(sila)), 0));
  }

  /** Udział rzeźby z mapy normalnych. Tyle samo gaśnie światło z rzeźby terenu. */
  const zMapy = u => smoothstep(...RZEZBA_Z_MAPY, u.wys);
  /** Ile kontrastu i cieni daje rzeźba terenu: z wysoka trzecia część, przy gruncie wszystko. Pełne cienie od razu wsypywały granatowe dołki między 90 a 45 km. */
  const ileRzezby = u => odw(zMapy(u).mul(0.65));
  /** Światło Słońca na pochyłym gruncie dla wzoru silnika. */
  const slonce = ({ u, normalna, slonce: mu }) => {
    // Przy Słońcu na horyzoncie stoki od słonecznej strony świecą, a cień nie może być ciemniejszy od zera, więc średnia rosła o kilkanaście procent.
    const niskie = smoothstep(0.03, 0.3, mu).mul(0.75).add(0.25);
    return mix(max(0, mu), max(0, dot(normalna, u.sun)), ileRzezby(u).mul(niskie));
  };

  // Mapa ma 4,9 km na teksel. Krzywa Catmulla-Roma zamiast liniowej: bez kwadratów i bez utraty kontrastu.
  function gladko(tekstura, uv) {
    const n = vec2(...wymiar), q = uv.mul(n).toVar(), t1 = floor(q.sub(0.5)).add(0.5).toVar(), f = q.sub(t1).toVar();
    const w0 = f.mul(f.mul(odw(f.mul(0.5))).sub(0.5)).toVar(), w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1).toVar();
    const w3 = f.mul(f).mul(f.mul(0.5).sub(0.5)).toVar(), w2 = odw(w0).sub(w1).sub(w3).toVar(), w12 = w1.add(w2).toVar();
    const a = t1.sub(1).div(n).toVar(), b = t1.add(w2.div(w12)).div(n).toVar(), d = t1.add(2).div(n).toVar();
    const wez = (x, y) => texture(tekstura, vec2(fract(x), y), float(0)).rgb;
    const s = wez(b.x, a.y).mul(w12.x.mul(w0.y)).add(wez(a.x, b.y).mul(w0.x.mul(w12.y))).add(wez(b.x, b.y).mul(w12.x.mul(w12.y)))
      .add(wez(d.x, b.y).mul(w3.x.mul(w12.y))).add(wez(b.x, d.y).mul(w12.x.mul(w3.y)));
    return max(s.div(w12.x.mul(w0.y).add(w0.x.mul(w12.y)).add(w12.x.mul(w12.y)).add(w3.x.mul(w12.y)).add(w12.x.mul(w3.y))), 0.001);
  }

  /** Osie wschód i północ w punkcie kuli, przeliczenie metrów na mapę i miejsce na niej. */
  function naKuli(dir) {
    const cosLat = max(length(dir.xz), 0.01).toVar(), E = vec3(dir.z, 0, dir.x.negate()).div(cosLat).toVar();
    const N = vec3(dir.y.mul(dir.x).negate(), dir.x.mul(dir.x).add(dir.z.mul(dir.z)), dir.y.mul(dir.z).negate()).div(cosLat).toVar();
    const naMape = d => vec2(dot(d, E).div(cosLat.mul(TAU * R)), dot(d, N).div(Math.PI * R));
    return { E, N, naMape, uv: vec2(atan(dir.z, dir.x.negate().add(1e-12)).div(TAU), atan(dir.y, length(dir.xz)).div(Math.PI).add(0.5)).toVar() };
  }

  // Szum powtarza się co 16 i 43 km, a z 300 km w kadrze jest po kilkanaście powtórzeń: układały się w ukośną plecionkę. Fale dłuższe
  // od okresu przesuwają każdą kopię o co innego. Sinusy, nie druga próbka szumu: jej ośmiobitowe wagi dają z bliska schodki po 35 m.
  const bezPowtorek = (szum, dir) => {
    const P = dir.mul(R), fala = (os, km, faza) => sin(os.mul(TAU / (km * 1000)).add(faza));
    const o = vec3(fala(P.y, 97, 1.3).add(fala(P.z, 151, 4.1)), fala(P.z, 113, 2.2).add(fala(P.x, 173, 0.4)), fala(P.x, 89, 5.2).add(fala(P.y, 139, 3.7))).mul(3600).toVar();
    return (i, skala, przes = null) => szum(i, skala, przes ? o.add(przes) : o);
  };

  /**
   * Szczegół drobniejszy od teksela mapy, wspólny dla globu i terenu: każda skala wchodzi, gdy jest większa od kilku pikseli, więc
   * z ok. 1000 km w dół przybywa go po trochu i nic nie zależy od tego, co akurat się rysuje. `szum(i, skala, przes)` — szum
   * plam w punkcie przesuniętym o `przes` metrów. Zwraca barwę mapy, normalną z mapy i mnożnik jasności o średniej 1.
   */
  /** To samo z reguł: szczegół mają w sobie, więc mnożnik jest równy 1. */
  function szczegolZRegul({ szum: rowny, dir, dx, dy, piksel, naSlonce, miejsce: { E, N, uv } }) {
    // Reguły czyta z pamięci kafli tej samej co kula. Drobniej niż `KAFLE_DO` liczy je w pikselu, bo tak drobnych kafli nie ma.
    const g = { barwa: vec3(0).toVar(), nachylenie: vec2(0).toVar(), woda: float(0).toVar(), noc: vec3(0).toVar() }, blisko = (zestaw.kafle ? odw(smoothstep(...KAFLE_DO, piksel)) : float(1)).toVar();
    if (zestaw.kafle) If(blisko.lessThan(1), () => { const w = zestaw.kafle.czytaj(dir, dx.div(R), dy.div(R), piksel); for (const n in g) g[n].assign(w[n]); });
    If(blisko.greaterThan(0), () => { const w = zestaw.grunt(dir, piksel), tu = { barwa: zCieniem(w, zestaw.dane.ileCienia), nachylenie: w.nachylenie, woda: w.woda, noc: vec3(zestaw.noc(w)) }; for (const n in g) g[n].assign(mix(g[n], tu[n], blisko)); });
    const pochyly = normalize(dir.sub(E.mul(g.nachylenie.x)).sub(N.mul(g.nachylenie.y))).toVar(), szum = bezPowtorek(rowny, dir);
    const zero = vec4(0.5125, 0.4809, 0.4804, 0.5), pobierz = (i, skala, okres) => { const q = zero.toVar(); If(piksel.lessThan(okres), () => { q.assign(szum(i, skala)); }); return q; };
    return { mapa: vec3(g.barwa).toVar(), wsp: uv, pochyly, rzezba: clamp(dot(pochyly, naSlonce), 0, 1.2).toVar(), mnoznik: float(1), srednie: pobierz(3, 3, 1100), male: pobierz(5, 3, 210), woda: g.woda, noc: g.noc };
  }
  function szczegol({ szum: rowny, dir, piksel, gx, gy, naSlonce, slonce: mu, zMapy: ileRzezby = float(1), miejsce: { E, N, naMape, uv } }) {
    // Szum odejmuje własną średnią: inaczej grunt byłby stale o kilka procent jaśniejszy albo ciemniejszy od mapy.
    const R0 = 0.5125, G0 = 0.4809, B0 = 0.4804, A0 = 0.5, zero = vec4(R0, G0, B0, A0);
    const szum = bezPowtorek(rowny, dir), pobierz = (i, skala, okres) => { const q = zero.toVar(); If(piksel.lessThan(okres), () => { q.assign(szum(i, skala)); }); return q; };
    const duze = pobierz(2, 2.5, 2600), srednie = pobierz(3, 3, 1100), male = pobierz(5, 3, 210);
    const wchodzi = l => smoothstep(l * 0.5, l * 0.14, piksel), waga = (l, x, srednia) => x.sub(srednia).mul(wchodzi(l));
    // Połowa plam ma ostry brzeg (wychodnie, płaty pyłu), bo sam miękki szum wygląda z 90 km jak mgła.
    const ostre = (l, x, srednia) => smoothstep(srednia - 0.035, srednia + 0.035, x).sub(0.5).mul(wchodzi(l));
    const plamy = waga(4000, duze.r, R0).mul(0.3).add(waga(1500, srednie.a, A0).mul(0.2)).add(waga(900, srednie.r, R0).mul(0.14)).add(waga(260, male.r, R0).mul(0.2))
      .add(ostre(1500, duze.a.mul(0.55).add(srednie.r.mul(0.45)), 0.55 * A0 + 0.45 * R0).mul(0.085)).add(ostre(420, srednie.g.mul(0.6).add(male.a.mul(0.4)), 0.6 * G0 + 0.4 * A0).mul(0.075));
    // Wymyte żleby: dno tam, gdzie szum przechodzi przez średnią. Światło z różnicy wysokości w stronę Słońca, więc średnia zostaje 1.
    const poziomo = naSlonce.sub(dir.mul(dot(naSlonce, dir))).toVar(), wStrone = poziomo.div(max(length(poziomo), 0.01)).toVar();
    const nisko = clamp(length(poziomo).div(max(mu, 0.3)), 0, 1.7).toVar(), zleby = float(0).toVar();
    const grzbiet = (n, srednia) => { const d = n.sub(srednia); return sqrt(d.mul(d).add(0.0004)); };
    for (const [i, skala, krok, n, sila] of [[2, 2.5, 520, duze, 1.5], [3, 3, 190, srednie, 1.9], [5, 3, 38, male, 2.1]]) {
      const w = smoothstep(krok * 1.8, krok * 0.6, piksel).toVar();
      If(w.greaterThan(0.01), () => {
        const m = szum(i, skala, wStrone.mul(krok)), h = q => grzbiet(q.b.mul(0.6).add(q.g.mul(0.4)), 0.6 * B0 + 0.4 * G0).add(grzbiet(q.r, R0).mul(0.5));
        zleby.addAssign(h(n).sub(h(m)).mul(sila).mul(w));
      });
    }
    // Raz rozcięty płaskowyż, raz gładka równina. Równa siła wszędzie wyglądała jak wyprawiona skóra.
    zleby.assign(clamp(zleby.mul(nisko).mul(smoothstep(0.42, 0.6, duze.a.mul(0.6).add(srednie.a.mul(0.4))).mul(1.25).add(0.3)), -0.42, 0.42));
    const roboty = maski ? robotyZiemne(uv, piksel, vec2(dot(naSlonce, E), dot(naSlonce, N)), vec2(srednie.r.sub(R0), male.r.sub(R0))) : float(1);
    // Granice prowincji falują tym samym szumem, bo proste przejście z teksela w teksel wygląda jak rozmyte zdjęcie.
    const fala = vec2(duze.g.sub(G0).mul(2.6).mul(wchodzi(4000)).add(srednie.g.sub(G0).mul(1.5).mul(wchodzi(1500))),
      duze.b.sub(B0).mul(2.6).mul(wchodzi(4000)).add(srednie.b.sub(B0).mul(1.5).mul(wchodzi(1500)))).mul(1700);
    const wsp = uv.add(naMape(E.mul(fala.x).add(N.mul(fala.y)))).toVar();
    wsp.x.assign(fract(wsp.x));

    // Każda próbka tylko tam, gdzie coś wnosi: z daleka mipmapy, z bliska gładka krzywa, normalne dopóki rzeźbę daje mapa.
    const mapa = vec3(0).toVar(), nm = vec3(0.5, 0.5, 1).toVar(), w = smoothstep(1600, 900, piksel).toVar();
    If(w.lessThan(1), () => {
      mapa.assign(texture(dzien, wsp).grad(gx, gy).rgb);
      If(ileRzezby.greaterThan(0), () => { nm.assign(texture(normalne, wsp).grad(gx, gy).xyz); });
    });
    If(w.greaterThan(0), () => {
      mapa.assign(mix(mapa, gladko(dzien, wsp), w));
      If(ileRzezby.greaterThan(0), () => { nm.assign(mix(nm, gladko(normalne, wsp), w)); });
      // JPG trzyma barwę w kwadratach po kilkadziesiąt kilometrów, z bliska widać różowe i zielone plamy. Odcień bierzemy
      // z wygładzonej mapy, jasność z pełnej. Prawdziwe granice barw (woda, sól, droga) zostają.
      const W = vec3(0.27, 0.62, 0.11), gladka = texture(dzien, wsp, float(2)).rgb.toVar(), odcien = gladka.div(max(dot(gladka, W), 0.001)).toVar();
      const jas = dot(mapa, W).toVar(), rozne = length(odcien.sub(mapa.div(max(jas, 0.001))));
      mapa.assign(mix(mapa, odcien.mul(jas), smoothstep(420, 160, piksel).mul(smoothstep(0.42, 0.16, rozne))));
    });
    const m = nm.mul(2).sub(1).toVar(), pochyly = normalize(E.mul(m.x.mul(0.8)).add(N.mul(m.y.mul(0.8))).add(dir.mul(m.z))).toVar();
    return { mapa, wsp, pochyly, rzezba: clamp(dot(pochyly, naSlonce), 0, 1.2).toVar(), mnoznik: plamy.add(1).mul(roboty).mul(zleby.add(1)).toVar(), srednie, male };
  }

  const los2 = k => fract(sin(dot(k, vec2(127.1, 311.7))).mul(43758.5453));
  /**
   * Światła miast: z orbity plama z mapy, bliżej to samo światło skupione na arteriach, w kwartałach o różnej jasności i w lampach,
   * a między nimi ciemno. Sama mapa przepala z bliska cały kadr na biało. `P` — punkt w metrach od środka planety, `ulice` — plan
   * miasta pod kamerą (`gruntMiasta`), dalej wystarcza prosta siatka. Każdy składnik jest podzielony przez swój udział powierzchni.
   */
  // Światła z reguł mają własne arterie i kwartały, więc siatka ulic dochodzi dopiero tam, gdzie te robią się za grube.
  function swiatlaMiast(rgb, P, piksel, srednie, male, ulice = null) {
    const wynik = rgb.toVar(), bliskie = (zestaw ? odw(smoothstep(16, 60, piksel)) : smoothstep(420, 130, piksel)).toVar();
    If(bliskie.greaterThan(0), () => {
      // Siatka na ścianie sześcianu najbliższej poziomu, lekko powyginana, żeby nie wyglądała jak linijka.
      const os = abs(P), rzut = os.y.greaterThan(max(os.x, os.z)).select(P.xz, os.x.greaterThan(os.z).select(P.yz, P.xy));
      const q = rzut.add(vec2(srednie.r.sub(0.5125), srednie.g.sub(0.4809)).mul(900)).toVar();
      const siatka = (bok, metry) => {
        const w = max(float(metry), piksel.mul(0.75)).toVar(), f = fract(q.div(bok)).toVar(), d = min(f, odw(f)).mul(bok).toVar();
        return smoothstep(w.mul(1.5), w.mul(0.5), min(d.x, d.y)).div(w.mul(4 / bok).min(1));
      };
      const kwartal = l => smoothstep(0.4, 0.85, los2(floor(q.div(l)))).mul(2.65);
      const duzy = kwartal(2700).mul(0.75).add(0.25).toVar(), maly = kwartal(900).toVar(), lampy = smoothstep(0.56, 0.7, male.b).div(0.0964);
      const siec = duzy.mul(siatka(2700, 42).mul(0.45).add(maly.mul(mix(1, siatka(900, 16), smoothstep(110, 45, piksel))).mul(0.33)).add(maly.mul(mix(1, lampy, smoothstep(90, 35, piksel))).mul(0.22))).toVar();
      if (ulice) siec.assign(mix(siec, ulice.x.mul(3).add(0.03), ulice.y));
      const jas = dot(rgb, vec3(0.299, 0.587, 0.114)), srednio = rgb.div(jas.mul(bliskie).mul(3).add(1));
      const swieci = srednio.mul(mix(1, siec, bliskie)).toVar();
      wynik.assign(swieci.div(dot(swieci, vec3(0.299, 0.587, 0.114)).mul(bliskie).mul(0.5).add(1)));
    });
    return wynik;
  }

  /** Chmury na kuli z reguł: pogoda silnika z tego samego atlasu, przez który potem przelatuje okręt. `pogoda` i `obloki` podaje `wepnijPogode`. */
  let przedKula = null;
  /** Chmury liczą się przed gruntem (`wytnijKule`, `przed`), a `globZRegul.js` bierze z nich krycie: pod gęstą chmurą grunt nie liczy się wcale. */
  const wepnijPogode = (pogoda, obloki) => {
    przedKula = kula => {
      const piksel = max(length(dFdx(kula)), length(dFdy(kula))).mul(R).toVar(), ray = kula.sub(okoKuli).normalize().toVar(), mu = clamp(dot(kula, ray).negate(), 0, 1).toVar();
      const c = { cien: float(1).toVar(), przez: float(1).toVar(), kolor: vec3(0).toVar() };
      If(obloki.greaterThan(0), () => {
        const w = pogoda(kula, ray, mu, piksel, dot(kula, slonceGruntu).toVar());
        c.cien.assign(mix(1, w.cien, obloki)); c.przez.assign(mix(1, w.przez, obloki)); c.kolor.assign(w.kolor.mul(obloki));
      });
      zestaw.chmury = c;
    };
  };
  const chmuryKuli = (kula, rgb) => zestaw.chmury ? rgb.mul(zestaw.chmury.cien).mul(zestaw.chmury.przez).add(zestaw.chmury.kolor) : rgb;

  /** Barwa globu ze szczegółem (`wytnijKule`): próbka mapy zamieniona na tę z terenu. `dir` — punkt kuli jednostkowej w osiach generatora. */
  function szczegolKuli(kula, rgb) {
    const wynik = vec3(rgb).toVar(), pikselKuli = max(length(dFdx(kula)), length(dFdy(kula))).mul(R).toVar();
    // Dawne lądy leżą 5 km nad kulą. Bez tej poprawki drobny rysunek globu i terenu mija się w przejściu o kilometry.
    const wzrok = kula.sub(okoKuli).normalize().toVar(), r = gruntPodOkiem.mul(smoothstep(2600, 1300, pikselKuli)).add(1).toVar(), b = dot(okoKuli, wzrok).toVar();
    const doGruntu = b.negate().sub(sqrt(max(b.mul(b).sub(dot(okoKuli, okoKuli)).add(r.mul(r)), 0)));
    const dir = okoKuli.add(wzrok.mul(doGruntu)).normalize().toVar();
    const dx = dFdx(dir).mul(R).toVar(), dy = dFdy(dir).mul(R).toVar(), piksel = max(length(dx), length(dy)).toVar();
    const bylo = naKuli(kula), bx = bylo.naMape(dFdx(kula).mul(R)).toVar(), by = bylo.naMape(dFdy(kula).mul(R)).toVar(), uv0 = vec2(fract(bylo.uv.x), bylo.uv.y).toVar();
    const miejsce = naKuli(dir), gx = miejsce.naMape(dx).toVar(), gy = miejsce.naMape(dy).toVar(), mu = dot(dir, slonceGruntu).toVar();
    If(pikselKuli.lessThan(2600), () => {
      const s = szczegol({ szum: szumPlam(dir, R), dir, piksel, gx, gy, naSlonce: slonceGruntu, slonce: mu, miejsce });
      const m = texture(normalne, uv0).grad(bx, by).xyz.mul(2).sub(1).toVar();
      const przed = max(dot(normalize(bylo.E.mul(m.x.mul(0.8)).add(bylo.N.mul(m.y.mul(0.8))).add(kula.mul(m.z))), slonceGruntu), 0.04);
      const nowe = s.mapa.div(max(texture(dzien, uv0).grad(bx, by).rgb, vec3(0.004))).mul(max(s.rzezba, 0.04).div(przed)).mul(s.mnoznik);
      const dzienne = rgb.mul(mix(vec3(1), clamp(nowe, 0.2, 5), smoothstep(-0.05, 0.12, mu)));
      wynik.assign(mix(dzienne, swiatlaMiast(rgb, dir.mul(R), piksel, s.srednie, s.male), odw(smoothstep(-0.10, 0.02, mu))));
    });
    return wynik;
  }

  /**
   * Chmury globu (`wytnijKule`): z orbity miękka plama z mapy, a tuż przed przejściem w chmury silnika (na pełnym ekranie od ok. 600 km) rozpada
   * się na kłęby o tym samym kryciu. Próg dobiera się z krycia i rozkładu szumu (średnia 0,505, odchylenie 0,05). Pył zostaje gładki.
   */
  function klebyKuli(kula, barwa) {
    const wynik = vec4(barwa).toVar(), piksel = max(length(dFdx(kula)), length(dFdy(kula))).mul(R).toVar();
    If(piksel.lessThan(430), () => {
      const szum = bezPowtorek(szumPlam(kula, R), kula), a = szum(2, 2.5), b = szum(3, 3), c = szum(4, 3), n = a.a.mul(0.42).add(b.r.mul(0.28)).add(a.r.mul(0.15)).add(c.a.mul(0.15)).toVar();
      const krycie = clamp(wynik.a.div(0.92), 0.004, 0.98).toVar(), prog = log(odw(krycie).div(krycie)).mul(0.05 / 1.7).add(0.5054).toVar();
      const kleby = smoothstep(prog.sub(0.05), prog.add(0.05), n).mul(0.92), grube = smoothstep(prog, prog.add(0.12), n);
      const ile = smoothstep(430, 190, piksel).mul(smoothstep(0.5, 0.85, wynik.b.div(max(wynik.r, 0.001))));
      wynik.assign(vec4(mix(wynik.rgb, wynik.rgb.mul(grube.mul(0.18).add(0.86)), ile), mix(wynik.a, kleby, ile)));
    });
    return wynik;
  }

  /**
   * Drogi i odkrywki, które na mapie są pasem albo plamą. `s` — kierunek ku Słońcu na płaszczyźnie gruntu (wschód, północ).
   * Zwraca mnożnik barwy mapy. Szerokości w metrach, wszystko gaśnie do 1 poniżej piksela.
   */
  function robotyZiemne(uv, piksel, s, szum) {
    const ile = float(1).toVar();
    If(piksel.lessThan(500), () => {
      const maska = p => bezSamplera(maski, p);
      const q = maska(uv).toVar(), widac = l => smoothstep(l * 0.9, l * 0.35, piksel);
      const v = q.rg.mul(255).sub(128).div(127).mul(MASKI.zasieg).toVar(), d = length(v).toVar();
      If(d.lessThan(3000), () => {
        // Pas ubitej ziemi, w nim szlak z koleinami i pobocza zasypane pyłem.
        const os = d.add(szum.x.mul(160)).toVar(), pas = smoothstep(1500, 260, os.add(szum.y.mul(900))), szlak = smoothstep(piksel.add(190), max(float(190).sub(piksel), 60), os).toVar();
        const koleiny = smoothstep(0.3, 0.7, abs(fract(os.div(52)).sub(0.5)).mul(2)).sub(0.5).mul(widac(52)).mul(0.34);
        const rant = smoothstep(piksel.add(60), 20, abs(os.sub(230))).mul(0.2);
        ile.mulAssign(pas.mul(0.1).add(1).add(szlak.mul(koleiny.add(0.3))).sub(rant.mul(widac(400))));
      });
      const kolo = q.b.toVar(), pasy = q.a.mul(255).sub(128).div(127).toVar();
      // Ku środkowi odkrywki albo w poprzek pasa: z sąsiednich próbek maski, bo stopnie mają łapać światło.
      If(max(kolo, abs(pasy)).greaterThan(0.03), () => {
        const e = 6000, bok = vec2(e / (TAU * R), e / (Math.PI * R));
        const sasiad = (x, y) => { const p = maska(uv.add(vec2(x, y).mul(bok))); return vec2(p.b, p.a); };
        const dx = sasiad(1, 0).sub(sasiad(-1, 0)).toVar(), dy = sasiad(0, 1).sub(sasiad(0, -1)).toVar();
        const wGlab = vec2(mix(dx.y, dx.x, step(0.02, kolo)), mix(dy.y, dy.x, step(0.02, kolo))).toVar();
        const swiatlo = dot(wGlab.div(max(length(wGlab), 1e-4)), s).toVar();
        // Stopnie: ściana co kilkaset metrów, półka między nimi. Od strony Słońca ciemna, naprzeciw jasna.
        const stopnie = (faza, l) => { const f = fract(faza.add(szum.x.mul(0.35))).toVar(); return smoothstep(0, 0.09, f).mul(smoothstep(0.3, 0.2, f)).mul(widac(l)); };
        const faza = mix(clamp(pasy, -1, 1).mul(0.5).add(0.5).mul(9), kolo.mul(28), step(0.02, kolo));
        const sciana = stopnie(faza, 620).mul(smoothstep(0.03, 0.12, max(kolo, abs(pasy)))).toVar();
        ile.mulAssign(sciana.mul(swiatlo.mul(-0.42).sub(0.07)).add(1));
      });
    });
    return ile;
  }

  /**
   * Barwa gruntu, od której silnik liczy światło. Po jego wzorze na płaskim gruncie wychodzi dokładnie światło globu.
   * `faktura` — jasność podłoża silnika względem średniej, `stromo` — ile gołej skały widać na ścianie.
   */
  function barwa({ u, dir, ray, dx, dy, piksel, slonce: mu, faktura, stromo, szum }) {
    const miejsce = naKuli(dir), gx = miejsce.naMape(dx).toVar(), gy = miejsce.naMape(dy).toVar();
    const naSlonce = u.E.mul(u.sun.x).add(u.N.mul(u.sun.y)).add(u.Z.mul(u.sun.z)).toVar();
    const { mapa: zMapki, wsp: uv, pochyly, rzezba, mnoznik, srednie, male, woda: wodaRegul, noc: nocRegul } = (zestaw ? szczegolZRegul : szczegol)({ szum, dir, dx, dy, piksel, gx, gy, naSlonce, slonce: mu, zMapy: zMapy(u), miejsce });
    // Słońce globu: Lambert na mapie normalnych, z bliska płaski grunt, bo rzeźbę daje już teren.
    const kat = max(mu, 0).toVar(), zGlobu = sunTransmittance(mu, U).mul(mix(kat, rzezba, zMapy(u))).mul(jasnosc).toVar();
    // Nocą glob jest czarny. Przy gruncie zostaje poświata silnika, żeby było widać ziemię pod okrętem.
    const poswiata = vec3(...NIEBO.map((v, i) => v * [0.034, 0.067, 0.129][i])).mul(smoothstep(60000, 4000, u.wys));
    const wSilniku = vec3(...NIEBO).add(vec3(...SLONCE).mul(kat));
    const detal = faktura.mul(mnoznik).toVar();
    // Woda na mapie jest chłodna, każdy ląd ciepły. Połysk jak na globie.
    const mokro = (wodaRegul ?? smoothstep(1.02, 1.3, zMapki.b.div(max(zMapki.r, 0.001)))).toVar();
    const naOko = u.E.mul(ray.x).add(u.N.mul(ray.y)).add(u.Z.mul(ray.z)).negate();
    const polysk = pow(max(dot(pochyly, normalize(naSlonce.add(naOko))), 0), 42).mul(rzezba).mul(1.2).mul(sunTransmittance(mu, U));
    // Brzegi mórz na mapie są dokładniejsze niż w terenie. Sucha ziemia z barwą wody zostaje nią z wysoka, a z bliska to osad
    // tej samej jasności.
    const osad = vec3(0).toVar();
    osad.assign(mix(zMapki, vec3(1.17, 0.99, 0.7).mul(dot(zMapki, vec3(0.27, 0.62, 0.11))), mokro.mul(smoothstep(60000, 22000, u.wys))));
    // Śnieg na mapie to średnia z grani i ścian. Z bliska ściany są gołą skałą, a śnieg między nimi o tyle jaśniejszy.
    const bialo = smoothstep(0.3, 0.52, min(zMapki.r, zMapki.b)).mul(smoothstep(110000, 40000, u.wys)), skala = smoothstep(0.3, 0.62, stromo);
    osad.mulAssign(mix(1, mix(1.07, 0.42, skala), bialo));
    return { noc: nocRegul, mapa: zMapki, uv, gx, gy, dir, srednie, male, piksel, mokro, polysk: polysk.mul(mokro).mul(smoothstep(20000, 90000, u.wys)), albedo: osad.mul(detal), barwa: osad.mul(detal).mul(zGlobu.add(poswiata)).div(wSilniku),
      woda: zMapki.mul(zGlobu.add(poswiata)).add(vec3(0.55, 0.62, 0.78).mul(polysk)) };
  }

  /**
   * Woda z wysoka ma barwę globu, przy tafli i pod światło barwę silnika: fale i odbicie nieba. Tafla, której nie ma na mapie, z wysoka
   * jest zwykłym gruntem (`lad`).
   */
  const kolorWody = (u, kolor, orbita, wDol, lad) => mix(kolor, mix(lad, orbita.woda, orbita.mokro), smoothstep(1200, 16000, u.wys).mul(mix(1, smoothstep(0.08, 0.4, wDol), smoothstep(120000, 20000, u.wys))));

  /**
   * Mgiełka, łuna, powietrze i miasta nocą, jak na globie. `mgla` i `mglawica` — powietrze silnika przy gruncie, `woda` — udział tafli,
   * `miasto` — wynik `gruntMiasta`: ile świateł mapy zostawia zabudowa (z daleka wszystkie) i którędy biegną ulice.
   */
  function calosc({ u, warstwa, orbita, pion, ray, dystans, woda, slonce: mu, mgla, mglawica, miasto }) {
    const ile = odw(exp(u.wys.negate().div(POWIETRZE))).toVar();
    const nadGruntem = clamp(dot(ray, pion).negate(), 0, 1);
    const masa = U.uHazeStrength.div(nadGruntem.mul(0.95).add(0.05)).mul(ile).toVar(), gasnie = exp(masa.negate().mul(U.uHazeBeta)).toVar();
    const muAir = mu.add(SUNSET.airDip).toVar(), swieci = smoothstep(-0.02, 0.06, muAir).mul(smoothstep(-0.06, 0.30, muAir));
    const zostaje = (miasto ? mix(miasto.swiatla, 1, smoothstep(9000, 17000, dystans)) : float(1)).mul(odw(woda));
    const wynik = warstwa.add(vec3(0.55, 0.62, 0.78).mul(orbita.polysk.mul(odw(woda)))).toVar();
    If(mu.lessThan(0.06), () => {
      const n = (orbita.noc ?? nocIPyl.rgb).toVar(), jas = dot(n, vec3(0.299, 0.587, 0.114)).toVar();
      const miasta = n.mul(0.55).mul(smoothstep(0.006, 0.025, jas)).add(n.mul(jas.mul(jas)).mul(5)).mul(odw(smoothstep(-0.10, 0.06, mu)));
      wynik.addAssign(swiatlaMiast(miasta, orbita.dir.mul(R), orbita.piksel, orbita.srednie, orbita.male, miasto?.ulice).mul(zostaje));
    });
    if (chmury) If(u.obloki.greaterThan(0).and(u.wys.greaterThan(1500)), () => {
      // Burze pyłowe z mapy chmur. Białe ławice rysuje silnik (`mapaPogody`), brązowy pył zostaje zawiesiną nad gruntem.
      const wyzej = mu.add(SUNSET.cloudDip), jasno = smoothstep(-0.02, 0.12, wyzej).toVar();
      const pyl = nocIPyl.w.mul(cialo.cloudUniforms.uOpacity.value).mul(pow(jasno, 1.35)).mul(u.obloki).mul(smoothstep(1500, 12000, u.wys));
      wynik.assign(mix(wynik, sunTransmittance(wyzej, U).mul(jasno.mul(0.92).add(0.08)).mul(vec3(1.36, 0.915, 0.49)), pyl));
    });
    // Mgła silnika tylko tam, gdzie patrzy się wzdłuż ziemi. Prosto w dół całe powietrze liczy już wzór globu.
    const wzdluz = mglawica.mul(0.86).mul(smoothstep(0.72, 0.3, nadGruntem)).mul(smoothstep(85000, 2500, u.wys)).toVar();
    wynik.assign(mix(wynik.mul(gasnie).add(U.uHazeColor.mul(sunTransmittance(muAir, U)).mul(swieci).mul(odw(gasnie)))
      .add(sunsetGlow(muAir, masa, float(1), U)).mul(spieczony()).add(swiatloPowloki), mgla, wzdluz));
    return wynik;
  }
  return { niebo: NIEBO, ileRzezby, klatka, wepnijPogode, przedKula: kula => przedKula?.(kula), szczegolKuli: zestaw ? chmuryKuli : szczegolKuli, klebyKuli, wierzcholek, slonce, barwa, kolorWody, calosc };
}
