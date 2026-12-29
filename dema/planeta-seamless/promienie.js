// Pole światła na płaszczyźnie prostopadłej do Słońca. Kilometry od środka
// planety. Każdy punkt prostej równoległej do światła ma ten sam adres UV.
import { LinearFilter, StorageTexture, Vector2, Vector3, Vector4 } from 'three/webgpu';
import {
  Fn, If, Loop, Return, ceil, clamp, dot, exp, float, fract, instanceIndex, int, length, max, min, mix, normalize, pow,
  smoothstep, sqrt, texture, textureStore, uniform, uvec2, vec2, vec3, vec4
} from 'three/tsl';
import { smooth } from './pole.js';
import { PODSTAWA, STROP } from './poleChmur.js';
import { BARWY_SMUG, barwaProfilu } from './profil.js';

const BOK = 384, KROK = 0.125, ROZMIAR = BOK * KROK;
export const ZASIEG_SMUG = 21;
const odw = x => float(1).sub(x);
const os = () => uniform(new Vector3());

export function mapaSwiatla(u, R, parametry, gestosc) {
  const mapa = new StorageTexture(BOK, BOK);
  mapa.name = 'Planeta 21 — światło pod chmurami';
  mapa.minFilter = mapa.magFilter = LinearFilter;
  mapa.generateMipmaps = false;
  const X = os(), Y = os(), S = os(), srodek = uniform(new Vector2()), uv = uniform(new Vector2());
  const waga = u.wspolne ? u.wspolne.wez('waga smug', () => uniform(0)) : uniform(0);
  const granice = u.wycinki ? uniform(new Vector4(-1, -1, 2, 2)) : null;
  // Strona miasta trzyma smugi do samego zachodu (`u.smugiNisko` = { od, kres, dzien }). Promień prawie równoległy do warstwy chmur biegnie
  // w niej ponad sto kilometrów i zawsze trafiałby w chmurę, więc ukos liczy się najwyżej jak przy Słońcu 15° nad horyzontem.
  const nisko = u.smugiNisko, ukos = nisko ? uniform(1) : null;
  const wypiek = Fn(() => {
    const id = uvec2(instanceIndex.mod(BOK), instanceIndex.div(BOK));
    if (granice) {
      const t = vec2(id).add(0.5).div(BOK).toVar();
      If(t.x.lessThan(granice.x).or(t.y.lessThan(granice.y))
        .or(t.x.greaterThan(granice.z)).or(t.y.greaterThan(granice.w)), () => { Return(); });
    }
    const xy = vec2(id).add(0.5 - BOK / 2).mul(KROK).add(srodek).toVar();
    const najblizej = X.mul(xy.x).add(Y.mul(xy.y)).toVar();
    const r2 = dot(xy, xy).toVar();
    // Przecięcia ze sferą po dziennej stronie. Oba końce i faza próbek
    // pozostają w świecie przy ruchu kamery, także podczas lotu wzdłuż S.
    const doSfery = h => sqrt(max(0, float((R + h) ** 2).sub(r2)));
    const od = doSfery(PODSTAWA).toVar(), doKm = doSfery(STROP).toVar();
    const tau = vec4(0).toVar();
    If(doKm.greaterThan(od), () => {
      const p = parametry();
      const n = mix(36, 20, u.oszczedne).toVar();
      const krok = doKm.sub(od).div(n).toVar();
      Loop(int(n), ({ i }) => {
        // Przy niskim Słońcu próbki leżą co kilka kilometrów. Równe odstępy trafiały w to samo miejsce powtarzalnego szumu i snopy układały się
        // w grzebień, więc strona miasta rozkłada je według złotego podziału.
        const d = od.add(float(i).add(nisko ? fract(float(i).mul(0.618034)) : 0.5).mul(krok));
        const q = najblizej.add(S.mul(d)).toVar();
        const h = length(q).sub(R).toVar();
        const masa = gestosc(p, q, h, normalize(q).toVar());
        // Cztery przekroje pozwalają wyjrzeć ponad cień na zboczu oraz
        // polecieć przez lukę. Przejście ma szerokość jednej próbki.
        const pietra = clamp(h.sub(vec4(PODSTAWA, 2.45, 3.8, 5.6)).mul(n.div(STROP - PODSTAWA)).add(0.5), 0, 1);
        tau.addAssign(pietra.mul(masa));
      });
      tau.mulAssign((ukos ? krok.mul(ukos) : krok).mul(-3.65));
    });
    textureStore(mapa, id, exp(tau));
  })().compute(BOK * BOK, [128]).setName('planeta21Przeswity');

  function ustawOsie() {
    const z = u.Z.value, sun = u.sun.value, s = S.value;
    s.copy(u.E.value).multiplyScalar(sun.x).addScaledVector(u.N.value, sun.y).addScaledVector(z, sun.z).normalize();
    const x = X.value.set(s.z, 0, -s.x);
    if (x.lengthSq() < 1e-10) x.set(1, 0, 0);
    const y = Y.value.crossVectors(s, x.normalize()).normalize();
    x.crossVectors(y, s);
    // Kwantyzujemy wyłącznie środek okna. Resztę adresu wyznacza CPU
    // w double, shader zaczyna od przesunięć względem punktu pod kamerą.
    const a = z.dot(x) * R, b = z.dot(y) * R;
    const c = srodek.value.set(Math.round(a / KROK) * KROK, Math.round(b / KROK) * KROK);
    uv.value.set((a - c.x) / ROZMIAR + 0.5, (b - c.y) / ROZMIAR + 0.5);
  }
  // W locie w dół ograniczamy wypiek do rzutu ostrosłupa na mapę
  // światła. Przy mu ≥ 0,15 z maks. 7,8 km promień trafi w powierzchnię
  // w ciągu 58 km. Zapas 800 m obejmuje krzywiznę, falę i filtr tekstury.
  // Osobno zachowujemy pełne 21 km całki smug dla każdego kierunku.
  const promien = new Vector3();
  function ogranicz() {
    const { rogi, mu } = u.wycinki.kadr;
    if (mu < 0.15) {
      granice.value.set(-1, -1, 2, 2);
      return;
    }
    const h = (u.wys.value + u.baza.value) * 0.001;
    const x = h * u.Z.value.dot(X.value), y = h * u.Z.value.dot(Y.value);
    let x0 = x, x1 = x, y0 = y, y1 = y;
    for (let i = 0; i < 4; i++) {
      const rog = rogi[i];
      const t = Math.max(ZASIEG_SMUG, (h + 0.8) / -rog.z);
      promien.copy(u.E.value).multiplyScalar(rog.x).addScaledVector(u.N.value, rog.y).addScaledVector(u.Z.value, rog.z);
      const a = x + t * promien.dot(X.value), b = y + t * promien.dot(Y.value);
      x0 = Math.min(x0, a); y0 = Math.min(y0, b);
      x1 = Math.max(x1, a); y1 = Math.max(y1, b);
    }
    const p = uv.value;
    granice.value.set(p.x + (x0 - 0.8) / ROZMIAR, p.y + (y0 - 0.8) / ROZMIAR,
      p.x + (x1 + 0.8) / ROZMIAR, p.y + (y1 + 0.8) / ROZMIAR);
  }
  const krok = {
    name: 'Planeta 21 — światło w prześwitach',
    warm({ renderer }) { ustawOsie(); renderer.compute(wypiek); },
    update({ renderer }) {
      // Nocą w mieście światłem jest księżyc, a smugi mają barwę Słońca.
      const dzien = nisko ? nisko.dzien : 1 - (u.gwiazdyNoca?.value ?? 0);
      if (ukos) ukos.value = Math.min(1, Math.max(0.03, u.sun.value.z / 0.26));
      waga.value = u.obloki.value * (1 - u.pogoda.value.w) * smooth(nisko?.od ?? 0.04, nisko?.kres ?? 0.16, u.sun.value.z) * dzien
        * (1 - smooth(3600, 7800, u.wys.value + u.baza.value));
      if (!waga.value) return;
      ustawOsie();
      if (granice) ogranicz();
      renderer.compute(wypiek);
      return true;
    }
  };
  return { mapa, krok, wypiek, X, Y, uv, waga, granice, kmNaTeksel: KROK };
}

const rzut = (m, v) => vec2(dot(v, m.X), dot(v, m.Y)).div(ROZMIAR);

function przeswit(m, uv, h) {
  const t = texture(m.mapa, uv, float(0)).toVar();
  const dol = mix(t.r, t.g, smoothstep(1.58, 2.45, h));
  const gora = mix(t.b, t.a, smoothstep(3.8, 5.6, h));
  return mix(dol, gora, smoothstep(2.45, 3.8, h));
}

/** Światło Słońca 0…1 wzdłuż promienia: `ray` w osiach planety, `oko` [km n.p.m.]. Zwraca funkcję (droga [km], wysokość [km]). */
export function swiatloNaPromieniu(m, u, ray, oko) {
  const uv = m.uv.add(rzut(m, u.Z).mul(oko)).toVar(), duv = rzut(m, ray).toVar();
  return (d, h) => przeswit(m, uv.add(duv.mul(d)), h);
}

export function cienPrzeswitow(m, u, R, dir, h, zaslona) {
  const w = float(0).toVar();
  If(m.waga.greaterThan(0), () => {
    const q = dir.sub(u.Z).mul(R).add(dir.mul(h));
    const uv = m.uv.add(rzut(m, q)).toVar();
    const brzeg = uv.sub(0.5).abs();
    w.assign(m.waga.mul(odw(smoothstep(0.37, 0.49, max(brzeg.x, brzeg.y))))
      .mul(odw(smoothstep(4.5, 6, h))));
    zaslona.assign(odw(przeswit(m, uv, h)));
  });
  return w;
}

// Całka rozpraszania w powietrzu od oka do powierzchni albo widocznej
// ściany chmury. Te same współrzędne na niebie, ziemi, wodzie i liściach.
function rozproszenie(m, u, ray, kier, oko, koniec, grupa = 1) {
  const suma = vec2(0).toVar();
  // Stały krok, jedynie ostatni przedział skracamy przy przeszkodzie.
  // Tuż przed okiem (kamień lub liść) wystarcza jedna próbka.
  const krok = mix(ZASIEG_SMUG / 96, ZASIEG_SMUG / 48, u.oszczedne).toVar();
  const uv = m.uv.add(rzut(m, u.Z).mul(oko)).toVar(), duv = rzut(m, ray).toVar();
  // Powyżej 5,6 km gęstość pyłu jest zerowa. Przycinamy tylko zakres
  // indeksów, zachowując położenie próbek i długość ostatniej komórki.
  const zasieg = float(5.6).sub(oko).toVar();
  const odKm = max(0, zasieg.negate()).div(max(0.00001, kier.z.negate()));
  const doKm = max(0, zasieg).div(max(0.00001, kier.z));
  const poczatek = kier.z.lessThan(-0.00001).select(min(koniec, odKm), 0);
  const koniecKm = kier.z.greaterThan(0.00001).select(min(koniec, doKm), koniec);
  // W przekroju Atlasa udostępniamy karcie cztery niezależne odczyty
  // światła w jednym obiegu. Kolejność sumowania pozostaje bez zmian.
  const koniecPetli = int(ceil(koniecKm.div(krok))).toVar();
  Loop({ start: int(poczatek.div(krok)), end: koniecPetli, update: grupa }, ({ i }) => {
    for (let j = 0; j < grupa; j++) {
      const indeks = j ? i.add(j) : i;
      const od = float(indeks).mul(krok);
      const dlugosc = min(krok, koniec.sub(od));
      const dt = (j ? indeks.lessThan(koniecPetli).select(dlugosc, 0) : dlugosc).toVar();
      const d = od.add(dt.mul(0.5)).toVar();
      const h = max(0, oko.add(kier.z.mul(d))).toVar();
      const swiatlo = przeswit(m, uv.add(duv.mul(d)), h).toVar();
      const pyl = exp(d.mul(-0.078).add(h.mul(-0.31))).mul(odw(smoothstep(3.8, 5.6, h)));
      suma.addAssign(vec2(swiatlo.mul(swiatlo), odw(swiatlo)).mul(pyl.mul(dt)));
    }
  });
  suma.mulAssign(m.waga.mul(smoothstep(0.025, 0.13, koniec)));
  return suma;
}

export function rozproszenieLotu(m, u, ray, kier, oko, koniec) {
  const suma = vec2(0).toVar();
  If(m.waga.greaterThan(0).and(koniec.greaterThan(0.025)), () => {
    suma.assign(rozproszenie(m, u, ray, kier, oko, koniec, 4));
  });
  return suma;
}

export function smugi(m, u, ray, kier, oko, koniec, wynik, ekran = null, gotowe = null) {
  If(m.waga.greaterThan(0).and(koniec.greaterThan(0.025)), () => {
    const suma = ekran?.smugi ? ekran.smugi(gotowe) : rozproszenie(m, u, ray, kier, oko, koniec);
    nalozSmugi(u, kier, koniec, suma, wynik);
  });
}

// Na sylwetce okrętu używamy rozproszenia zapisanego dla tego samego piksela.
export function nalozSmugi(u, kier, koniec, suma, wynik) {
  const cos = clamp(dot(kier, u.sun), 0, 1).toVar();
  const barwa = mix(vec3(1, 0.47, 0.23), vec3(1, 0.83, 0.59), smoothstep(0.06, 0.46, u.sun.z));
  const faza = float(0.004).add(pow(cos, 5).mul(0.117)).add(pow(cos, 26).mul(0.31))
    .add(pow(cos, 128).mul(0.81));
  const cien = exp(suma.y.mul(-0.239));
  const ton = dot(wynik, vec3(0.24, 0.63, 0.13));
  // Pod niską pokrywą daleki grunt i niebo zbiegają się do barwy
  // rozproszonego światła. Prześwity nadal świecą na tym tle.
  const dal = smoothstep(13, ZASIEG_SMUG, koniec).mul(odw(smoothstep(0.02, 0.13, kier.z.abs())));
  const mgliste = barwaProfilu(u.profil?.chmury?.smugi, BARWY_SMUG.smugi).add(barwa.mul(pow(cos, 7).mul(0.014)));
  const przygaszone = mix(wynik, ton.mul(barwaProfilu(u.profil?.chmury?.podSmugami, BARWY_SMUG.podSmugami)), odw(cien).mul(0.62)).mul(cien);
  const tlo = mix(przygaszone, mgliste, dal.mul(odw(cien)).mul(0.86));
  // Jasność popołudniowego nieba zawiera już rozpraszanie przy
  // bezchmurnym Słońcu. Wydobywamy kontrast światła wśród cieni.
  const kontrast = mix(0.095, 1.72, smoothstep(0, 2.6, suma.y));
  wynik.assign(tlo.add(barwa.mul(faza).mul(suma.x).mul(kontrast)));
}
