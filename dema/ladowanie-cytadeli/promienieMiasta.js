// PROMIENIE SŁOŃCA W POWIETRZU MIASTA — snopy z prześwitów w chmurach i smugi między budynkami, widoczne także z góry i z boku.
//
// Smugi planety (`promienie.js`) świecą tylko pod Słońce: z kamery budowania, patrzącej 50° w dół, zostaje z nich 1/300. Tutaj to samo światło
// dostaje drugi składnik, rozproszony na boki. Liczy go osobny przebieg po narysowaniu sceny, w mniejszej rozdzielczości, z głębi całego
// kadru, więc snop stoi tak samo przed łąką, wieżowcem i cytadelą. Materiały i shadery gry zostają bez zmian.
//
// CHMURY: ten sam odczyt co w smugach planety (`swiatloNaPromieniu`), z pełnej pogody, bez dziury nad miastem.
// BUDYNKI: krótki marsz przez mapę cienia miasta w warstwie od gruntu do najwyższych dachów.
// SNOP, NIE MGŁA: równo oświetlone powietrze prawie nic nie dokłada. Filtr zostawia to, co jaśniejsze od otoczenia, więc cień budynku i chmury
// zostaje ciemny, a świeci powietrze obok niego.
import { FloatType, RGBAFormat, StorageTexture, Vector2, Vector3, Vector4 } from 'three/webgpu';
import {
  Fn, If, Loop, Return, abs, clamp, dot, exp, float, floor, fract, instanceIndex, int, ivec2, length, max, min, mix, normalize, pow, screenCoordinate,
  smoothstep, sqrt, step, storageTexture, textureLoad, textureStore, uint, uniform, uvec2, vec2, vec3, vec4
} from 'three/tsl';
import { smooth } from '../planeta-seamless/pole.js';
import { swiatloNaPromieniu, ZASIEG_SMUG } from '../planeta-seamless/promienie.js';

/** Przełącznik „Promienie Słońca” w panelu „Wygląd”. */
export const WERSJE_PROMIENI = Object.freeze({
  delikatne: { nazwa: 'delikatne', sila: 1 }, mocne: { nazwa: 'mocne', sila: 2.2 }, wylaczone: { nazwa: 'wyłączone', sila: 0 }
});
export const PROMIENIE_DOMYSLNE = 'mocne';
/** Szerokość obrazu, w którym liczą się snopy [px]. Węższy ekran liczy się w połowie. */
const SZEROKOSC = 1920;
/** Próbek na promień: chmury, budynki. */
const PROBEK = { chmury: 22, miasto: 16 };
/** Warstwa powietrza miasta [m nad lądowiskiem], najdłuższy odcinek marszu [m] i wysokość, na której pyłu jest e razy mniej. */
const MIASTO = { strop: 420, odcinek: 1700, pyl: 260 };
/** Jasność snopa [HDR] z kilometra oświetlonego powietrza. */
const JASNOSC = { chmury: 0.05, miasto: 0.14 };
/** Udział równej mgiełki i odległości [m], między którymi się pojawia. */
const MGIELKA = 0.07, MGIELKA_OD = [1500, 7000];
/** Wzmocnienie snopa i kontrast wobec otoczenia, poniżej którego snop gaśnie. */
const SNOP = 5.2, KOLANO = 0.12;
/** Otoczenie snopa: [promień w wysokościach obrazu, próbek, obrót]. */
const PIERSCIENIE = [[0.07, 8, 0], [0.18, 10, 0.5]];
/** Barwa światła przy horyzoncie i w dzień. */
const NISKO = [1, 0.4, 0.15], WYSOKO = [1, 0.86, 0.66];

const odw = x => float(1).sub(x);
const watki = (w, h) => Math.ceil(w / 8) * Math.ceil(h / 8) * 64;
const czytaj = (t, id) => storageTexture(t, id).setSampler(false).toReadOnly().toVar();

/** Siła snopów w zależności od wysokości Słońca [sinus kąta]: rano i wieczorem mocne, w południe ledwie widoczne. */
export const silaPory = z => 1.45 - 1.05 * smooth(0.25, 0.8, z);
/** Barwa światła dla wysokości Słońca `z`. */
export function barwaPromieni(z, out = [0, 0, 0]) {
  const t = smooth(0.02, 0.42, z);
  for (let i = 0; i < 3; i++) out[i] = NISKO[i] + (WYSOKO[i] - NISKO[i]) * t;
  return out;
}

/** `cel` — cel sceny z teksturą głębi, `planeta` — scena planety, `kamera` — jej kamera, `grunt` — `przygotujGrunt` (mapa cienia i osie miasta). */
export function utworzPromienieMiasta({ cel, planeta, kamera, grunt }) {
  const m = planeta.promienie, u = planeta.uniformy, { cien } = grunt, T = grunt.teren.U;
  const pole = nazwa => {
    const t = new StorageTexture(1, 1);
    t.name = 'Miasto — ' + nazwa;
    t.type = FloatType; t.format = RGBAFormat; t.generateMipmaps = false;
    return t;
  };
  // R — światło spod chmur zebrane na promieniu, G — odwrotność odległości do powierzchni [1/m], zero to niebo, B — ile byłoby go bez żadnego cienia.
  // A — powietrze między budynkami: część całkowita to udział w słońcu (0…1023), ułamek to ilość światła bez cienia budynków.
  const surowe = pole('promienie, próbki'), gotowe = pole('promienie');
  const U = {
    ekran: uniform(new Vector2(1, 1)), bufor: uniform(new Vector2(1, 1)),
    /** 1/P00, 1/P11 i przesunięcie kadru: piksel → kierunek w oku. */
    rzut: uniform(new Vector4(1, 1, 0, 0)), blisko: uniform(new Vector2(1, 0)),
    prawo: uniform(new Vector3(1, 0, 0)), gora: uniform(new Vector3(0, 1, 0)), tyl: uniform(new Vector3(0, 0, 1)), oko: uniform(new Vector3()),
    /** Oko i pion miasta: wysokość punktu nad lądowiskiem. */
    okoMiasta: uniform(0), barwa: uniform(new Vector3(1, 1, 1)), sila: uniform(0),
    chmury: uniform(1), miasto: uniform(1),
    /** Ile zostaje z równej mgiełki i ile razy mocniej świeci to, co jaśniejsze od otoczenia. */
    mgielka: uniform(MGIELKA), snop: uniform(SNOP), kolano: uniform(KOLANO)
  };
  const wOku = p => vec3(p.x.mul(2).sub(1).mul(U.rzut.x).add(U.rzut.z), float(1).sub(p.y.mul(2)).mul(U.rzut.y).add(U.rzut.w), -1);
  /** Odwrotność odległości od oka [1/m] w pikselu sceny; zero to niebo. */
  const odwrotnosc = (px, wzdluz) => {
    const g = float(textureLoad(cel.depthTexture, px, int(0))).toVar();
    return step(g, 0.99999994).mul(odw(g).mul(U.blisko.x).add(g.mul(U.blisko.y))).div(length(wzdluz)).toVar();
  };
  const blok = () => {
    const w = uint(U.bufor.x).add(7).div(8), nr = instanceIndex.div(64);
    const id = uvec2(nr.mod(w).mul(8).add(instanceIndex.mod(8)), nr.div(w).mul(8).add(instanceIndex.div(8).mod(8))).toVar();
    If(id.x.greaterThanEqual(uint(U.bufor.x)).or(id.y.greaterThanEqual(uint(U.bufor.y))), () => { Return(); });
    return id;
  };

  const marsz = Fn(() => {
    const id = blok(), p = vec2(id).add(0.5).div(U.bufor).toVar(), w = wOku(p).toVar();
    const blisko = odwrotnosc(ivec2(p.mul(U.ekran)), w), d = blisko.greaterThan(0).select(float(1).div(max(blisko, 1e-9)), 1e7).toVar();
    const kier = normalize(U.prawo.mul(w.x).add(U.gora.mul(w.y)).sub(U.tyl)).toVar();
    // Krata 4 × 4: szesnaście przesunięć próbek, które filtr niżej składa w całość.
    const a = id.x.bitAnd(uint(1)), b = id.y.bitAnd(uint(1)), c = id.x.shiftRight(uint(1)).bitAnd(uint(1)), e = id.y.shiftRight(uint(1)).bitAnd(uint(1));
    const faza = float(a.bitXor(b).mul(uint(8)).add(b.mul(uint(4))).add(c.bitXor(e).mul(uint(2))).add(e)).add(0.5).div(16).toVar();
    const cos = clamp(dot(kier, u.sun), -1, 1).toVar();
    // Rozproszenie na pyle: z boku niewiele słabsze niż na wprost. Na wprost snopy z chmur rysują już smugi planety.
    const rozklad = float(0.75).div(pow(float(1.25).sub(cos), 1.5)).toVar();
    const jasnosc = vec2(0).toVar(), miasto = vec2(0).toVar(), okoKm = U.oko.z.add(u.baza).mul(0.001).toVar();
    const swiatlo = swiatloNaPromieniu(m, u, u.E.mul(kier.x).add(u.N.mul(kier.y)).add(u.Z.mul(kier.z)), okoKm);

    If(U.chmury.greaterThan(0), () => {
      const koniec = min(d.mul(0.001), ZASIEG_SMUG).toVar();
      const od = kier.z.lessThan(-0.00001).select(min(koniec, max(0, okoKm.sub(5.6)).div(max(0.00001, kier.z.negate()))), 0).toVar();
      const kres = kier.z.greaterThan(0.00001).select(min(koniec, max(0, float(5.6).sub(okoKm)).div(max(0.00001, kier.z))), koniec);
      const krok = max(0, kres.sub(od)).div(PROBEK.chmury).toVar();
      If(krok.greaterThan(0.0005), () => {
        const suma = vec2(0).toVar();
        Loop(PROBEK.chmury, ({ i }) => {
          const s = od.add(float(i).add(faza).mul(krok)).toVar(), h = max(0, okoKm.add(kier.z.mul(s))).toVar(), t = swiatlo(s, h).toVar();
          suma.addAssign(vec2(t, 1).mul(exp(s.mul(-0.078).sub(h.mul(0.31))).mul(odw(smoothstep(3.8, 5.6, h)))));
        });
        jasnosc.addAssign(suma.mul(krok).mul(min(rozklad, 1)).mul(U.chmury.mul(JASNOSC.chmury)));
      });
    });

    If(U.miasto.greaterThan(0).and(T.silaCienia.greaterThan(0)), () => {
      const wGore = dot(kier, T.pion).toVar();
      const od = wGore.lessThan(-0.0001).select(max(0, U.okoMiasta.sub(MIASTO.strop)).div(max(0.0001, wGore.negate())), 0).toVar();
      const kres = wGore.greaterThan(0.0001).select(max(0, float(MIASTO.strop).sub(U.okoMiasta)).div(max(0.0001, wGore)), 1e7);
      const krok = max(0, min(min(d, kres), od.add(MIASTO.odcinek)).sub(od)).div(PROBEK.miasto).toVar();
      If(krok.greaterThan(0.2).and(od.lessThan(d)), () => {
        const A = T.cien.mul(vec4(U.oko.add(kier.mul(od.add(faza.mul(krok)))), 1)).xyz.toVar(), dA = T.cien.mul(vec4(kier.mul(krok), 0)).xyz.toVar();
        const h0 = U.okoMiasta.add(wGore.mul(od.add(faza.mul(krok)))).toVar(), dh = wGore.mul(krok).toVar(), suma = vec2(0).toVar();
        Loop(PROBEK.miasto, ({ i }) => {
          const q = A.add(dA.mul(float(i))).toVar(), uv = vec2(q.x, odw(q.y)).toVar();
          const brzeg = min(min(uv.x, uv.y), min(odw(uv.x), odw(uv.y)));
          // Poza mapą cienia nic nie wiadomo, więc próbka się nie liczy. Uznana za słoneczną, rysowałaby krawędź mapy w powietrzu.
          If(brzeg.greaterThan(0.004).and(q.z.lessThan(1)).and(q.z.greaterThan(0)), () => {
            const s = cien.raz(uv, q.z.sub(0.0004));
            suma.addAssign(vec2(s, 1).mul(exp(max(0, h0.add(dh.mul(float(i)))).div(-MIASTO.pyl))));
          });
        });
        const wPol = od.add(krok.mul(PROBEK.miasto / 2)).mul(0.001).toVar();
        // Pod chmurą budynki nie rzucają smug. Cień chmury osłabia tu całe światło, ale nie jest kontrastem: ta jedna próbka rysowała
        // o zmierzchu rząd równych kresek nad pustym lasem.
        const zNieba = swiatlo(wPol, max(0, okoKm.add(kier.z.mul(wPol))));
        miasto.assign(suma.mul(zNieba).mul(krok).mul(0.001).mul(min(rozklad, 2.2)).mul(T.silaCienia).mul(U.miasto.mul(JASNOSC.miasto)));
      });
    });
    const udzial = miasto.y.greaterThan(1e-6).select(clamp(miasto.x.div(max(miasto.y, 1e-6)), 0, 1), 1);
    textureStore(surowe, id, vec4(jasnosc.x, blisko, jasnosc.y, floor(udzial.mul(1023).add(0.5)).add(min(miasto.y, 0.999))));
  })().compute(64, [64]).setName('miastoPromienie');

  /** Podobieństwo dwóch odległości 0…1: snop nie przelewa się przez krawędź dachu. */
  const zgodne = (x, y) => { const r = min(abs(x.sub(y)).div(max(min(x, y), 1e-6)), 1e4).mul(18); return float(1).div(r.mul(r).add(1)); };

  const filtr = Fn(() => {
    const id = blok(), srodek = czytaj(surowe, id).y.toVar(), ost = ivec2(0).toVar(), suma = vec4(0).toVar(), wag = float(0).toVar();
    /** Próbka jako dwie pary [światło, światło bez cienia]: spod chmur i spomiędzy budynków. */
    const pary = v => { const s = fract(v.w).toVar(); return vec4(v.x, v.z, floor(v.w).div(1023).mul(s), s); };
    ost.assign(ivec2(U.bufor).sub(ivec2(1)));
    Loop(16, ({ i }) => {
      const nr = int(i), v = czytaj(surowe, uvec2(clamp(ivec2(id).add(ivec2(nr.mod(4), nr.div(4))).sub(ivec2(1)), ivec2(0), ost))).toVar();
      const waga = zgodne(v.y, srodek).toVar();
      suma.addAssign(pary(v).mul(waga)); wag.addAssign(waga);
    });
    // Snop to miejsce, w którym większa CZĘŚĆ drogi jest w słońcu niż wokół. Porównanie samej jasności dawało mgiełkę na dalekich wzgórzach, bo dłuższa
    // droga przez powietrze zbiera więcej światła bez żadnego cienia. Udział w słońcu od długości drogi nie zależy.
    const tu = suma.div(wag).toVar(), wokol = vec4(tu).toVar();
    for (const [r, n, obrot] of PIERSCIENIE) for (let k = 0; k < n; k++) {
      const kat = (k + obrot) / n * 2 * Math.PI, v = czytaj(surowe, uvec2(clamp(ivec2(vec2(id).add(vec2(Math.cos(kat) * r, Math.sin(kat) * r).mul(U.bufor.y))), ivec2(0), ost))).toVar();
      wokol.addAssign(pary(v).mul(zgodne(v.y, srodek).mul(0.85).add(0.15)));
    }
    // Mały kontrast to jeszcze nie snop: przy fasadach i drzewach robił równą, jasną zasłonę. Kolano prawie go gasi, a mocny przepuszcza cały.
    const snopZ = (a, b) => {
      const kontrast = max(0, a.x.div(max(a.y, 1e-7)).sub(b.x.div(max(b.y, 1e-7)))).toVar();
      return a.y.mul(kontrast.mul(kontrast).div(kontrast.add(U.kolano)));
    };
    const snop = snopZ(tu.xy, wokol.xy).add(snopZ(tu.zw, wokol.zw));
    // Równa mgiełka tylko w dali: na bliskim mieście zabierałaby barwy.
    const dal = srodek.greaterThan(0).select(smoothstep(...MGIELKA_OD, float(1).div(max(srodek, 1e-9))), 1);
    const L = tu.x.mul(U.mgielka).mul(dal).add(snop.mul(U.snop)).toVar();
    // Długa droga przez powietrze nie zamienia się w białą ścianę.
    textureStore(gotowe, id, vec4(L.div(L.mul(3).add(1)), srodek, 0, 0));
  })().compute(64, [64]).setName('miastoPromienieFiltr');

  /** Światło snopów w pikselu ekranu, do postu (liniowo, przed krzywą tonów). */
  const obraz = Fn(() => {
    const wynik = vec3(0).toVar();
    If(U.sila.greaterThan(0), () => {
      const px = screenCoordinate.xy.toVar(), p = px.div(U.ekran).toVar(), blisko = odwrotnosc(ivec2(px), wOku(p));
      const q = p.mul(U.bufor).sub(0.5).toVar(), i = floor(q).toVar(), f = fract(q).toVar(), suma = vec2(0).toVar();
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const v = czytaj(gotowe, uvec2(clamp(i.add(vec2(x, y)), vec2(0), U.bufor.sub(1)))).xy.toVar();
        const waga = (x ? f.x : odw(f.x)).mul(y ? f.y : odw(f.y)).add(0.002).mul(zgodne(v.y, blisko).add(0.0001));
        suma.addAssign(vec2(v.x, 1).mul(waga));
      }
      const L = suma.x.div(suma.y).mul(U.sila).toVar();
      // Ekran ma osiem bitów na barwę, więc szeroki, słaby snop bez ziarna wychodzi w słojach.
      const ziarno = fract(fract(dot(floor(px), vec2(0.06711056, 0.00583715))).mul(52.9829189)).sub(0.5);
      wynik.assign(U.barwa.mul(max(0, L.add(sqrt(L).mul(ziarno.mul(0.0086))))));
    });
    return wynik;
  });

  const barwa = [0, 0, 0], oko = new Vector3(), stan = { wersja: PROMIENIE_DOMYSLNE, szer: 0, wys: 0 };
  function rozmiar(w, h) {
    const podzial = Math.max(2, w / SZEROKOSC), x = Math.max(1, Math.round(w / podzial)), y = Math.max(1, Math.round(h / podzial));
    U.ekran.value.set(w, h); U.bufor.value.set(x, y);
    if (x === stan.szer && y === stan.wys) return;
    stan.szer = x; stan.wys = y;
    for (const t of [surowe, gotowe]) { t.setSize(x, y); t.needsUpdate = true; }
    marsz.count = filtr.count = watki(x, y);
  }

  return {
    U, obraz, stan, kernele: [marsz, filtr], tekstury: [surowe, gotowe], wersje: WERSJE_PROMIENI,
    ustawWersje(k) { if (!WERSJE_PROMIENI[k]) throw Error(`Nieznane promienie: ${k}`); stan.wersja = k; },
    /** Co klatkę, przed rysunkiem. `wMiescie` — trwa budowa. Poza nią i nocą przebieg się nie liczy. */
    ustaw(wMiescie) {
      U.sila.value = wMiescie ? WERSJE_PROMIENI[stan.wersja].sila * m.waga.value * silaPory(u.sun.value.z) : 0;
    },
    /** Po narysowaniu sceny do `cel`, przed postem. */
    rysuj(renderer) {
      if (!U.sila.value) return;
      const P = kamera.projectionMatrix.elements, E = kamera.matrixWorld.elements;
      rozmiar(cel.width, cel.height);
      U.rzut.value.set(1 / P[0], 1 / P[5], P[8] / P[0], P[9] / P[5]);
      U.blisko.value.set(1 / kamera.near, 1 / kamera.far);
      U.prawo.value.set(E[0], E[1], E[2]); U.gora.value.set(E[4], E[5], E[6]); U.tyl.value.set(E[8], E[9], E[10]); U.oko.value.set(E[12], E[13], E[14]);
      U.okoMiasta.value = oko.copy(U.oko.value).applyMatrix4(T.doMiasta.value).z;
      barwaPromieni(u.sun.value.z, barwa); U.barwa.value.fromArray(barwa);
      renderer.compute(marsz); renderer.compute(filtr);
    },
    /** Pierwsze wykonanie kerneli tworzy ich pipeline'y synchronicznie, więc na ekranie ładowania. */
    rozgrzej(renderer) { renderer.compute(marsz); renderer.compute(filtr); }
  };
}
