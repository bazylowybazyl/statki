// ============================================================
// NOWA GRA — UKŁAD DUŻYCH PLANET (moduł czysty; przełącznik w grze „Układ Słoneczny”).
//
// JEDNA TABELA „ciało → promień, strefy, orbita”: obraz, trasy, AI, radar, cień i pas asteroid czytają ją przez
// `uklad.planets[].ladowanie` (`kuleSwiata`, `kuleFizyki`, `strefaBezSkal`, `planet3d.assets.js`). Planety skaliste i Luna
// mają prawdziwy promień (`CIALA_LOTU`, silnik Planety 21), olbrzymy są pomniejszone, ale zostają wyraźnie większe od Ziemi.
//
// SKALA ORBIT ×600 (decyzja użytkownika 2026-12-23: „Od razu 10 razy”, dawniej ×60): z daleka planeta jest małą tarczą i rośnie
// dopiero przy dolocie. `najmniejszaSkala` liczy z tabeli dolną granicę, przy której pierścienie zajęte przez sąsiednie ciała
// (z księżycami i strefami lotu) są rozłączne, więc nic na siebie nie nachodzi przy ŻADNYM ustawieniu kątów (test `duzyUklad`).
// Czas podróży nie zależy od skali: prędkości napędu rosną razem z nią (`NapedGracza.ustawSkale`).
// Początek świata jest w Słońcu: liczby są najmniejsze, więc float32 ma najdrobniejszy krok (Ziemia 64 j., Neptun 256 j.).
// ============================================================
import { zbudujUklad, SKALA_UKLADU_DOMYSLNA } from './mapaUkladu.js';
import { CIALA_LOTU, KRES, ORBITA } from '../game/planeta21/uklad.js';
import { PLANETY_LOTU, KAT_LUNY, ustawDobe } from './planeta21/planetyLotu.js';
import { NAZWY_CIAL } from './naped/kule.js';
import { SYSTEM_MAP_MOONS } from '../data/systemMap.js';
import { ATMOSFERY_PLANET } from '../data/atmosferyPlanet.js';
import { osPlanety } from '../data/osiePlanet.js';
import { BELT_FIELD_CONFIG } from '../game/asteroidBeltField.js';
import { FIELD_LIGHT_CONFIG } from '../game/asteroidFieldLight.js';
import { BELT_FAMILY_CONFIG } from '../data/asteroidFamilies.js';
import { planOrbity21, punktOrbity21, WYSOKOSC_C21 } from '../game/ringStocznia/orbita21.js';
import { lukBramy21, WLOT_21 } from '../game/ringStocznia/bramy21.js';
import { wymiaryStoczni } from '../game/ringStocznia/ukladStoczni.js';
import { pierscienieSwiata } from '../game/pierscienie/uklad.js';
import { STARTY_PRZESTRZENI } from './pierscienie/starty.js';

export const PRZELACZNIK_UKLADU = Object.freeze({
  id: 'ukladPlanet', nazwa: 'Układ Słoneczny', krotko: 'układ', tryb: 'przeladuj', domyslna: 'duzy',
  // Osobne pole zapisu: wybór zapamiętany przed 2026-12-22, gdy domyślne były małe planety, nie cofa gry do nich.
  poleZapisu: 'ukladPlanet.duzeDomyslne',
  opis: 'W dużym układzie Merkury, Wenus, Ziemia, Luna i Mars stoją razem w prawdziwej wielkości. Olbrzymy są mniejsze niż naprawdę, ale większe od Ziemi. Gra zaczyna się przy ringu Terra Novy nad Ziemią. Na Marsie, Ziemi, Merkurym i Lunie można lądować w jednej grze. Stoją daleko od siebie, więc z daleka są małe i rosną, gdy dolatujesz. Skala układu i Planeta 21 tu nie działają.',
  opcje: [{ wartosc: 'duzy', etykieta: 'Duże planety · ring Terra Novy' }, { wartosc: 'dzisiejszy', etykieta: 'Dawny · małe planety', krotko: 'dawny' }]
});

const R_ZIEMI = CIALA_LOTU.earth.R;
/** Pomniejszenie olbrzymów: stosunek do Ziemi^(1/3). Jowisz 2,2 Ziemi, Saturn 2,1, Uran i Neptun 1,6. */
const olbrzym = (R) => Math.round(R_ZIEMI * Math.cbrt(R / R_ZIEMI));
const skalista = (R) => ({ R, atm: ORBITA, strefa: R + KRES });
const gazowa = (id, prawdziwy, ksiezyce) => {
  const R = olbrzym(prawdziwy), atm = Math.round(R * ATMOSFERY_PLANET[id].grubosc);
  return { R, atm, strefa: R + atm, prawdziwy, ksiezyce };
};

/**
 * Ciała układu [m]: R — promień kuli, atm — granica powietrza dla tras, strefa — promień, w który nie wchodzi nic innego
 * (strefa lotu albo powłoka gazu; Ziemia — miejsce na ring 350 km nad gruntem), prawdziwy — promień olbrzyma przed
 * pomniejszeniem. `ksiezyce` — [najbliższa, najdalsza] orbita w promieniach planety; kolejność i kąty z `SYSTEM_MAP_MOONS`.
 * Ziemia: Luna na 20 promieniach (1,6° na niebie). Prawdziwe 60 promieni nie mieści się między Wenus a Marsem.
 * Saturn: księżyce za pierścieniami (2,27 R).
 * Neptun: księżyce za pierścieniem Adamsa (2,54 R).
 * Uran leży na boku, więc jego księżyce, tak jak pierścienie (do 2,01 R), krążą prawie pionowo. `rownik` to [od, do] ich odległości
 * od środka mierzonej W PŁASZCZYŹNIE GRY, resztę daje wysokość.
 */
export const CIALA_DUZE = Object.freeze({
  sun: { R: 7000000, atm: 0, strefa: 7700000 },
  mercury: skalista(CIALA_LOTU.mercury.R),
  venus: skalista(CIALA_LOTU.venus.R),
  earth: { ...skalista(R_ZIEMI), strefa: R_ZIEMI + 500000, ksiezyce: [20, 20] },
  mars: { ...skalista(CIALA_LOTU.mars.R), ksiezyce: [1.25, 1.5] },
  // Powietrze dla tras jak przy planetach z lotem: podróż kończy się tuż nad strefą lotu, nie 1000 km nad chmurami.
  jupiter: { ...gazowa('jupiter', 69911000, [1.25, 1.45]), atm: ORBITA },
  saturn: { ...gazowa('saturn', 58232000, [2.35, 2.5]), atm: ORBITA },
  uranus: { ...gazowa('uranus', 25362000, [2.15, 2.35]), atm: ORBITA, rownik: [1.2, 1.5] },
  neptune: { ...gazowa('neptune', 24622000, [2.65, 2.85]), atm: ORBITA }
});

/** Prawdziwe promienie księżyców [m]. Księżyce olbrzymów maleją tyle razy, co ich planeta; Luna ma swój wiersz lotu. */
const R_KSIEZYCOW = { luna: CIALA_LOTU.luna.R, fobos: 11100, dejmos: 6200, io: 1821600, europa: 1560800, ganimedes: 2634100,
  kallisto: 2410300, tytan: 2574700, enceladus: 252100, rhea: 763800, tethys: 531100, dione: 561400, japet: 734500, mimas: 198200,
  titania: 788400, oberon: 761400, ariel: 578900, umbriel: 584700, miranda: 235800, tryton: 1353400, proteus: 210000, nereida: 170000 };

/**
 * Księżyce planety: [{ id, label, R, strefa, orbita, rzut, kat }] — orbita od środka planety [m], rzut — jej odległość w płaszczyźnie
 * gry (mniejsza tylko przy `rownik`), kąt w układzie gry.
 */
export function ksiezyceDuze(planeta) {
  const c = CIALA_DUZE[planeta];
  if (!c?.ksiezyce) return [];
  const [od, dokad] = c.ksiezyce, lista = SYSTEM_MAP_MOONS.filter((m) => m.parentId === planeta).sort((a, b) => a.orbitRadius - b.orbitRadius);
  return lista.map((m, i) => {
    const naOrbicie = ([a, b]) => Math.round(c.R * (lista.length > 1 ? a + (b - a) * i / (lista.length - 1) : a)), orbita = naOrbicie([od, dokad]);
    const R = Math.round(R_KSIEZYCOW[m.id] * (c.prawdziwy ? c.R / c.prawdziwy : 1));
    return { id: m.id, label: m.label, R, strefa: R + (CIALA_LOTU[m.id] ? KRES : 0),
      orbita, rzut: c.rownik ? naOrbicie(c.rownik) : orbita, kat: m.id === 'luna' ? KAT_LUNY : m.angle };
  });
}

/** Promień całego układu ciała w płaszczyźnie gry: jego strefa albo najdalszy księżyc ze swoją strefą. */
export const zasiegCiala = (id) => ksiezyceDuze(id).reduce((m, k) => Math.max(m, k.rzut + k.strefa), CIALA_DUZE[id].strefa);

/**
 * Miejsce księżyca [układ gry, z w górę]. Przy `rownik` punkt orbity w płaszczyźnie równika planety (oś z `osiePlanet.js`):
 * kolejne księżyce na przemian po obu stronach i nad / pod płaszczyzną gry.
 */
function postawKsiezyc(k, i, p, SUN) {
  if (k.rzut === k.orbita) { k.x = p.x + Math.cos(k.kat) * k.orbita; k.y = p.y + Math.sin(k.kat) * k.orbita; return; }
  const [ax, ay, az] = osPlanety(p.id, SUN.x - p.x, p.y - SUN.y), h = Math.sqrt(ax * ax + ay * ay), ex = -ay / h, ey = ax / h;
  // e1 = (ex, ey, 0) leży w obu płaszczyznach, e2 = oś × e1 prawie pionowo; rzut² = orbita² · (cos² + az² · sin²)
  const q = k.rzut / k.orbita, c = Math.sqrt((q * q - az * az) / (1 - az * az)) * (i % 2 ? -1 : 1), s = Math.sqrt(1 - c * c) * (i & 2 ? -1 : 1);
  k.x = p.x + (c * ex - s * az * ey) * k.orbita;
  k.y = p.y - (c * ey + s * az * ex) * k.orbita;
  k.z = s * h * k.orbita;
}

/** Przerwa między układami sąsiednich ciał [m]. */
export const PRZERWA = 300000;

/** Najmniejszy mnożnik orbit, przy którym pierścienie zajęte przez sąsiednie ciała są rozłączne przy każdym kącie. */
export function najmniejszaSkala() {
  const { planets, auInWorldUnits: au } = zbudujUklad(0);
  let skala = 0, orbita = 0, zasieg = zasiegCiala('sun');
  for (const p of planets) {
    const z = zasiegCiala(p.id);
    skala = Math.max(skala, (zasieg + z + PRZERWA) / ((p.orbitAU - orbita) * au));
    orbita = p.orbitAU; zasieg = z;
  }
  return skala;
}
/** Mnożnik orbit mapy (decyzja użytkownika 2026-12-23). Nie mniejszy niż `najmniejszaSkala()`. */
export const SKALA_DUZEGO_UKLADU = 600;

/** Miejsce dolotu przed bramą G0001 [m od osi kanału] i zapas tras za końcem nabrzeży ringu [m]. */
const PRZED_BRAMA = 18000, ZAPAS_RINGU = 2000;

/**
 * Ring Terra Novy nad Ziemią: ten sam plan co nad Planetą 21, tylko w promieniu Ziemi. `plan` czyta moduł stoczni, `zew`
 * i `nad` trasy podróży (`kuleTrasy`, `punktPrzyCiele` w `naped/trasa.js`), `port` (układ gry, `kurs` fizyki ku bramie) to cel podróży.
 */
function ringZiemi(k, SUN) {
  const plan = planOrbity21(k, { x: SUN.x, y: -SUN.y, R: SUN.r }, wymiaryStoczni(undefined, 'C')), o = plan.orbita;
  const p = punktOrbity21(plan.srodek, o, lukBramy21(o, 0), PRZED_BRAMA);
  return { plan, zew: o.r + WLOT_21.koniec + ZAPAS_RINGU, nad: WYSOKOSC_C21, port: { x: p.x, y: -p.y, kurs: p.kurs - Math.PI / 2 } };
}

/**
 * Układ Sol z dużymi planetami. Lądować można na każdym ciele z `PLANETY_LOTU` (`p.ladowanie.tryb`), dane terenu wymienia
 * w locie `wymiana.js`. `tryb` — wartość przełącznika „Lot planetarny”: wybiera ciało i miejsce startu
 * (`uklad.ladowanie`), bez wyboru gra zaczyna się przy ringu Ziemi. Każde ciało dostaje `p.ladowanie`
 * (nazwa pola z jednej planety w skali lotu: promień i strefa ciała, którego nie rysuje się w skali mapy).
 */
export function zbudujDuzyUklad(seed, tryb = 'wyl') {
  const uklad = zbudujUklad(seed, { orbity: SKALA_DUZEGO_UKLADU, srodek: 0 });
  uklad.duzy = true;
  uklad.SUN.r = CIALA_DUZE.sun.R;
  if (Object.hasOwn(STARTY_PRZESTRZENI, tryb)) uklad.startPrzestrzen = STARTY_PRZESTRZENI[tryb];
  const wybrane = Object.keys(PLANETY_LOTU).find((id) => tryb in PLANETY_LOTU[id].tryby) ?? 'earth';
  const osadz = (p, c) => {
    const lot = PLANETY_LOTU[p.id];
    p.ladowanie = { id: p.id, nazwa: NAZWY_CIAL[p.id] || p.label, x: p.x, y: p.y, R: c.R, atm: c.atm, strefa: c.strefa, ...lot?.cialo };
    ustawDobe(p.ladowanie, uklad.SUN);
    if (lot) p.ladowanie.tryb = p.id === wybrane ? lot.tryby[tryb] ?? 'sol' : 'sol';
    if (p.id === wybrane) uklad.ladowanie = p.ladowanie;
  };
  for (const p of uklad.planets.slice()) {
    osadz(p, CIALA_DUZE[p.id]);
    if (p.id === 'earth') {
      p.ringTN = ringZiemi(p.ladowanie, uklad.SUN);
      const o = p.ringTN.plan.orbita;
      o.ladRingu = p.ringTN.ladRingu = p.ladowanie.ladRingu = { r: o.r, kat: o.kat, seed };
    }
    // Pierścienie (`src/data/pierscienie.js`): obraz, bryły, zderzenia i trasy biorą je stąd; współrzędne sceny.
    const pierscienie = pierscienieSwiata(p.id, p.x, p.y, p.ladowanie.R, uklad.SUN.x, uklad.SUN.y);
    if (pierscienie) p.pierscienie = pierscienie;
    p.ksiezyce = ksiezyceDuze(p.id);
    p.ksiezyce.forEach((k, i) => postawKsiezyc(k, i, p, uklad.SUN));
    const luna = p.ksiezyce.find((k) => PLANETY_LOTU[k.id]);
    if (!luna) continue;
    // Luna jest ciałem układu, nie ozdobą planety: ma cel podróży, kulę trasy i teren.
    const dx = luna.x - uklad.SUN.x, dy = luna.y - uklad.SUN.y, orbitRadius = Math.sqrt(dx * dx + dy * dy);
    const q = { id: luna.id, name: luna.id, label: luna.label, type: 'moon', r: 9072, baseR: 9072, x: luna.x, y: luna.y, speed: 0,
      angle: Math.atan2(dy, dx), orbitRadius, orbitAU: orbitRadius / uklad.auInWorldUnits };
    osadz(q, { ...skalista(luna.R) });
    uklad.planets.push(q);
  }
  // Pas liczy pola w stałym rozmiarze świata, więc przy tej skali byłoby ich kilkadziesiąt razy więcej niż przy ×10,
  // a z nimi kilkadziesiąt sekund ładowania. Pola i ich cień rosną razem z układem; gęstość i rozmiar skał zostają.
  const s = SKALA_DUZEGO_UKLADU / SKALA_UKLADU_DOMYSLNA, F = BELT_FAMILY_CONFIG, L = FIELD_LIGHT_CONFIG;
  uklad.pas = {
    fieldConfig: { clusterScale: BELT_FIELD_CONFIG.clusterScale * s, provinceScale: BELT_FIELD_CONFIG.provinceScale * s },
    familyConfig: { cellSize: F.cellSize * s, peakScanStep: F.peakScanStep * s, peakDedupe: F.peakDedupe * s, peakMatch: F.peakMatch * s },
    lightConfig: { dr: L.dr * s, recovery: L.recovery * s, sigmaBase: L.sigmaBase / s, sigmaField: L.sigmaField / s }
  };
  return uklad;
}
