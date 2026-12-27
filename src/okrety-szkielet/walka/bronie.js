// NOWA GRA (krok 3 planu `docs/PLAN-nowa-gra-3d.md`) — BRONIE OKRĘTÓW W RDZENIU (moduł czysty: bez three, DOM i okna).
//
// Karta broni gry (`MASTER_WEAPONS`, `src/data/weapons.js`) → parametry rdzenia: lot pocisku (prędkość, zasięg, rozrzut,
// kadencja, lufy, salwa), prawo trafienia `strzal` (`plyty/bron.js`: obrazenia, promień pchnięcia węzłów, wybuch) i ruch
// wieży (szybkość obrotu; zakres pochylenia lufy daje model wieży). Liczby obrażeń = `baseDamage` karty (demo szkieletu stroiło płyty
// i belki pod te same liczby: Tempest 12, Yamato L 450, rakieta 1000).
//
// GEOMETRIA WIEŻ (`RODZINY_WIEZ`): czop (tx, tz), lufy (y, z), przesunięcie luf, wylot `muzzleX`, zakres pochylenia —
// liczby z układu modeli broni 3D (`src/3d/ships3d/weapons/weapons3D.js`, `buildWeapon3D(rodzina).trunnion …`), w
// jednostkach LOKALNYCH wieży (× `skala` gniazda). Rdzeń nie importuje modułów obrazu — zgodność liczb pilnuje test
// `tests/walkaRdzen.test.mjs`.
import { MASTER_WEAPONS, isEnergy } from '../../data/weapons.js';
import { FALA_WEWNATRZ } from '../plyty/bron.js';

const DEG = Math.PI / 180;

/** Rodzaj pocisku w puli: pocisk balistyczny / energetyczny, rakieta (lot `rakietyLot.js`), wiązka (natychmiast). */
export const RODZAJ = Object.freeze({ POCISK: 0, RAKIETA: 1, WIAZKA: 2 });

/** Szybkość obrotu wieży [°/s] wg rozmiaru broni (kurs; pochylenie × 0,8). */
const OBROT_ROZMIARU = Object.freeze({ S: 140, M: 80, L: 50, Capital: 32 });
/** Promień pchnięcia węzłów [j.] wg rozmiaru (demo: lekka 9, ciężka 26, rakieta 40). */
const PCHNIECIE_ROZMIARU = Object.freeze({ S: 7, M: 9, L: 14, Capital: 26 });

/**
 * Układ modeli wież (jednostki lokalne; +X przód, +Z w górę, czop w (tx, 0, tz)). `pion` [°] — zakres pochylenia lufy
 * (decyzja użytkownika D2 2026-12-06: górne wieże nie głębiej niż ~8° pod poziom, Yamato −5°). `wyrzutnia` — wylot
 * rakiet w górę (komora pionowa). `katMin` / `katMax` — ten sam zakres w radianach.
 */
const RODZINY = {
  marsPhobos: Object.freeze({ t: [20, 28], lufy: [[-11, 0], [11, 0]], przes: null, wylot: 46, pion: [-9, 70] }),
  marsValkyrie: Object.freeze({ t: [27, 23], lufy: [[-20, 0], [20, 0]], przes: null, wylot: 71, pion: [-5, 50] }),
  // Czterolufowa wieża superkapitału: w jednostkach okrętu (scripts/blender/olimp_mars/wieza_gry.py).
  marsValkyrie4: Object.freeze({ t: [58, 31], lufy: [[-48, 0], [-17, 0], [17, 0], [48, 0]], przes: null, wylot: 270, pion: [-5, 45] }),
  marsHydra: Object.freeze({ t: [2, 19], lufy: [[-9, 0], [9, 0]], przes: null, wylot: 24, pion: [0, 80], wyrzutnia: true }),
  marsFlak: Object.freeze({ t: [3, 14], lufy: [[-5, 0], [5, 0]], przes: null, wylot: 47, pion: [-10, 85] }),
  marsPd: Object.freeze({ t: [5, 13], lufy: [[0, 0]], przes: null, wylot: 20, pion: [-10, 85] }),
  // Supercapital Terra Novy: w jednostkach okrętu (scripts/blender/supercapital_tn/wieze_gry.py). Wieża główna i bateria to kule
  // laserowe: czop leży w środku kuli, więc pochylenie nie wymaga miejsca na lufy i sięga niemal zenitu.
  tnGlowna: Object.freeze({ t: [0, 11.34], lufy: [[0, 0]], przes: null, wylot: 36.18, pion: [-12, 85] }),
  tnBateria: Object.freeze({ t: [0, 5.04], lufy: [[0, 0]], przes: null, wylot: 16.08, pion: [-12, 85] }),
  tnDzialko: Object.freeze({ t: [-0.6, 7], lufy: [[0, 0]], przes: null, wylot: 14.1, pion: [-10, 85] }),
  // W jednostkach węzła GLB Iron Skulla. Skala 0,8 Kła jest już w wierzchołkach.
  pirateFang: Object.freeze({ t: [19.2, 8.4], lufy: [[-5.28, 0], [5.28, 0]], przes: null, wylot: 32.48, pion: [-8, 65] }),
  pirateRipper: Object.freeze({ t: [72, 24], lufy: [[-25, 0], [0, 0], [25, 0]], przes: null, wylot: 90.2, pion: [-5, 46] }),
  tempest1: Object.freeze({ t: [9, 5], lufy: [[0, 0]], przes: null, wylot: 25, pion: [-8, 70] }),
  tempest2: Object.freeze({ t: [9, 5], lufy: [[-5, 0], [5, 0]], przes: null, wylot: 25, pion: [-8, 70] }),
  yamato2: Object.freeze({ t: [16, 10.2], lufy: [[-6.75, -0.8], [6.75, -0.8]], przes: [-2, -2], wylot: 42, pion: [-5, 50] }),
  yamato: Object.freeze({ t: [16, 10.2], lufy: [[-6.75, -0.8], [0, 0], [6.75, -0.8]], przes: [-2, 0, -2], wylot: 42, pion: [-5, 50] }),
  heliosPd: Object.freeze({ t: [5, 4], lufy: [[0, 0]], przes: null, wylot: 13, pion: [-10, 85] }),
  // CIWS (obrona punktowa): blok luf obrotowych (wirnik `spin` modelu) na jednej osi lufy
  ciws1: Object.freeze({ t: [4.5, 4], lufy: [[0, 0]], przes: null, wylot: 17.5, pion: [-10, 85] }),
  ciws2: Object.freeze({ t: [4.5, 4], lufy: [[0, 0]], przes: null, wylot: 17.5, pion: [-10, 85] }),
  cruise: Object.freeze({ t: [0.5, 8.2], lufy: [[-5, 0], [0, 0], [5, 0]], przes: null, wylot: 15.5, pion: [0, 60], wyrzutnia: true }),
  // Bronie z magazynu doku (`dok/uzbrojenie.js`): na żadnym okręcie nie stoją fabrycznie
  vulcan: Object.freeze({ t: [12, 6], lufy: [[0, 0]], przes: null, wylot: 33, pion: [-8, 70] }),
  helios: Object.freeze({ t: [17, 5.6000000000000005], lufy: [[-6, 0], [6, 0]], przes: null, wylot: 30, pion: [-8, 70] }),
  heavy: Object.freeze({ t: [12, 6], lufy: [[0, 0]], przes: null, wylot: 30, pion: [-8, 65] }),
  lance: Object.freeze({ t: [9, 5], lufy: [[0, 0]], przes: null, wylot: 39, pion: [-6, 55] }),
  goliath: Object.freeze({ t: [20, 7.6000000000000005], lufy: [[-7, 0], [7, 0]], przes: null, wylot: 38, pion: [-5, 60] }),
  plasmaGatling: Object.freeze({ t: [18, 7.2], lufy: [[0, 0]], przes: null, wylot: 24, pion: [-8, 65] }),
  valkyrie: Object.freeze({ t: [15, 6.4], lufy: [[-5, 0], [5, 0]], przes: null, wylot: 19, pion: [-8, 65] })
};
/** Miejsca w pamięci odrzutu na jedną wieżę: tyle luf ma największa z nich. */
export const LUF_NA_WIEZE = 4;
export const RODZINY_WIEZ = Object.freeze(Object.fromEntries(Object.entries(RODZINY).map(([k, r]) =>
  [k, Object.freeze({ ...r, katMin: r.pion[0] * DEG, katMax: r.pion[1] * DEG })])));

/**
 * Promień wieńca obrotnicy wież Marsa w jednostkach generatora (`wiezeMarsa.js`: `wieniec(R, r, …)`). Okręty Marsa
 * z `wiezeZPodstawy` (pancernik, M-07, M-14) dobierają skalę wieży tak, żeby wieniec wypełnił podstawę z Blendera.
 */
export const WIENIEC_MARSA = Object.freeze({ marsValkyrie4: 92, marsValkyrie: 39, marsPhobos: 32, marsHydra: 19, marsFlak: 15, marsPd: 13 });
/** To samo dla wież Terra Novy: na „Aquili” stoją w swoim rozmiarze, na mniejszym okręcie z `wiezeZPodstawy` (jacht) maleją do podstawy. */
export const WIENIEC_TN = Object.freeze({ tnGlowna: 36.18, tnBateria: 16.08, tnDzialko: 6.4 });

/** Broń → rodzina modelu 3D (podzbiór `WEAPON3D_FAMILY` obrazu — te bronie, które stoją na gniazdach okrętów). */
export const RODZINA_BRONI = Object.freeze({
  mars_phobos: 'marsPhobos', mars_valkyrie: 'marsValkyrie', mars_valkyrie4: 'marsValkyrie4', mars_hydra: 'marsHydra', mars_flak: 'marsFlak', mars_pd: 'marsPd',
  pirate_fang: 'pirateFang', pirate_ripper: 'pirateRipper',
  railgun_mk1: 'tempest1', railgun_mk2: 'tempest2', tempest_ion_s: 'tempest1', tempest_ion_l: 'tempest1',
  tn_orbis_g: 'tnGlowna', tn_orbis: 'tnGlowna', tn_orbis_l: 'tnGlowna', tn_orbis_m: 'tnBateria',
  special_yamato_l: 'yamato2', special_yamato_cannon: 'yamato', laser_pd_mk1: 'heliosPd', ciws_mk1: 'ciws1', ciws_mk2: 'ciws2', missile_rack: 'cruise',
  vulcan_minigun: 'vulcan', helios_laser: 'helios', heavy_autocannon: 'heavy', lance_rail_m: 'lance',
  special_goliath_autocannon: 'goliath', special_plasma_gatling: 'plasmaGatling', special_valkyrie_railgun: 'valkyrie'
});

/** Skala modelu wieży (świat / lokalne) jak `weapon3DScale(def, klasaKadluba)` obrazu (te same tabele). */
const SKALA_ROZMIARU = Object.freeze({ Capital: 1.75, L: 1.02, M: 0.76, S: 0.52 });
const SKALA_KATEGORII = Object.freeze({ beam: 0.94, ciws: 0.88, flak: 0.92, rocket: 0.82, torpedo: 0.9 });
const SKALA_KLASY = Object.freeze({ S: 0.5, M: 0.7, L: 0.88, Capital: 1 });
export function skalaWiezy(id, klasaKadluba = 'Capital') {
  if (id?.startsWith('mars_')) return 1550 / 2449.6;
  const w = MASTER_WEAPONS[id] || {};
  return (SKALA_ROZMIARU[w.size] || SKALA_ROZMIARU.M) * (SKALA_KATEGORII[String(w.category || '').toLowerCase()] || 1) * (SKALA_KLASY[klasaKadluba] ?? 1);
}

const _cache = new Map();

/** Parametry broni rdzenia z karty gry (zamrożone, raz na id); null — nieznana broń. */
export function bronOkretu(id) {
  if (_cache.has(id)) return _cache.get(id);
  const w = MASTER_WEAPONS[id];
  if (!w) { _cache.set(id, null); return null; }
  const rakieta = w.category === 'rocket' || w.category === 'torpedo';
  const bomba = w.category === 'bomb';      // bomba lotnicza maszyn: pocisk z wybuchem (krater jak rakieta maszyny)
  const wiazka = !rakieta && !Number.isFinite(Number(w.baseSpeed));
  // działka MASZYN (`mountType: 'fighter'`, kategoria ciws) w okręty — 20% obrażeń karty (decyzja użytkownika 2026-12-03
  // „zostaw 20%”; maszyna w maszynę — pełne obrażenia, `walka._trafMaszyne`)
  const obr = (Number(w.baseDamage) || 10) * (w.mountType === 'fighter' && w.category === 'ciws' ? 0.2 : 1);
  const rodzina = RODZINA_BRONI[id] || null;
  const R = rodzina ? RODZINY_WIEZ[rodzina] : null;
  const obrot = (Number(w.traverse) || OBROT_ROZMIARU[w.size] || 80) * DEG;
  // zasoby (`zasoby.js`): broń energetyczna i osiowa płaci energią, zwykła rakieta salwą z wyrzutni
  const naEnergie = isEnergy(id) || w.mountType === 'builtin';
  const b = Object.freeze({
    id, nazwa: w.name || id, rozmiar: w.size || 'M', kategoria: w.category || '',
    pd: w.mountType === 'aux',      // obrona punktowa — własny stały mnożnik zasięgu (`MNOZNIK_PD`), nie „Zasięg dział”
    rodzaj: rakieta ? RODZAJ.RAKIETA : wiazka ? RODZAJ.WIAZKA : RODZAJ.POCISK,
    rodzina,
    // prawo trafienia (`strzal`, `belkiStrzalu`)
    obrazenia: obr * (w.flakHullFactor ?? 1), obrazeniaTarczy: obr * (w.flakHullFactor ?? 1) * (w.shieldDamageMul ?? 1),
    // wiązka wypala punkt, nie popycha konstrukcji
    promien: rakieta ? 40 : wiazka ? Math.min(9, PCHNIECIE_ROZMIARU[w.size] || 9) : obr >= 150 ? 26 : (PCHNIECIE_ROZMIARU[w.size] || 9),
    promienPrzebicia: w.structuralPenetration?.radius, glebokoscPrzebicia: w.structuralPenetration?.depth,
    wybuch: rakieta ? (Number(w.explosionRadius) || 72) * 0.76 : bomba ? 34 : 0,
    falaWewnatrz: w.energyMissile || id === 'missile_rack' || id === 'mars_hydra' || id === 'mars_hydra_sub' || id === 'mars_kerber' ? FALA_WEWNATRZ : null,
    // lot
    predkosc: wiazka ? 0 : (Number(w.baseSpeed) || 3000),
    zasieg: Number(w.baseRange) || 2000,
    przeladowanie: Math.max(0.05, Number(w.cooldown) || 1),
    rozrzut: Number(w.spread) || 0,
    lufy: Math.max(1, Math.min(R ? R.lufy.length : 1, (w.barrelsPerShot | 0) || (R ? R.lufy.length : 1))),
    odstepLuf: Number(w.barrelDelay) || 0,
    naprzemienne: !!w.alternateBarrels, ladowanie: w.chargeTime || 0,
    katWyrzutu: id === 'mars_hydra' ? w.launchElevation * DEG : 0,
    // rakiety: salwa z wyrzutni; wiązka z `burstCount` > 1 stoi na celu tyle impulsów
    salwa: Math.max(1, (w.burstCount | 0) || 1), odstepSalwy: Number(w.burstDelay) || 0.1,
    // wieża
    obrot, obrotPion: obrot * 0.8,
    energia: naEnergie ? Number(w.energyCost) || 0 : 0, amunicja: rakieta && !naEnergie && w.ammo > 0 ? ZAPAS_SALW * (w.ammo | 0) : -1
  });
  _cache.set(id, b);
  return b;
}

/** Salwy na wyrzutnię w nowej grze: tyle razy `ammo` karty. Sama karta starcza na minutę ciągłego ognia, a bitwa trwa kilka minut. */
export const ZAPAS_SALW = 3;

/** Grupy broni (klawisze 1 / 2 / 3 jak w starej grze; 4 — obrona punktowa, bez klawisza w kroku 3). */
export const GRUPY = Object.freeze({ DZIALA: 1, BATERIA: 2, RAKIETY: 3, OBRONA: 4 });
export const NAZWY_GRUP = Object.freeze({ 1: 'działa', 2: 'bateria główna', 3: 'rakiety', 4: 'obrona punktowa' });

/** Grupa broni wg karty (bez wpisu w gnieździe). */
export function grupaBroni(id) {
  const w = MASTER_WEAPONS[id] || {};
  if (w.category === 'rocket' || w.category === 'torpedo') return GRUPY.RAKIETY;
  if (w.mountType === 'aux') return GRUPY.OBRONA;
  if (w.mountType === 'special') return GRUPY.BATERIA;
  return GRUPY.DZIALA;
}

// ------------------------------------------------------------------------------------------------- zasięgi pod 3D
//
// ZASIĘGI NOWEJ GRY (zadanie użytkownika 2026-12-14: „trzeba też zwiększyć zasięgi broni pod 3D — obecnie strzelam do
// połowy odległości”). Karta `MASTER_WEAPONS` zostaje (liczby z gry 2D, decyzja 2026-10-07 — dema jej używają); nowa gra
// mnoży zasięg w RDZENIU nastawami walki (`Walka.nastawy`, rozkaz `nastawyWalki`, przełączniki w grze modułu walki):
// `zasiegDzial` — działa, bateria i wiązki; `zasiegRakiet` — rakiety i torpedy (czas lotu z zasięgu); `predkosc` —
// 'zZasiegiem' (prędkość × k: czas lotu do końca zasięgu jak w karcie) albo 'stala' (prędkość z karty: czas lotu × k).
// JEDNO ŹRÓDŁO zasięgu po mnożniku: `lotBroni(B, nastawy)`; w kroku i poza nim przez scenę — `sc.walka.lot(B)` (pamięć po id,
// nastawy sceny): życie pocisku, linia wiązki, rakiety, grupy broni strony (lustro: `fiz.walka.lot`), AI (krok 5: dystans
// ognia NPC i wybór celu — `sc.walka.lot(bronOkretu(id)).zasieg` / `.predkosc`, nie `B.zasieg` karty; reguła `walka-3d`).
// Rdzeń domyślnie ×1 (`NASTAWY_WALKI` — liczby karty); nastawy nowej gry (`NASTAWY_GRY`) to domyślne PRZEŁĄCZNIKÓW strony,
// idą rozkazem `nastawyWalki` przy starcie i po resecie.

/** Tryby prędkości pocisków przy większym zasięgu. */
export const PREDKOSC_POCISKOW = Object.freeze({ Z_ZASIEGIEM: 'zZasiegiem', STALA: 'stala' });
/** Opcje przełączników w grze (mnożniki). */
export const OPCJE_ZASIEGU = Object.freeze({ dziala: Object.freeze([1, 2, 3, 4]), rakiety: Object.freeze([1, 1.5, 2, 3]) });
/** Nastawy domyślne RDZENIA: ×1 — liczby karty (sceny bez rozkazu: testy, narzędzia, AI, dema). */
export const NASTAWY_WALKI = Object.freeze({ zasiegDzial: 1, zasiegRakiet: 1, predkosc: PREDKOSC_POCISKOW.Z_ZASIEGIEM, zasoby: false });
/** Domyślne PRZEŁĄCZNIKÓW nowej gry (decyzja użytkownika 2026-12-14 po locie: „X4 rakiety x3” — ×4 działa, ×3 rakiety,
 * prędkość rośnie z zasięgiem). Karty `MASTER_WEAPONS` nie zmieniamy — balans broni osobno. */
export const NASTAWY_GRY = Object.freeze({ zasiegDzial: 4, zasiegRakiet: 3, predkosc: PREDKOSC_POCISKOW.Z_ZASIEGIEM, zasoby: true });
/**
 * Zasięg OBRONY PUNKTOWEJ (CIWS, laser PD, flak): własny STAŁY mnożnik, nie przełącznik „Zasięg dział” (rozstrzygnięcie sesji
 * prowadzącej 2026-12-15: ×4 dawał oknu ostrzału rakiety ~3,3 s i z salwy nie dochodziło nic; bez nowego przełącznika —
 * liczba czeka na ocenę balansu użytkownika razem z liczbą luf). CIWS Mk I: 1500 → 3000 j., prędkość × 2 (tryb `zZasiegiem`).
 */
export const MNOZNIK_PD = 2;
/** Mnożnik zasięgu rakiet karty w locie rdzenia (demo miasta: zasięg karty × 1,6 — łuk i wachlarz salwy). */
export const ZAPAS_RAKIET = 1.6;
/** Czas życia pocisku = zasięg / prędkość × zapas. */
export const ZAPAS_ZYCIA = 1.1;

/** Nastawy z wejścia (rozkaz, zapis) → poprawne (wartości spoza opcji — domyślne). */
export function nastawyWalki(n = {}, baza = NASTAWY_WALKI) {
  const kd = Number(n?.zasiegDzial), kr = Number(n?.zasiegRakiet);
  return Object.freeze({
    zasiegDzial: kd > 0 && kd <= 8 ? kd : baza.zasiegDzial,
    zasiegRakiet: kr > 0 && kr <= 8 ? kr : baza.zasiegRakiet,
    predkosc: n?.predkosc === PREDKOSC_POCISKOW.STALA || n?.predkosc === PREDKOSC_POCISKOW.Z_ZASIEGIEM ? n.predkosc : baza.predkosc,
    zasoby: typeof n?.zasoby === 'boolean' ? n.zasoby : !!baza.zasoby      // energia z reaktora i amunicja (`zasoby.js`)
  });
}

const _lot = new Map();   // id broni → Map(klucz liczbowy k × tryb → lot) — bez napisów klucza w wywołaniu
/**
 * Lot broni po nastawach: { zasieg [j.], predkosc [j./s] (0 — wiązka), zycie [s] pocisku, k — mnożnik zasięgu,
 * czasLotu [s] — do końca zasięgu }. Rakiety: zasieg = karta × k (lot rdzenia sięga ZAPAS_RAKIET × dalej), prędkość z karty,
 * życie z zasięgu (`czasRakiety`). Zamrożony obiekt z pamięci (broń → k, tryb) — bez alokacji przy powtórnym wywołaniu.
 */
export function lotBroni(B, n = NASTAWY_WALKI) {
  if (!B) return null;
  const rak = B.rodzaj === RODZAJ.RAKIETA;
  const k = rak ? n.zasiegRakiet : B.pd ? MNOZNIK_PD : n.zasiegDzial;
  const stala = !rak && n.predkosc === PREDKOSC_POCISKOW.STALA;
  let m = _lot.get(B.id);
  if (!m) { m = new Map(); _lot.set(B.id, m); }
  const klucz = Math.round(k * 1000) * 2 + (stala ? 1 : 0);
  let l = m.get(klucz);
  if (l) return l;
  const zasieg = B.zasieg * k;
  let predkosc = B.predkosc, zycie;
  if (rak) zycie = czasRakiety(zasieg * ZAPAS_RAKIET, B.predkosc);
  else if (B.rodzaj === RODZAJ.WIAZKA) { predkosc = 0; zycie = 0; }
  else { if (!stala) predkosc = B.predkosc * k; zycie = zasieg / predkosc * ZAPAS_ZYCIA; }
  l = Object.freeze({ zasieg, predkosc, zycie, k, czasLotu: predkosc > 0 ? zasieg / predkosc : 0 });
  m.set(klucz, l);
  return l;
}

/** Czas lotu rakiety [s] do zasięgu lotu `zasiegLotu` przy prędkości przelotowej v: zapłon, wachlarz, rozbieg + droga. */
export function czasRakiety(zasiegLotu, v) {
  return zasiegLotu / Math.max(1, v) + 1.3;
}
