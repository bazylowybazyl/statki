// Planety Sol z lotem do gruntu. Nowa planeta to wiersz tutaj i liczby fizyki w `CIALA_LOTU` (`uklad.js`), bo te
// czyta też worker. Moduły lotu i obrazu nie pytają o nazwę planety, tylko o pola wiersza.
//
// tryby   — wartość przełącznika `planeta21` → miejsce startu: 'orbita' (nad `start`) albo 'sol' (przy Ziemi)
// opcje   — wpisy tego przełącznika w F2
// start   — [długość wschodnia, szerokość] w stopniach
// miejsca — opcjonalnie: wartość przełącznika → { start, wys (nad promieniem planety, zamiast orbity), zGory }, osobne miejsce startu
// zGory   — opcjonalnie, gdy ciekawe jest to, co leży pod okrętem: wolna kamera na starcie, `kat` od pionu [°] i `pole`,
//           ile metrów mieści się w pionie kadru przy okręcie; `az` obrót kamery [°], gdy w kadrze ma być coś na niebie
// globus  — [m], między tymi wysokościami teren przechodzi w model orbitalny Sol
// cialo   — dodatkowe pola ciała (`uklad.ladowanie`) dla planet3d.assets.js: `mapy` (zestaw map), `glob` (promień modelu
//           orbitalnego, gdy R to najniższy punkt, a nie poziom morza), `jasnosc` (mnożnik jasności tego modelu)
// skala   — opcjonalnie: najmniejszy mnożnik orbit (domyślnie 10)
// slonce  — opcjonalnie, tylko olbrzym bez gruntu: [wysokość Słońca nad `start` w stopniach, 1 rano albo −1 wieczorem].
//           Mapa kuli obraca się wtedy do Słońca wokół osi planety (`ladowanie.bazaMapy`), a `start` jest miejscem na mapie
// duzy    — opcjonalnie: ciało lata tylko w układzie dużych planet. Przy dawnych orbitach olbrzym stałby półtora promienia od Słońca
// dodaj   — opcjonalnie: (uklad) => dopisuje ciało do `uklad.planets`, gdy nie jest planetą z mapy układu
// pole    — (ladowanie) => Promise<pole do lotu, obrazu i fizyki>; woła je też `pole.worker.js`, więc bez strony i karty
// opis    — (ladowanie) => Promise<pole bez danych: wymiary, cechy, profil>; z niego powstają shadery, zanim dane się wczytają
// wyglad  — opcjonalnie: osobny przełącznik F2 planety, wartość trafia do `ladowanie.wyglad`
// zrodlo — opcjonalnie: przełącznik F2 „z generatora / z mapą”, wartość trafia do `ladowanie.zrodlo`, a `mapy[wartość]` zastępuje zestaw map ciała
// zBliska — opcjonalnie: drugi przełącznik F2 planety (barwy gruntu), wartość trafia do `ladowanie.zBliska`
// cialoWygladu — opcjonalnie: wartość `wyglad` → dodatkowe pola `cialo` tego wyglądu (np. inne mapy globu)
//           `mapyGruntu`: { dzien, noc } gruntu, gdy na globie widać co innego (Wenus: chmury). Wchodzą z danymi planety.
// dodatek — opcjonalnie: async (core, k, pole, globus, orientacja, transformacja) => { glebia, wepnij(obraz),
//           klatka(oko, x, y, z, doSlonca, waga, dt, czas, chmury) → waga globu, grunt(lon, lat, wys, s, sun, czas), wczytaj(nastepna)
//           po wejściu danych do `pole` (`await nastepna()` = następna klatka), zwolnij() }
//           Rzeczy, których nie ma zwykła planeta. `obraz.js` woła je w tej kolejności.
import { CIALA_LOTU, KRES, ORBITA } from '../../game/planeta21/uklad.js';
import { zbudujUklad } from '../mapaUkladu.js';
import { ZIEMIA_LOTU } from './ziemiaLotu.js';
import { rozpakuj } from './plikPlanety.js';
import { mapaNaGeografie, ustawienieOlbrzyma } from '../../game/olbrzymy/doba.js';

const NIEBO_MARSA = 'blekitne';
const MAPY_WENUS = { dzien: 'assets/planety/solar/venus/venus_hf_color.jpg', noc: 'assets/planety/solar/venus/venus_hf_night.jpg' };

/** Przełącznik „z generatora / z mapą” skalistego ciała. Tymczasowy: czeka na ocenę użytkownika, potem mapy znikają. */
const zGeneratora = (id, nazwa, mapy) => ({ id, nazwa, krotko: nazwa, tryb: 'przeladuj', domyslna: 'generator', mapy: { generator: mapy },
  opis: `Skąd bierze się wygląd. Z generatora: barwa, rzeźba, drogi, zakłady i światła liczone z reguł na każdej odległości. Z mapą: dawny obraz naciągnięty na kulę.`,
  opcje: [{ wartosc: 'generator', etykieta: 'Z generatora' }, { wartosc: 'mapa', etykieta: 'Z mapą (dawna)' }] });
/** Dodatek obrazu ciała z reguł. Z mapą nie robi nic. */
const zRegul = reguly => async (core, k, pole, globus, orientacja, transformacja) => {
  if (k.zrodlo !== 'generator') return null;
  const [{ utworzRegolitLotu }, { wysokoscRzezby }] = await Promise.all([import('../../3d/regolitLot/regolitLot.js'), import('../../game/planeta21/rzezbaPomiaru.js')]);
  return utworzRegolitLotu(core, k, reguly, pole, globus, orientacja, transformacja, { poziom: CIALA_LOTU[k.id].poziom ?? 0, wysokosc: (x, y) => wysokoscRzezby(pole.rzezba, x, y), baza: document.baseURI });
};

export const PLANETY_LOTU = {
  mars: {
    nazwa: 'Mars',
    tryby: { mars: 'orbita', marsRzeka: 'orbita', marsWydmy: 'orbita', marsStoliwa: 'orbita', marsMierzeja: 'orbita', marsSol: 'sol' },
    opcje: [{ wartosc: 'mars', etykieta: 'Mars · start nad Valles Marineris' },
      { wartosc: 'marsRzeka', etykieta: 'Mars · start nad rzeką' },
      { wartosc: 'marsWydmy', etykieta: 'Mars · wydmy' },
      { wartosc: 'marsStoliwa', etykieta: 'Mars · góry stołowe' },
      { wartosc: 'marsMierzeja', etykieta: 'Mars · mierzeja' },
      { wartosc: 'marsSol', etykieta: 'Mars · start przy Ziemi' }],
    // Płaskowyż nad północną krawędzią kanionu.
    start: [-60, -7],
    miejsca: {
      // Lustro na 579 m, dziób w dół nurtu. Ukośny widok na oba brzegi.
      marsRzeka: { start: [-14.9308594, -1.1442008], wys: 960, kurs: 52.83 * Math.PI / 180,
        zGory: { kat: 28, az: 32, pole: 1590 } },
      marsWydmy: { start: [13.6230469, -0.9667969], wys: 4110, kurs: -10.31 * Math.PI / 180,
        zGory: { kat: 58, az: -100.31, pole: 1630 } },
      marsStoliwa: { start: [-92.3844427, -4.8286056], wys: 8110, kurs: -54.7 * Math.PI / 180,
        zGory: { kat: 72, az: 35.3, pole: 1920 } },
      marsMierzeja: { start: [-42.2181447, 38.8062271], wys: 460, kurs: 63.33 * Math.PI / 180,
        zGory: { kat: 47, az: -26.67, pole: 1830 } }
    },
    // Przy podejściu rzeźba i chmury 3D przejmują obraz od globu.
    globus: [145000, 245000],
    cialo: { wyglad: NIEBO_MARSA, mapy: 'marsLot' },
    zrodlo: { ...zGeneratora('marsObraz', 'Mars', 'marsReguly'),
      opis: 'Generator liczy barwy lądów i mórz, rzeźbę, chmury i światła miast od orbity po grunt. Druga opcja przywraca dawne mapy.' },
    dodatek: zRegul('mars'),
    wyglad: { id: 'nieboMarsa', nazwa: 'Niebo Marsa', krotko: 'niebo Marsa', tryb: 'przeladuj', domyslna: NIEBO_MARSA,
      opis: 'Kolor nieba i powietrza przy gruncie. Widok z orbity i grunt są te same.',
      opcje: [{ wartosc: 'pylowe', etykieta: 'Pyłowe · piaskowy horyzont' },
        { wartosc: 'blekitne', etykieta: 'Błękitne · gęstsze powietrze po terraformacji' }] },
    async pole(ladowanie) {
      const [{ poleMarsa }, dane, rzezba] = await Promise.all([import('../../game/planeta21/mars.js'),
        rozpakuj('assets/planety/solar/mars/mars_lot.bin', 'Dane wysokości Marsa'),
        rozpakuj('assets/planety/solar/mars/mars_rzezba.bin', 'Drobna rzeźba Marsa')]);
      return poleMarsa(dane, rzezba, ladowanie?.wyglad ?? NIEBO_MARSA);
    },
    async opis(ladowanie) {
      const [{ opisMarsa }, { RAZY }] = await Promise.all([import('../../game/planeta21/mars.js'), import('../../game/planeta21/rzezbaPomiaru.js')]);
      const p = opisMarsa(ladowanie?.wyglad ?? NIEBO_MARSA);
      return { ...p, jeziora: new Uint16Array(0), rzezba: { w: RAZY * p.w, h: RAZY * p.h, wys: null } };
    }
  },
  earth: ZIEMIA_LOTU,
  mercury: {
    nazwa: 'Merkury',
    tryby: { merkury: 'orbita', merkurySol: 'sol' },
    opcje: [{ wartosc: 'merkury', etykieta: 'Merkury · start nad kraterem Strawiński' },
      { wartosc: 'merkurySol', etykieta: 'Merkury · start przy Ziemi' }],
    // Dno krateru (125 km) 20 km od jego zachodniej ściany. Słońce 12° nad horyzontem, tuż nad ścianą, a jej cień ma 9 km.
    // Trzymane F ma skończyć się lądowaniem, więc pod startem nie może być zbocza (test `regolit`).
    start: [-80.5, 51.87],
    zGory: { kat: 8, pole: 7000 },
    globus: [145000, 245000],
    // Przy orbitach ×10 Słońce stoi 3,4 mln m od środka planety, ledwie półtora jej promienia.
    skala: 20,
    cialo: { glob: 2439400, jasnosc: 1.45 },
    zrodlo: zGeneratora('merkuryObraz', 'Merkury', 'mercuryReguly'),
    dodatek: zRegul('merkury'),
    pole: () => regolit('mercury', 'mercury/mercury_lot.bin', 'PROFIL_MERKUREGO'),
    opis: () => regolit('mercury', null, 'PROFIL_MERKUREGO')
  },
  venus: {
    nazwa: 'Wenus',
    tryby: { wenus: 'orbita', wenusSol: 'sol' },
    opcje: [{ wartosc: 'wenus', etykieta: 'Wenus · start nad fabrykami Ishtar Terra' },
      { wartosc: 'wenusSol', etykieta: 'Wenus · start przy Ziemi' }],
    // Lakshmi Planum, płaskowyż 3 km nad równinami, z hutami pod chmurami.
    start: [-31.75, 69.58],
    // Przy orbitach ×10 Słońce stałoby 1,3 promienia planety od jej środka.
    skala: 30,
    globus: [145000, 245000],
    // Tymczasowy: czeka na wybór użytkownika (pełna pokrywa jak w rzeczywistości albo przerwy z widokiem na fabryki).
    wyglad: { id: 'chmuryWenus', nazwa: 'Chmury Wenus', krotko: 'chmury Wenus', tryb: 'przeladuj', domyslna: 'pelna',
      opis: 'Pełna: z orbity widać same chmury, a fabryki dopiero po przebiciu się pod nie. Z przerwami: przez luki widać z góry grunt i światła fabryk.',
      opcje: [{ wartosc: 'pelna', etykieta: 'Pełna pokrywa' }, { wartosc: 'przerwy', etykieta: 'Z przerwami' }] },
    zrodlo: zGeneratora('wenusObraz', 'Wenus', 'venusReguly'),
    dodatek: zRegul('wenus'),
    cialo: { mapy: 'venusPelna', glob: 6117000, mapyGruntu: MAPY_WENUS },
    cialoWygladu: { pelna: { mapy: 'venusPelna', glob: 6117000, mapyGruntu: MAPY_WENUS }, przerwy: { mapy: 'venusPrzerwy', glob: 6051800, mapyGruntu: null } },
    pole: k => regolit('venus', 'venus/venus_lot.bin', profilWenus(k), profileWenus),
    opis: k => regolit('venus', null, profilWenus(k), profileWenus)
  },
  luna: {
    nazwa: 'Luna',
    tryby: { luna: 'orbita', lunaSol: 'sol' },
    opcje: [{ wartosc: 'luna', etykieta: 'Luna · start nad kraterem Theophilus' },
      { wartosc: 'lunaSol', etykieta: 'Luna · start przy Ziemi' }],
    // Płaskie dno krateru 16 km na północ od jego środkowych gór. Słońce 22° nad horyzontem.
    start: [26.64, -10.86],
    zGory: { kat: 8, pole: 7000 },
    globus: [145000, 245000],
    cialo: { mapy: 'lunaLot', glob: 1737400 },
    zrodlo: zGeneratora('lunaObraz', 'Luna', 'lunaReguly'),
    dodatek: zRegul('luna'),
    dodaj: dodajLune,
    pole: () => regolit('luna', 'moons/luna_lot.bin', 'PROFIL_LUNY'),
    opis: () => regolit('luna', null, 'PROFIL_LUNY')
  },
  jupiter: {
    nazwa: 'Jowisz',
    tryby: { jowisz: 'orbita', jowiszSol: 'sol' },
    opcje: [{ wartosc: 'jowisz', etykieta: 'Jowisz · start nad Wielką Czerwoną Plamą' },
      { wartosc: 'jowiszSol', etykieta: 'Jowisz · start przy Ziemi' }],
    // Północny kołnierz plamy, na granicy z białą strefą. Położenie z `JUPITER_VORTICES` (mapa Cassini).
    start: [-46.5, -15.4],
    slonce: [32, 1],
    duzy: true,
    // Chmury mają kilkadziesiąt kilometrów wysokości, więc ich rzeźbę i cienie widać z dużo wyżej niż grunt planet skalistych.
    globus: [1800000, 3600000],
    ...zProfilu('jupiter', async () => (await import('../../game/olbrzymy/profile/jowisz.js')).PROFIL_JOWISZA)
  },
  saturn: {
    nazwa: 'Saturn',
    tryby: { saturn: 'orbita', saturnSol: 'sol' },
    opcje: [{ wartosc: 'saturn', etykieta: 'Saturn · start nad chmurami' },
      { wartosc: 'saturnSol', etykieta: 'Saturn · start przy Ziemi' }],
    // Półkula letnia: pierścienie stoją na niebie od południa, a ich cień pada na drugą półkulę.
    start: [20, 27],
    slonce: [35, 1],
    duzy: true,
    globus: [1800000, 3600000],
    ...zProfilu('saturn', async () => (await import('../../game/olbrzymy/profile/saturn.js')).PROFIL_SATURNA)
  },
  uranus: {
    nazwa: 'Uran',
    tryby: { uran: 'orbita', uranSol: 'sol' },
    opcje: [{ wartosc: 'uran', etykieta: 'Uran · start nad czapą polarną' },
      { wartosc: 'uranSol', etykieta: 'Uran · start przy Ziemi' }],
    // Jasny brzeg czapy, nad chmurą metanu „OPAL 2023 C”. Dalej na północ pierścienie chowają się za horyzontem, tu epsilon stoi 10° nad nim.
    start: [-66, 50.5],
    zGory: { kat: 82, az: 222, pole: 4200 },
    slonce: [35, 1],
    duzy: true,
    globus: [1800000, 3600000],
    ...zProfilu('uranus', async () => (await import('../../game/olbrzymy/profile/uran.js')).PROFIL_URANA)
  },
  neptune: {
    nazwa: 'Neptun',
    tryby: { neptun: 'orbita', neptunSol: 'sol' },
    opcje: [{ wartosc: 'neptun', etykieta: 'Neptun · start nad Wielką Ciemną Plamą' },
      { wartosc: 'neptunSol', etykieta: 'Neptun · start przy Ziemi' }],
    // Południowo-wschodni brzeg Wielkiej Ciemnej Plamy (`NEPTUN_ATMOSFERA`): z jednej strony zagłębienie, z drugiej jej białe chmury.
    start: [34, -27.5],
    slonce: [35, 1],
    duzy: true,
    // Kula ma własne włókna drobniejsze niż mapa, więc jest ostra dużo niżej niż u pozostałych olbrzymów.
    globus: [300000, 700000],
    ...zProfilu('neptune', async () => (await import('../../game/olbrzymy/profile/neptun.js')).PROFIL_NEPTUNA)
  }
};

// Olbrzym bez gruntu: samo `gaz` i profil chmur (reguła `olbrzymy`). Rdzeń potrzebuje z tego tylko `gaz`.
function zProfilu(id, profil) {
  const pole = async () => ({ gaz: true, R: CIALA_LOTU[id].R, profil: await profil() });
  return { pole, opis: pole };
}

const profileWenus = () => import('../../game/planeta21/profilWenus.js');
const profilWenus = k => k?.wyglad === 'przerwy' ? 'PROFIL_WENUS_PRZERWY' : 'PROFIL_WENUS';

/** Źródło obrazu wybieramy po pokrywie chmur. Dawna Wenus ma dla każdej pokrywy inny zestaw map. */
export function ustawZrodlo(k, wartosc) {
  k.zrodlo = wartosc;
  k.mapy = PLANETY_LOTU[k.id].zrodlo.mapy[wartosc] ?? k.mapy;
}

/** Wybrany wygląd planety z F2: wartość dla danych i shaderów oraz pola modelu orbitalnego. */
export function ustawWyglad(k, wartosc) {
  k.wyglad = wartosc;
  Object.assign(k, PLANETY_LOTU[k.id].cialoWygladu?.[wartosc]);
}

// Ciała bez cieczy: rzeźba z pomiaru, bez wody i roślin (`regolit.js`, `scenaRegolitu.js`).
async function regolit(id, plik, profil, profileCiala = () => import('../../game/planeta21/profileRegolitu.js')) {
  const [{ opisRegolitu, poleRegolitu }, profile, { RAZY }, dane] = await Promise.all([import('../../game/planeta21/regolit.js'),
    profileCiala(), import('../../game/planeta21/rzezbaPomiaru.js'),
    plik && rozpakuj('assets/planety/solar/' + plik, 'Dane wysokości · ' + PLANETY_LOTU[id].nazwa)]);
  if (dane) return poleRegolitu(dane, CIALA_LOTU[id], profile[profil]);
  const p = opisRegolitu(CIALA_LOTU[id], profile[profil]);
  return { ...p, rzezba: { w: RAZY * p.w, h: RAZY * p.h, wys: null } };
}

// Luna w prawdziwej skali nie mieści się na orbicie z mapy gry (96 tys. m). Stoi 3000 km od środka małej Ziemi: Ziemia
// ma stamtąd ok. 2,5° średnicy, niewiele więcej niż prawdziwa (1,9°). Kąt jest dobrany do osi Luny, żeby ku Ziemi
// patrzyła strona, którą naprawdę widać z Ziemi.
const ODLEGLOSC_LUNY = 3000000;
/** Kierunek Ziemia → Luna w układzie gry [rad]. Ten sam w dużym układzie (`duzyUklad.js`). */
export const KAT_LUNY = Math.PI - 153 * Math.PI / 180;
function dodajLune(uklad) {
  const e = uklad.planets.find(c => c.id === 'earth');
  const x = e.x + ODLEGLOSC_LUNY * Math.cos(KAT_LUNY), y = e.y + ODLEGLOSC_LUNY * Math.sin(KAT_LUNY);
  const dx = x - uklad.SUN.x, dy = y - uklad.SUN.y, orbitRadius = Math.sqrt(dx * dx + dy * dy);
  uklad.planets.push({ id: 'luna', name: 'luna', label: 'Luna', type: 'moon', r: 9072, baseR: 9072, x, y, speed: 0,
    angle: Math.atan2(dy, dx), orbitRadius, orbitAU: orbitRadius / uklad.auInWorldUnits });
}

/** Czy wybrane miejsce startu wymaga układu dużych planet. */
export const tylkoDuzyUklad = tryb => Object.values(PLANETY_LOTU).some(w => w.duzy && tryb in w.tryby);
/** Miejsce startu [rad]: długość siatki od 180° W i szerokość, już z obrotem mapy olbrzyma. */
export const miejsceLotu = (k, start = PLANETY_LOTU[k.id].start) => {
  const [E, N] = start, lon = (E + 180) * Math.PI / 180, lat = N * Math.PI / 180;
  return k.bazaMapy ? mapaNaGeografie(k, lon, lat) : [lon, lat];
};
/** Oś i faza doby olbrzyma do `ladowanie` ciała (pole `slonce` wiersza). */
export function ustawDobe(k, SUN) {
  const w = PLANETY_LOTU[k.id];
  if (w?.slonce) k.bazaMapy = ustawienieOlbrzyma(k, SUN, (w.start[0] + 180) * Math.PI / 180, w.start[1] * Math.PI / 180, w.slonce[0] * Math.PI / 180, w.slonce[1]);
}

// Planeta zachowuje tożsamość w Sol. Podróż, model orbitalny i lot przy
// ziemi dostają ten sam środek i promień w metrach, bez drugiego celu na mapie.
// Zwraca null, gdy tryb nie dotyczy planety z tabeli.
export function ukladZLotem(seed, orbity, tryb) {
  const id = Object.keys(PLANETY_LOTU).find(k => tryb in PLANETY_LOTU[k].tryby);
  if (!id || PLANETY_LOTU[id].duzy) return null;
  const w = PLANETY_LOTU[id], R = CIALA_LOTU[id].R;
  // Małe skale i niektóre ziarna ustawiają inną planetę wewnątrz strefy
  // lotu. Zachowaj kąty i proporcje orbit, daj też miejsce na ringi.
  let uklad, p;
  for (let skala = Math.max(w.skala ?? 10, orbity); ; skala += 2) {
    uklad = zbudujUklad(seed, { orbity: skala });
    w.dodaj?.(uklad);
    p = uklad.planets.find(c => c.id === id);
    const zajete = [uklad.SUN, ...uklad.planets].some(c => c !== p &&
      Math.hypot(c.x-p.x, c.y-p.y) < R + KRES + 100000);
    if (!zajete || skala >= 60) break;
  }
  p.ladowanie = uklad.ladowanie = { id, nazwa: w.nazwa, x: p.x, y: p.y, R, atm: ORBITA, tryb: w.tryby[tryb], ...w.cialo };
  ustawDobe(p.ladowanie, uklad.SUN);
  return uklad;
}

/**
 * Obszar bez skał pasa wokół ciała (`BeltWorld.setExtraExclusions`): pole skał sięga orbit Ziemi, Luny i Marsa,
 * a skały wisiałyby nad gruntem i tkwiły w nim. W układzie dużych planet: wszystkie ciała ze strefami i ich księżyce.
 */
export function strefaBezSkal({ ladowanie: k, planets, duzy }) {
  const bryla = (c, r) => ({ x: c.x, y: c.y, rx: r, ry: r, rz: r });
  if (duzy) return planets.flatMap(p => [bryla(p, p.ladowanie.strefa), ...(p.ksiezyce ?? []).map(q => bryla(q, q.strefa))]);
  return k ? [bryla(k, k.R + k.atm)] : [];
}
