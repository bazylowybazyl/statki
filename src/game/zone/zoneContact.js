// src/game/zone/zoneContact.js
//
// SPOTKANIA FLOT W STREFIE — kontakt i rozmowa z flotą (słowa użytkownika 2026-12-01: „oraz spotkania flot — najpierw
// dolatujemy do floty i możemy z nimi gadać”; SPEC: docs/PLAN-mapa-gwiezdna.md § „Spotkania flot”, reguła
// `strefa-w-grze`). Moduł czysty (bez three i DOM): kiedy kontakt jest możliwy, co flota mówi, jakie wybory, ich skutki.
//
// Kontakt otwiera gracz (F / pad RT — flota widoczna bliżej niż `ZONE_CONTACT.range`) albo banda, która dopadła Atlasa
// (zdarzenie floty `przechwycenie` — rozmowa zamiast natychmiastowej bitwy). Kontroler (`zoneMode.js`) trzyma rekord
// rozmowy (`zm.contact`), w rozmowie czas strefy stoi. Wybory robią coś prawdziwego:
//   banda (stawia warunki)  — Walcz → bitwa (przejście `intercept`); Zapłać → kredyty, banda odpuszcza na `ransomPeace`;
//                             Uciekaj → paliwo `escapeFuel`, szansa z prędkości (nurt Atlasa kontra pościg bandy, warunki
//                             strefy przy obu), los z hasza stanu losowania floty; nieudana → bitwa;
//   banda (gracz zagaduje)  — Atakuj → bitwa; Odleć;
//   konwój                  — Zapytaj o wieści → układ pogranicza przy konwoju o poziom eksploracji wyżej albo banda w
//                             pobliżu (znacznik na mapie, dziennik); Odleć;
//   patrol                  — Zgłoś się → banda w rejonie albo kryjówka piratów (znacznik, dziennik); Odleć.
// Losowość tylko z ziarna rekordu floty (`f.rng`, bez przesuwania strumienia) — ten sam sektor i te same decyzje gracza
// dają ten sam wynik. Kredyty gracza zmienia klej (wynik `credits`), nie ten moduł.

import { FACTIONS } from '../../data/factions.js';
import { CONTACT_LINES, CONTACT_DIRECTIONS, CONTACT_STANCE } from '../../data/zone/contactLines.js';
import {
  FLEET_KINDS, FLEET_MODE, FLEET_HULL_CLASSES, TARGET_PLAYER, fleetComposition, fleetSizeOf, fleetBreakOffPlayer,
  fleetVisibleToPlayer
} from '../sector/sectorFleets.js';
import { SECTOR_FLIGHT } from '../sector/sectorFlight.js';
import { hashU32 } from '../sector/sectorRandom.js';
import { zoneAt, createZoneSample } from '../sector/sectorZone.js';
import { EXPLORE, revealSystem } from '../sector/sectorExploration.js';

export const ZONE_CONTACT = Object.freeze({
  /** Kontakt z flotą: najwyżej tyle [ly] (dawny zasięg ataku). */
  range: 0.35,
  /** Okup: tyle [kr] za okręt bandy (skład minus straty), zaokrąglenie w górę do `ransomRound`. */
  ransomPerShip: 300,
  ransomRound: 100,
  /** Po okupie banda nie goni gracza przez tyle [s] zegara strefy. */
  ransomPeace: 300,
  /** Ucieczka: koszt paliwa strefy (jest i przy nieudanej — nurt poszedł). */
  escapeFuel: 10,
  /** Po udanej ucieczce banda nie goni gracza przez tyle [s] (jak po ucieczce z pola bitwy). */
  escapePeace: 60,
  /**
   * Szansa ucieczki = `escapeBase` + `escapeK` · (vA / vB − `escapeRef`), zacisk [`escapeMin`, `escapeMax`]; vA — nurt
   * Atlasa × prędkość strefy przy nim, vB — pościg bandy (× 1,12) × prędkość strefy przy bandzie. Otwarta przestrzeń:
   * vA / vB = 0,32 / 0,213 ≈ 1,5 → 50%.
   */
  escapeBase: 0.5,
  escapeK: 0.8,
  escapeRef: 1.5,
  escapeMin: 0.1,
  escapeMax: 0.9,
  /** Informacje: konwój — układ pogranicza najwyżej tyle [ly] od konwoju; banda w promieniu [ly] od floty. */
  newsSystemRange: 8,
  newsPirateRange: 12,
  /** Patrol: banda w promieniu [ly]. */
  reportPirateRange: 15,
  /** Ta sama flota znów pytana przed upływem tylu [s] — „nic nowego”. */
  infoCooldown: 120,
  /** Znaczniki z rozmów na mapie: najwyżej tyle, żyją tyle [s] zegara strefy. */
  markCap: 6,
  markTtl: 600
});

/** Wybory rozmowy (id → etykieta bazowa). */
export const CONTACT_CHOICE = Object.freeze({
  FIGHT: 'fight', PAY: 'pay', FLEE: 'flee', ATTACK: 'attack', LEAVE: 'leave', NEWS: 'news', REPORT: 'report'
});

const r100 = (v, k) => Math.ceil(v / k) * k;
const fmt1 = (v) => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');

/** Wariant kwestii sytuacji `key` dla floty `fleetId` — deterministycznie z id floty. */
export function pickContactLines(key, fleetId, vars = null) {
  const list = CONTACT_LINES[key];
  if (!list || !list.length) return [];
  const lines = list[hashU32('kwestie kontaktu', String(fleetId), key) % list.length];
  return vars ? lines.map((t) => fillContactText(t, vars)) : lines.slice();
}

/** Wstawki `{x}` z `vars` (brak — zostaje puste). */
export function fillContactText(t, vars) {
  return String(t).replace(/\{(\w+)\}/g, (_, k) => (vars[k] == null ? '' : String(vars[k])));
}

/** Kierunek od (x0, y0) do (x1, y1) słownie (osie gry: y w dół). */
export function contactDirection(x0, y0, x1, y1) {
  const a = Math.atan2(-(y1 - y0), x1 - x0);
  const k = ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
  return CONTACT_DIRECTIONS[k];
}

/** Czy z floty `f` można rozmawiać (w drodze, nie w porcie i nie rozbita). */
export function fleetContactable(f) {
  return !!f && f.mode !== FLEET_MODE.DOCKED && f.mode !== FLEET_MODE.GONE;
}

/** Banda goni gracza (pościg na Atlasa) — rozmowa na jej warunkach. */
export function fleetHuntsPlayer(f) {
  return !!f && f.kind === 'pirate' && f.mode === FLEET_MODE.HUNT && f.target === TARGET_PLAYER;
}

/**
 * Najbliższa flota do kontaktu (indeks albo −1): widoczna (`visible(f)` — mgła wojny strefy), w drodze, bliżej niż
 * `ZONE_CONTACT.range` od statku. Bez alokacji.
 */
export function contactCandidate(state, visible) {
  const { fleets, ship } = state;
  let best = -1;
  let bd = ZONE_CONTACT.range * ZONE_CONTACT.range;
  for (let i = 0; i < fleets.fleets.length; i++) {
    const f = fleets.fleets[i];
    if (!fleetContactable(f)) continue;
    if (visible && !visible(f)) continue;
    const d = (f.x - ship.x) ** 2 + (f.y - ship.y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/** Okręty floty dziś (skład minus straty od końca) w grupach klas: [{ cls, label, n, warship }], razem `ships`. */
export function contactClasses(f) {
  const comp = fleetComposition(f);
  const lost = Math.max(0, Math.min(comp.length, f.losses | 0));
  const alive = comp.slice(0, comp.length - lost);
  const groups = [];
  for (const cls of alive) {
    let g = groups.find((x) => x.cls === cls);
    if (!g) { g = { cls, label: FLEET_HULL_CLASSES[cls]?.label || cls, n: 0, warship: !!FLEET_HULL_CLASSES[cls]?.warship }; groups.push(g); }
    g.n++;
  }
  return { groups, ships: alive.length };
}

/** Okup bandy [kr]: `ransomPerShip` × okręty (skład minus straty), w górę do `ransomRound`. */
export function contactRansom(f) {
  const n = Math.max(1, fleetSizeOf(f) - (f.losses | 0));
  return r100(ZONE_CONTACT.ransomPerShip * n, ZONE_CONTACT.ransomRound);
}

const _zs = createZoneSample();
/**
 * Ucieczka od bandy `f`: { chance (0–1), fuel (koszt), enough (paliwo), vA, vB } — reguła jawna (`ZONE_CONTACT`): nurt
 * Atlasa × prędkość strefy przy nim kontra pościg bandy × prędkość strefy przy niej.
 */
export function contactEscape(state, f) {
  const C = ZONE_CONTACT;
  const sh = state.ship;
  const sA = Number.isFinite(sh.zone?.speedMul) ? sh.zone.speedMul : 1;
  zoneAt(state.sector, f.x, f.y, state.fleets.t, _zs);
  const vA = SECTOR_FLIGHT.cruise * SECTOR_FLIGHT.burnMul * sA;
  const vB = FLEET_KINDS[f.kind].speed * 1.12 * _zs.speedMul;
  const raw = C.escapeBase + C.escapeK * (vA / Math.max(1e-6, vB) - C.escapeRef);
  const chance = Math.max(C.escapeMin, Math.min(C.escapeMax, raw));
  return { chance: Math.round(chance * 100) / 100, fuel: C.escapeFuel, enough: sh.fuel >= C.escapeFuel, vA, vB };
}

/** Rzut ucieczki: hasz bieżącego stanu losowania floty (bez przesuwania strumienia) → [0, 1). */
export function contactEscapeRoll(f) {
  return hashU32('ucieczka', f.id, f.rng >>> 0) / 4294967296;
}

/** Frakcja floty do panelu ('' — bandy piratów: rodzaj „banda piratów” mówi wszystko). */
function factionName(f) {
  if (f.kind === 'pirate') return '';
  return FACTIONS[f.faction]?.name || '—';
}
/** Rodzaj floty do panelu. */
const KIND_LABEL = Object.freeze({ trade: 'konwój kupiecki', patrol: 'patrol', pirate: 'banda piratów' });

function fmtTime(s) {
  return s >= 60 ? `${Math.round(s / 60)} min` : `${Math.round(s)} s`;
}

/**
 * Rekord rozmowy z flotą `index` (stan strefy `state`). `initiator`: 'pirate' — banda dopadła Atlasa (zdarzenie
 * `przechwycenie`), 'player' — gracz otwiera kontakt (banda, która go goni, i tak stawia warunki). `ctx`: { credits }.
 * Zwraca rekord albo null (flota nie istnieje albo nie do rozmowy).
 */
export function openContact(state, index, initiator, ctx = {}) {
  const f = state.fleets.fleets[index];
  if (!f || !fleetContactable(f)) return null;
  const sh = state.ship;
  const cls = contactClasses(f);
  const stance = CONTACT_STANCE[f.kind] || CONTACT_STANCE.patrol;
  const demands = f.kind === 'pirate' && (initiator === 'pirate' || fleetHuntsPlayer(f));
  const c = {
    fleetId: f.id,
    index,
    kind: f.kind,
    initiator: initiator === 'pirate' ? 'pirate' : 'player',
    /** Banda stawia warunki (dopadła albo goni) — bez „Odleć”. */
    demands,
    name: f.name,
    faction: f.faction || null,
    factionName: factionName(f),
    kindLabel: KIND_LABEL[f.kind] || FLEET_KINDS[f.kind]?.label || f.kind,
    stance: stance.label,
    stanceTone: stance.tone,
    classes: cls.groups,
    ships: cls.ships,
    dist: Math.sqrt((f.x - sh.x) ** 2 + (f.y - sh.y) ** 2),
    lines: [],
    choices: [],
    selected: 0,
    /** Licznik zmian treści (nakładka piecze napisy przy zmianie). */
    rev: 1,
    ransom: 0,
    escape: null,
    /** Zapis w trakcie rozmowy z bandą, która dopadła: rekord bandy sprzed kontaktu (pościg) — `contactSaveFleetPatch`. */
    huntPatch: null
  };
  if (f.kind === 'pirate') {
    c.ransom = contactRansom(f);
    if (demands) {
      c.escape = contactEscape(state, f);
      c.lines = pickContactLines('pirateCatch', f.id, { nazwa: f.name, okup: c.ransom });
      c.choices = pirateDemandChoices(c, ctx);
      // banda, która dopadła (`resolveContact` w sectorFleets — już odskoczyła z przerwą 60 s): w zapisie wraca pościg,
      // więc F5 w rozmowie wraca do chwili sprzed kontaktu i banda może dopaść gracza od nowa
      if (c.initiator === 'pirate') c.huntPatch = { mode: FLEET_MODE.HUNT, target: TARGET_PLAYER, hunt: 10, playerCooldown: 0, cooldown: 0, hop: -1, dest: -1, tx: sh.x, ty: sh.y };
    } else {
      c.lines = pickContactLines('pirateHailed', f.id, { nazwa: f.name });
      c.choices = [
        { id: CONTACT_CHOICE.ATTACK, label: 'Atakuj', enabled: true, why: '', tone: 'hot' },
        { id: CONTACT_CHOICE.LEAVE, label: 'Odleć', enabled: true, why: '', tone: '' }
      ];
    }
  } else if (f.kind === 'trade') {
    const cel = f.dest >= 0 ? systemLabel(state, f.dest) : '—';
    c.lines = pickContactLines('tradeHail', f.id, { nazwa: f.name, cel });
    c.choices = [
      { id: CONTACT_CHOICE.NEWS, label: 'Zapytaj o wieści', enabled: true, why: '', tone: '' },
      { id: CONTACT_CHOICE.LEAVE, label: 'Odleć', enabled: true, why: '', tone: '' }
    ];
  } else {
    c.lines = pickContactLines('patrolHail', f.id, { nazwa: f.name, frakcja: c.factionName });
    c.choices = [
      { id: CONTACT_CHOICE.REPORT, label: 'Zgłoś się', enabled: true, why: '', tone: '' },
      { id: CONTACT_CHOICE.LEAVE, label: 'Odleć', enabled: true, why: '', tone: '' }
    ];
  }
  c.selected = Math.max(0, c.choices.findIndex((x) => x.enabled));
  return c;
}

function pirateDemandChoices(c, ctx) {
  const credits = Number(ctx.credits) || 0;
  const payOk = credits >= c.ransom;
  const e = c.escape;
  const pct = Math.round(e.chance * 100);
  return [
    { id: CONTACT_CHOICE.FIGHT, label: 'Walcz', enabled: true, why: '', tone: 'hot' },
    {
      id: CONTACT_CHOICE.PAY, label: `Zapłać ${c.ransom} kr — spokój na ${fmtTime(ZONE_CONTACT.ransomPeace)}`,
      enabled: payOk, why: payOk ? '' : `masz ${Math.floor(credits)} kr`, tone: ''
    },
    {
      id: CONTACT_CHOICE.FLEE, label: `Uciekaj nurtem — szansa ${pct}%, paliwo −${e.fuel}`,
      enabled: e.enough, why: e.enough ? 'nieudana = walka' : 'za mało paliwa', tone: ''
    }
  ];
}

/** Nazwa układu na poziomie wiedzy gracza (jak `zoneSystemName`, bez importu stanu strefy). */
function systemLabel(state, i) {
  const s = state.sector.systems[i];
  if (!s) return '—';
  const lv = state.exploration.level[i];
  return lv >= EXPLORE.SCANNED ? s.name : lv === EXPLORE.SEEN ? s.catalog : 'nieznany układ';
}

/** Znacznik informacji z rozmowy na mapie strefy (`state.contactMarks`, najwyżej `markCap`). */
export function addContactMark(state, x, y, label, kind = 'info') {
  if (!Array.isArray(state.contactMarks)) state.contactMarks = [];
  const m = state.contactMarks;
  m.push({ x, y, label, kind, t: state.clock });
  while (m.length > ZONE_CONTACT.markCap) m.shift();
  return m[m.length - 1];
}

/** Znaczniki starsze niż `markTtl` znikają (klatka kontrolera). */
export function pruneContactMarks(state) {
  const m = state.contactMarks;
  if (!m || !m.length) return;
  let k = 0;
  for (let i = 0; i < m.length; i++) if (state.clock - m[i].t <= ZONE_CONTACT.markTtl) m[k++] = m[i];
  m.length = k;
}

/**
 * Najbliższa banda w drodze do (x, y) w promieniu `range` [ly] (indeks albo −1), której gracz NIE widzi (czujniki,
 * przekaźniki rdzenia) — informacja z rozmowy daje coś nowego, nie to, co i tak jest na mapie.
 */
function nearestBand(state, x, y, range, skipId = null) {
  let best = -1;
  let bd = range * range;
  const list = state.fleets.fleets;
  const sh = state.ship;
  const sm = Number.isFinite(sh.zone?.sensorMul) ? sh.zone.sensorMul : 1;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (p.kind !== 'pirate' || !fleetContactable(p) || p.id === skipId) continue;
    if (fleetVisibleToPlayer(p, state.sector, sh, sm)) continue;
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/**
 * Wybór `choiceId` w rozmowie `c`. Skutki w stanie strefy (paliwo, floty, eksploracja, znaczniki, dziennik — przez
 * `log(text, cls)`); zwraca { action, initiator?, credits, reply? }:
 *   'battle' — kontroler zamyka rozmowę i rusza bitwę (`beginEncounter(c.fleetId, initiator)`);
 *   'close'  — rozmowa zamknięta (Odleć);
 *   'reply'  — rozmowa trwa z odpowiedzią floty (`c.lines`), w wyborach zostaje „Odleć”.
 * `credits` — zmiana kredytów gracza (klej). `ctx`: { credits }. Wybór niedostępny → { action: 'none' }.
 */
export function applyContactChoice(state, c, choiceId, ctx = {}, log = () => {}) {
  const ch = c.choices.find((x) => x.id === choiceId);
  if (!ch || !ch.enabled) return { action: 'none', credits: 0 };
  const list = state.fleets.fleets;
  const index = list.findIndex((x) => x.id === c.fleetId);
  const f = list[index];
  const C = ZONE_CONTACT;
  const sh = state.ship;
  switch (choiceId) {
    case CONTACT_CHOICE.FIGHT:
      log(`Kontakt: ${c.name} — walka`, 'hot');
      return { action: 'battle', initiator: c.initiator === 'pirate' ? 'pirate' : 'player', credits: 0 };
    case CONTACT_CHOICE.ATTACK:
      log(`Kontakt: ${c.name} — atak`, 'hot');
      return { action: 'battle', initiator: 'player', credits: 0 };
    case CONTACT_CHOICE.LEAVE:
      return { action: 'close', credits: 0 };
    case CONTACT_CHOICE.PAY: {
      if ((Number(ctx.credits) || 0) < c.ransom) return { action: 'none', credits: 0 };
      if (f) fleetBreakOffPlayer(state.fleets, state.sector, index, C.ransomPeace);
      c.huntPatch = null;
      log(`Okup: ${c.ransom} kr dla ${c.name} — spokój na ${fmtTime(C.ransomPeace)}`);
      setReply(c, pickContactLines('piratePaid', c.fleetId, { czas: fmtTime(C.ransomPeace) }));
      return { action: 'reply', credits: -c.ransom };
    }
    case CONTACT_CHOICE.FLEE: {
      const e = c.escape || (f ? contactEscape(state, f) : null);
      if (!e || sh.fuel < e.fuel) return { action: 'none', credits: 0 };
      sh.fuel = Math.max(0, sh.fuel - e.fuel);
      const ok = !!f && contactEscapeRoll(f) < e.chance;
      if (!ok) {
        log(`Ucieczka nieudana: ${c.name} odcina drogę`, 'hot');
        return { action: 'battle', initiator: 'pirate', credits: 0, escapeFailed: true };
      }
      fleetBreakOffPlayer(state.fleets, state.sector, index, C.escapePeace);
      c.huntPatch = null;
      // nurt od bandy: kurs i prędkość nurtu (stepShip zbije nadmiar ponad limit sam)
      let dx = sh.x - f.x;
      let dy = sh.y - f.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 1e-9) { dx /= d; dy /= d; } else { dx = Math.cos(sh.heading); dy = Math.sin(sh.heading); }
      sh.heading = Math.atan2(dy, dx);
      sh.omega = 0;
      sh.slide = 0;
      sh.vx = dx * e.vA;
      sh.vy = dy * e.vA;
      sh.speed = e.vA;
      sh.drive = 1;
      log(`Ucieczka: ${c.name} zostaje w tyle (paliwo −${e.fuel})`);
      setReply(c, pickContactLines('pirateEscaped', c.fleetId, { nazwa: c.name }));
      return { action: 'reply', credits: 0 };
    }
    case CONTACT_CHOICE.NEWS:
      return { action: 'reply', credits: 0, info: tradeNews(state, c, f, log) };
    case CONTACT_CHOICE.REPORT:
      return { action: 'reply', credits: 0, info: patrolReport(state, c, f, log) };
    default:
      return { action: 'none', credits: 0 };
  }
}

function setReply(c, lines) {
  c.lines = lines;
  c.choices = [{ id: CONTACT_CHOICE.LEAVE, label: 'Odleć', enabled: true, why: '', tone: '' }];
  c.selected = 0;
  c.rev++;
}

/** Flota pytana niedawno — „nic nowego” (pamięć w stanie strefy, nie w zapisie). */
function askedRecently(state, c) {
  if (!state.contactAsked) state.contactAsked = {};
  const t = state.contactAsked[c.fleetId];
  if (Number.isFinite(t) && state.clock - t < ZONE_CONTACT.infoCooldown) return true;
  state.contactAsked[c.fleetId] = state.clock;
  return false;
}

/**
 * Konwój — wieści: układ pogranicza najwyżej `newsSystemRange` od konwoju z poziomem poniżej ZESKANOWANY (najbliższy
 * konwojowi) — poziom wyżej; bez takiego — najbliższa banda w `newsPirateRange` od konwoju (znacznik); bez niej — nic.
 */
function tradeNews(state, c, f, log) {
  const sh = state.ship;
  if (!f || askedRecently(state, c)) { setReply(c, pickContactLines('repeat', c.fleetId)); return { kind: 'none' }; }
  const S = state.sector.systems;
  const lv = state.exploration.level;
  let best = -1;
  let bd = ZONE_CONTACT.newsSystemRange ** 2;
  for (let i = 0; i < S.length; i++) {
    if (S[i].zone === 'core' || lv[i] >= EXPLORE.SCANNED) continue;
    const d = (S[i].x - f.x) ** 2 + (S[i].y - f.y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  if (best >= 0) {
    const s = S[best];
    const next = lv[best] + 1;
    revealSystem(state.exploration, best, next);
    const name = systemLabel(state, best);
    const kier = contactDirection(sh.x, sh.y, s.x, s.y);
    log(`${c.name}: dane o układzie ${name} (${next === EXPLORE.SCANNED ? 'skan' : 'gwiazda'})`, 'disc');
    addContactMark(state, s.x, s.y, `${name} — wg ${c.name}`, 'system');
    setReply(c, pickContactLines('tradeNewsSystem', c.fleetId, { uklad: name, kierunek: kier }));
    return { kind: 'system', index: best, level: next };
  }
  const b = nearestBand(state, f.x, f.y, ZONE_CONTACT.newsPirateRange);
  if (b >= 0) return bandInfo(state, c, b, 'tradeNewsPirates', log);
  setReply(c, pickContactLines('tradeNothing', c.fleetId));
  return { kind: 'none' };
}

/** Patrol — raport: najbliższa banda w `reportPirateRange` od patrolu; bez niej — kryjówka piratów najbliższa patrolowi. */
function patrolReport(state, c, f, log) {
  const sh = state.ship;
  if (!f || askedRecently(state, c)) { setReply(c, pickContactLines('repeat', c.fleetId)); return { kind: 'none' }; }
  const b = nearestBand(state, f.x, f.y, ZONE_CONTACT.reportPirateRange);
  if (b >= 0) return bandInfo(state, c, b, 'patrolPirates', log);
  const S = state.sector.systems;
  let best = -1;
  let bd = Infinity;
  for (const i of state.sector.pirateBases || []) {
    const d = (S[i].x - f.x) ** 2 + (S[i].y - f.y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  if (best < 0) { setReply(c, pickContactLines('patrolNothing', c.fleetId)); return { kind: 'none' }; }
  const s = S[best];
  if (state.exploration.level[best] < EXPLORE.SEEN) revealSystem(state.exploration, best, EXPLORE.SEEN);
  const name = systemLabel(state, best);
  const dist = Math.sqrt((s.x - sh.x) ** 2 + (s.y - sh.y) ** 2);
  log(`${c.name}: kryjówka piratów przy ${name}`, 'hot');
  addContactMark(state, s.x, s.y, `kryjówka piratów — wg ${c.name}`, 'hideout');
  setReply(c, pickContactLines('patrolHideout', c.fleetId, { uklad: name, kierunek: contactDirection(sh.x, sh.y, s.x, s.y), dist: fmt1(dist) }));
  return { kind: 'hideout', index: best };
}

function bandInfo(state, c, b, key, log) {
  const sh = state.ship;
  const p = state.fleets.fleets[b];
  const dist = Math.sqrt((p.x - sh.x) ** 2 + (p.y - sh.y) ** 2);
  log(`${c.name}: ${p.name} widziana ${fmt1(dist)} ly stąd`, 'hot');
  addContactMark(state, p.x, p.y, `${p.name} — widziana (wg ${c.name})`, 'band');
  setReply(c, pickContactLines(key, c.fleetId, { banda: p.name, kierunek: contactDirection(sh.x, sh.y, p.x, p.y), dist: fmt1(dist) }));
  return { kind: 'band', fleetId: p.id };
}

/**
 * Zapis w trakcie rozmowy (SPEC: rozmowa nie jest stanem zapisu): łatki rekordów flot { [fleetId]: pola } — banda, która
 * dopadła Atlasa, wraca do pościgu (F5 w rozmowie = chwila sprzed kontaktu). Bez rozmowy albo bez łatki — null.
 */
export function contactSaveFleetPatch(c) {
  if (!c || !c.huntPatch) return null;
  return { [c.fleetId]: { ...c.huntPatch } };
}
