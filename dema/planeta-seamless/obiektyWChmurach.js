import { LinearFilter, UnsignedByteType, Vector2, Vector4 } from 'three/webgpu';
import {
  Discard, If, clamp, dot, exp, float, fract, int, length, max, min, mix, screenCoordinate, screenUV,
  smoothstep, texture, textureStore, uniform, vec3, vec4
} from 'three/tsl';
import { PODSTAWA, PIETRO_WYSOKIE } from './poleChmur.js';
import { nalozSmugi } from './promienie.js';
import { BARWY_OKRETOW, barwaProfilu } from './profil.js';

// Przekrój nieba kończy się dopiero na gruncie. W pobliżu okrętu
// zapamiętujemy krycie od oka do ośmiu głębokości, w tym samym marszu
// i z tych samych próbek. Kadłub odczytuje własny odcinek promienia.
export function obiektyWChmurach(pole, u, R, aktywne, { przekroj, oswietlenie, zEkranu, zaGruntem, profilUV }, wagaSmug) {
  const przed = pole('krycie do okrętu', UnsignedByteType);
  const za = pole('krycie za okrętem', UnsignedByteType);
  for (const t of [przed, za]) t.minFilter = t.magFilter = LinearFilter;
  const liczba = (nazwa, v) => u.wspolne ? u.wspolne.wez('okręt: ' + nazwa, () => uniform(v)) : uniform(v);
  const zakres = liczba('zakres', new Vector2(0, 1));
  const profil = liczba('profil', 0), atmosfera = liczba('atmosfera', 0);
  const glebia = liczba('głębia', 0);
  const okno = liczba('okno', new Vector4(0, 0, 0, 0));
  let x, y, rozmiar;
  const jedenMinus = t => float(1).sub(t);

  function ustaw(h, odleglosc, ndc = null) {
    rozmiar = 0;
    const wChmurach = h - (u.unosChmur ?? 0) * 1000;
    okno.value.set(0, 0, h < 19000 ? h * 0.001 : 0, 0);
    if (ndc && wChmurach < PIETRO_WYSOKIE * 1000 + 1350 && Math.max(Math.abs(ndc.x), Math.abs(ndc.y)) < 1.08) {
      x = 0.5 + 0.5 * ndc.x;
      y = 0.5 - 0.5 * ndc.y;
      // Promień kadłuba z zapasem na dysze i pochylenie przy brzegu kadru.
      rozmiar = 1650 / Math.max(100000, odleglosc);
    }
    atmosfera.value = Math.max(0,Math.min(1,(310000-h)/150000));
    glebia.value = h < 19000 ? 1 : 0;
    profil.value = wChmurach > PODSTAWA * 1000 - 1350 && wChmurach < PIETRO_WYSOKIE * 1000 + 1350 ? 1 : 0;
    const d = odleglosc * 0.001;
    const poczatek = Math.max(0, d - 1.32);
    zakres.value.set(poczatek, (d + 1.32 - poczatek) / 7);
  }

  function oknoOrbity(bufor, skala) {
    if (!rozmiar) return 0;
    const bok = 8 * Math.ceil(rozmiar * bufor.y * skala / 8);
    okno.value.set(Math.floor(x * bufor.x) - bok / 2, Math.floor(y * bufor.y) - bok / 2, okno.value.z, bok);
    profil.value = 0;
    return bok;
  }

  function kolumna(id) {
    const a = vec4(0).toVar(), b = vec4(0).toVar();
    const t = vec4(0, 1, 2, 3).mul(zakres.y).add(zakres.x).toVar();
    const dal = t.add(zakres.y.mul(4)).toVar();
    return {
      dodaj(od, dt, udzial) {
        If(profil.greaterThan(0), () => {
          const odw = float(1).div(max(dt, 0.000001)).toVar();
          a.addAssign(clamp(t.sub(od).mul(odw), 0, 1).mul(udzial));
          b.addAssign(clamp(dal.sub(od).mul(odw), 0, 1).mul(udzial));
        });
      },
      zapisz() {
        If(profil.greaterThan(0), () => {
          textureStore(przed, id, a);
          textureStore(za, id, b);
        });
      }
    };
  }

  function doPunktu(d) {
    const x = clamp(d.sub(zakres.x).div(zakres.y), 0, 7).toVar();
    const uv = min(screenUV.mul(profilUV.xy), profilUV.zw).toVar();
    const a = texture(przed, uv).level(0).toVar();
    const b = texture(za, uv).level(0).toVar();
    const probka = i => i.lessThan(4).select(a.element(min(i, int(3))), b.element(max(int(0), i.sub(4))));
    const i = int(x).toVar();
    const k = mix(probka(i), probka(min(i.add(1), int(7))), fract(x)).toVar();
    // Ten sam miękki próg co po wyjściu z marszu w gęstym obłoku.
    return jedenMinus(jedenMinus(k).mul(smoothstep(0.017, 0.078, jedenMinus(k))));
  }

  // Materiały okrętów powstają raz, więc promień i barwy powietrza czytają ze wspólnych uniformów.
  const krzywizna = u.wspolne ? float(0.5).div(u.wspolne.promien) : 0.5 / R;
  const uOkretu = u.wspolne ? { ...u, profil: u.wspolne.profil } : u;
  function widok(baza, pozycja, addytywny, normalna = null, farba = null) {
    const kolor = vec4(baza).toVar();
    If(atmosfera.greaterThan(0), () => {
      const od = u.widokLokalny.mul(vec4(pozycja, 0)).xyz.mul(0.001).toVar();
      const d = length(od).toVar();
      // Planeta i okręty mają oddzielne passy głębi. Ta sama droga,
      // która kończy marsz chmur, zasłania okręt za wydmą i pod wodą.
      If(glebia.greaterThan(0), () => {
        If(zaGruntem(screenCoordinate.xy, d), () => { Discard(); });
      });
      const oko = u.wys.add(u.baza).mul(0.001).toVar();
      const h = oko.add(od.z).add(dot(od.xy, od.xy).mul(krzywizna)).toVar();
      // Widoczność w czystym powietrzu. Skala pionowa 8 km, jak przy
      // obliczaniu oporu, dłuższa droga optyczna przy patrzeniu wzdłuż ziemi.
      const gestosc = exp(max(0, oko.add(h)).mul(-1 / 16)).mul(jedenMinus(smoothstep(25, 50, h)));
      const poziomo = length(od.xy).div(max(d, 0.001));
      const mgla = exp(d.mul(-1 / 23).mul(gestosc).mul(mix(0.24, 1, smoothstep(0.31, 0.99, poziomo)))).toVar();
      if (addytywny) kolor.mulAssign(mgla);
      else {
        const dzien = smoothstep(-0.15, 0.38, u.sun.z).toVar();
        const barwy = uOkretu.profil?.okrety;
        const powietrze = mix(vec3(0.004, 0.009, 0.023), barwaProfilu(barwy?.powietrze, BARWY_OKRETOW.powietrze), dzien);
        if (normalna) {
          // Światło rozproszone nieba i odbite od podłoża, na pokładzie
          // i na spodzie metalu. Kosmiczne oświetlenie zostaje w próżni.
          const pion = u.widokLokalny.mul(vec4(normalna,0)).z;
          const niebo = mix(barwaProfilu(barwy?.zDolu, BARWY_OKRETOW.zDolu),barwaProfilu(barwy?.zGory, BARWY_OKRETOW.zGory),pion.mul(0.5).add(0.5));
          // Nawet nad atmosferą oświetlona tarcza zajmuje dużą część
          // nieba. Rozproszenie błękitu ustępuje odbiciu od powierzchni.
          const albedo = mix(barwaProfilu(barwy?.odPlanetyZDolu, BARWY_OKRETOW.odPlanetyZDolu),barwaProfilu(barwy?.odPlanetyZGory, BARWY_OKRETOW.odPlanetyZGory),pion.mul(0.5).add(0.5));
          const swiatlo = mix(albedo.mul(atmosfera),niebo,gestosc);
          kolor.rgb.addAssign(farba.mul(1.42).add(0.022).mul(swiatlo).mul(dzien));
        }
        kolor.rgb.assign(mix(powietrze, kolor.rgb, mgla));
      }
      const przeciecie = max(oko, h).greaterThan(PODSTAWA).and(min(oko, h).lessThan(PIETRO_WYSOKIE));
      const piksel = screenCoordinate.xy.sub(okno.xy);
      const orbita = okno.w.greaterThan(0).and(piksel.greaterThanEqual(0).all()).and(piksel.lessThan(okno.w).all());
      If(aktywne.greaterThan(0).or(orbita).and(przeciecie), () => {
        const c = zEkranu(przekroj, piksel);
        const krycie = jedenMinus(c.a).toVar();
        const doObiektu = float(0).toVar();
        doObiektu.assign(krycie);
        const przezWarstwe = oko.greaterThan(PIETRO_WYSOKIE).and(h.lessThan(PODSTAWA))
          .or(oko.lessThan(PODSTAWA).and(h.greaterThan(PIETRO_WYSOKIE)));
        If(profil.greaterThan(0).and(przezWarstwe.not()), () => {
          doObiektu.assign(min(krycie, doPunktu(d)));
        });
        // Za nieprzezroczystą chmurą zostawiamy oryginalny piksel nieba.
        // Samo skopiowanie koloru sprzed rozpraszania wycinało na spodzie
        // ławicy sylwetkę okrętu, widoczną jeszcze przed wyjściem z chmury.
        If(doObiektu.greaterThanEqual(0.99999), () => { Discard(); });
        if (addytywny) kolor.mulAssign(jedenMinus(doObiektu));
        else {
          kolor.rgb.assign(kolor.rgb.mul(jedenMinus(doObiektu)).add(c.rgb.mul(doObiektu.div(max(krycie, 0.00001)))));
          If(wagaSmug.greaterThan(0).and(aktywne.greaterThan(0)).and(d.greaterThan(0.025)), () => {
            const m = zEkranu(oswietlenie, piksel);
            const przed = min(1, d.div(max(0.001, m.x))).toVar();
            nalozSmugi(uOkretu, od.div(d), min(d, m.x), m.zw.mul(przed).toVar(), kolor.rgb);
          });
        }
      });
    });
    return kolor;
  }

  return { przed, za, profil, glebia, okno, oknoOrbity, kolumna, ustaw, widok };
}
