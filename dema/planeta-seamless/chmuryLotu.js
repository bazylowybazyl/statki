import { FloatType, HalfFloatType, Matrix4, RGFormat, StorageTexture, Vector2, Vector3, Vector4 } from 'three/webgpu';
import {
  Fn, If, Return, atomicAdd, atomicLoad, atomicStore, clamp, dot, float, floor, fract, instancedArray,
  instanceIndex, max, min, mix, normalize, screenCoordinate, smoothstep, storageTexture, textureLoad,
  step, textureStore, uint, uniform, uvec2, vec2, vec3, vec4
} from 'three/tsl';
import { blaskSladu, calaOrbita, calaPowloka, cienChmur, przekrojLotu, siatkaSwiatla, PODSTAWA } from './chmury.js';
import { PELNY_PRZELOT, START_PRZELOTU, zaslonaPrzelotu } from './przelot.js';
import { obiektyWChmurach } from './obiektyWChmurach.js';

// Progi widoczności materiału terenu za jasną chmurą w HDR.
export const PROG_KRYCIA = 0.002, JASNY_OBLOK = 0.4;
const KONIEC_PAR = 14000;

function nowePole(nazwa, typ = FloatType) {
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
  // Tekstury i liczby ekranu są jedne dla wszystkich planet gry (`wspolneDlaPlanet` w `profil.js`).
  const W = u.wspolne;
  const pole = (nazwa, typ) => W ? W.wez('chmury: ' + nazwa, () => nowePole(nazwa, typ)) : nowePole(nazwa, typ);
  const liczba = (nazwa, v) => W ? W.wez('chmury: ' + nazwa, () => uniform(v)) : uniform(v);
  const barwa = pole('chmury'), smuga = pole('droga światła');
  // Ekran, prostokąt chmur (`skala` ekranu) i jego połowa dla marszu. Tekstury mają zawsze rozmiar ekranu, a praca
  // i odczyty obejmują sam prostokąt od rogu, więc skalę wolno zmieniać co klatkę bez tworzenia tekstur.
  const ekranPx = liczba('ekran', new Vector2(1, 1)), buforPx = liczba('bufor', new Vector2(1, 1)), rozmiar = liczba('rozmiar', new Vector2(1, 1));
  // Ta sama połowa we współrzędnych tekstury: udział boków i ostatni teksel, którego wolno dotknąć filtrem.
  const profilUV = liczba('profilUV', new Vector4(1, 1, 1, 1));
  // Grunt bywa cieniowany w mniejszym celu (`gruntWSkali.js`). Tam piksel trzeba przeliczyć na ekran.
  const naEkran = liczba('na ekran', new Vector2(1, 1)), ekran = () => screenCoordinate.xy.mul(naEkran);
  let skala = 1;
  const aktywne = liczba('aktywne', 0), rzut = liczba('rzut', new Matrix4()), widok = liczba('widok', new Matrix4());
  const rog = new Vector3();
  const dane = tex.powierzchnia;
  const swiatlo = dane && (!tex.zmianaChmur || tex.zmianaChmur.siatkaSwiatla) ? siatkaSwiatla(tex, u, R) : null;
  if (!dane) smuga.format = RGFormat;

  const jadro = (nazwa, wymiar, oblicz, adres = blok8, okno = null) => Fn(() => {
    const id = adres(wymiar);
    const piksel = vec2(id).add(0.5);
    const ekran = (okno ? piksel.add(okno.xy) : piksel).div(wymiar).mul(vec2(2, -2)).add(vec2(-1, 1));
    const lok = rzut.mul(vec4(ekran, 1, 1)).xyz;
    const kier = normalize(widok.mul(vec4(lok, 0)).xyz).toVar();
    oblicz(id, kier);
  })().compute(1, [64]).setName(nazwa);

  // Na podświetlonej ścianie prześwitu głębokość światła zmienia
  // się szybciej od gęstości. Sąsiednie pary dostają dwie dalsze
  // fazy. Filtr 1:2:1 pomiędzy nimi waży każdą ćwiartkę po równo.
  function podSlonce(kier) {
    const k = tex.zmianaChmur?.oknoOplywu;
    if (!k) return float(0);
    const d = k.xyz.sub(u.Z.mul(u.wys.add(u.baza).mul(0.001).add(R))).toVar();
    const lokalnie = vec3(dot(d,u.E), dot(d,u.N), dot(d,u.Z));
    return blaskSladu(k, lokalnie, kier, dot(kier,u.sun), kier.z);
  }

  // Długie, niemal poziome promienie zdradzają odstęp próbek. Każda
  // faza jest obecna już w bieżącej klatce, także przy szybkich obrotach.
  function wagaPary(kier, blask = podSlonce(kier)) {
    const skos = float(1).sub(smoothstep(0.35, 0.67, kier.z.abs()));
    return max(skos, blask).mul(float(1).sub(smoothstep(9800, KONIEC_PAR, u.wys.add(u.baza)))).toVar();
  }

  const lokalne = (nazwa, tylkoLawica) => jadro(nazwa, rozmiar, (id, kier) => {
    const blask = dane ? podSlonce(kier) : null;
    const faza = dane ? float(id.x.add(id.y).mod(2)).mul(0.5).sub(0.25)
      .add(float(id.x.mod(2)).mul(0.25).sub(0.125).mul(blask)).mul(wagaPary(kier,blask)).toVar() : null;
    const profil = dane ? obiekty.kolumna(id) : null;
    // Dokładność marszu wynika z rozmiaru ekranu, nie prostokąta, więc skala nie zmienia kształtu chmur.
    calaPowloka(tex, u, R, kier, (dane ? ekranPx : buforPx).y, tylkoLawica, (kolor, droga) => {
      textureStore(barwa, id, kolor);
      textureStore(smuga, id, droga);
    }, !!dane, swiatlo, dane ? () => glebia(id) : null, faza, profil);
    profil?.zapisz();
  });
  const marsz = lokalne(dane ? 'atlasChmuryLotu' : 'cytadelaChmuryLotu', false);
  const lawica = tex.zmianaChmur?.lawica ? lokalne('cytadelaLawica', true) : null;

  const polowa = v => Math.ceil(v * (dane ? 0.5 : 1));
  function zmierz(renderer, s) {
    renderer.getDrawingBufferSize(ekranPx.value);
    buforPx.value.copy(ekranPx.value).multiplyScalar(s).ceil();
  }

  function przygotuj(renderer, s = 1) {
    zmierz(renderer, s);
    const szer = polowa(ekranPx.value.x), wys = polowa(ekranPx.value.y);
    if (szer !== barwa.image.width || wys !== barwa.image.height) {
      dopasuj(barwa, szer, wys);
      dopasuj(smuga, szer, wys);
    }
    const { x, y } = rozmiar.value.set(polowa(buforPx.value.x), polowa(buforPx.value.y));
    profilUV.value.set(x / szer, y / wys, (x - 0.5) / szer, (y - 0.5) / wys);
    marsz.count = watki(x, y);
    if (lawica) lawica.count = marsz.count;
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
    const droga = () => { powietrzeDo.assign(m.x.add(m.y.mul(powietrzeDo))); };
    if (dane) If(tex.swiatlo.waga.greaterThan(0), droga);
    else droga();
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

  const gora = pole('górne piętro lub pary przy horyzoncie', HalfFloatType);
  const przekroj = pole('światło i przepuszczalność', HalfFloatType);
  const oswietlenie = pole('droga, cień i smugi', HalfFloatType);
  const obiekty = obiektyWChmurach(pole, u.zwykle ?? u, R, aktywne, { przekroj, oswietlenie, zEkranu, zaGruntem, profilUV }, tex.swiatlo.waga);
  const nadStatkiem = jadro('atlasZaslonaPrzelotu', buforPx, (id, kier) => {
    textureStore(przekroj, id, zaslonaPrzelotu(tex, u, R, kier, ekranPx.y, obiekty.okno.z));
  }, () => blok8(obiekty.okno.ww), obiekty.okno);

  // Trudne promienie zbieramy na GPU. Odczyt licznika przez CPU
  // zatrzymałby klatkę. Jeden piksel może trafić na listę najwyżej raz.
  // Po dwa bajty na współrzędną. RG16F traci nieparzyste wartości powyżej
  // 2048, a osobne pełne liczby float zajmują dwa razy więcej pamięci.
  const nowaKolejka = () => {
    const t = new StorageTexture(1, 1);
    t.name = 'Planeta 21 — piksele na krawędzi chmur';
    return t;
  };
  const kolejka = W ? W.wez('chmury: kolejka', nowaKolejka) : nowaKolejka();
  const rozmiarListy = instancedArray(1, 'uint').toAtomic();
  const zeruj = Fn(() => {
    atomicStore(rozmiarListy.element(0), uint(0));
  })().compute(1, [1]).setName('atlasZerujKrawedzie');
  function zKolejki(wymiar) {
    If(instanceIndex.greaterThanEqual(atomicLoad(rozmiarListy.element(0))), () => { Return(); });
    const q = floor(textureLoad(kolejka, liniowy(instanceIndex, wymiar)).mul(255).add(0.5)).toVar();
    return uvec2(q.xy.add(q.zw.mul(256))).toVar();
  }

  function glebia(id) {
    // Środek promienia leży między pikselami głębi. Uśrednienie
    // czterech trafień usuwa pół piksela przesunięcia na pochyłym stoku.
    const { a, b, c, d, biliniowo } = sasiedzi(vec2(id).add(0.5), buforPx, rozmiar);
    const od = i => textureLoad(dane.glebia.tekstura, i).x.abs().toVar();
    const A = od(a), B = od(b), C = od(c), D = od(d);
    const ziemia = min(min(A, B), min(C, D)).greaterThan(0);
    return ziemia.select(biliniowo(A, B, C, D), R * 10).toVar();
  }
  const kosmos = jadro('atlasChmuryOrbity', rozmiar, (id, kier) => {
    textureStore(gora, id, calaOrbita(tex, u, R, kier, ekranPx.y, glebia(id)));
  });

  // Górne piętro pracuje dopiero od 40 km. Poniżej 14 km ten sam
  // bufor pomieści uśrednione pary. Filtr 1:2:1 w obu osiach daje
  // każdej fazie połowę wagi. Odbicie na brzegu zachowuje parzystość.
  const polaczPary = jadro('atlasPolaczPary', rozmiar, (id, kier) => {
    const waga = wagaPary(kier);
    const kolor = textureLoad(barwa, id).toVar();
    If(waga.greaterThan(0), () => {
      const kres = rozmiar.sub(1).toVar();
      const p = (i, j) => {
        const q = vec2(id).add(vec2(i, j)).abs();
        const odbicie = max(vec2(0), kres.sub(kres.sub(q).abs()));
        return textureLoad(barwa, uvec2(odbicie)).toVar();
      };
      const osie = p(-1, 0).add(p(1, 0)).add(p(0, -1)).add(p(0, 1));
      const skosy = p(-1, -1).add(p(1, 1)).add(p(-1, 1)).add(p(1, -1));
      const srednia = kolor.mul(0.25).add(osie.mul(0.125)).add(skosy.mul(0.0625));
      kolor.assign(mix(kolor, srednia, smoothstep(0, 0.13, waga)));
    });
    textureStore(gora, id, kolor);
  });

  function skladaj(krawedz) {
    return (id, kier) => {
      const od = textureLoad(dane.glebia.tekstura, id).xy.toVar();
      const dystans = od.x.notEqual(0).select(od.x.abs(), R * 10).toVar();
      const piksel = vec2(id).add(0.5).toVar();
      const zlec = () => {
        const indeks = atomicAdd(rozmiarListy.element(0), uint(1)).toVar();
        const p = vec2(id);
        textureStore(kolejka, liniowy(indeks, buforPx), vec4(p.mod(256), floor(p.div(256))).div(255));
        Return();
      };
      const lokalnie = (kolor, moment, d, koniec, f, dokladnie, grunt) =>
        odtworz(kolor, moment, d, koniec, f, krawedz ? dokladnie : zlec, grunt, kier, piksel);
      const wysoko = (wynik, d, koniec, dal, dokladnie) =>
        orbita(wynik, d, koniec, dal, krawedz ? dokladnie : zlec, piksel);
      const kolumna = () => {
        const { a, b, c, d, biliniowo } = sasiedzi(piksel);
        const para = i => textureLoad(smuga, i).xy;
        return biliniowo(para(a), para(b), para(c), para(d));
      };
      const probka = przekrojLotu(tex, u, R, kier, ekranPx.y, dystans, lokalnie, wysoko, kolumna);
      const cien = float(1).toVar();
      // Jeżeli materiał nie wniesie światła, nie liczymy też jego
      // cienia. Zapas uwzględnia zapis koloru i transmisji w FP16.
      const k = probka.barwa;
      const zakryty = od.x.lessThan(0).and(k.a.lessThan(PROG_KRYCIA * 0.95))
        .and(min(min(k.r, k.g), k.b).greaterThan(JASNY_OBLOK + 0.01));
      If(od.x.notEqual(0).and(k.a.greaterThan(0)).and(zakryty.not()), () => {
        const lokalny = normalize(kier.mul(dystans).add(vec3(0, 0, u.wys.add(u.baza).mul(0.001).add(R)))).toVar();
        const dir = u.E.mul(lokalny.x).add(u.N.mul(lokalny.y)).add(u.Z.mul(lokalny.z)).toVar();
        cien.assign(cienChmur(tex, u, R, dir, od.y, dot(lokalny, u.sun), ekranPx.y));
      });
      textureStore(przekroj, id, probka.barwa);
      textureStore(oswietlenie, id, vec4(probka.powietrzeDo, cien, probka.rozproszenie));
    };
  }
  const gladkie = jadro('atlasAtmosfera', buforPx, skladaj(false));
  const krawedzie = jadro('atlasKrawedzie', buforPx, skladaj(true), zKolejki);
  const atmosfera = [zeruj, gladkie, krawedzie];

  // Bez `piksel` adresem jest piksel ekranu: tak czytają chmury rośliny, które mają własny koniec promienia.
  function sasiedzi(piksel = null, cel = rozmiar, zrodlo = piksel ? buforPx : ekranPx) {
    const q = (piksel ?? ekran()).mul(cel).div(zrodlo).sub(0.5).toVar();
    const baza = floor(q).toVar(), f = fract(q).toVar();
    const id = (x, y) => uvec2(clamp(baza.add(vec2(x, y)), vec2(0), cel.sub(1))).toVar();
    const a = id(0, 0), b = id(1, 0), c = id(0, 1), d = id(1, 1);
    const biliniowo = (x, y, z, w) => mix(mix(x, y, f.x), mix(z, w, f.x), f.y).toVar();
    return { a, b, c, d, biliniowo, f };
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
  function odtworz(wynik, powietrzeDo, dystans, koniec, filtr, dokladnie, grunt, kier, piksel) {
    const { a, b, c, d, biliniowo, f } = sasiedzi(piksel);
    const para = wagaPary(kier);
    const wez = id => para.greaterThan(0).select(textureLoad(gora, id), czytaj(barwa, id)).toVar();
    const A = wez(a), B = wez(b), C = wez(c), D = wez(d);
    const M = textureLoad(smuga, a).toVar(), N = textureLoad(smuga, b).toVar(), O = textureLoad(smuga, c).toVar(), P = textureLoad(smuga, d).toVar();
    // Wygaszamy poprawkę płynnie, proporcjonalnie do widocznego
    // kontrastu po zmieszaniu pięter. Nie ma historii ani losowania.
    const widoczne = float(1).sub(filtr).mul(float(1).sub(para.mul(0.25)));
    const brzeg = smoothstep(0.14, 0.21, kontrast(A, B, C, D).mul(widoczne)).toVar();
    // M.zw obejmuje pierwszą i ostatnią niepustą komórkę. Gdy góra
    // przecina powłokę, może wciąż leżeć za całą widoczną chmurą.
    const za = max(max(M.w, N.w), max(O.w, P.w));
    const przed = min(min(M.z, N.z), min(O.z, P.z));
    const calosc = dystans.greaterThanEqual(koniec).or(dystans.greaterThanEqual(za)).toVar();
    const tlo = vec3(0).toVar(), droga = float(0).toVar();
    tlo.assign(wynik);
    droga.assign(powietrzeDo);
    If(aktywne.lessThan(1).or(brzeg.greaterThan(0)).or(calosc.not().and(dystans.greaterThan(przed))), () => {
      dokladnie(calosc.select(para, 0));
    });
    If(aktywne.greaterThan(0).and(calosc).and(brzeg.lessThan(1)), () => {
      const kolor = biliniowo(A, B, C, D);
      const moment = biliniowo(M, N, O, P);
      // Zmiana wagi wzdłuż obu przekątnych wyrównuje wkład faz
      // w smugach, zachowując położenie piksela i nieujemne wagi.
      const suma = f.x.add(f.y).toVar();
      const udzialD = clamp(suma.sub(0.5).mul(0.5), max(0, suma.sub(1)), min(f.x, f.y));
      const poprawka = udzialD.sub(f.x.mul(f.y)).mul(para);
      moment.addAssign(M.add(P).sub(N.add(O)).mul(poprawka));
      polacz(tlo, droga, kolor, moment);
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
    const srodek = floor(ekran()).toVar();
    const id = uvec2(srodek).toVar();
    const roznica = i => textureLoad(dane.glebia.tekstura, i).x.abs().sub(dystans).abs().toVar();
    const blad = roznica(id);
    const tolerancja = max(0.060, dystans.mul(0.001)).toVar();
    If(blad.greaterThan(tolerancja), () => {
      const wez = (x, y) => {
        const q = uvec2(clamp(srodek.add(vec2(x, y)), vec2(0), buforPx.sub(1))).toVar();
        const d = roznica(q);
        const lepszy = d.lessThan(blad).toVar();
        id.assign(lepszy.select(q, id));
        blad.assign(min(blad, d));
      };
      wez(-1, 0); wez(1, 0); wez(0, -1); wez(0, 1);
      // Wąski grzbiet może przechodzić między środkami wszystkich
      // czterech sąsiadów. Dopiero wtedy zajrzyj po przekątnych.
      If(blad.greaterThan(tolerancja), () => {
        wez(-1, -1); wez(1, -1); wez(-1, 1); wez(1, 1);
      });
    });
    return id;
  }

  // Chmury policzone w mniejszej rozdzielczości niż ekran, na którym leżą grunt, niebo i okręt.
  const pomniejszone = () => buforPx.x.lessThan(ekranPx.x);

  // Piksel ekranu z tekstury prostokąta: w pełnej skali ten sam teksel, w mniejszej średnia czterech sąsiadów.
  // Przy oddaleniu ponad chmury prostokąt jest oknem wokół okrętu i ma zawsze pełną skalę.
  function zEkranu(t, piksel) {
    const w = czytaj(t, uvec2(piksel));
    If(pomniejszone(), () => {
      const { a, b, c, d, biliniowo } = sasiedzi(piksel, buforPx, ekranPx);
      w.assign(biliniowo(czytaj(t, a), czytaj(t, b), czytaj(t, c), czytaj(t, d)));
    });
    return w;
  }

  const droga = i => textureLoad(dane.glebia.tekstura, i).x.abs();

  // Czy punkt w odległości `d` [km] pod pikselem ekranu leży za gruntem. W mniejszej skali rozstrzyga większość z czterech
  // sąsiadów, więc krawędź góry idzie po prostej w połowie drogi między nimi, a nie po kwadratach.
  function zaGruntem(piksel, d) {
    const za = i => { const r = droga(i).toVar(); return step(0.000001, r).mul(step(r.add(0.0015), d)); };
    const w = float(0).toVar();
    If(pomniejszone(), () => {
      const { a, b, c, d: e, biliniowo } = sasiedzi(piksel, buforPx, ekranPx);
      w.assign(biliniowo(za(a), za(b), za(c), za(e)));
    }).Else(() => { w.assign(za(uvec2(piksel))); });
    return w.greaterThan(0.5);
  }

  // Odczyt w mniejszej skali dla gruntu i nieba: czterej sąsiedzi, ale tylko po tej samej stronie krawędzi terenu.
  // Na jednej ścianie odwrotność drogi zmienia się na ekranie liniowo, także tuż pod horyzontem, gdzie sąsiednie wiersze
  // dzielą kilometry. Zgodna średnia oznacza więc jedną powierzchnię i zwykłe wagi.
  function zSasiadow(dystans) {
    const { a, b, c, d, f } = sasiedzi(ekran(), buforPx, ekranPx);
    // Niebo ma w głębi zero. `select` z warunkiem wektorowym three r183 składa w jedno `all`, stąd `step`.
    const D = vec4(droga(a), droga(b), droga(c), droga(d)).toVar(), grunt = step(0.000001, D).toVar();
    const g = float(1).sub(f).toVar();
    const w = vec4(g.x.mul(g.y), f.x.mul(g.y), g.x.mul(f.y), f.x.mul(f.y)).toVar();
    if (dystans) {
      If(dot(grunt.div(max(D, 0.000001)), w).mul(dystans).sub(1).abs().greaterThan(0.02), () => {
        const blad = D.sub(dystans).div(max(0.060, dystans.mul(0.004))).toVar();
        const kw = blad.mul(blad).toVar();
        w.assign(w.add(0.01).div(kw.mul(kw).add(1)));
      });
    } else w.assign(w.add(0.0001).mul(mix(1, 0.000001, grunt)));
    w.divAssign(dot(w, vec4(1)));
    return t => czytaj(t, a).mul(w.x).add(czytaj(t, b).mul(w.y)).add(czytaj(t, c).mul(w.z)).add(czytaj(t, d).mul(w.w));
  }

  function nalozPrzekroj(wynik, powietrzeDo, grunt, dystans, cien, przezNiebo, promienie) {
    const c = vec4(0).toVar(), m = vec4(0).toVar();
    If(pomniejszone(), () => {
      const odczyt = zSasiadow(grunt ? dystans : null);
      c.assign(odczyt(przekroj));
      m.assign(odczyt(oswietlenie));
    }).Else(() => {
      const id = grunt ? zgodnyPiksel(dystans) : uvec2(ekran());
      c.assign(czytaj(przekroj, id));
      m.assign(czytaj(oswietlenie, id));
    });
    if (przezNiebo) przezNiebo.assign(c.a);
    wynik.assign(c.rgb.add(wynik.mul(c.a)));
    promienie?.assign(m.zw);
    powietrzeDo.assign(m.x);
    if (grunt) {
      // Cień i transmisja po tej samej stronie krawędzi MSAA.
      grunt.assign(c.a);
      cien.assign(m.y);
    }
  }

  // Smugi tego samego piksela, gdy odczytał je już `przekroj`.
  const smugi = gotowe => gotowe ?? zEkranu(oswietlenie, ekran()).zw;

  const krok = {
    name: 'Atlas — przekrój chmur',
    warm({ renderer }) {
      dane.glebia.warm(dane.model);
      renderer.compute(marsz);
      if (swiatlo) renderer.compute(swiatlo.jadro);
      renderer.compute(kosmos);
      renderer.compute(polaczPary);
      for (const n of atmosfera) renderer.compute(n);
      renderer.compute(nadStatkiem);
    },
    update({ renderer }) {
      const h = u.wys.value + u.baza.value;
      aktywne.value = 0;
      if (h >= (tex.globus?.koniec ?? PELNY_PRZELOT)) {
        obiekty.glebia.value = 0;
        if (u.obloki.value && obiekty.profil.value) {
          zmierz(renderer, 1);
          const bok = obiekty.oknoOrbity(buforPx.value, kamera.projectionMatrix.elements[5]);
          if (bok) {
            if (przekroj.image.width < bok || przekroj.image.height < bok) dopasuj(przekroj, bok, bok);
            rzut.value.copy(kamera.projectionMatrixInverse);
            widok.value.copy(kamera.matrixWorld);
            nadStatkiem.count = bok * bok;
            renderer.compute(nadStatkiem);
            return true;
          }
        }
        return;
      }
      if (!u.obloki.value) {
        // W przejściu cel zawiera też barwę globu z przelotu.
        if (h <= START_PRZELOTU && !obiekty.glebia.value) return;
        zmierz(renderer, 1);
        dane.glebia.rysuj(dane.model, dane.kula, buforPx.value.x, buforPx.value.y);
        return true;
      }
      // W przejściu bez globu gry głębia niesie też barwę planety, więc zostaje pełna.
      przygotuj(renderer, !tex.globus && h > START_PRZELOTU ? 1 : skala);
      const { x: szer, y: wys } = ekranPx.value, { width, height } = barwa.image;
      if (width !== gora.image.width || height !== gora.image.height) {
        for (const t of [gora, obiekty.przed, obiekty.za]) dopasuj(t, width, height);
      }
      kosmos.count = polaczPary.count = marsz.count;
      if (szer !== przekroj.image.width || wys !== przekroj.image.height || oswietlenie.image.width !== szer || oswietlenie.image.height !== wys) {
        dopasuj(przekroj, szer, wys);
        dopasuj(oswietlenie, szer, wys);
        dopasuj(kolejka, szer, wys);
      }
      gladkie.count = watki(buforPx.value.x, buforPx.value.y);
      krawedzie.count = buforPx.value.x * buforPx.value.y;
      dane.glebia.rysuj(dane.model, dane.kula, szer, wys, buforPx.value.x, buforPx.value.y);
      // Poniżej podstawy przy widoku w dół wystarczy cień i światło.
      // Zapas obejmuje krzywiznę planety do 58 km.
      if (h > PODSTAWA * 1000 || skrajnyKierunek() < 58 / R) {
        if (swiatlo?.ustaw(h)) renderer.compute(swiatlo.jadro);
        renderer.compute(marsz);
        if (h < KONIEC_PAR) renderer.compute(polaczPary);
      }
      else obiekty.profil.value = 0;
      if (u.powloka.value.z > 0) renderer.compute(kosmos);
      renderer.compute(atmosfera);
      return true;
    }
  };
  return { krok, aktywne, odtworz, przekroj: nalozPrzekroj, smugi, obiekty, naEkran,
    // Udział boku ekranu (0,4–1), w którym liczą się chmury i powietrze. Bez nowych tekstur i pipeline'ów.
    ustawSkale(s) { skala = Math.min(1, Math.max(0.4, s)); }, skala: () => skala,
    // Oddaje pamięć karty tekstur ekranu (366 MB przy 5120 × 1440). Najbliższa klatka z chmurami robi je od nowa.
    zwolnijEkran() {
      aktywne.value = 0;
      obiekty.ustaw(Infinity, 0);
      for (const t of [barwa, smuga, gora, przekroj, oswietlenie, kolejka, obiekty.przed, obiekty.za]) if (t.image.width > 1) dopasuj(t, 1, 1);
    } };
}
