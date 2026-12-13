// Wspólne pole pogody dla terenu, nieba i cienia. W tym module odległości są w km,
// współrzędne próbek w nieruchomym układzie planety (bez szwu na południku).
import {
  Break, If, Loop, clamp, dot, exp, float, fract, int, length, max, min, mix, normalize, pow,
  screenCoordinate, smoothstep, sqrt, texture3D, vec2, vec3, vec4
} from 'three/tsl';
import { cloudRegime } from '../../src/3d/planetGen/planetGenCloudVolume.tsl.js';

export const PODSTAWA = 1.24, STROP = 11.6, PIETRO_WYSOKIE = 12.35;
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
const parametry = (tex, u) => ({ n: tex.chmury, wiatr: wiatr(u).toVar(), w: u.pogoda,
  slonce: doGlobu(u, u.sun).toVar(), czas: u.czas });

// Fronty obejmują setki kilometrów. Składowa A steruje konwekcją, R i G rozrywają
// zwarte pasma chmur. Na orbicie pole jest widoczne w miejscu przecięcia z powłoką.
function pogoda(p, dir) {
  const pos = dir.mul(2.84).sub(p.wiatr.mul(0.00052)).toVar();
  const wir = n3(p, pos.mul(0.61)).gba.sub(0.49);
  const x = pos.add(wir.mul(0.47)).toVar();
  const a = n3(p, x), b = n3(p, x.mul(3.9).add(wir.mul(0.46)));
  const c = n3(p, x.mul(14.5).add(b.gba.mul(0.34)));
  const front = a.r.mul(0.58).add(b.r.mul(0.29)).add(c.r.mul(0.13));
  const pokrycie = smoothstep(0.44, 0.70, front).toVar();
  const reg = cloudRegime(dir, p.n, p.czas, float(0)).x.toVar();
  const auto = odw(dot(p.w, vec4(1)));
  const lawica = odw(smoothstep(0.18, 0.47, reg)).mul(auto).add(p.w.y);
  const burza = smoothstep(0.59, 0.94, reg).mul(mix(0.30, 0.91, pokrycie)).mul(auto).add(p.w.z);
  const ilosc = mix(pokrycie.mul(0.26).add(0.41), pokrycie, auto);
  return vec4(ilosc, lawica, burza, c.r).toVar();
}

// Jedna funkcja gęstości dla promienia oka i światła. Kolumna burzowa ma słabszą
// zmianę w pionie, ścinanie wiatru oraz rozchodzące się pod tropopauzą kowadło.
function gestosc(p, pog, x, h, gora, krok = null) {
  const z = h.sub(PODSTAWA).toVar(), deck = pog.y, storm = pog.z;
  const kolumna = x.sub(gora.mul(z.mul(deck.mul(0.12).add(storm.mul(0.39)))))
    .sub(p.wiatr).add(vec3(5.4, 1.8, 2.4)).add(vec3(0.036, 0, 0.08).mul(z)).toVar();
  const grupa = n3(p, kolumna.mul(0.017).add(vec3(0.38, 0.72, 0.13)));
  const podst = grupa.g.mul(0.55).add(0.05).add(pog.w.mul(0.32)).add(deck.mul(1.95));
  const pietro = z.sub(podst).div(float(4.55).sub(deck.mul(2.99)).add(storm.mul(5.07))).toVar();
  const profil = smoothstep(-0.02, 0.118, pietro).mul(odw(smoothstep(0.78, 1, pietro))).toVar();
  const q = kolumna.mul(0.072).add(grupa.gba.sub(0.5).mul(0.23)).toVar();
  const klab = n3(p, q);
  const kowadlo = storm.mul(smoothstep(0.56, 0.88, pietro));
  const sygnal = klab.r.mul(0.76).add(klab.g.mul(0.24))
    .add(grupa.r.sub(0.47).mul(0.78)).add(pog.x.sub(0.51).mul(0.212))
    .add(deck.mul(0.178)).sub(storm.mul(0.029)).add(kowadlo.mul(0.07)).add(p.w.z.mul(0.024))
    .sub(max(0, pietro).mul(float(0.216).sub(storm.mul(0.064)).sub(deck.mul(0.086)))).toVar();
  if (krok) {
    // Narastająca erozja brzegu. Małe zawirowania zostają tylko na skórze kłębu.
    If(sygnal.greaterThan(0.405).and(sygnal.lessThan(0.86)), () => {
      const sredni = n3(p, q.mul(3.96).add(klab.gba.mul(0.18)).sub(p.wiatr.mul(0.052)));
      const krawedz = n3(p, q.mul(13.73).add(sredni.gba.mul(0.15)).sub(p.wiatr.mul(0.19)));
      const pyl = n3(p, q.mul(48.2).add(krawedz.gba.mul(0.27)).sub(p.wiatr.mul(0.41)));
      sygnal.addAssign(sredni.r.sub(0.52).mul(0.46)
        .add(krawedz.r.sub(0.51).mul(0.26).mul(odw(smoothstep(0.19, 0.68, krok))))
        .add(pyl.g.sub(0.48).mul(0.102).mul(odw(smoothstep(0.075, 0.3, krok)))));
    });
  }
  const filtr = krok ? min(0.06, krok.mul(0.122)) : float(0.059);
  return smoothstep(float(0.588).sub(filtr), filtr.add(0.664), sygnal).mul(profil).toVar();
}

// Cień na gruncie sięga tylko do stropu. Kierunek jest ten sam co w oświetleniu
// stoków. Próbki za górą lub pod szczytem nie zacieniają odsłoniętego wierzchołka.
export function cienChmur(tex, u, R, dir, h, slonce) {
  const cien = float(1).toVar();
  If(u.obloki.greaterThan(0).and(slonce.greaterThan(0.015)).and(u.pogoda.w.lessThan(1)), () => {
    const p = parametry(tex, u);
    const start = dir.mul(h.add(R)).toVar();
    const pion = max(slonce, 0.12);
    const pog = pogoda(p, normalize(start.add(p.slonce.mul(float(3.9).sub(h).div(pion)))));
    const od = max(h, PODSTAWA), doH = float(6.7).add(pog.z.mul(4.9)).sub(pog.y.mul(0.85));
    const krok = max(0, doH.sub(od)).div(5).toVar();
    const tau = float(0).toVar();
    Loop(5, ({ i }) => {
      const dh = float(i).add(0.5).mul(krok);
      const x = start.add(p.slonce.mul(od.sub(h).add(dh).div(pion))).toVar();
      tau.addAssign(gestosc(p, pog, x, od.add(dh), dir, false));
    });
    const dal = smoothstep(115000, 850000, u.wys);
    const zaslona = mix(odw(exp(tau.mul(krok).mul(-2.3))), smoothstep(0.3, 0.99, pog.x), dal);
    cien.assign(odw(zaslona.mul(0.77).mul(smoothstep(0.015, 0.18, slonce)).mul(u.obloki)));
  });
  return cien;
}

// Pierzaste pasma z włóknami ciągniętymi wzdłuż równoleżników. Światło przechodzi
// przez cienką warstwę po drodze do bryły lub za nią, zależnie od strony obserwacji.
function pierzaste(p, punkt, ray, dal) {
  const dir = normalize(punkt).toVar();
  const x = punkt.sub(p.wiatr.mul(2.65)).toVar();
  const wir = n3(p, x.mul(0.003)).gba.sub(0.5);
  const a = n3(p, x.mul(vec3(0.0042, 0.012, 0.0042)).add(wir.mul(0.52)));
  const b = n3(p, x.mul(vec3(0.019, 0.072, 0.019)).add(wir.mul(1.55)).add(a.aaa.mul(0.32)));
  const c = n3(p, x.mul(vec3(0.091, 0.421, 0.091)).add(wir.mul(8.7)).add(b.gba.mul(0.29)));
  const wlokno = a.r.mul(0.5).add(b.a.mul(0.33)).add(c.g.mul(0.17));
  const smugi = smoothstep(float(0.525).sub(p.w.w.mul(0.034)), 0.704, wlokno);
  const dalekie = n3(p, x.mul(vec3(0.0007, 0.0025, 0.0007)).add(wir.mul(0.14)));
  const krycie = mix(smugi, smoothstep(0.51, 0.74, dalekie.r), dal);
  const cos = max(0.28, dot(dir, ray).abs());
  const aC = odw(exp(krycie.mul(float(-0.105).sub(p.w.w.mul(0.62))).div(cos)))
    .mul(mix(smoothstep(0.05, 0.26, dot(dir, ray).abs()), 1, dal));
  const sun = dot(dir, p.slonce);
  const barwa = mix(vec3(1.4, 0.56, 0.26), vec3(1.24, 1.32, 1.5), smoothstep(-0.04, 0.32, sun));
  return vec4(mix(vec3(0.029, 0.047, 0.094), barwa, smoothstep(-0.105, 0.13, sun)), aC).toVar();
}

// Oświetlenie kierunkowe i wielokrotne rozpraszanie w przybliżeniu. Więcej próbek
// blisko brzegu kłębu, ostatnia wykrywa duże wieże na drodze ku słońcu.
function swiatlo(p, pog, x, h, gora, mu, faza, zenit) {
  const tau = float(0).toVar();
  // Po zachodzie chłodne światło z przeciwnej strony modeluje kontur chmur.
  const noc = odw(smoothstep(-0.21, -0.07, mu)).toVar();
  const znak = odw(noc.mul(2));
  for (const dl of [0.11, 0.38, 0.95, 2.85]) {
    const q = x.add(p.slonce.mul(znak.mul(dl)));
    const d = gestosc(p, pog, q, h.add(mu.mul(znak).mul(dl)), gora, dl < 0.2 ? float(0.14) : null);
    tau.addAssign(d.mul(0.62 + dl * 2.3));
  }
  const przelot = exp(tau.mul(-2.6)).mul(0.94).add(exp(tau.mul(-0.31)).mul(0.06));
  const wysokosc = sat(h.sub(PODSTAWA).div(float(4.2).add(pog.z.mul(5)).sub(pog.y.mul(2))));
  const ambient = mix(vec3(0.035, 0.059, 0.124), vec3(0.163, 0.243, 0.406), wysokosc)
    .mul(float(0.82).add(zenit.mul(0.16))).mul(odw(pog.z.mul(0.43))).mul(odw(p.w.z.mul(0.29)));
  const cieplo = mix(vec3(1.48, 0.34, 0.13), vec3(1.12, 0.951, 0.79), smoothstep(-0.022, 0.42, mu));
  const dzien = smoothstep(-0.105, 0.19, mu);
  const ksiezyc = vec3(0.03, 0.052, 0.105).mul(przelot).mul(noc);
  return ambient.mul(dzien.mul(0.94).add(0.075)).add(ksiezyc)
    .add(cieplo.mul(przelot).mul(faza).mul(smoothstep(-0.072, 0.09, mu)).mul(odw(p.w.z.mul(0.27))));
}

function objetosc(p, ray, o, start, koniec, R, dal, wynik, oko) {
  const ponad = smoothstep(12, 72, oko).toVar();
  const zasieg = mix(44, 480, ponad.mul(smoothstep(28, 140, start))).toVar();
  const odcinek = min(koniec.sub(start), zasieg).toVar();
  const gora = normalize(o.add(ray.mul(start.add(2)))).toVar();
  const pog = pogoda(p, gora);
  const mu = dot(gora, p.slonce).toVar();
  const zenit = max(0, dot(ray, gora).negate());
  const cosS = max(0, dot(ray, p.slonce));
  const faza = float(1.12).add(pow(cosS, 5).mul(0.58)).add(pow(cosS, 48).mul(4.6)).toVar();
  const kolor = vec3(0).toVar(), przez = float(1).toVar();
  const zmierzch = odw(smoothstep(0.015, 0.3, mu));
  const powietrze = mix(vec3(0.009, 0.018, 0.043),
    mix(vec3(0.215, 0.396, 0.694), vec3(0.61, 0.24, 0.17), zmierzch), smoothstep(-0.22, 0.19, mu)).toVar();
  const mgla = odw(ponad).mul(-0.016);
  If(dal.lessThan(1), () => {
    // Te same odległości próbek dla sąsiednich pikseli również na sylwetce góry.
    // Zmiana długości odcinka przycina ostatni krok bez przesuwania całej sekwencji.
    const los = fract(float(52.982).mul(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715)))));
    const przes = mix(0.411, 0.589, los).toVar();
    const ostatni = float(0).toVar();
    Loop({ start: int(0), end: int(158), type: 'int', condition: '<' }, ({ i }) => {
      const f = float(i).add(1).div(158);
      const dalej = min(odcinek, f.mul(f.mul(f).mul(0.72).add(0.28)).mul(zasieg)).toVar();
      const dt = dalej.sub(ostatni).toVar();
      const t = start.add(mix(ostatni, dalej, przes)).toVar();
      ostatni.assign(dalej);
      const punkt = o.add(ray.mul(t)).toVar();
      const h = length(punkt).sub(R).toVar();
      const szczyt = float(6.71).add(pog.z.mul(4.89)).sub(pog.y.mul(0.85));
      If(h.greaterThan(PODSTAWA).and(h.lessThan(szczyt)), () => {
        const d = gestosc(p, pog, punkt, h, gora, dt);
        If(d.greaterThan(0.001), () => {
          const tr = exp(d.mul(dt).mul(-4.3).mul(odw(smoothstep(0.76, 1, dalej.div(zasieg))))).toVar();
          const rozproszone = swiatlo(p, pog, punkt, h, gora, mu, faza, zenit);
          const barwa = mix(powietrze, rozproszone.mul(przez.mul(0.59).add(0.41)), exp(t.mul(mgla)));
          kolor.addAssign(barwa.mul(przez).mul(odw(tr)));
          przez.mulAssign(tr);
        });
      });
      If(przez.lessThan(0.017).or(dalej.greaterThanEqual(odcinek)), () => { Break(); });
    });
  });
  // Z daleka pojedynczy piksel zakrywa wiele kłębów. Rozkład frontów pozostaje
  // ten sam, a zamiast próbek mniejszych od piksela widać średnią warstwy.
  If(dal.greaterThan(0), () => {
    const det = n3(p, gora.mul(130).sub(p.wiatr.mul(0.022)));
    const masa = pog.x.add(pog.w.sub(0.46).mul(0.67)).add(det.r.sub(0.46).mul(0.69))
      .add(pog.y.mul(0.085)).add(pog.z.mul(0.035));
    const krycie = smoothstep(0.36, 0.90, masa).mul(0.93).toVar();
    const swiat = smoothstep(-0.13, 0.16, mu).mul(max(0, mu).mul(1.13).add(0.29));
    const c = vec3(1.04, 1.1, 1.2).mul(swiat).mul(det.r.mul(0.74).add(0.65));
    kolor.assign(mix(kolor, c.mul(krycie), dal));
    przez.assign(mix(przez, odw(krycie), dal));
  });
  const calosc = kolor.add(wynik.mul(przez));
  const widocznosc = mix(odw(smoothstep(15, 58, start)), 1, ponad);
  wynik.assign(mix(wynik, calosc, odw(p.w.w).mul(widocznosc)));
}

// Przecięcia ze sferą. Różnica kwadratów promieni w postaci iloczynu zachowuje
// dokładność, gdy kamera wchodzi w warstwę. Dystans do terenu ucina promień.
export function chmury3D(tex, u, R, kier, dystans, tlo) {
  const wynik = vec3(0).toVar();
  wynik.assign(tlo);
  If(u.obloki.greaterThan(0).and(dystans.greaterThan(0.001)), () => {
    const p = parametry(tex, u);
    const ray = doGlobu(u, kier).toVar();
    const oko = u.wys.add(u.baza).mul(0.001).toVar();
    const o = u.Z.mul(oko.add(R)).toVar();
    const b = kier.z.mul(oko.add(R)).toVar();
    const delta = H => b.mul(b).sub(oko.sub(H).mul(oko.add(2 * R + H)));
    const d = delta(STROP).toVar(), db = delta(PODSTAWA).toVar();
    const pierw = sqrt(max(0, d)), pb = sqrt(max(0, db));
    const przed = max(0, b.negate().sub(pierw));
    const za = min(dystans, b.negate().add(pierw));
    const baza = b.negate().sub(pb);
    const start = oko.lessThan(PODSTAWA).select(b.negate().add(pb), przed).toVar();
    const koniec = db.greaterThan(0).and(baza.greaterThan(0)).select(min(za, baza), za).toVar();
    const dal = smoothstep(120, 650, oko).toVar();
    const cienkie = vec4(0).toVar();
    const dh = delta(PIETRO_WYSOKIE).toVar();
    const t = b.negate().add(sqrt(max(0, dh)).mul(oko.lessThan(PIETRO_WYSOKIE).select(1, -1))).toVar();
    If(dh.greaterThan(0).and(t.greaterThan(0)).and(t.lessThan(dystans)), () => {
      cienkie.assign(pierzaste(p, o.add(ray.mul(t)), ray, dal));
    });
    const spod = oko.lessThan(PIETRO_WYSOKIE);
    If(spod, () => { wynik.assign(mix(wynik, cienkie.rgb, cienkie.a)); });
    If(d.greaterThan(0).and(koniec.greaterThan(start)).and(p.w.w.lessThan(1)), () => {
      objetosc(p, ray, o, start, koniec, R, dal, wynik, oko);
    });
    If(oko.greaterThanEqual(PIETRO_WYSOKIE), () => { wynik.assign(mix(wynik, cienkie.rgb, cienkie.a)); });
  });
  return wynik;
}
