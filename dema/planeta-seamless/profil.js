// Profil planety: barwy powietrza, światła i gruntu jako liczby w `p.profil` (przechodzą też do workera).
// Brak wpisu zostawia Planetę 21, a kod shadera się wtedy nie zmienia. Wzory: `profilMarsa.js`, `ziemiaDane.js`.
//   grunt       mnożnik barwy pustyń z bliska           kurz        mgła nad suchym gruntem
//   zamglenie   kurz widziany z wysoka                  dal         to samo nad wilgotnym lądem i wodą
//   mgla        mnożnik nieba w mgle przy gruncie       brzask      [ciemny, jasny] brzeg tarczy
//   niebo       zenit, horyzont, zachod, blask, rozproszone, aureola, noc: [przy horyzoncie, w zenicie]
//   limb        cienki, gesty, zachod                   promien     [w dzień, o zachodzie]
//   wypelnienie światło nieba w cieniu, `wypelnienieDali` jego mnożnik z wysoka, `wypelnienieLodu` na czapach
//   chmury      spod, wierzch, powietrze, zmierzch, zOrbity, pierzaste, smugi, podSmugami
//               rzezba 0…1: wielkie masy z góry cieniowane polem kłębów kuli zamiast równej bieli
//               noc { ksiezyc, niebo (mnożnik światła nieba), powietrze, luna (barwa łuny miast), zWierzchu (ile łuny widać na szczycie chmury) }; łunę podaje hak `u.luna(kierunek)`
//   chmuryGlobu { wiatr [m/s], unos [km], pogoda }: ławice silnika stoją tam, gdzie na mapie chmur modelu orbitalnego, i płyną razem z nią. Z `pogoda` zamiast mapy idzie pole z reguł
//     o tej nazwie (`POGODY` w `src/3d/planetaReguly/pogoda.js`).
//               `unos` podnosi całą warstwę chmur (na Ziemi dawne lądy leżą 5 km nad zerem i ławice siedziały pod gruntem)
//   wyzyny      [od, do] wysokość gruntu [m n.p.m.], na której znikają niskie chmury i niże
//   okrety      powietrze, zGory, zDolu, odPlanetyZGory, odPlanetyZDolu
//   rosliny     otoczenie, mgla, barwa (mnożnik liści i trawy)
//               rzadko: o ile wyżej zaczyna się las (0,1 to mniej więcej o połowę mniej drzew)
//   przejrzystosc  ile razy dalej widać przy gruncie niż na Planecie 21
//   brzegi      nierówność dna i lądu przy poziomie morza (linia brzegowa z zatokami)
//                                    kamienie    otoczenie, mgla, bazalt, piaskowiec, glaz: [ciemny, jasny],
//               odGruntu (światło odbite na boki), pyl i zakurzenie górnych ścian, zasieg i skala rumoszu [m], pulap [m n.p.m.],
//               rownina { glazy: udział komórek 22 × 22 m z głazem, pustka: ile rumoszu ubywa na pustyni }
//   kaniony     [od, do, siła] skarpy pustyni tylko przy takiej szorstkości    rowniny   ile drobnej rzeźby zdjąć z równin
//   kratery     siła małych kraterów (kształt gruntu, także w fizyce)          stoliwa   mnożnik wysokości ostańców
//   lad         barwy gruntu: skala i mech w miejsce wody i zieleni z mapy orbitalnej, nasycenie i pyl barwy z mapy
//               przy gruncie, laka, korona, step, przyWodzie, kamien, gleba, plaza
//   woda        plytka, glebia, rzeka: [płytka, głęboka], glob: [mielizna, szelf, głębia] z wysoka,
//               dno i odbicie (mnożniki barwy), fala (mnożnik wysokości fal)
//   slady       pył spod dysz, ziemia po rozbiciu i cień okrętu (`src/3d/okretySzkielet/przyGruncie.js`, `podmuch3D.js`)
//   regolit, swiatlo   grunt ciał bez powietrza i cieczy (opis: `src/game/planeta21/profileRegolitu.js`)
import { Vector3 } from 'three/webgpu';
import { clamp, dot, float, max, mix, smoothstep, sqrt, uniform, vec3 } from 'three/tsl';

// Barwa bywa też węzłem: materiały okrętów są wspólne dla wszystkich planet gry (`wspolneDlaPlanet`).
export const barwaProfilu = (barwa, domyslna) => barwa?.isNode ? barwa : vec3(...(barwa ?? domyslna));
export const razyProfil = (x, mnoznik) => mnoznik === undefined ? x : x.mul(mnoznik);

/** Mnożnik barwy; bez pola w profilu barwa zostaje. */
export const zabarw = (x, barwa) => barwa ? x.mul(vec3(...barwa)) : x;

/** Pył osiadły na górnych ścianach kamieni (`kamienie.pyl`: barwa, `kamienie.zakurzenie`: krycie). */
export const zakurz = (barwa, n, kamienie) => kamienie?.pyl
  ? mix(barwa, vec3(...kamienie.pyl), smoothstep(0.35, 0.92, n.z).mul(kamienie.zakurzenie)) : barwa;

/** Światło nieba na kamieniu z tym, co odbija grunt pod nim (`kamienie.odGruntu`). */
export const doswietl = (otoczenie, n, wysokoscSlonca, kamienie) => kamienie?.odGruntu
  ? otoczenie.add(vec3(...kamienie.odGruntu).mul(n.z.oneMinus()).mul(max(wysokoscSlonca, 0))) : otoczenie;

/**
 * Kilka planet w jednej grze: rzeczy ekranowe (tekstury przekroju chmur, uniformy oka) są jedne, bo czytają je materiały
 * okrętów budowane raz. Rysuje się zawsze najwyżej jedna planeta, więc następna wpisuje w nie swoje wartości.
 * `wez(nazwa, utworz)` oddaje wspólną rzecz albo tworzy ją przy pierwszej planecie. Bez tego obiektu scena ma własne.
 */
export function wspolneDlaPlanet() {
  const rzeczy = new Map(), barwa = () => uniform(new Vector3());
  const okrety = { powietrze: barwa(), zDolu: barwa(), zGory: barwa(), odPlanetyZDolu: barwa(), odPlanetyZGory: barwa() };
  const chmury = { smugi: barwa(), podSmugami: barwa() }, promien = uniform(6371);
  return {
    wez(nazwa, utworz) { if (!rzeczy.has(nazwa)) rzeczy.set(nazwa, utworz()); return rzeczy.get(nazwa); },
    profil: { okrety, chmury }, promien,
    /** Barwy powietrza na okrętach i promień [km] planety, przy której jest gracz. */
    ustaw(profil, R) {
      promien.value = R;
      for (const [grupa, cel, domyslne] of [[profil?.okrety, okrety, BARWY_OKRETOW], [profil?.chmury, chmury, BARWY_SMUG]])
        for (const k in cel) cel[k].value.fromArray(grupa?.[k] ?? domyslne[k]);
    }
  };
}
/** Barwy Planety 21 dla profili bez własnych. */
export const BARWY_OKRETOW = { powietrze: [0.31, 0.49, 0.76], zDolu: [0.44, 0.36, 0.31], zGory: [0.77, 0.89, 1.05],
  odPlanetyZDolu: [0.25, 0.34, 0.48], odPlanetyZGory: [0.13, 0.17, 0.23] };
export const BARWY_SMUG = { smugi: [0.036, 0.043, 0.061], podSmugami: [0.95, 0.99, 1.18] };

const JASNOSC = [0.27, 0.62, 0.11];

/** Barwa lądu z mapy orbitalnej: bez wody rozlanej na brzeg i bez zieleni na suchym gruncie. Lód zostaje. */
export function barwaLadu(mapa, susza, lad) {
  const c = vec3(0).toVar();
  c.assign(mapa);
  const ciemne = smoothstep(0.3, 0.6, c.b).oneMinus();
  const woda = smoothstep(0.7, 1.15, c.b.div(max(c.g, 0.004)));
  const zielen = smoothstep(0.42, 0.66, c.g.div(max(c.r, 0.004))).mul(susza);
  return mix(c, mix(vec3(...lad.mech), vec3(...lad.skala), susza), max(woda, zielen).mul(ciemne));
}

/** Barwa z mapy z plamami drobniejszymi od niej: ciemne miejsca to odsłonięty bazalt, jasne to pył. */
export function pylZMapy(mapa, jasnosc) {
  const j = clamp(jasnosc, 0.46, 1.4).toVar();
  return mix(vec3(dot(mapa, vec3(...JASNOSC))).mul(vec3(1.35, 0.93, 0.8)), mapa, smoothstep(0.4, 0.95, j).mul(0.38).add(0.62)).mul(j);
}

/** Suchy grunt z bliska: odcień prowincji z mapy, a jasność i część barwy z wychodni, pyłu i piasku. */
export function gruntZMapy(barwa, mapa, lad) {
  // Z bliska różnice jasności prowincji są o połowę mniejsze, inaczej jasny grunt bieleje w słońcu.
  const jasny = dot(barwa, vec3(...JASNOSC)), prowincji = dot(mapa, vec3(...JASNOSC)).toVar();
  const prowincja = mix(vec3(...lad.pyl).mul(prowincji), mapa, lad.nasycenie).mul(sqrt(float(0.17).div(max(prowincji, 0.02))));
  return mix(prowincja.mul(clamp(jasny.mul(1 / 0.19), 0.36, 1.06)), barwa.mul(vec3(...lad.osad)), 0.24);
}
