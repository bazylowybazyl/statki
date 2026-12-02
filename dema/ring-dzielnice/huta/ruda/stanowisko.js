// HUTA — fizyczna ruda: STANOWISKO RUDY (czysta symulacja: bez three i DOM; ziarno losowości → ten sam przebieg bit w bit).
//
// Każde ziarno ma masę 1/128 t i dokładnie jeden stan:
//   ładownia (krata statku) → ssanie (ciało w ładowni: oderwane dzwonem albo osypane) → rura (ruch 1D po łamanej) →
//   lot (ciało w zasieku: struga z wylotu, odbicia, toczenie, osypania) → zasiek (krata kopca) → taśma (ruch 1D) →
//   do pieca (galeria) → wydane (`take`).
// Liczniki stanów to liczby ziaren w pojemnikach (jedno źródło prawdy); każde przejście zdejmuje ziarno z jednego
// pojemnika i wkłada do drugiego, a miejsce w pojemniku docelowym jest sprawdzane PRZED zdjęciem — ziarno nie ginie
// i nie powstaje poza `loadShip()` (i zapasem startowym). `balance()` = weszło − (jest + wydane) = 0 po każdym kroku.
//
// Dwa tryby tej samej symulacji i tej samej księgi: pełny (ciała: lot, odbicia, toczenie, osypania jako ciała) i
// SZYBKI (bez ciał: ziarno z wylotu osiada w miejscu upadku, niestateczne wierzchy przeskakują do sąsiada regułą) —
// do rozbiegu, długich testów i stanowisk poza kadrem.
//
// Sterownik cyklu jest w środku: statek podchodzi z pełną ładownią, suwnica z dzwonem wybiera pola wężykiem, statek
// odpływa, następny podchodzi, gdy w zasieku jest miejsce; piec woła o wsad (zasuwy pod kopcem → krater → taśma →
// galeria). Strona dema woła tylko `step(dt)`.
//
// SSAWA: osiem zagłębień — dzwon staje nad środkiem pola ładowni, opuszcza się w ładunek (14 ziaren) i kopie LEJ:
// odrywa wierzchnie ziarna w promieniu `pickR`, a prąd ciągnie je PO POWIERZCHNI pod krawędź dzwonu (`ciala.js`);
// zbocza leja osypują się ciałami do środka. Potem DOMIATA pole: ściąga po dnie kopczyki z jego naroży (zasięg `restR`),
// i jedzie nad następne; po ostatnim polu zbiera pojedyncze ziarna. Z gardzieli ziarno wpada do rury i CYKLONU ze
// śluzą: z wylotu wychodzi równa struga `spoutRate`, nadmiar z lawin czeka w cyklonie.
//
// MARTWY ZAPAS: zasuwy leżą na jednej linii pod osią kopca, a dno ma spadek 8° — ruda nie zsuwa się po nim. To, co leży
// pod stożkiem kąta usypu wyprowadzonym z zasuw, nie wypłynie (ok. 60 % kopca: jak w prawdziwej pryzmie z odbiorem
// spod spodu). `reachable()` liczy zapas DOSTĘPNY (nad tym stożkiem); piec woła o wsad tylko wtedy, gdy go starcza.
import { GRAIN, grainHalfMax, oreOf, tonsToGrains, traitFromHash } from './rudy.js';
import { PIPE_POINTS, createStationGeometry } from './geometria.js';
import { REC_WORDS, createGrid, hash2 } from './krata.js';
import { FLAG, SUCK, bodyParams, createBodies } from './ciala.js';
import { evalRamp, planRamp } from '../kompleks/ruchMasy.js';

export const TUNE = Object.freeze({
  shipLoad: 360,            // t na statek (46 080 ziaren)
  bunkerCap: 900,           // t — statek podchodzi, gdy zasiek + rura + lot ≤ bunkerCap − shipLoad
  hardCap: 940,             // t — sufit przy przylocie wymuszonym głodem pieca: martwy zapas przekracza bunkerCap − shipLoad
                            // (stroma ruda po długim postoju pieca), piec dobrał resztę dostępnego zapasu. Statek zasypuje
                            // wtedy pusty krater; kopiec 940 t zostaje pod y = 116 (test „sufit zasieku”)
  shipArrive: 12, shipLeave: 11, shipGap: 2,
  spoutRate: 850,           // wydatek śluzy cyklonu = strugi z wylotu [ziaren/s] (6,64 t/s) — to on wyznacza czas rozładunku
  vacRate: 1250,            // największy wydatek ODRYWANIA pod dzwonem [ziaren/s]; maleje, gdy w cyklonie przybywa ziaren
  bufferMax: 1500,          // tyle ziaren czekających w cyklonie zatrzymuje odrywanie (lawiny i tak wpadają do gardzieli)
  gantrySpeed: 200, trolleySpeed: 260, bellDown: 150, bellUp: 220, bellClear: 10,
  creepR: 30,               // resztki: dzwon staje, gdy w tym promieniu od osi leży co najmniej creepN ziaren
  creepN: 28,
  pickR: 62,                // promień odrywania: dzwon (r = 30) ciągnie też spod krawędzi — lej rośnie od środka,
                            // sąsiednie leje (pola 126 × 117 j.) zachodzą na siebie
  plungeHold: 0.35,         // s — tyle dzwon stoi jeszcze w wykopanym leju (zbocza się dosypują), zanim ruszy nad następne pole
  fieldLeft: 24,            // domiatanie pola kończy się, gdy w jego kolumnach zostało mniej ziaren
  restR: 95,                // promień odrywania przy domiataniu pola i zbieraniu resztek: ziarna jadą PO DNIE do dzwonu (bez lotu)
  restWait: 0.9,            // s — tyle dzwon czeka przy resztkach na ziarna w drodze, zanim ruszy do następnych
  suckSpeed: 400,           // prędkość prądu ssania przy gardzieli [j./s]
  suckSwirl: 0.75,          // udział wiru w prądzie (ziarna wchodzą pod dzwon spiralą)
  suckGain: 14,             // jak szybko ziarno przejmuje prędkość prądu [1/s]
  suckReach: 50, captureR: 12,
  liftSmooth: 0.3,          // s — wygładzanie tempa odrywania (dzwon nie przechodzi skokiem od pełnego ssania do zera)
  pipeSpeed: 1400,          // prędkość ziarna w rurze [j./s]
  pipeCap: 8192,             // rura + cyklon (zapas przed śluzą)
  takeRate: 1152,           // odbiór zasuwami [ziaren/s] (9 t/s)
  charge: 90,               // t — porcja wsadu pieca
  furnacePeriod: 21,        // s — piec woła o wsad (90 t co 21 s ≈ dopływ statków jeden za drugim)
  furnaceFirst: 14,
  minStock: 90,             // t zapasu DOSTĘPNEGO (nad martwym — `reachable()`), poniżej którego piec nie woła o wsad
                            // (wartość ponad bunkerCap wyłącza piec całkiem — także wsady niepełne)
  deadAngle: 0,             // stożek martwego zapasu: kąt względem kąta reguły rudy [°] i podniesienie nad dno przy zasuwach [j.]
  deadRise: 4,              //   (z pomiaru odbioru do sucha: przewidywanie 2–10 % poniżej tego, co naprawdę wypływa)
  beltSpeed: 320,           // j./s
  bodiesHold: 3072,
  bodiesBunker: 8192,
  jetReserve: 768,          // miejsca puli zasieku zostawione strudze (osypania i wybicia ich nie zajmują)
  toppleBudget: 40,         // osypań na podkrok w zasieku (maleje, gdy pula się zapełnia)
  toppleHold: 10,           // osypań na podkrok w ładowni (zbocza leja sypią się strużkami przez ~2 s, nie jednym zwałem)
  toppleChecks: 3000,       // sprawdzeń stateczności na podkrok
  substep: 1 / 120,
  fastSubstep: 1 / 60,
  maxStep: 0.25             // dłuższy krok jest przycinany (karta w tle)
});

/** Rodzaje zdarzeń pyłu (pole 4 rekordu zdarzenia). */
export const EVENT = Object.freeze({ IMPACT: 0, SPOUT: 1, BELL: 2, GATE: 3, FURNACE: 4, HOLD: 5 });
/** Rekord ruchomego ziarna dla obrazu: 12 liczb f32 (opis w `ciala.js` `write`); rodzaj: 0 lot, 1 styk, 2 ssanie, 3 rura, 4 taśma. */
export const MOVING_STRIDE = 12;
export const EVENT_STRIDE = 5;
export const SHIP_STATES = Object.freeze(['away', 'approach', 'dock', 'depart']);
/**
 * Układ tablicy `state` migawki (Float64Array): czas [s], numer podkroku, tryb szybki (0 / 1), stan statku (indeks
 * SHIP_STATES), przesunięcie statku po z [j.] (krata ładowni i statek rysują się z nim), liczba statków, czas ostatniego
 * rozładunku [s], z suwnicy, x wózka, wysokość krawędzi dzwonu, ssanie włączone, domiatanie, numer pola ładowni,
 * wydatek odrywania [ziaren/s], wychylenie klapy wylotu [rad], wydatek wylotu [ziaren/s], droga taśmy [j.], taśma
 * jedzie, zamówione ziarna wsadu, zegar pieca [s], liczba wsadów, otwarcie pięciu zasuw 0…1, oś strugi (x, y, z).
 */
export const STATE = Object.freeze({
  time: 0, tick: 1, fast: 2, ship: 3, shipOff: 4, trips: 5, unloadTime: 6, gantryZ: 7, trolleyX: 8, bellY: 9, vacOn: 10, sweep: 11,
  field: 12, vacFlow: 13, spoutYaw: 14, spoutFlow: 15, beltTravel: 16, beltRun: 17, want: 18, furnaceTimer: 19, calls: 20,
  gate0: 21, jetX: 26, jetY: 27, jetZ: 28, size: 29
});
/**
 * Układ tablicy `counters` migawki (liczby ziaren): weszło, ładownia, ssanie, rura, lot, zasiek, taśma, do pieca, wydane,
 * wessane narastająco, zasiek DOSTĘPNY (część zasieku nad martwym zapasem — nie wchodzi do bilansu drugi raz).
 */
export const COUNTER = Object.freeze({ loaded: 0, hold: 1, suction: 2, pipe: 3, air: 4, bunker: 5, belt: 6, furnace: 7, taken: 8, delivered: 9, live: 10, size: 11 });

const AWAY = 0;
const APPROACH = 1;
const DOCK = 2;
const DEPART = 3;
const TAU = 6.283185307179586;
const PREWARM_SLACK = 3;      // o tyle stopni łagodniejsza reguła w rozbiegu trybem szybkim
// rejestry zmiennoprzecinkowe stanowiska (indeksy tablicy `reg`)
const TIME = 0;          // czas symulacji [s]
const ACC = 1;           // reszta czasu do następnego podkroku
const PTRAVEL = 2;       // droga „taśmy czasu” rury (ziarno wychodzi, gdy droga osiągnie jego znacznik)
const PTRAVEL0 = 3;      // ta droga na początku kroku (pozycja poprzednia dla obrazu)
const PLAST = 4;         // znacznik ostatnio wessanego ziarna
const PIPELEN = 5;       // bieżąca długość rury
const YAW = 6;           // wychylenie klapy wylotu [rad]
const FLOW = 7;          // wydatek wylotu [ziaren/s], wygładzony
const GATEACC = 8;       // żetony odbioru zasuwami
const GATEDRY = 9;       // od ilu sekund zasuwy nie mają czego wypuścić mimo zamówienia
const BTRAVEL = 10;      // droga taśmy
const BTRAVEL0 = 11;     // droga taśmy na początku kroku
const FTIMER = 12;       // do następnego wołania pieca [s]
const JX = 13;           // ziarno u wylotu: pozycja i prędkość (wspólne dla trybu pełnego i szybkiego)
const JY = 14;
const JZ = 15;
const JUX = 16;
const JUY = 17;
const JUZ = 18;
const TAUREG = 19;       // wyprzedzenie ziarna u wylotu [s]
const SMX = 20;          // punkt pomiaru powierzchni pod dzwonem
const SMZ = 21;
const EVX = 22;          // zdarzenie pyłu do zgłoszenia: miejsce i siła
const EVY = 23;
const EVZ = 24;
const EVS = 25;
const VGZ = 26;          // odkurzacz: z suwnicy, x wózka, wysokość krawędzi dzwonu
const VTX = 27;
const VBELL = 28;
const VLIFT = 29;        // żetony odrywania (wydatek ssawy)
const VFLOW = 30;        // wydatek odrywania [ziaren/s], wygładzony
const VMVX = 31;         // prędkość wózka i suwnicy [j./s]
const VMVZ = 32;
const SHT = 33;          // statek: czas w stanie, przesunięcie po z, zegar do przylotu
const SHOFF = 34;
const SHTIMER = 35;
const SHUSTART = 36;     // chwila początku rozładunku (−1 po zakończeniu)
const SHUTIME = 37;      // czas ostatniego rozładunku [s]
const VBUD = 38;         // tempo odrywania [ziaren/s], wygładzone (regulacja poziomem cyklonu)
const VWAIT = 39;        // od ilu sekund dzwon stoi w wykopanym leju (nic już nie sięga) / czeka przy resztkach
const VRX = 40;          // resztki: miejsce, nad które jedzie dzwon (x, z)
const VRZ = 41;
const REG_COUNT = 42;
const INV30 = 1 / 1073741824;

// ======================================================================================================================
// STATEK NA PASIE DOKOWYM (bateria pieców, opcja `shipPath` — domyślnie wyłączona: podejście przesunięciem o `reach`)
//
// Statek z rudą to CIAŁO Z MASĄ (kadłub `geo.ship` 1 800 × 720 j.; masa pusta `massEmpty` + ładunek): jedzie pasem
// dokowym wzdłuż ringu (oś `laneZ`), na wprost swojego pirsu staje, obraca się o 90° w miejscu (wokół środka kadłuba —
// okrąg obrysu r = ½ przekątnej) i dochodzi do nabrzeża DZIOBEM; po rozładunku cofa się na pas, obraca i odjeżdża pasem.
// Każdy ruch to plan ANALITYCZNY z profilem S (`kompleks/ruchMasy.js`, rampa S5: ograniczona prędkość, przyspieszenie
// i zryw; zryw 0 na końcach ramp) — położenie, prędkość i przyspieszenie z jednego wzoru, więc między ruchami nie ma
// skoku położenia, prędkości, kursu ani przyspieszenia. Granice przyspieszeń wynikają z MASY: a = ciąg / m (ograniczone
// `aCap`), α = moment dysz / I (I = m (L² + W²) / 12, ograniczone `alphaCap`) — statek z ładunkiem 360 t rusza i obraca
// się wolniej niż pusty. Statek wjeżdża na pas z prędkością pasa (`vLane`, przychodzi z węzła autostrady poza dzielnicą)
// i hamuje do zera dokładnie na osi obrotu; przy nabrzeżu staje z prędkością 0 (ruch od spoczynku do spoczynku).
// Fizyka ładowni, ssawy i zasieku liczy się w układzie statku PRZY PIRSIE jak dotąd: ładunek w manewrze leży w kracie
// ładowni w spoczynku (jedzie ze statkiem jako ciało sztywne — obraz przenosi kratę pozą statku), a ssawa pracuje tylko
// przy pirsie; statek odjeżdża dopiero pusty. Bilans ziaren nie zależy od manewru.
// PAS jest wspólny dla trzech stanowisk: statek wchodzi na pas (podejście) i z niego wyjeżdża (odjazd) tylko ZA ZGODĄ
// (`laneGrant: 'external'` → `grantLane()`; domyślnie 'auto' — zgoda od razu). Stanowisko zgłasza potrzebę (`wantsLane`)
// i REZERWACJĘ pasa (`lanePlan(kind)`): bloki [t0, t1, x0, x1] — w jakich chwilach (od zgody) i na jakim odcinku x
// (układ stanowiska) obrys statku z luzem leży w pasie. Plan nie zależy od stanu symulacji (tylko od rodzaju ruchu), więc
// sterownik baterii może go policzyć sam (`buildShipManeuver` + `laneReservation`) bez pytania workera.
// ======================================================================================================================

/** Statek rudy jako ciało z masą (bateria; `shipPath.tune` nadpisuje). */
export const SHIP_TUNE = Object.freeze({
  massEmpty: 240,          // t — kadłub pusty (z ładunkiem 360 t: 600 t)
  thrust: 84000,           // t·j./s² — ciąg główny: z ładunkiem 140 j./s², pusty 350 → `aCap`
  reverse: 0.6,            // ciąg wsteczny / główny (cofanie od nabrzeża — statek pusty)
  aCap: 200,               // j./s² — największe przyspieszenie liniowe (konstrukcja kadłuba, załoga)
  jerk: 300,               // j./s³ — zryw (narastanie ciągu)
  torque: 3.0e7,           // t·j.²/s² — moment dysz manewrowych: z ładunkiem α = 0,16 rad/s², pusty 0,4 → `alphaCap`
  alphaCap: 0.25,          // rad/s² (koniec kadłuba r = 969 j.: 242 j./s²)
  angJerk: 0.6,            // rad/s³
  vLane: 600,              // j./s — prędkość na pasie
  vBerth: 350,             // j./s — największa prędkość dojścia do nabrzeża i cofania
  omega: 0.4,              // rad/s — największa prędkość obrotu (koniec kadłuba 388 j./s)
  pause: 0.8,              // s — postój między ruchami (przełączenie dysz)
  clearOut: 200,           // j. — wjazd zaczyna się / odjazd kończy, gdy cały kadłub jest tyle za granicą dzielnicy
  luz: 60,                 // j. — luz obrysu w rezerwacji pasa
  resDt: 0.1,              // s — próbkowanie rezerwacji
  resBlock: 1              // s — blok rezerwacji
});
/** Wiersz odcinka manewru (Float64): rodzaj, początek, czas, poza startu, kierunek ruchu, plan rampy (5 liczb), tryb. */
export const SEG = Object.freeze({ type: 0, t0: 1, T: 2, x: 3, z: 4, h: 5, ux: 6, uz: 7, sgn: 8, P: 9, mode: 14, leg: 15, W: 16 });
/** Rodzaje odcinków manewru. */
export const SEG_TYPE = Object.freeze({ HOLD: 0, LINE: 1, ROT: 2 });
/** Etapy manewru (pole `leg` pozy): pas do obrotu, obrót, dojście do nabrzeża, cofanie, obrót, pas do granicy; 0 postój. */
export const SHIP_LEG = Object.freeze({ none: 0, laneIn: 1, turnIn: 2, berthIn: 3, backOut: 4, turnOut: 5, laneOut: 6, pause: 7 });
export const SHIP_LEG_NAMES = Object.freeze(['postój', 'pas (wjazd)', 'obrót', 'dojście do nabrzeża', 'cofanie', 'obrót', 'pas (odjazd)', 'przerwa']);
/** Rodzaj ruchu na pasie: podejście (wjazd pasem, obrót, dojście) i odjazd (cofanie, obrót, pas). */
export const LANE = Object.freeze({ none: 0, in: 1, out: 2 });
export const SHIP_SEGS = 6;
/** Wiersz rezerwacji pasa: [t0, t1, x0, x1] (czas od zgody [s], odcinek x w układzie stanowiska). */
export const RES_W = 4;
/**
 * Poza statku w migawce (Float64, `snap.ship`): położenie środka kadłuba (x, z) i kurs (kierunek dziobu (cos, sin) w
 * płaszczyźnie x–z; przy pirsie −π/2, na pasie 0 albo −π — kurs ciągły, bez zawijania), prędkości, przyspieszenia, stan (SHIP_STATES), etap (SHIP_LEG), czas w etapie,
 * zgłoszenie pasa (LANE), tryb (0 — dawne podejście przesunięciem, 1 — pas dokowy), widoczny (0 — poza dzielnicą).
 */
export const SHIP_POSE = Object.freeze({ x: 0, z: 1, heading: 2, vx: 3, vz: 4, omega: 5, ax: 6, az: 7, alpha: 8, state: 9, leg: 10, legT: 11, lane: 12, mode: 13, visible: 14, size: 16 });

const PI = Math.PI;
const SHIP_INERTIA_K = (L, W) => (L * L + W * W) / 12;
/** Granice ruchu statku o masie `m` [t]: [a naprzód, a wstecz, α] (z ciągu / momentu, z sufitami). */
export function shipLimits(m, geoShip, tune, out = new Float64Array(3)) {
  const a = tune.thrust / m;
  out[0] = a < tune.aCap ? a : tune.aCap;
  const r = tune.reverse * a;
  out[1] = r < tune.aCap ? r : tune.aCap;
  const al = tune.torque / (m * SHIP_INERTIA_K(geoShip.length, geoShip.width));
  out[2] = al < tune.alphaCap ? al : tune.alphaCap;
  return out;
}

/**
 * MANEWR statku jako ciąg odcinków (`seg`: SHIP_SEGS × SEG.W, Float64Array). `kind` — LANE.in (pas → obrót → dojście
 * dziobem do nabrzeża, z ładunkiem `cargoT`) albo LANE.out (cofanie → obrót → pas, pusty). `path` — { laneZ, entryX,
 * exitX, turnX (0) } w układzie stanowiska; `geo` — geometria stanowiska (statek przy pirsie: `geo.ship`, `geo.berthZ`).
 * Zwraca { n, total, legs: [[etap, t0, T], …] }. Alokuje (wołane raz, przy budowie stanowiska albo w sterowniku).
 */
export function buildShipManeuver(kind, geo, path, tune = SHIP_TUNE, cargoT = 0, seg = new Float64Array(SHIP_SEGS * SEG.W)) {
  const L = geo.ship.length;
  const berthZ = geo.berthZ;
  const laneZ = path.laneZ;
  const turnX = path.turnX === undefined ? 0 : path.turnX;
  const lim = shipLimits(tune.massEmpty + cargoT, geo.ship, tune);
  const P = new Float64Array(5);
  const dBerth = laneZ - berthZ;
  if (!(dBerth > 0)) throw new Error('stanowisko: pas dokowy musi leżeć za stoiskiem statku (laneZ > berthZ)');
  seg.fill(0);
  let n = 0;
  let t = 0;
  const legs = [];
  const put = (type, leg, T, x, z, h, ux, uz, sgn, mode) => {
    const o = n * SEG.W;
    seg[o + SEG.type] = type; seg[o + SEG.t0] = t; seg[o + SEG.T] = T;
    seg[o + SEG.x] = x; seg[o + SEG.z] = z; seg[o + SEG.h] = h; seg[o + SEG.ux] = ux; seg[o + SEG.uz] = uz; seg[o + SEG.sgn] = sgn;
    for (let k = 0; k < 5; k++) seg[o + SEG.P + k] = P[k];
    seg[o + SEG.mode] = mode; seg[o + SEG.leg] = leg;
    if (leg !== SHIP_LEG.pause) legs.push([leg, t, T]);
    t += T;
    n++;
  };
  const pause = (x, z, h) => { P.fill(0); put(SEG_TYPE.HOLD, SHIP_LEG.pause, tune.pause, x, z, h, 0, 0, 0, 0); };
  if (kind === LANE.in) {
    const dir = turnX >= path.entryX ? 1 : -1;
    // kurs CIĄGŁY w całym manewrze (bez zawijania): na pasie 0 (ku +x) albo −π (ku −x), przy pirsie −π/2
    const hLane = dir > 0 ? 0 : -PI;
    // pas: wjazd z prędkością pasa, hamowanie rampą S do zera na osi obrotu; start — cały kadłub `clearOut` za granicą
    // (dalej, jeśli droga hamowania jest dłuższa: statek zaczyna hamować przed granicą)
    planRamp(1e12, tune.vLane, lim[0], tune.jerk, P);
    const V = P[0];
    const Ta = P[1];
    const dMin = 0.5 * V * Ta;
    // (bateria, K1) DOLOT: `path.farX` — punkt startu środka kadłuba poza kadrem; statek leci pasem ze stałą prędkością pasa od
    // niego (ten sam odcinek planu: bieg ustalony, potem hamowanie) — wlatuje w kadr, zamiast pojawić się przy granicy
    const dIn = Math.abs(turnX - path.entryX) + L / 2 + tune.clearOut;
    const dFar = path.farX === undefined ? 0 : Math.abs(turnX - path.farX);
    const D = Math.max(dIn, dFar, dMin);
    const Tc = (D - dMin) / V;
    P[2] = Tc; P[3] = 2 * Ta + Tc; P[4] = V * (Ta + Tc);
    put(SEG_TYPE.LINE, SHIP_LEG.laneIn, Ta + Tc, turnX - dir * D, laneZ, hLane, dir, 0, 1, 1);
    pause(turnX, laneZ, hLane);
    const dh = -PI / 2 - hLane;
    planRamp(Math.abs(dh), tune.omega, lim[2], tune.angJerk, P);
    put(SEG_TYPE.ROT, SHIP_LEG.turnIn, P[3], turnX, laneZ, hLane, 0, 0, dh < 0 ? -1 : 1, 0);
    pause(turnX, laneZ, -PI / 2);
    planRamp(dBerth, tune.vBerth, lim[0], tune.jerk, P);
    put(SEG_TYPE.LINE, SHIP_LEG.berthIn, P[3], turnX, laneZ, -PI / 2, 0, -1, 1, 0);
  } else {
    const exitX = path.exitX === undefined ? path.entryX : path.exitX;
    const dir = exitX >= turnX ? 1 : -1;
    const hLane = dir > 0 ? 0 : -PI;
    planRamp(dBerth, tune.vBerth, lim[1], tune.jerk, P);
    put(SEG_TYPE.LINE, SHIP_LEG.backOut, P[3], turnX, berthZ, -PI / 2, 0, 1, 1, 0);
    pause(turnX, laneZ, -PI / 2);
    const dh = hLane + PI / 2;
    planRamp(Math.abs(dh), tune.omega, lim[2], tune.angJerk, P);
    put(SEG_TYPE.ROT, SHIP_LEG.turnOut, P[3], turnX, laneZ, -PI / 2, 0, 0, dh < 0 ? -1 : 1, 0);
    pause(turnX, laneZ, hLane);
    // pas: rozpęd rampą S do prędkości pasa, bieg ustalony, koniec — cały kadłub `clearOut` za granicą
    planRamp(1e12, tune.vLane, lim[0], tune.jerk, P);
    const V = P[0];
    const Ta = P[1];
    // (bateria, K1) ODLOT: z `path.farX` statek leci pasem do punktu poza kadrem (koniec manewru dopiero tam)
    const D = Math.max(Math.abs(exitX - turnX) + L / 2 + tune.clearOut, path.farX === undefined ? 0 : Math.abs(path.farX - turnX));
    let T;
    if (D >= 0.5 * V * Ta) T = Ta + (D - 0.5 * V * Ta) / V;
    else {
      const e = new Float64Array(4);
      let lo = 0;
      let hi = Ta;
      for (let it = 0; it < 60; it++) { const m = 0.5 * (lo + hi); if (evalRamp(P, m, e)[0] < D) lo = m; else hi = m; }
      T = hi;
    }
    put(SEG_TYPE.LINE, SHIP_LEG.laneOut, T, turnX, laneZ, hLane, dir, 0, 1, 2);
  }
  return { n, total: t, legs, limits: Array.from(lim), seg };
}

/**
 * Rampa S5 planu `P` (`kompleks/ruchMasy.js` `planRamp` — te same wzory co `evalRamp`) w chwili `tw[1]` → ev[0…2]
 * (droga, prędkość, przyspieszenie). Czas przez tablicę: liczba ułamkowa w argumencie wywołania alokuje (V8 ją pakuje).
 */
function rampAt(P, tw, ev) {
  const t = tw[1];
  const V = P[0];
  const Ta = P[1];
  const Tc = P[2];
  const T = P[3];
  if (t <= 0 || T <= 0) { ev[0] = 0; ev[1] = 0; ev[2] = 0; return; }
  if (t >= T) { ev[0] = P[4]; ev[1] = 0; ev[2] = 0; return; }
  if (t < Ta) {
    const u = t / Ta;
    const u2 = u * u;
    ev[0] = V * Ta * u2 * u2 * (u * (u - 3) + 2.5); ev[1] = V * u2 * u * (u * (6 * u - 15) + 10); ev[2] = V * 30 * u2 * (u - 1) * (u - 1) / Ta;
    return;
  }
  if (t < Ta + Tc) { ev[0] = 0.5 * V * Ta + V * (t - Ta); ev[1] = V; ev[2] = 0; return; }
  const u = (t - Ta - Tc) / Ta;
  const u2 = u * u;
  ev[0] = 0.5 * V * Ta + V * Tc + V * Ta * (u - u2 * u2 * (u * (u - 3) + 2.5));
  ev[1] = V * (1 - u2 * u * (u * (6 * u - 15) + 10)); ev[2] = -V * 30 * u2 * (u - 1) * (u - 1) / Ta;
}

/**
 * Poza statku w chwili `tw[0]` od początku manewru → `pose` (układ SHIP_POSE: x, z, kurs, prędkości, przyspieszenia,
 * etap, czas w etapie). `P5` — tablice planów odcinków (widoki `seg`), `tw` — Float64Array(2) (czas wejściowy i roboczy),
 * `ev` — Float64Array(4). Bez alokacji. Zwraca true, gdy manewr się skończył (poza końcowa).
 */
export function evalShipManeuverAt(seg, n, P5, tw, ev, pose) {
  const tau = tw[0];
  let k = 0;
  while (k < n - 1 && tau >= seg[(k + 1) * SEG.W + SEG.t0]) k++;
  const o = k * SEG.W;
  const T = seg[o + SEG.T];
  let tl = tau - seg[o + SEG.t0];
  const done = k === n - 1 && tl >= T - 1e-9;          // (suma czasów odcinków — zaokrąglenie)
  if (tl > T) tl = T;
  if (tl < 0) tl = 0;
  const type = seg[o + SEG.type];
  const mode = seg[o + SEG.mode];
  ev[0] = 0; ev[1] = 0; ev[2] = 0;
  if (type !== SEG_TYPE.HOLD) {
    const P = P5[k];
    if (mode === 1) {
      // wjazd z prędkością pasa: druga połowa planu (od końca rozpędu), droga od początku odcinka
      tw[1] = P[1] + tl;
      rampAt(P, tw, ev);
      ev[0] -= 0.5 * P[0] * P[1];
    } else if (mode === 2 && tl >= P[1]) {
      // rozpęd i bieg ustalony bez końca planu (koniec odcinka — wyjazd za granicę)
      ev[0] = 0.5 * P[0] * P[1] + P[0] * (tl - P[1]); ev[1] = P[0]; ev[2] = 0;
    } else {
      tw[1] = tl;
      rampAt(P, tw, ev);
    }
  }
  const s = ev[0];
  const v = ev[1];
  const a = ev[2];
  const ux = seg[o + SEG.ux];
  const uz = seg[o + SEG.uz];
  pose[SHIP_POSE.legT] = tl;
  pose[SHIP_POSE.leg] = seg[o + SEG.leg];
  if (type === SEG_TYPE.ROT) {
    const sg = seg[o + SEG.sgn];
    pose[SHIP_POSE.x] = seg[o + SEG.x]; pose[SHIP_POSE.z] = seg[o + SEG.z];
    pose[SHIP_POSE.heading] = seg[o + SEG.h] + sg * s;
    pose[SHIP_POSE.vx] = 0; pose[SHIP_POSE.vz] = 0; pose[SHIP_POSE.ax] = 0; pose[SHIP_POSE.az] = 0;
    pose[SHIP_POSE.omega] = sg * v; pose[SHIP_POSE.alpha] = sg * a;
  } else {
    pose[SHIP_POSE.x] = seg[o + SEG.x] + ux * s; pose[SHIP_POSE.z] = seg[o + SEG.z] + uz * s;
    pose[SHIP_POSE.heading] = seg[o + SEG.h];
    pose[SHIP_POSE.vx] = ux * v; pose[SHIP_POSE.vz] = uz * v; pose[SHIP_POSE.ax] = ux * a; pose[SHIP_POSE.az] = uz * a;
    pose[SHIP_POSE.omega] = 0; pose[SHIP_POSE.alpha] = 0;
  }
  return done;
}
const _tw = new Float64Array(2);           // (wołania z zewnątrz: czas przez tablicę, użyta tylko w czasie wywołania)
/** Jak `evalShipManeuverAt`, z czasem `tau` w argumencie (narzędzia, testy, sterownik — nie gorąca pętla). */
export function evalShipManeuver(seg, n, P5, tau, ev, pose) {
  _tw[0] = tau;
  return evalShipManeuverAt(seg, n, P5, _tw, ev, pose);
}

/**
 * Odcinek x pasa zajęty przez obrys statku (prostokąt L × W powiększony o `luz`) w pozie (x, z, kurs): część obrysu
 * w pasie z ∈ [zLo, zHi] → out[0…1] (x0, x1); zwraca false, gdy obrys nie sięga pasa. Bez alokacji.
 */
export function footprintInBand(x, z, h, hl, hw, zLo, zHi, out) {
  const c = Math.cos(h);
  const s = Math.sin(h);
  let x0 = Infinity;
  let x1 = -Infinity;
  for (let k = 0; k < 4; k++) {
    // narożniki w kolejności obwodu: (+,+), (−,+), (−,−), (+,−); krawędź k → k + 1
    const ua = k === 0 || k === 3 ? hl : -hl;
    const va = k < 2 ? hw : -hw;
    const kb = (k + 1) & 3;
    const ub = kb === 0 || kb === 3 ? hl : -hl;
    const vb = kb < 2 ? hw : -hw;
    const ax = x + c * ua - s * va;
    const az = z + s * ua + c * va;
    const bx = x + c * ub - s * vb;
    const bz = z + s * ub + c * vb;
    if (az >= zLo && az <= zHi) { if (ax < x0) x0 = ax; if (ax > x1) x1 = ax; }
    // przecięcia krawędzi z brzegami pasa
    for (let q = 0; q < 2; q++) {
      const zq = q === 0 ? zLo : zHi;
      if ((az - zq) * (bz - zq) < 0) {
        const xq = ax + (bx - ax) * (zq - az) / (bz - az);
        if (xq < x0) x0 = xq;
        if (xq > x1) x1 = xq;
      }
    }
  }
  if (!(x1 >= x0)) return false;
  out[0] = x0; out[1] = x1;
  return true;
}

/**
 * REZERWACJA PASA dla manewru (`buildShipManeuver`): bloki `tune.resBlock` s, w każdym odcinek x (układ stanowiska), na
 * którym obrys statku z luzem `tune.luz` leży w pasie z ∈ laneZ ± (laneHalf + luz); próbki co `resDt` s, odcinek
 * poszerzony o drogę końca kadłuba między próbkami. → Float64Array wierszy [t0, t1, x0, x1] (czas od początku
 * manewru). Bloki, w których statek nie sięga pasa, pomija. Alokuje (raz na rodzaj manewru).
 */
export function laneReservation(man, geo, path, tune = SHIP_TUNE) {
  const P5 = [];
  for (let k = 0; k < man.n; k++) P5.push(man.seg.subarray(k * SEG.W + SEG.P, k * SEG.W + SEG.P + 5));
  const ev = new Float64Array(4);
  const pose = new Float64Array(SHIP_POSE.size);
  const fp = new Float64Array(2);
  const hl = geo.ship.length / 2 + tune.luz;
  const hw = geo.ship.width / 2 + tune.luz;
  const rr = Math.sqrt(hl * hl + hw * hw);
  const half = path.laneHalf === undefined ? geo.ship.width / 2 : path.laneHalf;
  const zLo = path.laneZ - half - tune.luz;
  const zHi = path.laneZ + half + tune.luz;
  const rows = [];
  const nb = Math.ceil(man.total / tune.resBlock - 1e-9);
  const sub = Math.max(1, Math.round(tune.resBlock / tune.resDt));
  for (let b = 0; b < nb; b++) {
    let x0 = Infinity;
    let x1 = -Infinity;
    for (let q = 0; q <= sub; q++) {
      let tau = (b + q / sub) * tune.resBlock;
      if (tau > man.total) tau = man.total;
      evalShipManeuver(man.seg, man.n, P5, tau, ev, pose);
      if (!footprintInBand(pose[SHIP_POSE.x], pose[SHIP_POSE.z], pose[SHIP_POSE.heading], hl, hw, zLo, zHi, fp)) continue;
      const sp = Math.sqrt(pose[SHIP_POSE.vx] * pose[SHIP_POSE.vx] + pose[SHIP_POSE.vz] * pose[SHIP_POSE.vz]) + Math.abs(pose[SHIP_POSE.omega]) * rr;
      const pad = sp * tune.resDt * 0.5;
      if (fp[0] - pad < x0) x0 = fp[0] - pad;
      if (fp[1] + pad > x1) x1 = fp[1] + pad;
    }
    if (x1 >= x0) rows.push(b * tune.resBlock, Math.min(man.total, (b + 1) * tune.resBlock), x0, x1);
  }
  return Float64Array.from(rows);
}

/**
 * @param {object} opts
 *   ore — indeks 0…4, id albo obiekt rudy (rudy.js); seed — ziarno losowości
 *   fast — tryb szybki od startu; auto — sterownik statków i pieca (false: tylko `loadShip` / `order` z zewnątrz)
 *   prewarm — rozbieg: zapas startowy w zasieku (trybem szybkim) z kraterem po jednym wsadzie
 *   initialStock — zapas startowy [t] (domyślnie z tabeli rudy)
 *   start — 'dock' (statek pełny stoi przy pirsie; domyślnie) albo 'away'
 *   geometry, tune, body — nadpisania geometrii, `TUNE` i parametrów ciał
 *   (KOMPLEKS huty, `huta/kompleks/`; domyślnie wyłączone — stanowisko jak w demie rudy):
 *   autoShips, autoFurnace — osobno sterownik statków i wołanie pieca (domyślnie oba = `auto`);
 *   outlet — koniec taśmy to WYLOT do następnego elementu: ziarna, które dojechały, czekają z cechami w kolejce
 *            (`drainOutlet`), zamiast zniknąć w galerii (`take`); `setHold(true)` — ZATOR: taśma staje, zasuwy nie
 *            wypuszczają (zegar „zasuwy suche” stoi)
 *   beltCells — (runda 2 kompleksu) pierścień komórek taśmy (potęga 2, domyślnie 512): rozmiar bufora, nie fizyka —
 *            dłuższa taśma (pod górę do pieca) potrzebuje więcej komórek
 *   beltTrueHeight — (runda 2 kompleksu) ziarna na taśmie rysują się 1:1 nad płaszczyzną gry (znacznik strefy 1:1 w
 *            rodzaju rekordu, jak ładownia): taśma kompleksu wznosi się nad płaszczyznę do pieca rysowanego 1:1;
 *            pod płaszczyzną bez różnicy
 *   (BATERIA pieców; domyślnie wyłączone):
 *   shipPath — PAS DOKOWY zamiast podejścia przesunięciem: { laneZ, laneHalf, entryX, exitX, turnX, tune } w układzie
 *            stanowiska (`entryX` / `exitX` — granica dzielnicy po stronie wjazdu / odjazdu; `tune` nadpisuje SHIP_TUNE);
 *            statek jedzie pasem, obraca się o 90° nad osią pirsu i dochodzi dziobem do nabrzeża (opis nad SHIP_TUNE);
 *            (K1) `farX` — DOLOT i ODLOT: środek kadłuba startuje / kończy manewr w tym punkcie pasa (poza kadrem), lot
 *            ze stałą prędkością pasa; statek jest widoczny na całej drodze (bez `farX` — od granicy dzielnicy jak dotąd)
 *   laneGrant — 'auto' (domyślnie: wjazd i odjazd od razu) albo 'external' (czeka na `grantLane()` sterownika baterii)
 */
export function createOreStation(opts = {}) {
  const ore = oreOf(opts.ore);
  const T = Object.freeze({ ...TUNE, ...(opts.tune || {}) });
  const geo = opts.geometry || createStationGeometry();
  const seed0 = (opts.seed === undefined ? 7 : opts.seed) >>> 0;
  const auto = opts.auto !== false;
  const autoShips = opts.autoShips === undefined ? auto : !!opts.autoShips;
  const autoFurnace = opts.autoFurnace === undefined ? auto : !!opts.autoFurnace;
  const outlet = !!opts.outlet;
  let hold = false;
  let fast = !!opts.fast;
  const G = 400;
  const hL = GRAIN.layer;
  const a = GRAIN.cell;

  // ------------------------------------------------------------------ losowość
  // Stan zmiennoprzecinkowy symulacji trzymany w tablicach typowanych, nie w zmiennych domknięcia: przypisanie liczby
  // niecałkowitej do zmiennej domknięcia alokuje ją na stercie przy każdym kroku (test „krok nie alokuje”).
  const rng = new Uint32Array(1);
  rng[0] = seed0;
  const reg = new Float64Array(REG_COUNT);   // rejestry: czas, drogi rury i taśmy, wylot, zasuwy, piec, ziarno u wylotu
  /** Losowa liczba całkowita 0 … 2³⁰ − 1 (mała liczba całkowita — zwrot nie alokuje); ułamek: × INV30. */
  const rnd30 = () => {
    const r = (rng[0] + 0x6D2B79F5) >>> 0;
    rng[0] = r;
    let t = r;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 2;
  };

  // ------------------------------------------------------------------ kraty i ciała
  const tanRule = Math.tan(ore.ruleAngle * Math.PI / 180);
  const holdGrid = createGrid({ nx: geo.hold.nx, nz: geo.hold.nz, x0: geo.hold.x0, z0: geo.hold.z0, floor: geo.hold.floorY, wallY: geo.hold.coamingY, maxLayers: 32, salt: 1, tan: tanRule });
  const bunkerGrid = createGrid({ nx: geo.bunker.nx, nz: geo.bunker.nz, x0: geo.bunker.x0, z0: geo.bunker.z0, floor: geo.bunker.floor, wallY: geo.bunker.wallTop, maxLayers: 64, salt: 2, tan: tanRule });

  const EV_CAP = 256;
  const evBuf = new Float32Array(EV_CAP * EVENT_STRIDE);
  // bufor zdarzeń pyłu: ciała piszą uderzenia wprost (siła = prędkość normalna / 500, obcięta do 1)
  const ev = { buf: evBuf, n: 0, cap: EV_CAP, dropped: 0 };
  /** Zgłasza zdarzenie pyłu rodzaju `kind` z rejestrów EVX, EVY, EVZ (miejsce) i EVS (siła 0…1). */
  function pushEvent(kind) {
    if (ev.n >= EV_CAP) { ev.dropped++; return; }
    const o = ev.n * EVENT_STRIDE;
    evBuf[o] = reg[EVX]; evBuf[o + 1] = reg[EVY]; evBuf[o + 2] = reg[EVZ]; evBuf[o + 3] = reg[EVS]; evBuf[o + 4] = kind;
    ev.n++;
  }

  const oreBody = { rest: ore.rest, fric: ore.fric, fricHit: ore.fricHit, settleSpeed: ore.settleSpeed, nudge: ore.nudge, knockSpeed: ore.knockSpeed };
  const parBunker = bodyParams({ ...oreBody, reserve: T.jetReserve, ...(opts.body || {}) });
  const parHold = bodyParams({ ...oreBody, knockSpeed: 1e9, reserve: 16, ...(opts.body || {}) });
  const suck = new Float64Array(SUCK.size);
  suck[SUCK.dInf] = T.pickR + T.suckReach;
  suck[SUCK.speed] = T.suckSpeed;
  suck[SUCK.swirl] = T.suckSwirl;
  suck[SUCK.gain] = T.suckGain;
  suck[SUCK.rCap] = T.captureR;
  suck[SUCK.rNeck] = geo.bell.throatR;
  suck[SUCK.rBell] = geo.bell.r;
  suck[SUCK.hBell] = geo.bell.throatH;
  const holdBodies = createBodies({ cap: T.bodiesHold, grid: holdGrid, par: parHold, events: ev, eventKind: EVENT.HOLD, suck, onCapture });
  const bunkerBodies = createBodies({ cap: T.bodiesBunker, grid: bunkerGrid, par: parBunker, events: ev, eventKind: EVENT.IMPACT });

  // ------------------------------------------------------------------ księga
  const loadG = tonsToGrains(T.shipLoad);
  const capG = tonsToGrains(T.bunkerCap);
  const hardCapG = tonsToGrains(T.hardCap);
  const minStockG = tonsToGrains(T.minStock);
  const partialG = tonsToGrains(4);          // najmniejszy wsad niepełny
  let loaded = 0;           // weszło: zapas startowy + ładunki statków
  let delivered = 0;        // wessane do rury (narastająco)
  let furnace = 0;          // w galerii pieca (czeka na `take`)
  let taken = 0;            // wydane z elementu
  let tick = 0;
  const stats = { lifted: 0, emitted: 0, released: 0, arrived: 0, droppedTime: 0, pipeWait: 0, liftBlocked: 0, substeps: 0 };

  // ------------------------------------------------------------------ rura (ruch 1D, kolejka FIFO)
  const PCAP = T.pipeCap;
  const PMASK = PCAP - 1;
  if (PCAP & PMASK) throw new Error('stanowisko: pipeCap musi być potęgą dwójki');
  const pR = new Float64Array(PCAP);         // droga taśmy czasu, przy której ziarno wyjdzie z wylotu
  const pTrait = new Uint8Array(PCAP);
  const pSeed = new Uint8Array(PCAP);
  let pHead = 0;
  let pCount = 0;
  const pipePts = new Float64Array(PIPE_POINTS * 3);
  const pipeCum = new Float64Array(PIPE_POINTS);
  const pipeIn = new Float64Array(3);
  const pipeGap = T.pipeSpeed / T.spoutRate;   // odstęp ziaren u wylotu w drodze „taśmy czasu” rury
  function updatePipe() {
    pipeIn[0] = reg[VTX]; pipeIn[1] = reg[VBELL]; pipeIn[2] = reg[VGZ];
    geo.pipePath(pipeIn, pipePts, pipeCum);
    reg[PIPELEN] = pipeCum[PIPE_POINTS - 1];
  }
  function pipeAdd(tr) {
    if (pCount >= PCAP) return false;
    const k = (pHead + pCount) & PMASK;
    // CYKLON ze śluzą: ziarna wychodzą w kolejności wejścia i nie gęściej niż `spoutRate` — lawina w ładowni (skok
    // dopływu) czeka w cyklonie, a struga z wylotu zostaje równa; zapas w cyklonie wypełnia przerwy na przejazd dzwonu
    let r = reg[PTRAVEL] + reg[PIPELEN];
    const next = reg[PLAST] + pipeGap;
    if (r < next) r = next;
    reg[PLAST] = r;
    pR[k] = r;
    pTrait[k] = tr;
    pSeed[k] = hash2(delivered, seed0) & 255;
    pCount++;
    delivered++;
    return true;
  }
  /** Ziarno weszło w gardziel (oderwane dzwonem albo z osypiska): do rury; false = rura pełna, ciało zostaje. */
  function onCapture(tr) { return pipeAdd(tr); }

  // ------------------------------------------------------------------ wylot
  const sp0 = ore.spoutSpeed;
  const spreadRad = ore.spoutSpread * Math.PI / 180;
  const swingRad = ore.spoutSwing * Math.PI / 180;
  const tdx = geo.spout.target.x - geo.spout.x;
  const tdz = geo.spout.target.z - geo.spout.z;
  const tDist = Math.sqrt(tdx * tdx + tdz * tdz);
  const hx0 = tdx / tDist;
  const hz0 = tdz / tDist;
  // kąt wyrzutu: struga o prędkości rudy ma spaść w celu (połowienie po kącie)
  const jetRange = (el) => {
    const vh = sp0 * Math.cos(el);
    const v0 = sp0 * Math.sin(el);
    return vh * (v0 + Math.sqrt(v0 * v0 + 2 * G * (geo.spout.y - geo.spout.landY))) / G;
  };
  let elLo = -0.5;
  let elHi = 0.7;
  for (let it = 0; it < 48; it++) { const m = (elLo + elHi) / 2; if (jetRange(m) < tDist) elLo = m; else elHi = m; }
  const jetEl = (elLo + elHi) / 2;
  const cosEl = Math.cos(jetEl);
  const sinEl = Math.sin(jetEl);
  const jd = new Float64Array(3);            // oś strugi
  const je1 = new Float64Array(3);           // poziomo w poprzek
  const je2 = new Float64Array(3);           // w poprzek, w płaszczyźnie pionowej
  function updateSpout() {
    reg[YAW] = swingRad * Math.sin(reg[TIME] * TAU / geo.spout.swingPeriod);
    const c = Math.cos(reg[YAW]);
    const s = Math.sin(reg[YAW]);
    const dx = hx0 * c - hz0 * s;
    const dz = hx0 * s + hz0 * c;
    jd[0] = dx * cosEl; jd[1] = sinEl; jd[2] = dz * cosEl;
    je1[0] = -dz; je1[1] = 0; je1[2] = dx;
    je2[0] = jd[1] * je1[2] - jd[2] * je1[1];
    je2[1] = jd[2] * je1[0] - jd[0] * je1[2];
    je2[2] = jd[0] * je1[1] - jd[1] * je1[0];
  }
  // stan ziarna u wylotu (wspólny dla trybu pełnego i szybkiego — te same losowania)
  function jetState() {
    const sp = sp0 * (0.85 + 0.3 * rnd30() * INV30);
    const ang = spreadRad * Math.sqrt(rnd30() * INV30);
    const az = TAU * rnd30() * INV30;
    const sa = Math.sin(ang);
    const ca = Math.cos(ang);
    const c1 = Math.cos(az) * sa;
    const c2 = Math.sin(az) * sa;
    reg[JUX] = (jd[0] * ca + je1[0] * c1 + je2[0] * c2) * sp;
    reg[JUY] = (jd[1] * ca + je1[1] * c1 + je2[1] * c2) * sp;
    reg[JUZ] = (jd[2] * ca + je1[2] * c1 + je2[2] * c2) * sp;
    const mr = geo.spout.mouthR * Math.sqrt(rnd30() * INV30);
    const ma = TAU * rnd30() * INV30;
    const m1 = Math.cos(ma) * mr;
    const m2 = Math.sin(ma) * mr;
    reg[JX] = geo.spout.x + je1[0] * m1 + je2[0] * m2;
    reg[JY] = geo.spout.y + je1[1] * m1 + je2[1] * m2;
    reg[JZ] = geo.spout.z + je1[2] * m1 + je2[2] * m2;
  }
  const bxmin = bunkerGrid.x0 + 3;
  const bxmax = bunkerGrid.x1 - 3;
  const bzmin = bunkerGrid.z0 + 3;
  const bzmax = bunkerGrid.z1 - 3;
  /** Tryb szybki: ziarno staje w kolumnie c (pełna po sufit → najbliższa z miejscem); stateczność rozlicza `relax`. */
  function depositFast(grid, c, tr) {
    c = grid.findRoom(c);
    if (c < 0) throw new Error('stanowisko: krata pełna po sufit');
    grid.pushHashed(c, tr);
    grid.markNear(c);
  }
  function emitFast(tr) {
    jetState();
    const hm = 1 / 60;
    let x = reg[JX], y = reg[JY], z = reg[JZ];
    const bn = bunkerGrid.n;
    const bl = bunkerGrid.lvl;
    const bf = bunkerGrid.floorY;
    let c = bunkerGrid.colAt(x, z);
    for (let it = 0; it < 900; it++) {
      reg[JUY] -= G * hm;
      x += reg[JUX] * hm; y += reg[JUY] * hm; z += reg[JUZ] * hm;
      if (x < bxmin) x = bxmin; else if (x > bxmax) x = bxmax;
      if (z < bzmin) z = bzmin; else if (z > bzmax) z = bzmax;
      c = bunkerGrid.colAt(x, z);
      if (y <= (bn[c] > 0 ? bl[c] * hL : bf[c]) + 3) break;
    }
    depositFast(bunkerGrid, c, tr);
  }
  /** Ziarno wychodzi z wylotu jako ciało; wyprzedzenie w rejestrze TAUREG (ziarna jednego podkroku nie startują w jednym punkcie). */
  function emitBody(tr) {
    jetState();
    const tau = reg[TAUREG];
    const h = hash2(stats.emitted, seed0 ^ 0x51ED);
    const qa = (h & 255) - 127.5;
    const qb = ((h >>> 8) & 255) - 127.5;
    const qc = ((h >>> 16) & 255) - 127.5;
    const qd = (h >>> 24) - 127.5;
    const k = 1 / Math.sqrt(qa * qa + qb * qb + qc * qc + qd * qd);
    const a = bunkerBodies.arg;
    a[0] = reg[JX] + reg[JUX] * tau;
    a[1] = reg[JY] + reg[JUY] * tau - 0.5 * G * tau * tau;
    a[2] = reg[JZ] + reg[JUZ] * tau;
    a[3] = reg[JUX]; a[4] = reg[JUY] - G * tau; a[5] = reg[JUZ];
    a[6] = qa * k; a[7] = qb * k; a[8] = qc * k; a[9] = qd * k;
    const p = bunkerBodies.spawn(tr, FLAG.FREE);
    if (p >= 0) {
      // koziołkowanie w locie
      bunkerBodies.wx[p] = qa * 0.09;
      bunkerBodies.wy[p] = qb * 0.09;
      bunkerBodies.wz[p] = qc * 0.09;
    }
  }
  function stepPipe(h) {
    reg[PTRAVEL] += T.pipeSpeed * h;
    let out = 0;
    const lim = bunkerBodies.cap - 8;
    while (pCount > 0 && pR[pHead] <= reg[PTRAVEL]) {
      const tr = pTrait[pHead];
      if (fast) emitFast(tr);
      else {
        if (bunkerBodies.count >= lim) { stats.pipeWait++; break; }     // pula pełna: ziarno czeka u wylotu (nadal „rura”)
        reg[TAUREG] = (reg[PTRAVEL] - pR[pHead]) / T.pipeSpeed;
        if (reg[TAUREG] > h) reg[TAUREG] = h;
        emitBody(tr);
      }
      pHead = (pHead + 1) & PMASK;
      pCount--;
      out++;
      stats.emitted++;
      if ((stats.emitted & 31) === 0) { reg[EVX] = geo.spout.x; reg[EVY] = geo.spout.y; reg[EVZ] = geo.spout.z; reg[EVS] = ore.dust; pushEvent(EVENT.SPOUT); }
    }
    if (fast && out > 0) bunkerGrid.relax(1e9);
    reg[FLOW] += (out / h - reg[FLOW]) * Math.min(1, h * 6);
  }

  // ------------------------------------------------------------------ zasuwy i taśma (ruch 1D, komórki jadące z taśmą)
  const NG = geo.gates.count;
  const gateCols = [];
  for (let k = 0; k < NG; k++) {
    const cols = new Int32Array(geo.gates.cells * geo.gates.cells);
    let q = 0;
    for (let dj = 0; dj < geo.gates.cells; dj++) for (let di = 0; di < geo.gates.cells; di++) cols[q++] = (geo.gates.j0 + dj) * bunkerGrid.nx + geo.gates.i0[k] + di;
    gateCols.push(cols);
  }
  const gateOpen = new Float32Array(NG);
  const gateS = Float64Array.from(geo.belt.gateS);
  let want = 0;             // zamówione, jeszcze niewypuszczone ziarna
  let gateTurn = 0;
  const BELT_M = opts.beltCells === undefined ? 512 : opts.beltCells | 0;
  if (!(BELT_M >= 512)) throw new Error('stanowisko: pierścień taśmy musi mieć ≥ 512 komórek');
  // (bateria) pierścień dowolnej wielkości (1 536 — taśmy baterii): potęga 2 — maska (jak dotąd, te same skróty),
  // inna liczba — reszta z dzielenia (`ringCell`)
  const BELT_MASK = BELT_M - 1;
  const BELT_POW2 = (BELT_M & BELT_MASK) === 0;
  /** Komórka pierścienia dla indeksu komórki taśmy J (także ujemnego). */
  const ringCell = (J) => (BELT_POW2 ? J & BELT_MASK : ((J % BELT_M) + BELT_M) % BELT_M);
  const BELT_KIND = opts.beltTrueHeight ? 4 + 8 : 4;      // rodzaj rekordu ziarna na taśmie (+ 8: strefa 1:1 obrazu)
  const SLOTS = geo.belt.slots;
  const beltCell = geo.belt.cell;
  const beltLen = geo.belt.length;
  if (beltLen / beltCell + 4 > BELT_M) throw new Error('stanowisko: taśma dłuższa niż pierścień komórek');
  const bCount = new Uint8Array(BELT_M);
  const bTrait = new Uint8Array(BELT_M * SLOTS);
  let beltCount = 0;
  let beltHead = Math.floor(beltLen / beltCell);     // najdalsza komórka jeszcze na taśmie (indeks w układzie taśmy)
  let beltRun = false;
  // miejsca przekroju taśmy: 9 + 8 + 7 + 6 ziaren w czterech warstwach, od środka na boki
  const slotLat = new Float32Array(SLOTS);
  const slotLay = new Uint8Array(SLOTS);
  {
    let s = 0;
    for (let lay = 0; lay < 6 && s < SLOTS; lay++) {
      const w = 9 - lay;
      for (let q = 0; q < w && s < SLOTS; q++) {
        const off = ((q + 1) >> 1) * (q & 1 ? 1 : -1);          // 0, +1, −1, +2, −2…
        slotLat[s] = off - (w % 2 === 0 ? 0.5 : 0);            // warstwa parzysta: −3,5…+3,5 (symetrycznie do osi taśmy)
        slotLay[s] = lay;
        s++;
      }
    }
  }
  // WYLOT (kompleks): kolejka cech ziaren, które dojechały do końca taśmy (konto `furnace`), dla następnego elementu
  const OUT_CAP = 32768;            // > wsad rozbiegu (krater 90 t = 11 520 ziaren trafia na koniec taśmy w `prewarm`)
  const OUT_MASK = OUT_CAP - 1;
  const outTr = outlet ? new Uint8Array(OUT_CAP) : null;
  let outHead = 0;
  function stepGates(h) {
    const tgt = want > 0 ? 1 : 0;
    const dv = h / 0.4;
    for (let k = 0; k < NG; k++) {
      const d = tgt - gateOpen[k];
      gateOpen[k] += d > dv ? dv : d < -dv ? -dv : d;
    }
    if (want <= 0) { reg[GATEACC] = 0; reg[GATEDRY] = 0; return; }
    if (hold) { reg[GATEACC] = 0; return; }                    // ZATOR: zasuwy nie wypuszczają, zegar suchych zasuw stoi
    reg[GATEACC] += T.takeRate * h;
    const accMax = T.takeRate * h * 2 + 1;
    if (reg[GATEACC] > accMax) reg[GATEACC] = accMax;
    const bn = bunkerGrid.n;
    let any = false;
    while (want > 0 && reg[GATEACC] >= 1) {
      let done = false;
      for (let t = 0; t < NG && !done; t++) {
        const k = gateTurn;
        gateTurn = gateTurn + 1 === NG ? 0 : gateTurn + 1;
        if (gateOpen[k] < 0.9) continue;
        const m = ringCell(Math.floor((gateS[k] - reg[BTRAVEL]) / beltCell));
        if (bCount[m] >= SLOTS) continue;                       // komórka taśmy pod zasuwą pełna
        const cols = gateCols[k];
        let best = -1;
        let bnn = 0;
        for (let q = 0; q < cols.length; q++) { const c = cols[q]; if (bn[c] > bnn) { bnn = bn[c]; best = c; } }
        if (best < 0) continue;                                 // nad zasuwą pusto
        const tr = bunkerGrid.popBottom(best);
        bTrait[m * SLOTS + bCount[m]] = tr;
        bCount[m]++;
        beltCount++;
        bunkerGrid.markDirty(best);
        want--;
        reg[GATEACC] -= 1;
        stats.released++;
        if ((stats.released & 63) === 0) { reg[EVX] = geo.gates.xs[k]; reg[EVY] = bunkerGrid.lvl[best] * hL; reg[EVZ] = geo.gates.z; reg[EVS] = ore.dust * 0.6; pushEvent(EVENT.GATE); }
        done = true;
        any = true;
      }
      if (!done) break;
    }
    if (any) reg[GATEDRY] = 0; else if (gateOpen[0] >= 0.9) reg[GATEDRY] += h;
    if (fast && any) bunkerGrid.relax(1e9);
  }
  function stepBelt(h) {
    // taśma jedzie, gdy coś wiezie albo zasuwy sypią; przy zamówieniu nad pustym kraterem (zasuwy suche ponad 1 s) staje
    beltRun = beltCount > 0 || (want > 0 && reg[GATEDRY] < 1);
    // ZATOR (kompleks): taśma stoi; wylot bez odbioru też ją zatrzymuje (kolejka cech nie przepełnia się)
    if (hold || (outlet && furnace > OUT_CAP - 64)) beltRun = false;
    if (!beltRun) return;
    reg[BTRAVEL] += T.beltSpeed * h;
    while (beltHead * beltCell + reg[BTRAVEL] >= beltLen) {
      const m = ringCell(beltHead);
      const k = bCount[m];
      if (k > 0) {
        if (outlet) for (let i = 0; i < k; i++) outTr[(outHead + furnace + i) & OUT_MASK] = bTrait[m * SLOTS + i];
        furnace += k;
        beltCount -= k;
        bCount[m] = 0;
        stats.arrived += k;
        const g = geo.furnace.gallery;
        reg[EVX] = g[0]; reg[EVY] = g[1]; reg[EVZ] = g[2]; reg[EVS] = ore.dust * 0.5;
        pushEvent(EVENT.FURNACE);
      }
      beltHead--;
    }
    if (beltCount === 0 && !(want > 0 && reg[GATEDRY] < 1)) beltRun = false;      // ostatnie ziarna zjechały: taśma staje
  }
  /**
   * (kompleks, `outlet`) Wydaje do `max` ziaren z końca taśmy (najstarsze pierwsze): cechy do `out[at…at + n − 1]`,
   * konto „do pieca” → „wydane”. Zwraca n.
   */
  function drainOutlet(out, max = out.length, at = 0) {
    if (!outlet) return 0;
    let n = furnace < max ? furnace : max;
    if (n > out.length - at) n = out.length - at;
    for (let i = 0; i < n; i++) out[at + i] = outTr[(outHead + i) & OUT_MASK];
    outHead = (outHead + n) & OUT_MASK;
    furnace -= n;
    taken += n;
    return n;
  }
  /** (kompleks) ZATOR: taśma staje, zasuwy nie wypuszczają — dopóki następny element nie przyjmie wsadu. */
  function setHold(on) { hold = !!on; }

  // ------------------------------------------------------------------ zapas dostępny i piec
  // MARTWY ZAPAS: poziom [warstwy], poniżej którego ziarno kolumny nie wypłynie zasuwami — stożek kąta granicznego
  // reguły wyprowadzony z obrysu zasuw (ściany krateru stoją pod kątem reguły; `deadTan` z pomiaru: odbiór do sucha).
  const deadLvl = new Int16Array(bunkerGrid.N);
  {
    const deadTan = Math.tan((ore.ruleAngle + T.deadAngle) * Math.PI / 180);
    const gh = geo.gates.half;
    for (let c = 0; c < bunkerGrid.N; c++) {
      const i = c % bunkerGrid.nx;
      const x = bunkerGrid.x0 + (i + 0.5) * a;
      const z = bunkerGrid.z0 + ((c - i) / bunkerGrid.nx + 0.5) * a;
      let d = 1e9;
      for (let k = 0; k < geo.gates.count; k++) {
        const ex = Math.abs(x - geo.gates.xs[k]) - gh;
        const ez = Math.abs(z - geo.gates.z) - gh;
        const dx = ex > 0 ? ex : 0;
        const dz = ez > 0 ? ez : 0;
        const q = Math.sqrt(dx * dx + dz * dz);
        if (q < d) d = q;
      }
      const lv = Math.ceil((geo.bunker.floorGate + T.deadRise + deadTan * d) / hL);
      deadLvl[c] = lv > bunkerGrid.base[c] ? lv : bunkerGrid.base[c];
    }
  }
  let liveG = 0;            // zapas dostępny z ostatniego przeliczenia (odświeżany co 1/4 s i przed decyzją pieca)
  /** Zapas DOSTĘPNY zasuwom [ziarna]: część kopca nad stożkiem martwego zapasu (pełny przegląd kraty). */
  function reachable() {
    const bl = bunkerGrid.lvl;
    let sum = 0;
    for (let c = 0; c < deadLvl.length; c++) { const d = bl[c] - deadLvl[c]; if (d > 0) sum += d; }
    liveG = sum;
    return sum;
  }
  reg[FTIMER] = T.furnaceFirst;
  let fCalls = 0;
  function stepFurnace(h) {
    if ((tick & 31) === 0) reachable();
    if (!autoFurnace) return;
    reg[FTIMER] -= h;
    // piec woła o wsad tylko wtedy, gdy zasuwy mają skąd brać: zapas DOSTĘPNY, nie cały (martwy nie wypłynie)
    if (reg[FTIMER] <= 0 && want === 0) {
      const live = reachable();
      if (live >= minStockG) {
        want += tonsToGrains(T.charge);
        fCalls++;
        reg[FTIMER] = T.furnacePeriod;
      } else if (live >= partialG && minStockG <= capG && bunkerGrid.count + bunkerBodies.count + pCount > capG - loadG) {
        // zasiek za pełny na statek, a dostępnego zapasu mniej niż wsad: piec dobiera resztę (wsad niepełny) —
        // potem zostaje sam martwy zapas i statek może zasypać pusty krater (`roomForShip`)
        want += live;
        fCalls++;
        reg[FTIMER] = T.furnacePeriod;
      }
    }
  }
  /** Zamówienie wsadu: zasuwy wypuszczą `tons` ton na taśmę. Zwraca liczbę zamówionych ziaren (0 dla liczby niedodatniej albo NaN). */
  function order(tons) {
    if (!(tons > 0)) return 0;
    const k = tonsToGrains(tons);
    if (k > 0) want += k;
    return k > 0 ? k : 0;
  }
  /** Zabiera z galerii pieca do `tons` ton (całe ziarna); zwraca zabraną masę [t] (0 dla liczby niedodatniej albo NaN). */
  function take(tons) {
    if (!(tons > 0)) return 0;
    let k = Math.floor(tons * GRAIN.perTon + 1e-9);
    if (k > furnace) k = furnace;
    if (k <= 0) return 0;
    furnace -= k;
    taken += k;
    return k / GRAIN.perTon;
  }

  // ------------------------------------------------------------------ statek
  const ship = { state: AWAY, trips: 0 };
  reg[SHOFF] = geo.ship.reach;
  // (bateria) PAS DOKOWY: manewry policzone raz (plan nie zależy od stanu symulacji), stan w tablicy `sreg`
  const path = opts.shipPath || null;
  const shipT = path ? Object.freeze({ ...SHIP_TUNE, ...(path.tune || {}) }) : null;
  const laneExternal = !!path && opts.laneGrant === 'external';
  const SR_TSTART = 0;      // chwila początku manewru [s czasu stanowiska]
  const SR_WANT = 1;        // zgłoszenie pasa (LANE)
  const SR_GRANT = 2;       // zgoda na zgłoszenie (0 / 1)
  const SR_KIND = 3;        // trwający manewr (LANE)
  const SR_REQT = 4;        // chwila zgłoszenia [s]
  const SR_WAIT = 5;        // łączne czekanie na zgodę [s] (podejścia i odjazdy)
  const SR_WAITMAX = 6;     // najdłuższe czekanie na zgodę [s]
  const sreg = new Float64Array(8);
  const pose = new Float64Array(SHIP_POSE.size);
  const shipEv = new Float64Array(4);
  const shipTw = new Float64Array(2);         // czas manewru (przez tablicę — bez pakowania liczby w wywołaniu)
  let manIn = null;
  let manOut = null;
  let resIn = null;
  let resOut = null;
  const P5in = [];
  const P5out = [];
  if (path) {
    manIn = buildShipManeuver(LANE.in, geo, path, shipT, T.shipLoad);
    manOut = buildShipManeuver(LANE.out, geo, path, shipT, 0);
    for (let k = 0; k < manIn.n; k++) P5in.push(manIn.seg.subarray(k * SEG.W + SEG.P, k * SEG.W + SEG.P + 5));
    for (let k = 0; k < manOut.n; k++) P5out.push(manOut.seg.subarray(k * SEG.W + SEG.P, k * SEG.W + SEG.P + 5));
    resIn = laneReservation(manIn, geo, path, shipT);
    resOut = laneReservation(manOut, geo, path, shipT);
  }
  /** Poza przy pirsie (koniec podejścia, początek odjazdu). */
  function poseAtBerth() {
    pose.fill(0);
    pose[SHIP_POSE.x] = path && path.turnX !== undefined ? path.turnX : 0;
    pose[SHIP_POSE.z] = geo.berthZ;
    pose[SHIP_POSE.heading] = -PI / 2;
  }
  poseAtBerth();
  let shipSerial = 0;
  const heights = new Uint8Array(holdGrid.N);
  /**
   * Czy zasiek przyjmie statek: zasiek + rura + lot ≤ bunkerCap − ładunek; albo — gdy piec nie ma skąd brać (zapas
   * dostępny poniżej wsadu, nic nie zamówione albo zasuwy suche: w zasieku został martwy zapas) — do `hardCap`: statek
   * zasypuje pusty krater.
   */
  function roomForShip() {
    const inBunker = bunkerGrid.count + bunkerBodies.count + pCount;
    if (inBunker <= capG - loadG) return true;
    return minStockG <= capG && liveG < minStockG && (want === 0 || reg[GATEDRY] > 3) && inBunker + loadG <= hardCapG;
  }
  /**
   * Nowy ładunek w ładowni: 46 080 ziaren w kracie (łagodne pryzmy pól, drobna nierówność, dokładna suma).
   * Zwraca false, gdy ładownia nie jest pusta. Ładunek leży w kracie od razu — w czasie dojazdu rysunek dodaje
   * przesunięcie statku `reg[SHOFF]`.
   */
  function loadShip() {
    if (holdGrid.count !== 0 || holdBodies.count !== 0) return false;
    shipSerial++;
    const N = holdGrid.N;
    const nx = holdGrid.nx;
    const mean = loadG / N;
    const A = 2.6;                                             // garb pola [warstwy]
    const pX = geo.hold.pitchX;
    const pZ = geo.hold.pitchZ;
    const fx0 = geo.hold.x0;
    const fz0 = geo.hold.z0;
    let sum = 0;
    for (let c = 0; c < N; c++) {
      const i = c % nx;
      const j = (c - i) / nx;
      const x = holdGrid.x0 + (i + 0.5) * a;
      const z = holdGrid.z0 + (j + 0.5) * a;
      let u = (x - fx0) / pX;
      let v = (z - fz0) / pZ;
      u = (u - Math.floor(u)) * 2 - 1;
      v = (v - Math.floor(v)) * 2 - 1;
      const bump = Math.cos(u * 1.5707963267948966) * Math.cos(v * 1.5707963267948966);
      const noise = (hash2(c, shipSerial * 31 + seed0) & 1023) / 1023 - 0.5;
      let hgt = Math.round(mean + A * (bump - 0.4053) + noise * 1.2);
      if (hgt < 1) hgt = 1; else if (hgt > holdGrid.LMAX - 4) hgt = holdGrid.LMAX - 4;
      heights[c] = hgt;
      sum += hgt;
    }
    // korekta do dokładnej liczby ziaren: po jednym ziarnie w kolumnach wybieranych krokiem względnie pierwszym z N
    let diff = loadG - sum;
    let c = (hash2(shipSerial, seed0) >>> 0) % N;
    const stride = 2731;
    for (let guard = 0; diff !== 0 && guard < N * 40; guard++) {
      c = (c + stride) % N;
      if (diff > 0) { if (heights[c] < holdGrid.LMAX - 4) { heights[c]++; diff--; } } else if (heights[c] > 1) { heights[c]--; diff++; }
    }
    const tint = ((hash2(shipSerial * 7 + 3, seed0) >>> 0) % 5) - 2;
    for (c = 0; c < N; c++) {
      const hgt = heights[c];
      for (let k = 0; k < hgt; k++) holdGrid.pushHashed(c, traitFromHash(hash2(c * 64 + k, shipSerial * 977 + seed0), tint));
    }
    holdGrid.markAll();
    holdGrid.relax(1e9);                                       // gwarancja: ładunek spełnia regułę stateczności
    loaded += holdGrid.count;
    vac.field = 0;
    vac.wide = false;
    vac.go = false;
    vac.resCol = -1;
    reg[VWAIT] = 0;
    return true;
  }
  /**
   * Wezwanie statku z zewnątrz (sterownik `auto: false`): pełny statek zaczyna podejście, o ile poprzedni odpłynął.
   * Ładownia załadowana wcześniej przez `loadShip()` jest przyjmowana, pusta — ładowana tutaj. Rozładunek i odjazd idą
   * dalej same. Zwraca, czy statek wyruszył.
   */
  function callShip() {
    if (ship.state !== AWAY) return false;
    if (path) {
      // (bateria) statek czeka za granicą dzielnicy na zgodę wjazdu na pas (`laneGrant` 'auto' — od razu)
      if (sreg[SR_WANT] !== LANE.none) return false;
      if (holdGrid.count === 0 && !loadShip()) return false;
      laneRequest(LANE.in);
      return true;
    }
    if (holdGrid.count === 0 && !loadShip()) return false;
    ship.state = APPROACH;
    reg[SHT] = 0;
    ship.trips++;
    return true;
  }
  // ---- (bateria) pas dokowy: zgłoszenie, zgoda, manewr
  function laneRequest(kind) {
    sreg[SR_WANT] = kind;
    sreg[SR_GRANT] = 0;
    sreg[SR_REQT] = reg[TIME];
    if (kind === LANE.in) evalShipManeuver(manIn.seg, manIn.n, P5in, 0, shipEv, pose);      // poza startu (za granicą)
  }
  /**
   * Zgoda z zewnątrz na zgłoszony ruch po pasie (`laneGrant: 'external'`): manewr rusza w najbliższym podkroku, w chwili
   * bieżącej stanowiska (rezerwacja `lanePlan` liczy się od niej). Zwraca false, gdy nic nie czeka.
   */
  function grantLane() {
    if (!path || sreg[SR_WANT] === LANE.none) return false;
    sreg[SR_GRANT] = 1;
    return true;
  }
  /** Rusza zgłoszony manewr: początek w chwili sprzed podkroku `h` (pierwsza poza już po jednym podkroku ruchu). */
  function laneStart(h) {
    const kind = sreg[SR_WANT];
    const w = reg[TIME] - h - sreg[SR_REQT];
    sreg[SR_WAIT] += w;
    if (w > sreg[SR_WAITMAX]) sreg[SR_WAITMAX] = w;
    sreg[SR_KIND] = kind;
    sreg[SR_TSTART] = reg[TIME] - h;
    sreg[SR_WANT] = LANE.none;
    sreg[SR_GRANT] = 0;
    reg[SHT] = 0;
    if (kind === LANE.in) { ship.state = APPROACH; ship.trips++; } else ship.state = DEPART;
  }
  /** Krok manewru; zwraca true na jego końcu. */
  function laneAdvance(h) {
    reg[SHT] += h;
    const m = sreg[SR_KIND] === LANE.in ? manIn : manOut;
    shipTw[0] = reg[TIME] - sreg[SR_TSTART];
    const done = evalShipManeuverAt(m.seg, m.n, sreg[SR_KIND] === LANE.in ? P5in : P5out, shipTw, shipEv, pose);
    reg[SHOFF] = pose[SHIP_POSE.z] - geo.berthZ;
    return done;
  }
  const laneMay = () => sreg[SR_GRANT] === 1 || !laneExternal;
  function stepShipPath(h) {
    if (ship.state === AWAY) {
      if (sreg[SR_WANT] === LANE.none) {
        if (!autoShips) return;
        reg[SHTIMER] -= h;
        if (reg[SHTIMER] <= 0 && roomForShip()) callShip();
      }
      if (sreg[SR_WANT] === LANE.in && laneMay()) { laneStart(h); laneAdvance(h); }
    } else if (ship.state === APPROACH) {
      if (laneAdvance(h)) {
        ship.state = DOCK; reg[SHOFF] = 0; reg[SHT] = 0; reg[SHUSTART] = reg[TIME]; sreg[SR_KIND] = LANE.none;
        poseAtBerth();
      }
    } else if (ship.state === DOCK) {
      reg[SHT] += h;
      if (holdGrid.count + holdBodies.count === 0) {
        if (reg[SHUSTART] >= 0) { reg[SHUTIME] = reg[TIME] - reg[SHUSTART]; reg[SHUSTART] = -1; }
        if (reg[VBELL] >= geo.bell.parkY - 6 && sreg[SR_WANT] === LANE.none) laneRequest(LANE.out);
        if (sreg[SR_WANT] === LANE.out && laneMay()) { laneStart(h); laneAdvance(h); }
      }
    } else if (laneAdvance(h)) {
      ship.state = AWAY; reg[SHTIMER] = T.shipGap; sreg[SR_KIND] = LANE.none;
    }
  }
  function stepShip(h) {
    if (path) { stepShipPath(h); return; }
    if (ship.state === AWAY) {
      if (!autoShips) return;
      reg[SHTIMER] -= h;
      if (reg[SHTIMER] <= 0 && roomForShip()) callShip();
    } else if (ship.state === APPROACH) {
      reg[SHT] += h;
      const k = Math.min(1, reg[SHT] / T.shipArrive);
      reg[SHOFF] = geo.ship.reach * (1 - k) * (1 - k);          // wyhamowanie przy pirsie
      if (k >= 1) { ship.state = DOCK; reg[SHOFF] = 0; reg[SHT] = 0; reg[SHUSTART] = reg[TIME]; }
    } else if (ship.state === DOCK) {
      reg[SHT] += h;
      if (holdGrid.count + holdBodies.count === 0) {
        if (reg[SHUSTART] >= 0) { reg[SHUTIME] = reg[TIME] - reg[SHUSTART]; reg[SHUSTART] = -1; }
        if (reg[VBELL] >= geo.bell.parkY - 6) { ship.state = DEPART; reg[SHT] = 0; }
      }
    } else {
      reg[SHT] += h;
      const k = Math.min(1, reg[SHT] / T.shipLeave);
      reg[SHOFF] = geo.ship.reach * k * k;                      // rozpęd od pirsu
      if (k >= 1) { ship.state = AWAY; reg[SHTIMER] = T.shipGap; }
    }
  }

  // ------------------------------------------------------------------ odkurzacz: suwnica, wózek, dzwon
  const fields = geo.hold.fields;
  const NF = fields.length;
  // Praca ssawy: ZAGŁĘBIENIA — dzwon staje nad środkiem kolejnego pola (wężykiem), opuszcza się w ładunek i kopie LEJ
  // (odrywa wierzch w promieniu `pickR`, zbocza osypują się ciałami do środka). Gdy ze środka nic już nie sięga,
  // DOMIATA pole (`vac.wide`): ściąga po dnie kopczyki z naroży TEGO pola (zasięg `restR`, tylko kolumny pola — świeży
  // ładunek sąsiednich pól zostaje na następne zagłębienia), potem jedzie nad następne pole. Po ostatnim polu RESZTKI
  // (`vac.sweep`): pojedyncze ziarna, które odtoczyły się po dnie — dzwon staje przy najbliższym, ciągnie wszystko
  // w promieniu `restR` (ziarna jadą do niego PO DNIE) i czeka na ziarna w drodze, zanim ruszy dalej.
  const vac = { on: false, sweep: false, wide: false, go: false, field: 0, resCol: -1 };
  reg[VGZ] = geo.gantry.park;
  reg[VTX] = geo.trolley.park;
  reg[VBELL] = geo.bell.parkY;
  const selC = new Int32Array(16);
  const selK = new Float64Array(16);
  const hn = holdGrid.n;
  const hl = holdGrid.lvl;
  function fieldEmpty(f) {
    const F = fields[f];
    const nx = holdGrid.nx;
    for (let j = F.j0; j <= F.j1; j++) for (let i = F.i0; i <= F.i1; i++) if (hn[j * nx + i] !== 0) return false;
    return true;
  }
  /** Liczba ziaren w kolumnach pola `f` (najwyżej `stop` — dalej nie liczy). */
  function fieldGrains(f, stop) {
    const F = fields[f];
    const nx = holdGrid.nx;
    let sum = 0;
    for (let j = F.j0; j <= F.j1 && sum < stop; j++) for (let i = F.i0; i <= F.i1; i++) sum += hn[j * nx + i];
    return sum;
  }
  /** Najwyższy poziom wierzchu w promieniu `r` od punktu z rejestrów SMX, SMZ — dzwon trzyma się nad nim. */
  function surfaceMax(r) {
    const x = reg[SMX];
    const z = reg[SMZ];
    const nx = holdGrid.nx;
    const nz = holdGrid.nz;
    let i0 = Math.floor((x - r - holdGrid.x0) / a);
    let i1 = Math.floor((x + r - holdGrid.x0) / a);
    let j0 = Math.floor((z - r - holdGrid.z0) / a);
    let j1 = Math.floor((z + r - holdGrid.z0) / a);
    if (i0 < 0) i0 = 0;
    if (j0 < 0) j0 = 0;
    if (i1 >= nx) i1 = nx - 1;
    if (j1 >= nz) j1 = nz - 1;
    const r2 = r * r;
    let best = geo.hold.base;
    for (let j = j0; j <= j1; j++) {
      const dz = holdGrid.z0 + (j + 0.5) * a - z;
      for (let i = i0; i <= i1; i++) {
        const dx = holdGrid.x0 + (i + 0.5) * a - x;
        if (dx * dx + dz * dz > r2) continue;
        const l = hl[j * nx + i];
        if (l > best) best = l;
      }
    }
    return best;
  }
  /** Liczba ziaren w kolumnach w promieniu `r` od punktu z rejestrów SMX, SMZ (najwyżej `stop` — dalej nie liczy). */
  function grainsNear(r, stop) {
    const x = reg[SMX];
    const z = reg[SMZ];
    const nx = holdGrid.nx;
    const nz = holdGrid.nz;
    let i0 = Math.floor((x - r - holdGrid.x0) / a);
    let i1 = Math.floor((x + r - holdGrid.x0) / a);
    let j0 = Math.floor((z - r - holdGrid.z0) / a);
    let j1 = Math.floor((z + r - holdGrid.z0) / a);
    if (i0 < 0) i0 = 0;
    if (j0 < 0) j0 = 0;
    if (i1 >= nx) i1 = nx - 1;
    if (j1 >= nz) j1 = nz - 1;
    const r2 = r * r;
    let sum = 0;
    for (let j = j0; j <= j1 && sum < stop; j++) {
      const dz = holdGrid.z0 + (j + 0.5) * a - z;
      for (let i = i0; i <= i1; i++) {
        const dx = holdGrid.x0 + (i + 0.5) * a - x;
        if (dx * dx + dz * dz <= r2) sum += hn[j * nx + i];
      }
    }
    return sum;
  }
  /** Najbliższa niepusta kolumna ładowni (domiatanie resztek); −1, gdy krata pusta. */
  function nearestGrain(x, z) {
    const nx = holdGrid.nx;
    const N = holdGrid.N;
    let best = -1;
    let bd = 1e30;
    for (let c = 0; c < N; c++) {
      if (hn[c] === 0) continue;
      const i = c % nx;
      const dx = holdGrid.x0 + (i + 0.5) * a - x;
      const dz = holdGrid.z0 + ((c - i) / nx + 0.5) * a - z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  /**
   * Odrywa do `wantN` wierzchnich ziaren w promieniu `Rp` od osi dzwonu: najbliższe wlotu dzwonu (odległość w trzech
   * wymiarach od środka wlotu). Nad ładunkiem to wierzch pod dzwonem — rośnie lej; gdy pod osią jest już gołe dno,
   * to lico otaczającego zbocza na całej wysokości — zbocze cofa się i osypuje ciałami ku dzwonowi.
   */
  function lift(Rp, wantN, onlyField) {
    const bx = reg[VTX];
    const bz = reg[VGZ];
    const my = reg[VBELL] + 4;               // środek wlotu dzwonu
    if (wantN > 16) wantN = 16;
    const nx = holdGrid.nx;
    const nz = holdGrid.nz;
    let i0 = Math.floor((bx - Rp - holdGrid.x0) / a);
    let i1 = Math.floor((bx + Rp - holdGrid.x0) / a);
    let j0 = Math.floor((bz - Rp - holdGrid.z0) / a);
    let j1 = Math.floor((bz + Rp - holdGrid.z0) / a);
    if (i0 < 0) i0 = 0;
    if (j0 < 0) j0 = 0;
    if (i1 >= nx) i1 = nx - 1;
    if (j1 >= nz) j1 = nz - 1;
    if (onlyField >= 0) {
      // domiatanie: tylko kolumny tego pola
      const F = fields[onlyField];
      if (i0 < F.i0) i0 = F.i0;
      if (i1 > F.i1) i1 = F.i1;
      if (j0 < F.j0) j0 = F.j0;
      if (j1 > F.j1) j1 = F.j1;
    }
    const r2 = Rp * Rp;
    let m = 0;
    for (let j = j0; j <= j1; j++) {
      const dz = holdGrid.z0 + (j + 0.5) * a - bz;
      for (let i = i0; i <= i1; i++) {
        const c = j * nx + i;
        if (hn[c] === 0) continue;
        const dx = holdGrid.x0 + (i + 0.5) * a - bx;
        const d2 = dx * dx + dz * dz;
        if (d2 > r2) continue;
        const dy = (hl[c] - 0.5) * hL - my;
        const key = -(d2 + dy * dy);
        if (m === wantN && key <= selK[m - 1]) continue;
        let q = m < wantN ? m++ : m - 1;
        while (q > 0 && selK[q - 1] < key) { selK[q] = selK[q - 1]; selC[q] = selC[q - 1]; q--; }
        selK[q] = key;
        selC[q] = c;
      }
    }
    let got = 0;
    for (let q = 0; q < m; q++) {
      const c = selC[q];
      if (hn[c] === 0) continue;
      if (fast) {
        if (pCount >= PCAP) { stats.liftBlocked++; break; }
        pipeAdd(holdGrid.popTop(c));
        holdGrid.markDirty(c);
      } else {
        if (holdBodies.count >= holdBodies.cap - 4) { stats.liftBlocked++; break; }
        const i = c % nx;
        const cx = holdGrid.x0 + (i + 0.5) * a;
        const cz = holdGrid.z0 + ((c - i) / nx + 0.5) * a;
        const yt = (hl[c] - 0.5) * hL;
        const tr = holdGrid.popTop(c);
        const qv = holdGrid.popQuat;
        const hsh = hash2(stats.lifted, c);
        // start: ku osi dzwonu i lekko po stycznej (zalążek wiru), z małym podskokiem — dalej ziarno sunie po
        // powierzchni w prądzie ssawy i unosi się dopiero pod dzwonem
        const rx = bx - cx;
        const rz = bz - cz;
        const v0 = (70 + (hsh & 63)) / (Math.sqrt(rx * rx + rz * rz) + 6);
        const ha = holdBodies.arg;
        ha[0] = cx; ha[1] = yt + 2; ha[2] = cz;
        ha[3] = (rx * 0.9 - rz * 0.4) * v0; ha[4] = 16 + ((hsh >>> 6) & 15); ha[5] = (rz * 0.9 + rx * 0.4) * v0;
        ha[6] = qv[0]; ha[7] = qv[1]; ha[8] = qv[2]; ha[9] = qv[3];
        holdBodies.spawn(tr, FLAG.FREE | FLAG.LIFT);
        holdGrid.markDirty(c);
      }
      reg[VLIFT] -= 1;
      stats.lifted++;
      got++;
      if ((stats.lifted & 31) === 0) { reg[EVX] = bx; reg[EVY] = reg[VBELL] - 6; reg[EVZ] = bz; reg[EVS] = ore.dust * 0.7; pushEvent(EVENT.BELL); }
    }
    if (fast && got > 0) holdGrid.relax(1e9);
    return got;
  }
  function stepVac(h) {
    const left = holdGrid.count + holdBodies.count;
    const docked = ship.state === DOCK;
    const work = (docked || ship.state === APPROACH) && left > 0;
    // --- cel suwnicy i wózka
    let tz = geo.gantry.park;
    let txv = geo.trolley.park;
    if (work) {
      while (vac.field < NF && docked && fieldEmpty(vac.field)) { vac.field++; vac.wide = false; reg[VWAIT] = 0; }
      if (vac.field < NF) {
        txv = fields[vac.field].x; tz = fields[vac.field].z;
        if (docked) {
          const ex = txv - reg[VTX];
          const ez = tz - reg[VGZ];
          if (ex * ex + ez * ez < 16) {
            reg[SMX] = reg[VTX]; reg[SMZ] = reg[VGZ];
            if (!vac.wide) {
              // nad środkiem pola: dzwon kopie lej, póki z miejsca coś sięga; potem domiata naroża pola
              if (grainsNear(T.pickR - 8, 1) === 0) vac.wide = true;
            } else if (fieldGrains(vac.field, T.fieldLeft) < T.fieldLeft) {
              // pole domiecione (zostały pojedyncze ziarna — zbierze je przejazd po resztki): chwila na ziarna w drodze
              reg[VWAIT] += h;
              if (reg[VWAIT] >= T.plungeHold || holdBodies.count < 24) { vac.field++; vac.wide = false; reg[VWAIT] = 0; }
            } else reg[VWAIT] = 0;
          }
        }
      } else {
        txv = reg[VTX]; tz = reg[VGZ];
        // resztki: dzwon stoi i ściąga po dnie wszystko w zasięgu `restR`, czeka na ziarna w drodze (najwyżej `restWait` s),
        // potem jedzie NAD najbliższe ziarno spoza zasięgu (cel jest miejscem — nie znika, gdy ziarno zostanie zabrane
        // po drodze) i tam staje
        if (vac.go) {
          const ex = reg[VRX] - reg[VTX];
          const ez = reg[VRZ] - reg[VGZ];
          if (ex * ex + ez * ez > 144 && holdGrid.count > 0) { txv = reg[VRX]; tz = reg[VRZ]; } else vac.go = false;
          reg[VWAIT] = 0;
        } else if (holdBodies.count > 6 && reg[VWAIT] < T.restWait) reg[VWAIT] += h;
        else if (holdGrid.count > 0) {
          vac.resCol = nearestGrain(reg[VTX], reg[VGZ]);
          const i = vac.resCol % holdGrid.nx;
          const gx = holdGrid.x0 + (i + 0.5) * a;
          const gz = holdGrid.z0 + ((vac.resCol - i) / holdGrid.nx + 0.5) * a;
          const ex = gx - reg[VTX];
          const ez = gz - reg[VGZ];
          const reach = T.restR - 6;
          if (ex * ex + ez * ez > reach * reach) { vac.go = true; reg[VRX] = gx; reg[VRZ] = gz; }
        }
      }
    }
    const dz = tz - reg[VGZ];
    const dx = txv - reg[VTX];
    // Zbieranie RESZTEK jest jazdą PEŁZAJĄCĄ: dopóki pod dzwonem jest co zbierać, suwnica stoi albo sunie powoli.
    // Przejazd nad środek następnego pola idzie pełną prędkością, ze ssaniem po drodze (dzwon trzyma się nad ładunkiem).
    let creep = 1;
    if (docked && vac.on && vac.field >= NF) {
      reg[SMX] = reg[VTX]; reg[SMZ] = reg[VGZ];
      const near = grainsNear(T.creepR, T.creepN);
      creep = near >= T.creepN ? 0 : 1 - near / T.creepN;
    }
    const mz = T.gantrySpeed * h * creep;
    const mx = T.trolleySpeed * h * creep;
    const sz = Math.abs(dz) <= mz ? dz : dz > 0 ? mz : -mz;
    const sx = Math.abs(dx) <= mx ? dx : dx > 0 ? mx : -mx;
    reg[VGZ] += sz;
    reg[VTX] += sx;
    reg[VMVX] = sx / h;
    reg[VMVZ] = sz / h;
    const bx = reg[VTX];
    const bz = reg[VGZ];
    // --- dzwon: nad powierzchnią pod sobą (i tuż przed sobą w kierunku jazdy)
    let bellTarget = geo.bell.parkY;
    let lowEnough = false;
    const over = bx > holdGrid.x0 - 20 && bx < holdGrid.x1 + 20 && bz > holdGrid.z0 - 20 && bz < holdGrid.z1 + 20;
    if (docked && left > 0 && over) {
      reg[SMX] = bx; reg[SMZ] = bz;
      let top = surfaceMax(geo.bell.r + 3);
      if (reg[VMVX] !== 0 || reg[VMVZ] !== 0) {
        reg[SMX] = bx + reg[VMVX] * 0.15; reg[SMZ] = bz + reg[VMVZ] * 0.15;
        const t2 = surfaceMax(geo.bell.r + 3);
        if (t2 > top) top = t2;
      }
      bellTarget = top * hL + T.bellClear;
      lowEnough = reg[VBELL] <= bellTarget + 14;
    }
    const dy = bellTarget - reg[VBELL];
    const up = T.bellUp * h;
    const dn = T.bellDown * h;
    reg[VBELL] += dy > up ? up : dy < -dn ? -dn : dy;
    updatePipe();
    // --- ssanie
    vac.on = lowEnough;
    suck[SUCK.on] = lowEnough && !fast ? 1 : 0;
    suck[SUCK.x] = bx; suck[SUCK.y] = reg[VBELL] + geo.bell.throatH; suck[SUCK.z] = bz;
    let got = 0;
    if (lowEnough) {
      vac.sweep = vac.field >= NF;
      const Rp = vac.sweep || vac.wide ? T.restR : T.pickR;
      suck[SUCK.dInf] = Rp + T.suckReach;
      // odrywanie reguluje poziom cyklonu: im więcej ziaren czeka na śluzę (także z lawin, które wpadają do gardzieli
      // same), tym mniej dzwon odrywa; w równowadze oderwane + lawiny = wydatek śluzy. Tempo zmienia się płynnie.
      let budget = T.vacRate * (1 - (reg[PLAST] - reg[PTRAVEL] - reg[PIPELEN]) / (pipeGap * T.bufferMax));
      if (budget < 0) budget = 0; else if (budget > T.vacRate) budget = T.vacRate;
      reg[VBUD] += (budget - reg[VBUD]) * Math.min(1, h / T.liftSmooth);
      reg[VLIFT] += reg[VBUD] * h;
      const accMax = T.vacRate * h * 2 + 2;
      if (reg[VLIFT] > accMax) reg[VLIFT] = accMax;
      const wantN = Math.floor(reg[VLIFT]);
      if (wantN > 0) got = lift(Rp, wantN, vac.wide && !vac.sweep ? vac.field : -1);
    } else {
      vac.sweep = false;
      reg[VLIFT] = 0;
      reg[VBUD] = 0;
    }
    reg[VFLOW] += (got / h - reg[VFLOW]) * Math.min(1, h * 6);
  }

  // ------------------------------------------------------------------ krok
  function substep(h) {
    reg[TIME] += h;
    tick++;
    updateSpout();
    stepShip(h);
    stepVac(h);
    if (!fast) {
      holdBodies.substep(h);
      holdBodies.topple(T.toppleHold, 800);
    }
    stepPipe(h);
    stepGates(h);
    if (!fast) {
      bunkerBodies.substep(h);
      let budget = (bunkerBodies.cap - T.jetReserve - bunkerBodies.count) >> 3;
      if (budget > T.toppleBudget) budget = T.toppleBudget;
      if (budget > 0) bunkerBodies.topple(budget, T.toppleChecks);
    }
    stepBelt(h);
    stepFurnace(h);
  }
  /**
   * Krok symulacji o `dt` sekund (dzielony na podkroki 1/120 s, w trybie szybkim 1/60 s; reszta czasu przechodzi
   * do następnego wywołania). Zwraca liczbę wykonanych podkroków.
   */
  function step(dt) {
    if (!(dt > 0)) return 0;
    if (dt > T.maxStep) { stats.droppedTime += dt - T.maxStep; dt = T.maxStep; }
    holdBodies.beginStep();
    bunkerBodies.beginStep();
    reg[PTRAVEL0] = reg[PTRAVEL];
    reg[BTRAVEL0] = reg[BTRAVEL];
    const h = fast ? T.fastSubstep : T.substep;
    reg[ACC] += dt;
    const k = Math.floor(reg[ACC] / h + 1e-7);
    reg[ACC] -= k * h;
    if (reg[ACC] < 0) reg[ACC] = 0;
    for (let s = 0; s < k; s++) substep(h);
    stats.substeps += k;
    return k;
  }
  /** Przełącza tryb szybki; przy wejściu wszystkie ciała osiadają od razu (bilans bez zmian). */
  function setFast(on) {
    on = !!on;
    if (on === fast) return;
    fast = on;
    reg[ACC] = 0;
    if (fast) {
      holdBodies.settleAll();
      holdGrid.relax(1e9);
      bunkerBodies.settleAll();
      bunkerGrid.relax(1e9);
      suck[SUCK.on] = 0;
    }
  }

  // ------------------------------------------------------------------ liczniki
  const C = { loaded: 0, hold: 0, suction: 0, pipe: 0, air: 0, bunker: 0, belt: 0, furnace: 0, taken: 0, delivered: 0, live: 0 };
  /**
   * Liczniki całkowite (ziarna) na stan; ten sam obiekt przy każdym wywołaniu. `live` — zapas DOSTĘPNY zasuwom (część
   * `bunker` nad martwym zapasem; wartość z ostatniego przeliczenia, najwyżej 1/4 s wstecz).
   */
  function counters() {
    C.live = liveG;
    C.loaded = loaded;
    C.hold = holdGrid.count;
    C.suction = holdBodies.count;
    C.pipe = pCount;
    C.air = bunkerBodies.count;
    C.bunker = bunkerGrid.count;
    C.belt = beltCount;
    C.furnace = furnace;
    C.taken = taken;
    C.delivered = delivered;
    return C;
  }
  /** Bilans: weszło − (ładownia + ssanie + rura + lot + zasiek + taśma + do pieca + wydane). Ma być 0. */
  function balance() {
    return loaded - (holdGrid.count + holdBodies.count + pCount + bunkerBodies.count + bunkerGrid.count + beltCount + furnace + taken);
  }
  /** Masa zasieku [t] (krata; odpowiednik `stock[i]` procesu huty) — razem z martwym zapasem. */
  const stock = () => bunkerGrid.count / GRAIN.perTon;
  /** Masa zasieku DOSTĘPNA piecowi [t]: tyle wypłynie zasuwami bez dosypywania (pełny przegląd kraty). */
  const liveStock = () => reachable() / GRAIN.perTon;
  /** Masa w rurze, locie i zasieku [t] (odpowiednik `stock + pipeMass + airMass` w `audit()` huty). */
  const massInside = () => (pCount + bunkerBodies.count + bunkerGrid.count) / GRAIN.perTon;
  const moving = () => holdBodies.count + bunkerBodies.count;

  // ------------------------------------------------------------------ dane dla obrazu
  const segBasis = new Float64Array((PIPE_POINTS - 1) * 9);
  function pipeBasis() {
    for (let s = 0; s < PIPE_POINTS - 1; s++) {
      let tx = pipePts[s * 3 + 3] - pipePts[s * 3];
      let ty = pipePts[s * 3 + 4] - pipePts[s * 3 + 1];
      let tz = pipePts[s * 3 + 5] - pipePts[s * 3 + 2];
      const l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      tx /= l; ty /= l; tz /= l;
      // n1 = t × Y (odcinek pionowy: X), n2 = t × n1
      let n1x = -tz;
      let n1y = 0;
      let n1z = tx;
      const nl = Math.sqrt(n1x * n1x + n1z * n1z);
      if (nl < 1e-4) { n1x = 1; n1z = 0; } else { n1x /= nl; n1z /= nl; }
      const o = s * 9;
      segBasis[o] = tx; segBasis[o + 1] = ty; segBasis[o + 2] = tz;
      segBasis[o + 3] = n1x; segBasis[o + 4] = n1y; segBasis[o + 5] = n1z;
      segBasis[o + 6] = ty * n1z - tz * n1y; segBasis[o + 7] = tz * n1x - tx * n1z; segBasis[o + 8] = tx * n1y - ty * n1x;
    }
  }
  const windows = geo.pipe.windows;
  function inWindow(seg, dist) {
    for (let w = 0; w < windows.length; w++) { const W = windows[w]; if (W.seg === seg && dist >= W.from && dist <= W.to) return true; }
    return false;
  }
  // STRUGA W ŚWIETLE RURY: promień strugi na odcinku = światło narysowanej rury − największa bryłka rudy − 1 j.
  // (ziarno w oknie nie wychodzi poza rurę ani poza pręty klatki). Odcinki nad pokładem (y > 116) rysunek ściska
  // w pionie × 0,42 razem ze środkiem ziarna, ale bryłki nie — składowa pionowa przesunięcia ma tam własną granicę.
  const pipeLat = new Float64Array(PIPE_POINTS - 1);
  const pipeVk = new Float64Array(PIPE_POINTS - 1);
  {
    const gmax = grainHalfMax(ore);
    for (let s = 0; s < PIPE_POINTS - 1; s++) {
      const light = geo.pipe.light[s];
      let lat = light - gmax - 1;
      if (lat > 24) lat = 24; else if (lat < 1) lat = 1;
      let vert = (0.42 * light - 1.6 - gmax) / 0.42;
      if (vert > lat) vert = lat; else if (vert < 1) vert = 1;
      pipeLat[s] = lat;
      pipeVk[s] = vert / lat;
    }
  }
  const pipeP = new Float64Array(4);         // punkt ziarna (0–2) i droga od wylotu na wejściu (3)
  /**
   * Punkt ziarna o ziarnie przekroju `sd` na drodze `pipeP[3]` od wylotu → `pipeP[0…2]`; zwraca numer odcinka.
   * `seg` ≥ 0 wymusza odcinek (punkt na przedłużeniu jego osi — pozycja z początku kroku nie skacze na kolanie rury).
   * Droga wchodzi przez tablicę: argument ułamkowy niewklejonej funkcji alokuje liczbę na stercie.
   */
  function pipePoint(sd, seg) {
    const r = pipeP[3];
    let s = seg;
    if (s < 0) { s = 0; while (s < PIPE_POINTS - 2 && pipeCum[s + 1] < r) s++; }
    const along = r - pipeCum[s];
    const rad = (0.25 + 0.75 * (sd & 15) / 15) * pipeLat[s];
    const ph = (sd >>> 4) * 0.39269908169872414 + r * 0.021;
    const cp = Math.cos(ph) * rad;
    const sp = Math.sin(ph) * rad;
    const o = s * 9;
    pipeP[0] = pipePts[s * 3] + segBasis[o] * along + segBasis[o + 3] * cp + segBasis[o + 6] * sp;
    pipeP[1] = pipePts[s * 3 + 1] + segBasis[o + 1] * along + (segBasis[o + 4] * cp + segBasis[o + 7] * sp) * pipeVk[s];
    pipeP[2] = pipePts[s * 3 + 2] + segBasis[o + 2] * along + segBasis[o + 5] * cp + segBasis[o + 8] * sp;
    return s;
  }
  /**
   * Ziarna w rurze: rekordy 12 × f32 jak ciała (rodzaj 3). `onlyWindows` — tylko ziarna w odcinkach oszklonych /
   * klatkowych. Pozycja „z początku kroku” to ten sam punkt przekroju cofnięty o drogę kroku po osi tego samego
   * odcinka, z fazą wiru dla tamtej drogi — przy obrazie szybszym niż krok ziarno jedzie spiralą płynnie, bez skoku
   * w poprzek na granicy kroków.
   * Zwraca liczbę zapisanych ziaren.
   */
  function writePipe(out, at, onlyWindows) {
    pipeBasis();
    let w = at * MOVING_STRIDE;
    const lim = out.length - MOVING_STRIDE;
    const back = reg[PTRAVEL] - reg[PTRAVEL0];
    const len = reg[PIPELEN];
    let k = 0;
    for (let q = 0; q < pCount && w <= lim; q++) {
      const idx = (pHead + q) & PMASK;
      let r = pR[idx] - reg[PTRAVEL];
      if (r < 0) r = 0; else if (r > len) r = len;
      const sd = pSeed[idx];
      pipeP[3] = r;
      const s = pipePoint(sd, -1);
      if (onlyWindows && !inWindow(s, r - pipeCum[s])) continue;
      out[w] = pipeP[0]; out[w + 1] = pipeP[1]; out[w + 2] = pipeP[2];
      pipeP[3] = r + back;
      pipePoint(sd, s);
      out[w + 3] = pipeP[0]; out[w + 4] = pipeP[1]; out[w + 5] = pipeP[2];
      const ang = r * 0.07 + sd;
      const sn = Math.sin(ang);
      const ax = ((sd * 37) & 255) / 127.5 - 1;
      const ay = ((sd * 91) & 255) / 127.5 - 1;
      const az = ((sd * 173) & 255) / 127.5 - 1;
      const al = sn / (Math.sqrt(ax * ax + ay * ay + az * az) || 1);
      out[w + 6] = ax * al; out[w + 7] = ay * al; out[w + 8] = az * al; out[w + 9] = Math.cos(ang);
      out[w + 10] = pTrait[idx];
      out[w + 11] = 3;
      w += MOVING_STRIDE;
      k++;
    }
    return k;
  }
  // taśma: tor z zestawu (`kit/tasmociag.js`) — punkt przekroju z (droga po taśmie, bok, wysokość nad taśmą)
  const beltTrack = geo.belt.track;
  const beltIn = new Float64Array(3);            // wejście `pointFrom`: droga, bok, wysokość (przez tablicę — bez alokacji)
  /**
   * Ziarna na taśmie: rekordy 12 × f32 (rodzaj 4). Ziarno leży w przekroju taśmy (do 9 w rzędzie, 4 warstwy) i jedzie
   * z komórką taśmy PO TORZE — także po łuku; miejsce w poprzek i warstwę ma stałe od zasuwy do galerii pieca.
   * Zwraca liczbę zapisanych ziaren. `coords` (testy): 4 liczby na ziarno w tej samej kolejności — numer ziarna
   * (stały, póki ziarno jedzie taśmą), droga po taśmie, bok, wysokość nad taśmą.
   */
  function writeBelt(out, at, coords = null) {
    let w = at * MOVING_STRIDE;
    const lim = out.length - MOVING_STRIDE;
    const back = reg[BTRAVEL] - reg[BTRAVEL0];
    let k = 0;
    const jLow = Math.ceil(-reg[BTRAVEL] / beltCell);
    for (let J = beltHead; J >= jLow; J--) {
      const m = ringCell(J);
      const cnt = bCount[m];
      if (cnt === 0) continue;
      const sBase = J * beltCell + reg[BTRAVEL] + beltCell * 0.5;
      for (let i = 0; i < cnt && w <= lim; i++) {
        const tr = bTrait[m * SLOTS + i];
        const hsh = hash2(J * 32 + i, tr);
        const s = sBase + ((hsh & 255) / 255 - 0.5) * 2.4;
        const lat = slotLat[i] * a + (((hsh >>> 8) & 255) / 255 - 0.5) * 1.6;
        const hgt = 3 + slotLay[i] * hL;
        // pozycja bieżąca i z początku kroku: ten sam punkt przekroju, droga cofnięta o przejazd taśmy w kroku
        beltIn[0] = s; beltIn[1] = lat; beltIn[2] = hgt;
        beltTrack.pointFrom(beltIn, out, w);
        beltIn[0] = s - back;
        beltTrack.pointFrom(beltIn, out, w + 3);
        if (coords !== null) { const q = k * 4; coords[q] = J * 32 + i; coords[q + 1] = s; coords[q + 2] = lat; coords[q + 3] = hgt; }
        const qa = ((hsh >>> 16) & 255) - 127.5;
        const qb = (hsh >>> 24) - 127.5;
        const qc = ((hsh >>> 4) & 255) - 127.5;
        const qd = ((hsh >>> 12) & 255) - 127.5;
        const ql = 1 / Math.sqrt(qa * qa + qb * qb + qc * qc + qd * qd);
        out[w + 6] = qa * ql; out[w + 7] = qb * ql; out[w + 8] = qc * ql; out[w + 9] = qd * ql;
        out[w + 10] = tr;
        out[w + 11] = BELT_KIND;
        w += MOVING_STRIDE;
        k++;
      }
    }
    return k;
  }
  /** Zdarzenia pyłu od ostatniego wywołania: 5 × f32 (x, y, z, siła 0…1, rodzaj EVENT). Zwraca ich liczbę i czyści bufor. */
  function drainEvents(out) {
    const k = Math.min(ev.n, Math.floor(out.length / EVENT_STRIDE));
    for (let i = 0; i < k * EVENT_STRIDE; i++) out[i] = evBuf[i];
    ev.n = 0;
    return k;
  }
  /**
   * Pusta migawka do wielokrotnego użycia (bufory na największy możliwy stan):
   *   moving — rekordy 12 × f32 ruchomych ziaren po kolei: ciała ładowni (nHold), ciała zasieku (nBunker), ziarna
   *            w rurze (nPipe), ziarna na taśmie (nBelt);
   *   events / nEvents — zdarzenia pyłu (5 × f32); state, counters — układ STATE i COUNTER;
   *   hold, bunker — zmiany krat: `all` = cała krata (wtedy `rec` to rekordy wszystkich kolumn po kolei), inaczej
   *            `count` kolumn o indeksach `cols[i]` i rekordach `rec[i × 8 … i × 8 + 7]`.
   */
  function createSnapshot() {
    const beltCap = (Math.ceil(beltLen / beltCell) + 2) * SLOTS;
    const gridPart = (g) => ({ all: false, count: 0, cols: new Int32Array(g.N), rec: new Uint32Array(g.N * REC_WORDS) });
    return {
      moving: new Float32Array((T.bodiesHold + T.bodiesBunker + PCAP + beltCap) * MOVING_STRIDE),
      nHold: 0, nBunker: 0, nPipe: 0, nBelt: 0,
      events: new Float32Array(EV_CAP * EVENT_STRIDE), nEvents: 0,
      state: new Float64Array(STATE.size), counters: new Float64Array(COUNTER.size),
      hold: gridPart(holdGrid), bunker: gridPart(bunkerGrid),
      ship: new Float64Array(SHIP_POSE.size)
    };
  }
  /**
   * Poza statku (układ SHIP_POSE) → `out`. Pas dokowy: z manewru (położenie, kurs, prędkości, przyspieszenia, etap);
   * dawne podejście: środek kadłuba na osi toru przesunięty o `shipOff` po z, kurs −π/2 (prędkości 0).
   */
  function writeShipPose(out) {
    if (path) {
      for (let k = 0; k < SHIP_POSE.size; k++) out[k] = pose[k];
      out[SHIP_POSE.mode] = 1;
      out[SHIP_POSE.lane] = sreg[SR_WANT];
    } else {
      out.fill(0);
      out[SHIP_POSE.z] = geo.berthZ + reg[SHOFF];
      out[SHIP_POSE.heading] = -PI / 2;
      out[SHIP_POSE.mode] = 0;
    }
    out[SHIP_POSE.state] = ship.state;
    out[SHIP_POSE.visible] = ship.state === AWAY ? 0 : 1;
    return out;
  }
  function snapGrid(g, part) {
    const k = g.flushRender();
    if (k < 0) { part.all = true; part.count = g.N; part.rec.set(g.rec); return; }
    part.all = false;
    part.count = k;
    const list = g.packList;
    const src = g.rec;
    const dst = part.rec;
    for (let q = 0; q < k; q++) {
      const c = list[q];
      part.cols[q] = c;
      const so = c * REC_WORDS;
      const dq = q * REC_WORDS;
      dst[dq] = src[so]; dst[dq + 1] = src[so + 1]; dst[dq + 2] = src[so + 2]; dst[dq + 3] = src[so + 3];
      dst[dq + 4] = src[so + 4]; dst[dq + 5] = src[so + 5]; dst[dq + 6] = src[so + 6]; dst[dq + 7] = src[so + 7];
    }
  }
  /**
   * MIGAWKA dla obrazu: wypełnia `snap` (z `createSnapshot()`) całym stanem do narysowania klatki — ruchome ziarna
   * (ciała z pozycją bieżącą i z początku kroku, rura, taśma), zmienione kolumny obu krat (z cieniowaniem), zdarzenia
   * pyłu od poprzedniej migawki, stan maszyn i liczniki. `pipeWindows` — z rury tylko ziarna w oknach. Zwraca `snap`.
   */
  function snapshot(snap, pipeWindows) {
    const m = snap.moving;
    snap.nHold = holdBodies.write(m, 0);
    snap.nBunker = bunkerBodies.write(m, snap.nHold);
    snap.nPipe = writePipe(m, snap.nHold + snap.nBunker, pipeWindows !== false);
    snap.nBelt = writeBelt(m, snap.nHold + snap.nBunker + snap.nPipe);
    snap.nEvents = drainEvents(snap.events);
    snapGrid(holdGrid, snap.hold);
    snapGrid(bunkerGrid, snap.bunker);
    const st = snap.state;
    st[STATE.time] = reg[TIME]; st[STATE.tick] = tick; st[STATE.fast] = fast ? 1 : 0;
    st[STATE.ship] = ship.state; st[STATE.shipOff] = reg[SHOFF]; st[STATE.trips] = ship.trips; st[STATE.unloadTime] = reg[SHUTIME];
    st[STATE.gantryZ] = reg[VGZ]; st[STATE.trolleyX] = reg[VTX]; st[STATE.bellY] = reg[VBELL];
    st[STATE.vacOn] = vac.on ? 1 : 0; st[STATE.sweep] = vac.sweep ? 1 : 0; st[STATE.field] = vac.field; st[STATE.vacFlow] = reg[VFLOW];
    st[STATE.spoutYaw] = reg[YAW]; st[STATE.spoutFlow] = reg[FLOW];
    st[STATE.beltTravel] = reg[BTRAVEL]; st[STATE.beltRun] = beltRun ? 1 : 0;
    st[STATE.want] = want; st[STATE.furnaceTimer] = reg[FTIMER]; st[STATE.calls] = fCalls;
    for (let k = 0; k < NG; k++) st[STATE.gate0 + k] = gateOpen[k];
    st[STATE.jetX] = jd[0]; st[STATE.jetY] = jd[1]; st[STATE.jetZ] = jd[2];
    const cn = snap.counters;
    cn[COUNTER.loaded] = loaded; cn[COUNTER.hold] = holdGrid.count; cn[COUNTER.suction] = holdBodies.count; cn[COUNTER.pipe] = pCount;
    cn[COUNTER.air] = bunkerBodies.count; cn[COUNTER.bunker] = bunkerGrid.count; cn[COUNTER.belt] = beltCount;
    cn[COUNTER.furnace] = furnace; cn[COUNTER.taken] = taken; cn[COUNTER.delivered] = delivered; cn[COUNTER.live] = liveG;
    if (snap.ship) writeShipPose(snap.ship);
    return snap;
  }
  /** Kierunek ku słońcu (układ stanowiska) dla cienia własnego obu krat. */
  function setSun(x, y, z) { holdGrid.setSun(x, y, z); bunkerGrid.setSun(x, y, z); }

  const S = {
    time: 0, tick: 0, fast: false, ore: ore.index,
    ship: { state: 'away', code: 0, off: 0, t: 0, trips: 0, unloadTime: 0, pose: new Float64Array(SHIP_POSE.size), lane: 0, leg: 0 },
    vac: { gz: 0, tx: 0, bellY: 0, on: false, sweep: false, field: 0, flow: 0, throatY: 0 },
    spout: { yaw: 0, flow: 0, dir: jd },
    gates: gateOpen,
    belt: { travel: 0, run: false },
    furnace: { want: 0, timer: 0, calls: 0, dry: 0, live: 0 }
  };
  /**
   * Stan maszyn dla obrazu (ten sam obiekt przy każdym wywołaniu): statek (`off` — przesunięcie po z; krata ładowni
   * i statek rysują się z tym przesunięciem), suwnica `gz`, wózek `tx`, krawędź dzwonu `bellY`, zasuwy 0…1, wylot.
   */
  function state() {
    S.time = reg[TIME]; S.tick = tick; S.fast = fast;
    S.ship.state = SHIP_STATES[ship.state]; S.ship.code = ship.state; S.ship.off = reg[SHOFF]; S.ship.t = reg[SHT]; S.ship.trips = ship.trips; S.ship.unloadTime = reg[SHUTIME];
    writeShipPose(S.ship.pose); S.ship.lane = S.ship.pose[SHIP_POSE.lane]; S.ship.leg = S.ship.pose[SHIP_POSE.leg];
    S.vac.gz = reg[VGZ]; S.vac.tx = reg[VTX]; S.vac.bellY = reg[VBELL]; S.vac.on = vac.on; S.vac.sweep = vac.sweep; S.vac.field = vac.field; S.vac.flow = reg[VFLOW]; S.vac.throatY = reg[VBELL] + geo.bell.throatH;
    S.spout.yaw = reg[YAW]; S.spout.flow = reg[FLOW];
    S.belt.travel = reg[BTRAVEL]; S.belt.run = beltRun;
    S.furnace.want = want; S.furnace.timer = reg[FTIMER]; S.furnace.calls = fCalls; S.furnace.dry = reg[GATEDRY]; S.furnace.live = liveG;
    return S;
  }

  // ------------------------------------------------------------------ skrót stanu (powtarzalność)
  const u32 = (fa) => new Uint32Array(fa.buffer, fa.byteOffset, fa.byteLength >> 2);
  const viewsOf = (b) => [b.px, b.py, b.pz, b.vx, b.vy, b.vz, b.wx, b.wy, b.wz, b.q0, b.q1, b.q2, b.q3].map(u32);
  const hv = viewsOf(holdBodies);
  const bv = viewsOf(bunkerBodies);
  const regBits = u32(reg);
  const gateBits = u32(gateOpen);
  const pipeBits = u32(pR);
  const sregBits = u32(sreg);
  const poseBits = u32(pose);
  /**
   * Skrót stanu symulacji (FNV-1a, 32 bity): liczniki, losowość, WSZYSTKIE rejestry zmiennoprzecinkowe (bit w bit),
   * statek, ssawa, zasuwy, obie kraty (wysokości, cechy ziaren w stosach, zdjęte z dołu, przesunięcia i obroty
   * wierzchnich ziaren), ciała (pozycje, prędkości, obroty, cechy, flagi, wiek), rura (cechy, ziarna przekroju, drogi),
   * taśma (komórki z cechami). Poza skrótem zostają tylko pola pomocnicze ciał bez wpływu na obraz w tej chwili
   * (liczniki spoczynku i rozpędu) — wpływają na dalszy przebieg, więc rozjazd wychodzi w kolejnym skrócie.
   */
  function hash() {
    let h = 2166136261;
    const mix = (v) => { h = Math.imul(h ^ (v >>> 0), 16777619); };
    mix(tick); mix(rng[0]); mix(loaded); mix(delivered); mix(furnace); mix(taken); mix(pCount); mix(pHead); mix(beltCount); mix(beltHead); mix(want);
    mix(ship.state); mix(ship.trips); mix(shipSerial); mix(gateTurn); mix(fCalls);
    mix(vac.field); mix(vac.resCol); mix((vac.on ? 1 : 0) | (vac.sweep ? 2 : 0) | (beltRun ? 4 : 0) | (fast ? 8 : 0) | (vac.wide ? 16 : 0) | (vac.go ? 32 : 0));
    for (let q = 0; q < regBits.length; q++) mix(regBits[q]);
    for (let q = 0; q < gateBits.length; q++) mix(gateBits[q]);
    for (const g of [holdGrid, bunkerGrid]) {
      mix(g.count);
      const nn = g.n;
      const LM = g.LMAX;
      for (let c = 0; c < g.N; c++) {
        const k = nn[c];
        if (k === 0) continue;
        mix(c * 131 + k);
        mix(g.drop[c]);
        const b0 = g.bot[c];
        for (let q = 0; q < k; q++) mix(g.stack[c * LM + ((b0 + q) & (LM - 1))]);
        for (let q = 0; q < 9; q++) mix(g.topOff[c * 9 + q]);
        for (let q = 0; q < 12; q++) mix(g.topQuat[c * 12 + q]);
      }
    }
    const bodies = [holdBodies, bunkerBodies];
    const views = [hv, bv];
    for (let s = 0; s < 2; s++) {
      const B = bodies[s];
      const cnt = B.count;
      mix(cnt);
      for (let p = 0; p < cnt; p++) {
        for (let q = 0; q < 13; q++) mix(views[s][q][p]);
        mix(B.trait[p] | (B.flags[p] << 8) | (B.age[p] << 16));
      }
    }
    for (let q = 0; q < pCount; q++) { const idx = (pHead + q) & PMASK; mix(pTrait[idx] | (pSeed[idx] << 8)); mix(pipeBits[idx * 2]); mix(pipeBits[idx * 2 + 1]); }
    for (let m = 0; m < BELT_M; m++) {
      const k = bCount[m];
      if (k === 0) continue;
      mix(m * 37 + k);
      for (let q = 0; q < k; q++) mix(bTrait[m * SLOTS + q]);
    }
    // (kompleks) wylot i zator — tylko gdy włączone: skrót stanowiska z opcjami domyślnymi bez zmian
    if (outlet) { mix(outHead | (hold ? 1 << 30 : 0)); for (let q = 0; q < furnace; q++) mix(outTr[(outHead + q) & OUT_MASK]); }
    // (bateria) pas dokowy — tylko gdy włączony
    if (path) { for (let q = 0; q < sregBits.length; q++) mix(sregBits[q]); for (let q = 0; q < poseBits.length; q++) mix(poseBits[q]); }
    return h >>> 0;
  }

  // ------------------------------------------------------------------ rozbieg i stan startowy
  function prewarm(stockT) {
    const stockG = tonsToGrains(stockT);
    if (stockG <= 0) return;
    const wasFast = fast;
    fast = true;
    // kopiec z rozbiegu ma kąt jak usypany ciałami (nieco poniżej granicy reguły) — inaczej pierwsza struga
    // zaczynałaby od lawiny na całym stoku
    bunkerGrid.setRule(Math.tan((ore.ruleAngle - PREWARM_SLACK) * Math.PI / 180));
    const chargeG = Math.min(tonsToGrains(T.charge), stockG >> 1);
    const total = stockG + chargeG;
    // zasyp przez wylot w tempie ssawy (klapa wylotu waha się jak w pracy); odcień zmienia się co „statek”
    for (let i = 0; i < total; i++) {
      reg[TIME] += 1 / T.spoutRate;
      if ((i & 15) === 0) updateSpout();
      const batch = (i / loadG) | 0;
      const tint = ((hash2(batch * 7 + 11, seed0) >>> 0) % 5) - 2;
      emitFast(traitFromHash(hash2(i, seed0 ^ 0xA5A5), tint));
      if ((i & 63) === 63) bunkerGrid.relax(1e9);
    }
    bunkerGrid.relax(1e9);
    loaded += total;
    // jeden wsad pieca: krater nad zasuwami (to, co dojechało do galerii, jest od razu wydane)
    want += chargeG;
    const h = T.fastSubstep;
    for (let s = 0; s < 3600 && (want > 0 || beltCount > 0); s++) {
      stepGates(h);
      stepBelt(h);
      if (reg[GATEDRY] > 2) { want = 0; }
    }
    want = 0;
    for (let k = 0; k < NG; k++) gateOpen[k] = 0;
    bunkerGrid.setRule(tanRule);
    taken += furnace;
    furnace = 0;
    reg[TIME] = 0;
    reg[GATEDRY] = 0;
    reg[GATEACC] = 0;
    stats.released = 0; stats.arrived = 0; stats.emitted = 0;
    ev.n = 0; ev.dropped = 0;
    fast = wasFast;
  }

  updateSpout();
  updatePipe();
  if (opts.prewarm !== false) prewarm(opts.initialStock === undefined ? ore.initialStock : opts.initialStock);
  if ((opts.start || 'dock') === 'dock') {
    loadShip();
    ship.state = DOCK;
    reg[SHOFF] = 0;
    ship.trips = 1;
    reg[SHUSTART] = 0;
    reg[VGZ] = fields[0].z;
    reg[VTX] = fields[0].x;
  } else {
    reg[SHTIMER] = opts.shipDelay === undefined ? 0 : opts.shipDelay;
    if (path) { reg[SHOFF] = 0; evalShipManeuver(manOut.seg, manOut.n, P5out, manOut.total, shipEv, pose); }
  }
  updateSpout();
  updatePipe();
  reachable();                       // licznik zapasu dostępnego od pierwszej migawki
  /** Plan ruchu po pasie rodzaju `kind` (LANE.in / LANE.out): rezerwacja (wiersze RES_W), czas, etapy, odcinki. */
  const lanePlanOf = (kind) => {
    if (!path) return null;
    const m = kind === LANE.in ? manIn : manOut;
    return { kind, rows: kind === LANE.in ? resIn : resOut, n: (kind === LANE.in ? resIn : resOut).length / RES_W, total: m.total, legs: m.legs, limits: m.limits, seg: m.seg, segN: m.n };
  };
  const planIn = lanePlanOf(LANE.in);
  const planOut = lanePlanOf(LANE.out);

  return {
    ore, geo, TUNE: T, seed: seed0,
    grids: { hold: holdGrid, bunker: bunkerGrid },
    bodies: { hold: holdBodies, bunker: bunkerBodies },
    stats,
    get fast() { return fast; },
    get time() { return reg[TIME]; },
    get tick() { return tick; },
    get shipState() { return SHIP_STATES[ship.state]; },
    get unloadTime() { return reg[SHUTIME]; },
    get eventsDropped() { return ev.dropped; },
    /** (kompleks) zator taśmy i zamówione, jeszcze niewypuszczone ziarna wsadu. */
    get hold() { return hold; },
    get want() { return want; },
    get gatesDry() { return reg[GATEDRY]; },
    /** (bateria, `shipPath`) zgłoszenie pasa (LANE: 0 nic, 1 podejście, 2 odjazd), zgoda na nie, trwający manewr, czekanie. */
    get wantsLane() { return sreg[SR_WANT]; },
    get laneGranted() { return sreg[SR_GRANT] === 1; },
    get laneActive() { return sreg[SR_KIND]; },
    get laneWait() { return { total: sreg[SR_WAIT], max: sreg[SR_WAITMAX], since: sreg[SR_WANT] !== LANE.none ? reg[TIME] - sreg[SR_REQT] : 0 }; },
    /** Plan ruchu po pasie (rezerwacja od chwili zgody, czas, etapy) — `lanePlan(LANE.in)` / `lanePlan(LANE.out)`; bez pasa null. */
    lanePlan: (kind) => (kind === LANE.in ? planIn : kind === LANE.out ? planOut : null),
    grantLane,
    /** Poza statku (SHIP_POSE) → `out` (Float64Array(SHIP_POSE.size)). */
    shipPose: (out = new Float64Array(SHIP_POSE.size)) => writeShipPose(out),
    shipTune: shipT,
    loadShip, callShip, roomForShip, step, setFast, order, take, drainOutlet, setHold,
    counters, balance, stock, liveStock, reachable, massInside, moving,
    state, setSun, writePipe, writeBelt, drainEvents, createSnapshot, snapshot, hash,
    /** Punkty rury (9 × xyz od wylotu do gardzieli) i droga od wylotu do punktu k — dla rysunku rury ruchomej. */
    pipe: { pts: pipePts, cum: pipeCum, get length() { return reg[PIPELEN]; }, get count() { return pCount; } },
    belt: { get count() { return beltCount; }, get travel() { return reg[BTRAVEL]; } }
  };
}
