// NOWA GRA (krok 5) — MÓZG NPC (moduł czysty rdzenia: bez three, DOM i okna; worker, takt 10 Hz).
//
// DECYZJE Z `src/ai/capitalAI.js` (mózg pancernika bez szyku: `aiBattleship` → `engageTarget`) przez warstwę decyzji
// `src/ai/capitalAiTuning.js` — ta sama osobowość (`AI_PERSONALITIES`), dystans bojowy z baterii głównej
// (`resolveCapitalIdealRange`: mediana skutecznych zasięgów broni `main` × osobowość, podłoga z promieni), pasmo
// trzymania (`resolveHoldRange`: podejdź / stój / cofnij się), presja (`updateCombatPressure`: odwrót przy uszkodzonym
// kadłubie z histerezą), punkt trzymania na KOTWICZONYM namiarze z zygzakiem (`computeHoldPoint`), prędkość punktu =
// prędkość celu poza pasmem trzymania, kurs bojowy z liczby dział (`resolveWeaponFacingBias` / `resolveCombatFacing`).
// Samego `capitalAI.js` rdzeń nie importuje: 69 odwołań do `window` i klej starej gry (audyt
// `docs/nowa-gra/AUDYT-ai-2026-12-13.md` § 0) — tu jest ten sam algorytm na „świecie AI” z okrętów sceny (adapter `npc`).
// Różnice wobec starej gry: kurs bojowy liczy łuki wież 3D (linia ognia przez własny kadłub na mapie wysokości
// modelu, nie łuk gniazda sprite'a); wysokość — cel + `nadCelem` (regulator pionu w pilocie); losowość z `prng` okrętu.
//
// WYBÓR CELU (dawne `aiPickTarget` z `index.html`): najbliższy działający okręt WROGIEJ strony w zasięgu wykrycia (3D,
// pozy kroku fizyki); gracz w skoku jest niewidoczny, w ręcznym hipercruise pozostaje celem. Cel znika z wykrycia → `pamiec` s lotu na
// ostatnie miejsce, potem okręt staje (nie ściga w nieskończoność).
// OGIEŃ: cel okrętu = punkt na kadłubie celu w JEGO ramie M (wieże celują z wyprzedzeniem — `walka.js`), odsunięty o błąd
// celności (nowy co serię); grupy broni w zasięgu (wieża i tak strzela tylko w swoim — `W.tylkoWZasiegu`), seria i przerwa
// z agresji, rakiety od `rakietyOd` j.
import { AI_PERSONALITIES, AI_EFFECTIVE_TIME_OF_FLIGHT, resolveCapitalIdealRange, resolveHoldRange, updateCombatPressure } from '../../ai/capitalAiTuning.js';
import { AI_OKRETOW, AI_CELNOSC, AI_AGRESJA } from '../../data/aiOkretow.js';
import { powerSignatureMul } from '../../game/shipPower.js';
import { wiezeModelu } from '../walka/gniazda.js';
import { GRUPY, RODZAJ, RODZINY_WIEZ, bronOkretu } from '../walka/bronie.js';
import { MODELE_SZKIELETU } from '../modele.js';
import { duchSceny, wylotLufy } from '../walka/walka.js';
import { liniaPrzezKadlub } from '../walka/celowanie.js';
import { wrogie } from './strony.js';
import { punktSrodkaKadluba } from '../walka/automat.js';
import { eskortuj, odstepWSzyku, ominKadluby } from '../wezwania/eskorta.js';
import { ogladajRing } from './ring.js';
import { poziomOkretu } from '../poziom.js';

const TWO_PI = Math.PI * 2;
const zawin = (a) => { a %= TWO_PI; if (a > Math.PI) a -= TWO_PI; else if (a < -Math.PI) a += TWO_PI; return a; };

/** Tryby mózgu (migawka, HUD). */
export const TRYB_AI = Object.freeze({ WYL: 0, CZUWA: 1, PODEJSCIE: 2, TRZYMA: 3, ODWROT: 4, POSCIG: 5, WRAK: 6 });
export const NAZWY_TRYBOW = Object.freeze(['wył.', 'czuwa', 'podejście', 'trzyma dystans', 'odwrót', 'pościg (pamięć)', 'wrak']);

// ------------------------------------------------------------------------------------------------- dane modelu (raz)

/** Kurs bojowy z wież (raz na model): kąt celu od dziobu z największą liczbą dział głównych z czystą linią ognia. */
const KROK_BURTY = 5 * Math.PI / 180, BOW_PREF = 0.75;
/** Cel próbny stoi co najmniej tyle [j.] od środka okrętu, a od superkapitału dwa jego promienie, żeby nie wypadł w kadłubie. */
const DYSTANS_PROBY = 2500;
/** Okręt liczący siłę ognia (`kursOgnia` w rejestrze) celuje z odległości, z której naprawdę walczy: z bliska jego dziób zasłania ciężkie kule. */
const DYSTANS_SILY = 4000;
/** Obrażenia na sekundę jednej wieży z całego cyklu: ładowanie, seria wiązki, przeładowanie. */
const silaWiezy = (id) => { const B = bronOkretu(id); return B.obrazenia * B.lufy * B.salwa / (B.ladowanie + (B.salwa - 1) * B.odstepSalwy + B.przeladowanie); };
export function burtyModelu(d) {
  if (d._aiBurty) return d._aiBurty;
  const naSile = MODELE_SZKIELETU[d.klucz]?.kursOgnia === 'sila';
  const wieze = wiezeModelu(d), m = d.mapa, proba = Math.max(naSile ? DYSTANS_SILY : DYSTANS_PROBY, 2 * d.promien);
  const osie = [1, 0, 0, 0, 1, 0, 0, 0, 1], wylot = [0, 0, 0], kierunek = [0, 0, 0];
  // Przy tej samej liczbie wież wybieramy burtę z większą liczbą ciężkich baterii.
  const pole = (beta) => {
    // Wszystkie wieże zbiegają się na jednym celu. Pilot trzyma okręt nad nim.
    const x = Math.cos(beta) * proba, y = Math.sin(beta) * proba, z = -AI_OKRETOW.nadCelem;
    let n = 0, baterie = 0, sila = 0;
    for (const w of wieze) {
      if (w.grupa !== GRUPY.DZIALA && w.grupa !== GRUPY.BATERIA) continue;
      const R = RODZINY_WIEZ[w.rodzina];
      if (R) {
        const g = w.gora, O = w.osie;
        let dx = x - w.p[0], dy = (y - w.p[1]) * g, dz = (z - w.p[2]) * g;
        if (O) {
          // mocowanie pochylone: punkt w układzie mocowania (Oᵀ · d)
          const ex = x - w.p[0], ey = y - w.p[1], ez = z - w.p[2];
          dx = O[0] * ex + O[3] * ey + O[6] * ez; dy = O[1] * ex + O[4] * ey + O[7] * ez; dz = O[2] * ex + O[5] * ey + O[8] * ez;
        }
        const h = Math.max(1, Math.sqrt(dx * dx + dy * dy) - R.t[0] * w.skala);
        const pitch = Math.atan2(dz - R.t[1] * w.skala, h);
        if (pitch < R.katMin || pitch > R.katMax) continue;
        // Ta sama lufa co w kontroli przed spustem w Walka._wieze, w ramie nieuszkodzonego modelu.
        osie[4] = osie[8] = g;
        wylotLufy(w, Math.atan2(dy, dx), pitch, 0, w.p, O || osie, wylot, kierunek);
        if (m && liniaPrzezKadlub(m, wylot[0], wylot[1], wylot[2], x, y, z)) continue;
      }
      n++;
      if (naSile) sila += silaWiezy(w.bron);
      if (w.grupa === GRUPY.BATERIA) baterie++;
    }
    return { n, baterie, sila: naSile ? Math.round(sila) : n };
  };
  let best = 0, bestN = -1, bestB = 0, bestS = -1, bow = 0, bowS = 0;
  for (let k = 0; k <= 72; k++) {
    const beta = k === 0 ? 0 : ((k & 1) ? 1 : -1) * Math.ceil(k / 2) * KROK_BURTY;
    const { n, baterie, sila } = pole(beta);
    if (k === 0) { bow = n; bowS = sila; }
    if (sila > bestS || (sila === bestS && baterie > bestB)) { bestN = n; bestB = baterie; bestS = sila; best = beta; }
  }
  if (bowS >= bestS * BOW_PREF) best = 0;
  const druga = pole(-best);
  const sym = Math.abs(best) > 0.2 && druga.n === bestN && druga.baterie === bestB;
  // zasięgi NIE są tu zapamiętane: liczy je każda decyzja z wież okrętu (`zasiegiWiez`) — zasięg może się zmienić w biegu
  let dzialGlownych = 0; for (const w of wieze) if (w.grupa === GRUPY.DZIALA || w.grupa === GRUPY.BATERIA) dzialGlownych++;
  return (d._aiBurty = Object.freeze({ bias: best, sym, dzialWBurcie: bestN, dzialNaDziobie: bow, dzialGlownych }));
}

/**
 * ZASIĘG BRONI DLA AI — JEDNO MIEJSCE: LOT broni wieży po nastawach walki (`walka.lot(B)` — mnożnik zasięgu pod 3D,
 * `walka/bronie.js` `lotBroni`: pola `zasieg`, `predkosc`; pamięć po id broni, bez alokacji) — ta sama droga, z której
 * `walka.js` liczy życie pocisku, wyprzedzenie i bramkę `W.tylkoWZasiegu`. NIE `B.zasieg` (zasięg z karty, ×1) i nie karta
 * gry (`MASTER_WEAPONS`) — mnożnik zmienia lot, nie rekord broni.
 */
export const zasiegBroni = (walka, B) => walka.lot(B).zasieg;
/** Skuteczny zasięg (capitalAI `effectiveWeaponRange`): nie dalej, niż pocisk doleci w `AI_EFFECTIVE_TIME_OF_FLIGHT`; wiązka (prędkość 0) — zasięg. */
export const zasiegSkuteczny = (walka, B) => { const L = walka.lot(B); return L.predkosc > 0 ? Math.min(L.zasieg, L.predkosc * AI_EFFECTIVE_TIME_OF_FLIGHT) : L.zasieg; };

/**
 * Zasięgi żywych wież okrętu (W — `WiezeOkretu`; bez obrony punktowej — ona nie strzela do okrętów) → M.zasieg[grupa]
 * (największy w grupie), M.maksZasieg i M.zasiegBaterii
 * (mediana skutecznych zasięgów dział i baterii — wzór `resolveMainBatteryRange`). Bez alokacji (tablice mózgu).
 */
function zasiegiWiez(walka, W, M) {
  const Z = M.zasieg, T = M._zas;
  Z.fill(0);
  let n = 0;
  for (let i = 0; i < W.n; i++) {
    if (!W.zyje[i]) continue;
    const B = W.bron[i], g = W.def[i].grupa;
    // obrona punktowa nie bije okrętów (bije sama małe cele — `walka/obronaPunktowa.js`): nie liczy się do zasięgu ognia AI
    if (!B || g === GRUPY.OBRONA) continue;
    // = zasiegBroni / zasiegSkuteczny, rozpisane w pętli (liczby bez pudełek z wywołań)
    const L = walka.lot(B), r = L.zasieg;
    if (r > Z[g]) Z[g] = r;
    if ((g === GRUPY.DZIALA || g === GRUPY.BATERIA) && n < T.length) {
      // wstawianie posortowane (≤ kilkadziesiąt wież)
      const lot = L.predkosc * AI_EFFECTIVE_TIME_OF_FLIGHT, v = L.predkosc > 0 && lot < r ? lot : r;
      let j = n++;
      while (j > 0 && T[j - 1] > v) { T[j] = T[j - 1]; j--; }
      T[j] = v;
    }
  }
  let mx = 0; for (let g = 1; g < Z.length; g++) if (Z[g] > mx) mx = Z[g];
  M.maksZasieg = mx;
  M.zasiegBaterii = n ? T[(n - 1) >> 1] : 0;
}

// ------------------------------------------------------------------------------------------------- stan mózgu

/**
 * Największy zasięg dział i baterii (grupy 1 i 2) żywych wież celu po nastawach (`walka.lot`) — dystans odwrotu
 * „poza zasięg ognia”. Rakiety pomijane (lecą z naprowadzaniem dalej niż zasięg odpalenia). Pętla bez alokacji.
 */
export function zasiegDzialCelu(walka, cel) {
  const W = walka.wiezeOkretu(cel);
  let mx = 0;
  for (let i = 0; i < W.n; i++) {
    if (!W.zyje[i]) continue;
    const g = W.def[i].grupa, B = W.bron[i];
    if (!B || (g !== GRUPY.DZIALA && g !== GRUPY.BATERIA)) continue;
    const r = walka.lot(B).zasieg;
    if (r > mx) mx = r;
  }
  return mx;
}

// osobowości bez progu kadłuba (odwrót tylko z tarczy — `AI_OKRETOW.odwrotKadlub`), raz na osobowość
const _bezKadluba = new Map();
function bezKadluba(id, p) {
  let q = _bezKadluba.get(id);
  if (!q) { q = Object.freeze({ ...p, backoffHull: 0 }); _bezKadluba.set(id, q); }
  return q;
}

/** Adapter „świat AI” okrętu: pola, które czyta warstwa decyzji `capitalAiTuning` (bez `window`). */
function npcAdapter() {
  // `engageRange` — dystans bojowy z wież (`zasiegiWiez` × osobowość); `resolveCapitalIdealRange` bierze go przed kartą broni
  // `shield` — tarcza rdzenia (odwrót na odbudowę tarczy) albo null
  return { x: 0, y: 0, angle: 0, radius: 100, aiPersonality: 'steady', isPirate: false, hp: 1, maxHp: 1, engageRange: 0, __aiBackingOff: false, shield: null };
}

/** Stan mózgu okrętu (obiekt trwały; pilot — `A.zam`, `A.wej`, `A.lot`). */
export function nowyMozg(los) {
  return {
    los, npc: npcAdapter(), celTk: { radius: 100 },
    celId: -1, pamiec: 0, ostX: 0, ostY: 0, ostZ: 0, zmiana: 0,
    kotwica: NaN, kotwicaCel: -1, zFaza: 0, zOkres: 10, zT: 0,
    seria: true, seriaT: 0, lok: new Float64Array(3), lokNowy: true,
    tryb: TRYB_AI.CZUWA, odl: 0, idealny: 0, stoiX: NaN, stoiY: NaN, odwrotDystans: 0, powrotWzrok: 0,
    // wynik pasma trzymania, zasięgi żywych wież (grupy 0–7) i bufor mediany baterii — bez alokacji w takcie
    band: { range: 0, holding: false }, zaslLinia: false, idealE: -1, idealR: -1, kulaObj: null, kulaZnak: 1, wzrok: 0,
    zasieg: new Float64Array(8), _zas: new Float64Array(64), maksZasieg: 0, zasiegBaterii: 0
  };
}

// ------------------------------------------------------------------------------------------------- zapytania świata

export { duchSceny };

/** Kondycja kadłuba 0…1 do progu wraku (presja `updateCombatPressure`) → `npc.hp` (zapis w polu — bez liczby w pudełku). */
function kondycja(npc, ok, ST) {
  const b0 = ok.model.bodies[0];
  if (b0.dead) { npc.hp = 0; return; }
  const w = (b0.activeNodes / Math.max(1, ok.wezly0) - ST.wrakWezly) / (1 - ST.wrakWezly);
  const g = ok.glowne > 0 ? 1 - ok.glowneZerwane / (ST.wrakGlowne * ok.glowne) : 1;
  npc.hp = Math.max(0, Math.min(1, w, g));
}

/** Najbliższy wykryty wróg okrętu (albo null). */
export function wybierzCel(sc, ok, duch, wzrok = AI_OKRETOW.wykrycie) {
  const p = ok.model.bodies[0].pos, R2 = wzrok * wzrok, L = sc.okrety;
  let best = null, bestD = Infinity;
  for (let i = 0; i < L.length; i++) {
    const o = L[i];
    if (o === ok || o === duch || !wrogie(ok.strona, o.strona)) continue;
    if (o !== sc.gracz ? !o.dzialajacy : o.zniszczony) continue;   // gracz zniszczony (wnętrzności) — nie cel
    const q = o.model.bodies[0];
    if (q.dead) continue;
    const dx = q.pos.x - p.x, dy = q.pos.y - p.y, dz = q.pos.z - p.z, d2 = dx * dx + dy * dy + dz * dz;
    const sygnatura = powerSignatureMul(o);
    if (d2 < R2 * sygnatura * sygnatura && d2 < bestD) { bestD = d2; best = o; }
  }
  return best;
}

function okretId(sc, id) { const L = sc.okrety; for (let i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }

// ------------------------------------------------------------------------------------------------- decyzja

/**
 * Decyzja okrętu `ok` (stan AI `A`, mózg `A.m`) po kroku `dt` [s] od poprzedniej. U — ustawienia { celnosc, agresja },
 * K — stałe sceny { STABILIZATOR, granicaZ }. Pisze zamiar lotu `A.zam` i cel / spust wież okrętu (`sc.walka`).
 */
export function decyzja(sc, ok, A, dt, U, K) {
  const M = A.m, Z = A.zam, b = ok.model.bodies[0], W = sc.walka.wiezeOkretu(ok);
  W.tylkoWZasiegu = true;
  if (!ok.dzialajacy || b.dead) {
    M.tryb = TRYB_AI.WRAK; Z.aktywny = false; W.ogien.fill(0); W.cel.tryb = 0; M.celId = -1;
    return;
  }
  const AO = AI_OKRETOW, duch = duchSceny(sc); Z.wychyl = Z.limit = Infinity;
  // zasięgi żywych wież (jedno miejsce — `zasiegiWiez`) i wzrok: WZROK DALEJ NIŻ BROŃ — większe z (wykrycie, 1,3 × największy
  // zasięg własnej broni) — przy mnożnikach zasięgu broń nie sięga dalej, niż okręt widzi
  zasiegiWiez(sc.walka, W, M);
  M.wzrok = Math.max(AO.wykrycie, AO.wzrokNadBronia * M.maksZasieg);
  // Zasięg baterii celu z zapasem na odwrót może przekraczać zwykły wzrok.
  const zwyklyWzrok = M.wzrok;
  if (M.npc.__aiBackingOff && M.odwrotDystans > 0) M.wzrok = Math.max(M.wzrok, M.odwrotDystans / AO.odwrotWzrok);
  // — wybór celu (najbliższy wykryty wróg; ponownie co `zmianaCelu`)
  let cel = M.celId >= 0 ? okretId(sc, M.celId) : null;
  if (cel && (cel === duch || (cel !== sc.gracz ? !cel.dzialajacy : cel.zniszczony) || !wrogie(ok.strona, cel.strona))) cel = cel === duch ? cel : null;
  M.zmiana -= dt;
  if (!cel || M.zmiana <= 0) {
    const nowy = wybierzCel(sc, ok, duch, M.wzrok);
    if (nowy) { cel = nowy; M.celId = nowy.id; M.pamiec = AO.pamiec; }
    M.zmiana = AO.zmianaCelu[0] + M.los() * AO.zmianaCelu[1];
  }
  const p = b.pos;
  let widoczny = false;
  if (cel && cel !== duch) {
    const q = cel.model.bodies[0].pos, dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
    // Po odbudowie tarczy podtrzymujemy tylko ten kontakt, aż ponownie
    // znajdzie się w zwykłym zasięgu. Nowe cele wyszukujemy jak wcześniej.
    const wzrok = (M.kotwicaCel === cel.id ? Math.max(M.wzrok, M.powrotWzrok) : M.wzrok) * powerSignatureMul(cel);
    widoczny = dx * dx + dy * dy + dz * dz < wzrok * wzrok;
  }
  if (!widoczny || M.kotwicaCel !== M.celId) M.powrotWzrok = 0;
  if (widoczny) { const q = cel.model.bodies[0].pos; M.pamiec = AO.pamiec; M.ostX = q.x; M.ostY = q.y; M.ostZ = q.z; }
  else if (M.celId >= 0) { M.pamiec -= dt; if (M.pamiec <= 0 || !cel) { M.celId = -1; cel = null; } }
  // — bez celu: stój (punkt, w którym okręt zaczął czuwać), ogień wstrzymany
  if (M.celId < 0) {
    if (M.tryb !== TRYB_AI.CZUWA || !Number.isFinite(M.stoiX)) { M.stoiX = p.x; M.stoiY = p.y; }
    M.tryb = TRYB_AI.CZUWA; M.odl = 0;
    Z.aktywny = true; Z.px = M.stoiX; Z.py = M.stoiY; Z.mvx = 0; Z.mvy = 0; Z.face = NaN; Z.zc = p.z; Z.dopalacz = false; Z.przybycie = 80;
    // wezwany okręt trzyma miejsce w szyku przy graczu zamiast stać (`wezwania/eskorta.js`)
    A.wSzyku = !!A.wezwany && eskortuj(sc, ok, A, Z);
    separacja(sc, ok, Z, A);
    if (A.wSzyku) odstepWSzyku(sc, ok, A, Z);
    if (A.wezwany) ominKadluby(sc, ok, A, Z);
    ogladajRing(sc, ok, A);
    W.ogien.fill(0); W.cel.tryb = 0;
    return;
  }
  M.stoiX = NaN; A.wSzyku = false;
  // — kinematyka celu (widoczny: ciało; pamięć: ostatnie miejsce, bez prędkości)
  let tx = M.ostX, ty = M.ostY, tz = M.ostZ, tvx = 0, tvy = 0;
  if (widoczny) { const q = cel.model.bodies[0]; tx = q.pos.x; ty = q.pos.y; tz = q.pos.z; tvx = q.vel.x; tvy = q.vel.y; }
  const dist = Math.sqrt((tx - p.x) ** 2 + (ty - p.y) ** 2);
  const dist3 = Math.sqrt(dist * dist + (tz - p.z) ** 2);
  // — adapter „świat AI” dla warstwy decyzji capitalAI
  const ag = AI_AGRESJA[U.agresja] || AI_AGRESJA.srednia;
  const burty = burtyModelu(ok.d), npc = M.npc;
  const R0 = ok.model.D._refreshRot(b);
  npc.x = p.x; npc.y = p.y; npc.angle = Math.atan2(R0[3], R0[0]); npc.radius = ok.d.promien; npc.aiPersonality = ag.osobowosc;
  npc.isPirate = ok.strona === 'piraci'; kondycja(npc, ok, K.STABILIZATOR); npc.maxHp = 1;
  const personality = AI_PERSONALITIES[ag.osobowosc] || AI_PERSONALITIES.steady;
  // dystans bojowy capitalAI: mediana skutecznych zasięgów baterii × osobowość (`rangeMul`), podłoga z promieni w
  // `resolveCapitalIdealRange`; bez żywej baterii — wartości domyślne tamtej funkcji
  npc.engageRange = M.zasiegBaterii * personality.rangeMul;
  // ODWRÓT NA ODBUDOWĘ TARCZY (`AI_OKRETOW.odwrot`): warstwa decyzji czyta `npc.shield` { val, max } — tarcza rdzenia
  // (`ok.tarcza`, `TarczaOkretu` ma te pola) tylko przy włączonych tarczach sceny; bez tarczy — brak odwrotu (shieldFrac 1);
  // próg kadłuba tylko z `odwrotKadlub` (kadłub się nie odbudowuje — odwrót bez powrotu)
  npc.shield = sc.tarczeWl && ok.tarcza && ok.tarcza.max > 0 ? ok.tarcza : null;
  // odwrót tylko przy agresji z `odwrot` (ostrożny) — pozostali bez tarczy walczą dalej na swoim dystansie
  const odchodzi = AO.odwrot && ag.odwrot === true;
  if (!odchodzi) npc.__aiBackingOff = false;
  const presja = odchodzi ? updateCombatPressure(npc, AO.odwrotKadlub ? personality : bezKadluba(ag.osobowosc, personality)) : 1;
  M.celTk.radius = cel ? cel.d.promien : 300;
  // capitalAI liczy dystans tylko przy zmianie wejść (zasięg baterii, osobowość, promień celu)
  if (M.idealE !== npc.engageRange || M.idealR !== M.celTk.radius) { M.idealny = resolveCapitalIdealRange(npc, M.celTk); M.idealE = npc.engageRange; M.idealR = M.celTk.radius; }
  const idealny = M.idealny;
  const odstep = npc.radius + M.celTk.radius + 300;
  const band = resolveHoldRange(dist, idealny, personality, presja, odstep, M.band);
  // odwrót: poza zasięg dział i baterii celu (z zapasem), ale w wykryciu — cel zostaje widoczny, okręt wraca po odbudowie
  if (presja > 1 && cel) {
    const zc = zasiegDzialCelu(sc.walka, cel);
    const r = Math.max(band.range, (zc + npc.radius + M.celTk.radius) * AO.odwrotZapas);
    band.range = r; band.holding = false;
  }
  M.odwrotDystans = presja > 1 ? band.range : 0;
  if (presja > 1 && widoczny) M.powrotWzrok = M.odwrotDystans / AO.odwrotWzrok;
  else if (dist3 < zwyklyWzrok) M.powrotWzrok = 0;
  // — punkt trzymania na kotwiczonym namiarze (capitalAI `computeHoldPoint`) z zygzakiem
  const teraz = Math.atan2(p.y - ty, p.x - tx);
  if (!Number.isFinite(M.kotwica) || M.kotwicaCel !== M.celId) {
    M.kotwica = teraz; M.kotwicaCel = M.celId;
    M.zFaza = M.los() * TWO_PI; M.zOkres = AO.zygzak.okres[0] + M.los() * AO.zygzak.okres[1]; M.zT = 0;
  } else M.kotwica += zawin(teraz - M.kotwica) * Math.min(1, dt / AO.zygzak.kotwicaS);
  // namiar zasłonięty (linia do celu przez inny okręt albo punkt trzymania w jego strefie) — kotwica obraca się wokół celu
  // w stronę od przeszkody (capitalAI: lineOfFire + objazd; tu: szukanie wolnego namiaru)
  const zasl = zaslona(sc, ok, cel, p.x, p.y, p.z, tx, ty, tz, M);
  if (zasl) M.kotwica += zasl * AO.obrotNamiaru * dt;
  else if (A.ring.zaslania) M.kotwica += (ok.id & 1 ? 1 : -1) * AO.obrotNamiaru * dt;      // cel za ścianą ringu: szuka namiaru, z którego go widać
  M.zT += dt;
  const zyg = (AO.zygzak.amp / Math.max(1, band.range)) * Math.sin(M.zFaza + TWO_PI * M.zT / M.zOkres);
  const a = M.kotwica + zyg;
  Z.aktywny = true;
  Z.px = tx + Math.cos(a) * band.range; Z.py = ty + Math.sin(a) * band.range;
  Z.mvx = band.holding ? 0 : tvx; Z.mvy = band.holding ? 0 : tvy;
  Z.przybycie = Math.max(50, npc.radius * 0.4);
  // dopalacz: daleki dolot albo odwrót, póki okręt nie doszedł na dystans odwrotu (wyjście z zasięgu ognia celu)
  Z.dopalacz = dist > band.range * AO.dopalaczK || (presja > 1 && dist < band.range * 0.95);
  // kurs bojowy: kąt z największą liczbą dział (`resolveCombatFacing`); układ symetryczny — burta bliższa obecnemu kursowi
  const doCelu = Math.atan2(ty - p.y, tx - p.x);
  if (Math.abs(burty.bias) < 0.2) Z.face = doCelu;
  else {
    const oA = doCelu - burty.bias, oB = doCelu + burty.bias;
    Z.face = !burty.sym || Math.abs(zawin(oA - npc.angle)) <= Math.abs(zawin(oB - npc.angle)) ? oA : oB;
  }
  // superlaser w użyciu: dziób stoi na jego punkcie celu od ładowania do końca wiązki (`walka/superlaser.js`)
  const laser = ok.superlaser;
  if (laser?.stan.faza && laser.cel === cel) Z.face = Math.atan2(laser.c[1] - p.y, laser.c[0] - p.x);
  // odwrót daleko od dystansu odwrotu: dziób w kierunku lotu (ucieka naprzód z dopalaczem; wstecz okręt cofa się wolno
  // i nie wychodzi z zasięgu ognia przed odbudową) — na dystansie odwrotu znów kurs bojowy
  if (presja > 1 && dist < band.range * 0.9) Z.face = NaN;
  // Wysokość: tuż nad graczem, a z okrętem AI w pół drogi między nim a poziomem walki (`poziom.js`). Dwa okręty AI, z których każdy chce być nad drugim,
  // wspinałyby się inaczej razem aż do granicy, a gracz zostawałby kilometr pod bitwą.
  const z0 = poziomOkretu(sc, ok, A), G = K.granicaZ, nad = z0 + AO.nadCelem;
  Z.zc = Math.max(z0 - G, Math.min(z0 + G, cel === sc.gracz ? tz + AO.nadCelem : nad + (tz - nad) / 2));
  separacja(sc, ok, Z, A);
  if (A.wezwany) ominKadluby(sc, ok, A, Z);
  ogladajRing(sc, ok, A, widoczny ? cel.model.bodies[0] : null);
  M.tryb = !widoczny ? TRYB_AI.POSCIG : presja > 1 ? TRYB_AI.ODWROT : band.holding ? TRYB_AI.TRZYMA : TRYB_AI.PODEJSCIE;
  M.odl = dist3;
  // — ogień: tylko w widoczny cel w zasięgu którejś grupy
  if (!widoczny || dist3 > M.maksZasieg + M.celTk.radius) { W.ogien.fill(0); W.cel.tryb = 0; M.lokNowy = true; return; }
  M.seriaT -= dt;
  if (M.seriaT <= 0) { M.seria = !M.seria; M.seriaT = M.seria ? ag.seria : ag.przerwa; if (M.seria) M.lokNowy = true; }
  if (M.lokNowy || W.cel.celId !== cel.id) punktNaKadlubie(cel, M, U, dist3);
  const c = W.cel; c.tryb = 2; c.celId = cel.id; c.x = M.lok[0]; c.y = M.lok[1]; c.z = M.lok[2];
  const zr = M.celTk.radius;
  for (let g = 1; g < W.ogien.length; g++) {
    // linia ognia przez inny okręt: działa i baterie wstrzymane (rakiety lecą łukiem z naprowadzaniem — mogą)
    let on = M.seria && M.zasieg[g] > 0 && dist3 <= M.zasieg[g] + zr && (!M.zaslLinia || g === GRUPY.RAKIETY);
    if (A.ring.zaslania) on = false;      // ściana ringu zabiera i pociski, i rakiety
    if (g === GRUPY.RAKIETY && (!ag.rakiety || dist3 < AO.rakietyOd)) on = false;
    W.ogien[g] = on ? 1 : 0;
  }
}

/**
 * Kadłub jako przeszkoda dla AI → out [x, y, z, r] × n, wynik n. Zwykły okręt to jedna kula promienia modelu. Kilkukilometrowy
 * superkapitał jako kula zajmowałby pół pola bitwy, więc on ma trzy kule wzdłuż osi, każda szerokości kadłuba.
 */
const DLUGI_KADLUB = 1200;
const _kadl = new Float64Array(12), _wlasny = new Float64Array(12);
function kuleKadluba(ok, out) {
  const p = ok.model.bodies[0].pos;
  if (ok.d.promien <= DLUGI_KADLUB) { out[0] = p.x; out[1] = p.y; out[2] = p.z; out[3] = ok.d.promien; return 1; }
  const o = ok.d.obrys, R = ok.model.ramaM.R, r = Math.max((o.y1 - o.y0) / 2, (o.x1 - o.x0) / 8), krok = (o.x1 - o.x0) / 2 - r, cy = (o.y0 + o.y1) / 2;
  for (let k = 0; k < 3; k++) {
    const x = (o.x0 + o.x1) / 2 + (k - 1) * krok;
    out[4 * k] = p.x + R[0] * x + R[1] * cy; out[4 * k + 1] = p.y + R[3] * x + R[4] * cy; out[4 * k + 2] = p.z; out[4 * k + 3] = r;
  }
  return 3;
}

/**
 * Zasłona namiaru: inny okręt (nie własny, nie cel) na odcinku okręt → cel (promień × `zaslonaK`) albo strefa separacji
 * innego okrętu wokół punktu trzymania (namiar przy kotwicy). Zwraca kierunek obrotu kotwicy (−1 / +1) albo 0;
 * `M.zaslLinia` — linia ognia zasłonięta.
 */
function zaslona(sc, ok, cel, px, py, pz, tx, ty, tz, M) {
  const L = sc.okrety, S = AI_OKRETOW.separacja, K = AI_OKRETOW.zaslonaK;
  const ex = tx - px, ey = ty - py, ez = tz - pz, e2 = ex * ex + ey * ey + ez * ez || 1;
  let kier = 0; M.zaslLinia = false;
  const rW = Math.min(ok.d.promien, DLUGI_KADLUB);
  for (let i = 0; i < L.length; i++) {
    const o = L[i];
    if (o === ok || o === cel || o.model.bodies[0].dead) continue;
    for (let k = 0, n = kuleKadluba(o, _kadl); k < n; k++) {
      const cx = _kadl[4 * k], cy = _kadl[4 * k + 1], cz = _kadl[4 * k + 2], rk = _kadl[4 * k + 3];
      // odcinek okręt → cel
      let u = ((cx - px) * ex + (cy - py) * ey + (cz - pz) * ez) / e2;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const qx = px + ex * u - cx, qy = py + ey * u - cy, qz = pz + ez * u - cz, r = rk * K;
      const naLinii = u > 0.02 && u < 0.98 && qx * qx + qy * qy + qz * qz < r * r;
      // punkt na kotwicy (bez zygzaka) w strefie przeszkody
      const hx = tx + Math.cos(M.kotwica) * M.band.range - cx, hy = ty + Math.sin(M.kotwica) * M.band.range - cy;
      const st = (rW + rk) * S.strefaK + S.zapas;
      const wStrefie = hx * hx + hy * hy < st * st;
      if (!naLinii && !wStrefie) continue;
      if (naLinii) M.zaslLinia = true;
      // obrót kotwicy od przeszkody: znak iloczynu wektorowego (okręt − cel) × (przeszkoda − cel)
      const cr = (px - tx) * (cy - ty) - (py - ty) * (cx - tx);
      kier = cr > 0 ? -1 : 1;
    }
  }
  return kier;
}

/** Punkt celowania na kadłubie celu (rama M celu ≈ P0 mapy) + błąd celności × odległość (nowy co serię). */
function punktNaKadlubie(cel, M, U, dist) {
  const blad = (AI_CELNOSC[U.celnosc] || AI_CELNOSC.srednia).blad * dist;
  // punkt w środkowej części kadłuba (± 30% długości, ± 20% szerokości), na pół wysokości — wzór wspólny z automatem wież gracza
  punktSrodkaKadluba(cel.d.obrys, M.los, blad, M.lok);
  M.lokNowy = false;
}

const BEZ_STREF = Object.freeze([]);
/**
 * Unik taranu i kul planet: przesunięcie prędkości zadanej (Z.sx, Z.sy) od okrętów bliżej niż strefa (promienie × k +
 * zapas, 3D) i od kul ciał (R + atmosfera + zapas); punkt zamiaru w kuli — wypchnięty na jej brzeg.
 */
function separacja(sc, ok, Z, A) {
  const S = AI_OKRETOW.separacja, KU = AI_OKRETOW.kule, p = ok.model.bodies[0].pos;
  const vmax = (A.lot && A.lot.spec ? A.lot.spec.maxSpeed : 500);
  const hamowanie = (A.lot && A.lot.spec ? A.lot.spec.decel : 300) * AI_OKRETOW.pilot.hamowanie;
  let sx = 0, sy = 0;
  const L = A.wSzyku ? BEZ_STREF : sc.okrety;     // w szyku odstępy liczy `odstepWSzyku`
  const nW = kuleKadluba(ok, _wlasny);
  for (let i = 0; i < L.length; i++) {
    const o = L[i];
    if (o === ok || o.model.bodies[0].dead) continue;
    // para kul, które zachodzą na siebie najgłębiej (zwykłe okręty mają po jednej)
    let blisko = 1, dx = 0, dy = 0;
    for (let a = 0, n = kuleKadluba(o, _kadl); a < n; a++) for (let b = 0; b < nW; b++) {
      const x = _wlasny[4 * b] - _kadl[4 * a], y = _wlasny[4 * b + 1] - _kadl[4 * a + 1], z = _wlasny[4 * b + 2] - _kadl[4 * a + 2];
      const u = Math.sqrt(x * x + y * y + z * z) / ((_wlasny[4 * b + 3] + _kadl[4 * a + 3]) * S.strefaK + S.zapas);
      if (u < blisko) { blisko = u; dx = x; dy = y; }
    }
    if (blisko >= 1) continue;
    const dh = Math.sqrt(dx * dx + dy * dy) || 1;
    const k = (1 - blisko) * S.sila * vmax;
    const ax = dx / dh, ay = dy / dh;
    sx += ax * k; sy += ay * k;
    // obejście: składowa styczna w stronę punktu zamiaru (samo odpychanie zatrzymywało okręt przed przeszkodą na drodze)
    const wx = Z.px - p.x, wy = Z.py - p.y, sgn = (-ay * wx + ax * wy) >= 0 ? 1 : -1;
    sx += -ay * sgn * k * S.obejscie; sy += ax * sgn * k * S.obejscie;
  }
  const kule = sc.naped && sc.naped.kule;
  if (kule) for (let i = 0; i < kule.length; i++) {
    // strefa kuli z pól kuli automatu napędu (`src/gra/naped/kule.js`): większe z (kula + atmosfera, zewnętrzna krawędź
    // płyty ringu „Halo”) + zapas AI. NIE `rOmin`: ten ma zapas tras podróży (2000 j.), a start gry stoi 400 j. za nim —
    // walka przy starcie wpadała w strefę (wróg stawał w kanale między kukłami a strefą)
    const k = kule[i]; let R = Math.max((k.R || 0) + (k.atm || 0), k.ring || 0) + KU.zapas;
    if (!(k.R > 0)) continue;
    // z dala od płaszczyzny orbit strefa jest węższa: liczy się przekrój kuli na wysokości okrętu
    const hk = p.z - (k.z || 0);
    if (hk > KU.przekroj || hk < -KU.przekroj) { const r2 = R * R - hk * hk; if (r2 <= 0) continue; R = Math.sqrt(r2); }
    const M = A.m;
    // 1) punkt zamiaru w strefie → na brzeg; prędkość punktu bez składowej w głąb strefy (gracz lecący w strefie przy ringu
    //    nie wciąga wroga za sobą)
    { const qx = Z.px - k.x, qy = Z.py - k.y, dq = Math.sqrt(qx * qx + qy * qy) || 1;
      if (dq < R) {
        const nx = qx / dq, ny = qy / dq;
        Z.px = k.x + nx * R; Z.py = k.y + ny * R;
        const vn = Z.mvx * nx + Z.mvy * ny;
        if (vn < 0) { Z.mvx -= vn * nx; Z.mvy -= vn * ny; }
      } }
    // 2) zamiar za kulą (odcinek okręt → punkt przecina strefę): punkt objazdu `objazd` j. za brzegiem, po stronie
    //    najbliższego punktu odcinka; cel dokładnie za środkiem — strona z pamięci okrętu (bez przeskoków co decyzję)
    { const wx = Z.px - p.x, wy = Z.py - p.y, w2 = wx * wx + wy * wy;
      if (w2 > 1) {
        let u = ((k.x - p.x) * wx + (k.y - p.y) * wy) / w2; u = u < 0 ? 0 : u > 1 ? 1 : u;
        const cx = p.x + wx * u - k.x, cy = p.y + wy * u - k.y, c2 = cx * cx + cy * cy;
        if (c2 < R * R && u > 0 && u < 1) {
          const wl = Math.sqrt(w2), px_ = -wy / wl, py_ = wx / wl;      // prostopadła do odcinka
          const cl = Math.sqrt(c2);
          let znak = cx * px_ + cy * py_ >= 0 ? 1 : -1;
          if (cl < KU.bezPamieci * R && M.kulaObj === k) znak = M.kulaZnak;
          M.kulaObj = k; M.kulaZnak = znak;
          const ox = cl >= KU.bezPamieci * R ? cx / cl : znak * px_, oy = cl >= KU.bezPamieci * R ? cy / cl : znak * py_;
          Z.px = k.x + ox * (R + KU.objazd); Z.py = k.y + oy * (R + KU.objazd); Z.mvx = 0; Z.mvy = 0;
        }
      } }
    // 3) odpychanie z BEZWZGLĘDNEJ głębokości w strefie (+ droga hamowania przy ruchu ku kuli): przy Ziemi (strefa ~57 tys. j.)
    //    ułamek promienia dawał kilkanaście j/s — rozpędzony okręt wjeżdżał w płytę ringu
    const dx = p.x - k.x, dy = p.y - k.y, d = Math.sqrt(dx * dx + dy * dy) || 1, ax = dx / d, ay = dy / d;
    const v = ok.model.bodies[0].vel, vr = v.x * ax + v.y * ay;
    const ham = vr < 0 ? (vr * vr) / (2 * hamowanie) : 0;
    const glebia = R + ham - d;
    if (glebia > 0) {
      const f = Math.min(KU.maksGlebia, glebia / KU.zapas) * KU.sila * vmax;
      sx += ax * f; sy += ay * f;
      // obejście kuli: składowa styczna w stronę punktu zamiaru (już po objeździe)
      const wx = Z.px - p.x, wy = Z.py - p.y, sgn = (-ay * wx + ax * wy) >= 0 ? 1 : -1;
      sx += -ay * sgn * f * S.obejscie; sy += ax * sgn * f * S.obejscie;
    }
  }
  Z.sx = sx; Z.sy = sy;
}

export { RODZAJ };
