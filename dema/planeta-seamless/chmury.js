// Wspólne pole pogody dla terenu, nieba i cienia. W tym module odległości są w km,
// współrzędne próbek w nieruchomym układzie planety (bez szwu na południku).
import { HalfFloatType, LinearFilter, Storage3DTexture, StorageTexture, Vector3 } from 'three/webgpu';
import {
  Break, Fn, If, Loop, atan, ceil, clamp, cos, cross, dot, exp, float, floor, fract, instanceIndex, int, ivec2, ivec3, length, max, min, mix, normalize, pow,
  screenSize, sin, smoothstep, sqrt, step, texture, texture3D, textureLoad, textureStore, uniform, uvec2, vec2, vec3, vec4
} from 'three/tsl';
import { cloudRegime } from '../../src/3d/planetGen/planetGenCloudVolume.tsl.js';
import { DOL_ORBITY, GRUBOSC_ORBITY, brylaOrbity, cienOrbity, skupiskaOrbity, pietraOrbity } from './chmuryOrbity.js';
import { cienSdf, probkaSdf, przygotujSdf } from './chmurySdf.js';
import { gestoscChmur, zajetyOdcinek, PODSTAWA, STROP, PIETRO_WYSOKIE, WIATR_MS } from './poleChmur.js';
import { mix as zmieszaj, smooth } from './pole.js';
import { polePrzeplywu, skaleKlebow, srednia } from './filtrKlebow.js';
import { cienPrzeswitow, mapaSwiatla, rozproszenieLotu, smugi, ZASIEG_SMUG } from './promienie.js';
import { barwaProfilu } from './profil.js';
import { lunaChmury, nocChmur, rzezbaMas } from './swiatloMas.js';

export { PODSTAWA, STROP, PIETRO_WYSOKIE };
// Wagi wymuszeń w jednym grafie. Przy zerowych wagach o rodzaju decyduje pogoda regionu.
export const POGODA = [
  { nazwa: 'Zmiennie', wagi: [0, 0, 0, 0] },
  { nazwa: 'Kłębiaste', wagi: [1, 0, 0, 0] },
  { nazwa: 'Warstwowe', wagi: [0, 1, 0, 0] },
  { nazwa: 'Burzowe', wagi: [0, 0, 1, 0] },
  { nazwa: 'Pierzaste', wagi: [0, 0, 0, 1] }
];

const sat = x => clamp(x, 0, 1);
const odw = x => float(1).sub(x);
const n3 = (p, x) => texture3D(p.n, x, float(0)).toVar();
const doGlobu = (u, a) => u.E.mul(a.x).add(u.N.mul(a.y)).add(u.Z.mul(a.z));
const wiatr = u => vec3(...WIATR_MS).mul(0.001).mul(u.czasChmur);
// Wzmocnienie pionu w oddaleniu jak w widoku orbitalnym „Planety z bliska”.
// Raz na klatkę dla obu materiałów. x i y w promieniach planety, z to waga
// modelu orbity, w to wysokość pierzastych w km nad poziomem morza.
export function ustawPowloke(out, R, wysokosc, gra = false) {
  // W grze zachowujemy metry aż do przejęcia obrazu przez glob z wypieku.
  const skala = gra ? 0 : smooth(40000, 540000, wysokosc);
  const dol = zmieszaj(PODSTAWA * 1000 / R, DOL_ORBITY, skala);
  const grubosc = zmieszaj((STROP - PODSTAWA) * 1000 / R, GRUBOSC_ORBITY, skala);
  // Więcej miejsca na wygaszenie detalu drobnych kłębów przy zoomie ×2.
  const orbita = smooth(Math.sqrt(40000), Math.sqrt(360000), Math.sqrt(Math.max(0, wysokosc)));
  out.set(1 + dol, grubosc, orbita,
    (dol + grubosc) * R * 0.001 + (PIETRO_WYSOKIE - STROP));
}

export { parametry as parametryChmur };
function parametry(tex, u, R) {
  // Ławice z mapy globu płyną razem z nią: jeden obrót wokół osi planety, `naMape` radianów na sekundę, ten sam zegar co w `globusLadowania`.
  const naMape = tex.fronty.naMape, dryf = naMape ? vec3(0) : sin(u.czasChmur.mul(0.0004)).mul(vec3(0.009, 0.0013, 0.006)).toVar();
  const kat = naMape ? u.czasChmur.mul(naMape).toVar() : null, s = naMape ? sin(kat).toVar() : null, c = naMape ? cos(kat).toVar() : null;
  const cofnij = naMape ? v => vec3(v.x.mul(c).sub(v.z.mul(s)), v.y, v.z.mul(c).add(v.x.mul(s))) : null;
  return { n: tex.chmury, mapa: tex.fronty.mapa, skale: tex.fronty.skale, przeplyw: tex.fronty.przeplyw, czyste: tex.fronty.czyste, naMape, rzadkie: u.rzadkie,
    zmiana: tex.zmianaChmur, dryf, bezDryfu: cofnij ?? (v => v.sub(dryf)), bezWiatru: cofnij, wiatr: wiatr(u).toVar(), w: u.pogoda, R,
    r0: u.powloka.x, grubosc: u.powloka.y, dal: u.powloka.z, lekko: u.oszczedne,
    slonce: doGlobu(u, u.sun).toVar(), czas: u.czasChmur, fazaChmur: u.fazaChmur, barwy: u.profil?.chmury, luna: u.luna };
}

// Osie niżów na planecie 21. Obrót domeny wokół lokalnego pionu nie wprowadza
// szwów ani osobnego układu współrzędnych na granicy frontu.
export const CYKLON = Object.freeze({ lon: 0.91, lat: 0.69 });
const NIZE = [
  [CYKLON.lon, CYKLON.lat, 0.197], [0.34, -0.29, 0.143], [-1.57, 0.48, 0.161], [2.91, -0.6, 0.19]
].map(([lon, lat, promien]) => ({
  os: [-Math.cos(lon) * Math.cos(lat), Math.sin(lat), Math.sin(lon) * Math.cos(lat)],
  wschod: [Math.sin(lon), 0, Math.cos(lon)],
  skret: Math.sign(lat), promien
}));

// XYZ to przesunięcie oka od kotwicy w km. W to odległość od osi
// najbliższego niżu, także wtedy, gdy lądujemy w jego oku.
export function ustawFazeChmur(out, pion, promienM, wysM, zmiennie, osLadowiska) {
  const R = promienM * 0.001, h = wysM * 0.001;
  const srodek = (PODSTAWA + STROP) * 0.5;
  let r2 = Infinity, dx = 0, dy = 0, dz = 0;
  for (let i = 0; i < NIZE.length; i++) {
    const os = NIZE[i].os;
    const x = pion.x - os[0], y = pion.y - os[1], z = pion.z - os[2];
    const d2 = x * x + y * y + z * z;
    if (d2 < r2) { r2 = d2; dx = x; dy = y; dz = z; }
  }
  const odOsi = Math.sqrt(r2) * R;
  // Podczas obrotu Alt oko zatacza łuk. Odejmujemy w double stały punkt
  // nad celem, żeby uwzględnić też przesunięcie w poziomie. Daleko od
  // lądowiska ramię musi być ograniczone, inaczej tworzy prążki na niebie.
  let bok = zmiennie ? (R + srodek) * (1 - smooth(1, 16, odOsi)) : 0;
  let gora = Math.max(PODSTAWA, Math.min(STROP, h)) - srodek;
  if (osLadowiska) {
    dx = pion.x - osLadowiska.x; dy = pion.y - osLadowiska.y; dz = pion.z - osLadowiska.z;
    bok = (R + PODSTAWA) * (1 - smooth(3, 15, R * Math.sqrt(dx * dx + dy * dy + dz * dz)));
    gora = Math.min(STROP, h) - PODSTAWA;
  }
  const w = 1 - smooth(STROP, STROP + 5, h);
  out.set((pion.x * gora + dx * bok) * w, (pion.y * gora + dy * bok) * w, (pion.z * gora + dz * bok) * w, odOsi);
}

function fronty(p, dir) {
  const pole = vec4(0).toVar();
  pole.assign(vec4(dir, 0));
  for (const { os, wschod, skret, promien } of NIZE) {
    const n = vec3(...os);
    const r2 = dot(dir.sub(n), dir.sub(n)).div(promien * promien).toVar();
    If(r2.lessThan(1), () => {
      const r = sqrt(max(r2, 0)).toVar();
      const zasieg = odw(smoothstep(0.08, 1, r));
      const zawirowanie = n3(p, dir.mul(17.5)).gba.sub(0.5);
      const kat = odw(r).pow2().mul(5.5).mul(skret);
      const styczna = dir.sub(n.mul(dot(dir, n)));
      const w = dir.add(styczna.mul(cos(kat).sub(1))).add(cross(n, dir).mul(sin(kat)))
        .add(zawirowanie.mul(zasieg.mul(0.032)));
      let rdzen = odw(smoothstep(0.054, 0.68, r)).mul(0.84);
      // Dwa pasma opadowe zawijają się w tym samym polu co front. Liczymy
      // kierunek przez rzut na styczną, bez szwu kąta po drugiej stronie oka.
      const ramie = dot(w, vec3(...wschod)).div(max(0.02, r.mul(promien))).pow2();
      const pasma = smoothstep(0.35, 0.91, ramie.add(zawirowanie.g.mul(0.65)));
      const brzeg = smoothstep(0.12, 0.38, r).mul(odw(smoothstep(0.61, 0.97, r)));
      rdzen = sat(rdzen.add(pasma.sub(0.41).mul(0.64).mul(brzeg)));
      pole.assign(vec4(w, rdzen));
    });
  }
  return pole;
}

// Mapa ośmiościenna. Jednotekselowy zapas przechodzi przez krawędź
// z odbiciem drugiej osi. Filtr liniowy ma sąsiada także na szwie.
const BOK = 3072;
const znak = xy => step(vec2(0), xy).mul(2).sub(1);

// Mapa wysokości jest we float32, więc sąsiednie komórki mieszamy sami.
function wysokoscGruntu(mapa, uv) {
  const { width: w, height: h } = mapa.image;
  const xy = uv.mul(vec2(w, h)).sub(0.5).toVar(), ij = ivec2(floor(xy)).toVar(), t = fract(xy).toVar();
  const c = (x, y) => textureLoad(mapa, ivec2(ij.x.add(x + w).mod(w), clamp(ij.y.add(y), 0, h - 1))).r;
  return mix(mix(c(0, 0), c(1, 0), t.x), mix(c(0, 1), c(1, 1), t.x), t.y);
}

// `globu` — { mapa: chmury modelu orbitalnego, obrot: ich wiatr [rad/s] }: ławice stoją tam, gdzie widać je z kosmosu, bez niżów silnika.
// Zamiast `mapa` może być `masa(dir)` → vec2(masa, niskie ławice) z reguł planety (`src/3d/planetaReguly/pogoda.js`).
export function mapaPogody(szum, suche, wyzyny = null, globu = null) {
  const mapa = new StorageTexture(BOK, BOK);
  mapa.name = 'Planeta 21 — fronty';
  mapa.minFilter = mapa.magFilter = LinearFilter;
  mapa.generateMipmaps = false;
  const wypiek = Fn(() => {
    const id = uvec2(instanceIndex.mod(BOK), instanceIndex.div(BOK));
    const raw = vec2(id).sub(0.5).mul(2 / (BOK - 2)).sub(1).toVar();
    const poza = step(vec2(1), raw.abs());
    const q = raw.sub(znak(raw).mul(max(raw.abs().sub(1), 0)).mul(2)).mul(vec2(1).sub(poza.yx.mul(2))).toVar();
    const y = odw(q.x.abs().add(q.y.abs())).toVar();
    const bok = q.add(znak(q).mul(min(0, y)));
    const dir = normalize(vec3(bok.x, y, bok.y)).toVar();
    const p = { n: szum };
    const niz = fronty(p, dir);
    const pos = niz.xyz.mul(2.84).toVar();
    const wir = n3(p, pos.mul(0.61)).gba.sub(0.49);
    const x = pos.add(wir.mul(0.47)).toVar();
    const a = n3(p, x), b = n3(p, x.mul(3.9).add(wir.mul(0.46)));
    const front = a.r.mul(0.76).add(b.r.mul(0.24));
    // Cień opadowy przerzedza fronty nad pustynią. Jeden wypiek dla
    // lotu, orbity i cienia, bez dodatkowego odczytu w marszu promienia.
    const uv = vec2(atan(dir.z, dir.x.negate().add(1e-12)).div(2 * Math.PI),
      atan(dir.y, length(dir.xz)).div(Math.PI).add(0.5));
    // Suche powietrze nad wnętrzem czap. Więcej wilgoci na północy,
    // gdzie pod pokrywą jest morze. Zostają fronty nad krawędzią lodu.
    const polarne = smoothstep(0.89, 0.984, dir.y.abs().add(wir.x.mul(0.087)))
      .mul(mix(0.94, 0.61, step(0, dir.y)));
    const susza = max(texture(suche, uv, float(0)).r, polarne).toVar();
    // Grunt wyższy niż podstawa chmur stałby w ławicy (wyżyny Marsa leżą 3–7 km nad morzem).
    const czysto = wyzyny ? smoothstep(...wyzyny.zakres, wysokoscGruntu(wyzyny.mapa, uv)).toVar() : null;
    if (czysto) niz.w.mulAssign(odw(czysto));
    let masa = max(niz.w.mul(1.09), smoothstep(0.414, 0.74, front.add(niz.w.mul(0.245)).sub(susza.mul(0.158))));
    if (czysto) masa = masa.mul(odw(czysto));
    const lawice = globu?.masa ? float(0).toVar() : null;
    if (lawice) {
      const w = globu.masa(dir).toVar();
      lawice.assign(w.y); masa = max(w.x.mul(0.92), w.y.mul(0.36)).toVar(); niz.w.mulAssign(0);
    } else if (globu) {
      const c = texture(globu.mapa, vec2(uv.x.fract(), uv.y), float(1)).rgb.toVar();
      // Brązowe są burze pyłowe. Rysuje je grunt, bo krople ich nie oddadzą.
      const biale = smoothstep(0.5, 0.85, c.b.div(max(c.r, 0.001)));
      // Krycie jak na globie: tam ławica jest półprzezroczysta (0,62 · maska), tu to samo wychodzi z przerw między kłębami.
      masa = max(0, dot(c, vec3(0.299, 0.587, 0.114)).mul(biale).sub(0.03)).mul(0.95).toVar();
      niz.w.mulAssign(0);
    }
    const bezLawicy = susza.mul(0.82);
    // Nad pustynią silnik nie robi ławic. Mapa globu rozstrzyga o nich sama: tam, gdzie ma chmury, pogoda między ławicą a kłębami,
    // gdzie indziej bez ławicy, bo sam jej rodzaj dodaje krycia.
    const rodzajPogody = cloudRegime(dir, szum, float(0), float(0)).x;
    let reg = globu ? mix(0.52, rodzajPogody.mul(0.2).add(0.22), smoothstep(0.02, 0.09, masa)) : mix(rodzajPogody, 0.52, czysto ? max(bezLawicy, czysto) : bezLawicy);
    if (lawice) reg = mix(reg, 0.1, lawice);
    const pole = vec4(masa, reg, niz.w, 0).toVar();
    let skupiska = skupiskaOrbity(szum, dir, rodzaj(pole, vec4(0), masa, niz.w)).sub(susza.mul(0.21));
    if (czysto) skupiska = skupiska.sub(czysto.mul(0.4));
    // Udział nieba pod kłębami ma wyjść z krycia mapy, a nie z ziarna planety: stała masa skupisk, bez chmur tam, gdzie mapa jest czysta.
    if (globu) skupiska = smoothstep(0.02, 0.09, masa).mul(0.4).toVar();
    textureStore(mapa, id, vec4(pole.rgb, skupiska));
  })().compute(BOK * BOK, [256]).setName('planeta21Fronty');
  return { mapa, wypiek, skale: skaleKlebow(szum), przeplyw: polePrzeplywu(), czyste: !!(wyzyny || globu), naMape: globu?.obrot ?? 0 };
}

function rodzaj(pole, w, ilosc, dodatkowy) {
  const auto = odw(dot(w, vec4(1)));
  const lawica = odw(smoothstep(0.18, 0.47, pole.g)).mul(odw(pole.b)).mul(auto).add(w.y);
  const burza = max(sat(pole.b.mul(1.3)), smoothstep(0.59, 0.94, pole.g).mul(mix(0.30, 0.91, pole.r))).mul(auto).add(w.z);
  return vec4(ilosc, lawica, burza, dodatkowy).toVar();
}

// Jedyny odczyt pola na próbkę. Nie ma tu końców promienia, położenia
// kamery ani wysokości obserwatora. Wiatr przesuwa pole po sferze.
function pogoda(p, dir, orbita = false) {
  const front = () => pogodaFrontu(p, dir, orbita);
  return p.zmiana?.pogoda ? p.zmiana.pogoda(dir, front, p) : front();
}

function polePogody(p, dir) {
  const v = p.bezDryfu(dir).toVar();
  const q = v.xz.div(v.x.abs().add(v.y.abs()).add(v.z.abs())).toVar();
  const bok = v.y.lessThan(0).select(znak(q).mul(vec2(1).sub(q.yx.abs())), q);
  const uv = bok.mul((BOK - 2) / (2 * BOK)).add(0.5);
  return texture(p.mapa, uv).level(0).toVar();
}
/** Pole pogody z reguł (`globu.masa`) odczytane z powrotem: vec2(masa, niskie ławice). */
export function masaZReguly(p, dir) {
  const w = polePogody(p, dir), lawice = odw(smoothstep(0.13, 0.36, w.g)).toVar();
  return vec2(w.r.div(0.92).mul(odw(lawice)), lawice);
}

function pogodaFrontu(p, dir, orbita) {
  const pole = polePogody(p, dir);
  const auto = odw(dot(p.w, vec4(1)));
  const ilosc = orbita ? pole.r.mul(smoothstep(13, 30, odOsiNizu(dir).mul(p.R).add(pole.a.sub(0.5).mul(8))))
    : mix(pole.r.mul(0.26).add(0.41), pole.r.mul(0.60).add(pole.a.mul(0.65)).sub(0.14), max(pole.b, auto));
  // Zero w obu kanałach to wyżyna bez chmur. Samo małe krycie zostawia resztki kłębów.
  const czyste = p.czyste && odw(smoothstep(0, 0.04, pole.r.add(pole.a))).mul(auto).mul(0.6);
  return rodzaj(pole, p.w, czyste ? ilosc.sub(czyste) : ilosc, orbita ? pole.b.mul(auto) : pole.a);
}

function odOsiNizu(dir) {
  // Wpływ oka z deformacją kończy się przed 80 km. Każda z czterech
  // osi leży ponad 1000 km od płaszczyzn użytych do jej wyboru.
  const [a, b, c, d] = NIZE;
  const wschod = dir.y.greaterThan(0).select(vec3(...a.os), vec3(...b.os));
  const os = dir.z.lessThan(0).select(vec3(...c.os), dir.x.greaterThan(0).select(vec3(...d.os), wschod));
  return length(dir.sub(os));
}

const PODNIESIENIE_LAWICY = 1.95;
// Oba marsze przez dolne piętro liczą drogę w km. Przy zmianie liczby
// próbek ta sama kolumna powinna przepuszczać tyle samo światła.
const EKSTYNKCJA = 4.3;

// Mapa globu przy zerowej fazie wiatru. Ruch pogody i ławica nad wybranym
// miejscem są nakładane dopiero w widoku, bez ponownego wypieku po kliknięciu.
export function kolumnaPrzelotu(tex, R, dir) {
  const p = { n: tex.chmury, mapa: tex.fronty.mapa, przeplyw: tex.fronty.przeplyw, czyste: tex.fronty.czyste, naMape: tex.fronty.naMape,
    skale: tex.fronty.skale, wiatr: vec3(0), dryf: vec3(0), bezDryfu: v => v.sub(vec3(0)), w: vec4(0), rzadkie: float(1),
    R, r0: float(1 + DOL_ORBITY), grubosc: float(GRUBOSC_ORBITY) };
  const duze = pietraOrbity(p, dir, pogoda(p, dir, true)).toVar();
  const pole = pogoda(p, dir);
  const przez = float(1).toVar();
  const krok = (STROP - PODSTAWA) / 6;
  Loop(6, ({ i }) => {
    const h = float(i).add(0.5).mul(krok).add(PODSTAWA).toVar();
    const x = dir.mul(h.add(R)).toVar();
    const d = gestosc(p, 'niskie-wypiek', pole, x, h, dir, null, float(5));
    przez.mulAssign(exp(d.mul(-EKSTYNKCJA * krok)));
  });
  return vec4(duze, odw(przez).mul(odw(przez.mul(0.55))));
}

// Poniżej kilku km na piksel w dolnym piętrze widać osobne kłęby.
// Dwa przekroje w najgęstszej części profilu korzystają z tego samego
// pola co lot, z uwzględnieniem wybranej ławicy i ruchu powietrza.
export function klebyPrzelotu(p, dir, ray, mu, piksel, dalekie) {
  const alfa = float(dalekie).toVar();
  If(piksel.lessThan(3.2), () => {
    const przekroj = h => {
      const x = dir.mul(p.R).sub(ray.mul(float(h).div(max(0.18, mu)))).toVar();
      const n = normalize(x).toVar();
      return gestosc(p, 'niskie-widok', pogoda(p, n), x, float(h), n, null, piksel);
    };
    const d = przekroj(2.46).add(przekroj(3.91)).toVar();
    const przez = exp(d.mul(-1.6 * EKSTYNKCJA)).toVar();
    const filtr = smoothstep(0.08, 1.2, piksel);
    const krycie = odw(przez).mul(odw(filtr.mul(przez).mul(0.55)));
    alfa.assign(mix(krycie, dalekie, smoothstep(0.55, 3.2, piksel)));
  });
  return alfa;
}

const gruboscKolumny = pog => float(5.72).sub(pog.y.mul(3.13)).add(pog.z.mul(4.32));
// Wymuszona ławica ma własny ciągły profil z prześwitami dla promieni.
const zwartosc = (p, masa) => smoothstep(0.30, 0.88, masa).mul(odw(p.w.y)).toVar();

// Jedna funkcja gęstości dla promienia oka i światła. Kolumna burzowa ma słabszą
// zmianę w pionie, ścinanie wiatru oraz rozchodzące się pod tropopauzą kowadło.
function gestoscBazowa(p, pog, x, h, gora, krok = null, piksel = null, swiatlo = false) {
  const z = h.sub(PODSTAWA).toVar(), deck = pog.y, storm = pog.z;
  const nachylona = x.sub(gora.mul(z.mul(deck.mul(0.12).add(storm.mul(0.39)))));
  const kolumna = (p.bezWiatru ? p.bezWiatru(nachylona) : nachylona.sub(p.wiatr)).add(vec3(5.4, 1.8, 2.4)).add(vec3(0.036, 0, 0.08).mul(z)).toVar();
  // Płynna zmiana fazy na stałym promieniu sfery. Pole niesione wiatrem
  // przesuwa całą kolumnę, łącznie z jej cieniem oraz wypiekiem SDF.
  const stopa = (p.bezWiatru ? p.bezWiatru(gora.mul(p.R + 4)) : gora.mul(p.R + 4).sub(p.wiatr)).toVar();
  const wir = texture3D(p.przeplyw, stopa.div(517), float(0)).sub(0.5).toVar();
  const masa = zwartosc(p, pog.w);
  const adres = mix(kolumna, stopa, masa).add(wir.xyz.mul(49)).mul(0.017).add(vec3(0.38, 0.72, 0.13)).toVar();
  const grupa = n3(p, adres);
  const skupisko = piksel ? srednia(p, adres, grupa.r, piksel.mul(0.017 / 0.072)) : grupa.r;
  const odchylenie = skupisko.sub(0.51).toVar();
  // Przy ławicach z mapy (`naMape`) losowe skupiska tylko je strzępią, a o kryciu decyduje mapa.
  const rdzen = zwartosc(p, pog.w.add(odchylenie.mul(p.naMape ? 0.3 : 0.46)).add(wir.w.mul(p.naMape ? 0.2 : 0.29)));
  // Szerokie kopuły i mniejsze kłęby odczytujemy na stałym promieniu.
  // Zmiana wysokości próbki nie przesuwa wzoru, który wyznacza jej pułap.
  const kopula = n3(p, stopa.add(wir.yzx.mul(24)).mul(0.049).add(vec3(0.61, 0.28, 0.43)));
  const detal = piksel ? odw(smoothstep(0.06, 0.82, piksel)).toVar() : float(1);
  const podst = mix(0.481, grupa.g, detal).mul(0.55).add(0.05).add(pog.w.mul(0.32)).add(deck.mul(PODNIESIENIE_LAWICY)).toVar();
  const czubki = smoothstep(0.22, 0.82, dot(kopula.rgb, vec3(0.52, 0.32, 0.16)));
  // Szerokie wypiętrzenia na kilkanaście kilometrów. W rdzeniu wierzch
  // zależy głównie od pola na stałym promieniu, lokalne kopułki są wtórne.
  const wysokie = smoothstep(-0.19, 0.22, odchylenie.add(wir.x.mul(0.48)).add(pog.w.sub(0.91).mul(0.45))).toVar();
  const szczyt = mix(0.45, mix(czubki, wysokie, rdzen.mul(0.59)), detal).toVar();
  const grubosc = min(float(STROP - PODSTAWA).sub(podst), gruboscKolumny(pog));
  const pietro = z.sub(podst).div(grubosc.mul(mix(float(0.54).add(storm.mul(0.12)), 1, szczyt))).toVar();
  const profil = smoothstep(-0.02, 0.118, pietro).mul(odw(smoothstep(0.54, 1, pietro))).toVar();
  // Znamy już dokładny pułap tej kopuły. Nad nim lub pod podstawą
  // odczyty kłębu, jego erozji i średnich nie mogą wpłynąć na gęstość.
  const wynik = float(0).toVar();
  const wypelnij = () => {
    const q = kolumna.add(wir.zxy.mul(29)).mul(0.072).add(grupa.gba.sub(0.5).mul(0.23)).toVar();
    const klab = n3(p, q);
    const kleby = piksel ? srednia(p, q, klab.r, piksel) : klab.r;
    // Przekrój oka rozszerza się ku górze. Kierunek pochodzi z bieżącej próbki.
    const odOsi = p.tylkoLawica ? float(60) : odOsiNizu(gora).mul(p.R).sub(z.mul(0.63)).add(grupa.g.sub(0.5).mul(7))
      .add(kopula.g.sub(0.48).mul(5.3)).sub(klab.r.sub(0.52).mul(3)).toVar();
    const sciana = odw(smoothstep(24, 49, odOsi)).mul(float(0.25).sub(smoothstep(5, 9.5, z).mul(0.14)))
      .sub(odw(smoothstep(8, 24, odOsi)).mul(0.91));
    const kowadlo = storm.mul(smoothstep(0.56, 0.88, pietro));
    const g = piksel ? mix(klab.g, 0.481, smoothstep(0.04, 0.32, piksel)) : klab.g;
    const ladnie = odw(smoothstep(0.18, 0.74, max(deck, storm))).mul(odw(smoothstep(0.50, 0.88, pog.x)));
    // We wnętrzu dużej formacji drobne kłęby rzeźbią powierzchnię.
    // Na obrzeżu nadal mogą rozdzielić się aż do podstawy. Skupiska i wir
    // łamią linię brzegu między tekselami mapy, niezależnie od kamery.
    const drobne = kleby.mul(0.76).add(g.mul(0.24)).toVar();
    const luzne = drobne.add(skupisko.sub(0.47).mul(p.naMape ? 0.38 : 0.72)).add(wir.w.mul(0.19)).add(p.naMape ? pog.x.sub(0.41).mul(0.55) : pog.x.sub(0.51).mul(0.212))
      .sub(p.rzadkie.mul(0.048).mul(ladnie))
      .add(deck.mul(0.178)).sub(storm.mul(0.029)).add(p.w.z.mul(0.024));
    const zwarte = float(0.775).add(wysokie.mul(0.115)).add(odchylenie.mul(0.28))
      .add(wir.w.mul(0.115)).add(drobne.sub(0.51).mul(0.225));
    const sygnal = mix(luzne, zwarte, rdzen)
      .add(sciana.mul(odw(dot(p.w, vec4(1)))))
      .add(kowadlo.mul(0.07))
      .sub(max(0, pietro).mul(float(0.192).sub(storm.mul(0.064)).sub(deck.mul(0.073))))
      .sub(smoothstep(0.44, 1.07, pietro).pow2().mul(float(0.35).add(klab.b.sub(0.48).mul(-0.84).mul(detal)
        .mul(odw(rdzen.mul(0.62)))))).toVar();
    if (krok) {
      // Narastająca erozja brzegu. Małe zawirowania zostają tylko na skórze kłębu.
      If(sygnal.greaterThan(0.405).and(sygnal.lessThan(0.86)), () => {
        const adres = q.mul(3.96).add(klab.gba.mul(0.18)).sub(p.wiatr.mul(0.052)).toVar();
        const sredni = n3(p, adres);
        const lagodny = texture3D(p.skale, adres, float(0)).toVar();
        const filtr = mix(lagodny.r, lagodny.g, smoothstep(0.28, 0.56, krok));
        const erozja = mix(sredni.r, filtr, smoothstep(0.10, 0.32, krok)).sub(0.52).mul(0.46).toVar();
        If(krok.lessThan(0.48), () => {
          const uv = q.mul(13.73).add(sredni.gba.mul(0.12)).sub(p.wiatr.mul(0.19));
          const brzeg = texture3D(p.skale, uv, float(0)).toVar();
          const krawedz = mix(brzeg.r, brzeg.g, smoothstep(0.15, 0.31, krok));
          erozja.addAssign(krawedz.sub(0.51).mul(0.23).mul(odw(smoothstep(0.14, 0.48, krok))));
        });
        const waga = smoothstep(0.405, 0.48, sygnal).mul(odw(smoothstep(0.77, 0.86, sygnal)))
          .mul(odw(rdzen.mul(0.61)));
        sygnal.addAssign(erozja.mul(waga));
      });
    }
    const filtr = krok ? min(0.078, krok.mul(0.15)) : float(0.067);
    const oko = odw(smoothstep(30, 55, odOsi)).mul(odw(dot(p.w, vec4(1)))).toVar();
    const szer = filtr.add(oko.mul(0.034));
    // Przybliżenie udziału zajętej powierzchni. Im więcej usuniętej
    // wariancji, tym szersza dystrybuanta progu krycia.
    const brak = piksel ? smoothstep(0.014, 0.145, piksel).mul(0.036).add(smoothstep(0.10, 0.29, piksel).mul(0.050))
      .add(smoothstep(0.22, 0.80, piksel).mul(0.069)).add(smoothstep(0.8, 2.8, piksel).mul(0.069)) : float(0);
    const korekta = brak.mul(odw(rdzen.mul(0.68)));
    const pas = szer.add(korekta);
    const s = sygnal.sub(korekta.mul(float(0.385).sub(ladnie.mul(p.rzadkie.mul(0.066).add(0.15)))));
    const masaKropel = smoothstep(float(0.588).sub(pas), pas.add(0.664), s).mul(profil).mul(odw(oko.mul(0.25)));
    wynik.assign(p.zmiana?.krople ? masaKropel.mul(p.zmiana.krople(gora, klab, p.tylkoLawica)) : masaKropel);
  };
  // W locie przez ślad zakres jest powiększony o pionowy transport
  // gazu. Po przesunięciu pomijamy odczyty również w promieniu światła.
  if (swiatlo && (!p.zmiana || p.zmiana.siatkaSwiatla) && !krok) wypelnij();
  else If(profil.greaterThan(0), wypelnij);
  return wynik;
}

// Granice profilu z ekstremów kanałów tekstury, z zapasem na spód kopuły.
function wZasiegu(pog, h, piksel = null, zapas = 0) {
  const baza = pog.w.mul(0.32).add(pog.y.mul(PODNIESIENIE_LAWICY)).add(PODSTAWA + 0.05).toVar();
  // Po uśrednieniu drobnicy zawężają się oba przedziały. Liczymy kres
  // z tych samych współczynników co podst i szczyt w gestoscBazowa.
  const filtr = piksel ? smoothstep(0.06, 0.82, piksel).toVar() : float(0);
  const dol = baza.add(filtr.mul(0.481 * 0.55));
  const goraBazy = baza.add(0.55).sub(filtr.mul(0.519 * 0.55));
  const grubosc = gruboscKolumny(pog).mul(odw(filtr.mul(0.55).mul(float(0.46).sub(pog.z.mul(0.12))))).toVar();
  const wys = zapas ? h.add(zapas) : h;
  const nis = zapas ? h.sub(zapas) : h;
  return wys.greaterThan(dol.sub(grubosc.mul(0.02))).and(nis.lessThan(goraBazy.add(grubosc))).and(nis.lessThan(STROP));
}

// Poszerzamy profil wyłącznie w pobliżu zaburzenia. Pozostałe kilometry
// marszu zachowują zwykłe odrzucanie pustej przestrzeni.
function zapasPola(zmiana, x) {
  const z = zmiana?.pionowyZasieg || 0;
  return z && zmiana.obejmuje ? zmiana.obejmuje(x).select(z, 0) : z;
}

function gestosc(p, odczyt, pog, x, h, gora, krok = null, piksel = null) {
  if (p.zmiana?.przeplyw) {
    const zapas = zapasPola(p.zmiana, x);
    const probka = () => gestoscChmur(p, x, (zrodlo, krople) => {
      const odczytaj = () => {
        const wysokosc = zapas ? h.add(dot(zrodlo.sub(x), gora)).toVar() : h;
        return gestoscBazowa(p, pog, zrodlo, wysokosc, normalize(zrodlo).toVar(), krok, piksel, odczyt === 'slonce');
      };
      // W rdzeniu wyrwy transport daje dokładnie zerowy mnożnik gęstości.
      if (!p.zmiana.osLadowiska && !p.zmiana.obejmuje) return odczytaj();
      const baza = float(0).toVar();
      If(krople.greaterThan(0), () => { baza.assign(odczytaj()); });
      return baza;
    }, odczyt);
    if ((!zapas && !p.zmiana.poziomy) || odczyt === 'widok') return probka();
    const wynik = float(0).toVar();
    If(wZasiegu(pog, h, piksel, zapas), () => { wynik.assign(probka()); });
    return wynik;
  }
  // W widoku ten sam test poprzedza też oświetlenie. Lokalna zmiana
  // może wypełnić również pustą przestrzeń.
  if (!p.zmiana && odczyt !== 'widok') {
    const wynik = float(0).toVar();
    If(wZasiegu(pog, h, piksel), () => {
      wynik.assign(gestoscBazowa(p, pog, x, h, gora, krok, piksel, odczyt === 'slonce'));
    });
    return gestoscChmur(p, x, wynik, odczyt);
  }
  return gestoscChmur(p, x, gestoscBazowa(p, pog, x, h, gora, krok, piksel, odczyt === 'slonce'), odczyt);
}

export function lokalneChmury(tex, u, R) {
  return przygotujSdf(u, R, PODSTAWA, STROP, () => parametry(tex, u, R),
    (p, x, h, pion) => gestoscBazowa(p, pogoda(p, pion), x, h, pion, float(0.32)));
}

/** Pole kropel dla światła i cienia. Strona może rozsunąć chmury w obrazie, a Słońce dalej przechodzi przez pełną pogodę. */
const doSwiatla = p => Object.assign(p, { doSwiatla: true });

export function przeswity(tex, u, R) {
  return mapaSwiatla(u, R, () => doSwiatla(parametry(tex, u, R)),
    (p, x, h, pion) => gestosc(p, 'przeswity', pogoda(p, pion), x, h, pion));
}

// Szerokość piksela na warstwie w km przy pionowym polu widzenia 51°.
const stopaPiksela = (dystans, wysokoscPx = screenSize.y) => dystans.mul(2 * Math.tan(51 * Math.PI / 360)).div(wysokoscPx);

// Cień na gruncie sięga tylko do stropu. Kierunek jest ten sam co w oświetleniu
// stoków. Próbki za górą lub pod szczytem nie zacieniają odsłoniętego wierzchołka.
export function cienChmur(tex, u, R, dir, h, slonce, wysokoscPx) {
  const cien = float(1).toVar();
  If(u.obloki.greaterThan(0).and(slonce.greaterThan(0.015)).and(u.pogoda.w.lessThan(1)), () => {
    const p = doSwiatla(parametry(tex, u, R));
    const start = dir.mul(h.add(R)).toVar();
    const pion = max(slonce, 0.12);
    const zaslona = float(0).toVar(), lokalna = float(0).toVar();
    const blisko = cienPrzeswitow(tex.swiatlo, u, R, dir, h, lokalna);
    const piksel = stopaPiksela(max(0, u.wys.add(u.baza).mul(0.001).sub(4)), wysokoscPx).toVar();
    // Nawet poza zmienionym obszarem światło mogło przez niego przejść.
    // W opcjonalnym grafie liczymy cień z bieżącego pola.
    const w = tex.sdf && !p.zmiana ? cienSdf(tex.sdf, p, start, h, pion, zaslona) : float(0);
    If(w.lessThan(1).and(blisko.lessThan(1)), () => {
      const od = max(h, PODSTAWA);
      const liczba = mix(6, 3, p.lekko).toVar();
      const krok = max(0, float(STROP).sub(od)).div(liczba).toVar();
      const tau = float(0).toVar();
      Loop(int(liczba), ({ i }) => {
        const dh = float(i).add(0.5).mul(krok);
        const x = start.add(p.slonce.mul(od.sub(h).add(dh).div(pion))).toVar();
        const gora = normalize(x).toVar();
        tau.addAssign(gestosc(p, 'grunt', pogoda(p, gora), x, length(x).sub(R), gora, null, piksel));
        if (!p.zmiana || p.zmiana.siatkaSwiatla) If(tau.mul(krok).greaterThan(3.6), () => { Break(); });
      });
      zaslona.assign(mix(odw(exp(tau.mul(krok).mul(-2.3))), zaslona, w));
    });
    If(p.dal.greaterThan(0).and(zaslona.lessThan(1)), () => {
      const duze = cienOrbity(p, start, pogoda).toVar();
      zaslona.addAssign(odw(zaslona).mul(duze).mul(p.dal));
    });
    const zacienienie = mix(zaslona.mul(0.77), lokalna.mul(0.94), blisko);
    cien.assign(odw(zacienienie.mul(smoothstep(0.015, 0.18, slonce)).mul(u.obloki)));
  });
  return cien;
}

// Nieregularne płaty. Zbyt duże rozciągnięcie drobnego szumu po odgięciu
// współrzędnych tworzy długie, równoległe prążki.
export function pierzaste(p, punkt, ray, odleglosc) {
  const dir = normalize(punkt).toVar();
  // Szerokie pasma są nieruchome na sferze. Przy zbliżeniu dodajemy
  // miejscową różnicę względem średniej zamiast zmieniać mapę pasm.
  const pas = cloudRegime(dir, p.n, p.czas, float(0)).yzw.sub(0.5).toVar();
  const q = dir.add(pas.mul(0.044)).mul(vec3(3.5, 21, 3.5)).sub(p.wiatr.mul(0.001)).toVar();
  const wstega = n3(p, q).a.mul(0.62).add(n3(p, q.mul(2.7).add(vec3(0.5, 0.2, 0.8))).a.mul(0.26))
    .add(n3(p, q.mul(7.3).add(vec3(0.1, 0.6, 0.3))).a.mul(0.12));
  const ilosc = sat(pas.x.mul(2.4).sub(0.025).add(p.w.w.mul(pas.z.add(0.23)))).toVar();
  const prog = float(0.52).sub(ilosc.mul(0.064));
  const wysokie = smoothstep(prog, prog.add(0.2), wstega).mul(smoothstep(0.03, 0.5, ilosc));
  const krycie = wysokie.mul(float(1.48).sub(p.w.w.mul(0.85)))
    .add(smoothstep(0.36, 0.57, wstega).mul(p.w.w.mul(0.25).add(0.036))).toVar();
  const detal = odw(smoothstep(0.11, 1.7, stopaPiksela(odleglosc, p.wysokoscPx))).toVar();
  If(detal.greaterThan(0).and(krycie.greaterThan(0)), () => {
    const x = dir.mul(p.R + PIETRO_WYSOKIE).sub(p.wiatr.mul(2.65)).toVar();
    const wir = n3(p, x.mul(0.003)).gba.sub(0.5);
    const a = n3(p, x.mul(vec3(0.0042, 0.009, 0.0042)).add(wir.mul(0.38)));
    const b = n3(p, x.mul(vec3(0.016, 0.028, 0.014)).add(a.gba.mul(0.18)));
    const c = n3(p, x.mul(0.067).add(b.gba.mul(0.23)));
    const plat = a.r.mul(0.51).add(b.a.mul(0.31)).add(c.r.mul(0.18));
    krycie.mulAssign(max(0, plat.sub(0.51).mul(8).mul(detal).add(1)));
  });
  const cos = max(0.28, dot(dir, ray).abs());
  const cienka = gestoscChmur(p, dir.mul(p.R + PIETRO_WYSOKIE), krycie, 'pierzaste');
  const aC = odw(exp(cienka.mul(float(-0.105).sub(p.w.w.mul(0.62))).div(cos)))
    .mul(smoothstep(0.05, 0.26, dot(dir, ray).abs()));
  const sun = dot(dir, p.slonce);
  const barwa = mix(vec3(1.4, 0.56, 0.26), barwaProfilu(p.barwy?.pierzaste, [1.24, 1.32, 1.5]), smoothstep(-0.04, 0.32, sun));
  return vec4(mix(vec3(0.029, 0.047, 0.094), barwa, smoothstep(-0.105, 0.13, sun)), aC).toVar();
}

// Oświetlenie kierunkowe i wielokrotne rozpraszanie w przybliżeniu. Więcej próbek
// blisko brzegu kłębu, ostatnia wykrywa duże wieże na drodze ku słońcu.
function gruboscOptyczna(p, x, mu, pole) {
  const tau = float(0).toVar();
  // Po zachodzie chłodne światło z przeciwnej strony modeluje kontur chmur.
  const noc = odw(smoothstep(-0.21, -0.07, mu)).toVar();
  const znak = odw(noc.mul(2));
  const probka = dl => {
    const q = x.add(p.slonce.mul(znak.mul(dl))).toVar();
    const pion = normalize(q).toVar();
    const d = gestosc(p, 'slonce', pogoda(p, pion), q, length(q).sub(p.R), pion, dl < 0.2 ? float(0.18) : null);
    tau.addAssign(d.mul(0.57 + dl * 2.25));
  };
  probka(0.11);
  const dalsze = () => {
    probka(0.63);
    If(p.lekko.lessThan(0.5), () => { probka(2.28); });
  };
  if (pole) {
    const zBliska = tau.mul(1.38).add(pole.cien.mul(1.35)).toVar();
    If(pole.w.lessThan(1), dalsze);
    tau.assign(mix(tau, zBliska, pole.w));
  } else dalsze();
  return tau;
}

const transmisjaSlonca = tau => exp(tau.mul(-2.6)).mul(0.94).add(exp(tau.mul(-0.31)).mul(0.06));

// W środku gęstej chmury tysiące bliskich promieni pytają o to samo
// rozproszone światło. Liczymy je raz w węzłach nieruchomych względem
// planety. Z kamerą przesuwa się tylko okno, co pełne komórki.
// Zawartość powstaje od nowa co klatkę z tej samej gęstości i pogody.
const BOK_CIENIA = 80, KROK_CIENIA = 0.078125;
export function siatkaSwiatla(tex, u, R) {
  const mapa = new Storage3DTexture(BOK_CIENIA, BOK_CIENIA, BOK_CIENIA);
  mapa.name = 'Planeta 21 — światło wewnątrz chmury';
  mapa.type = HalfFloatType;
  mapa.minFilter = mapa.magFilter = LinearFilter;
  mapa.generateMipmaps = false;
  const baza = uniform(new Vector3());
  const jadro = Fn(() => {
    const p = parametry(tex, u, R);
    const i = instanceIndex;
    const id = ivec3(i.mod(BOK_CIENIA), i.div(BOK_CIENIA).mod(BOK_CIENIA), i.div(BOK_CIENIA ** 2)).toVar();
    const x = vec3(id).add(baza).mul(KROK_CIENIA).toVar();
    const t = transmisjaSlonca(gruboscOptyczna(p, x, dot(normalize(x), p.slonce), null)).toVar();
    textureStore(mapa, id, vec4(t, t.pow2(), 0, 0));
  })().compute(BOK_CIENIA ** 3, [64]).setName('atlasBliskieSwiatlo');
  const waga = uniform(0);
  function ustaw(h) {
    waga.value = smooth(500, 1400, h) * (1 - smooth(11000, 12000, h));
    if (!waga.value) return false;
    // Przy zejściu jasne sklepienie chmury jest przed okiem. Przesuwamy
    // środek okna w głąb kadru. Obrót nie obraca osi ani fazy siatki.
    const os = u.wycinki.kadr.os;
    const przed = 0.45 + 2.5 * smooth(4500, 9650, h);
    baza.value.copy(u.Z.value).multiplyScalar(R + h * 0.001 + os.z * przed)
      .addScaledVector(u.E.value, os.x * przed).addScaledVector(u.N.value, os.y * przed)
      .divideScalar(KROK_CIENIA).floor().addScalar(-BOK_CIENIA / 2);
    return true;
  }
  return { mapa, jadro, baza, waga, ustaw };
}

function przepuszczalnosc(p, x, mu, faza, pole) {
  const a = p.siatkaSwiatla;
  const pelna = () => transmisjaSlonca(gruboscOptyczna(p, x, mu, pole)).toVar();
  if (!a || pole || (p.zmiana && !p.zmiana.siatkaSwiatla)) return pelna();
  // Z interpolacji T i T² dostajemy wariancję ośmiu sąsiadów. W prześwitach,
  // na obwódce pod Słońce i przy dużych różnicach liczymy pełny promień.
  const waga = float(0).toVar(), wynik = float(0).toVar();
  If(a.waga.greaterThan(0).and(faza.lessThan(1.42)), () => {
    const uv = x.div(KROK_CIENIA).sub(a.baza).add(0.5).div(BOK_CIENIA).toVar();
    const bok = uv.sub(0.5).abs().toVar();
    const odl = max(max(bok.x, bok.y), bok.z).toVar();
    If(odl.lessThan(0.48), () => {
      const t = texture3D(a.mapa, uv, float(0)).xy.toVar();
      const jednolite = odw(smoothstep(0.000038, 0.000076, t.y.sub(t.x.pow2())));
      const ciemne = odw(smoothstep(0.13, 0.1625, t.x));
      const skraj = odw(smoothstep(0.42, 0.48, odl));
      wynik.assign(t.x);
      waga.assign(skraj.mul(ciemne.mul(jednolite)).mul(odw(smoothstep(1.19, 1.42, faza))).mul(a.waga));
    });
  });
  If(waga.lessThan(1), () => { wynik.assign(mix(pelna(), wynik, waga)); });
  return wynik;
}

function swiatlo(p, pog, x, h, mu, faza, zenit, pole) {
  const przelot = przepuszczalnosc(p, x, mu, faza, pole);
  const niebo = pole ? mix(1, pole.niebo, pole.w) : float(1);
  const noc = odw(smoothstep(-0.21, -0.07, mu));
  const wysokosc = sat(h.sub(PODSTAWA).div(float(4.2).add(pog.z.mul(5)).sub(pog.y.mul(2))));
  const ambient = mix(barwaProfilu(p.barwy?.spod, [0.035, 0.059, 0.124]), barwaProfilu(p.barwy?.wierzch, [0.163, 0.243, 0.406]), wysokosc)
    .mul(float(0.82).add(zenit.mul(0.16))).mul(odw(pog.z.mul(0.43))).mul(odw(p.w.z.mul(0.29)));
  const cieplo = mix(vec3(1.48, 0.34, 0.13), vec3(1.12, 0.951, 0.79), smoothstep(-0.022, 0.42, mu));
  const dzien = smoothstep(-0.105, 0.19, mu);
  // Ławica wisi 2 km wyżej niż kłęby, więc miejsce w chmurze liczy się od jej własnej podstawy.
  const wChmurze = p.barwy?.noc ? sat(h.sub(PODSTAWA).sub(pog.y.mul(PODNIESIENIE_LAWICY)).div(gruboscKolumny(pog).mul(0.62))).toVar() : wysokosc;
  // Nocą kształt daje wysokość: wypiętrzone wierzchołki są szare od księżyca, a w dolinach między nimi prześwituje łuna miasta spod chmury.
  const zGory = barwaProfilu(p.barwy?.noc?.ksiezyc, [0.03, 0.052, 0.105]).mul(przelot).mul(noc), ksiezyc = p.barwy?.noc ? zGory.mul(wChmurze.mul(1.15).add(0.12)) : zGory;
  const luna = lunaChmury(p, normalize(x), noc, odw(wChmurze)), zNieba = p.barwy?.noc ? ambient.mul(mix(vec3(1), vec3(...p.barwy.noc.niebo), noc)) : ambient;
  const nocne = zNieba.mul(niebo.mul(0.48).add(0.52)).mul(dzien.mul(0.94).add(0.075)).add(ksiezyc);
  return (luna ? nocne.add(luna) : nocne)
    .add(cieplo.mul(przelot).mul(faza).mul(smoothstep(-0.072, 0.09, mu)).mul(odw(p.w.z.mul(0.27))));
}

// Waga wspólna dla kroku marszu i filtra sąsiadów. Współrzędne
// względne w km, d prowadzi od oka do środka Atlasa.
export function blaskSladu(kadlub, d, ray, cosS, pion) {
  const doOsi = d.sub(ray.mul(max(0,dot(ray,d)))).toVar();
  const blisko = odw(smoothstep(3.24, 6.25, dot(doOsi,doOsi)));
  return kadlub.w.mul(blisko).mul(smoothstep(0.2,0.54,cosS)).mul(smoothstep(-0.15,0.2,pion)).toVar();
}

function objetosc(p, ray, o, start, koniec, dystans, R, wynik, oko, sdf, powietrzeDo, zapis = false, granice = null) {
  const ponad = smoothstep(12, 72, oko).toVar();
  const zasieg = mix(44, 480, ponad.mul(smoothstep(28, 140, start))).toVar();
  const odcinek = min(min(dystans, koniec).sub(start), zasieg).toVar();
  const gora = normalize(o.add(ray.mul(start))).toVar();
  const mu = dot(gora, p.slonce).toVar();
  const zenit = max(0, dot(ray, gora).negate());
  const cosS = max(0, dot(ray, p.slonce));
  const faza = float(1.12).add(pow(cosS, 5).mul(0.58)).add(pow(cosS, 48).mul(4.6))
    .add(pow(cosS, 13).mul(1.7)).add(pow(cosS, 132).mul(20)).toVar();
  const kolor = vec3(0).toVar(), przez = float(1).toVar(), odlegle = float(0).toVar();
  const zmierzch = odw(smoothstep(0.015, 0.3, mu));
  const powietrze = mix(barwaProfilu(p.barwy?.noc?.powietrze, [0.009, 0.018, 0.043]),
    mix(barwaProfilu(p.barwy?.powietrze, [0.215, 0.396, 0.694]), barwaProfilu(p.barwy?.zmierzch, [0.61, 0.24, 0.17]), zmierzch),
    smoothstep(-0.22, 0.19, mu)).toVar();
  const mgla = odw(smoothstep(9, 29, oko)).mul(-0.016);
  const odOsi = p.fazaChmur.w;
  const wOku = odw(smoothstep(1, 16, odOsi)).mul(odw(dot(p.w, vec4(1)))).toVar();
  const zajety = zajetyOdcinek(p, o, ray, start, odcinek);
  const pustka = min(odcinek, max(0, float(10).sub(odOsi).sub(start)).mul(wOku));
  const pomin = (zajety ? zajety.select(0, pustka) : pustka).toVar();
  // Przy zejściu celujemy w stałe wysokości. Ograniczamy długość kroku
  // po skosie bez załamania na styku kierunków. W oku dłużej trzymamy
  // rzut względem osi wiru, bo widoczna jest dopiero daleka ściana.
  const nad = smoothstep(wOku.mul(0.26), wOku.mul(0.24).add(0.42), zenit).toVar();
  const liczbaPieter = mix(48, 24, p.lekko).toVar();
  const dh = float(STROP - PODSTAWA).div(liczbaPieter).toVar();
  const bok = dh.div(0.64);
  const lagodneMaksimum = (a, b, r) => max(a, b).add(max(0, float(r).sub(a.sub(b).abs())).pow2().div(4 * r));
  const skos = lagodneMaksimum(zenit, 0.64, 0.21);
  const krok = dh.div(skos).toVar();
  const piksel = start.div(p.wysokoscPx ?? screenSize.y).toVar();
  const granica = float(0).toVar();
  // Od dołu punkt wejścia w powłokę ucieka przy horyzoncie. Dodajemy
  // pominiętą drogę do fazy, żeby przesuwać się po tej samej siatce.
  // W locie bez lądowiska szacujemy przesunięcie z samej wysokości,
  // ograniczając wzmocnienie przy płaskim kącie patrzenia.
  const ladowanie = p.zmiana?.osLadowiska;
  let fazaKm = dot(p.fazaChmur.xyz, ray).add(start.mul(step(oko, PODSTAWA)));
  if (!ladowanie) {
    const nachylenie = lagodneMaksimum(dot(ray, gora), 0.26, 0.075);
    fazaKm = fazaKm.sub(max(0, float(PODSTAWA).sub(oko)).div(nachylenie));
  }
  const poziom = float(ladowanie ? PODSTAWA : (STROP + PODSTAWA) * 0.5).sub(clamp(oko, PODSTAWA, STROP)).div(dh);
  const fazaKroku = mix(fazaKm.div(bok), poziom, nad);
  granica.assign(pomin.add(odw(fract(fazaKroku.add(pomin.div(krok)))).mul(krok)));
  const ostatni = float(0).toVar();
  ostatni.assign(pomin);
  // Dzielimy tylko bliskie komórki. Krótsza część zanika płynnie do
  // zera, dalsze przedziały nie przesuwają się przy zmianie szczegółu.
  const sciana = odw(smoothstep(23, 50, odOsi)).mul(odw(dot(p.w, vec4(1)))).toVar();
  const blisko = mix(7, 29, sciana).toVar();
  const gesty = max(0, blisko.add(6).sub(start));
  const liczba = min(odcinek, 44).add(min(odcinek, gesty)).add(max(0, odcinek.sub(44)).mul(0.125)).div(krok).add(5).toVar();
  // Na ostrym brzegu nie ma sąsiedniej próbki do pary. Dzielimy dalsze
  // komórki na tym samym promieniu. Zachowujemy granice i skalę filtra.
  const para = p.dokladnaPara;
  const kadlub = p.zmiana?.oknoOplywu;
  const blask = kadlub ? blaskSladu(kadlub, kadlub.xyz.sub(o), ray, cosS, dot(ray,gora)) : null;
  let limit = para ? liczba.mul(2) : liczba;
  if (kadlub) limit = limit.mul(blask.greaterThan(0).select(2,1));
  Loop(int(limit), () => {
    const bliskie = odw(smoothstep(blisko, blisko.add(6), start.add(granica))).mul(0.5).toVar();
    const filtr = max(krok.mul(odw(bliskie)), piksel).toVar();
    const podzial = para ? mix(bliskie, 0.5, para).toVar() : bliskie;
    const polowa = granica.sub(krok.mul(podzial)).toVar();
    // AGENT: Nie wyznaczaj końca komórki porównaniem wyniku mix
    // z granicą. Zaokrąglenie o jeden ulp zatrzymywało marsz na tej samej ścianie.
    const caly = max(step(polowa, ostatni.add(0.0001)), step(podzial, 0.0001)).toVar();
    const nominalny = min(odcinek, caly.greaterThan(0).select(granica, polowa)).toVar();
    // Krótkie kroki tylko przy kadłubie pod światło. Każdy podział
    // zachowuje obie granice, więc w locie nie rusza dalszych próbek.
    if (kadlub) {
      If(blask.greaterThan(0), () => {
        const d = o.add(ray.mul(start.add(nominalny))).sub(kadlub.xyz).toVar();
        const silny = odw(smoothstep(2.56,6.25,dot(d,d))).mul(blask).toVar();
        const druga = caly.greaterThan(0).and(podzial.greaterThan(0.0001));
        const od = max(pomin, druga.select(polowa,granica.sub(krok))).toVar();
        const pol = mix(nominalny,od,silny.mul(0.5)).toVar();
        If(ostatni.add(0.0001).lessThan(pol).and(pol.add(0.0001).lessThan(nominalny)), () => {
          nominalny.assign(pol);
          caly.assign(0);
        });
        filtr.assign(max(filtr.mul(odw(silny.mul(0.5))),piksel));
      });
    }
    const dt = nominalny.sub(ostatni).toVar();
    const srodek = start.add(ostatni.add(nominalny).mul(0.5));
    // Dwa sąsiednie promienie próbkują ćwiartki tego samego przedziału.
    // Przesunięcie nie wpływa na długość ani położenie dalszych kroków.
    const t = (p.fazaPary ? srodek.add(p.fazaPary.mul(dt)) : srodek).toVar();
    ostatni.assign(nominalny);
    granica.addAssign(krok.mul(mix(1, 8, step(44, nominalny))).mul(caly));
    const punkt = o.add(ray.mul(t)).toVar();
    const h = length(punkt).sub(R).toVar();
    const pole = sdf ? probkaSdf(sdf, punkt, h, t, zajety) : null;
    const pion = normalize(punkt).toVar();
    const lokalna = pogoda(p, pion);
    // Zapas obejmuje pionowy transport kropel w pobliżu kadłuba.
    const zapas = zapasPola(p.zmiana, punkt);
    const wProfilu = (zapas ? h.add(zapas) : h).greaterThan(PODSTAWA).and(wZasiegu(lokalna, h, null, zapas));
    const wWarstwie = zajety && !zapas && !p.zmiana.poziomy ? wProfilu.or(zajety) : wProfilu;
    If(pole ? wWarstwie.and(pole.maska.greaterThan(0)) : wWarstwie, () => {
      const d = gestosc(p, 'widok', lokalna, punkt, h, pion, filtr).mul(pole ? pole.maska : 1);
      If(d.greaterThan(0.001), () => {
        if (granice) {
          granice.x.assign(min(granice.x, start.add(nominalny).sub(dt)));
          granice.y.assign(start.add(nominalny));
        }
        const tr = exp(d.mul(dt).mul(-EKSTYNKCJA).mul(odw(smoothstep(0.76, 1, nominalny.div(zasieg))))).toVar();
        const rozproszone = swiatlo(p, lokalna, punkt, h, dot(pion, p.slonce), faza, zenit, p.zmiana ? null : pole);
        const barwa = mix(powietrze, rozproszone.mul(przez.mul(tr.add(1)).mul(0.295).add(0.41)), exp(t.mul(mgla)));
        const udzial = przez.mul(odw(tr)).toVar();
        if (p.profilOka) p.profilOka.dodaj(start.add(nominalny).sub(dt), dt, udzial);
        kolor.addAssign(barwa.mul(udzial));
        // Średnia droga w czystym powietrzu ważona tym, ile światła
        // zatrzymała dana próbka. Cienki strzęp nie ucina całej smugi.
        if (zapis) powietrzeDo.addAssign(min(ZASIEG_SMUG, t).mul(udzial));
        else powietrzeDo.subAssign(max(0, min(ZASIEG_SMUG, dystans).sub(t)).mul(udzial));
        odlegle.addAssign(smoothstep(15, 48, t).mul(udzial));
        przez.mulAssign(tr);
      });
    });
    If(przez.lessThan(0.017).or(nominalny.greaterThanEqual(odcinek)), () => { Break(); });
    if (pole) {
      // Skok kończy się na pełnej granicy, również przy podziale komórki.
      If(pole.skok.greaterThan(krok), () => {
        const doKm = min(44, t.add(pole.skok)).sub(start).toVar();
        If(doKm.greaterThanEqual(odcinek), () => { Break(); });
        const n = max(0, floor(doKm.sub(granica).div(krok)).add(1)).toVar();
        If(n.greaterThan(0), () => {
          granica.addAssign(n.mul(krok));
          ostatni.assign(granica.sub(krok));
        });
      });
    }
  });
  // Próg wcześniejszego wyjścia nie może zostawiać widocznej tarczy
  // o luminancji 40 za nieprzejrzystym kłębem.
  const transmisja = przez.mul(smoothstep(0.017, 0.078, przez)).toVar();
  // Jasna obwódka tylko na półprzezroczystym brzegu pod światło.
  const krawedz = transmisja.mul(max(0, odw(transmisja).sub(odlegle))).mul(smoothstep(-0.02, 0.18, mu))
    .mul(pow(cosS, 9).mul(6.5).add(pow(cosS, 84).mul(43)));
  const mgielka = odlegle.mul(0.8).mul(odw(smoothstep(4, 12, oko)));
  const calosc = mix(kolor, powietrze.mul(odw(transmisja)), mgielka)
    .add(wynik.mul(transmisja)).add(vec3(1, 0.79, 0.48).mul(krawedz));
  const widocznosc = odw(smoothstep(15, 58, start).mul(odw(smoothstep(8, 18, oko))));
  const w = odw(p.w.w).mul(widocznosc);
  wynik.assign(mix(wynik, calosc, w));
  return vec2(mix(1, transmisja, w), przez);
}

// Wspólna całka dla dolnego piętra z niskiej orbity. Zamiast koloru
// przechowujemy pierwszy moment odległości od wejścia i transmisję.
// Dzięki temu po interpolacji próbka do Słońca leży na promieniu piksela.
function kolumnaKlebow(p, o, ray, poczatek, dl, piksel, pelna = null) {
  // W locie Atlasa nie rozciągaj ośmiu próbek na kilkadziesiąt km.
  // Krok zależy od przecięcia z powłoką. Góra ucina tylko ostatnią
  // komórkę, więc stok nie przesuwa wcześniejszych próbek chmury.
  const dt = pelna ? max(0.68, min(60, pelna).div(40)).toVar() : dl.div(mix(8, 6, p.lekko)).toVar();
  const liczba = pelna ? dl.div(dt).toVar() : mix(8, 6, p.lekko).toVar();
  const przez = float(1).toVar(), moment = float(0).toVar();
  Loop(int(pelna ? ceil(liczba) : liczba), ({ i }) => {
    const czesc = pelna ? min(1, liczba.sub(float(i))).toVar() : float(1);
    const od = dt.mul(float(i).add(czesc.mul(0.5))).toVar();
    const punkt = o.add(ray.mul(poczatek.add(od))).toVar();
    const pion = normalize(punkt).toVar(), h = length(punkt).sub(p.R).toVar();
    const lok = pogoda(p, pion);
    const d = gestosc(p, 'niskie-widok', lok, punkt, h, pion, null, piksel);
    const tr = exp(d.mul(dt.mul(czesc)).mul(-EKSTYNKCJA)).toVar();
    moment.addAssign(od.mul(przez).mul(odw(tr)));
    przez.mulAssign(tr);
    // Dopiero poniżej progu matowego gruntu można zakończyć całkę.
    If(przez.lessThan(pelna ? 0.0007 : 0.005), () => { Break(); });
  });
  return vec2(moment, przez).toVar();
}

function niskieZOrbity(p, o, ray, poczatek, koniec, tlo, przepuszcza, grunt, kolumna = null) {
  const wynik = vec3(0).toVar();
  wynik.assign(tlo);
  const piksel = stopaPiksela(poczatek.add(7), p.wysokoscPx).toVar();
  const dl = koniec.sub(poczatek).toVar();
  If(przepuszcza.greaterThan(0.01).and(dl.greaterThan(0)).and(dl.lessThan(60)), () => {
    const probka = kolumna ? kolumna() : kolumnaKlebow(p, o, ray, poczatek, dl, piksel);
    const moment = probka.x, przez = probka.y;
    const masa = odw(przez).toVar();
    If(masa.greaterThan(0.001), () => {
      // Rozrzedzenie pierwszej próbki przesuwa cień płynnie do następnej.
      const punkt = o.add(ray.mul(poczatek.add(moment.div(masa)))).toVar();
      const pion = normalize(punkt).toVar();
      const q = punkt.add(p.slonce.mul(1.05)).toVar(), n = normalize(q).toVar();
      const cien = gestosc(p, 'niskie-slonce', pogoda(p, n), q, length(q).sub(p.R), n, null, piksel);
      const mu = dot(pion, p.slonce).toVar();
      const cieplo = mix(vec3(1.12, 0.39, 0.18), vec3(0.92, 0.90, 0.89), smoothstep(-0.02, 0.38, mu));
      const pog = pogoda(p, pion);
      const niebo = barwaProfilu(p.barwy?.zOrbity, [0.10, 0.17, 0.30]).mul(odw(pog.z.mul(0.42)));
      // Jedna próbka cienia zbyt mocno podkreślała pojedyncze drobne
      // kłęby. W zwartej kolumnie doświetlenie zależy też od pułapu.
      const rdzen = zwartosc(p, pog.w);
      const gora = length(punkt).sub(p.R + PODSTAWA).sub(pog.y.mul(PODNIESIENIE_LAWICY)).div(gruboscKolumny(pog));
      const dostep = mix(1, smoothstep(0.17, 0.69, gora).mul(0.68).add(0.41), rdzen);
      const rzezba = rzezbaMas(p, pion, piksel), luna = lunaChmury(p, pion, nocChmur(mu), 0.35), jasna = niebo.add(cieplo.mul(exp(cien.mul(mix(-2.8, -1.8, rdzen)))).mul(dostep))
        .mul(smoothstep(-0.10, 0.15, mu)).mul(0.81);
      const wDzien = rzezba ? jasna.mul(rzezba) : jasna, barwa = luna ? wDzien.add(luna) : wDzien;
      // Uśrednienie jasnej krawędzi nad ciemnym gruntem w przestrzeni
      // liniowej zawyża jej jasność po krzywej ACES. Korygujemy tylko
      // niepełne pokrycie, w miarę jak detal mieści się w pikselu.
      const rozmycie = smoothstep(0.08, 1.2, piksel);
      const alfa = masa.mul(odw(rozmycie.mul(przez).mul(0.55))).mul(odw(smoothstep(25, 60, dl)));
      wynik.assign(mix(tlo, barwa, alfa));
      if (grunt) grunt.assign(odw(alfa));
    });
  });
  return wynik;
}

// Przecięcia ze sferą. Różnica kwadratów promieni w postaci iloczynu zachowuje
// dokładność, gdy kamera wchodzi w warstwę.
function powloka(u, R, kier) {
  const ray = doGlobu(u, kier).toVar();
  const oko = u.wys.add(u.baza).mul(0.001).toVar();
  const o = u.Z.mul(oko.add(R)).toVar();
  const b = kier.z.mul(oko.add(R)).toVar();
  const delta = H => b.mul(b).sub(oko.sub(H).mul(oko.add(2 * R + H)));
  const d = delta(STROP).toVar(), db = delta(PODSTAWA).toVar();
  const pierw = sqrt(max(0, d)), pb = sqrt(max(0, db));
  const przed = max(0, b.negate().sub(pierw));
  const za = b.negate().add(pierw);
  const baza = b.negate().sub(pb);
  const start = oko.lessThan(PODSTAWA).select(b.negate().add(pb), przed).toVar();
  const koniec = db.greaterThan(0).and(baza.greaterThan(0)).select(min(za, baza), za).toVar();
  return { ray, oko, o, b, d, start, koniec };
}

// Górne piętro w przejściu z orbity. Głębokość gruntu ogranicza odcinek
// przed wyznaczeniem liczby i położenia próbek w chmurze.
export function calaOrbita(tex, u, R, kier, wysokoscPx, dystans) {
  const p = parametry(tex, u, R);
  p.wysokoscPx = wysokoscPx;
  const { ray, o, b } = powloka(u, R, kier);
  return brylaOrbity(p, o, ray, b, dystans, pogoda);
}

function warstwaPierzasta(p, u, R, o, oko, ray, b, dystans) {
  const cienkie = vec4(0).toVar();
  const wysokie = u.powloka.w;
  const dh = b.mul(b).sub(oko.sub(wysokie).mul(oko.add(wysokie).add(2 * R))).toVar();
  const t = b.negate().add(sqrt(max(0, dh)).mul(oko.lessThan(wysokie).select(1, -1))).toVar();
  If(dh.greaterThan(0).and(t.greaterThan(0)).and(t.lessThan(dystans)), () => {
    cienkie.assign(pierzaste(p, o.add(ray.mul(t)), ray, t));
  });
  return cienkie;
}

// Oba pasma w jednym promieniu do bieżącej powierzchni. Zachowujemy
// drogę światła osobno, bo korzystają z niej jeszcze smugi Słońca.
export function przekrojLotu(tex, u, R, kier, wysokoscPx, dystans, lokalnie, wysoko, kolumna) {
  const p = parametry(tex, u, R);
  p.wysokoscPx = wysokoscPx;
  const { ray, o, oko, b, d, start, koniec } = powloka(u, R, kier);
  const filtr = smoothstep(0.022, 0.087, stopaPiksela(start.add(7), wysokoscPx)).mul(smoothstep(15, 30, oko)).toVar();
  const wynik = vec3(0).toVar(), grunt = float(1).toVar();
  const powietrzeDo = min(ZASIEG_SMUG, dystans).toVar();
  const widoczne = start.lessThan(58).or(oko.greaterThan(8)).and(p.w.w.lessThan(1));
  If(widoczne.and(filtr.lessThan(1)).and(d.greaterThan(0)).and(min(koniec, dystans).greaterThan(start)), () => {
    lokalnie(wynik, powietrzeDo, dystans, koniec, filtr, para => {
      p.dokladnaPara = para;
      const w = objetosc(p, ray, o, start, koniec, dystans, R, wynik, oko, null, powietrzeDo);
      grunt.assign(w.x);
    }, grunt);
  });
  const dal = max(p.dal, smoothstep(155, 330, start).mul(smoothstep(80, 160, oko))).toVar();
  const duze = vec4(0, 0, 0, 1).toVar();
  If(dal.greaterThan(0).and(p.w.w.lessThan(1)), () => {
    wysoko(duze, dystans, koniec, dal, () => { duze.assign(brylaOrbity(p, o, ray, b, dystans, pogoda)); });
  });
  const przez = mix(1, duze.a, dal).toVar();
  If(filtr.greaterThan(0).and(p.w.w.lessThan(1)), () => {
    const dolna = float(1).toVar();
    const dol = niskieZOrbity(p, o, ray, start, min(koniec, dystans), vec3(0), przez, dolna, kolumna);
    wynik.assign(mix(wynik, dol, filtr));
    grunt.assign(mix(grunt, dolna, filtr));
  });
  const warstwa = duze.rgb.mul(dal).add(wynik.mul(przez)).toVar();
  const transmisja = grunt.mul(przez).toVar();
  const c = warstwaPierzasta(p, u, R, o, oko, ray, b, dystans);
  const spod = oko.lessThan(u.powloka.w);
  const kolor = warstwa.mul(spod.select(1, odw(c.a))).add(c.rgb.mul(c.a).mul(spod.select(transmisja, 1)));
  const rozproszenie = rozproszenieLotu(tex.swiatlo, u, ray, kier, oko, powietrzeDo);
  return { barwa: vec4(kolor, transmisja.mul(odw(c.a))).toVar(), powietrzeDo, rozproszenie };
}

// Ta sama całka co na gruncie, rozdzielona na światło i przepuszczalność.
// Barwę powierzchni i długość smugi znamy dopiero podczas rysowania.
export function calaPowloka(tex, u, R, kier, wysokoscPx, tylkoLawica, zapisz, zGranicami = false, siatka = null, glebia = null, fazaPary = null, profilOka = null) {
  const p = parametry(tex, u, R);
  p.wysokoscPx = wysokoscPx;
  p.tylkoLawica = tylkoLawica;
  p.siatkaSwiatla = siatka;
  p.fazaPary = fazaPary;
  p.profilOka = profilOka;
  const { ray, oko, o, d, start, koniec } = powloka(u, R, kier);
  const kolor = vec3(0).toVar(), moment = float(0).toVar(), przez = vec2(1).toVar();
  const filtr = stopaPiksela(start.add(7), wysokoscPx).toVar();
  const granice = zGranicami ? vec2(65000, 0).toVar() : null;
  If(d.greaterThan(0).and(koniec.greaterThan(start)).and(start.lessThan(58).or(oko.greaterThan(8)))
    .and(oko.lessThan(30).or(filtr.lessThan(0.088))), () => {
    przez.assign(objetosc(p, ray, o, start, koniec, koniec, R, kolor, oko, null, moment, true, granice));
  });
  const droga = vec4(moment, przez.y, granice ?? vec2(0)).toVar();
  if (glebia) {
    // Smugi Słońca kończą się na 7,8 km. Od 15 km te same dwa
    // kanały mieszczą całkę drobnych kłębów. ZW nadal opisuje
    // granice lokalnego piętra. Zapasu 2 m używamy na brzegu filtra.
    If(oko.greaterThan(15), () => {
      droga.xy.assign(vec2(0, 1));
      If(p.w.w.lessThan(1).and(d.greaterThan(0)).and(koniec.greaterThan(start)).and(filtr.greaterThan(0.020)), () => {
        const dl = min(koniec, glebia()).sub(start).toVar();
        If(dl.greaterThan(0).and(dl.lessThan(60)), () => {
          droga.xy.assign(kolumnaKlebow(p, o, ray, start, dl, filtr, koniec.sub(start)));
        });
      });
    });
  }
  zapisz(vec4(kolor, przez.x), droga);
}

export function chmury3D(tex, u, R, kier, dystans, tlo, lokalnie = false, przezNiebo = null) {
  // Dla terenu w grze rozdzielamy światło chmur i współczynnik tła.
  // Dopiero gdy coś widać przez wszystkie piętra, liczymy materiał gruntu.
  const odrocz = typeof tlo === 'function';
  const grunt = odrocz ? float(1).toVar() : null;
  const cien = odrocz && tex.chmuryLotu?.przekroj ? float(1).toVar() : null;
  const promienie = !lokalnie && tex.chmuryLotu?.przekroj ? vec2(0).toVar() : null;
  const podloze = odrocz ? vec3(0) : tlo;
  const wynik = vec3(0).toVar();
  wynik.assign(podloze);
  const powietrzeDo = min(ZASIEG_SMUG, dystans).toVar();
  const widoczneChmury = u.obloki.greaterThan(0).and(dystans.greaterThan(0.001));
  If(widoczneChmury, () => {
    const ekran = tex.chmuryLotu;
    if (!lokalnie && ekran?.przekroj) {
      ekran.przekroj(wynik, powietrzeDo, grunt, dystans, cien, przezNiebo, promienie);
      if (!grunt) smugi(tex.swiatlo, u, doGlobu(u, kier), kier, u.wys.add(u.baza).mul(0.001), powietrzeDo, wynik, ekran, promienie);
      return;
    }
    const p = parametry(tex, u, R);
    const { ray, oko, o, b, d, start, koniec } = powloka(u, R, kier);
    const bezposrednio = () => {
      const w = objetosc(p, ray, o, start, koniec, dystans, R, wynik, oko, tex.sdf, powietrzeDo);
      if (grunt) grunt.assign(w.x);
    };
    const marsz = filtr => {
      if (ekran?.odtworz) ekran.odtworz(wynik, powietrzeDo, dystans, koniec, filtr, bezposrednio, grunt, kier);
      else if (ekran && !lokalnie) {
        If(ekran.aktywne.greaterThan(0).and(dystans.greaterThanEqual(koniec)), () => {
          ekran.naloz(wynik, powietrzeDo);
        }).Else(bezposrednio);
      } else bezposrednio();
    };
    // Płat roślinności leży w zasięgu kilku km. Tu działa wyłącznie warstwa
    // objętościowa. Jej ostatnia próbka kończy się na liściu lub kamieniu.
    if (lokalnie) {
      If(d.greaterThan(0).and(min(koniec, dystans).greaterThan(start)).and(p.w.w.lessThan(1)), () => {
        marsz(0);
      });
      smugi(tex.swiatlo, u, ray, kier, oko, powietrzeDo, wynik);
      return;
    }
    const dal = max(p.dal, smoothstep(155, 330, start).mul(smoothstep(80, 160, oko))).toVar();
    const cienkie = warstwaPierzasta(p, u, R, o, oko, ray, b, dystans);
    const wysokie = u.powloka.w;
    const spod = oko.lessThan(wysokie);
    If(spod, () => { wynik.assign(mix(wynik, cienkie.rgb, cienkie.a)); });
    // Najpierw zmiana dokładności dolnego piętra, dopiero potem przesłonięcie
    // go przez wysokie masy. Udział dolnego piętra nie zależy od wagi orbity.
    const filtr = smoothstep(0.022, 0.087, stopaPiksela(start.add(7))).mul(smoothstep(15, 30, oko)).toVar();
    // Przy niskiej kamerze daleki odcinek za horyzontem ma zerową widoczność.
    const widoczne = start.lessThan(58).or(oko.greaterThan(8));
    If(widoczne.and(filtr.lessThan(1)).and(d.greaterThan(0)).and(min(koniec, dystans).greaterThan(start)).and(p.w.w.lessThan(1)), () => {
      marsz(filtr);
    });
    If(filtr.greaterThan(0).or(dal.greaterThan(0)).and(p.w.w.lessThan(1)), () => {
      const duze = vec4(0, 0, 0, 1).toVar();
      If(dal.greaterThan(0), () => {
        duze.assign(brylaOrbity(p, o, ray, b, dystans, pogoda));
      });
      const przez = mix(1, duze.a, dal).toVar();
      If(filtr.greaterThan(0), () => {
        const dolna = grunt ? float(1).toVar() : null;
        const dol = niskieZOrbity(p, o, ray, start, min(koniec, dystans), podloze, przez, dolna);
        wynik.assign(mix(wynik, dol, filtr));
        if (grunt) grunt.assign(mix(grunt, dolna, filtr));
      });
      wynik.assign(duze.rgb.mul(dal).add(wynik.mul(przez)));
      if (grunt) grunt.mulAssign(przez);
    });
    If(oko.greaterThanEqual(wysokie), () => { wynik.assign(mix(wynik, cienkie.rgb, cienkie.a)); });
    if (grunt) grunt.mulAssign(odw(cienkie.a));
    else smugi(tex.swiatlo, u, ray, kier, oko, powietrzeDo, wynik);
  });
  if (grunt) {
    tlo(wynik, grunt, cien);
    If(widoczneChmury, () => {
      smugi(tex.swiatlo, u, doGlobu(u, kier), kier, u.wys.add(u.baza).mul(0.001), powietrzeDo, wynik, tex.chmuryLotu, promienie);
    });
  }
  return wynik;
}
