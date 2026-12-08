// src/game/zone/zoneMode.js
//
// TRYB STRONY (SPEC § „Tryby strony i granice przeładowań”, docs/PLAN-mapa-gwiezdna.md): `ZoneMode.mode` —
// 'system' (świat układu), 'zone' (lot w strefie, świat strony ZAMROŻONY), 'battle' (etap 2). Kontroler czysty (bez
// DOM i three): trzyma stan strefy (`zoneState.js`), automat przejść (`zoneTransitions.js`), kamerę strefy i mapy
// gwiezdnej, a świat strony rusza przez HAKI podane przez klej (`index.html`, blok „STREFA MIĘDZYGWIEZDNA”):
//
//   GRANICA UKŁADU (decyzja użytkownika 2026-11-25, docs/PLAN-mapa-gwiezdna.md § „Granica układu zamiast punktów
//   skoku”): przejścia układ ↔ strefa BEZ KLAWISZA. W układzie klej woła co krok fizyki `boundaryStep(sonda)` —
//   przekroczenie okręgu na zewnątrz rusza wylot, granica zamknięta → 'wall' (klej przycina Atlas na okrąg); w strefie
//   wlot do okręgu znanego układu (`state.crossing`, `zoneState.js`) rusza przylot. Kąt θ wokół gwiazdy zostaje ten sam.
//   `zoomFxLog` — człon przejściowy zoomu kamery strefy (log; pisze słuchacz faz efektów, zeruje koniec / przerwanie).
//
//   hooks.departBlockers()      → { … } pola `departBlockReason` (warunki twarde: blokada masy, kampania, ekran…)
//   hooks.borderGuard()         → true, gdy granicy pilnuje STRAŻ GRANICZNA (blokada): `boundaryStep` → 'guard' — bez
//                                 ściany i bez wylotu (warunki techniczne: ekran, RTS, scena — klej zwraca false)
//   hooks.craftAboard()         → true, gdy fregata zwiadu i eskadry są na pokładzie (granica zamknięta do powrotu)
//   hooks.recallCraft()         — rozkaz powrotu na pokład (fregata, eskadry)
//   hooks.atlasAngle()          → kąt Atlasa wokół gwiazdy strony (podgląd mapy: statek strefy pod tym kątem)
//   hooks.onDepartCharge(tr)    — HUD układu gaśnie, TRAVEL TO gaśnie (POWRÓT skrzydła — w `hold`, `freezeWorld`)
//   hooks.freezeWorld(tr)       — `hold` wylotu i skoku z pola: POWRÓT skrzydła (pod zakryciem — przerwane przejście
//                                 go nie wysyła), dźwięki świata, HUD, CIC, lina holownicza; Atlas stoi
//   hooks.unfreezeWorld(θ, tr)  — `hold` przylotu do układu strony: Atlas za granicą pod kątem θ (kurs `tr.params.heading`)
//   hooks.reloadInto(id, θ, tr) — `hold` przylotu do INNEGO układu: zapis, rekord przejścia, przeładowanie
//   hooks.setZoneView(on)       — obraz strefy (ZoneView / nakładka) zamiast świata
//   hooks.showGameUi(on)        — HUD gry (DOM)
//   hooks.message(text, s, tone)
//   BITWA (etap 2, P4 / P5 — blok „BITWA W STREFIE” w index.html):
//   hooks.battleBegin(battle, tr)     — `hold` przechwycenia na stronie pustki: świat bitwy (Atlas z pędem w miejscu
//                                       bitwy, plan spotkania, fale wroga); false — spotkanie niemożliwe (lot dalej)
//   hooks.reloadIntoBattle(battle, tr) — `hold` przechwycenia na stronie UKŁADU: zapis (`battle`), rekord przejścia,
//                                       przeładowanie do `?strefa=1&wczytaj=1&przejscie=intercept`
//   hooks.disengageBlockers()         → { dead, enemyNear, nearest } (skok w strefę z pola: start — żaden wróg bliżej
//                                       niż 30 km; w `charge` / `out` przerwanie dopiero poniżej 25 km — `nearest` [j.])
//   hooks.onDisengageCharge(tr)       — `charge` skoku z pola: TRAVEL TO gaśnie (POWRÓT skrzydła — w `hold`)
//   hooks.battleResult(battle, tr)    → { outcome, destroyed, heading } — `hold` skoku z pola: wynik (bez zmian świata)
//   hooks.battleClear(battle, tr)     — `hold` skoku z pola, NA KOŃCU (po wyniku, trybie i zamrożeniu): sprzątnięcie
//                                       świata bitwy (wrogowie, wraki, pociski, rakiety, niezebrane kontenery)
//   hooks.arrived(params) — podpis przylotu (`settle`), hooks.mapClosed() — `hold` zamknięcia podglądu mapy,
//   hooks.mapOpened() — `hold` otwarcia podglądu (mapa układu CIC zamyka się dopiero pod zakryciem)
//   hooks.viewReady()           → false, gdy obraz strefy (ZoneView, etap 1B) jeszcze nie gotowy (wypiek, rozgrzewka):
//                                 `hold` przejść, które WŁĄCZAJĄ scenę strefy (wylot, podgląd mapy), trzyma zakrycie do
//                                 gotowości (limit `ZONE_VIEW_WAIT_S`); brak haka / wartość inna niż false = gotowy
//
// Gra przełącza scenę, zamraża, teleportuje, zapisuje i przeładowuje TYLKO w `hold` (cover = 1). Floty sektora liczą
// się w każdym trybie (`stepZone(…, inZone)`).

import { SECTOR_FLIGHT } from '../sector/sectorFlight.js';
import { EXPLORE } from '../sector/sectorExploration.js';
import { cornerAngle, headingAcross } from '../sector/sectorZone.js';
import { STAR_CLASSES } from '../sector/sectorStars.js';
import { createZoneTransitions, ZoneTransitionFx } from './zoneTransitions.js';
import {
  stepZone, departIntoZone, arriveInSystem, zoneSystemName, zoneLog, zoneActiveScan,
  setZoneAutopilotSystem, setZoneAutopilotPoint, zoneRouteIndex, setZoneRoute, placeShipAtSystem
} from './zoneState.js';
import { departBlockReason, arriveBlockReason, BOUNDARY_CRAFT_MESSAGE, BOUNDARY_WARN_MESSAGE } from './zoneRules.js';
import { applyPlayerBattle, FLEET_MODE } from '../sector/sectorFleets.js';
import { zoneScreenUnit } from '../../render/zoneScreen.js';
import { ZONE_BATTLE } from './zoneBattle.js';
import {
  contactCandidate, openContact, applyContactChoice, contactSaveFleetPatch, pruneContactMarks, fleetHuntsPlayer,
  CONTACT_CHOICE, ZONE_CONTACT
} from './zoneContact.js';
import { zoneFleetVisible } from './zoneState.js';

/** Wynik `boundaryClosed`: granicy pilnuje straż graniczna (`boundaryStep` → 'guard'). */
const BOUNDARY_GUARDED = Symbol('straż graniczna');

/**
 * Kamera strefy: lot jak w demie, mapa — swobodna; zoom przejść (SPEC P1–P3). Liczby w JEDNOSTKACH NA LY (px logiczne —
 * klatka 720 px; `src/render/zoneScreen.js`): zoom kamery [px CSS / ly] = stała × `zm.unit` (wysokość okna / 720), więc
 * kadr w ly jest ten sam w każdym oknie. `fitZoom` (cała mapa) — z prawdziwych px. Najbliższe przybliżenie gracza
 * (`zoomMaxUser`) = 4 × lot (zgłoszenie 2026-11-27: „przybliżenie zablokowane za bardzo” — dawniej 420, 2,2 × lot).
 */
export const ZONE_CAMERA = Object.freeze({
  flight: 190,
  near: 420,
  close: 2000,
  zoomMaxUser: 760,
  omega: 2.6,
  lead: 2.5,
  leadMax: 0.22,
  zoomSpeed: 0.1,
  zoomBurn: 0.07,
  zoomRate: 1.2,
  zoomEase: 7,
  panSpeed: 1.2
});

/** Najdłużej tyle [s] `hold` czeka na obraz strefy (`hooks.viewReady`) — potem zwolnienie z ostrzeżeniem. */
export const ZONE_VIEW_WAIT_S = 20;
/** Ten sam komunikat granicy zamkniętej najwyżej co tyle [s] (Atlas dociśnięty do ściany). */
export const ZONE_BOUNDARY_MSG_S = 2.5;

const ease = (u) => { const t = u < 0 ? 0 : u > 1 ? 1 : u; return t * t * (3 - 2 * t); };
const logLerp = (a, b, u) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * u);

/**
 * Kontroler trybu strony. `opts`: `sector`, `pageSystemId` (układ strony albo null na stronie pustki), `voidPage`,
 * `hooks`, `fx` (rejestr efektów przejść — domyślnie wspólny).
 */
export function createZoneMode(opts) {
  const sector = opts.sector;
  const hooks = opts.hooks || {};
  const call = (name, ...args) => (typeof hooks[name] === 'function' ? hooks[name](...args) : undefined);
  const pageIndex = opts.pageSystemId ? sector.indexOf.get(opts.pageSystemId) : undefined;
  const zm = {
    sector,
    pageSystemId: opts.pageSystemId || null,
    pageIndex: pageIndex === undefined ? -1 : pageIndex,
    voidPage: !!opts.voidPage,
    mode: 'system',
    state: null,
    transitions: createZoneTransitions({ fx: opts.fx || ZoneTransitionFx }),
    /** Kamera strefy: środek [ly], zoom [px CSS / ly], mnożnik lotu, swobodna (mapa). */
    cam: { x: 0, y: 0, vx: 0, vy: 0, zoom: ZONE_CAMERA.flight, zoomTarget: ZONE_CAMERA.flight, zoomMul: 1, free: false, init: false, panX: 0, panY: 0 },   // zoom [px CSS / ly] (jednostka 1 — klatka 720)
    /** Mapa gwiezdna: otwarta (podgląd z układu albo mapa w strefie), wybrany układ. */
    map: { open: false, selected: -1, from: 'system' },
    /** Wylot czekający na powrót fregaty / eskadr na pokład (żądanie narzędzi `requestDepart`). */
    pendingDepart: null,
    /** Kąt θ ostatniego wejścia do układu strony przez granicę [rad] (zapis `system`) albo null. */
    entryAngle: null,
    /** Człon przejściowy zoomu kamery strefy (log; 0 — brak): pisze słuchacz faz efektów, zeruje koniec przejścia. */
    zoomFxLog: 0,
    /** Granica: odwołanie jednostek w pasie ostrzegawczym już wysłane; zegar i tekst ostatniego komunikatu ściany. */
    _beltRecall: false,
    _clock: 0,
    _msgAt: -1e9,
    _msgText: '',
    /** Przejście wznowione po przeładowaniu: klatki gry narysowane pod zakryciem. */
    _resumeFrames: -1,
    /** `hold` czekający na obraz strefy: { tr, t } albo null. */
    _viewWait: null,
    /**
     * Spotkanie w toku (tryb 'battle'): { fleetId, initiator, x, y, heading, lastSystemId, name } — miejsce w strefie
     * [ly] i kurs Atlasa z chwili przechwycenia (położenie `battle` zapisu) albo null.
     */
    battle: null,
    /** Skok z pola bitwy czekający na powrót fregaty / eskadr na pokład. */
    pendingDisengage: false,
    /**
     * ROZMOWA Z FLOTĄ (spotkania flot — src/game/zone/zoneContact.js): rekord rozmowy albo null. W rozmowie czas strefy
     * stoi (floty, zegar, lot), autopilot wyłączony, kamera trzyma obie strony w kadrze; kolejka przechwyceń czeka.
     */
    contact: null,
    /** Flota w zasięgu kontaktu (indeks albo −1) — podpowiedź HUD-u „F: kontakt”, liczona co klatkę w strefie. */
    contactNear: -1,
    _contactZoom: 0,
    /** Kadr strefy [px CSS] (`setViewport`) i jednostka ekranu strefy (wysokość / 720 — `zoneScreenUnit`). */
    viewW: 1280,
    viewH: 720,
    unit: 1,

    setState(state) {
      zm.state = state;
      zm.cam.init = false;
      return zm;
    },

    get worldFrozen() { return zm.mode === 'zone'; },
    /** Wejście w kontekście 'zone': tryb strefy albo otwarta mapa gwiezdna. */
    get inputZone() { return zm.mode === 'zone' || zm.map.open; },
    /** Obraz strefy zamiast świata: tryb strefy albo podgląd mapy z układu. */
    get showsZone() { return zm.mode === 'zone' || zm.map.open; },
    get transition() { return zm.transitions.current; },
    get locked() { return zm.transitions.locked; },
    /** Rozmowa z flotą otwarta i „Odleć” jest w wyborach (Esc = odlot; bez niego Esc otwiera menu). */
    get contactCanLeave() { return !!zm.contact && zm.contact.choices.some((x) => x.id === CONTACT_CHOICE.LEAVE && x.enabled); },

    /** `systemId` zapisu gracza: układ strony, na stronie pustki — ostatnio opuszczony. */
    saveSystemId() {
      if (zm.voidPage || !zm.pageSystemId) return zm.state?.lastSystemId || 'sol';
      return zm.pageSystemId;
    },

    /** Położenie gracza do bloku zapisu strefy. */
    saveLocation() {
      // przechwycenie przed `hold` (charge / out — z efektami etapu 3 do ~2,5 s): banda ma już przerwę w pościgu, więc
      // zapis `zone` gubiłby bitwę — F5 wraca do spotkania (przegląd etapu 2, uwaga 3)
      const tr = zm.transitions.current;
      if (tr && tr.kind === 'intercept' && (tr.phase === 'charge' || tr.phase === 'out')) {
        const p = tr.params;
        return zm.battleLocation({ fleetId: p.fleetId, initiator: p.initiator, x: p.x, y: p.y, heading: p.heading, lastSystemId: zm.state?.lastSystemId || null });
      }
      if (zm.mode === 'zone') return { kind: 'zone' };
      if (zm.mode === 'battle' && zm.battle) return zm.battleLocation();
      return { kind: 'system', id: zm.saveSystemId(), angle: Number.isFinite(zm.entryAngle) ? zm.entryAngle : null };
    },

    /** Tryb strefy od startu strony (wczytany zapis w strefie, strona pustki bez zapisu). */
    enterZoneDirect() {
      zm.mode = 'zone';
      zm.map.open = false;
      zm.cam.init = false;
      zm.cam.free = false;
      zm.cam.zoom = zm.cam.zoomTarget = ZONE_CAMERA.flight * zm.unit;
      call('setZoneView', true);
      call('showGameUi', false);
    },

    /** Położenie `battle` zapisu (SPEC § „Zapis”: spotkanie od początku) dla spotkania `b`. */
    battleLocation(b = zm.battle) {
      if (!b) return null;
      return {
        kind: 'battle', x: b.x, y: b.y, heading: b.heading, fleetId: b.fleetId, initiator: b.initiator,
        lastSystemId: b.lastSystemId || zm.state?.lastSystemId || null
      };
    },

    /**
     * Tryb bitwy od startu strony (zapis w bitwie — F5, „Wczytaj”, przeładowanie przechwycenia ze strony układu):
     * spotkanie z położenia `battle`; świat bitwy buduje gra (`battleBegin` z kleju po `applyZoneSave`).
     */
    enterBattleDirect(loc) {
      const st = zm.state;
      const f = st?.fleets?.fleets?.find((x) => x.id === loc?.fleetId);
      zm.battle = {
        fleetId: loc?.fleetId || null, initiator: loc?.initiator === 'player' ? 'player' : 'pirate',
        x: Number(loc?.x) || 0, y: Number(loc?.y) || 0, heading: Number(loc?.heading) || 0,
        lastSystemId: loc?.lastSystemId || st?.lastSystemId || null, name: f ? String(f.name || '') : ''
      };
      zm.mode = 'battle';
      zm.map.open = false;
      zm.cam.free = false;
      zm.pendingDisengage = false;
      if (st) st.player.active = false;
      call('setZoneView', false);
      call('showGameUi', true);
      return zm.battle;
    },

    /** Strona pustki bez zapisu strefy: Atlas za granicą Układu Słonecznego pod kątem rogu NE (jak po wylocie z gry). */
    startFreshVoid() {
      departIntoZone(zm.state, 'sol', cornerAngle(0), cornerAngle(0));
      zm.state.ship.vx = 0; zm.state.ship.vy = 0; zm.state.ship.speed = 0; zm.state.ship.drive = 0;
      zm.enterZoneDirect();
    },

    // ── wylot (P1) ──────────────────────────────────────────────────────────────────────────────────────────

    /**
     * GRANICA UKŁADU w świecie strony — klej co krok fizyki w trybie układu. `b` — sonda Atlasa (`boundaryProbe`:
     * dist, vr, theta) + { R (promień granicy), belt (pas ostrzegawczy), heading (kurs Atlasa) }. Zwraca 'depart'
     * (przekroczenie na zewnątrz — wylot ruszył), 'guard' (blokada — pilnuje straż, bez ściany), 'wall' (granica zamknięta albo Atlas za okręgiem bez wylotu — klej
     * przycina położenie i ruch na zewnątrz, `clampToBoundary`) albo null. W trakcie wylotu (`charge` / `out`) — null:
     * Atlas leci dalej, okręgu po starcie się nie sprawdza (warunki twarde — `frame`).
     */
    boundaryStep(b) {
      if (zm.mode !== 'system' || zm.voidPage || zm.pageIndex < 0 || !b) return null;
      const tr = zm.transitions.current;
      if (tr && tr.kind === 'depart') return null;
      const R = Number(b.R) || 0;
      const belt = Math.max(0, Number(b.belt) || 0);
      const outward = b.vr > 0;
      // daleko od granicy — nic (hak jednostek dopiero w pasie ostrzegawczym: krok fizyki bez przeglądu list)
      if (b.dist <= R - belt) { zm._beltRecall = false; return null; }
      // STRAŻ GRANICZNA (blokada — `boundaryGuarded`, część decyzji `boundaryClosed`): już w pasie ostrzegawczym, przed
      // odwołaniem jednostek i ścianą za okręgiem — bez ściany, bez wylotu; klej nie przycina Atlasa
      if (boundaryGuarded()) { zm._beltRecall = false; return 'guard'; }
      if (b.dist <= R && !outward) return null;
      // za okręgiem w ruchu do środka (przerwany wylot) — z powrotem na okrąg
      if (b.dist > R && !outward) return 'wall';
      const aboard = call('craftAboard') !== false;
      // pas ostrzegawczy: jednostki poza okrętem, Atlas leci ku granicy — odwołanie raz na wejście w pas
      if (!aboard && !zm._beltRecall) { zm._beltRecall = true; call('recallCraft'); boundaryMessage(BOUNDARY_WARN_MESSAGE, 'warn'); }
      if (b.dist <= R) return null;
      const why = boundaryClosed(aboard);
      if (why === BOUNDARY_GUARDED) return 'guard';
      if (why !== null) { if (why) boundaryMessage(why, 'warn'); return 'wall'; }
      zm.pendingDepart = { theta: b.theta, heading: Number.isFinite(b.heading) ? b.heading : b.theta };
      startDepart();
      const cur = zm.transitions.current;
      return cur && cur.kind === 'depart' ? 'depart' : 'wall';
    },

    /**
     * Wylot z układu strony przez granicę pod kątem θ z kursem `heading` (narzędzia, ZoneDev — bez okręgu: warunki
     * twarde i powrót jednostek). Zwraca powód odmowy albo null (start albo czekanie na powrót fregaty / eskadr).
     */
    requestDepart(theta, heading = theta) {
      const f = call('departBlockers') || {};
      const reason = departBlockReason({ ...f, transition: zm.transitions.active || !!zm.pendingDepart });
      if (reason) { call('message', reason, 2.2, 'warn'); return reason; }
      if (zm.mode !== 'system' || zm.voidPage || zm.pageIndex < 0) {
        const r = 'GRANICA UKŁADU: WYLOT NIEDOSTĘPNY';
        call('message', r, 2, 'warn');
        return r;
      }
      const th = Number.isFinite(theta) ? theta : cornerAngle(0);
      zm.pendingDepart = { theta: th, heading: Number.isFinite(heading) ? heading : th };
      if (!call('craftAboard')) {
        call('recallCraft');
        call('message', BOUNDARY_CRAFT_MESSAGE, 3, 'warn');
        return null;
      }
      startDepart();
      return null;
    },

    /** Przerwanie oczekiwania na wylot (żądanie narzędzi czekające na powrót jednostek). */
    cancelPendingDepart(msg = null) {
      if (!zm.pendingDepart) return;
      zm.pendingDepart = null;
      if (msg) call('message', msg, 1.6, 'warn');
    },

    // ── przylot (P2) ────────────────────────────────────────────────────────────────────────────────────────

    /**
     * Wejście ze strefy do najbliższego układu pod bieżącym kątem statku (narzędzia, ZoneDev — bez wlotu do okręgu;
     * w grze przylot rusza sam, `state.crossing`). Zwraca powód odmowy albo null.
     */
    requestArrive() {
      const st = zm.state;
      if (zm.mode !== 'zone') { const r = 'WEJŚCIE DO UKŁADU: TYLKO W STREFIE'; call('message', r, 2, 'warn'); return r; }
      const index = st.near.index;
      const reason = arriveBlockReason({ transition: zm.transitions.active, level: index >= 0 ? st.exploration.level[index] : 0 });
      if (reason) { call('message', reason, 2, 'warn'); return reason; }
      const sys = sector.systems[index];
      startArrive(index, Math.atan2(st.ship.y - sys.y, st.ship.x - sys.x), st.ship.heading);
      return null;
    },

    // ── bitwa (zaczep etapu 2) ──────────────────────────────────────────────────────────────────────────────

    /**
     * Start spotkania z bandą piratów (przechwycenie — zdarzenie floty, albo atak gracza): przejście `intercept` (P4).
     * Kierunek bandy od Atlasa w strefie → strona przylotu wroga w bitwie. Zwraca true, gdy przejście ruszyło.
     */
    beginEncounter(fleetId, initiator) {
      const st = zm.state;
      if (!st || zm.mode !== 'zone' || zm.transitions.active) return false;
      if (zm.contact) closeContact();
      const f = st.fleets.fleets.find((x) => x.id === fleetId);
      if (!f || f.kind !== 'pirate' || f.mode === FLEET_MODE.GONE || f.mode === FLEET_MODE.DOCKED) return false;
      const sh = st.ship;
      let dx = f.x - sh.x;
      let dy = f.y - sh.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 1e-9) { dx /= d; dy /= d; } else { dx = 0; dy = 0; }
      const who = initiator === 'player' ? 'player' : 'pirate';
      zm.map.open = false;
      zm.cam.free = false;
      st.autopilot = null;
      zoneLog(st, who === 'player' ? `Atak: ${f.name}` : `Przechwycenie: ${f.name}`);
      call('message', `${who === 'player' ? 'ATAK' : 'PRZECHWYCENIE'}: ${String(f.name).toUpperCase()} — WYJŚCIE Z NURTU`, 2.6, 'warn');
      return zm.transitions.start('intercept', {
        seed: ((st.clock * 1000) >>> 0) ^ 0x1e7c3a,
        params: {
          fleetId: f.id, initiator: who, x: sh.x, y: sh.y, heading: sh.heading, dirX: dx, dirY: dy,
          tint: '#ff4b3a', reload: !zm.voidPage, targetName: String(f.name || '')
        }
      });
    },

    /**
     * Skok w strefę z pola bitwy (P5, Enter): żaden wróg bliżej niż 30 km (po zwycięstwie zawsze), Atlas cały;
     * fregata zwiadu i eskadry wracają na pokład przed skokiem. Zwraca powód odmowy albo null.
     */
    requestDisengage() {
      if (zm.mode !== 'battle' || !zm.battle) return 'SKOK W STREFĘ: TYLKO Z POLA BITWY';
      if (zm.transitions.active || zm.pendingDisengage) return 'SKOK W STREFĘ: TRWA';
      const why = disengageRecheck();
      if (why) { call('message', why, 2.2, 'warn'); return why; }
      if (!call('craftAboard')) {
        zm.pendingDisengage = true;
        call('recallCraft');
        call('message', 'SKOK W STREFĘ: CZEKAM NA POWRÓT FREGATY ZWIADU I ESKADR NA POKŁAD', 3, 'warn');
        return null;
      }
      startDisengage();
      return null;
    },

    /** Dawny atak (F) — dziś kontakt z flotą (`hail`); walka zaczyna się z rozmowy. */
    attack() { return zm.hail(); },

    // ── spotkania flot: kontakt i rozmowa (src/game/zone/zoneContact.js) ─────────────────────────────────────────

    /**
     * Kontakt (F / pad RT): najbliższa widoczna flota w drodze bliżej niż `ZONE_CONTACT.range` — rozmowa. Banda, która
     * goni Atlasa, stawia warunki jak przy przechwyceniu. Zwraca rekord rozmowy albo null.
     */
    hail() {
      if (zm.mode !== 'zone' || zm.locked || zm.contact) return null;
      const st = zm.state;
      const i = contactCandidate(st, (f) => zoneFleetVisible(st, f));
      if (i < 0) { call('message', `KONTAKT: BRAK FLOTY BLIŻEJ NIŻ ${String(ZONE_CONTACT.range).replace('.', ',')} LY`, 2, 'warn'); return null; }
      const f = st.fleets.fleets[i];
      return zm.openContact(i, fleetHuntsPlayer(f) ? 'pirate' : 'player', 'hail');
    },

    /** Rozmowa z flotą `index` (`initiator` 'pirate' — banda dopadła Atlasa). Zwraca rekord albo null. */
    openContact(index, initiator = 'player', source = 'hail') {
      const st = zm.state;
      if (!st || zm.mode !== 'zone' || zm.transitions.active || zm.contact) return null;
      const c = openContact(st, index, initiator, { credits: Number(call('credits')) || 0 });
      if (!c) return null;
      c.source = source;
      zm.contact = c;
      zm.map.open = false;
      zm.cam.free = false;
      st.autopilot = null;
      st.input.thrust = 0; st.input.turn = 0; st.input.burn = false;
      zm._contactZoom = zm.cam.zoomTarget;
      zoneLog(st, `${c.demands && c.initiator === 'pirate' ? 'Przechwycenie' : 'Kontakt'}: ${c.name}`, c.demands ? 'hot' : '');
      call('contactOpened', c);
      return c;
    },

    /** Wybór w rozmowie: strzałki (`d` = ±1, z pominięciem niedostępnych). */
    contactMove(d) {
      const c = zm.contact;
      if (!c || !c.choices.length) return -1;
      const n = c.choices.length;
      let k = c.selected;
      for (let s = 0; s < n; s++) {
        k = (k + (d > 0 ? 1 : -1) + n) % n;
        if (c.choices[k].enabled) break;
      }
      c.selected = k;
      return k;
    },

    /** Zaznaczenie wyboru `k` (mysz nad wierszem). */
    contactSelect(k) {
      const c = zm.contact;
      if (c && k >= 0 && k < c.choices.length && c.choices[k].enabled) c.selected = k;
    },

    /** Enter / pad A: zaznaczony wybór. */
    contactConfirm() {
      const c = zm.contact;
      return c ? zm.contactChoose(c.selected) : null;
    },

    /** Esc / pad B: „Odleć”, gdy jest w wyborach (banda, która stawia warunki, go nie daje). */
    contactLeave() {
      const c = zm.contact;
      if (!c) return null;
      const k = c.choices.findIndex((x) => x.id === CONTACT_CHOICE.LEAVE && x.enabled);
      if (k < 0) { call('message', 'KONTAKT: NIE DA SIĘ ODLECIEĆ — WYBIERZ', 1.6, 'warn'); return null; }
      return zm.contactChoose(k);
    },

    /**
     * Wybór `k` (indeks wyboru albo id) w rozmowie: skutki z `applyContactChoice`; bitwa — rozmowa zamyka się i rusza
     * przejście `intercept`; okup — kredyty przez hak `addCredits`. Zwraca wynik albo null.
     */
    contactChoose(k) {
      const c = zm.contact;
      if (!c) return null;
      const st = zm.state;
      const ch = typeof k === 'string' ? c.choices.find((x) => x.id === k) : c.choices[k];
      if (!ch) return null;
      if (!ch.enabled) { call('message', `${ch.label.toUpperCase()}: NIEDOSTĘPNE${ch.why ? ` — ${ch.why.toUpperCase()}` : ''}`, 1.8, 'warn'); return null; }
      const r = applyContactChoice(st, c, ch.id, { credits: Number(call('credits')) || 0 }, (text, cls) => zoneLog(st, text, cls));
      if (r.action === 'none') return r;
      if (r.credits) call('addCredits', r.credits);
      if (r.action === 'battle') {
        closeContact();
        if (r.escapeFailed) call('message', `UCIECZKA NIEUDANA — ${String(c.name).toUpperCase()} ODCINA DROGĘ`, 2.6, 'warn');
        zm.beginEncounter(c.fleetId, r.initiator);
      } else if (r.action === 'close') closeContact();
      call('contactChanged', c, r);
      return r;
    },

    /**
     * Łatki migawki flot do zapisu w trakcie rozmowy (rozmowa nie jest stanem zapisu: banda, która dopadła Atlasa, w
     * zapisie wraca do pościgu — F5 w rozmowie = chwila sprzed kontaktu) albo null.
     */
    saveFleetPatch() {
      return contactSaveFleetPatch(zm.contact);
    },

    /** Skan aktywny (X). */
    scan() {
      if (zm.mode !== 'zone' || zm.locked || zm.contact) return -1;
      const n = zoneActiveScan(zm.state);
      if (n < 0) call('message', `SKAN: ŁADOWANIE (${Math.ceil(zm.state.scanCd)} s)`, 1.2, 'warn');
      return n;
    },

    // ── mapa gwiezdna (P3) ──────────────────────────────────────────────────────────────────────────────────

    /** Klawisz mapy: w układzie — podgląd (przejście mapOpen / mapClose), w strefie — kamera swobodna. */
    toggleMap() {
      if (zm.transitions.active || zm.contact) return zm.map.open;
      if (zm.mode === 'zone') {
        zm.map.open = !zm.map.open;
        zm.map.from = 'zone';
        zm.cam.free = zm.map.open;
        if (zm.map.open) { zm.cam.panX = 0; zm.cam.panY = 0; zm.cam.zoomTarget = Math.max(fitZoom(), zm.cam.zoom * 0.5); }
        else zm.cam.zoomTarget = ZONE_CAMERA.flight * zm.unit;
        return zm.map.open;
      }
      if (zm.mode !== 'system') return false;
      zm.transitions.start(zm.map.open ? 'mapClose' : 'mapOpen', { params: { systemId: zm.pageSystemId || '' } });
      return !zm.map.open;
    },

    /**
     * Podgląd mapy z układu zamknięty OD RAZU, bez przejścia (fabuła blokuje wejście albo zamraża świat — inaczej
     * podgląd zasłaniałby scenę, a M i klik nie działają). Zwraca true, gdy był otwarty.
     */
    closeMapNow() {
      const tr = zm.transitions.current;
      if (tr && (tr.kind === 'mapOpen' || tr.kind === 'mapClose')) zm.transitions.abort();
      if (zm.mode !== 'system' || !zm.map.open) return false;
      zm.map.open = false;
      zm.cam.free = false;
      call('setZoneView', false);
      return true;
    },

    /** Wybór układu na mapie (LPM) — indeks albo −1. */
    select(index) {
      zm.map.selected = Number.isInteger(index) ? index : -1;
    },

    /** „WYZNACZ KURS” do wybranego (albo podanego) układu. */
    plotRoute(index = zm.map.selected) {
      if (zm.contact) return null;
      const sys = sector.systems[index];
      if (!sys) { call('message', 'MAPA: WYBIERZ UKŁAD (LPM)', 1.6, 'warn'); return null; }
      if (index === zm.pageIndex && zm.mode === 'system') { call('message', 'MAPA: TO TEN UKŁAD', 1.4, 'warn'); return null; }
      setZoneRoute(zm.state, sys.id);
      zoneLog(zm.state, `Kurs wyznaczony: ${zoneSystemName(zm.state, index)}`);
      call('message', `KURS: ${zoneSystemName(zm.state, index).toUpperCase()}`, 2, 'good');
      call('routeChanged', sys.id);
      return zm.state.route;
    },

    clearRoute() {
      setZoneRoute(zm.state, null);
      call('routeChanged', null);
    },

    /** Autopilot (T): do okręgu (granicy) układu celu trasy, a bez trasy — wybranego układu; wlot rusza przylot. */
    autopilotToRoute() {
      if (zm.mode !== 'zone' || zm.contact) return null;
      const i = zoneRouteIndex(zm.state) >= 0 ? zoneRouteIndex(zm.state) : zm.map.selected;
      if (i < 0) { call('message', 'AUTOPILOT: BRAK CELU (MAPA: LPM — UKŁAD, R — KURS)', 1.8, 'warn'); return null; }
      return setZoneAutopilotSystem(zm.state, i);
    },

    /** PPM w strefie: układ → autopilot przez jego granicę (okrąg), pustka → do punktu. */
    autopilotAt(index, x, y) {
      if (zm.mode !== 'zone' || zm.contact) return null;
      if (index >= 0) { zm.map.selected = index; return setZoneAutopilotSystem(zm.state, index); }
      return setZoneAutopilotPoint(zm.state, x, y);
    },

    // ── klatka ──────────────────────────────────────────────────────────────────────────────────────────────

    /**
     * Klatka kontrolera: `realDt` (przejścia, kamera), `gameDt` (czas gry: floty, lot; 0 w pauzie), `input` —
     * { thrust, turn, burn, manual, panX, panY } z akcji (lot w strefie, przesuw mapy).
     */
    frame(realDt, gameDt, input) {
      const st = zm.state;
      if (!st) return;
      syncUnit();
      if (realDt > 0) zm._clock += realDt;
      zm.transitions.step(realDt);
      // `hold` przejścia, które włączyło scenę strefy: zwolnienie po gotowości obrazu (ZoneView.ready)
      if (zm._viewWait) stepViewWait(realDt);
      // wylot: warunki od nowa w każdej klatce czekania i faz `charge` / `out` — odmowa przerywa przejście
      if (zm.pendingDepart && !zm.transitions.active) {
        const why = departRecheck();
        if (why) { zm.pendingDepart = null; call('message', `SKOK W STREFĘ PRZERWANY — ${why}`, 2.4, 'warn'); }
        else if (call('craftAboard')) startDepart();
      }
      const trd = zm.transitions.current;
      if (trd && trd.kind === 'depart' && (trd.phase === 'charge' || trd.phase === 'out')) {
        const why = departRecheck(true);
        if (why) { call('message', `SKOK W STREFĘ PRZERWANY — ${why}`, 2.4, 'warn'); zm.transitions.abort(); }
      }
      // skok z pola bitwy: czekanie na pokład i fazy `charge` / `out` — warunki od nowa (wróg bliżej niż 30 km przerywa)
      if (zm.pendingDisengage && !zm.transitions.active) {
        const why = zm.mode === 'battle' ? disengageRecheck() : 'SKOK W STREFĘ: TYLKO Z POLA BITWY';
        if (why) { zm.pendingDisengage = false; call('message', `SKOK W STREFĘ PRZERWANY — ${why}`, 2.4, 'warn'); }
        else if (call('craftAboard')) startDisengage();
      }
      if (trd && trd.kind === 'disengage' && (trd.phase === 'charge' || trd.phase === 'out')) {
        const why = disengageRecheck(true);
        if (why) { call('message', `SKOK W STREFĘ PRZERWANY — ${why}`, 2.4, 'warn'); zm.transitions.abort(); }
      }
      // `hold` czekający na obraz strefy: statek strefy stoi pod zakryciem (miejsce wylotu / bitwy bez dryfu), floty
      // i zegar idą dalej
      const inZone = zm.mode === 'zone' && !zm._viewWait;
      // rozmowa z flotą zamknięta, gdy gracz wyszedł ze strefy (przejście inną drogą — narzędzia, błąd)
      if (zm.contact && zm.mode !== 'zone') closeContact();
      // ROZMOWA: czas strefy stoi (floty, zegar, lot) — `stepZone` z dt 0 nic nie liczy
      const talking = !!zm.contact;
      if (inZone) {
        const lock = zm.locked || talking;
        const si = st.input;
        if (lock) { si.thrust = 0; si.turn = 0; si.burn = false; }
        else { si.thrust = input?.thrust || 0; si.turn = input?.turn || 0; si.burn = !!input?.burn; }
        stepZone(st, talking ? 0 : gameDt, true, !lock && !!input?.manual);
      } else {
        stepZone(st, gameDt, false);
      }
      // przechwycenia z kolejki — po trwającym przejściu i rozmowie (przegląd etapu 2, uwaga 7: dawniej zdarzenie
      // ginęło, gdy trwało inne przejście albo gdy w jednym kroku przyszły dwa; banda ma już wtedy przerwę w pościgu)
      if (st.encounters.length && !zm.transitions.active && !zm.contact) takeEncounters();
      if (inZone && !zm.contact && !zm.transitions.active) {
        zm.contactNear = contactCandidate(st, (f) => zoneFleetVisible(st, f));
        pruneContactMarks(st);
      } else if (!zm.contact) zm.contactNear = -1;
      // granica układu w strefie: wlot do okręgu znanego układu w ruchu do środka → przylot bez klawisza
      if (inZone && st.crossing && !zm.transitions.active && !zm.contact) {
        const c = st.crossing;
        st.crossing = null;
        const why = arriveBlockReason({ transition: false, level: st.exploration.level[c.index] });
        if (!why) startArrive(c.index, c.angle, c.heading);
      }
      if (!zm.transitions.current) zm.zoomFxLog = 0;
      stepCamera(realDt, input);
      if (zm._resumeFrames >= 0 && zm.transitions.phase === 'hold') {
        zm._resumeFrames++;
        if (zm._resumeFrames >= 3) { zm._resumeFrames = -1; zm.transitions.release(); }
      }
    },

    /** Przejście wznowione po przeładowaniu (strona układu po przylocie): od `hold`, `in` po pierwszych klatkach gry. */
    resumeTransition(rec) {
      if (!rec || zm.transitions.active) return false;
      zm.transitions.start(rec.kind, { seed: rec.seed, params: rec.params, from: 'hold' });
      zm._resumeFrames = 0;
      return true;
    },

    /** Zoom kamery (kółko / akcje): czynnik × (> 1 — przybliżenie). */
    zoomBy(f) {
      syncUnit();
      const z = Math.max(fitZoom(), Math.min(ZONE_CAMERA.zoomMaxUser * zm.unit, zm.cam.zoomTarget * f));
      zm.cam.zoomTarget = z;
      if (zm.mode === 'zone' && !zm.map.open && z < ZONE_CAMERA.flight * zm.unit * 0.5) {
        // oddalenie w locie daleko → mapa (kamera swobodna)
        zm.map.open = true; zm.map.from = 'zone'; zm.cam.free = true; zm.cam.panX = 0; zm.cam.panY = 0;
      }
      return z;
    },

    /** Kadr strefy [px CSS] (klej co klatkę): rozmiar okna i jednostka ekranu (`zm.unit`). */
    setViewport(W, H) {
      if (W > 0) zm.viewW = W;
      if (H > 0) zm.viewH = H;
      syncUnit();
    },

    /** Przybliżenie gracza na końcu zakresu (najbliżej) — z jednostką ekranu. */
    atZoomMax() {
      return zm.cam.zoomTarget >= ZONE_CAMERA.zoomMaxUser * zm.unit * 0.999;
    },

    /** Przesuw kamery mapy [ly]. */
    panBy(dx, dy) {
      zm.cam.panX += dx;
      zm.cam.panY += dy;
    },

    fitZoom
  };

  /**
   * Jednostka ekranu z bieżącej wysokości kadru; przy zmianie (okno, rozdzielczość) zoom kamery [px CSS / ly] idzie
   * za nią — kadr w ly zostaje.
   */
  function syncUnit() {
    const u = zoneScreenUnit(zm.viewH);
    if (u === zm.unit) return;
    const k = u / zm.unit;
    zm.unit = u;
    const cam = zm.cam;
    cam.zoom *= k;
    cam.zoomTarget *= k;
    if (cam.view) cam.view *= k;
  }

  function fitZoom() {
    const B = sector.bounds;
    return Math.min(zm.viewW / (B.x1 - B.x0 + 10), zm.viewH / (B.y1 - B.y0 + 8));
  }

  /**
   * STRAŻ GRANICZNA (hak `borderGuard`, blok „STRAŻ GRANICZNA” w index.html): true — blokadę granicy egzekwuje straż
   * (boje, patrole, flota), nie ściana; zamknięcia techniczne (ekran, RTS, scena fabuły) klej zgłasza jako false.
   */
  function boundaryGuarded() {
    return call('borderGuard') === true;
  }

  /**
   * DECYZJA „GRANICA ZAMKNIĘTA” (jedno miejsce — zaczep straży granicznej, SPEC § „Straż graniczna”): powód (tekst
   * komunikatu ściany; '' — ściana bez komunikatu: podgląd mapy, inne przejście, żądanie narzędzi w toku) albo null —
   * granica otwarta. `aboard` — fregata zwiadu i eskadry na pokładzie (hak `craftAboard`).
   */
  function boundaryClosed(aboard) {
    // straż graniczna (blokada pilnowana przez straż, src/game/zone/borderGuard.js): bez ściany i bez wylotu
    if (boundaryGuarded()) return BOUNDARY_GUARDED;
    if (zm.transitions.active || zm.map.open || zm.pendingDepart) return '';
    const why = departRecheck();
    if (why !== null) return why;
    if (!aboard) return BOUNDARY_CRAFT_MESSAGE;
    return null;
  }

  /** Barwa gwiazdy układu `index` (sRGB „#rrggbb”) dla rekordu przejścia albo '' (sesja efektów bierze wtedy swoją). */
  function starTint(index) {
    const s = sector.systems[index];
    return (s && STAR_CLASSES[s.star]?.color) || '';
  }

  /** Komunikat granicy zamkniętej: ten sam tekst najwyżej co `ZONE_BOUNDARY_MSG_S` (Atlas dociśnięty do ściany). */
  function boundaryMessage(text, tone = 'warn') {
    if (text === zm._msgText && zm._clock - zm._msgAt < ZONE_BOUNDARY_MSG_S) return;
    zm._msgText = text;
    zm._msgAt = zm._clock;
    call('message', text, 2.4, tone);
  }

  /**
   * Przylot do układu `index` pod kątem θ (wlot do okręgu w strefie): kurs statku strefy odbity do środka, gdy prowadził
   * na zewnątrz (`headingAcross`) — Atlas w świecie układu dostaje ten kurs i pęd bojowy wzdłuż niego.
   */
  function startArrive(index, theta, heading) {
    const st = zm.state;
    const sys = sector.systems[index];
    if (!sys) return false;
    const h = headingAcross(Number.isFinite(heading) ? heading : theta + Math.PI, theta, -1);
    zm.map.open = false;
    zm.cam.free = false;
    st.autopilot = null;
    return zm.transitions.start('arrive', {
      seed: (st.clock * 1000) >>> 0,
      params: {
        systemId: sys.id, angle: theta, heading: h, corner: null, reload: zm.voidPage || index !== zm.pageIndex,
        dirX: Math.cos(h), dirY: Math.sin(h), targetName: zoneSystemName(st, index), spectral: sys.spectral || '', tint: starTint(index),
        starX: sys.x, starY: sys.y
      }
    });
  }

  /** Obraz strefy gotowy (hak `viewReady`; brak haka albo wartość inna niż false — gotowy). */
  function viewReady() {
    return typeof hooks.viewReady !== 'function' || hooks.viewReady() !== false;
  }
  /**
   * Koniec pracy `hold` przejścia, które włącza scenę strefy: zwolnienie od razu albo po gotowości obrazu (krok w
   * `frame`, `stepViewWait`) — zakrycie trzyma, póki wypiek i rozgrzewka strefy trwają.
   */
  function releaseWhenViewReady(tr) {
    if (viewReady()) { zm.transitions.release(); return; }
    zm._viewWait = { tr, t: 0 };
  }
  function stepViewWait(dt) {
    const w = zm._viewWait;
    if (!w) return;
    if (zm.transitions.current !== w.tr) { zm._viewWait = null; return; }
    w.t += dt > 0 ? dt : 0;
    const ok = viewReady();
    if (!ok && w.t < ZONE_VIEW_WAIT_S) return;
    if (!ok && typeof console !== 'undefined') console.warn(`[strefa] obraz strefy niegotowy po ${ZONE_VIEW_WAIT_S} s — przejście ${w.tr.kind} zwolnione`);
    zm._viewWait = null;
    zm.transitions.release();
  }

  /**
   * Kolejka przechwyceń (`st.encounters`), wołana bez trwającego przejścia: w trybie strefy pierwsza banda, która może
   * walczyć, dostaje bitwę (`beginEncounter`), reszta odpada JAWNIE — wpis w dzienniku; poza strefą (układ, bitwa)
   * odpadają wszystkie. Bez cichej utraty.
   */
  function takeEncounters() {
    const st = zm.state;
    const q = st.encounters;
    const nameOf = (id) => { const f = st.fleets.fleets.find((x) => x.id === id); return f ? f.name : id; };
    // SPOTKANIA FLOT: banda, która dopadła Atlasa, otwiera ROZMOWĘ (walka dopiero z wyboru „Walcz”); kolejne bandy
    // czekają w kolejce na koniec rozmowy (okup / ucieczka — następna dostaje swoją rozmowę; bitwa — po przejściu poza
    // strefą odpadają jawnie jak dotąd)
    while (q.length) {
      const e = q.shift();
      if (zm.mode === 'zone') {
        const idx = st.fleets.fleets.findIndex((x) => x.id === e.fleetId);
        if (idx >= 0 && zm.openContact(idx, e.initiator, 'event')) return;
      }
      const why = zm.mode !== 'zone' ? 'gracz poza strefą' : 'banda nie może walczyć';
      zoneLog(st, `Przechwycenie: ${nameOf(e.fleetId)} — odpada (${why})`);
    }
  }

  /** Koniec rozmowy: kamera wraca do zoomu sprzed niej. */
  function closeContact() {
    if (!zm.contact) return;
    zm.contact = null;
    if (zm._contactZoom > 0 && !zm.cam.free) zm.cam.zoomTarget = zm._contactZoom;
    zm._contactZoom = 0;
  }

  /** Powód odmowy skoku z pola bitwy teraz (hak `disengageBlockers`) albo null. */
  /**
   * `running` — skok już w `charge` / `out` (histereza, decyzja sesji prowadzącej 2026-11-25): start wymaga, żeby żaden
   * wróg nie był bliżej niż 30 km (`ZONE_BATTLE.disengageRange`), a w trakcie przerywa dopiero wróg poniżej 25 km
   * (`disengageAbortRange`). Hak bez `nearest` — sama flaga `enemyNear` (30 km) w obu przypadkach.
   */
  function disengageRecheck(running = false) {
    const f = call('disengageBlockers') || {};
    if (f.dead) return 'SKOK W STREFĘ: ATLAS ZNISZCZONY';
    const near = Number.isFinite(f.nearest)
      ? f.nearest < (running ? ZONE_BATTLE.disengageAbortRange : ZONE_BATTLE.disengageRange)
      : !!f.enemyNear;
    if (near) return 'SKOK W STREFĘ: WRÓG BLIŻEJ NIŻ 30 KM';
    return null;
  }
  function startDisengage() {
    zm.pendingDisengage = false;
    const b = zm.battle;
    zm.transitions.start('disengage', {
      seed: ((zm.state.clock * 1000) >>> 0) ^ 0x5e7d1,
      params: { fleetId: b.fleetId, x: b.x, y: b.y, dirX: 0, dirY: 0, tint: '', reload: false, targetName: b.name }
    });
  }

  /**
   * Powód odmowy wylotu teraz (warunki twarde z haka `departBlockers`) albo null — przy starcie i w `charge` / `out`
   * (`running`, decyzja sesji prowadzącej 2026-11-25): okręgu granicy po starcie się nie sprawdza (Atlas leci dalej).
   */
  function departRecheck(running = false) {
    const f = call('departBlockers') || {};
    return departBlockReason({ ...f, transition: false, running: !!running });
  }

  function startDepart() {
    const p = zm.pendingDepart;
    if (!p) return;
    // warunki mogły się zmienić od żądania (blokada masy, śmierć) — wylot z kolejki sprawdza je od nowa
    const reason = departRecheck();
    if (reason) { zm.pendingDepart = null; call('message', reason, 2.2, 'warn'); return; }
    const h = headingAcross(p.heading, p.theta, 1);
    zm.transitions.start('depart', {
      seed: (Date.now() >>> 0) ^ (Math.round(p.theta * 1e6) * 2654435761),
      params: { angle: p.theta, heading: p.heading, corner: null, dirX: Math.cos(h), dirY: Math.sin(h), systemId: zm.pageSystemId, tint: starTint(zm.pageIndex) }
    });
  }

  /**
   * Błąd w pracy `hold` (hak gry rzucił): przejście przerwane, tryb i mapa jak przed przejściem, obraz i HUD według
   * trybu, komunikat — bez tego zakrycie zostawało na 1 do F5.
   */
  function holdFailed(kind, err, prev) {
    if (typeof console !== 'undefined') console.error(`[strefa] przejście ${kind}: błąd w fazie hold —`, err);
    zm.mode = prev.mode;
    zm.map.open = prev.map;
    zm.cam.free = prev.free;
    zm.pendingDepart = null;
    zm.pendingDisengage = false;
    // bitwa sprzed przejścia wraca w całości (skok z pola do ponowienia); poza bitwą — bez spotkania
    zm.battle = prev.mode === 'battle' ? prev.battle : null;
    const safe = (name, ...a) => { try { call(name, ...a); } catch (e2) { if (typeof console !== 'undefined') console.error(`[strefa] ${name}:`, e2); } };
    safe('setZoneView', zm.showsZone);
    safe('showGameUi', !zm.showsZone);
    safe('message', 'PRZEJŚCIE PRZERWANE — BŁĄD (dziennik konsoli)', 3, 'warn');
    if (zm.transitions.current) zm.transitions.abort();
  }

  // Praca gry w `hold` (scena, zamrożenie, teleport, zapis, przeładowanie) — wołana w osłonie `holdFailed`.
  function holdWork(kind, tr) {
    const st = zm.state;
    if (kind === 'depart') {
      const p = zm.pendingDepart || { theta: tr.params.angle, heading: tr.params.heading };
      zm.pendingDepart = null;
      call('freezeWorld', tr);
      call('showGameUi', false);
      departIntoZone(st, zm.pageSystemId, p.theta, p.heading);
      zm.mode = 'zone';
      zm.map.open = false;
      zm.cam.free = false;
      zm.cam.init = false;
      call('setZoneView', true);
      zoneLog(st, `Wylot z układu ${zoneSystemName(st, zm.pageIndex)} — granica układu`);
      releaseWhenViewReady(tr);
    } else if (kind === 'arrive' && !tr.resumed) {
      const index = sector.indexOf.get(tr.params.systemId);
      const r = arriveInSystem(st, index);
      tr.params.first = !!r?.first;
      if (tr.params.reload) {
        // Przeładowanie strony w układ celu (P2b): zapis z położeniem `system` i kątem wejścia, rekord przejścia.
        call('reloadInto', tr.params.systemId, tr.params.angle, tr);
        return;
      }
      zm.entryAngle = tr.params.angle;
      placeShipAtSystem(st, index, tr.params.angle);
      call('unfreezeWorld', tr.params.angle, tr);
      zm.mode = 'system';
      zm.map.open = false;
      call('setZoneView', false);
      zm.transitions.release();
    } else if (kind === 'arrive') {
      // strona po przeładowaniu: przylot już rozliczony w zapisie; `in` po pierwszych klatkach (resumeTransition)
      zm.entryAngle = Number.isFinite(tr.params.angle) ? tr.params.angle : null;
    } else if (kind === 'mapOpen') {
      zm.map.open = true;
      zm.map.from = 'system';
      zm.cam.free = true;
      zm.cam.panX = 0;
      zm.cam.panY = 0;
      // statek strefy pod kątem Atlasa wokół gwiazdy (kierunek, w którym wyleci), bez Atlasa — kąt wejścia
      const aa = call('atlasAngle');
      if (zm.pageIndex >= 0) placeShipAtSystem(st, zm.pageIndex, Number.isFinite(aa) ? aa : zm.entryAngle);
      const s = sector.systems[zm.pageIndex];
      if (s) { zm.cam.x = s.x; zm.cam.y = s.y; }
      zm.cam.init = true;
      zm.cam.zoom = ZONE_CAMERA.near * zm.unit;
      zm.cam.zoomTarget = ZONE_CAMERA.flight * zm.unit;
      call('setZoneView', true);
      call('showGameUi', false);
      // mapa układu (CIC), z której otwarto mapę gwiezdną, znika dopiero pod zakryciem (efekt kurczy ją w `out`)
      call('mapOpened');
      releaseWhenViewReady(tr);
    } else if (kind === 'mapClose') {
      zm.map.open = false;
      zm.cam.free = false;
      call('setZoneView', false);
      call('showGameUi', true);
      call('mapClosed');
      zm.transitions.release();
    } else if (kind === 'intercept') {
      // strona pustki po przeładowaniu (przechwycenie na stronie układu): bitwa już z zapisu (`enterBattleDirect`,
      // świat w kleju po starcie) — `in` po pierwszych klatkach (resumeTransition)
      if (tr.resumed) return;
      const p = tr.params;
      const b = {
        fleetId: p.fleetId, initiator: p.initiator, x: p.x, y: p.y, heading: p.heading,
        lastSystemId: st.lastSystemId || null, name: p.targetName || ''
      };
      zm.map.open = false;
      zm.cam.free = false;
      if (!zm.voidPage) {
        // strona układu: zapis spotkania i przeładowanie w stronę pustki (świat strony stoi do końca — tryb `zone`)
        zm.battle = b;
        call('reloadIntoBattle', b, tr);
        return;
      }
      zm.battle = b;
      zm.mode = 'battle';
      st.player.active = false;
      st.autopilot = null;
      if (call('battleBegin', b, tr) === false) {
        // spotkanie niemożliwe (banda bez okrętów bojowych, zniknęła) — lot w strefie dalej
        zm.battle = null;
        zm.mode = 'zone';
        st.player.active = true;
        call('message', 'BANDA ODSKOCZYŁA — BEZ BITWY', 2.2, 'warn');
        zm.transitions.release();
        return;
      }
      call('setZoneView', false);
      zm.transitions.release();
    } else if (kind === 'disengage') {
      // przegląd etapu 2 (5): wynik, zastosowanie do flot, zamrożenie i tryb PRZED sprzątnięciem świata bitwy (na
      // końcu) — wyjątek w środku (`holdFailed`) zostawia całą bitwę do ponowienia skoku; wynik stosowany raz (`applied`)
      const b = zm.battle;
      const res = call('battleResult', b, tr) || {};
      const outcome = res.outcome === 'victory' ? 'victory' : 'escape';
      const destroyed = Math.max(0, res.destroyed | 0);
      if (b?.fleetId && !b.applied) {
        applyPlayerBattle(st.fleets, sector, b.fleetId, { outcome, destroyed });
        b.applied = true;
      }
      call('freezeWorld', tr);
      // statek strefy nad miejscem bitwy, kurs Atlasa z pola, w nurcie (jak po wylocie z układu)
      const sh = st.ship;
      const heading = Number.isFinite(res.heading) ? res.heading : (b ? b.heading : sh.heading);
      const v = SECTOR_FLIGHT.cruise;
      if (b) { sh.x = b.x; sh.y = b.y; }
      sh.heading = heading;
      sh.vx = Math.cos(heading) * v;
      sh.vy = Math.sin(heading) * v;
      sh.speed = v;
      sh.omega = 0;
      sh.drive = 1;
      sh.slide = 0;
      st.player.x = sh.x;
      st.player.y = sh.y;
      st.player.active = true;
      st.autopilot = null;
      zm.pendingDisengage = false;
      zm.mode = 'zone';
      zm.map.open = false;
      zm.cam.free = false;
      zm.cam.init = false;
      zm.cam.zoom = zm.cam.zoomTarget = ZONE_CAMERA.flight * zm.unit;
      call('setZoneView', true);
      call('showGameUi', false);
      zoneLog(st, `Bitwa${b?.name ? ` (${b.name})` : ''}: ${outcome === 'victory' ? 'zwycięstwo' : 'ucieczka'} — zniszczone okręty: ${destroyed}`);
      call('battleClear', b, tr);
      zm.battle = null;
      releaseWhenViewReady(tr);
    } else if (typeof hooks.holdHook === 'function') {
      // rodzaje bez pracy tutaj (bitwa — etap 2): hak gry, który sam zwalnia `hold`
      hooks.holdHook(kind, tr, zm);
    } else {
      zm.transitions.release();
    }
  }

  // Słuchacz faz: tu gra robi pracę przejść (`hold`), zgłasza HUD i obraz.
  zm.transitions.onPhase((kind, phase, tr) => {
    // człon przejściowy zoomu kamery strefy (pisze słuchacz efektów) — zero na końcu i przy przerwaniu
    if (phase === 'done' || phase === 'abort') zm.zoomFxLog = 0;
    if (phase === 'hold') {
      const prev = { mode: zm.mode, map: zm.map.open, free: zm.cam.free, battle: zm.battle };
      try { holdWork(kind, tr); } catch (err) { holdFailed(kind, err, prev); }
      return;
    }
    // HUD układu przy wpisie efektu (`fxCurve`): wylot — gaśnie w `out` krzywą `hudFrom`, przylot — wchodzi w `in` /
    // `settle` krzywą `hudTo` (krycie liczy klej co klatkę, `zoneSystemHudAlpha`); bez wpisu (`fade`) — skokiem jak dotąd
    if (kind === 'depart') {
      if (phase === 'charge') { call('onDepartCharge', tr); if (!tr.fxCurve) call('showGameUi', false); }
      else if (phase === 'abort') {
        zm.pendingDepart = null;
        call('showGameUi', true);
      }
    } else if (kind === 'arrive') {
      if (phase === 'charge') call('showGameUi', false);
      else if (phase === 'in' && tr.fxCurve && zm.mode === 'system') call('showGameUi', true);
      else if (phase === 'settle') {
        call('showGameUi', true);
        if (tr.params.first || tr.resumed) call('arrived', tr.params);
      }
    } else if (kind === 'intercept') {
      if (phase === 'charge') call('showGameUi', false);
      else if (phase === 'settle') {
        call('showGameUi', true);
        call('message', 'BITWA — ENTER: SKOK W STREFĘ, GDY ŻADEN WRÓG NIE JEST BLIŻEJ NIŻ 30 KM', 3.5, 'warn');
      }
    } else if (kind === 'disengage') {
      if (phase === 'charge') call('onDisengageCharge', tr);
    } else if (typeof hooks.phaseHook === 'function') {
      hooks.phaseHook(kind, phase, tr, zm);
    }
  });

  function stepCamera(dt, input) {
    const st = zm.state;
    const cam = zm.cam;
    const ship = st.ship;
    const C = ZONE_CAMERA;
    const u = zm.unit;
    const tr = zm.transitions.current;
    if (cam.free) {
      if (dt > 0 && input) {
        // przesuw klawiszami: `panSpeed` × 500 px LOGICZNYCH na sekundę przy każdym zoomie (× jednostka ekranu)
        const k = C.panSpeed * 500 * u / Math.max(1e-3, cam.zoom) * dt;
        cam.panX += (input.panX || 0) * k;
        cam.panY += (input.panY || 0) * k;
      }
      if (cam.panX || cam.panY) {
        cam.x += cam.panX; cam.y += cam.panY; cam.panX = 0; cam.panY = 0;
      }
      const B = sector.bounds;
      cam.x = Math.max(B.x0, Math.min(B.x1, cam.x));
      cam.y = Math.max(B.y0, Math.min(B.y1, cam.y));
    } else if (zm.mode === 'zone') {
      let lx = ship.vx * C.lead;
      let ly = ship.vy * C.lead;
      const maxL = C.leadMax * Math.min(zm.viewW, zm.viewH) / Math.max(1, cam.zoom);
      const ll = Math.sqrt(lx * lx + ly * ly);
      if (ll > maxL) { lx *= maxL / ll; ly *= maxL / ll; }
      let tx = ship.x + lx;
      let ty = ship.y + ly;
      // ROZMOWA: obie strony w kadrze — środek między Atlasem a flotą, przesunięty w lewo od panelu rozmowy (prawa
      // część kadru), zoom tak, by odstęp zajął ~35% krótszego boku (w granicach lotu i najbliższego zoomu)
      const ct = zm.contact;
      const cf = ct ? st.fleets.fleets[ct.index] : null;
      if (cf && cf.id === ct.fleetId) {
        const d = Math.sqrt((cf.x - ship.x) ** 2 + (cf.y - ship.y) ** 2);
        const want = (0.35 * Math.min(zm.viewW, zm.viewH)) / Math.max(0.02, d);
        cam.zoomTarget = Math.max(C.flight * u, Math.min(C.zoomMaxUser * u, want));
        tx = (ship.x + cf.x) / 2 + (0.16 * zm.viewW) / Math.max(1, cam.zoom);
        ty = (ship.y + cf.y) / 2;
      }
      if (!cam.init) {
        cam.x = tx; cam.y = ty; cam.vx = 0; cam.vy = 0; cam.init = true;
      } else if (dt > 0) {
        const w = C.omega;
        cam.vx += (w * w * (tx - cam.x) - 2 * w * cam.vx) * dt;
        cam.vy += (w * w * (ty - cam.y) - 2 * w * cam.vy) * dt;
        cam.x += cam.vx * dt;
        cam.y += cam.vy * dt;
      }
      const zm0 = 1 - C.zoomSpeed * Math.min(1, ship.speed / SECTOR_FLIGHT.cruise) - (ship.burn ? C.zoomBurn : 0);
      cam.zoomMul += (zm0 - cam.zoomMul) * (1 - Math.exp(-C.zoomRate * dt));
    }
    // zoom w logarytmie
    if (dt > 0) {
      const lz = Math.log(cam.zoom);
      cam.zoom = Math.exp(lz + (Math.log(cam.zoomTarget) - lz) * (1 - Math.exp(-C.zoomEase * dt)));
    }
    // przejścia: zoom wymuszony (wylot `in`: 2000 → 190, przylot `out`: 190 → 2000 na gwieździe celu)
    cam.view = cam.zoom * (cam.free ? 1 : cam.zoomMul);
    // zoom przejść wylotu i przylotu: z wpisem efektu (`fxCurve`) prowadzi go człon `zoomFxLog` (sesja efektów), bez
    // wpisu (`?przejscia=fade`) — dawne przejście zoomu
    const legacyZoom = !(tr && tr.fxCurve);
    if (tr && tr.kind === 'depart' && (tr.phase === 'in' || tr.phase === 'hold') && zm.mode === 'zone') {
      if (legacyZoom) cam.view = logLerp(C.close * u, C.flight * u * cam.zoomMul, tr.phase === 'hold' ? 0 : ease(tr.u));
      if (!cam.init || tr.phase === 'hold') { cam.x = ship.x; cam.y = ship.y; cam.init = true; }
    } else if (tr && tr.kind === 'arrive' && (tr.phase === 'out' || tr.phase === 'charge') && zm.mode === 'zone') {
      const u = tr.phase === 'out' ? ease(tr.u) : 0;
      if (legacyZoom) cam.view = logLerp(cam.zoom * cam.zoomMul, C.close * zm.unit, u);
      const sx = tr.params.starX ?? cam.x;
      const sy = tr.params.starY ?? cam.y;
      cam.x += (sx - cam.x) * Math.min(1, u * 1.2);
      cam.y += (sy - cam.y) * Math.min(1, u * 1.2);
    } else if (tr && tr.kind === 'mapOpen' && tr.phase === 'in') {
      cam.view = logLerp(C.near * u, C.flight * u, ease(tr.u));
    } else if (tr && tr.kind === 'mapClose' && tr.phase === 'out') {
      const s = sector.systems[zm.pageIndex];
      if (s) { cam.x += (s.x - cam.x) * ease(tr.u) * 0.2; cam.y += (s.y - cam.y) * ease(tr.u) * 0.2; }
      cam.view = logLerp(cam.zoom, C.near * u, ease(tr.u));
    }
    // człon przejściowy efektów (zoom rysowany i `view.zoom` = zoom gracza × exp(zoomFxLog)) — bez wygładzania tutaj
    const fx = Number(zm.zoomFxLog);
    if (fx && Number.isFinite(fx)) cam.view *= Math.exp(fx);
  }

  return zm;
}

/** Krótki opis poziomu wiedzy (UI). */
export function zoneKnowledge(state, index) {
  const lv = state.exploration.level[index];
  return lv >= EXPLORE.VISITED ? 'odwiedzony' : lv >= EXPLORE.SCANNED ? 'zeskanowany' : lv >= EXPLORE.SEEN ? 'gwiazda' : 'ukryty';
}
