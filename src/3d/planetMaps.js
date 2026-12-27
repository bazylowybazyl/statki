// Ścieżki map planet (gra: planet3d.assets.js, tło menu: menuBackdrop3D.js).
//
// Mapy planet z generatora (scripts/planety/: Ziemia „zajechana” z wielkim gryzem (materiał na ring), Mars
// w trakcie terraformacji). Dawne zdjęcia NASA zostają do porównania: `?planety=stare` albo
// localStorage `sc_planet_maps = 'stare'` (bez gryzu i bez map Marsa).
import { RenderWorld } from '../render/renderWorld.js';
const PLANET_MAPS_OLD = (() => {
    try {
        if (new URLSearchParams(RenderWorld.pageSearch).get('planety') === 'stare') return true;
        return RenderWorld.storageItem('sc_planet_maps') === 'stare';
    } catch { return false; }
})();
const SWIATLO_MARSA = { specular: 1.0, cloudOpacity: 0.55,
    haze: { strength: 0.34, color: [0.80, 0.72, 0.64], beta: [0.12, 0.10, 0.08] } };
const ZESTAWY = {
    earth: { day: 'assets/planety/solar/earth/earth_hf_color.jpg', night: 'assets/planety/solar/earth/earth_hf_night.jpg',
        spec: 'assets/planety/solar/earth/earth_hf_water.jpg', normal: 'assets/planety/solar/earth/earth_hf_normal.jpg',
        clouds: 'assets/planety/solar/earth/earth_hf_clouds.jpg', pit: true,
        // zapylona atmosfera wysuszonej Ziemi: mgiełka płowa (pył), słabiej gasi błękit niż czyste powietrze
        haze: { strength: 0.8, color: [0.80, 0.72, 0.60], beta: [0.06, 0.085, 0.12] },
        menuAir: { ext: [0.028, 0.040, 0.064], day: [0.66, 0.62, 0.62] } },
    // Ta sama Ziemia bez wypalonego gryzu, dla lotu w prawdziwej skali (scripts/planety/ziemia-lot.py). Gryz wycina
    // i cieniuje src/3d/ziemiaLot/, więc jego wielkość nie wymaga nowego wypieku.
    earthLot: { day: 'assets/planety/solar/earth/earth_lot_color.jpg', night: 'assets/planety/solar/earth/earth_lot_night.jpg',
        spec: 'assets/planety/solar/earth/earth_lot_water.jpg', normal: 'assets/planety/solar/earth/earth_lot_normal.jpg',
        clouds: 'assets/planety/solar/earth/earth_lot_clouds.jpg', pit: false,
        haze: { strength: 0.8, color: [0.80, 0.72, 0.60], beta: [0.06, 0.085, 0.12] } },
    // Ta sama Ziemia bez żadnej mapy: barwa, woda, rzeźba i światła z reguł (`src/3d/ziemiaLot/regulyZiemi.js`).
    earthReguly: { reguly: 'ziemia', pit: false, haze: { strength: 0.8, color: [0.80, 0.72, 0.60], beta: [0.06, 0.085, 0.12] } },
    // Luna w skali lotu (`src/gra/planeta21/planetyLotu.js`) ma materiał planety, te same mapy co księżyc przy Ziemi.
    lunaLot: { day: 'assets/planety/solar/moons/luna_hf_color.jpg', night: 'assets/planety/solar/moons/luna_hf_night.jpg',
        normal: 'assets/planety/solar/moons/luna_hf_normal.jpg' },
    // Merkury i Luna bez żadnej mapy (`src/3d/regolitLot/`).
    mercuryReguly: { reguly: 'merkury', specular: 0.6 }, lunaReguly: { reguly: 'luna' },
    // Mars w trakcie terraformacji: ocean północny, morza Hellas i Argyre, zieleń; gęstsze powietrze (mgiełka
    // mocniej niż dziś, nadal błękitne zachody — beta z większym R)
    mars: { day: 'assets/planety/solar/mars/mars_hf_color.jpg', night: 'assets/planety/solar/mars/mars_hf_night.jpg',
        spec: 'assets/planety/solar/mars/mars_hf_water.jpg', normal: 'assets/planety/solar/mars/mars_hf_normal.jpg',
        clouds: 'assets/planety/solar/mars/mars_hf_clouds.jpg', ...SWIATLO_MARSA },
    marsReguly: { reguly: 'mars', ...SWIATLO_MARSA },
    // Merkury — planeta-kopalnia (scripts/planety/merkury.py): odkrywki, huty, wyrzutnie masy, wyciągi i globalna
    // sieć tras, nocą huty i przerywane łańcuchy świateł; bez atmosfery (bez mgiełki), połysk tylko farm słonecznych
    mercury: { day: 'assets/planety/solar/mercury/mercury_hf_color.jpg', night: 'assets/planety/solar/mercury/mercury_hf_night.jpg',
        spec: 'assets/planety/solar/mercury/mercury_hf_spec.jpg', normal: 'assets/planety/solar/mercury/mercury_hf_normal.jpg',
        specular: 0.6 },
    // Wenus — planeta fabryk (scripts/planety/wenus.py): kopalnie miedzi na wyżynach (szron metaliczny), kryształ
    // w tesserach, fabryki elektroniki i miasta na płaskowyżach, huty, zakłady amunicyjne, sieć tras. Chmury = pasma
    // dawnej venus_atmosphere.jpg z przerwami (nocą gasną, światła miast widać), mgiełka bez zmian (planet3d.assets.js)
    venus: { day: 'assets/planety/solar/venus/venus_hf_color.jpg', night: 'assets/planety/solar/venus/venus_hf_night.jpg',
        spec: 'assets/planety/solar/venus/venus_hf_spec.jpg', normal: 'assets/planety/solar/venus/venus_hf_normal.jpg',
        clouds: 'assets/planety/solar/venus/venus_hf_clouds.jpg', cloudOpacity: 0.4, specular: 0.5 },
    // Wenus w skali lotu (`src/gra/planeta21/planetyLotu.js`), dwa warianty z F2. Pełna: powłoka chmur kryje całą kulę
    // (scripts/planety/wenus-lot.py), więc glob nie ma mapy gruntu ani świateł, a jej światło liczy `powlokaGlobu` (oslonaTSL.js). Z przerwami: dawny glob, a pasma chmur kryją prawie całkiem, żeby zgadzały się z tymi z bliska.
    venusReguly: { reguly: 'wenus', cloudOpacity: 1.15, specular: 0.5 },
    venusPelna: { day: 'assets/planety/solar/venus/venus_atmosphere.jpg', clouds: 'assets/planety/solar/venus/venus_lot_clouds.jpg' },
    venusPrzerwy: { day: 'assets/planety/solar/venus/venus_hf_color.jpg', night: 'assets/planety/solar/venus/venus_hf_night.jpg',
        spec: 'assets/planety/solar/venus/venus_hf_spec.jpg', normal: 'assets/planety/solar/venus/venus_hf_normal.jpg',
        clouds: 'assets/planety/solar/venus/venus_hf_clouds.jpg', cloudOpacity: 1.15, specular: 0.5 },
    // Jowisz: ostra mozaika Cassini (PIA07782, scripts/planety/jowisz.py) w barwach dawnej mapy; pasy i wiry
    // animuje shader (jupiterAtmosphere*.js — położenia wirów zmierzone na tej mapie)
    jupiter: { day: 'assets/planety/solar/jupiter/jupiter_cassini_color.jpg' },
    // Saturn (scripts/planety/saturn.py): pasy z map Hubble OPAL, detal i obiekty (burza 2011, sześciokąt, wiry polarne)
    // w położeniach z src/data/saturnAtmosphere.js — animuje je shader (saturnAtmosphere*.js, `atmosphere`); mgiełka
    // ciepła i słaba (gruba warstwa mgły nad chmurami Saturna gasi kontrast ku brzegowi tarczy)
    saturn: { day: 'assets/planety/solar/saturn/saturn_hf_color.jpg', atmosphere: true,
        haze: { strength: 0.3, color: [0.93, 0.83, 0.64], beta: [0.06, 0.08, 0.12] } },
    // Neptun (scripts/planety/neptun.py): główne piętro i osobna mapa krycia wysokich chmur metanu, obiekty z
    // src/data/neptunAtmosfera.js; ruch, cień chmur i detal z bliska w grafie 'lodowy' (lodowyOlbrzym*.js)
    neptune: { day: 'assets/planety/solar/neptune/neptune_hf_color.jpg', wysokieChmury: 'assets/planety/solar/neptune/neptune_hf_chmury.jpg',
        haze: { strength: 0.3, color: [0.16, 0.34, 0.92], beta: [0.12, 0.08, 0.04] } },
    // Uran (scripts/planety/uran.py): jasność pasów i czapy z map Hubble OPAL 2021–2024, chmury i wiry w położeniach z
    // src/data/uranAtmosfera.js — animuje je shader (uranAtmosfera*.js); mgiełka słaba, bo mocniejsza robi szary pas
    // przy terminatorze (brzeg tarczy ciemnieje w detalPasow.tsl.js)
    // `wysokieChmury`: krycie białych chmur dla lotu (piętro `wysokie` profilu), kula ich z tej mapy nie rysuje
    uranus: { day: 'assets/planety/solar/uranus/uranus_hf_color.jpg', wysokieChmury: 'assets/planety/solar/uranus/uranus_hf_chmury.jpg', atmosphere: true,
        haze: { strength: 0.2, color: [0.18, 0.38, 0.44], beta: [0.14, 0.09, 0.075] } }
};
// Osobny klucz lotu pozwala wrócić w F2 do Marsa z oceanem także przy dawnym ustawieniu galerii.
ZESTAWY.marsLot = ZESTAWY.mars;
// Dawna preferencja galerii nie może wyłączyć zestawu z generatora wybranego w F2.
export const PLANET_MAPS = Object.freeze(PLANET_MAPS_OLD ? {
    ...Object.fromEntries(Object.entries(ZESTAWY).filter(([, v]) => v.reguly)),
    // Dwa wyglądy lotu z mapą w F2 też potrzebują pokrywy chmur, nawet przy dawnym ustawieniu galerii.
    venusPelna: ZESTAWY.venusPelna, venusPrzerwy: ZESTAWY.venusPrzerwy, marsLot: ZESTAWY.marsLot,
    earth: { day: 'assets/planety/solar/earth/earth_color.jpg', night: 'assets/planety/images/earth_nightmap.jpg',
        spec: 'assets/planety/images/earth_specularmap.jpg', normal: 'assets/planety/solar/earth/earth_normal.jpg',
        clouds: 'assets/planety/solar/earth/earth_clouds.jpg', pit: false }
} : ZESTAWY);

// Mapy księżyców (DirectMoon w planet3d.assets.js; klucz = id strojenia księżyca, Luna = 'moon'). Z generatora
// scripts/planety/ksiezyce.py: dzień (LRO / Galileo + Voyager), noc (światła wg roli w ekonomii: Luna — Terra
// Nova, Io / Ganimedes / Kallisto — Konsorcjum Zewnętrzne, Europa — Unia Pasa) i normalne (R = wschód, G = północ).
// `?planety=stare` — dawne mapy (Luna z mapą wypukłości, bez nocy i bez normalnych).
const MOON_DIR = 'assets/planety/solar/moons';
export const MOON_MAPS = Object.freeze(PLANET_MAPS_OLD ? {
    moon: { day: 'assets/planety/images/moonmap.jpg', bump: 'assets/planety/images/moonbump.jpg', bumpScale: 0.07 },
    io: { day: 'assets/planety/images/jupiterIo.jpg' },
    europa: { day: 'assets/planety/images/jupiterEuropa.jpg' },
    ganymede: { day: 'assets/planety/images/jupiterGanymede.jpg' },
    callisto: { day: 'assets/planety/images/jupiterCallisto.jpg' }
} : {
    moon: { day: `${MOON_DIR}/luna_hf_color.jpg`, night: `${MOON_DIR}/luna_hf_night.jpg`, normal: `${MOON_DIR}/luna_hf_normal.jpg`, normalScale: 1.0 },
    io: { day: `${MOON_DIR}/io_hf_color.jpg`, night: `${MOON_DIR}/io_hf_night.jpg`, normal: `${MOON_DIR}/io_hf_normal.jpg`, normalScale: 1.0 },
    europa: { day: `${MOON_DIR}/europa_hf_color.jpg`, night: `${MOON_DIR}/europa_hf_night.jpg`, normal: `${MOON_DIR}/europa_hf_normal.jpg`, normalScale: 1.0 },
    ganymede: { day: `${MOON_DIR}/ganymede_hf_color.jpg`, night: `${MOON_DIR}/ganymede_hf_night.jpg`, normal: `${MOON_DIR}/ganymede_hf_normal.jpg`, normalScale: 1.0 },
    callisto: { day: `${MOON_DIR}/callisto_hf_color.jpg`, night: `${MOON_DIR}/callisto_hf_night.jpg`, normal: `${MOON_DIR}/callisto_hf_normal.jpg`, normalScale: 1.0 }
});

// Mapy MAŁYCH CIAŁ (DirectSmallBody w planet3d.assets.js; klucz = id z src/data/smallBodies.js). Z generatora
// scripts/planety/male_ciala.py: dzień i normalne (Ceres, Westa — mozaiki i modele Dawn; Pluton, Charon — New Horizons;
// Pallas, Hygiea, Psyche — proceduralnie wg typu i osi), noc (Unia Pasa: stolica na Ceres przy kraterze Occator, huta
// Westy, placówki), kształt bryły `shape` — promień względem średniego d = r / R − 1 w 16 bitach (R starszy bajt,
// G młodszy) w zakresie z bloku SMALL_BODY_SHAPE (czyta go też generator — zmiana zakresu = ponowny wypiek).
// Bez `shape` — kula ze skalą osi `axes` (smallBodies.js). `metalness` / `roughness` — materiał (Psyche metaliczna).
const SMALL_DIR = 'assets/planety/solar/small';
export const SMALL_BODY_SHAPE_RANGE = Object.freeze(
    /*SMALL_BODY_SHAPE*/{"ceres": [-0.08, 0.06], "vesta": [-0.24, 0.16], "pallas": [-0.16, 0.18], "hygiea": [-0.07, 0.07], "psyche": [-0.36, 0.36], "hidalgo": [-0.05, 0.05]}/*SMALL_BODY_SHAPE-KONIEC*/
);
const smallMaps = (id, extra = {}) => Object.freeze({
    day: `${SMALL_DIR}/${id}_hf_color.jpg`, night: `${SMALL_DIR}/${id}_hf_night.jpg`, normal: `${SMALL_DIR}/${id}_hf_normal.jpg`,
    normalScale: 1.0,
    shape: SMALL_BODY_SHAPE_RANGE[id] ? `${SMALL_DIR}/${id}_hf_shape.png` : null,
    shapeRange: SMALL_BODY_SHAPE_RANGE[id] || null,
    ...extra
});
export const SMALL_BODY_MAPS = Object.freeze({
    ceres: smallMaps('ceres'),
    vesta: smallMaps('vesta'),
    pallas: smallMaps('pallas'),
    hygiea: smallMaps('hygiea'),
    psyche: smallMaps('psyche', { metalness: 0.45, roughness: 0.62 }),
    pluto: smallMaps('pluto'),
    charon: smallMaps('charon'),
    // planetoida pod bazą piratów (misja 1 — src/3d/pirateRock3D.js; nie ma jej w src/data/smallBodies.js: stoi przy bazie)
    hidalgo: smallMaps('hidalgo')
});
