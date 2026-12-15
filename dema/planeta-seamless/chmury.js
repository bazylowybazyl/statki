// Wspólne pole pogody dla terenu, nieba i cienia. W tym module odległości są w km,
// współrzędne próbek w nieruchomym układzie planety (bez szwu na południku).
import { LinearFilter, StorageTexture } from 'three/webgpu';
import {
  Break, Fn, If, Loop, atan, clamp, cos, cross, dot, exp, float, floor, fract, instanceIndex, int, length, max, min, mix, normalize, pow,
  screenSize, sin, smoothstep, sqrt, step, texture, texture3D, textureStore, uvec2, vec2, vec3, vec4
} from 'three/tsl';
import { cloudRegime } from '../../src/3d/planetGen/planetGenCloudVolume.tsl.js';
import { DOL_ORBITY, GRUBOSC_ORBITY, brylaOrbity, cienOrbity, skupiskaOrbity } from './chmuryOrbity.js';
import { cienSdf, probkaSdf, przygotujSdf } from './chmurySdf.js';
import { gestoscChmur, zajetyOdcinek, PODSTAWA, STROP, PIETRO_WYSOKIE } from './poleChmur.js';
import { mix as zmieszaj, smooth } from './pole.js';
import { polePrzeplywu, skaleKlebow, srednia } from './filtrKlebow.js';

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
const wiatr = u => vec3(0.021, 0.003, 0.014).mul(u.czas);
// Wzmocnienie pionu w oddaleniu jak w widoku orbitalnym „Planety z bliska”.
// Raz na klatkę dla obu materiałów. x i y w promieniach planety, z to waga
// modelu orbity, w to wysokość pierzastych w km nad poziomem morza.
export function ustawPowloke(out, R, wysokosc) {
  const skala = smooth(40000, 540000, wysokosc);
  const dol = zmieszaj(PODSTAWA * 1000 / R, DOL_ORBITY, skala);
  const grubosc = zmieszaj((STROP - PODSTAWA) * 1000 / R, GRUBOSC_ORBITY, skala);
  // Więcej miejsca na wygaszenie detalu drobnych kłębów przy zoomie ×2.
  const orbita = smooth(Math.sqrt(40000), Math.sqrt(360000), Math.sqrt(Math.max(0, wysokosc)));
  out.set(1 + dol, grubosc, orbita,
    (dol + grubosc) * R * 0.001 + (PIETRO_WYSOKIE - STROP));
}

function parametry(tex, u, R) {
  const dryf = sin(u.czas.mul(0.0004)).mul(vec3(0.009, 0.0013, 0.006)).toVar();
  return { n: tex.chmury, mapa: tex.fronty.mapa, skale: tex.fronty.skale, przeplyw: tex.fronty.przeplyw, rzadkie: u.rzadkie,
    zmiana: tex.zmianaChmur, dryf, wiatr: wiatr(u).toVar(), w: u.pogoda, R,
    r0: u.powloka.x, grubosc: u.powloka.y, dal: u.powloka.z, lekko: u.oszczedne,
    slonce: doGlobu(u, u.sun).toVar(), czas: u.czas };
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

export function mapaPogody(szum) {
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
    const masa = max(niz.w.mul(1.09), smoothstep(0.414, 0.74, front.add(niz.w.mul(0.245))));
    const reg = cloudRegime(dir, szum, float(0), float(0)).x;
    const pole = vec4(masa, reg, niz.w, 0).toVar();
    const skupiska = skupiskaOrbity(szum, dir, rodzaj(pole, vec4(0), masa, niz.w));
    textureStore(mapa, id, vec4(pole.rgb, skupiska));
  })().compute(BOK * BOK, [256]).setName('planeta21Fronty');
  return { mapa, wypiek, skale: skaleKlebow(szum), przeplyw: polePrzeplywu() };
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
  const v = dir.sub(p.dryf).toVar();
  const q = v.xz.div(v.x.abs().add(v.y.abs()).add(v.z.abs())).toVar();
  const bok = v.y.lessThan(0).select(znak(q).mul(vec2(1).sub(q.yx.abs())), q);
  const uv = bok.mul((BOK - 2) / (2 * BOK)).add(0.5);
  const pole = texture(p.mapa, uv).level(0).toVar();
  const auto = odw(dot(p.w, vec4(1)));
  const ilosc = orbita ? pole.r.mul(smoothstep(13, 30, odOsiNizu(dir).mul(p.R).add(pole.a.sub(0.5).mul(8))))
    : mix(pole.r.mul(0.26).add(0.41), pole.r.mul(0.60).add(pole.a.mul(0.65)).sub(0.14), max(pole.b, auto));
  return rodzaj(pole, p.w, ilosc, orbita ? pole.b.mul(auto) : pole.a);
}

function odOsiNizu(dir) {
  let r2 = float(4);
  for (const { os } of NIZE) {
    const d = dir.sub(vec3(...os));
    r2 = min(r2, dot(d, d));
  }
  return sqrt(max(0, r2));
}

const PODNIESIENIE_LAWICY = 1.95;
const gruboscKolumny = pog => float(5.72).sub(pog.y.mul(3.13)).add(pog.z.mul(4.32));

// Jedna funkcja gęstości dla promienia oka i światła. Kolumna burzowa ma słabszą
// zmianę w pionie, ścinanie wiatru oraz rozchodzące się pod tropopauzą kowadło.
function gestoscBazowa(p, pog, x, h, gora, krok = null, piksel = null) {
  const z = h.sub(PODSTAWA).toVar(), deck = pog.y, storm = pog.z;
  const kolumna = x.sub(gora.mul(z.mul(deck.mul(0.12).add(storm.mul(0.39)))))
    .sub(p.wiatr).add(vec3(5.4, 1.8, 2.4)).add(vec3(0.036, 0, 0.08).mul(z)).toVar();
  // Płynna zmiana fazy na stałym promieniu sfery. Pole niesione wiatrem
  // przesuwa całą kolumnę, łącznie z jej cieniem oraz wypiekiem SDF.
  const stopa = gora.mul(p.R + 4).sub(p.wiatr).toVar();
  const wir = texture3D(p.przeplyw, stopa.div(517), float(0)).sub(0.5).toVar();
  const adres = kolumna.add(wir.xyz.mul(49)).mul(0.017).add(vec3(0.38, 0.72, 0.13)).toVar();
  const grupa = n3(p, adres);
  const skupisko = piksel ? srednia(p, adres, grupa.r, piksel.mul(0.017 / 0.072)) : grupa.r;
  // Szerokie kopuły i mniejsze kłęby odczytujemy na stałym promieniu.
  // Zmiana wysokości próbki nie przesuwa wzoru, który wyznacza jej pułap.
  const kopula = n3(p, stopa.add(wir.yzx.mul(24)).mul(0.049).add(vec3(0.61, 0.28, 0.43)));
  const detal = piksel ? odw(smoothstep(0.06, 0.82, piksel)).toVar() : float(1);
  const podst = mix(0.481, grupa.g, detal).mul(0.55).add(0.05).add(pog.w.mul(0.32)).add(deck.mul(PODNIESIENIE_LAWICY)).toVar();
  const szczyt = mix(0.45, smoothstep(0.22, 0.82, dot(kopula.rgb, vec3(0.52, 0.32, 0.16))), detal).toVar();
  const grubosc = min(float(STROP - PODSTAWA).sub(podst), gruboscKolumny(pog));
  const pietro = z.sub(podst).div(grubosc.mul(mix(float(0.54).add(storm.mul(0.12)), 1, szczyt))).toVar();
  const profil = smoothstep(-0.02, 0.118, pietro).mul(odw(smoothstep(0.54, 1, pietro))).toVar();
  const q = kolumna.add(wir.zxy.mul(29)).mul(0.072).add(grupa.gba.sub(0.5).mul(0.23)).toVar();
  const klab = n3(p, q);
  const kleby = piksel ? srednia(p, q, klab.r, piksel) : klab.r;
  // Przekrój oka rozszerza się ku górze. Kierunek pochodzi z bieżącej próbki.
  const odOsi = odOsiNizu(gora).mul(p.R).sub(z.mul(0.63)).add(grupa.g.sub(0.5).mul(7))
    .add(kopula.g.sub(0.48).mul(5.3)).sub(klab.r.sub(0.52).mul(3)).toVar();
  const sciana = odw(smoothstep(24, 49, odOsi)).mul(float(0.25).sub(smoothstep(5, 9.5, z).mul(0.14)))
    .sub(odw(smoothstep(8, 24, odOsi)).mul(0.91));
  const kowadlo = storm.mul(smoothstep(0.56, 0.88, pietro));
  const g = piksel ? mix(klab.g, 0.481, smoothstep(0.04, 0.32, piksel)) : klab.g;
  const ladnie = odw(smoothstep(0.18, 0.74, max(deck, storm))).mul(odw(smoothstep(0.50, 0.88, pog.x)));
  const sygnal = kleby.mul(0.76).add(g.mul(0.24))
    .sub(p.rzadkie.mul(0.048).mul(ladnie))
    .add(sciana.mul(odw(dot(p.w, vec4(1)))))
    .add(skupisko.sub(0.47).mul(0.72)).add(wir.w.mul(0.19)).add(pog.x.sub(0.51).mul(0.212))
    .add(deck.mul(0.178)).sub(storm.mul(0.029)).add(kowadlo.mul(0.07)).add(p.w.z.mul(0.024))
    .sub(max(0, pietro).mul(float(0.192).sub(storm.mul(0.064)).sub(deck.mul(0.073))))
    .sub(smoothstep(0.44, 1.07, pietro).pow2().mul(float(0.35).add(klab.b.sub(0.48).mul(-0.84).mul(detal)))).toVar();
  if (krok) {
    // Narastająca erozja brzegu. Małe zawirowania zostają tylko na skórze kłębu.
    If(sygnal.greaterThan(0.405).and(sygnal.lessThan(0.86)), () => {
      const sredni = n3(p, q.mul(3.96).add(klab.gba.mul(0.18)).sub(p.wiatr.mul(0.052)));
      const krawedz = n3(p, q.mul(13.73).add(sredni.gba.mul(0.15)).sub(p.wiatr.mul(0.19)));
      const pyl = n3(p, q.mul(48.2).add(krawedz.gba.mul(0.27)).sub(p.wiatr.mul(0.41)));
      const waga = smoothstep(0.405, 0.48, sygnal).mul(odw(smoothstep(0.77, 0.86, sygnal)));
      sygnal.addAssign(sredni.r.sub(0.52).mul(0.46)
        .add(krawedz.r.sub(0.51).mul(0.23).mul(odw(smoothstep(0.14, 0.48, krok))))
        .add(pyl.g.sub(0.48).mul(0.08).mul(odw(smoothstep(0.06, 0.25, krok)))).mul(waga));
    });
  }
  const filtr = krok ? min(0.078, krok.mul(0.15)) : float(0.067);
  const oko = odw(smoothstep(30, 55, odOsi)).mul(odw(dot(p.w, vec4(1)))).toVar();
  const szer = filtr.add(oko.mul(0.034));
  // Przybliżenie udziału zajętej powierzchni. Im więcej usuniętej
  // wariancji, tym szersza dystrybuanta progu krycia.
  const brak = piksel ? smoothstep(0.014, 0.145, piksel).mul(0.036).add(smoothstep(0.10, 0.29, piksel).mul(0.050))
    .add(smoothstep(0.22, 0.80, piksel).mul(0.069)).add(smoothstep(0.8, 2.8, piksel).mul(0.069)) : float(0);
  const pas = szer.add(brak);
  const s = sygnal.sub(brak.mul(float(0.385).sub(ladnie.mul(p.rzadkie.mul(0.066).add(0.15)))));
  return smoothstep(float(0.588).sub(pas), pas.add(0.664), s).mul(profil).mul(odw(oko.mul(0.25))).toVar();
}

function gestosc(p, odczyt, pog, x, h, gora, krok = null, piksel = null) {
  // Poza profilem wynik jest zerowy również w marszu światła i w cieniu.
  // Ograniczenia z ekstremów kanałów tekstury, z zapasem na spód kopuły.
  // Lokalna zmiana może wypełnić także pustą przestrzeń.
  if (!p.zmiana && odczyt !== 'widok') {
    const baza = pog.w.mul(0.32).add(pog.y.mul(PODNIESIENIE_LAWICY)).add(PODSTAWA + 0.05).toVar();
    // Po uśrednieniu drobnicy zawężają się oba przedziały. Liczymy kres
    // z tych samych współczynników co podst i szczyt w gestoscBazowa.
    const filtr = piksel ? smoothstep(0.06, 0.82, piksel).toVar() : float(0);
    const dol = baza.add(filtr.mul(0.481 * 0.55));
    const goraBazy = baza.add(0.55).sub(filtr.mul(0.519 * 0.55));
    const grubosc = gruboscKolumny(pog).mul(odw(filtr.mul(0.55).mul(float(0.46).sub(pog.z.mul(0.12))))).toVar();
    const wynik = float(0).toVar();
    If(h.greaterThan(dol.sub(grubosc.mul(0.02))).and(h.lessThan(goraBazy.add(grubosc))).and(h.lessThan(STROP)), () => {
      wynik.assign(gestoscBazowa(p, pog, x, h, gora, krok, piksel));
    });
    return gestoscChmur(p, x, wynik, odczyt);
  }
  return gestoscChmur(p, x, gestoscBazowa(p, pog, x, h, gora, krok, piksel), odczyt);
}

export function lokalneChmury(tex, u, R) {
  return przygotujSdf(u, R, PODSTAWA, STROP, () => parametry(tex, u, R),
    (p, x, h, pion) => gestoscBazowa(p, pogoda(p, pion), x, h, pion, float(0.32)));
}

// Szerokość piksela na warstwie w km przy pionowym polu widzenia 51°.
const stopaPiksela = dystans => dystans.mul(2 * Math.tan(51 * Math.PI / 360)).div(screenSize.y);

// Cień na gruncie sięga tylko do stropu. Kierunek jest ten sam co w oświetleniu
// stoków. Próbki za górą lub pod szczytem nie zacieniają odsłoniętego wierzchołka.
export function cienChmur(tex, u, R, dir, h, slonce) {
  const cien = float(1).toVar();
  If(u.obloki.greaterThan(0).and(slonce.greaterThan(0.015)).and(u.pogoda.w.lessThan(1)), () => {
    const p = parametry(tex, u, R);
    const start = dir.mul(h.add(R)).toVar();
    const pion = max(slonce, 0.12);
    const zaslona = float(0).toVar();
    const piksel = stopaPiksela(max(0, u.wys.add(u.baza).mul(0.001).sub(4))).toVar();
    // Nawet poza zmienionym obszarem światło mogło przez niego przejść.
    // W opcjonalnym grafie liczymy cień z bieżącego pola.
    const w = tex.sdf && !p.zmiana ? cienSdf(tex.sdf, p, start, h, pion, zaslona) : float(0);
    If(w.lessThan(1), () => {
      const od = max(h, PODSTAWA);
      const liczba = mix(6, 3, p.lekko).toVar();
      const krok = max(0, float(STROP).sub(od)).div(liczba).toVar();
      const tau = float(0).toVar();
      Loop(int(liczba), ({ i }) => {
        const dh = float(i).add(0.5).mul(krok);
        const x = start.add(p.slonce.mul(od.sub(h).add(dh).div(pion))).toVar();
        const gora = normalize(x).toVar();
        tau.addAssign(gestosc(p, 'grunt', pogoda(p, gora), x, length(x).sub(R), gora, null, piksel));
        if (!p.zmiana) If(tau.mul(krok).greaterThan(3.6), () => { Break(); });
      });
      zaslona.assign(mix(odw(exp(tau.mul(krok).mul(-2.3))), zaslona, w));
    });
    If(p.dal.greaterThan(0), () => {
      const duze = cienOrbity(p, start, pogoda).toVar();
      zaslona.addAssign(odw(zaslona).mul(duze).mul(p.dal));
    });
    cien.assign(odw(zaslona.mul(0.77).mul(smoothstep(0.015, 0.18, slonce)).mul(u.obloki)));
  });
  return cien;
}

// Nieregularne płaty. Zbyt duże rozciągnięcie drobnego szumu po odgięciu
// współrzędnych tworzy długie, równoległe prążki.
function pierzaste(p, punkt, ray, odleglosc) {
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
  const detal = odw(smoothstep(0.11, 1.7, stopaPiksela(odleglosc))).toVar();
  If(detal.greaterThan(0), () => {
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
  const barwa = mix(vec3(1.4, 0.56, 0.26), vec3(1.24, 1.32, 1.5), smoothstep(-0.04, 0.32, sun));
  return vec4(mix(vec3(0.029, 0.047, 0.094), barwa, smoothstep(-0.105, 0.13, sun)), aC).toVar();
}

// Oświetlenie kierunkowe i wielokrotne rozpraszanie w przybliżeniu. Więcej próbek
// blisko brzegu kłębu, ostatnia wykrywa duże wieże na drodze ku słońcu.
function swiatlo(p, pog, x, h, mu, faza, zenit, pole) {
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
  return kolorChmur(p, pog, h, mu, faza, zenit, tau, pole ? mix(1, pole.niebo, pole.w) : float(1));
}

function kolorChmur(p, pog, h, mu, faza, zenit, tau, niebo) {
  const noc = odw(smoothstep(-0.21, -0.07, mu));
  const przelot = exp(tau.mul(-2.6)).mul(0.94).add(exp(tau.mul(-0.31)).mul(0.06));
  const wysokosc = sat(h.sub(PODSTAWA).div(float(4.2).add(pog.z.mul(5)).sub(pog.y.mul(2))));
  const ambient = mix(vec3(0.035, 0.059, 0.124), vec3(0.163, 0.243, 0.406), wysokosc)
    .mul(float(0.82).add(zenit.mul(0.16))).mul(odw(pog.z.mul(0.43))).mul(odw(p.w.z.mul(0.29)));
  const cieplo = mix(vec3(1.48, 0.34, 0.13), vec3(1.12, 0.951, 0.79), smoothstep(-0.022, 0.42, mu));
  const dzien = smoothstep(-0.105, 0.19, mu);
  const ksiezyc = vec3(0.03, 0.052, 0.105).mul(przelot).mul(noc);
  return ambient.mul(niebo.mul(0.48).add(0.52)).mul(dzien.mul(0.94).add(0.075)).add(ksiezyc)
    .add(cieplo.mul(przelot).mul(faza).mul(smoothstep(-0.072, 0.09, mu)).mul(odw(p.w.z.mul(0.27))));
}

function objetosc(p, ray, o, start, koniec, dystans, R, wynik, oko, sdf) {
  const ponad = smoothstep(12, 72, oko).toVar();
  const zasieg = mix(44, 480, ponad.mul(smoothstep(28, 140, start))).toVar();
  const odcinek = min(min(dystans, koniec).sub(start), zasieg).toVar();
  const gora = normalize(o.add(ray.mul(start))).toVar();
  const mu = dot(gora, p.slonce).toVar();
  const zenit = max(0, dot(ray, gora).negate());
  const cosS = max(0, dot(ray, p.slonce));
  const faza = float(1.12).add(pow(cosS, 5).mul(0.58)).add(pow(cosS, 48).mul(4.6)).toVar();
  const kolor = vec3(0).toVar(), przez = float(1).toVar();
  const zmierzch = odw(smoothstep(0.015, 0.3, mu));
  const powietrze = mix(vec3(0.009, 0.018, 0.043),
    mix(vec3(0.215, 0.396, 0.694), vec3(0.61, 0.24, 0.17), zmierzch), smoothstep(-0.22, 0.19, mu)).toVar();
  const mgla = odw(smoothstep(9, 29, oko)).mul(-0.016);
  // Kolejne płaszczyzny leżą w świecie i przemieszczają się
  // z wiatrem. Obrót kamery, zoom i wejście w chmurę nie zmieniają fazy
  // próbek w głębi. Odcinamy tylko końce pierwszej i ostatniej komórki.
  const odOsi = odOsiNizu(normalize(o)).mul(R).toVar();
  const wOku = odw(smoothstep(1, 16, odOsi)).mul(odw(dot(p.w, vec4(1)))).toVar();
  const zajety = zajetyOdcinek(p, o, ray, start, odcinek);
  const pustka = min(odcinek, max(0, float(10).sub(odOsi).sub(start)).mul(wOku));
  const pomin = (zajety ? zajety.select(0, pustka) : pustka).toVar();
  const bok = mix(0.3125, 0.625, p.lekko).toVar();
  const r = ray.abs().toVar();
  const skos = max(r.x, max(r.y, r.z)).toVar();
  // Przy podobnych składowych promienia wybór jednej osi przecinał mgłę
  // nad lasem prostą linią. Średnia kołowa faz zachowuje ciągłość przez
  // brzeg komórki (np. 0,99 i 0,01 dają 0). Jeden marsz na promień.
  const wagi = smoothstep(vec3(skos.sub(0.11)), vec3(skos), r).toVar();
  const znak = step(vec3(0), ray).mul(2).sub(1);
  const katy = fract(o.sub(p.wiatr).mul(znak).div(bok)).mul(2 * Math.PI).toVar();
  const fazaOka = atan(dot(wagi, sin(katy)), dot(wagi, cos(katy)).add(1e-6)).div(2 * Math.PI);
  // Ponad warstwą stopniowo wyrównujemy próbki do sferycznego stropu.
  // Wewnątrz nie ma przełączenia siatki przy zmianie pochylenia.
  const nad = smoothstep(0, 5, start).mul(smoothstep(0.32, 0.52, zenit)).toVar();
  const pionowy = koniec.sub(start).div(mix(32, 16, p.lekko).mul(mix(1.6, 1, smoothstep(0.32, 0.76, zenit))));
  const krok = mix(bok.div(skos), pionowy, nad).toVar();
  const piksel = start.div(screenSize.y).toVar();
  const granica = float(0).toVar();
  // Puste oko cyklonu omijamy już po zakotwiczeniu podziału. Nawet jeśli
  // odcinek do pominięcia zmieni długość, przesuwamy się do tej samej siatki.
  const fazaWejscia = fract(fazaOka.add(start.mul(skos).div(bok))).mul(odw(nad));
  granica.assign(pomin.add(odw(fract(fazaWejscia.add(pomin.div(krok)))).mul(krok)));
  const ostatni = float(0).toVar();
  ostatni.assign(pomin);
  // Dzielimy tylko bliskie komórki. Krótsza część zanika płynnie do
  // zera, dalsze przedziały nie przesuwają się przy zmianie szczegółu.
  const sciana = odw(smoothstep(23, 50, odOsi)).mul(odw(dot(p.w, vec4(1)))).toVar();
  const blisko = mix(7, 29, sciana).toVar();
  const gesty = max(0, blisko.add(6).sub(start));
  const liczba = min(odcinek, 44).add(min(odcinek, gesty)).add(max(0, odcinek.sub(44)).mul(0.125)).div(krok).add(5).toVar();
  Loop(int(liczba), () => {
    const podzial = odw(smoothstep(blisko, blisko.add(6), start.add(granica))).mul(0.5).toVar();
    const filtr = max(krok.mul(odw(podzial)), piksel).toVar();
    const polowa = granica.sub(krok.mul(podzial)).toVar();
    // AGENT: Nie wyznaczaj końca komórki porównaniem wyniku mix
    // z granicą. Zaokrąglenie o jeden ulp zatrzymywało marsz na tej samej ścianie.
    const caly = max(step(polowa, ostatni.add(0.0001)), step(podzial, 0.0001)).toVar();
    const nominalny = min(odcinek, caly.greaterThan(0).select(granica, polowa)).toVar();
    const srodek = start.add(ostatni.add(nominalny).mul(0.5)).toVar();
    const zaburzenie = n3(p, o.sub(p.wiatr).add(ray.mul(srodek)).mul(0.51)).b;
    const dt = nominalny.sub(ostatni).toVar();
    const t = srodek.add(clamp(zaburzenie.sub(0.48).mul(1.13), -0.34, 0.34).mul(dt)
      .mul(odw(smoothstep(0.012, 0.052, piksel)))).toVar();
    ostatni.assign(nominalny);
    granica.addAssign(krok.mul(mix(1, 8, step(44, nominalny))).mul(caly));
    const punkt = o.add(ray.mul(t)).toVar();
    const h = length(punkt).sub(R).toVar();
    const pole = sdf ? probkaSdf(sdf, punkt, h, t, zajety) : null;
    const pion = normalize(punkt).toVar();
    const lokalna = pogoda(p, pion);
    // Odrzucamy tylko puste miejsce, nawet dla maksymalnej podstawy
    // (oba kanały szumu równe 1) i kopuły o pełnej wysokości.
    const maksimum = gruboscKolumny(lokalna).add(lokalna.y.mul(PODNIESIENIE_LAWICY)).add(PODSTAWA + 1);
    const wProfilu = h.greaterThan(PODSTAWA).and(h.lessThan(maksimum));
    const wWarstwie = zajety ? wProfilu.or(zajety) : wProfilu;
    If(pole ? wWarstwie.and(pole.maska.greaterThan(0)) : wWarstwie, () => {
      const d = gestosc(p, 'widok', lokalna, punkt, h, pion, filtr).mul(pole ? pole.maska : 1);
      If(d.greaterThan(0.001), () => {
        const tr = exp(d.mul(dt).mul(-4.3).mul(odw(smoothstep(0.76, 1, nominalny.div(zasieg))))).toVar();
        const rozproszone = swiatlo(p, lokalna, punkt, h, dot(pion, p.slonce), faza, zenit, p.zmiana ? null : pole);
        const barwa = mix(powietrze, rozproszone.mul(przez.mul(tr.add(1)).mul(0.295).add(0.41)), exp(t.mul(mgla)));
        kolor.addAssign(barwa.mul(przez).mul(odw(tr)));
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
  const calosc = kolor.add(wynik.mul(przez));
  const widocznosc = odw(smoothstep(15, 58, start).mul(odw(smoothstep(8, 18, oko))));
  wynik.assign(mix(wynik, calosc, odw(p.w.w).mul(widocznosc)));
}

// Z niskiej orbity pomiędzy dużymi masami nadal widać piętro drobnych kłębów.
// Próbkujemy tę samą bryłę co w locie, bez mikroerozji, z jednym odczytem
// oświetlenia w środku widocznej masy. Droga przez warstwę jest w km.
function niskieZOrbity(p, o, ray, poczatek, koniec, tlo, przepuszcza) {
  const wynik = vec3(0).toVar();
  wynik.assign(tlo);
  const piksel = stopaPiksela(poczatek.add(7)).toVar();
  const dl = koniec.sub(poczatek).toVar();
  If(przepuszcza.greaterThan(0.01).and(dl.greaterThan(0)).and(dl.lessThan(60)), () => {
    const liczba = mix(8, 6, p.lekko).toVar();
    const dt = dl.div(liczba).toVar();
    const przez = float(1).toVar(), moment = float(0).toVar();
    Loop(int(liczba), ({ i }) => {
      const od = dt.mul(float(i).add(0.5)).toVar();
      const punkt = o.add(ray.mul(poczatek.add(od))).toVar();
      const pion = normalize(punkt).toVar(), h = length(punkt).sub(p.R).toVar();
      const lok = pogoda(p, pion);
      const tr = exp(gestosc(p, 'niskie-widok', lok, punkt, h, pion, null, piksel).mul(dt).mul(-3.8)).toVar();
      moment.addAssign(od.mul(przez).mul(odw(tr)));
      przez.mulAssign(tr);
      If(przez.lessThan(0.005), () => { Break(); });
    });
    const masa = odw(przez).toVar();
    If(masa.greaterThan(0.001), () => {
      // Rozrzedzenie pierwszej próbki przesuwa cień płynnie do następnej.
      const punkt = o.add(ray.mul(poczatek.add(moment.div(masa)))).toVar();
      const pion = normalize(punkt).toVar();
      const q = punkt.add(p.slonce.mul(1.05)).toVar(), n = normalize(q).toVar();
      const cien = gestosc(p, 'niskie-slonce', pogoda(p, n), q, length(q).sub(p.R), n, null, piksel);
      const mu = dot(pion, p.slonce).toVar();
      const cieplo = mix(vec3(1.12, 0.39, 0.18), vec3(0.92, 0.90, 0.89), smoothstep(-0.02, 0.38, mu));
      const niebo = vec3(0.10, 0.17, 0.30).mul(odw(pogoda(p, pion).z.mul(0.42)));
      const barwa = niebo.add(cieplo.mul(exp(cien.mul(-2.8)))).mul(smoothstep(-0.10, 0.15, mu)).mul(0.81);
      // Uśrednienie jasnej krawędzi nad ciemnym gruntem w przestrzeni
      // liniowej zawyża jej jasność po krzywej ACES. Korygujemy tylko
      // niepełne pokrycie, w miarę jak detal mieści się w pikselu.
      const rozmycie = smoothstep(0.08, 1.2, piksel);
      const alfa = masa.mul(odw(rozmycie.mul(przez).mul(0.55))).mul(odw(smoothstep(25, 60, dl)));
      wynik.assign(mix(tlo, barwa, alfa));
    });
  });
  return wynik;
}

// Przecięcia ze sferą. Różnica kwadratów promieni w postaci iloczynu zachowuje
// dokładność, gdy kamera wchodzi w warstwę. Dystans do terenu ucina promień.
export function chmury3D(tex, u, R, kier, dystans, tlo, lokalnie = false) {
  const wynik = vec3(0).toVar();
  wynik.assign(tlo);
  If(u.obloki.greaterThan(0).and(dystans.greaterThan(0.001)), () => {
    const p = parametry(tex, u, R);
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
    // Płat roślinności leży w zasięgu kilku km. Tu działa wyłącznie warstwa
    // objętościowa. Jej ostatnia próbka kończy się na liściu lub kamieniu.
    if (lokalnie) {
      If(d.greaterThan(0).and(min(koniec, dystans).greaterThan(start)).and(p.w.w.lessThan(1)), () => {
        objetosc(p, ray, o, start, koniec, dystans, R, wynik, oko, tex.sdf);
      });
      return;
    }
    const dal = max(p.dal, smoothstep(155, 330, start).mul(smoothstep(80, 160, oko))).toVar();
    const cienkie = vec4(0).toVar();
    const wysokie = u.powloka.w;
    const dh = b.mul(b).sub(oko.sub(wysokie).mul(oko.add(wysokie).add(2 * R))).toVar();
    const t = b.negate().add(sqrt(max(0, dh)).mul(oko.lessThan(wysokie).select(1, -1))).toVar();
    If(dh.greaterThan(0).and(t.greaterThan(0)).and(t.lessThan(dystans)), () => {
      cienkie.assign(pierzaste(p, o.add(ray.mul(t)), ray, t));
    });
    const spod = oko.lessThan(wysokie);
    If(spod, () => { wynik.assign(mix(wynik, cienkie.rgb, cienkie.a)); });
    // Najpierw zmiana dokładności dolnego piętra, dopiero potem przesłonięcie
    // go przez wysokie masy. Udział dolnego piętra nie zależy od wagi orbity.
    const filtr = smoothstep(0.022, 0.087, stopaPiksela(start.add(7))).mul(smoothstep(15, 30, oko)).toVar();
    If(filtr.lessThan(1).and(d.greaterThan(0)).and(min(koniec, dystans).greaterThan(start)).and(p.w.w.lessThan(1)), () => {
      objetosc(p, ray, o, start, koniec, dystans, R, wynik, oko, tex.sdf);
    });
    If(filtr.greaterThan(0).or(dal.greaterThan(0)).and(p.w.w.lessThan(1)), () => {
      const duze = vec4(0, 0, 0, 1).toVar();
      If(dal.greaterThan(0), () => { duze.assign(brylaOrbity(p, o, ray, b, dystans, pogoda)); });
      const przez = mix(1, duze.a, dal).toVar();
      If(filtr.greaterThan(0), () => {
        const dol = niskieZOrbity(p, o, ray, start, min(koniec, dystans), tlo, przez);
        wynik.assign(mix(wynik, dol, filtr));
      });
      wynik.assign(duze.rgb.mul(dal).add(wynik.mul(przez)));
    });
    If(oko.greaterThanEqual(wysokie), () => { wynik.assign(mix(wynik, cienkie.rgb, cienkie.a)); });
  });
  return wynik;
}
