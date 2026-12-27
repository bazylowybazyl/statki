// Katalog skanu orbitalnego. Długość wschodnia i szerokość w stopniach, tak jak miejsca startu w PLANETY_LOTU.
// To sygnały dla interfejsu. Nazwy osad, funkcje portów i położenia złóż poza Ziemią są przykładowe.
// Wraki, SOS i placówki też są na razie znacznikami. Lista modeli do wykonania w PLAN-nowa-gra-3d.md § 5.
import { EARTH_BITE } from './earthBite.js';
import { getResourceLabel } from './resources.js';
import { SATURN_ATMOSPHERE } from './saturnAtmosphere.js';
import { URAN_ATMOSFERA } from './uranAtmosfera.js';
import { NEPTUN_ATMOSFERA } from './neptunAtmosfera.js';

const miejsce = (typ, nazwa, E, N) => ({ typ, nazwa, E, N });
// Skan z wysoka zna położenie, ale dopiero niski przelot ujawnia źródło transmisji.
const sygnal = (typ, nazwa, E, N) => ({ typ, nazwa, E, N, tajny: true });
const surowiec = (id, E, N) => miejsce('surowiec', getResourceLabel(id), E, N);
const wir = (w, nazwa) => miejsce('burza', nazwa || w.id, w.u - 180, w.lat);

export const MIEJSCA_PLANET = {
  earth: [
    // Środki pól Żniwiarzy z planMiast. Test sprawdza je na pliku gry earth_lot.bin.
    miejsce('ruiny', 'Nowy Jork', -74.08970, 40.68018),
    miejsce('ruiny', 'Buenos Aires', -58.44443, -34.75274),
    miejsce('ruiny', 'Warszawa', 20.94499, 52.03033),
    miejsce('ruiny', 'Szanghaj', 121.40440, 31.23545),
    miejsce('przemysl', 'Elektrownia Terra Novy', EARTH_BITE.lon, EARTH_BITE.lat),
    // Sól na dawnym dnie Pacyfiku i lądolód Antarktydy, z warstw sol i lod.
    miejsce('surowiec', 'Sól', -146.514, 4.307),
    miejsce('surowiec', 'Lód', 109.951, -79.893),
    miejsce('wrak', 'Krążownik Orkan', -105, 18),
    miejsce('sos', 'Kapsuła ratunkowa 17', -36, 12),
    miejsce('baza', 'Bastion Ural', 59, 59),
    miejsce('bateria', 'Tarcza Oceanii', 144, -24),
    miejsce('badania', 'Stacja Wostok', 92, -48),
    sygnal('schron', 'Skarbiec nasion', -65, -12)
  ],
  mars: [
    // Skupiska świateł na mars_hf_night.jpg (miasta generatora scripts/planety/mars.py).
    miejsce('miasto', 'Ares', -57.33, -13.69),
    miejsce('miasto', 'Elysium', 151.77, 37.46),
    miejsce('handel', 'Port Chryse', -43.09, 21.64),
    miejsce('handel', 'Port Hellas', 47.35, -32.15),
    surowiec('iron_ore', 124.61, 5.82), surowiec('ice', -94, 78), surowiec('silicon_ore', -133, -36),
    miejsce('baza', 'Garnizon Tharsis', -110, 8),
    miejsce('bateria', 'Wał Syrtis', 68, 13),
    miejsce('wrak', 'Fregata Korona', 112, -46),
    miejsce('badania', 'Laboratorium Isidis', 84, 48),
    miejsce('sos', 'Lądownik Pionier', -82, -45),
    sygnal('przekaznik', 'Echo 7', -18, -28)
  ],
  mercury: [
    surowiec('iron_ore', -80.5, 51.87), surowiec('titanium_ore', 64, -21),
    surowiec('silicon_ore', -126, -35), surowiec('copper_ore', 137, 27),
    miejsce('badania', 'Obserwatorium Helios', 41, 46),
    sygnal('wrak', 'Korweta Ikar', -42, -7)
  ],
  venus: [
    miejsce('przemysl', 'Huty Ishtar Terra', -31.75, 69.58), surowiec('copper_ore', -97, -21),
    surowiec('raw_crystal', 88, 14), surowiec('silicon_ore', 146, -37),
    miejsce('sos', 'Aerostat 12', -132, 22),
    sygnal('badania', 'Laboratorium Wenera', 46, -26)
  ],
  luna: [
    miejsce('handel', 'Port Theophilus', 26.64, -10.86),
    surowiec('aluminum_ore', 116, -41), surowiec('titanium_ore', -57, 34), surowiec('rare_earth_ore', -39, -18),
    miejsce('baza', 'Fort Kopernik', -20, 10),
    miejsce('bateria', 'Straż Mare Crisium', 59, 17),
    miejsce('wrak', 'Niszczyciel Widmo', -115, -32),
    sygnal('badania', 'Archiwum Keplera', 144, 40)
  ],
  jupiter: [
    // Środek GRS na mapie Cassini (JUPITER_VORTICES).
    miejsce('burza', 'Wielka Czerwona Plama', -47.6, -20.5), surowiec('helium3', 91, 23), surowiec('ammonia', -120, 45),
    sygnal('sonda', 'Sonda Juno', 41, -38)
  ],
  saturn: [
    wir(SATURN_ATMOSPHERE.vortices[0], 'Antycyklon'), surowiec('helium3', -61, -27), surowiec('methane', 121, -15),
    miejsce('sos', 'Balon badawczy', -137, -48)
  ],
  uranus: [
    wir(URAN_ATMOSFERA.vortices[2]), surowiec('methane', -66, 50.5), surowiec('ammonia', 80, 14)
  ],
  neptune: [
    wir(NEPTUN_ATMOSFERA.wiry[0]), surowiec('methane', -92, 40), surowiec('ammonia', 124, -13),
    sygnal('sonda', 'Sonda Tryton', 48, 36)
  ],
  planeta21: [miejsce('miasto', 'Przystań', 82, -11), miejsce('surowiec', 'Drewno', -164.53, 27.5)]
};
