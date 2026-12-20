import { FloatType, HalfFloatType, Matrix4, RGFormat, StorageTexture, Vector2, Vector3 } from 'three/webgpu';
import {
  Fn, If, Return, atomicAdd, atomicLoad, atomicStore, clamp, dot, float, floor, fract, instancedArray,
  instanceIndex, max, min, mix, normalize, screenCoordinate, smoothstep, storageTexture, textureLoad,
  textureStore, uint, uniform, uvec2, vec2, vec3, vec4
} from 'three/tsl';
import { calaOrbita, calaPowloka, cienChmur, przekrojLotu, siatkaSwiatla, PODSTAWA } from './chmury.js';
import { PELNY_PRZELOT, START_PRZELOTU } from './przelot.js';

function pole(nazwa, typ = FloatType) {
  const t = new StorageTexture(1, 1);
  t.name = 'Planeta 21 — ' + nazwa;
  t.type = typ;
  t.generateMipmaps = false;
  return t;
}

// W r183 samo setSize zwalnia GPUTexture. Każdy czytelnik i pisarz
// musi odnowić wiązanie także po rozgrzewce w rozmiarze 1 × 1.
function dopasuj(t, x, y) {
  t.setSize(x, y);
  t.needsUpdate = true;
}

const watki = (w, h) => Math.ceil(w / 8) * Math.ceil(h / 8) * 64;
const liniowy = (i, rozmiar) => uvec2(i.mod(uint(rozmiar.x)), i.div(uint(rozmiar.x)));
const czytaj = (t, id) => storageTexture(t, id).setSampler(false).toReadOnly().toVar();

function blok8(rozmiar) {
  const w = uint(rozmiar.x).add(7).div(8);
  const blok = instanceIndex.div(64);
  const id = uvec2(blok.mod(w).mul(8).add(instanceIndex.mod(8)),
    blok.div(w).mul(8).add(instanceIndex.div(8).mod(8))).toVar();
  If(id.x.greaterThanEqual(uint(rozmiar.x)).or(id.y.greaterThanEqual(uint(rozmiar.y))), () => { Return(); });
  return id;
}

// Tylko bieżąca klatka. Cytadela zachowuje pełny marsz przez wiry przy
// kadłubie. Atlas rozdziela gładkie światło, krawędzie i kontakt z terenem.
export function chmuryLotu(tex, u, R, kamera) {
  const barwa = pole('chmury'), smuga = pole('droga światła');
  const buforPx = uniform(new Vector2(1, 1)), rozmiar = uniform(new Vector2(1, 1));
  const aktywne = uniform(0), rzut = uniform(new Matrix4()), widok = uniform(new Matrix4());
  const rog = new Vector3();
  const dane = tex.powierzchnia;
  const swiatlo = dane && !tex.zmianaChmur ? siatkaSwiatla(tex, u, R) : null;
  if (!dane) smuga.format = RGFormat;

  const jadro = (nazwa, wymiar, oblicz, adres = blok8) => Fn(() => {
    const id = adres(wymiar);
    const ekran = vec2(id).add(0.5).div(wymiar).mul(vec2(2, -2)).add(vec2(-1, 1));
    const lok = rzut.mul(vec4(ekran, 1, 1)).xyz;
    const kier = normalize(widok.mul(vec4(lok, 0)).xyz).toVar();
    oblicz(id, kier);
  })().compute(1, [64]).setName(nazwa);

  const lokalne = (nazwa, tylkoLawica) => jadro(nazwa, rozmiar, (id, kier) => {
    calaPowloka(tex, u, R, kier, buforPx.y, tylkoLawica, (kolor, droga) => {
      textureStore(barwa, id, kolor);
      textureStore(smuga, id, droga);
    }, !!dane, swiatlo);
  });
  const marsz = lokalne(dane ? 'atlasChmuryLotu' : 'cytadelaChmuryLotu', false);
  const lawica = tex.zmianaChmur?.lawica ? lokalne('cytadelaLawica', true) : null;

  function przygotuj(renderer) {
    renderer.getDrawingBufferSize(buforPx.value);
    const { x, y } = rozmiar.value.copy(buforPx.value).multiplyScalar(dane ? 0.5 : 1).ceil();
    if (x !== barwa.image.width || y !== barwa.image.height) {
      dopasuj(barwa, x, y);
      dopasuj(smuga, x, y);
      marsz.count = watki(x, y);
      if (lawica) lawica.count = marsz.count;
    }
    rzut.value.copy(kamera.projectionMatrixInverse);
    widok.value.copy(kamera.matrixWorld);
    aktywne.value = 1;
  }

  function skrajnyKierunek() {
    if (u.wycinki) return u.wycinki.kadr.mu;
    let mu = 1;
    for (let i = 0; i < 4; i++) {
      rog.set((i & 1) * 2 - 1, (i & 2) - 1, 0.5)
        .applyMatrix4(kamera.projectionMatrixInverse).applyQuaternion(kamera.quaternion).normalize();
      mu = Math.min(mu, -rog.z);
    }
    return mu;
  }

  // Skrajny promień stożka przez cztery narożniki ma najdłuższą drogę
  // do podstawy chmur. Gdy nie trafia w nią, używamy pełnej pogody.
  // Z 18 km jednolitego pokrycia zostawiamy 4,5 km na próbkę Słońca
  // (2,28 km), przesunięcie kropel i krzywiznę. Wpływ oka niżu sięga
  // do 55 km plus odchylenia szumu i wysokości, stąd osobny zapas.
  function wewnatrz(h) {
    if (tex.zmianaChmur?.lawica?.value !== 1 || u.fazaChmur.value.w < 100) return false;
    const mu = skrajnyKierunek();
    if (mu <= 0) return false;
    const r = R + h, b = mu * r, c = (h - PODSTAWA) * (r + R + PODSTAWA);
    if (b * b <= c) return false;
    const t = c / (b + Math.sqrt(b * b - c));
    const odOsi = R * u.Z.value.distanceTo(tex.zmianaChmur.osLadowiska);
    return odOsi + t < 13.5;
  }

  function naloz(wynik, powietrzeDo) {
    const id = uvec2(screenCoordinate.xy);
    const c = czytaj(barwa, id);
    const m = czytaj(smuga, id);
    polacz(wynik, powietrzeDo, c, m);
  }

  function polacz(wynik, powietrzeDo, c, m) {
    wynik.assign(c.rgb.add(wynik.mul(c.a)));
    // Dla pełnego odcinka suma wag próbek wynosi 1 − przepuszczalność.
    // Do momentu odległości dodajemy światło, które dotarło do gruntu.
    powietrzeDo.assign(m.x.add(m.y.mul(powietrzeDo)));
  }

  if (!dane) {
    const krok = {
      name: 'Cytadela — pełny przekrój chmur',
      warm({ renderer }) {
        renderer.compute(marsz);
        if (lawica) renderer.compute(lawica);
      },
      update({ renderer }) {
        aktywne.value = 0;
        const h = u.wys.value + u.baza.value;
        if (!u.obloki.value || u.pogoda.value.w === 1 ||
            h <= PODSTAWA * 1000 || h >= START_PRZELOTU || u.baza.value >= PODSTAWA * 1000) return;
        przygotuj(renderer);
        renderer.compute(lawica && wewnatrz(h * 0.001) ? lawica : marsz);
        return true;
      }
    };
    return { krok, naloz, aktywne };
  }

  const gora = pole('górne piętro', HalfFloatType);
  const przekroj = pole('światło i przepuszczalność', HalfFloatType);
  const oswietlenie = pole('droga, cień i smugi', HalfFloatType);

  // Trudne promienie zbieramy na GPU. Odczyt licznika przez CPU
  // zatrzymałby klatkę. Jeden piksel może trafić na listę najwyżej raz.
  // Po dwa bajty na współrzędną. RG16F traci nieparzyste wartości powyżej
  // 2048, a osobne pełne liczby float zajmują dwa razy więcej pamięci.
  const kolejka = new StorageTexture(1, 1);
  kolejka.name = 'Planeta 21 — piksele na krawędzi chmur';
  const rozmiarListy = instancedArray(1, 'uint').toAtomic();
  const zeruj = Fn(() => {
    atomicStore(rozmiarListy.element(0), uint(0));
  })().compute(1, [1]).setName('atlasZerujKrawedzie');
  function zKolejki(wymiar) {
    If(instanceIndex.greaterThanEqual(atomicLoad(rozmiarListy.element(0))), () => { Return(); });
    const q = floor(textureLoad(kolejka, liniowy(instanceIndex, wymiar)).mul(255).add(0.5)).toVar();
    return uvec2(q.xy.add(q.zw.mul(256))).toVar();
  }

  const kosmos = jadro('atlasChmuryOrbity', rozmiar, (id, kier) => {
    // Środek promienia leży między pikselami głębi. Uśrednienie
    // czterech trafień usuwa pół piksela przesunięcia na pochyłym stoku.
    const { a, b, c, d, biliniowo } = sasiedzi(vec2(id).add(0.5), buforPx, rozmiar);
    const od = i => textureLoad(dane.glebia.tekstura, i).x.toVar();
    const A = od(a), B = od(b), C = od(c), D = od(d);
    const ziemia = min(min(A, B), min(C, D)).greaterThan(0);
    const dystans = ziemia.select(biliniowo(A, B, C, D), R * 10).toVar();
    textureStore(gora, id, calaOrbita(tex, u, R, kier, buforPx.y, dystans));
  });
  function skladaj(krawedz) {
    return (id, kier) => {
      const od = textureLoad(dane.glebia.tekstura, id).xy.toVar();
      const dystans = od.x.greaterThan(0).select(od.x, R * 10).toVar();
      const piksel = vec2(id).add(0.5).toVar();
      const zlec = () => {
        const indeks = atomicAdd(rozmiarListy.element(0), uint(1)).toVar();
        const p = vec2(id);
        textureStore(kolejka, liniowy(indeks, buforPx), vec4(p.mod(256), floor(p.div(256))).div(255));
        Return();
      };
      const lokalnie = (kolor, moment, d, koniec, f, dokladnie, grunt) =>
        odtworz(kolor, moment, d, koniec, f, krawedz ? dokladnie : zlec, grunt, piksel);
      const wysoko = (wynik, d, koniec, dal, dokladnie) =>
        orbita(wynik, d, koniec, dal, krawedz ? dokladnie : zlec, piksel);
      const probka = przekrojLotu(tex, u, R, kier, buforPx.y, dystans, lokalnie, wysoko);
      const cien = float(1).toVar();
      If(od.x.greaterThan(0).and(probka.barwa.a.greaterThan(0)), () => {
        const lokalny = normalize(kier.mul(dystans).add(vec3(0, 0, u.wys.add(u.baza).mul(0.001).add(R)))).toVar();
        const dir = u.E.mul(lokalny.x).add(u.N.mul(lokalny.y)).add(u.Z.mul(lokalny.z)).toVar();
        cien.assign(cienChmur(tex, u, R, dir, od.y, dot(lokalny, u.sun), buforPx.y));
      });
      textureStore(przekroj, id, probka.barwa);
      textureStore(oswietlenie, id, vec4(probka.powietrzeDo, cien, probka.rozproszenie));
    };
  }
  const gladkie = jadro('atlasAtmosfera', buforPx, skladaj(false));
  const krawedzie = jadro('atlasKrawedzie', buforPx, skladaj(true), zKolejki);
  const atmosfera = [zeruj, gladkie, krawedzie];

  function sasiedzi(piksel = screenCoordinate.xy, cel = rozmiar, zrodlo = buforPx) {
    const q = piksel.mul(cel).div(zrodlo).sub(0.5).toVar();
    const baza = floor(q).toVar(), f = fract(q).toVar();
    const id = (x, y) => uvec2(clamp(baza.add(vec2(x, y)), vec2(0), cel.sub(1))).toVar();
    const a = id(0, 0), b = id(1, 0), c = id(0, 1), d = id(1, 1);
    const biliniowo = (x, y, z, w) => mix(mix(x, y, f.x), mix(z, w, f.x), f.y).toVar();
    return { a, b, c, d, biliniowo };
  }

  function kontrast(A, B, C, D) {
    const rozrzut = max(max(A, B), max(C, D)).sub(min(min(A, B), min(C, D))).toVar();
    return max(max(rozrzut.x, rozrzut.y), max(rozrzut.z, rozrzut.w));
  }

  // Cztery promienie górnego piętra są już przycięte głębią. Jeśli skała
  // wchodzi w powłokę i sąsiedzi się różnią, dochodzimy do niej osobno.
  function orbita(wynik, dystans, koniec, dal, dokladnie, piksel) {
    const { a, b, c, d, biliniowo } = sasiedzi(piksel);
    const A = textureLoad(gora, a).toVar(), B = textureLoad(gora, b).toVar(), C = textureLoad(gora, c).toVar(), D = textureLoad(gora, d).toVar();
    const brzeg = dystans.lessThan(koniec).select(smoothstep(0.035, 0.06, kontrast(A, B, C, D).mul(dal)), 0).toVar();
    If(brzeg.greaterThan(0), dokladnie);
    wynik.assign(mix(biliniowo(A, B, C, D), wynik, brzeg));
  }

  // Tylko gładkie światło rozproszone interpolujemy na siatce co dwa
  // piksele. Próg na czterech sąsiadach chroni ostre krawędzie i prześwity
  // pod Słońce. Tło i smugi używają rzeczywistej głębi każdego fragmentu.
  function odtworz(wynik, powietrzeDo, dystans, koniec, filtr, dokladnie, grunt, piksel) {
    const { a, b, c, d, biliniowo } = sasiedzi(piksel);
    const A = czytaj(barwa, a), B = czytaj(barwa, b), C = czytaj(barwa, c), D = czytaj(barwa, d);
    const M = textureLoad(smuga, a).toVar(), N = textureLoad(smuga, b).toVar(), O = textureLoad(smuga, c).toVar(), P = textureLoad(smuga, d).toVar();
    // Wygaszamy poprawkę płynnie, proporcjonalnie do widocznego
    // kontrastu po zmieszaniu pięter. Nie ma historii ani losowania.
    const brzeg = smoothstep(0.14, 0.21, kontrast(A, B, C, D).mul(float(1).sub(filtr))).toVar();
    // M.zw obejmuje pierwszą i ostatnią niepustą komórkę. Gdy góra
    // przecina powłokę, może wciąż leżeć za całą widoczną chmurą.
    const za = max(max(M.w, N.w), max(O.w, P.w));
    const przed = min(min(M.z, N.z), min(O.z, P.z));
    const calosc = dystans.greaterThanEqual(koniec).or(dystans.greaterThanEqual(za)).toVar();
    const tlo = vec3(0).toVar(), droga = float(0).toVar();
    tlo.assign(wynik);
    droga.assign(powietrzeDo);
    If(aktywne.lessThan(1).or(brzeg.greaterThan(0)).or(calosc.not().and(dystans.greaterThan(przed))), dokladnie);
    If(aktywne.greaterThan(0).and(calosc).and(brzeg.lessThan(1)), () => {
      const kolor = biliniowo(A, B, C, D);
      polacz(tlo, droga, kolor, biliniowo(M, N, O, P));
      if (grunt) grunt.assign(mix(kolor.a, grunt, brzeg));
      wynik.assign(mix(tlo, wynik, brzeg));
      powietrzeDo.assign(mix(droga, powietrzeDo, brzeg));
    });
  }

  // Na grani próbka MSAA może należeć do innego zbocza niż środek
  // piksela. Dobieramy wtedy przekrój po stronie tej samej skały.
  // Tolerancja 60 m lub 1‰ odległości odcina drobne przesunięcie
  // na stoku, gdzie zmiana sąsiada powodowałaby migotanie detalu.
  function zgodnyPiksel(dystans) {
    const srodek = floor(screenCoordinate.xy).toVar();
    const id = uvec2(srodek).toVar();
    const roznica = i => textureLoad(dane.glebia.tekstura, i).x.sub(dystans).abs().toVar();
    const blad = roznica(id);
    If(blad.greaterThan(max(0.060, dystans.mul(0.001))), () => {
      const wez = (x, y) => {
        const q = uvec2(clamp(srodek.add(vec2(x, y)), vec2(0), buforPx.sub(1))).toVar();
        const d = roznica(q);
        const lepszy = d.lessThan(blad).toVar();
        id.assign(lepszy.select(q, id));
        blad.assign(min(blad, d));
      };
      wez(-1, 0); wez(1, 0); wez(0, -1); wez(0, 1);
    });
    return id;
  }

  function nalozPrzekroj(wynik, powietrzeDo, grunt, dystans) {
    const id = grunt ? zgodnyPiksel(dystans) : uvec2(screenCoordinate.xy);
    const c = czytaj(przekroj, id);
    wynik.assign(c.rgb.add(wynik.mul(c.a)));
    if (grunt) grunt.assign(c.a);
    powietrzeDo.assign(czytaj(oswietlenie, id).x);
  }

  function cien() {
    return aktywne.greaterThan(0).select(czytaj(oswietlenie, uvec2(screenCoordinate.xy)).y, 1);
  }
  function smugi() {
    return czytaj(oswietlenie, uvec2(screenCoordinate.xy)).zw;
  }

  const krok = {
    name: 'Atlas — przekrój chmur',
    warm({ renderer }) {
      dane.glebia.warm(dane.model);
      renderer.compute(marsz);
      if (swiatlo) renderer.compute(swiatlo.jadro);
      renderer.compute(kosmos);
      for (const n of atmosfera) renderer.compute(n);
    },
    update({ renderer }) {
      const h = u.wys.value + u.baza.value;
      aktywne.value = 0;
      if (h >= PELNY_PRZELOT) return;
      if (!u.obloki.value) {
        // W przejściu cel zawiera też barwę globu z przelotu.
        if (h <= START_PRZELOTU) return;
        renderer.getDrawingBufferSize(buforPx.value);
        dane.glebia.rysuj(dane.model, dane.kula, buforPx.value.x, buforPx.value.y);
        return true;
      }
      przygotuj(renderer);
      const { x, y } = rozmiar.value;
      const { x: szer, y: wys } = buforPx.value;
      if (x !== gora.image.width || y !== gora.image.height) {
        dopasuj(gora, x, y);
        kosmos.count = marsz.count;
      }
      if (szer !== przekroj.image.width || wys !== przekroj.image.height) {
        dopasuj(przekroj, szer, wys);
        dopasuj(oswietlenie, szer, wys);
        dopasuj(kolejka, szer, wys);
        gladkie.count = watki(szer, wys);
        krawedzie.count = szer * wys;
      }
      // Poniżej podstawy przy widoku w dół wystarczy cień i światło.
      // Zapas obejmuje krzywiznę planety do 58 km.
      if (h > PODSTAWA * 1000 || skrajnyKierunek() < 58 / R) {
        if (swiatlo?.ustaw(h)) renderer.compute(swiatlo.jadro);
        renderer.compute(marsz);
      }
      dane.glebia.rysuj(dane.model, dane.kula, szer, wys);
      if (u.powloka.value.z > 0) renderer.compute(kosmos);
      renderer.compute(atmosfera);
      return true;
    }
  };
  return { krok, aktywne, odtworz, przekroj: nalozPrzekroj, cien, smugi };
}
